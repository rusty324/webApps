// In-page panel for the userscript (the extension uses its options page
// instead): import / clear the library, debug logging, and a short report on
// what the script found on this page. A small 📚 button opens it.
/* global GM, LibbyOwnedUI, chrome */
(function () {
  'use strict';
  const NS = globalThis.LibbyOwned;
  const HOST_ID = 'libby-owned-ui';
  const SITE_NAMES = { libby: 'Libby', amazon: 'Amazon', audible: 'Audible' };

  let library = null;
  let settings = {};
  let diag = null;
  let ui = null;

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .wrap { --bg: #ffffff; --text: #1d1d1b; --muted: #6b6b66; --border: #deded8; --accent: #2e7d32; --warn: #8a5300; --warn-bg: #fff4e0;
      position: fixed; left: 12px; bottom: 12px; z-index: 2147483647; font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--text); }
    @media (prefers-color-scheme: dark) {
      .wrap { --bg: #212120; --text: #ececea; --muted: #a3a39d; --border: #3a3a37; --accent: #66bb6a; --warn: #ffcc80; --warn-bg: #3a2c12; }
    }
    .fab { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--border); background: var(--bg); font-size: 20px; cursor: pointer;
      box-shadow: 0 2px 8px rgba(0,0,0,.2); opacity: .85; position: relative; padding: 0; }
    .fab:hover { opacity: 1; }
    .count { position: absolute; top: -4px; right: -6px; min-width: 18px; padding: 0 4px; border-radius: 9px; background: var(--accent); color: #fff;
      font: 600 11px/18px system-ui, sans-serif; }
    .count:empty { display: none; }
    .panel { width: min(340px, calc(100vw - 24px)); max-height: min(560px, calc(100vh - 80px)); overflow: auto; margin-bottom: 8px; padding: 14px 16px;
      background: var(--bg); border: 1px solid var(--border); border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,.25); }
    .panel[hidden] { display: none; }
    header { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; }
    h1 { font-size: 16px; margin: 0; }
    .ver, .muted { color: var(--muted); font-size: 12px; }
    .close { border: 0; background: none; color: var(--muted); font-size: 18px; cursor: pointer; padding: 0 4px; }
    h2 { font-size: 13px; margin: 14px 0 6px; }
    p { margin: 4px 0; }
    .status { font-weight: 600; }
    button.action, label.action { display: inline-block; font: inherit; font-weight: 600; padding: 6px 10px; border-radius: 6px; cursor: pointer;
      border: 1px solid transparent; background: var(--accent); color: #fff; margin: 6px 6px 0 0; }
    button.secondary { background: transparent; color: var(--text); border-color: var(--border); }
    input[type=file] { display: none; }
    ul { list-style: none; margin: 6px 0 0; padding: 0; }
    li { margin-top: 4px; font-size: 13px; }
    li.bad { background: var(--warn-bg); color: var(--warn); padding: 4px 8px; border-radius: 6px; }
    li.ok { color: var(--muted); }
    .check { display: flex; gap: 6px; align-items: flex-start; margin-top: 6px; font-size: 13px; }
    .check input { margin-top: 3px; }
  `;

  function el(tag, attrs, ...children) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const c of children) e.append(c);
    return e;
  }

  function mount() {
    if (ui || !document.body) return;
    const host = el('div', { id: HOST_ID });
    const root = host.attachShadow({ mode: 'open' });
    const file = el('input', { type: 'file', accept: '.csv,.tsv,.txt,.json,application/json,text/csv' });
    file.addEventListener('change', () => {
      if (file.files[0]) importFile(file.files[0]);
      file.value = '';
    });
    const debug = el('input', { type: 'checkbox' });
    debug.addEventListener('change', () => saveSettings({ debug: debug.checked }));
    const hide = el('input', { type: 'checkbox' });
    hide.addEventListener('change', () => saveSettings({ hideButton: hide.checked }));
    ui = {
      host,
      fab: el('button', { class: 'fab', title: 'Libby Owned', onclick: () => toggle() }, '📚'),
      count: el('span', { class: 'count' }),
      panel: el('div', { class: 'panel', hidden: '' }),
      status: el('p', { class: 'status' }),
      messages: el('ul'),
      page: el('ul'),
      debug,
      hide,
    };
    ui.fab.append(ui.count);
    ui.panel.append(
      el('header', {}, el('h1', {}, 'Libby Owned ', el('span', { class: 'ver' }, 'v' + chrome.runtime.getManifest().version)), el('button', { class: 'close', title: 'Close', onclick: () => toggle(false) }, '×')),
      ui.status,
      el('label', { class: 'action' }, 'Import CSV or JSON…', file),
      el('button', { class: 'action secondary', onclick: clearLibrary }, 'Clear'),
      ui.messages,
      el('h2', {}, 'This page'),
      ui.page,
      el('h2', {}, 'Settings'),
      el('label', { class: 'check' }, debug, 'Debug logging in the browser console'),
      el('label', { class: 'check' }, hide, 'Hide the 📚 button (reopen by adding #libby-owned to the page address, or from your userscript manager’s menu)')
    );
    root.append(el('style', {}, CSS), el('div', { class: 'wrap' }, ui.panel, ui.fab));
    document.body.append(host);
    render();
  }

  function toggle(open) {
    if (!ui) return;
    const show = open == null ? ui.panel.hidden : open;
    ui.panel.hidden = !show;
    applyVisibility();
  }

  function applyVisibility() {
    if (!ui) return;
    ui.fab.style.display = settings.hideButton && ui.panel.hidden ? 'none' : '';
  }

  function saveSettings(patch) {
    settings = Object.assign({}, settings, patch);
    chrome.storage.local.set({ settings });
    applyVisibility();
  }

  function list(ul, lines) {
    ul.textContent = '';
    for (const { text, ok } of lines) ul.append(el('li', { class: ok ? 'ok' : 'bad' }, text));
  }

  function render() {
    if (!ui) return;
    const entries = (library && library.entries) || [];
    if (!entries.length) ui.status.textContent = 'No library imported yet.';
    else {
      const s = library.stats || {};
      const parts = [[s.audiobooks, 'audiobook'], [s.ebooks, 'ebook'], [s.physical, 'physical']].filter(([n]) => n).map(([n, l]) => `${n} ${l}`);
      ui.status.textContent = `${entries.length} titles${parts.length ? ' (' + parts.join(', ') + ')' : ''} from ${library.sourceName}`;
    }
    ui.debug.checked = !!settings.debug;
    ui.hide.checked = !!settings.hideButton;
    list(ui.page, pageReport());
    applyVisibility();
  }

  // Short version of the extension's diagnostics, for this page only.
  function pageReport() {
    const out = [];
    if (!diag) return [{ text: 'Not scanned yet.', ok: true }];
    const site = SITE_NAMES[diag.site] || diag.site;
    const s = diag.lastScan;
    if (!diag.libraryTitles) out.push({ text: 'Import a library to start.' });
    if (diag.errors && diag.errors.length) out.push({ text: 'Errors: ' + diag.errors.join(' | ') });
    if (diag.site === 'libby') {
      out.push(
        diag.hookAlive
          ? { text: diag.captured ? `Read ${diag.captured} book record(s) from Libby.` : 'Libby data hook running; no book data seen yet.', ok: !!diag.captured }
          : { text: 'Libby data hook is blocked here, so formats can’t be told apart; titles are matched by title + author only.' }
      );
    } else if (s) {
      out.push(s.listings ? { text: `${site}: recognized ${s.listings} book listing(s).`, ok: true } : { text: `${site}: no book listings recognized on this page; only exact title + author matches are marked.` });
    }
    if (s) out.push({ text: `${s.badges} badge(s) on this page.`, ok: true });
    return out;
  }

  async function importFile(f) {
    let parsed;
    try {
      parsed = NS.parseLibrary(await f.text(), f.name);
    } catch (e) {
      list(ui.messages, [{ text: e.message }]);
      return;
    }
    library = { entries: parsed.entries, stats: parsed.stats, sourceName: f.name, importedAt: Date.now() };
    chrome.storage.local.set({ library }, () => {
      const cols = Object.entries(parsed.columns).map(([k, h]) => `${k} ← “${h}”`).join(', ');
      list(ui.messages, [{ text: 'Imported. Columns used: ' + cols, ok: true }, ...parsed.warnings.map((text) => ({ text }))]);
      render();
    });
  }

  function clearLibrary() {
    if (!library || !confirm('Remove the imported library?')) return;
    chrome.storage.local.remove('library', () => {
      library = null;
      list(ui.messages, []);
      render();
    });
  }

  LibbyOwnedUI.onBadgeCount = (n) => {
    if (ui) ui.count.textContent = n ? String(n) : '';
  };

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.library) library = changes.library.newValue || null;
    if (changes.settings) settings = changes.settings.newValue || {};
    if (changes.diag) diag = changes.diag.newValue || null;
    render();
  });

  function start() {
    chrome.storage.local.get(['library', 'settings'], (d) => {
      library = d.library || null;
      settings = d.settings || {};
      mount();
      if (location.hash === '#libby-owned') toggle(true);
    });
    window.addEventListener('hashchange', () => location.hash === '#libby-owned' && toggle(true));
    if (typeof GM !== 'undefined' && typeof GM.registerMenuCommand === 'function') {
      GM.registerMenuCommand('Open Libby Owned panel', () => toggle(true));
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
