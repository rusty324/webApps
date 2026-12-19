// Reads audiobook listings from audible.com: product pages (from their
// schema.org JSON, falling back to the visible byline) and search/list results.
(function (root) {
  'use strict';
  const NS = (root.LibbyOwned = root.LibbyOwned || {});
  const { text, namesFromByline, uniq, asinFromUrl } = NS.siteUtil;

  const names = (v) =>
    (Array.isArray(v) ? v : v ? [v] : [])
      .map((x) => (typeof x === 'string' ? x : x && x.name))
      .filter((n) => typeof n === 'string' && n.trim())
      .map((n) => n.trim());

  function jsonScripts(doc, selector) {
    const out = [];
    for (const s of doc.querySelectorAll(selector)) {
      try {
        const j = JSON.parse(s.textContent);
        const stack = [j];
        while (stack.length) {
          const n = stack.pop();
          if (Array.isArray(n)) stack.push(...n);
          else if (n && typeof n === 'object') {
            out.push(n);
            if (n['@graph']) stack.push(n['@graph']);
          }
        }
      } catch (e) {
        /* not JSON */
      }
    }
    return out;
  }

  function productPage(doc) {
    const asin = asinFromUrl(location.href);
    if (!/\/pd\//.test(location.pathname)) return [];
    const h1 = doc.querySelector('h1[slot="title"], adbl-title-lockup h1, h1.bc-heading, h1');
    if (!h1) return [];
    let title = text(h1);
    let authors = [];
    let narrators = [];
    // schema.org data: { "@type": "Audiobook", name, author: [...], readBy: [...] }
    const ld = jsonScripts(doc, 'script[type="application/ld+json"]').find((o) => /audiobook|book|product/i.test(String(o['@type'])) && (o.author || o.readBy));
    if (ld) {
      title = ld.name || title;
      authors = names(ld.author);
      narrators = names(ld.readBy);
    }
    // Newer pages also embed { authors: [...], narrators: [...] } for their metadata component.
    if (!authors.length) {
      const meta = jsonScripts(doc, 'adbl-product-metadata script[type="application/json"]').find((o) => o.authors || o.narrators);
      if (meta) {
        authors = names(meta.authors);
        narrators = names(meta.narrators);
      }
    }
    // Older layout: <li class="authorLabel">By: <a>...</a></li>
    if (!authors.length) {
      authors = uniq([...doc.querySelectorAll('li.authorLabel a, .authorLabel a')].map(text));
      narrators = uniq([...doc.querySelectorAll('li.narratorLabel a, .narratorLabel a')].map(text));
    }
    return [
      {
        anchor: h1,
        container: h1.parentElement,
        title: String(title).trim(),
        authors,
        narrators,
        type: 'audiobook',
        ids: uniq([asin, ld && (ld.productID || ld.sku || ld.isbn)]),
        primary: true,
        formatLinks: [],
      },
    ];
  }

  function listResults(doc) {
    const out = [];
    for (const item of doc.querySelectorAll('li.productListItem, .adbl-library-content-row, [data-widget="productList"] > li')) {
      const titleEl = item.querySelector('h3 a, h2 a, .bc-heading a, h3, h2');
      if (!titleEl || !text(titleEl)) continue;
      const anchor = titleEl.closest('h2, h3') || titleEl;
      const link = item.querySelector('a[href*="/pd/"]');
      let authors = uniq([...item.querySelectorAll('.authorLabel a')].map(text));
      let narrators = uniq([...item.querySelectorAll('.narratorLabel a')].map(text));
      if (!authors.length) authors = namesFromByline(text(item.querySelector('.authorLabel')));
      if (!narrators.length) narrators = namesFromByline(text(item.querySelector('.narratorLabel')));
      out.push({
        anchor,
        container: item,
        title: text(titleEl),
        authors,
        narrators,
        type: 'audiobook',
        ids: uniq([item.getAttribute('data-asin'), (item.querySelector('[data-asin]') || { getAttribute: () => null }).getAttribute('data-asin'), link && asinFromUrl(link.getAttribute('href'))]),
        formatLinks: [],
      });
    }
    return out;
  }

  NS.sites.push({
    name: 'audible',
    test: (loc) => /(^|\.)audible\.com$/.test(loc.hostname),
    collect: (doc) => [...productPage(doc), ...listResults(doc)],
  });
  if (typeof module === 'object' && module.exports) module.exports = NS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
