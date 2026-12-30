// The logo of the review (U-07; KI-020; CR-0022): a built-in logo or a PNG or JPEG uploaded here (up to 512 KB). There is
// no "no logo" choice: a new session starts on Invictus (store.ts defaultLogo). The chosen logo is shown under the choices
// at once, in the form each slide ground takes: the dark form on a light ground ("on light slides") and the light form
// on a dark chip ("on dark title bars"); an uploaded logo is shown as given in both. The choice is kept in this browser
// (services/storage.ts) and survives a family switch. CR-0062: an uploaded logo with a solid ground is placed as it is too, and a
// line under the previews says what that shows: a box on the black title bars, and on the white pages too where its ground is not
// white. The ground is read from the picture's own corner pixels where the browser can (a 32-bit PNG may be painted solid), else
// from its file: a JPEG, or a PNG that cannot be see-through, whose colour is then not known.

import { useEffect, useState } from 'preact/hooks';
import type { LogoAsset } from '../wiring.ts';
import { logoFromBytes, logoGround, logoOnLight, type LogoGround, type Pixel } from '../../views/logo.ts';
import { UPLOADED_LOGO_ID } from '../store.ts';

const WHITE_PAGES = 'the logo page, the cover, the section dividers and the closing slide';
const AS_IT_IS = 'An uploaded logo is placed as it is on every slide; a built-in logo has a form for each ground.';
/** CR-0062: under the previews of an uploaded logo with a solid ground: a white one, one of another colour, one whose colour was not read. */
export const LOGO_SOLID_GROUND = `This logo has a solid background: on the black title bars of the slides it shows as a box of that colour. ${AS_IT_IS}`;
export const LOGO_COLOURED_GROUND = `This logo has a solid background that is not white: it shows as a box of that colour on the black title bars of the slides, and on the white pages too (${WHITE_PAGES}). ${AS_IT_IS}`;
export const LOGO_UNREAD_GROUND = `This logo has a solid background: on the black title bars of the slides it shows as a box of that colour, and on the white pages too (${WHITE_PAGES}) unless that colour is white. ${AS_IT_IS}`;
export const LOGO_GROUND_LINE: Readonly<Record<LogoGround, string | null>> = { clear: null, white: LOGO_SOLID_GROUND, coloured: LOGO_COLOURED_GROUND, solid: LOGO_UNREAD_GROUND };

/** The four corner pixels of a picture as this browser decodes it; null where it cannot be read (no canvas, a picture that does not load). */
function cornersOf(dataUri: string): Promise<Pixel[] | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth, h = img.naturalHeight;
          const canvas = document.createElement('canvas');
          canvas.width = 4; canvas.height = 1;
          const ctx = canvas.getContext('2d');
          if (!ctx || w < 1 || h < 1) { resolve(null); return; }
          // each corner pixel is copied as it is, one beside the other
          [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].forEach(([x, y], i) => ctx.drawImage(img, x as number, y as number, 1, 1, i, 0, 1, 1));
          const d = ctx.getImageData(0, 0, 4, 1).data;
          resolve([0, 1, 2, 3].map((i): Pixel => [d[i * 4] as number, d[i * 4 + 1] as number, d[i * 4 + 2] as number, d[i * 4 + 3] as number]));
        } catch { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = dataUri;
    } catch { resolve(null); }
  });
}

/** The line under the previews of an uploaded logo, by its ground; nothing for a see-through one. `corners`: its corner pixels, once read. */
export function LogoGroundLine({ logo, corners }: { logo: LogoAsset; corners: readonly Pixel[] | null }) {
  const line = LOGO_GROUND_LINE[logoGround(logo.dataUri, corners)];
  return line ? <p class="field-help" id="logo-solid-ground">{line}</p> : null;
}

export function LogoPicker({ logos, current, onPick }: {
  logos: readonly LogoAsset[];
  current: LogoAsset | null;
  onPick: (logo: LogoAsset) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const uploaded = current && current.id === UPLOADED_LOGO_ID ? current : null;
  // the corner pixels of the uploaded picture, read once it is shown; until then, and where they cannot be read, the file decides
  const [seen, setSeen] = useState<{ uri: string; corners: Pixel[] } | null>(null);
  const uri = uploaded?.dataUri ?? null;
  useEffect(() => {
    if (uri === null) return undefined;
    let live = true;
    void cornersOf(uri).then((corners) => { if (live && corners) setSeen({ uri, corners }); });
    return () => { live = false; };
  }, [uri]);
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
      {uploaded ? <LogoGroundLine logo={uploaded} corners={seen && seen.uri === uploaded.dataUri ? seen.corners : null} /> : null}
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
