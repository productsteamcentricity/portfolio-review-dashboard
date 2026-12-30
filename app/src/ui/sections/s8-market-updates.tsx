// Section 8, Market updates (W-171; the live page's CR-0017 / W-169 Market Update tab in the new app): the month's six
// built-in slides in their order, each editable on screen: every title, bullet, box and note is a text field, bullets are
// added and removed where the live page allows (the debt boxes and the outlook), each chart redraws from its own data table, a
// cell that is not a number is refused in words, a slide is reset or left out of the deck. The edits are the store's
// (AppState.market): kept when the family changes, lost on reload, read by the deck's C-04. Everything typed is text: Preact
// places it as text in the fields and the drawing, never as markup.
//
// W-196: the two Recent Market Updates slides (the live page's CR-0019) come last: the country table, every heading, label and
// value cell a text field, each value's arrow a small control; bullets of bold and raised runs, shown formatted and edited as
// text with the live page's marks (**bold**, ^raised^) while the field has the focus; the source lines and the note.
//
// W-183: "Replace with pictures", the live page's "Upload images": the analyst's own PNG or JPEG pictures in place of the month's
// slides, in the order the file window gives them, each shown as the deck draws it, left out, moved or removed here. They are the
// store's too (AppState.market.pictures): in memory only. "Back to this month's slides" brings the built-in slides back with the
// analyst's edits (the live page drops them).

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AppState, Store } from '../store.ts';
import { Group } from '../components/group.tsx';
import { focusFirst } from '../focus.ts';
import { pageMarketUpdate } from '../../data/market-update-source.ts';
import {
  ARROW_CHOICES, ARROW_GLYPH, arrowKeyOf, chartDrawing, marketSlidesOf, marketSourceText, MARKET_NONE, parseChartNumber, PICTURE_LIMITS, pictureStretched,
  readMarketPictures, richMarks, runsOf, withArrow, withBulletAdded, withBulletRemoved, withRich, withValue,
  type MarketChart, type MarketPath, type MarketPicture, type MarketRich, type MarketSlide, type MarketSlideView, type MarketValue, type PictureReader,
  type RecentBulletsSlide, type RecentTableSlide,
} from '../../views/market-update.ts';

export const MARKET_LEAD = 'Click any title, bullet, box or note to change it; open “Chart data” under a chart to change its labels and numbers, and the chart redraws.';
export const MARKET_KEPT = 'Edits are kept when you load another family and are lost when the page is reloaded, like the uploaded files.';
export const MARKET_DECK = 'The slides go into the deck from the Downloads panel: the full deck, or the Market update section alone.';
export const MARKET_RICH = 'Click a bullet or the note to change it: while you type, **two stars** around words make them bold and ^carets^ raise them (as in 11^th^).';

// W-183: the words of the pictures
export const PICTURES_HELP = `PNG or JPEG, several at once, up to ${PICTURE_LIMITS.maxPictures} pictures of ${PICTURE_LIMITS.maxBytes / (1024 * 1024)} MB each. They keep the order your computer gives them in, and a new choice replaces all the pictures in use.`;
export const PICTURES_LEAD = 'These pictures are in place of the month\'s slides. Each one is a slide of the deck and fills it from edge to edge; the built-in slides are not in the deck.';
export const PICTURES_KEPT = 'The pictures are kept when you load another family and are lost when the page is reloaded, like the uploaded files. Your edits of the month\'s slides are kept too, and come back with them.';
export const PICTURE_STRETCHED = 'This picture is not in the 16:9 shape of a slide, so it is stretched to fill it.';

/** The browser's own reading of a picture: the file as a data URI of the type its first bytes show, then decoded to its size. */
const BROWSER_READER: PictureReader<File> = {
  dataUri: (file, mime) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('not read'));
    r.readAsDataURL(new Blob([file], { type: mime }));
  }),
  decode: async (dataUri) => {
    const img = new Image();
    img.src = dataUri;
    await img.decode();
    return { widthPx: img.naturalWidth, heightPx: img.naturalHeight };
  },
};
/** The number of the last choice of files or way back: a reading overtaken by a later one changes nothing. */
let latest = 0;

type Say = { text: string; refused: readonly string[] };
const SILENT: Say = { text: '', refused: [] };
const pictures = (n: number): string => `${n} ${n === 1 ? 'picture' : 'pictures'}`;

