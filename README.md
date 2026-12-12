# Cron Schedule Inspector

## Problem

Cron expressions are terse and easy to get subtly wrong. This tool parses a 5-field cron expression entirely in the browser and shows:

- a plain-English description of the schedule,
- the next 10 fire times in the user's local timezone,
- a per-field breakdown that flags invalid or ambiguous syntax,
- a target-date check ("would the job run then?"),
- CSV export of the next-run list.

## Capability beyond earlier projects

Earlier portfolio projects handled batch renaming, image palettes, and unit-price normalization. This one adds **timezone-aware schedule simulation**: it enumerates future fire times by walking the local calendar minute-by-minute and applies standard cron DOM/DOW OR-semantics, then lets the user probe an arbitrary target datetime. None of the prior projects do calendar/time reasoning.

## How to run

Open `index.html` directly from the file system in any modern browser. No server, no build step, no network access. Everything runs offline.

## How to test

```
node tests/logic.test.js
```

The test file uses only Node's built-in `assert`, requires `../assets/logic.js`, and exits non-zero on failure. Adversarial parser fixtures (empty input, wrong field count, out-of-range values, reversed ranges, zero steps, double slashes, empty list items, garbage tokens, unknown names) run first.

### Pasted passing output

```
$ node tests/logic.test.js
ok - 30 checks passed
```

## File list

- `index.html` — page markup; loads `assets/styles.css`, `assets/logic.js`, `assets/app.js`.
- `assets/styles.css` — dark theme styling.
- `assets/logic.js` — pure parsing, matching, next-run enumeration, description, CSV. Exports via `module.exports` for Node and `window.CronLogic` for the browser.
- `assets/app.js` — DOM wiring only; contains no arithmetic of its own.
- `tests/logic.test.js` — Node assert test suite.
- `README.md` — this file.

## Limits

- Only standard 5-field cron is supported. No seconds field, no `@yearly`/`@daily` macros, no `L`, `W`, `#`, or `?` extensions.
- Day-of-week uses 0–6 with Sunday = 0; 7 is rejected.
- When both day-of-month and day-of-week are restricted, the standard OR semantics apply (either may match).
- Next-run search is capped at 5 years of minutes; expressions that never fire within that window return an empty list.
- Times are computed in the browser's local timezone. DST transitions follow the host's `Date` behavior.
- No persistence, no history, no server-side validation.
