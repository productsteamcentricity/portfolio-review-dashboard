// The Templates group of section 1 (NB-05; parity row U-06): the blank base file template and the blank transactions
// (IRR) file template, each a workbook with its Read Me, built in the browser on request (exports/xlsx/base-template.ts,
// exports/xlsx/irr-template.ts through the store and the wiring's download path). No file is needed first, and nothing
// of the family's data goes into either. The IRR slot keeps its own template button (MOD-05's D3), and so does the capital
// gains report's (CR-0069), whose template is here too.

import type { Store } from '../store.ts';

export function TemplatesGroup({ store }: { store: Store }) {
  return (
    <div class="upload-slot">
      <p class="field-help">
        For a file put together by hand. The platform's holding report and cashflow report can be uploaded as they come;
        each template is that layout, blank, with a Read Me of the columns and the rules. The PMS/AIF statement and bonds
        templates are the headings only.
      </p>
      <div class="actions">
        <button type="button" id="download-base-template" class="btn" onClick={() => store.downloadBaseTemplate()}>
          Download a blank base file template
        </button>
        <button type="button" id="download-irr-template-2" class="btn" onClick={() => store.downloadIrrTemplate()}>
          Download a blank transactions (IRR) file template
        </button>
        <button type="button" id="download-cg-template-2" class="btn" onClick={() => store.downloadCgTemplate()}>
          Download a blank capital gains template
        </button>
        <button type="button" id="download-soa-template" class="btn" onClick={() => store.downloadClientTemplate('soa')}>
          Download a blank PMS/AIF statement template
        </button>
        <button type="button" id="download-bonds-template" class="btn" onClick={() => store.downloadClientTemplate('bonds')}>
          Download a blank bonds template
        </button>
      </div>
    </div>
  );
}
