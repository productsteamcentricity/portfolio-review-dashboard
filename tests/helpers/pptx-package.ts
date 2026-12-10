// The package of an Office file (OPC: ECMA-376 part 2) read as zip/XML for the deck tests (AC-20): its parts, content types
// and relationships, and the faults that make PowerPoint (or Excel, for an embedded chart workbook) offer to repair the
// file. Each fault is named after what it would catch. Read only: the bytes are never written back, and no Office
// application is started. The zip is read by tests/helpers/unzip.ts (CRC-checked), the XML by slide-inventory.ts parseXml.

import { unzip, partText, type Unzipped } from './unzip.ts';
import { parseXml, all, type XmlNode } from './slide-inventory.ts';

export type Rel = { id: string; type: string; target: string; external: boolean; /** The part the target names, or null for an external one. */ part: string | null };

export type Package = {
  z: Unzipped;
  /** Every part, in zip order (no directory entries). */
  parts: string[];
  /** Content types: the defaults by extension (lower case) and the overrides by part name (no leading slash). */
  defaults: Map<string, string>;
  overrides: Map<string, string>;
  /** The relationships of each source ('' for the package's own _rels/.rels), by the source part's name. */
  rels: Map<string, Rel[]>;
  text(part: string): string;
};

/** A relationships part: "_rels/.rels" (the package's own) or "<folder>/_rels/<part>.rels". */
const isRels = (n: string): boolean => /(^|\/)_rels\/[^/]*\.rels$/.test(n);

/** The relationships part of a source part ('' is the package itself). */
export function relsPartOf(source: string): string {
  if (source === '') return '_rels/.rels';
  const i = source.lastIndexOf('/');
  return `${source.slice(0, i + 1)}_rels/${source.slice(i + 1)}.rels`;
}
/** The source part of a relationships part. */
export function sourceOf(relsPart: string): string {
  if (relsPart === '_rels/.rels') return '';
  const m = /^(.*?)_rels\/([^/]+)\.rels$/.exec(relsPart);
  if (!m) throw new Error(`not a relationships part: ${relsPart}`);
  return `${m[1]}${m[2]}`;
}
/** A target resolved against its source part's folder (an absolute target starts at the package root). */
export function resolveTarget(source: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = source.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.' && seg !== '') parts.push(seg);
  }
  return parts.join('/');
}

