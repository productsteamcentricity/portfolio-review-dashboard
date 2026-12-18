// The words of a slide (D-029): model/prose.ts on a text made safe for the slide's XML. Used where a slide prints sentences written
// for the screen (the With Rebalancing and Taxation slides).

import { appProse, proseCopyWith } from '../../model/prose.ts';
import { xmlSafe } from './postprocess.ts';

/** A sentence for a slide: the app's words, with nothing XML refuses. */
export const slideProse = (s: string): string => appProse(xmlSafe(s));

/** A copy of a slide's input whose strings are slideProse; keys, numbers and functions stay as they are. */
export const proseCopy = <T>(x: T): T => proseCopyWith(x, slideProse);
