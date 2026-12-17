// W-192: "Download overlap as PNG" in section 4 (live downloadOvImage): the picture of views/overlap-image.ts drawn on a
// canvas at twice the size and saved through services/download.ts (no network, no library). The button follows the export
// gate of the other downloads (exportGateOf: not available, aria-disabled, with the gate's reasons beside it); with fewer than
// two funds ticked or no pair at the threshold it says so beside it and saves no file. OverlapDownloadView is hookless (the
// Node tests render it); OverlapDownload keeps the busy state and a failure's message.

import { useState } from 'preact/hooks';
import type { ReviewGate } from '../../model/review.ts';
import type { OverlapVM } from '../../views/overlap-vm.ts';
import { IMAGE_TOO_LARGE, imageScale, overlapImageLayout, overlapImageUnavailable, type ImageLayout } from '../../views/overlap-image.ts';
import { downloadBytes } from '../../services/download.ts';

export const PNG_MIME = 'image/png';
export const OVERLAP_DOWNLOAD_LABEL = 'Download overlap as PNG';

/** The part of a canvas 2D context the drawing uses (a test passes a recorder). */
export type Ctx2D = {
  font: string; fillStyle: unknown; textAlign: string; textBaseline: string;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
};

/** Draws a laid-out picture on a context at `scale` (the canvas is layout size times scale). */
export function drawImage(ctx: Ctx2D, layout: ImageLayout, scale: number): void {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = layout.background;
  ctx.fillRect(0, 0, layout.width, layout.height);
  ctx.textBaseline = 'middle';
  for (const op of layout.ops) {
    if (op.kind === 'rect') {
      ctx.fillStyle = op.fill;
      ctx.fillRect(op.x, op.y, op.w, op.h);
    } else {
      ctx.font = op.font;
      ctx.fillStyle = op.colour;
      ctx.textAlign = op.align;
      ctx.fillText(op.text, op.x, op.y);
    }
  }
}

/** Draws the overlap and saves it as `fileName`. Throws with a sentence when it cannot. */
export async function saveOverlapImage(vm: OverlapVM, opts: { scopeLabel: string; marker: string | null }, fileName: string, doc: Document = document): Promise<void> {
  const canvas = doc.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw the picture.');
  const measure = (text: string, font: string): number => {
    ctx.font = font;
    return ctx.measureText(text).width;
  };
  const why = overlapImageUnavailable(vm);
  const layout = overlapImageLayout(vm, opts, measure);
  if (why !== null || layout === null) throw new Error(why ?? 'There is no overlap to draw.');
  const scale = imageScale(layout);
  if (scale === null) throw new Error(IMAGE_TOO_LARGE);
  canvas.width = Math.ceil(layout.width * scale);
  canvas.height = Math.ceil(layout.height * scale);
  drawImage(ctx, layout, scale);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, PNG_MIME));
  if (!blob) throw new Error('This browser could not make the picture.');
  downloadBytes(new Uint8Array(await blob.arrayBuffer()), fileName, PNG_MIME, doc);
}

export type OverlapDownloadProps = {
  gate: ReviewGate;
  /** The file's name; null without the overview view-model (no review: nothing to export). */
  fileName: string | null;
  vm: OverlapVM;
  scopeLabel: string;
  marker: string | null;
};

/** The button and the sentence beside it (hookless). */
export function OverlapDownloadView({ gate, fileName, vm, busy, problem, onClick }: Omit<OverlapDownloadProps, 'scopeLabel' | 'marker'> & { busy: boolean; problem: string | null; onClick: () => void }) {
  const allowed = gate.canExport && fileName !== null;
  const why = overlapImageUnavailable(vm);
  const disabled = !allowed || why !== null || busy;
  return (
    <div class="overlap-download">
      <div class="actions">
        <button type="button" class="btn btn-small" id="overlap-download" aria-disabled={disabled ? 'true' : undefined}
          aria-busy={busy ? 'true' : undefined} aria-describedby="overlap-download-why" onClick={() => { if (!disabled) onClick(); }}>
          {busy ? 'Preparing the picture' : OVERLAP_DOWNLOAD_LABEL}
        </button>
      </div>
      <div id="overlap-download-why">
        {!allowed
          ? (
            <>
              <p class="gate-reason">Exports are blocked until these are resolved:</p>
              <ul class="gate-reasons">{gate.reasons.map((r, i) => <li key={`${i}:${r}`}>{r}</li>)}</ul>
            </>
          )
          : why !== null
            ? <p class="gate-reason" id="overlap-download-none">{why}</p>
            : <p class="gate-reason">File: {fileName}.</p>}
      </div>
      {problem !== null ? <p class="field-error" role="alert" id="overlap-download-problem">{problem}</p> : null}
    </div>
  );
}

export function OverlapDownload(props: OverlapDownloadProps) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = () => {
    if (props.fileName === null) return;
    setBusy(true);
    setProblem(null);
    saveOverlapImage(props.vm, { scopeLabel: props.scopeLabel, marker: props.marker }, props.fileName)
      .catch((err: unknown) => setProblem(err instanceof Error ? err.message : String(err)))
      .finally(() => setBusy(false));
  };
  return <OverlapDownloadView gate={props.gate} fileName={props.fileName} vm={props.vm} busy={busy} problem={problem} onClick={run} />;
}
