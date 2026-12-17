// Section 5, MF Analysis (W-181; parity row U-30; slides C-18 and C-19), the live page's MF Analysis tab: five tiles, the
// age-gate line (E-12, KI-053), and per category a table of the equity funds held against the category's universe average
// and benchmarks, green or red against the average. Each fund's rationale opens in place under its row (one click, no
// window to close). Everything is views/mfa-vm.ts's; the slides print the same view-model.

import { useMemo, useState } from 'preact/hooks';
import type { AppState } from '../store.ts';
import type { Paragraph } from '../../engine/mf-analysis.ts';
import { mfaSources } from '../../data/mfa-sources.ts';
import { COLS, MFA_TITLE, mfaAsOn, mfaVMFor, type Cell, type MfaVM } from '../../views/mfa-vm.ts';
import { Group } from '../components/group.tsx';
import { NotesFold } from '../components/notes-fold.tsx';

export const MFA_NOTE = 'Equity mutual funds of the family, against their category universe';

/** The view-model of a review, as the screen and the deck read it. */
export function mfaVMOf(review: NonNullable<AppState['review']>): MfaVM {
  return mfaVMFor(review, mfaSources(mfaAsOn(review)));
}

export function S5MfAnalysis({ state }: { state: AppState }) {
  const review = state.review;
  const vm = useMemo(() => (review === null ? null : mfaVMOf(review)), [review]);
  // the open rationale belongs to the base file it was opened on: another family starts with none open (V-184 F10)
  const file = state.upload.loaded;
  const [opened, setOpened] = useState<{ file: unknown; key: string } | null>(null);
  const open = opened !== null && opened.file === file ? opened.key : null;
  return vm === null ? null : <MfaBlock vm={vm} open={open} toggle={(k) => setOpened(open === k ? null : { file, key: k })} />;
}

const toneClass = (c: Cell): string => (c.tone === 'g' ? 'num mfa-g' : c.tone === 'r' ? 'num mfa-r' : 'num');

function RationaleBody({ ps }: { ps: readonly Paragraph[] }) {
  return (
    <>
      {ps.map((p) => (
        <p key={p.heading}>
          <b class="mfa-rat-head">{p.heading}</b><br />
          {p.runs.map((r, i) => (r.tone ? <b key={i} class={`mfa-verdict mfa-verdict-${r.tone}`}>{r.text}</b> : r.bold ? <b key={i}>{r.text}</b> : r.text))}
        </p>
      ))}
    </>
  );
}

/** The group itself. Hook-free, so a test renders it: `open` is the fund row whose rationale shows. */
export function MfaBlock({ vm, open, toggle }: { vm: MfaVM; open: string | null; toggle(key: string): void }) {
  return (
    <Group id="group-mf-analysis" title={MFA_TITLE} note={MFA_NOTE}>
      {!vm.present ? <p class="muted" id="mfa-absent">{vm.lines.join(' ')}</p> : (
        <>
          <ul class="ledger" aria-label="MF Analysis figures">
            {vm.kpis.map((k) => (
              <li class="ledger-cell" key={k.id} data-key={`mfa-kpi-${k.id}`}>
                <span class="ledger-label">{k.label}</span>
                <span class="ledger-value">{k.text}</span>
              </li>
            ))}
          </ul>
          <NotesFold n={vm.notes.length}><ul class="plain-list notes mfa-notes">{vm.notes.map((n, i) => <li key={`n${i}`}>{n}</li>)}</ul></NotesFold>
          {vm.categories.map((c, ci) => (
            <div class="table-scroll" tabIndex={0} role="region" aria-label={`MF Analysis: ${c.title}`} key={`c${ci}`}>
              <table class="data mfa">
                <caption><b>{c.title}</b> <span class="muted">{c.sub}</span></caption>
                <thead><tr>{COLS.map((h, i) => <th scope="col" key={h} class={i === 0 ? undefined : 'num'}>{h}</th>)}</tr></thead>
                <tbody>
                  <tr class="mfa-uni">
                    <th scope="row">{c.universe.label} <span class="muted">{c.universe.count}</span></th>
                    {c.universe.cells.map((d, i) => <td key={`u${i}`} class="num" title={d.title}>{d.text}</td>)}
                    <td />
                  </tr>
                  {c.benchmarks.map((b) => (
                    <tr class="mfa-bm" key={b.key}>
                      <th scope="row"><span class="mfa-bm-tag">BM</span> {b.key}</th>
                      {b.cells.map((d, i) => <td key={`b${i}`} class="num">{d.text}</td>)}
                      <td />
                    </tr>
                  ))}
                  {c.funds.flatMap((f) => {
                    const shown = open === f.key;
                    const rat = vm.rationale[f.key];
                    const rows = [
                      <tr class="row-item" key={f.key} data-key={`mfa-row-${f.key}`}>
                        <th scope="row">{f.name}</th>
                        {f.cells.map((d, i) => <td key={`${f.key}-${i}`} class={toneClass(d)}>{d.text}</td>)}
                        <td><button type="button" class="btn btn-small" aria-expanded={shown} aria-controls={`mfa-rat-${f.key}`} onClick={() => toggle(f.key)}>Rationale</button></td>
                      </tr>,
                    ];
                    if (shown && rat) {
                      rows.push(
                        <tr class="mfa-rat-row" key={`${f.key}-rat`}>
                          <td colSpan={COLS.length} id={`mfa-rat-${f.key}`} data-key={`mfa-rat-${f.key}`}>
                            <div class="mfa-rat">
                              <p class="mfa-rat-sub muted">{rat.sub}</p>
                              <RationaleBody ps={rat.paragraphs} />
                              <p class="mfa-rat-foot muted">{rat.footer}</p>
                            </div>
                          </td>
                        </tr>,
                      );
                    }
                    return rows;
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </>
      )}
    </Group>
  );
}
