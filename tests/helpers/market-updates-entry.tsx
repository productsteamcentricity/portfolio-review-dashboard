// Section 8 (ui/sections/s8-market-updates.tsx) bundled together with preact's own options object, so that a Node test
// (tests/unit/ui/s8-market-pictures.test.ts) can draw the section, which uses hooks, with the same preact copy it was
// bundled with (as downloads-panel-entry.tsx). Test-only; not part of the page.

export { options } from 'preact';
export * from '../../app/src/ui/sections/s8-market-updates.tsx';
