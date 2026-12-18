// covers: U-55 D-024 (the release channel)
// W-189: scripts/build.mjs --channel preview|release. The default is preview and its page is the one the build gave before
// (the template untouched, "preview" in build-info); a release page is the same page without the banner and the subtitle,
// titled "Centricity Portfolio Review", "release" in build-info; the scripts, CSP and build id are the same; any other
// channel is refused, by the function and on the command line. check-next --channel release checks a release page.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { buildNext, channelOf, CHANNELS, releaseTemplate, RELEASE_EDITS } from '../../scripts/build.mjs';
import { checkBuiltPage, parseHtml, readScreenerUrl, textNodes } from '../../scripts/validation/check-next.mjs';
import { ROOT, NEEDS_BUILD, failures } from './helpers.mjs';
import fs from 'node:fs';

const SCREENER = readScreenerUrl(path.join(ROOT, 'app/src/config/links.json'));
const TEMPLATE = fs.readFileSync(path.join(ROOT, 'app/index.template.html'), 'utf8').replace(/\r\n/g, '\n');

function dataBlock(html, id) {
  const block = parseHtml(html).raw.find((r) => r.tag.attrs.some((a) => a.name === 'id' && a.value === id));
  return JSON.parse(block.content);
}

describe('the channel option (no toolchain needed)', () => {
  test('preview is the default; only preview and release are channels', () => {
    assert.deepEqual(CHANNELS, ['preview', 'release']);
    assert.equal(channelOf(undefined), 'preview');
    assert.equal(channelOf('preview'), 'preview');
    assert.equal(channelOf('release'), 'release');
    for (const bad of ['', 'Release', 'final', 'prod', null, 1, ['release']]) {
      assert.throws(() => channelOf(bad), /the channel must be preview or release/, String(bad));
    }
  });

  test('releaseTemplate: no banner, no subtitle, the title without "preview"; the rest of the template unchanged', () => {
    const out = releaseTemplate(TEMPLATE);
    assert.ok(!out.includes('preview-banner') && !out.includes('app-subtitle'));
    assert.match(out, /<title>Centricity Portfolio Review<\/title>/);
    const said = textNodes(out, parseHtml(out)).filter((n) => /preview|not for client use|being built|not available yet/i.test(n.text));
    assert.deepEqual(said, []);
    // Only the three edits: put back, the template again.
    let back = out.replace('<title>Centricity Portfolio Review</title>', '<title>Portfolio Review preview</title>');
    back = back.replace('<span class="app-title">Centricity Portfolio Review</span>', '$&<span class="app-subtitle">New application preview</span>');
    back = back.replace('<header class="app-header">\n', () => `<header class="app-header">\n${TEMPLATE.match(/^<p class="preview-banner".*\n/m)[0]}`);
    assert.equal(back, TEMPLATE);
    assert.equal(RELEASE_EDITS.length, 3);
  });

  test('releaseTemplate refuses a template where an edit matches no place, or two', () => {
    assert.throws(() => releaseTemplate(TEMPLATE.replace('<title>Portfolio Review preview</title>', '<title>Other</title>')), /title edit must match exactly once, it matches 0/);
    assert.throws(() => releaseTemplate(TEMPLATE.replace('<span class="app-subtitle">New application preview</span>', '$&$&')), /subtitle edit must match exactly once, it matches 2/);
    const banner = TEMPLATE.match(/^<p class="preview-banner".*\n/m)[0];
    assert.throws(() => releaseTemplate(TEMPLATE.replace(banner, '')), /banner edit must match exactly once, it matches 0/);
  });

  test('the command line refuses a bad channel, or none, before building anything', () => {
    for (const args of [['--channel', 'final'], ['--channel', 'Release'], ['--channel']]) {
      const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/build.mjs'), ...args, '--out', 'never-written.html'], { encoding: 'utf8', cwd: ROOT });
      assert.equal(r.status, 2, args.join(' '));
      assert.match(r.stderr, /--channel must be preview or release/);
    }
    assert.ok(!fs.existsSync(path.join(ROOT, 'never-written.html')));
    const h = spawnSync(process.execPath, [path.join(ROOT, 'scripts/build.mjs'), '--help'], { encoding: 'utf8', cwd: ROOT });
    assert.match(h.stdout, /--channel preview\|release/);
  });
});

describe('the two channels built (needs npm ci)', { skip: NEEDS_BUILD }, () => {
  let preview;
  let release;
  before(async () => { [preview, release] = await Promise.all([buildNext(), buildNext({ channel: 'release' })]); });

  test('the default build is the preview build, byte for byte; a bad channel is refused', async () => {
    const named = await buildNext({ channel: 'preview' });
    assert.equal(named.html, preview.html);
    assert.equal(dataBlock(preview.html, 'build-info').channel, 'preview');
    await assert.rejects(buildNext({ channel: 'final' }), /the channel must be preview or release/);
  });

  test('the release page is the preview page with the three template edits and "release" in build-info, nothing else', () => {
    assert.equal(dataBlock(release.html, 'build-info').channel, 'release');
    assert.equal(release.manifest.buildId, preview.manifest.buildId, 'the same scripts, so the same build id');
    assert.equal(release.manifest.csp, preview.manifest.csp);
    assert.deepEqual(release.manifest, preview.manifest);
    const expected = releaseTemplate(preview.html).replace('"channel":"preview"', '"channel":"release"');
    assert.equal(release.html, expected);
  });

  test('check-next: the release page passes as a release, fails as a preview; the preview page fails as a release', () => {
    assert.deepEqual(failures(checkBuiltPage(Buffer.from(release.html), { screenerUrl: SCREENER, channel: 'release' })), []);
    assert.deepEqual(failures(checkBuiltPage(Buffer.from(preview.html), { screenerUrl: SCREENER })), []);
    assert.ok(failures(checkBuiltPage(Buffer.from(release.html), { screenerUrl: SCREENER })).some((m) => /the banner/.test(m)));
    const wrong = failures(checkBuiltPage(Buffer.from(preview.html), { screenerUrl: SCREENER, channel: 'release' }));
    assert.ok(wrong.some((m) => /has no banner/.test(m)) && wrong.some((m) => /says preview/.test(m)) && wrong.some((m) => /"release" in its build-info/.test(m)), wrong.join('; '));
  });

  test('the release page: no static text, title or attribute says preview', () => {
    const { tags } = parseHtml(release.html);
    const attrs = tags.filter((t) => t.kind === 'start').flatMap((t) => (t.attrs ?? []).map((a) => `${t.name} ${a.name}=${a.value}`));
    // The stylesheet keeps the .preview-banner rule (no element uses it); "id"/"class" names are not text.
    const said = attrs.filter((a) => /preview|not for client use/i.test(a) && !/^(?:\w+) (?:id|class)=/.test(a));
    assert.deepEqual(said, []);
    assert.ok(!/id="preview-banner"|class="app-subtitle"/.test(release.html));
    assert.match(release.html, /<title>Centricity Portfolio Review<\/title>/);
  });
});
