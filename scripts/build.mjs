#!/usr/bin/env node
// build.mjs: bundles the new application (app/src) into ONE offline, self-contained HTML file (CR-0006, D-025).
//
//   node scripts/build.mjs [--out <file>] [--channel preview|release]
//                                                default app/dist/index.html (git-ignored), channel preview
//
// What it does, in order:
//   1. esbuild bundles app/src/main.tsx (TypeScript and Preact JSX) into one IIFE script, readable (not minified).
//      An import of "vendor:<name>" names a library listed in app/vendor/MANIFEST.json, or one of its aliases (a
//      second global the same file defines, such as JSZip inside PptxGenJS): the library is inlined, as its own
//      <script> ahead of the app and in manifest order, ONLY when a bundled module imports it, after its SHA-256 is
//      verified. A vendored file cannot be edited, so it meets the HTML parsing rule only (assertInlineSafe); the
//      app script meets the strict one.
//   2. The stylesheet is the design tokens (app/src/config/tokens.json, as CSS custom properties) followed by
//      app/src/ui/shell.css, inlined in one <style>.
//   3. The navigation is written as static HTML: the nine section tabs of app/src/config/sections.json, and the MF
//      Screener link of app/src/config/links.json (D-027) at the right of the masthead (D-037), so the one remote URL
//      sits in one static anchor.
//   4. Data blocks are non-executable <script type="application/json"> elements with "<" escaped: build-info
//      (channel, buildId, and every library with its version, licence and the SHA-256 of its vendored file),
//      third-party-licences (the licence texts) and one refdata-<NAME> block per entry of REFDATA_BLOCKS (the
//      generated reference data, whole, read by app/src/data/refdata.ts; architecture §17.2, §19). Data blocks are
//      not hashed into the build id or the CSP, so a monthly data change leaves both unchanged: the build id names
//      the code, not the data. The data's provenance is VINTAGE.json (each file's SHA-256 and the data month), carried
//      in the page as the refdata-VINTAGE block.
//   5. A Content-Security-Policy meta tag, the first element of <head>, allows exactly the inline scripts and the
//      style element by their SHA-256 and forbids every connection (connect-src 'none').
//   6. The channel (W-189): 'preview' (the default) gives the page as the template has it. 'release' gives the same page
//      without the preview banner and the subtitle of the masthead, with the title "Centricity Portfolio Review"
//      (releaseTemplate), and writes "release" in build-info; the app reads it there (app/src/main.tsx stampOf). The
//      scripts are the same in both channels, so the build id is too.
// The output is deterministic: the same inputs give a byte-identical file (no dates, no absolute paths, sorted
// lists). It also writes build-manifest.json beside the output (sizes, hashes, libraries; no timestamps).
// scripts/validation/check-next.mjs then checks the built file's invariants.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..');

export const DEFAULTS = Object.freeze({
  entry: 'app/src/main.tsx',
  template: 'app/index.template.html',
  css: 'app/src/ui/shell.css',
  tokens: 'app/src/config/tokens.json',
  sections: 'app/src/config/sections.json',
  links: 'app/src/config/links.json',
  vendorManifest: 'app/vendor/MANIFEST.json',
  out: 'app/dist/index.html',
});

/**
 * The reference-data blocks embedded in the page, in page order: [block name, file]. The page carries each file
 * whole as <script type="application/json" id="refdata-<NAME>">. Keep in step with BLOCK_NAMES in
 * app/src/data/refdata.ts (tests/next/refdata-blocks.test.mjs checks both). Values: NB-04 (M3b); the matcher's blocks:
 * NB-02 (format agreed 26 Nov 2026).
 */
