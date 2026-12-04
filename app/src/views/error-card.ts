// The error card of a section (U-56; architecture §16; roadmap M13 "visible error cards"). The live page logs a section's
// render error to the console and leaves the section blank (inventory U-56); here the section shows a card instead: its
// number and title, a plain sentence, the error's own message as text, and a line saying the rest of the page still works.
// The error is not a validation result: it never joins the review's results or the catalogue's. While a section is in
// error the deck and workbook downloads are blocked and name it (views/validation-panel.ts exportGate). Pure: the
// component (ui/components/error-card.tsx) prints these strings and computes nothing.
//
// The documents give no wording: every sentence below is a default awaiting the owner (ERROR_CARD_WORDING).

import { plainText } from './format.ts';

/** Where the card's sentences come from. */
export const ERROR_CARD_WORDING = 'default awaiting the owner' as const;

/** The longest error message shown on the card (characters); a longer one is cut and says so. Default awaiting the owner. */
export const ERROR_MESSAGE_MAX = 300;

/** A section that failed to show: its id, number and title, and the error's message (plain text). */
export type SectionErrorRecord = { sectionId: string; n: number; title: string; message: string };

export type ErrorCardVM = {
  heading: string;
  sentence: string;
  /** The error's message, as text (printed as a text node, so never read as markup). */
  message: string;
  rest: string;
  /** W-51b: the label of the button that draws the section again. */
  retry: string;
};

/** The message of anything thrown, as one line of plain text, cut at ERROR_MESSAGE_MAX characters. */
export function errorMessageOf(err: unknown): string {
  let raw: string;
  if (err instanceof Error) raw = err.message;
  else {
    try {
      raw = String(err);
    } catch {
      raw = 'an error that cannot be printed';
    }
  }
  const text = plainText(raw);
  if (text === '') return 'no message given';
  return text.length > ERROR_MESSAGE_MAX ? `${text.slice(0, ERROR_MESSAGE_MAX)} (message cut)` : text;
}

export function sectionErrorOf(section: { id: string; n: number; title: string }, err: unknown): SectionErrorRecord {
  return { sectionId: section.id, n: section.n, title: section.title, message: errorMessageOf(err) };
}

export function errorCardOf(e: SectionErrorRecord): ErrorCardVM {
  return {
    heading: `Section ${e.n}, ${e.title}, could not be shown`,
    sentence: 'Something went wrong while this section was drawn, so its content is not shown. The deck and workbook downloads are blocked while it stands. Press Try again to draw it again; a new accepted review also draws it again.',
    message: e.message,
    rest: 'The rest of the page still works: the other sections and the review are not affected.',
    retry: 'Try again',
  };
}

/** The reason the downloads give while a section is in error. */
export function sectionErrorReason(e: SectionErrorRecord): string {
  return `Section ${e.n}, ${e.title}, could not be shown (an error on the page), so the files are not produced until it shows again.`;
}
