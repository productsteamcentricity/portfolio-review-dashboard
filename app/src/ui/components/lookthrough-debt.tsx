// The debt look-through of one scope (plan M4b, piece V4; parity rows U-24, E-33, E-36, E-37, E-115, E-116; AC-07, AC-08):
// yield and duration with their coverage and the basis of their weights; the debt exposure with its coverage and beside it the
// allocation's Debt and cash line with the lines between them; the three credit buckets, the lines beside them and what is in
// default; the rating detail; sectors; issuers with the fold note and the folded names; the holdings included and left out.
// Every figure and sentence comes from views/lookthrough.ts debtVM: this component prints, it never computes. A total row is
// the view-model's (plan condition 2); a negative line prints red with a bar of no length (condition 3).
// Dates: the debt and hybrid analytics record none; the heading says so and lends them no other date (the equity date is
// never theirs); yield and duration carry the MF Monitor's own date.

import { NotesFold } from './notes-fold.tsx';
import type { DebtVM, LtCrLine, LtDebtAverage } from '../../views/lookthrough-vm.ts';
import { creditColour } from '../../views/credit-colours.ts';
import { unitName } from '../../views/format.ts';
import { noted } from '../../views/note-mark.ts';
import { LT_DEBT_YTM_MEANING } from '../../views/lookthrough.ts';
import { Group } from './group.tsx';
import { FigureCell, FigureText } from './figure-text.tsx';
import { Notes } from './notes.tsx';
import { ContributorsTable, CoverageLine, ExclusionsView, LtTableView, tableProps } from './lookthrough-parts.tsx';
import type { LtTable } from '../../views/lookthrough-vm.ts';
import type { DisplayUnit } from '../../model/review.ts';

