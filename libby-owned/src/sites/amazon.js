// Reads book listings from amazon.com: product pages and search results.
// Everything else on Amazon (carousels, lists) is left to the generic text scan.
(function (root) {
  'use strict';
  const NS = (root.LibbyOwned = root.LibbyOwned || {});
  const { formatOf, text, namesFromByline, uniq, asinFromUrl } = NS.siteUtil;

  // Contributors in the product-page byline: <span class="author"><a>Name</a>
  // <span class="contribution">(Author)</span></span>
  function byline(root) {
    const authors = [];
    const narrators = [];
    for (const el of root.querySelectorAll('#bylineInfo .author, #bylineInfo_feature_div .author')) {
      const name = text(el.querySelector('a.a-link-normal, a, .contributorNameID')) || text(el).replace(/\(.*$/, '');
      const role = text(el.querySelector('.contribution')).toLowerCase();
      if (!name) continue;
      if (/narrator|reader|performer/.test(role)) narrators.push(name);
      else if (!role || /author/.test(role)) authors.push(name);
    }
    return { authors: uniq(authors), narrators: uniq(narrators) };
  }

  function isbnsOn(doc) {
    const blob = text(doc.querySelector('#detailBullets_feature_div, #rpi-attribute-book_details-isbn13, #rich_product_information, #productDetailsTable'));
    return [...blob.matchAll(/ISBN-1[03]\s*:?\s*([\d-]{10,17}X?)/gi)].map((m) => m[1]);
  }

  // Swatch ids name the format: tmm-grid-swatch-KINDLE, -AUDIO_DOWNLOAD, -HARDCOVER...
  function swatchType(el) {
    const m = (el.id || '').match(/^tmm-grid-swatch-([A-Z0-9_]+)$/);
    if (!m) return null;
    if (/KINDLE|EBOOK/.test(m[1])) return 'ebook';
    if (/AUDIO|MP3/.test(m[1])) return 'audiobook';
    return /OTHER|UNKNOWN/.test(m[1]) ? null : 'physical';
  }

  // Format swatches ("Kindle $9.99", "Audiobook $0.00 with membership", "Paperback ...").
  function swatches(doc) {
    const out = [];
    const all = [...doc.querySelectorAll('#tmmSwatches .swatchElement, #tmmSwatches [id^="tmm-grid-swatch"], #tmmSwatches .a-button')];
    // Outermost swatch only: an <li class="swatchElement"> also contains an .a-button.
    for (const el of all.filter((e) => !all.some((o) => o !== e && o.contains(e)))) {
      const label =
        el.querySelector('.slot-title') ||
        el.querySelector('.a-button-text > span:first-child') ||
        el.querySelector('.a-button-text') ||
        el;
      const type = swatchType(el) || formatOf(text(label).slice(0, 40));
      if (!type) continue;
      const selected = el.matches('.selected, .a-button-selected') || !!el.querySelector('.a-button-selected');
      out.push({ el: label, type, selected });
    }
    return out;
  }

  function productPage(doc) {
    const titleEl = doc.querySelector('#productTitle, #ebooksProductTitle');
    if (!titleEl || !text(titleEl)) return [];
    const { authors, narrators } = byline(doc);
    const formats = swatches(doc);
    const subtitle = text(doc.querySelector('#productSubtitle, #subtitle'));
    const selected = formats.find((f) => f.selected);
    const type = formatOf(subtitle) || (selected && selected.type) || null;
    // Only books: an "(Author)" byline or a book format somewhere on the page.
    if (!authors.length && !type && !formats.length) return [];
    const asin = (doc.querySelector('input#ASIN, input[name="ASIN"]') || {}).value || asinFromUrl(location.href);
    return [
      {
        anchor: titleEl,
        container: doc.querySelector('#centerCol, #ppd') || titleEl.parentElement,
        title: text(titleEl),
        authors,
        narrators,
        type,
        ids: uniq([asin, ...isbnsOn(doc)]),
        primary: true,
        formatLinks: formats.filter((f) => !f.selected),
      },
    ];
  }

  function searchResults(doc) {
    const out = [];
    for (const card of doc.querySelectorAll('[data-component-type="s-search-result"][data-asin]')) {
      const h2 = card.querySelector('h2');
      if (!h2) continue;
      const title = (h2.getAttribute('aria-label') || text(h2)).replace(/^sponsored( ad)?\s*[-–:]\s*/i, '');
      // Author line: "by Andy Weir | May 4, 2021"
      const by = [...card.querySelectorAll('.a-row')].map(text).find((t) => /^by\s/i.test(t));
      const formatLinks = [];
      for (const a of card.querySelectorAll('a')) {
        if (a.contains(h2)) continue; // the title link
        const t = text(a);
        if (t.length > 40) continue;
        const type = formatOf(t);
        if (type && !formatLinks.some((f) => f.el === a)) formatLinks.push({ el: a, type });
      }
      if (!formatLinks.length) continue; // not a book
      out.push({
        anchor: h2,
        container: card,
        title,
        authors: namesFromByline(by),
        narrators: [],
        type: null,
        ids: uniq([card.getAttribute('data-asin')]),
        formatLinks,
      });
    }
    return out;
  }

  NS.sites.push({
    name: 'amazon',
    test: (loc) => /(^|\.)amazon\.com$/.test(loc.hostname),
    collect: (doc) => [...productPage(doc), ...searchResults(doc)],
  });
  if (typeof module === 'object' && module.exports) module.exports = NS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
