// Section 1, Uploads and inputs (M1.4): the base file through its Upload, Validate, Preview and Review stages, the
// import report, the analyst's inputs (as-on date, labels, logo), the disclaimer in use, the validation panel and
// the source register. The MF Screener data pack slot (M10, W-45) is its own group here, after the fund monitors; the stored
// pack joins the source register at its stage (Review). The base file's words and state come from ui/upload-slot.ts (L12,
// L14, L15); the focus never falls to the body after an action (L13).

import { useEffect, useRef } from 'preact/hooks';
import { catalogueGateOf, type AppState, type Store } from '../store.ts'; // catalogueGateOf: M13 (E-124)
import type { LogoAsset } from '../wiring.ts';
import type { Client } from '../../model/ownership.ts';
import type { SourceFile } from '../../model/source.ts';
import { buildImportReport } from '../../views/import-report.ts';
import { buildSourceRegister } from '../../views/source-register.ts';
import { buildCataloguePanel, buildValidationPanel } from '../../views/validation-panel.ts';
import { scopeOptions } from '../../views/scope-options.ts'; // W-51b: scope labels in the catalogue's messages
import { Chip, Group } from '../components/group.tsx';
import { UploadStages } from '../components/upload-stages.tsx';
import { ImportReport } from '../components/import-report.tsx';
import { MonitorSlots } from '../components/monitor-slots.tsx';
import { CataloguePanel, ValidationPanel } from '../components/validation-panel.tsx';
import { SourceRegister } from '../components/source-register.tsx';
import { LabelsEditor } from '../components/labels-editor.tsx';
import { ReviewChoices } from '../components/review-choices.tsx'; // CR-0037: the deck's name and the risk profile
import { AsOnInput } from '../components/as-on-input.tsx';
import { acceptWithDate } from '../as-on.ts';
import { LogoPicker } from '../components/logo-picker.tsx';
import { Disclaimer } from '../components/disclaimer.tsx';
import { registerSources, sizeText, slotView } from '../upload-slot.ts';
import { focusFirst, useKeepFocus } from '../focus.ts';
import { IrrSlot } from '../components/irr-slot.tsx'; // M3a returns (NB-03)
import { irrSlotView } from '../../views/returns.ts'; // M3a returns (NB-03)
import { CgSlot } from '../components/cg-slot.tsx'; // CR-0069
import { CG_SLOT_TITLE, cgSlotView } from '../../views/cg-slot.ts'; // CR-0069
import { TemplatesGroup } from '../components/templates-group.tsx'; // the blank file templates (NB-05)
import { ScreenerSlot } from '../components/screener-slot.tsx'; // M10 (W-45)
import { screenerSource } from '../../views/screener-slot.ts'; // M10 (W-45)
import { ClientUploadSlot } from '../components/client-upload-slot.tsx'; // A15 (M2.3, U-11, U-12)
import config from '../../config/sections.json' with { type: 'json' };

/** The words of the MF Screener data pack slot (sections.json). */
const SCREENER_SLOT_TEXT = config.sections.find((s) => s.id === 'uploads')?.slots?.find((x) => x.id === 'screener-pack')?.text ?? '';

const BASE_FILE_ACCEPT = '.xlsx,.xlsm,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';

