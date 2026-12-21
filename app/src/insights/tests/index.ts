// The CIO tests of part 1, in FRAMEWORK's table order. A test is added here by one import; the runner and select.ts are
// never edited for a test.

import type { CioTest } from '../finding.ts';
import { CIO_A1 } from './cio-a1.ts';
import { CIO_A2 } from './cio-a2.ts';
import { CIO_A3 } from './cio-a3.ts';
import { CIO_A4 } from './cio-a4.ts';
import { CIO_A5 } from './cio-a5.ts';
import { CIO_A7 } from './cio-a7.ts';
import { CIO_D1 } from './cio-d1.ts';
import { CIO_D2 } from './cio-d2.ts';
import { CIO_H1 } from './cio-h1.ts';
import { CIO_H2 } from './cio-h2.ts';
import { CIO_X1 } from './cio-x1.ts';
// W-199 (part 2)
import { CIO_B1 } from './cio-b1.ts';
import { CIO_B3 } from './cio-b3.ts';
import { CIO_B4 } from './cio-b4.ts';
import { CIO_B5 } from './cio-b5.ts';
import { CIO_C2 } from './cio-c2.ts';
import { CIO_C3 } from './cio-c3.ts';
import { CIO_D1P } from './cio-d1p.ts';
import { CIO_D4 } from './cio-d4.ts';
import { CIO_D5 } from './cio-d5.ts';
import { CIO_E1 } from './cio-e1.ts';
import { CIO_F1 } from './cio-f1.ts';
import { CIO_H2C } from './cio-h2c.ts';
import { CIO_X3 } from './cio-x3.ts';
import { CIO_E2 } from './cio-e2.ts'; // W-205 (D243.3)
/** The part-2 tests. */
export const PART2_TESTS: readonly CioTest[] = Object.freeze([CIO_B1, CIO_B3, CIO_B4, CIO_B5, CIO_C2, CIO_C3, CIO_D1P, CIO_D4, CIO_D5, CIO_E1, CIO_E2, CIO_F1, CIO_H2C, CIO_X3]);

/** Part 1's tests, in its order. */
export const PART1_TESTS: readonly CioTest[] = Object.freeze([
  CIO_A1, CIO_A2, CIO_A3, CIO_A4, CIO_A5, CIO_A7, CIO_D1, CIO_D2, CIO_H1, CIO_H2, CIO_X1,
]);
/** Every CIO test of parts 1 and 2: the one list the engine's entry (index.ts runInsights) runs (W-201). */
export const CIO_TESTS: readonly CioTest[] = Object.freeze([...PART1_TESTS, ...PART2_TESTS]);
/** The same list under part 2's name (kept for its callers). */
export const ALL_CIO_TESTS: readonly CioTest[] = CIO_TESTS;
