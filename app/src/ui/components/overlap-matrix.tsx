// The overlap screen of section 4 (plan M4b, piece V5; parity rows U-26, E-40; KI-002, KI-030, KI-041): a native table of the
// funds ticked, each cell the overlap of two funds in a heat colour (a CSS class from the view-model's band, never an inline
// style), the legend, the pairs at or above the threshold, and the funds held without a company list, named as not covered
// and in no percentage. Columns are numbered (the row gives the number and the name), so a matrix of 30 or more funds stays
// narrow per column and scrolls inside its own box, never the page. Every text is the view-model's (views/overlap.ts): no
// arithmetic here. The heat bands cut at 15%, 35% and 50% (the owner's ruling of 7 Dec 2026, KI-401); the 99.5% "in named
// companies" line and the longest list of pairs are the Moderator's defaults: the screen says so. W-85: when a hybrid fund is
// among the funds ticked, the view-model's list of them follows the measure note (#overlap-hybrid-note).
// W-37 (reviews V-27, V-28): the data date beside the table, the measure of a hybrid fund (one sentence, the owner's words), a 0.00% cell with a company in common told apart by text, the pairs list capped with its "showing n of m"
// sentence, the threshold printed one way.

import { NotesFold } from './notes-fold.tsx';
import type { OverlapChoice } from '../store.ts';
import type { HeatBand, OverlapVM } from '../../views/overlap-vm.ts';
import { HEAT_LEGEND, LISTED_IN_PART_BELOW_PCT, OVERLAP_SCOPE_NOTE, PAIRS_LIST_MAX } from '../../views/overlap.ts';
import { displayPct, unitName } from '../../views/format.ts';
import { Group } from './group.tsx';
import { FigureCell, FigureText } from './figure-text.tsx';
import { Notes } from './notes.tsx';
import { OverlapControls, type OverlapDispatch } from './overlap-controls.tsx';
import type { ComponentChildren } from 'preact';

/** The defaults of this screen, marked on it (W-33): not the owner's, not yet confirmed. W-85: the heat bands left this
 * sentence (the owner ruled them on 7 Dec 2026, KI-401). */
export const OVERLAP_DEFAULTS = `The line below which a fund is marked with its share in named companies (${displayPct({ kind: 'value', v: LISTED_IN_PART_BELOW_PCT, unit: 'pct', prov: { sources: [], method: 'default' } }).text} of the fund) and the longest list of pairs (${PAIRS_LIST_MAX} rows) are fixed.`;
/** What a client or adviser scope does to the overlap: views/overlap.ts (W-118b2 fix 1: moved there, word for word, so the
 * workbook's Overlap sheet prints the same constant); re-exported for this screen's tests. */
export { OVERLAP_SCOPE_NOTE } from '../../views/overlap.ts';

const heatClass = (b: HeatBand): string => `heat heat-${b}`;

export function Legend({ id = 'overlap-legend' }: { id?: string }) {
  return (
    <ul class="overlap-legend" id={id} aria-label="Heat colours">
      {HEAT_LEGEND.map((e) => (
        <li key={e.band}><span class={`overlap-swatch ${heatClass(e.band)}`} aria-hidden="true" /> {e.label}</li>
      ))}
    </ul>
  );
}

