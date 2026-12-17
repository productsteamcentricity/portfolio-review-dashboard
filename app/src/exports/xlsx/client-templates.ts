// W-190 (D221 item 6): the live page's two blank templates for the client look-through uploads, the headings only, as the
// live page builds them (11_app_ui.js dlTemplate): the PMS/AIF statement and the simple bonds sheet. No client data.

import type { WorkbookSpec } from './spec.ts';
import { writeWorkbook } from './writer.ts';

export const SOA_TEMPLATE_FILE_NAME = 'PMS_AIF_SOA_Template.xlsx';
export const BONDS_TEMPLATE_FILE_NAME = 'Debt_Analytics_Template.xlsx';
export const SOA_TEMPLATE_HEADINGS = ['Product Category', 'Scheme Name', 'Company Name', 'Corrected Name', 'Holding(%)', 'Sector', 'ISIN', 'SEBI Mcap'] as const;
export const BONDS_TEMPLATE_HEADINGS = ['Instrument Name', '% Allocation', 'Rating', 'Issuer'] as const;

function headingsOnly(headings: readonly string[]): WorkbookSpec {
  return { sheets: [{ name: 'Sheet1', columns: headings.map((h) => ({ header: h, width: Math.max(12, h.length + 4) })), rows: [], freeze: { rows: 1, cols: 0 }, filter: false }], definedNames: [] };
}

/** The .xlsx bytes of the blank PMS/AIF statement template. */
export function buildSoaTemplate(): Uint8Array {
  return writeWorkbook(headingsOnly(SOA_TEMPLATE_HEADINGS));
}

/** The .xlsx bytes of the blank bonds template (the simple layout). */
export function buildBondsTemplate(): Uint8Array {
  return writeWorkbook(headingsOnly(BONDS_TEMPLATE_HEADINGS));
}
