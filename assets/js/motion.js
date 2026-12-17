/* ==========================================================================
   MOTION ENGINE
   One scroll loop drives every scroll-linked effect; one observer drives
   every "on enter" effect. Visitors who prefer reduced motion get the final
   state instantly (all content and numbers are already in the HTML).

   On enter (once):
     data-reveal="up|mask|wipe|zoom"   see base.css
     data-stagger                      children enter one after another
     data-anim                         gets .is-in (section CSS decides)
     data-count="86" data-suffix="%"   number counts up (also data-prefix,
                                       data-decimals, data-from, data-sep)
     data-draw                         SVG path draws itself
   Scroll-linked (continuous):
     data-parallax="0.15"              moves slower than the page
     data-scrolltext                   words light up as you scroll past
     data-hero                         hero content eases away on scroll
     data-steps / data-step            pinned section: marks the active step
     data-hscroll                      vertical scroll moves a track sideways
     data-story > .chapter             sets --p (0 to 1) as you scroll through
                                       each chapter; CSS uses it for charts
     data-scrub="from|to|dec|pre|suf|sep"  number follows the scroll (inside a chapter)
     data-scrub-path                   SVG line draws as you scroll (inside a chapter)
     data-marquee="0.4"                moves sideways with the scroll (negative = reverse)
     data-lightlist                    list items light up as they reach mid-screen
   ========================================================================== */
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ease = function (t) { return 1 - Math.pow(1 - t, 4); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- split scroll-lit text into words (needed in both modes) ---------- */
  $$('[data-scrolltext]').forEach(function (el) {
    var words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words.map(function (w) { return '<span class="w" aria-hidden="true">' + w + '</span>'; }).join(' ');
  });

  /* ---------- smooth, gliding scroll (mouse/trackpad only) ---------- */
  if (!reduce && window.Lenis && window.matchMedia('(pointer: fine)').matches) {
    var lenis = new window.Lenis({
      duration: 1.15,
      easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
      smoothWheel: true,
      anchors: { offset: -76 }
    });
    (function raf(time) { lenis.raf(time); requestAnimationFrame(raf); })(performance.now());
    window.ghrsLenis = lenis;
  }

  /* ---------- reading progress ---------- */
  var bar = document.querySelector('.read-progress');

  /* ---------- pinned steps: mark the active one (works without motion too) ---------- */
  $$('[data-steps]').forEach(function (wrap) {
    var steps = $$('[data-step]', wrap);
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) wrap.setAttribute('data-active', e.target.getAttribute('data-step'));
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach(function (s) { io.observe(s); });
  });

  if (reduce || !('IntersectionObserver' in window)) {
    $$('[data-reveal],[data-stagger],[data-anim]').forEach(function (el) { el.classList.add('is-in'); });
    $$('[data-scrolltext] .w').forEach(function (w) { w.style.opacity = 1; });
    if (bar) window.addEventListener('scroll', function () {
      var h = document.documentElement, max = h.scrollHeight - h.clientHeight;
      bar.style.transform = 'scaleX(' + (max > 0 ? h.scrollTop / max : 0) + ')';
    }, { passive: true });
    return;
  }

  /* ---------- counters and line drawing ---------- */
  function format(el, v) {
    var d = parseInt(el.getAttribute('data-decimals') || '0', 10);
    var s = el.hasAttribute('data-sep')
      ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
      : v.toFixed(d);
    return (el.getAttribute('data-prefix') || '') + s + (el.getAttribute('data-suffix') || '');
  }
  function count(el) {
    var to = parseFloat(el.getAttribute('data-count')), from = parseFloat(el.getAttribute('data-from') || '0');
    var dur = parseInt(el.getAttribute('data-duration') || '1600', 10), start = null;
    (function step(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      el.textContent = format(el, from + (to - from) * ease(p));
      if (p < 1) requestAnimationFrame(step);
    })(performance.now());
  }
  $$('[data-count]').forEach(function (el) { el.textContent = format(el, parseFloat(el.getAttribute('data-from') || '0')); });
  $$('[data-draw]').forEach(function (p) {
    if (p.getAttribute('data-dash')) { p.style.opacity = '0'; return; }
    var len = p.getTotalLength();
    p.style.strokeDasharray = len; p.style.strokeDashoffset = len;
  });

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target; io.unobserve(el);
      setTimeout(function () {
        if (el.hasAttribute('data-count')) count(el);
        else if (el.hasAttribute('data-draw')) {
          if (el.getAttribute('data-dash')) { el.style.transition = 'opacity .6s ease-out'; el.style.opacity = '1'; }
          else { el.style.transition = 'stroke-dashoffset ' + (el.getAttribute('data-duration') || '1800') + 'ms cubic-bezier(.23,1,.32,1)'; el.style.strokeDashoffset = '0'; }
        } else el.classList.add('is-in');
      }, parseInt(el.getAttribute('data-delay') || '0', 10));
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });
  $$('[data-reveal],[data-stagger],[data-anim],[data-count],[data-draw]').forEach(function (el) { io.observe(el); });

  /* ---------- scroll-scrubbed data story ---------- */
  var chapters = $$('[data-story] .chapter');
  function fmtScrub(spec, v) {
    var a = spec.split('|'), d = parseInt(a[2] || '0', 10);
    var n = a[5] === 'sep' ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : v.toFixed(d);
    return (a[3] || '') + n + (a[4] || '');
  }
  chapters.forEach(function (c) {
    c.style.setProperty('--p', 0);
    c._scrubs = $$('[data-scrub]', c);
    c._paths = $$('[data-scrub-path]', c).map(function (p) {
      var len = p.getTotalLength(); p.style.strokeDasharray = len; p.style.strokeDashoffset = len; return [p, len];
    });
    c._last = -1;
    c._viz = c.querySelector('.viz');
  });
  var marquees = $$('[data-marquee]');
  var lights = $$('[data-lightlist] > li');

  /* ---------- scroll-linked effects ---------- */
  var parallax = $$('[data-parallax]');
  var texts = $$('[data-scrolltext]');
  var hero = document.querySelector('[data-hero]');
  var tracks = $$('[data-hscroll]');
  var desktop = window.matchMedia('(min-width: 1024px) and (min-height: 760px)');
  var wide = window.matchMedia('(min-width: 1024px)');
  var small = window.matchMedia('(max-width: 767px)');

  function sizeTracks() {
    tracks.forEach(function (wrap) {
      var track = wrap.querySelector('.h-track');
      if (!desktop.matches || !track) { wrap.style.height = ''; track && (track.style.transform = ''); return; }
      var gutter = window.innerWidth >= 768 ? 44 : 20;
      var extra = track.scrollWidth + gutter * 2 - wrap.clientWidth;
      wrap.style.height = (window.innerHeight + Math.max(0, extra)) + 'px';
      wrap._extra = Math.max(0, extra);
    });
  }

  var ticking = false;
  function frame() {
    ticking = false;
    var vh = window.innerHeight, doc = document.documentElement;
    if (bar) { var max = doc.scrollHeight - doc.clientHeight; bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, doc.scrollTop / max) : 0) + ')'; }

    parallax.forEach(function (el) {
      var r = el.parentElement.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      var k = parseFloat(el.getAttribute('data-parallax')) || 0.15;
      var off = (r.top + r.height / 2 - vh / 2) * -k;
      el.style.transform = 'translate3d(0,' + off.toFixed(1) + 'px,0) scale(' + (el.getAttribute('data-scale') || 1) + ')';
    });

    texts.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      var start = vh * (small.matches ? 0.95 : 0.85), end = vh * (small.matches ? 0.55 : 0.35);
      var p = Math.min(1, Math.max(0, (start - r.top) / (start - end + r.height * 0.6)));
      var words = el.children, lit = p * words.length;
      for (var i = 0; i < words.length; i++) {
        var o = Math.min(1, Math.max(0.16, lit - i + 0.16));
        words[i].style.opacity = o;
      }
    });

    /* hero drifts down gently on large screens only; fades as you scroll away (not on phones, where the figures sit lower) */
    if (hero) {
      if (wide.matches) {
        var q = Math.min(1, window.scrollY / ((hero.offsetHeight || vh) * 0.8));
        hero.style.transform = 'translate3d(0,' + (q * 80).toFixed(1) + 'px,0)';
        hero.style.opacity = (1 - q * 0.9).toFixed(3);
      } else { hero.style.transform = ''; hero.style.opacity = ''; }
    }

    chapters.forEach(function (c) {
      var r = c.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) return;
      var p;
      if (desktop.matches) {
        var span = Math.max(1, r.height - vh * 0.7);
        p = Math.min(1, Math.max(0, (vh * 0.62 - r.top) / span));
      } else {
        /* phones and tablets: the chart sits under the text, so animate it while the chart itself crosses the screen */
        var vr = (c._viz || c).getBoundingClientRect();
        p = Math.min(1, Math.max(0, (vh * 0.95 - vr.top) / (vh * 0.55)));
      }
      p = Math.round(p * 1000) / 1000;
      if (p === c._last) return;
      c._last = p;
      c.style.setProperty('--p', p);
      c._scrubs.forEach(function (el) {
        var a = el.getAttribute('data-scrub').split('|');
        var from = parseFloat(a[0]), to = parseFloat(a[1]);
        el.textContent = fmtScrub(el.getAttribute('data-scrub'), from + (to - from) * ease(p));
      });
      c._paths.forEach(function (pl) { pl[0].style.strokeDashoffset = (pl[1] * (1 - p)).toFixed(1); });
    });

    lights.forEach(function (li) {
      li.classList.toggle('is-on', li.getBoundingClientRect().top < vh * (small.matches ? 0.85 : 0.62));
    });

    marquees.forEach(function (m) {
      var r = m.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      var k = parseFloat(m.getAttribute('data-marquee')) || 0.4;
      m.style.transform = 'translate3d(' + ((r.top - vh) * k).toFixed(1) + 'px,0,0)';
    });

    tracks.forEach(function (wrap) {
      if (!desktop.matches || !wrap._extra) return;
      var r = wrap.getBoundingClientRect();
      var span = wrap.offsetHeight - vh;
      var p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
      wrap.querySelector('.h-track').style.transform = 'translate3d(' + (-p * wrap._extra).toFixed(1) + 'px,0,0)';
      var prog = wrap.querySelector('.h-progress i');
      if (prog) prog.style.transform = 'scaleX(' + p.toFixed(3) + ')';
    });
  }
  function request() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }

  sizeTracks();
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', function () { sizeTracks(); request(); });
  window.addEventListener('load', function () { sizeTracks(); request(); });
  frame();
})();