export const REFDATA_BLOCKS = Object.freeze([
  ['MF_PERF', 'data/refdata/MF_PERF.json'],
  ['MF_PERF_DIRECT', 'data/refdata/MF_PERF_DIRECT.json'],
  ['SIF_PERF', 'data/refdata/SIF_PERF.json'],
  ['SIF_PERF_DIRECT', 'data/refdata/SIF_PERF_DIRECT.json'],
  ['BENCH_RET', 'data/refdata/BENCH_RET.json'],
  ['PA_BENCH', 'data/refdata/PA_BENCH.json'],
  ['STOCK_RET', 'data/refdata/STOCK_RET.json'],
  ['VINTAGE', 'data/refdata/VINTAGE.json'],
  // the matcher's (NB-02, M2.1 wiring)
  ['AIF_PERF', 'data/refdata/AIF_PERF.json'],
  ['PMS_PERF', 'data/refdata/PMS_PERF.json'],
  ['FUND_RANKS_CODES', 'data/refdata/FUND_RANKS_CODES.json'],
  ['PRODUCT_CLASS_RULES', 'data/refdata/PRODUCT_CLASS_RULES.json'],
  ['OWNER_FUND_ALIASES', 'data/owner/fund-aliases.json'],
  // the look-through's (M4b V3, W-29: about 6.3 MB, agreed by the Moderator)
  ['EQUITY_ANALYTICS', 'data/refdata/EQUITY_ANALYTICS.json'],
  ['HYBRID_ANALYTICS', 'data/refdata/HYBRID_ANALYTICS.json'],
  ['DEBT_ANALYTICS', 'data/refdata/DEBT_ANALYTICS.json'],
  ['STOCK_INFO', 'data/refdata/STOCK_INFO.json'],
  ['HYBRID_ROWS', 'data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json'],
  ['RATING_MAP', 'data/owner/rating-map.json'],
  // section 8 and the C-04 slides (W-171)
  ['MARKET_UPDATE', 'data/refdata/MARKET_UPDATE.json'],
  // section 9's Portfolio Cost and C-25 (W-175)
  ['MF_ER_TABLE', 'data/refdata/MF_ER_TABLE.json'],
  // section 5's MF Analysis, C-18 and C-19 (W-181)
  ['MF_RISK', 'data/refdata/MF_RISK.json'],
  ['MF_BENCHMARKS', 'data/refdata/MF_BENCHMARKS.json'],
  // the AI Analyst's fund-manager history (W-178; the live page embeds it; MF_RISK above)
  ['FUND_MGR', 'data/refdata/FUND_MGR.json'],
  ['FUND_MGR_META', 'data/refdata/FUND_MGR_META.json'],
]);

/** The folders a refdata block file may come from (directly inside one of them), relative to the repository. The vendor
 * rows folder holds generated public vendor data only (its README); without it the hybrid rulings of 3 Dec 2026 cannot apply
 * (W-29: 50 of 244 hybrid records would count their two sleeves above 100). */
export const REFDATA_DIRS = Object.freeze(['data/refdata', 'data/owner', 'data/refdata/vendor-rows']);

/**
 * The refdata-<NAME> data blocks for a list of [name, file]. Each file must be a .json file directly inside one of
 * `dirs` (relative to `root`): the page carries only the generated reference data and the owner's tables, never a
 * file from elsewhere in the repository (ARC-03 R1, 26 Nov 2026).
 */
export function refdataBlocks(list, root, dirs = REFDATA_DIRS) {
  const seen = new Set();
  return list.map(([name, file]) => {
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(name) || seen.has(name)) throw new Error(`refdata block name "${name}" is not a unique plain name`);
    seen.add(name);
    const absFile = path.resolve(root, file);
    const inside = dirs.some((d) => {
      const rel = path.relative(path.resolve(root, d), absFile);
      return rel !== '' && !path.isAbsolute(rel) && !rel.startsWith('..') && !rel.includes(path.sep) && !rel.includes('/') && rel.endsWith('.json');
    });
    if (!inside) throw new Error(`refdata block "${name}": ${file} is not a .json file directly inside ${dirs.join(' or ')}`);
    const value = JSON.parse(fs.readFileSync(absFile, 'utf8'));
    return jsonBlock(`refdata-${name}`, value);
  });
}

/** The fixed policy; script-src and style-src are filled with the hashes of the inline elements. */
export function cspFor(scriptHashes, styleHashes) {
  const list = (hashes) => hashes.map((h) => `'sha256-${h}'`).join(' ');
  return [
    "default-src 'none'",
    `script-src ${list(scriptHashes)}`,
    `style-src ${list(styleHashes)}`,
    'img-src data: blob:',
    "connect-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "manifest-src 'none'",
  ].join('; ');
}

/** SHA-256 of a string's UTF-8 bytes, base64 (the CSP hash form). */
export function cspHash(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('base64');
}

