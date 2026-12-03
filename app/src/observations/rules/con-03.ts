// CON-03 Single product structure or several books in one asset class (rule bank
// docs/new-build/observation-rule-bank.md:386-389):
//   line 387 "Trigger: one product at least `single_product_pct`, or one asset class split across
//            `multi_book_min_products` or more product types each at least `multi_book_min_pct`."
//   line 388 "Texts: "The portfolio is built entirely through {product}, {n_schemes} schemes in one product structure:
//            every return driver and every risk runs through one product type." / "The {asset_class} allocation is not
//            one book but {n_books}: {book_list}.""
//   line 389 "O pointer (the legacy card and SWOT opportunity when one product is at least `single_product_pct`): "Other
//            product structures, such as PMS or AIF strategies, could broaden the styles the portfolio holds." Product
//            names only through HV-02, from the product bank's approved list with dated figures; never in RO."
// Driver risk, SWOT W then O (§6.10, line 585); O only for the single-product case (line 389).
// UNREGISTERED (rules/unregistered.ts): no engine gives these inputs yet. Typed inputs (new metric paths, contract
// requests): `alloc.product` = per product structure of the scope {key, label, pct (of the scope's value), schemes (the
// number of schemes)}; `alloc.assetBooks` = per asset class {key, label, products: [{key, label, pct}]}, each product's
// pct of the scope's value (the bank does not say whether "at least 5%" is of the portfolio or of the asset class:
// default awaiting the owner, of the portfolio). §2 names `alloc.product[k].pct` only.
// Figures read, never computed: {n_books} is the number of product lines the sentence lists (those at or above the bar).
// Wording: default awaiting the owner for {book_list}: "{label} at {pct}", joined "A, B and C".
// Default awaiting the owner: severity 'attention'; affected share = the product's share, or the listed books' together.
// Advice-like bank text kept word for word (owner question): the O pointer "could broaden".

import { defineRule } from '../framework.ts';
import { fillTemplate } from '../compose.ts';
import { fmtPct, isCount, isFiniteNum, isObj, isText, nameList } from './shared.ts';

type Line = { key: string; label: string; pct: number };
type ProductRow = Line & { schemes: number };
type AssetBooks = { key: string; label: string; products: readonly Line[] };

const isLine = (v: unknown): v is Line => isObj(v) && isText(v.key) && isText(v.label) && isFiniteNum(v.pct);
const isProducts = (v: unknown): v is readonly ProductRow[] => Array.isArray(v) && v.every((x) => isLine(x) && isCount((x as Record<string, unknown>).schemes));
const isAssetBooks = (v: unknown): v is readonly AssetBooks[] =>
  Array.isArray(v) && v.every((x) => isObj(x) && isText(x.key) && isText(x.label) && Array.isArray(x.products) && x.products.every(isLine));

const PRODUCT_TEXT = 'The portfolio is built entirely through {product}, {n_schemes} schemes in one product structure: every return driver and every risk runs through one product type.';
const BOOKS_TEXT = 'The {asset_class} allocation is not one book but {n_books}: {book_list}.';
/** wording: default awaiting the owner. */
const BOOK_ITEM = '{label} at {pct}';

const filled = (tpl: string, fills: Record<string, string>): string => {
  const r = fillTemplate(tpl, fills);
  if ('unfilled' in r) throw new Error(`CON-03: placeholder {${r.unfilled}} has no fill`);
  return r.text;
};

export const CON_03 = defineRule({
  id: 'CON-03',
  version: 1,
  family: 'concentration',
  modes: ['RO', 'RB'],
  section: 'concentration',
  driver: 'risk',
  swot: ['W', 'O'],
  legacy: ['L-C5', 'L-W1', 'L-O2'],
  inputs: {
    products: { path: 'alloc.product', is: isProducts },
    books: { path: 'alloc.assetBooks', is: isAssetBooks },
  },
  thresholds: ['single_product_pct', 'multi_book_min_products', 'multi_book_min_pct'],
  templates: { RO: { diagnosis: '{sentence}', evidence: '', implication: '' } },
  pointerTemplates: {
    O: 'Other product structures, such as PMS or AIF strategies, could broaden the styles the portfolio holds.',
  },
  evaluate(ctx) {
    const { single_product_pct: singleBar, multi_book_min_products: minProducts, multi_book_min_pct: minPct } = ctx.t;
    const out = [];
    const byShare = <T extends Line>(xs: readonly T[]): T[] => [...xs].sort((a, b) => b.pct - a.pct || (a.key < b.key ? -1 : 1));
    const top = byShare(ctx.values.products)[0];
    if (top !== undefined && top.pct >= singleBar) {
      out.push({
        severity: 'attention' as const,
        subject: `product:${top.key}`,
        affectedShare: Math.min(1, Math.max(0, top.pct / 100)),
        swot: ['W', 'O'] as const,
        evidence: [
          ctx.evidence('products', { metric: `alloc.product[${top.key}].pct`, value: top.pct, unit: 'pct' }),
          ctx.evidence('products', { metric: `alloc.product[${top.key}].schemes`, value: top.schemes, unit: 'count' }),
        ],
        fills: { sentence: filled(PRODUCT_TEXT, { product: top.label, n_schemes: String(top.schemes) }) },
      });
    }
    for (const a of ctx.values.books) {
      const listed = byShare(a.products.filter((p) => p.pct >= minPct));
      if (listed.length < minProducts) continue;
      out.push({
        severity: 'attention' as const,
        subject: `asset:${a.key}`,
        affectedShare: Math.min(1, Math.max(0, listed.reduce((s, p) => s + p.pct, 0) / 100)),
        swot: ['W'] as const,
        evidence: listed.map((p) => ctx.evidence('books', { metric: `alloc.assetBooks[${a.key}].products[${p.key}].pct`, value: p.pct, unit: 'pct' })),
        fills: {
          sentence: filled(BOOKS_TEXT, {
            asset_class: a.label, n_books: String(listed.length),
            book_list: nameList(listed.map((p) => filled(BOOK_ITEM, { label: p.label, pct: fmtPct(p.pct) }))),
          }),
        },
      });
    }
    return out;
  },
});
