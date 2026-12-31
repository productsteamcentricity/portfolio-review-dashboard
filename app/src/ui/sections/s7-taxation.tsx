// W-176: section 7, Taxation (a port of the live renderTaxation). The answer first: the long- and short-term gain, the total,
// the indicative tax before and after harvesting and the loss that can be harvested, for the scope picked; then the table
// by holding, each opening its lots on one click; then the classes, the roll-ups, the harvest with the analyst's assumptions
// (edited in place) and the notes. Every figure is the view-model's (views/tax-vm.ts); nothing is computed here.

import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { aifUploadedOf, planTaxOfState, type AppState, type Store } from '../store.ts';
import { buildTaxVM, TAX_ADVISER, TAX_NO_CLIENT, TAX_NO_IRR, withRates, type ReportRates, type TaxCell, type TaxChoice, type TaxHarvestVM, type TaxHoldingRow, type TaxIssueRow, type TaxRollRow, type TaxVM } from '../../views/tax-vm.ts';
import type { Figure } from '../../views/overview-vm.ts';
import { Group } from '../components/group.tsx';
import { FigureCell, FigureText } from '../components/figure-text.tsx';
import { NotesFold } from '../components/notes-fold.tsx';
import { SurchargeField } from '../components/plan-tax-block.tsx'; // D469 (CR-0066)
import { PLAN_TAX_DETAIL, surchargeBelowOf } from '../../views/plan-tax-detail.ts';
import { SalesCheck } from '../components/sales-check.tsx'; // CR-0069: the capital gains report, four lines
import { RealisedGains } from '../components/realised-gains.tsx';
import { acceptedCg } from '../cg-state.ts';
import { capitalGainsOf, type CapitalGainsViews } from '../cg-views.ts';

/** The live input rule (T5): commas and spaces dropped, a rupee sign, Rs or INR before and "/-", INR or Rs after dropped, a
 * trailing % in the slab field; a blank or non-numeric entry clears the entry (null). */
export function readAssumption(raw: string, slab: boolean): number | null {
  let v = String(raw ?? '').replace(/[,\s]/g, '').replace(/^(?:₹|rs\.?|inr\.?)/i, '').replace(/\/[-=]$/, '').replace(/(?:inr|rs\.?)$/i, '');
  if (slab) v = v.replace(/%$/, '');
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(v) ? Number(v) : null;
}

/** The tab's choice with one assumption set or cleared. */
export function withAssumption(choice: TaxChoice, field: 'slab' | 'used', key: string, value: number | null): TaxChoice {
  const { [key]: _old, ...rest } = choice[field];
  return { ...choice, [field]: value === null ? rest : { ...rest, [key]: value } };
}

/** CR-0069: the choice with one rate of a person and year of the capital gains report as typed; a blank box clears it. */
export function withRateEntry(choice: TaxChoice, rates: ReportRates, field: 'slab' | 'surcharge' | 'regime', raw: string, own: boolean): TaxChoice {
  return withRates(choice, field === 'regime' ? { ...rates, regime: raw === 'old' || raw === 'new' ? raw : null } : { ...rates, [field]: readAssumption(raw, true) }, own);
}

export function S7Taxation({ store, state }: { store: Store; state: AppState }) {
  const irr = state.irr.stage === 'review' && state.irr.error === null ? state.irr.loaded?.irr ?? null : null;
  // V-180 (4): ONE scope, the review's own (state.scopeKey): the tab, the deck and the other sections agree
  // CR-0069: with the capital gains report accepted, the year's realised gains and the check of its sales; else null
  const cg = capitalGainsOf(state, aifUploadedOf(state.monitors));
  const vm = buildTaxVM(state.review, irr, state.upload.loaded?.base.latestValuationDate?.day ?? null, state.tax, state.scopeKey, undefined, aifUploadedOf(state.monitors), acceptedCg(state)?.cg ?? null); // W-190
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (k: string): void => setOpen({ ...open, [k]: !open[k] });
  const onChoice = (choice: TaxChoice): void => store.dispatch({ type: 'tax-choice', choice });
  const onYear = (year: number): void => store.dispatch({ type: 'cg-year', year });
  return <TaxView vm={vm} choice={state.tax} onChoice={onChoice} onScope={(key) => store.dispatch({ type: 'scope-picked', key })} open={open} toggle={toggle} noReport={acceptedCg(state) === null} below={surchargeBelowOf(planTaxOfState(state))}
    links={cg ? <ReportLinks {...cg} /> : null}
    realised={cg ? <RealisedGains vm={cg.realised} onYear={onYear} onRate={(rates, field, raw) => onChoice(withRateEntry(state.tax, rates, field, raw, cg.realised.year.own))} /> : null}
    check={cg ? <SalesCheck vm={cg.check} onYear={onYear} open={open} toggle={toggle} /> : null} />;
}

