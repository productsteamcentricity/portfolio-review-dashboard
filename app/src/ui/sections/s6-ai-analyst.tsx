// W-178: the Centricity AI Analyst in section 6, above the plan table, folded until opened (U-32, U-33; the live page's
// renderAIAnalyst and aiaApplyToRebal). Every figure and word comes from views/ai-analyst-vm.ts; this file draws it
// (AiAnalystView, hookless, rendered by the Node tests) and keeps the block's own state in a thin wrapper: open or folded,
// and the line the last apply left. Apply writes ordinary plan rows through the store (Store.applyAiDraft), which stay
// editable in the worksheet below; a plan that already holds rows is not overwritten without the analyst's yes.

import { appProse, proseCopyWith } from '../../model/prose.ts';
import { useState } from 'preact/hooks';
import type { AiaApplyReport, AppState, Store } from '../store.ts';
import { aiaPlanMark } from '../store.ts';
import type { AiaScreenVM } from '../../views/ai-analyst-vm.ts';
import { AIA, aiaScreenVM } from '../../views/ai-analyst-vm.ts';
import { aiaOverwriteQuestion } from '../../engine/ai-analyst/apply.ts';
import { formatAmount } from '../../engine/ai-analyst/text.ts';
import { croreOfPaise } from '../../engine/scenario.ts';
import { unitName } from '../../views/format.ts';

const CHIP: Record<string, string> = { green: 'chip-ok', amber: 'chip-warn', red: 'chip-crit', na: 'chip-idle' };
const FILL: Record<string, string> = { Exit: 'aia-act-exit', 'Partial Rebalance': 'aia-act-partial', Retain: 'aia-act-retain', 'New Addition': 'aia-act-new', 'Top-Up': 'aia-act-topup' };

export type AiaApplied = { text: string; warn: boolean } | null;

/** The block as drawn (hookless). */
export function AiAnalystView({ vm, open, applied, status, onToggle, onApply }: {
  vm: AiaScreenVM; open: boolean; applied: AiaApplied; status: string | null; onToggle: (open: boolean) => void; onApply: () => void;
}) {
  const summary = vm.kind === 'draft' ? `${AIA.title}, draft: ${vm.kpis[0]!.value} ${vm.kpis[0]!.label}` : AIA.title;
  return (
    <details class="aia" id="aia" open={open} onToggle={(e) => onToggle((e.currentTarget as HTMLDetailsElement).open)}>
      <summary class="aia-summary" id="aia-summary">{summary}</summary>
      <div class="aia-body">
        {vm.kind !== 'draft' ? <p class={vm.kind === 'failed' ? 'field-error' : 'muted'} id="aia-empty">{vm.text}</p> : <Draft vm={vm} applied={applied} status={status} onApply={onApply} />}
      </div>
    </details>
  );
}

