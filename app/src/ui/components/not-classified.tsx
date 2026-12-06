// The "Other, not classified" notice of section 2 (A17, plan M2.2; E-15, KI-051): shown only when the classifier names at
// least one holding "Other, not classified". Every sentence and figure is the view-model's (views/not-classified.ts on the
// engine's notClassifiedOf): no arithmetic here. Names from the base file are rendered as text only (Preact escapes them).

import type { Review } from '../../model/review.ts';
import type { ProductClassRule } from '../../engine/match/product-class.ts';
import { parseProductClassRules } from '../../engine/match/product-class.ts';
import { notClassifiedOf } from '../../engine/classify/review-classes.ts';
import { buildNotClassifiedVM, NC_TITLE, type NotClassifiedRowVM, type NotClassifiedVM } from '../../views/not-classified.ts';
import { readBlock } from '../../data/refdata.ts';
import { Group } from './group.tsx';

/** The page's product-class rules, parsed once; null when the page carries none (then no check is made). */
let pageRules: ProductClassRule[] | null | undefined;
function rulesOfPage(): ProductClassRule[] | null {
  if (pageRules === undefined) {
    const block = readBlock('PRODUCT_CLASS_RULES');
    pageRules = block === null ? null : parseProductClassRules(block);
  }
  return pageRules;
}

export const NC_NO_RULES = 'Holdings that could not be classified are not checked: this page carries no product-class rules.';

/** The view-model of a review, or null when nothing is unclassified. Built once per review and rule set (a render rebuilds nothing). */
const cache = new WeakMap<Review, { rules: readonly ProductClassRule[]; vm: NotClassifiedVM | null }>();
export function notClassifiedViewOf(review: Review, rules: readonly ProductClassRule[]): NotClassifiedVM | null {
  const hit = cache.get(review);
  if (hit && hit.rules === rules) return hit.vm;
  const vm = buildNotClassifiedVM(notClassifiedOf(review.holdings, rules, review.totals), review.displayUnit);
  cache.set(review, { rules, vm });
  return vm;
}

function NcTable({ id, vm, rows }: { id: string; vm: NotClassifiedVM; rows: NotClassifiedRowVM[] }) {
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-label="Holdings that could not be classified">
      <table class="data nc-table" id={id}>
        <caption class="sr-only">Holdings that could not be classified</caption>
        <thead>
          <tr><th scope="col">Name</th><th scope="col" class="num">{vm.valueHeader}</th><th scope="col" class="num">{vm.shareHeader}</th><th scope="col">Reason</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} data-key={r.key}>
              <td>{r.name}</td>
              <td class={r.negative ? 'num neg' : 'num'}>{r.valueText}</td>
              <td class={r.negative ? 'num neg' : 'num'}>{r.shareText}</td>
              <td>{r.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function NotClassifiedBody({ vm }: { vm: NotClassifiedVM }) {
  return (
    <>
      <p class="nc-headline" id="not-classified-headline">{vm.headline}</p>
      <p class="muted" id="not-classified-scope">{vm.scope}</p>
      {vm.rows.length > 0 ? <NcTable id="not-classified-table" vm={vm} rows={vm.rows} /> : null}
      {vm.moreRows.length > 0 ? (
        <details id="not-classified-more">
          <summary>{vm.moreLabel}</summary>
          <NcTable id="not-classified-more-table" vm={vm} rows={vm.moreRows} />
        </details>
      ) : null}
      {vm.foldNote !== null ? <p class="muted" id="not-classified-fold">{vm.foldNote}</p> : null}
      {vm.withoutValueLine !== null ? <p id="not-classified-no-value-line">{vm.withoutValueLine}</p> : null}
      {vm.withoutValue.length > 0 ? (
        <div id="not-classified-no-value">
          <p class="muted">{vm.withoutValueNote}</p>
          <ul class="nc-no-value">
            {vm.withoutValue.map((r) => <li key={r.key}>{r.name}: no market value. {r.reason}</li>)}
          </ul>
        </div>
      ) : null}
      <p id="not-classified-keeps">{vm.keeps}</p>
      {vm.roundingNote !== null ? <p class="muted" id="not-classified-rounding">{vm.roundingNote}</p> : null}
      <p class="muted" id="not-classified-default">{vm.defaultNote}</p>
    </>
  );
}

/** The notice: nothing when every holding is classified. `rules` is for tests; the page reads its own block. */
export function NotClassifiedNotice({ review, rules }: { review: Review; rules?: readonly ProductClassRule[] | null }) {
  const used = rules === undefined ? rulesOfPage() : rules;
  if (used === null) return <p class="muted" id="not-classified-none">{NC_NO_RULES}</p>;
  const vm = notClassifiedViewOf(review, used);
  if (vm === null) return null;
  return (
    <Group id="group-not-classified" title={NC_TITLE} note="Family scope">
      <NotClassifiedBody vm={vm} />
    </Group>
  );
}
