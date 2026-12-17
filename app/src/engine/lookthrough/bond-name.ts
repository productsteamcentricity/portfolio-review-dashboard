// The one name by which an instrument of the direct-bonds file and a bond held directly are the same (W-188; review V-187
// finding 1): the words of the normalised name (match/normalize.ts) AND every number of the name in order, decimals kept, so the 8.8% and the
// 8% bond of one issuer and year stay two bonds. "8.80%" is 8.8 and "08" is 8; nothing is matched loosely.

import { nameKey } from '../match/normalize.ts';

export function bondKey(name: unknown): string {
  const all = nameKey(name);
  if (all === '') return '';
  const words = all.split(' ').filter((t) => !/^\d+$/.test(t)).join(' ');
  const numbers = (String(name ?? '').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  return `${words}|${numbers.join(' ')}`;
}