function Draft({ vm, applied, status, onApply }: { vm: Extract<AiaScreenVM, { kind: 'draft' }>; applied: AiaApplied; status: string | null; onApply: () => void }) {
  return (
    <>
      <p class="field-help" id="aia-draft">{AIA.draft} Amounts in {unitName(vm.unit)}.</p>
      {vm.packNote ? <p class="screener-absence" id="aia-pack">{vm.packNote}</p> : null}
      <h4>Executive summary</h4>
      <ul class="ws-boxes" id="aia-kpis">
        {vm.kpis.map((k, i) => <li key={i} class="ws-box"><p class="ws-box-amount">{k.value}</p><p class="ws-box-pct">{k.label}</p></li>)}
      </ul>
      <p class="muted" id="aia-effect">Portfolio-level effect: {vm.effect.map((e, i) => (
        <span key={i} class={`aia-eff-${e.tone}`}>{i ? ' · ' : ''}{e.text}</span>
      ))}.</p>
      <ul class="ws-boxes" id="aia-boxes">
        {vm.boxes.map((b) => (
          <li key={b.action} class={`ws-box ${FILL[b.action]}`} data-action={b.action}>
            <p class="ws-box-head">{b.action}</p><p class="ws-box-amount">{b.n}</p>{b.amount ? <p class="ws-box-pct">{b.amount}</p> : null}
          </li>
        ))}
      </ul>
      {vm.noUnits ? <p class="muted" id="aia-no-unit">{vm.noUnits}</p> : null}
      <div class="aia-apply">
        <button type="button" class="btn btn-primary" id="aia-apply" onClick={onApply}>{AIA.apply}</button>
        {applied ? <span class={applied.warn ? 'field-error' : 'aia-applied'} id="aia-applied">{applied.text}</span> : null}
        <p class="field-help">{AIA.applyHelp}</p>
        {status ? <p class="muted" id="aia-status" role="status">{status}</p> : null}
      </div>
      <h4>Rebalancing</h4>
      {vm.empty ? <p class="muted" id="aia-none">{vm.empty}</p> : (
        <>
          <div class="table-scroll" tabIndex={0} role="region" aria-labelledby="aia-pairs-caption">
            <table class="data aia-pairs" id="aia-pairs">
              <caption id="aia-pairs-caption">Funds to be rebalanced, and the rebalancing opportunity</caption>
              <thead>
                <tr><th scope="colgroup" colSpan={5}>Funds to be rebalanced</th><th scope="colgroup" colSpan={4}>Rebalancing opportunity</th></tr>
                <tr>
                  <th scope="col">Fund</th><th scope="col" class="num">Fund score</th><th scope="col" class="num">Rebalancing amount</th><th scope="col" class="num">Total CMV of the fund</th><th scope="col">Actionable</th>
                  <th scope="col">Fund</th><th scope="col" class="num">Fund score</th><th scope="col" class="num">Amount invested</th><th scope="col" class="num">Total CMV of the fund</th>
                </tr>
              </thead>
              <tbody>
                {vm.blocks.map((b) => [
                  ...b.rows.map((r) => (
                    <tr key={r.key} data-key={r.key}>
                      {r.src ? (
                        <>
                          <td rowSpan={r.span} class="fund-col">{r.src.name}<span class="aia-sub">{r.src.sub}</span></td>
                          <td rowSpan={r.span} class="num">{r.src.score}</td>
                          <td rowSpan={r.span} class="num">{r.src.release}</td>
                          <td rowSpan={r.span} class="num">{r.src.cmv}</td>
                          <td rowSpan={r.span}><span class={`aia-act ${FILL[r.src.action]}`}>{r.src.action}</span></td>
                        </>
                      ) : null}
                      {r.dest ? (
                        <>
                          <td class="fund-col">{r.dest.name}<span class="aia-sub">{r.dest.sub}</span></td>
                          <td class="num">{r.dest.score}</td>
                          <td class="num">{r.dest.amount}</td>
                          <td class="num">{r.dest.after}{r.dest.was ? <span class="aia-sub">{r.dest.was}</span> : null}</td>
                        </>
                      ) : <td colSpan={4} class="field-error">{r.none}</td>}
                    </tr>
                  )),
                  <tr key={`${b.key}-r`} class="aia-rat-row"><td colSpan={9}><span class="aia-lbl">Rationale</span>{b.rationale}</td></tr>,
                ])}
              </tbody>
              {vm.total ? (
                <tfoot>
                  <tr class="lvl-grand">
                    <td>{vm.total.label}<span class="aia-sub">{vm.total.sub}</span></td><td class="num">—</td><td class="num">{vm.total.release}</td><td class="num">{vm.total.cmv}</td><td>—</td>
                    <td>{vm.total.dests}<span class="aia-sub">distinct funds</span></td><td class="num">—</td>
                    <td class="num">{vm.total.invested}{vm.total.unplaced ? <span class="aia-sub">{vm.total.unplaced}</span> : null}</td><td class="num">{vm.total.destCmv}</td>
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
          <p class="muted" id="aia-table-note">{vm.tableNote}</p>
        </>
      )}
      {vm.cardsHead ? <h4>Evidence, holding by holding <span class="muted">({vm.cardsHead})</span></h4> : null}
      {vm.cards.map((c) => (
        <details key={c.key} class="aia-card" open={c.open} id={`aia-${c.key}`}>
          <summary><span class={`aia-act ${FILL[c.action]}`}>{c.action}</span> <strong>{c.name}</strong> <span class="muted">{c.meta}</span></summary>
          <p class="chips">{c.chips.map((g, i) => <span key={i} class={`chip ${CHIP[g.verdict]}`}>{g.label}</span>)}</p>
          <div class="aia-rat">{c.rationale.map((x, i) => <p key={i} class={`aia-r-${x.kind}`}>{x.text}</p>)}</div>
          <div class="table-scroll"><table class="data">
            <caption>Evidence</caption>
            <thead><tr><th scope="col">Signal</th><th scope="col">Verdict</th><th scope="col" class="num">Weight</th><th scope="col">What it is measuring</th></tr></thead>
            <tbody>{c.evidence.map((e, i) => <tr key={i}><td>{e.label}</td><td><span class={`chip ${CHIP[e.tone]}`}>{e.verdict}</span></td><td class="num">{e.weight}</td><td>{e.text}</td></tr>)}</tbody>
          </table></div>
          {c.dests.length ? (
            <div class="table-scroll"><table class="data">
              <caption>Where the money goes</caption>
              <thead><tr><th scope="col">Destination</th><th scope="col">Type</th><th scope="col" class="num">Amount</th><th scope="col" class="num">Share</th><th scope="col">Why this one</th></tr></thead>
              <tbody>{c.dests.map((d, i) => <tr key={i}><td>{d.name}</td><td>{d.kind}</td><td class="num">{d.amount}</td><td class="num">{d.share}</td><td>{d.why}</td></tr>)}</tbody>
            </table></div>
          ) : null}
        </details>
      ))}
      {vm.notAssessed.length ? (
        <>
          <h4>Not assessed <span class="muted">({vm.notAssessed.length})</span></h4>
          <p class="muted">{AIA.notAssessedSub}</p>
          <div class="table-scroll"><table class="data" id="aia-na">
            <caption>Not assessed</caption>
            <thead><tr><th scope="col">Holding</th><th scope="col">Client</th><th scope="col">Product</th><th scope="col" class="num">Value</th><th scope="col" class="num">Weight</th><th scope="col">Why not</th></tr></thead>
            <tbody>{vm.notAssessed.map((x) => <tr key={x.key}><td>{x.name}</td><td>{x.client}</td><td>{x.product}</td><td class="num">{x.value}</td><td class="num">{x.weight}</td><td>{x.reason}</td></tr>)}</tbody>
          </table></div>
        </>
      ) : null}
      <details class="aia-card" id="aia-method">
        <summary><strong>{AIA.method}</strong></summary>
        <div class="table-scroll"><table class="data">
          <caption>Rules and weights</caption>
          <thead><tr><th scope="col">#</th><th scope="col">Rule</th><th scope="col" class="num">Weight</th><th scope="col">Source</th></tr></thead>
          <tbody>{vm.method.rows.map((r) => <tr key={r[0]}><td>{r[0]}</td><td>{r[1]}</td><td class="num">{r[2]}</td><td>{r[3]}</td></tr>)}</tbody>
        </table></div>
        <p class="muted"><strong>{AIA.howToRead}</strong> {vm.method.how}</p>
        {vm.method.caveats.map((c, i) => <p key={i} class="muted">{c}</p>)}
      </details>
    </>
  );
}

/** "Applied" while the plan is the one the draft wrote; after an edit, what the plan now releases against the draft. */
export function appliedOf(state: AppState, releasedPaise: number | null): AiaApplied {
  const P = state.aiAnalyst;
  if (!state.aiaApplied || !P?.ok || !state.review) return null;
  if (state.aiaApplied === aiaPlanMark(state.scenario.plan)) return { text: AIA.applied, warn: false };
  const u = state.review.displayUnit;
  return {
    warn: true,
    text: `Applied, but the plan has been edited since: it releases ${releasedPaise === null ? '—' : formatAmount(croreOfPaise(releasedPaise), u)} against this draft’s ${formatAmount(P.summary!.released, u)}.`,
  };
}

/** The status line of an apply (the live page's setStatus words, in the worksheet's terms). */
export function applyStatus(r: AiaApplyReport): string {
  return `AI Analyst plan applied to Portfolio Rebalancing: ${r.rows} row${r.rows === 1 ? '' : 's'} written (${r.releasing} for the holding${r.releasing === 1 ? '' : 's'} that release money)`
    + (r.refused.length ? `. The plan is refused as it stands: ${r.refused.join('; ')}` : '')
    + '. It is a draft: edit it there before exporting.';
}

/** The block on the page, with its own state. */
export function S6AiAnalyst({ store, state }: { store: Store; state: AppState }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const vm = proseCopyWith(aiaScreenVM(state.aiAnalyst, state.aiaError, state.review?.displayUnit ?? null), appProse);
  const out = state.aiaApplied ? store.scenarioOutcome() : null;
  const applied = appliedOf(state, out && out.kind === 'applied' ? out.totals.released : null);
  const onApply = () => {
    const q = aiaOverwriteQuestion(state.scenario.plan);
    if (q !== null && !window.confirm(q)) return;
    const r = store.applyAiDraft();
    setStatus(r ? applyStatus(r) : null);
  };
  return <AiAnalystView vm={vm} open={open} applied={applied} status={status} onToggle={setOpen} onApply={onApply} />;
}