const Cell = ({ c }: { c: TaxCell }) => ('figure' in c ? <FigureCell figure={c.figure} /> : <td class="num">{c.text}</td>);
const Tile = ({ label, figure, id, unit }: { label: string; figure: Figure; id: string; unit: string }) => (
  <li class="ledger-cell" key={id}>
    <span class="ledger-label">{label} {unit}</span>
    <span class={figure.display.negative ? 'ledger-value neg' : 'ledger-value'}><FigureText figure={figure} /></span>
  </li>
);

/** CR-0069: without the capital gains report, where to load it; on the screen only. */
const LoadReport = () => (
  <p class="muted" id="cg-where">For the gains already realised this year, with their tax, and a check of the year&rsquo;s sales, load and accept the capital gains report in <a href="#uploads">section 1 (Uploads and inputs)</a>.</p>
);

/** With the report, in the same place: a link to each of its two blocks, which stand far down in a review of many holdings, and what the
 * check found in a few words (V-262 F15). They scroll within the section: neither address names a section (App.tsx sectionFromHash). */
const ReportLinks = ({ realised, check }: CapitalGainsViews) => (
  <p id="cg-links">From the capital gains report, further down: <a href="#group-cg-realised">Gains already realised {realised.year.own ? 'this year' : `in ${realised.period}`}</a> and <a href="#group-cg-sales">{check.title}</a>{check.short === null ? '' : ` (${check.short})`}.</p>
);

/** Hook-free (the open rows are the caller's), so a test renders it with any view-model and presses its controls. `realised`
 * and `check`: the two blocks of the capital gains report (CR-0069); they stand without a transactions file too. `links`: the line that
 * leads to them. `noReport`: none is accepted, so the section says where to load it. */
