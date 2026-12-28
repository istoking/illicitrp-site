(function(){
  'use strict';

  function qs(sel, root){ return (root || document).querySelector(sel); }
  function escHtml(v){
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  function parseDate(value){
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
    if(!m) return null;
    var monthIndex = Number(m[2]) - 1;
    if(monthIndex < 0 || monthIndex > 11) return null;
    return { day: m[3], month: MONTHS[monthIndex], year: m[1], iso: value };
  }

  function renderUpdates(entries){
    var feed = qs('#homeUpdates');
    if(!feed || !Array.isArray(entries) || !entries.length) return;
    var items = entries.slice().sort(function(a, b){
      return String(b.date || '').localeCompare(String(a.date || ''));
    }).slice(0, 4);

    feed.innerHTML = items.map(function(it){
      var d = parseDate(it.date) || { day: '--', month: '---', year: '' };
      var detail = Array.isArray(it.details) && it.details.length ? it.details[0] : '';
      return '<article class="update-item">' +
        '<div class="update-date"><b>' + escHtml(d.day) + '</b><span>' + escHtml(d.month + ' ' + d.year) + '</span></div>' +
        '<div class="update-body">' +
          '<span class="doc-pill">' + escHtml(it.type || 'Update') + '</span>' +
          '<h3>' + escHtml(it.title || 'Untitled update') + '</h3>' +
          (detail ? '<p>' + escHtml(detail) + '</p>' : '') +
        '</div>' +
      '</article>';
    }).join('');
  }

  function updateLatestPatchLink(entry){
    var link = qs('#heroLatestPatch');
    if(!link || !entry) return;
    var d = parseDate(entry.date);
    link.firstChild && (link.firstChild.nodeValue = entry.title || 'Latest update');
    var small = link.querySelector('small');
    if(small && d){
      small.textContent = d.day + ' ' + d.month + ' ' + d.year + ' · ' + (entry.type || 'Update');
    }
  }

  function setHeroStatus(state, label, sub){
    var el = qs('#heroStatusText');
    var subEl = qs('#heroStatusSub');
    if(el){
      el.classList.remove('is-loading', 'is-offline');
      if(state === 'offline' || state === 'maintenance') el.classList.add('is-offline');
      if(state === 'loading') el.classList.add('is-loading');
      el.textContent = label;
    }
    if(subEl && sub) subEl.textContent = sub;
  }

  function loadStatus(){
    // Only fetch when the live-status elements exist; status.json is the fallback.
    if(!qs('#heroStatusText')) return;
    fetch('/status.json', { cache: 'no-store' })
      .then(function(r){ return r.json(); })
      .then(function(cfg){
        var raw = String(cfg.status || '').toLowerCase();
        var isLive = raw === 'live' || raw === 'online' || raw === 'up';
        setHeroStatus(isLive ? 'live' : (raw || 'loading'),
          isLive ? 'Live' : (raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'Unknown'),
          cfg.message || 'Status from status.json');

        var base = cfg.worker && cfg.worker.base ? String(cfg.worker.base).replace(/\/+$/, '') : '';
        if(!base) return null;
        function fetchWorker(){
          return fetch(base + '/status', { cache: 'no-store' })
            .then(function(r){ return r.ok ? r.json() : null; });
        }
        function applyWorker(w){
          if(!w) return;
          var f = w.fivem || {};
          if(f.online){
            var pop = (typeof f.players === 'number' && typeof f.maxPlayers === 'number')
              ? (f.players + ' / ' + f.maxPlayers + ' in city')
              : 'Live from worker';
            setHeroStatus('live', 'Live', pop);
            return w;
          } else if(typeof f.online === 'boolean'){
            // Confirm once before flipping to Offline: a transient listing
            // failure must not override the status.json Live fallback.
            return fetchWorker().then(function(w2){
              if(w2 && w2.fivem && w2.fivem.online){
                var pop2 = (typeof w2.fivem.players === 'number' && typeof w2.fivem.maxPlayers === 'number')
                  ? (w2.fivem.players + ' / ' + w2.fivem.maxPlayers + ' in city') : 'Live from worker';
                setHeroStatus('live', 'Live', pop2);
                return w2;
              }
              setHeroStatus('offline', 'Offline', 'Follow Discord for restart windows');
              return w;
            });
          }
          return w;
        }
        return fetchWorker()
          .then(function(w){ return applyWorker(w); })
          .then(function(w){
            if(w && w.discord && typeof w.discord.online === 'number'){
              var sub = qs('#heroStatusSub');
              if(sub) sub.textContent += ' · Discord ' + w.discord.online + ' online';
            }
          })
          .catch(function(){ /* keep status.json fallback */ });
      })
      .catch(function(){
        setHeroStatus('offline', 'Unavailable', 'Status feed unreachable');
      });
  }

  function entryKey(it){
    return String((it && it.date) || '') + '|' + String((it && it.title) || '').trim().toLowerCase();
  }

  function mergeEntries(apiList, localList){
    var seen = {}, out = [];
    function add(list){
      (list || []).forEach(function(it){
        if(!it) return;
        var k = entryKey(it);
        if(seen[k]) return;
        seen[k] = true;
        out.push(it);
      });
    }
    add(apiList);
    add(localList);
    return out.sort(function(a, b){
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
  }

  function loadUpdates(){
    var apiPromise = fetch('/status.json', { cache: 'no-store' })
      .then(function(r){ return r.json(); })
      .then(function(cfg){
        var base = cfg.worker && cfg.worker.base ? String(cfg.worker.base).replace(/\/+$/, '') : '';
        if(!base) throw new Error('no worker');
        return fetch(base + '/changelog', { cache: 'no-store' })
          .then(function(r){ if(!r.ok) throw new Error('bad worker response'); return r.json(); })
          .then(function(payload){
            if(!payload || !payload.ok || !Array.isArray(payload.entries)) return [];
            return payload.entries;
          });
      })
      .catch(function(){ return []; });

    var localPromise = fetch('/changelog/data.json', { cache: 'no-store' })
      .then(function(r){ return r.ok ? r.json() : []; })
      .then(function(list){ return Array.isArray(list) ? list : []; })
      .catch(function(){ return []; });

    Promise.all([apiPromise, localPromise])
      .then(function(res){
        var entries = mergeEntries(res[0], res[1]);
        if(!entries.length) return;
        renderUpdates(entries);
        updateLatestPatchLink(entries[0]);
      })
      .catch(function(){ /* server-rendered fallback stays in place */ });
  }

  loadStatus();
  loadUpdates();
})();
