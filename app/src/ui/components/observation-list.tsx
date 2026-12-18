// The observations of section 3 (A28; parity rows U-22, E-121; rule bank §1.1, §4 items 1, 2, 6, 10): the groups under the
// two root questions in materiality order, the qualifiers apart, each observation's four parts and its data-quality status,
// then what is not shown (suppressed, not fired, not tested on this scope, refused findings). No SWOT block (reviews V-44 and
// V-45 B1: a later ticket). Every string is the view-model's (views/observations-vm.ts), which prints only the composer's and
// the engine's: no arithmetic here. List keys carry the item's index, so two lines that read the same never share a key.

import { NotesFold } from './notes-fold.tsx';
import type { ObservationCard, ObservationsVM } from '../../views/observations-vm.ts';
import { noObservationLine, NOT_TESTED_HEADING } from '../../views/observations-vm.ts';
import { Chip, Group } from './group.tsx';
import { ObservationEditor } from './observation-editor.tsx';

type EditFns = {
  onSave: (card: ObservationCard, text: string) => void;
  onRevert: (card: ObservationCard) => void;
  /** Removes an edit whose observation is not shown now (an audit entry as for a revert). */
  onRemove: (key: string) => void;
};

function Card({ card, n, fns }: { card: ObservationCard; n: string; fns: EditFns }) {
  return (
    <li class="obs-card" id={`obs-card-${n}`} data-key={card.key}>
      <p class="obs-head">
        <span class="obs-rule">{card.ruleId}</span> <span class="muted">{`Severity: ${card.severity}. Data quality: ${card.status}.`}</span>
      </p>
      {card.edit
        ? (
          <div class="obs-edited">
            <p class="obs-label">
              {'Edited text '}
              <span class="muted">{`(saved ${card.edit.editedAt})`}</span>
              {card.edit.note ? <> <Chip tone="crit">{card.edit.note}</Chip></> : null}
            </p>
            <p class="obs-edited-text" id={`obs-edited-${n}`}>{card.edit.text}</p>
            {card.edit.lint.length > 0
              ? (
                <>
                  <p class="obs-label">Lint findings on the edited text (they do not block it)</p>
                  <ul class="gate-reasons" id={`obs-edit-lint-${n}`}>{card.edit.lint.map((l, i) => <li key={`${i}:${l}`}>{l}</li>)}</ul>
                </>
              )
              : null}
            <p class="obs-label">Generated text</p>
          </div>
        )
        : null}
      <dl class="obs-parts">
        {card.parts.map((p, i) => (
          <div key={`${i}:${p.label}`} class="obs-part">
            <dt>{p.label}</dt>
            <dd>{p.text}</dd>
          </div>
        ))}
      </dl>
      {card.text === null ? <p class="muted">This rule has no text templates.</p> : null}
      <NotesFold n={card.statusNotes.length} label="How it was tested"><ul class="note-list">{card.statusNotes.map((s, i) => <li key={`${i}:${s}`}>{s}</li>)}</ul></NotesFold>
      {card.lint.length > 0 ? <ul class="gate-reasons">{card.lint.map((l, i) => <li key={`${i}:${l}`}>{l}</li>)}</ul> : null}
      <ObservationEditor card={card} n={n} onSave={(t) => fns.onSave(card, t)} onRevert={() => fns.onRevert(card)} />
    </li>
  );
}

