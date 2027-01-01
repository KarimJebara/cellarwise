// Registers the service worker (secure pages only) so the app can be installed.
if ('serviceWorker' in navigator) {
  // Installing is an extra; the app works without it, so a failed registration is not shown to the user.
  navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
}
