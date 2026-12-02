'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { lint, mask, parseHeader } = require('../src/linter');
const { main } = require('../src/cli');

const ex = (f) => fs.readFileSync(path.join(__dirname, '..', 'examples', f), 'utf8');
const rules = (r) => r.findings.map((f) => f.rule);

test('header parsing', () => {
  assert.deepEqual(parseHeader('/* @sn-type business_rule @sn-when after */'), { type: 'business_rule', when: 'after' });
  assert.deepEqual(parseHeader('var x = 1;'), { type: 'unknown', when: null });
});

test('mask hides comments and strings but keeps line numbers', () => {
  const { code, strings } = mask("// current.update()\nvar s = 'gs.log(1)';\n/* eval(x)\n */ x();");
  assert.equal(code.split('\n').length, 4);
  assert.ok(!/current\.update|gs\.log|eval/.test(code));
  assert.deepEqual(strings, [{ line: 2, value: 'gs.log(1)' }]);
});

test('bad before Business Rule: all expected findings with correct lines', () => {
  const r = lint(ex('bad_before_br.js'), 'bad_before_br.js');
  assert.deepEqual(rules(r), ['no-hardcoded-sys-id', 'no-gs-log', 'prefer-setlimit-over-getrowcount', 'no-query-in-loop', 'no-current-update-in-before-br']);
  assert.equal(r.findings.find((f) => f.rule === 'no-current-update-in-before-br').line, 18);
});

test('bad client script: GlideRecord, DOM, getXMLWait', () => {
  assert.deepEqual(rules(lint(ex('bad_client_script.js'))), ['no-gliderecord-in-client', 'no-dom-manipulation', 'no-getxmlwait']);
});

test('credentials and eval are errors', () => {
  const r = lint(ex('bad_integration.js'));
  assert.deepEqual(rules(r), ['no-hardcoded-credentials', 'no-hardcoded-credentials', 'no-eval']);
  assert.ok(r.findings.every((f) => f.severity === 'error'));
});

test('good examples are clean', () => {
  assert.deepEqual(lint(ex('good_before_br.js')).findings, []);
  assert.deepEqual(lint(ex('good_client_script.js')).findings, []);
});

test('context matters: current.update() is allowed in a UI Action, warned in after BR', () => {
  assert.deepEqual(lint('/* @sn-type ui_action */\ncurrent.update();').findings, []);
  assert.equal(lint('/* @sn-type business_rule @sn-when after */\ncurrent.update();').findings[0].severity, 'warning');
});

test('no false positives from comments, strings, or method names', () => {
  const src = "/* @sn-type business_rule @sn-when before */\n// current.update() is not allowed here\nvar msg = 'do not call current.update()';\nobj.eval(1);\n";
  assert.deepEqual(lint(src).findings, []);
});

test('query-in-loop ends when the loop closes', () => {
  const src = '/* @sn-type script_include */\nwhile (gr.next()) {\n  x++;\n}\nvar g = new GlideRecord("t");\n';
  assert.deepEqual(lint(src).findings, []);
});

test('CLI exit codes', () => {
  const log = console.log;
  const err = console.error;
  console.log = () => {};
  console.error = () => {};
  try {
    const dir = path.join(__dirname, '..', 'examples');
    assert.equal(main([path.join(dir, 'good_before_br.js')]), 0);
    assert.equal(main([dir]), 1);
    assert.equal(main([]), 2);
    assert.equal(main(['does-not-exist']), 2);
  } finally {
    console.log = log;
    console.error = err;
  }
});
