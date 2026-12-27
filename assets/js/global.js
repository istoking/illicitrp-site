(function(){
  'use strict';

  function qs(sel, root){ return (root || document).querySelector(sel); }
  function qsa(sel, root){ return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* -------- Support links -------- */
  function updateSupportLinks(){
    fetch('/status.json', { cache: 'no-store' })
      .then(function(r){ return r.json(); })
      .then(function(cfg){
        var invite = (cfg && cfg.discord && cfg.discord.invite) ? String(cfg.discord.invite) : 'https://discord.gg/xXru9PEFdg';
        var guildId = (cfg && cfg.discord && cfg.discord.guild_id) ? String(cfg.discord.guild_id) : '';
        var channelId = (cfg && cfg.discord && cfg.discord.support_channel_id) ? String(cfg.discord.support_channel_id) : '';
        var href = (guildId && channelId) ? ('https://discord.com/channels/' + guildId + '/' + channelId) : invite;
        qsa('a[data-support-link]').forEach(function(a){
          a.href = href;
          a.title = 'Opens the IRP Discord support channel. If you are not in the server yet, you may be prompted to join.';
        });
      })
      .catch(function(){ /* keep static invite links */ });
  }

  /* -------- Breadcrumbs -------- */
  function titleCase(str){
    return (str || '').split(' ').filter(Boolean).map(function(w){
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }

  function enhanceBreadcrumbs(){
    qsa('.breadcrumb:not([data-enhanced])').forEach(function(el){
      var path = (window.location.pathname || '/').replace(/\/+$/, '');
      var parts = path.split('/').filter(Boolean);

      var nav = document.createElement('nav');
      nav.className = el.className + ' breadcrumb';
      nav.setAttribute('aria-label', 'Breadcrumb');
      nav.setAttribute('data-enhanced', '1');

      var home = document.createElement('a');
      home.href = '/';
      home.textContent = 'Home';
      nav.appendChild(home);

      var accum = '';
      parts.forEach(function(seg, i){
        var sep = document.createElement('span');
        sep.textContent = ' / ';
        nav.appendChild(sep);
        accum += '/' + seg;

        var cleanSeg = seg.replace(/\.html$/i, '');
        var label = titleCase(cleanSeg.replace(/[-_]+/g, ' '));
        if(i === parts.length - 1){
          var span = document.createElement('span');
          span.textContent = label;
          nav.appendChild(span);
        }else{
          var a = document.createElement('a');
          a.href = seg.toLowerCase().endsWith('.html') ? accum : (accum + '/');
          a.textContent = label;
          nav.appendChild(a);
        }
      });

      el.replaceWith(nav);
    });
  }

  /* -------- Active navigation state -------- */
  function setActiveNav(){
    var path = (window.location.pathname || '/').replace(/\/index\.html$/i, '/');
    if(path === '') path = '/';

    var best = null;
    var bestLen = -1;

    function consider(a, href){
      if(!href || href.charAt(0) !== '/') return;
      var clean = href.replace(/\/index\.html$/i, '/').replace(/\.html$/i, '');
      var current = path.replace(/\.html$/i, '');
      var isMatch = (clean === '/') ? (current === '/') : (current === clean || current.indexOf(clean.replace(/\/$/, '') + '/') === 0);
      if(!isMatch) return;
      var len = clean === '/' ? 0 : clean.length;
      if(len > bestLen){
        bestLen = len;
        best = { el: a, href: href };
      }
    }

    qsa('.nav-panel a[href]').forEach(function(a){
      consider(a, a.getAttribute('href'));
    });

    if(best && best.el){
      best.el.classList.add('active');
      best.el.setAttribute('aria-current', 'page');
      var details = best.el.closest('details');
      if(details && best.el.classList.contains('pill')){
        details.parentElement.classList.add('is-active');
      }
    }
  }

  /* -------- Header dropdown behaviour -------- */
  function wireDropdowns(){
    var dropdownDetails = qsa('.dropdown details');
    if(!dropdownDetails.length) return;

    function closeAll(except){
      dropdownDetails.forEach(function(d){
        if(d !== except) d.removeAttribute('open');
      });
    }

    dropdownDetails.forEach(function(d){
      d.addEventListener('toggle', function(){
        if(d.open) closeAll(d);
      });
    });

    document.addEventListener('click', function(e){
      var inside = e.target && e.target.closest ? e.target.closest('.dropdown details') : null;
      if(!inside) closeAll(null);
    });

    document.addEventListener('keydown', function(e){
      if(e.key === 'Escape') closeAll(null);
    });
  }

  /* -------- Mobile navigation panel -------- */
  function wireMobileNav(){
    var toggles = qsa('.nav-toggle');
    var panel = qs('#navPanel');
    if(!toggles.length || !panel) return;

    function setOpen(open){
      panel.classList.toggle('open', open);
      toggles.forEach(function(b){ b.setAttribute('aria-expanded', open ? 'true' : 'false'); });
    }

    toggles.forEach(function(btn){
      btn.addEventListener('click', function(e){
        e.stopPropagation();
        setOpen(!panel.classList.contains('open'));
      });
    });

    panel.addEventListener('click', function(e){
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if(a) setOpen(false);
    });

    document.addEventListener('click', function(e){
      if(!panel.classList.contains('open')) return;
      var t = e.target;
      if(panel.contains(t) || toggles.some(function(b){ return b.contains(t); })) return;
      setOpen(false);
    });

    document.addEventListener('keydown', function(e){
      if(e.key === 'Escape' && panel.classList.contains('open')){
        setOpen(false);
        if(toggles[0]) toggles[0].focus();
      }
    });

    window.addEventListener('resize', function(){
      if(window.innerWidth > 1020) setOpen(false);
    });
  }

  /* -------- Global search entry -------- */
  function injectSearchButton(){
    if(qs('#irpSearchOpen')) return;
    var panel = qs('.nav-panel');
    var a = document.createElement('a');
    a.className = 'nav-search-btn';
    a.id = 'irpSearchOpen';
    a.href = '/search/';
    a.setAttribute('aria-label', 'Search the site');
    a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg><span>Search</span>';

    if(panel){
      panel.appendChild(a);
    }else{
      a.className = 'btn mini irp-search-float';
      document.body.appendChild(a);
    }
  }

  function init(){
    enhanceBreadcrumbs();
    wireDropdowns();
    wireMobileNav();
    updateSupportLinks();
    setActiveNav();
    injectSearchButton();
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  }else{
    init();
  }
})();
