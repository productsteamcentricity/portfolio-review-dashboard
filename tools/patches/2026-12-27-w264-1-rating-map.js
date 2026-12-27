/* ============================================================================
   2026-12-27 - W-264 (CR-0040, item 1): the rating groups of the debt
   look-through follow the house rating map.

   A rating label takes the group the map gives it (data/owner/rating-map.json;
   RATING_GROUPS below is that map's group of every label, held equal to the
   file by tests/parity/debt-issuers.parity.test.ts). A label that is no credit
   rating (derivatives, ADR/GDR, rights, fund units, gold, silver) stands in
   the map's group "Others", outside the credit ratings, in the rating table
   and in the IPS rows. The group is printed as "Non-credit items",
   as on the new dashboard. A label the map does not carry has a line of its own and is never
   placed by its letters. An agency's name before a grade and an outlook after
   it are read past, as on the new dashboard (engine/lookthrough/ratings.ts).

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-27-w264-1-rating-map.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0040 (item 1): the rating groups by the house rating map", [
  { label: "engine: ratingGroup reads the house rating map",
    from: [
      "  function ratingGroup(k){",
      "    var u=String(k||\"\").toUpperCase().trim();",
      "    if(!u) return \"Others\";",
      "    if(u.indexOf(\"CASH\")>=0||u.indexOf(\"TREPS\")>=0||u.indexOf(\"REPO\")>=0||u.indexOf(\"NET CURRENT\")>=0||u.indexOf(\"NET RECEIV\")>=0||u.indexOf(\"CBLO\")>=0) return \"Cash & Equivalents\";",
      "    if(u.indexOf(\"UNRATED\")>=0||u===\"NR\"||u.indexOf(\"NOT RATED\")>=0) return \"UNRATED\";",
      "    if(u.indexOf(\"MUTUAL FUND\")>=0||u.indexOf(\"MF UNIT\")>=0||u.indexOf(\"FUND UNIT\")>=0||u.indexOf(\"REIT\")>=0||u.indexOf(\"INVIT\")>=0||u.indexOf(\"PREFERENCE\")>=0||u.indexOf(\"DEPOSIT\")>=0||u.indexOf(\"EQUITY\")>=0||u.indexOf(\"OTHER\")>=0) return \"Others\";",
      "    if(u===\"SOV\"||u.indexOf(\"SOVEREIGN\")>=0||u.indexOf(\"G-SEC\")>=0||u.indexOf(\"GSEC\")>=0||u.indexOf(\"GOVERNMENT\")>=0||u.indexOf(\"GOI\")>=0||u.indexOf(\"TREASURY\")>=0||u.indexOf(\"T-BILL\")>=0||u.indexOf(\"SDL\")>=0) return \"SOV\";",
      "    if(u.indexOf(\"AAA\")===0||u.indexOf(\"A1+\")===0) return \"AAA/A1+\";",
      "    if(u.indexOf(\"AA+\")===0) return \"AA+\";",
      "    if(u.charAt(0)===\"A\"||u.indexOf(\"BBB\")===0||u.indexOf(\"BB\")===0||u.charAt(0)===\"B\"||u.charAt(0)===\"C\"||u.charAt(0)===\"D\") return \"AA & Below\";",
      "    return \"Others\";",
      "  }",
    ].join('\n'),
    to: [
      "  /* CR-0040 (item 1): the group the house rating map (data/owner/rating-map.json) gives each rating label; every grade also stands",
      "     with each suffix. A label that is not here has its own line, never a place by its letters. */",
      "  var RATING_GROUPS={",
      "    grades:{\"AAA/A1+\":[\"AAA\",\"A1+\"],\"AA+\":[\"AA+\"],\"AA & Below\":[\"AA\",\"AA-\",\"A+\",\"A\",\"A-\",\"BBB+\",\"BBB\",\"BBB-\",\"BB+\",\"BB\",\"BB-\",\"B+\",\"B\",\"B-\",\"C\",\"A1\",\"A2+\",\"A2\",\"A3+\",\"A3\",\"A4+\",\"A4\",\"D\"]},",
      "    labels:{\"SOV\":[\"SOV\"],\"Cash & Equivalents\":[\"Cash & Equivalent\"],\"UNRATED\":[\"UNRATED\"],\"Non-credit items\":[\"Derivatives\",\"Mutual Fund Units\",\"REITs & InvITs\",\"Deposits\",\"Equity\",\"ADR/GDR\",\"Rights\",\"Gold\",\"Silver\"]},",
      "    suffixes:[\"(CE)\",\"(SO)\",\"(IND)\"] };",
      "  function ratingKey(s){ return String(s==null?\"\":s).replace(/\\s+/g,\" \").trim().replace(/ \\(/g,\"(\").toUpperCase(); }",
      "  var RATING_GROUP_OF=(function(){ var o={};",
      "    Object.keys(RATING_GROUPS.grades).forEach(function(g){ RATING_GROUPS.grades[g].forEach(function(l){ o[ratingKey(l)]=g; RATING_GROUPS.suffixes.forEach(function(s){ o[ratingKey(l+s)]=g; }); }); });",
      "    Object.keys(RATING_GROUPS.labels).forEach(function(g){ RATING_GROUPS.labels[g].forEach(function(l){ o[ratingKey(l)]=g; }); });",
      "    return o; })();",
      "  var RATING_AGENCY=/^\\[?(?:CRISIL|ICRA|CARE(?:\\s*EDGE)?|INDIA\\s*RATINGS|IND|BRICKWORK|BWR|ACUITE|SMERA|FITCH|S&P|MOODY'?S)\\]?\\s*[-:]?\\s*/i, RATING_OUTLOOK=/\\s*\\/\\s*(?:STABLE|POSITIVE|NEGATIVE|DEVELOPING)$/i;",
      "  function ratingGroup(k){",
      "    function at(x){ x=ratingKey(x); return Object.prototype.hasOwnProperty.call(RATING_GROUP_OF,x)?RATING_GROUP_OF[x]:null; }",
      "    return at(k)||at(String(k==null?\"\":k).trim().replace(RATING_AGENCY,\"\").replace(RATING_OUTLOOK,\"\"))||\"Rating label not in the map\";",
      "  }",
    ].join('\n') },
  { label: "engine: the rank of a label the map does not carry",
    from: "  function rgrank(g){ var o={\"SOV\":0,\"AAA/A1+\":1,\"AA+\":2,\"AA & Below\":3,\"Others\":4,\"UNRATED\":5,\"Cash & Equivalents\":6}; return (g in o)?o[g]:9; }",
    to: "  function rgrank(g){ var o={\"SOV\":0,\"AAA/A1+\":1,\"AA+\":2,\"AA & Below\":3,\"Non-credit items\":4,\"UNRATED\":5,\"Cash & Equivalents\":6,\"Rating label not in the map\":7}; return (g in o)?o[g]:9; }" },
]);
