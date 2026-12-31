// The parts the look-through screens share (plan M4b, piece V3; views/lookthrough-vm.ts): a table of lines with its share
// bar and its total, the coverage line, the included holdings and the holdings left out. Each prints what the view-model
// gives it: no arithmetic here. A total row is the view-model's (the sum of the unrounded lines, plan condition 2), never a
// sum of printed figures. A negative line prints red and its bar has no length (condition 3; the view-model's `bar` is 0).
// Bars are SVG rectangles with a width attribute of 0 to 100 (no inline style, no chart library).

import type { LtBlockVM, LtCoverage, LtExclusion, LtLeftOut, LtLeftOutVM, LtRow, LtTable } from '../../views/lookthrough-vm.ts';

/** A series of the view-model as the props of LtTableView. */
export const tableProps = (t: LtTable): { rows: readonly LtRow[]; total: LtRow | null; foldNote: string | null } => ({ rows: t.rows, total: t.total, foldNote: t.foldNote });
import type { DisplayUnit } from '../../model/review.ts';
import { unitName } from '../../views/format.ts';
import { FigureCell, FigureText } from './figure-text.tsx';

/** The share bar of a row: the view-model's length, nothing for a negative or missing share. */
export function ShareBar({ row, fill = null }: { row: LtRow; fill?: string | null }) {
  const negative = row.flags.includes('negative');
  return (
    <svg class="lt-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <rect class={negative ? 'lt-bar-fill neg' : fill !== null ? 'lt-bar-own' : 'lt-bar-fill'} {...(fill !== null && !negative ? { fill } : {})} x="0" y="0" width={row.bar} height="8" />
    </svg>
  );
}

const rowClass = (r: LtRow): string => `row-${r.kind}${r.flags.includes('negative') ? ' is-negative' : ''}`;

/** Lines as a table: label, Crore, share, bar; the total row; the fold note. `extra` adds one text column by row key. */
export function LtTableView({ id, caption, rows, total = null, foldNote = null, unit, labelHead, extra, colourOf }: {
  id: string;
  caption: string;
  rows: readonly LtRow[];
  total?: LtRow | null;
  foldNote?: string | null;
  unit: DisplayUnit;
  labelHead: string;
  extra?: { head: string; byKey: Readonly<Record<string, string>> };
  /** The colour of a line's bar by its label, where the category has one of its own (views/credit-colours.ts). */
  colourOf?: (label: string) => string | null;
}) {
  if (rows.length === 0) return <p class="muted" id={`${id}-none`}>{caption}: no line.</p>;
  /* CR-0076: a part of a line stands small under it, without a bar: it is in the line above, not beside it */
  const all = [...rows.flatMap((r) => (r.ofWhich ? [r, r.ofWhich] : [r])), ...(total ? [total] : [])];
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
                <th scope="row">{r.kind === 'of-which' ? <small>{r.label}</small> : r.label}</th>
                {extra ? <td>{extra.byKey[r.key] ?? ''}</td> : null}
                <FigureCell figure={r.cr} />
                <FigureCell figure={r.pct} />
                <td class="lt-bar-cell">{r.kind === 'total' || r.kind === 'of-which' ? null : <ShareBar row={r} fill={colourOf?.(r.label) ?? null} />}</td>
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
      {coverage.outside ? <>. <span class="lt-coverage-outside">{coverage.outside}</span></> : null}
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
            <th scope="col" class="num" id={`${id}-share-head`}>{block.contributorsShareOf}</th>
          </tr>
        </thead>
        <tbody>
          {block.contributors.map((c) => (
            <tr key={c.holdingId}>
              <th scope="row">{c.label}</th>
              <td>{c.uploadMark ?? c.asOnText ?? 'not recorded'}</td>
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

function LeftOutList({ id, title, list }: { id: string; title: string; list: readonly LtLeftOut[] }) {
  if (list.length === 0) return null;
  return (
    <>
      <h4 id={`${id}-title`}>{title}</h4>
      <ul class="plain-list" id={id} aria-labelledby={`${id}-title`}>
        {list.map((x) => (
          <li key={x.holdingId} data-key={x.cr.key}>
            {x.label}: <span class={x.cr.display.negative ? 'neg' : undefined}><FigureText figure={x.cr} /></span>
            {' '}(<span class={x.pct.display.negative ? 'neg' : undefined}><FigureText figure={x.pct} /></span>). {x.reasons.join('. ')}.
          </li>
        ))}
      </ul>
    </>
  );
}

/** W-29b (review B1): every holding behind the split's "Not looked through" line, grouped "by design" and "no data", with the
 * engine's reasons; then the holdings together, the unexplained part of looked-through records and the line itself, each the
 * view-model's figure (the component adds nothing). "No holding is left out." only when the view-model gives it. */
export function LeftOutView({ id, leftOut, unit }: { id: string; leftOut: LtLeftOutVM; unit: DisplayUnit }) {
  if (leftOut.none !== null) return <p class="muted" id={`${id}-none`}>{leftOut.none}</p>;
  const rows = [
    ...(leftOut.leftOutTotal ? [leftOut.leftOutTotal] : []),
    ...(leftOut.unexplained ? [leftOut.unexplained.row] : []),
  ];
  return (
    <>
      <p class="muted" id={`${id}-intro`}>Holdings behind the line Not looked through of the split, whatever part they were filed under; market value in {unitName(unit)} and share of the scope's market value.</p>
      <LeftOutList id={`${id}-design`} title="Left out by design" list={leftOut.byDesign} />
      <LeftOutList id={`${id}-nodata`} title="Left out: no data" list={leftOut.noData} />
      {leftOut.unexplained ? <p class="muted" id={`${id}-unexplained`}>Records whose weights do not explain their whole value: {leftOut.unexplained.names}.</p> : null}
      <LtTableView id={`${id}-reconcile`} caption="Not looked through, reconciled" rows={rows} total={leftOut.line} unit={unit} labelHead="Line" />
    </>
  );
}

/** The holdings left out, grouped "by design" and "no data" (figures.ts exclusionKind), with the engine's sentence. `none` is
 * the sentence when none is (W-32: the debt screen names its block, so it never reads as the split's sentence). */
export function ExclusionsView({ id, block, unit, none = 'No holding is left out.' }: { id: string; block: LtBlockVM; unit: DisplayUnit; none?: string }) {
  const { byDesign, noData } = block.exclusions;
  if (byDesign.length === 0 && noData.length === 0) return <p class="muted" id={`${id}-none`}>{none}</p>;
  return (
    <>
      <p class="muted">Market value in {unitName(unit)}.</p>
      <ExclusionList id={`${id}-design`} title="Left out by design" list={byDesign} />
      <ExclusionList id={`${id}-nodata`} title="Left out: no data" list={noData} />
    </>
  );
}
