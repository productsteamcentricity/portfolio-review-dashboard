// The notes of a table or a block, folded under one line (D217, the Moderator's decision under the owner's delegation of 10 Dec
// 2026; he can overturn it): the figures read first, and how they are worked is one click away. Nothing is left out: the
// count stands on the line, and the notes stay in the page for the reader, the search and a screen reader.

import type { ComponentChildren } from 'preact';

export function NotesFold({ n, label = 'Notes', children }: { n: number; label?: string; children: ComponentChildren }) {
  if (n === 0) return null;
  return (
    <details class="notes-fold">
      <summary>{`${label} (${n})`}</summary>
      {children}
    </details>
  );
}