export function TaxView({ vm, choice, onChoice, onScope, open, toggle, realised = null, check = null, links = null, noReport = false, below = {} }: { noReport?: boolean; vm: TaxVM; choice: TaxChoice; onChoice: (c: TaxChoice) => void; onScope: (key: string) => void; open: Readonly<Record<string, boolean>>; toggle: (k: string) => void; realised?: ComponentChildren; check?: ComponentChildren; links?: ComponentChildren;
  /** D519 (CR-0066): by investor, the line under the surcharge box where the rate entered is below the one the plan's gains reach. */ below?: Readonly<Record<string, string>> }) {
  if (vm.kind === 'none') {
    const none = (
      <Group id="group-tax" title="Taxation">
        <p class="muted">{vm.text.startsWith('Load the IRR') ? <>Load the IRR transaction file in <a href="#uploads">section 1 (Uploads and inputs)</a> to split each holding into long- and short-term capital gains.</> : vm.text}</p>
        {noReport && vm.text === TAX_NO_IRR ? <LoadReport /> : links}
        {vm.text === TAX_ADVISER || vm.text === TAX_NO_CLIENT ? <button type="button" class="chip-toggle" onClick={() => onScope('family')}>Show the family</button> : null}
      </Group>
    );
    return realised || check ? <>{none}{realised}{check}</> : none;
  }
  const H = vm.harvest && !('why' in vm.harvest) ? vm.harvest : null;
  const u = vm.unitHead;
  return (
    <>
      <Group id="group-tax" title="Taxation: Long Term vs Short Term" note={`As on ${vm.asOnText}`}>
        {vm.scopes.length > 1 ? (
          <div class="chips" role="group" aria-label="Scope shown">
            {vm.scopes.map((s) => (
              <button type="button" key={s.key} class={`chip-toggle${vm.scope === s.key ? ' on' : ''}`} aria-pressed={vm.scope === s.key ? 'true' : 'false'}
                onClick={() => onScope(s.key)}>{s.label}</button>
            ))}
          </div>
        ) : null}
        <ul class="ledger" aria-label="Taxation headline figures">
          <Tile unit="" id="lt" label={vm.kpiLabels.lt} figure={vm.kpis.lt} />
          <Tile unit="" id="st" label={vm.kpiLabels.st} figure={vm.kpis.st} />
          <Tile unit="" id="gl" label={vm.kpiLabels.gl} figure={vm.kpis.gl} />
          {H ? <Tile unit={u} id="before" label="Estimated tax before harvesting" figure={H.kpis.before} /> : null}
          {H ? <Tile unit={u} id="after" label="After setting off available losses" figure={H.kpis.after} /> : null}
          {H ? <Tile unit={u} id="saving" label="Estimated tax saved" figure={H.kpis.saving} /> : null}
          {vm.kpis.harvestable ? <Tile unit={u} id="harvestable" label="Loss that can be harvested" figure={vm.kpis.harvestable} /> : null}
        </ul>
        <details class="notes"><summary>How the split is worked</summary><p>{vm.method}</p></details>
        <NotesFold n={vm.notes.length}><ul class="plain-list notes">{vm.notes.map((n, i) => <li key={`n${i}`}>{n}</li>)}</ul></NotesFold>
        {noReport ? <LoadReport /> : links}
      </Group>

      <Group id="group-tax-holdings" title="By Holding" note="Click a holding to see its lots">
        <p class="muted">Units and CMV of each holding split by the lots still open under FIFO. &ldquo;Lots&rdquo; is how many separate purchases remain unsold.</p>
        <HoldingsTable rows={vm.holdings} open={open} toggle={toggle} withClass />
      </Group>

      <Group id="group-tax-classes" title="By tax class" note="Click a class to see its holdings">
        <div class="table-scroll" tabIndex={0} role="region" aria-label="By tax class">
          <table class="data tax-classes">
            <thead><tr><th scope="col">Tax class</th><th scope="col">Long term after</th><th scope="col" class="num">LTCG rate</th><th scope="col" class="num">STCG rate</th>
              <th scope="col" class="num">LTCG G/L</th><th scope="col" class="num">STCG G/L</th><th scope="col" class="num">Total G/L</th><th scope="col" class="num">CMV {u}</th></tr></thead>
            <tbody>
              {vm.classes.flatMap((c) => [
                <tr key={c.key} class="row-item">
                  <th scope="row"><button type="button" class="link-button" aria-expanded={open[c.key] ? 'true' : 'false'} onClick={() => toggle(c.key)}>
                    {open[c.key] ? '▾' : '▸'} {c.cls}</button> <span class="muted">{c.n} holding{c.n === 1 ? '' : 's'}</span></th>
                  <td>{c.ltAfter}</td><td class="num">{c.ltRate}</td><td class="num">{c.stRate}</td>
                  <Cell c={c.lt} /><Cell c={c.st} /><FigureCell figure={c.gl} /><FigureCell figure={c.cmv} />
                </tr>,
                ...(open[c.key] ? [<tr key={`${c.key}.d`}><td colSpan={8}><HoldingsTable rows={c.holdings} open={open} toggle={toggle} withClass={false} /></td></tr>] : []),
              ])}
            </tbody>
            <tfoot><tr class="row-total"><th scope="row" colSpan={4}>Total classified</th><FigureCell figure={vm.classTotal.lt} /><FigureCell figure={vm.classTotal.st} />
              <FigureCell figure={vm.classTotal.gl} /><FigureCell figure={vm.classTotal.cmv} /></tr></tfoot>
          </table>
        </div>
        {vm.unreconciled ? <Issues title="Could not be reconciled" lead={vm.unreconciled.lead} rows={vm.unreconciled.rows} u={u} units /> : null}
        {vm.unmapped ? <Issues title="Not placed in a tax class" lead={vm.unmapped.lead} rows={vm.unmapped.rows} u={u} units={false} /> : null}
      </Group>

      <Group id="group-tax-totals" title="Totals">
        <Roll title="By product" rows={vm.products} fund={vm.fundColumn} />
        <Roll title="By asset class" rows={vm.assets} fund={vm.fundColumn} />
        <Roll title={`Grand total: ${vm.scopeLabel}`} rows={[vm.grand]} fund={vm.fundColumn} total />
        {vm.glMissingNote ? <p class="muted">{vm.glMissingNote}</p> : null}
      </Group>

      {realised}
      {vm.harvest && 'why' in vm.harvest ? <Group id="group-tax-harvest" title="Tax Harvesting"><p class="muted">No harvest: {vm.harvest.why}.</p></Group> : null}
      {H ? <Harvest H={H} choice={choice} onChoice={onChoice} u={u} below={below} /> : null}
      {check}
    </>
  );
}

