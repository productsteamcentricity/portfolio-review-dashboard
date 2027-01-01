// CR-0066: section 6, under the plan's table: "Tax of this plan". What the slide Cost and Tax Impact prints (the same table,
// cell for cell, and the same sentences on how the estimate is made and what it leaves out), then, one click away, every sale
// with the units sold and the purchases those units are taken from: the back calculation the owner asked for on 30 Dec 2026.
// Where the figure cannot be given, the one line that says what to load. D469: the surcharge rate of an investor can be
// entered in place; empty, the surcharge follows the plan's own gains. Hookless: every figure and word is the view-model's
// (views/plan-tax-vm.ts, views/plan-tax-detail.ts); nothing is computed here.
// CR-0082: where a sale of the plan has a later date, the two ways under the table, "All now" beside "In stages": the lines of all
// investors as Cost and Tax Impact prints them, each investor's tax both ways as the two slides print it, and the basis of the dates
// in the words of What to Sell, and When (views/plan-two-ways.ts). The analyst sees here what the client's slides will say.

import type { PlanTaxVM } from '../../views/plan-tax-vm.ts';
import { PLAN_TAX, planRate } from '../../views/plan-tax-vm.ts';
import type { TaxChoice } from '../../views/tax-vm.ts';
import { PLAN_TAX_DETAIL, PLAN_TAX_WORDS, planTaxDetail, planTaxLines, readSurcharge, surchargeBelow, withSurcharge, type PlanTaxInvestor, type PlanTaxSaleLine } from '../../views/plan-tax-detail.ts';
import { formatIndian } from '../../views/format.ts';
import { PLAN_TWO_WAYS, type PlanTwoWays, type TwoWaysLine } from '../../views/plan-two-ways.ts';
import { Group } from './group.tsx';

const NA = PLAN_TAX_WORDS.unknown;
const rupees = (v: number | null): string => (v === null ? NA : formatIndian(v, 2));
const units = (v: number | null): string => (v === null ? NA : formatIndian(v, 3));
const each = (v: number | null): string => (v === null ? NA : formatIndian(v, 4));

/** What stands beside an investor's surcharge field: the rate the estimate uses, and where it comes from. */
export function surchargeUsed(who: PlanTaxInvestor): string {
  if (who.applied === null) return '';
  const said = who.applied === 0 ? 'nil' : planRate(who.applied);
  return who.entered === null ? `by the plan's gains: ${said}` : who.entered > who.applied ? `held to the cap: ${said}` : `used: ${said}`;
}

/** The field of one investor's surcharge rate (D469), in section 6's block and beside the slab rate in section 7. `noteId` (D519):
 * the line under it where the rate entered is below the one the plan's gains reach, so that the field is read with it. */
export function SurchargeField({ id, client, clientKey, choice, onChoice, noteId }: { id: string; client: string; clientKey: string; choice: TaxChoice; onChoice: (c: TaxChoice) => void; noteId?: string }) {
  const typed = choice.surcharge?.[clientKey];
  return (
    <input type="text" inputMode="decimal" autocomplete="off" size={5} id={id} aria-label={`Surcharge rate of ${client}`} aria-describedby={noteId} value={typed === undefined ? '' : String(typed)}
      onChange={(e) => onChoice(withSurcharge(choice, clientKey, readSurcharge((e.currentTarget as HTMLInputElement).value)))} />
  );
}

