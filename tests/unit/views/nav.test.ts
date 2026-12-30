// covers: U-02 U-57 BR-4.1 BR-3.10
// The navigation of the page (W-113, proof piece). The navigation is static HTML written by scripts/build.mjs (navHtml,
// screenerHtml, validateScreenerUrl) from app/src/config/sections.json and links.json; App.tsx exports SECTIONS and
// sectionFromHash and hooks the links. Already covered and NOT repeated here: tests/next/shell.test.mjs (the nine
// sections in order with their names, the one remote URL, the built tabs "<n> <title>", the link in the masthead with
// target and rel) and tests/next/check-next.test.mjs (the allow-list). What is new: the writers on synthetic input, the
// address-to-section function, the five rules of the screener URL on bad links, BR-4.1 (no module imports links.json) and
// BR-3.10 (nine tabs in order; every legacy tab's successor is named in the parity matrix). Every expected value is worked
// out by hand in the comment of its test. Matrix shortfall (record line, not a failure): the matrix names ui/nav.tsx and
// ui/app.tsx; neither file exists: the navigation is written by scripts/build.mjs and hooked in ui/App.tsx.
// Independent of the time zone (no date is read).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx } from '../../helpers/render-tsx.ts';
import { navHtml, screenerHtml, validateScreenerUrl } from '../../../scripts/build.mjs';

type Section = { n: number; id: string; title: string };
type AppModule = { SECTIONS: readonly Section[]; sectionFromHash: (hash: string) => Section | null };
const app = async (): Promise<AppModule> => (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'App.tsx'))) as unknown as AppModule;
const readJson = (rel: string): any => JSON.parse(fs.readFileSync(path.join(REPO, rel), 'utf8'));
const NINE_IDS = ['uploads', 'overview', 'observations', 'analytics', 'holdings', 'rebalancing', 'taxation', 'market-updates', 'annexure'];

