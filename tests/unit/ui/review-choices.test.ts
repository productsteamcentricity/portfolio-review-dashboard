// covers: CR-0037 U-17 L13
// The two choices of section 1 once the base file is read (ui/components/review-choices.tsx): the names of the file and a typed one, and
// the risk profile, each starting on nothing; section 2 without a profile shows the same choice and no band, actual or verdict.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { IPS_PROFILES } from '../../../app/src/engine/ips.ts';
import { NO_PROFILE_LINE, NO_PROFILE_OPTION } from '../../../app/src/views/profile-choice.ts';

const UI = path.join(REPO, 'app', 'src', 'ui', 'components');

test('the profile list starts on "Select a risk profile"; a pick gives its index, the first line none', async () => {
  const { ProfileSelect } = await loadTsx(path.join(UI, 'review-choices.tsx')) as { ProfileSelect: (p: Record<string, unknown>) => { props: Record<string, unknown> } };
  const picked: unknown[] = [];
  const sel = ProfileSelect({ id: 'x', value: null, onPick: (i: unknown) => picked.push(i) });
  assert.equal(sel.props['value'], '');
  const r = render(h(ProfileSelect as never, { id: 'x', value: null, onPick: () => undefined } as never));
  for (const t of [NO_PROFILE_OPTION, ...IPS_PROFILES]) assert.ok(r.text.includes(t), t);
  const change = sel.props['onChange'] as (e: unknown) => void;
  change({ currentTarget: { value: '2' } });
  change({ currentTarget: { value: '' } });
  assert.deepEqual(picked, [2, null]);
});

test('section 2 with no profile: the choice and one line, no table', async () => {
  const { IpsNoProfile } = await loadTsx(path.join(UI, 'ips-table.tsx')) as { IpsNoProfile: unknown };
  const r = render(h(IpsNoProfile as never, { onPick: () => undefined } as never));
  assert.ok(r.text.includes(NO_PROFILE_LINE) && r.text.includes(NO_PROFILE_OPTION));
  assert.ok(!r.elements.some((e) => /^table/.test(e)));
});