const sha256Hex = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** JSON for a <script type="application/json"> block: "<", ">", "&" and the JS line separators escaped. */
export function jsonBlock(id, value) {
  const json = JSON.stringify(value)
    .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<script type="application/json" id="${escapeHtml(id)}">${json}</script>`;
}

/**
 * Refuses script or style text that would end its element early or open an HTML comment state.
 * App code and styles keep the strict rule: no "</script" (or "</style"), and for a script neither "<!--" nor
 * "<script". A vendored library is copied byte for byte and cannot be edited (D-038), so for it the rule is the
 * HTML parsing rule itself: "</script" always ends the element and is refused; "<!--" alone is harmless, but
 * "<!--" followed later by "<script" puts the parser in the double-escaped state, where the real "</script>" no
 * longer ends the element, so that pair is refused. (SheetJS holds "<!--" and PptxGenJS "<script", never both.)
 */
export function assertInlineSafe(kind, name, text, { vendored = false } = {}) {
  const closer = kind === 'style' ? /<\/style/i : /<\/script/i;
  if (closer.test(text)) throw new Error(`${name}: contains a closing </${kind} sequence; it cannot be inlined`);
  if (kind !== 'script') return;
  if (vendored) {
    const comment = text.indexOf('<!--');
    if (comment >= 0 && /<script/i.test(text.slice(comment + 4))) {
      throw new Error(`${name}: contains "<!--" followed by "<script", which would keep the inline script open`);
    }
    return;
  }
  if (/<!--|<script/i.test(text)) {
    throw new Error(`${name}: contains "<!--" or "<script", which change how an inline script is parsed`);
  }
}

/**
 * The build id: the first 16 hex digits of the SHA-256 over the executable scripts only (never a data block, so the
 * build-info block that carries the id is not part of what it hashes), in page order, each script's UTF-8 text
 * followed by one NUL byte (a script never holds NUL: check-next refuses it).
 */
export function buildIdOf(scriptTexts) {
  const h = crypto.createHash('sha256');
  for (const t of scriptTexts) { h.update(t, 'utf8'); h.update(Buffer.from([0])); }
  return h.digest('hex').slice(0, 16);
}

/** The MF Screener link must be a plain https URL: no credential, no query string, no fragment (D-027). */
export function validateScreenerUrl(url) {
  let u;
  try { u = new URL(url); } catch { throw new Error(`links.json: mfScreener.url is not a URL: ${url}`); }
  if (u.protocol !== 'https:') throw new Error('links.json: mfScreener.url must use https');
  if (u.username || u.password) throw new Error('links.json: mfScreener.url must not carry a credential');
  if (u.search || url.includes('?')) throw new Error('links.json: mfScreener.url must not carry a query string');
  if (u.hash || url.includes('#')) throw new Error('links.json: mfScreener.url must not carry a fragment');
  return url;
}

/**
 * Static navigation: the nine section tabs (in-page links). A section link's accessible name is "<n> <title>"
 * ("1 Uploads and inputs"): a space separates the two spans in the text, and an aria-label states the name, because
 * the link is a flex box and some name computations join its items without one.
 */
export function navHtml(sections) {
  const items = sections.map((s) => `<li><a href="#${escapeHtml(s.id)}" data-section="${escapeHtml(s.id)}"`
    + ` aria-label="${escapeHtml(`${s.n} ${s.title}`)}">`
    + `<span class="nav-num">${escapeHtml(s.n)}</span> <span class="nav-label">${escapeHtml(s.title)}</span></a></li>`);
  return [
    '<nav class="app-nav" aria-label="Sections">',
    '<p class="nav-heading" id="nav-heading">Sections</p>',
    '<ol class="nav-sections" aria-labelledby="nav-heading">',
    ...items,
    '</ol>',
    '</nav>',
  ].join('\n');
}

/** The one external link (D-027): a navigation item at the right of the masthead (D-037). */
export function screenerHtml(link) {
  return [
    '<nav class="app-tools" aria-label="MF Screener">',
    `<a class="nav-external" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer"`
      + ` aria-label="${escapeHtml(link.ariaLabel)}" title="${escapeHtml(link.title)}">${escapeHtml(link.label)}`
      + ' <span aria-hidden="true">&#8599;</span><span class="nav-external-note">Opens in a new tab; sign-in required</span></a>',
    '</nav>',
  ].join('\n');
}

