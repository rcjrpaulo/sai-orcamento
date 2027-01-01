# Tests

| Level | Where | What it proves |
| --- | --- | --- |
| Rules | `test/*.test.js` | values worked out by hand and the limits of each rule |
| Screens | `test/*.test.js`, with `_dom.js` | forms, messages and navigation in jsdom |
| Shared tools | `test/kit/` | PDF, QR (read by an independent decoder), Pix, license, backup, site, service worker |
| End to end | `npm run e2e` | real Chrome: the main flow, offline, 320 px, CSP, zero external requests |
| Android | `android/app/src/test` | packaged files, no permissions, file picker, links |

## Conventions

- Plain `test()`, without `describe`. The name states the rule and the case.
- **The expected value is worked out by hand** and the comment shows the math. Copying the output of the code makes the error
  official.
- Text the person reads is expected in Portuguese, exactly as it appears.
- `parseState()` is tested with garbage: wrong types, huge numbers, unknown fields, missing references.
- Dates are fixed; no test depends on today.

## Coverage

Minimum of 99% in lines, functions, statements and branches, counting files no test loads (`.c8rc.json` lists what is left out
and why). Coverage shows what ran, not what was checked: when changing a rule, break it on purpose and watch a test fail.
