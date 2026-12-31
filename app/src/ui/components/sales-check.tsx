// CR-0069 (W-297; U-72): section 7's block "Check of the year's sales": the one line that answers, the sales that need a look
// first, those that agree under one fold, and without a transactions file the report's own list with totals per scheme. The
// words and cells are the view-model's (views/sales-check-vm.ts). Hook-free (the open rows are the caller's), so a test draws
// it with any view-model and presses its controls.

import type { SaleRowVM, SalesCheckVM, SchemeRowVM } from '../../views/sales-check-vm.ts';
import type { CgYear } from '../../views/cg-year.ts';
import { Group } from './group.tsx';

type Open = Readonly<Record<string, boolean>>;

/** The financial year shown, when there is more than one to pick from. */
export function CgYearPick({ year, onYear, what }: { year: CgYear; onYear: (fy: number) => void; what: string }) {
  return (
    <>
      {year.options.length > 1 ? (
        <div class="chips" role="group" aria-label={`Financial year of ${what}`}>
          {year.options.map((o) => (
            <button type="button" key={String(o.fy)} class={`chip-toggle${o.fy === year.fy ? ' on' : ''}`} aria-pressed={o.fy === year.fy ? 'true' : 'false'} onClick={() => onYear(o.fy)}>{o.label}</button>
          ))}
        </div>
      ) : null}
      {year.note ? <p class="muted">{year.note}</p> : null}
    </>
  );
}

const Under = ({ lines }: { lines: readonly string[] }) => <>{lines.map((n, i) => <span class="muted" key={`n${i}`}><br />{n}</span>)}</>;
const Investor = ({ name, outside }: { name: string; outside: boolean }) => <>{name}{outside ? <span class="muted"><br />not of this review</span> : null}</>;

function SaleTable({ rows, label }: { rows: readonly SaleRowVM[]; label: string }) {
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-label={label}>
      <table class="data cg-sales">
        <thead>
          <tr><th scope="col" rowSpan={2}>Investor</th><th scope="col" rowSpan={2}>Scheme</th><th scope="col" rowSpan={2} class="num">Sale date</th>
            <th scope="colgroup" colSpan={3}>Units</th><th scope="colgroup" colSpan={3}>Amount (&#8377;)</th><th scope="col" rowSpan={2}>Result</th></tr>
          <tr>{['Units', 'Amount'].flatMap((g) => [
            <th scope="col" class="num" key={`${g}r`} aria-label={`${g}: Report`}>Report</th>,
            <th scope="col" class="num" key={`${g}f`} aria-label={`${g}: Transactions file`}>Transactions file</th>,
            <th scope="col" class="num" key={`${g}d`} aria-label={`${g}: Report less file`}>Report less file</th>,
          ])}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row"><Investor name={r.investor} outside={r.outside} /></th>
              <td class="fund-col">{r.scheme}{r.fileScheme ? <span class="muted"><br />In the transactions file: {r.fileScheme}</span> : null}</td>
              <td class="num">{r.day}</td>
              <td class="num">{r.units.report}</td><td class="num">{r.units.file}</td><td class="num">{r.units.difference}</td>
              <td class="num">{r.amount.report}</td><td class="num">{r.amount.file}</td><td class="num">{r.amount.difference}</td>
              <td>{r.outcome === 'agrees' ? r.result : <b>{r.result}</b>}<Under lines={r.notes} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SchemeTable({ rows, total, open, toggle }: { rows: readonly SchemeRowVM[]; total: Extract<SalesCheckVM, { kind: 'list' }>['total']; open: Open; toggle: (k: string) => void }) {
  const gain = (text: string, loss: boolean) => <td class={loss ? 'num neg' : 'num'}>{text}</td>;
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-label="Sales of the year by scheme">
      <table class="data cg-schemes">
        <thead><tr><th scope="col">Scheme</th><th scope="col">Investor</th><th scope="col" class="num">Sales</th><th scope="col" class="num">Units</th>
          <th scope="col" class="num">Sale amount (&#8377;)</th><th scope="col" class="num">Cost (&#8377;)</th><th scope="col" class="num">Gain or loss (&#8377;)</th></tr></thead>
        <tbody>
          {rows.flatMap((g) => {
            const k = `cg:${g.key}`;
            return [
              <tr key={k}>
                <th scope="row" class="fund-col"><button type="button" class="link-button" aria-expanded={open[k] ? 'true' : 'false'} onClick={() => toggle(k)}>{open[k] ? '\u25be' : '\u25b8'} {g.scheme}</button><Under lines={g.notes} /></th>
                <td><Investor name={g.investor} outside={g.outside} /></td>
                <td class="num">{g.sales}</td><td class="num">{g.units}</td><td class="num">{g.amount}</td><td class="num">{g.cost}</td>{gain(g.gain, g.loss)}
              </tr>,
              ...(open[k] ? [
                <tr key={`${k}.list`}><td colSpan={7}>
                  <table class="data cg-scheme-sales" aria-label={`Sales of ${g.scheme}`}>
                    <thead><tr><th scope="col">Sale date</th><th scope="col" class="num">Units</th><th scope="col" class="num">Sale amount (&#8377;)</th><th scope="col" class="num">Cost (&#8377;)</th><th scope="col" class="num">Gain or loss (&#8377;)</th></tr></thead>
                    <tbody>{g.list.map((s) => (
                      <tr key={s.key}><td>{s.day}<Under lines={s.notes} /></td><td class="num">{s.units}</td><td class="num">{s.amount}</td><td class="num">{s.cost}</td>{gain(s.gain, s.loss)}</tr>
                    ))}</tbody>
                  </table>
                </td></tr>,
              ] : []),
            ];
          })}
        </tbody>
        {total ? (
          <tfoot><tr class="row-total"><th scope="row" colSpan={2}>All sales of the review&rsquo;s investors</th><td class="num">{total.sales}</td><td class="num"></td>
            <td class="num">{total.amount}</td><td class="num">{total.cost}</td>{gain(total.gain, total.loss)}</tr></tfoot>
        ) : null}
      </table>
    </div>
  );
}

export function SalesCheck({ vm, onYear, open, toggle }: { vm: SalesCheckVM; onYear: (fy: number) => void; open: Open; toggle: (k: string) => void }) {
  return (
    <Group id="group-cg-sales" title={vm.title} note={vm.period}>
      <CgYearPick year={vm.year} onYear={onYear} what="the check" />
      <p class="lead" id="cg-sales-line"><b>{vm.headline}</b></p>
      {vm.kind === 'list' && vm.load ? <p>To check these sales, load and accept the transactions (IRR) file in <a href="#uploads">section 1 (Uploads and inputs)</a>.</p> : null}
      {vm.lines.map((t, i) => <p class="muted" key={`l${i}`}>{t}</p>)}
      {vm.kind === 'check' ? (
        <>
          {vm.look.length ? <SaleTable rows={vm.look} label="Sales that need a look" /> : null}
          {vm.agreeing.length ? (
            <details class="notes" open={vm.look.length === 0}>
              <summary>{vm.agreeing.length === 1 ? 'The sale that agrees' : `The ${vm.agreeing.length} sales that agree`}</summary>
              <SaleTable rows={vm.agreeing} label="Sales that agree" />
            </details>
          ) : null}
          <details class="notes"><summary>How the check is made</summary><p>{vm.method}</p></details>
        </>
      ) : vm.schemes.length ? <SchemeTable rows={vm.schemes} total={vm.total} open={open} toggle={toggle} /> : null}
    </Group>
  );
}
