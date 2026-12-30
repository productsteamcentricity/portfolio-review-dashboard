// The capital gains report's slot of section 1 (ui/components/cg-slot.tsx) and section 7 (ui/sections/s7-taxation.tsx) bundled
// together with preact's own options object, so that a Node test (tests/unit/ui/store-cg.test.ts, section7-report.test.ts)
// can draw them, hooks and all, with the same preact copy (as logo-picker-entry.tsx). Test-only; not part of the page.

export { options, h } from 'preact';
export * from '../../app/src/ui/components/cg-slot.tsx';
export * from '../../app/src/ui/sections/s7-taxation.tsx';
