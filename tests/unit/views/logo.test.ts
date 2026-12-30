// covers: U-07 KI-020
// Logo sizes from synthetic image headers built here (no real image): a PNG's IHDR and a JPEG's SOF0 or SOF2 frame,
// after an APP0 segment and fill bytes. Anything else gives null. Base64 is decoded without a browser global.
// CR-0062: whether a picture has a solid ground (a JPEG; a PNG with no alpha channel and no transparency chunk), from the same headers;
// and, after its review, the ground read from the picture's corner pixels: a 32-bit PNG painted solid, and whether the ground is white.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MAX_LOGO_BYTES, builtInLogos, decodeBase64, encodeBase64, groundOfCorners, imageSize, logoFromBytes, logoGround, solidGround, type Pixel } from '../../../app/src/views/logo.ts';
import { REPO } from '../../helpers/sheetjs.ts';

const u32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number): number[] => [(n >>> 8) & 255, n & 255];
const uri = (mime: string, bytes: number[]): string => `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;

/** A PNG signature and IHDR chunk of the given size (the CRC is not checked by the reader). */
function png(w: number, h: number): number[] {
  return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...u32(13), 0x49, 0x48, 0x44, 0x52, ...u32(w), ...u32(h), 8, 6, 0, 0, 0, 0, 0, 0, 0];
}

/** A JPEG: SOI, an APP0 segment, a fill byte, then a frame header SOFn of the given size. */
function jpeg(w: number, h: number, sof = 0xc0): number[] {
  const app0 = [0xff, 0xe0, ...u16(16), 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const dqt = [0xff, 0xdb, ...u16(4), 0, 0];
  const sofSeg = [0xff, sof, ...u16(17), 8, ...u16(h), ...u16(w), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return [0xff, 0xd8, ...app0, 0xff, ...dqt, ...sofSeg, 0xff, 0xd9];
}

describe('imageSize', () => {
  test('PNG: width and height from IHDR', () => {
    assert.deepEqual(imageSize(uri('image/png', png(320, 96))), { widthPx: 320, heightPx: 96 });
    assert.deepEqual(imageSize(uri('image/png', png(70000, 1))), { widthPx: 70000, heightPx: 1 });
  });
  test('JPEG: from SOF0 and from SOF2 (progressive), past APP0, DQT and a fill byte', () => {
    assert.deepEqual(imageSize(uri('image/jpeg', jpeg(640, 200))), { widthPx: 640, heightPx: 200 });
    assert.deepEqual(imageSize(uri('image/jpeg', jpeg(1024, 768, 0xc2))), { widthPx: 1024, heightPx: 768 });
  });
  test('anything else is null', () => {
    assert.equal(imageSize(uri('image/gif', png(10, 10))), null, 'not PNG or JPEG');
    assert.equal(imageSize(uri('image/png', jpeg(10, 10))), null, 'mime and bytes disagree');
    assert.equal(imageSize(uri('image/png', png(0, 10))), null, 'zero width');
    assert.equal(imageSize(uri('image/jpeg', [0xff, 0xd8, 0xff, 0xda, 0, 2])), null, 'scan before a frame');
    assert.equal(imageSize(uri('image/jpeg', jpeg(10, 10, 0xc1))), null, 'SOF1 is not read');
    assert.equal(imageSize('data:image/png;base64,@@@@'), null);
    assert.equal(imageSize('data:image/png,abc'), null);
    assert.equal(imageSize('logo.png'), null);
    assert.equal(imageSize(uri('image/png', png(10, 10).slice(0, 20))), null, 'cut short');
  });
});

describe('base64 and logos from files', () => {
  test('decode and encode agree with Node for every length', () => {
    for (let n = 0; n < 12; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255);
      const b64 = Buffer.from(bytes).toString('base64');
      assert.equal(encodeBase64(bytes), b64);
      assert.deepEqual([...decodeBase64(b64)!], [...bytes]);
    }
    assert.equal(decodeBase64('a'), null);
    assert.equal(decodeBase64('ab!d'), null);
  });
  test('logoFromBytes: a PNG within 512 KB is taken; too large or another type is refused with a reason', () => {
    const ok = logoFromBytes(Uint8Array.from(png(200, 50)), 'image/png', 'uploaded', 'Uploaded logo');
    assert.ok(!('error' in ok));
    if (!('error' in ok)) {
      assert.deepEqual([ok.widthPx, ok.heightPx, ok.id], [200, 50, 'uploaded']);
      assert.match(ok.dataUri, /^data:image\/png;base64,/);
    }
    const big = new Uint8Array(MAX_LOGO_BYTES + 1);
    big.set(png(10, 10));
    assert.match((logoFromBytes(big, 'image/png', 'u', 'U') as { error: string }).error, /limit is 512 KB/);
    assert.match((logoFromBytes(Uint8Array.from(png(10, 10)), 'image/gif', 'u', 'U') as { error: string }).error, /PNG or JPEG/);
    assert.match((logoFromBytes(Uint8Array.from([1, 2, 3]), 'image/png', 'u', 'U') as { error: string }).error, /not a PNG or JPEG/);
  });
  test('built-in logos get their sizes; an unreadable one is left out', () => {
    const logos = builtInLogos([
      { id: 'one', label: 'One', dataUri: uri('image/png', png(300, 100)) },
      { id: 'bad', label: 'Bad', dataUri: 'data:image/png;base64,AAAA' },
    ]);
    assert.deepEqual(logos.map((l) => [l.id, l.widthPx, l.heightPx]), [['one', 300, 100]]);
  });
});

describe('solidGround (CR-0062)', () => {
  /** A PNG of one colour type: its IHDR, the chunks given (type and data length; the CRC is not checked), then IEND. */
  const pngOf = (colourType: number, chunks: ReadonlyArray<[string, number]>): number[] => {
    const head = png(64, 16);
    head[25] = colourType;
    const body = chunks.flatMap(([type, n]) => [...u32(n), ...[...type].map((c) => c.charCodeAt(0)), ...Array.from({ length: n }, () => 0), 0, 0, 0, 0]);
    return [...head, ...body, ...u32(0), 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0];
  };
  test('a JPEG always; a PNG of grey, colour or a palette without a transparency chunk', () => {
    assert.equal(solidGround(uri('image/jpeg', jpeg(640, 200))), true);
    assert.equal(solidGround(uri('image/jpeg', jpeg(640, 200, 0xc2))), true);
    for (const type of [0, 2, 3]) assert.equal(solidGround(uri('image/png', pngOf(type, [['IDAT', 5]]))), true, `colour type ${type}`);
    assert.equal(solidGround(uri('image/png', pngOf(3, [['PLTE', 6], ['pHYs', 9], ['IDAT', 5]]))), true, 'a palette with no transparency chunk, past other chunks');
  });
  test('a PNG that can be see-through is not: an alpha channel (grey or colour), or a transparency chunk before the picture data', () => {
    for (const type of [4, 6]) assert.equal(solidGround(uri('image/png', pngOf(type, [['IDAT', 5]]))), false, `colour type ${type}`);
    assert.equal(solidGround(uri('image/png', pngOf(3, [['PLTE', 6], ['tRNS', 2], ['IDAT', 5]]))), false, 'a palette with see-through entries');
    assert.equal(solidGround(uri('image/png', pngOf(2, [['tRNS', 6], ['IDAT', 5]]))), false, 'one colour made see-through');
    assert.equal(solidGround(uri('image/png', pngOf(3, [['PLTE', 6], ['IDAT', 5], ['tRNS', 2]]))), true, 'a chunk after the picture data is not read');
  });
  test('not a readable PNG or JPEG: false, so nothing is said about it', () => {
    assert.equal(solidGround('data:image/png;base64,AAAA'), false);
    assert.equal(solidGround(uri('image/png', jpeg(10, 10))), false, 'mime and bytes disagree');
    assert.equal(solidGround(uri('image/gif', png(10, 10))), false);
    assert.equal(solidGround('not a data URI'), false);
    assert.equal(solidGround(uri('image/jpeg', [0xff, 0xd8, 0xff, 0xda, 0, 2])), false);
  });
  test('the built-in logos, both forms of each, are see-through: the deck places them on its grounds with no box', () => {
    const brand = JSON.parse(fs.readFileSync(path.join(REPO, 'app', 'src', 'config', 'brand-logos.json'), 'utf8')) as { logos: Array<{ id: string; dataUri: string; darkUri?: string }> };
    assert.equal(brand.logos.length, 3);
    for (const l of brand.logos) assert.deepEqual([solidGround(l.dataUri), solidGround(l.darkUri!)], [false, false], l.id);
  });
});

describe('the ground from the corner pixels (CR-0062, after its review)', () => {
  const four = (p: Pixel): Pixel[] => [p, p, p, p];
  const WHITE: Pixel = [255, 255, 255, 255], CREAM: Pixel = [255, 250, 235, 255], NAVY: Pixel = [10, 20, 60, 255], NONE: Pixel = [0, 0, 0, 0];
  /** A 32-bit PNG (colour type 6) and a JPEG, by their headers. */
  const png32 = uri('image/png', png(64, 16)), jpg = uri('image/jpeg', jpeg(64, 16));
  test('see-through unless every corner is opaque; then white, or coloured', () => {
    assert.equal(groundOfCorners(four(NONE)), 'clear');
    assert.equal(groundOfCorners(four(WHITE)), 'white');
    assert.equal(groundOfCorners(four(CREAM)), 'coloured', 'a cream ground is not white: its blue is 235');
    assert.equal(groundOfCorners(four(NAVY)), 'coloured');
    assert.equal(groundOfCorners([WHITE, WHITE, WHITE, NONE]), 'clear', 'one corner see-through: a logo drawn up to its edges, not a painted ground');
    assert.equal(groundOfCorners([WHITE, WHITE, WHITE, [255, 255, 255, 128]]), 'clear', 'half see-through is not opaque');
    assert.equal(groundOfCorners([WHITE, WHITE, NAVY, WHITE]), 'coloured', 'one corner of another colour');
    assert.equal(groundOfCorners(four([252, 251, 250, 255])), 'white', 'the white of a JPEG is seldom 255 everywhere');
    assert.equal(groundOfCorners(four([252, 251, 249, 255])), 'coloured', 'under 250 in one colour');
    assert.equal(groundOfCorners(four([255, 255, 255, 250])), 'white');
    assert.equal(groundOfCorners([]), 'clear', 'no pixel read: nothing is claimed');
  });
  test('the pixels decide where they are read: a 32-bit PNG painted solid is solid, though its file could be see-through', () => {
    assert.equal(solidGround(png32), false, 'the file: colour type 6');
    assert.equal(logoGround(png32, null), 'clear', 'not read: the file decides');
    assert.equal(logoGround(png32, four(WHITE)), 'white');
    assert.equal(logoGround(png32, four(CREAM)), 'coloured');
    assert.equal(logoGround(png32, four(NONE)), 'clear');
  });
  test('not read: a JPEG, or a PNG that cannot be see-through, is solid and its colour is not known', () => {
    assert.equal(logoGround(jpg, null), 'solid');
    assert.equal(logoGround(jpg, four(WHITE)), 'white');
    assert.equal(logoGround(jpg, four(NAVY)), 'coloured');
    assert.equal(logoGround('not a data URI', null), 'clear');
  });
});
