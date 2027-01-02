// W-177: section 6 below the plan table, what the live page shows after a plan (rbHoldSheetHTML, rbPostAnalyticsHTML,
// rbCmpTable, rbMirrorHTML, the post-rebalancing overlap panel, renderProposedPerf), each before and after side by side and
// redrawn as the plan changes. Hookless: every figure and word comes from views/rebalancing-after.ts and the merged view-models.

import { Fragment } from 'preact';
import type { AfterPlanScreenVM } from '../../views/rebalancing-after-screen.ts';
import type { CompareRowVM, HoldSheetVM, ImpactTableVM, SheetRowVM } from '../../views/rebalancing-after.ts';
import { RB, RB_ROW_TOKEN } from '../../views/rebalancing-after.ts';
import { Group } from './group.tsx';
import { FigureText } from './figure-text.tsx';
import { LtTableView, tableProps } from './lookthrough-parts.tsx';
import { unitName } from '../../views/format.ts';
import { PerformanceCells } from './performance-cells.tsx';
import { NOTE_MARK } from '../../views/note-mark.ts';

const fillOf = (r: SheetRowVM): string => (r.action && r.action !== 'Retain' ? ` rb-fill-${RB_ROW_TOKEN[r.action]}` : '');

function HoldSheet({ vm }: { vm: HoldSheetVM }) {
  const indent: Record<SheetRowVM['level'], number> = { asset: 0, product: 1, item: 2, grand: 0 };
  return (
    <Group id="group-rb-sheet" title={RB.sheetTitle} note={`Amounts in ${unitName(vm.unit)}`}>
      <p class="field-help" id="rb-sheet-sub">{RB.sheetSub}</p>
      <div class="table-scroll" tabIndex={0} role="region" aria-labelledby="rb-sheet-caption">
        <table class="data" id="rb-sheet">
          <caption id="rb-sheet-caption">{RB.sheetTitle}</caption>
          <thead><tr>{vm.heads.map((h, i) => <th key={h} scope="col" class={i < 2 ? undefined : 'num'}>{h}</th>)}</tr></thead>
          <tbody>
            {vm.rows.map((r, i) => (
              <tr key={i} class={`lvl-${r.level}${fillOf(r)}`} data-action={r.action ?? undefined}>
                <td>{r.client}</td>
                <td class={`rb-indent-${indent[r.level]}`}>{r.level === 'item' ? r.label : <strong>{r.label}</strong>}</td>
                <td class="num">{r.inv}</td><td class="num">{r.cmv}</td><td class="num">{r.alloc}</td>
                <td class={`num${r.propNegative ? ' neg' : ''}`}>{r.prop}</td>
                <td class="num">{r.reb}</td><td class="num">{r.rebAlloc}</td>
                <td class={`num${r.devNegative ? ' neg' : ''}`}>{r.dev}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p class="muted" id="rb-sheet-legend">
        {(['Exit', 'Partial Rebalance', 'Top-Up', 'New Addition'] as const).map((a) => (
          <span key={a} class="rb-key"><span class={`rb-swatch rb-fill-${RB_ROW_TOKEN[a]}`} aria-hidden="true" /> {a} </span>
        ))}
        {` · ${RB.legendTail}`}
      </p>
      <p class={vm.warn ? 'field-error' : 'muted'} id="rb-sheet-note">{vm.note}</p>
      {vm.notes.map((n, i) => <p key={i} class="muted" id={`rb-sheet-note-${i + 1}`}>{n}</p>)}
    </Group>
  );
}

function CompareTable({ id, caption, head, rows }: { id: string; caption: string; head: string; rows: readonly CompareRowVM[] }) {
  if (rows.length === 0) return null;
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-labelledby={`${id}-caption`}>
      <table class="data" id={id}>
        <caption id={`${id}-caption`}>{caption}</caption>
        <thead><tr><th scope="col">{head}</th><th scope="col" class="num">Before %</th><th scope="col" class="num">After %</th><th scope="col" class="num">Change</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} class={`lvl-${r.level}`}>
              <th scope="row" class={r.level === 'product' ? 'rb-indent-1 rb-plain' : undefined}>{r.label}</th>
              <td class="num">{r.before}</td><td class="num">{r.after}</td><td class={`num${r.negative ? ' neg' : ''}`}>{r.change}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ImpactTable({ t }: { t: ImpactTableVM }) {
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-labelledby={`${t.id}-caption`}>
      <table class="data" id={t.id}>
        <caption id={`${t.id}-caption`}>{t.title}</caption>
        <thead><tr><th scope="col">{t.title}</th>{RB.impactHeads.map((h) => <th key={h} scope="col" class="num">{h}</th>)}</tr></thead>
        <tbody>
          {t.rows.map((r) => (
            <tr key={r.key}><th scope="row">{r.label}</th><td class="num">{r.cur}</td><td class="num">{r.post}</td><td class={`num${r.negative ? ' neg' : ''}`}>{r.change}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Everything after the plan, or why it is not shown. */
export function RebalancingAfter({ vm }: { vm: AfterPlanScreenVM }) {
  if (vm.kind === 'none') return vm.why ? <p class="muted" id="rb-after-none">{vm.why}</p> : null;
  const { post, overlap, impact, proposed } = vm;
  return (
    <>
      {vm.sheet ? <HoldSheet vm={vm.sheet} /> : null}
      <Group id="group-rb-alloc" title={RB.allocTitle}>
        {vm.cashNote ? <p class="muted" id="rb-alloc-cash">{vm.cashNote}</p> : null}
        <div class="rb-side">
          <CompareTable id="rb-alloc-asset" caption="Asset and product allocation, share of the portfolio" head="Asset class / product" rows={vm.allocation} />
          {vm.houses.length > 0
            ? <CompareTable id="rb-alloc-house" caption="Fund houses, share of the mutual-fund book" head="Fund house" rows={vm.houses} />
            : <p class="muted" id="rb-alloc-house-none">{vm.housesWhy}</p>}
          {vm.housesNote ? <p class="muted" id="rb-alloc-house-note">{vm.housesNote}</p> : null}
        </div>
      </Group>
      <Group id="group-rb-post" title={RB.postTitle}>
        <p class="field-help" id="rb-post-sub">{RB.postSub}{vm.miss ? ` ${vm.miss}` : ''}</p>
        {post.why ? <p class="muted" id="rb-post-why">{post.why}</p> : null}
        {post.equity
          ? (
            <>
              <h4 id="rb-post-eq-title">Equity</h4>
              <p class="muted" id="rb-post-eq-asof">{post.equity.asOn}</p>
              <ul class="plain-list" id="rb-post-eq-counts">
                <li>{post.equity.positions.label}: <FigureText figure={post.equity.positions.total} /></li>
                <li>Different companies: <FigureText figure={post.equity.positions.unique} /></li>
              </ul>
              <div class="rb-side">
                <LtTableView id="rb-post-mcap" caption={`Market cap, ${post.equity.mix.shareOf}`} {...tableProps(post.equity.marketCap)} unit={post.equity.unit} labelHead="Market cap" />
                <LtTableView id="rb-post-sectors" caption={`Sectors, ${post.equity.mix.shareOf}`} {...tableProps(post.equity.sectors)} unit={post.equity.unit} labelHead="Sector" />
              </div>
              {/* CR-0076: as under section 4's split */}
              {post.equity.arbitrage ? <p class="muted" id="rb-post-eq-arbitrage">{[post.equity.arbitrage.note, post.equity.arbitrage.asHeld].filter((x) => x !== null).join(' ')}</p> : null}
              <LtTableView id="rb-post-companies" caption={`Top companies, ${post.equity.mix.shareOf}`} {...tableProps(post.equity.companies)} unit={post.equity.unit} labelHead="Company" />
            </>
          )
          : null}
        {post.debt
          ? (
            <>
              <h4 id="rb-post-debt-title">Debt</h4>
              <p class="muted" id="rb-post-debt-asof">{post.debt.asOn}</p>
              <ul class="plain-list" id="rb-post-debt-avg">
                <li>Avg Modified Duration (yrs): <FigureText figure={post.debt.modifiedDuration.figure} /></li>
                <li>Avg YTM: <FigureText figure={post.debt.ytm.figure} /></li>
              </ul>
              <div class="rb-side">
                <LtTableView id="rb-post-ratings" caption="Credit ratings, share of the debt exposure" {...tableProps(post.debt.ratings)} unit={post.debt.unit} labelHead="Rating" />
                <LtTableView id="rb-post-issuers" caption={`Top issuers, share of ${post.debt.directBonds ? post.debt.issuersOf : 'the debt exposure'}`} {...tableProps(post.debt.issuers)} unit={post.debt.unit} labelHead="Issuer" />
              </div>
            </>
          )
          : null}
      </Group>
      <Group id="group-rb-overlap" title={RB.overlapTitle}>
        <p class="field-help" id="rb-overlap-sub">{RB.overlapSub}</p>
        {overlap.vm && overlap.vm.matrix.fundIndexes.length >= 2
          ? (
            <div class="table-scroll" tabIndex={0} role="region" aria-labelledby="rb-overlap-caption">
              <table class="data" id="rb-overlap">
                <caption id="rb-overlap-caption">Overlap of each pair of funds after the plan, share of the fund's whole portfolio</caption>
                <thead><tr><th scope="col">Fund</th>{overlap.vm.matrix.fundIndexes.map((i) => <th key={i} scope="col" class="num"><abbr title={overlap.vm!.funds[i]!.label}>{overlap.vm!.funds[i]!.number}</abbr></th>)}</tr></thead>
                <tbody>
                  {overlap.vm.matrix.cells.map((row, r) => {
                    const f = overlap.vm!.funds[overlap.vm!.matrix.fundIndexes[r]!]!;
                    return <tr key={f.number}><th scope="row">{f.number}. {f.label}</th>{row.map((c) => <td key={c.key} class="num">{c.figure ? <FigureText figure={c.figure} /> : c.text}</td>)}</tr>;
                  })}
                </tbody>
              </table>
            </div>
          )
          : <p class="muted" id="rb-overlap-none">{overlap.why}</p>}
      </Group>
      <Group id="group-rb-impact" title={RB.impactTitle}>
        <p class="field-help" id="rb-impact-sub">{RB.impactSub}{impact.note ? ` ${impact.note}` : ''}</p>
        {impact.equity ? <><h4 id="rb-impact-eq-title">Equity</h4>{impact.cash ? <p class="field-help" id="rb-impact-cash">{impact.cash}</p> : null}<div class="rb-side">{impact.equity.map((t) => <ImpactTable key={t.id} t={t} />)}</div></> : null}
        {impact.debt ? <><h4 id="rb-impact-debt-title">Debt</h4><div class="rb-side">{impact.debt.map((t) => <ImpactTable key={t.id} t={t} />)}</div></> : null}
        {!impact.equity && !impact.debt ? <p class="muted" id="rb-impact-none">{vm.impactWhy}</p> : null}
      </Group>
      <Group id="group-rb-proposed" title={RB.proposedTitle}>
        <p class="field-help" id="rb-proposed-sub">{RB.proposedSub}</p>
        {proposed.empty ? <p class="muted" id="rb-proposed-none">{proposed.empty}</p> : null}
        {(proposed.vm?.buckets ?? []).map((b) => (
          <div key={b.key} class="table-scroll" tabIndex={0} role="region" aria-labelledby={`rb-pp-${b.key.replace(/\W+/g, '-')}-caption`}>
            <table class="data" id={`rb-pp-${b.key.replace(/\W+/g, '-')}`}>
              <caption id={`rb-pp-${b.key.replace(/\W+/g, '-')}-caption`}>{b.title}</caption>
              <thead><tr><th scope="col">Scheme</th>{[...b.leadHeads, ...b.cols, ...b.tailHeads].map((c) => <th key={c} scope="col" class="num">{c}</th>)}<th scope="col" class="num">Proposed Amount</th></tr></thead>
              <tbody>
                {b.rows.map((r, i) => (r.kind === 'group'
                  ? <tr key={i} class="lvl-sub"><th scope="rowgroup" colSpan={b.leadHeads.length + b.cols.length + b.tailHeads.length + 2}>{r.name}</th></tr>
                  : (
                    <tr key={i} class={r.kind === 'bench' ? 'lvl-bench' : undefined}>
                      <th scope="row">{r.name}{r.kind === 'fund' && r.marker ? <span class="marker">{NOTE_MARK}</span> : null}{r.kind === 'fund' && proposed.amounts.get(r.name)?.existing ? <span class="chip chip-idle rb-existing"> Existing</span> : null}</th>
                      <PerformanceCells b={b} r={r} />
                      <td class="num">{r.kind === 'fund' ? proposed.amounts.get(r.name)?.text ?? '' : ''}</td>
                    </tr>
                  )))}
              </tbody>
            </table>
            {b.notes.map((n, i) => <p key={i} class="muted">{n}</p>)}
          </div>
        ))}
        {[
          { id: 'rb-proposed-nodata', title: 'Proposed Funds: No Performance Data', why: RB.proposedNoData, list: proposed.noData.filter((u) => !u.onFile) },
          { id: 'rb-proposed-notable', title: RB.noTable, why: RB.proposedNoTable, list: proposed.noData.filter((u) => u.onFile) }, // CR-0079
        ].map((g) => (g.list.length > 0
          ? (
            <Fragment key={g.id}>
              <h4 id={`${g.id}-title`}>{`${g.title} (${g.list.length})`}</h4>
              <p class="muted">{g.why}</p>
              <ul class="plain-list" id={g.id}>
                {g.list.map((u) => <li key={u.name}>{u.name} · {u.text}{u.from ? ` · proposed against ${u.from}` : ''}</li>)}
              </ul>
            </Fragment>
          )
          : null))}
      </Group>
    </>
  );
}
