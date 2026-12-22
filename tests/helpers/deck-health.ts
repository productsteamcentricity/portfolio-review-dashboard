// The health of a PowerPoint package (W-248): a strict, read-only check of a .pptx as zip/XML, run on the decks of both
// dashboards (tests/exports/pptx/deck-health.test.ts). It reads the package with tests/helpers/pptx-package.ts (and its
// CRC-checked unzip) and adds the structural rules of ECMA-376 that a stricter reader (another PowerPoint version, Keynote,
// Google Slides) may enforce where today's PowerPoint opens the file without a word. Each rule is named; a finding is
// "rule: part, where". No Office application is started and the bytes are never written back.
//
// The rules (CHECKS below):
//   zip: no duplicate entry, no zero-length entry, part names in the safe set of OPC (ECMA-376 part 2, 9.1.1: ASCII
//     letters, digits and - . _ ~ / [ ] only, no empty segment, no segment ending in a dot, unique without regard to case);
//   content types: every part has one (its override or its extension's default); no override names a missing part;
//   relationships: every internal target exists; ids unique within each relationships part; every relationship id an XML
//     part uses (any attribute in the relationships namespace: r:embed, r:link, r:id, r:pict, r:dm, r:lo, r:qs, r:cs) is in
//     that part's own relationships;
//   XML: every XML part is well formed (one root, every tag closed in order, nothing outside the markup, attributes quoted,
//     no bare ampersand), every prefix used is declared, and the main parts declare the main namespaces with the right names
//     (presentation, slides, layouts, masters, notes: p, a and r; charts: c, a and r);
//   the presentation: slide ids unique and in 256 to 2147483647; master and layout ids unique and in 2147483648 to
//     4294967295; every slide part listed once;
//   masters and layouts: every slide points to exactly one layout; every layout to exactly one master, and that master's
//     layout list names it; every layout a master lists exists and points back to it;
//   shapes: no duplicate shape id (p:cNvPr/@id) within a slide, a layout, a master or a notes slide;
//   no empty required element: a text body (p:txBody, a:txBody) has a:bodyPr and at least one a:p; a table (a:tbl) has a grid,
//     at least one row, and every row has as many cells as the grid has columns; a picture (p:pic) has a blip (a:blip with
//     r:embed or r:link).
//
// What it does NOT cover: a part's content type is checked for presence only, not for being the right one (a slide typed
// image/png passes); a relationship's type is not checked against its target (pptx-package.ts's FAULTS do that, on the new
// dashboard's decks in ac-20 and other deck tests); a prefix is checked as declared somewhere in the part, not in
// scope at its use; notes slides are not checked to point back to their slides (FAULTS do); it validates no part against
// the full XML schemas (element order, value ranges, required
// attributes beyond the ones above); it does not render a slide, measure text or check that an object lies on the slide;
// it reads embedded chart workbooks only as parts of the deck (their own inner package is checked by pptx-package.ts's
// FAULTS in the deck tests, not here); it does not check digital signatures, custom XML, VBA or ActiveX parts (the decks
// have none); and it cannot prove that any given PowerPoint, Keynote or Google Slides version opens the file without a
// repair prompt: that stays the owner's manual Office acceptance.

import { readPackage, relsPartOf, typeOf, type Package } from './pptx-package.ts';
import { parseXml, all, kid, type XmlNode } from './slide-inventory.ts';

export const CHECKS = [
  'a zip entry is duplicated',
  'a zip entry is empty',
  'a part name has an unsafe character',
  'a part has no content type',
  'a content-type override names a missing part',
  'a relationship target is missing',
  'a relationship id is duplicated in its part',
  'a relationship id used in a part is not in its relationships',
  'an XML part is not well formed',
  'an XML part uses an undeclared namespace prefix',
  'a main namespace is not declared',
  'a slide id is duplicated or out of range',
  'a master or layout id is duplicated or out of range',
  'a slide part is not listed exactly once',
  'a slide does not point to exactly one layout',
  'a layout does not point to exactly one master that lists it',
  'a master lists a layout that does not point back to it',
  'a shape id is duplicated within a slide, layout or master',
  'a text body has no paragraph',
  'a table has ragged rows',
  'a picture has no blip',
] as const;
export type Check = (typeof CHECKS)[number];
export type Finding = { check: Check; part: string; where: string };