/** CSS custom properties from the design tokens. */
export function tokensCss(tokens) {
  const lines = [`--font: ${tokens.font};`];
  for (const [name, value] of Object.entries(tokens.colour)) {
    if (!/^#[0-9A-Fa-f]{6}$/.test(value)) throw new Error(`tokens.json: colour ${name} is not #RRGGBB: ${value}`);
    lines.push(`--c-${name}: ${value};`);
  }
  return `:root {\n  ${lines.join('\n  ')}\n}\n`;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** Loads the vendor manifest: { name -> entry }, in manifest order. A missing manifest means no vendored library. */
export function loadVendorManifest(file) {
  if (!fs.existsSync(file)) return new Map();
  const raw = readJson(file);
  const map = new Map();
  for (const lib of raw.libraries || []) {
    for (const k of ['name', 'version', 'file', 'sha256', 'global', 'license']) {
      if (!lib[k]) throw new Error(`${file}: library entry without "${k}"`);
    }
    if (map.has(lib.name)) throw new Error(`${file}: library "${lib.name}" listed twice`);
    map.set(lib.name, lib);
  }
  for (const lib of map.values()) {
    for (const a of lib.aliases || []) {
      if (!a || !a.name || !a.global) throw new Error(`${file}: library "${lib.name}" has an alias without "name" or "global"`);
    }
  }
  return map;
}

/**
 * The names a module may import as "vendor:<name>": every library, and every alias, which names another global the
 * same file defines (JSZip, bundled inside PptxGenJS). Map<importName, { lib, global }>.
 */
export function vendorImportNames(manifest) {
  const names = new Map();
  for (const lib of manifest.values()) names.set(lib.name, { lib, global: lib.global });
  for (const lib of manifest.values()) {
    for (const a of lib.aliases || []) {
      if (names.has(a.name)) throw new Error(`vendor manifest: alias "${a.name}" of "${lib.name}" is already a vendored name`);
      names.set(a.name, { lib, global: a.global });
    }
  }
  return names;
}

/**
 * esbuild plugin: resolves "vendor:<name>" (a library or an alias) to the global it names, and records which
 * libraries are used; an alias marks the library whose file defines it.
 */
function vendorPlugin(manifest, used) {
  const names = vendorImportNames(manifest);
  return {
    name: 'vendor',
    setup(build) {
      build.onResolve({ filter: /^vendor:/ }, (args) => {
        const name = args.path.slice('vendor:'.length);
        if (!names.has(name)) {
          return { errors: [{ text: `vendored library "${name}" is not in app/vendor/MANIFEST.json` }] };
        }
        return { path: name, namespace: 'vendor' };
      });
      build.onLoad({ filter: /.*/, namespace: 'vendor' }, (args) => {
        const { lib, global } = names.get(args.path);
        used.add(lib.name);
        return { contents: `export default globalThis[${JSON.stringify(global)}];`, loader: 'js' };
      });
    },
  };
}

/** npm packages bundled into the app script, from esbuild's metafile, with their licence text. */
function bundledPackages(metafile, root) {
  const dirs = new Map(); // package name -> its folder (the nearest node_modules/<name> of a bundled input)
  for (const input of Object.keys(metafile.inputs)) {
    const p = input.replace(/\\/g, '/');
    const re = /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)\//g;
    let m, last = null;
    while ((m = re.exec(p))) last = m;
    if (last && !dirs.has(last[1])) dirs.set(last[1], path.resolve(root, p.slice(0, last.index + last[0].length)));
  }
  return [...dirs.keys()].sort().map((name) => {
    const dir = dirs.get(name);
    const pkg = readJson(path.join(dir, 'package.json'));
    const licFile = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license'].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
    return {
      name,
      version: pkg.version,
      license: pkg.license || null,
      text: licFile ? fs.readFileSync(licFile, 'utf8').replace(/\r\n/g, '\n') : null,
    };
  });
}

/** The build channels; the first is the default. */
export const CHANNELS = Object.freeze(['preview', 'release']);

/** The channel named, or an error for anything that is not one of CHANNELS. */
export function channelOf(value) {
  if (value === undefined) return CHANNELS[0];
  if (typeof value !== 'string' || !CHANNELS.includes(value)) {
    throw new Error(`the channel must be ${CHANNELS.join(' or ')}, not ${JSON.stringify(value) ?? String(value)}`);
  }
  return value;
}

/**
 * The parts of the template a release page leaves out or words otherwise (W-189): [what, the template's text, the release
 * page's]. Each must stand exactly once in the template, so a change of the template cannot leave a preview line behind.
 */
export const RELEASE_EDITS = Object.freeze([
  ['title', '<title>Portfolio Review preview</title>', '<title>Centricity Portfolio Review</title>'],
  ['banner', /^<p class="preview-banner"[^\n]*<\/p>\n/m, ''],
  ['subtitle', '<span class="app-subtitle">New application preview</span>', ''],
]);

/** The template of a release page: RELEASE_EDITS applied, each to exactly one place. */
export function releaseTemplate(html) {
  let out = html;
  for (const [what, from, to] of RELEASE_EDITS) {
    const count = typeof from === 'string' ? out.split(from).length - 1 : (out.match(new RegExp(from.source, `${from.flags}g`)) ?? []).length;
    if (count !== 1) throw new Error(`template: the release page's ${what} edit must match exactly once, it matches ${count} times`);
    out = out.replace(from, () => to);
  }
  return out;
}

function replaceOnce(html, marker, replacement) {
  const token = `<!-- build:${marker} -->`;
  const first = html.indexOf(token);
  if (first < 0 || html.indexOf(token, first + 1) >= 0) {
    throw new Error(`template: placeholder ${token} must appear exactly once`);
  }
  return html.slice(0, first) + replacement + html.slice(first + token.length);
}

/**
 * Builds the page in memory. Every path option is relative to `root` (or absolute).
 * Returns { html, manifest } where manifest is the content of build-manifest.json (without output size or hash).
 */
export async function buildNext(options = {}) {
  const root = path.resolve(options.root || REPO_ROOT);
  const channel = channelOf(options.channel);
  const opt = { ...DEFAULTS, ...options };
  const abs = (p) => path.resolve(root, p);
  // Imported here, not at the top, so that a missing install (npm ci not run) is one clear error at build time.
  const esbuild = await import('esbuild').then((m) => m.default || m, (err) => {
    throw new Error(`esbuild is not installed (${err.code || err.message}): run "npm ci" first`);
  });

  const manifest = loadVendorManifest(abs(opt.vendorManifest));
  const used = new Set();
  const result = await esbuild.build({
    absWorkingDir: root,
    // Paths stay as written (root/node_modules/...), never resolved through a symlink or junction: esbuild names each
    // module in a comment by its path, so a node_modules that is a junction to another folder (a second worktree)
    // would otherwise change the page's bytes (28 Nov 2026; docs/new-build/toolchain.md §4).
    preserveSymlinks: true,
    entryPoints: [opt.entry],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: ['es2022'],
    jsx: 'automatic',
    jsxImportSource: 'preact',
    charset: 'utf8',
    legalComments: 'none',
    minify: false,
    sourcemap: false,
    metafile: true,
    logLevel: 'silent',
    plugins: [vendorPlugin(manifest, used)],
  });
  const appJs = result.outputFiles[0].text;
  assertInlineSafe('script', opt.entry, appJs);

  // Vendored libraries, only those a bundled module imported, in manifest order.
  const vendored = [];
  for (const lib of manifest.values()) {
    if (!used.has(lib.name)) continue;
    const file = path.join(path.dirname(abs(opt.vendorManifest)), lib.file);
    const buf = fs.readFileSync(file);
    const got = sha256Hex(buf);
    if (got !== lib.sha256.toLowerCase()) {
      throw new Error(`vendored ${lib.name}: SHA-256 ${got} does not match MANIFEST.json ${lib.sha256}`);
    }
    const text = buf.toString('utf8');
    assertInlineSafe('script', `vendored ${lib.name}`, text, { vendored: true });
    vendored.push({ lib, text });
  }

  const tokens = readJson(abs(opt.tokens));
  const css = tokensCss(tokens) + fs.readFileSync(abs(opt.css), 'utf8').replace(/\r\n/g, '\n');
  assertInlineSafe('style', opt.css, css);

  const sections = readJson(abs(opt.sections)).sections;
  const link = readJson(abs(opt.links)).mfScreener;
  validateScreenerUrl(link.url);

  const packages = bundledPackages(result.metafile, root);
  const licences = [
    ...packages,
    ...vendored.map(({ lib }) => ({
      name: lib.name, version: lib.version, license: lib.license,
      text: lib.licenseFile
        ? fs.readFileSync(path.join(path.dirname(abs(opt.vendorManifest)), lib.licenseFile), 'utf8').replace(/\r\n/g, '\n')
        : null,
    })),
  ];

  const scripts = [...vendored.map((v) => ({ name: `vendor:${v.lib.name}`, text: v.text })), { name: 'app', text: appJs }];
  // sha256 is the vendored file's (null for an npm package bundled into the app script, such as preact).
  const fileHash = new Map(vendored.map(({ lib }) => [lib.name, lib.sha256.toLowerCase()]));
  const buildInfo = {
    channel,
    buildId: buildIdOf(scripts.map((s) => s.text)),
    libraries: [
      ...packages.map(({ name, version, license }) => ({ name, version, license, sha256: null })),
      ...vendored.map(({ lib }) => ({ name: lib.name, version: lib.version, license: lib.license, sha256: fileHash.get(lib.name) })),
    ],
  };
  const scriptHashes = scripts.map((s) => cspHash(s.text));
  const styleHashes = [cspHash(css)];
  const csp = cspFor(scriptHashes, styleHashes);

  let html = fs.readFileSync(abs(opt.template), 'utf8').replace(/\r\n/g, '\n');
  if (channel === 'release') html = releaseTemplate(html);
  html = replaceOnce(html, 'csp', `<meta http-equiv="Content-Security-Policy" content="${csp}">`);
  html = replaceOnce(html, 'style', `<style>${css}</style>`);
  html = replaceOnce(html, 'nav', navHtml(sections));
  html = replaceOnce(html, 'screener', screenerHtml(link));
  html = replaceOnce(html, 'data', [jsonBlock('build-info', buildInfo), jsonBlock('third-party-licences', licences), ...refdataBlocks(opt.refdata ?? REFDATA_BLOCKS, root, opt.refdataDirs ?? REFDATA_DIRS)].join('\n'));
  html = replaceOnce(html, 'scripts', scripts.map((s) => `<script>${s.text}</script>`).join('\n'));

  return {
    html,
    manifest: {
      csp,
      buildId: buildInfo.buildId,
      scripts: scripts.map((s, i) => ({ name: s.name, bytes: Buffer.byteLength(s.text), sha256: scriptHashes[i] })),
      styles: [{ name: 'shell', bytes: Buffer.byteLength(css), sha256: styleHashes[0] }],
      vendored: vendored.map(({ lib }) => ({ name: lib.name, version: lib.version, sha256: lib.sha256 })),
      bundledPackages: packages.map(({ name, version, license }) => ({ name, version, license })),
      tools: { esbuild: esbuild.version },
    },
  };
}

/** Writes the page and build-manifest.json; returns { file, bytes, sha256 }. */
export function writeBuild({ html, manifest }, outFile) {
  const buf = Buffer.from(html, 'utf8');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, buf);
  const info = { bytes: buf.length, sha256: sha256Hex(buf) };
  const full = { output: path.basename(outFile), ...info, ...manifest };
  fs.writeFileSync(path.join(path.dirname(outFile), 'build-manifest.json'), `${JSON.stringify(full, null, 2)}\n`);
  return { file: outFile, ...info };
}