type Edit = {
  set(path: MarketPath, value: string | number): void;
  /** W-196: a rich text typed with marks, and an arrow chosen (ARROW_CHOICES key). */
  rich(path: MarketPath, typed: string): void;
  arrow(path: MarketPath, key: string): void;
  add(path: MarketPath): void;
  remove(path: MarketPath, j: number): void;
  say(text: string): void;
};

export function S8MarketUpdates({ store, state }: { store: Store; state: AppState }) {
  const [message, setMessage] = useState('');
  const [said, setSaid] = useState<Say>(SILENT);
  // the control that keeps the keyboard's place after a picture moved or went (its button moves or goes with it)
  const focusId = useRef<string[] | null>(null);
  useEffect(() => {
    if (focusId.current === null) return;
    const ids = focusId.current;
    focusId.current = null;
    focusFirst(ids.map((id) => document.getElementById(id)));
  });
  const page = pageMarketUpdate();
  const data = page !== null && 'data' in page ? page.data : null;
  const inUse = state.market.pictures ?? [];

  const choose = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    input.value = ''; // the same files can be chosen again
    if (files.length === 0) return;
    const mine = ++latest;
    setSaid({ text: `Reading ${files.length} ${files.length === 1 ? 'file' : 'files'}.`, refused: [] });
    const out = await readMarketPictures(files, BROWSER_READER);
    if (mine !== latest) return;
    const had = store.get().market.pictures?.length ?? 0;
    if (out.pictures.length > 0) store.dispatch({ type: 'market-pictures', pictures: out.pictures });
    setMessage('');
    setSaid({
      text: out.pictures.length > 0 ? `${pictures(out.pictures.length)} in use in place of the month's slides.`
        : had > 0 ? `No picture was taken; the ${pictures(had)} in use stay as they were.` : 'No picture was taken; nothing changed.',
      refused: out.refused,
    });
  };
  /** Without pictures: the month's slides, or (a page that carries none) nothing. */
  const none = data === null ? 'No picture is in use.' : 'The month\'s slides are back as you left them.';
  const back = () => {
    latest++;
    focusId.current = ['market-pictures-file'];
    store.dispatch({ type: 'market-pictures', pictures: [] });
    setSaid({ text: none, refused: [] });
  };
  const act: PictureActions = {
    exclude: (p, on) => store.dispatch({ type: 'market-picture-exclude', id: p.id, on }),
    move: (p, by) => {
      const to = inUse.indexOf(p) + by;
      if (to < 0 || to >= inUse.length) return;
      focusId.current = [`market-picture-${p.id}-${by < 0 ? 'up' : 'down'}`];
      store.dispatch({ type: 'market-picture-move', id: p.id, by });
      setSaid({ text: `“${p.fileName}” is now picture ${to + 1} of ${inUse.length}.`, refused: [] });
    },
    remove: (p) => {
      const at = inUse.indexOf(p);
      const next = inUse[at + 1] ?? inUse[at - 1];
      focusId.current = [...(next ? [`market-picture-${next.id}-remove`] : []), 'market-pictures-file'];
      store.dispatch({ type: 'market-picture-remove', id: p.id });
      setSaid({ text: next ? `“${p.fileName}” is removed; ${pictures(inUse.length - 1)} in use.` : `“${p.fileName}” is removed. ${none}`, refused: [] });
    },
  };
  const bar = <PictureBar inUse={inUse.length > 0} said={said} onFiles={(i) => { void choose(i); }} onBack={back} />;
  const note = marketSourceText(data?.label ?? null, inUse) ?? undefined;

  if (inUse.length > 0) {
    return (
      <Group id="group-market-update" title="Market Update slides" note={note}>
        <p class="mu-lead">{PICTURES_LEAD}</p>
        <p class="mu-lead" id="market-kept">{`${PICTURES_KEPT} ${MARKET_DECK}`}</p>
        {bar}
        {inUse.map((p, i) => <PictureCard key={p.id} p={p} n={i + 1} count={inUse.length} act={act} />)}
      </Group>
    );
  }
  if (data === null) {
    return (
      <Group id="group-market-update" title="Market Update slides">
        <p class="muted" id="market-absent">{`${page !== null && 'why' in page ? page.why : MARKET_NONE}.`}</p>
        {bar}
      </Group>
    );
  }
  const views = marketSlidesOf(data, state.market);
  const logo = state.logo?.dataUri ?? null;
  return (
    <Group id="group-market-update" title="Market Update slides" note={note}>
      <p class="mu-lead">{`The ${data.label ? `${data.label} ` : ''}Market Update slides. In the deck, two slides with the same title share one slide where both fit. ${MARKET_LEAD}`}</p>
      <p class="mu-lead" id="market-kept">{`${MARKET_KEPT} ${MARKET_DECK}`}</p>
      {bar}
      <p class="mu-msg" id="market-message" role="status">{message}</p>
      {views.map((v) => {
        const edit: Edit = {
          set: (path, value) => store.dispatch({ type: 'market-slide', index: v.index, slide: withValue(v.slide, path, value) }),
          rich: (path, typed) => { const slide = withRich(v.slide, path, typed); if (slide !== v.slide) store.dispatch({ type: 'market-slide', index: v.index, slide }); },
          arrow: (path, key) => { const slide = withArrow(v.slide, path, key); if (slide !== v.slide) store.dispatch({ type: 'market-slide', index: v.index, slide }); },
          add: (path) => store.dispatch({ type: 'market-slide', index: v.index, slide: withBulletAdded(v.slide, path) }),
          remove: (path, j) => store.dispatch({ type: 'market-slide', index: v.index, slide: withBulletRemoved(v.slide, path, j) }),
          say: setMessage,
        };
        return <SlideCard key={v.index} v={v} count={views.length} logo={logo} edit={edit} store={store} say={setMessage} />;
      })}
    </Group>
  );
}

