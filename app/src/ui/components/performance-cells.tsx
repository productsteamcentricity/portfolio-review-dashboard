// The figure cells of a performance table's row (D212): section 5's tables and section 6's proposed funds.

import type { CellDisplay } from '../../views/format.ts';
import { NOTE_MARK } from '../../views/note-mark.ts';
import type { PerformanceBucketVM, PerformanceRowVM } from '../../views/performance.ts';

/** The cells of a fund or benchmark row: the scheme's facts, its returns, its facts after them (a benchmark has no facts). */
export function PerformanceCells({ b, r }: { b: PerformanceBucketVM; r: Exclude<PerformanceRowVM, { kind: 'group' }> }) {
  const fact = (heads: readonly string[], cells: readonly CellDisplay[]) => heads.map((h, i) => <td key={h} class="num nowrap">{cells[i]?.text ?? ''}</td>);
  return (
    <>
      {fact(b.leadHeads, r.kind === 'fund' ? r.lead : [])}
      {b.cols.map((c) => {
        const d = r.cells[c]!;
        return <td key={c} class={d.negative ? 'num neg' : 'num'}>{d.text}{d.marker ? <span class="marker">{NOTE_MARK}</span> : null}</td>;
      })}
      {fact(b.tailHeads, r.kind === 'fund' ? r.tail : [])}
    </>
  );
}
