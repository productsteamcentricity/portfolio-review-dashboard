// The parts the look-through screens share (plan M4b, piece V3; views/lookthrough-vm.ts): a table of lines with its share
// bar and its total, the coverage line, the included holdings and the holdings left out. Each prints what the view-model
// gives it: no arithmetic here. A total row is the view-model's (the sum of the unrounded lines, plan condition 2), never a
// sum of printed figures. A negative line prints red and its bar has no length (condition 3; the view-model's `bar` is 0).
// Bars are SVG rectangles with a width attribute of 0 to 100 (no inline style, no chart library).

import type { LtBlockVM, LtCoverage, LtExclusion, LtRow, LtTable } from '../../views/lookthrough-vm.ts';

/** A series of the view-model as the props of LtTableView. */
export const tableProps = (t: LtTable): { rows: readonly LtRow[]; total: LtRow | null; foldNote: string | null } => ({ rows: t.rows, total: t.total, foldNote: t.foldNote });
import type { DisplayUnit } from '../../model/review.ts';
import { unitName } from '../../views/format.ts';
import { FigureCell, FigureText } from './figure-text.tsx';

/** The share bar of a row: the view-model's length, nothing for a negative or missing share. */
export function ShareBar({ row }: { row: LtRow }) {
  return (
    <svg class="lt-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <rect class={row.flags.includes('negative') ? 'lt-bar-fill neg' : 'lt-bar-fill'} x="0" y="0" width={row.bar} height="8" />
    </svg>
  );
}

const rowClass = (r: LtRow): string => `row-${r.kind}${r.flags.includes('negative') ? ' is-negative' : ''}`;

/** Lines as a table: label, Crore, share, bar; the total row; the fold note. `extra` adds one text column by row key. */
export function LtTableView({ id, caption, rows, total = null, foldNote = null, unit, labelHead, extra }: {
  id: string;
  caption: string;
  rows: readonly LtRow[];
  total?: LtRow | null;
  foldNote?: string | null;
  unit: DisplayUnit;
  labelHead: string;
  extra?: { head: string; byKey: Readonly<Record<string, string>> };
}) {
  if (rows.length === 0) return <p class="muted" id={`${id}-none`}>{caption}: no line.</p>;
  const all = total ? [...rows, total] : rows;
  return (
    <>
      <div class="table-scroll" tabIndex={0} role="region" aria-labelledby={`${id}-caption`}>
        <table class="data lt-table" id={id}>
          <caption id={`${id}-caption`}>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">{labelHead}</th>
              {extra ? <th scope="col">{extra.head}</th> : null}
              <th scope="col" class="num">{unitName(unit)}</th>
              <th scope="col" class="num">Share</th>
              <th scope="col" class="lt-bar-cell"><span class="sr-only">Bar</span></th>
            </tr>
          </thead>
          <tbody>
            {all.map((r) => (
              <tr key={r.key} class={rowClass(r)} data-key={r.key}>
                <th scope="row">{r.label}</th>
                {extra ? <td>{extra.byKey[r.key] ?? ''}</td> : null}
                <FigureCell figure={r.cr} />
                <FigureCell figure={r.pct} />
                <td class="lt-bar-cell">{r.kind === 'total' ? null : <ShareBar row={r} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {foldNote ? <p class="muted" id={`${id}-fold`}>{foldNote}</p> : null}
    </>
  );
}

/** Coverage beside a block, worded by what it is measured on (condition 6). */
export function CoverageLine({ id, coverage }: { id: string; coverage: LtCoverage }) {
  return (
    <p class="lt-coverage" id={id}>
      <span class="field-label">Coverage</span> {coverage.text}
      {coverage.by === 'holdings' ? ' (by number of holdings: a holding has a negative value)' : ' (by market value)'}
    </p>
  );
}

/** The holdings that add to the block, with the date of each record (a block without a recorded date shows none). */
export function ContributorsTable({ id, block, unit }: { id: string; block: LtBlockVM; unit: DisplayUnit }) {
  if (block.contributors.length === 0) return <p class="muted" id={`${id}-none`}>No holding adds to this look-through.</p>;
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-labelledby={`${id}-caption`}>
      <table class="data" id={id}>
        <caption id={`${id}-caption`}>Holdings included</caption>
        <thead>
          <tr>
            <th scope="col">Holding</th>
            <th scope="col">Data as on</th>
            <th scope="col" class="num">{unitName(unit)}</th>
            <th scope="col" class="num">Share</th>
          </tr>
        </thead>
        <tbody>
          {block.contributors.map((c) => (
            <tr key={c.holdingId}>
              <th scope="row">{c.label}</th>
              <td>{c.asOnText ?? 'not recorded'}</td>
              <FigureCell figure={c.cr} />
              <FigureCell figure={c.pct} />
            </tr>
          ))}
          <tr class="row-total">
            <th scope="row">Total</th>
            <td />
            <FigureCell figure={block.contributorsTotal} />
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function ExclusionList({ id, title, list }: { id: string; title: string; list: readonly LtExclusion[] }) {
  if (list.length === 0) return null;
  return (
    <>
      <h4 id={`${id}-title`}>{title}</h4>
      <ul class="plain-list" id={id} aria-labelledby={`${id}-title`}>
        {list.map((x) => (
          <li key={`${x.holdingId}:${x.code}`}>
            {x.label}: <span class={x.cmv.display.negative ? 'neg' : undefined}><FigureText figure={x.cmv} /></span>. {x.reason}.
          </li>
        ))}
      </ul>
    </>
  );
}

/** The holdings left out, grouped "by design" and "no data" (figures.ts exclusionKind), with the engine's sentence. */
export function ExclusionsView({ id, block, unit }: { id: string; block: LtBlockVM; unit: DisplayUnit }) {
  const { byDesign, noData } = block.exclusions;
  if (byDesign.length === 0 && noData.length === 0) return <p class="muted" id={`${id}-none`}>No holding is left out.</p>;
  return (
    <>
      <p class="muted">Market value in {unitName(unit)}.</p>
      <ExclusionList id={`${id}-design`} title="Left out by design" list={byDesign} />
      <ExclusionList id={`${id}-nodata`} title="Left out: no data" list={noData} />
    </>
  );
}
