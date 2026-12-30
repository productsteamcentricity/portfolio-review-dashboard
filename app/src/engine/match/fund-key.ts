// CR-0072: what tells one fund from another where a table brings a fund's folios together (Portfolio Holdings, Contributors and Laggards): the
// scheme's name without its plan and option, so a Regular and a Direct folio of one scheme are one fund. Pure: no globals.

import { fundName } from '../../insights/language/format.ts';

/** A fund's name without plan and option, as a table prints it. */
export const fundLabelOf = (name: string): string => fundName(name.replace(/\s+/g, ' ').trim());
/** The key of a fund, from a name as a file gives it. Not named fundKeyOf: the insight engine has a local of that name, and the bundler would rename
 * it, so the current page's bundle would no longer be the committed one. */
export const fundNameKey = (name: string): string => fundLabelOf(name).toLowerCase();
