// covers: W-115a1
// W-115a1: the permanent scan for engine text on the client deck, families F11 to F18 and the two family-a variants (the
// inventory of drafter T-22/T-23 and ticket check 19's F18). The Moderator's decisions D102, D103, D106, D109, D112 and D119
// under the owner's delegation of 10 Dec 2026 (he can overturn each).
import { scanFamilies } from '../helpers/w115a-scan-run.ts';

scanFamilies((_f, i) => i >= 10);
