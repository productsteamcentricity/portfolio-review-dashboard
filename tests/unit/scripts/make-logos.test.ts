// covers: U-07 E-73
// CR-0081: the "Centricity Global Private Client" logo is a picture made from two masks of the company's own slides
// (buildtools/logos/sources.json), by arithmetic alone, so this holds on any machine: a scaled pixel is the mean of what it
// covers, a stroke grows by the same width on each side, and the committed file is what the committed masks make. No browser,
// no font, nothing written.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { REPO } from '../../helpers/sheetjs.ts';
import { COLOURS, form, GOLD, lockUp, LOGOS, scaled, THICKEN, thicker } from '../../../buildtools/logos/make-logos.mjs';

const DIR = path.join(REPO, 'buildtools', 'logos');
const png = createRequire(import.meta.url)(path.join(DIR, 'png.js')) as {
  decode(b: Uint8Array): { width: number; height: number; rgba: Buffer };
  encodePalette(w: number, h: number, rgba: Uint8Array, colours: number, apart?: boolean): Buffer;
};
const read = (name: string): Record<string, unknown> => JSON.parse(fs.readFileSync(path.join(DIR, name), 'utf8')) as Record<string, unknown>;
const bytesOf = (uri: string): Buffer => Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64');
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) <= 1e-9, `${what}: ${a}, not ${b}`);
const GPC = LOGOS.find((l: { id: string }) => l.id === 'gpc')!;

test('a scaled pixel is the mean of the part of the old picture it covers', () => {
  // 4 x 2 to 2 x 1: (0 + 1 + 1 + 1) / 4 and (1 + 0 + 0 + 0) / 4
  assert.deepEqual([...scaled(Float64Array.from([0, 1, 1, 0, 1, 1, 0, 0]), 4, 2, 2, 1)], [0.75, 0.25]);
  // 3 x 1 to 2 x 1: each new pixel covers one old pixel and half of the next: (1 + 0) / 1.5 and (0 + 0.3) / 1.5
  const r = scaled(Float64Array.from([1, 0, 0.3]), 3, 1, 2, 1);
  near(r[0]!, 1 / 1.5, 'left'); near(r[1]!, 0.3 / 1.5, 'right');
});

test('a stroke grows by the same width on each side, its soft edge with it', () => {
  // one full pixel in the middle of 9 x 9, 1.5 wider: full to a distance of 1.5, then 2.5 less the distance, nothing from 2.5 on
  const one = new Float64Array(81); one[4 * 9 + 4] = 1;
  const a = thicker({ w: 9, h: 9, a: one }, 1.5).a as Float64Array;
  const at = (dx: number, dy: number): number => a[(4 + dy) * 9 + 4 + dx]!;
  for (const [dx, dy, want] of [[0, 0, 1], [1, 0, 1], [-1, 1, 1], [2, 0, 0.5], [0, -2, 0.5], [2, 1, 2.5 - Math.sqrt(5)], [2, 2, 0], [3, 0, 0]] as const) near(at(dx, dy), want, `${dx}, ${dy}`);
  assert.equal(one.reduce((s, v) => s + v, 0), 1, 'the mask it is given is not changed');
  // a line three pixels wide, its last one half covered (2.5 pixels of ink): 2.5 + 2 x 1.5 = 5.5 across
  const line = new Float64Array(11 * 7); for (let y = 0; y < 7; y++) { line[y * 11 + 4] = 1; line[y * 11 + 5] = 1; line[y * 11 + 6] = 0.5; }
  const wide = thicker({ w: 11, h: 7, a: line }, 1.5).a as Float64Array;
  near([...wide.subarray(33, 44)].reduce((s, v) => s + v, 0), 5.5, 'across');
});

test('the committed file of the third logo is what its masks make, pixel by pixel, in both forms', () => {
  assert.deepEqual([GPC.height, THICKEN, COLOURS, GOLD], [312, 1.5, 128, '#BD9568'], 'its height, the width added to the script (D524), the palette and the house gold');
  const { W, H, mark, tag } = lockUp(read('sources.json'), GPC) as { W: number; H: number; mark: Float64Array; tag: Float64Array };
  assert.deepEqual([W, H], [1353, 312]);
  assert.ok(mark.every((v, i) => v + tag[i]! <= 1 + 1e-9), 'no pixel is covered twice: the script lies over the word');
  const file = (read('logos.json')['logos'] as Array<{ id: string; width: number; height: number; light: string; dark: string }>).find((l) => l.id === 'gpc')!;
  assert.deepEqual([file.width, file.height], [W, H]);
  for (const [name, ink] of [['light', 255], ['dark', 0]] as const) {
    const full = form(mark, tag, ink) as Buffer;
    const have = png.decode(bytesOf(file[name])), made = png.decode(png.encodePalette(W, H, full, COLOURS, true));
    assert.ok(have.width === W && have.height === H && have.rgba.equals(made.rgba), name);
    // the palette keeps the picture: the word pure white or black, the script the gold itself, fewer than 100 pixels off by more than 6
    let off = 0, wordOff = 0, goldOff = 0;
    const gold = [1, 3, 5].map((i) => parseInt(GOLD.slice(i, i + 2), 16));
    for (let i = 0; i < W * H; i++) {
      const o = i * 4, seen = (p: Buffer, g: number, k: number): number => (p[o + k]! * p[o + 3]!) / 255 + g * (1 - p[o + 3]! / 255);
      let e = 0; for (const g of [0, 255]) for (let k = 0; k < 3; k++) e = Math.max(e, Math.abs(seen(full, g, k) - seen(have.rgba, g, k)));
      if (e > 6) off += 1;
      if (mark[i]! >= 1 && [0, 1, 2].some((k) => have.rgba[o + k] !== ink)) wordOff += 1;
      if (tag[i]! >= 1 && gold.some((v, k) => Math.abs(have.rgba[o + k]! - v) > 1)) goldOff += 1;
    }
    assert.ok(off < 100, `${name}: ${off} pixels off by more than 6 of 255`);
    assert.deepEqual([wordOff, goldOff], [0, 0], `${name}: the word's own white or black, the script's own gold`);
  }
});
