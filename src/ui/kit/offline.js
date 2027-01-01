// Registers the service worker, so that the app opens without internet. Loaded by every page of the site.
const base = document.documentElement.dataset.base;
if ('serviceWorker' in navigator && base !== undefined) {
  // Without offline support (private window, blocked storage) the site keeps working online.
  navigator.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` }).catch(() => {});
}
