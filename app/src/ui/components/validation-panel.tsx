// The basic validation panel (D-039 point 9): results by severity with their effect on export, and Acknowledge on
// an open High result (the acknowledgement is an audit entry). Renders views/validation-panel.ts.

import type { CataloguePanelVM, ValidationPanelVM } from '../../views/validation-panel.ts';
import type { Severity } from '../../model/validation.ts';
import type { ChipTone } from './group.tsx';
import { Chip } from './group.tsx';

const TONE: Readonly<Record<Severity, ChipTone>> = { Blocking: 'crit', High: 'warn', Warning: 'warn', Information: 'idle' };

export function ValidationPanel({ panel, onAcknowledge }: { panel: ValidationPanelVM; onAcknowledge: (id: string) => void }) {
  return (
    <>
      {panel.groups.map((g) => (
        <div class="severity" key={g.severity}>
          <div class="severity-head">
            <h4>{g.severity}</h4>
            <Chip tone={g.items.length === 0 ? 'ok' : TONE[g.severity]}>{g.items.length === 0 ? 'none' : `${g.open} open of ${g.items.length}`}</Chip>
            <span class="issue-meta">{g.effect}</span>
          </div>
          {g.items.length === 0 ? null : (
            <ul class="issue-list">
              {g.items.map((i) => (
                <li class="issue" key={i.id}>
                  <span class="issue-text">{i.message}</span>
                  <span class="issue-meta">
                    {i.statusText}{i.count !== null ? `, ${i.count}` : ''}{i.decision ? `, ${i.decision}` : ''}
                  </span>
                  {i.canAcknowledge
                    ? <button type="button" class="btn btn-small" onClick={() => onAcknowledge(i.id)}>Acknowledge</button>
                    : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </>
  );
}

// E-124, U-67 (M13): the validation catalogue's results, beside the review's own. Prints views/validation-panel.ts
// buildCataloguePanel; a Blocking result has no control (F5); a High result awaiting it has Acknowledge (a record and an
// audit entry).
export function CataloguePanel({ panel, onAcknowledge, onTick }: { panel: CataloguePanelVM; onAcknowledge: (id: string) => void; onTick: () => void }) {
  return (
    <div class="catalogue" id="catalogue-results">
      <h4 class="catalogue-title">Validation catalogue</h4>
      <p class="catalogue-state" id="catalogue-state">{panel.stateText}</p>
      <p class="muted" id="catalogue-files-note">{panel.filesNote}</p>
      {panel.ran ? (
        <>
          {panel.tick ? (
            <div class="catalogue-tick" id="catalogue-tick">
              {/* F2: one way, as Acknowledge: once ticked it stays ticked (an audit entry) until the review or a reason changes */}
              <label>
                <input type="checkbox" id="catalogue-not-run-tick" checked={panel.tick.ticked} disabled={panel.tick.ticked}
                  onChange={() => { if (!panel.tick?.ticked) onTick(); }} />
                <span>{panel.tick.label}</span>
              </label>
              <ul>{panel.tick.checks.map((c) => <li key={c.ruleId}>{c.text}</li>)}</ul>
              <p class="issue-meta">{panel.tick.statusText}</p>
            </div>
          ) : null}
          {panel.groups.map((g) => (
            <div class="severity" key={g.severity} data-key={`catalogue-${g.severity}`}>
              <div class="severity-head">
                <h4>{g.severity}</h4>
                <Chip tone={g.items.length === 0 ? 'ok' : TONE[g.severity]}>{g.items.length === 0 ? 'none' : `${g.items.length}`}</Chip>
                <span class="issue-meta">{g.effect}</span>
              </div>
              {g.items.length === 0 ? null : (
                <ul class="issue-list">
                  {g.items.map((i) => (
                    <li class={`issue catalogue-card catalogue-card-${g.severity.toLowerCase()}`} key={i.id} data-key={i.id}>
                      <span class="issue-text">{i.message}</span>
                      <span class="issue-meta">{i.statusText}</span>
                      {i.holdings ? <ul class="catalogue-holdings">{i.holdings.map((t, k) => <li key={k}>{t}</li>)}</ul> : null}
                      {i.canAcknowledge
                        ? <button type="button" class="btn btn-small" onClick={() => onAcknowledge(i.id)}>Acknowledge</button>
                        : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
          <table class="data catalogue-checks">
            <caption>Every check of the catalogue</caption>
            <thead><tr><th scope="col">Check</th><th scope="col">Outcome</th></tr></thead>
            <tbody>
              {panel.checks.map((c) => (
                <tr key={c.ruleId} data-key={`check-${c.ruleId}`}>
                  <td>{c.what}</td>
                  <td>{c.statusText}{c.notes.length > 0 ? <ul class="catalogue-notes">{c.notes.map((n, k) => <li key={k}>{n}</li>)}</ul> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {panel.staleRecords.length + panel.orphanRecords.length === 0 ? null : (
            <ul class="catalogue-records" id="catalogue-records">
              {[...panel.staleRecords, ...panel.orphanRecords].map((r, k) => <li key={k}>{r.text}</li>)}
            </ul>
          )}
          <p class="muted catalogue-wording">{panel.wordingNote}</p>
        </>
      ) : null}
    </div>
  );
}