/** CR-0020: exported with its id and caption, for page 2 of the CIO pages (the same table and heat colours). */
export function Matrix({ vm, id = 'overlap-matrix', caption = 'Overlap of each pair of funds ticked, share of the fund\'s whole portfolio' }: { vm: OverlapVM; id?: string; caption?: string }) {
  const idx = vm.matrix.fundIndexes;
  if (idx.length < 2) return null;
  const fund = (i: number) => vm.funds[i]!;
  return (
    <div class="table-scroll overlap-scroll" tabIndex={0} role="region" aria-labelledby={`${id}-caption`}>
      <table class="data overlap-matrix" id={id}>
        <caption id={`${id}-caption`}>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Fund</th>
            {idx.map((i) => <th key={i} scope="col" class="num"><abbr title={fund(i).label}>{fund(i).number}</abbr><span class="sr-only overlap-col-name"> {fund(i).label}</span></th>)}
          </tr>
        </thead>
        <tbody>
          {vm.matrix.cells.map((row, r) => (
            <tr key={idx[r]}>
              <th scope="row" class="overlap-fund-name">{fund(idx[r]!).number}. {fund(idx[r]!).label}{fund(idx[r]!).listedMark !== null ? <sup class="marker">{fund(idx[r]!).listedMark}</sup> : null}</th>
              {row.map((c) => (
                <td key={c.key} data-key={c.key} class={`num ${heatClass(c.heat)}`} title={c.commonText ?? undefined}>
                  {c.figure ? <FigureText figure={c.figure} /> : c.text}
                  {/* the words in the cell only where the figure alone cannot tell them apart (0.00%); else in its title and, for a
                      screen reader and the page's text, a visually hidden span (W-39, review V-32 F3) whose containing block is the
                      cell (shell.css), so that the spans of a large matrix never widen the page */}
                  {c.commonShown ? <>{' '}<span class="overlap-common">{c.commonText}</span></> : c.commonText !== null ? <span class="sr-only">, {c.commonText}</span> : null}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Pairs({ vm }: { vm: OverlapVM }) {
  if (vm.unavailable || vm.counts.selected < 2) return null;
  if (vm.meta.thresholdPct <= 0) return <p class="muted" id="overlap-pairs-all">At {vm.meta.thresholdText} every pair is in the matrix above; move the slider to list the pairs at or above a share.</p>;
  if (vm.pairs.length === 0) return <p class="muted" id="overlap-pairs-none">No pair of the funds ticked is at or above {vm.meta.thresholdText}.</p>;
  return (
    <>
    <p class="muted" id="overlap-pairs-shown">{vm.pairsListText}</p>
    <div class="table-scroll overlap-scroll" tabIndex={0} role="region" aria-labelledby="overlap-pairs-caption">
      <table class="data" id="overlap-pairs">
        <caption id="overlap-pairs-caption">Pairs at or above {vm.meta.thresholdText}, largest first</caption>
        <thead>
          <tr>
            <th scope="col">Fund</th>
            <th scope="col">Fund</th>
            <th scope="col" class="num">Overlap</th>
            <th scope="col" class="num">Companies in common</th>
          </tr>
        </thead>
        <tbody>
          {vm.pairs.map((p) => (
            <tr key={p.key} data-key={p.key}>
              <td>{vm.funds[p.a]!.number}. {p.labelA}</td>
              <td>{vm.funds[p.b]!.number}. {p.labelB}</td>
              <FigureCell figure={p.figure} />
              <td class="num">{p.commonCompanies}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

function NotCovered({ vm }: { vm: OverlapVM }) {
  /* CR-0076: an arbitrage fund held is in no overlap; one line says so, and the list below is the other funds' */
  const left = vm.arbitrageNote ? <p class="muted" id="overlap-arbitrage-out">{vm.arbitrageNote}</p> : null;
  if (vm.notCovered.length === 0) return <>{left}<p class="muted" id="overlap-not-covered-none">{left ? 'Every other fund held has a company list.' : 'Every fund held has a company list.'}</p></>;
  return (
    <>
      {left}
      <h4 id="overlap-not-covered-title">Funds held without a company list: not covered, in no percentage here</h4>
      <ul class="plain-list" id="overlap-not-covered" aria-labelledby="overlap-not-covered-title">
        {vm.notCovered.map((x) => (
          <li key={x.key} data-key={x.key}><span class="overlap-nc-label">{x.label}</span>: <span class={x.cmv.display.negative ? 'neg' : undefined}><FigureText figure={x.cmv} /></span> {unitName(vm.meta.unit)}. {x.reason}.</li>
        ))}
      </ul>
    </>
  );
}

/** `shownNotes`: the ids of the notes the look-through screens above already print; each note is printed once on the page. */
/** W-192: `download`, the "Download overlap as PNG" button (ui/components/overlap-download.tsx), drawn under the legend. */
export function OverlapScreen({ vm, choice, dispatch, scopeLabel, shownNotes = [], download = null }: { vm: OverlapVM; choice: OverlapChoice; dispatch: OverlapDispatch; scopeLabel: string; shownNotes?: readonly string[]; download?: ComponentChildren }) {
  const notes = vm.notes.filter((n) => !shownNotes.includes(n.id));
  return (
    <>
      <Group id="group-overlap" title="Fund overlap" note={<span id="overlap-scope">{scopeLabel}</span>}>
        <p class="muted" id="overlap-asof">{vm.asOn}</p>
        <OverlapControls vm={vm} choice={choice} dispatch={dispatch} />
        <Matrix vm={vm} />
        {vm.funds.length > 0 ? <Legend /> : null}
        {vm.funds.length > 0 ? download : null}
        <Pairs vm={vm} />
        <NotCovered vm={vm} />
        <NotesFold n={vm.hybridNote ? 4 : 3} label="How the overlap is measured">
          <p class="muted" id="overlap-scope-note">{OVERLAP_SCOPE_NOTE}</p>
          <p class="muted" id="overlap-defaults">{OVERLAP_DEFAULTS}</p>
          <p class="muted" id="overlap-measure">{vm.measureNote}</p>
          {vm.hybridNote ? <p class="muted" id="overlap-hybrid-note">{vm.hybridNote}</p> : null}
        </NotesFold>
      </Group>
      <Group id="group-overlap-notes" title="Overlap notes">
        <Notes notes={notes} />
      </Group>
    </>
  );
}
