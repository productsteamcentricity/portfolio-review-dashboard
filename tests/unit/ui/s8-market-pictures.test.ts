// covers: U-14 U-62 BR-3.8 D-029
// W-183: section 8's "Replace with pictures": the reading of the files (refused in words before a file is read into memory) and
// the section on screen, drawn with its hooks as w-90 draws the Downloads panel (no browser: the page's FileReader, Blob and
// Image are stand-ins here, so the browser's own decoding is not proved by this file).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { file, jpeg, pic, png, reader, reviewedStore, screen, type FakeFile, type VNode } from '../../helpers/market-pictures.ts';
import { imageSize } from '../../../app/src/views/logo.ts';
import { marketPicturesReduce, NO_MARKET, pictureMime, pictureStretched, PICTURE_LIMITS, readMarketPictures } from '../../../app/src/views/market-update.ts';

const A = pic('a.png', png(160, 90));

test('1. files are refused in words before they are read; a bad file never takes a good one with it', async () => {
  const MB = 1024 * 1024;
  const files = [
    file('z.png', png(160, 90)),
    file('notes.pdf', Buffer.from('%PDF-1.7 synthetic'), { type: 'image/png' }),
    file('huge.png', png(10, 10), { size: 12.34 * MB }),
    file('edge.png', png(10, 10), { size: 10 * MB + 1 }),
    file('broken.png', png(160, 90).subarray(0, 20)),
    file('gone.jpg', jpeg(10, 10), { gone: true }),
    file('empty.png', Buffer.alloc(0)),
    file('a.jpg', jpeg(320, 180), { type: 'application/octet-stream' }),
    file('vector.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), { type: 'image/svg+xml' }),
  ];
  const out = await readMarketPictures(files, reader);
  assert.deepEqual(out.pictures.map((p) => [p.fileName, p.widthPx, p.heightPx, p.dataUri.slice(0, p.dataUri.indexOf(','))]),
    [['z.png', 160, 90, 'data:image/png;base64'], ['a.jpg', 320, 180, 'data:image/jpeg;base64']], 'the good ones, in the order chosen, typed by their first bytes');
  assert.deepEqual(out.refused, [
    '“notes.pdf” is not a PNG or JPEG picture, so it was not taken.',
    '“huge.png” is 12.3 MB, so it was not taken; the limit is 10 MB a picture.',
    '“edge.png” is just over 10 MB, so it was not taken; the limit is 10 MB a picture.',
    '“gone.jpg” could not be read, so it was not taken. Choose it again.',
    '“empty.png” is not a PNG or JPEG picture, so it was not taken.',
    '“vector.svg” is not a PNG or JPEG picture, so it was not taken.',
    '“broken.png” could not be opened as a picture, so it was not taken; the file may be damaged.',
  ]);
  const reads = Object.fromEntries(files.map((f) => [f.name, f.reads.join(' ')]));
  assert.deepEqual([reads['huge.png'], reads['edge.png'], reads['notes.pdf'], reads['vector.svg'], reads['z.png']], ['', '', '0-8', '0-8', '0-8 whole'], 'a refused file is never read whole');
  assert.equal((await readMarketPictures([file('ten.png', png(10, 10), { size: 10 * MB })], reader)).pictures.length, 1, '10 MB itself is taken');
});

test('2. at most 30 pictures, counted before any is read; the type is read from the first bytes; the 16:9 note', async () => {
  const many = (n: number): FakeFile[] => Array.from({ length: n }, (_x, i) => file(`p${i}.png`, png(16, 9)));
  assert.equal((await readMarketPictures(many(30), reader)).pictures.length, 30);
  const over = many(31);
  assert.deepEqual(await readMarketPictures(over, reader), { pictures: [], refused: ['31 pictures were chosen and the limit is 30, so none was taken. Choose 30 or fewer.'] });
  assert.ok(over.every((f) => f.reads.join() === '0-8'), 'none read whole');
  assert.equal((await readMarketPictures([...many(30), file('x.pdf', Buffer.from('%PDF'))], reader)).pictures.length, 30, 'a file that is no picture does not count');
  const tooMany = Array.from({ length: PICTURE_LIMITS.maxPictures + 1 }, () => A);
  assert.equal(marketPicturesReduce(NO_MARKET, { type: 'market-pictures', pictures: tooMany }, () => 1), NO_MARKET, 'the store holds the limit too');
  assert.deepEqual([pictureMime(png(1, 1)), pictureMime(jpeg(1, 1)), pictureMime(Buffer.from('GIF89a..'))], ['image/png', 'image/jpeg', null]);
  assert.deepEqual([[1920, 1080], [1366, 768], [1000, 1000], [1024, 768]].map(([w, x]) => pictureStretched({ widthPx: w!, heightPx: x! })), [false, false, true, true]);
});

const click = (e: VNode): void => (e.props['onClick'] as () => void)();
const settle = async (): Promise<void> => { for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r)); };

/** Runs `fn` with stand-ins for the page's Blob, FileReader and Image (a picture "decodes" when its header gives a size). */
async function withBrowser(fn: () => Promise<void>): Promise<void> {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { Blob: g['Blob'], FileReader: g['FileReader'], Image: g['Image'] };
  g['Blob'] = class { uri: string; constructor(parts: FakeFile[], o: { type: string }) { this.uri = `data:${o.type};base64,${parts[0]!.bytes.toString('base64')}`; } };
  g['FileReader'] = class {
    result = ''; error = null; onload: () => void = () => undefined; onerror: () => void = () => undefined;
    readAsDataURL(b: { uri: string }) { this.result = b.uri; setImmediate(() => this.onload()); }
  };
  g['Image'] = class {
    src = ''; naturalWidth = 0; naturalHeight = 0;
    async decode() { const s = imageSize(this.src); if (!s) throw new Error('no'); this.naturalWidth = s.widthPx; this.naturalHeight = s.heightPx; }
  };
  try { await fn(); } finally { Object.assign(g, before); }
}
const onChange = (e: VNode, target: unknown): void => (e.props['onChange'] as (x: unknown) => void)({ currentTarget: target });

