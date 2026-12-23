/* ============================================================================
   2026-12-21 — W-228 (CR-0027): the IPS Profile Compliance allocation rows are
   measured on market value, the hybrid schemes' sleeves included (the owner's
   decision OD-13 of 19 Oct 2026, KI-066), as on the new dashboard
   (app/src/engine/ips.ts ipsActuals).

   The rule (UI script, window.getIPSData):
     - Equity is the Equity class's market value plus each Hybrid holding's
       equity sleeve; Debt is the Debt class's market value plus each Hybrid
       holding's debt sleeve. A sleeve is the share of the holding the
       look-through read for it (the engine's analytics pass: what the holding
       added to the equity or the debt exposure), so a Hybrid holding is
       measured at its own split;
     - a Hybrid holding with no split on file adds no sleeve; its market value
       is the hybrid remainder, which REITs/InvITs and Commodities share in
       proportion to their own market values when the book holds more than
       Equity and Debt (the new dashboard's rule, unchanged here);
     - Listed Equity, Unlisted Equity, International Equity and the cash row
       divide by that Equity (and Debt) measure; Listed Equity counts the
       Hybrid equity sleeves as listed;
     - with no unlisted holding the three unlisted rows (Unlisted Equity,
       Direct Unlisted investment, Unlisted investment through funds) show a
       dash and no status.
   Every other row reads as before.

   Where:
     - engine block, computeReview, the analytics pass: noteFund also adds each
       holding's exposure to an array by the holding's position in the rows
       (equityAnalytics.sleeveCr, debtAnalytics.sleeveCr, crore); ENGINE's
       surface is unchanged;
     - UI script, getIPSData: the equity and debt measure, the hybrid
       remainder, and the three unlisted rows.
   The IPS tab and the IPS slide (exporters script) read getIPSData's actuals,
   so both print the rows of this rule; nothing else prints them.

   Anchors are narrow, each exactly once, so the script stacks with CR-0024.
   Pinned by tools/regression/CR-0027-ips-market-value.js.

     node tools/patches/2026-12-21-cr0027-ips-market-value.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

const FUNDS_OLD = '    var eqFunds=[], dbFunds=[];\n';
const FUNDS_NEW = '    var eqFunds=[], dbFunds=[];\n' +
  '    var eqSleeve=[], dbSleeve=[];   /* CR-0027: each holding\'s exposure, by its position in rows (crore) */\n';

const NOTE_OLD = '      if(list===eqFunds) h.__fedEq=true; else h.__fedDb=true;\n';
const NOTE_NEW = '      if(list===eqFunds) h.__fedEq=true; else h.__fedDb=true;\n' +
  '      var _sx=rows.indexOf(h), _sa=list===eqFunds?eqSleeve:dbSleeve; if(_sx>=0) _sa[_sx]=(_sa[_sx]||0)+exp;   /* CR-0027 */\n';

const EQX_OLD = '      exposureCr: eq_exp,\n';
const EQX_NEW = '      exposureCr: eq_exp,\n      sleeveCr: eqSleeve,   /* CR-0027: by holding, as in rows */\n';
const DBX_OLD = '      exposureCr: db_exp,\n';
const DBX_NEW = '      exposureCr: db_exp,\n      sleeveCr: dbSleeve,   /* CR-0027: by holding, as in rows */\n';

const MEASURE_OLD =
  '    /* effective equity/debt = analytics exposure (includes hybrid sleeves) */\n' +
  '    var eqExp=(model.equityAnalytics&&model.equityAnalytics.hasData)?model.equityAnalytics.exposureCr:eqCMV;\n' +
  '    var debtExp=(model.debtAnalytics&&model.debtAnalytics.hasData)?model.debtAnalytics.exposureCr:debtCMV;\n' +
  '\n' +
  '    /* for commodity/reits, redistribute any remaining hybrid proportionally */\n' +
  '    var hybridAccounted = (eqExp-eqCMV)+(debtExp-debtCMV);\n' +
  '    var hybridRem = Math.max(0, hybridCMV - hybridAccounted);\n';
const MEASURE_NEW = String.raw`    /* CR-0027 (OD-13): measured on market value. Equity (Debt) is the class's market value plus each Hybrid holding's
       equity (debt) sleeve: what the holding added to the look-through's equity (debt) exposure (equityAnalytics.sleeveCr,
       debtAnalytics.sleeveCr, by holding). A Hybrid holding with no split on file adds no sleeve; its market value is the
       hybrid remainder below. The new dashboard's engine/ips.ts ipsActuals. */
    var hyEq=0, hyDebt=0;
    var _eqSl=(model.equityAnalytics&&model.equityAnalytics.sleeveCr)||[], _dbSl=(model.debtAnalytics&&model.debtAnalytics.sleeveCr)||[];
    (model.holdings||[]).forEach(function(h,i){
      var L=String(E.assetLabel?E.assetLabel(h.asset||'Equity'):(h.asset||'Equity')).toLowerCase();
      if((/equity/i.test(L)&&!/reit|invit/i.test(L))||/^debt/i.test(L)||!/hybrid/i.test(L)) return;   /* the Hybrid class, as the rows above */
      hyEq+=_eqSl[i]||0; hyDebt+=_dbSl[i]||0;
    });
    var eqExp=eqCMV+hyEq;
    var debtExp=debtCMV+hyDebt;

    /* the hybrid remainder (a Hybrid holding with no split on file): REITs and commodities share it */
    var hybridRem = Math.max(0, hybridCMV - hyEq - hyDebt);
`;

const UNL_OLD =
  '    var unlistedOfEq= eqExp>0 ? unlistedCMV/eqExp : null;\n' +
  '    var dirUnlisted = (model.holdings&&model.holdings.length) ? (unlistedCMV>0 ? dirUnlistedCMV/unlistedCMV : 0) : null;\n' +
  '    var fundUnlisted= (model.holdings&&model.holdings.length) ? (unlistedCMV>0 ? fundUnlistedCMV/unlistedCMV : 0) : null;\n';
const UNL_NEW =
  '    /* CR-0027 (OD-13): with no unlisted holding the three unlisted rows show a dash, not a breach */\n' +
  '    var unlistedOfEq= (unlistedCMV>0&&eqExp>0) ? unlistedCMV/eqExp : null;\n' +
  '    var dirUnlisted = unlistedCMV>0 ? dirUnlistedCMV/unlistedCMV : null;\n' +
  '    var fundUnlisted= unlistedCMV>0 ? fundUnlistedCMV/unlistedCMV : null;\n';

applyPatch('CR-0027 IPS allocation rows on market value, the hybrid sleeves included', [
  { label: 'engine: the sleeve arrays', from: FUNDS_OLD, to: FUNDS_NEW },
  { label: 'engine: noteFund adds each holding\'s exposure', from: NOTE_OLD, to: NOTE_NEW },
  { label: 'engine: equityAnalytics.sleeveCr', from: EQX_OLD, to: EQX_NEW },
  { label: 'engine: debtAnalytics.sleeveCr', from: DBX_OLD, to: DBX_NEW },
  { label: 'getIPSData: equity and debt on market value with the hybrid sleeves', from: MEASURE_OLD, to: MEASURE_NEW },
  { label: 'getIPSData: the unlisted rows with no unlisted holding', from: UNL_OLD, to: UNL_NEW },
]);
