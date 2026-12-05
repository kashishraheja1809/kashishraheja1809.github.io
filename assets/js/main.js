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
     Particle name: the hero name assembles from particles, scatters
     around the cursor and bursts apart on click/tap.
     --------------------------------------------------------------- */
  var nameEl = $("[data-particles]");
  var heroEl = $(".hero");
  if (nameEl && heroEl && !reduceMotion && document.fonts && window.requestAnimationFrame) {
    (function () {
      var cv = document.createElement("canvas");
      cv.className = "name-particles";
      cv.setAttribute("aria-hidden", "true");
      heroEl.appendChild(cv);
      var c = cv.getContext("2d");
      var DPRp = Math.min(window.devicePixelRatio || 1, 2);
      var parts = [], W = 0, H = 0, colors = [], asleep = false, ptr = { x: -1e4, y: -1e4 };
      var R = 90, R2 = R * R;

      function readColors() {
        var cs = getComputedStyle(root);
        colors = ["--violet", "--cyan", "--lime"].map(function (v) {
          var x = document.createElement("i");
          x.style.color = cs.getPropertyValue(v).trim();
          document.body.appendChild(x);
          var m = getComputedStyle(x).color.match(/\d+/g).map(Number);
          x.remove();
          return m;
        });
      }
      function mix(t) { // violet -> cyan -> lime across the word
        var a = t < 0.5 ? colors[0] : colors[1], b = t < 0.5 ? colors[1] : colors[2];
        var k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
        return "rgb(" + Math.round(a[0] + (b[0] - a[0]) * k) + "," + Math.round(a[1] + (b[1] - a[1]) * k) + "," + Math.round(a[2] + (b[2] - a[2]) * k) + ")";
      }

      // Rasterise the word where it sits in the layout and sample its pixels.
      function build(intro) {
        // Offsets ignore the title's rise-in transform, so this is the word's final spot.
        var nx = 0, ny = 0, el = nameEl;
        while (el && el !== heroEl) { nx += el.offsetLeft; ny += el.offsetTop; el = el.offsetParent; }
        var nr = { left: nx, top: ny, width: nameEl.offsetWidth, height: nameEl.offsetHeight };
        W = heroEl.offsetWidth; H = heroEl.offsetHeight;
        cv.width = W * DPRp; cv.height = H * DPRp;
        cv.style.width = W + "px"; cv.style.height = H + "px";
        var cs = getComputedStyle(nameEl), size = parseFloat(cs.fontSize);
        var off = document.createElement("canvas"), o = off.getContext("2d");
        off.width = Math.ceil(nr.width) + 40; off.height = Math.ceil(size * 1.3);
        o.font = cs.fontWeight + " " + size + "px " + cs.fontFamily;
        if ("letterSpacing" in o) o.letterSpacing = cs.letterSpacing;
        o.textBaseline = "middle";
        var text = nameEl.textContent.trim();
        var tw = o.measureText(text).width || 1;
        o.save(); o.scale(nr.width / tw, 1);
        o.fillText(text, 0, off.height / 2);
        o.restore();
        var data = o.getImageData(0, 0, off.width, off.height).data;
        var step = Math.max(2, Math.round(size / 42));
        var ox = nr.left, oy = nr.top + (nr.height - off.height) / 2;
        var targets = [];
        for (var y = 0; y < off.height; y += step) {
          for (var x = 0; x < off.width; x += step) {
            if (data[(y * off.width + x) * 4 + 3] > 140) targets.push([ox + x, oy + y, x / nr.width]);
          }
        }
        var old = parts;
        parts = targets.map(function (t, i) {
          var p = old[i] || {};
          p.tx = t[0]; p.ty = t[1]; p.col = mix(Math.min(1, Math.max(0, t[2])));
          p.s = step * 0.62 + Math.random() * step * 0.35;
          if (intro || p.x === undefined) {
            // Start scattered across the hero, arrive in a left-to-right sweep.
            var a = Math.random() * Math.PI * 2, d = 200 + Math.random() * Math.max(W, H) * 0.6;
            p.x = t[0] + Math.cos(a) * d; p.y = t[1] + Math.sin(a) * d;
            p.vx = 0; p.vy = 0;
            p.delay = 20 + t[2] * 40 + Math.random() * 25;
          }
          return p;
        });
        wake();
      }

      function burst(cx, cy) {
        parts.forEach(function (p) {
          var dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy) || 1, f = 6 + Math.random() * 10;
          p.vx = (dx / d) * f + (Math.random() - 0.5) * 4; p.vy = (dy / d) * f + (Math.random() - 0.5) * 4;
          p.drift = 22 + Math.random() * 28; // frames to float freely before returning
        });
        wake();
      }

      var raf = 0;
      function wake() { asleep = false; if (!raf) raf = requestAnimationFrame(tick); }
      function tick() {
        raf = 0;
        c.setTransform(DPRp, 0, 0, DPRp, 0, 0);
        c.clearRect(0, 0, W, H);
        var energy = 0, i, p, dx, dy, d2, f;
        for (i = 0; i < parts.length; i++) {
          p = parts[i];
          if (p.delay > 0) { p.delay--; energy += 1; }
          else if (p.drift > 0) {
            p.drift--; p.vx *= 0.96; p.vy *= 0.96; p.x += p.vx; p.y += p.vy; energy += 1;
          } else {
            p.vx += (p.tx - p.x) * 0.075; p.vy += (p.ty - p.y) * 0.075;
            dx = p.x - ptr.x; dy = p.y - ptr.y; d2 = dx * dx + dy * dy;
            if (d2 < R2) { f = (1 - d2 / R2) * 3.2 / (Math.sqrt(d2) || 1); p.vx += dx * f; p.vy += dy * f; }
            p.vx *= 0.8; p.vy *= 0.8;
            p.x += p.vx; p.y += p.vy;
            energy += Math.abs(p.vx) + Math.abs(p.vy) + Math.abs(p.tx - p.x) * 0.05;
          }
          c.fillStyle = p.col;
          c.fillRect(p.x, p.y, p.s, p.s);
        }
        // Sleep once settled so an idle page costs nothing.
        if (energy / (parts.length || 1) > 0.02) raf = requestAnimationFrame(tick);
        else asleep = true;
      }

      heroEl.addEventListener("pointermove", function (e) {
        var r = heroEl.getBoundingClientRect();
        ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top;
        if (asleep) wake();
      }, { passive: true });
      heroEl.addEventListener("pointerleave", function () { ptr.x = ptr.y = -1e4; wake(); });
      nameEl.addEventListener("click", function (e) {
        var r = heroEl.getBoundingClientRect();
        burst(e.clientX - r.left, e.clientY - r.top);
      });

      var rz;
      window.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(function () { build(false); }, 150); });
      new MutationObserver(function () { readColors(); build(false); })
        .observe(root, { attributes: true, attributeFilter: ["data-theme"] });

      document.fonts.load("700 100px 'Space Grotesk'").then(function () {
        readColors();
        root.classList.add("has-particles");
        build(true);
      });
    })();
  }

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
     Interactive terminal: a tiny shell over the profile data
     --------------------------------------------------------------- */
  var term = $(".terminal"), tInput = $(".t-input"), tOut = $(".terminal__out"), tBody = $(".terminal__body");
  var profile = null;
  try { profile = JSON.parse($("#profile-data").textContent); } catch (e) {}
  if (term && tInput && tOut && profile) {
    var hist = [], hIdx = 0;
    var strip = function (h) { var d = document.createElement("div"); d.innerHTML = h; return d.textContent; };
    var tSections = { about: "about", journey: "experience", experience: "experience", work: "projects", projects: "projects", skills: "skills", contact: "contact", top: "top", home: "top", "~": "top" };

    // A line is a list of parts: "text", ["class", "text"] or {href, text}.
    var print = function (parts) {
      var line = document.createElement("span");
      line.className = "o-line";
      // A bare ["t-class", "text"] pair is one styled part, not two.
      if (!Array.isArray(parts) || (parts.length === 2 && typeof parts[0] === "string" && /^t-/.test(parts[0]) && typeof parts[1] === "string")) parts = [parts];
      parts.forEach(function (p) {
        var n;
        if (typeof p === "string") n = document.createTextNode(p);
        else if (Array.isArray(p)) { n = document.createElement("span"); n.className = p[0]; n.textContent = p[1]; }
        else {
          n = document.createElement("a"); n.href = p.href; n.textContent = p.text;
          if (!/^(mailto|tel):|^#/.test(p.href)) { n.target = "_blank"; n.rel = "noopener"; }
        }
        line.appendChild(n);
      });
      tOut.appendChild(line);
    };
    var blank = function () { print(""); };
    var open = function (url) { window.open(url, "_blank", "noopener"); };
    var go = function (id) {
      var el = id === "top" ? document.body : document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    };
    var c = profile.contact;

    var commands = {
      help: { d: "list commands", run: function () {
        Object.keys(commands).forEach(function (k) {
          if (!commands[k].hidden) print([["t-ok", (k + "            ").slice(0, 12)], ["t-dim", commands[k].d]]);
        });
        print(["t-dim", "tab completes · ↑↓ history · ctrl+l clears"]);
      } },
      whoami: { d: "who is this?", run: function () {
        print([["t-str", profile.name], " — " + profile.role + " · " + profile.location]);
        print(["t-dim", profile.roles.join(" · ")]);
      } },
      about: { d: "the short story", run: function () {
        profile.about.forEach(function (a, i) { if (i) blank(); print(strip(a)); });
      } },
      experience: { d: "career, newest first", run: function () {
        profile.experience.forEach(function (j) {
          print([["t-num", j.period], "  ", ["t-str", j.title], " @ " + j.company]);
          print(["t-dim", "  " + j.summary]);
        });
        print(["t-dim", "→ cd journey for the full timeline"]);
      } },
      projects: { d: "selected work", run: function () {
        profile.projects.forEach(function (p, i) {
          print([["t-num", String(i + 1).padStart(2, " ")], "  ", ["t-str", p.name], ["t-dim", "  " + p.org]]);
        });
        print(["t-dim", "→ try: project 1"]);
      } },
      project: { d: "", hidden: true, run: function (a) {
        var p = profile.projects[parseInt(a[0], 10) - 1];
        if (!p) return print(["t-err", "usage: project <1-" + profile.projects.length + ">"]);
        print([["t-str", p.name], ["t-dim", " · " + p.org + " · "], ["t-ok", p.metric]]);
        print(p.description);
        print(["t-dim", p.tags.join(" · ")]);
      } },
      skills: { d: "the toolbox", run: function () {
        profile.skills.forEach(function (g) { print([["t-key", g.group + ": "], g.items.join(", ")]); });
      } },
      contact: { d: "ways to reach me", run: function () {
        print([["t-key", "email     "], { href: "mailto:" + c.email, text: c.email }]);
        print([["t-key", "linkedin  "], { href: c.linkedin, text: "kashish-raheja" }]);
        print([["t-key", "github    "], { href: c.github, text: "kashishraheja1809" }]);
        print([["t-key", "resume    "], { href: c.resume, text: "Kashish_Raheja_Resume.pdf" }]);
      } },
      resume: { d: "open my résumé", run: function () { print("Opening résumé…"); open(c.resume); } },
      linkedin: { d: "open LinkedIn", run: function () { print("Opening LinkedIn…"); open(c.linkedin); } },
      github: { d: "open GitHub", hidden: true, run: function () { print("Opening GitHub…"); open(c.github); } },
      email: { d: "write to me", hidden: true, run: function () { print("Opening your mail app…"); location.href = "mailto:" + c.email; } },
      ls: { d: "list sections", run: function () {
        print([["t-key", "about/  journey/  work/  skills/  contact/"], "  resume.pdf"]);
      } },
      cd: { d: "jump to a section (cd work)", run: function (a) {
        var id = tSections[(a[0] || "~").replace(/\/$/, "")];
        if (!id) return print(["t-err", "cd: no such section: " + a[0]]);
        print(["t-dim", "→ /" + (a[0] || "~")]);
        go(id);
      } },
      theme: { d: "switch light/dark", run: function (a) {
        var want = a[0] === "light" || a[0] === "dark" ? a[0] : null;
        var now = root.dataset.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
        if (!want || want !== now) $(".theme-toggle").click();
        print(["t-dim", "theme: " + (want || (now === "dark" ? "light" : "dark"))]);
      } },
      clear: { d: "clear the screen", run: function () { tOut.textContent = ""; $(".terminal__intro").style.display = "none"; } },
      history: { d: "", hidden: true, run: function () { hist.forEach(function (h, i) { print(["t-dim", (i + 1) + "  " + h]); }); } },
      echo: { d: "", hidden: true, run: function (a) { print(a.join(" ")); } },
      date: { d: "", hidden: true, run: function () { print(new Date().toString()); } },
      uptime: { d: "", hidden: true, run: function () { print("~10 years · still shipping · 0 unplanned retirements"); } },
      sudo: { d: "", hidden: true, run: function (a) {
        if (a.join(" ").toLowerCase() === "hire kashish") {
          print(["t-dim", "[sudo] password for recruiter: ********"]);
          print(["t-ok", "✓ Access granted. Excellent decision."]);
          print([["t-dim", "Next step → "], { href: c.linkedin, text: "connect on LinkedIn" }, ["t-dim", " or "], { href: "mailto:" + c.email, text: "email me" }]);
        } else {
          print(["t-err", "recruiter is not in the sudoers file. This incident will be reported."]);
          print(["t-dim", "hint: sudo hire kashish"]);
        }
      } },
      rm: { d: "", hidden: true, run: function () { print(["t-err", "rm: permission denied — production is protected."]); print(["t-dim", "(this is what a good on-call process looks like)"]); } },
      kubectl: { d: "", hidden: true, run: function () {
        print(["t-dim", "NAME                READY   STATUS    RESTARTS"]);
        ["leadership", "architecture", "ai-automation", "reliability"].forEach(function (n) {
          print([(n + "                    ").slice(0, 20), "1/1     ", ["t-ok", "Running"], "   0"]);
        });
      } },
      coffee: { d: "", hidden: true, run: function () { print("☕ brewing… builds run faster with coffee."); } },
      exit: { d: "", hidden: true, run: function () { print("logout? but we were just getting started. try "); print(["t-ok", "contact"]); } }
    };
    var alias = { exp: "experience", journey: "experience", work: "projects", cat: "project", open: "project", hire: "contact", man: "help", "?": "help", pwd: "whoami" };

    var run = function (raw) {
      var line = raw.trim();
      var echoLine = document.createElement("span");
      echoLine.className = "o-line";
      echoLine.innerHTML = '<span class="t-prompt">$</span> ';
      echoLine.appendChild(document.createTextNode(line));
      tOut.appendChild(echoLine);
      if (line) {
        hist.push(line); hIdx = hist.length;
        var parts = line.split(/\s+/), name = parts[0].toLowerCase(), args = parts.slice(1);
        name = alias[name] || name;
        if (commands[name]) commands[name].run(args);
        else print([["t-err", "command not found: " + parts[0]], ["t-dim", " — try help"]]);
      }
      tBody.scrollTop = tBody.scrollHeight;
    };

    var complete = function () {
      var v = tInput.value, parts = v.split(/\s+/);
      var pool = parts.length > 1 && parts[0] === "cd" ? Object.keys(tSections) : Object.keys(commands).filter(function (k) { return !commands[k].hidden || k === "sudo"; });
      var word = parts[parts.length - 1].toLowerCase();
      var hits = pool.filter(function (k) { return k.indexOf(word) === 0; });
      if (hits.length === 1) { parts[parts.length - 1] = hits[0]; tInput.value = parts.join(" ") + " "; }
      else if (hits.length > 1) { run(v); tOut.lastChild.remove(); hist.pop(); print(["t-dim", hits.join("  ")]); tBody.scrollTop = tBody.scrollHeight; }
    };

    tInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); run(tInput.value); tInput.value = ""; }
      else if (e.key === "Tab") { e.preventDefault(); complete(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (hIdx > 0) tInput.value = hist[--hIdx]; }
      else if (e.key === "ArrowDown") { e.preventDefault(); hIdx = Math.min(hist.length, hIdx + 1); tInput.value = hist[hIdx] || ""; }
      else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); commands.clear.run([]); }
    });
    $$(".t-chip").forEach(function (b) {
      b.addEventListener("click", function () { run(b.dataset.cmd); });
    });
    // Clicking anywhere in the terminal (but not on a link) focuses the prompt.
    tBody.addEventListener("click", function (e) {
      if (!e.target.closest("a") && !window.getSelection().toString()) tInput.focus({ preventScroll: true });
    });
    term.addEventListener("focusin", function () { term.classList.add("is-active"); term.style.transform = ""; });
    term.addEventListener("focusout", function () { term.classList.remove("is-active"); });
    // "/" from anywhere on the page jumps into the terminal.
    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) {
        e.preventDefault(); tInput.focus();
      }
    });
  }

  /* ---------------------------------------------------------------
     Command palette (⌘K / Ctrl+K): fuzzy search over the whole site
     --------------------------------------------------------------- */
  var cmdk = $(".cmdk"), cInput = $(".cmdk__input"), cList = $(".cmdk__list");
  var toastEl = $(".toast"), toastTimer;
  var toast = function (msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2200);
  };
  if (cmdk && cInput && cList && profile) {
    var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    if (!isMac) $$("[data-mod]").forEach(function (el) { el.textContent = "Ctrl "; });

    var ICONS = {
      hash: '<path d="M5 9h14M5 15h14M10 4l-2 16M16 4l-2 16"/>',
      out: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
      copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
      file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
      theme: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/>',
      term: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>',
      box: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
      job: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
      chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
      phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1"/>'
    };
    var svg = function (k) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[k] + "</svg>";
    };
    var open = function (url) { window.open(url, "_blank", "noopener"); };
    var flash = function (el) {
      el.classList.remove("is-flash"); void el.offsetWidth; el.classList.add("is-flash");
      setTimeout(function () { el.classList.remove("is-flash"); }, 2000);
    };
    var go = function (id, opts) {
      var el = document.getElementById(id);
      if (!el) return;
      opts = opts || {};
      if (opts.expand) { var d = $("details", el); if (d) d.open = true; }
      el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: opts.center ? "center" : "start" });
      if (opts.center) flash(opts.flash || el);
    };
    var c = profile.contact || {};
    var items = [];
    var add = function (group, icon, title, sub, kw, run) {
      items.push({ group: group, icon: icon, title: title, sub: sub || "", kw: kw || "", run: run });
    };

    [["about", "About", "who I am, numbers, pillars"], ["experience", "Journey", "experience timeline, career"],
     ["projects", "Work", "selected projects, portfolio"], ["skills", "Skills", "toolbox, tech stack, awards"],
     ["contact", "Contact", "email, linkedin, get in touch"]].forEach(function (s) {
      add("Go to", "hash", s[1], "", s[2], function () { go(s[0]); });
    });

    add("Actions", "copy", "Copy email address", c.email, "mail contact", function () {
      var done = function () { toast("Email copied — " + c.email); };
      var legacy = function () {
        var ta = document.createElement("textarea");
        ta.value = c.email; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0";
        document.body.appendChild(ta); ta.select();
        var ok = false; try { ok = document.execCommand("copy"); } catch (err) {}
        ta.remove();
        if (ok) done(); else location.href = "mailto:" + c.email;
      };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(c.email).then(done, legacy);
      else legacy();
    });
    add("Actions", "file", "Open résumé", "PDF", "resume cv download", function () { open(c.resume); });
    add("Actions", "out", "Connect on LinkedIn", "linkedin.com/in/kashish-raheja", "social profile hire", function () { open(c.linkedin); });
    add("Actions", "out", "View GitHub", c.github && c.github.replace(/^https?:\/\//, ""), "code repos", function () { open(c.github); });
    if (c.phone_link) add("Actions", "phone", "Call", c.phone, "phone mobile", function () { location.href = c.phone_link; });
    add("Actions", "theme", "Toggle light / dark theme", "", "theme dark light mode appearance", function () {
      var t = $(".theme-toggle"); if (!t) return;
      var r = t.getBoundingClientRect();
      t.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
    });
    if (tInput) add("Actions", "term", "Open the terminal", "type help", "shell console cli command", function () {
      go("top");
      setTimeout(function () { tInput.focus({ preventScroll: true }); }, reduceMotion ? 0 : 450);
    });

    (profile.projects || []).forEach(function (p, i) {
      add("Projects", "box", p.name, p.org + " · " + p.metric, (p.tags || []).join(" ") + " " + p.description, function () {
        go("project-" + i, { center: true });
      });
    });
    (profile.experience || []).forEach(function (j, i) {
      add("Experience", "job", j.title + " — " + j.company, j.period, (j.stack || []).join(" ") + " " + j.summary + " " + (j.highlights || []).join(" "), function () {
        go("job-" + i, { center: true, expand: true, flash: $("#job-" + i + " .job__card") });
      });
    });
    (profile.skills || []).forEach(function (g) {
      (g.items || []).forEach(function (name) {
        var low = name.toLowerCase(), at = [];
        (profile.experience || []).forEach(function (j) {
          if ((j.stack || []).some(function (s) { return s.toLowerCase() === low; }) && at.indexOf(j.company) < 0) at.push(j.company);
        });
        var nProj = (profile.projects || []).filter(function (p) {
          return (p.tags || []).some(function (t) { return t.toLowerCase() === low; });
        }).length;
        var sub = [g.group];
        if (at.length) sub.push("used at " + at.join(", "));
        if (nProj) sub.push(nProj + " project" + (nProj > 1 ? "s" : ""));
        add("Skills", "chip", name, sub.join(" · "), "", function () {
          var chip = $('.chip[data-skill="' + name.replace(/"/g, '\\"') + '"]');
          if (!chip) return go("skills");
          chip.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
          flash(chip);
        });
      });
    });

    var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
    var html = function (s) { return String(s).replace(/[&<>"]/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]; }); };
    var fold = function (s) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); };
    items.forEach(function (it) { it.t = fold(it.title); it.hay = fold(it.title + " " + it.sub + " " + it.kw); });
    var scoreTok = function (it, q) {
      var t = it.t, hay = it.hay;
      if (t.indexOf(q) === 0) return 100;
      var wb = new RegExp("(^|[^a-z0-9])" + esc(q));
      if (wb.test(t)) return 80;
      if (t.indexOf(q) > -1) return 60;
      if (wb.test(hay)) return 40;
      if (q.length > 2 && hay.indexOf(q) > -1) return 25;
      for (var i = 0, k = 0; i < t.length && k < q.length; i++) if (t[i] === q[k]) k++;
      return k === q.length && q.length > 2 ? 10 : 0;
    };
    var results = [], active = 0, lastFocus = null;

    var mark = function (title, q) {
      if (!q) return html(title);
      var f = fold(title);
      if (f.length !== title.length) return html(title);
      var on = [];
      q.split(/\s+/).filter(Boolean).forEach(function (tok) {
        var at = f.indexOf(tok);
        for (var i = at; at > -1 && i < at + tok.length; i++) on[i] = true;
      });
      var out = "";
      for (var i = 0; i < title.length; i++) {
        if (on[i] && !on[i - 1]) out += "<mark>";
        out += html(title[i]);
        if (on[i] && !on[i + 1]) out += "</mark>";
      }
      return out;
    };

    var render = function () {
      var q = fold(cInput.value.trim());
      if (!q) {
        var first = ["Actions", "Go to", "Projects"];
        results = items.filter(function (it) { return first.indexOf(it.group) > -1; })
          .sort(function (a, b) { return first.indexOf(a.group) - first.indexOf(b.group); });
      } else {
        var toks = q.split(/\s+/);
        var ALIAS = { payment: "pay", payments: "pay", fintech: "money", banking: "money", cv: "resume", hire: "linkedin",
          ml: "ai", genai: "ai", llms: "llm", k8s: "kubernetes", golang: "go", js: "javascript", ts: "typescript" };
        var tryTok = function (it, tok) {
          var v = scoreTok(it, tok);
          if (!v && ALIAS[tok]) v = scoreTok(it, ALIAS[tok]) * 0.9;
          if (!v && tok.length > 4 && /s$/.test(tok)) v = scoreTok(it, tok.slice(0, -1)) * 0.9;
          return v;
        };
        results = items.map(function (it, i) {
          var s = 0;
          for (var k = 0; k < toks.length; k++) { var v = tryTok(it, toks[k]); if (!v) return null; s += v; }
          return { it: it, s: s - i * 0.001 };
        }).filter(Boolean).sort(function (a, b) { return b.s - a.s; }).map(function (r) { return r.it; });
        // keep groups together, ordered by their best hit
        var order = [];
        results.forEach(function (it) { if (order.indexOf(it.group) < 0) order.push(it.group); });
        results.sort(function (a, b) { return order.indexOf(a.group) - order.indexOf(b.group); });
      }
      var out = "", prev = null;
      results.forEach(function (it, i) {
        if (it.group !== prev) { out += '<div class="cmdk__group" role="presentation">' + it.group + "</div>"; prev = it.group; }
        out += '<div class="cmdk__item" role="option" id="cmdk-opt-' + i + '" data-i="' + i + '" aria-selected="false" style="--i:' + Math.min(i, 12) + '">' +
          '<span class="cmdk__icon">' + svg(it.icon) + "</span>" +
          '<span class="cmdk__text"><span class="cmdk__title">' + mark(it.title, q) + "</span>" +
          (it.sub ? '<span class="cmdk__sub">' + html(it.sub) + "</span>" : "") + "</span>" +
          '<span class="cmdk__enter" aria-hidden="true">↵</span></div>';
      });
      if (!results.length) {
        out = '<div class="cmdk__empty">No matches for “' + html(cInput.value.trim()) + '”.<br><span>Try <b>kafka</b>, <b>payments</b>, <b>AI</b> or <b>résumé</b>.</span></div>';
      }
      cList.innerHTML = '<span class="cmdk__hl" aria-hidden="true"></span>' + out;
      $(".cmdk__count", cmdk).textContent = q ? results.length + " result" + (results.length === 1 ? "" : "s") : "";
      setActive(0, true);
    };

    var setActive = function (i, instant) {
      var opts = $$(".cmdk__item", cList), hl = $(".cmdk__hl", cList);
      if (!opts.length) { cInput.removeAttribute("aria-activedescendant"); if (hl) hl.style.opacity = 0; return; }
      active = (i + opts.length) % opts.length;
      opts.forEach(function (o, k) { o.setAttribute("aria-selected", k === active ? "true" : "false"); });
      var el = opts[active];
      cInput.setAttribute("aria-activedescendant", el.id);
      hl.classList.toggle("is-instant", !!instant);
      hl.style.opacity = 1;
      hl.style.height = el.offsetHeight + "px";
      hl.style.transform = "translateY(" + el.offsetTop + "px)";
      var top = el.offsetTop, bot = top + el.offsetHeight;
      if (top < cList.scrollTop + 28) cList.scrollTop = Math.max(0, top - 28);
      else if (bot > cList.scrollTop + cList.clientHeight) cList.scrollTop = bot - cList.clientHeight + 8;
    };

    var isOpen = function () { return !cmdk.hidden; };
    var openPalette = function () {
      if (isOpen()) return;
      lastFocus = document.activeElement;
      cmdk.hidden = false;
      root.classList.add("cmdk-open");
      cInput.value = "";
      render();
      cInput.focus({ preventScroll: true });
      requestAnimationFrame(function () { cmdk.classList.add("is-open"); });
    };
    var closePalette = function (keepFocus) {
      if (!isOpen()) return;
      cmdk.classList.remove("is-open");
      root.classList.remove("cmdk-open");
      cmdk.hidden = true;
      if (!keepFocus && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    };
    var runActive = function (i) {
      var it = results[i == null ? active : i];
      if (!it) return;
      closePalette(true);
      if (lastFocus && lastFocus.blur && lastFocus !== document.body) lastFocus.blur();
      it.run();
    };

    cInput.addEventListener("input", render);
    cInput.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || (e.key === "n" && e.ctrlKey)) { e.preventDefault(); setActive(active + 1); }
      else if (e.key === "ArrowUp" || (e.key === "p" && e.ctrlKey)) { e.preventDefault(); setActive(active - 1); }
      else if (e.key === "Enter") { e.preventDefault(); runActive(); }
      else if (e.key === "Tab") { e.preventDefault(); setActive(active + (e.shiftKey ? -1 : 1)); }
    });
    cList.addEventListener("pointermove", function (e) {
      var o = e.target.closest(".cmdk__item");
      if (o && +o.dataset.i !== active) setActive(+o.dataset.i);
    });
    cList.addEventListener("click", function (e) {
      var o = e.target.closest(".cmdk__item");
      if (o) runActive(+o.dataset.i);
    });
    cmdk.addEventListener("click", function (e) { if (e.target.closest("[data-close]")) closePalette(); });
    document.addEventListener("keydown", function (e) {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        isOpen() ? closePalette() : openPalette();
      } else if (e.key === "Escape" && isOpen()) {
        e.preventDefault(); closePalette();
      }
    });
    $$(".cmdk-trigger").forEach(function (b) { b.addEventListener("click", openPalette); });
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
        if (avatar.classList.contains("is-active")) return; // hold still while typing
        var r = hero.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        avatar.style.transform = "rotateX(" + (-py * 12).toFixed(2) + "deg) rotateY(" + (px * 16).toFixed(2) + "deg)";
      });
      hero.addEventListener("pointerleave", function () { avatar.style.transform = ""; });
    }
  }
})();
