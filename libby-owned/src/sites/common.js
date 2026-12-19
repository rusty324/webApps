// Shared helpers for the per-site readers (amazon.js, audible.js).
// A site reader is { name, test(location), collect(document) } where collect
// returns records:
//   { anchor, container, title, authors, narrators, type, ids, formatLinks }
// anchor: element the badge goes after; container: the whole listing (the
// generic text scan skips it); formatLinks: [{ el, type }] for per-format marks;
// primary: the book the page is about (its other mentions on the page are not
// badged again).
(function (root) {
  'use strict';
  const NS = (root.LibbyOwned = root.LibbyOwned || {});
  NS.sites = NS.sites || [];

  const FORMAT_PATTERNS = [
    [/audible|audiobook|audio cd|mp3 cd|preloaded digital audio/i, 'audiobook'],
    [/kindle|ebook|e-book/i, 'ebook'],
    [/paperback|hardcover|hardback|mass market|board book|library binding|spiral|leather|loose leaf|flexibound|textbook binding|bunko|tankobon/i, 'physical'],
  ];

  // "Kindle Edition", "Paperback – May 4, 2021", "Audible Audiobook" -> type
  function formatOf(text) {
    const t = String(text || '');
    const hit = FORMAT_PATTERNS.find(([re]) => re.test(t));
    return hit ? hit[1] : null;
  }

  // Visible-ish text of an element: skips <script>/<style> (Amazon puts a
  // script inside its Audiobook format button) and our own badges.
  function text(el) {
    if (!el) return '';
    const parts = [];
    const w = el.ownerDocument.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const p = n.parentElement;
      if (p && p.closest('script, style, noscript, .libby-owned-badge')) continue;
      parts.push(n.nodeValue);
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  // "by Andy Weir and Ray Porter | May 4, 2021" -> ["Andy Weir", "Ray Porter"]
  function namesFromByline(s) {
    const body = String(s || '')
      .replace(/^\s*(by|written by|narrated by|by:|narrated by:)\s*/i, '')
      .split('|')[0];
    return body
      .split(/\s*,\s*|\s+and\s+|\s*&\s*/i)
      .map((n) => n.replace(/\((author|narrator|editor|illustrator|translator|foreword|introduction)[^)]*\)/gi, '').trim())
      .filter((n) => n && !/^(et al\.?|others|\d.*)$/i.test(n));
  }

  const uniq = (a) => [...new Set(a.filter(Boolean))];

  function asinFromUrl(url) {
    const m = String(url || '').match(/\/(?:dp|gp\/product|pd(?:\/[^/?#]+)?)\/([A-Z0-9]{10})(?=[/?#]|$)/i);
    return m ? m[1].toUpperCase() : null;
  }

  NS.siteUtil = { formatOf, text, namesFromByline, uniq, asinFromUrl };
  if (typeof module === 'object' && module.exports) module.exports = NS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
