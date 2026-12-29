// The logo of the review (U-07; KI-020; CR-0022): a built-in logo or a PNG or JPEG uploaded here (up to 512 KB). There is
// no "no logo" choice: a new session starts on Invictus (store.ts defaultLogo). The chosen logo is shown under the choices
// at once, in the form each slide ground takes: the dark form on a light ground ("on light slides") and the light form
// on a dark chip ("on dark title bars"); an uploaded logo is shown as given in both. The choice is kept in this browser
// (services/storage.ts) and survives a family switch. CR-0062: an uploaded logo with a solid ground (a JPEG, a PNG that cannot be
// see-through) is placed as it is too, and a line under the previews says what that shows on the black title bars.

import { useState } from 'preact/hooks';
import type { LogoAsset } from '../wiring.ts';
import { logoFromBytes, logoOnLight, solidGround } from '../../views/logo.ts';
import { UPLOADED_LOGO_ID } from '../store.ts';

/** CR-0062: under the previews of an uploaded logo with a solid ground. */
export const LOGO_SOLID_GROUND = 'This logo has a solid background: on the black title bars of the slides it shows as a box of that colour. An uploaded logo is placed as it is on every slide; a built-in logo has a form for each ground.';

export function LogoPicker({ logos, current, onPick }: {
  logos: readonly LogoAsset[];
  current: LogoAsset | null;
  onPick: (logo: LogoAsset) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const uploaded = current && current.id === UPLOADED_LOGO_ID ? current : null;
  const onFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      // D1: a logo file gone from the disk or unreadable; the logo in use stays.
      setError('The logo file could not be read: choose it again.');
      return;
    }
    const r = logoFromBytes(bytes, file.type, UPLOADED_LOGO_ID, 'Uploaded logo');
    if ('error' in r) { setError(r.error); return; }
    setError(null);
    onPick(r);
  };
  return (
    <div role="group" aria-labelledby="logo-label">
      <p class="field-label" id="logo-label">Logo on the slide</p>
      <ul class="choices">
        {logos.map((l) => (
          <li class="choice" key={l.id}>
            <input type="radio" id={`logo-${l.id}`} name="logo" checked={current?.id === l.id} onChange={() => onPick(l)} />
            <label for={`logo-${l.id}`}>{l.label}</label>
          </li>
        ))}
        {uploaded ? (
          <li class="choice">
            <input type="radio" id="logo-uploaded" name="logo" checked onChange={() => onPick(uploaded)} />
            <label for="logo-uploaded">Uploaded logo</label>
          </li>
        ) : null}
      </ul>
      {current ? (
        <div class="logo-previews" role="group" aria-label={`Logo chosen: ${current.label}`}>
          <figure class="logo-preview-box">
            <img class="logo-preview" src={logoOnLight(current)} alt={`${current.label}, on light slides`} />
            <figcaption>on light slides</figcaption>
          </figure>
          <figure class="logo-preview-box logo-preview-dark">
            <img class="logo-preview" src={current.dataUri} alt={`${current.label}, on dark title bars`} />
            <figcaption>on dark title bars</figcaption>
          </figure>
        </div>
      ) : null}
      {uploaded && solidGround(uploaded.dataUri) ? <p class="field-help" id="logo-solid-ground">{LOGO_SOLID_GROUND}</p> : null}
      <div class="field">
        <label for="logo-file">Upload a logo (PNG or JPEG, up to 512 KB)</label>
        <input id="logo-file" class="file-input" type="file" accept="image/png,image/jpeg"
          aria-describedby={error ? 'logo-error' : undefined}
          onChange={(e) => { void onFile(e.currentTarget as HTMLInputElement); }} />
        {error ? <p class="field-error" id="logo-error" role="alert">{error}</p> : null}
        {logos.length === 0 ? <p class="field-help">No built-in logo is included in this build.</p> : null}
      </div>
    </div>
  );
}
