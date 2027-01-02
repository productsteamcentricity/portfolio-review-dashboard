// Section 3, Portfolio observations (A28, M5; parity rows U-22, U-59, U-61, E-121). The scope picker of section 4 (the same
// store key, the same component), the review mode selector, then the observations of the picked scope: the run of the
// registered rules over that scope's look-through, composed (views/observations-vm.ts), with the analyst's edits. Before a
// review: one "nothing yet" sentence. Without look-through data: every rule "not evaluated", each with its reason.
// The returns rules (PERF-06, PERF-07, PERF-10) read the store's performance tables and the review's holdings; the
// view-model builds each scope's returns from that scope's own holdings (views/observations-vm.ts, W-53b).
// DIV-08 and DIV-09 (W-60) read the page's index-fund proxies (data/index-proxy-sources.ts) and the review's holdings; the
// view-model builds each scope's index comparison from that scope's own holdings.
// Not here yet: the Review Snapshot facts strip and slots (C-07, A35), the slides C-13 and C-14, the Observations sheet.
// W-185: under the observations, the SWOT of the live page in four boxes (views/swot-vm.ts; the owner's ruling of 7 Dec 2026,
// item 21), in the mode picked (D211 (b)).
// CR-0020 (W-202, D239.1): the section opens with Portfolio Observations (the shared insight engine's page 1, views/cio-pages-vm.ts);
// the glance, the cards and the SWOT stay, unchanged, in the collapsed block "Earlier observation cards".

import type { AppState, Store } from '../store.ts';
import { rbChecksOf } from '../store.ts'; // W-177: the With Rebalancing checks
import { ScopePicker } from '../components/scope-picker.tsx';
import { scopeOptions } from '../../views/scope-options.ts';
import { ModeSelector } from '../components/mode-selector.tsx';
import { ObservationList } from '../components/observation-list.tsx';
import { compositionFor, indexStateOf, NO_AS_ON_LEAD, observationsVM, OBSERVATIONS_EMPTY } from '../../views/observations-vm.ts';
import { pageIndexProxies } from '../../data/index-proxy-sources.ts';
import { dayToIso } from '../../engine/dates.ts';
import { glanceVM, swotVM, type GlanceVM, type SwotVM } from '../../views/swot-vm.ts';
import { GLANCE_BLOCK, GLANCE_HEADINGS, GLANCE_TITLE } from '../../observations/glance.ts';
import { boxLines, keptLine, SWOT_QUADRANTS, SWOT_TITLE } from '../../observations/swot.ts';
// CR-0020 (D239.1): Portfolio Observations first; the earlier cards and the SWOT in a collapsed block below it
import { cioWordedRunOfState, cioShownStateOf, cioStateOf } from '../store.ts';
import { cioEditOf, cioPage1Shown } from '../../views/cio-pages-vm.ts';
import { oneNamePage1 } from '../../views/one-name.ts';
import { CioPage1 } from '../components/cio-page1.tsx';
import { CioStage3For } from '../components/cio-stage3.tsx'; // W-232: Discussion points, after Portfolio Observations

