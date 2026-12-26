// Section 2, Portfolio overview (M1.4): the headline figures, the asset and product allocation, the two pies, the
// client and distributor allocation and the notes (the downloads and the deck picker are in the Downloads panel under the
// review bar since W-90, components/downloads-panel.tsx). Everything comes from the one view-model
// (views/overview.ts), which the slide and the workbook also read. M4b V6 (W-37): the fund houses of the page's scope follow the
// allocation charts (components/amc-table.tsx, views/amc.ts on the engine's AmcConcentration).

import { profileNameOf } from '../../views/profile-choice.ts'; // CR-0037
import type { AppState, Store } from '../store.ts';
import type { ChartLib } from '../chart-lib.ts';
import { Group } from '../components/group.tsx';
import { KpiTiles } from '../components/kpi-tiles.tsx';
import { AllocationTable } from '../components/allocation-table.tsx';
import { PieChart } from '../components/pie-chart.tsx';
import { EntityMatrix } from '../components/entity-matrix.tsx';
import { Notes } from '../components/notes.tsx';
import { AmcSection } from '../components/amc-table.tsx';
import { NotClassifiedNotice } from '../components/not-classified.tsx'; // A17 (M2.2): the "Other, not classified" notice
import { matrixNote } from '../matrix-text.ts';
import { emptyLiquiditySentence } from '../overview-text.ts';
import { IpsSection } from '../components/ips-table.tsx'; // W-180: IPS Profile compliance (U-17, C-12)
import { InsightLine } from '../components/insight-line.tsx'; // W-187: the live insight line (C-08)
import { assetInsight } from '../../views/insights.ts';
import { holdingNamesOf, mfMonitorAsOn, viewModelsOf } from './s4-analytics.tsx';

export const OVERVIEW_EMPTY = 'Nothing to show yet: upload and accept a base file in section 1.';

export function S2Overview({ store, state, chart }: { store: Store; state: AppState; chart: ChartLib | null }) {
  const { vm, review } = state;
  if (!vm || !review) {
    return (
      <div class="empty-state">
        <p class="empty-lead">{OVERVIEW_EMPTY}</p>
      </div>
    );
  }
  const liquidityHeaders = ['Liquidity', vm.allocation.headers[1], vm.allocation.headers[2], vm.allocation.headers[3]];
  // A liquidity table with no line is the pies' kind of sentence, never a header row alone (N12).
  const noLiquidity = emptyLiquiditySentence(vm);
  const counts = review.totals.counts;
  // W-187: the sentence the Asset Allocation slide prints, with the family's equity looked through (its market-cap mix)
  const family = state.lookthrough.result?.scopes.find((s) => s.basis.key === 'family') ?? null;
  const names = holdingNamesOf(review.holdings);
  const familyEquity = family ? viewModelsOf(family, { unit: review.displayUnit, holdingLabel: names.label, mfAsOn: mfMonitorAsOn(state.monitors) }, names.key).vm : null;
  return (
    <>
      <KpiTiles kpis={vm.kpis} />

      <Group id="group-allocation" title="Asset and product allocation" note={`Amounts in ${vm.meta.unit === 'lakh' ? 'Lakh' : 'Crore'}`}>
        <AllocationTable id="allocation-table" caption="Asset class and product" headers={vm.allocation.headers} rows={vm.allocation.rows} />
        <InsightLine id="allocation-insight" text={assetInsight(vm, familyEquity, profileNameOf(state.ipsProfile))} />
      </Group>

      <Group id="group-charts" title="Allocation charts" note="% of total current market value">
        <div class="charts">
          <PieChart pie={vm.charts.asset} lib={chart} />
          <div>
            <PieChart pie={vm.charts.liquidity} lib={chart} />
            {noLiquidity !== null
              ? <p class="muted" id="liquidity-empty">{noLiquidity}</p>
              : <AllocationTable id="liquidity-table" caption="Liquidity" headers={liquidityHeaders} rows={vm.liquidity.rows} />}
          </div>
        </div>
      </Group>

      <AmcSection store={store} state={state} />

      <IpsSection store={store} state={state} />

      <Group id="group-clients" title="Client allocation" note={matrixNote(vm.matrices.client, counts.withoutClient)}>
        <EntityMatrix matrix={vm.matrices.client} unitHeader={vm.meta.unitHeader} />
      </Group>

      <Group id="group-distributors" title="Distributor allocation" note={matrixNote(vm.matrices.distributor, counts.withoutDistributor)}>
        <EntityMatrix matrix={vm.matrices.distributor} unitHeader={vm.meta.unitHeader} />
      </Group>

      <Group id="group-notes" title="Notes">
        <Notes notes={vm.notes} />
      </Group>

      {/* A17: the notice of holdings the classifier could not name; the last group of section 2, inside its boundary. Reports only. */}
      <NotClassifiedNotice review={review} />
    </>
  );
}
