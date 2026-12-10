// The Downloads panel (ui/components/downloads-panel.tsx) bundled together with preact's own options object, so that a
// Node test (tests/workflows/w-90-top-downloads.test.ts) can draw its components, which use hooks, with the same preact
// copy the components were bundled with. Test-only; not part of the page.

export { options } from 'preact';
export * from '../../app/src/ui/components/downloads-panel.tsx';