export function S3Observations({ store, state }: { store: Store; state: AppState }) {
  const review = state.review;
  if (!review) {
    return (
      <div class="empty-state">
        <p class="empty-lead" id="observations-empty">{OBSERVATIONS_EMPTY}</p>
      </div>
    );
  }
  const options = scopeOptions(state.lookthrough.result, state.irr.vm, review.clients);
  const picked = options.find((o) => o.key === state.scopeKey) ?? options[0] ?? null;
  const obs = state.observations;
  const asOn = review.asOn;
  let body;
  if (asOn.kind === 'missing') {
    body = <div class="empty-state"><p class="empty-lead" id="observations-no-as-on">{`${NO_AS_ON_LEAD}: ${asOn.reason}.`}</p></div>;
  } else {
    const { composition, lead } = compositionFor(state.lookthrough, state.scopeKey, 'RO', dayToIso(asOn.v), { performance: state.performance, holdings: review.holdings }, indexStateOf(pageIndexProxies(), review.holdings));
    const vm = observationsVM(composition, obs.edits);
    const sw = { review, lookthrough: state.lookthrough, scopeKey: state.scopeKey, performance: state.performance, irrReturns: state.irr.returns, mode: obs.mode, profile: state.ipsProfile };
    const swot = swotVM(sw);
    // W-185 addition: the live page's Current Portfolio sentences at the top, without those a shown card already states
    const glance = glanceVM(sw, new Set(composition.shown.map((c) => c.observation.ruleId)));
    const run = cioWordedRunOfState(state);
    const cio = cioStateOf(state);
    const page1 = run && !('why' in run) ? oneNamePage1(run.facts, cioPage1Shown(run, cioShownStateOf(state, run))) : null;
    body = (
      <>
      {page1
        ? (
          <CioPage1
            vm={page1} scopeLabel={picked?.label ?? ''} open={cioStateOf(state).evidence ?? {}}
            fns={{
              onSave: (item, text) => store.dispatch({ type: 'cio-edit', ...cioEditOf(item, page1.scopeKey, text) }),
              onRevert: (item) => store.dispatch({ type: 'cio-revert', key: item.key }),
              onTick: (item, on) => store.dispatch({ type: 'cio-tick', key: item.key, on }),
              onEvidence: (item, open) => store.dispatch({ type: 'cio-evidence', key: item.key, open }),
            }}
          />
        )
        : <p class="empty-lead" id="cio-page1-none">{run && 'why' in run ? run.why : 'Portfolio Observations: the engine wrote no page for this portfolio (its value is missing).'}</p>}
      {page1 ? <CioStage3For store={store} state={state} page="points" /> : null}
      <details class="cio-earlier" id="cio-earlier">
        <summary>Earlier observation cards</summary>
        <label class="cio-tick" for="cio-earlier-deck">
          <input type="checkbox" id="cio-earlier-deck" checked={cio.earlierInDeck} onChange={(e) => store.dispatch({ type: 'cio-earlier-deck', on: (e.currentTarget as HTMLInputElement).checked })} />
          {' The earlier observation cards and the SWOT in the deck'}
        </label>
      {glance ? <GlanceBlock vm={glance} /> : null}
      <ObservationList
        vm={vm} lead={lead} scopeLabel={picked?.label ?? ''}
        fns={{
          onSave: (card, text) => {
            if (card.text === null) return;
            store.dispatch({ type: 'observation-edit', key: card.key, scopeKey: vm.scopeKey, ruleId: card.ruleId, fingerprint: card.fingerprint, textGenerated: card.text, text });
          },
          onRevert: (card) => store.dispatch({ type: 'observation-revert', key: card.key }),
          onRemove: (key) => store.dispatch({ type: 'observation-revert', key }),
        }}
      />
      {swot ? <SwotBoxes vm={swot} /> : null}
      </details>
      </>
    );
  }
  return (
    <>
      {options.length > 0
        ? <ScopePicker options={options} value={picked?.key ?? 'family'} onPick={(k) => store.dispatch({ type: 'scope-picked', key: k })} />
        : null}
      <ModeSelector mode={obs.mode} refusal={rbChecksOf(state)} onPick={(m) => store.dispatch({ type: 'review-mode', mode: m })} />
      {body}
    </>
  );
}

/** W-185: the four boxes of the SWOT, in the live page's colours (gold, grey, tan, ink). */
export function SwotBoxes({ vm }: { vm: SwotVM }) {
  return (
    <section class="swot" id="swot" aria-labelledby="swot-h">
      <h4 id="swot-h">SWOT analysis</h4>
      {vm.familyOnly !== null ? <p class="field-help" id="swot-family-only">{vm.familyOnly}</p> : null}
      <div class="swot-grid">
        {SWOT_QUADRANTS.map((q) => {
          const box = boxLines(vm.shown[q]);
          return (
            <div key={q} class={`swot-box swot-${q}`} id={`swot-${q}`}>
              <h5 class="swot-title">{SWOT_TITLE[q]}</h5>
              {box.sentences.length > 0
                ? <ul class="swot-list">{box.sentences.map((t, i) => <li key={`${i}:${t}`}>{t}</li>)}</ul>
                : <p class="swot-empty">{box.empty}</p>}
              {box.kept !== null ? <p class="swot-kept">{box.kept}</p> : null}
            </div>
          );
        })}
      </div>
      <p class="field-help swot-foot" id="swot-foot">{vm.footnote}</p>
    </section>
  );
}

/** W-185 addition: "Portfolio at a glance", under the live page's four headings. */
export function GlanceBlock({ vm }: { vm: GlanceVM }) {
  const kept = vm.shown.keptForRb;
  return (
    <section class="glance" id="glance" aria-labelledby="glance-h">
      <h4 id="glance-h">{GLANCE_BLOCK}</h4>
      {vm.familyOnly !== null ? <p class="field-help" id="glance-family-only">{vm.familyOnly}</p> : null}
      {GLANCE_HEADINGS.filter((g) => vm.shown.sections[g].length > 0).map((g) => (
        <div key={g} class="glance-part" id={`glance-${g}`}>
          <h5 class="glance-title">{GLANCE_TITLE[g]}</h5>
          {vm.shown.sections[g].map((t, i) => <p key={`${i}:${t}`} class="glance-text">{t}</p>)}
        </div>
      ))}
      {kept > 0 ? <p class="swot-kept" id="glance-kept">{keptLine(kept)}</p> : null}
    </section>
  );
}
