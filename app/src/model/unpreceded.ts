// A match that must not follow a given character, without a lookbehind assertion (W-221, review V-203 item 5). A
// lookbehind ("(?<!x)", "(?<=x)") is a regular-expression feature of ES2018: a browser without it cannot even build the
// expression, and the current dashboard's engine block, which carries the shared insight engine, must load on the browsers
// its own code supports. These helpers give the same result as the lookbehind they replace: the search is tried at every
// position, a match whose start the test refuses is skipped and the search goes on from the next position, as the engine
// does with a lookbehind that fails; an accepted match is replaced (or returned) as it is.

/** The matches of a global expression, each start the `refuse` test accepts, in order, never overlapping. */
function* accepted(text: string, re: RegExp, refuse: (text: string, at: number, m: RegExpExecArray) => boolean): Generator<RegExpExecArray> {
  if (!re.global) throw new Error('unpreceded: the expression must be global');
  re.lastIndex = 0;
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    const at = m.index;
    if (refuse(text, at, m)) { re.lastIndex = at + 1; continue; }
    if (m[0].length === 0) re.lastIndex = at + 1;
    yield m;
  }
  re.lastIndex = 0;
}

/** True when the character before `at` matches `before` (one UTF-16 unit, as an expression without the u flag reads it). */
export const precededBy = (before: RegExp) => (text: string, at: number): boolean => at > 0 && before.test(text.charAt(at - 1));

/** text.replace(re, rep) where a match the test refuses is no match. */
export function replaceUnpreceded(text: string, re: RegExp, refuse: (text: string, at: number, m: RegExpExecArray) => boolean, rep: string | ((m: string) => string)): string {
  let out = '';
  let last = 0;
  for (const m of accepted(text, re, refuse)) {
    out += text.slice(last, m.index) + (typeof rep === 'string' ? rep : rep(m[0]));
    last = m.index + m[0].length;
  }
  return out + text.slice(last);
}

/** The first match the test does not refuse, or null (re.exec with the lookbehind). */
export function execUnpreceded(text: string, re: RegExp, refuse: (text: string, at: number, m: RegExpExecArray) => boolean): RegExpExecArray | null {
  for (const m of accepted(text, re, refuse)) return m;
  return null;
}

/** text.split(/(?<=[.!?])\s+/): the text split at each run of white space that follows one of the given characters. */
export function splitAfter(text: string, ends: string): string[] {
  const out: string[] = [];
  let last = 0;
  const re = /\s+/g;
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    // the run must start right after an end character; a run that does not is no split (the lookbehind fails at its start,
    // and at every later position inside it the character before is white space)
    if (m.index > 0 && ends.includes(text.charAt(m.index - 1))) { out.push(text.slice(last, m.index)); last = m.index + m[0].length; }
  }
  out.push(text.slice(last));
  return out;
}