const NS = {
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  c: 'http://schemas.openxmlformats.org/drawingml/2006/chart',
} as const;
/** The main parts and the namespaces their root element must declare (prefix and name). */
const MAIN: Array<[RegExp, Array<keyof typeof NS>]> = [
  [/^ppt\/presentation\.xml$/, ['p', 'a', 'r']],
  [/^ppt\/slides\/slide\d+\.xml$/, ['p', 'a', 'r']],
  [/^ppt\/slideLayouts\/slideLayout\d+\.xml$/, ['p', 'a', 'r']],
  [/^ppt\/slideMasters\/slideMaster\d+\.xml$/, ['p', 'a', 'r']],
  [/^ppt\/notesSlides\/notesSlide\d+\.xml$/, ['p', 'a', 'r']],
  [/^ppt\/notesMasters\/notesMaster\d+\.xml$/, ['p', 'a', 'r']],
  [/^ppt\/charts\/chart\d+\.xml$/, ['c', 'a', 'r']],
];
const isRels = (n: string): boolean => /(^|\/)_rels\/[^/]*\.rels$/.test(n);
const isXml = (p: string): boolean => /\.(xml|rels)$/i.test(p);
const SLIDE = /^ppt\/slides\/slide\d+\.xml$/;
const LAYOUT = /^ppt\/slideLayouts\/slideLayout\d+\.xml$/;
const MASTER = /^ppt\/slideMasters\/slideMaster\d+\.xml$/;
const SHAPES = /^ppt\/(slides\/slide|slideLayouts\/slideLayout|slideMasters\/slideMaster|notesSlides\/notesSlide|notesMasters\/notesMaster)\d+\.xml$/;

/**
 * Well-formedness, strictly: the text is tokenised from start to end (nothing skipped), one root element, tags closed in
 * order, every attribute quoted and unique, no bare ampersand or '<' in text or attribute values. Returns the first fault or
 * null. A prolog (XML declaration), comments and CDATA are allowed where XML allows them.
 */
export function wellFormed(xml: string): string | null {
  const re = /<\?xml[^?]*\?>|<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([A-Za-z_][\w.-]*(?::[\w.-]+)?)((?:\s+[A-Za-z_][\w.-]*(?::[\w.-]+)?\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|[^<]+/gy;
  const stack: string[] = [];
  let roots = 0;
  let at = 0;
  let m: RegExpExecArray | null;
  while (at < xml.length) {
    re.lastIndex = at;
    m = re.exec(xml);
    if (!m || m.index !== at) return `unreadable markup at ${at}: ${JSON.stringify(xml.slice(at, at + 40))}`;
    at = re.lastIndex;
    const tok = m[0];
    if (m[2] === undefined) {
      if (tok.startsWith('<?xml') && m.index !== 0) return `an XML declaration at ${m.index}`;
      if (!tok.startsWith('<')) {
        if (stack.length === 0 && tok.trim() !== '') return `text outside the root element at ${m.index}`;
        const amp = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9A-Fa-f]+);)/.exec(tok);
        if (amp) return `a bare ampersand at ${m.index + amp.index}`;
      }
      continue;
    }
    if (m[1] === '/') {
      if (m[3] || m[4]) return `a closing tag with attributes at ${m.index}`;
      const open = stack.pop();
      if (open !== m[2]) return `</${m[2]}> closes <${open ?? 'nothing'}> at ${m.index}`;
      continue;
    }
    const names = [...(m[3] ?? '').matchAll(/([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)];
    const seen = new Set<string>();
    for (const a of names) {
      if (seen.has(a[1]!)) return `attribute ${a[1]} twice on <${m[2]}> at ${m.index}`;
      seen.add(a[1]!);
      const v = a[2] ?? a[3] ?? '';
      if (/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9A-Fa-f]+);)/.test(v)) return `a bare ampersand in ${a[1]} of <${m[2]}> at ${m.index}`;
    }
    if (stack.length === 0) { roots++; if (roots > 1) return `a second root element <${m[2]}> at ${m.index}`; }
    if (m[4] !== '/') stack.push(m[2]!);
  }
  if (stack.length) return `<${stack[stack.length - 1]}> not closed`;
  if (roots !== 1) return 'no root element';
  return null;
}

