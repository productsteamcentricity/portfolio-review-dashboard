// CR-0020 (D239.4): "Mutual Funds: how many funds do the same job", page 2 of the CIO pages, in section 4 under the fund
// overlap: the engine's opening paragraph, the equity funds with their reading (the owner's seven labels), the categories,
// the heat map of all the scope's funds with a company list (section 4's matrix table and heat colours), the closest pairs,
// the companies held through the most funds with their rupees, and the engine's lines (sub-scale, both plans, cost). With
// too few equity funds it prints one line and no empty table. Every string is the view-model's (views/cio-pages-vm.ts).

import type { CioPage2VM } from '../../views/cio-pages-vm.ts';
import type { OverlapVM } from '../../views/overlap-vm.ts';
import { Group } from './group.tsx';
import { Legend, Matrix } from './overlap-matrix.tsx';

function Table({ id, caption, head, rows, num }: { id: string; caption: string; head: string[]; rows: string[][]; num: number[] }) {
  if (rows.length === 0) return null;
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-labelledby={`${id}-caption`}>
      <table class="data cio-table" id={id}>
        <caption id={`${id}-caption`}>{caption}</caption>
        <thead><tr>{head.map((h, i) => <th key={i} scope="col" class={num.includes(i) ? 'num' : undefined}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={`${i}:${r[0]}`}>{r.map((c, j) => <td key={j} class={num.includes(j) ? 'num' : undefined}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function CioPage2({ vm, matrix, scopeLabel }: { vm: CioPage2VM; matrix: OverlapVM | null; scopeLabel: string }) {
  if (vm.mode === 'line') {
    return (
      <Group id="group-cio-page2" title={vm.title} note={scopeLabel}>
        <p class="lead" id="cio-page2-line">{vm.text}</p>
      </Group>
    );
  }
  return (
    <Group id="group-cio-page2" title={vm.title} note={scopeLabel}>
      <p class="lead cio-opening" id="cio-page2-opening">{vm.opening}</p>
      <Table id="cio-p2-funds" caption="Equity funds" head={['Fund', 'Category', 'Value', 'Share of the portfolio', 'Reading']} num={[2, 3]} rows={vm.funds.map((f) => [f.label, f.category, f.value, f.share, f.reading])} />
      <Table id="cio-p2-categories" caption="Categories" head={['Category', 'Funds', 'Value', 'Share of the equity funds']} num={[1, 2, 3]} rows={vm.categories.map((c) => [c.category, c.funds, c.value, c.share])} />
      {matrix && matrix.matrix.fundIndexes.length >= 2
        ? (
          <>
            <Matrix vm={matrix} id="cio-p2-matrix" caption="Overlap of each pair of equity funds with a company list, share of the fund's whole portfolio" />
            <Legend id="cio-p2-legend" />
          </>
        )
        : null}
      <Table id="cio-p2-pairs" caption="Closest pairs" head={['Fund', 'Fund', 'Overlap', 'Companies in common']} num={[2, 3]} rows={vm.pairs.map((p) => [p.a, p.b, p.overlap, p.common])} />
      <Table id="cio-p2-companies" caption="Companies held through the most funds" head={['Company', 'Funds', 'Exposure through the funds']} num={[1, 2]} rows={vm.companies.map((c) => [c.label, c.funds, c.value])} />
      {vm.lines.length > 0
        ? <ul class="plain-list cio-lines" id="cio-p2-lines">{vm.lines.map((l, i) => <li key={`${i}:${l.heading}`}><span class="obs-label">{l.heading}</span> {l.text}</li>)}</ul>
        : null}
    </Group>
  );
}