function UploadSlot({ state, store }: { state: AppState; store: Store }) {
  const u = state.upload;
  const slot = slotView(u);
  const input = useRef<HTMLInputElement>(null);
  // A pick and Remove both replace the file input (a new key, so the same file can be picked again, KI-089); a pick
  // drops the focus with the old input, and Remove disables its own button. The focus goes to the new input, the
  // keyboard user's place for the next file (L13). Not on mount.
  const seenKey = useRef(state.inputKey);
  useEffect(() => {
    if (seenKey.current === state.inputKey) return;
    seenKey.current = state.inputKey;
    focusFirst([input.current]);
  }, [state.inputKey]);
  const onPick = async (el: HTMLInputElement) => {
    const file = el.files?.[0];
    if (!file) return;
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      // D1: a file gone from the disk or unreadable is refused, and the previous review does not stay on screen.
      store.dispatch({ type: 'file-unreadable', fileName: file.name, size: file.size });
      return;
    }
    store.dispatch({ type: 'file-picked', fileName: file.name, bytes });
  };
  return (
    <div class={slot.cls}>
      <div class="upload-row">
        <label class="field-label" for="base-file-input">Base file (holdings workbook)</label>
        <Chip tone={slot.tone}>{slot.chip}</Chip>
      </div>
      <p class="field-help">
        One workbook per family, read in this browser only. Picking another file replaces this family's review; the
        logo stays.
      </p>
      <input key={state.inputKey} ref={input} id="base-file-input" class="file-input" type="file" accept={BASE_FILE_ACCEPT}
        aria-describedby="base-file-status"
        onChange={(e) => { void onPick(e.currentTarget as HTMLInputElement); }} />
      <p id="base-file-status" role="status">
        {u.fileName ? `${u.fileName}, ${sizeText(u.size)}.` : null}
        {slot.problem ? <span class="problem"> {slot.problem}</span> : null}
        {slot.detail ? <span class="muted"> {slot.detail}</span> : null}
      </p>
      <UploadStages stage={slot.stage} label="Stages of the base file" />
      <ReviewChoices state={state} store={store} />
      <div class="actions">
        {/* aria-disabled, not disabled: the button keeps the focus once the file is accepted (L13). */}
        <button type="button" id="accept-file" class="btn btn-primary" aria-disabled={slot.canAccept ? undefined : 'true'}
          aria-describedby="accept-reason" onClick={() => { if (slot.canAccept) acceptWithDate(store); }}>
          Accept the file
        </button>
        <button type="button" id="remove-file" class="btn" disabled={u.fileName === null}
          onClick={() => store.dispatch({ type: 'remove' })}>
          Remove
        </button>
        <span class="gate-reason" id="accept-reason">{slot.acceptReason}</span>
      </div>
    </div>
  );
}

/** W-51b: the base file group (file input, Accept, Remove), drawn by App.tsx before section 1's boundary, so a failure of the
 * rest of section 1 never takes the way to load or remove a file. */
export function S1BaseFile({ store, state }: { store: Store; state: AppState }) {
  return (
    <Group id="group-base-file" title="Base file" note="Upload, Validate, Preview, Review">
      <UploadSlot state={state} store={store} />
    </Group>
  );
}

