// The observation editor of section 3 (A28; parity row U-61; architecture §10 "Editing"): the analyst rewords one
// observation's text (textEdited). The evidence, the figures and the four generated parts never change. Save keeps the text
// (the composer's own text removes the edit), "Back to the generated text" removes it; both are audit entries. No hooks: the
// text box is read when the form is sent.

import type { ObservationCard } from '../../views/observations-vm.ts';

export function ObservationEditor({ card, n, onSave, onRevert }: {
  card: ObservationCard; n: string; onSave: (text: string) => void; onRevert: () => void;
}) {
  if (card.text === null) return null;
  const current = card.edit?.text ?? card.text;
  return (
    <details class="obs-editor">
      <summary>{`Edit the text of ${card.ruleId}${card.subject ? `, ${card.subject.slice(card.subject.lastIndexOf('|') + 1)}` : ''}`}</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const box = (e.currentTarget as HTMLFormElement).elements.namedItem('text') as HTMLTextAreaElement | null;
          if (box) onSave(box.value);
        }}
      >
        <label class="field-label" for={`obs-text-${n}`}>The text of this observation (its evidence and figures do not change)</label>
        <textarea id={`obs-text-${n}`} name="text" class="obs-textarea" rows={4} key={current} defaultValue={current} />
        <div class="actions">
          <button type="submit" class="btn btn-small" id={`obs-save-${n}`}>Save the text</button>
          {card.edit ? <button type="button" class="btn btn-small" id={`obs-revert-${n}`} onClick={onRevert}>Back to the generated text</button> : null}
        </div>
      </form>
    </details>
  );
}
