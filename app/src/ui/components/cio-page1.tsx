// CR-0020 (D239.3): "Portfolio Observations", page 1 of the CIO pages, at the top of section 3. Each item prints the
// engine's text or the analyst's edit, a small tag of its evidence class when it is not high, "Show evidence" (the finding's
// rows as tables, each figure with its source and as-on date, the tests it rests on last), "Edit" (the text only: the
// finding ids and the evidence fingerprint are kept; an edit whose evidence changed says so and offers the engine's text
// back) and the tick "in the deck". Every string is the view-model's (views/cio-pages-vm.ts): no arithmetic here.

import type { CioEvidenceVM, CioItemVM, CioPage1VM } from '../../views/cio-pages-vm.ts';
import { CIO_STALE } from '../../views/cio-pages-vm.ts';
import { Chip, Group } from './group.tsx';

/** An item of any CIO page (page 1, or a supporting page's CIO reading, W-211): its kind is only a class name here. */
export type CioItemLike = Omit<CioItemVM, 'kind'> & { kind: string };
export type CioFns = {
  onSave: (item: CioItemLike, text: string) => void;
  onRevert: (item: CioItemLike) => void;
  onTick: (item: CioItemLike, on: boolean) => void;
  onEvidence: (item: CioItemLike, open: boolean) => void;
};

