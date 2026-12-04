/*
 * Lernix: Bewegung und Akzentfarben wie im Lernix-Portal (lernix.site).
 *
 * Nur für die Kachel-/Listenseiten: Startseite (/home) und „Meine Trinkets“
 * (/library/trinkets). Verhalten und Texte der Seiten bleiben gleich:
 *   - Akzentfarbe je Kachel (nach Sprache des Trinkets bzw. je Kurs)
 *   - Antippen: Leuchten breitet sich vom Finger aus (auch auf dem iPad)
 *   - Kacheln steigen beim Laden und beim Hinscrollen auf
 *   - Ansicht Kacheln ↔ Liste wechselt fließend (View Transitions)
 * Bei prefers-reduced-motion bleibt nur die Akzentfarbe.
 * Styles: static/scss/_lernix-bewegung.scss
 */
(function () {
  'use strict';

  var TILES = '#recent-trinkets .item a, #trinkets-list > li, .course-list > li';

  // Farben aus dem Lernix-Portal
  var LANG_COLORS = {
    python: '#2460ae',
    python3: '#2460ae',
    blocks: '#e8590c',
    html: '#1098ad',
    glowscript: '#7c4ddb',
    'glowscript-blocks': '#7c4ddb',
    music: '#c2255c',
    folder: '#e0a100'
  };
  var COURSE_COLORS = ['#4c5fd5', '#2460ae', '#7c4ddb', '#1098ad', '#e8590c', '#5c940d', '#c2255c', '#ae3ec9', '#2f9e44', '#0ca678'];

  if (!document.querySelector || !window.addEventListener) return;
  // Nur auf der Startseite und in „Meine Trinkets“ aktiv
  if (location.pathname !== '/home' && location.pathname.indexOf('/library') !== 0) return;

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function hash(text) {
    var h = 0;
    for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  function langOf(tile) {
    var lang = tile.getAttribute('data-lang') ||
      (tile.parentNode && tile.parentNode.getAttribute && tile.parentNode.getAttribute('data-lang'));
    if (lang) return lang;
    var label = tile.querySelector('.trinketLabel');
    var m = label && /(?:^|\s)lang-([\w-]+)/.exec(label.className);
    return m ? m[1] : null;
  }

  function accentOf(tile) {
    if (tile.parentNode && tile.parentNode.classList && tile.parentNode.classList.contains('course-list')) {
      var name = (tile.textContent || '').trim();
      return name ? COURSE_COLORS[hash(name) % COURSE_COLORS.length] : null;
    }
    return LANG_COLORS[langOf(tile)] || null;
  }

  // ---------- Akzentfarbe (Angular füllt Namen/Klassen erst nach und nach) ----------
  function paint(tile) {
    var color = accentOf(tile);
    if (color && tile.style.getPropertyValue('--lx-accent') !== color) {
      tile.style.setProperty('--lx-accent', color);
    }
  }

  // ---------- Aufsteigen ----------
  var observer = null;
  if (!reduce && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(function (entries) {
      var batch = 0;
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        rise(entry.target, batch++);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.15 });
  }

  function rise(tile, i) {
    tile.style.setProperty('--lx-i', i);
    tile.classList.add('lx-rise');
  }

  var firstBatch = 0;
  var batchTimer = null;
  function arrive(tile) {
    if (!observer || tile.lxSeen) return;
    tile.lxSeen = true;
    var rect = tile.getBoundingClientRect();
    if (rect.top > window.innerHeight) {
      tile.classList.add('lx-wait');
      observer.observe(tile);
    } else {
      // Sichtbare Kacheln steigen gleich nacheinander auf
      rise(tile, firstBatch++);
      clearTimeout(batchTimer);
      batchTimer = setTimeout(function () { firstBatch = 0; }, 400);
    }
  }

  // Nach dem Aufsteigen Klassen entfernen, damit Hover/Antippen wieder greifen
  document.addEventListener('animationend', function (e) {
    var t = e.target;
    if (e.animationName === 'lx-rise') {
      t.classList.remove('lx-rise', 'lx-wait');
      t.style.removeProperty('--lx-i');
    } else if (e.animationName === 'lx-ripple' && t.parentNode) {
      t.parentNode.classList.remove('lx-tap');
    }
  });

  function scan() {
    var tiles = document.querySelectorAll(TILES);
    for (var i = 0; i < tiles.length; i++) {
      paint(tiles[i]);
      arrive(tiles[i]);
    }
  }

  var scheduled = false;
  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    (window.requestAnimationFrame || setTimeout)(function () {
      scheduled = false;
      scan();
    });
  }

  function start() {
    scan();
    if ('MutationObserver' in window) {
      new MutationObserver(scheduleScan).observe(document.body, {
        childList: true, subtree: true, characterData: true,
        attributes: true, attributeFilter: ['class']
      });
    }
  }

  // ---------- Antippen: Leuchten vom Finger aus (Finger, Stift, Maus) ----------
  function tileFrom(target) {
    return target && target.closest ? target.closest(TILES) : null;
  }

  if (!reduce) {
    document.addEventListener('pointerdown', function (e) {
      var tile = tileFrom(e.target);
      if (!tile) return;
      var ripple = tile.querySelector(':scope > .lx-ripple');
      if (!ripple) {
        ripple = document.createElement('span');
        ripple.className = 'lx-ripple';
        ripple.setAttribute('aria-hidden', 'true');
        tile.appendChild(ripple);
      }
      var r = tile.getBoundingClientRect();
      tile.style.setProperty('--lx-x', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
      tile.style.setProperty('--lx-y', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      tile.classList.remove('lx-tap');
      void tile.offsetWidth; // Animation neu starten
      tile.classList.add('lx-tap');
    });
    // Wird aus dem Antippen ein Scrollen, das Leuchten gleich wieder wegnehmen
    document.addEventListener('pointercancel', function (e) {
      var tile = tileFrom(e.target);
      if (tile) tile.classList.remove('lx-tap');
    });
  }

  // ---------- Ansicht Kacheln ↔ Liste: Kacheln gleiten an ihren neuen Platz ----------
  // Der Klick wird innerhalb des Übergangs noch einmal ausgelöst, damit Angular
  // und das Foundation-Menü genau wie bisher reagieren.
  var replaying = false;
  if (!reduce && document.startViewTransition) {
    document.addEventListener('click', function (e) {
      if (replaying) return;
      var link = e.target.closest && e.target.closest('#library-view-options a');
      var list = document.getElementById('trinkets-list');
      if (!link || !list) return;
      e.preventDefault();
      e.stopImmediatePropagation();

      var named = [];
      var items = list.children;
      for (var i = 0; i < items.length; i++) {
        var r = items[i].getBoundingClientRect();
        if (r.bottom > 0 && r.top < window.innerHeight) {
          items[i].style.viewTransitionName = 'lx-trinket-' + i;
          named.push(items[i]);
        }
      }
      var t = document.startViewTransition(function () {
        replaying = true;
        try { link.click(); } finally { replaying = false; }
      });
      t.finished.finally(function () {
        named.forEach(function (li) { li.style.viewTransitionName = ''; });
      });
    }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