export function readPackage(bytes: Uint8Array): Package {
  const z = unzip(bytes);
  const parts = z.entries.map((e) => e.name).filter((n) => !n.endsWith('/'));
  const text = (p: string): string => partText(z, p);
  const defaults = new Map<string, string>();
  const overrides = new Map<string, string>();
  if (z.files.has('[Content_Types].xml')) {
    const ct = parseXml(text('[Content_Types].xml'));
    for (const d of all(ct, 'Default')) defaults.set((d.attrs.Extension ?? '').toLowerCase(), d.attrs.ContentType ?? '');
    for (const o of all(ct, 'Override')) overrides.set((o.attrs.PartName ?? '').replace(/^\//, ''), o.attrs.ContentType ?? '');
  }
  const rels = new Map<string, Rel[]>();
  for (const p of parts.filter(isRels)) {
    const src = sourceOf(p);
    rels.set(src, all(parseXml(text(p)), 'Relationship').map((r) => {
      const external = r.attrs.TargetMode === 'External';
      const target = r.attrs.Target ?? '';
      return { id: r.attrs.Id ?? '', type: r.attrs.Type ?? '', target, external, part: external ? null : resolveTarget(src, target) };
    }));
  }
  return { z, parts, defaults, overrides, rels, text };
}

/** A part's content type: its override, else the default of its extension; null when neither is listed. */
export function typeOf(pkg: Package, part: string): string | null {
  const o = pkg.overrides.get(part);
  if (o !== undefined) return o;
  const ext = /\.([^./]+)$/.exec(part)?.[1]?.toLowerCase();
  return ext !== undefined ? (pkg.defaults.get(ext) ?? null) : null;
}

const isXml = (p: string): boolean => /\.(xml|rels|vml)$/i.test(p);

/** The namespace prefixes an XML text uses on elements and attributes, and those it declares (xmlns:p). */
function prefixes(xml: string): { used: Set<string>; declared: Set<string> } {
  const used = new Set<string>();
  const declared = new Set<string>(['xml']);
  for (const m of xml.matchAll(/<\/?([A-Za-z_][\w.-]*):[\w.-]+/g)) used.add(m[1] as string);
  for (const tag of xml.matchAll(/<[A-Za-z_][^<>]*>/g)) {
    for (const a of (tag[0] as string).matchAll(/\s([A-Za-z_][\w.-]*):([\w.-]+)\s*=/g)) {
      if (a[1] === 'xmlns') declared.add(a[2] as string);
      else used.add(a[1] as string);
    }
  }
  return { used, declared };
}

/** The relationship types a part may be the target of, by its content type (the pairs this project's decks use). */
const REL_TO_TYPE: Array<[RegExp, RegExp]> = [
  [/\/slide$/, /presentationml\.slide\+xml$/],
  [/\/slideLayout$/, /presentationml\.slideLayout\+xml$/],
  [/\/slideMaster$/, /presentationml\.slideMaster\+xml$/],
  [/\/notesSlide$/, /presentationml\.notesSlide\+xml$/],
  [/\/notesMaster$/, /presentationml\.notesMaster\+xml$/],
  [/\/theme$/, /\.theme\+xml$/],
  [/\/chart$/, /drawingml\.chart\+xml$/],
  [/\/image$/, /^image\//],
  [/\/package$/, /spreadsheetml\.sheet$/],
  [/\/officeDocument$/, /(presentation\.main|sheet\.main)\+xml$/],
  [/\/core-properties$/, /core-properties\+xml$/],
  [/\/extended-properties$/, /extended-properties\+xml$/],
  [/\/worksheet$/, /worksheet\+xml$/],
  [/\/styles$/, /styles\+xml$/],
  [/\/sharedStrings$/, /sharedStrings\+xml$/],
  [/\/table$/, /(spreadsheetml\.table\+xml|presentationml\.tableStyles\+xml)$/],
  [/\/tableStyles$/, /tableStyles\+xml$/],
  [/\/presProps$/, /presProps\+xml$/],
  [/\/viewProps$/, /viewProps\+xml$/],
];

/** The faults PowerPoint (or Excel) would repair, each by name, with where it is; an empty list is a pass. */
export const FAULTS = [
  'a zip entry is duplicated',
  'a part has no content type',
  'a content-type override names a missing part',
  'a relationship target is missing',
  'a relationship type does not fit its target',
  'a part is an orphan (no relationship reaches it)',
  'an XML part does not parse',
  'an XML part uses an undeclared namespace prefix',
  'an XML part holds a bare ampersand',
  'a relationship id is duplicated in its part',
  'a slide id is duplicated or out of range',
  'a slide part is not listed exactly once in the presentation',
  'a master or layout id is duplicated or out of range',
  'a shape id is duplicated on a slide',
  'a notes slide and its slide do not point at each other',
  'the slide count of the file properties differs',
  'the heading pairs of the file properties do not add up to its titles of parts',
] as const;
export type Fault = (typeof FAULTS)[number];

export function packageFaults(pkg: Package): Record<Fault, string[]> {
  const out = Object.fromEntries(FAULTS.map((f) => [f, [] as string[]])) as Record<Fault, string[]>;
  const has = new Set(pkg.parts);
  // the zip itself
  const names = pkg.z.entries.map((e) => e.name);
  for (const n of new Set(names)) if (names.filter((x) => x === n).length > 1) out['a zip entry is duplicated'].push(n);
  // content types
  for (const p of pkg.parts) if (p !== '[Content_Types].xml' && typeOf(pkg, p) === null) out['a part has no content type'].push(p);
  for (const p of pkg.overrides.keys()) if (!has.has(p)) out['a content-type override names a missing part'].push(p);
  // relationships
  const reached = new Set<string>();
  for (const [src, rs] of pkg.rels) {
    const ids = rs.map((r) => r.id);
    for (const id of new Set(ids)) if (ids.filter((x) => x === id).length > 1) out['a relationship id is duplicated in its part'].push(`${relsPartOf(src)} ${id}`);
    if (src !== '' && !has.has(src)) out['a part is an orphan (no relationship reaches it)'].push(`${relsPartOf(src)} (its source part is missing)`);
    for (const r of rs) {
      if (r.external || r.part === null) continue;
      reached.add(r.part);
      if (!has.has(r.part)) { out['a relationship target is missing'].push(`${relsPartOf(src)} ${r.id} -> ${r.target}`); continue; }
      const ct = typeOf(pkg, r.part) ?? '';
      const pair = REL_TO_TYPE.find(([rt]) => rt.test(r.type));
      if (pair && !pair[1].test(ct)) out['a relationship type does not fit its target'].push(`${relsPartOf(src)} ${r.id} ${r.type.replace(/.*\//, '')} -> ${r.part} (${ct})`);
    }
  }
  for (const p of pkg.parts) {
    if (p === '[Content_Types].xml' || isRels(p)) continue;
    if (!reached.has(p)) out['a part is an orphan (no relationship reaches it)'].push(p);
  }
  // XML
  const docs = new Map<string, XmlNode>();
  for (const p of pkg.parts.filter(isXml)) {
    let xml: string;
    try { xml = pkg.text(p); } catch (e) { out['an XML part does not parse'].push(`${p}: not UTF-8 (${(e as Error).message})`); continue; }
    try { docs.set(p, parseXml(xml)); } catch (e) { out['an XML part does not parse'].push(`${p}: ${(e as Error).message}`); }
    const { used, declared } = prefixes(xml);
    for (const u of used) if (!declared.has(u)) out['an XML part uses an undeclared namespace prefix'].push(`${p} ${u}:`);
    const amp = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9A-Fa-f]+);)/.exec(xml);
    if (amp) out['an XML part holds a bare ampersand'].push(`${p} at ${amp.index}`);
  }
  // the presentation: slide ids, master and layout ids, each slide once
  const pres = docs.get('ppt/presentation.xml');
  if (pres) {
    const presRels = new Map((pkg.rels.get('ppt/presentation.xml') ?? []).map((r) => [r.id, r]));
    const sld = all(pres, 'p:sldId');
    const ids = sld.map((s) => Number(s.attrs.id));
    for (const [i, id] of ids.entries()) if (!(Number.isInteger(id) && id >= 256 && id < 2147483648) || ids.indexOf(id) !== i) out['a slide id is duplicated or out of range'].push(String(sld[i]!.attrs.id));
    const listed = sld.map((s) => presRels.get(s.attrs['r:id'] ?? '')?.part ?? `(no relationship ${s.attrs['r:id']})`);
    for (const p of pkg.parts.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) {
      const k = listed.filter((x) => x === p).length;
      if (k !== 1) out['a slide part is not listed exactly once in the presentation'].push(`${p} listed ${k} time(s)`);
    }
    for (const l of listed) if (!has.has(l)) out['a slide part is not listed exactly once in the presentation'].push(`${l} listed, not in the file`);
    const big: string[] = [...all(pres, 'p:sldMasterId').map((m) => m.attrs.id ?? '')];
    for (const m of pkg.parts.filter((n) => /^ppt\/slideMasters\/[^/]+\.xml$/.test(n))) {
      const d = docs.get(m);
      if (d) big.push(...all(d, 'p:sldLayoutId').map((l) => l.attrs.id ?? ''));
    }
    for (const [i, s] of big.entries()) {
      const n = Number(s);
      if (!(Number.isInteger(n) && n >= 2147483648 && n <= 4294967295) || big.indexOf(s) !== i) out['a master or layout id is duplicated or out of range'].push(s);
    }
    // docProps/app.xml: the slide and notes counts
    if (has.has('docProps/app.xml')) {
      const app = pkg.text('docProps/app.xml');
      const slides = Number(/<Slides>(\d+)<\/Slides>/.exec(app)?.[1]);
      if (slides !== sld.length) out['the slide count of the file properties differs'].push(`docProps/app.xml <Slides>${slides}</Slides>, the presentation lists ${sld.length}`);
    }
  }
  // docProps/app.xml (W-109a): the heading pairs' counts sum to the titles-of-parts vector, each vector's size is its
  // entry count (postprocessDeck rewrites the "Fonts Used" group)
  if (has.has('docProps/app.xml')) {
    const app = pkg.text('docProps/app.xml');
    const hp = /<HeadingPairs>\s*<vt:vector size="(\d+)"[^>]*>([\s\S]*?)<\/vt:vector>/.exec(app);
    const tp = /<TitlesOfParts>\s*<vt:vector size="(\d+)"[^>]*>([\s\S]*?)<\/vt:vector>/.exec(app);
    if (hp || tp) {
      const counts = hp ? [...hp[2]!.matchAll(/<vt:i4>(\d+)<\/vt:i4>/g)].map((m) => Number(m[1])) : [];
      const variants = hp ? (hp[2]!.match(/<vt:variant>/g) ?? []).length : 0;
      const titles = tp ? (tp[2]!.match(/<vt:lpstr>/g) ?? []).length : 0;
      const sum = counts.reduce((a, b) => a + b, 0);
      if (!hp || !tp || Number(hp[1]) !== variants || variants !== 2 * counts.length || Number(tp[1]) !== titles || sum !== titles) {
        out['the heading pairs of the file properties do not add up to its titles of parts'].push(`docProps/app.xml heading pairs size ${hp?.[1] ?? 'none'} (${variants} variants, counts ${counts.join('+') || 'none'} = ${sum}), titles of parts size ${tp?.[1] ?? 'none'} (${titles} entries)`);
      }
    }
  }
  // shape ids per slide; notes slide <-> slide
  for (const p of pkg.parts.filter((n) => /^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$/.test(n))) {
    const d = docs.get(p);
    if (!d) continue;
    const ids = all(d, 'p:cNvPr').map((c) => c.attrs.id ?? '');
    for (const id of new Set(ids)) if (ids.filter((x) => x === id).length > 1) out['a shape id is duplicated on a slide'].push(`${p} id ${id}`);
  }
  for (const p of pkg.parts.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) {
    for (const r of (pkg.rels.get(p) ?? []).filter((x) => /\/notesSlide$/.test(x.type))) {
      const back = (pkg.rels.get(r.part ?? '') ?? []).filter((x) => /\/slide$/.test(x.type)).map((x) => x.part);
      if (back.length !== 1 || back[0] !== p) out['a notes slide and its slide do not point at each other'].push(`${p} -> ${r.part} -> ${back.join(', ') || 'nothing'}`);
    }
  }
  for (const n of pkg.parts.filter((x) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(x))) {
    const back = (pkg.rels.get(n) ?? []).filter((x) => /\/slide$/.test(x.type)).map((x) => x.part ?? '');
    const fwd = back.map((s) => (pkg.rels.get(s) ?? []).some((x) => /\/notesSlide$/.test(x.type) && x.part === n));
    if (back.length !== 1 || !fwd[0]) out['a notes slide and its slide do not point at each other'].push(`${n} -> ${back.join(', ') || 'nothing'}`);
  }
  return out;
}

/** The faults found, as "fault: where" lines (empty for a well-formed package). */
export function faultLines(f: Record<Fault, string[]>): string[] {
  return FAULTS.flatMap((k) => f[k].map((w) => `${k}: ${w}`));
}

/** Every part reached from a source by a relationship of this type (the last segment of the type URI). */
export function targets(pkg: Package, source: string, type: string): string[] {
  return (pkg.rels.get(source) ?? []).filter((r) => r.type.endsWith(`/${type}`) && r.part !== null).map((r) => r.part as string);
}

/** An A1 range of a chart formula ("Sheet1!$A$2:$A$5", one row or one column) as the cell names it covers. */
export function rangeCells(ref: string): { sheet: string; cells: Array<{ r: number; c: number }> } {
  const m = /^'?([^'!]+)'?!\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/.exec(ref);
  if (!m) throw new Error(`not an A1 range: ${ref}`);
  const col = (s: string): number => [...s].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
  const c1 = col(m[2]!), r1 = Number(m[3]), c2 = m[4] ? col(m[4]) : c1, r2 = m[5] ? Number(m[5]) : r1;
  const cells: Array<{ r: number; c: number }> = [];
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) cells.push({ r, c });
  return { sheet: m[1]!, cells };
}
