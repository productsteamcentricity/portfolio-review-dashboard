// The insight engine's language layer (W-200, part 3): findings in, observations and page text out. Pure and
// deterministic (no network, no model, no clock, no randomness); it computes no figure and states none the finding does
// not carry. Not wired to a screen or a deck.

export { composeObservation, composePage, page1Items, newPage, editKeyOf, type Observation, type ObservationSentence, type PageState, type Page1Items, type ComposedPage } from './compose.ts';
export { page2Text, sameJobNeutralLine, qualityNeutralLine, neutralLineOf, type Page2Text } from './page2.ts';
export { applyEdit, makeEdit, type EditedObservation } from './edit.ts';
export { registerClauses, clausesOf, registeredTests, clauseProblems, GUARD_AUDIBLE, type ClauseSet, type Phrasing } from './clauses.ts';
export { lintSentence, lintStatic, lintInference, lintOpeners, lintDeck, lintParagraph, lintMarkers, splitSentences, lintBases, lintRepeatedFigures, RECURRING_MARKERS, numberTokens, countNumbers, type LanguageLintFinding, type LanguageLintRule } from './lint.ts';
export { READING_LABEL, TAG_LABEL, OWNER_LABELS } from './bank/index.ts';
export * as fmt from './format.ts';