function HoldingsTable({ rows, open, toggle, withClass }: { rows: readonly TaxHoldingRow[]; open: Readonly<Record<string, boolean>>; toggle: (k: string) => void; withClass: boolean }) {
  if (rows.length === 0) return <p class="muted">No holding of the scope is held in lots.</p>;
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-label="By holding">
      <table class="data tax-holdings">
        <thead><tr><th scope="col">Holding</th><th scope="col">Client</th><th scope="col" class="num">Units</th><th scope="col" class="num">First lot</th><th scope="col" class="num">Latest lot</th>
          <th scope="col" class="num">LTCG units</th><th scope="col" class="num">Amt. available for Rebalancing (LTCG)</th><th scope="col" class="num">LTCG G/L</th>
          <th scope="col" class="num">STCG units</th><th scope="col" class="num">Amt. available for Rebalancing (STCG)</th><th scope="col" class="num">STCG G/L</th><th scope="col" class="num">Open lots</th></tr></thead>
        <tbody>
          {rows.flatMap((r) => {
            const k = `h:${r.key}`;
            const s = r.split;
            return [
              <tr key={k} class="row-item">
                <th scope="row"><button type="button" class="link-button" aria-expanded={open[k] ? 'true' : 'false'} onClick={() => toggle(k)}>{open[k] ? '▾' : '▸'} {r.name}</button>
                  {[...(withClass ? [r.cls] : []), ...r.sub].map((x) => <span class="muted" key={x}><br />{x}</span>)}</th>
                <td>{r.client}</td><td class="num">{r.units}</td><td class="num">{r.first}</td><td class="num">{r.latest}</td>
                {'why' in s ? <td colSpan={6} class="muted">{s.why}</td> : <>
                  <td class="num">{s.ltUnits}</td><FigureCell figure={s.ltCmv} /><FigureCell figure={s.ltGain} />
                  <td class="num">{s.stUnits}</td><FigureCell figure={s.stCmv} /><FigureCell figure={s.stGain} />
                </>}
                <td class="num">{r.lots}</td>
              </tr>,
              ...(open[k] ? [
                <tr key={`${k}.lots`}><td colSpan={12}>
                  <table class="data tax-lots" aria-label={`Lots of ${r.name}`}>
                    <thead><tr><th scope="col">Bought</th><th scope="col" class="num">Units</th><th scope="col">Term</th><th scope="col" class="num">Value</th><th scope="col" class="num">Cost</th><th scope="col" class="num">G/L</th></tr></thead>
                    <tbody>{r.lotRows.map((l, i) => <tr key={`l${i}`}><td>{l.day}</td><td class="num">{l.units}</td><td>{l.term}</td><FigureCell figure={l.value} /><FigureCell figure={l.cost} /><FigureCell figure={l.gain} /></tr>)}</tbody>
                  </table>
                  {r.lotRows.length === 0 ? <p class="muted">No lot is open.</p> : null}
                </td></tr>,
              ] : []),
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}

function Issues({ title, lead, rows, u, units }: { title: string; lead: string; rows: readonly TaxIssueRow[]; u: string; units: boolean }) {
  return (
    <div class="callout warn">
      <h4>{title}</h4>
      <p>{lead}</p>
      <table class="data">
        <thead><tr><th scope="col">Holding</th>{units ? <><th scope="col" class="num">Units (base file)</th><th scope="col" class="num">Units (FIFO)</th></> : <><th scope="col">Product</th><th scope="col">Category</th></>}
          <th scope="col" class="num">CMV {u}</th><th scope="col" class="num">G/L</th><th scope="col">Why</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.key}><th scope="row">{r.name}<span class="muted"><br />{r.client}</span></th>
          {units ? <><td class="num">{r.baseUnits}</td><td class="num">{r.fifoUnits}</td></> : <><td>{r.product}</td><td>{r.category}</td></>}
          <FigureCell figure={r.cmv} /><FigureCell figure={r.gl} /><td>{r.why}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function Roll({ title, rows, fund, total }: { title: string; rows: readonly TaxRollRow[]; fund: boolean; total?: boolean }) {
  if (rows.length === 0) return null;
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-label={title}>
      <table class="data">
        <caption>{title}</caption>
        <thead><tr><th scope="col">{total ? 'Scope' : title.replace(/^By /, '')}</th><th scope="col" class="num">CMV</th><th scope="col" class="num">LTCG G/L</th><th scope="col" class="num">STCG G/L</th>
          <th scope="col" class="num">Unclassified</th>{fund ? <th scope="col" class="num">Fund level</th> : null}<th scope="col" class="num">Total G/L</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.key} class={total ? 'row-total' : 'row-item'}><th scope="row">{r.label}{total ? null : <span class="muted"> {r.n} holding{r.n === 1 ? '' : 's'}</span>}</th>
          <FigureCell figure={r.cmv} /><FigureCell figure={r.lt} /><FigureCell figure={r.st} /><FigureCell figure={r.unclass} />{fund ? <FigureCell figure={r.fund} /> : null}<FigureCell figure={r.gl} /></tr>)}</tbody>
      </table>
    </div>
  );
}

function Harvest({ H, choice, onChoice, u, below }: { H: TaxHarvestVM; choice: TaxChoice; onChoice: (c: TaxChoice) => void; u: string; below: Readonly<Record<string, string>> }) {
  const set = (field: 'slab' | 'used', key: string) => (e: Event) => onChoice(withAssumption(choice, field, key, readAssumption((e.currentTarget as HTMLInputElement).value, field === 'slab')));
  return (
    <Group id="group-tax-harvest" title="Tax Harvesting" note="Indicative">
      <p class="muted">{H.lead}</p>
      <p class="muted">{H.assumptionNote}</p>
      <div class="table-scroll" tabIndex={0} role="region" aria-label="Assumptions for this harvest">
        <table class="data tax-assume">
          <thead><tr><th scope="col">Client</th><th scope="col" class="num">Slab rate for the set-off order</th><th scope="col" class="num">Sec 198 exemption already used this tax year</th><th scope="col" class="num">Exemption left</th><th scope="col" class="num" title={PLAN_TAX_DETAIL.surchargeHelp}>{PLAN_TAX_DETAIL.surchargeHead7}</th></tr></thead>
          <tbody>{H.assumptions.map((a) => (
            <tr key={a.key}><th scope="row">{a.client}</th>
              <td class="num"><input type="text" inputMode="decimal" autocomplete="off" size={5} aria-label={`Slab rate of ${a.client}`} value={a.slab === null ? '' : String(a.slab)} onChange={set('slab', a.key)} /> %{a.slabDefault ? <span class="muted"> (default)</span> : null}{a.slabNote ? <span class="muted"> ({a.slabNote})</span> : null}</td>
              <td class="num">&#8377; <input type="text" inputMode="decimal" autocomplete="off" size={10} aria-label={`Exemption already used by ${a.client}`} value={a.used === null ? '' : String(a.used)} onChange={set('used', a.key)} />{a.usedDefault ? <span class="muted"> (default)</span> : null}{a.usedFrom ? <span class="muted"> ({a.usedFrom})</span> : null}{a.used === null ? <span class="muted why"> ({a.usedNote || 'not known'})</span> : null}</td>
              <FigureCell figure={a.left} />
              <td class="num"><SurchargeField id={`tax-surcharge-${a.key}`} client={a.client} clientKey={a.key} choice={choice} onChoice={onChoice} noteId={below[a.key] ? `tax-surcharge-below-${a.key}` : undefined} /> %
                {below[a.key] ? <p class="field-error" id={`tax-surcharge-below-${a.key}`}>{below[a.key]}</p> : null}</td></tr>
          ))}</tbody>
        </table>
      </div>
      {H.exemptionLine ? <p>{H.exemptionLine}</p> : null}
      <div class="table-scroll" tabIndex={0} role="region" aria-label="Gain pools">
        <table class="data tax-pools">
          <thead><tr>{H.multi ? <th scope="col">Client</th> : null}<th scope="col">Gain pool</th><th scope="col" class="num">Rate</th><th scope="col" class="num">Gain</th><th scope="col" class="num">Loss set off</th><th scope="col" class="num">Taxable after</th><th scope="col" class="num">Tax after</th></tr></thead>
          <tbody>
            {H.pools.map((p) => <tr key={p.key}>{H.multi ? <td>{p.client}</td> : null}<th scope="row">{p.cls}<span class="muted"><br />{p.term}</span></th><td class="num">{p.rate}</td>
              <FigureCell figure={p.gross} /><Cell c={p.used} /><FigureCell figure={p.left} /><Cell c={p.tax} /></tr>)}
            {H.exemptionRow ? <tr>{H.multi ? <td></td> : null}<th scope="row"><i>{H.exemptionRow.label}</i><span class="muted"><br />{H.exemptionRow.sub}</span></th><td class="num">{H.exemptionRow.rate}</td><td></td><td></td>
              <FigureCell figure={H.exemptionRow.left} /><FigureCell figure={H.exemptionRow.tax} /></tr> : null}
          </tbody>
          <tfoot><tr class="row-total"><th scope="row" colSpan={H.multi ? 3 : 2}>{H.foot.label}</th><FigureCell figure={H.foot.gross} /><FigureCell figure={H.foot.used} /><FigureCell figure={H.foot.left} /><FigureCell figure={H.foot.tax} /></tr></tfoot>
        </table>
      </div>
      {H.warnings.map((w, i) => <p class="callout warn" key={`w${i}`}>{w}</p>)}
      {H.sentences.map((w, i) => <p class="muted" key={`s${i}`}>{w}</p>)}
      <h4>Holdings sitting at a loss</h4>
      {H.candidates.length ? (
        <div class="table-scroll" tabIndex={0} role="region" aria-label="Holdings sitting at a loss">
          <p class="muted">The positions a harvest would sell, largest loss first.</p>
          <table class="data tax-losses">
            <thead><tr><th scope="col">Holding</th><th scope="col" class="num">CMV {u}</th><th scope="col" class="num">Long-term loss</th><th scope="col" class="num">Short-term loss</th></tr></thead>
            <tbody>{H.candidates.map((x) => <tr key={x.key}><th scope="row">{x.name}<span class="muted"><br />{x.client} &middot; {x.cls}</span></th><FigureCell figure={x.cmv} />
              {x.lt ? <FigureCell figure={x.lt} /> : <td class="num">{'—'}</td>}{x.st ? <FigureCell figure={x.st} /> : <td class="num">{'—'}</td>}</tr>)}</tbody>
          </table>
        </div>
      ) : <p class="muted">No holding is currently at a loss, so there is nothing to harvest.</p>}
      <NotesFold n={H.footnotes.length}><ul class="plain-list notes">{H.footnotes.map((n, i) => <li key={`f${i}`}>{n}</li>)}</ul></NotesFold>
    </Group>
  );
}