export function ObservationList({ vm, lead, scopeLabel, fns }: { vm: ObservationsVM; lead: string | null; scopeLabel: string; fns: EditFns }) {
  const none = vm.groups.length === 0 && vm.qualifiers.length === 0;
  return (
    <>
      <Group id="group-observations" title="Observations" note={scopeLabel}>
        {lead !== null ? <p class="empty-lead" id="observations-lead">{lead}</p> : null}
        {none && lead === null ? <p class="lead" id="observations-none">{noObservationLine(vm)}</p> : null}
        {vm.groups.map((g, gi) => (
          <section key={`${gi}:${g.driver}`} class="obs-group" id={`obs-group-${g.driver}`} aria-labelledby={`obs-group-${g.driver}-h`}>
            <h4 id={`obs-group-${g.driver}-h`}>{g.heading}</h4>
            {g.note ? <p class="field-help">{g.note}</p> : null}
            <ol class="obs-cards">{g.items.map((c, i) => <Card key={`${i}:${c.key}`} card={c} n={`${g.driver}-${i + 1}`} fns={fns} />)}</ol>
          </section>
        ))}
        {vm.qualifiers.length > 0
          ? (
            <section class="obs-group" id="obs-group-qualifiers" aria-labelledby="obs-group-qualifiers-h">
              <h4 id="obs-group-qualifiers-h">Qualifiers</h4>
              <ol class="obs-cards">{vm.qualifiers.map((c, i) => <Card key={`${i}:${c.key}`} card={c} n={`none-${i + 1}`} fns={fns} />)}</ol>
            </section>
          )
          : null}
        {vm.orphanEdits.length > 0
          ? (
            <section class="obs-group" id="obs-orphan-edits" aria-labelledby="obs-orphan-edits-h">
              <h4 id="obs-orphan-edits-h">Edits whose observation is not shown now</h4>
              <ul class="plain-list obs-orphans">
                {vm.orphanEdits.map((o, i) => (
                  <li key={`${i}:${o.key}`}>
                    {`${o.ruleId} (saved ${o.editedAt}): ${o.text} `}<Chip tone="crit">{o.note}</Chip>{' '}
                    <button type="button" class="btn btn-small" id={`obs-orphan-remove-${i + 1}`} onClick={() => fns.onRemove(o.key)}>Remove this edit</button>
                  </li>
                ))}
              </ul>
            </section>
          )
          : null}
        {vm.lint.length > 0
          ? (
            <>
              <p class="obs-label">Wording checks across the observations</p>
              <ul class="gate-reasons" id="obs-lint">{vm.lint.map((l, i) => <li key={`${i}:${l}`}>{l}</li>)}</ul>
            </>
          )
          : null}
      </Group>
      <Group id="group-obs-not-shown" title="Not shown">
        {vm.suppressed.length + vm.notFired.length + vm.notTested.length + vm.problems.length === 0 ? <p class="lead">Every rule that ran is shown above.</p> : null}
        <NotesFold n={vm.suppressed.length + vm.notFired.length + vm.notTested.length + vm.problems.length} label="Tests with nothing to show, and why">
          {vm.suppressed.length > 0
            ? (
              <>
                <h4>Suppressed</h4>
                <ul class="plain-list" id="obs-suppressed">{vm.suppressed.map((s, i) => <li key={`${i}:${s.ruleId}`}>{`${s.ruleId}: ${s.reason}`}</li>)}</ul>
              </>
            )
            : null}
          {vm.notFired.length > 0
            ? (
              <>
                <h4>Not fired</h4>
                <ul class="plain-list" id="obs-not-fired">
                  {vm.notFired.map((r, i) => (
                    <li key={`${i}:${r.ruleId}`} data-key={`not-fired:${r.ruleId}`}>
                      {r.line}
                      {r.missing.length > 0 ? <ul class="note-list">{r.missing.map((m, j) => <li key={`${j}:${m}`}>{m}</li>)}</ul> : null}
                    </li>
                  ))}
                </ul>
              </>
            )
            : null}
          {vm.notTested.length > 0
            ? (
              <>
                <h4 id="obs-not-tested-h">{NOT_TESTED_HEADING}</h4>
                <ul class="plain-list" id="obs-not-tested">
                  {vm.notTested.map((r, i) => <li key={`${i}:${r.ruleId}`} data-key={`not-tested:${r.ruleId}`}>{r.line}</li>)}
                </ul>
              </>
            )
            : null}
          {vm.problems.length > 0
            ? (
              <>
                <h4>Findings refused</h4>
                <ul class="plain-list" id="obs-problems">{vm.problems.map((p, i) => <li key={`${i}:${p}`}>{p}</li>)}</ul>
              </>
            )
            : null}
        </NotesFold>
      </Group>
    </>
  );
}
