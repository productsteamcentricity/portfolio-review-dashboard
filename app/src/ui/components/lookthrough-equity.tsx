// The equity look-through of one scope (plan M4b, piece V3; parity rows U-24, E-34, E-35, E-39, E-134): effective equity
// gross, hedged and net; coverage beside the block; stock counts; market cap; the top 10 sector lines with the top three
// together; the top 20 company lines (W-39, W-42: the lines never ranked are named, with the owner's ruling for the source's
// catch-all sectors and the default mark for the rest); the holdings included and left out. Every figure and sentence comes from views/lookthrough.ts
// equityVM (the one source the slides and sheets will read too): this component prints, it never computes.
// Dates: only the equity analytics record a date; the heading states it (W-29b, review F3) and that the other data record none;
// each holding shows the date of its own record, and a holding whose block records none shows "not recorded" (never the equity
// date). W-81: a holding read from the uploaded client statement shows the date the analyst typed for it, if any; the heading
// and the dates sentence then say so (views/lookthrough.ts asOnHeading, LT_DATES_TEXT_TYPED). W-95: with none typed, the base
// file's latest Valuation Date or the review's as-on date, said as such (LT_DATES_TEXT_UPLOAD).

import type { AllocationVM, EquityVM, Note } from '../../views/lookthrough-vm.ts';
import { unitName } from '../../views/format.ts';
import { Group } from './group.tsx';
import { FigureText } from './figure-text.tsx';
import { Notes } from './notes.tsx';
import { ContributorsTable, CoverageLine, LeftOutView, LtTableView, tableProps } from './lookthrough-parts.tsx';

/** The dates sentence (plan section 4, "Dates"). */
export const LT_DATES_TEXT = 'Data dates: only the equity analytics record one. The hybrid and debt analytics and the stock reference record none, so their holdings show "not recorded"; no other date stands in for theirs.';

/** The notes of the two view-models, each once (the same id is the same sentence). */
function notesOf(a: readonly Note[], b: readonly Note[]): Note[] {
  const seen = new Set(a.map((n) => n.id));
  return [...a, ...b.filter((n) => !seen.has(n.id))];
}

export function EquityLookthrough({ vm, allocation, scopeLabel }: { vm: EquityVM; allocation: AllocationVM; scopeLabel: string }) {
  const unit = vm.unit;
  return (
    <>
      <Group id="group-lt-equity" title="Equity look-through" note={<><span id="lt-equity-scope">{scopeLabel}</span>. <span id="lt-equity-asof">{vm.asOn}</span>.</>}>
        <ul class="ledger" aria-label="Equity look-through headline">
          <li class="ledger-cell">
            <span class="ledger-label">Equity exposure ({unitName(unit)})</span>
            <span id="lt-equity-exposure" class={vm.exposure.display.negative ? 'ledger-value neg' : 'ledger-value'}><FigureText figure={vm.exposure} /></span>
          </li>
          {vm.effective.map((r) => (
            <li class="ledger-cell" key={r.key}>
              <span class="ledger-label">{r.label}</span>
              <span id={`lt-${r.key.split('.').pop()}`} data-key={r.pct.key} class={r.pct.display.negative ? 'ledger-value neg' : 'ledger-value'}><FigureText figure={r.pct} /></span>
            </li>
          ))}
        </ul>
        {vm.why.length > 0 ? <p class="muted" id="lt-equity-why">{vm.why.join(' ')}</p> : null}
        <CoverageLine id="lt-equity-coverage" coverage={vm.coverage} />
        <div class="group-cols">
          <div>
            <LtTableView id="lt-equity-effective" caption="Effective equity, share of the scope's market value" rows={vm.effective} unit={unit} labelHead="Equity" />
            <LtTableView id="lt-allocation-beside" caption="Beside the split, not added to it" rows={allocation.beside} unit={unit} labelHead="Line" />
          </div>
          <LtTableView id="lt-allocation" caption="Market value split by look-through: net equity, debt and cash, the rest" rows={allocation.rows} total={allocation.total} unit={unit} labelHead="Line" />
        </div>
        <p class="muted" id="lt-equity-positions">
          {vm.positions.label}: <FigureText figure={vm.positions.total} />; different companies: <FigureText figure={vm.positions.unique} />;
          of which named without an ISIN: <FigureText figure={vm.positions.byName} />.
        </p>
      </Group>

      <Group id="group-lt-equity-mix" title="Market cap, sectors and companies" note={`Equity look-through, ${vm.mix.shareOf}`}>
        {/* W-29b (review B2): coverage beside this block too (condition 6), and what the shares are shares of */}
        <CoverageLine id="lt-equity-mix-coverage" coverage={vm.coverage} />
        <p class="muted" id="lt-equity-mix-basis">{vm.mix.text}</p>
        <div class="group-cols">
          <LtTableView id="lt-equity-mcap" caption={`Market cap, ${vm.mix.shareOf}`} {...tableProps(vm.marketCap)} unit={unit} labelHead="Class" />
          <div>
            {/* W-39 (review V-34b FU2): "lines", for a table may hold the source's catch-all lines, never ranked as a sector */}
            <LtTableView id="lt-equity-sectors" caption={`Top 10 sector lines, ${vm.mix.shareOf}`} {...tableProps(vm.sectors)} unit={unit} labelHead="Sector" />
            <p class="muted" id="lt-equity-top3">{vm.topThreeLabel}: <FigureText figure={vm.topThreeSectors} /></p>
            {vm.sectorsNotRanked !== null ? <p class="muted" id="lt-equity-sectors-not-ranked">{vm.sectorsNotRanked}</p> : null}
          </div>
        </div>
        {/* CR-0076: once on the page, small, only where an arbitrage fund is held */}
        {vm.arbitrage ? <p class="muted" id="lt-equity-arbitrage">{[vm.arbitrage.note, vm.arbitrage.asHeld].filter((x) => x !== null).join(' ')}</p> : null}
        <LtTableView id="lt-equity-companies" caption={`Top 20 company lines, ${vm.mix.shareOf}`} {...tableProps(vm.companies)} unit={unit} labelHead="Company"
          extra={{ head: 'Market cap', byKey: vm.companyMarketCap }} />
        {vm.companiesNotRanked !== null ? <p class="muted" id="lt-equity-companies-not-ranked">{vm.companiesNotRanked}</p> : null}
      </Group>

      <Group id="group-lt-equity-holdings" title="Holdings included and left out">
        <CoverageLine id="lt-equity-coverage-2" coverage={vm.coverage} />
        <ContributorsTable id="lt-equity-contributors" block={vm} unit={unit} />
        <LeftOutView id="lt-equity-exclusions" leftOut={allocation.leftOut} unit={unit} />
        {/* W-81: with a date the analyst typed for the uploaded statement, the view's sentence (this one would be untrue) */}
        <p class="muted" id="lt-equity-dates">{vm.datesNote ?? LT_DATES_TEXT}</p>
        {vm.uploadNote ? <p class="muted" id="lt-equity-upload-dates">{vm.uploadNote}</p> : null}
      </Group>

      <Group id="group-lt-equity-notes" title="Equity look-through notes">
        <Notes notes={notesOf(vm.notes, allocation.notes)} />
      </Group>
    </>
  );
}