/** The namespace declarations of an XML text (prefix to name; '' for the default namespace). */
function declarations(xml: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of xml.matchAll(/\sxmlns(?::([\w.-]+))?\s*=\s*"([^"]*)"/g)) if (!out.has(m[1] ?? '')) out.set(m[1] ?? '', m[2]!);
  return out;
}

/** The root element's own namespace declarations (prefix to name). */
function rootDeclarations(xml: string): Map<string, string> {
  const tag = /<(?![?!])[^<>]*>/.exec(xml)?.[0] ?? '';
  return declarations(tag);
}

/** The prefixes used on element and attribute names, and those declared anywhere in the text. */
function prefixes(xml: string): { used: Set<string>; declared: Set<string> } {
  const used = new Set<string>();
  const declared = new Set<string>(['xml', 'xmlns']);
  for (const m of xml.matchAll(/<\/?([A-Za-z_][\w.-]*):[\w.-]+/g)) used.add(m[1]!);
  for (const tag of xml.matchAll(/<[A-Za-z_][^<>]*>/g)) {
    for (const a of tag[0].matchAll(/\s([A-Za-z_][\w.-]*):([\w.-]+)\s*=/g)) {
      if (a[1] === 'xmlns') declared.add(a[2]!);
      else used.add(a[1]!);
    }
  }
  return { used, declared };
}

/** OPC part names: ASCII letters, digits, - . _ ~ / [ ] (the bracket for [Content_Types].xml), non-empty segments not
 * ending in a dot. */
const SAFE = /^[A-Za-z0-9\-._~[\]]+$/;
function unsafeName(name: string): string | null {
  const segs = name.split('/');
  for (const s of segs) {
    if (s === '') return 'an empty segment';
    if (!SAFE.test(s)) return `a character outside A-Z a-z 0-9 - . _ ~ [ ] in "${s}"`;
    if (s.endsWith('.')) return `a segment ending in a dot ("${s}")`;
  }
  return null;
}

/** The node and its descendants, in document order. */
function* walk(n: XmlNode): Generator<XmlNode> {
  yield n;
  for (const c of n.children) yield* walk(c);
}