async function main(argv) {
  let out = DEFAULTS.out;
  let channel;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') out = argv[++i];
    else if (argv[i] === '--channel') {
      channel = argv[++i];
      if (channel === undefined || !CHANNELS.includes(channel)) {
        console.error(`build: --channel must be ${CHANNELS.join(' or ')}`);
        return 2;
      }
    } else if (argv[i] === '--help' || argv[i] === '-h') {
      console.log('Usage: node scripts/build.mjs [--out <file>] [--channel preview|release]');
      return 0;
    } else {
      console.error(`build: unknown argument ${argv[i]}`);
      return 2;
    }
  }
  if (!out) { console.error('build: --out needs a file'); return 2; }
  const outFile = path.resolve(REPO_ROOT, out);
  const built = await buildNext(channel === undefined ? {} : { channel });
  const { bytes, sha256 } = writeBuild(built, outFile);
  console.log(`build: ${path.relative(REPO_ROOT, outFile).replace(/\\/g, '/')}  ${bytes.toLocaleString('en-US')} bytes  SHA-256 ${sha256}`);
  console.log(`build: ${channel === 'release' ? 'channel release; ' : ''}scripts ${built.manifest.scripts.map((s) => s.name).join(', ')}; vendored ${built.manifest.vendored.length ? built.manifest.vendored.map((v) => v.name).join(', ') : 'none'}; build id ${built.manifest.buildId}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (err) => {
    console.error(`build: ${err && err.message ? err.message : err}`);
    process.exitCode = 1;
  });
}
