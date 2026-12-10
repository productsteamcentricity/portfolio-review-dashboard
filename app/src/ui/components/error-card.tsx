// U-56 (M13): the boundary around a section's content and the card it shows when the content throws, while drawing or in
// an effect. Only the section's content is inside the boundary: the review bar, the section's heading and the navigation
// stay, and the other sections are untouched. The boundary tells the store (onError), so the downloads are blocked while
// the section is in error, and tells it again when the section shows without error (onShown). The card prints
// views/error-card.ts's strings; the error's message is a text node, never markup.

import { Component } from 'preact';
import type { ComponentChildren } from 'preact';
import type { SectionErrorRecord } from '../../views/error-card.ts';
import { errorCardOf, sectionErrorOf } from '../../views/error-card.ts';

export function ErrorCard({ error, onTryAgain }: { error: SectionErrorRecord; onTryAgain: () => void }) {
  const card = errorCardOf(error);
  const headingId = `error-card-${error.sectionId}-title`;
  return (
    <div class="error-card" id={`error-card-${error.sectionId}`} role="alert" aria-labelledby={headingId}>
      <h3 id={headingId}>{card.heading}</h3>
      <p>{card.sentence}</p>
      <p class="error-card-message">Error: <code>{card.message}</code></p>
      <p class="error-card-rest">{card.rest}</p>
      <button type="button" class="btn btn-small" id={`error-card-${error.sectionId}-retry`} onClick={onTryAgain}>{card.retry}</button>
    </div>
  );
}

export type BoundaryProps = {
  section: { id: string; n: number | null; title: string };
  onError: (e: SectionErrorRecord) => void;
  onShown: (sectionId: string) => void;
  /** W-51b: a new value (a new accepted review, AppState.reviewSerial) resets a boundary in error; a failed review keeps it. */
  resetToken: number;
  children: ComponentChildren;
};

/** Keyed by the section id where it is used, so opening another section and coming back draws the content again. */
export class SectionBoundary extends Component<BoundaryProps, { error: SectionErrorRecord | null }> {
  override state: { error: SectionErrorRecord | null } = { error: null };
  /** Set at once when a child throws: componentDidMount of the same pass must not report the section as shown. */
  private failed = false;

  override componentDidCatch(err: unknown): void {
    this.failed = true;
    const error = sectionErrorOf(this.props.section, err);
    this.setState({ error });
    this.props.onError(error);
  }

  override componentDidMount(): void {
    if (!this.failed) this.props.onShown(this.props.section.id);
  }

  /** W-51b: draws the content again; if the cause still stands, the card comes back. */
  tryAgain = (): void => {
    this.failed = false;
    this.setState({ error: null });
  };

  override componentDidUpdate(prevProps: BoundaryProps, prevState: { error: SectionErrorRecord | null }): void {
    if (prevProps.resetToken !== this.props.resetToken && this.state.error) {
      this.tryAgain();
      return;
    }
    // the content drew again without error after a reset: the section shows
    if (prevState.error && !this.state.error && !this.failed) this.props.onShown(this.props.section.id);
  }

  override render() {
    return this.state.error ? <ErrorCard error={this.state.error} onTryAgain={this.tryAgain} /> : this.props.children;
  }
}
