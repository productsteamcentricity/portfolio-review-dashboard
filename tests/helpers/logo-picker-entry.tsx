// The logo chooser of section 1 (ui/components/logo-picker.tsx) bundled together with preact's own options object, so that
// a Node test (tests/unit/ui/logo-picker.test.ts) can draw it, hooks and all, with the same preact copy (as
// market-updates-entry.tsx). Test-only; not part of the page.

export { options, h } from 'preact';
export * from '../../app/src/ui/components/logo-picker.tsx';
