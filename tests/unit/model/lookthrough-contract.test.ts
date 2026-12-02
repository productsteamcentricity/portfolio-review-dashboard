// covers: I-33 I-45 E-34 E-36 E-40 E-115 E-116 E-134 E-23 M4
// The look-through contract (docs/coordination/INTERFACE_CONTRACTS.md I-33; app/src/model/lookthrough.ts): types only, no
// run-time export, only model imports, every exported type re-exported by model/index.ts, and no field that copies a
// client's, a distributor's or an account's label (holdings and entities are named by id).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import * as lookthroughModel from '../../../app/src/model/lookthrough.ts';

const read = (p: string): string => fs.readFileSync(path.join(REPO, p), 'utf8');
const text = read('app/src/model/lookthrough.ts');
/* Line comments first: one of them names "engine/lookthrough/*", which would otherwise open a block comment. */
const code = text.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');

test('I-33 is types only, cites its contract and imports only model files', () => {
  assert.deepEqual(Object.keys(lookthroughModel), []);
  assert.match(text.slice(0, 300), /contract I-33/);
  const specs = [...code.matchAll(/\bfrom\s+'([^']+)'/g)].map((m) => m[1]!);
  assert.deepEqual(specs.sort(), ['./ids.ts', './scope.ts', './value.ts']);
  assert.doesNotMatch(code, /\bimport\s+(?!type\b)|\bexport\s+(?!type\b)/);
});

test('every I-33 type is re-exported by model/index.ts', () => {
  const own = [...code.matchAll(/^export type (\w+)/gm)].map((m) => m[1]!).sort();
  const block = /export type \{([^}]*)\} from '\.\/lookthrough\.ts';/.exec(read('app/src/model/index.ts'));
  assert.ok(block);
  assert.deepEqual(block[1]!.split(',').map((s) => s.trim()).filter(Boolean).sort(), own);
});

test('entities are named by id: no client, distributor, account or folio label field', () => {
  assert.doesNotMatch(code, /\b(client|distributor|account|folio)(Name|Label)s?\b/i);
  assert.match(code, /holdingIds: HoldingId\[\]/);
  assert.match(code, /clientIds: ClientId\[\]/);
});
