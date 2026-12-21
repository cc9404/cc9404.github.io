(function () {
  // Expand or collapse each project's full story.
  // The motion answers the click, so it shows what changed.
  document.querySelectorAll('[data-project]').forEach(function (project) {
    var button = project.querySelector('.toggle');
    var body = project.querySelector('.project-body');
    if (!button || !body) return;

    button.addEventListener('click', function () {
      var isOpen = project.classList.toggle('open');
      button.setAttribute('aria-expanded', String(isOpen));
      button.textContent = isOpen ? 'Hide the story' : 'Read the full story';
      if (isOpen) {
        body.hidden = false;
      } else {
        // Hide after the collapse transition finishes
        var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        setTimeout(function () {
          if (!project.classList.contains('open')) body.hidden = true;
        }, reduce ? 0 : 460);
      }
    });
  });
})();

// Page loader: keep it visible through the 1.2s check animation,
// then fade it out once the page has finished loading.
(function () {
  var loader = document.getElementById('siteLoader');
  if (!loader) return;

  // Coming back from the résumé page, or landing on a section by its link:
  // skip the loading animation entirely.
  var fromResume = /resume\.html$/.test(document.referrer || '');
  if (location.hash || fromResume) {
    loader.style.display = 'none';
    return;
  }

  document.documentElement.classList.add('is-loading');

  var MIN_SHOW_MS = 1200; // ring (1s) + check (0.2s)
  var start = Date.now();
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function hide() {
    document.documentElement.classList.remove('is-loading');
    loader.classList.add('is-done');
  }

  function finish() {
    var wait = reduce ? 0 : Math.max(0, MIN_SHOW_MS - (Date.now() - start));
    setTimeout(hide, wait);
  }

  if (document.readyState === 'complete') finish();
  else window.addEventListener('load', finish);

  // Safety net: never leave the visitor stuck behind the loader
  setTimeout(hide, 5000);
})();


// Scroll reveal for sections and cards.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');

  var targets = document.querySelectorAll(
    '.section-head, .project, .feature, .skill-card, .edu-card, .exp-item, .footer-inner > *'
  );
  targets.forEach(function (el) { el.classList.add('reveal'); });

  if (reduce || !('IntersectionObserver' in window)) {
    targets.forEach(function (el) { el.classList.add('is-visible'); });
    return;
  }

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });

  targets.forEach(function (el) { observer.observe(el); });
})();




// Company logos: if a logo file is missing, show the text name instead.
(function () {
  document.querySelectorAll('.exp-logo').forEach(function (wrap) {
    var img = wrap.querySelector('img');
    if (!img) return;
    var fallback = wrap.querySelector('.logo-fallback');
    var mark = function () {
      wrap.classList.add('is-missing');
      img.style.display = 'none';
      if (fallback) fallback.hidden = false;
    };
    img.addEventListener('error', mark);
    if (img.complete && img.naturalWidth === 0) mark();
  });
})();


// Always open the page at the top, including when returning to it.
(function () {
  // Land on the section named in the link (for example index.html#experience).
  // Without a hash, start at the top.
  function toTop() {
    var id = location.hash ? decodeURIComponent(location.hash.slice(1)) : '';
    var target = id ? document.getElementById(id) : null;
    if (target) {
      var header = document.querySelector('.topbar');
      var headerH = header ? header.offsetHeight : 0;
      var top = target.getBoundingClientRect().top + window.pageYOffset - headerH - 12;
      window.scrollTo({ top: Math.max(0, top), left: 0, behavior: 'instant' });
      return;
    }
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  document.addEventListener('DOMContentLoaded', toTop);
  window.addEventListener('load', function () { toTop(); setTimeout(toTop, 60); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) toTop(); });
})();


