/* ============================================================================
   2026-12-22 — W-247 (CR-0020 follow-up, KI-544): the CIO pages on the current
   dashboard name the line the IPS Single Scheme row reads.

   Since CR-0024 the IPS tab's Single Scheme row reads the largest scheme in
   scope, its plans, options, folios and holders added (window.getIPSData
   returns that line as snSchemeOf, 2026-12-21-cr0024-ips-single-scheme.js).
   The CIO pages' glue (2026-12-21-cr0020-cio-pages.js) hands the insight
   engine the IPS table; this script adds that line to what it hands over, so
   the engine's legacy adapter names the row after the line it reads (with
   the holdings it adds), as the new dashboard does from app/src/engine/ips.ts.
   With no line (a page whose getIPSData gives none) it hands null and the
   row carries no name; nothing is guessed.

   Where: UI script, the CIO pages' run (cioRun's E.insights.run call). One
   anchor, exactly once; a second run writes nothing.

     node tools/patches/2026-12-22-w247-cio-scheme-line.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

const RUN_OLD = 'ips:I?{profileIdx:pi, profs:I.profs, rows:I.rows, actuals:I.actuals}:null,';
const RUN_NEW = 'ips:I?{profileIdx:pi, profs:I.profs, rows:I.rows, actuals:I.actuals, schemeLine:I.snSchemeOf||null}:null,   /* W-247: the Single Scheme row\'s line */';

applyPatch('W-247 (KI-544): the CIO pages are handed the line the IPS Single Scheme row reads', [
  { label: 'CIO run: the IPS table with its Single Scheme line', from: RUN_OLD, to: RUN_NEW },
]);