/** The file choice, the way back while pictures are in use, and what was taken and what was not (announced). */
export function PictureBar({ inUse, said, onFiles, onBack }: { inUse: boolean; said: Say; onFiles: (input: HTMLInputElement) => void; onBack: () => void }) {
  return (
    <div class="mu-source" role="group" aria-labelledby="market-pictures-label">
      <div class="field">
        <label id="market-pictures-label" for="market-pictures-file">Replace with pictures</label>
        <input id="market-pictures-file" class="file-input" type="file" accept="image/png,image/jpeg" multiple
          aria-describedby="market-pictures-help" onChange={(e) => onFiles(e.currentTarget)} />
        <p class="field-help" id="market-pictures-help">{PICTURES_HELP}</p>
      </div>
      {inUse ? <div class="actions"><button type="button" class="btn" id="market-pictures-back" onClick={onBack}>Back to this month's slides</button></div> : null}
      <div id="market-pictures-said" role="status">
        {said.text ? <p class="field-help">{said.text}</p> : null}
        {said.refused.length > 0 ? <ul class="gate-reasons">{said.refused.map((r, i) => <li key={i}>{r}</li>)}</ul> : null}
      </div>
    </div>
  );
}

export type PictureActions = { exclude(p: MarketPicture, on: boolean): void; move(p: MarketPicture, by: -1 | 1): void; remove(p: MarketPicture): void };

/** One picture as the deck draws it. A button that cannot move the picture further stays focusable and does nothing. */
export function PictureCard({ p, n, count, act }: { p: MarketPicture; n: number; count: number; act: PictureActions }) {
  const move = (by: -1 | 1, word: string) => {
    const off = by < 0 ? n === 1 : n === count;
    return (
      <button type="button" class="btn btn-small" id={`market-picture-${p.id}-${word}`} aria-disabled={off ? 'true' : undefined}
        aria-label={`Move ${word}, picture ${n}`} onClick={() => { if (!off) act.move(p, by); }}>{`Move ${word}`}</button>
    );
  };
  return (
    <section class={`mu-slide${p.excluded ? ' mu-out' : ''}`} id={`market-picture-${p.id}`} aria-label={`Market Update picture ${n}`}>
      <div class="mu-tool">
        <span>{`Picture ${n} of ${count}: ${p.fileName}`}{p.excluded ? ', left out of the deck' : ''}</span>
        <span class="mu-tool-actions">
          <label class="mu-check">
            <input type="checkbox" checked={!p.excluded} aria-label={`Picture ${n} in the deck`} onChange={(e) => act.exclude(p, !e.currentTarget.checked)} />
            {' In the deck'}
          </label>
          {move(-1, 'up')}
          {move(1, 'down')}
          <button type="button" class="btn btn-small" id={`market-picture-${p.id}-remove`} aria-label={`Remove picture ${n}`} onClick={() => act.remove(p)}>Remove</button>
        </span>
      </div>
      <img class="mu-picture" src={p.dataUri} alt={`Market Update picture ${n}, ${p.fileName}`} />
      {pictureStretched(p) ? <p class="mu-tool">{PICTURE_STRETCHED}</p> : null}
    </section>
  );
}

export function SlideCard({ v, count, logo, edit, store, say }: { v: MarketSlideView; count: number; logo: string | null; edit: Edit; store: Store; say: (t: string) => void }) {
  const n = v.index + 1;
  const d = v.slide;
  const dark = d.layout === 'flows' || d.layout === 'line';
  return (
    <section class={`mu-slide${dark ? ' dark' : ''}${v.excluded ? ' mu-out' : ''}`} id={`market-slide-${n}`} aria-label={`Market Update slide ${n}`}>
      <div class="mu-tool">
        <span>{`Slide ${n} of ${count}`}{v.edited ? ' (edited)' : ''}{v.excluded ? ', left out of the deck' : ''}</span>
        <span class="mu-tool-actions">
          <label class="mu-check">
            <input type="checkbox" checked={!v.excluded} onChange={(e) => store.dispatch({ type: 'market-exclude', index: v.index, on: !e.currentTarget.checked })} />
            {' In the deck'}
          </label>
          <button type="button" class="btn btn-small" disabled={!v.edited}
            onClick={() => { store.dispatch({ type: 'market-reset', index: v.index }); say(`Slide ${n} is back as built in.`); }}>Reset this slide</button>
        </span>
      </div>
      <div class="mu-band">
        <Ed value={d.title} path={['title']} edit={edit} label={`Slide ${n} title`} cls="mu-title" />
        {logo ? <img src={logo} alt="" /> : null}
      </div>
      <div class="mu-body"><Body d={d} n={n} edit={edit} /></div>
    </section>
  );
}

/** One editable text: a one-line field, or a field that grows with its text. Enter ends the edit (a text holds no new line). */
function Ed({ value, path, edit, label, cls, long }: { value: string; path: MarketPath; edit: Edit; label: string; cls?: string; long?: boolean }) {
  const common = {
    class: `mu-ed${cls ? ` ${cls}` : ''}`, value, 'aria-label': label, spellcheck: false,
    onInput: (e: Event) => edit.set(path, (e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value),
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); (e.currentTarget as HTMLElement).blur(); } },
  };
  return long ? <textarea {...common} rows={Math.max(1, Math.ceil(value.length / 95))} /> : <input type="text" {...common} />;
}