// Nav links: jump directly to the section, highlight the clicked link at once,
// and keep the scroll-spy from flickering through the sections on the way.
(function () {
  var links = document.querySelectorAll('.nav-links a[href^="#"]');
  var header = document.querySelector('.topbar');
  var timer = null;

  links.forEach(function (link) {
    link.addEventListener('click', function (e) {
      var id = link.getAttribute('href').slice(1);
      var target = document.getElementById(id);
      if (!target) return;
      e.preventDefault();

      var headerH = header ? header.offsetHeight : 0;
      var top = target.getBoundingClientRect().top + window.pageYOffset - headerH - 12;

      window.__navLock = true;
      clearTimeout(timer);
      links.forEach(function (l) { l.classList.toggle('active', l === link); });

      window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
      history.replaceState(null, '', '#' + id);

      timer = setTimeout(function () {
        window.__navLock = false;
        if (window.__navSync) window.__navSync();
      }, 700);
    });
  });
})();


// Highlight state: the nav link for the section in view, or the brand name at the top.
// Recomputed from the real scroll position, so returning to the top always restores it.
(function () {
  var brand = document.querySelector('.brand');
  var header = document.querySelector('.topbar');
  var pairs = [];
  // Some nav links cover more than one area of the page. Projects covers both
  // the category stickers (#projects) and the project groups below them (#selected).
  var alsoCovers = { '#projects': ['#selected'] };
  document.querySelectorAll('.nav-links a[href^="#"]').forEach(function (a) {
    var href = a.getAttribute('href');
    var targets = [href].concat(alsoCovers[href] || []);
    targets.forEach(function (h) {
      var el = document.querySelector(h);
      if (el) pairs.push({ link: a, el: el });
    });
  });
  var ticking = false;

  function update() {
    ticking = false;
    if (window.__navLock) return;
    var headerH = header ? header.offsetHeight : 0;
    var line = headerH + 140;
    var current = null;
    // Pick the section whose top is closest above the line (the one on screen),
    // rather than the last link in nav order, since Explore sits above Experience.
    var bestTop = -Infinity;
    pairs.forEach(function (p) {
      var t = p.el.getBoundingClientRect().top;
      if (t <= line && t > bestTop) { bestTop = t; current = p; }
    });
    if (window.pageYOffset < 40) current = null;

    // At the very bottom of the page, the last section (Contact) is the one on screen,
    // even when its top has not reached the reading line yet.
    var atBottom = window.innerHeight + window.pageYOffset >= document.documentElement.scrollHeight - 4;
    if (atBottom && pairs.length) {
      for (var i = pairs.length - 1; i >= 0; i--) {
        if (pairs[i].link.getAttribute('href') === '#contact') { current = pairs[i]; break; }
      }
    }

    // Clear every link first, then mark the one that owns the current area.
    // (A link can own two areas, so toggling per entry would let one undo the other.)
    pairs.forEach(function (p) { p.link.classList.remove('active'); });
    if (current) current.link.classList.add('active');
    if (brand) brand.classList.toggle('is-current', current === null);
  }

  function request() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  window.__navSync = update;
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  window.addEventListener('pageshow', update);
  document.addEventListener('DOMContentLoaded', update);
  window.addEventListener('load', function () { update(); setTimeout(update, 80); });
  update();
})();


// Feature rows: expand or collapse "The full story".
(function () {
  document.querySelectorAll('.feature-toggle').forEach(function (btn) {
    var story = btn.parentElement.querySelector('.feature-story');
    if (!story) return;
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      if (open) {
        story.hidden = true;
      } else {
        story.hidden = false;
      }
    });
  });
})();

// LVMH slide deck: crossfade through the slides, pause on hover, click the dots to jump.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-deck]').forEach(function (deck) {
    var slides = deck.querySelectorAll('.slide');
    var dots = deck.querySelectorAll('.dot');
    var thumb = deck.querySelector('.deck-thumb img');
    if (!slides.length || !thumb) return;
    var current = 0;
    var paused = false;

    function show(n) {
      current = n;
      slides.forEach(function (s, k) { s.classList.toggle('is-active', k === n); });
      dots.forEach(function (d, k) { d.classList.toggle('is-on', k === n); });
      // The thumbnail shows the slide that comes next
      thumb.src = slides[(n + 1) % slides.length].getAttribute('src');
    }

    dots.forEach(function (d, k) {
      d.addEventListener('click', function () { show(k); });
    });
    deck.addEventListener('mouseenter', function () { paused = true; });
    deck.addEventListener('mouseleave', function () { paused = false; });

    if (!reduce) {
      setInterval(function () {
        if (!paused) show((current + 1) % slides.length);
      }, 3800);
    }
  });
})();