function Sales({ sales, family, open, onOpen }: { sales: readonly PlanTaxSaleLine[]; family: boolean; open: boolean; onOpen: (open: boolean) => void }) {
  const H = PLAN_TAX_DETAIL.salesHeads;
  return (
    <details class="notes-fold" id="plan-tax-sales" open={open} onToggle={(e) => onOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>{`${PLAN_TAX_DETAIL.salesTitle} (${sales.length})`}</summary>
      {/* a plan can take thousands of purchases: the rows are drawn when the fold is opened, not at every draw of the section */}
      {!open ? null : <div class="table-scroll" tabIndex={0} role="region" aria-labelledby="plan-tax-sales-caption">
        <table class="data" id="plan-tax-sales-table">
          <caption id="plan-tax-sales-caption">{PLAN_TAX_DETAIL.salesTitle}</caption>
          <thead><tr>{H.map((h, i) => (i === 0 && !family ? null : <th key={h} scope="col" class={i >= 3 && i <= 8 ? 'num' : undefined}>{h}</th>))}</tr></thead>
          <tbody>
            {sales.map((s) => [
              <tr key={s.key} id={`plan-tax-sale-${s.key}`} data-sale={s.way}>
                {family ? <td>{s.investor}</td> : null}
                <th scope="row">{s.name}</th>
                <td>{s.whole ? 'Sold whole' : 'Sold'}</td>
                <td class="num">{units(s.units)}</td><td class="num" /><td class="num">{each(s.unitValue)}</td><td class="num" />
                <td class="num">{rupees(s.value)}</td><td class="num">{s.way === 'left-out' ? '' : rupees(s.gain)}</td>
                <td colSpan={2}>{s.wayText}</td>
              </tr>,
              // D539: the units still inside their lock-in are no part of the sale: on a line of their own
              ...(s.locked ? [
                <tr key={`${s.key}-locked`} id={`plan-tax-sale-${s.key}-locked`}>
                  {family ? <td /> : null}
                  <td class="rb-indent-2">{PLAN_TAX_DETAIL.locked}</td><td />
                  <td class="num">{units(s.locked.units)}</td><td class="num" /><td class="num" /><td class="num" />
                  <td class="num">{rupees(s.locked.value)}</td><td class="num" /><td colSpan={2} />
                </tr>,
              ] : []),
              ...s.lots.map((l, j) => (
                <tr key={`${s.key}-${j}`} id={`plan-tax-sale-${s.key}-lot-${j}`}>
                  {family ? <td /> : null}
                  <td class="rb-indent-2">{l.term === 'locked' ? PLAN_TAX_DETAIL.lotLocked : PLAN_TAX_DETAIL.lot}</td>
                  <td>{l.boughtOnText}</td>
                  <td class="num">{units(l.units)}</td><td class="num">{each(l.unitCost)}</td><td class="num">{each(l.unitValue)}</td>
                  <td class="num">{rupees(l.cost)}</td><td class="num">{rupees(l.value)}</td><td class={`num${l.gain !== null && l.gain < 0 ? ' neg' : ''}`}>{rupees(l.gain)}</td>
                  <td>{l.termText}</td><td>{`${l.cls ?? NA}${l.old ? ` (${PLAN_TAX_DETAIL.old})` : ''}`}</td>
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>}
    </details>
  );
}

/** CR-0082: the two ways under the plan's table: the lines of all investors, each investor's tax both ways (a family only), the basis. */
function TwoWays({ ways }: { ways: PlanTwoWays }) {
  const W = PLAN_TWO_WAYS;
  const row = (l: TwoWaysLine, id: string) => (
    <tr key={l.key} id={`${id}-${l.key}`} class={l.total ? 'lvl-grand' : undefined}>
      <th scope="row">{l.cells[0]}</th>
      {l.cells.slice(1).map((c, i) => <td key={i} class="num">{c}</td>)}
    </tr>
  );
  return (
    <div id="plan-tax-ways">
      <div class="table-scroll" tabIndex={0} role="region" aria-labelledby="plan-tax-ways-caption">
        <table class="data" id="plan-tax-ways-table">
          <caption id="plan-tax-ways-caption">{W.caption}</caption>
          <thead><tr>{W.heads.map((h, i) => <th key={h} scope="col" class={i === 0 ? undefined : 'num'}>{h}</th>)}</tr></thead>
          <tbody>{ways.lines.map((l) => row(l, 'plan-tax-way'))}</tbody>
        </table>
      </div>
      {ways.investors ? <div class="table-scroll" tabIndex={0} role="region" aria-labelledby="plan-tax-ways-investors-caption">
        <table class="data" id="plan-tax-ways-investors">
          <caption id="plan-tax-ways-investors-caption">{W.investorsCaption}</caption>
          <thead><tr>{ways.investors.heads.map((h, i) => <th key={h} scope="col" class={i === 0 ? undefined : 'num'}>{h}</th>)}</tr></thead>
          <tbody>{ways.investors.rows.map((l) => row(l, 'plan-tax-way-investor'))}</tbody>
        </table>
      </div> : null}
      <details class="notes-fold" id="plan-tax-ways-basis" open>
        <summary>{`${W.basisTitle} (${ways.notes.length})`}</summary>
        {ways.notes.map((p) => <p key={p.id} class="muted" id={`plan-tax-ways-p-${p.id}`}><strong>{p.lead}</strong>{` ${p.text}`}</p>)}
      </details>
    </div>
  );
}

/** The block, as drawn for the plan's tax and the analyst's entries. `open`: the fold of the sales is open (the section keeps it).
 * `ways` (CR-0082): the two ways, where a sale has a later date (views/plan-two-ways.ts planTwoWays); null: nothing of them. */
export function PlanTaxBlock({ vm, choice, onChoice, open = false, onOpen = () => undefined, ways = null }: { vm: PlanTaxVM; choice: TaxChoice; onChoice: (c: TaxChoice) => void; open?: boolean; onOpen?: (open: boolean) => void; ways?: PlanTwoWays | null }) {
  if (vm.kind === 'none') {
    return (
      <Group id="group-plan-tax" title={PLAN_TAX_DETAIL.title}>
        <p class="field-help" id="plan-tax-none">{vm.sells ? `${vm.reason}.` : vm.line}</p>
      </Group>
    );
  }
  const d = planTaxDetail(vm);
  const lines = planTaxLines(vm, PLAN_TAX_WORDS);
  const who = (key: string): PlanTaxInvestor | undefined => d.investors.find((x) => x.key === key && !x.total);
  return (
    <Group id="group-plan-tax" title={PLAN_TAX_DETAIL.title} note={PLAN_TAX_DETAIL.unit}>
      <p id="plan-tax-headline">{`${vm.headline.text} ${PLAN_TAX.exitLoad}`}</p>
      <div class="table-scroll" tabIndex={0} role="region" aria-labelledby="plan-tax-caption">
        <table class="data" id="plan-tax-table">
          <caption id="plan-tax-caption">{PLAN_TAX_DETAIL.tableCaption}</caption>
          <thead><tr>{PLAN_TAX.heads.map((h, i) => <th key={h} scope="col" class={i === 0 ? undefined : 'num'}>{h}</th>)}<th scope="col" class="num">{PLAN_TAX_DETAIL.surchargeHead}</th></tr></thead>
          <tbody>
            {lines.map((l) => {
              const x = who(l.key);
              const below = x ? surchargeBelow(x) : ''; // D519
              return (
                <tr key={l.key} id={`plan-tax-row-${l.key}`} class={l.total ? 'lvl-grand' : undefined}>
                  <th scope="row">{l.cells[0]}</th>
                  {l.cells.slice(1).map((c, i) => <td key={i} class="num">{c}</td>)}
                  <td class="num">{x && x.clientKey !== null
                    ? [<SurchargeField key="f" id={`plan-tax-surcharge-${l.key}`} client={x.label} clientKey={x.clientKey} choice={choice} onChoice={onChoice} noteId={below ? `plan-tax-below-${l.key}` : undefined} />, ' %', surchargeUsed(x) ? <span key="u" class="muted">{` (${surchargeUsed(x)})`}</span> : null,
                      below ? <p key="b" class="field-error" id={`plan-tax-below-${l.key}`}>{below}</p> : null]
                    : null}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p class="field-help" id="plan-tax-surcharge-help">{vm.engine.clients.some((c) => c.step?.realised !== undefined) ? PLAN_TAX_DETAIL.surchargeHelpReport : PLAN_TAX_DETAIL.surchargeHelp}</p>
      {vm.reportNote ? <p class="field-help" id="plan-tax-report">{vm.reportNote}</p> : null}
      {ways ? <TwoWays ways={ways} /> : null}
      <details class="notes-fold" id="plan-tax-basis" open>
        <summary>{`${PLAN_TAX_DETAIL.basisTitle} (${vm.paragraphs.length})`}</summary>
        {vm.paragraphs.map((p) => <p key={p.id} class="muted" id={`plan-tax-p-${p.id}`}><strong>{p.lead}</strong>{` ${p.text}`}</p>)}
        <p class="muted" id="plan-tax-foot">{vm.foot.join(' ')}</p>
      </details>
      <Sales sales={d.sales} family={vm.investors.length > 1} open={open} onOpen={onOpen} />
    </Group>
  );
}
