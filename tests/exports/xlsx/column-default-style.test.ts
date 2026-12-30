// covers: E-75 E-156 D-039 (the writer's additive column-default style, PLAN-01 D3)
// The column-default style (`ColumnSpec.defaultStyle`, written on `<col style>`) is additive: M1.4's workbooks are
// byte-identical to those of the writer on main 0e483b6. The golden SHA-256s below were computed with that writer
// (before the change, in IST and in UTC, the same values) over the spike workbook and the overview workbook of every
// M1.4 synthetic sample, preview and release channels.
// W-106 (KI-422): the Read Me's Mode row no longer prints the milestone text; these samples pass no mode, so the row is
// blank with NOT AVAILABLE. The overview hashes were taken again; each differs from the one before in the Read Me sheet part
// (xl/worksheets/sheet1.xml) only, every other part byte-identical (checked part by part against main 0c66762).
// CR-0068 (D375): a holding of no known class is "Not classified", no longer "Unknown". Only the "all-classes" sample has one: its two
// hashes were taken again. Against f00172c4 that word is the one change, in ten cells of sheets 3 to 6 (checked part by part).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { writeWorkbook } from '../../../app/src/exports/xlsx/writer.ts';
import { buildOverviewWorkbook } from '../../../app/src/exports/xlsx/overview-workbook.ts';
import type { WorkbookSpec } from '../../../app/src/exports/xlsx/spec.ts';
import { partText, unzip } from '../../helpers/unzip.ts';
import { spikeWorkbookSpec, sampleInput, SAMPLE_NAMES } from './sample-input.ts';

const GOLDEN: Readonly<Record<string, string>> = {
  spike: '707e4e5a852882c0eb82fe1e117a6ed6e9033f78ee5f2e8930cd11eeafe0d3b0',
  'standard preview': '0e4121d6e4093361d0d2ef5edc69963005b356e7aa5e97ad0d0619e692de671e',
  'standard release': '21ee2297827fb6682aa2b093497fcf105a7881339e3792557786e23caef75b95',
  'lakh preview': '6d47e204befd2794148edb6280cec49be17e9db602b75f1acc579205e029f2f9',
  'lakh release': 'e747dd3c700fe1a765963cd608d6622ab448bcd318314b316d578b14d946b7c8',
  'blank-invested preview': 'd78c49a546ba0be40093cff38edc580b5d06bb0d25ac431b0d21e4bb673dc065',
  'blank-invested release': '496582f921491a93bfe30a0fed52fe8bd3de831afe2a79d50b8104883da5cfec',
  'all-classes preview': '162ad7d9f4e1fbb035b4d6e9a1aac1ff2b5d5c4197adcba7d1fd6ab96dbe62e4',
  'all-classes release': '87ee52af18b3c4b5093d9571da8b6d2db749544c5e49af266e46ba5ddc5fc4b4',
  'zero-cmv preview': '0e79c49ec087f9ad11ed96cf2c397d17d58303fd452e13ec325093e8b2e6d941',
  'zero-cmv release': '1dbf8ff6483b73fc745868270209ad4389a24fdb08913b8a40e32dc0a4b17d8e',
  'na-cmv preview': '0be045e40bfe0e91fd88380427b13089640e5ca5e716252b0866a4cc2aba78c4',
  'na-cmv release': 'eb9c80ce21eba40dad6921ce5f9c33bc87e9a5d7e7f2ed4997cc5aed6ce83330',
  'single-entity preview': 'b19d6b613ef3d95d093774412676529eac5c91f06b778795f397e57bce3af224',
  'single-entity release': '1192779cfa0d2884780373fddb4ce0aa59002e450c8133eaf110da8c0673a107',
  'blank-entities preview': '279d024b6c4895328983aaa5a35a3a8bb64d1023cb5e6608751cc95f0b6b813b',
  'blank-entities release': '4ec67973247c8c3348dbe89adc901f0445d3577cdbd584f072adaf6ac6273dc6',
  'hostile preview': '21e9b4a31ad9e48d456ff54e310a5bcf3d9e697bdcd5341236f15ba2404448a4',
  'hostile release': '32625d6b0732c756ccb502e511d953004d36e0a9370b45d0aab5246921fdbfaa',
};

const sha = (b: Uint8Array): string => crypto.createHash('sha256').update(b).digest('hex');

describe('column-default style is additive (PLAN-01 D3)', () => {
  test('M1.4 workbooks are byte-identical to the writer on main', () => {
    assert.equal(sha(writeWorkbook(spikeWorkbookSpec())), GOLDEN.spike);
    for (const n of SAMPLE_NAMES) {
      for (const ch of ['preview', 'release'] as const) {
        assert.equal(sha(buildOverviewWorkbook(sampleInput(n, { channel: ch }))), GOLDEN[`${n} ${ch}`], `${n} ${ch}`);
      }
    }
    assert.equal(Object.keys(GOLDEN).length, 1 + SAMPLE_NAMES.length * 2, 'every sample has its golden hash');
  });
  test('a column with a default style gets <col style> pointing at an xf with that number format; others get none', () => {
    const spec: WorkbookSpec = {
      sheets: [{
        name: 'T', freeze: { rows: 1, cols: 0 }, filter: false, rows: [],
        columns: [{ header: 'When', width: 12, defaultStyle: { fmt: 'date' } }, { header: 'Plain', width: 12 }],
      }],
      definedNames: [],
    };
    const parts = unzip(writeWorkbook(spec));
    const sheet = partText(parts, 'xl/worksheets/sheet1.xml');
    const m = /<col min="1" max="1" width="12" style="(\d+)" customWidth="1"\/><col min="2" max="2" width="12" customWidth="1"\/>/.exec(sheet);
    assert.ok(m, sheet);
    const styles = partText(parts, 'xl/styles.xml');
    const xfs = [...(/<cellXfs[^>]*>(.*?)<\/cellXfs>/s.exec(styles)![1]!).matchAll(/<xf [^>]*numFmtId="(\d+)"/g)].map((x) => Number(x[1]));
    assert.equal(xfs[Number(m![1])], 167, 'the house date format (numFmtId 167)');
  });
});
