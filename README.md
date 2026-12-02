# ServiceNow Script Linter

![CI](https://github.com/gowthamip0439-stack/servicenow-script-linter/actions/workflows/ci.yml/badge.svg)

A zero-dependency static checker for ServiceNow scripts. It catches the anti-patterns that cause upgrade breakage, slow forms, recursion, and security findings, and it reports them inline on GitHub pull requests before code reaches an instance.

> Representative portfolio project. Example scripts are written for this repo and contain only fake values. Built with AI-assisted development.

## Business problem

Most ServiceNow defects found in production are not exotic: a `current.update()` in a before Business Rule, a `GlideRecord` in a client script, a query inside a loop, a hard-coded sys_id that differs between instances, or a credential pasted into a Script Include. Instance Scan finds these after the code is in an instance. Teams that keep scoped apps in Git can catch them earlier, in code review.

## Checks

| Rule | Severity | Applies to |
|---|---|---|
| `no-current-update-in-before-br` | error | before Business Rules |
| `no-current-update-in-after-br` | warning | after / async Business Rules |
| `no-gliderecord-in-client` | error | Client Scripts, Catalog Client Scripts, UI Policy scripts |
| `no-getxmlwait` | error | client-side |
| `no-dom-manipulation` | warning | client-side |
| `no-query-in-loop` | warning | server-side |
| `no-hardcoded-sys-id` | warning | all |
| `no-hardcoded-credentials` | error | all |
| `no-eval` | error | all |
| `no-gs-log` | warning | all |
| `prefer-setlimit-over-getrowcount` | info | server-side |

Each script declares its type in a header comment so checks are context-aware:

```js
/* @sn-type business_rule  @sn-when before */
```

Comments and string contents are masked before matching, so `// never call current.update()` does not trigger a finding.

## Quick start

```bash
git clone https://github.com/gowthamip0439-stack/servicenow-script-linter.git
cd servicenow-script-linter
npm test                                  # 10 tests, no dependencies
node src/cli.js examples                  # text report, exit 1 when errors exist
node src/cli.js examples --format json
node src/cli.js path/to/scripts --format github --fail-on warning   # PR annotations
```

## Sample output

```
examples/bad_before_br.js:4   warning no-hardcoded-sys-id  Hard-coded sys_id; use a system property, ...
examples/bad_before_br.js:14  warning no-query-in-loop     GlideRecord query inside a result loop (N+1 queries); ...
examples/bad_before_br.js:18  error   no-current-update-in-before-br  current.update() in a before Business Rule ...
examples/bad_client_script.js:5  error  no-gliderecord-in-client  ...
examples/bad_integration.js:10  error  no-hardcoded-credentials  Hard-coded Basic auth header.

5 file(s): 6 error(s), 4 warning(s), 1 info
```

`examples/good_*.js` show the same intent written to standard, and CI requires them to pass with zero warnings.

## Using it in a pipeline

Add a step to a scoped app repository that is linked to ServiceNow Source Control:

```yaml
- run: npx --yes github:gowthamip0439-stack/servicenow-script-linter src/ --format github
```

Exit codes: `0` clean, `1` findings at or above `--fail-on`, `2` usage or file error.

## Design notes and limitations

- Regex and line based, not a full parser, so it has no dependencies and runs anywhere. It can miss patterns split across lines.
- Script type comes from the header comment; files exported from an instance can get the header added by an export script.
- Next: an XML update-set reader so it can lint `sys_script` and `sys_script_client` records directly.

See [docs/coding-standards.md](docs/coding-standards.md) for the standards the rules enforce.

## License

MIT
