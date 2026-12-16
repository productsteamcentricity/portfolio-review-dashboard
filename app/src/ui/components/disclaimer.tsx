// "Disclaimer in use" (D-039 point 10): the approved disclaimer, read from the one config file the deck's slide C-05
// reads too. The analyst can read it here; there is no override control.

import config from '../../config/disclaimer.json' with { type: 'json' };

export function Disclaimer() {
  return (
    <div>
      <p class="field-label">{config.title}</p>
      <p class="field-help">{config.text}</p>
      {config.paragraphs.map((p) => <p class="field-help" key={p}>{p}</p>)}
    </div>
  );
}
