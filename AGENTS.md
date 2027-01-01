# Sai Orçamento: guide for agents

Quotes and receipts in PDF for people who sell services on their own in Brazil (electricians, painters, cleaners), made on
the phone and sent on WhatsApp. The worst possible defect is a wrong amount in a document the client receives: total,
deposit, balance, amount in words or the value inside the Pix QR Code. The second worst is losing what was recorded.

Static site + offline web app (plain JavaScript, no framework) and a small Android shell that packages the same app.
There is no server, database or login.

## What to read

| File | When to read |
| --- | --- |
| `docs/agents/architecture.md` | Before creating or moving code |
| `docs/agents/domain.md` | Before touching a business rule: what each one means, with its source |
| `docs/agents/testing.md` | Before writing or changing a test |
| `docs/agents/skills/*.md` | Procedures to plan, implement, review, test and simplify (`/plan`, `/implement`…) |
| `docs/PUBLISHING.md` | Site, sales, Play Store and VPS |
| `NOTES.md` | Decisions, sources and what is still open |

## Absolute restrictions

1. **Nothing the person records leaves the device.** No `fetch` to other sites, pixel, external font or script. The e2e
   fails if any request leaves the site, and the Android app has no internet permission.
2. **`src/domain/` and `src/core/` are pure**: no page, no Node, no clock (the date comes as a parameter). ESLint blocks it.
3. **Elements are created only with `h()`** (`src/ui/kit/dom.js`), which turns everything into text. No `innerHTML`, inline
   script or inline style: the CSP blocks them.
4. **The stored format does not change without reading the old one.** `parseState()` receives anything (old version, damaged
   file, tampered backup) and always returns a valid state, without losing what can be kept.
5. **The free version never holds data hostage**: limits only stop new records. Seeing, editing, exporting and erasing what
   already exists always works.
6. **Honest sales**: no fake urgency, testimonial or counter. Sales only turn on with the legal data of the seller.
7. **No production dependency.** A new tool goes into `devDependencies`, with an exact version.
8. **The private license key and the signing key never enter the repository.**
9. **Every sum goes through `sumAmounts()` and every line through `lineTotal()`** (`src/domain/quotes.js`): the document must
   add up to the cent, and the screen, the PDF and the text must show the same numbers.
10. **Document numbers are never reused**, even after erasing (`lastQuote`, `lastReceipt`).
11. **Every document says it is not a tax invoice** ("não é nota fiscal"). Never write anything that suggests otherwise.
12. **A statement about the law needs the official source** on the page and in `docs/agents/domain.md`.

## Language

Code, comments, tests, docs and commits in English. Everything the person reads is in Portuguese, including `README.md`,
addresses and the names of the files in `content/`.

## Stack

Node 22, ES modules. Tests with `node:test`, coverage with c8, screens with jsdom, end to end with puppeteer-core and the
installed Chrome. ESLint (flat config), Prettier, Husky, lint-staged. Android: Kotlin without libraries, detekt, Robolectric.

## Structure

```
content/            texts of the site (HTML with front matter), FAQ
src/core/           shared tools: money, dates, PDF, QR, Pix, license, backup
src/domain/         rules of this product
src/ui/kit/         interface shared by every screen: elements, fields, routes, settings, sale
src/ui/screens/     screens of this product
src/site/           generation of the pages
src/css/            theme.css (identity) and site.css (structure)
scripts/            build, check, serve, images, license, e2e
test/               product tests; test/kit/ tests what is shared
android/            shell that packages dist-android/
```

`src/core`, `src/ui/kit`, `src/site`, `scripts`, `test/kit` and `android` are the same in the sibling projects. Fix a defect
there in all of them.

## Commands

```bash
npm run lint           # ESLint
npm run format:check   # Prettier
npm test               # all the tests
npm run coverage       # tests with a minimum coverage of 99%
npm run build          # generates dist/
npm run check          # links, SEO and CSP of dist/
npm run e2e            # real Chrome; does not run in CI (SHOTS=folder saves screenshots)
npm run build:android && (cd android && ./gradlew detekt testDebugUnitTest assembleDebug)
```

## Lint, formatting and hooks

- Limits: 400 lines per file, 80 per function, complexity 15.
- `commit-msg` requires Conventional Commits; `pre-commit` fixes only the changed files; `pre-push` runs lint and coverage.

## Git and publishing

Branch from `main` and PR; `ci.yml` checks it. A push to `main` publishes to GitHub Pages (`deploy.yml`).
Messages in English, explaining the why.

## Definition of Done

- [ ] `npm run lint`, `format:check`, `coverage`, `build` and `check` pass
- [ ] A new or changed rule has a test with a value **worked out by hand**
- [ ] Touched a screen: `npm run e2e` passes and you looked at the screenshots, light and dark
- [ ] Touched what is stored: a test opens the previous format
- [ ] `README.md`, `NOTES.md` and `docs/` are still true
