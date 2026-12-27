/* IRP Changelog (worker-driven)
   - Fetches worker base from /status.json then loads:
       GET {workerBase}/changelog
       GET {workerBase}/changelog/archive?month=YYYY-MM
   - Renders latest entries (limited by worker CHANGELOG_LIMIT)
   - Supports filtering by primary type + tags
   - Shows an archive section (KV-backed) when enabled
*/

(function () {
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return (s || '').toString()
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function slugify(s) {
    return String(s || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9\-]/g, '');
  }

  function toTitle(s) {
    s = String(s || '').replace(/[-_]+/g, ' ').trim();
    if (!s) return '';
    return s.split(/\s+/g).map(function (w) {
      return w ? (w.charAt(0).toUpperCase() + w.slice(1)) : '';
    }).join(' ');
  }

  function parseDate(d) {
    var p = String(d || '').split('-');
    if (p.length !== 3) return null;
    var y = Number(p[0]), m = Number(p[1]) - 1, day = Number(p[2]);
    if (!isFinite(y) || !isFinite(m) || !isFinite(day)) return null;
    return new Date(y, m, day);
  }

  function daysBetween(a, b) {
    var ms = 24 * 60 * 60 * 1000;
    return Math.floor((a.getTime() - b.getTime()) / ms);
  }

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  function renderEntryCard(it, opts) {
    opts = opts || {};
    var typeLabel = (it && it.type) ? String(it.type) : 'Other';
    var cat = slugify(typeLabel) || 'other';

    var tags = (it && Array.isArray(it.tags)) ? it.tags.slice() : [];
    tags = tags.map(function (t) { return slugify(t); }).filter(Boolean);
    tags = tags.filter(function (t) { return t !== cat; });

    var d = parseDate(it.date);
    var today = new Date();
    var isNew = d ? (daysBetween(today, d) <= 14) : false;
    var lis = (it.details || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');

    var tagPills = tags.map(function (t) {
      return '<span class="doc-pill is-clickable" role="button" tabindex="0" data-filter="' + esc(t) + '">' + esc(toTitle(t)) + '</span>';
    }).join(' ');

    return [
      '<div class="doc-card changelog-card" data-cat="' + esc(cat) + '" data-tags="' + esc(tags.join(',')) + '" style="display:block">',
        '<div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap">',
          '<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap">',
            '<span class="doc-pill is-clickable" role="button" tabindex="0" data-filter="' + esc(cat) + '">' + esc(typeLabel) + '</span>',
            (tagPills ? '<span style="display:flex; gap:8px; flex-wrap:wrap">' + tagPills + '</span>' : ''),
          '</div>',
          (isNew && !opts.compact ? '<div class="badge-new">New</div>' : ''),
        '</div>',
        '<strong style="margin-top:10px; display:block">' + esc(it.title || '') + '</strong>',
        '<span style="opacity:.85; font-size:13px; display:block; margin-top:6px">Date: ' + esc(it.date || '') + '</span>',
        (lis ? '<ul style="margin-top:10px">' + lis + '</ul>' : ''),
      '</div>'
    ].join('');
  }

  ready(function () {
    var listEl = qs('#clList');
    var filtersEl = qs('#clFilters');
    var metaEl = qs('#clMeta');

    var archiveWrap = qs('#clArchiveWrap');
    var archiveRecentEl = qs('#clArchiveRecent');
    var archiveMonthSel = qs('#clArchiveMonth');
    var archiveLoadBtn = qs('#clArchiveLoad');
    var archiveListEl = qs('#clArchiveList');

    var searchEl = qs('#clSearch');
    var searchMetaEl = qs('#clSearchMeta');
    var searchResultsEl = qs('#clSearchResults');
    var searchHintEl = qs('#clSearchHint');

    if (!listEl || !filtersEl) return;

    var workerBase = '';
    var lastUpdated = null;
    var isArchivePage = (location.pathname.indexOf('/changelog/archive') === 0);
    var localMode = false;
    var localEntries = null;

    function loadLocalEntries() {
      if (localEntries) return Promise.resolve(localEntries);
      return fetch('/changelog/data.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (data) { localEntries = Array.isArray(data) ? data : []; return localEntries; });
    }

    function sortByDateDesc(list) {
      return (list || []).slice().sort(function (a, b) {
        return String(b.date || '').localeCompare(String(a.date || ''));
      });
    }

    function entryKey(it) {
      return String((it && it.date) || '') + '|' + String((it && it.title) || '').trim().toLowerCase();
    }

    // Combine live API entries with bundled entries, preferring API content
    // for duplicates, then newest first. Keeps new local notes visible even
    // if the deployed worker has not been updated yet.
    function mergeEntries(apiList, localList) {
      var seen = {};
      var out = [];
      function add(list) {
        (list || []).forEach(function (it) {
          if (!it) return;
          var k = entryKey(it);
          if (seen[k]) return;
          seen[k] = true;
          out.push(it);
        });
      }
      add(apiList);
      add(localList);
      return sortByDateDesc(out);
    }

    function localPayload() {
      return loadLocalEntries().then(function (all) {
        var items = sortByDateDesc(all);
        var updated = items.length ? items[0].date : null;
        if (isArchivePage) {
          var months = {};
          items.forEach(function (e) {
            var m = String(e.date || '').slice(0, 7);
            if (/^\d{4}-\d{2}$/.test(m)) {
              if (!months[m]) months[m] = [];
              months[m].push(e);
            }
          });
          var keys = Object.keys(months).sort().reverse();
          var params = new URLSearchParams(location.search || '');
          var month = params.get('month');
          if (!month || !months[month]) month = keys[0] || '';
          if (archiveMonthSel) {
            archiveMonthSel.innerHTML = keys.map(function (m) {
              var sel = (m === month) ? ' selected' : '';
              return '<option value="' + esc(m) + '"' + sel + '>' + esc(m) + ' (' + months[m].length + ')</option>';
            }).join('');
          }
          if (archiveLoadBtn) archiveLoadBtn.disabled = !keys.length;
          return { ok: true, entries: months[month] || [], month: month, updatedAt: updated, archive: { enabled: false }, local: true };
        }
        return { ok: true, entries: items, updatedAt: updated, archive: { enabled: false }, local: true };
      });
    }

    function renderLocalMonth(month) {
      loadLocalEntries().then(function (all) {
        var items = sortByDateDesc(all.filter(function (e) { return String(e.date || '').slice(0, 7) === month; }));
        archiveListEl.innerHTML = items.length
          ? items.map(function (it) { return renderEntryCard(it); }).join('')
          : '<div class="doc-sub">No entries for this month.</div>';
        bindInlineFilterClicks(archiveListEl);
      }).catch(function (e) {
        archiveListEl.innerHTML = '<div class="doc-sub">Archive unavailable: ' + esc(String(e && e.message || e)) + '</div>';
      });
    }

    function setMeta(text) {
      if (!metaEl) return;
      metaEl.innerHTML = '<span class="doc-pill">' + esc(text) + '</span>';
    }

    function setSearchMeta(html) {
      if (!searchMetaEl) return;
      searchMetaEl.innerHTML = html || '';
    }

    function showSearch(on) {
      if (!searchResultsEl) return;
      if (on) {
        searchResultsEl.style.display = '';
        if (listEl) listEl.style.display = 'none';
        if (filtersEl) filtersEl.style.display = 'none';
        if (metaEl) metaEl.style.display = 'none';
        if (archiveWrap) archiveWrap.style.display = 'none';
        if (searchHintEl) searchHintEl.style.display = '';
      } else {
        searchResultsEl.style.display = 'none';
        if (listEl) listEl.style.display = '';
        if (filtersEl) filtersEl.style.display = '';
        if (metaEl) metaEl.style.display = '';
        if (archiveWrap && typeof archiveWrap.__defaultDisplay === 'string') archiveWrap.style.display = archiveWrap.__defaultDisplay;
        if (searchHintEl) searchHintEl.style.display = 'none';
      }
    }

    function buildFilters(items) {
      var cats = { all: 'All' };

      items.forEach(function (it) {
        var typeLabel = (it && it.type) ? String(it.type) : 'Other';
        var cat = slugify(typeLabel) || 'other';
        cats[cat] = typeLabel;

        if (it && Array.isArray(it.tags)) {
          it.tags.forEach(function (tg) {
            var s = slugify(tg);
            if (!s) return;
            if (!cats[s]) cats[s] = toTitle(s);
          });
        }
      });

      var keys = Object.keys(cats).filter(function (k) { return k !== 'all'; }).sort();
      filtersEl.innerHTML = ['<button class="doc-pill" data-filter="all" type="button">All</button>']
        .concat(keys.map(function (k) {
          return '<button class="doc-pill" data-filter="' + esc(k) + '" type="button">' + esc(cats[k]) + '</button>';
        })).join('');
    }

    function applyFilter(key) {
      key = key || 'all';
      var cards = qsa('.changelog-card', listEl);
      cards.forEach(function (c) {
        var cat = c.getAttribute('data-cat') || '';
        var tags = (c.getAttribute('data-tags') || '').split(',').filter(Boolean);
        var show = (key === 'all') || (cat === key) || (tags.indexOf(key) !== -1);
        c.style.display = show ? '' : 'none';
      });

      qsa('.doc-pill', filtersEl).forEach(function (b) {
        var k = b.getAttribute('data-filter');
        if (k === key) b.classList.add('active');
        else b.classList.remove('active');
      });

      var shown = cards.filter(function (c) { return c.style.display !== 'none'; }).length;
      var updated = lastUpdated ? String(lastUpdated).slice(0, 10) : new Date().toISOString().slice(0, 10);
      if (metaEl) {
        metaEl.innerHTML = [
          '<span class="doc-pill">Showing: ' + esc(String(shown)) + '</span>',
          '<span class="doc-pill">Filter: ' + esc(key === 'all' ? 'All' : toTitle(key)) + '</span>',
          '<span class="doc-pill">Updated: ' + esc(updated) + '</span>'
        ].join(' ');
      }

      if (key === 'all') history.replaceState(null, '', location.pathname + location.search);
      else location.hash = '#' + key;
    }

    function bindInlineFilterClicks(root) {
      qsa('[data-filter]', root).forEach(function (el) {
        if (el.__irpBound) return;
        el.__irpBound = true;
        el.addEventListener('click', function () {
          var k = el.getAttribute('data-filter');
          if (k) applyFilter(k);
        });
        el.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            var k = el.getAttribute('data-filter');
            if (k) applyFilter(k);
          }
        });
      });
    }

    function renderArchive(archive) {
      if (!archiveWrap || !archive) return;

      if (!archive.enabled) {
        archiveWrap.style.display = 'none';
        archiveWrap.__defaultDisplay = archiveWrap.style.display;
        return;
      }

      archiveWrap.style.display = '';
      archiveWrap.__defaultDisplay = archiveWrap.style.display;
      // Recently archived
      if (archiveRecentEl) {
        var recent = Array.isArray(archive.recentlyArchived) ? archive.recentlyArchived : [];
        archiveRecentEl.innerHTML = recent.length
          ? recent.slice(0, 5).map(function (it) { return renderEntryCard(it, { compact: true }); }).join('')
          : '<div class="doc-sub">No archived entries yet.</div>';
        bindInlineFilterClicks(archiveRecentEl);
      }

      // Month dropdown
      if (archiveMonthSel) {
        var months = Array.isArray(archive.index) ? archive.index : [];
        archiveMonthSel.innerHTML = months.map(function (m) {
          var label = m.month + (m.count ? (' (' + m.count + ')') : '');
          return '<option value="' + esc(m.month) + '">' + esc(label) + '</option>';
        }).join('');

        // If no months yet, hide controls nicely
        if (!months.length) {
          archiveMonthSel.innerHTML = '<option value="">No archive months yet</option>';
          if (archiveLoadBtn) archiveLoadBtn.disabled = true;
        } else {
          if (archiveLoadBtn) archiveLoadBtn.disabled = false;
        }
      }
    }

    function loadArchiveMonth(month) {
      if (!month) return;
      if (!archiveListEl) return;

      archiveListEl.innerHTML = '<div class="doc-sub">Loading…</div>';

      var localPromise = loadLocalEntries().catch(function () { return []; }).then(function (all) {
        return all.filter(function (e) { return String(e.date || '').slice(0, 7) === month; });
      });

      if (localMode || !workerBase) {
        localPromise.then(function (items) {
          archiveListEl.innerHTML = items.length
            ? items.map(function (it) { return renderEntryCard(it); }).join('')
            : '<div class="doc-sub">No entries for this month.</div>';
          bindInlineFilterClicks(archiveListEl);
        });
        return;
      }

      var apiPromise = fetch(workerBase.replace(/\/+$/, '') + '/changelog/archive?month=' + encodeURIComponent(month), { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (payload) {
          if (!payload || !payload.ok) throw new Error((payload && payload.error) || 'Archive fetch failed');
          return Array.isArray(payload.entries) ? payload.entries : [];
        })
        .catch(function () { return []; });

      Promise.all([apiPromise, localPromise]).then(function (res) {
        var items = mergeEntries(res[0], res[1]);
        archiveListEl.innerHTML = items.length
          ? items.map(function (it) { return renderEntryCard(it); }).join('')
          : '<div class="doc-sub">No entries for this month.</div>';
        bindInlineFilterClicks(archiveListEl);
      });
    }

    function renderLocalSearch(query) {
      var q = String(query || '').toLowerCase().trim();
      var tokens = q.split(/\s+/).filter(Boolean);
      loadLocalEntries().then(function (all) {
        var items = sortByDateDesc(all).filter(function (it) {
          var hay = [it.title, it.type, (it.tags || []).join(' '), (it.details || []).join(' '), it.date].join(' ').toLowerCase();
          return tokens.every(function (t) { return hay.indexOf(t) !== -1; });
        });
        setSearchMeta(
          '<span class="doc-pill">Matches: ' + esc(String(items.length)) + '</span> ' +
          '<span class="doc-pill">Showing: ' + esc(String(items.length)) + '</span>' +
          ' <span class="doc-pill">Local archive</span>'
        );
        searchResultsEl.innerHTML = items.length
          ? items.map(function (it) { return renderEntryCard(it); }).join('')
          : '<div class="doc-card"><div class="doc-title">No matches</div><div class="doc-sub" style="margin-top:6px">Try a different keyword.</div></div>';
        bindInlineFilterClicks(searchResultsEl);
      }).catch(function (e) {
        setSearchMeta('<span class="doc-pill">Search unavailable</span>');
        searchResultsEl.innerHTML = '<div class="doc-card"><div class="doc-title">Search unavailable</div><div class="doc-sub" style="margin-top:6px">' + esc(String(e && e.message || e)) + '</div></div>';
      });
    }

    var searchTimer = null;

    function runSearch(query) {
      var q = (query || '').trim();
      if (!q || q.length < 2) {
        showSearch(false);
        setSearchMeta('');
        if (searchResultsEl) searchResultsEl.innerHTML = '';
        return;
      }
      showSearch(true);
      setSearchMeta('Searching…');
      if (searchResultsEl) searchResultsEl.innerHTML = '';
      if (!workerBase) { renderLocalSearch(q); return; }

      var month = '';
      if (archiveMonthSel && /^\d{4}-\d{2}$/.test(archiveMonthSel.value || '')) {
        // On the archive page, keep searches scoped to the selected month for better signal.
        if (location.pathname.indexOf('/changelog/archive') === 0) month = archiveMonthSel.value;
      }

      var url = workerBase.replace(/\/+$/, '') + '/changelog/search?q=' + encodeURIComponent(q) + '&limit=50' + (month ? ('&month=' + encodeURIComponent(month)) : '');
      fetch(url, { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (payload) {
          if (!payload || !payload.ok) throw new Error((payload && payload.error) || 'Search failed');
          var items = Array.isArray(payload.results) ? payload.results : [];
          setSearchMeta(
            '<span class="doc-pill">Matches: ' + esc(String(payload.totalMatches || items.length)) + '</span> ' +
            '<span class="doc-pill">Showing: ' + esc(String(items.length)) + '</span>' +
            (payload.month ? (' <span class="doc-pill">Month: ' + esc(payload.month) + '</span>') : '')
          );
          searchResultsEl.innerHTML = items.length
            ? items.map(function (it) { return renderEntryCard(it); }).join('')
            : '<div class="doc-card"><div class="doc-title">No matches</div><div class="doc-sub" style="margin-top:6px">Try a different keyword.</div></div>';
          bindInlineFilterClicks(searchResultsEl);
        })
        .catch(function () {
          renderLocalSearch(q);
        });
    }

    function bindSearch() {
      if (!searchEl) return;
      showSearch(false);

      searchEl.addEventListener('input', function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () { runSearch(searchEl.value); }, 150);
      });

      searchEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          runSearch(searchEl.value);
        }
        if (e.key === 'Escape') {
          searchEl.value = '';
          runSearch('');
        }
      });
    }

    function boot() {
      setMeta('Loading changelog…');

      bindSearch();

      fetch('/status.json', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (status) {
          var base = status && status.worker && status.worker.base ? String(status.worker.base) : '';
          if (!base) throw new Error('Missing worker base in /status.json');
          workerBase = base.replace(/\/+$/, '');

          // Archive page: load only archived entries (everything except latest CHANGELOG_LIMIT)
          if (isArchivePage) {
            return fetch(workerBase + '/changelog/archive/index', { cache: 'no-store' })
              .then(function (r) { return r.json(); })
              .then(function (idx) {
                if (!idx || !idx.ok || !Array.isArray(idx.months) || !idx.months.length) {
                  throw new Error('Archive index unavailable');
                }

                return loadLocalEntries().catch(function () { return []; }).then(function (local) {
                  // Add bundled months the deployed API index does not know yet.
                  var known = {};
                  idx.months.forEach(function (m) { known[String(m.month || '')] = true; });
                  var extra = {};
                  local.forEach(function (e) {
                    var mm = String(e.date || '').slice(0, 7);
                    if (/^\d{4}-\d{2}$/.test(mm) && !known[mm]) extra[mm] = (extra[mm] || 0) + 1;
                  });
                  Object.keys(extra).forEach(function (mm) { idx.months.push({ month: mm, count: extra[mm] }); });
                  idx.months.sort(function (a, b) { return String(b.month || '').localeCompare(String(a.month || '')); });

                  // Choose month from URL (?month=YYYY-MM) or default to newest month.
                  var params = new URLSearchParams(location.search || '');
                  var month = params.get('month');
                  if (!month || !/^\d{4}-\d{2}$/.test(month)) month = String(idx.months[0].month || '');

                  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
                    throw new Error('Archive month unavailable');
                  }

                  // Update selector if present
                  if (archiveMonthSel) {
                    archiveMonthSel.innerHTML = idx.months.map(function (m) {
                      var mm = String(m.month || '');
                      var c = Number(m.count || 0);
                      var sel = (mm === month) ? ' selected' : '';
                      return '<option value="' + esc(mm) + '"' + sel + '>' + esc(mm) + ' (' + c + ')</option>';
                    }).join('');
                  }

                  // Persist month in URL for shareability
                  try {
                    if (params.get('month') !== month) {
                      params.set('month', month);
                      var next = location.pathname + '?' + params.toString();
                      history.replaceState(null, '', next);
                    }
                  } catch (e) {}

                  return fetch(workerBase + '/changelog/archive?month=' + encodeURIComponent(month), { cache: 'no-store' })
                    .then(function (res) { return res.json().catch(function () { return { ok: false }; }); })
                    .then(function (payload) {
                      if (!payload || !payload.ok) {
                        payload = { ok: true, entries: [], updatedAt: lastUpdated, archive: { enabled: false } };
                      }
                      payload.month = payload.month || month;
                      return payload;
                    });
                });
              });
          }

          // Main changelog page: latest 10
          return fetch(workerBase + '/changelog', { cache: 'no-store' });
        })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .catch(function () {
          // API unreachable (offline, CORS on preview hosts) — fall back to the
          // bundled data.json so the changelog and archive always render.
          localMode = true;
          return localPayload();
        })
        .then(function (payload) {
          if (!payload || !payload.ok) return payload;
          return loadLocalEntries().catch(function () { return []; }).then(function (local) {
            if (local.length) {
              if (isArchivePage) {
                var m = payload.month || (archiveMonthSel && archiveMonthSel.value) || '';
                var monthLocal = local.filter(function (e) { return String(e.date || '').slice(0, 7) === m; });
                payload.entries = mergeEntries(payload.entries, monthLocal);
              } else {
                payload.entries = mergeEntries(payload.entries, local);
              }
              if (payload.entries.length && payload.entries[0].date) {
                var newest = String(payload.entries[0].date);
                if (newest > String(payload.updatedAt || '')) payload.updatedAt = newest;
              }
            }
            return payload;
          });
        })
        .then(function (payload) {
          if (!payload || !payload.ok) throw new Error((payload && payload.error) || 'Changelog fetch failed');

          lastUpdated = payload.updatedAt || null;

          // /changelog (main) returns latest entries; /changelog/archive returns archived-only entries.
          var items = Array.isArray(payload.entries) ? payload.entries : [];
          if (isArchivePage) {
            var monthText = payload.month ? String(payload.month) : '';
            setMeta('Archive' + (monthText ? (': ' + monthText) : '') + ' • Showing: ' + items.length + (lastUpdated ? (' • Updated: ' + String(lastUpdated).slice(0, 10)) : ''));
          }
          items = (items || []).slice().sort(function (a, b) {
            return String(b.date || '').localeCompare(String(a.date || ''));
          });

          listEl.innerHTML = items.map(function (it) { return renderEntryCard(it); }).join('');
          bindInlineFilterClicks(listEl);

          buildFilters(items);

          filtersEl.addEventListener('click', function (e) {
            var t = e.target;
            if (!t) return;
            var key = t.getAttribute && t.getAttribute('data-filter');
            if (!key) return;
            applyFilter(key);
          });

          var active = (location.hash || '').replace('#', '').trim();
          if (!active) active = 'all';
          applyFilter(active);

          // Archive
          renderArchive(payload.archive || { enabled: false });

          if (archiveLoadBtn && archiveMonthSel) {
            archiveLoadBtn.addEventListener('click', function () {
              loadArchiveMonth(archiveMonthSel.value);
            });
            // auto-load first month for convenience
            if (archiveMonthSel.value) loadArchiveMonth(archiveMonthSel.value);
          }
        })
        .catch(function (e) {
          setMeta('Changelog unavailable: ' + String(e && e.message || e));
          listEl.innerHTML = '<div class="doc-card"><div class="doc-title">Changelog unavailable</div><div class="doc-sub" style="margin-top:6px">' + esc(String(e && e.message || e)) + '</div></div>';
          if (archiveWrap) archiveWrap.style.display = 'none';
        });
    }

    boot();
  });
})();
