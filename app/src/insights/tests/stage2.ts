// W-208 (stage 2): the stage-2 CIO tests, in FRAMEWORK's table order. Registered here, apart from index.ts, so the runner can
// run them (run-all.ts runStage2Insights) while CIO_TESTS, the selection and pages 1 and 2 stay as they are: none of these
// is selected for a page yet. A test is added by one import.

import type { CioTest } from '../finding.ts';
import { CIO_D3 } from './cio-d3.ts';
import { CIO_D6 } from './cio-d6.ts';
import { CIO_H3 } from './cio-h3.ts';
import { CIO_I2 } from './cio-i2.ts';
import { CIO_X2 } from './cio-x2.ts';
import { CIO_X4 } from './cio-x4.ts';
import { CIO_F2 } from './cio-f2.ts';
import { CIO_F3 } from './cio-f3.ts';
import { CIO_G1 } from './cio-g1.ts';
import { CIO_G3 } from './cio-g3.ts';

export const STAGE2_TESTS: readonly CioTest[] = Object.freeze([CIO_D3, CIO_D6, CIO_F2, CIO_F3, CIO_G1, CIO_G3, CIO_H3, CIO_I2, CIO_X2, CIO_X4]);
