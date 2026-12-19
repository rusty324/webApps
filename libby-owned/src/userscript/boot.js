// Userscript start-up, before the content script: badge styles, and on Libby
// the network hook, which must run in the page itself. A <script> element is
// the only way a userscript in the content scope can do that; if Libby's
// Content-Security-Policy blocks it, the content script falls back to
// title + author matching (the panel reports this).
/* global __PAGE_HOOK__, __CONTENT_CSS__ */
(function () {
  'use strict';
  function inject() {
    const root = document.head || document.documentElement;
    if (location.hostname === 'libbyapp.com') {
      try {
        const s = document.createElement('script');
        s.textContent = __PAGE_HOOK__;
        root.appendChild(s);
        s.remove();
      } catch (e) {
        console.warn('[Libby Owned] could not start the Libby data hook', e);
      }
    }
    const style = document.createElement('style');
    style.textContent = __CONTENT_CSS__;
    root.appendChild(style);
  }
  // At document-start the <html> element may not exist yet. It appears before
  // any of the page's own scripts run, so the hook is still in time.
  if (document.documentElement) inject();
  else {
    new MutationObserver((_, obs) => {
      if (!document.documentElement) return;
      obs.disconnect();
      inject();
    }).observe(document, { childList: true });
  }
})();
