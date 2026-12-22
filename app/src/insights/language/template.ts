// The sentence renderer of the clause bank (W-200). A phrasing is one or more sentence templates; each slot names a kind
// of figure and a path into the clause set's view of the finding (the finding's own figures, picked, never computed):
//   {money:p} Crore   {inr:p} rupees   {share:p} 0-1 fraction   {sharepct:p} percentage number, one decimal
//   {pct:p} overlap or band, whole percent   {bps:p} basis points   {bpsn:p} the number alone   {ratio:p} one decimal
//   {count:p} a count (in words at the start of a sentence)   {name:p} a client name   {text:p} words that are no figure
//   {list:p:item} a list of the view's elements, each rendered with the set's item template, joined "a, b and c"
// [ ... ] is a context segment: dropped when one of its slots has nothing to print, or, last first, while the sentence
// states more than four numbers. [?p ... ] is kept only when p is true. Rupees in one sentence share one unit.

import { agreeAfterCount, bps, bpsAcross, bpsBeside, bpsNumber, count, inrToCr, joinList, money, moneyAcross, moneyUnitOf, pct, ratio, share, sharePct, sharePctBeside, type MoneyUnit } from './format.ts';

/** W-247 (KI-539): the slot modifier of an amount across a limit ({money:p:across}, {inr:p:across}, {bps:p:across}). */
export const ACROSS = 'across';
import { countNumbers, MAX_NUMBERS } from './lint.ts';

export const NUMBER_KINDS = ['money', 'inr', 'share', 'sharepct', 'pct', 'bps', 'bpsn', 'ratio', 'count'] as const;
export type SlotKind = (typeof NUMBER_KINDS)[number] | 'name' | 'text' | 'list';
/** The kinds that put a client figure or name into a sentence (a sentence needs one outside its context segments). */
export const CLIENT_KINDS: ReadonlySet<SlotKind> = new Set<SlotKind>([...NUMBER_KINDS, 'name', 'list']);

type Slot = { t: 'slot'; kind: SlotKind; path: string; item?: string };
type Lit = { t: 'lit'; s: string };
type Seg = { t: 'seg'; flag?: string; parts: Array<Slot | Lit> };
type Node = Slot | Lit | Seg;

/** One printed number: what it says, the kind of figure and the view path it came from. */
export type TraceEntry = { kind: SlotKind; path: string; value: number | string; text: string };
export type Rendered = { text: string; trace: TraceEntry[] };

const SLOT = /\{(\w+):([\w.]+)(?::(\w+))?\}/g;

