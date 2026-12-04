// Synthetic client uploads for the PMS/AIF statement reader (app/src/ingest/soa-lookthrough.ts) and the direct-bonds
// reader (app/src/ingest/bonds.ts): invented scheme, company and instrument names, built at test time, never committed
// as a workbook. No real statement, client or person.

export const SOA_HEADER = ['Product Category', 'Scheme Name', 'Company Name', 'Corrected Name', 'Holding(%)', 'Sector', 'ISIN', 'SEBI Mcap'];

type S = { cat?: string; scheme: string; company: string; corrected?: string; hold: unknown; sector?: string; mcap?: string };
export function soaRow(x: S): unknown[] {
  return [x.cat ?? 'PMS', x.scheme, x.company, x.corrected ?? '', x.hold, x.sector ?? '', 'INE000000000', x.mcap ?? ''];
}

/** Alpha: 40 / 30 / 20 / cash 10 (total 100, no fraction). */
export function alphaRows(scheme = 'Alpha PMS Flexi', cat = 'PMS'): unknown[][] {
  return [
    soaRow({ cat, scheme, company: 'HDFC Bank Ltd', corrected: 'HDFC Bank Ltd.', hold: 40, sector: 'Bank', mcap: 'Large Cap' }),
    soaRow({ cat, scheme, company: 'Infosys Ltd.', hold: 30, sector: 'IT', mcap: 'Large Cap' }),
    soaRow({ cat, scheme, company: 'Small Co Ltd.', hold: 20, sector: 'Capital Goods', mcap: 'Small Cap' }),
    soaRow({ cat, scheme, company: 'TREPS', hold: 10, sector: 'Others', mcap: 'Large Cap' }),
  ];
}

/** The same two holdings as a percent scheme (25, 75) and as a fraction scheme (0.25, 0.75). */
export function twoRows(scheme: string, a: number, b: number, cat = 'AIF'): unknown[][] {
  return [
    soaRow({ cat, scheme, company: 'Alpha Corp Ltd.', hold: a, sector: 'IT', mcap: 'Mid Cap' }),
    soaRow({ cat, scheme, company: 'Beta Corp Ltd.', hold: b, sector: 'Bank', mcap: 'Large Cap' }),
  ];
}

export function soaFile(): unknown[][] {
  return [SOA_HEADER, ...alphaRows(), ...twoRows('Beta AIF Percent', 25, 75), ...twoRows('Gamma AIF Fraction', 0.25, 0.75)];
}

export const BONDS_HEADER = ['Instrument Name', '% Allocation', 'Rating', 'Issuer'];

export function bondsFile(): unknown[][] {
  return [BONDS_HEADER,
    ['7.18% GOI 2033', 100, 'SOV', ''],
    ['HDFC Bank NCD 2030', 60, 'CRISIL AAA', 'HDFC Bank Ltd.'],
    ['HDFC Bank NCD 2030', 40, 'ICRA AA+', 'HDFC Bank Ltd.'],
    ['Delta Finance NCD', 100, '', 'DELTA FINANCE LTD'],
  ];
}
