// The slide picker of the Downloads panel (ui/components/deck-picker.tsx) bundled together with preact's own options object and h,
// so that a Node test (tests/workflows/w-07b-divider-ticks.test.ts) can draw it, hooks and all, with the same preact copy (as
// logo-picker-entry.tsx). Test-only; not part of the page.

export { options, h } from 'preact';
export * from '../../app/src/ui/components/deck-picker.tsx';
