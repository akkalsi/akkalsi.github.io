/* ==========================================================================
   Site analysis viewer: a LiDAR-style point cloud of a house on its lot,
   coloured by elevation, with planning overlays (lot line, setback,
   zoning envelope, potential garden suite). Plain canvas, no libraries.

   World units are metres. x = across the lot, y = up, z = depth
   (the street is at +z).
   ========================================================================== */
(function () {
  'use strict';

  var viewer = document.getElementById('viewer');
  var canvas = document.getElementById('siteCanvas');
  if (!viewer || !canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var labelsEl = document.getElementById('viewerLabels');
  var replayBtn = document.getElementById('viewerReplay');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Deterministic randomness: the same cloud on every visit ----
  var seed = 20261219;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function rr(a, b) { return a + (b - a) * rnd(); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(v) { v = clamp(v, 0, 1); return 1 - Math.pow(1 - v, 3); }

  // ---- Timeline (seconds) ----
  var T = { lot: 0.3, lotDur: 1.4, scan: 1.4, scanDur: 3.2, setback: 4.8, env: 5.5, envDur: 1.3, suite: 7.0, suiteDur: 1.0, turn: 6.6, turnDur: 2.6 };

  // ---- Site ----
  var EXT = { x: 10, z0: -17, z1: 18.5 };            // extent of the scanned tile
  var LOT = { x0: -7, x1: 7, z0: -15, z1: 15 };     // 14 m x 30 m lot
  var SETBACK = { x0: -5.8, x1: 5.8, z0: -8.5, z1: 9 };
  var ENV_H = 11;                                   // permitted height
  var HOUSE = { x0: -4.5, x1: 4.5, z0: -6, z1: 4, h: 6, ridge: 9.2 };
  var SUITE = { x0: -2.6, x1: 2.6, z0: -13.6, z1: -9.8, h: 4.2 };
  var TREES = [ // x, z, canopy radius, canopy centre height
    [-5.9, -8.6, 1.7, 4.8], [5.6, -14.0, 1.8, 4.9], [-5.4, 11.6, 2.6, 6.0],
    [5.5, 11.2, 2.1, 5.0], [6.1, -2.0, 1.5, 4.4]
  ];

  // ---- Build the point cloud ----
  // kind: 0 ground, 1 street, 2 structure, 3 vegetation, 4 neighbouring buildings
  var raw = [];
  function add(x, y, z, k) {
    if (x < -EXT.x || x > EXT.x || z < EXT.z0 || z > EXT.z1) return;
    raw.push(x, y, z, k);
  }

  var i, x, y, z;
  // Ground (lawn and yards)
  for (i = 0; i < 3800; i++) add(rr(-10, 10), rr(-0.03, 0.03), rr(-17, 15.4), 0);
  // Sidewalk and street
  for (i = 0; i < 400; i++) add(rr(-10, 10), 0.05, rr(15.4, 16.6), 1);
  for (i = 0; i < 640; i++) add(rr(-10, 10), -0.15, rr(16.6, 18.5), 1);

  // House walls with window and door openings left empty, as in a real scan
  function inRanges(v, ranges) {
    for (var r = 0; r < ranges.length; r++) if (v >= ranges[r][0] && v <= ranges[r][1]) return true;
    return false;
  }
  var H = HOUSE;
  var WIN_Y = [[0.9, 2.3], [3.4, 5.1]];
  var FRONT_X = [[-3.5, -1.6], [1.6, 3.5]];
  var SIDE_Z = [[-4.6, -2.6], [0.2, 2.2]];
  function wallPoint(face) {
    var yy = rr(0, H.h), u;
    if (face === 'front' || face === 'back') {
      u = rr(H.x0, H.x1);
      if (inRanges(u, FRONT_X) && inRanges(yy, WIN_Y)) return;
      if (face === 'front' && u > -0.6 && u < 0.6 && yy < 2.3) return; // door
      add(u, yy, face === 'front' ? H.z1 : H.z0, 2);
    } else {
      u = rr(H.z0, H.z1);
      if (inRanges(u, SIDE_Z) && inRanges(yy, WIN_Y)) return;
      add(face === 'left' ? H.x0 : H.x1, yy, u, 2);
    }
  }
  for (i = 0; i < 1100; i++) { wallPoint('front'); wallPoint('back'); }
  for (i = 0; i < 1200; i++) { wallPoint('left'); wallPoint('right'); }
  // Gable roof, ridge running front to back, with a small overhang
  for (i = 0; i < 4800; i++) {
    var side = rnd() < 0.5 ? -1 : 1, u2 = rnd();
    add(side * 4.8 * (1 - u2), 5.85 + (H.ridge - 5.85) * u2, rr(H.z0 - 0.3, H.z1 + 0.3), 2);
  }
  // Gable end triangles
  for (i = 0; i < 700; i++) {
    x = rr(H.x0, H.x1);
    y = H.h + rnd() * (H.ridge - H.h) * (1 - Math.abs(x) / 4.5);
    add(x, y, rnd() < 0.5 ? H.z0 : H.z1, 2);
  }

  // Trees: canopy shells with a sparse underside, plus trunks
  TREES.forEach(function (t) {
    var n = Math.round(640 * Math.pow(t[2] / 2.4, 2));
    for (var k = 0; k < n; k++) {
      var th = rnd() * Math.PI * 2, ph = Math.acos(rr(-1, 1));
      var dy = Math.cos(ph);
      if (dy < -0.4 && rnd() < 0.65) continue;
      var rad = t[2] * (0.7 + 0.3 * Math.sqrt(rnd()));
      add(t[0] + rad * Math.sin(ph) * Math.cos(th), t[3] + rad * dy * 0.85, t[1] + rad * Math.sin(ph) * Math.sin(th), 3);
    }
    for (k = 0; k < 40; k++) add(t[0] + rr(-0.15, 0.15), rr(0, t[3] - t[2] * 0.6), t[1] + rr(-0.15, 0.15), 3);
  });

  // Neighbouring houses at the tile edges (walls facing the lot and roofs)
  [-1, 1].forEach(function (s) {
    for (i = 0; i < 330; i++) add(s * 8.6, rr(0, 5.5), rr(-5, 5), 4);
    for (i = 0; i < 570; i++) {
      x = s * rr(8.6, 12);
      add(x, 5.5 + (Math.abs(x) - 8.6) * 0.6, rr(-5.3, 5.3), 4);
    }
    for (i = 0; i < 180; i++) add(s * rr(8.6, 12), rr(0, 5.5), 5, 4);
  });

  var N = raw.length / 4;

  // ---- Colour buckets: elevation ramp for structures and vegetation ----
  var RAMP_STEPS = 24;
  var B_GROUND = RAMP_STEPS, B_STREET = RAMP_STEPS + 1, B_CONTEXT = RAMP_STEPS + 2;
  var BUCKETS = RAMP_STEPS + 3;
  function bucketOf(yv, k) {
    if (k === 0) return B_GROUND;
    if (k === 1) return B_STREET;
    if (k === 4) return B_CONTEXT;
    return Math.round(clamp(yv / 9.4, 0, 1) * (RAMP_STEPS - 1));
  }

  // Sort points by bucket so each colour is drawn in one pass
  var order = [];
  for (i = 0; i < N; i++) order.push(i);
  var bucketIdx = new Uint8Array(N);
  for (i = 0; i < N; i++) bucketIdx[i] = bucketOf(raw[i * 4 + 1], raw[i * 4 + 3]);
  order.sort(function (a, b) { return bucketIdx[a] - bucketIdx[b]; });

  var PX = new Float32Array(N), PY = new Float32Array(N), PZ = new Float32Array(N), REV = new Float32Array(N);
  var bucketStart = new Int32Array(BUCKETS + 1);
  for (i = 0; i < N; i++) {
    var o = order[i];
    PX[i] = raw[o * 4]; PY[i] = raw[o * 4 + 1]; PZ[i] = raw[o * 4 + 2];
    // The scan line sweeps across x; each point appears as the line passes it
    REV[i] = T.scan + ((PX[i] + EXT.x) / (2 * EXT.x)) * T.scanDur + rr(0, 0.08);
    bucketStart[bucketIdx[o] + 1]++;
  }
  for (i = 0; i < BUCKETS; i++) bucketStart[i + 1] += bucketStart[i];

  // ---- Palette (follows the light / dark theme) ----
  var pal, bucketColor = [];
  function hexToRgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function readPalette() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    pal = dark ? {
      ramp: ['#4F8E77', '#8FBF9F', '#D9C38A', '#F2B441', '#E8926B'],
      ground: 'rgba(110,170,145,0.55)', street: 'rgba(150,160,155,0.45)', context: 'rgba(160,175,168,0.45)',
      grid: 'rgba(243,238,227,0.06)', lot: '#8DC4AC', setback: '#F2B441',
      env: 'rgba(141,196,172,0.5)', envFill: 'rgba(141,196,172,0.035)',
      suite: '#FFD27A', suiteRGB: [242, 180, 65], suiteFill: 'rgba(242,180,65,0.22)', flash: '#FFF1CC', scan: '242,180,65'
    } : {
      ramp: ['#4E7C6A', '#7FA48E', '#C9B07A', '#D99A3A', '#C46F4B'],
      ground: 'rgba(78,124,106,0.5)', street: 'rgba(120,130,125,0.4)', context: 'rgba(130,140,135,0.4)',
      grid: 'rgba(30,50,42,0.06)', lot: '#3D6657', setback: '#D08A2C',
      env: 'rgba(61,102,87,0.45)', envFill: 'rgba(61,102,87,0.03)',
      suite: '#A8661E', suiteRGB: [226, 150, 60], suiteFill: 'rgba(217,154,58,0.22)', flash: '#E8A13A', scan: '217,154,58'
    };
    var stops = pal.ramp.map(hexToRgb);
    for (var b = 0; b < RAMP_STEPS; b++) {
      var tt = b / (RAMP_STEPS - 1) * (stops.length - 1);
      var s0 = Math.floor(tt), s1 = Math.min(s0 + 1, stops.length - 1), f = tt - s0;
      var c = [0, 1, 2].map(function (j) { return Math.round(stops[s0][j] + (stops[s1][j] - stops[s0][j]) * f); });
      bucketColor[b] = 'rgb(' + c.join(',') + ')';
    }
    bucketColor[B_GROUND] = pal.ground;
    bucketColor[B_STREET] = pal.street;
    bucketColor[B_CONTEXT] = pal.context;
  }
  readPalette();

  // ---- Camera ----
  var W = 0, Hh = 0, dpr = 1;
  var baseYaw = -0.72, yaw = baseYaw, pitch = 0.55;
  var R = 56, F = 1, ptScale = 1, TX = 0, TY = 3, TZ = 0;
  var cyw, syw, cp, sp;
  function setCamera() { cyw = Math.cos(yaw); syw = Math.sin(yaw); cp = Math.cos(pitch); sp = Math.sin(pitch); }
  var out = [0, 0, 0];
  function proj(px, py, pz) {
    px -= TX; py -= TY; pz -= TZ;
    var x1 = px * cyw - pz * syw;
    var z1 = px * syw + pz * cyw;
    var y2 = py * cp - z1 * sp;
    var z2 = py * sp + z1 * cp;
    var d = R - z2;
    out[0] = W / 2 + x1 * F / d;
    out[1] = Hh * 0.47 - y2 * F / d;
    out[2] = d;
    return out;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var r = canvas.getBoundingClientRect();
    W = Math.round(r.width * dpr); Hh = Math.round(r.height * dpr);
    canvas.width = W; canvas.height = Hh;
    // Fit the site to whichever side is tighter, so it fills wide and tall stages alike
    F = Math.min(W * 1.6, Hh * 1.75); // narrow screens may crop the outer ground a little
    ptScale = clamp(F / dpr / 740, 0.85, 1.5);
    LABELS.forEach(function (l) { l.w = 0; }); // re-measure label text after a resize
    if (!running) render();
  }

  // ---- Drawing helpers ----
  function path3(pts, closed) {
    ctx.beginPath();
    for (var k = 0; k < pts.length; k++) {
      var p = proj(pts[k][0], pts[k][1], pts[k][2]);
      if (k === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
    }
    if (closed) ctx.closePath();
  }
  function rectPts(b, yv) { return [[b.x0, yv, b.z0], [b.x1, yv, b.z0], [b.x1, yv, b.z1], [b.x0, yv, b.z1]]; }

  // Draw a closed rectangle outline up to a fraction of its perimeter
  function partialRect(b, yv, frac) {
    var pts = rectPts(b, yv); pts.push(pts[0]);
    var lens = [], total = 0;
    for (var k = 0; k < 4; k++) {
      var l = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][2] - pts[k][2]);
      lens.push(l); total += l;
    }
    var left = total * frac;
    ctx.beginPath();
    var p = proj(pts[0][0], yv, pts[0][2]); ctx.moveTo(p[0], p[1]);
    for (k = 0; k < 4 && left > 0; k++) {
      var f = Math.min(1, left / lens[k]);
      var px = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f;
      var pz = pts[k][2] + (pts[k + 1][2] - pts[k][2]) * f;
      p = proj(px, yv, pz); ctx.lineTo(p[0], p[1]);
      left -= lens[k];
    }
  }

  function box(b, h, stroke, fill, lw) {
    var bottom = rectPts(b, 0.02), top = rectPts(b, h);
    ctx.fillStyle = fill;
    path3(top, true); ctx.fill();
    // two sides facing the viewer get a light fill too, for volume
    path3([bottom[1], bottom[2], top[2], top[1]], true); ctx.fill();
    path3([bottom[2], bottom[3], top[3], top[2]], true); ctx.fill();
    ctx.strokeStyle = stroke; ctx.lineWidth = lw;
    path3(bottom, true); ctx.stroke();
    path3(top, true); ctx.stroke();
    for (var k = 0; k < 4; k++) { path3([bottom[k], top[k]]); ctx.stroke(); }
  }

  // A solid, shaded block for the proposed building, so it reads as new design
  // against the scanned point cloud. Faces are drawn far to near.
  function solidBox(b, h, rgb, edge, lw) {
    var bot = rectPts(b, 0.03), top = rectPts(b, h);
    var faces = [
      { pts: top, shade: 1 },
      { pts: [bot[0], bot[1], top[1], top[0]], shade: 0.7 },  // rear (z0)
      { pts: [bot[1], bot[2], top[2], top[1]], shade: 0.84 }, // right (x1)
      { pts: [bot[2], bot[3], top[3], top[2]], shade: 0.7 },  // front (z1)
      { pts: [bot[3], bot[0], top[0], top[3]], shade: 0.84 }  // left (x0)
    ];
    faces.forEach(function (f) {
      var dsum = 0;
      for (var k = 0; k < 4; k++) dsum += proj(f.pts[k][0], f.pts[k][1], f.pts[k][2])[2];
      f.d = dsum / 4;
    });
    faces.sort(function (a, b2) { return b2.d - a.d; });
    function fillOf(f) {
      return 'rgb(' + Math.round(rgb[0] * f.shade) + ',' + Math.round(rgb[1] * f.shade) + ',' + Math.round(rgb[2] * f.shade) + ')';
    }
    // Soft glow behind the whole block
    ctx.save();
    ctx.shadowColor = 'rgba(' + rgb.join(',') + ',0.85)'; ctx.shadowBlur = 18 * dpr;
    faces.forEach(function (f) { ctx.fillStyle = fillOf(f); path3(f.pts, true); ctx.fill(); });
    ctx.restore();
    // Then each face far to near with its own edges, so hidden edges stay hidden
    ctx.strokeStyle = edge; ctx.lineWidth = lw;
    faces.forEach(function (f) {
      ctx.fillStyle = fillOf(f);
      path3(f.pts, true); ctx.fill(); ctx.stroke();
    });
  }

  // ---- Labels that follow 3D anchor points ----
  var LABELS = [
    { text: 'Lot · 14 × 30 m', at: [-7, 0, 15], t: T.lot + T.lotDur },
    { text: 'Setback', at: [5.8, 0, 9], t: T.setback + 0.4 },
    { text: 'Zoning envelope · 11 m', at: [-5.8, ENV_H, 9], t: T.env + T.envDur },
    { text: 'New garden suite', at: [0, SUITE.h, (SUITE.z0 + SUITE.z1) / 2], t: T.suite + T.suiteDur, accent: true }
  ];
  LABELS.forEach(function (l) {
    l.el = document.createElement('span');
    l.el.className = 'vlabel' + (l.accent ? ' vlabel--accent' : '');
    l.el.innerHTML = '<span class="vlabel-dot"></span><span class="vlabel-line"></span><span class="vlabel-text"></span>';
    l.textEl = l.el.querySelector('.vlabel-text');
    l.textEl.textContent = l.text;
    labelsEl.appendChild(l.el);
  });

  // ---- Step list beside the stage ----
  var steps = Array.prototype.map.call(document.querySelectorAll('#viewerSteps li'), function (li) {
    return { el: li, at: parseFloat(li.getAttribute('data-at')) };
  });
  var lastStepKey = '';
  function syncSteps() {
    var cur = -1;
    for (var k = 0; k < steps.length; k++) if (t >= steps[k].at) cur = k;
    var finished = t >= T.suite + T.suiteDur + 1; // the amber marker clears once the sequence ends
    var key = cur + (finished ? 'f' : '');
    if (key === lastStepKey) return;
    lastStepKey = key;
    steps.forEach(function (st, k) {
      st.el.classList.toggle('is-done', k <= cur);
      st.el.classList.toggle('is-current', k === cur && !finished);
    });
  }

  // ---- Render one frame at time t ----
  var t = 0;
  function render() {
    yaw = viewYaw();
    setCamera();
    ctx.clearRect(0, 0, W, Hh);
    ctx.lineJoin = 'round';

    // Ground grid
    ctx.strokeStyle = pal.grid; ctx.lineWidth = dpr;
    ctx.globalAlpha = ease(t / 0.8);
    ctx.beginPath();
    for (var gx = -EXT.x; gx <= EXT.x; gx += 2) {
      var a = proj(gx, 0, EXT.z0); ctx.moveTo(a[0], a[1]);
      a = proj(gx, 0, EXT.z1); ctx.lineTo(a[0], a[1]);
    }
    for (var gz = -16; gz <= 18; gz += 2) {
      a = proj(-EXT.x, 0, gz); ctx.moveTo(a[0], a[1]);
      a = proj(EXT.x, 0, gz); ctx.lineTo(a[0], a[1]);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Lot line, drawn progressively
    var lotFrac = ease((t - T.lot) / T.lotDur);
    if (lotFrac > 0) {
      ctx.strokeStyle = pal.lot; ctx.lineWidth = 1.6 * dpr;
      partialRect(LOT, 0.03, lotFrac); ctx.stroke();
    }

    // Setback line (dashed)
    var sbA = ease((t - T.setback) / 0.8);
    if (sbA > 0) {
      ctx.globalAlpha = sbA;
      ctx.strokeStyle = pal.setback; ctx.lineWidth = 1.2 * dpr;
      ctx.setLineDash([5 * dpr, 5 * dpr]);
      path3(rectPts(SETBACK, 0.04), true); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Points, one colour bucket at a time
    var flash = [];
    var baseSize = 1.5 * dpr * ptScale;
    for (var b = 0; b < BUCKETS; b++) {
      var s = bucketStart[b], e = bucketStart[b + 1];
      if (s === e) continue;
      ctx.fillStyle = bucketColor[b];
      ctx.beginPath();
      for (var k = s; k < e; k++) {
        var age = t - REV[k];
        if (age < 0) continue;
        var p = proj(PX[k], PY[k], PZ[k]);
        var sz = baseSize * R / p[2];
        if (age < 0.35) { flash.push(p[0], p[1], sz * 1.6); continue; }
        ctx.rect(p[0] - sz / 2, p[1] - sz / 2, sz, sz);
      }
      ctx.fill();
    }
    if (flash.length) {
      ctx.fillStyle = pal.flash;
      ctx.beginPath();
      for (k = 0; k < flash.length; k += 3) ctx.rect(flash[k] - flash[k + 2] / 2, flash[k + 1] - flash[k + 2] / 2, flash[k + 2], flash[k + 2]);
      ctx.fill();
    }

    // Scan plane sweeping across the tile
    var sc = (t - T.scan) / T.scanDur;
    if (sc > 0 && sc < 1) {
      var sx = -EXT.x + 2 * EXT.x * sc;
      ctx.fillStyle = 'rgba(' + pal.scan + ',0.08)';
      path3([[sx, 0, EXT.z0], [sx, 0, EXT.z1], [sx, 10, EXT.z1], [sx, 10, EXT.z0]], true); ctx.fill();
      ctx.strokeStyle = 'rgba(' + pal.scan + ',0.75)'; ctx.lineWidth = 1.2 * dpr;
      path3([[sx, 0, EXT.z0], [sx, 0, EXT.z1]]); ctx.stroke();
    }

    // Zoning envelope wireframe, rising to the permitted height
    var envH = ENV_H * ease((t - T.env) / T.envDur);
    if (envH > 0.05) box(SETBACK, envH, pal.env, pal.envFill, 1 * dpr);

    // Potential garden suite
    var suiteA = ease((t - T.suite) / 0.4);
    if (suiteA > 0) { // footprint first, then the block rises out of it
      ctx.globalAlpha = suiteA; ctx.fillStyle = pal.suiteFill;
      path3(rectPts(SUITE, 0.03), true); ctx.fill();
      ctx.globalAlpha = 1;
    }
    var suiteH = SUITE.h * ease((t - T.suite) / T.suiteDur);
    if (suiteH > 0.05) solidBox(SUITE, suiteH, pal.suiteRGB, pal.suite, 1.6 * dpr);

    // Labels
    LABELS.forEach(function (l) {
      var q = proj(l.at[0], l.at[1], l.at[2]);
      var lx = q[0] / dpr, cw = W / dpr;
      l.el.style.transform = 'translate(' + lx.toFixed(1) + 'px,' + (q[1] / dpr).toFixed(1) + 'px)';
      l.el.classList.toggle('is-on', t >= l.t);
      // Keep the text box inside the stage; the dot stays on its anchor
      if (!l.w) l.w = l.textEl.offsetWidth;
      var shift = 0, pad = 8;
      if (lx - l.w / 2 < pad) shift = pad - (lx - l.w / 2);
      else if (lx + l.w / 2 > cw - pad) shift = (cw - pad) - (lx + l.w / 2);
      if (shift !== l.shift) { l.shift = shift; l.textEl.style.transform = 'translateX(calc(-50% + ' + shift.toFixed(1) + 'px))'; }
    });

    syncSteps();
  }

  // Sway gently around a three-quarter view; once the garden suite appears,
  // swing round to the rear yard so the new building is in the foreground.
  var TURN = -1.55;
  function viewYaw() {
    return baseYaw + TURN * ease((t - T.turn) / T.turnDur) + 0.25 * Math.sin(t * 0.16);
  }

  // ---- Animation loop: runs only while the viewer is on screen ----
  var running = false, visible = true, dragging = false, lastTs = 0;
  function loop(ts) {
    if (!running) return;
    var dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0;
    lastTs = ts;
    t += dt;
    render();
    requestAnimationFrame(loop);
  }
  function start() {
    if (running || reduce || !visible || document.hidden) return;
    running = true; lastTs = 0;
    requestAnimationFrame(loop);
  }
  function stop() { running = false; }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start(); else stop();
    }).observe(viewer);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });

  // ---- Drag to rotate (horizontal drag only on touch, so the page still scrolls) ----
  var lastX = 0, lastY = 0;
  canvas.addEventListener('pointerdown', function (e) {
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    baseYaw += (e.clientX - lastX) * 0.008;
    pitch = clamp(pitch + (e.clientY - lastY) * 0.004, 0.3, 1.1);
    lastX = e.clientX; lastY = e.clientY;
    if (!running) render();
  });
  function endDrag() { dragging = false; }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  if (replayBtn) replayBtn.addEventListener('click', function () {
    t = 0;
    if (reduce) { t = 100; render(); }
    start();
  });

  // Theme changes recolour the cloud
  new MutationObserver(function () { readPalette(); if (!running) render(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);

  if (reduce) t = 100; // show the finished analysis without motion
  resize();
  start();
})();
