// The words of the app (D-029): the live page's sentences carry long dashes, which no sentence of the new build prints: not on the
// screen, not in the workbook, not (through exports/pptx/prose.ts) on a slide. The missing-value marker, a dash alone in its cell,
// stays. Replacements are functions, so a name with a "$" is printed as it is.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A sentence of the app: " — " and " – " read as a comma, "2–10" as "2 to 10", "2026-01-31" as "31 Jan 2026". */
export function appProse(s: string): string {
  return s
    .replace(/(\d%?)–(\d)/g, (_m, a: string, b: string) => `${a} to ${b}`)
    .replace(/(?<=\S) +[—–] +(?=\S)/g, () => ', ')
    .replace(/\b(\d{4})-(0[1-9]|1[0-2])-([0-2]\d|3[01])\b/g, (_m, y: string, m: string, d: string) => `${Number(d)} ${MONTHS[Number(m) - 1]!} ${y}`)
    .replace(/ \(as per Base File\)/g, () => '');
}

/** The fields that hold a fund's or a client's name: a long dash in a name is a hyphen, not the comma of a sentence. */
const NAMES: ReadonlySet<string> = new Set(['name', 'client', 'instrumentName', 'fund']);

/** A copy of a view-model whose strings went through `word`; keys, ids, numbers and functions stay as they are. */
export function proseCopyWith<T>(x: T, word: (s: string) => string): T {
  const copy = (v: unknown, key: string): unknown => {
    if (typeof v === 'string') return key === 'key' || key === 'id' ? v : NAMES.has(key) ? word(v.replace(/[—–]/g, () => '-')) : word(v);
    if (Array.isArray(v)) return v.map((y) => copy(y, ''));
    if (v && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null)) return Object.fromEntries(Object.entries(v).map(([k, y]) => [k, copy(y, k)]));
    return v;
  };
  return copy(x, '') as T;
}
