# Architecture

One code base, two outputs: the site with the app in `/app/` (`dist/`) and the same app inside an Android package
(`dist-android/`). The business rules are pure functions, tested without a screen.

## Layers and direction of the dependencies

```
src/core  ◄── src/domain ◄── src/ui/screens ◄── src/ui/main.js
   ▲                              │
   └──────── src/ui/kit ◄─────────┘
src/core  ◄── src/site ◄── scripts/build.js ◄── content/
```

The arrow points to what is imported. ESLint blocks the opposite (`no-restricted-imports`).

- **`src/core/`** knows nothing about the product. `pdf.js` writes PDF files without a library and `report.js` breaks pages
  and tables on top of it; `qr.js` and `pix.js` build the Pix code; `license.js` checks a signed key without a server.
- **`src/domain/`** has the rules and `parseState()`, the only entry for stored data.
- **`src/ui/kit/`** is the frame: `app.js` (routes in the hash, license, navigation), `store.js` (one localStorage key per app),
  `widgets.js` (fields and dialogs), `files.js` (download and share, in the browser and in Android).
- **`src/ui/screens/`**: each screen is a function that receives the context and returns an element. To change something:
  `context.store.update(state => …)` and then `context.render()` or `context.go('route')`.
- **`src/site/`** turns `content/` into pages. `scripts/` touches disk, network and Chrome.

## This product

| Module | What it does |
| --- | --- |
| `src/domain/state.js` | Limits, `parseState()`, colors, and what is remembered of clients and catalog |
| `src/domain/quotes.js` | Totals, validity, status, art. 40 reminder, Pix charge, errors of the form |
| `src/domain/receipts.js` | Balance of a quote, kind of receipt, errors |
| `src/domain/words.js` | Amount in words |
| `src/domain/messages.js` | Texts for WhatsApp and the sentences the receipt PDF reuses |
| `src/domain/documents.js` | PDF of the quote and of the receipt, over `createReport()` |
| `src/domain/summary.js`, `example.js` | Month in numbers; fictitious data that enters and leaves |
| `src/ui/product.js` | Navigation and screens, used by `main.js` and by the tests |
| `src/ui/screens/quote-form.js`, `quote-items.js` | Form of the quote. Each change is stored in `state.draft` |
| `src/css/product.css` | Pieces of this product, imported by `theme.css` |

State: `{ business, clients, catalog, quotes, receipts, lastQuote, lastReceipt, draft }`. A quote keeps a copy of the client
and of the items, so changing a record does not rewrite a document already sent. A receipt points to its quote by `quoteId`;
when the quote is erased, `parseState()` clears the link and the receipt stays.

## Where to put new code

| Change | Place |
| --- | --- |
| Rule or calculation | `src/domain/` |
| Screen | `src/ui/screens/`, registered in `src/ui/main.js` |
| PDF of the product | `src/domain/`, with `createReport()` |
| Guide or page | a file in `content/guides/` or `content/pages/` |
| Color, font | `src/css/theme.css` |
| Something every sibling project would use | `src/core/` or `src/ui/kit/`, in all of them |

## Decisions

- **No framework and no bundler**: the browser loads ES modules directly and the service worker keeps them on the device.
- **localStorage instead of a server**: nothing to pay, nothing to invade, works without signal. The price is that backup is up
  to the person, so the app reminds them.
- **PDF made by hand**: it is the same in the browser and in Android, where `window.print()` does not exist.
- **CSP through `<meta>`**: it is what GitHub Pages allows; `deploy/nginx.conf` brings the headers for a VPS.

## References

- [Node.js 22: test runner](https://nodejs.org/docs/latest-v22.x/api/test.html)
- [MDN: JavaScript modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules)
- [web.dev: strict CSP](https://web.dev/articles/strict-csp)
- [GitHub: secure use of Actions](https://docs.github.com/en/actions/reference/security/secure-use)
