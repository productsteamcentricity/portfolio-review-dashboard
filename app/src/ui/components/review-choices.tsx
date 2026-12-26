// CR-0037 (the owner's brief): the two choices the analyst makes once the base file is read, beside the file itself: whose name the
// deck carries (names of the file ticked, or one typed) and the risk profile of the review. Neither has a default. The profile is
// the one state value section 2's IPS table reads and changes too.

import { useEffect, useState } from 'preact/hooks';
import type { AppState, Store } from '../store.ts';
import { IPS_PROFILES } from '../../engine/ips.ts';
import { checkDeckName, deckNameLine, namesInFile } from '../../views/deck-names.ts';
import { NO_PROFILE_LINE, NO_PROFILE_OPTION, type ProfileChoice } from '../../views/profile-choice.ts';

/** The risk profile list, starting on no profile. Hook-free. */
export function ProfileSelect({ id, value, onPick, describedBy }: { id: string; value: ProfileChoice; onPick(i: ProfileChoice): void; describedBy?: string }) {
  return (
    <select id={id} value={value === null ? '' : String(value)} aria-describedby={describedBy}
      onChange={(e) => { const v = (e.currentTarget as HTMLSelectElement).value; onPick(v === '' ? null : parseInt(v, 10)); }}>
      <option value="">{NO_PROFILE_OPTION}</option>
      {IPS_PROFILES.map((p, i) => <option key={p} value={String(i)}>{p}</option>)}
    </select>
  );
}

function TypedName({ value, onCommit }: { value: string; onCommit(name: string): void }) {
  const [text, setText] = useState(value);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setText(value); setError(null); }, [value]);
  const commit = (): void => {
    const r = checkDeckName(text);
    if (!r.ok) { setError(r.reason); return; }
    setError(null);
    setText(r.name);
    if (r.name !== value) onCommit(r.name);
  };
  return (
    <div class="field field-plain">
      <label for="deck-name-typed">Or type the name to print</label>
      <input id="deck-name-typed" type="text" value={text} aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? 'deck-name-help deck-name-error' : 'deck-name-help'}
        onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} />
      <p class="field-help" id="deck-name-help">A name typed here is printed in place of the ticked ones.</p>
      {error ? <p class="field-error" id="deck-name-error" role="alert">{error}</p> : null}
    </div>
  );
}

export function ReviewChoices({ state, store }: { state: AppState; store: Store }) {
  const base = state.upload.loaded?.base;
  if (!base) return null;
  const names = namesInFile(base);
  const line = deckNameLine(state.deckNames);
  return (
    <div id="review-choices">
      <fieldset class="overlap-funds" id="deck-names">
        <legend class="field-label">Name on the cover and slide titles</legend>
        <p class="field-help">The names found in the file. Tick one or more.</p>
        <ul class="overlap-fund-list" id="deck-name-list">
          {names.map((n, i) => (
            <li key={n}>
              <label>
                <input type="checkbox" id={`deck-name-${i}`} checked={state.deckNames.picked.includes(n)}
                  onChange={(e) => store.dispatch({ type: 'deck-name-pick', name: n, on: (e.currentTarget as HTMLInputElement).checked })} />
                {' '}{n}
              </label>
            </li>
          ))}
        </ul>
        <TypedName value={state.deckNames.typed} onCommit={(name) => store.dispatch({ type: 'deck-name-typed', name })} />
        <p id="deck-name-line" role="status" class={line.problem ? 'problem' : 'muted'}>{line.text}</p>
      </fieldset>
      <div class="field">
        <label for="review-profile">Risk profile of the review</label>
        <ProfileSelect id="review-profile" value={state.ipsProfile} describedBy="review-profile-help" onPick={(profile) => store.dispatch({ type: 'ips-profile', profile })} />
        <p class="field-help" id="review-profile-help">{state.ipsProfile === null ? NO_PROFILE_LINE : 'The IPS compliance, the observations and the slides read this profile.'}</p>
      </div>
    </div>
  );
}
