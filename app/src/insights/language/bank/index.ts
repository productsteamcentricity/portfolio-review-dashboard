// The clause bank's registry entries. A new test's clauses: write its ClauseSet in its own file and add one line here;
// compose.ts finds it by test id. registerClauses refuses a set that could print a sentence with no client figure or name.

import { registerClauses } from '../clauses.ts';
import { A1_CLAUSES, A2_CLAUSES, A3_CLAUSES, H1_CLAUSES } from './same-job.ts';
import { A4_CLAUSES, A5_CLAUSES, A7_CLAUSES, H2_CLAUSES } from './lines.ts';
import { D1_CLAUSES, D2_CLAUSES, X1_CLAUSES } from './quality.ts';
import { B1_CLAUSES, B3_CLAUSES, B4_CLAUSES, B5_CLAUSES, C2_CLAUSES, F1_CLAUSES } from './concentration.ts';
import { C3_CLAUSES, D1P_CLAUSES, D4_CLAUSES, D5_CLAUSES, E1_CLAUSES, E2_CLAUSES, X3_CLAUSES } from './returns.ts';
import { COMPANY_CLAUSES, COST_CLAUSES, H2C_CLAUSES, SLEEVE_CLAUSES } from './merged.ts';

registerClauses(A1_CLAUSES);
registerClauses(A2_CLAUSES);
registerClauses(A3_CLAUSES);
registerClauses(H1_CLAUSES);
registerClauses(A4_CLAUSES);
registerClauses(A5_CLAUSES);
registerClauses(A7_CLAUSES);
registerClauses(H2_CLAUSES);
registerClauses(D1_CLAUSES);
registerClauses(D2_CLAUSES);
registerClauses(X1_CLAUSES);
// W-201: the part-2 tests, the positives and the merged findings
registerClauses(B1_CLAUSES);
registerClauses(B3_CLAUSES);
registerClauses(B4_CLAUSES);
registerClauses(B5_CLAUSES);
registerClauses(C2_CLAUSES);
registerClauses(F1_CLAUSES);
registerClauses(C3_CLAUSES);
registerClauses(D4_CLAUSES);
registerClauses(D5_CLAUSES);
registerClauses(D1P_CLAUSES);
registerClauses(E1_CLAUSES);
registerClauses(E2_CLAUSES); // W-205 (D243.3)
registerClauses(X3_CLAUSES);
registerClauses(H2C_CLAUSES);
registerClauses(COMPANY_CLAUSES);
registerClauses(SLEEVE_CLAUSES);
registerClauses(COST_CLAUSES);

export { READING_LABEL, TAG_LABEL, OWNER_LABELS } from './quality.ts';
