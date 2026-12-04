// covers: E-126 M10 D-026
// W-45b item 3: the MF Screener data pack slot (app/src/ui/components/screener-slot.tsx) rendered to HTML in Node: a file name and a
// refusal detail that carry markup print as text (escaped), never as elements. Synthetic strings only. The body of the slot is
// hook-free (ScreenerSlotBody), so it is expanded here as the other component tests do.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { NO_SCREENER, screenerSlotView, type ScreenerState } from '../../../app/src/views/screener-slot.ts';

const { loadTsx } = await import('../../helpers/render-tsx.ts');
const T = await loadTsx(path.join(REPO, 'app/src/ui/components/screener-slot.tsx')) as { ScreenerSlotBody: (p: unknown) => unknown };

type VNode = { type: unknown; props: Record<string, unknown> };
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string): string => esc(s).replace(/"/g, '&quot;');
let sink = 0;
function html(n: unknown): string {
  if (n === null || n === undefined || typeof n === 'boolean') return '';
  if (typeof n === 'string' || typeof n === 'number') return esc(String(n));
  if (Array.isArray(n)) return n.map(html).join('');
  const v = n as VNode;
  if (typeof v.type === 'function') return html((v.type as (p: unknown) => unknown)(v.props));
  if (v.props.dangerouslySetInnerHTML !== undefined) sink++;
  const attrs = Object.entries(v.props).filter(([k, x]) => k !== 'children' && k !== 'dangerouslySetInnerHTML' && typeof x !== 'function' && x !== undefined && x !== null && x !== false)
    .map(([k, x]) => ` ${k}="${escAttr(String(x))}"`).join('');
  return `<${String(v.type)}${attrs}>${html(v.props.children)}</${String(v.type)}>`;
}

const NAME = '<img src=x onerror=alert(1)>.zip';
const DETAIL = 'record 3 <b>&</b> "x"';
const state = (over: Partial<ScreenerState>): ScreenerState => ({ ...NO_SCREENER, stored: { current: null, history: [], problems: [] }, ...over });
const shown = (s: ScreenerState): string => html({ type: T.ScreenerSlotBody, props: { vm: screenerSlotView(s), text: 'slot text', inputKey: 0, inputRef: undefined, onPick: () => {}, onRemove: () => {} } });

describe('markup in a file name or a refusal detail is text', () => {
  test('a failure that names the file', () => {
    const out = shown(state({ failure: { fileName: NAME, message: 'the browser could not read the file' } }));
    assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt;.zip'), out);
    assert.ok(!out.includes('<img'), out);
  });
  test('a second pick refused by name, then the past-tense notice', () => {
    for (const s of [state({ busy: NAME }), state({ skipped: NAME })]) {
      const out = shown(s);
      assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt;.zip'), out);
      assert.ok(!out.includes('<img'), out);
    }
  });
  test('a refusal with the file at fault and a detail that carry markup and an ampersand', () => {
    const refused = { status: 'refused', stage: 'read', reason: 'a <script>x</script> & b', file: NAME, details: [DETAIL], source: {}, pack: null } as unknown as ScreenerState['last'];
    const out = shown(state({ last: refused }));
    assert.ok(out.includes('a &lt;script&gt;x&lt;/script&gt; &amp; b'), out);
    assert.ok(out.includes('record 3 &lt;b&gt;&amp;&lt;/b&gt; "x"'), out);
    assert.ok(out.includes('<strong>&lt;img src=x onerror=alert(1)&gt;.zip</strong>'), out);
    assert.ok(!/<(img|script|b)[ >]/.test(out), out);
    assert.equal(sink, 0, 'no raw HTML sink anywhere in the slot');
  });
});
