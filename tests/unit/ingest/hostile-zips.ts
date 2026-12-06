// Hostile zips for the sheet pre-check (W-65c): each case of review V-67 (delta, head 9fd1f30) rebuilt in code, synthetic.
// Every case must give null (today's single parse) or the same count as SheetJS's names-only pass on the whole file.
// Imported by hostile-zip-runner.ts, which the reader-limits test runs in a child process under a kill timer.

import zlib from 'node:zlib';

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]!) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const enc = new TextEncoder();
type E = { name: string; data: string | Uint8Array; method?: number; cdMethod?: number; flags?: number; cdFlags?: number; raw?: Uint8Array; csize?: number; usize?: number; cdCsize?: number; cdUsize?: number; cdExtra?: Uint8Array; lExtra?: Uint8Array; skipCd?: boolean; cdName?: string };
function zip(entries: E[], o: { comment?: Uint8Array; tail?: Uint8Array; altCd?: boolean } = {}): Uint8Array {
  const parts: Buffer[] = []; const cds: Buffer[] = []; let off = 0;
  for (const e of entries) {
    const data = typeof e.data === 'string' ? enc.encode(e.data) : e.data;
    const m = e.method ?? 8;
    const body = e.raw ?? (m === 8 ? zlib.deflateRawSync(data) : Buffer.from(data));
    const nb = Buffer.from(e.name, 'latin1'); const cnb = Buffer.from(e.cdName ?? e.name, 'latin1');
    const lx = e.lExtra ?? new Uint8Array(0), cx = e.cdExtra ?? new Uint8Array(0);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(e.flags ?? 0, 6); lh.writeUInt16LE(m, 8);
    lh.writeUInt32LE(crc32(data), 14); lh.writeUInt32LE(e.csize ?? body.length, 18); lh.writeUInt32LE(e.usize ?? data.length, 22); lh.writeUInt16LE(nb.length, 26); lh.writeUInt16LE(lx.length, 28);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(e.cdFlags ?? e.flags ?? 0, 8); ch.writeUInt16LE(e.cdMethod ?? m, 10);
    ch.writeUInt32LE(crc32(data), 16); ch.writeUInt32LE(e.cdCsize ?? e.csize ?? body.length, 20); ch.writeUInt32LE(e.cdUsize ?? e.usize ?? data.length, 24); ch.writeUInt16LE(cnb.length, 28); ch.writeUInt16LE(cx.length, 30); ch.writeUInt32LE(off, 42);
    parts.push(lh, nb, Buffer.from(lx), Buffer.from(body)); off += 30 + nb.length + lx.length + body.length;
    if (!e.skipCd) cds.push(ch, cnb, Buffer.from(cx));
  }
  const cd = Buffer.concat(cds); const n = cds.length / 3;
  const comment = o.comment ?? new Uint8Array(0);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(n, 8); end.writeUInt16LE(n, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16); end.writeUInt16LE(comment.length, 20);
  return new Uint8Array(Buffer.concat([...parts, cd, end, Buffer.from(comment), Buffer.from(o.tail ?? new Uint8Array(0))]));
}
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const names = (n: number, p = 'S') => Array.from({ length: n }, (_, i) => p + (i + 1));
const wbXml = (ns: string[]) => `<?xml version="1.0"?><workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${ns.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
const ct = (wbPath = '/xl/workbook.xml', extra = '') => `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="${wbPath}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${extra}</Types>`;
const rootRels = (t = 'xl/workbook.xml') => `<?xml version="1.0"?><Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="${t}"/></Relationships>`;
const wbRels = (n: number) => `<?xml version="1.0"?><Relationships xmlns="${PKG}">${Array.from({ length: n }, (_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`;
const sheet = (v: number) => `<?xml version="1.0"?><worksheet xmlns="${MAIN}"><sheetData><row r="1"><c r="A1"><v>${v}</v></c></row></sheetData></worksheet>`;
const std = (n: number, wb?: string): E[] => [
  { name: '[Content_Types].xml', data: ct() }, { name: '_rels/.rels', data: rootRels() }, { name: 'xl/workbook.xml', data: wb ?? wbXml(names(n)) },
  { name: 'xl/_rels/workbook.xml.rels', data: wbRels(Math.max(n, 41)) }, ...Array.from({ length: Math.max(n, 41) }, (_, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheet(i) })),
];
export function hostileCases(): Array<[string, Uint8Array]> {
const cases: Array<[string, Uint8Array]> = [];
const add = (id: string, b: Uint8Array) => cases.push([id, b]);
add('control-3', zip(std(3))); add('control-41', zip(std(41))); add('control-151', zip(std(151)));
// case and slash variants of workbook.xml in front of / behind the real one
for (const v of ['XL/WORKBOOK.XML', 'xl/Workbook.xml', 'xl\\workbook.xml', '/xl/workbook.xml', 'Xl/workbook.xml', 'xl//workbook.xml', 'Root Entry/xl/workbook.xml']) {
  for (const [a, b] of [[3, 41], [41, 3], [3, 151], [151, 3]] as const) {
    const s = std(Math.max(a, b)); const wbI = 2;
    const variant: E = { name: v, data: wbXml(names(a, 'V')) };
    const real: E = { ...s[wbI]!, data: wbXml(names(b)) };
    add(`variant-first ${v} variant=${a} real=${b}`, zip([s[0]!, s[1]!, variant, real, ...s.slice(3)]));
    add(`variant-last ${v} variant=${a} real=${b}`, zip([s[0]!, s[1]!, real, ...s.slice(3), variant]));
  }
}
// [Content_Types].xml case variant
add('ct-lowercase-151', zip([{ name: '[content_types].xml', data: ct() }, ...std(151).slice(1)]));
add('ct-two-variants-151', zip([{ name: '[CONTENT_TYPES].XML', data: ct('/xl/other.xml') }, ...std(151)]));
// method mismatch: local DEFLATE (3 sheets, real), CD says STORE; trailing raw XML with 151 sheets after the deflate stream
for (const [real, hidden] of [[3, 151], [3, 41]] as const) {
  const def = zlib.deflateRawSync(enc.encode(wbXml(names(real))));
  const trail = enc.encode(wbXml(names(hidden)));
  const raw = new Uint8Array(Buffer.concat([def, Buffer.from(trail)]));
  const s = std(hidden);
  s[2] = { name: 'xl/workbook.xml', data: wbXml(names(real)), method: 8, cdMethod: 0, raw, csize: raw.length, cdCsize: raw.length, usize: wbXml(names(real)).length };
  add(`method-mismatch local8-cd0 real=${real} hidden=${hidden}`, zip(s));
  // reverse: local STORE (real) / CD DEFLATE
  const s2 = std(hidden);
  s2[2] = { name: 'xl/workbook.xml', data: wbXml(names(real)), method: 0, cdMethod: 8 };
  add(`method-mismatch local0-cd8 real=${real}`, zip(s2));
}
// size mismatch, CD csize smaller than local (stored)
{
  const s = std(151); const x = wbXml(names(151));
  s[2] = { name: 'xl/workbook.xml', data: x, method: 0, cdCsize: 200, cdUsize: 200 };
  add('cd-csize-smaller-stored-151', zip(s));
  const s2 = std(3); s2[2] = { name: 'xl/workbook.xml', data: wbXml(names(3)), method: 0, cdCsize: 999999, cdUsize: 999999 };
  add('cd-csize-huge-stored-3', zip(s2));
  const s3 = std(3); s3[2] = { name: 'xl/workbook.xml', data: wbXml(names(3)), cdCsize: 0xfffffff0, cdUsize: 0xfffffff0 };
  add('cd-size-4GB-3', zip(s3));
  const s4 = std(151); s4[2] = { name: 'xl/workbook.xml', data: wbXml(names(151)), usize: 0xfffffff0, cdUsize: 0xfffffff0 };
  add('usize-4GB-both-151', zip(s4));
}
// zip64 extra field in CD with plain sizes (SheetJS overrides from the extra; the copy ignores it)
{
  const x = wbXml(names(151));
  const z64 = Buffer.alloc(20); z64.writeUInt16LE(1, 0); z64.writeUInt16LE(16, 2); z64.writeBigUInt64LE(BigInt(x.length), 4); z64.writeBigUInt64LE(BigInt(x.length), 12);
  const s = std(151); s[2] = { name: 'xl/workbook.xml', data: x, method: 0, cdExtra: new Uint8Array(z64), lExtra: new Uint8Array(z64), cdCsize: 300, cdUsize: 300, csize: 300, usize: 300 };
  add('zip64-extra-overrides-151', zip(s));
}
// data descriptor flag (bit 3) on workbook.xml, sizes still in headers
{ const s = std(151); s[2] = { ...s[2]!, flags: 8 }; add('data-descriptor-flag-151', zip(s)); }
// encryption: local flag only / CD flag only
{ const s = std(151); s[2] = { ...s[2]!, flags: 1, cdFlags: 0 }; add('local-encrypted-only-151', zip(s)); }
{ const s = std(151); s[2] = { ...s[2]!, flags: 0, cdFlags: 1 }; add('cd-encrypted-only-151', zip(s)); }
{ const s = std(151); s[2] = { ...s[2]!, flags: 0x2000, cdFlags: 0 }; add('local-flag-bit13-151', zip(s)); }
// unusual method on workbook.xml
{ const s = std(151); s[2] = { ...s[2]!, method: 12, raw: enc.encode('x') }; add('method-12-151', zip(s)); }
// name mismatch CD vs local
{ const s = std(151); s[2] = { ...s[2]!, cdName: 'xl/workbook.xml', name: 'xl/workbook.xmm' }; add('cd-local-name-mismatch-151', zip(s)); }
// comments, fake EOCD within the last 21 bytes, appended blobs
{
  const base151 = zip(std(151));
  add('eocd-comment-151', zip(std(151), { comment: enc.encode('a harmless comment') }));
  add('eocd-comment-has-PK0506-151', zip(std(151), { comment: new Uint8Array([0x50, 0x4b, 5, 6, ...Array(30).fill(0)]) }));
  add('append-100KB-151', new Uint8Array(Buffer.concat([Buffer.from(base151), Buffer.alloc(100_000)])));
  add('append-1KB-151', new Uint8Array(Buffer.concat([Buffer.from(base151), Buffer.alloc(1000, 7)])));
  // two complete zips concatenated: SheetJS and the copy both take the last end record
  add('concat-zip3-then-zip151', new Uint8Array(Buffer.concat([Buffer.from(zip(std(3))), Buffer.from(base151)])));
  add('concat-zip151-then-zip3', new Uint8Array(Buffer.concat([Buffer.from(base151), Buffer.from(zip(std(3)))])));
}
// fake EOCD in the last 20 bytes (SheetJS scans from length-4, the copy from length-22): an alternative directory for SheetJS
{
  // zip A (151 sheets) is the real one; we append, inside the real EOCD's comment, a fake EOCD pointing at zip B's directory
  const B = zip(std(3)); // placed first
  const A = zip(std(151));
  // B occupies [0, B.length); its CD offset and size are known from its own EOCD
  const bEnd = B.length - 22; const bCdSize = Buffer.from(B).readUInt32LE(bEnd + 12), bCdOff = Buffer.from(B).readUInt32LE(bEnd + 16), bN = Buffer.from(B).readUInt16LE(bEnd + 10);
  // rebuild A shifted by B.length: easiest is to re-make A's entries with offsets shifted, so build combined by hand
  const Ab = Buffer.from(A); const aEnd = Ab.length - 22; const aCdSize = Ab.readUInt32LE(aEnd + 12), aCdOff = Ab.readUInt32LE(aEnd + 16), aN = Ab.readUInt16LE(aEnd + 10);
  const aCd = Buffer.from(Ab.subarray(aCdOff, aCdOff + aCdSize));
  for (let p = 0; p < aCd.length;) { aCd.writeUInt32LE(aCd.readUInt32LE(p + 42) + B.length, p + 42); p += 46 + aCd.readUInt16LE(p + 28) + aCd.readUInt16LE(p + 30) + aCd.readUInt16LE(p + 32); }
  const fake = Buffer.alloc(20); fake.writeUInt32LE(0x06054b50, 0); fake.writeUInt16LE(bN, 4 + 4 - 4 + 4); // fcnt at +8
  fake.writeUInt16LE(bN, 8); fake.writeUInt16LE(bN, 10); fake.writeUInt32LE(bCdSize, 12); fake.writeUInt32LE(bCdOff, 16);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(aN, 8); end.writeUInt16LE(aN, 10); end.writeUInt32LE(aCdSize, 12); end.writeUInt32LE(B.length + aCdOff, 16); end.writeUInt16LE(20, 20);
  const combined = Buffer.concat([Buffer.from(B.subarray(0, bCdOff + bCdSize)), Buffer.alloc(B.length - bCdOff - bCdSize), Ab.subarray(0, aCdOff), aCd, end, fake]);
  add('fake-eocd-in-last-20-bytes: SheetJS->3, copy->151', new Uint8Array(combined));
}
// overlapping entries: two CD entries pointing to the same local header (one named workbook.xml)
{ const s = std(151); const b = zip(s); add('truncated-151 (last 10 bytes cut)', b.subarray(0, b.length - 10)); }
// rels point to another workbook part; CT declares it
{
  const s = std(151); s[0] = { name: '[Content_Types].xml', data: ct('/xl/book2.xml') }; s[1] = { name: '_rels/.rels', data: rootRels('xl/book2.xml') };
  s.push({ name: 'xl/book2.xml', data: wbXml(names(3)) }); add('ct+rels->xl/book2.xml(3) while xl/workbook.xml(151)', zip(s));
  const t = std(3); t[0] = { name: '[Content_Types].xml', data: ct('/xl/book2.xml') }; t.push({ name: 'xl/book2.xml', data: wbXml(names(151)) }); add('ct->xl/book2.xml(151) while xl/workbook.xml(3)', zip(t));
  const u = std(151); u[1] = { name: '_rels/.rels', data: rootRels('xl/book2.xml') }; u.push({ name: 'xl/book2.xml', data: wbXml(names(3)) }); add('rels-only->xl/book2.xml(3), CT standard, workbook.xml(151)', zip(u));
  const w = std(151); w[0] = { name: '[Content_Types].xml', data: ct('/xl/workbook.xml', '<Override PartName="/xl/a.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>') }; w.push({ name: 'xl/a.xml', data: wbXml(names(3)) }); add('two workbooks in CT (workbook.xml 151 first, a.xml 3)', zip(w));
  const w2 = std(151); w2[0] = { name: '[Content_Types].xml', data: `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/a.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>` }; w2.push({ name: 'xl/a.xml', data: wbXml(names(3)) }); add('two workbooks in CT (a.xml 3 first, workbook.xml 151)', zip(w2));
  const x = std(151); x[0] = { name: '[Content_Types].xml', data: '<Types/>' }; add('CT empty, workbook.xml 151', zip(x));
  const y = std(151).filter((e) => e.name !== 'xl/workbook.xml'); y.push({ name: 'xl/workbook.bin', data: 'garbage' }); add('workbook.bin garbage, no xml', zip(y));
  const xb = std(3); xb.push({ name: 'xl/workbook.bin', data: 'garbage' }); add('workbook.xml 3 + workbook.bin garbage', zip(xb));
}
// duplicate exact names, docProps huge
{ const s = std(3); s.splice(3, 0, { name: 'xl/workbook.xml', data: wbXml(names(151)) }); add('dup exact workbook.xml (3 then 151)', zip(s)); }
{ const s = std(151); s.splice(3, 0, { name: 'xl/workbook.xml', data: wbXml(names(3)) }); add('dup exact workbook.xml (151 then 3)', zip(s)); }
// a non-ASCII entry name (latin1 byte 0xE4) in an otherwise plain 151-sheet workbook
add('non-ascii-name-151', zip([...std(151), { name: 'xl/media/bild-' + String.fromCharCode(0xe4) + '.png', data: 'x' }]));
return cases;
}
