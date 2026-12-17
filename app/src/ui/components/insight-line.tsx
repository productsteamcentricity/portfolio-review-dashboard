// W-187 item 3 (D214): the live deck's insight line, on the screen block whose slide prints it, under its table: the same
// sentence (views/insights.ts), "INSIGHT" in gold bold, the sentence in body text, a light panel. Nothing when there is none.

import { INSIGHT_LABEL } from '../../views/insights.ts';

export function InsightLine({ id, text }: { id: string; text: string | null }) {
  if (text === null) return null;
  return (
    <p class="insight-line" id={id}>
      <strong class="insight-label">{INSIGHT_LABEL}</strong> {text}
    </p>
  );
}