/** The debt exposure and the allocation's Debt and cash line, with the lines between them (W-32, part 1 f). */
function Reconcile({ id, lines, unit }: { id: string; lines: readonly LtCrLine[]; unit: DisplayUnit }) {
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-labelledby={`${id}-caption`}>
      <table class="data" id={id}>
        <caption id={`${id}-caption`}>Debt look-through and the Debt and cash line of the split</caption>
        <thead>
          <tr>
            <th scope="col">Line</th>
            <th scope="col" class="num">{unitName(unit)}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={l.key} class={i === lines.length - 1 ? 'row-total' : undefined} data-key={l.key}>
              <th scope="row">{l.label}</th>
              <FigureCell figure={l.cr} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** What an average rests on; the note of its mark where the figure carries one (CR-0086). */
const averageNote = (name: string, a: LtDebtAverage): string => { const text = `${name}: ${a.basis}`; return a.figure.display.marker ? noted(text) : text; };

/** A debt series: the table (fold applied), its fold note, and the folded components one by one (AC-07: full detail). */
function DebtSeries({ id, caption, t, unit, labelHead }: { id: string; caption: string; t: LtTable; unit: DisplayUnit; labelHead: string }) {
  return (
    <div>
      <LtTableView id={id} caption={caption} {...tableProps(t)} unit={unit} labelHead={labelHead} />
      {t.foldedRows.length > 0
        ? (
          <ul class="plain-list" id={`${id}-folded`} aria-label={`${caption}: the lines folded`}>
            {t.foldedRows.map((r) => (
              <li key={r.key} data-key={r.key}>{r.label}: <FigureText figure={r.cr} /> (<FigureText figure={r.pct} />)</li>
            ))}
          </ul>
        )
        : null}
    </div>
  );
}

/** `shownNotes`: the ids of the notes the equity look-through above already prints; each note is printed once on the page. */
export function DebtLookthrough({ vm, scopeLabel, shownNotes = [] }: { vm: DebtVM; scopeLabel: string; shownNotes?: readonly string[] }) {
  const unit = vm.unit;
  const notes = vm.notes.filter((n) => !shownNotes.includes(n.id));
  return (
    <>
      <Group id="group-lt-debt" title="Debt look-through" note={<><span id="lt-debt-scope">{scopeLabel}</span>. <span id="lt-debt-asof">{vm.asOn}</span>.</>}>
        <ul class="ledger" aria-label="Debt look-through headline">
          <li class="ledger-cell">
            <span class="ledger-label">Debt exposure ({unitName(unit)})</span>
            <span id="lt-debt-exposure" data-key={vm.exposure.key} class={vm.exposure.display.negative ? 'ledger-value neg' : 'ledger-value'}><FigureText figure={vm.exposure} /></span>
          </li>
          <li class="ledger-cell">
            <span class="ledger-label">{vm.ytm.label}</span>
            <span id="lt-debt-ytm" data-key={vm.ytm.figure.key} class="ledger-value"><FigureText figure={vm.ytm.figure} /></span>
          </li>
          <li class="ledger-cell">
            <span class="ledger-label">{vm.modifiedDuration.label}</span>
            <span id="lt-debt-duration" data-key={vm.modifiedDuration.figure.key} class="ledger-value"><FigureText figure={vm.modifiedDuration.figure} /></span>
          </li>
        </ul>
        <CoverageLine id="lt-debt-coverage" coverage={vm.coverage} />
        <Reconcile id="lt-debt-vs-allocation" lines={vm.vsAllocation.lines} unit={unit} />
        <NotesFold n={vm.vsAllocation.rounding ? 5 : 4} label="How the yield, the duration and the exposure are worked">
          <p class="muted" id="lt-debt-ytm-meaning">{LT_DEBT_YTM_MEANING}</p>
          <p class="muted" id="lt-debt-ytm-basis">{averageNote('Yield', vm.ytm)}</p>
          <p class="muted" id="lt-debt-duration-basis">{averageNote('Duration', vm.modifiedDuration)}</p>
          <p class="muted" id="lt-debt-vs-allocation-text">{vm.vsAllocation.text}</p>
          {vm.vsAllocation.rounding ? <p class="muted" id="lt-debt-vs-allocation-rounding">{vm.vsAllocation.rounding}</p> : null}
        </NotesFold>
      </Group>

      <Group id="group-lt-debt-credit" title="Credit quality" note="Shares of the debt looked through">
        <CoverageLine id="lt-debt-credit-coverage" coverage={vm.coverage} />
        <div class="group-cols">
          <div>
            <LtTableView id="lt-debt-buckets" caption="Three credit buckets and the lines beside them, shares of the debt looked through" {...tableProps(vm.buckets)} unit={unit} labelHead="Line" />
            <p class="muted" id="lt-debt-in-default">
              {vm.inDefault.label}: <span class={vm.inDefault.cr.display.negative ? 'neg' : undefined}><FigureText figure={vm.inDefault.cr} /></span>
              {' '}(<FigureText figure={vm.inDefault.pct} />)
            </p>
          </div>
          <LtTableView id="lt-debt-buckets-credit" caption="The three buckets alone, shares of the credit exposure" rows={vm.bucketsOfCredit} unit={unit} labelHead="Bucket" />
        </div>
        <div class="group-cols">
          <LtTableView id="lt-debt-groups" caption="Rating groups, shares of the debt looked through" {...tableProps(vm.ratingGroups)} unit={unit} labelHead="Group" colourOf={creditColour} />
          <DebtSeries id="lt-debt-ratings" caption="Ratings as the source gives them, shares of the debt looked through" t={vm.ratings} unit={unit} labelHead="Rating" />
        </div>
      </Group>

      <Group id="group-lt-debt-mix" title="Debt sectors and issuers" note="Shares of the debt looked through">
        <CoverageLine id="lt-debt-mix-coverage" coverage={vm.coverage} />
        <div class="group-cols">
          <DebtSeries id="lt-debt-sectors" caption="Sectors, shares of the debt looked through" t={vm.sectors} unit={unit} labelHead="Sector" />
          <DebtSeries id="lt-debt-issuers" caption={`Issuers, shares of ${vm.issuersOf}`} t={vm.issuers} unit={unit} labelHead="Issuer" />
        </div>
        {vm.directBonds ? <p class="muted" id="lt-debt-direct-bonds">{vm.directBonds}</p> : null}
      </Group>

      <Group id="group-lt-debt-holdings" title="Debt holdings included and left out">
        <CoverageLine id="lt-debt-coverage-2" coverage={vm.coverage} />
        <ContributorsTable id="lt-debt-contributors" block={vm} unit={unit} />
        <ExclusionsView id="lt-debt-exclusions" block={vm} unit={unit} none="No holding that belongs to the debt look-through is left out." />
      </Group>

      <Group id="group-lt-debt-notes" title="Debt look-through notes">
        {shownNotes.length > 0 ? <p class="muted" id="lt-debt-notes-shared">The equity look-through notes above apply here too where a figure carries their mark.</p> : null}
        <Notes notes={notes} />
      </Group>
    </>
  );
}
