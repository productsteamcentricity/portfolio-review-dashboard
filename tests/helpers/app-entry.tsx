// The application shell (ui/App.tsx) bundled together with preact's own options object, so that a Node test
// (tests/workflows/w-189-release-channel.test.ts) can draw the whole page body, whose components use hooks, with the same
// preact copy they were bundled with (as downloads-panel-entry.tsx). Test-only; not part of the page.

export { options } from 'preact';
export * from '../../app/src/ui/App.tsx';
