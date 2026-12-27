/* IRP full-site search
   - Reads /search_index.json (built by scripts/build-search-index.mjs)
   - Supports ?q= and ?cat= URL state, live results, category filters, keyboard navigation
*/
(function () {
  'use strict';

  var CATEGORY_ORDER = ['SOPs', 'Docs', 'Handbook', 'Applications', 'Updates', 'Resources', 'Home'];
  var MAX_RESULTS = 120;

  var els = {
    form: document.getElementById('searchForm'),
    input: document.getElementById('searchInput'),
    cats: document.getElementById('searchCats'),
    status: document.getElementById('searchStatus'),
    results: document.getElementById('searchResults'),
    empty: document.getElementById('searchEmpty'),
    browse: document.getElementById('searchBrowse')
  };
  if (!els.input || !els.results) return;

  var state = {
    entries: [],
    query: '',
    cat: 'All',
    filtered: [],
    active: -1,
    error: null
  };

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function escRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function tokenize(q) {
    return String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (t) { return t.length > 0; });
  }

  function highlight(text, tokens) {
    var safe = escHtml(text);
    if (!tokens || !tokens.length) return safe;
    var uniq = tokens.filter(function (t, i, arr) { return arr.indexOf(t) === i; }).sort(function (a, b) { return b.length - a.length; });
    var re = new RegExp('(' + uniq.map(escRegExp).join('|') + ')', 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  }

  function scoreEntry(entry, tokens, phrase) {
    var title = String(entry.title || '').toLowerCase();
    var snippet = String(entry.snippet || '').toLowerCase();
    var page = String(entry.page || '').toLowerCase();
    var category = String(entry.category || '').toLowerCase();
    var haystack = title + ' ' + snippet + ' ' + page + ' ' + category;
    var score = 0;

    for (var i = 0; i < tokens.length; i++) {
      if (haystack.indexOf(tokens[i]) === -1) return 0;
    }

    if (title === phrase) score += 140;
    else if (title.indexOf(phrase) === 0) score += 80;
    else if (title.indexOf(phrase) !== -1) score += 55;

    if (snippet.indexOf(phrase) !== -1) score += 14;
    if (page.indexOf(phrase) !== -1) score += 12;

    for (var j = 0; j < tokens.length; j++) {
      var t = tokens[j];
      if (title.indexOf(t) !== -1) score += 20;
      if (page.indexOf(t) !== -1) score += 8;
      if (snippet.indexOf(t) !== -1) score += 6;
      if (category.indexOf(t) !== -1) score += 4;
    }

    // Section entries deep-link straight to the exact heading; favour them slightly.
    if (entry.section) score += 4;
    return score;
  }

  function sortScored(list) {
    return list.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var ca = CATEGORY_ORDER.indexOf(a.entry.category);
      var cb = CATEGORY_ORDER.indexOf(b.entry.category);
      if (ca < 0) ca = 99;
      if (cb < 0) cb = 99;
      if (ca !== cb) return ca - cb;
      return String(a.entry.title).localeCompare(String(b.entry.title));
    });
  }

  function syncUrl() {
    try {
      var params = new URLSearchParams();
      if (state.query.trim()) params.set('q', state.query.trim());
      if (state.cat && state.cat !== 'All') params.set('cat', state.cat);
      var qs = params.toString();
      var next = location.pathname + (qs ? '?' + qs : '');
      history.replaceState(null, '', next);
    } catch (e) { /* older browsers: ignore */ }
  }

  function renderCategories() {
    var counts = {};
    state.entries.forEach(function (e) {
      var c = e.category || 'General';
      counts[c] = (counts[c] || 0) + 1;
    });
    var cats = ['All'].concat(CATEGORY_ORDER.filter(function (c) { return counts[c]; }));
    // Keep any unexpected categories visible rather than hiding indexed content.
    Object.keys(counts).forEach(function (c) {
      if (cats.indexOf(c) === -1) cats.push(c);
    });

    els.cats.innerHTML = cats.map(function (c) {
      var count = c === 'All' ? state.entries.length : counts[c];
      var active = state.cat === c;
      return '<button type="button" class="search-chip' + (active ? ' active' : '') + '" data-cat="' + escHtml(c) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
        escHtml(c) + ' <span>' + count + '</span></button>';
    }).join('');
  }

  function renderResults() {
    var q = state.query.trim();
    var tokens = tokenize(q);
    var phrase = tokens.join(' ');

    if (state.error) {
      els.status.innerHTML = '';
      els.results.innerHTML = '';
      els.empty.hidden = false;
      els.empty.innerHTML = '<strong>Search is temporarily unavailable.</strong><span>' + escHtml(state.error) + '</span>';
      els.browse.hidden = false;
      return;
    }

    if (!q) {
      els.empty.hidden = true;
      state.active = -1;

      // A category with no query acts as a browse view for that category.
      if (state.cat !== 'All') {
        var catEntries = state.entries.filter(function (e) {
          return e.category === state.cat;
        });
        state.filtered = catEntries.slice(0, MAX_RESULTS);
        els.status.innerHTML = '<b>' + catEntries.length + '</b> entr' + (catEntries.length === 1 ? 'y' : 'ies') +
          ' in <b>' + escHtml(state.cat) + '</b>' +
          (catEntries.length > MAX_RESULTS ? ' <span>· showing the first ' + MAX_RESULTS + '</span>' : '') +
          ' <span>· type to search within them</span>';
        els.browse.hidden = true;
        els.results.innerHTML = state.filtered.map(function (e, idx) { return entryCard(e, idx, tokens); }).join('');
        return;
      }

      state.filtered = [];
      els.results.innerHTML = '';
      els.status.innerHTML = 'Type at least two characters to search <b>' + state.entries.length + '</b> indexed sections and updates.';
      els.browse.hidden = false;
      return;
    }

    var pool = state.entries.filter(function (e) {
      return state.cat === 'All' || e.category === state.cat;
    });
    var scored = [];
    for (var i = 0; i < pool.length; i++) {
      var s = scoreEntry(pool[i], tokens, phrase);
      if (s > 0) scored.push({ entry: pool[i], score: s });
    }
    sortScored(scored);
    state.filtered = scored.slice(0, MAX_RESULTS).map(function (x) { return x.entry; });
    state.active = -1;

    els.browse.hidden = true;
    els.empty.hidden = true;

    if (!state.filtered.length) {
      els.results.innerHTML = '';
      els.status.innerHTML = '';
      els.empty.hidden = false;
      var otherCats = state.cat !== 'All' && state.entries.some(function (e) {
        return scoreEntry(e, tokens, phrase) > 0;
      });
      els.empty.innerHTML =
        '<strong>No matches for “' + escHtml(q) + '”' + (state.cat !== 'All' ? ' in ' + escHtml(state.cat) : '') + '.</strong>' +
        '<span>Try fewer or shorter words, check the spelling, or search everything.</span>' +
        (otherCats ? '<button type="button" class="btn primary mini" id="searchAllCats">Search all categories</button>' : '') +
        '<div class="search-suggest"><span>Try:</span> <a href="/search/?q=whitelist">whitelist</a> <a href="/search/?q=ticket">ticket</a> <a href="/search/?q=NLR">NLR</a> <a href="/search/?q=appeal">appeal</a></div>';
      var allBtn = document.getElementById('searchAllCats');
      if (allBtn) {
        allBtn.addEventListener('click', function () {
          state.cat = 'All';
          renderCategories();
          renderResults();
          syncUrl();
        });
      }
      return;
    }

    var total = scored.length;
    els.status.innerHTML = '<b>' + total + '</b> result' + (total === 1 ? '' : 's') + ' for “' + escHtml(q) + '”' +
      (state.cat !== 'All' ? ' in <b>' + escHtml(state.cat) + '</b>' : '') +
      (total > MAX_RESULTS ? ' <span>· showing the top ' + MAX_RESULTS + '</span>' : '');
    els.browse.hidden = true;

    els.results.innerHTML = state.filtered.map(function (e, idx) { return entryCard(e, idx, tokens); }).join('');
  }

  function entryCard(e, idx, tokens) {
    var title = highlight(e.title, tokens);
    var snippet = highlight(e.snippet, tokens);
    var sectionLabel = e.page && e.page !== e.title
      ? '<span class="search-result-page">' + escHtml(e.page) + '</span>'
      : '<span class="search-result-page">' + escHtml(e.section || 'Page') + '</span>';
    return '<a class="search-result" href="' + escHtml(e.url) + '" data-idx="' + idx + '">' +
      '<div class="search-result-top"><span class="doc-pill search-result-cat">' + escHtml(e.category || 'General') + '</span>' + sectionLabel + '</div>' +
      '<strong>' + title + '</strong>' +
      '<p>' + snippet + '</p>' +
      '<span class="search-result-go" aria-hidden="true">Open <span>→</span></span>' +
    '</a>';
  }

  function setActive(idx) {
    var nodes = els.results.querySelectorAll('.search-result');
    if (!nodes.length) { state.active = -1; return; }
    if (idx < 0) idx = nodes.length - 1;
    if (idx >= nodes.length) idx = 0;
    state.active = idx;
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('active', i === idx);
      if (i === idx && nodes[i].scrollIntoView) nodes[i].scrollIntoView({ block: 'nearest' });
    }
  }

  function onQueryChange() {
    state.query = els.input.value;
    renderResults();
    syncUrl();
  }

  function bind() {
    els.form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (state.active >= 0) {
        var active = els.results.querySelector('.search-result.active');
        if (active) { window.location.href = active.getAttribute('href'); return; }
      }
      state.query = els.input.value;
      renderResults();
      syncUrl();
    });

    var timer = null;
    els.input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(onQueryChange, 70);
    });

    els.input.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        setActive(state.active + 1);
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        setActive(state.active - 1);
      } else if (ev.key === 'Escape') {
        if (els.input.value) {
          els.input.value = '';
          onQueryChange();
        }
      }
    });

    els.cats.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('.search-chip') : null;
      if (!btn) return;
      state.cat = btn.getAttribute('data-cat') || 'All';
      renderCategories();
      renderResults();
      syncUrl();
    });
  }

  function load() {
    els.status.textContent = 'Loading the search index…';
    fetch('/search_index.json', { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (data) {
        if (!Array.isArray(data)) throw new Error('The search index is not in the expected format.');
        state.entries = data;
        var params = new URLSearchParams(location.search || '');
        var q = params.get('q') || '';
        var cat = params.get('cat') || 'All';
        els.input.value = q;
        state.query = q;
        state.cat = cat;
        renderCategories();
        renderResults();
        if (!q) els.input.focus();
      })
      .catch(function (err) {
        state.error = String(err && err.message || err);
        els.status.textContent = '';
        els.empty.hidden = false;
        els.empty.innerHTML = '<strong>Search is temporarily unavailable.</strong><span>' + escHtml(state.error) + '</span>';
        els.browse.hidden = false;
      });
  }

  bind();
  load();
})();
