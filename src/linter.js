'use strict';

/**
 * Lightweight static checks for ServiceNow scripts exported from an instance
 * (or kept in source control). Similar in spirit to Instance Scan checks, but
 * runs in a pull request before anything reaches an instance.
 *
 * Each script declares what it is in a header comment:
 *   /* @sn-type business_rule  @sn-when before *\/
 * Supported @sn-type values: business_rule, script_include, client_script,
 * catalog_client_script, ui_action, scripted_rest, fix_script, ui_policy_script.
 *
 * The checks are deliberately line/regex based (no AST) so the tool has zero
 * dependencies. Comments and string contents are masked before matching to
 * avoid most false positives.
 */

const CLIENT_TYPES = new Set(['client_script', 'catalog_client_script', 'ui_policy_script']);

function parseHeader(source) {
  const type = (source.match(/@sn-type\s+([a-z_]+)/) || [])[1] || 'unknown';
  const when = (source.match(/@sn-when\s+([a-z_]+)/) || [])[1] || null;
  return { type, when };
}

/**
 * Replace comment bodies and string contents with spaces, preserving line/column
 * positions. Returns { code, strings } where strings holds literal contents by line.
 */
function mask(source) {
  let out = '';
  const strings = [];
  let line = 1;
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') line++;
        out += source[i] === '\n' ? '\n' : ' ';
        i++;
      }
      out += '  ';
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let value = '';
      out += quote;
      i++;
      while (i < source.length && source[i] !== quote) {
        if (source[i] === '\\') {
          value += source[i] + (source[i + 1] || '');
          out += '  ';
          i += 2;
          continue;
        }
        if (source[i] === '\n') {
          line++;
          out += '\n';
        } else out += ' ';
        value += source[i];
        i++;
      }
      strings.push({ line, value });
      out += quote;
      i++;
      continue;
    }
    if (ch === '\n') line++;
    out += ch;
    i++;
  }
  return { code: out, strings };
}

const RULES = [
  {
    id: 'no-current-update-in-before-br',
    severity: 'error',
    applies: (h) => h.type === 'business_rule' && h.when === 'before',
    message: 'current.update() in a before Business Rule causes a second save and recursion; set fields on current instead.',
    lineCheck: (l) => /\bcurrent\s*\.\s*update\s*\(/.test(l),
  },
  {
    id: 'no-current-update-in-after-br',
    severity: 'warning',
    applies: (h) => h.type === 'business_rule' && (h.when === 'after' || h.when === 'async'),
    message: 'current.update() in an after/async Business Rule re-triggers rules; use setWorkflow(false) deliberately or update another record.',
    lineCheck: (l) => /\bcurrent\s*\.\s*update\s*\(/.test(l),
  },
  {
    id: 'no-gliderecord-in-client',
    severity: 'error',
    applies: (h) => CLIENT_TYPES.has(h.type),
    message: 'GlideRecord in a client script makes synchronous server calls; use GlideAjax with a client-callable Script Include.',
    lineCheck: (l) => /\bnew\s+GlideRecord\s*\(/.test(l),
  },
  {
    id: 'no-getxmlwait',
    severity: 'error',
    applies: (h) => CLIENT_TYPES.has(h.type),
    message: 'getXMLWait() blocks the browser and is unsupported in Service Portal; use getXMLAnswer() with a callback.',
    lineCheck: (l) => /\.getXMLWait\s*\(/.test(l),
  },
  {
    id: 'no-dom-manipulation',
    severity: 'warning',
    applies: (h) => CLIENT_TYPES.has(h.type),
    message: 'Direct DOM access breaks on upgrades and in Service Portal/Workspace; use g_form APIs.',
    lineCheck: (l) => /\b(document\.|jQuery\s*\(|\$j\s*\(|gel\s*\()/.test(l),
  },
  {
    id: 'no-gs-log',
    severity: 'warning',
    applies: () => true,
    message: 'gs.log() is not available in scoped apps and is noisy; use gs.info/gs.warn/gs.error or GSLog with a log level property.',
    lineCheck: (l) => /\bgs\s*\.\s*log\s*\(/.test(l),
  },
  {
    id: 'no-eval',
    severity: 'error',
    applies: () => true,
    message: 'eval()/GlideEvaluator on dynamic input is a code-injection risk.',
    lineCheck: (l) => /(^|[^.\w])eval\s*\(|GlideEvaluator/.test(l),
  },
  {
    id: 'prefer-setlimit-over-getrowcount',
    severity: 'info',
    applies: (h) => !CLIENT_TYPES.has(h.type),
    message: 'getRowCount() loads the whole result set; use GlideAggregate for counts or setLimit(1) + hasNext() for existence checks.',
    lineCheck: (l) => /\.getRowCount\s*\(/.test(l),
  },
];

const SYS_ID_RE = /^[0-9a-f]{32}$/;
const SECRET_RE = /(password|passwd|secret|api[_-]?key|client_secret|token)\s*[:=]\s*$/i;

function lint(source, filename = '<input>') {
  const header = parseHeader(source);
  const { code, strings } = mask(source);
  const lines = code.split('\n');
  const findings = [];
  const add = (rule, severity, line, message) => findings.push({ file: filename, line, rule, severity, message });

  for (const rule of RULES) {
    if (!rule.applies(header)) continue;
    lines.forEach((l, idx) => {
      if (rule.lineCheck(l)) add(rule.id, rule.severity, idx + 1, rule.message);
    });
  }

  // Hard-coded sys_ids in string literals
  for (const s of strings) {
    if (SYS_ID_RE.test(s.value)) {
      add('no-hardcoded-sys-id', 'warning', s.line, 'Hard-coded sys_id; use a system property, a lookup by name/number, or a reference variable.');
    }
  }

  // Credentials assigned from string literals, e.g. password = 'x'
  const rawLines = source.split('\n');
  rawLines.forEach((l, idx) => {
    const m = l.match(/^(.*?)(["'])([^"']{4,})\2/);
    if (m && SECRET_RE.test(m[1].trim() + ' ') && !/@sn-/.test(l)) {
      add('no-hardcoded-credentials', 'error', idx + 1, 'Possible hard-coded credential; use a Credential/Connection alias or an auth profile.');
    }
    if (/Authorization['"]?\s*[:,]\s*['"]Basic\s+[A-Za-z0-9+/=]{8,}/.test(l)) {
      add('no-hardcoded-credentials', 'error', idx + 1, 'Hard-coded Basic auth header.');
    }
  });

  // GlideRecord query inside a while(gr.next()) loop (N+1 queries)
  let loopDepth = -1;
  let depth = 0;
  lines.forEach((l, idx) => {
    if (loopDepth === -1 && /while\s*\(\s*\w+\s*\.\s*next\s*\(\s*\)\s*\)/.test(l)) loopDepth = depth;
    else if (loopDepth > -1 && /\bnew\s+GlideRecord\s*\(/.test(l) && !CLIENT_TYPES.has(header.type)) {
      add('no-query-in-loop', 'warning', idx + 1, 'GlideRecord query inside a result loop (N+1 queries); query once with IN, or use GlideAggregate / a join.');
    }
    for (const ch of l) {
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (loopDepth > -1 && depth <= loopDepth) loopDepth = -1;
      }
    }
  });

  if (header.type === 'unknown') add('missing-header', 'info', 1, 'No @sn-type header; only type-independent checks were run.');

  const order = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => a.line - b.line || order[a.severity] - order[b.severity]);
  return { file: filename, type: header.type, when: header.when, findings };
}

module.exports = { lint, mask, parseHeader, RULES };
