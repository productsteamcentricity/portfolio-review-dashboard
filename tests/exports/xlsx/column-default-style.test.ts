// covers: E-75 E-156 D-039 (the writer's additive column-default style, PLAN-01 D3)
// The column-default style (`ColumnSpec.defaultStyle`, written on `<col style>`) is additive: M1.4's workbooks are
// byte-identical to those of the writer on main 0e483b6. The golden SHA-256s below were computed with that writer
// (before the change, in IST and in UTC, the same values) over the spike workbook and the overview workbook of every
// M1.4 synthetic sample, preview and release channels.
// W-106 (KI-422): the Read Me's Mode row no longer prints the milestone text; these samples pass no mode, so the row is
// blank with NOT AVAILABLE. The overview hashes were taken again; each differs from the one before in the Read Me sheet part
// (xl/worksheets/sheet1.xml) only, every other part byte-identical (checked part by part against main 0c66762).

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
  'standard preview': 'ddd32001c844ce7092f0be70689b7f9a5630f8dbcfd510c54e0878592848da11',
  'standard release': '21ee2297827fb6682aa2b093497fcf105a7881339e3792557786e23caef75b95',
  'lakh preview': '58333922a24d902a24f76aa36750cda497406be831f8bb6c2040546b14bfc39b',
  'lakh release': 'e747dd3c700fe1a765963cd608d6622ab448bcd318314b316d578b14d946b7c8',
  'blank-invested preview': '9fecf6fb45d4aa94b85dadcedd78b38ad47881e8c2202ad168009afc10f05258',
  'blank-invested release': '496582f921491a93bfe30a0fed52fe8bd3de831afe2a79d50b8104883da5cfec',
  'all-classes preview': 'd4dbb5567763242550192b290d1c7e44ae1ac4189e5b40626a80fd3ba8a5e5b3',
  'all-classes release': '1218fd05b383577a3e22a4dd130a316da1cc6d48ab9ea2a561c7a0c44d3c49ee',
  'zero-cmv preview': '2df8ccd74ff67608acd844f851bc1aa7e55702b9f2af47da024475cc479c9fdd',
  'zero-cmv release': '1dbf8ff6483b73fc745868270209ad4389a24fdb08913b8a40e32dc0a4b17d8e',
  'na-cmv preview': '0d50a4714064d72b83bf240c71254e97431402574c6572dd5cd64604bb2cf441',
  'na-cmv release': '963f11ea4f1d52b2bb7679a9c304aab21ca5f5cc4df6397d685a4f2a7e9a6d08',
  'single-entity preview': '27cf804101420ab971af4b8a00bf15d44ae9c70502f9823a634568784e3e710e',
  'single-entity release': '687c2050d205624ab2b13fa7f0b289c8eec935478bb5e559e9c7fd00b4732e34',
  'blank-entities preview': 'b465f8534ebb3f7789e090e613e8840f3b59839f3dd426b1310184565faf1503',
  'blank-entities release': '4ec67973247c8c3348dbe89adc901f0445d3577cdbd584f072adaf6ac6273dc6',
  'hostile preview': 'aebe1beba4190281423988d5020937c651b5ec64a95c7ac49431c854431b69e3',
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
