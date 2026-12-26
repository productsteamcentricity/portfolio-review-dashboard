/* ============================================================================
   2026-12-26 - W-260 (CR-0036 round 2, item 8): the AI Analyst's return test.

   - The gap between XIRR and benchmark is judged at the two decimals it
     is printed with: 1.00 is not above 1.
   - A position of several folios with different XIRRs and no transactions
     has no combined XIRR. It keeps its return evidence when every folio
     passes the same test against its own benchmark; else it has none.
   - The highest overlap's label says that hybrid funds are counted.
   The new dashboard: app/src/engine/ai-analyst/plan.ts, the same rule.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-95-analyst-return-test.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0036: the AI Analyst's return test", [
  { label: "engine block: h.xirrFrac=_rx.v; h.bmxirrFrac=_rb.v; if(_rx.gap) h.contribRate=_rx.rate; if(_rx",
    from: [
      "      h.xirrFrac=_rx.v; h.bmxirrFrac=_rb.v; if(_rx.gap) h.contribRate=_rx.rate; if(_rx.gap||_rb.gap) h.folioGap=true;",
    ].join('\n'),
    to: [
      "      h.xirrFrac=_rx.v; h.bmxirrFrac=_rb.v; if(_rx.gap) h.contribRate=_rx.rate; if(_rx.gap||_rb.gap){ h.folioGap=true; h.folioRates=M.map(function(x){ return {x:x.x,b:x.b}; }); }   /* each folio's own figures, for the AI Analyst's test of every folio (aiaSigPerf); never averaged */",
    ].join('\n') },
  { label: "engine block: g.rates = (g.rates || []).concat(h.xirrFrac != null && h.bmxirrFrac != null ? [{",
    from: [
      "      g._x.push(h.xirrFrac); g._b.push(h.bmxirrFrac);",
    ].join('\n'),
    to: [
      "      g._x.push(h.xirrFrac); g._b.push(h.bmxirrFrac);",
      "      g.rates = (g.rates || []).concat(h.xirrFrac != null && h.bmxirrFrac != null ? [{x:h.xirrFrac, b:h.bmxirrFrac}] : h.folioRates || [{x:null, b:null}]);",
    ].join('\n') },
  { label: "engine block: function aiaGapVote(g){ return g < -2 ? 0 : (g > 1 ? 100 : 50); }",
    from: [
      "     against category peers supplements it.",
      "     ======================================================================= */",
    ].join('\n'),
    to: [
      "     against category peers supplements it.",
      "     ======================================================================= */",
      "  function aiaGapVote(g){ return g < -2 ? 0 : (g > 1 ? 100 : 50); }",
      "  function aiaFolioText(gaps, v0){",
      "    function s(g){ return (g >= 0 ? \"+\" : \"\") + g.toFixed(2); }",
      "    var lo = gaps[0], hi = gaps[gaps.length - 1];",
      "    return \"Each of its \" + gaps.length + \" folios has its own XIRR, every one \" + (v0 === 100 ? \"more than 1pp above\" : v0 === 0 ? \"more than 2pp below\" : \"between 2pp below and 1pp above\") +",
      "      \" its own benchmark (\" + (lo === hi ? \"a gap of \" + s(lo) + \"pp\" : \"gaps of \" + s(lo) + \"pp to \" + s(hi) + \"pp\") + \")\";",
      "  }",
    ].join('\n') },
  { label: "engine block: votes.push(aiaGapVote(ev.gap)); /* CR-0036: on the gap as printed, two decimals:",
    from: [
      "      votes.push(gap < -2 ? 0 : (gap > 1 ? 100 : 50));",
    ].join('\n'),
    to: [
      "      votes.push(aiaGapVote(ev.gap));   /* CR-0036: on the gap as printed, two decimals: exactly 1.00 is not above 1 */",
    ].join('\n') },
  { label: "engine block: /* CR-0036: folios with no one XIRR and no transactions to pool: evidence only w",
    from: [
      "        ev.bmxirr.toFixed(2) + \"% \u2014 a gap of \" + (gap >= 0 ? \"+\" : \"\") + ev.gap.toFixed(2) + \"pp\");",
      "    }",
    ].join('\n'),
    to: [
      "        ev.bmxirr.toFixed(2) + \"% \u2014 a gap of \" + (gap >= 0 ? \"+\" : \"\") + ev.gap.toFixed(2) + \"pp\");",
      "    }",
      "    /* CR-0036: folios with no one XIRR and no transactions to pool: evidence only when every folio passes the same test against its",
      "       own benchmark; mixed, or a folio without its figures: none */",
      "    else if (h.rates && h.rates.length > 1 && h.rates.every(function(r){ return aiaNum(r.x) != null && aiaNum(r.b) != null; })){",
      "      var gaps = h.rates.map(function(r){ return aiaR2((r.x - r.b) * 100); }).sort(function(p, q){ return p - q; }), v0 = aiaGapVote(gaps[0]);",
      "      if (gaps.every(function(g){ return aiaGapVote(g) === v0; })){",
      "        ev.folios = gaps.length; ev.gapLow = gaps[0]; ev.gapHigh = gaps[gaps.length - 1];",
      "        votes.push(v0);",
      "        bits.push(aiaFolioText(gaps, v0));",
      "      }",
      "    }",
    ].join('\n') },
  { label: "exporters: dirRow(\"Highest overlap between two holdings, including hybrid funds\", sm.overla",
    from: [
      "      dirRow(\"Highest overlap between two holdings\", sm.overlapBefore, sm.overlapAfter, \"%\", true);",
    ].join('\n'),
    to: [
      "      dirRow(\"Highest overlap between two holdings, including hybrid funds\", sm.overlapBefore, sm.overlapAfter, \"%\", true);",
    ].join('\n') },
  { label: "page script: var e1 = mark('highest overlap, including hybrid funds:', sm.overlapBefore, sm.o",
    from: [
      "    var e1 = mark('highest overlap', sm.overlapBefore, sm.overlapAfter, true, '%'); if (e1) eff.push(e1);",
    ].join('\n'),
    to: [
      "    var e1 = mark('highest overlap, including hybrid funds:', sm.overlapBefore, sm.overlapAfter, true, '%'); if (e1) eff.push(e1);",
    ].join('\n') },
]);
