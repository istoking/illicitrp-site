#!/usr/bin/env node
/* Builds /search_index.json and /docs/_search.json from the site's HTML + data files.
   - Adds stable ids to h2/h3 headings inside <main> so results can deep-link.
   - Indexes each page plus each h2/h3 section, changelog entries, and announcements.
   Run from the repo root: node scripts/build-search-index.mjs
*/
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['.git', 'node_modules', 'scripts', 'assets', '.playwright-mcp']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) {
      if (entry.name !== '.well-known') continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full, out);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) {
      out.push(full);
    }
  }
  return out;
}

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–',
  hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', copy: '©', rarr: '→', times: '×', middot: '·'
};

function decodeEntities(s) {
  return String(s || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

function toText(html) {
  return decodeEntities(
    String(html || '')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|li|td|th|tr|div|h[1-6]|section|article|details|summary)>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  ).replace(/\s+/g, ' ').trim();
}

function slugify(s) {
  return toText(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'section';
}

function truncate(s, max = 220) {
  s = String(s || '').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,.;:\s]+$/, '') + '…';
}

function urlFor(rel) {
  rel = rel.split(path.sep).join('/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return '/' + rel.slice(0, -'index.html'.length);
  return '/' + rel;
}

function categoryFor(url) {
  if (url === '/') return 'Home';
  if (url.startsWith('/docs/sops/')) return 'SOPs';
  if (url.startsWith('/sops/')) return 'SOPs';
  if (url.startsWith('/docs/')) return 'Docs';
  if (url.startsWith('/handbook/')) return 'Handbook';
  if (url.startsWith('/applications/')) return 'Applications';
  if (url.startsWith('/changelog/') || url.startsWith('/announcements/')) return 'Updates';
  if (url.startsWith('/downloads/') || url.startsWith('/status/')) return 'Resources';
  return 'General';
}

function ensureHeadingIds(mainHtml) {
  const used = new Set();
  for (const m of mainHtml.matchAll(/<h[1-3]\b[^>]*\bid=["']([^"']+)["']/gi)) used.add(m[1]);
  return mainHtml.replace(/<(h[23])(\b[^>]*)>([\s\S]*?)<\/\1>/gi, (full, tag, attrs, inner) => {
    if (/\bid\s*=/i.test(attrs)) return full;
    let base = slugify(inner);
    let id = base;
    let n = 2;
    while (used.has(id)) { id = `${base}-${n++}`; }
    used.add(id);
    return `<${tag}${attrs} id="${id}">${inner}</${tag}>`;
  });
}

function pageTitle(html, rel) {
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const main = mainMatch ? mainMatch[1] : '';
  const h1 = main.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1) {
    const t = toText(h1[1]);
    if (t) return t;
  }
  const title = html.match(/<title>([\s\S]*?)<\/title>/i);
  if (title) return decodeEntities(title[1]).split(/\s[—|–-]\s/)[0].trim();
  return path.basename(rel, '.html');
}

const files = walk(ROOT).sort();
const entries = [];
let changed = 0;

for (const full of files) {
  const rel = path.relative(ROOT, full);
  const url = urlFor(rel);
  if (url === '/404.html' || url === '/search/' || url.startsWith('/search/')) continue;
  const isDocsMirror = url.startsWith('/docs/sops/');
  let html = fs.readFileSync(full, 'utf8');
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (!mainMatch) continue;
  const originalMain = mainMatch[1];
  const main = ensureHeadingIds(originalMain);
  if (main !== originalMain) {
    const nextHtml = html.slice(0, mainMatch.index) + mainMatch[0].replace(originalMain, main) + html.slice(mainMatch.index + mainMatch[0].length);
    fs.writeFileSync(full, nextHtml);
    changed++;
    html = nextHtml;
  }
  if (isDocsMirror) continue;

  const category = categoryFor(url);
  const pTitle = pageTitle(html, rel);
  const headingRe = /<(h[23])\b[^>]*\bid=["']([^"']+)["'][^>]*>([\s\S]*?)<\/\1>/gi;
  const headings = [];
  let hm;
  while ((hm = headingRe.exec(main))) {
    headings.push({ level: hm[1].toLowerCase(), id: hm[2], title: toText(hm[3]), start: hm.index, end: hm.index + hm[0].length });
  }

  const rootText = toText(headings.length ? main.slice(0, headings[0].start) : main);
  const rootSnippet = truncate(rootText, 240) || truncate(toText(main), 240);
  entries.push({ title: pTitle, url, snippet: rootSnippet, category, page: pTitle, section: false });

  for (let i = 0; i < headings.length; i++) {
    const h = headings[i];
    if (!h.title) continue;
    const nextStart = i + 1 < headings.length ? headings[i + 1].start : main.length;
    const body = toText(main.slice(h.end, nextStart));
    const snippet = truncate(body, 240) || `${pTitle} — ${h.title}`;
    entries.push({
      title: h.title,
      url: `${url}#${h.id}`,
      snippet,
      category,
      page: pTitle,
      section: h.level === 'h3' ? 'Subsection' : 'Section'
    });
  }
}

/* Changelog entries as searchable updates */
try {
  const cl = JSON.parse(fs.readFileSync(path.join(ROOT, 'changelog', 'data.json'), 'utf8'));
  if (Array.isArray(cl)) {
    for (const it of cl) {
      if (!it || !it.title) continue;
      const details = Array.isArray(it.details) ? it.details.join(' ') : '';
      entries.push({
        title: it.title,
        url: '/changelog/',
        snippet: truncate(`${it.date || ''} · ${it.type || 'Update'} — ${details}`, 260),
        category: 'Updates',
        page: 'Changelog',
        section: 'Changelog entry'
      });
    }
  }
} catch (e) { console.warn('changelog data skipped:', e.message); }

/* Announcements as searchable updates */
try {
  const an = JSON.parse(fs.readFileSync(path.join(ROOT, 'announcements', 'data.json'), 'utf8'));
  if (Array.isArray(an)) {
    for (const it of an) {
      if (!it || !it.title) continue;
      entries.push({
        title: it.title,
        url: '/announcements/',
        snippet: truncate(`${it.date || ''} · ${it.type || 'Announcement'} — ${it.body || ''}`, 260),
        category: 'Updates',
        page: 'Announcements',
        section: 'Announcement'
      });
    }
  }
} catch (e) { console.warn('announcement data skipped:', e.message); }

/* Deduplicate by url + title */
const seen = new Set();
const finalEntries = entries.filter(e => {
  const key = `${e.url}|${e.title}|${e.snippet}`;
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
});

fs.writeFileSync(path.join(ROOT, 'search_index.json'), JSON.stringify(finalEntries, null, 2) + '\n');

/* Docs search: docs pages + SOPs mapped into /docs/sops/ mirrors */
const docsEntries = finalEntries
  .filter(e => e.category === 'Docs' || e.category === 'SOPs')
  .map(e => {
    let url = e.url;
    if (e.category === 'SOPs') url = url.replace(/^\/sops\//, '/docs/sops/');
    return { title: e.page === e.title ? e.title : `${e.title}`, url, snippet: e.snippet };
  });
fs.writeFileSync(path.join(ROOT, 'docs', '_search.json'), JSON.stringify(docsEntries, null, 2) + '\n');

const byCat = {};
for (const e of finalEntries) byCat[e.category] = (byCat[e.category] || 0) + 1;
console.log(`Indexed ${finalEntries.length} entries across ${files.length} HTML files (${changed} files received heading ids).`);
console.log('By category:', JSON.stringify(byCat));
console.log(`Docs search entries: ${docsEntries.length}`);