describe('navHtml on three synthetic sections (U-02)', () => {
  // Three sections, the second with HTML and an ampersand in its title, the third with a double quote:
  //   1 "First" id alpha; 2 "Second & <b>Third</b>" id beta-two; 3 "Say "hi"" id gamma.
  // By hand: three <li> (one per section), each with one <a>; href is "#" + id; data-section is the id; the accessible
  // name is "<n> <title>" with one space; & becomes &amp;, < becomes &lt;, > becomes &gt;, " becomes &quot;.
  const sections = [
    { n: 1, id: 'alpha', title: 'First' },
    { n: 2, id: 'beta-two', title: 'Second & <b>Third</b>' },
    { n: 3, id: 'gamma', title: 'Say "hi"' },
  ];
  const html: string = navHtml(sections);

  test('three list items, each one link with href "#<id>" and data-section "<id>", in the order given', () => {
    assert.equal((html.match(/<li>/g) ?? []).length, 3);
    assert.equal((html.match(/<a /g) ?? []).length, 3);
    assert.deepEqual([...html.matchAll(/<a href="([^"]*)"/g)].map((m) => m[1]), ['#alpha', '#beta-two', '#gamma']);
    assert.deepEqual([...html.matchAll(/data-section="([^"]*)"/g)].map((m) => m[1]), ['alpha', 'beta-two', 'gamma']);
  });

  test('the accessible name is "<n> <title>" and the visible text carries the number, a space, the title', () => {
    assert.deepEqual([...html.matchAll(/aria-label="([^"]*)"><span/g)].map((m) => m[1]), [
      '1 First',
      '2 Second &amp; &lt;b&gt;Third&lt;/b&gt;',
      '3 Say &quot;hi&quot;',
    ]);
    assert.ok(html.includes('<span class="nav-num">1</span> <span class="nav-label">First</span></a>'));
  });

  test('HTML in a title is escaped: no tag of the title survives, no raw quote breaks an attribute', () => {
    assert.ok(!html.includes('<b>'), 'the title\'s <b> is text, not a tag');
    assert.ok(html.includes('Second &amp; &lt;b&gt;Third&lt;/b&gt;</span>'));
    assert.ok(html.includes('Say &quot;hi&quot;</span>'));
    // the nav is the landmark "Sections" holding an ordered list labelled by its heading
    assert.ok(html.startsWith('<nav class="app-nav" aria-label="Sections">'));
    assert.ok(html.includes('<ol class="nav-sections" aria-labelledby="nav-heading">'));
    assert.ok(html.endsWith('</ol>\n</nav>'));
  });

  test('no section gives no list item (not a made-up tab)', () => {
    assert.equal(((navHtml([]) as string).match(/<li>/g) ?? []).length, 0);
  });
});

describe('sectionFromHash and SECTIONS (App.tsx, U-02)', () => {
  test('SECTIONS is sections.json, nine, numbered 1 to 9 in the fixed order of the brief', async () => {
    const { SECTIONS } = await app();
    // by hand: the nine ids in the order of docs/PRD.md section 3
    assert.deepEqual(SECTIONS.map((s) => s.id), NINE_IDS);
    assert.deepEqual(SECTIONS.map((s) => s.n), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.deepEqual(SECTIONS, readJson('app/src/config/sections.json').sections);
  });

  test('"#overview" is the second section; every section is found by its own hash', async () => {
    const { SECTIONS, sectionFromHash } = await app();
    assert.equal(sectionFromHash('#overview')?.n, 2);
    assert.equal(sectionFromHash('#overview')?.title, 'Portfolio overview');
    NINE_IDS.forEach((id, i) => assert.equal(sectionFromHash(`#${id}`), SECTIONS[i]));
  });

  test('an unknown hash, an empty one, a bare "#", another case and a malformed escape name no section', async () => {
    const { sectionFromHash } = await app();
    for (const hash of ['#unknown', '', '#', '#Overview', '#overview ', '#%E0%A4%A', '#%']) {
      assert.equal(sectionFromHash(hash), null, JSON.stringify(hash));
    }
    // CR-0069: the two links at the top of section 7 lead to blocks of that section: the section shown stays, the page scrolls
    for (const hash of ['#group-cg-realised', '#group-cg-sales']) assert.equal(sectionFromHash(hash), null, hash);
  });

  test('an encoded hash is decoded: "#%6Fverview" is "#overview" ("%6F" is the letter o, 0x6F), "#market%2Dupdates" is "#market-updates"', async () => {
    const { sectionFromHash } = await app();
    assert.equal(sectionFromHash('#%6Fverview')?.id, 'overview');
    assert.equal(sectionFromHash('#market%2Dupdates')?.id, 'market-updates'); // "%2D" is "-", 0x2D
  });
});

describe('the MF Screener link (U-57, D-027)', () => {
  const link = readJson('app/src/config/links.json').mfScreener;
  const html: string = screenerHtml(link);

  test('one link: href the https URL of the brief, new tab, noopener noreferrer, the aria-label and title of links.json', () => {
    assert.equal((html.match(/<a /g) ?? []).length, 1);
    assert.equal(link.url, 'https://centricity-mf-dashboard.pages.dev/');
    assert.ok(html.includes(`href="${link.url}" target="_blank" rel="noopener noreferrer"`));
    assert.ok(link.ariaLabel.length > 0 && link.title.length > 0);
    assert.ok(html.includes(`aria-label="${link.ariaLabel}"`));
    assert.ok(html.includes(`title="${link.title}"`));
    assert.ok(html.startsWith('<nav class="app-tools" aria-label="MF Screener">'));
    // the visible name is the label; it carries no data-section, so App.tsx's tab handling never takes it over
    assert.ok(html.includes(`>${link.label} <span aria-hidden="true">`));
    assert.ok(!html.includes('data-section'));
  });

  test('the written URL has no query, no fragment and no credential (by hand: parse it and look at each part)', () => {
    const u = new URL(link.url);
    assert.equal(u.protocol, 'https:');
    assert.equal(u.search, '');
    assert.equal(u.hash, '');
    assert.equal(u.username + u.password, '');
    assert.ok(!link.url.includes('?') && !link.url.includes('#'));
    assert.equal(validateScreenerUrl(link.url), link.url);
  });

  test('the build refuses a bad link: http, a credential, a query (even a bare "?"), a fragment (even a bare "#"), no URL at all', () => {
    const bad = ['http://example.test/', 'https://a:b@example.test/', 'https://example.test/?x=1', 'https://example.test/?',
      'https://example.test/#top', 'https://example.test/#', 'not a url', ''];
    for (const url of bad) assert.throws(() => validateScreenerUrl(url), /links\.json/, JSON.stringify(url));
    // one message per rule, so the owner sees which rule was broken
    assert.throws(() => validateScreenerUrl('http://example.test/'), /must use https/);
    assert.throws(() => validateScreenerUrl('https://a:b@example.test/'), /credential/);
    assert.throws(() => validateScreenerUrl('https://example.test/?x=1'), /query string/);
    assert.throws(() => validateScreenerUrl('https://example.test/#top'), /fragment/);
    assert.throws(() => validateScreenerUrl('not a url'), /is not a URL/);
  });

  test('a link whose label or title carries HTML is written escaped (no tag injected into the masthead)', () => {
    const out: string = screenerHtml({ url: 'https://example.test/', label: 'A <i>B</i>', ariaLabel: 'x "y"', title: 'p & q' });
    assert.ok(!out.includes('<i>'));
    assert.ok(out.includes('A &lt;i&gt;B&lt;/i&gt;'));
    assert.ok(out.includes('aria-label="x &quot;y&quot;"') && out.includes('title="p &amp; q"'));
  });
});

describe('BR-4.1: no import dependency and no state (U-57)', () => {
  const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  const code = walk(path.join(REPO, 'app', 'src')).filter((f) => /\.(?:ts|tsx|js|mjs)$/.test(f));

  test('no module under app/src imports links.json, reads the screener URL or names the host', () => {
    assert.ok(code.length > 100, 'the source tree was found');
    const hits: string[] = [];
    for (const f of code) {
      const text = fs.readFileSync(f, 'utf8');
      if (/links\.json|mfScreener|centricity-mf-dashboard|pages\.dev/.test(text)) hits.push(path.relative(REPO, f));
    }
    assert.deepEqual(hits, []);
  });

  test('the build alone reads links.json, so the link exists with no state: it is a real https <a> of the static page', () => {
    assert.match(fs.readFileSync(path.join(REPO, 'scripts', 'build.mjs'), 'utf8'), /links\.json/);
    const out: string = screenerHtml(readJson('app/src/config/links.json').mfScreener);
    assert.match(out, /<a class="nav-external" href="https:\/\/[^"]+"/);
    assert.ok(!/<button|onclick|javascript:/i.test(out));
  });

  test('App.tsx takes over only links with data-section: the screener link is left to the browser (a new tab keeps this page and its review)', () => {
    const src = fs.readFileSync(path.join(REPO, 'app', 'src', 'ui', 'App.tsx'), 'utf8');
    assert.ok(src.includes(`closest<HTMLAnchorElement>('a[data-section]')`));
    assert.ok(!/nav-external/.test(src), 'App.tsx never handles the external link');
  });
});

describe('BR-3.10: nine tabs, and every legacy tab has a named successor (the matrix)', () => {
  test('nine tabs exist, in order, each written by navHtml from sections.json', () => {
    const sections = readJson('app/src/config/sections.json').sections as Section[];
    const html: string = navHtml(sections);
    assert.deepEqual([...html.matchAll(/data-section="([^"]*)"/g)].map((m) => m[1]), NINE_IDS);
    assert.deepEqual([...html.matchAll(/aria-label="(\d) [^"]*"><span/g)].map((m) => m[1]), ['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  });

  test('each legacy tab row of the matrix (section C) names the section that succeeds it', () => {
    const matrix = fs.readFileSync(path.join(REPO, 'docs', 'new-build', '05-feature-parity-matrix.md'), 'utf8');
    const rows = new Map<string, string[]>();
    for (const line of matrix.split('\n')) {
      const cells = line.split('|').map((c) => c.trim());
      if (cells.length > 5 && /^U-\d+$/.test(cells[1]!)) rows.set(cells[1]!, cells.slice(2));
    }
    // by hand, from docs/PRD.md section 3 ("Legacy tabs mapped here"): the legacy tab, its row, the sections that may hold it
    const want: Array<[string, string, number[]]> = [
      ['U-17', 'IPS tab', [2]], ['U-18', 'Asset Allocation tab', [2]], ['U-19', 'Distributor Allocation tab', [2]],
      ['U-20', 'Client Allocation tab', [2]], ['U-21', 'AMC tab', [2]], ['U-24', 'Analytics tab', [4]],
      ['U-26', 'Overlap tab', [4]], ['U-27', 'Cost tab', [9]], ['U-28', 'Fund IRR tab', [4, 5]],
      ['U-29', 'Current vs Sample tab', [6]], ['U-30', 'MF Analysis tab', [5]], ['U-31', 'Taxation tab', [7]],
      ['U-32', 'AI Analyst tab', [6]],
    ];
    for (const [id, name, sectionsOk] of want) {
      const row = rows.get(id);
      assert.ok(row, `${id} is in the matrix`);
      assert.equal(row[0], name, `${id} is the legacy ${name}`);
      const named = [...row[1]!.matchAll(/section (\d)/g)].map((m) => Number(m[1]));
      assert.ok(named.length > 0 && named.every((n) => sectionsOk.includes(n)), `${id} names its section(s): ${row[1]}`);
    }
  });
});
