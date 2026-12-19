const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');
const { build, OUT } = require('../scripts/build-userscript.js');

test('dist userscript is up to date (run npm run build:userscript)', () => {
  assert.equal(fs.readFileSync(OUT, 'utf8'), build());
});

test('userscript is valid JavaScript with a complete header and no placeholders', () => {
  const code = build();
  new vm.Script(code);
  assert.match(code, /^\/\/ ==UserScript==[\s\S]*@match\s+https:\/\/libbyapp\.com\/\*[\s\S]*@match\s+https:\/\/www\.amazon\.com\/\*[\s\S]*@match\s+https:\/\/www\.audible\.com\/\*[\s\S]*\/\/ ==\/UserScript==/);
  assert.doesNotMatch(code, /__VERSION__|__PAGE_HOOK__|__CONTENT_CSS__/);
  const version = JSON.parse(fs.readFileSync(require.resolve('../manifest.json'), 'utf8')).version;
  assert.match(code, new RegExp('@version\\s+' + version.replace(/\./g, '\\.')));
});