function Bullets({ items, path, edit, label }: { items: readonly string[]; path: MarketPath; edit: Edit; label: string }) {
  return (
    <>
      <ul class="mu-ul">
        {items.map((t, j) => (
          <li key={j}>
            <Ed value={t} path={[...path, j]} edit={edit} label={`${label}, bullet ${j + 1}`} long />
            <button type="button" class="mu-x" aria-label={`Remove ${label.toLowerCase()}, bullet ${j + 1}`} title="Remove this bullet" onClick={() => edit.remove(path, j)}>×</button>
          </li>
        ))}
      </ul>
      <button type="button" class="mu-add" aria-label={`Add a bullet to ${label}`} onClick={() => edit.add(path)}>+ Add a bullet</button>
    </>
  );
}

function Body({ d, n, edit }: { d: MarketSlide; n: number; edit: Edit }): ComponentChildren {
  const L = (what: string) => `Slide ${n} ${what}`;
  if (d.layout === 'equity') {
    const grid = (k: 'top' | 'bottom') => (
      <div>
        <div class="mu-cell mu-gold mu-hd"><Ed value={d[k].head} path={[k, 'head']} edit={edit} label={L(`${k} sectors heading`)} /></div>
        {d[k].items.map((t, j) => <div class="mu-cell mu-tan" key={j}><Ed value={t} path={[k, 'items', j]} edit={edit} label={L(`${k} sector ${j + 1}`)} /></div>)}
      </div>
    );
    return (
      <div class="mu-grid2">
        <div>
          <Chart c={d.global} path={['global']} edit={edit} label={L('global indices chart')} />
          <div class="mu-line"><Ed value={d.sector} path={['sector']} edit={edit} label={L('sector line')} long /></div>
          <div class="mu-grid2 mu-even">{grid('top')}{grid('bottom')}</div>
        </div>
        <div>
          <Chart c={d.nifty} path={['nifty']} edit={edit} label={L('Nifty 50 chart')} />
          <div class="mu-small"><Ed value={d.nifty.note ?? ''} path={['nifty', 'note']} edit={edit} label={L('Nifty 50 note')} /></div>
          <div class="mu-row">
            <span class="mu-head"><Ed value={d.sip.title} path={['sip', 'title']} edit={edit} label={L('SIP heading')} /></span>
            <span class="mu-small"><Ed value={d.sip.note ?? ''} path={['sip', 'note']} edit={edit} label={L('SIP unit')} /></span>
          </div>
          {/* the heading above is the chart's title: not drawn twice */}
          <Chart c={d.sip} path={['sip']} edit={edit} label={L('SIP chart')} title={false} />
        </div>
      </div>
    );
  }
  if (d.layout === 'flows') {
    return (
      <>
        <div class="mu-sub"><Ed value={d.subtitle} path={['subtitle']} edit={edit} label={L('subtitle')} /></div>
        <div class="mu-flows">
          <div class="mu-axis">
            <div>↑ <Ed value={d.up} path={['up']} edit={edit} label={L('inflow label')} /></div>
            <div>↓ <Ed value={d.down} path={['down']} edit={edit} label={L('outflow label')} /></div>
          </div>
          <Chart c={d.chart} path={['chart']} edit={edit} label={L('institutional activity chart')} />
        </div>
        <div class="mu-right mu-big"><Ed value={d.note} path={['note']} edit={edit} label={L('note')} long /></div>
      </>
    );
  }
  if (d.layout === 'debt') {
    return (
      <>
        <div class="mu-grid3">
          {d.boxes.map((x, k) => <div class={`mu-box ${k === 1 ? 'mu-gold' : 'mu-tan'}`} key={k}><Bullets items={x} path={['boxes', k]} edit={edit} label={L(`box ${k + 1}`)} /></div>)}
        </div>
        <div class="mu-grid2 mu-wide">
          <div>
            <div class="mu-head mu-dk"><Ed value={d.heading} path={['heading']} edit={edit} label={L('chart heading')} /></div>
            <Chart c={d.chart} path={['chart']} edit={edit} label={L('yield curve chart')} />
            <div class="mu-center"><Ed value={d.xTitle} path={['xTitle']} edit={edit} label={L('axis title')} /></div>
          </div>
          <div>
            {d.notes.map((t, k) => <div class={`mu-note-box ${k === 1 ? 'mu-tan' : 'mu-gold'}`} key={k}><Ed value={t} path={['notes', k]} edit={edit} label={L(`note ${k + 1}`)} long /></div>)}
          </div>
        </div>
      </>
    );
  }
  if (d.layout === 'line') {
    return (
      <>
        <div class="mu-row">
          <span class="mu-head"><Ed value={d.name} path={['name']} edit={edit} label={L('chart name')} /></span>
          <span class="mu-small"><Ed value={d.yTitle} path={['yTitle']} edit={edit} label={L('axis title')} /></span>
        </div>
        <Chart c={d.chart} path={['chart']} edit={edit} label={L(`${d.name || 'commodity'} chart`)} />
      </>
    );
  }
  if (d.layout === 'recentTable') return <RecentTable d={d} n={n} edit={edit} />;
  if (d.layout === 'recentBullets') return <RecentBullets d={d} n={n} edit={edit} />;
  return (
    <>
      {d.sections.map((sec, k) => (
        <div key={k}>
          <div class="mu-head"><Ed value={sec.head} path={['sections', k, 'head']} edit={edit} label={L(`outlook heading ${k + 1}`)} /></div>
          <div class={`mu-box ${k === 1 ? 'mu-gold' : 'mu-tan'}`}><Bullets items={sec.items} path={['sections', k, 'items']} edit={edit} label={L(sec.head.trim() || `outlook box ${k + 1}`)} /></div>
        </div>
      ))}
    </>
  );
}

