(function(){
  function qs(sel, root){ return (root||document).querySelector(sel); }
  function setPill(name, state, text){
    var el = qs('[data-pill="'+name+'"]');
    if(!el) return;
    el.classList.remove('ok','warn','bad');
    el.classList.add(state);
    el.textContent = text;
  }

  function fmt(n){ return (n===0 || n) ? String(n) : '—'; }

  function stripFiveMCodes(str){
    if(!str) return '';
    return String(str)
      .replace(/\^\d/g, '')
      .replace(/\s*\|\s*/g, ' • ')
      .replace(/\s+/g, ' ')
      .trim();
  }


  async function fetchJson(url){
    var r = await fetch(url, { cache: 'no-store' });
    if(!r.ok) throw new Error('HTTP '+r.status);
    return await r.json();
  }

  async function load(){
    window.__irpStatusUpdatedAt = null;
    var fivemCard = qs('#svc-fivem');
    var fivemMeta = qs('#fivem-desc') || (fivemCard ? qs('.muted', fivemCard) : null);
    var fivemPlayers = qs('#fivem-players');
    var discordMeta = qs('#discord-meta');

    // 1) Load local status.json (optional + used as fallback)
    var base = null;
    try{
      base = await fetchJson('/status.json');
    }catch(e){
      // If missing, keep defaults
    }

    // Local status.json is written by operations. If no live source is reachable
    // (offline preview, API outage), surface it honestly instead of waiting forever.
    function applyBaseFallback(){
      if(!base) return;
      if(base.status === 'offline'){
        setPill('fivem', 'bad', 'Offline');
        if(fivemMeta) fivemMeta.textContent = base.message || 'The server is currently offline.';
      } else if(base.status === 'maintenance'){
        setPill('fivem', 'warn', 'Maintenance');
        if(fivemMeta) fivemMeta.textContent = base.message || 'The server is under maintenance.';
      } else if(base.status === 'live'){
        setPill('fivem', 'ok', 'Online');
        if(base.players !== null && base.players !== undefined && base.max_players !== null && base.max_players !== undefined){
          renderLine(null, base.players, base.max_players, base.message);
        } else if(fivemMeta){
          fivemMeta.textContent = base.message || 'The server is currently live.';
        }
        if(fivemPlayers && !fivemPlayers.textContent.includes('/')) fivemPlayers.textContent = 'Live';
      } else if(base.players !== null && base.players !== undefined){
        setPill('fivem', 'warn', 'Unknown');
        renderLine(null, base.players, base.max_players, base.message);
      } else {
        setPill('fivem', 'warn', 'Unknown');
        if(fivemMeta) fivemMeta.textContent = base.message || 'Live status is temporarily unavailable.';
      }
      window.__irpStatusUpdatedAt = base.last_updated || base.last_updated_utc || new Date().toISOString();
    }

    // 2) Try to query live FiveM status if configured in status.json
    // Supported config:
    //  - fivem: { cfx_join: "xxxxxx" }
    //  - fivem: { dynamic_json: "https://<host>:<port>/dynamic.json" }
    //  - fivem: { info_json: "https://<host>:<port>/info.json" }
    // If none configured, we fall back to base.players/max_players if present.
    var fivemCfg = base && base.fivem ? base.fivem : null;
    var workerBase = base && base.worker && base.worker.base ? String(base.worker.base).replace(/\/$/, '') : null;

    // Player count sits next to the server name; the description wraps below it.
    function renderLine(hostname, players, maxPlayers, details){
      if(fivemPlayers){
        if(players!==null && players!==undefined && maxPlayers!==null && maxPlayers!==undefined){
          fivemPlayers.textContent = players + ' / ' + maxPlayers + ' players';
          fivemPlayers.classList.add('is-live');
          fivemPlayers.classList.remove('is-offline');
        } else {
          fivemPlayers.textContent = 'Player count unavailable';
          fivemPlayers.classList.remove('is-live', 'is-offline');
        }
      }
      if(!fivemMeta) return;
      if(!fivemMeta.classList.contains('status-details')){
        fivemMeta.classList.add('status-details');
      }
      var desc = stripFiveMCodes(details || hostname);
      fivemMeta.textContent = desc || 'Status is updated from status.json when available.';
    }
    function renderOffline(){
      if(fivemPlayers){
        fivemPlayers.textContent = 'Offline';
        fivemPlayers.classList.add('is-offline');
        fivemPlayers.classList.remove('is-live');
      }
      if(fivemMeta) fivemMeta.textContent = 'The server is currently offline. Join the Discord for restart windows.';
    }

    // Attempt live fetch
    // Prefer Worker API if configured (it can return both FiveM + Discord counts)
    if(workerBase){
      try{
        // One retry: a single transient listing failure must not flip to Offline.
        var w = null;
        try { w = await fetchJson(workerBase + '/status'); }
        catch(e1){ await new Promise(function(r){ setTimeout(r, 1500); }); w = await fetchJson(workerBase + '/status'); }

        // FiveM block
        if(w && w.fivem && w.fivem.online){
          setPill('fivem', 'ok', 'Online');
          renderLine(w.fivem.name, w.fivem.players, w.fivem.maxPlayers, w.fivem.details);
        } else if(w && w.fivem && w.fivem.online === false){
          // Confirm with a second read before declaring Offline.
          await new Promise(function(r){ setTimeout(r, 1500); });
          var w2 = await fetchJson(workerBase + '/status').catch(function(){ return null; });
          if(w2 && w2.fivem && w2.fivem.online){
            setPill('fivem', 'ok', 'Online');
            renderLine(w2.fivem.name, w2.fivem.players, w2.fivem.maxPlayers, w2.fivem.details);
            w = w2;
          } else {
            setPill('fivem', 'bad', 'Offline');
            renderOffline();
          }
        } else {
          setPill('fivem', 'bad', 'Offline');
          renderOffline();
        }

        // Discord block
        if(w && w.discord && (w.discord.members || w.discord.online || w.discord.members === 0 || w.discord.online === 0)){
          setPill('discord', 'ok', 'Online');
          if(discordMeta){
            var partsD = [];
            if(w.discord.members || w.discord.members === 0) partsD.push('Members: ' + w.discord.members);
            if(w.discord.online || w.discord.online === 0) partsD.push('Online: ' + w.discord.online);
            discordMeta.textContent = partsD.length ? partsD.join(' • ') : 'Live counts unavailable.';
          }
        } else {
          setPill('discord', 'warn', 'Unknown');
          if(discordMeta) discordMeta.textContent = 'Live counts unavailable.';
        }

        window.__irpStatusUpdatedAt = w && w.updatedAt ? w.updatedAt : new Date().toISOString();
        return;
      }catch(e){
        // Worker failed; fall back to direct FiveM fetch
        setPill('discord', 'warn', 'Unknown');
        if(discordMeta) discordMeta.textContent = 'Live counts unavailable.';
      }
    }

    if(fivemCfg && (fivemCfg.cfx_join || fivemCfg.dynamic_json || fivemCfg.info_json)){
      try{
        if(fivemCfg.cfx_join){
          // Cfx.re server single endpoint
          var data = await fetchJson('https://frontend.cfx-services.net/api/servers/single/' + encodeURIComponent(fivemCfg.cfx_join));
          var d = data && data.Data ? data.Data : null;
          var hostname = d && d.hostname ? d.hostname : null;
          var players = d && typeof d.clients === 'number' ? d.clients : null;
          var maxPlayers = d && typeof d.sv_maxclients === 'number' ? d.sv_maxclients : null;

          setPill('fivem', 'ok', 'Online');
          renderLine(hostname, players, maxPlayers);
          window.__irpStatusUpdatedAt = new Date().toISOString();

          // Discord pill may exist on the page; keep it neutral if we didn't load via worker
          setPill('discord', 'warn', 'Unknown');
          if(discordMeta) discordMeta.textContent = 'Connect Discord counts via the status worker.';
          return;
        }

        // Direct server endpoints
        if(fivemCfg.dynamic_json){
          var dyn = await fetchJson(fivemCfg.dynamic_json);
          // dynamic.json often includes clients + sv_maxclients + hostname
          var hostname2 = dyn && (dyn.hostname || dyn.servername) ? (dyn.hostname || dyn.servername) : null;
          var players2 = dyn && typeof dyn.clients === 'number' ? dyn.clients : null;
          var maxPlayers2 = dyn && typeof dyn.sv_maxclients === 'number' ? dyn.sv_maxclients : null;

          setPill('fivem', 'ok', 'Online');
          renderLine(hostname2, players2, maxPlayers2);
          return;
        }

        if(fivemCfg.info_json){
          var info = await fetchJson(fivemCfg.info_json);
          // info.json varies by build; keep it simple
          setPill('fivem', 'ok', 'Online');
          renderLine(info && info.vars && info.vars.sv_projectName ? info.vars.sv_projectName : null, null, null);
          return;
        }
      }catch(e){
        // Direct status source unreachable (CORS on preview hosts, API outage).
        // Use the published status from status.json instead of falsely reporting Offline.
        setPill('discord', 'warn', 'Unknown');
        if(discordMeta) discordMeta.textContent = 'Live counts unavailable.';
        applyBaseFallback();
        return;
      }
    }

    // Fallback: use values from status.json if present
    applyBaseFallback();
  }

  document.addEventListener('DOMContentLoaded', load);
})();
