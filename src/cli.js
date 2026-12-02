#!/usr/bin/env node
'use strict';

/**
 * Usage: node src/cli.js <file-or-directory>... [--format text|json|github] [--fail-on error|warning]
 * Exit codes: 0 = clean (below threshold), 1 = findings at/above threshold, 2 = usage or IO error.
 * --format github prints GitHub Actions annotations so findings show inline on pull requests.
 */
const fs = require('fs');
const path = require('path');
const { lint } = require('./linter');

function collect(target) {
  const stat = fs.statSync(target);
  if (stat.isFile()) return target.endsWith('.js') ? [target] : [];
  return fs.readdirSync(target).flatMap((f) => (f === 'node_modules' || f.startsWith('.') ? [] : collect(path.join(target, f))));
}

function main(argv) {
  const targets = [];
  let format = 'text';
  let failOn = 'error';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--format') format = argv[++i];
    else if (argv[i] === '--fail-on') failOn = argv[++i];
    else targets.push(argv[i]);
  }
  if (!targets.length || !['text', 'json', 'github'].includes(format) || !['error', 'warning'].includes(failOn)) {
    console.error('Usage: node src/cli.js <path>... [--format text|json|github] [--fail-on error|warning]');
    return 2;
  }
  let files;
  try {
    files = targets.flatMap(collect);
  } catch (err) {
    console.error(`[sn-lint] ${err.message}`);
    return 2;
  }
  const results = files.map((f) => lint(fs.readFileSync(f, 'utf8'), f));
  const all = results.flatMap((r) => r.findings);

  if (format === 'json') console.log(JSON.stringify(results, null, 2));
  else if (format === 'github') {
    for (const f of all) {
      const level = f.severity === 'info' ? 'notice' : f.severity;
      console.log(`::${level} file=${f.file},line=${f.line},title=${f.rule}::${f.message}`);
    }
  } else {
    for (const f of all) console.log(`${f.file}:${f.line}  ${f.severity.padEnd(7)} ${f.rule}  ${f.message}`);
    const c = (s) => all.filter((f) => f.severity === s).length;
    console.log(`\n${files.length} file(s): ${c('error')} error(s), ${c('warning')} warning(s), ${c('info')} info`);
  }
  const blocking = all.filter((f) => f.severity === 'error' || (failOn === 'warning' && f.severity === 'warning'));
  return blocking.length ? 1 : 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main };