/** Every rule broken by a .pptx, as findings in package order; an empty list is a healthy package. */
export function deckHealth(bytes: Uint8Array): Finding[] {
  const out: Finding[] = [];
  const add = (check: Check, part: string, where = ''): void => { out.push({ check, part, where }); };
  const pkg: Package = readPackage(bytes);
  const has = new Set(pkg.parts);

  // zip
  const names = pkg.z.entries.map((e) => e.name);
  const seenName = new Map<string, number>();
  for (const n of names) seenName.set(n, (seenName.get(n) ?? 0) + 1);
  for (const [n, k] of seenName) if (k > 1) add('a zip entry is duplicated', n, `${k} entries`);
  for (const e of pkg.z.entries) if (!e.name.endsWith('/') && e.size === 0) add('a zip entry is empty', e.name, '0 bytes');
  const lower = new Map<string, string>();
  for (const n of pkg.parts) {
    const u = unsafeName(n);
    if (u) add('a part name has an unsafe character', n, u);
    const l = n.toLowerCase();
    const prior = lower.get(l);
    if (prior !== undefined && prior !== n) add('a part name has an unsafe character', n, `the same name as ${prior} without regard to case`);
    lower.set(l, n);
  }

  // content types
  for (const p of pkg.parts) if (p !== '[Content_Types].xml' && typeOf(pkg, p) === null) add('a part has no content type', p);
  for (const p of pkg.overrides.keys()) if (!has.has(p)) add('a content-type override names a missing part', '[Content_Types].xml', `/${p}`);

  // relationships
  for (const [src, rs] of pkg.rels) {
    const rp = relsPartOf(src);
    const ids = new Map<string, number>();
    for (const r of rs) ids.set(r.id, (ids.get(r.id) ?? 0) + 1);
    for (const [id, k] of ids) if (k > 1) add('a relationship id is duplicated in its part', rp, `${id} ${k} times`);
    for (const r of rs) if (!r.external && r.part !== null && !has.has(r.part)) add('a relationship target is missing', rp, `${r.id} -> ${r.target}`);
  }

  // XML: well formed, prefixes, main namespaces; relationship ids used
  const docs = new Map<string, XmlNode>();
  for (const p of pkg.parts.filter(isXml)) {
    let xml: string;
    try { xml = pkg.text(p); } catch (e) { add('an XML part is not well formed', p, `not UTF-8 (${(e as Error).message})`); continue; }
    const wf = wellFormed(xml.replace(/^\uFEFF/, ''));
    if (wf) { add('an XML part is not well formed', p, wf); continue; }
    try { docs.set(p, parseXml(xml)); } catch (e) { add('an XML part is not well formed', p, (e as Error).message); continue; }
    const { used, declared } = prefixes(xml);
    for (const u of used) if (!declared.has(u)) add('an XML part uses an undeclared namespace prefix', p, `${u}:`);
    const main = MAIN.find(([re]) => re.test(p));
    if (main) {
      const d = rootDeclarations(xml);
      for (const k of main[1]) if (d.get(k) !== NS[k]) add('a main namespace is not declared', p, `xmlns:${k} is ${d.has(k) ? `"${d.get(k)}"` : 'missing'}, should be "${NS[k]}"`);
    }
    if (isRels(p)) continue;
    const decl = declarations(xml);
    const relPrefixes = [...decl].filter(([, v]) => v === NS.r).map(([k]) => k).filter((k) => k !== '');
    if (!relPrefixes.length) continue;
    const own = new Set((pkg.rels.get(p) ?? []).map((r) => r.id));
    const doc = docs.get(p)!;
    for (const n of walk(doc)) {
      for (const [k, v] of Object.entries(n.attrs)) {
        const i = k.indexOf(':');
        if (i < 0 || !relPrefixes.includes(k.slice(0, i))) continue;
        if (v === '') continue; // an empty r:id is "no relationship" (CT_Hyperlink allows it)
        if (!own.has(v)) add('a relationship id used in a part is not in its relationships', p, `<${n.name} ${k}="${v}">`);
      }
    }
  }

  // the presentation: ids and the slide list
  const pres = docs.get('ppt/presentation.xml');
  const presRels = new Map((pkg.rels.get('ppt/presentation.xml') ?? []).map((r) => [r.id, r]));
  if (pres) {
    const sld = all(pres, 'p:sldId');
    const sIds = sld.map((s) => s.attrs.id ?? '');
    for (const [i, s] of sIds.entries()) {
      const n = Number(s);
      if (!(Number.isInteger(n) && n >= 256 && n <= 2147483647)) add('a slide id is duplicated or out of range', 'ppt/presentation.xml', `id ${s} out of range`);
      else if (sIds.indexOf(s) !== i) add('a slide id is duplicated or out of range', 'ppt/presentation.xml', `id ${s} twice`);
    }
    const listed = sld.map((s) => presRels.get(s.attrs['r:id'] ?? '')?.part ?? null);
    for (const p of pkg.parts.filter((n) => SLIDE.test(n))) {
      const k = listed.filter((x) => x === p).length;
      if (k !== 1) add('a slide part is not listed exactly once', 'ppt/presentation.xml', `${p} listed ${k} time(s)`);
    }
    const big: Array<[string, string]> = all(pres, 'p:sldMasterId').map((m) => ['ppt/presentation.xml', m.attrs.id ?? '']);
    for (const m of pkg.parts.filter((n) => MASTER.test(n))) {
      const d = docs.get(m);
      if (d) big.push(...all(d, 'p:sldLayoutId').map((l): [string, string] => [m, l.attrs.id ?? '']));
    }
    const bigIds = big.map((x) => x[1]);
    for (const [i, [part, s]] of big.entries()) {
      const n = Number(s);
      if (!(Number.isInteger(n) && n >= 2147483648 && n <= 4294967295)) add('a master or layout id is duplicated or out of range', part, `id ${s} out of range`);
      else if (bigIds.indexOf(s) !== i) add('a master or layout id is duplicated or out of range', part, `id ${s} twice`);
    }
  }

  // slides -> layouts -> masters, and each master's layout list
  const relsOfType = (src: string, type: string): string[] => (pkg.rels.get(src) ?? []).filter((r) => r.type.endsWith(`/${type}`) && r.part !== null).map((r) => r.part!);
  for (const s of pkg.parts.filter((n) => SLIDE.test(n))) {
    const l = relsOfType(s, 'slideLayout');
    if (l.length !== 1 || !has.has(l[0]!)) add('a slide does not point to exactly one layout', s, `${l.length} layout relationship(s)${l.length ? `: ${l.join(', ')}` : ''}`);
  }
  const listedBy = new Map<string, string[]>();
  for (const m of pkg.parts.filter((n) => MASTER.test(n))) {
    const d = docs.get(m);
    if (!d) continue;
    const mr = new Map((pkg.rels.get(m) ?? []).map((r) => [r.id, r]));
    for (const li of all(d, 'p:sldLayoutId')) {
      const t = mr.get(li.attrs['r:id'] ?? '')?.part ?? null;
      if (t === null) continue; // reported as a relationship id not in its relationships
      listedBy.set(t, [...(listedBy.get(t) ?? []), m]);
      const back = relsOfType(t, 'slideMaster');
      if (!has.has(t) || back.length !== 1 || back[0] !== m) add('a master lists a layout that does not point back to it', m, `${li.attrs['r:id']} -> ${t} -> ${back.join(', ') || 'nothing'}`);
    }
  }
  for (const l of pkg.parts.filter((n) => LAYOUT.test(n))) {
    const m = relsOfType(l, 'slideMaster');
    const by = listedBy.get(l) ?? [];
    if (m.length !== 1 || !has.has(m[0]!) || by.length !== 1 || by[0] !== m[0]) add('a layout does not point to exactly one master that lists it', l, `points to ${m.join(', ') || 'nothing'}; listed by ${by.join(', ') || 'no master'}`);
  }

  // shapes and required elements
  for (const p of pkg.parts.filter((n) => SHAPES.test(n))) {
    const d = docs.get(p);
    if (!d) continue;
    const ids = all(d, 'p:cNvPr').map((c) => ({ id: c.attrs.id ?? '', name: c.attrs.name ?? '' }));
    const byId = new Map<string, string[]>();
    for (const x of ids) byId.set(x.id, [...(byId.get(x.id) ?? []), x.name]);
    for (const [id, ns] of byId) if (ns.length > 1) add('a shape id is duplicated within a slide, layout or master', p, `id ${id}: ${ns.map((n) => JSON.stringify(n)).join(', ')}`);
  }
  for (const p of pkg.parts.filter((n) => SHAPES.test(n) || /^ppt\/charts\/chart\d+\.xml$/.test(n))) {
    const d = docs.get(p);
    if (!d) continue;
    for (const n of walk(d)) {
      if (n.name === 'p:txBody' || n.name === 'a:txBody' || n.name === 'c:rich' || n.name === 'c:txPr') {
        if (!kid(n, 'a:bodyPr') || !kid(n, 'a:p')) add('a text body has no paragraph', p, `<${n.name}> with ${kid(n, 'a:bodyPr') ? '' : 'no a:bodyPr, '}${n.children.filter((c) => c.name === 'a:p').length} a:p`);
      }
      if (n.name === 'a:tbl') {
        const grid = kid(n, 'a:tblGrid');
        const cols = grid ? grid.children.filter((c) => c.name === 'a:gridCol').length : 0;
        const rows = n.children.filter((c) => c.name === 'a:tr');
        if (!grid || cols === 0 || rows.length === 0) add('a table has ragged rows', p, `${cols} grid column(s), ${rows.length} row(s)`);
        for (const [i, r] of rows.entries()) {
          const cells = r.children.filter((c) => c.name === 'a:tc').length;
          if (cells !== cols) add('a table has ragged rows', p, `row ${i + 1} has ${cells} cell(s), the grid ${cols}`);
        }
      }
      if (n.name === 'p:pic') {
        const blip = all(n, 'a:blip')[0];
        if (!blip || !(blip.attrs['r:embed'] || blip.attrs['r:link'])) add('a picture has no blip', p, `<p:pic> "${all(n, 'p:cNvPr')[0]?.attrs.name ?? ''}"`);
      }
    }
  }
  return out;
}

/** The findings as "check: part where" lines. */
export const findingLines = (f: readonly Finding[]): string[] => f.map((x) => `${x.check}: ${x.part}${x.where ? ` ${x.where}` : ''}`);
