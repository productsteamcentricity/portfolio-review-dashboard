// Section 6, Current & Sample Portfolio (W-179; U-29): the live tab's block under the rebalancing plan. Everything shown
// comes from views/cvs-vm.ts (the store's cvs()); this file draws it (CvsBlock, hookless, rendered by the Node tests) and
// sends each committed entry to the store. KI-114: a cell is committed on change (Enter, leaving it, a spinner step), so
// typing never redraws the table and the focus stays.

import type { AppState, Store } from '../store.ts';
import { CVS, unallocatedName, cvsScopeText, type CvsEdit, type CvsField, type CvsVM } from '../../views/cvs-vm.ts';
import { Group } from '../components/group.tsx';

export type CvsFns = { onEdit: (e: CvsEdit) => void };

const STEP: Readonly<Record<CvsField, string>> = { currAlloc: '0.5', currRet: '0.25', propAlloc: '0.5', propRet: '0.25' };
const val = (e: Event): string => (e.currentTarget as HTMLInputElement).value;

/** The block as drawn for a view-model (hookless). */
export function CvsBlock({ vm, fns }: { vm: CvsVM; fns: CvsFns }) {
  if (!vm.present) {
    return (
      <div class="empty-state" id="cvs">
        <p class="empty-lead" id="cvs-empty">{vm.reason}</p>
      </div>
    );
  }
  const scope = cvsScopeText(vm);
  const btn = (id: string, on: boolean, title: string, label: string, edit: CvsEdit) => (
    <button type="button" id={id} class={on ? 'btn btn-primary' : 'btn'} aria-pressed={on ? 'true' : 'false'} title={title} onClick={() => fns.onEdit(edit)}>{label}</button>
  );
  return (
    <Group id="cvs" title={CVS.title}>
      <div class="cvs-controls">
        <div class="field cvs-field">
          <label for="cvs-cmv">{CVS.cmvLabel}</label>
          <input id="cvs-cmv" type="number" min="0" step="1" value={vm.cmvText} onChange={(e) => fns.onEdit({ kind: 'cmv', text: val(e), sig: vm.cmvSig })} />
        </div>
        {btn('cvs-reset', vm.action === 'actual', CVS.resetActualTitle, CVS.resetActual, { kind: 'reset-actual' })}
        {btn('cvs-reseed', vm.action === 'reseed', CVS.reseedTitle, CVS.reseed, { kind: 'reseed' })}
        <div class="field cvs-field">
          <label for="cvs-infl">{CVS.inflLabel}</label>
          <input id="cvs-infl" type="number" min="0" max="20" step="0.5" value={vm.inflText} onChange={(e) => fns.onEdit({ kind: 'infl', text: val(e) })} />
        </div>
      </div>
      <p class="field-help" id="cvs-scope">{scope.lead}<br />{scope.rest}</p>
      {vm.arbitrageAsDebt ? <p class="field-help" id="cvs-arbitrage">{vm.arbitrageAsDebt}</p> : null}
      {vm.planNote ? <p class="field-help" id="cvs-plan-note">{vm.planNote}</p> : null}
      <div class="table-scroll">
        <table class="data cvs-table" id="cvs-table">
          <thead>
            <tr>
              <th rowSpan={2} scope="col">{CVS.particulars}</th>
              <th colSpan={2} scope="colgroup" class="num">{CVS.current}</th>
              <th colSpan={2} scope="colgroup" class="num">{CVS.sample}</th>
            </tr>
            <tr>
              <th scope="col" class="num">{CVS.alloc}</th><th scope="col" class="num">{CVS.ret}</th>
              <th scope="col" class="num">{CVS.alloc}</th><th scope="col" class="num">{CVS.ret}</th>
            </tr>
          </thead>
          <tbody>
            {vm.groups.map((g, gi) => [
              <tr class="row-asset" key={`g${gi}`} id={`cvs-g${gi}`}>
                <th scope="row">{g.label}</th>
                <td class="num">{g.currAlloc}</td><td class="num">{g.currRet}</td><td class="num">{g.propAlloc}</td><td class="num">{g.propRet}</td>
              </tr>,
              ...g.rows.map((r) => (
                <tr class="row-product" key={`r${gi}-${r.r}`}>
                  <th scope="row" id={`cvs-r${gi}-${r.r}`}>{r.label}</th>
                  {r.cells.map((c) => (
                    <td class="num" key={c.field}>
                      <input type="number" class={c.edited ? 'cvs-num cvs-edited' : 'cvs-num'} id={`cvs-${gi}-${r.r}-${c.field}`} value={c.text} step={STEP[c.field]} min="0" max="100"
                        title={c.title ?? undefined} aria-label={`${g.label} ${r.label} ${c.field.startsWith('curr') ? CVS.current : CVS.sample} ${c.field.endsWith('Alloc') ? CVS.alloc : CVS.ret}`}
                        onChange={(e) => fns.onEdit({ kind: 'cell', g: gi, r: r.r, field: c.field, text: val(e) })} />
                    </td>
                  ))}
                </tr>
              )),
            ])}
            {vm.unalloc ? (
              <tr class="row-asset" id="cvs-unalloc" title={CVS.unallocatedTitle}>
                <th scope="row">{unallocatedName()}</th>
                <td class="num">{vm.unalloc.caText}</td>
                <td class="num"><input type="number" class="cvs-num" id="cvs-un-cr" placeholder="—" value={vm.unalloc.crText} step="0.25" min="0" max="100" title={CVS.unRetTitle('cr')} aria-label={`${CVS.unallocated} ${CVS.current} ${CVS.ret}`} onChange={(e) => fns.onEdit({ kind: 'un', k: 'cr', text: val(e) })} /></td>
                <td class="num">{vm.unalloc.paText}</td>
                <td class="num"><input type="number" class="cvs-num" id="cvs-un-pr" placeholder="—" value={vm.unalloc.prText} step="0.25" min="0" max="100" title={CVS.unRetTitle('pr')} aria-label={`${CVS.unallocated} ${CVS.sample} ${CVS.ret}`} onChange={(e) => fns.onEdit({ kind: 'un', k: 'pr', text: val(e) })} /></td>
              </tr>
            ) : null}
            <tr class="row-total" id="cvs-grand">
              <th scope="row">{CVS.grand}</th>
              <td class={vm.grand.caOk ? 'num' : 'num cvs-off'}>{vm.grand.currAlloc}</td><td class="num">{vm.grand.currRet}</td>
              <td class={vm.grand.paOk ? 'num' : 'num cvs-off'}>{vm.grand.propAlloc}</td><td class="num">{vm.grand.propRet}</td>
            </tr>
            {vm.remaining ? (
              <tr id="cvs-remaining">
                <th scope="row" class="cvs-sub">{CVS.remaining}</th>
                <td class={vm.remaining.caOk ? 'num' : 'num neg'}>{vm.remaining.curr}</td><td />
                <td class={vm.remaining.paOk ? 'num' : 'num neg'}>{vm.remaining.prop}</td><td />
              </tr>
            ) : null}
            <tr class="cvs-comp" id="cvs-infl-row">
              <th scope="row">{vm.comp.inflLabel}</th>
              <td colSpan={2} class="num">{vm.comp.cadj}</td><td colSpan={2} class="num">{vm.comp.padj}</td>
            </tr>
            {vm.comp.years.map((y) => [
              <tr class="cvs-comp" key={`n${y.y}`} id={`cvs-y${y.y}`}>
                <th scope="row">{y.label}</th>
                <td colSpan={2} class="num">{y.cn}</td><td colSpan={2} class="num">{y.pn}</td>
              </tr>,
              <tr class="cvs-comp cvs-sub" key={`r${y.y}`} id={`cvs-y${y.y}-real`}>
                <th scope="row">{CVS.real}</th>
                <td colSpan={2} class="num">{y.cr}</td><td colSpan={2} class="num">{y.pr}</td>
              </tr>,
              <tr class="cvs-comp cvs-sub" key={`d${y.y}`} id={`cvs-y${y.y}-diff`}>
                <th scope="row">{CVS.difference}</th>
                <td colSpan={4} class={y.dnSign === 'neg' ? 'num neg' : 'num'}>{y.dn}</td>
              </tr>,
            ])}
          </tbody>
        </table>
      </div>
      {vm.note ? <p class="field-help" id="cvs-note">{vm.note}</p> : null}
    </Group>
  );
}

/** The block on the page: the store's view-model, each committed entry sent to the store. */
export function S6Cvs({ store, state }: { store: Store; state: AppState }) {
  void state; // re-rendered with the state; the view-model is the store's
  return <CvsBlock vm={store.cvs()} fns={{ onEdit: (edit) => store.dispatch({ type: 'cvs', edit }) }} />;
}
