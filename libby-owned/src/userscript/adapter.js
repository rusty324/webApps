// Userscript stand-in for the few chrome.* APIs the content script uses.
// Values live in the userscript manager's storage (GM.getValue / GM.setValue,
// or the older GM_* functions), stored as JSON strings for portability.
// Defines `chrome` and `LibbyOwnedUI` in the bundle's scope; the build wraps
// everything in one function, so the page's own `chrome` is never touched.
/* global GM, GM_getValue, GM_setValue, GM_deleteValue, __VERSION__ */
const LibbyOwnedUI = { onBadgeCount: () => {} };

const chrome = (() => {
  const gm = (() => {
    if (typeof GM !== 'undefined' && GM.getValue) {
      return { get: (k) => GM.getValue(k), set: (k, v) => GM.setValue(k, v), del: (k) => GM.deleteValue(k) };
    }
    if (typeof GM_getValue === 'function') {
      return { get: async (k) => GM_getValue(k), set: async (k, v) => GM_setValue(k, v), del: async (k) => GM_deleteValue(k) };
    }
    // No userscript storage: per-site localStorage (each site needs its own import).
    const p = 'libby-owned:';
    return {
      get: async (k) => localStorage.getItem(p + k),
      set: async (k, v) => localStorage.setItem(p + k, v),
      del: async (k) => localStorage.removeItem(p + k),
    };
  })();

  const listeners = [];
  const fire = (changes) => listeners.forEach((fn) => fn(changes, 'local'));
  const parse = (v) => {
    if (v == null) return undefined;
    if (typeof v !== 'string') return v;
    try {
      return JSON.parse(v);
    } catch (e) {
      return undefined;
    }
  };

  return {
    runtime: {
      lastError: undefined,
      getManifest: () => ({ version: __VERSION__ }),
      sendMessage(msg, cb) {
        if (msg && msg.type === 'badges') LibbyOwnedUI.onBadgeCount(msg.count);
        if (cb) cb();
      },
    },
    storage: {
      local: {
        get(keys, cb) {
          const ks = Array.isArray(keys) ? keys : [keys];
          Promise.all(ks.map((k) => gm.get(k))).then((vals) => {
            const out = {};
            ks.forEach((k, i) => {
              const v = parse(vals[i]);
              if (v !== undefined) out[k] = v;
            });
            cb(out);
          });
        },
        set(obj, cb) {
          const changes = {};
          Promise.all(
            Object.entries(obj).map(([k, v]) => {
              changes[k] = { newValue: v };
              return gm.set(k, JSON.stringify(v));
            })
          ).then(() => {
            if (cb) cb();
            fire(changes);
          });
        },
        remove(keys, cb) {
          const ks = Array.isArray(keys) ? keys : [keys];
          Promise.all(ks.map((k) => gm.del(k))).then(() => {
            if (cb) cb();
            fire(Object.fromEntries(ks.map((k) => [k, { newValue: undefined }])));
          });
        },
      },
      onChanged: { addListener: (fn) => listeners.push(fn) },
    },
  };
})();
