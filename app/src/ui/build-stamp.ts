// The build stamp of the page (W-189: in its own module so that a Node test can read it; app/src/main.tsx uses it).

import type { BuildStamp } from '../model/review.ts';
import type { BuildInfo } from './App.tsx';

/** The build stamp: the build id falls back to "unknown" and the channel to "preview" (never "release" by default). */
export function stampOf(info: BuildInfo | null): BuildStamp {
  const libs = Array.isArray(info?.libraries) ? info.libraries : [];
  return {
    buildId: typeof info?.buildId === 'string' && info.buildId !== '' ? info.buildId : 'unknown',
    channel: info?.channel === 'release' ? 'release' : 'preview',
    libraries: libs.map((l) => ({ name: String(l.name), version: String(l.version), sha256: typeof l.sha256 === 'string' ? l.sha256 : null })),
  };
}