/** A chart drawn from its data, and its data table: labels and series names change as typed, numbers when the cell is left. */
export function Chart({ c, path, edit, label, title }: { c: MarketChart; path: MarketPath; edit: Edit; label: string; title?: boolean }) {
  const g = chartDrawing(c, { title: title !== false });
  const kind = `mu-svg ${c.type}${c.series.length > 1 ? ' multi' : ''}`;
  const onNumber = (k: number, j: number) => (e: Event) => {
    const el = e.currentTarget as HTMLInputElement;
    const old = c.series[k]?.values[j] ?? 0;
    const r = parseChartNumber(el.value, old);
    if (!r.ok) {
      el.value = String(old);
      el.classList.add('mu-bad');
      setTimeout(() => el.classList.remove('mu-bad'), 1500);
      edit.say(r.message);
      return;
    }
    edit.say('');
    edit.set([...path, 'series', k, 'values', j], r.value);
  };
  return (
    <div class="mu-chart">
      <svg class={kind} viewBox={`0 0 ${g.w} ${g.h}`} role="img" aria-label={label}>
        {g.legend.map((x) => <g key={`l${x.series}`}><rect class={`s${x.series}`} x={x.x} y={x.y} width={11} height={11} /><text class="mu-t" x={x.x + 15} y={x.y + 10} font-size={12}>{x.name}</text></g>)}
        {g.lines.map((x, i) => <line key={`a${i}`} class="mu-axis-line" x1={x.x1} y1={x.y1} x2={x.x2} y2={x.y2} />)}
        {g.rects.map((x, i) => <rect key={`r${i}`} class={`s${x.series}`} x={x.x} y={x.y} width={x.w} height={x.h} />)}
        {g.polylines.map((x) => <polyline key={`p${x.series}`} class={`s${x.series}`} fill="none" stroke-width={2.5} stroke-dasharray={x.dashed ? '5 4' : undefined} points={x.points} />)}
        {g.dots.map((x, i) => <circle key={`d${i}`} class={`s${x.series}`} cx={x.x} cy={x.y} r={3} />)}
        {g.texts.map((x, i) => (
          <text key={`t${i}`} class={x.inBar ? 'mu-t mu-in' : 'mu-t'} x={x.x} y={x.y} text-anchor={x.anchor} font-size={x.size} font-weight={x.bold ? 'bold' : undefined}
            transform={x.rotate ? `rotate(${x.rotate} ${x.x} ${x.y})` : undefined}>{x.text}</text>
        ))}
      </svg>
      <details class="mu-det">
        <summary>Chart data (edit a label or number; the chart redraws)</summary>
        <table class="mu-tbl">
          <thead>
            <tr><th scope="col">Label</th>{c.series.map((s, k) => (
              <th scope="col" key={k}><input class="mu-in" value={s.name} aria-label={`${label}, series ${k + 1} name`} onInput={(e) => edit.set([...path, 'series', k, 'name'], e.currentTarget.value)} /></th>
            ))}</tr>
          </thead>
          <tbody>
            {c.cats.map((cat, j) => (
              <tr key={j}>
                <td><input class="mu-in" value={cat} aria-label={`${label}, label ${j + 1}`} onInput={(e) => edit.set([...path, 'cats', j], e.currentTarget.value)} /></td>
                {c.series.map((s, k) => (
                  <td key={k}><input class="mu-num" inputMode="decimal" value={String(s.values[j])} aria-label={`${label}, ${cat || `label ${j + 1}`}, series ${k + 1} value`} onChange={onNumber(k, j)} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// W-196: the Recent Market Updates slides

/** A rich text: shown with its bold and raised runs; while it has the focus, a field of plain text with the marks. Leaving
 * it stores the runs read back from the marks, and only when the text changed (an untouched bullet keeps its runs). */
export function RichEd({ value, path, edit, label, help }: { value: MarketRich; path: MarketPath; edit: Edit; label: string; help: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (draft !== null && field.current && document.activeElement !== field.current) field.current.focus(); }, [draft !== null]);
  if (draft === null) {
    const runs = runsOf(value);
    return (
      <span class="mu-rich" tabIndex={0} role="textbox" aria-label={label} aria-describedby={help} onFocus={() => setDraft(richMarks(value))}>
        {runs.length === 0 ? <span class="mu-empty">(empty)</span> : runs.map((r, i) => {
          const t = r.sup ? <sup>{r.text}</sup> : r.text;
          return r.bold ? <b key={i}>{t}</b> : <span key={i}>{t}</span>;
        })}
      </span>
    );
  }
  return (
    <textarea ref={field} class="mu-ed mu-rich-ed" value={draft} aria-label={label} aria-describedby={help} spellcheck={false} rows={Math.max(1, Math.ceil(draft.length / 110))}
      onInput={(e) => setDraft(e.currentTarget.value)}
      onBlur={(e) => { const t = e.currentTarget.value; setDraft(null); edit.rich(path, t); }}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
  );
}

function RichBullets({ items, path, edit, label, help }: { items: readonly MarketRich[]; path: MarketPath; edit: Edit; label: string; help: string }) {
  return (
    <>
      <ul class="mu-ul mu-rul">
        {items.map((t, j) => (
          <li key={`${j}:${items.length}`}>
            <RichEd value={t} path={[...path, j]} edit={edit} label={`${label}, bullet ${j + 1}`} help={help} />
            <button type="button" class="mu-x" aria-label={`Remove ${label.toLowerCase()}, bullet ${j + 1}`} title="Remove this bullet" onClick={() => edit.remove(path, j)}>×</button>
          </li>
        ))}
      </ul>
      <button type="button" class="mu-add" aria-label={`Add a bullet to ${label}`} onClick={() => edit.add(path)}>+ Add a bullet</button>
    </>
  );
}

/** A value's arrow, and the small control that sets it: up or down, green or red, or none (named for a screen reader). */
function Arrow({ v, path, edit, label }: { v: MarketValue; path: MarketPath; edit: Edit; label: string }) {
  const key = arrowKeyOf(v);
  return (
    <>
      {v.dir !== 'none' ? <span class={`mu-ra mu-ra-${v.color || 'green'}`} aria-hidden="true">{ARROW_GLYPH[v.dir]}</span> : null}
      <select class="mu-arw" aria-label={`${label} arrow`} title="Arrow" value={key} onChange={(e) => edit.arrow(path, e.currentTarget.value)}>
        {ARROW_CHOICES.map((a) => <option key={a.key} value={a.key} selected={a.key === key}>{a.dir === 'none' ? a.words : `${ARROW_GLYPH[a.dir]} ${a.words}`}</option>)}
      </select>
    </>
  );
}

function RecentTable({ d, n, edit }: { d: RecentTableSlide; n: number; edit: Edit }) {
  const L = (what: string) => `Slide ${n} ${what}`;
  const help = `market-rich-help-${n}`;
  const country = (k: number) => d.head[k + 1] || `column ${k + 1}`;
  return (
    <>
      <table class="mu-rt">
        <thead>
          <tr>
            <th scope="col" colSpan={2}><Ed value={d.head[0] ?? ''} path={['head', 0]} edit={edit} label={L('table heading 1')} /></th>
            {[1, 2, 3, 4].map((k) => <th scope="col" key={k}><Ed value={d.head[k] ?? ''} path={['head', k]} edit={edit} label={L(`table heading ${k + 1}`)} /></th>)}
          </tr>
        </thead>
        <tbody>
          {d.rows.map((r, i) => (
            <tr key={i}>
              {[0, 1].map((j) => <td class="mu-rl" key={j}><Ed value={r.labels[j] ?? ''} path={['rows', i, 'labels', j]} edit={edit} label={L(`row ${i + 1} label ${j + 1}`)} /></td>)}
              {r.values.map((v, j) => {
                const what = L(`row ${i + 1} ${r.labels[1] || r.labels[0] || ''}, ${country(j)}`.replace(/\s+,/, ','));
                return (
                  <td class="mu-rv" key={j}>
                    <span class="mu-rv-in">
                      <Ed value={v.text} path={['rows', i, 'values', j, 'text']} edit={edit} label={`${what} value`} />
                      <Arrow v={v} path={['rows', i, 'values', j]} edit={edit} label={what} />
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p class="mu-lead" id={help}>{MARKET_RICH}</p>
      <div class="mu-rb"><RichBullets items={d.bullets} path={['bullets']} edit={edit} label={L('bullets')} help={help} /></div>
      <div class="mu-rf">
        <div class="mu-rs">{d.sources.map((t, k) => <Ed key={k} value={t} path={['sources', k]} edit={edit} label={L(`source line ${k + 1}`)} />)}</div>
        <div class="mu-rn"><RichEd value={d.note} path={['note']} edit={edit} label={L('note')} help={help} /></div>
      </div>
    </>
  );
}

function RecentBullets({ d, n, edit }: { d: RecentBulletsSlide; n: number; edit: Edit }) {
  const help = `market-rich-help-${n}`;
  return (
    <>
      <p class="mu-lead" id={help}>{MARKET_RICH}</p>
      <div class="mu-rb mu-rb2"><RichBullets items={d.bullets} path={['bullets']} edit={edit} label={`Slide ${n} bullets`} help={help} /></div>
    </>
  );
}