test('3. choose, preview, leave out, move, remove, back; refusals announced; every control named', () => withBrowser(async () => {
  const { store } = reviewedStore();
  const draw = await screen(store);
  const choose = async (files: FakeFile[]): Promise<void> => {
    const input = { files, value: 'x' };
    onChange(draw().el('market-pictures-file'), input);
    assert.equal(input.value, '', 'the same file can be chosen again');
    assert.equal(draw().said, `Reading ${files.length} ${files.length === 1 ? 'file' : 'files'}.`);
    await settle();
  };
  let v = draw();
  const input = v.el('market-pictures-file');
  assert.deepEqual([input.props['type'], input.props['multiple'], input.props['accept'], input.props['aria-describedby']], ['file', true, 'image/png,image/jpeg', 'market-pictures-help']);
  assert.equal(v.all.find((e) => e.type === 'label' && e.props['for'] === 'market-pictures-file')!.props['children'], 'Replace with pictures');
  assert.ok(v.text.includes('up to 30 pictures of 10 MB each'));
  assert.ok(v.el('market-slide-6') && !v.el('market-pictures-back'), 'the built-in slides, and no way back to offer');
  assert.equal(v.el('market-pictures-said').props['role'], 'status');
  await choose([file('x.pdf', Buffer.from('%PDF'))]);
  assert.equal(draw().said, "No picture was taken; nothing changed. “x.pdf” is not a PNG or JPEG picture, so it was not taken.");
  assert.equal(store.get().market, NO_MARKET);

  await choose([file('one.png', png(160, 90)), file('bad.png', png(160, 90).subarray(0, 12)), file('two.png', png(100, 100))]);
  v = draw();
  assert.equal(v.said, "2 pictures in use in place of the month's slides. “bad.png” could not be opened as a picture, so it was not taken; the file may be damaged.");
  assert.ok(v.text.includes('Dec 2026 slides replaced by 2 pictures'), 'the source line');
  assert.ok(!v.el('market-slide-1') && !v.text.includes('Chart data'), 'the built-in slides are not shown');
  assert.deepEqual(v.all.filter((e) => e.type === 'img').map((e) => [e.props['alt'], String(e.props['src']).slice(0, 22)]),
    [['Market Update picture 1, one.png', 'data:image/png;base64,'], ['Market Update picture 2, two.png', 'data:image/png;base64,']]);
  assert.equal(v.text.split('This picture is not in the 16:9 shape of a slide, so it is stretched to fill it.').length - 1, 1, 'said of the square one only');
  assert.ok(v.text.includes('lost when the page is reloaded'));
  for (const b of v.all.filter((e) => e.type === 'button')) assert.ok(b.props['type'] === 'button' && (b.props['aria-label'] || b.props['id'] === 'market-pictures-back'), String(b.props['id']));
  assert.deepEqual(['Move up, picture 1', 'Move down, picture 1', 'Move down, picture 2'].map((l) => v.label(l).props['aria-disabled']), ['true', undefined, 'true']);

  const was = store.get();
  click(v.label('Move up, picture 1'));
  assert.equal(store.get(), was, 'the first one does not move up');
  click(v.label('Move down, picture 1'));
  v = draw();
  assert.deepEqual(store.get().market.pictures!.map((p) => p.fileName), ['two.png', 'one.png']);
  assert.equal(v.said, '“one.png” is now picture 2 of 2.');
  onChange(v.label('Picture 1 in the deck'), { checked: false });
  v = draw();
  assert.ok(v.text.includes('Picture 1 of 2: two.png, left out of the deck') && v.text.includes('replaced by 2 pictures, 1 in the deck'), v.text.slice(0, 900));

  await choose([file('y.gif', Buffer.from('GIF89a..'))]);
  assert.ok(draw().said.startsWith('No picture was taken; the 2 pictures in use stay as they were.'), 'nothing good in the choice: the pictures in use stay');
  assert.equal(store.get().market.pictures!.length, 2);
  click(draw().label('Remove picture 1'));
  assert.equal(draw().said, '“two.png” is removed; 1 picture in use.');
  click(draw().el('market-pictures-back'));
  v = draw();
  assert.equal(v.said, "The month's slides are back as you left them.");
  assert.ok(v.el('market-slide-6') && !v.el('market-pictures-back'));

  store.dispatch({ type: 'market-pictures', pictures: [A] });
  v = draw();
  onChange(v.el('market-pictures-file'), { files: [file('late.png', png(16, 9))], value: '' });
  click(v.el('market-pictures-back'));
  await settle();
  assert.equal(store.get().market.pictures, undefined, 'a reading overtaken by the way back changes nothing');
}));

test('4. no long dash in the files of section 8 (D-029)', () => {
  for (const f of ['views/market-update.ts', 'ui/sections/s8-market-updates.tsx', 'exports/pptx/components/C-04-market-update.ts']) {
    assert.doesNotMatch(fs.readFileSync(path.join(REPO, 'app', 'src', f), 'utf8'), /[–—]/, f);
  }
});
