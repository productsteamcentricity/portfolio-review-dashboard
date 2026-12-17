// Section 8, Market updates (W-171; the live page's CR-0017 / W-169 Market Update tab in the new app): the month's six
// built-in slides in their order, each editable on screen: every title, bullet, box and note is a text field, bullets are
// added and removed where the live page allows (the debt boxes and the outlook), each chart redraws from its own data table, a
// cell that is not a number is refused in words, a slide is reset or left out of the deck. The edits are the store's
// (AppState.market): kept when the family changes, lost on reload, read by the deck's C-04. Everything typed is text: Preact
// places it as text in the fields and the drawing, never as markup.

import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { AppState, Store } from '../store.ts';
import { Group } from '../components/group.tsx';
import { pageMarketUpdate } from '../../data/market-update-source.ts';
import {
  chartDrawing, marketSlidesOf, MARKET_NONE, parseChartNumber, withBulletAdded, withBulletRemoved, withValue,
  type MarketChart, type MarketPath, type MarketSlide, type MarketSlideView,
} from '../../views/market-update.ts';

export const MARKET_LEAD = 'Click any title, bullet, box or note to change it; open “Chart data” under a chart to change its labels and numbers, and the chart redraws.';
export const MARKET_KEPT = 'Edits are kept when you load another family and are lost when the page is reloaded, like the uploaded files.';
export const MARKET_DECK = 'The slides go into the deck from the Downloads panel: the full deck, or the Market update section alone.';

type Edit = {
  set(path: MarketPath, value: string | number): void;
  add(path: MarketPath): void;
  remove(path: MarketPath, j: number): void;
  say(text: string): void;
};

export function S8MarketUpdates({ store, state }: { store: Store; state: AppState }) {
  const [message, setMessage] = useState('');
  const page = pageMarketUpdate();
  if (page === null || 'why' in page) {
    return (
      <Group id="group-market-update" title="Market Update slides">
        <p class="muted" id="market-absent">{`${page === null ? MARKET_NONE : page.why}.`}</p>
      </Group>
    );
  }
  const views = marketSlidesOf(page.data, state.market);
  const logo = state.logo?.dataUri ?? null;
  return (
    <Group id="group-market-update" title="Market Update slides" note={page.data.label ?? undefined}>
      <p class="mu-lead">{`The ${page.data.label ? `${page.data.label} ` : ''}Market Update slides, as they go into the deck. ${MARKET_LEAD}`}</p>
      <p class="mu-lead" id="market-kept">{`${MARKET_KEPT} ${MARKET_DECK}`}</p>
      <p class="mu-msg" id="market-message" role="status">{message}</p>
      {views.map((v) => {
        const edit: Edit = {
          set: (path, value) => store.dispatch({ type: 'market-slide', index: v.index, slide: withValue(v.slide, path, value) }),
          add: (path) => store.dispatch({ type: 'market-slide', index: v.index, slide: withBulletAdded(v.slide, path) }),
          remove: (path, j) => store.dispatch({ type: 'market-slide', index: v.index, slide: withBulletRemoved(v.slide, path, j) }),
          say: setMessage,
        };
        return <SlideCard key={v.index} v={v} count={views.length} logo={logo} edit={edit} store={store} say={setMessage} />;
      })}
    </Group>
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
