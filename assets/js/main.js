(function () {
  "use strict";

  var root = document.documentElement;
  root.classList.add("js");

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var mouse = { x: -9999, y: -9999 };
  window.addEventListener("pointermove", function (e) {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  }, { passive: true });
  document.addEventListener("pointerleave", function () { mouse.x = mouse.y = -9999; });

  /* ---------------------------------------------------------------
     Theme toggle (circular reveal via View Transitions when available)
     --------------------------------------------------------------- */
  function currentTheme() {
    if (root.dataset.theme) return root.dataset.theme;
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }

  var toggle = $(".theme-toggle");
  if (toggle) {
    toggle.addEventListener("click", function (e) {
      var next = currentTheme() === "dark" ? "light" : "dark";
      var apply = function () {
        root.dataset.theme = next;
        try { localStorage.setItem("theme", next); } catch (err) {}
        meshColors();
      };
      if (!document.startViewTransition || reduceMotion || document.hidden) { apply(); return; }
      var x = e.clientX, y = e.clientY;
      var r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      document.startViewTransition(apply).ready.then(function () {
        root.animate(
          { clipPath: ["circle(0px at " + x + "px " + y + "px)", "circle(" + r + "px at " + x + "px " + y + "px)"] },
          { duration: 650, easing: "cubic-bezier(.22,1,.36,1)", pseudoElement: "::view-transition-new(root)" }
        );
      });
    });
  }

  /* ---------------------------------------------------------------
     Ambient network mesh — nodes drift, link up, and pass "packets"
     --------------------------------------------------------------- */
  var canvas = $("#mesh");
  var ctx = canvas && canvas.getContext("2d");
  var nodes = [], packets = [], dot = "167,139,250", line = "34,211,238";
  var W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2), LINK = 150;

  function meshColors() {
    var cs = getComputedStyle(root);
    dot = cs.getPropertyValue("--mesh-dot").trim() || dot;
    line = cs.getPropertyValue("--mesh-line").trim() || line;
    if (reduceMotion) drawMesh();
  }

  function sizeMesh() {
    if (!canvas) return;
    W = innerWidth; H = innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var count = Math.round(Math.min(90, (W * H) / 16000));
    LINK = W < 720 ? 110 : 150;
    nodes = [];
    for (var i = 0; i < count; i++) {
      nodes.push({
        x: Math.random() * W, y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25,
        r: Math.random() * 1.6 + 0.6
      });
    }
    packets = [];
  }

  function drawMesh() {
    ctx.clearRect(0, 0, W, H);
    var i, j, a, b, dx, dy, d, alpha;

    for (i = 0; i < nodes.length; i++) {
      a = nodes[i];
      if (!reduceMotion) {
        // Gentle pull towards the cursor
        dx = mouse.x - a.x; dy = mouse.y - a.y; d = Math.hypot(dx, dy);
        if (d < 200 && d > 1) { a.vx += (dx / d) * 0.012; a.vy += (dy / d) * 0.012; }
        a.vx *= 0.985; a.vy *= 0.985;
        a.vx += (Math.random() - 0.5) * 0.01; a.vy += (Math.random() - 0.5) * 0.01;
        a.x += a.vx; a.y += a.vy;
        if (a.x < -20) a.x = W + 20; else if (a.x > W + 20) a.x = -20;
        if (a.y < -20) a.y = H + 20; else if (a.y > H + 20) a.y = -20;
      }
    }

    for (i = 0; i < nodes.length; i++) {
      a = nodes[i];
      for (j = i + 1; j < nodes.length; j++) {
        b = nodes[j];
        dx = a.x - b.x; dy = a.y - b.y;
        if (Math.abs(dx) > LINK || Math.abs(dy) > LINK) continue;
        d = Math.hypot(dx, dy);
        if (d < LINK) {
          alpha = (1 - d / LINK) * 0.22;
          var md = Math.hypot(mouse.x - (a.x + b.x) / 2, mouse.y - (a.y + b.y) / 2);
          if (md < 180) alpha += (1 - md / 180) * 0.35;
          ctx.strokeStyle = "rgba(" + line + "," + alpha.toFixed(3) + ")";
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          if (!reduceMotion && packets.length < 14 && Math.random() < 0.0009) {
            packets.push({ a: a, b: b, t: 0, s: 0.008 + Math.random() * 0.012 });
          }
        }
      }
    }

    for (i = 0; i < nodes.length; i++) {
      a = nodes[i];
      d = Math.hypot(mouse.x - a.x, mouse.y - a.y);
      alpha = 0.45 + (d < 160 ? (1 - d / 160) * 0.55 : 0);
      ctx.fillStyle = "rgba(" + dot + "," + alpha.toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r + (d < 160 ? 1 : 0), 0, 6.283); ctx.fill();
    }

    // Packets travelling along links, like messages through the system
    for (i = packets.length - 1; i >= 0; i--) {
      var p = packets[i];
      p.t += p.s;
      if (p.t >= 1 || Math.hypot(p.a.x - p.b.x, p.a.y - p.b.y) > LINK * 1.2) { packets.splice(i, 1); continue; }
      var px = p.a.x + (p.b.x - p.a.x) * p.t, py = p.a.y + (p.b.y - p.a.y) * p.t;
      var g = ctx.createRadialGradient(px, py, 0, px, py, 8);
      g.addColorStop(0, "rgba(" + line + ",0.95)");
      g.addColorStop(1, "rgba(" + line + ",0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, 8, 0, 6.283); ctx.fill();
    }
  }

  var running = true;
  function loop() {
    if (running) drawMesh();
    requestAnimationFrame(loop);
  }

  if (ctx) {
    sizeMesh();
    meshColors();
    var rt;
    window.addEventListener("resize", function () {
      clearTimeout(rt);
      rt = setTimeout(function () { sizeMesh(); if (reduceMotion) drawMesh(); }, 150);
    });
    document.addEventListener("visibilitychange", function () { running = !document.hidden; });
    if (reduceMotion) drawMesh(); else requestAnimationFrame(loop);
    window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", meshColors);
  }

  /* ---------------------------------------------------------------
     Cursor glow (smoothed)
     --------------------------------------------------------------- */
  var glow = $(".cursor-glow");
  if (glow && finePointer && !reduceMotion) {
    document.body.classList.add("has-pointer");
    var gx = innerWidth / 2, gy = innerHeight / 2;
    (function follow() {
      if (mouse.x > -9000) {
        gx += (mouse.x - gx) * 0.12;
        gy += (mouse.y - gy) * 0.12;
        glow.style.transform = "translate3d(" + gx + "px," + gy + "px,0)";
      }
      requestAnimationFrame(follow);
    })();
  }

  /* ---------------------------------------------------------------
     Name scramble
     --------------------------------------------------------------- */
  var CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789<>/{}#$%&";
  function scramble(el) {
    var final = el.dataset.final || (el.dataset.final = el.textContent);
    if (reduceMotion) { el.textContent = final; return; }
    var frame = 0, total = 28;
    clearInterval(el._t);
    el._t = setInterval(function () {
      var out = "";
      for (var i = 0; i < final.length; i++) {
        var settle = (i / final.length) * total * 0.75 + total * 0.25;
        out += frame >= settle || final[i] === "." ? final[i] : CHARS[(Math.random() * CHARS.length) | 0];
      }
      el.textContent = out;
      if (++frame > total) { el.textContent = final; clearInterval(el._t); }
    }, 38);
  }
  $$("[data-scramble]").forEach(function (el) {
    setTimeout(function () { scramble(el); }, 500);
    el.addEventListener("mouseenter", function () { scramble(el); });
  });

  /* ---------------------------------------------------------------
     Terminal: print the whoami output line by line
     --------------------------------------------------------------- */
  var tLines = $$(".terminal .t-line");
  if (reduceMotion) {
    tLines.forEach(function (l) { l.classList.add("on"); });
  } else {
    tLines.forEach(function (l, i) {
      var isCmd = !!$(".t-prompt", l);
      setTimeout(function () { l.classList.add("on"); }, 700 + i * 140 + (isCmd && i ? 350 : 0));
    });
  }

  /* ---------------------------------------------------------------
     Hello robot: 3D model loads when near; waves on hover, tap and
     once when first seen. Falls back to an emoji hand if 3D fails.
     --------------------------------------------------------------- */
  var hello = $(".hello");
  if (hello) {
    var stage = $(".hello__stage", hello), robot = null, waveTimer, seen = false;
    var wave = function () {
      clearTimeout(waveTimer);
      hello.classList.remove("is-waving");
      void hello.offsetWidth; // restart the CSS animations
      hello.classList.add("is-waving");
      if (robot) robot.wave();
      waveTimer = setTimeout(function () { hello.classList.remove("is-waving"); }, 2800);
    };
    var load = function () {
      hello.classList.add("is-loading");
      import(hello.dataset.robot)
        .then(function (m) { return m.mount(stage, { reduceMotion: reduceMotion }); })
        .then(function (r) {
          robot = r;
          hello.classList.add("has-robot");
          if (seen) setTimeout(wave, 300);
        })
        .catch(function () { hello.classList.add("no-robot"); })
        .then(function () { hello.classList.remove("is-loading"); });
    };
    if (finePointer) stage.addEventListener("pointerenter", wave);
    // Thumbs-up when someone reaches for the email or a contact link.
    $$(".contact__email, .contact__links a").forEach(function (a) {
      var cheer = function () { if (robot) robot.thumbsUp({ ifIdle: true }); };
      if (finePointer) a.addEventListener("pointerenter", cheer);
      a.addEventListener("focus", cheer);
    });
    // The stage links to LinkedIn; give a thumbs-up on the way out.
    stage.addEventListener("click", function () { if (robot && robot.thumbsUp) robot.thumbsUp(); });
    if ("IntersectionObserver" in window) {
      var near = new IntersectionObserver(function (en) {
        if (en[0].isIntersecting) { near.disconnect(); load(); }
      }, { rootMargin: "800px 0px" });
      near.observe(stage);
      var first = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting) return;
        first.disconnect();
        seen = true;
        if (robot || hello.classList.contains("no-robot")) setTimeout(wave, 400);
      }, { threshold: 0.6 });
      first.observe(stage);
    } else {
      load();
    }
  }

  /* ---------------------------------------------------------------
     Typewriter for roles
     --------------------------------------------------------------- */
  var typer = $(".typer");
  if (typer && !reduceMotion) {
    var words = [];
    try { words = JSON.parse(typer.dataset.words); } catch (e) {}
    if (words.length > 1) {
      var wi = 0, ci = words[0].length, deleting = true;
      setTimeout(function tick() {
        var w = words[wi];
        if (deleting) {
          ci--;
          if (ci <= 0) { deleting = false; wi = (wi + 1) % words.length; ci = 0; }
        } else {
          ci++;
          if (ci >= words[wi].length) { deleting = true; typer.textContent = words[wi]; return setTimeout(tick, 2000); }
        }
        typer.textContent = (deleting ? w : words[wi]).slice(0, ci);
        setTimeout(tick, deleting ? 35 : 70);
      }, 2400);
    }
  }

  /* ---------------------------------------------------------------
     Scroll reveal + counters
     --------------------------------------------------------------- */
  function countUp(el) {
    var to = parseFloat(el.dataset.to) || 0;
    if (reduceMotion) { el.textContent = to; return; }
    var start = performance.now(), dur = 1800;
    (function step(now) {
      var t = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - t, 4);
      el.textContent = Math.round(to * eased);
      if (t < 1) requestAnimationFrame(step);
    })(start);
  }

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add("in");
        $$(".counter", en.target).forEach(countUp);
        io.unobserve(en.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    $$(".reveal").forEach(function (el) { io.observe(el); });
  } else {
    $$(".reveal").forEach(function (el) { el.classList.add("in"); });
    $$(".counter").forEach(countUp);
  }

  /* ---------------------------------------------------------------
     Scroll-linked: progress bar, timeline fill, active nav pill
     --------------------------------------------------------------- */
  var bar = $(".progress span");
  var timeline = $(".timeline");
  var jobs = $$(".job");
  var links = $$(".nav__links a");
  var pill = $(".nav__pill");
  var sections = links.map(function (a) { return $(a.getAttribute("href")); });
  var activeLink = null;

  function movePill(a) {
    if (!pill) return;
    if (!a) { pill.style.opacity = 0; return; }
    pill.style.opacity = 1;
    pill.style.width = a.offsetWidth + "px";
    pill.style.transform = "translateX(" + a.offsetLeft + "px)";
  }

  function onScroll() {
    var y = scrollY, vh = innerHeight;
    var max = document.documentElement.scrollHeight - vh;
    if (bar) bar.style.setProperty("--p", max > 0 ? (y / max).toFixed(4) : 0);

    if (timeline) {
      var r = timeline.getBoundingClientRect();
      var prog = Math.min(1, Math.max(0, (vh * 0.6 - r.top) / r.height));
      timeline.style.setProperty("--tp", prog.toFixed(4));
      jobs.forEach(function (j) {
        j.classList.toggle("lit", j.getBoundingClientRect().top + 30 < vh * 0.6);
      });
    }

    var current = null;
    sections.forEach(function (s, i) {
      if (s && s.getBoundingClientRect().top < vh * 0.4) current = links[i];
    });
    if (current !== activeLink) {
      links.forEach(function (a) { a.classList.toggle("active", a === current); });
      activeLink = current;
      movePill(current);
      if (current && current.parentNode.scrollWidth > current.parentNode.clientWidth) {
        current.parentNode.scrollTo({ left: current.offsetLeft - 40, behavior: "smooth" });
      }
    }
  }
  var ticking = false;
  window.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; requestAnimationFrame(function () { onScroll(); ticking = false; }); }
  }, { passive: true });
  window.addEventListener("resize", function () { movePill(activeLink); });
  onScroll();

  /* ---------------------------------------------------------------
     Pointer effects: spotlight, tilt, magnetic
     --------------------------------------------------------------- */
  if (finePointer) {
    $$(".spotlight").forEach(function (el) {
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        el.style.setProperty("--mx", e.clientX - r.left + "px");
        el.style.setProperty("--my", e.clientY - r.top + "px");
      });
    });
  }

  if (finePointer && !reduceMotion) {
    $$(".tilt").forEach(function (el) {
      var max = 6;
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = "rotateX(" + (-py * max).toFixed(2) + "deg) rotateY(" + (px * max).toFixed(2) + "deg)";
      });
      el.addEventListener("pointerleave", function () { el.style.transform = ""; });
    });

    $$(".magnetic").forEach(function (el) {
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var x = e.clientX - (r.left + r.width / 2);
        var y = e.clientY - (r.top + r.height / 2);
        el.style.transform = "translate(" + x * 0.25 + "px," + y * 0.35 + "px)";
      });
      el.addEventListener("pointerleave", function () { el.style.transform = ""; });
    });

    // Terminal reacts to the cursor across the whole hero
    var hero = $(".hero"), avatar = $(".terminal");
    if (hero && avatar) {
      hero.addEventListener("pointermove", function (e) {
        var r = hero.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        avatar.style.transform = "rotateX(" + (-py * 12).toFixed(2) + "deg) rotateY(" + (px * 16).toFixed(2) + "deg)";
      });
      hero.addEventListener("pointerleave", function () { avatar.style.transform = ""; });
    }
  }
})();