function parseFlat(s: string): Array<Slot | Lit> {
  const out: Array<Slot | Lit> = [];
  let last = 0;
  for (const m of s.matchAll(SLOT)) {
    if (m.index! > last) out.push({ t: 'lit', s: s.slice(last, m.index) });
    out.push({ t: 'slot', kind: m[1] as SlotKind, path: m[2]!, item: m[3] });
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push({ t: 'lit', s: s.slice(last) });
  return out;
}

/** Parses a sentence template; throws on an unknown kind or an unbalanced segment. */
export function parseTemplate(src: string): Node[] {
  const out: Node[] = [];
  let i = 0;
  while (i < src.length) {
    const open = src.indexOf('[', i);
    if (open < 0) { out.push(...parseFlat(src.slice(i))); break; }
    out.push(...parseFlat(src.slice(i, open)));
    const close = src.indexOf(']', open);
    if (close < 0 || src.slice(open + 1, close).includes('[')) throw new Error(`unbalanced segment in "${src}"`);
    let body = src.slice(open + 1, close);
    let flag: string | undefined;
    const f = /^\?([\w.]+)\s?/.exec(body);
    if (f) { flag = f[1]; body = body.slice(f[0].length); }
    out.push({ t: 'seg', flag, parts: parseFlat(body) });
    i = close + 1;
  }
  for (const n of out) for (const p of n.t === 'seg' ? n.parts : [n]) {
    if (p.t === 'slot' && !([...NUMBER_KINDS, 'name', 'text', 'list'] as string[]).includes(p.kind)) throw new Error(`unknown slot kind ${p.kind} in "${src}"`);
    if (p.t === 'slot' && p.kind === 'list' && !p.item) throw new Error(`a list slot needs an item template in "${src}"`);
  }
  return out;
}

/** The slots of a template outside its segments (the ones always printed). */
export function fixedSlots(src: string): Slot[] {
  return parseTemplate(src).filter((n): n is Slot => n.t === 'slot');
}
/** The literal words of a template, slots and brackets removed (for the static lints). */
export function staticWords(src: string): string {
  return parseTemplate(src).flatMap((n) => (n.t === 'seg' ? n.parts : [n])).map((p) => (p.t === 'lit' ? p.s : ' ')).join('');
}

export function get(view: unknown, path: string): unknown {
  let cur: unknown = view;
  for (const k of path.split('.')) {
    if (cur === null || cur === undefined) return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
}

const present = (v: unknown): boolean => v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0) && !(typeof v === 'number' && !Number.isFinite(v));

/** W-238: `unit`, when given, is the unit of every rupee figure of the sentence (a line under a total in the total's unit). */
export type RenderContext = { items: Readonly<Record<string, string>>; names: readonly string[]; unit?: MoneyUnit };

/** W-223: a list's item template on one element, its segments resolved as a sentence's are ([?p ...] kept only when the
 * element's p is true; [ ... ] dropped when one of its slots has nothing to print), so no template part is printed raw. */
function itemParts(src: string, el: unknown): Array<Slot | Lit> {
  return parseTemplate(src).flatMap((n) => (n.t !== 'seg' ? [n]
    : (n.flag === undefined || get(el, n.flag) === true) && n.parts.every((p) => p.t === 'lit' || present(get(el, p.path))) ? n.parts : []));
}

function moneyOf(parts: ReadonlyArray<Slot | Lit>, view: unknown, ctx: RenderContext): number[] {
  const out: number[] = [];
  for (const p of parts) {
    if (p.t !== 'slot') continue;
    const v = get(view, p.path);
    if (p.kind === 'money' && typeof v === 'number') out.push(v);
    if (p.kind === 'inr' && typeof v === 'number') out.push(inrToCr(v));
    if (p.kind === 'list' && Array.isArray(v)) for (const el of v) out.push(...moneyOf(itemParts(ctx.items[p.item!] ?? '', el), el, ctx));
  }
  return out;
}

function slotText(p: Slot, view: unknown, unit: MoneyUnit, atStart: boolean, ctx: RenderContext, trace: TraceEntry[]): string {
  const v = get(view, p.path);
  const rec = (text: string): string => { trace.push({ kind: p.kind, path: p.path, value: typeof v === 'number' || typeof v === 'string' ? v : String(v), text }); return text; };
  switch (p.kind) {
    // W-247 (KI-539): {money:p:across} and {inr:p:across} are an amount across a limit: never printed as nil (format.ts)
    case 'money': return rec(p.item === ACROSS ? moneyAcross(v as number, unit) : money(v as number, unit));
    case 'inr': return rec(p.item === ACROSS ? moneyAcross(inrToCr(v as number), unit) : money(inrToCr(v as number), unit));
    case 'share': return rec(share(v as number));
    // W-238: {sharepct:p:limit} prints p beside the view's limit with the decimals that keep it on its side (format.ts)
    case 'sharepct': return rec(p.item ? sharePctBeside(v as number, get(view, p.item)) : sharePct(v as number));
    case 'pct': return rec(pct(v as number));
    // W-247 (KI-539): {bps:p:across} a distance across a limit; {bps:p:x} p beside the view's x, a { limit, above } verdict
    case 'bps': return rec(p.item === ACROSS ? bpsAcross(v as number) : p.item ? bpsBeside(v as number, get(view, p.item)) : bps(v as number));
    case 'bpsn': return rec(bpsNumber(v as number));
    case 'ratio': return rec(ratio(v as number));
    case 'count': return rec(count(v as number, atStart));
    case 'name': return rec(String(v));
    case 'text': return String(v);
    case 'list': {
      const parts = (v as unknown[]).map((el) => itemParts(ctx.items[p.item!]!, el).map((q) => (q.t === 'lit' ? q.s : slotText(q, el, unit, false, ctx, trace))).join(''));
      // items that carry their own "and" are set apart with semicolons, so the list reads unambiguously
      return parts.some((x) => / and /.test(x)) ? parts.join('; ') : joinList(parts);
    }
  }
}

/** Renders one sentence template on a view: null when a fixed slot has nothing to print (the phrasing does not fit). */
export function renderSentence(src: string, view: unknown, ctx: RenderContext): Rendered | null {
  const nodes = parseTemplate(src);
  for (const n of nodes) if (n.t === 'slot' && n.kind !== 'text' && !present(get(view, n.path))) return null;
  const keep = nodes.map((n) => n.t !== 'seg' || ((n.flag === undefined || get(view, n.flag) === true)
    && n.parts.every((p) => p.t === 'lit' || present(get(view, p.path)))));
  const build = (): Rendered => {
    const flat = nodes.flatMap((n, i) => (!keep[i] ? [] : n.t === 'seg' ? n.parts : [n]));
    const unit = ctx.unit ?? moneyUnitOf(moneyOf(flat, view, ctx));
    const trace: TraceEntry[] = [];
    let text = '';
    // W-205 round 4: the words after a count of one agree with it (format.ts agreeAfterCount), whatever slot prints them
    const ones: number[] = [];
    for (const p of flat) {
      text += p.t === 'lit' ? p.s : slotText(p, view, unit, text.trim() === '', ctx, trace);
      if (p.t === 'slot' && p.kind === 'count' && get(view, p.path) === 1) ones.push(text.length);
    }
    for (const at of ones.reverse()) text = text.slice(0, at) + agreeAfterCount(1, text.slice(at));
    text = text.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
    return { text: text.charAt(0).toUpperCase() + text.slice(1), trace };
  };
  let out = build();
  // context segments go first, the last one first, while the sentence states more than four numbers
  for (let i = nodes.length - 1; i >= 0 && countNumbers(out.text, ctx.names) > MAX_NUMBERS; i--) {
    if (nodes[i]!.t === 'seg' && keep[i] && nodes[i]!.t === 'seg' && (nodes[i] as Seg).flag === undefined) { keep[i] = false; out = build(); }
  }
  return out;
}
