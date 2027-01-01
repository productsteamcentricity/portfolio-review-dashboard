// W-211 (D257): the "CIO reading" block at the top of the section a supporting CIO page concerns (Fund quality and risk in
// MF Analysis, Cost efficiency in the Portfolio Cost, Debt portfolio in the debt look-through, PMS and AIF in the
// performance tables). The page's sentences, each as a page-1 item (cio-page1.tsx CioItem: its evidence panel, its edit kept
// with its finding, its tick "in the deck"), then its evidence tables (at most seven columns, the rest under "More columns";
// a dash with its reason numbered once in the notes) and its chart, drawn as SVG in the house palette. Every string and
// number is the view-model's (views/cio-stage2-vm.ts): no arithmetic here beyond placing marks on the chart.

import type { S2ChartVM, S2PageVM, S2TableVM } from '../../views/cio-stage2-vm.ts';
import { creditColour } from '../../views/credit-colours.ts';
import { cioStage2PageVM, reasonNote, S2_NO_SLIDE, S2_BLOCK_WORD } from '../../views/cio-stage2-vm.ts';
import type { Stage2PageId } from '../../insights/pages-stage2.ts';
import { cioEditOf } from '../../views/cio-pages-vm.ts';
import { scopeOptions } from '../../views/scope-options.ts';
import { cioStage2OfState, cioStateOf, type AppState, type Store } from '../store.ts';
import { CioItem, type CioFns } from './cio-page1.tsx';
import { Group } from './group.tsx';
import { NOTE_MARK } from '../../views/note-mark.ts';

function Cells({ cells, total }: { cells: S2TableVM['rows'][number]['cells']; total: boolean }) {
  return (
    <>
      {cells.map((c, j) => {
        const Tag = j === 0 ? 'th' : 'td';
        return (
          <Tag key={j} scope={j === 0 ? 'row' : undefined} class={c.num ? 'num' : undefined} title={c.title}>
            {total && j === 0 ? <strong>{c.text}</strong> : c.text}
            {c.code ? <span class="marker">{NOTE_MARK}</span> : null}
          </Tag>
        );
      })}
    </>
  );
}

