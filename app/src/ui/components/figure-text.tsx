// One figure as text: the view-model's display, the mark of its note, and for a missing value the dash alone on
// screen with its status for screen readers (D-029). Never formats a number itself.

import type { Figure } from '../../views/overview-vm.ts';
import { NOTE_MARK } from '../../views/note-mark.ts';
import { STATUS_PHRASE } from '../../views/format.ts';

export function FigureText({ figure }: { figure: Figure }) {
  const d = figure.display;
  const missing = figure.value.kind === 'missing';
  return (
    <>
      {d.text}
      {d.marker ? <span class="marker">{NOTE_MARK}</span> : null}
      {missing && d.footnoteStatus ? <span class="sr-only"> ({STATUS_PHRASE[d.footnoteStatus]})</span> : null}
    </>
  );
}

/** A numeric table cell: right-aligned, red when negative. */
export function FigureCell({ figure }: { figure: Figure }) {
  return (
    <td class={figure.display.negative ? 'num neg' : 'num'}>
      <FigureText figure={figure} />
    </td>
  );
}