function Table({ id, caption, head, rows }: { id: string; caption: string; head: string[]; rows: string[][] }) {
  if (rows.length === 0) return null;
  return (
    <div class="table-scroll" tabIndex={0} role="region" aria-labelledby={`${id}-caption`}>
      <table class="data cio-table" id={id}>
        <caption id={`${id}-caption`}>{caption}</caption>
        <thead><tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={`${i}:${r[0]}`}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function CioEvidence({ ev, n }: { ev: CioEvidenceVM; n: string }) {
  // W-205 round 5: plain labels, bases, sources and dates; the tests' and figures' ids only as data attributes (traceability)
  return (
    <div class="cio-evidence" id={`cio-evidence-${n}`} data-tests={ev.ids.tests.join(' ')} data-figures={ev.ids.figures.join(' ')}>
      <Table id={`cio-ev-funds-${n}`} caption="The funds behind it" head={['Fund', 'Value', 'Share of the portfolio']} rows={ev.funds.map((f) => [f.label, f.value, f.share])} />
      <Table id={`cio-ev-pairs-${n}`} caption="Pairs of funds and their overlap" head={['Fund', 'Fund', 'Holdings in common', 'Companies in common']} rows={ev.pairs.map((p) => [p.a, p.b, p.overlap, p.common])} />
      <Table id={`cio-ev-companies-${n}`} caption="Companies held through more than one holding" head={['Company', 'Held through', 'Combined exposure']} rows={ev.companies.map((c) => [c.label, c.routes, c.value])} />
      <Table id={`cio-ev-contrib-${n}`} caption="Each fund's contribution to the combined exposure" head={['Company', 'Through', 'Amount', 'Share of the company\'s exposure']} rows={ev.contributions.map((c) => [c.company, c.fund, c.value, c.share])} />
      <Table id={`cio-ev-holdings-${n}`} caption="The holdings behind it" head={['Holding', 'Value', 'Share of the portfolio', 'Plan', 'Distributor']} rows={ev.holdings.map((h) => [h.name, h.value, h.share, h.plan, h.distributor])} />
      <Table id={`cio-ev-figures-${n}`} caption="The figures, what they are read on, and where they come from" head={['Figure', 'Value', 'Read on', 'Source', 'Data as of']} rows={ev.figures.map((f) => [f.label, f.value, f.base, f.source, f.asOf])} />
      {ev.more.length > 0 ? <ul class="note-list" id={`cio-ev-more-${n}`}>{ev.more.map((s, i) => <li key={`${i}:${s}`}>{s}</li>)}</ul> : null}
      <p class="field-help cio-basis" id={`cio-basis-${n}`}>{ev.basis}</p>
    </div>
  );
}

export function CioItem({ item, n, numbered, fns, shown, evidence = true, tick = true }: { item: CioItemLike; n: string; numbered: boolean; fns: CioFns; shown: boolean;
  /** CR-0052: false on a page that no deck prints (no "In the deck") */ tick?: boolean;
  /** W-232: false where the page data carries no evidence for the line (no "Show evidence") */ evidence?: boolean }) {
  // the evidence is built and drawn only while "Show evidence" is open (its tables are the costly part of the page)
  return (
    <li class={`cio-item cio-${item.kind}`} id={`cio-item-${n}`} data-key={item.key}>
      <p class="cio-text" id={`cio-text-${n}`}>
        {item.text}
        {item.tag ? <> <span class="cio-tag">{item.tag}</span></> : null}
      </p>
      {item.edit
        ? (
          <p class="cio-edit-note" id={`cio-edit-note-${n}`}>
            <span class="muted">{`Edited by the analyst (saved ${item.edit.editedAt}).`}</span>
            {item.edit.stale ? <> <Chip tone="crit">{CIO_STALE}</Chip></> : null}{' '}
            <button type="button" class="btn btn-small" id={`cio-revert-${n}`} onClick={() => fns.onRevert(item)}>Back to the engine's text</button>
          </p>
        )
        : null}
      <div class="cio-controls">
        {tick ? (
          <label class="cio-tick">
            <input type="checkbox" id={`cio-tick-${n}`} checked={item.inDeck} onChange={(e) => fns.onTick(item, (e.currentTarget as HTMLInputElement).checked)} />
            {' In the deck'}
          </label>
        ) : null}
        {evidence ? (
          <details class="cio-more" id={`cio-show-${n}`} open={shown} onToggle={(e) => fns.onEvidence(item, (e.currentTarget as HTMLDetailsElement).open)}>
            <summary>Show evidence</summary>
            {shown ? <CioEvidence ev={item.evidence} n={n} /> : null}
          </details>
        ) : null}
        <details class="cio-more obs-editor" id={`cio-editor-${n}`}>
          <summary>Edit</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const box = (e.currentTarget as HTMLFormElement).elements.namedItem('text') as HTMLTextAreaElement | null;
              if (box) fns.onSave(item, box.value);
            }}
          >
            <label class="field-label" for={`cio-textarea-${n}`}>{`The text of this ${numbered ? 'item' : 'line'} (its evidence and figures do not change)`}</label>
            <textarea id={`cio-textarea-${n}`} name="text" class="obs-textarea" rows={4} key={item.text} defaultValue={item.text} />
            <div class="actions"><button type="submit" class="btn btn-small" id={`cio-save-${n}`}>Save the text</button></div>
          </form>
        </details>
      </div>
    </li>
  );
}

export function CioPage1({ vm, scopeLabel, fns, open = {} }: { vm: CioPage1VM; scopeLabel: string; fns: CioFns; open?: Readonly<Record<string, true>> }) {
  return (
    <Group id="group-cio-page1" title={vm.title} note={scopeLabel}>
      {vm.sections.map((s) => {
        const List = s.kind === 'attention' ? 'ol' : 'ul';
        return (
          <section key={s.kind} class="cio-part" id={`cio-part-${s.kind}`} aria-labelledby={`cio-part-${s.kind}-h`}>
            <h4 id={`cio-part-${s.kind}-h`}>{s.heading}</h4>
            <List class={`cio-items cio-items-${s.kind}`}>
              {s.items.map((it, i) => <CioItem key={`${i}:${it.key}`} item={it} n={`${s.kind}-${i + 1}`} numbered={s.kind === 'attention'} fns={fns} shown={open[it.key] === true} />)}
            </List>
          </section>
        );
      })}
    </Group>
  );
}
