# Publishing and selling

## Site (GitHub Pages)

In the repository: Settings → Pages → Source → **GitHub Actions**. Each push to `main` publishes. Own domain later: change
`baseUrl` and `basePath` (empty) in `site.config.json`.

## VPS

`npm run build` also writes `deploy/nginx.conf`. Copy `dist/` to `/var/www/<slug>/` and include the file in the `server` block
that already has HTTPS. They are static files: no process, no database, no open port besides the web server.

## Turning sales on

While something is missing, everything is free and the site says so. Fill in `site.config.json`:

| Field | What it is |
| --- | --- |
| `contactEmail` | Public address for support and privacy |
| `seller` | Name, CPF or CNPJ and address: required by Decree 7,962/2013 from who sells online |
| `pix` (`key`, `name`, `city`) or `checkoutUrl` | Pix straight to you, or a payment page (Hotmart, Kiwify…) that delivers the key |
| `price` | One-time price |
| `licensePublicKey` | Already filled. Its private half stays outside the repository |

These values become public on the site. To create the key of a buyer:

```bash
LICENSE_KEY=<private key file> npm run license -- "Nome do comprador"
```

With Pix, delivery is manual: confirm the payment **in the bank statement** (never by the receipt alone) and answer with the
key. With a payment page, one key can be delivered automatically to every buyer.

## Play Store

1. `npm run build:android && cd android && ./gradlew bundleRelease` → `app/build/outputs/bundle/release/app-release.aab`.
   Needs `android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`), which Git ignores.
2. Images are in `docs/play-store/`; the texts in `docs/play-store/listing.md`.
3. Data safety: no data collected or shared; no permission requested. Privacy policy: `<baseUrl>/privacidade/`.
4. New personal accounts need a closed test with 12 people for 14 days before production.

The Android version shows nothing for sale: Play requires its own billing for digital goods, and the app does not have it.
Increase `versionCode` in `android/app/build.gradle.kts` in each upload.
