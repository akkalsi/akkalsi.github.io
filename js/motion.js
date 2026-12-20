(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // ---- Scroll progress bar ----
  var bar = document.createElement('div');
  bar.className = 'progress-bar';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);

  // ---- Hero headline: split into words for a staggered entrance ----
  var h1 = document.querySelector('.hero h1');
  if (h1 && !reduce) {
    h1.classList.remove('reveal'); // the words animate individually instead
    var index = 0;
    (function splitNode(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var parts = child.textContent.split(/(\s+)/);
          var frag = document.createDocumentFragment();
          parts.forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(' '));
            } else {
              var span = document.createElement('span');
              span.className = 'split-word';
              span.style.setProperty('--i', index++);
              span.textContent = part;
              frag.appendChild(span);
            }
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1) {
          splitNode(child);
        }
      });
    })(h1);
  }


  // ---- Timeline: fill the line as the reader scrolls ----
  var timeline = document.querySelector('.timeline');

  // ---- Nav: highlight the section currently in view ----
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.site-nav a[href^="#"]'));
  var sections = navLinks.map(function (a) {
    return document.querySelector(a.getAttribute('href'));
  });

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var y = window.scrollY;
      var vh = window.innerHeight;
      var max = document.documentElement.scrollHeight - vh;

      bar.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0);

      if (timeline) {
        var r = timeline.getBoundingClientRect();
        var p = (vh * 0.75 - r.top) / r.height;
        p = Math.max(0, Math.min(1, p));
        timeline.style.setProperty('--tl', p.toFixed(3));
      }

      var current = -1;
      sections.forEach(function (sec, i) {
        if (sec && sec.getBoundingClientRect().top < vh * 0.4) current = i;
      });
      navLinks.forEach(function (a, i) {
        a.classList.toggle('is-active', i === current);
      });
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  // Mark the timeline visible so its dots start pulsing once it enters view.
  if (timeline && 'IntersectionObserver' in window) {
    var tio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { timeline.classList.add('is-visible'); tio.disconnect(); }
      });
    }, { threshold: 0.2 });
    tio.observe(timeline);
  }

  // Cards and steps: reveal the stat bars and step rings via the shared .is-visible class.
  // (styles.css already toggles .is-visible on .reveal elements.)

  if (reduce || !finePointer) return;

  // ---- Magnetic buttons: they lean slightly toward the pointer ----
  document.querySelectorAll('.btn').forEach(function (btn) {
    btn.addEventListener('pointermove', function (e) {
      var r = btn.getBoundingClientRect();
      var x = e.clientX - (r.left + r.width / 2);
      var y = e.clientY - (r.top + r.height / 2);
      btn.style.transform = 'translate(' + (x * 0.18).toFixed(1) + 'px, ' + (y * 0.25).toFixed(1) + 'px)';
    });
    btn.addEventListener('pointerleave', function () { btn.style.transform = ''; });
  });

  // ---- Card spotlight: track the pointer for the glow ----
  document.querySelectorAll('.card').forEach(function (card) {
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });
})();
