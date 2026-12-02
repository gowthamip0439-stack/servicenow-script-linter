# ServiceNow scripting standards (checklist used with the linter)

## Server-side
- Business Rules: `before` rules set fields on `current`; never call `current.update()`. Use `after`/`async` for work on other records.
- Put reusable logic in Script Includes; keep Business Rules short and conditional (use the Condition field, not an `if` at the top).
- Use `GlideAggregate` for counts and `setLimit(1)` + `hasNext()` for existence checks, not `getRowCount()`.
- Do not query inside a `while (gr.next())` loop; collect IDs and query once with `IN`.
- Use `getValue()` / `setValue()` instead of dot-walking for plain values.
- Log with `gs.info/warn/error` or `GSLog` behind a log-level system property; never `gs.log` in scoped apps.
- No hard-coded sys_ids, instance URLs, or credentials. Use system properties, Connection & Credential aliases, and auth profiles.

## Client-side
- No `GlideRecord`, no `getXMLWait()`, no DOM access. Use `g_form`, `g_user`, and `GlideAjax` + `getXMLAnswer()`.
- Prefer UI Policies over Client Scripts for show/hide/mandatory/read-only.
- Check `isLoading` and empty values in `onChange` scripts.

## Security
- Every new table gets ACLs for create/read/write/delete before go-live; test with impersonation.
- Scripted REST APIs validate input, return proper status codes, and run under a narrow integration role.
- No `eval()` or `GlideEvaluator` on user-supplied input.

## Delivery
- One story per update set (or per Git branch for scoped apps with Source Control).
- ATF tests for every Business Rule, Script Include, and catalog item that has logic; run the suite before and after upgrades.
- Review the Instance Scan results and this linter's output in the pull request before promotion.
