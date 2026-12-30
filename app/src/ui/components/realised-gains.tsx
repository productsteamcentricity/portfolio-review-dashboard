// CR-0069 (W-297; U-72): section 7's block "Gains already realised in the year", from the capital gains report: the one line
// that answers, the gains and losses and the exemption per investor, then the tax with the rates the analyst types in place,
// and how it is worked under one fold. The words and cells are the view-model's (views/realised-vm.ts). Hook-free, so a test
// draws it with any view-model and presses its controls.

import { whose, type RealisedRowVM, type RealisedVM } from '../../views/realised-vm.ts';
import type { ReportRates } from '../../views/tax-vm.ts';
import { CgYearPick } from './sales-check.tsx';
import { FigureCell } from './figure-text.tsx';
import { Group } from './group.tsx';
import { NotesFold } from './notes-fold.tsx';

/** An entry as typed: whose rates and year, which of them, and the text of the box or the list. */
type OnRate = (rates: ReportRates, field: 'slab' | 'surcharge' | 'regime', raw: string) => void;

const Muted = ({ text }: { text: string | null }) => (text ? <span class="muted"> ({text})</span> : null);

function RateBox({ row, field, ask, label, onRate }: { row: RealisedRowVM; field: 'slab' | 'surcharge'; ask: RealisedRowVM['slab']; label: string; onRate: OnRate }) {
  if (ask === null) return <span class="muted">not needed</span>;
  return (
    <><input type="text" inputMode="decimal" autocomplete="off" size={5} aria-label={`${label} on the realised gains of ${row.investor}`} value={ask.value === null ? '' : String(ask.value)}
      onChange={(e: Event) => onRate(row.rates, field, (e.currentTarget as HTMLInputElement).value)} /> %<Muted text={ask.note} /></>
  );
}

function Regime({ row, onRate }: { row: RealisedRowVM; onRate: OnRate }) {
  if (row.regime === null) return null;
  return (
    <><br /><select aria-label={`Tax regime for the realised gains of ${row.investor}`} value={row.regime.value ?? ''} onChange={(e: Event) => onRate(row.rates, 'regime', (e.currentTarget as HTMLSelectElement).value)}>
      <option value="">Regime: not set</option><option value="old">Old regime</option><option value="new">New regime</option>
    </select><Muted text={row.regime.note} /></>
  );
}

