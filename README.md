# Cron Schedule Explainer

## Problem

Cron expressions are terse and easy to get wrong. This tool parses a 5- or 6-field cron expression entirely in the browser and shows:

- a plain-English description,
- the next 10 fire times in the user's local timezone,
- a per-field breakdown highlighting wildcards, steps, lists and ranges,
- warnings for common mistakes (day-of-month AND day-of-week both restricted, impossible days, expressions that never fire),
- CSV export of the next-run list.

It is fully offline: no network calls, no build step, no frameworks.

## How to run

Open `index.html` directly from the file system in any modern browser. No server required.

## File list

- `index.html` — markup and script tags
- `assets/styles.css` — styling
- `assets/logic.js` — pure parsing/scheduling functions (also exported for Node)
- `assets/app.js` — DOM glue; calls `logic.js`, contains no arithmetic
- `tests/logic.test.js` — Node assert test suite
- `README.md` — this file

## How to test

```
node tests/logic.test.js
```

Expected output:

```
ok - 47 checks passed
```

## Limits

- Supports standard 5-field cron plus an optional 6th year field (1970–2199).
- Does not support `@reboot`, `@daily`-style macros, or seconds fields.
- Day-of-month / day-of-week combination follows the common OR semantics; the tool warns when both are restricted.
- Next-run search scans minute by minute with a 5-year cap; extremely sparse schedules may return fewer than 10 runs.
- Timezone is the browser's local timezone; there is no timezone selector.
- No persistence: reloading the page clears the expression.
