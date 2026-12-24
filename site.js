/* ============================================================
   site.js — shared by every page (loaded with `defer`)
   1. Fast preloader (about 0.9 s)
   2. 3D network globe in the homepage hero (canvas, no libraries)
   3. Mouse parallax in the hero
   4. 3D tilt on cards (mouse devices only)
   ============================================================ */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ── 1. PRELOADER ──────────────────────────────────────────
     Timeline: lines appear in 0.2 s, counter runs 0.42 s, then
     "ACCESS GRANTED" holds 0.24 s and the overlay fades in 0.22 s.
     It also waits (max 1.3 s) for the web fonts, so the page never
     flashes in a fallback font after the overlay disappears.      */
  function runPreloader() {
    var pre = doc.getElementById('preloader');
    if (!pre) return;

    // The tiny script in <head> decides this before the page paints.
    if (root.classList.contains('no-preloader')) {
      pre.remove();
      return;
    }

    try { sessionStorage.setItem('portfolioPreloaderShown', 'true'); } catch (e) {}

    var counter = doc.getElementById('loadingPercent');
    var access = doc.getElementById('accessGranted');
    var bar = pre.querySelector('.line4');
    var lines = pre.querySelectorAll('.terminal-line');
    var finished = false;

    Array.prototype.forEach.call(lines, function (line, i) {
      if (line !== access) setTimeout(function () { line.classList.add('preloader-show'); }, i * 90);
    });

    function finish() {
      if (finished) return;
      finished = true;
      pre.classList.add('hidden');
      setTimeout(function () { if (pre.parentNode) pre.parentNode.removeChild(pre); }, 300);
    }

    function grant() {
      if (access) access.classList.add('preloader-show');
      setTimeout(finish, 240);
    }

    var fontsReady = (doc.fonts && doc.fonts.ready) ? doc.fonts.ready : Promise.resolve();
    var cap = new Promise(function (resolve) { setTimeout(resolve, 1300); });

    var DURATION = 420;
    var start = null;
    function tick(ts) {
      if (start === null) start = ts;
      var t = Math.min(1, (ts - start) / DURATION);
      var eased = 1 - Math.pow(1 - t, 3);
      var pct = Math.round(eased * 100);
      if (counter) counter.textContent = pct + '%';
      if (bar) bar.style.setProperty('--p', pct);
      if (t < 1) requestAnimationFrame(tick);
      else Promise.race([fontsReady, cap]).then(grant);
    }
    requestAnimationFrame(tick);

    // Hard stop, in case the tab was in the background and animation frames paused
    setTimeout(finish, 3000);
  }

  /* ── 2 + 3. HERO GLOBE AND PARALLAX ───────────────────────── */
  function initHero() {
    var canvas = doc.getElementById('heroNet');
    if (!canvas || !canvas.getContext) return;
    var hero = canvas.parentElement;
    var ctx = canvas.getContext('2d');

    var DPR = Math.min(window.devicePixelRatio || 1, 2);
    var W = 0, H = 0, cx = 0, cy = 0, R = 1;
    var F = 3.4;                       // camera distance, in globe radii
    var TWO_PI = Math.PI * 2;

    // Deterministic pseudo-random numbers so the globe looks the same on every visit
    var seed = 7;
    function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

    var small = window.innerWidth < 700;
    var N = small ? 100 : 150;
    var nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N);
    var sx = new Float32Array(N), sy = new Float32Array(N), sz = new Float32Array(N), ss = new Float32Array(N);

    // Nodes spread evenly over a sphere (Fibonacci spiral)
    var golden = Math.PI * (3 - Math.sqrt(5));
    var i, j;
    for (i = 0; i < N; i++) {
      var yy = 1 - (i / (N - 1)) * 2;
      var rr = Math.sqrt(1 - yy * yy);
      var th = golden * i;
      nx[i] = Math.cos(th) * rr;
      ny[i] = yy;
      nz[i] = Math.sin(th) * rr;
    }

    // Links: each node connects to its 3 nearest neighbours
    var links = [];
    var seen = {};
    var adj = [];
    for (i = 0; i < N; i++) adj.push([]);
    for (i = 0; i < N; i++) {
      var d = [];
      for (j = 0; j < N; j++) {
        if (j === i) continue;
        var dx = nx[i] - nx[j], dy = ny[i] - ny[j], dz = nz[i] - nz[j];
        d.push({ j: j, v: dx * dx + dy * dy + dz * dz });
      }
      d.sort(function (a, b) { return a.v - b.v; });
      for (var k = 0; k < 3; k++) {
        var a = Math.min(i, d[k].j), b = Math.max(i, d[k].j);
        var key = a + '-' + b;
        if (!seen[key]) {
          seen[key] = 1;
          links.push([a, b]);
          adj[a].push(links.length - 1);
          adj[b].push(links.length - 1);
        }
      }
    }

    // A few "compromised" nodes, drawn in magenta with a pulsing ring
    var threats = [];
    for (i = 0; i < 7; i++) threats.push({ n: Math.floor(rand() * N), phase: rand() });

    // Data packets that hop from node to node along the links
    var packets = [];
    for (i = 0; i < (small ? 10 : 16); i++) {
      var from = Math.floor(rand() * N);
      packets.push({ from: from, link: adj[from][Math.floor(rand() * adj[from].length)], t: rand(), speed: 0.45 + rand() * 0.5, hot: rand() < 0.25 });
    }

    // Wireframe: latitude rings and longitude lines
    var wire = [];
    var lat, p;
    for (lat = -0.6; lat <= 0.61; lat += 0.3) {
      var ring = [], rl = Math.sqrt(1 - lat * lat);
      for (p = 0; p <= 64; p++) { var an = (p / 64) * TWO_PI; ring.push([Math.cos(an) * rl, lat, Math.sin(an) * rl]); }
      wire.push(ring);
    }
    for (var m = 0; m < 6; m++) {
      var phi = (m / 6) * Math.PI, mer = [];
      for (p = 0; p <= 48; p++) { var t2 = (p / 48) * Math.PI * 2; mer.push([Math.cos(phi) * Math.sin(t2), Math.cos(t2), Math.sin(phi) * Math.sin(t2)]); }
      wire.push(mer);
    }

    // Orbit ring with a scanner dot
    var orbit = [], tilt = 0.5;
    for (p = 0; p <= 96; p++) {
      var ao = (p / 96) * TWO_PI;
      orbit.push([Math.cos(ao) * 1.32, Math.sin(ao) * Math.sin(tilt) * 1.32, Math.sin(ao) * Math.cos(tilt) * 1.32]);
    }

    // Current camera rotation (updated every frame)
    var cyw = 1, syw = 0, cp = 1, sp = 0;
    var PX = 0, PY = 0, PZ = 0;
    function project(x0, y0, z0) {
      var x = x0 * cyw + z0 * syw;
      var z = -x0 * syw + z0 * cyw;
      var y = y0 * cp - z * sp;
      var z2 = y0 * sp + z * cp;
      var s = F / (F - z2);
      PX = cx + x * R * s;
      PY = cy + y * R * s;
      PZ = z2;
    }

    // Mouse (smoothed)
    var tmx = 0, tmy = 0, mx = 0, my = 0;
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      tmx = ((e.clientX - r.left) / r.width) * 2 - 1;
      tmy = ((e.clientY - r.top) / r.height) * 2 - 1;
    });
    hero.addEventListener('pointerleave', function () { tmx = 0; tmy = 0; });

    function resize() {
      var r = hero.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      if (W >= 1100) {
        cx = W * 0.72; cy = H * 0.47; R = Math.min(H * 0.36, W * 0.21);
      } else {
        cx = W * 0.58; cy = H * 0.3; R = Math.min(W * 0.42, H * 0.26);
      }
      if (reduceMotion) draw(0);
    }

    var yaw = 0.8, time = 0;

    function draw(dt) {
      time += dt;
      // Smooth the mouse
      var k = Math.min(1, dt * 4);
      mx += (tmx - mx) * k;
      my += (tmy - my) * k;
      if (!reduceMotion) {
        hero.style.setProperty('--mx', mx.toFixed(3));
        hero.style.setProperty('--my', my.toFixed(3));
        yaw += dt * 0.16;
      }
      var yawNow = yaw + mx * 0.45;
      var pitchNow = 0.38 + my * 0.2;
      cyw = Math.cos(yawNow); syw = Math.sin(yawNow);
      cp = Math.cos(pitchNow); sp = Math.sin(pitchNow);

      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = 'round';

      var q, n, pa, pb, c, path;

      // Project every node once
      for (q = 0; q < N; q++) {
        project(nx[q], ny[q], nz[q]);
        sx[q] = PX; sy[q] = PY; sz[q] = PZ;
        ss[q] = F / (F - PZ);
      }

      // 1. Latitude and longitude wireframe (front and back drawn separately)
      var wf = new Path2D(), wb = new Path2D();
      var w, pts, px0, py0, pz0;
      for (w = 0; w < wire.length; w++) {
        pts = wire[w];
        for (q = 0; q < pts.length; q++) {
          project(pts[q][0], pts[q][1], pts[q][2]);
          if (q > 0) {
            path = ((pz0 + PZ) / 2 > 0) ? wf : wb;
            path.moveTo(px0, py0);
            path.lineTo(PX, PY);
          }
          px0 = PX; py0 = PY; pz0 = PZ;
        }
      }
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = 'rgba(77,199,226,0.07)'; ctx.stroke(wb);
      ctx.strokeStyle = 'rgba(77,199,226,0.17)'; ctx.stroke(wf);

      // Radar line: one meridian that sweeps around the globe
      var sweepAngle = time * 0.6;
      var sw = new Path2D();
      for (q = 0; q <= 48; q++) {
        var t3 = (q / 48) * Math.PI;
        project(Math.cos(sweepAngle) * Math.sin(t3), Math.cos(t3), Math.sin(sweepAngle) * Math.sin(t3));
        if (PZ > -0.1) { if (q === 0) sw.moveTo(PX, PY); else sw.lineTo(PX, PY); }
        else if (q > 0) { sw.moveTo(PX, PY); }
      }
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(160,235,255,0.35)';
      ctx.stroke(sw);

      // 2. Links, grouped into three depth bands
      var l0 = new Path2D(), l1 = new Path2D(), l2 = new Path2D();
      for (q = 0; q < links.length; q++) {
        pa = links[q][0]; pb = links[q][1];
        var zavg = (sz[pa] + sz[pb]) / 2;
        path = zavg > 0.35 ? l2 : (zavg > -0.15 ? l1 : l0);
        path.moveTo(sx[pa], sy[pa]);
        path.lineTo(sx[pb], sy[pb]);
      }
      ctx.lineWidth = 0.7; ctx.strokeStyle = 'rgba(77,199,226,0.10)'; ctx.stroke(l0);
      ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgba(77,199,226,0.30)'; ctx.stroke(l1);
      ctx.lineWidth = 1.1; ctx.strokeStyle = 'rgba(120,225,245,0.62)'; ctx.stroke(l2);

      // 3. Nodes
      var n0 = new Path2D(), n1 = new Path2D(), n2 = new Path2D();
      for (q = 0; q < N; q++) {
        var r2 = (sz[q] > 0.35 ? 2.2 : (sz[q] > -0.15 ? 1.6 : 1.1)) * ss[q];
        path = sz[q] > 0.35 ? n2 : (sz[q] > -0.15 ? n1 : n0);
        path.moveTo(sx[q] + r2, sy[q]);
        path.arc(sx[q], sy[q], r2, 0, TWO_PI);
      }
      ctx.fillStyle = 'rgba(77,199,226,0.22)'; ctx.fill(n0);
      ctx.fillStyle = 'rgba(120,225,245,0.6)'; ctx.fill(n1);
      ctx.fillStyle = 'rgba(225,250,255,0.95)'; ctx.fill(n2);

      // 4. Compromised nodes: magenta dot with an expanding ring
      for (q = 0; q < threats.length; q++) {
        n = threats[q].n;
        if (sz[n] < -0.25) continue;
        var pulse = (time * 0.9 + threats[q].phase) % 1;
        var depthA = Math.min(1, (sz[n] + 0.25) / 0.7);
        ctx.beginPath();
        ctx.arc(sx[n], sy[n], (3 + pulse * 15) * ss[n], 0, TWO_PI);
        ctx.strokeStyle = 'rgba(255,92,174,' + ((1 - pulse) * 0.75 * depthA).toFixed(3) + ')';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx[n], sy[n], 3 * ss[n], 0, TWO_PI);
        ctx.fillStyle = 'rgba(255,92,174,' + (0.95 * depthA).toFixed(3) + ')';
        ctx.fill();
      }

      // 5. Packets travelling between nodes
      for (q = 0; q < packets.length; q++) {
        var pk = packets[q];
        pk.t += dt * pk.speed;
        if (pk.t >= 1) {
          var lk = links[pk.link];
          var to = (lk[0] === pk.from) ? lk[1] : lk[0];
          var options = adj[to];
          var nextLink = options[Math.floor(rand() * options.length)];
          if (options.length > 1 && nextLink === pk.link) nextLink = options[(options.indexOf(nextLink) + 1) % options.length];
          pk.from = to; pk.link = nextLink; pk.t = 0;
        }
        var L = links[pk.link];
        var a2 = pk.from, b2 = (L[0] === pk.from) ? L[1] : L[0];
        var ax = sx[a2], ay = sy[a2], bx = sx[b2], by = sy[b2];
        var depthP = Math.max(0.12, Math.min(1, ((sz[a2] + sz[b2]) / 2 + 0.5)));
        var tx = ax + (bx - ax) * pk.t, ty = ay + (by - ay) * pk.t;
        var tt = Math.max(0, pk.t - 0.22);
        var tailX = ax + (bx - ax) * tt, tailY = ay + (by - ay) * tt;
        var rgb = pk.hot ? '255,92,174' : '200,245,255';
        ctx.beginPath();
        ctx.moveTo(tailX, tailY); ctx.lineTo(tx, ty);
        ctx.strokeStyle = 'rgba(' + rgb + ',' + (0.55 * depthP).toFixed(3) + ')';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(tx, ty, 2.1, 0, TWO_PI);
        ctx.fillStyle = 'rgba(' + rgb + ',' + (0.95 * depthP).toFixed(3) + ')';
        ctx.fill();
      }

      // 6. Orbit ring and scanner
      var of = new Path2D(), ob = new Path2D();
      for (q = 0; q < orbit.length; q++) {
        project(orbit[q][0], orbit[q][1], orbit[q][2]);
        if (q > 0) { path = ((pz0 + PZ) / 2 > 0) ? of : ob; path.moveTo(px0, py0); path.lineTo(PX, PY); }
        px0 = PX; py0 = PY; pz0 = PZ;
      }
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(77,199,226,0.07)'; ctx.stroke(ob);
      ctx.strokeStyle = 'rgba(77,199,226,0.28)'; ctx.stroke(of);
      var oa = time * 0.7;
      project(Math.cos(oa) * 1.32, Math.sin(oa) * Math.sin(tilt) * 1.32, Math.sin(oa) * Math.cos(tilt) * 1.32);
      var sa = PZ > -0.1 ? 1 : 0.35;
      ctx.beginPath(); ctx.arc(PX, PY, 7, 0, TWO_PI); ctx.fillStyle = 'rgba(77,199,226,' + (0.18 * sa).toFixed(3) + ')'; ctx.fill();
      ctx.beginPath(); ctx.arc(PX, PY, 2.6, 0, TWO_PI); ctx.fillStyle = 'rgba(235,252,255,' + (0.95 * sa).toFixed(3) + ')'; ctx.fill();
    }

    // Run only while visible (saves battery on phones and in other tabs)
    var running = false, raf = 0, last = 0, onScreen = true;
    function frame(now) {
      if (!running) return;
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      draw(dt);
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (running || reduceMotion) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stop() { running = false; cancelAnimationFrame(raf); }
    function update() { if (onScreen && !doc.hidden) start(); else stop(); }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { onScreen = entries[0].isIntersecting; update(); }).observe(hero);
    }
    doc.addEventListener('visibilitychange', update);

    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(hero);
    else window.addEventListener('resize', resize);
    resize();
    if (reduceMotion) draw(0); else start();
  }

  /* ── 4. CARD TILT ─────────────────────────────────────────── */
  function initTilt() {
    if (reduceMotion || !finePointer) return;
    var els = doc.querySelectorAll('.card, .cert-card, .edu-item, .about-me-copy, .about-me-aside, .experience-card');
    Array.prototype.forEach.call(els, function (el) {
      var raf = 0, ev = null;
      el.classList.add('tilt');

      function apply() {
        raf = 0;
        if (!ev) return;
        var r = el.getBoundingClientRect();
        var px = (ev.clientX - r.left) / r.width;
        var py = (ev.clientY - r.top) / r.height;
        var max = r.height > 380 ? 3 : 5;       // tall cards tilt a little less
        el.style.setProperty('--ry', ((px - 0.5) * 2 * max).toFixed(2) + 'deg');
        el.style.setProperty('--rx', (-(py - 0.5) * 2 * max).toFixed(2) + 'deg');
        el.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
      }

      el.addEventListener('pointerenter', function () {
        el.classList.remove('is-resting');
        el.classList.add('is-tilting');
      });
      el.addEventListener('pointermove', function (e) {
        ev = e;
        if (!raf) raf = requestAnimationFrame(apply);
      });
      el.addEventListener('pointerleave', function () {
        ev = null;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        el.classList.remove('is-tilting');
        el.classList.add('is-resting');
        el.style.removeProperty('--rx');
        el.style.removeProperty('--ry');
      });
    });
  }

  /* ── 5. TYPED ROLE LINE under the name ────────────────────── */
  function initTyped() {
    var el = doc.getElementById('typed');
    if (!el || reduceMotion) return;
    var roles = ['Cyber Security Student', 'Network Security', 'Digital Forensics', 'Threat Analysis'];
    var r = 0, c = 0, deleting = false;
    function step() {
      var word = roles[r];
      c += deleting ? -1 : 1;
      el.textContent = word.slice(0, c);
      var wait = deleting ? 35 : 70;
      if (!deleting && c === word.length) { wait = 1800; deleting = true; }
      else if (deleting && c === 0) { deleting = false; r = (r + 1) % roles.length; wait = 350; }
      setTimeout(step, wait);
    }
    el.textContent = '';
    setTimeout(step, root.classList.contains('first-visit') ? 1300 : 500);
  }

  runPreloader();
  initHero();
  initTilt();
  initTyped();
})();
