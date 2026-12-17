// The as-on date of the review (U-05). D216 (the Moderator's decision under the owner's delegation, 17 Dec 2026; he can overturn
// it): accepting a base file fills an empty box, in sight of the analyst, with the file's latest valuation date, else today's
// date, as the current dashboard opens with today's date. A date the analyst clears is not set again, and the review stays blocked until one is
// set: no calculation ever falls back to a date (KI-087).

import { dayToIso, parseDayText } from '../../engine/dates.ts';
import { Chip } from './group.tsx';

export function AsOnInput({ day, onChange }: { day: number | null; onChange: (day: number | null) => void }) {
  return (
    <div class="field">
      <label for="as-on-date">As-on date of the review</label>
      <input id="as-on-date" type="date" value={day === null ? '' : dayToIso(day)} aria-describedby="as-on-help"
        onChange={(e) => {
          const text = (e.currentTarget as HTMLInputElement).value;
          onChange(text === '' ? null : parseDayText(text));
        }} />
      <p class="field-help" id="as-on-help">
        {day === null
          ? <Chip tone="crit">Not set: exports are blocked until the date is set</Chip>
          : 'The date the holdings are valued at; it goes on the slides, the workbook and the file names. An empty box is filled when the file is accepted, with the file\'s latest valuation date, else today\'s date: change it if the portfolio is of another day.'}
      </p>
    </div>
  );
}