const Gains = ({ r }: { r: Pick<RealisedRowVM, 'shortGain' | 'shortLoss' | 'longGain' | 'longLoss' | 'net'> }) => (
  <><FigureCell figure={r.shortGain} /><FigureCell figure={r.shortLoss} /><FigureCell figure={r.longGain} /><FigureCell figure={r.longLoss} /><FigureCell figure={r.net} /></>
);
const GAINS = ['Short-term gains', 'Short-term losses', 'Long-term gains', 'Long-term losses', 'Net gain or loss'];
const heads = (names: readonly string[]) => names.map((h) => <th scope="col" class="num" key={h}>{h} (&#8377;)</th>);
/** The surcharge, or in words that the total beside it leaves it out, or whose. */
const Surcharge = ({ r }: { r: Pick<RealisedRowVM, 'surcharge' | 'beforeSurcharge'> & { surchargeNotOf?: string[] } }) =>
  (r.beforeSurcharge ? <td class="num muted">{r.surchargeNotOf?.length ? `without that of ${whose(r.surchargeNotOf)}` : 'not in the total'}</td> : <FigureCell figure={r.surcharge} />);

export function RealisedGains({ vm, onYear, onRate }: { vm: RealisedVM; onYear: (fy: number) => void; onRate: OnRate }) {
  const t = vm.total;
  return (
    <Group id="group-cg-realised" title={vm.title} note={vm.period}>
      <CgYearPick year={vm.year} onYear={onYear} what="the realised gains" />
      <p class="lead" id="cg-realised-line"><b>{vm.headline}</b></p>
      {vm.warning ? <p class="callout warn" id="cg-totals-off">{vm.warning}</p> : null}
      {vm.rows.length ? (
        <>
          <p class="muted">{vm.source}</p>
          <div class="table-scroll" tabIndex={0} role="region" aria-label="Realised gains and the exemption used, by investor">
            <table class="data cg-realised">
              <thead><tr><th scope="col">Investor</th>{heads([...GAINS, 'Exemption used', 'Exemption left'])}</tr></thead>
              <tbody>{vm.rows.map((r) => <tr key={r.key}><th scope="row">{r.investor}</th><Gains r={r} /><FigureCell figure={r.exemptionUsed} /><FigureCell figure={r.exemptionLeft} /></tr>)}</tbody>
              {t ? <tfoot><tr class="row-total"><th scope="row">{t.investor}</th><Gains r={t} /><FigureCell figure={t.exemptionUsed} /><td class="num"></td></tr></tfoot> : null}
            </table>
          </div>
          <div class="table-scroll" tabIndex={0} role="region" aria-label="Indicative tax on the realised gains, by investor">
            <table class="data cg-tax">
              <thead><tr><th scope="col">Investor</th><th scope="col">Slab rate</th><th scope="col">Surcharge rate</th>{heads(['Tax', 'Surcharge', 'Cess', 'Total tax'])}</tr></thead>
              <tbody>{vm.rows.map((r) => (
                <tr key={r.key}><th scope="row">{r.investor}</th>
                  <td><RateBox row={r} field="slab" ask={r.slab} label="Slab rate" onRate={onRate} /></td>
                  <td><RateBox row={r} field="surcharge" ask={r.surchargeRate} label="Surcharge rate" onRate={onRate} /><Regime row={r} onRate={onRate} /></td>
                  <FigureCell figure={r.tax} /><Surcharge r={r} /><FigureCell figure={r.cess} /><FigureCell figure={r.total} /></tr>
              ))}</tbody>
              {t ? <tfoot><tr class="row-total"><th scope="row" colSpan={3}>{t.investor}</th><FigureCell figure={t.tax} /><Surcharge r={t} /><FigureCell figure={t.cess} /><FigureCell figure={t.total} /></tr></tfoot> : null}
            </table>
          </div>
        </>
      ) : null}
      {vm.lines.map((x, i) => <p class="muted" key={`l${i}`}>{x}</p>)}
      <NotesFold n={vm.confirm.length} label="To confirm"><ul class="plain-list notes">{vm.confirm.map((x, i) => <li key={`c${i}`}>{x}</li>)}</ul></NotesFold>
      <NotesFold n={vm.outside.length} label="Investors of the report who are not of this review">
        <div class="table-scroll" tabIndex={0} role="region" aria-label="Realised gains of investors who are not of this review">
          <table class="data cg-outside">
            <thead><tr><th scope="col">Investor</th>{heads(GAINS)}</tr></thead>
            <tbody>{vm.outside.map((r) => <tr key={r.key}><th scope="row">{r.investor}</th><Gains r={r} /></tr>)}</tbody>
          </table>
        </div>
      </NotesFold>
      <details class="notes">
        <summary>How the tax is worked out</summary>
        {vm.buckets.length ? (
          <div class="table-scroll" tabIndex={0} role="region" aria-label="How the tax is worked out, by rate">
            <table class="data cg-buckets">
              <thead><tr><th scope="col">Investor</th><th scope="col">Taxed</th>{heads(['Gains', 'Losses set off', 'Exemption', 'Taxable', 'Tax'])}</tr></thead>
              <tbody>{vm.buckets.map((b) => <tr key={b.key}><th scope="row">{b.investor}</th><td>{b.at}</td><FigureCell figure={b.gain} /><FigureCell figure={b.setOff} /><FigureCell figure={b.exemption} /><FigureCell figure={b.taxable} /><FigureCell figure={b.tax} /></tr>)}</tbody>
            </table>
          </div>
        ) : null}
        <ul class="plain-list notes">{vm.notes.map((x, i) => <li key={`n${i}`}>{x}</li>)}</ul>
      </details>
    </Group>
  );
}