// Skills: radial map. Categories fan out from the centre, skills fan out from a category.
(function () {
  var root = document.getElementById('rd');
  if (!root) return;
  var hub = root.querySelector('.rd-hub');
  var cats = Array.prototype.slice.call(root.querySelectorAll('.rd-cat'));
  var skills = Array.prototype.slice.call(root.querySelectorAll('.rd-skill'));
  var svg = root.querySelector('.rd-lines');
  var ev = document.querySelector('.rd-evidence');
  var evSkill = ev.querySelector('.rd-ev-skill');
  var evText = ev.querySelector('.rd-ev-text');
  var evLink = ev.querySelector('.rd-ev-link');
  var CAT_ANGLES = [-90, 30, 150];
  var active = null;
  var NS = 'http://www.w3.org/2000/svg';

  function pt(deg, r) {
    var a = deg * Math.PI / 180;
    return { x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) };
  }
  function place(el, p) { el.style.left = p.x + '%'; el.style.top = p.y + '%'; }
  function line(p, cls) {
    var l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', 50); l.setAttribute('y1', 50);
    l.setAttribute('x2', p.x); l.setAttribute('y2', p.y);
    if (cls) l.setAttribute('class', cls);
    svg.appendChild(l);
  }

  function layout() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    cats.forEach(function (c, i) {
      var p = pt(CAT_ANGLES[i], 26);
      place(c, p);
      line(p, active === i ? 'is-hot' : '');
      c.classList.toggle('is-on', active === i);
      c.setAttribute('aria-expanded', active === i ? 'true' : 'false');
    });
    skills.forEach(function (s) {
      var ci = +s.getAttribute('data-cat'), k = +s.getAttribute('data-k'), n = +s.getAttribute('data-n');
      if (active === ci) {
        var off = (k - (n - 1) / 2) * 18;
        var r = (k % 2 === 0) ? 42 : 50;
        var p = pt(CAT_ANGLES[ci] + off, r);
        place(s, p);
        s.classList.add('is-out');
        s.tabIndex = 0;
        line(p, 'is-hot');
      } else {
        place(s, { x: 50, y: 50 });
        s.classList.remove('is-out', 'is-on');
        s.tabIndex = -1;
      }
    });
    root.classList.toggle('has-active', active !== null);
  }

  function showEvidence(node) {
    skills.forEach(function (s) { s.classList.remove('is-on'); });
    node.classList.add('is-on');
    ev.classList.remove('is-in');
    void ev.offsetWidth;
    evSkill.textContent = node.getAttribute('data-title');
    evText.textContent = node.getAttribute('data-text');
    var href = node.getAttribute('data-href');
    if (href) { evLink.setAttribute('href', href); evLink.hidden = false; } else { evLink.hidden = true; }
    ev.classList.add('is-in');
  }

  function resetEvidence() {
    skills.forEach(function (s) { s.classList.remove('is-on'); });
    ev.classList.remove('is-in');
    void ev.offsetWidth;
    evSkill.textContent = 'Start here';
    evText.textContent = 'Click a category in the diagram to see its skills. Then click a skill to see where I used it.';
    evLink.hidden = true;
    ev.classList.add('is-in');
  }

  cats.forEach(function (c, i) {
    c.addEventListener('click', function () {
      active = (active === i) ? null : i;
      if (active === null) resetEvidence();
      layout();
    });
  });
  skills.forEach(function (s) {
    s.addEventListener('click', function () { if (s.classList.contains('is-out')) showEvidence(s); });
  });
  hub.addEventListener('click', function () {
    active = null;
    resetEvidence();
    layout();
  });

  var t = null;
  window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(layout, 120); });
  layout();
  resetEvidence();
})();