export function S1Uploads({ store, state, logos }: { store: Store; state: AppState; logos: readonly LogoAsset[] }) {
  const loaded = state.upload.loaded;
  const report = loaded ? buildImportReport(loaded.source, loaded.base, state.match, state.names) : null;
  const sources: SourceFile[] = registerSources(state.upload, state.review ? state.review.sources : null);
  // M3a returns (NB-03): the IRR file joins the register at the stage its strip shows.
  const irrStage = irrSlotView(state.irr, true).stage;
  if (state.irr.loaded && irrStage) sources.push({ ...state.irr.loaded.source, stage: irrStage });
  // CR-0069: the capital gains report, the same way.
  const cgStage = cgSlotView(state.cg, true).stage;
  if (state.cg.loaded && cgStage) sources.push({ ...state.cg.loaded.source, stage: cgStage });
  // M10 (W-45): the stored MF Screener data pack (not family data), at its stage.
  const pack = screenerSource(state.screener);
  if (pack) sources.push(pack);
  const issues = state.review ? state.review.issues : loaded ? loaded.base.issues : [];
  const panel = buildValidationPanel(issues);
  // M13 (E-124): the catalogue's results after an accepted review.
  const catalogue = state.review ? buildCataloguePanel(state.catalogue.outcomes, catalogueGateOf(state), state.catalogue.error, {
    holdings: state.review.holdings, totalCmv: state.review.totals.cmv, unit: state.review.displayUnit,
    scopeLabels: new Map(scopeOptions(state.lookthrough.result, state.irr.vm, state.review.clients).map((o) => [o.key, o.label])), // W-51b
  }) : null;
  const clients: readonly Client[] = state.review ? state.review.clients : loaded ? loaded.base.clients : [];
  // An answered question and an acknowledged result take their buttons away: the focus moves to the next question
  // or result, else to the group's heading (L13).
  const answered = useKeepFocus(() => [
    document.querySelector<HTMLElement>('#group-import-report .question button'),
    document.getElementById('group-import-report-heading'),
  ]);
  const acknowledged = useKeepFocus(() => [
    document.querySelector<HTMLElement>('#review-results .issue button'), // M13: the review's own results, not the catalogue's
    document.getElementById('group-validation-heading'),
  ]);
  const catalogueAcknowledged = useKeepFocus(() => [
    document.querySelector<HTMLElement>('#catalogue-results .issue button'),
    document.getElementById('group-validation-heading'),
  ]);
  return (
    <>
      {/* M3a returns (NB-03) */}
      <Group id="group-irr-file" title="Transactions (IRR) file" note="Upload, Validate, Preview, Review">
        <IrrSlot state={state} store={store} />
      </Group>
      {/* CR-0069: beside it, the capital gains report of the same family */}
      <Group id="group-capital-gains" title={CG_SLOT_TITLE} note="Upload, Validate, Preview, Review">
        <CgSlot state={state} store={store} />
      </Group>

      {/* What the analyst does next stands right below the two files; the optional files follow */}
      {report ? (
        <Group id="group-import-report" title="Import report" note={report.fileName} focusable>
          <ImportReport report={report} answers={state.answers}
            onAnswer={(field, choice) => { answered(); store.dispatch({ type: 'answer', field, choice }); }}
            onUseFund={(id, key) => store.dispatch({ type: 'fund-name', id, key })} onTakeBack={(id) => store.dispatch({ type: 'fund-name-back', id })} />
        </Group>
      ) : null}

      <Group id="group-inputs" title="Review inputs" note="Kept with this family's review">
        <div class="group-cols">
          <div>
            <AsOnInput day={state.asOn} onChange={(day) => store.dispatch({ type: 'as-on', day })} />
            <LabelsEditor family={state.labels.family} clients={clients} clientLabels={state.labels.clients}
              onFamily={(label) => store.dispatch({ type: 'family-label', label })}
              onClient={(clientId, label) => store.dispatch({ type: 'client-label', clientId, label })} />
          </div>
          <div>
            <LogoPicker logos={logos} current={state.logo} onPick={(logo) => store.dispatch({ type: 'logo', logo })} />
            <Disclaimer />
          </div>
        </div>
      </Group>

      <Group id="group-monitors" title="Fund monitor files" note="Optional: the month's data is embedded">
        <MonitorSlots state={state} store={store} />
      </Group>

      {/* A15 (M2.3, U-11, U-12): the client look-through uploads, two separate inputs; this family's data */}
      <Group id="group-client-uploads" title="Client look-through uploads" note="Optional: cleared with this family's review">
        <ClientUploadSlot kind="soa" state={state} store={store} />
        <ClientUploadSlot kind="bonds" state={state} store={store} />
      </Group>

      {/* M10 (W-45): the MF Screener data pack (D-026) */}
      <Group id="group-screener-pack" title="MF Screener data pack" note="Upload, Validate, Preview, Review">
        <ScreenerSlot state={state} store={store} text={SCREENER_SLOT_TEXT} />
      </Group>

      {/* The blank file templates (NB-05) */}
      <Group id="group-templates" title="Templates" note="Blank layouts with a Read Me">
        <TemplatesGroup store={store} />
      </Group>

      <Group id="group-validation" title="Validation" focusable
        note={panel.total === 0 ? (loaded ? 'No result' : 'No file yet') : `${panel.blockingOpen} blocking, ${panel.highOpen} high open`}>
        {panel.total === 0
          ? <p class="muted">{loaded ? 'No result: the file passed every check.' : 'Results appear once a base file is read.'}</p>
          : <div id="review-results"><ValidationPanel panel={panel} onAcknowledge={(resultId) => { acknowledged(); store.dispatch({ type: 'acknowledge', resultId }); }} /></div>}
        {catalogue ? <CataloguePanel panel={catalogue}
          onAcknowledge={(resultId) => { catalogueAcknowledged(); store.dispatch({ type: 'catalogue-acknowledge', resultId }); }}
          onTick={() => { catalogueAcknowledged(); store.dispatch({ type: 'catalogue-not-run-tick' }); }} /> : null}
      </Group>

      <Group id="group-sources" title="Source register">
        <SourceRegister register={buildSourceRegister(sources)} />
      </Group>
    </>
  );
}
