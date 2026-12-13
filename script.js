/* ============================================================
   BRAND PARTNERS — RONALD ABI
   script.js

   Modules (each is an independent init function, called at the
   bottom of this file):

   1.  env()          environment flags: mobile, reduced motion, touch
   2.  initCursor()   custom cinematic cursor
   3.  initIntro()    3D product reveal -> orbit -> lens push-in -> click -> flash -> title card
   4.  initNav()      sticky nav + fullscreen mobile menu
   5.  initScene()    Three.js ambient camera environment
   6.  initHero()     portrait parallax / depth-of-field
   8.  initGallery()  aperture reveal, drifting columns, viewfinder hover
   9.  initViewer()   fullscreen cinematic image viewer
   10. initHud()      running timecode + reveal-on-scroll
   11. initAbout()    experience counter + philosophy image push-in
   12. initContact()  faded portrait background, line reveals, links, IST clock
   ============================================================ */

(function () {
  'use strict';

  /* Safety net: if the GSAP CDN is blocked, show the site unanimated
     rather than a black screen. */
  if (!window.gsap || !window.ScrollTrigger) {
    document.documentElement.classList.add('no-anim');
    document.body.classList.remove('is-loading');
    return;
  }

  gsap.registerPlugin(ScrollTrigger);

  /* ---------- 1. ENVIRONMENT ---------- */
  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE_POINTER = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var isMobile = function () { return window.innerWidth <= 820; };

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) {
    return Array.prototype.slice.call((ctx || document).querySelectorAll(sel));
  };

  /* lerp helper used by every mouse-driven effect */
  function lerp(a, b, n) { return a + (b - a) * n; }

  /* normalised pointer position, shared by hero / gallery / 3D scene */
  var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  if (FINE_POINTER) {
    window.addEventListener('mousemove', function (e) {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }

  /* one shared rAF loop so we never stack multiple render loops */
  var rafTasks = [];
  function onFrame(fn) { rafTasks.push(fn); }
  function tick() {
    pointer.x = lerp(pointer.x, pointer.tx, 0.06);
    pointer.y = lerp(pointer.y, pointer.ty, 0.06);
    for (var i = 0; i < rafTasks.length; i++) rafTasks[i]();
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  /* ---------- 2. CUSTOM CURSOR ---------- */
  function initCursor() {
    if (!FINE_POINTER || REDUCED) return;

    var cursor = $('.cursor');
    var dot = $('.cursor__dot');
    var ring = $('.cursor__ring');
    var label = $('.cursor__label');
    document.body.classList.add('cursor-on');

    var pos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    var target = { x: pos.x, y: pos.y };

    window.addEventListener('mousemove', function (e) {
      target.x = e.clientX; target.y = e.clientY;
      gsap.set(dot, { x: e.clientX, y: e.clientY });
    }, { passive: true });

    onFrame(function () {
      pos.x = lerp(pos.x, target.x, 0.16);
      pos.y = lerp(pos.y, target.y, 0.16);
      gsap.set([ring, label], { x: pos.x, y: pos.y });
    });

    /* state changes on interactive elements */
    function setState(text) {
      gsap.to(ring, { opacity: text === null ? 0 : 1, scale: text ? 1.25 : 1, duration: .35 });
      label.textContent = text || '';
      gsap.to(label, { opacity: text ? 1 : 0, duration: .3 });
    }

    $$('[data-cursor]').forEach(function (el) {
      var type = el.getAttribute('data-cursor');
      el.addEventListener('mouseenter', function () {
        setState(type === 'view' ? 'View' : '');
        gsap.to(ring, { opacity: 1, scale: type === 'view' ? 1.5 : 1, duration: .35 });
      });
      el.addEventListener('mouseleave', function () { setState(null); });
    });

    document.addEventListener('mouseleave', function () {
      gsap.to(cursor, { opacity: 0, duration: .3 });
    });
    document.addEventListener('mouseenter', function () {
      gsap.to(cursor, { opacity: 1, duration: .3 });
    });
  }

  /* ---------- 3. OPENING SEQUENCE ----------
     A cinematic product reveal of a 3D cinema camera (Three.js), shot
     like a commercial:

       MACRO LENS + LIGHT SWEEP  →  ORBIT OUT TO HERO 3/4  →  SWING TO
       FACE THE LENS + GLINT  →  DOLLY-ZOOM PUSH INTO THE GLASS  →  IRIS
       SNAP  →  CLICK  →  FLASH  →  TITLE CARD  →  WEBSITE

     Physically based materials pick up reflections from a small
     generated studio (soft boxes), the camera sits on a fading
     reflective floor under a light beam, and the virtual camera flies
     along a smooth spline. Everything is disposed when the intro ends. */

  /* ---- canvas textures ---- */
  function canvasTex(w, h, paint) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  /* knurled grip for focus / iris rings, with scale ticks and a red index */
  function makeRibTexture() {
    var tex = canvasTex(512, 32, function (x, w, h) {
      x.fillStyle = '#0d0d0e'; x.fillRect(0, 0, w, h);
      for (var i = 0; i < w; i += 6) {
        x.fillStyle = i % 12 ? '#1b1b1d' : '#2a2a2d';
        x.fillRect(i, 0, 3, h);
      }
      x.fillStyle = 'rgba(255,255,255,.9)';
      for (var t = 18; t < w; t += 42) x.fillRect(t, 3, 1.5, 9);
      x.fillStyle = '#C8102E'; x.fillRect(w / 2, 0, 3, h);
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    return tex;
  }

  /* soft round sprite / radial alpha */
  function makeRadial(stops) {
    return canvasTex(256, 256, function (x, w, h) {
      var g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
      x.fillStyle = g; x.fillRect(0, 0, w, h);
    });
  }

  /* the side monitor shows a tiny live-view UI */
  function makeScreenTexture() {
    return canvasTex(256, 176, function (x, w, h) {
      var g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#2a0810'); g.addColorStop(1, '#07070a');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2;
      x.strokeRect(w * .12, h * .16, w * .76, h * .68);
      x.beginPath(); x.moveTo(w / 2 - 10, h / 2); x.lineTo(w / 2 + 10, h / 2);
      x.moveTo(w / 2, h / 2 - 10); x.lineTo(w / 2, h / 2 + 10); x.stroke();
      x.fillStyle = '#C8102E'; x.beginPath(); x.arc(w * .14, h * .08, 5, 0, 7); x.fill();
      x.fillStyle = 'rgba(255,255,255,.8)'; x.font = '600 13px monospace';
      x.fillText('REC  00:00:04:12', w * .2, h * .11);
      x.fillText('ISO 800   1/50   T2.8', w * .12, h * .95);
    });
  }

  /* The lens glass is a live canvas: deep glass, a 6-blade iris whose
     opening we animate, and faint coating reflections. */
  function makeGlass(size) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var ctx = c.getContext('2d');
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    var last = -1;

    function draw(iris, spin) {
      var key = Math.round(iris * 400) + '|' + Math.round(spin * 60);
      if (key === last) return;
      last = key;
      var s = size, h = s / 2;
      ctx.clearRect(0, 0, s, s);

      var g = ctx.createRadialGradient(h * .9, h * .85, 0, h, h, h);
      g.addColorStop(0, '#0a0b12');
      g.addColorStop(0.65, '#06060a');
      g.addColorStop(1, '#16161c');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(h, h, h, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,.07)';
      ctx.lineWidth = s * 0.004;
      [0.94, 0.82, 0.66].forEach(function (r) {
        ctx.beginPath(); ctx.arc(h, h, h * r, 0, Math.PI * 2); ctx.stroke();
      });

      var rb = h * 0.56;
      ctx.fillStyle = '#121216';
      ctx.beginPath(); ctx.arc(h, h, rb, 0, Math.PI * 2); ctx.fill();

      var ri = Math.max(0.001, rb * iris);
      var rot = spin + (1 - iris) * 0.9;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = rot + i * Math.PI / 3;
        var px = h + Math.cos(a) * ri, py = h + Math.sin(a) * ri;
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.closePath(); ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,.1)';
      ctx.lineWidth = s * 0.003;
      for (var j = 0; j < 6; j++) {
        var b = rot + j * Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(h + Math.cos(b) * ri, h + Math.sin(b) * ri);
        ctx.lineTo(h + Math.cos(b + 0.9) * rb, h + Math.sin(b + 0.9) * rb);
        ctx.stroke();
      }

      /* multi-coating reflections */
      ctx.lineCap = 'round';
      ctx.lineWidth = s * 0.014;
      ctx.strokeStyle = 'rgba(200,16,46,.5)';
      ctx.beginPath(); ctx.arc(h, h, h * 0.75, -2.5 + spin * 0.4, -1.75 + spin * 0.4); ctx.stroke();
      ctx.strokeStyle = 'rgba(120,140,255,.22)';
      ctx.beginPath(); ctx.arc(h, h, h * 0.87, 0.4 - spin * 0.3, 1.15 - spin * 0.3); ctx.stroke();
      ctx.strokeStyle = 'rgba(80,255,170,.10)';
      ctx.beginPath(); ctx.arc(h, h, h * 0.62, 2.2 + spin * 0.2, 2.7 + spin * 0.2); ctx.stroke();

      tex.needsUpdate = true;
    }

    draw(1, 0);
    return { texture: tex, draw: draw };
  }

  /* rounded box: extruded rounded rectangle, centred, depth along Z */
  function roundedBoxGeo(w, h, d, r) {
    r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001);
    var x = -w / 2 + r, y = -h / 2 + r, iw = w - 2 * r, ih = h - 2 * r;
    var rc = Math.min(r, iw / 2, ih / 2) * 0.6;
    var s = new THREE.Shape();
    s.moveTo(x + rc, y);
    s.lineTo(x + iw - rc, y);
    s.quadraticCurveTo(x + iw, y, x + iw, y + rc);
    s.lineTo(x + iw, y + ih - rc);
    s.quadraticCurveTo(x + iw, y + ih, x + iw - rc, y + ih);
    s.lineTo(x + rc, y + ih);
    s.quadraticCurveTo(x, y + ih, x, y + ih - rc);
    s.lineTo(x, y + rc);
    s.quadraticCurveTo(x, y, x + rc, y);
    var g = new THREE.ExtrudeGeometry(s, {
      depth: Math.max(.001, d - 2 * r), bevelEnabled: true,
      bevelThickness: r, bevelSize: r, bevelSegments: 4, curveSegments: 4
    });
    g.center();
    return g;
  }

  /* Assemble the cinema camera. Lens axis points at +Z (toward us). */
  function buildCinemaCamera() {
    var group = new THREE.Group();
    var mats = [];
    /* hex colours are sRGB: convert, or reds turn pink under sRGB output */
    function pm(o) {
      var m = new THREE.MeshPhysicalMaterial(o);
      m.color.convertSRGBToLinear(); m.emissive.convertSRGBToLinear();
      mats.push(m); return m;
    }

    var mBody  = pm({ color: 0x1d1d21, metalness: .5, roughness: .42, clearcoat: .5, clearcoatRoughness: .3 });
    var mDark  = pm({ color: 0x141416, metalness: .3, roughness: .7 });
    var mMetal = pm({ color: 0x4a4a50, metalness: 1, roughness: .3 });
    var mChrome = pm({ color: 0x9a9aa2, metalness: 1, roughness: .16 });
    var mRed   = pm({ color: 0xC8102E, emissive: 0x6e0718, emissiveIntensity: 1, metalness: .1, roughness: .5, toneMapped: false });
    var mRib   = pm({ map: makeRibTexture(), metalness: .35, roughness: .55 });
    var mFoam  = pm({ color: 0x151517, metalness: 0, roughness: 1 });

    function add(mesh, x, y, z) { mesh.position.set(x, y, z); group.add(mesh); return mesh; }
    function rbox(w, h, d, r, x, y, z, m) { return add(new THREE.Mesh(roundedBoxGeo(w, h, d, r), m), x, y, z); }
    function box(w, h, d, x, y, z, m) { return add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, y, z); }
    /* cylinders along Z: wrap in a group rotated onto the lens axis,
       so mesh.rotation.y spins the part around that axis */
    function cyl(rt, rb, len, z, m, parent, open, seg) {
      var wrap = new THREE.Group();
      wrap.rotation.x = Math.PI / 2;
      wrap.position.z = z;
      var mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, seg || 64, 1, !!open), m);
      wrap.add(mesh);
      (parent || group).add(wrap);
      return mesh;
    }

    /* body + accessories */
    rbox(2.0, 1.7, 2.8, .14, 0, 0, -0.6, mBody);              /* main body        */
    box(0.012, 0.04, 2.4, 1.004, -0.52, -0.6, mRed);           /* red accent lines */
    box(0.012, 0.04, 2.4, -1.004, -0.52, -0.6, mRed);
    rbox(1.74, 1.5, 0.5, .08, 0, -0.05, -2.2, mDark);          /* battery plate    */
    rbox(1.66, 1.66, 0.14, .06, 0, 0, 0.86, mMetal);           /* lens mount plate */
    rbox(0.32, 0.22, 2.6, .1, 0, 1.38, -0.55, mDark);          /* top handle       */
    rbox(0.24, 0.48, 0.24, .05, 0, 1.08, 0.45, mMetal);        /* handle posts     */
    rbox(0.24, 0.48, 0.24, .05, 0, 1.08, -1.55, mMetal);
    rbox(0.1, 0.98, 1.4, .04, 1.07, 0.12, -0.5, mDark);        /* side monitor     */
    var screen = box(0.01, 0.8, 1.2, 1.125, 0.12, -0.5,
      new THREE.MeshBasicMaterial({ map: makeScreenTexture(), toneMapped: false }));
    screen.rotation.y = 0;
    rbox(0.52, 0.46, 0.98, .08, -1.2, 0.55, -1.62, mBody);     /* EVF              */
    var eye = cyl(0.2, 0.25, 0.36, 0, mFoam);                  /* EVF eyecup       */
    eye.parent.position.set(-1.2, 0.55, -2.28);
    rbox(1.24, 0.18, 1.9, .05, 0, -0.95, -0.6, mMetal);        /* base plate       */

    /* side vents + buttons */
    for (var v = 0; v < 7; v++) box(0.02, 0.045, 0.95, -1.005, 0.12 + v * 0.085, -1.05, mDark);
    for (var bt = 0; bt < 3; bt++) rbox(0.05, 0.13, 0.13, .02, -1.02, -0.22, -0.35 + bt * 0.2, mChrome);
    var rec = cyl(0.07, 0.07, 0.05, 0, mRed, null, false, 32);  /* REC button      */
    rec.parent.rotation.x = 0; rec.parent.position.set(0.55, 0.875, -1.6);

    /* 15mm rods under the lens */
    [-0.3, 0.3].forEach(function (x) {
      var rod = cyl(0.045, 0.045, 3.4, 0, mChrome, null, false, 24);
      rod.parent.position.set(x, -1.12, 0.3);
    });
    rbox(0.9, 0.14, 0.3, .04, 0, -1.12, 1.4, mDark);           /* rod clamp        */

    /* shotgun mic on top */
    rbox(0.16, 0.22, 0.2, .04, 0.55, 1.18, 0.1, mDark);        /* holder           */
    var mic = cyl(0.085, 0.085, 1.3, 0, mDark, null, false, 32);
    mic.parent.position.set(0.55, 1.36, 0.55);
    var foam = cyl(0.11, 0.11, 0.42, 0, mFoam, null, false, 32);
    foam.parent.position.set(0.55, 1.36, 1.28);

    /* red tally light */
    var tally = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xff2040, toneMapped: false }));
    tally.position.set(0.72, 0.7, 0.94);
    group.add(tally);

    /* lens */
    var lens = new THREE.Group();
    lens.position.z = 0.92;
    group.add(lens);

    cyl(0.8, 0.8, 0.18, 0.09, mMetal, lens);                     /* mount ring     */
    var irisRing  = cyl(0.7, 0.7, 0.32, 0.42, mRib, lens);       /* iris ring      */
    cyl(0.64, 0.7, 1.9, 1.1, mBody, lens);                       /* barrel         */
    var focusRing = cyl(0.735, 0.735, 0.55, 1.05, mRib, lens);   /* focus ring     */
    cyl(0.708, 0.708, 0.04, 1.47, mRed, lens);                   /* red index ring */
    cyl(0.71, 0.71, 0.02, 1.62, mChrome, lens);                  /* chrome trim    */
    var hoodMat = mDark.clone(); hoodMat.side = THREE.DoubleSide; mats.push(hoodMat);
    cyl(0.82, 0.69, 0.36, 2.2, hoodMat, lens, true);             /* front hood     */

    /* glass: the iris canvas, plus a glossy coat that mirrors the studio */
    var glass = makeGlass(isMobile() ? 512 : 1024);
    var glassMesh = new THREE.Mesh(new THREE.CircleGeometry(0.64, 64),
      new THREE.MeshBasicMaterial({ map: glass.texture }));
    glassMesh.position.z = 2.06;
    lens.add(glassMesh);
    var coat = pm({ color: 0x000000, metalness: 0, roughness: .04, clearcoat: 1, clearcoatRoughness: .02, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    var coatMesh = new THREE.Mesh(new THREE.SphereGeometry(1.6, 48, 16, 0, Math.PI * 2, 0, 0.41), coat);
    coatMesh.rotation.x = Math.PI / 2;
    coatMesh.position.z = 2.06 - 1.6 * Math.cos(0.41) + 0.005;
    lens.add(coatMesh);

    /* re-centre the model on its own middle so it turns in place */
    var OFFSET_Z = -0.4, OFFSET_Y = -0.25;
    group.children.forEach(function (c) { c.position.z += OFFSET_Z; c.position.y += OFFSET_Y; });

    return {
      group: group, tally: tally, mats: mats,
      focusRing: focusRing, irisRing: irisRing,
      glass: glass,
      glassZ: 0.92 + 2.06 + OFFSET_Z,
      glassY: OFFSET_Y,
      floorY: -1.12 - 0.045 + OFFSET_Y - 0.02
    };
  }

  /* a tiny studio for reflections: dark room, white soft boxes, red strip */
  function makeStudioEnv(renderer) {
    var env = new THREE.Scene();
    var room = new THREE.Mesh(new THREE.BoxGeometry(30, 20, 30),
      new THREE.MeshBasicMaterial({ color: 0x050506, side: THREE.BackSide }));
    env.add(room);
    function panel(w, h, color, k, x, y, z) {
      var m = new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide });
      m.color.convertSRGBToLinear().multiplyScalar(k);
      var p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      p.position.set(x, y, z); p.lookAt(0, 0, 0);
      env.add(p);
    }
    panel(10, 6, 0xffffff, 1.7, 0, 9, 2);      /* overhead soft box   */
    panel(2, 9, 0xffffff, 2.2, 10, 1, 6);      /* right strip         */
    panel(2, 9, 0xC8102E, 1.8, -10, 1, -4);    /* red rim strip       */
    panel(6, 3, 0xffffff, 0.5, -6, 2, 10);     /* soft front fill     */
    var pm = new THREE.PMREMGenerator(renderer);
    var tex = pm.fromScene(env, 0.035).texture;
    pm.dispose();
    env.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return tex;
  }

  function initIntro() {
    var intro = $('#intro');
    var canvas = $('#introScene');
    var blades = $$('#blades .blade');
    var bladeGroup = $('#blades');
    var flash = $('#flash');
    var lines = $$('[data-line]');
    var skip = $('#introSkip');
    var bars = $$('.intro__bar');
    var done = false;

    /* Hands over to the website. Safe to call more than once. */
    function revealSite() {
      if (done) return;
      done = true;
      document.body.classList.remove('is-loading');
      if (intro) intro.style.display = 'none';
      if (stopScene) stopScene();
      gsap.to($$('#nav, .hud-rec'), { opacity: 1, duration: 1.2, stagger: .1, ease: 'power2.out' });
      gsap.to($$('.scene'), { opacity: .9, duration: 1.6, ease: 'power2.out' });
      gsap.to('[data-reveal]', { opacity: 1, y: 0, duration: 1.1, stagger: .09, ease: 'power3.out' });
      ScrollTrigger.refresh();
    }

    var stopScene = null;

    /* pages without the opening sequence reveal at once */
    if (REDUCED || !intro) { revealSite(); return; }

    /* ---- 3D stage ---- */
    var S = {                 /* every animated 3D value lives here       */
      light: 0,               /* 0 = darkness, 1 = fully lit               */
      sweep: 0,               /* travelling light: 0 -> 1 across the body  */
      path: 0,                /* virtual camera along its spline, 0 -> 1   */
      push: 0,                /* 0 = front view, 1 = inside the lens       */
      focus: 0,               /* focus ring rotation                       */
      iris: 1,                /* 1 = open, 0 = closed                      */
      flare: 0                /* lens glint                                */
    };
    var has3D = !!window.THREE;
    var renderer = null;
    if (has3D) {
      try {
        renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      } catch (e) { has3D = false; }
    }

    if (has3D) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile() ? 1.5 : 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setClearColor(0x000000, 1);
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.95;
      renderer.physicallyCorrectLights = false;

      var scene = new THREE.Scene();
      scene.fog = new THREE.Fog(0x000000, 12, 30);
      var envTex = makeStudioEnv(renderer);
      scene.environment = envTex;

      var cam = new THREE.PerspectiveCamera(35, 1, 0.02, 80);
      var rig = buildCinemaCamera();
      scene.add(rig.group);

      /* lights */
      var ambient = new THREE.AmbientLight(0xffffff, 0);
      var key = new THREE.SpotLight(0xffffff, 0, 30, 0.55, 0.85, 1.2);
      key.position.set(2.5, 9, 4);
      key.target.position.set(0, -0.3, 0.5);
      var sweepLight = new THREE.PointLight(0xffffff, 0, 9, 1.6);
      var rimRed = new THREE.DirectionalLight(0xff1a3a, 0);
      rimRed.position.set(-6, 2.5, -5);
      var rimWhite = new THREE.DirectionalLight(0xffffff, 0);
      rimWhite.position.set(6, 2, -5);
      var under = new THREE.PointLight(0xC8102E, 0, 7, 2);
      under.position.set(0, rig.floorY + 0.4, 3);
      rimRed.color.convertSRGBToLinear(); under.color.convertSRGBToLinear();
      scene.add(ambient, key, key.target, sweepLight, rimRed, rimWhite, under);

      /* fading reflective floor + soft contact shadow */
      var floorAlpha = makeRadial([[0, '#fff'], [0.3, '#888'], [0.75, '#111'], [1, '#000']]);
      floorAlpha.encoding = THREE.LinearEncoding;
      var floorMat = new THREE.MeshPhysicalMaterial({
        color: 0x18181a, metalness: .4, roughness: .32, clearcoat: .6, clearcoatRoughness: .3,
        transparent: true, alphaMap: floorAlpha, depthWrite: false
      });
      floorMat.color.convertSRGBToLinear();
      rig.mats.push(floorMat);
      var floor = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, rig.floorY, 0.2);
      scene.add(floor);

      var shadowTex = makeRadial([[0, 'rgba(0,0,0,.95)'], [0.5, 'rgba(0,0,0,.55)'], [1, 'rgba(0,0,0,0)']]);
      var shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 6.4),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0 }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(0, rig.floorY + 0.004, -0.2);
      scene.add(shadow);

      /* light beam from above */
      var beamTex = canvasTex(4, 256, function (x, w, h) {
        var g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.6, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.fillRect(0, 0, w, h);
      });
      var beamMat = new THREE.MeshBasicMaterial({
        map: beamTex, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false
      });
      var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 3.4, 10, 48, 1, true), beamMat);
      beam.position.set(0.8, rig.floorY + 5, 0.4);
      beam.rotation.z = -0.12;
      scene.add(beam);

      /* dust in the beam: soft round motes */
      var DUST = isMobile() ? 160 : 420;
      var dp = new Float32Array(DUST * 3);
      for (var d = 0; d < DUST; d++) {
        dp[d * 3] = (Math.random() - .5) * 10;
        dp[d * 3 + 1] = rig.floorY + Math.random() * 6;
        dp[d * 3 + 2] = (Math.random() - .5) * 10;
      }
      var dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
      var dustMat = new THREE.PointsMaterial({
        map: makeRadial([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]),
        size: .05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
      });
      var dust = new THREE.Points(dustGeo, dustMat);
      scene.add(dust);

      /* lens glint: a soft flare + an anamorphic streak */
      var flareMat = new THREE.SpriteMaterial({
        map: makeRadial([[0, 'rgba(255,255,255,1)'], [0.15, 'rgba(255,220,225,.6)'], [0.45, 'rgba(200,16,46,.18)'], [1, 'rgba(0,0,0,0)']]),
        blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false
      });
      var streakMat = flareMat.clone();
      streakMat.map = makeRadial([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,60,90,.4)'], [1, 'rgba(0,0,0,0)']]);
      var flareSprite = new THREE.Sprite(flareMat);
      var streak = new THREE.Sprite(streakMat);
      var glintPos = new THREE.Vector3(-0.22, rig.glassY + 0.24, rig.glassZ + 0.05);
      flareSprite.position.copy(glintPos);
      streak.position.copy(glintPos);
      scene.add(flareSprite, streak);

      /* the shot: a spline for the camera position and one for its aim.
         Points are scaled away from the subject on tall screens. */
      var G = new THREE.Vector3(0, rig.glassY, rig.glassZ);
      var BASE_POS = [
        new THREE.Vector3(2.0, 0.1, 3.9),              /* macro on the lens   */
        new THREE.Vector3(3.3, 0.7, 0.9),             /* slide along the body*/
        new THREE.Vector3(5.4, 1.9, 5.4),              /* hero 3/4, high      */
        new THREE.Vector3(0, rig.glassY + 0.12, 7.4)   /* square to the lens  */
      ];
      var BASE_AIM = [
        new THREE.Vector3(0.05, rig.glassY, 2.05),
        new THREE.Vector3(0, -0.1, 0.8),
        new THREE.Vector3(0, -0.05, 0.4),
        G.clone()
      ];
      var posCurve, aimCurve, frontPos = new THREE.Vector3();
      var insidePos = new THREE.Vector3(0, rig.glassY, rig.glassZ + 0.42);
      var baseFov = 35;

      function fit() {
        var w = window.innerWidth, h = window.innerHeight, aspect = w / h;
        cam.aspect = aspect;
        baseFov = aspect < 1 ? 50 : 35;
        renderer.setSize(w, h);
        var near = aspect < 1 ? 1.25 : 1, far = aspect < 1 ? 1.6 : 1;
        var pts = BASE_POS.map(function (p, i) {
          var k = i < 2 ? near : far;
          return BASE_AIM[i].clone().add(p.clone().sub(BASE_AIM[i]).multiplyScalar(k));
        });
        posCurve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
        aimCurve = new THREE.CatmullRomCurve3(BASE_AIM, false, 'centripetal');
        frontPos.copy(pts[3]);
      }
      fit();
      window.addEventListener('resize', fit);

      var aim = new THREE.Vector3(), pos = new THREE.Vector3();
      var running = true;
      var t0 = performance.now();

      var render = function () {
        if (!running) return;
        var t = (performance.now() - t0) / 1000;
        var L = S.light;
        var bell = Math.sin(Math.PI * Math.min(1, Math.max(0, S.sweep)));

        /* lights + reflections */
        ambient.intensity = 0.06 * L;
        key.intensity = 1.7 * L;
        sweepLight.intensity = 3.8 * bell;
        sweepLight.position.set(lerp(-3.2, 4.2, S.sweep), 1.3, lerp(4.2, 1.2, S.sweep));
        rimRed.intensity = 2.6 * L;
        rimWhite.intensity = 1.1 * L;
        under.intensity = 0.35 * L;
        for (var i = 0; i < rig.mats.length; i++) rig.mats[i].envMapIntensity = 0.08 + 0.55 * L + 0.4 * bell;
        beamMat.opacity = 0.03 * L;
        shadow.material.opacity = L;
        dustMat.opacity = 0.65 * L;
        flareMat.opacity = S.flare;
        streakMat.opacity = S.flare * 0.85;
        flareSprite.scale.setScalar(0.4 + 1.6 * S.flare);
        streak.scale.set(0.5 + 6.5 * S.flare, 0.06 + 0.05 * S.flare, 1);

        /* parts */
        rig.focusRing.rotation.y = S.focus;
        rig.irisRing.rotation.y = -S.iris * 0.6;
        rig.tally.visible = L > 0.2 && (Math.floor(t * 1.6) % 2 === 0);

        /* camera: along the spline, then the dolly-zoom push */
        var p = Math.min(1, Math.max(0, S.path));
        posCurve.getPoint(p, pos);
        aimCurve.getPoint(p, aim);
        if (S.push > 0) {
          pos.lerpVectors(frontPos, insidePos, S.push);
          aim.copy(G);
        }
        var hand = 1 - S.push;
        pos.x += Math.sin(t * 0.7) * 0.035 * hand;
        pos.y += Math.sin(t * 0.9 + 1) * 0.025 * hand;
        cam.position.copy(pos);
        cam.lookAt(aim);
        cam.fov = baseFov + 22 * S.push * S.push;
        cam.updateProjectionMatrix();

        dust.rotation.y = t * 0.025;
        rig.glass.draw(S.iris, t * 0.2 + p * 2);
        renderer.render(scene, cam);
      };
      onFrame(render);

      stopScene = function () {
        running = false;
        window.removeEventListener('resize', fit);
        scene.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
          if (o.material) {
            if (o.material.map) o.material.map.dispose();
            if (o.material.alphaMap) o.material.alphaMap.dispose();
            o.material.dispose();
          }
        });
        envTex.dispose();
        renderer.dispose();
      };
    } else if (canvas) {
      canvas.style.display = 'none';
    }

    /* ---- the sequence ---- */
    gsap.set(blades, { y: -1500 });                      /* iris fully open  */
    gsap.set('[data-reveal]', { y: 26 });
    gsap.set(lines, { y: 22, filter: 'blur(14px)' });

    var tl = gsap.timeline({ onComplete: revealSite });
    window.__introTimeline = tl;   /* handy for tweaking timing in DevTools */
    var K = has3D ? 5.3 : 1.06;    /* the CLICK; without WebGL it comes at once */

    /* (a) letterbox bars + tiny camera details wake up on black */
    tl.to(bars, { scaleY: 1, duration: 1.1, ease: 'power3.inOut' }, 0)
      .to('.ihud, .focus-mark, .intro__skip', {
        opacity: 1, duration: .9, stagger: .07, ease: 'power2.out'
      }, 0.3);

    if (has3D) {
      /* (b) macro: a light sweeps across the lens in the dark */
      tl.to(S, { light: 1, duration: 2.8, ease: 'power2.inOut' }, 0.2)
        .to(S, { sweep: 1, duration: 2.6, ease: 'sine.inOut' }, 0.15)
        .to(S, { path: 1 / 3, duration: 2.2, ease: 'sine.inOut' }, 0.1)

        /* (c) orbit out to the hero 3/4 while focus is pulled */
        .to(S, { path: 2 / 3, duration: 1.7, ease: 'power2.inOut' }, 2.25)
        .to(S, { focus: 2.4, duration: 1.7, ease: 'power2.inOut' }, 2.3)
        .to('.focus-mark', { scale: .7, duration: 1.2, ease: 'power2.inOut' }, 2.3)
        .to('.ihud__bar', { width: 26, duration: .6, ease: 'power2.in' }, 2.5)
        .to('.ihud__bar', { width: 70, duration: .8, ease: 'power2.out' }, 3.1)
        .to(S, { iris: .45, duration: .7, ease: 'power2.inOut' }, 2.8)
        .to(S, { iris: .85, duration: .6, ease: 'power2.inOut' }, 3.5)

        /* (d) swing round square to the lens: it glints at us */
        .to(S, { path: 1, duration: .85, ease: 'power2.inOut' }, 3.85)
        .to(S, { flare: 1, duration: .22, ease: 'power2.out' }, 4.5)
        .to(S, { flare: 0, duration: .5, ease: 'power2.in' }, 4.72)

        /* (e) dolly-zoom push into the glass, iris snaps shut */
        .to('.ihud, .focus-mark, .intro__skip', { opacity: 0, duration: .35 }, 4.6)
        .to(S, { push: 1, duration: .62, ease: 'power3.in' }, 4.68)
        .to(S, { iris: 0, duration: .14, ease: 'power4.in' }, K - 0.1);
    }

    /* (f) CLICK — shutter blades close over the frame */
    tl.to(blades, { y: 0, duration: .12, ease: 'power4.in' }, K)
      .to(bladeGroup, { rotation: 18, duration: .12, ease: 'power4.in', transformOrigin: '50% 50%' }, K)

      /* (g) FLASH */
      .to(flash, { opacity: 1, duration: .05, ease: 'none' }, K + .14)
      .set(canvas, { opacity: 0 }, K + .2)
      .set(bars, { scaleY: 0 }, K + .2)
      .set(bladeGroup, { rotation: 0 }, K + .2)
      .to(flash, { opacity: 0, duration: .8, ease: 'power2.out' }, K + .24)
      .to(blades, { y: -1500, duration: 1.0, ease: 'power3.out' }, K + .24)

      /* (h) movie title card resolves, line by line */
      .to(lines, {
        opacity: 1, y: 0, filter: 'blur(0px)',
        duration: 1.1, stagger: .18, ease: 'power3.out'
      }, K + .49)
      .to('.intro__skip', { opacity: 1, duration: .4 }, K + .74)

      /* (i) hold, then out to the site */
      .to(lines, { opacity: 0, y: -10, filter: 'blur(8px)', duration: .6, stagger: .05, ease: 'power2.in' }, K + 3.94)
      .to(intro, { opacity: 0, duration: .7, ease: 'power2.inOut' }, K + 4.44);

    skip.addEventListener('click', function () {
      tl.kill();
      gsap.set(flash, { opacity: 0 });
      revealSite();
    });
  }

  /* ---------- 4. NAVIGATION ---------- */
  function initNav() {
    var nav = $('#nav');
    var toggle = $('#navToggle');
    var menu = $('#menu');

    ScrollTrigger.create({
      start: 'top -80',
      end: 99999,
      onUpdate: function (self) {
        nav.classList.toggle('is-stuck', self.scroll() > 80);
      }
    });

    function closeMenu() {
      menu.classList.remove('is-open');
      toggle.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      menu.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('no-scroll');
    }

    toggle.addEventListener('click', function () {
      var open = !menu.classList.contains('is-open');
      menu.classList.toggle('is-open', open);
      toggle.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      menu.setAttribute('aria-hidden', String(!open));
      document.body.classList.toggle('no-scroll', open);
    });

    $$('#menu a').forEach(function (a) { a.addEventListener('click', closeMenu); });
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenu();
    });
  }

  /* ---------- 5. THREE.JS AMBIENT CAMERA ENVIRONMENT ----------
     Deliberately subtle: dust motes, thin red light lines and a few
     floating film frames. Scroll pushes the camera forward, the
     pointer nudges it sideways. Counts drop hard on small screens. */
  function initScene() {
    var canvas = $('#scene');
    if (!canvas) return;
    if (REDUCED || !window.THREE) { canvas.style.display = 'none'; return; }

    var small = isMobile();
    var DUST = small ? 220 : 900;
    var FRAMES = small ? 4 : 10;

    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !small, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.25 : 1.6));
    renderer.setSize(window.innerWidth, window.innerHeight);

    var scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.045);

    var camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 120);
    camera.position.set(0, 0, 16);

    /* --- dust motes --- */
    var dustGeo = new THREE.BufferGeometry();
    var pos = new Float32Array(DUST * 3);
    for (var i = 0; i < DUST; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 46;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.055, transparent: true, opacity: 0.5, depthWrite: false
    }));
    scene.add(dust);

    /* --- thin red light lines --- */
    var lineMat = new THREE.LineBasicMaterial({ color: 0xC8102E, transparent: true, opacity: 0.35 });
    var lineGroup = new THREE.Group();
    for (var l = 0; l < (small ? 4 : 12); l++) {
      var g = new THREE.BufferGeometry();
      var x = (Math.random() - 0.5) * 40;
      var y = (Math.random() - 0.5) * 26;
      var z = (Math.random() - 0.5) * 50;
      var len = 2 + Math.random() * 9;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
        x, y, z, x + len, y, z
      ]), 3));
      lineGroup.add(new THREE.Line(g, lineMat));
    }
    scene.add(lineGroup);

    /* --- floating film frames (wireframe rectangles) --- */
    var frameMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14 });
    var frames = [];
    for (var f = 0; f < FRAMES; f++) {
      var edges = new THREE.EdgesGeometry(new THREE.PlaneGeometry(4.4, 2.6));
      var mesh = new THREE.LineSegments(edges, frameMat);
      mesh.position.set((Math.random() - 0.5) * 34, (Math.random() - 0.5) * 22, (Math.random() - 0.5) * 50);
      mesh.rotation.set(Math.random() * 0.4, Math.random() * 0.8, (Math.random() - 0.5) * 0.3);
      mesh.userData.spin = (Math.random() - 0.5) * 0.0016;
      scene.add(mesh);
      frames.push(mesh);
    }

    /* scroll drives camera depth */
    var scrollZ = 0;
    ScrollTrigger.create({
      start: 0, end: 'max',
      onUpdate: function (self) { scrollZ = self.progress * 34; }
    });

    var visible = true;
    document.addEventListener('visibilitychange', function () { visible = !document.hidden; });

    onFrame(function () {
      if (!visible) return;
      dust.rotation.y += 0.00035;
      lineGroup.rotation.y -= 0.0002;
      for (var i = 0; i < frames.length; i++) frames[i].rotation.z += frames[i].userData.spin;

      camera.position.x = lerp(camera.position.x, pointer.x * 1.6, 0.04);
      camera.position.y = lerp(camera.position.y, -pointer.y * 1.1, 0.04);
      camera.position.z = lerp(camera.position.z, 16 - scrollZ, 0.06);
      camera.lookAt(0, 0, camera.position.z - 12);
      renderer.render(scene, camera);
    });

    var resizeTO;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTO);
      resizeTO = setTimeout(function () {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
      }, 180);
    });
  }

  /* ---------- 6. HERO PORTRAIT PARALLAX ---------- */
  function initHero() {
    var visual = $('#heroVisual');
    var portrait = $('.frame--hero');
    if (!visual || !portrait) return;

    if (FINE_POINTER && !REDUCED) {
      onFrame(function () {
        gsap.set(portrait, {
          rotationY: pointer.x * 5,
          rotationX: -pointer.y * 4,
          x: pointer.x * 16,
          y: pointer.y * 10,
          transformPerspective: 1200
        });
        gsap.set('.hero__mark--a', { x: pointer.x * -26, y: pointer.y * -18 });
        gsap.set('.hero__mark--b', { x: pointer.x * 30, y: pointer.y * 20 });
        gsap.set('.streak', { x: pointer.x * -40 });
      });
    }

    if (REDUCED) return;

    /* portrait drifts back and softens as the viewer scrolls past */
    gsap.to(portrait, {
      yPercent: -8, scale: 1.04, filter: 'blur(3px)', opacity: .55,
      ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true }
    });
  }

  /* ---------- 8. GALLERY ----------
     (a) aperture reveal: each photo opens from a small iris as it enters
     (b) drifting columns: the middle column travels against the outer two
     (c) scroll-speed lean: columns skew slightly with scroll velocity
     (d) ribbon: outlined words slide sideways with the scroll
     (e) viewfinder: focus square follows the pointer, frame tilts in 3D  */
  function initGallery() {
    var grid = $('#galleryGrid');
    if (!grid) return;
    var shots = $$('.shot', grid);
    var cols = $$('.gallery__col', grid);

    if (REDUCED) return;

    /* (a) aperture reveal (all screen sizes) */
    shots.forEach(function (shot) {
      var frame = shot.querySelector('.frame');
      var img = shot.querySelector('img');
      gsap.timeline({ scrollTrigger: { trigger: shot, start: 'top 92%', once: true } })
        .fromTo(frame,
          { clipPath: 'circle(6% at 50% 50%)' },
          { clipPath: 'circle(75% at 50% 50%)', duration: 1.35, ease: 'power3.inOut' })
        .fromTo(img, { scale: 1.35, rotation: -4 }, { scale: 1, rotation: 0, duration: 1.6, ease: 'power3.out' }, 0);
    });

    /* (d) ribbon */
    var ribbon = $('.ribbon__track');
    if (ribbon) {
      gsap.fromTo(ribbon, { xPercent: 0 }, {
        xPercent: -35, ease: 'none',
        scrollTrigger: { trigger: '.gallery', start: 'top bottom', end: 'bottom top', scrub: .6 }
      });
    }

    var mm = gsap.matchMedia();
    mm.add('(min-width: 821px)', function () {
      /* (b) drifting columns */
      var drift = [-60, 140, -100];
      cols.forEach(function (col, i) {
        gsap.fromTo(col, { y: 0 }, {
          y: drift[i] || 0, ease: 'none',
          scrollTrigger: { trigger: grid, start: 'top bottom', end: 'bottom top', scrub: true }
        });
      });

      /* (c) scroll-speed lean */
      var skewTo = cols.map(function (col) {
        return gsap.quickTo(col, 'skewY', { duration: .5, ease: 'power3.out' });
      });
      ScrollTrigger.create({
        trigger: grid, start: 'top bottom', end: 'bottom top',
        onUpdate: function (self) {
          var v = gsap.utils.clamp(-4, 4, self.getVelocity() / -400);
          skewTo.forEach(function (fn, i) { fn(i === 1 ? -v : v); });
        },
        onLeave: function () { skewTo.forEach(function (fn) { fn(0); }); },
        onLeaveBack: function () { skewTo.forEach(function (fn) { fn(0); }); }
      });
      var settle;
      window.addEventListener('scroll', function () {
        clearTimeout(settle);
        settle = setTimeout(function () { skewTo.forEach(function (fn) { fn(0); }); }, 120);
      }, { passive: true });
    });

    /* (e) viewfinder: focus square follows pointer, gentle 3D tilt */
    if (FINE_POINTER) {
      shots.forEach(function (shot) {
        var frame = shot.querySelector('.frame');
        var img = shot.querySelector('img');
        var focus = shot.querySelector('.vf__focus');
        var fx = gsap.quickTo(focus, 'x', { duration: .45, ease: 'power3.out' });
        var fy = gsap.quickTo(focus, 'y', { duration: .45, ease: 'power3.out' });
        var rx = gsap.quickTo(shot, 'rotationX', { duration: .6, ease: 'power3.out' });
        var ry = gsap.quickTo(shot, 'rotationY', { duration: .6, ease: 'power3.out' });
        gsap.set(shot, { transformPerspective: 1000 });

        shot.addEventListener('mousemove', function (e) {
          var r = frame.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width - .5;
          var py = (e.clientY - r.top) / r.height - .5;
          fx(px * r.width * .8);
          fy(py * r.height * .8);
          ry(px * 8);
          rx(-py * 6);
        });
        shot.addEventListener('mouseenter', function () {
          gsap.to(img, { scale: 1.06, duration: .8, ease: 'power3.out', overwrite: 'auto' });
        });
        shot.addEventListener('mouseleave', function () {
          fx(0); fy(0); rx(0); ry(0);
          gsap.to(img, { scale: 1, duration: .8, ease: 'power3.out', overwrite: 'auto' });
        });
      });
    }
  }

  /* ---------- 9. FULLSCREEN VIEWER ---------- */
  function initViewer() {
    var viewer = $('#viewer');
    var img = $('#viewerImg');
    var titleOut = $('#viewerTitle');
    var metaOut = $('#viewerMeta');
    var countOut = $('#viewerCount');
    var shots = $$('.shot').sort(function (a, b) {
      return parseInt(a.style.getPropertyValue('--o'), 10) - parseInt(b.style.getPropertyValue('--o'), 10);
    });
    var index = 0;

    if (!viewer || !shots.length) return;

    function render(i) {
      index = (i + shots.length) % shots.length;
      var shot = shots[index];
      var source = shot.querySelector('img');
      var title = shot.getAttribute('data-title') || '';
      var year = shot.getAttribute('data-year') || '';
      var tag = shot.getAttribute('data-tag') || '';

      gsap.to(img, {
        opacity: 0, duration: .18, onComplete: function () {
          img.src = source.getAttribute('src');
          img.alt = source.alt || title;
          titleOut.textContent = title;
          metaOut.textContent = [year, tag].filter(Boolean).join(' — ');
          countOut.textContent = (index + 1) + ' / ' + shots.length;
          gsap.to(img, { opacity: 1, duration: .35 });
        }
      });
    }

    function open(i) {
      viewer.classList.add('is-open');
      viewer.setAttribute('aria-hidden', 'false');
      document.body.classList.add('no-scroll');
      render(i);
      gsap.fromTo(viewer, { opacity: 0 }, { opacity: 1, duration: .45, ease: 'power2.out' });
      gsap.fromTo('.viewer__figure', { scale: .94, y: 20 }, { scale: 1, y: 0, duration: .7, ease: 'power3.out' });
      $('#viewerClose').focus();
    }

    function close() {
      gsap.to(viewer, {
        opacity: 0, duration: .35, onComplete: function () {
          viewer.classList.remove('is-open');
          viewer.setAttribute('aria-hidden', 'true');
          document.body.classList.remove('no-scroll');
        }
      });
    }

    shots.forEach(function (shot, i) {
      shot.setAttribute('tabindex', '0');
      shot.setAttribute('role', 'button');
      shot.addEventListener('click', function () { open(i); });
      shot.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i); }
      });
    });

    $('#viewerClose').addEventListener('click', close);
    $('#viewerNext').addEventListener('click', function () { render(index + 1); });
    $('#viewerPrev').addEventListener('click', function () { render(index - 1); });
    viewer.addEventListener('click', function (e) { if (e.target === viewer) close(); });

    window.addEventListener('keydown', function (e) {
      if (!viewer.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') render(index + 1);
      if (e.key === 'ArrowLeft') render(index - 1);
    });
  }

  /* ---------- 10. HUD: TIMECODE + SECTION REVEALS ---------- */
  function initHud() {
    var tc = $('#timecode');
    var start = Date.now();
    var pad = function (n) { return String(n).padStart(2, '0'); };

    if (tc) {
      setInterval(function () {
        var t = (Date.now() - start) / 1000;
        var h = Math.floor(t / 3600);
        var m = Math.floor(t / 60) % 60;
        var s = Math.floor(t) % 60;
        var f = Math.floor((t % 1) * 24);
        tc.textContent = pad(h) + ':' + pad(m) + ':' + pad(s) + ':' + pad(f);
      }, 1000 / 12);
    }

    var y = $('#year');
    if (y) y.textContent = new Date().getFullYear();

    if (REDUCED) return;

    /* one controlled reveal per element as it scrolls into view */
    $$('.gallery__title, [data-fade]').forEach(function (el) {
      gsap.from(el, {
        y: 36, opacity: 0, duration: 1.1, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true }
      });
    });
  }

  /* ---------- 11. ABOUT: "20+" COUNTER + PHILOSOPHY PUSH-IN ---------- */
  function initAbout() {
    if (REDUCED) return;

    var count = $('[data-count]');
    if (count) {
      var target = parseInt(count.getAttribute('data-count'), 10) || 0;
      var state = { v: 0 };
      count.textContent = '0';
      gsap.timeline({
        scrollTrigger: { trigger: '.ab-years', start: 'top 70%', once: true }
      })
        .to(state, {
          v: target, duration: 1.8, ease: 'power2.out',
          onUpdate: function () { count.textContent = Math.round(state.v); }
        })
        .from('.ab-years__unit', { x: 40, opacity: 0, duration: 1, ease: 'power3.out' }, 0.2)
        .from('.ab-years__sub', { x: 40, opacity: 0, duration: 1, ease: 'power3.out' }, 0.35)
        .from('.ab-years__rule', { scaleX: 0, duration: 1.6, ease: 'power3.inOut' }, 0.2);
    }

    if ($('.ab-philo')) {
      gsap.fromTo('.ab-philo__frame img', { scale: 1.14 }, {
        scale: 1, ease: 'none',
        scrollTrigger: { trigger: '.ab-philo', start: 'top bottom', end: 'bottom top', scrub: true }
      });
    }
  }

  /* ---------- 12. CONTACT ----------
     the faded portrait drifts behind the headline, the lines slide up
     out of their masks, the links rise in, and the global REC/guides
     overlay steps aside near the footer.                              */
  function initContact() {
    var section = $('#contact');
    if (!section) return;

    var cfg = $('.contact__config', section);
    var ig = (cfg && cfg.getAttribute('data-instagram') || '').replace(/^@/, '').trim();
    var igLink = $('[data-channel="instagram"]', section);
    if (igLink && ig) igLink.href = 'https://www.instagram.com/' + encodeURIComponent(ig) + '/';

    /* live Nagercoil time */
    var clock = $('#istClock');
    if (clock) {
      var fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
      var tickClock = function () { clock.textContent = fmt.format(new Date()); };
      tickClock();
      setInterval(tickClock, 15000);
    }

    /* hide the fixed REC timecode + corner guides over this section and the footer */
    var setHud = function (off) { document.body.classList.toggle('hud-off', off); };
    ScrollTrigger.create({
      trigger: section, start: 'top 60%',
      onEnter: function () { setHud(true); },
      onLeaveBack: function () { setHud(false); },
      onRefresh: function (self) { setHud(self.scroll() >= self.start); }
    });

    if (REDUCED) return;

    /* background portrait: slow push-out and drift with the scroll */
    var bg = $('.ct__bg img', section);
    if (bg) {
      gsap.fromTo(bg, { scale: 1.3, yPercent: -3 }, {
        scale: 1.12, yPercent: 3, ease: 'none',
        scrollTrigger: { trigger: section, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    }

    var tl = gsap.timeline({ scrollTrigger: { trigger: section, start: 'top 65%', once: true } });
    tl.from('.ct__label', { opacity: 0, y: 14, duration: .7, ease: 'power2.out' }, 0)
      .from('.ct__line > span', { yPercent: 110, duration: 1.2, stagger: .12, ease: 'power4.out' }, .05)
      .from('.ct__text', { opacity: 0, y: 18, duration: .9, ease: 'power2.out' }, .45)
      .from('.ct__links li', { opacity: 0, y: 40, duration: 1, stagger: .12, ease: 'power3.out' }, .6)
      .from('.ct__side, .ct__meta', { opacity: 0, duration: .9 }, .9);
  }

  /* ---------- BOOT ---------- */
  function boot() {
    initCursor();
    initNav();
    initScene();
    initHero();
    initGallery();
    initViewer();
    initHud();
    initAbout();
    initContact();
    initIntro();          /* last: it reveals the page when finished */

    window.addEventListener('load', function () { ScrollTrigger.refresh(); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