function Table({ t, page, cols, caption }: { t: S2TableVM; page: string; cols: number[]; caption: string }) {
  const id = `cio-${page}-${t.id.replace(/\./g, '-')}${cols[1] !== undefined && cols[1] >= t.visible ? '-more' : ''}`;
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-labelledby={`${id}-caption`}>
      <table class="data cio-table s2-table" id={id}>
        <caption id={`${id}-caption`}>{caption}</caption>
        <thead><tr>{cols.map((c) => <th key={c} scope="col">{t.head[c]}</th>)}</tr></thead>
        <tbody>
          {t.rows.map((r, i) => (
            <tr key={i} class={r.kind === 'total' ? 'row-total' : r.kind === 'line' ? 'row-line' : 'row-item'}>
              <Cells cells={cols.map((c) => r.cells[c]!)} total={r.kind === 'total'} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function S2Table({ t, page }: { t: S2TableVM; page: string }) {
  const shown = Array.from({ length: t.visible }, (_, i) => i);
  const rest = t.head.map((_, i) => i).filter((i) => i >= t.visible);
  // CR-0087: a reason with no mark in the table shown stands with the columns that have it, in "More columns"
  const under = t.notes.filter((n) => t.rows.some((r) => r.cells.slice(0, t.visible).some((c) => c.code === n.code))), inMore = t.notes.filter((n) => !under.includes(n));
  const reasons = (notes: S2TableVM['notes']) => (notes.length > 0 ? <ul class="note-list s2-notes" aria-label="Not read, by reason">{notes.map((n) => <li key={n.code}>{reasonNote(notes.length === 1 ? { ...n, who: n.who.replace('the other marked cells', 'the marked cells') } : n)}</li>)}</ul> : null);
  return (
    <div class="s2-table-block" id={`cio-${page}-${t.id.replace(/\./g, '-')}-block`}>
      <Table t={t} page={page} cols={shown} caption={t.title} />
      {rest.length > 0 ? (
        <details class="cio-more s2-more-cols">
          <summary>{`More columns (${rest.length})`}</summary>
          <Table t={t} page={page} cols={[0, ...rest]} caption={`${t.title}: more columns`} />
          {reasons(inMore)}
        </details>
      ) : null}
      {reasons(under)}
      <p class="field-help">{t.bases}</p>
      {t.link ? <p class="field-help s2-link"><a href={t.link.href}>{t.link.text}</a></p> : null}
    </div>
  );
}

const W = 640;
/** One chart as SVG: horizontal bars (labels at the left, the value's text at the bar's end), or a scatter with labelled axes;
 * a bar or point the sentences name is drawn in gold and labelled, the others in grey; a rating has its category's own colour (CR-0054). */
export function S2Chart({ c, page }: { c: S2ChartVM; page: string }) {
  const id = `cio-${page}-chart-${c.id.replace(/\./g, '-')}`;
  const desc = c.kind === 'bars' ? `${c.title}: ${c.bars.map((b) => `${b.label} ${b.text}`).join(', ')}.` : `${c.title}: ${c.points.map((p) => `${p.label} (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`).join(', ')}.`;
  if (c.kind === 'bars') {
    const row = 22; const left = 230; const right = 150; const top = 6;
    const H = top + c.bars.length * row + 22;
    const max = Math.max(...c.bars.map((b) => Math.abs(b.value)), 1e-9);
    const span = W - left - right;
    return (
      <figure class="chart s2-chart" id={id} aria-labelledby={`${id}-caption`}>
        <figcaption id={`${id}-caption`}>{c.title}</figcaption>
        <svg class="s2-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={desc}>
          {c.bars.map((b, i) => {
            const y = top + i * row;
            const w = Math.max(1, (Math.abs(b.value) / max) * span);
            const own = c.id === 'debt.ratings' ? creditColour(b.label) : null;
            return (
              <g key={i}>
                <text class="s2-t" x={left - 6} y={y + 14} text-anchor="end" font-size={11}>{b.label.length > 34 ? `${b.label.slice(0, 33)}…` : b.label}</text>
                <rect {...(own !== null ? { class: 's2-own', fill: own } : { class: b.value < 0 ? 's2-neg' : b.named ? 's2-named' : 's2-bar' })} x={left} y={y + 3} width={w} height={row - 8} />
                <text class="s2-t" x={left + w + 5} y={y + 14} font-size={11}>{b.text}</text>
              </g>
            );
          })}
          <line class="s2-axis" x1={left} y1={top} x2={left} y2={top + c.bars.length * row} />
          <text class="s2-t s2-axis-label" x={left} y={H - 4} font-size={11}>{c.y}</text>
        </svg>
        <p class="field-help s2-source">{c.source}{c.leftOut ? ` Left out: ${c.leftOut}.` : ''}</p>
      </figure>
    );
  }
  const H = 300; const l = 56; const r = 20; const t = 12; const b = 40;
  const xs = c.points.map((p) => p.x); const ys = c.points.map((p) => p.y);
  const pad = (lo: number, hi: number): [number, number] => { const d = hi - lo || Math.abs(hi) || 1; return [lo - d * 0.08, hi + d * 0.08]; };
  const [x0, x1] = pad(Math.min(...xs), Math.max(...xs)); const [y0, y1] = pad(Math.min(...ys, 0), Math.max(...ys));
  const X = (v: number): number => l + ((v - x0) / (x1 - x0)) * (W - l - r);
  const Y = (v: number): number => t + (1 - (v - y0) / (y1 - y0)) * (H - t - b);
  const ticks = (lo: number, hi: number): number[] => { const step = Math.pow(10, Math.floor(Math.log10((hi - lo) / 4 || 1))); const s = [1, 2, 5, 10].map((k) => k * step).find((k) => (hi - lo) / k <= 6) ?? step * 10; const out: number[] = []; for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) out.push(Math.round(v * 1e6) / 1e6); return out; };
  return (
    <figure class="chart s2-chart" id={id} aria-labelledby={`${id}-caption`}>
      <figcaption id={`${id}-caption`}>{c.title}</figcaption>
      <svg class="s2-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={desc}>
        <line class="s2-axis" x1={l} y1={H - b} x2={W - r} y2={H - b} />
        <line class="s2-axis" x1={l} y1={t} x2={l} y2={H - b} />
        {y0 < 0 && y1 > 0 ? <line class="s2-zero" x1={l} y1={Y(0)} x2={W - r} y2={Y(0)} /> : null}
        {ticks(x0, x1).map((v) => <text key={`x${v}`} class="s2-t" x={X(v)} y={H - b + 14} text-anchor="middle" font-size={10}>{String(v)}</text>)}
        {ticks(y0, y1).map((v) => <text key={`y${v}`} class="s2-t" x={l - 5} y={Y(v) + 3} text-anchor="end" font-size={10}>{String(v)}</text>)}
        {c.points.map((p, i) => (
          <g key={i}>
            <circle class={p.named ? 's2-named' : 's2-bar'} cx={X(p.x)} cy={Y(p.y)} r={p.named ? 5 : 4} />
            {p.named ? <text class="s2-t" x={X(p.x) + 7} y={Y(p.y) + 4} font-size={10}>{p.label}</text> : null}
          </g>
        ))}
        <text class="s2-t s2-axis-label" x={(l + W - r) / 2} y={H - 6} text-anchor="middle" font-size={11}>{c.x}</text>
        <text class="s2-t s2-axis-label" x={12} y={(t + H - b) / 2} text-anchor="middle" font-size={11} transform={`rotate(-90 12 ${(t + H - b) / 2})`}>{c.y}</text>
      </svg>
      <p class="field-help s2-source">{c.source}{c.leftOut ? ` Left out: ${c.leftOut}.` : ''}</p>
    </figure>
  );
}

/** The CIO reading block of one supporting page. */
export function CioReading({ vm, scopeLabel, fns, open = {} }: { vm: S2PageVM; scopeLabel: string; fns: CioFns; open?: Readonly<Record<string, true>> }) {
  return (
    <Group id={`group-cio-${vm.id}`} title={`${S2_BLOCK_WORD}: ${vm.title}`} note={scopeLabel}>
      <p class="field-help cio-purpose" id={`cio-${vm.id}-purpose`}>{vm.purpose}</p>
      {vm.sections.map((s) => {
        const List = s.kind === 'attention' ? 'ol' : 'ul';
        return (
          <section key={s.kind} class="cio-part" id={`cio-${vm.id}-part-${s.kind}`} aria-labelledby={`cio-${vm.id}-part-${s.kind}-h`}>
            <h4 id={`cio-${vm.id}-part-${s.kind}-h`}>{s.heading}</h4>
            <List class={`cio-items cio-items-${s.kind}`}>
              {s.items.map((it, i) => <CioItem key={`${i}:${it.key}`} item={it} n={`${vm.id}-${s.kind}-${i + 1}`} numbered={s.kind === 'attention'} fns={fns} shown={open[it.key] === true} tick={!S2_NO_SLIDE.includes(vm.id)} />)}
            </List>
          </section>
        );
      })}
      {vm.pointer ? <p class="field-help s2-pointer" id={`cio-${vm.id}-pointer`}><a href={`#cio-${vm.id}-quality-tracking`}>{vm.pointer}</a></p> : null}
      {vm.links.map((l) => <p key={l.href} class="field-help s2-link"><a href={l.href}>{l.text}</a></p>)}
      {vm.tables.map((t) => <S2Table key={t.id} t={t} page={vm.id} />)}
      {vm.charts.map((c) => <S2Chart key={c.id} c={c} page={vm.id} />)}
    </Group>
  );
}

/** The block as a section draws it, from the store: the stage-2 run of the state's scope, the analyst's edits and ticks, and
 * (where the section has no scope picker of its own, `picker`) a scope choice that is the page's one scope switch. */
export function CioReadingFor({ store, state, page, picker = false }: { store: Store; state: AppState; page: Stage2PageId; picker?: boolean }) {
  const review = state.review;
  if (!review) return null;
  const s2 = cioStage2OfState(state);
  if (!s2) return null;
  // W-240: the fault behind the note, under it (the Audit Log sheet's detail carries it too), as the stage 3 pages show it
  if ('why' in s2) return (
    <>
      <p class="muted" id={`cio-${page}-none`}>{s2.why}</p>
      {s2.fault ? <p class="field-help" id={`cio-${page}-fault`}>{`What failed: ${s2.fault}`}</p> : null}
    </>
  );
  const options = scopeOptions(state.lookthrough.result, state.irr.vm, review.clients);
  const pickedOpt = options.find((o) => o.key === s2.scopeKey) ?? options[0] ?? null;
  const cio = cioStateOf(state);
  const vm = cioStage2PageVM(s2, page, cio);
  return (
    <>
      {picker && options.length > 1 ? (
        <p class="cio-scope">
          <label class="field-label" for={`cio-${page}-scope`}>CIO reading of</label>{' '}
          <select id={`cio-${page}-scope`} value={pickedOpt?.key ?? 'family'} onChange={(e) => store.dispatch({ type: 'scope-picked', key: (e.currentTarget as HTMLSelectElement).value })}>
            {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        </p>
      ) : null}
      <CioReading
        vm={vm} scopeLabel={pickedOpt?.label ?? ''} open={cio.evidence ?? {}}
        fns={{
          onSave: (item, text) => store.dispatch({ type: 'cio-edit', ...cioEditOf(item, vm.scopeKey, text) }),
          onRevert: (item) => store.dispatch({ type: 'cio-revert', key: item.key }),
          onTick: (item, on) => store.dispatch({ type: 'cio-tick', key: item.key, on }),
          onEvidence: (item, open) => store.dispatch({ type: 'cio-evidence', key: item.key, open }),
        }}
      />
    </>
  );
}
