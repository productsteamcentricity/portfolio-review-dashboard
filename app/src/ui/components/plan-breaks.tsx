// CR-0071: "What this plan breaks", beside the plan in section 6 and before the export: the limits that hold today and are broken by the plan,
// the breaches it takes further and the closest pair of funds brought closer. Hookless; every figure and word is views/plan-breaks.ts'.

import { formatIndian } from '../../views/format.ts';
import { PLAN_BREAKS, type PlanBreaks } from '../../views/plan-breaks.ts';
import { Group } from './group.tsx';

const pct = (v: number | null): string => (v === null ? '\u2014' : `${formatIndian(v)}%`);

export function PlanBreaksBlock({ x }: { x: PlanBreaks }) {
  return (
    <Group id="group-plan-breaks" title={PLAN_BREAKS.title}>
      <p class="field-help" id="plan-breaks-help">{x.lines.some((l) => l.status === 'crossed') ? `${PLAN_BREAKS.help} ${PLAN_BREAKS.helpCrossed}` : PLAN_BREAKS.help}</p>
      {x.lines.length === 0 ? <p id="plan-breaks-none">{PLAN_BREAKS.none}</p> : (
        <div class="table-scroll" tabIndex={0} role="region" aria-labelledby="plan-breaks-caption">
          <table class="data" id="plan-breaks-table">
            <caption id="plan-breaks-caption">{PLAN_BREAKS.title}</caption>
            <thead><tr>{PLAN_BREAKS.heads.map((h, i) => <th key={h} scope="col" class={i === 2 || i === 3 ? 'num' : undefined}>{h}</th>)}</tr></thead>
            <tbody>
              {x.lines.map((l) => (
                <tr key={l.key} data-status={l.status}>
                  <td>{l.on}</td>
                  <th scope="row">{l.what}{l.beside ? <span class="muted">{` (${l.beside})`}</span> : null}</th>
                  <td class="num">{pct(l.now)}</td><td class="num">{pct(l.then)}</td>
                  <td>{l.limit}</td><td>{l.result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {x.open ? <p class="muted" id="plan-breaks-open">{x.open}</p> : null}
    </Group>
  );
}
