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
    // only on the home page: the brand underline should not show on pages without sections (e.g. the résumé)
    if (brand && pairs.length) brand.classList.toggle('is-current', current === null);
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

// Skills: flip cards. Each category is a stack; tap the top card to flip it, or move to the next card.
(function () {
  var cols = document.querySelectorAll('#skills .fc-col');
  cols.forEach(function (col) {
    var stack = col.querySelector('.fc-stack');
    var order = Array.prototype.slice.call(stack.querySelectorAll('.fc-card'));
    var counter = col.querySelector('.fc-count');
    var nextBtn = col.querySelector('.fc-next');
    var seen = 0;

    function layout() {
      order.forEach(function (card, i) {
        card.style.zIndex = order.length - i;
        card.style.setProperty('--i', i);
        card.classList.toggle('is-top', i === 0);
        card.setAttribute('tabindex', i === 0 ? '0' : '-1');
      });
      counter.textContent = ((seen % order.length) + 1) + ' / ' + order.length;
    }

    function flipTop() {
      var top = order[0];
      var on = !top.classList.contains('is-flipped');
      top.classList.toggle('is-flipped', on);
      top.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    order.forEach(function (card) {
      card.addEventListener('click', function (e) {
        if (e.target.closest('a')) { e.stopPropagation(); return; }
        if (card === order[0]) flipTop();
      });
      card.addEventListener('keydown', function (e) {
        if ((e.key === 'Enter' || e.key === ' ') && card === order[0]) { e.preventDefault(); flipTop(); }
      });
    });

    nextBtn.addEventListener('click', function () {
      var top = order.shift();
      top.classList.remove('is-flipped');
      top.setAttribute('aria-pressed', 'false');
      order.push(top);
      seen++;
      layout();
    });

    layout();
  });
})();

// Side rail: shows the reader's place on the page and jumps to any section.
(function () {
  if (!document.getElementById('projects')) return;
  var WANT = [
    { id: 'top', label: 'Home' },
    { id: 'experience', label: 'Experience' },
    { id: 'skills', label: 'Skills' },
    { id: 'projects', label: 'Projects' },
    { id: 'education', label: 'Education' },
    { id: 'toolkit', label: 'Toolkit' },
    { id: 'certs', label: 'Certifications' },
    { id: 'contact', label: 'Contact' }
  ];
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // keep only the sections that exist, in the order they appear on the page
  var items = WANT.map(function (w) {
    var el = w.id === 'top' ? document.body : document.getElementById(w.id);
    return el ? { label: w.label, el: el } : null;
  }).filter(Boolean);
  function pageTop(it) {
    return it.label === 'Home' ? -1 : it.el.getBoundingClientRect().top + window.pageYOffset;
  }
  items.sort(function (a, b) { return pageTop(a) - pageTop(b); });

  var rail = document.createElement('nav');
  rail.className = 'rail';
  rail.setAttribute('aria-label', 'Page sections');
  rail.innerHTML = '<div class="rail-track"><div class="rail-fill"></div></div><ol class="rail-list"></ol>';
  document.body.appendChild(rail);
  var list = rail.querySelector('.rail-list');
  list.style.position = 'relative';
  var fill = rail.querySelector('.rail-fill');

  items.forEach(function (it, i) {
    var li = document.createElement('li');
    li.innerHTML = '<button class="rail-dot" type="button" aria-label="Go to ' + it.label + '"></button><span class="rail-label">' + it.label + '</span>';
    li.querySelector('button').addEventListener('click', function () {
      var header = document.querySelector('.topbar');
      var headerH = header ? header.offsetHeight : 0;
      var y = it.label === 'Home' ? 0 : it.el.getBoundingClientRect().top + window.pageYOffset - headerH - 12;
      window.scrollTo({ top: Math.max(0, y), left: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
    list.appendChild(li);
    it.li = li;
  });

  var ticking = false;
  function placeDots() {
    var docH = document.documentElement.scrollHeight || 1;
    items.forEach(function (it) {
      var pct = Math.max(0, pageTop(it)) / docH * 100;
      it.li.style.position = 'absolute';
      it.li.style.left = '0';
      it.li.style.top = pct + '%';
      it.li.style.transform = 'translateY(-50%)';
    });
  }

  // is the background behind a point dark? (samples the empty right margin at that height)
  function isDarkAt(y) {
    var x = window.innerWidth - 40;
    // look through the stack and skip the page loader, which can briefly cover the page
    var stack = document.elementsFromPoint(x, y);
    var el = null;
    for (var s = 0; s < stack.length; s++) {
      if (!stack[s].closest('.site-loader')) { el = stack[s]; break; }
    }
    while (el && el !== document.documentElement) {
      var m = getComputedStyle(el).backgroundColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (m && (m[4] === undefined || parseFloat(m[4]) > 0.5)) {
        return (0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3]) < 110;
      }
      el = el.parentElement;
    }
    return false;
  }

  function update() {
    ticking = false;
    var docH = document.documentElement.scrollHeight || 1;
    var progress = Math.min(1, window.pageYOffset / docH);
    fill.style.height = (progress * 100) + '%';

    // the active item is the last section whose top has reached the middle of the screen
    var line = window.pageYOffset + window.innerHeight * 0.4;
    var active = 0;
    var best = -Infinity;
    items.forEach(function (it, i) {
      var top = pageTop(it);
      if (top <= line && top > best) { best = top; active = i; }
    });
    // at the very bottom the last section can never reach the reading line, so it takes over
    var atBottom = window.innerHeight + window.pageYOffset >= document.documentElement.scrollHeight - 4;
    if (atBottom) active = items.length - 1;
    items.forEach(function (it, i) {
      it.li.classList.toggle('is-active', i === active);
      it.li.querySelector('button').setAttribute('aria-current', i === active ? 'true' : 'false');
    });
    // switch the rail to light colours while it sits over a dark part of the page
    var act = items[active].li.getBoundingClientRect();
    rail.classList.toggle('on-dark', isDarkAt(act.top + act.height / 2));
  }
  var settle = null;
  function request() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
    // check once more when scrolling stops, so the final state is always right
    clearTimeout(settle);
    settle = setTimeout(update, 160);
  }

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  placeDots();
  window.addEventListener('load', function () { placeDots(); update(); });
  window.addEventListener('resize', placeDots);
  update();
})();

// ETHAN CHOU: jump straight to the top, without a slow smooth scroll that lights up every section on the way.
(function () {
  var brand = document.querySelector('.brand[href="#top"]');
  if (!brand) return;
  brand.addEventListener('click', function (e) {
    e.preventDefault();
    window.__navLock = true;
    document.querySelectorAll('.nav-links a').forEach(function (a) { a.classList.remove('active'); });
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    history.replaceState(null, '', location.pathname + location.search);
    setTimeout(function () {
      window.__navLock = false;
      if (window.__navSync) window.__navSync();
    }, 700);
  });
})();
