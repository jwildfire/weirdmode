/*! weirdmode 0.3.0 | https://github.com/jwildfire/weirdmode */
/* Weird mode for any web page: a Normal | Weird switch, and in Weird a set of animated
 * backgrounds (forty in all, thirty in the cycle). One file, no dependencies, no build step.
 *
 *   <script src="weirdmode.js"></script>
 *
 * Options, all optional, as attributes on that script tag:
 *   data-switch="on|off|weird-only"    the floating switch (default on)
 *   data-switch-position="bottom-right|bottom-left|top-right|top-left"
 *   data-layer="behind|over"           where the backgrounds go (default behind)
 *   data-start="weird"                 first visit starts in Weird
 *   data-pause="<css selector>"        hold the animation while this selector matches
 *   data-remember="off"                do not save the choice
 *   data-interval="<seconds>"          change background every N seconds (default 30 to 45)
 *
 * API: window.weirdmode.get() set("normal"|"weird") toggle() next() prev() shuffle() show(id)
 *      hold(true|false) preview(canvas, id) current()
 *      thumbnails([{canvas, id}, ...], {fps, maxSize, fit, budget, ondraw, onfail})
 *        -> { add(items), remove(canvas), stop(), fps, state, frames }: live tiles. Only tiles on
 *        screen draw, about 12 fps each, a few per frame, through the one shared WebGL context;
 *        nothing runs when the tab is hidden; stills under reduced motion or on slow devices.
 *      .backgrounds (ids) .picks (ids that cycle) .names .holding .version .state .frames
 *      next, prev, shuffle and show turn Weird on when it is off.
 * Events on document: "weirdmode:change" (detail.mode), "weirdmode:background" (detail.id, .name),
 *      "weirdmode:hold" (detail.holding).
 * Attribute: <html data-weirdmode="normal|weird">.
 * Page buttons: [data-weirdmode-set="normal|weird"] [data-weirdmode-toggle] [data-weirdmode-next]
 *               [data-weirdmode-prev] [data-weirdmode-shuffle]; checkbox [data-weirdmode-hold].
 * Saved: localStorage "weirdmode.mode", "weirdmode.bg" and "weirdmode.hold".
 * URL: ?weirdmode=weird|normal, ?weirdmode-bg=<id>, ?weirdmode-interval=<seconds>.
 *
 * Comfort rules every background follows: colors change smoothly, no pixel swings between
 * bright and dark faster than about twice a second, and nothing flashes. Under
 * prefers-reduced-motion a still frame is shown. Animation pauses while the tab is hidden,
 * renders at reduced resolution, and phones are capped at 30 fps. Without WebGL only the
 * canvas 2D backgrounds are used.
 */
(function (win, doc) {
  "use strict";
  if (win.weirdmode && win.weirdmode.version) return;

  var TAU = Math.PI * 2;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(list) { return list[(Math.random() * list.length) | 0]; }
  // Fade by `a` per 60 fps frame, whatever the real frame rate.
  function perFrame(a, dt) { return 1 - Math.pow(1 - a, dt * 60); }

  // ---------------------------------------------------------------------------------------
  // Shared WebGL: one offscreen canvas renders every shader background, then each result is
  // copied to its 2D target. One context for the whole page, however many tiles.
  // ---------------------------------------------------------------------------------------
  var GL = null; // null: not tried yet; false: unavailable
  var thumbsAlive = 0; // live thumbnails() controllers, which keep the context
  var VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  var HEAD = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH",
    "precision highp float;",
    "#else",
    "precision mediump float;",
    "#endif",
    "uniform vec2 R;uniform float T;",
    "#define TAU 6.2831853",
    "vec2 U(){return (gl_FragCoord.xy-.5*R)/min(R.x,R.y);}",
    "mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}",
    "vec3 hsv(float h,float s,float v){vec3 k=clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);k=k*k*(3.-2.*k);return v*mix(vec3(1.),k,s);}",
    "vec3 rainbow(float t){return .5+.5*cos(TAU*(t+vec3(0.,.33,.67)));}",
    "float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
    "float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);",
    " return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}",
    "float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){v+=a*noise(p);p=m*p;a*=.5;}return v;}",
    ""
  ].join("\n");

  function sharedGL() {
    if (GL !== null) return GL || null;
    GL = false;
    try {
      var c = doc.createElement("canvas");
      c.width = 4; c.height = 4;
      var o = { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: "low-power", failIfMajorPerformanceCaveat: false };
      var gl = c.getContext("webgl", o) || c.getContext("experimental-webgl", o);
      if (!gl) return null;
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var G0 = { canvas: c, gl: gl, programs: {}, lost: false };
      // A lost context is dropped at once; the next draw asks for a fresh one.
      c.addEventListener("webglcontextlost", function (e) { e.preventDefault(); G0.lost = true; if (GL === G0) GL = null; }, false);
      GL = G0;
    } catch (e) { GL = false; }
    return GL || null;
  }

  // Nothing drawing any more: hand the GPU context back to the browser. The next draw makes a
  // new one. Kept while Weird runs or any thumbnails are alive.
  function releaseGL() {
    if (!GL || eng || thumbsAlive > 0) return;
    try {
      var ext = GL.gl.getExtension("WEBGL_lose_context");
      if (ext) ext.loseContext();
    } catch (e) {}
    GL.canvas.width = GL.canvas.height = 1;
    GL = null;
  }

  function program(G, def) {
    if (def.id in G.programs) return G.programs[def.id];
    var gl = G.gl, prog = null;
    function shader(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    }
    var vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, HEAD + def.frag);
    if (vs && fs) {
      var p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, fs);
      gl.bindAttribLocation(p, 0, "p");
      gl.linkProgram(p);
      if (gl.getProgramParameter(p, gl.LINK_STATUS)) {
        prog = { p: p, R: gl.getUniformLocation(p, "R"), T: gl.getUniformLocation(p, "T") };
      }
    }
    G.programs[def.id] = prog;
    return prog;
  }

  // ---------------------------------------------------------------------------------------
  // Canvas 2D backgrounds
  // ---------------------------------------------------------------------------------------
  var KATAKANA = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789:=*+<>".split("");

  // Code rain. The screen fades a little every frame and each column's head writes one new
  // glyph per row it passes, so the trails are just old glyphs fading out.
  function rain(o) {
    return function () {
      var ctx, w, h, fs, cols, drops, acc = 0;
      function drop(first) {
        return { y: first ? rnd(-h / fs, h / fs) : rnd(-10, -1), last: null, v: rnd(o.speed[0], o.speed[1]), g: "" };
      }
      return {
        init: function (c, W, H) {
          ctx = c; w = W; h = H;
          fs = Math.max(o.min || 11, Math.round(Math.min(w, h) / o.rows));
          cols = Math.ceil(w / fs);
          drops = [];
          for (var i = 0; i < cols; i++) drops.push(drop(true));
          ctx.fillStyle = o.bg;
          ctx.fillRect(0, 0, w, h);
        },
        frame: function (t, dt) {
          // Fade in steps of at least 6%, so 8-bit rounding can't leave ghosts behind.
          acc += perFrame(o.fade, dt);
          if (acc >= 0.06) { ctx.globalAlpha = acc; ctx.fillStyle = o.bg; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; acc = 0; }
          ctx.font = (o.weight || "700") + " " + fs + "px " + (o.font || "ui-monospace, Menlo, Consolas, monospace");
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          for (var i = 0; i < cols; i++) {
            var d = drops[i], x = i * fs + fs / 2;
            d.y += d.v * dt;
            var row = Math.floor(d.y);
            if (d.last === null) d.last = row - 1;
            while (d.last < row) {
              if (d.g) { ctx.fillStyle = o.body(i, cols, t); ctx.fillText(d.g, x, d.last * fs); }
              d.last++;
              d.g = pick(o.glyphs);
              ctx.fillStyle = o.head(i, cols, t);
              ctx.fillText(d.g, x, d.last * fs);
            }
            if (d.last * fs > h + rnd(0, h * 0.5)) drops[i] = drop(false);
          }
        },
        dispose: function () {}
      };
    };
  }

  function warp() {
    var ctx, w, h, stars, acc = 0;
    function star(z) { return { x: rnd(-1.6, 1.6), y: rnd(-1.6, 1.6), z: z, pz: z, hue: rnd(0, 360) }; }
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        stars = [];
        var n = Math.round(Math.min(500, Math.max(160, w * h / 900)));
        for (var i = 0; i < n; i++) stars.push(star(rnd(0.05, 1)));
        ctx.fillStyle = "#07031a";
        ctx.fillRect(0, 0, w, h);
      },
      frame: function (t, dt) {
        acc += perFrame(0.22, dt);
        if (acc >= 0.06) { ctx.globalAlpha = acc; ctx.fillStyle = "#07031a"; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; acc = 0; }
        var f = Math.min(w, h) * 0.55, cx = w / 2 + Math.sin(t * 0.13) * w * 0.08, cy = h / 2 + Math.cos(t * 0.11) * h * 0.08;
        var speed = 0.3 + 0.08 * Math.sin(t * 0.21);
        ctx.lineCap = "round";
        for (var i = 0; i < stars.length; i++) {
          var s = stars[i];
          s.pz = s.z;
          s.z -= speed * dt;
          if (s.z <= 0.03) { stars[i] = star(1); continue; }
          var x = cx + s.x / s.z * f, y = cy + s.y / s.z * f;
          if (x < -20 || x > w + 20 || y < -20 || y > h + 20) { stars[i] = star(1); continue; }
          var px = cx + s.x / s.pz * f, py = cy + s.y / s.pz * f, k = 1 - s.z;
          ctx.strokeStyle = "hsl(" + ((s.hue + t * 25) % 360).toFixed(0) + ",100%," + (45 + 30 * k).toFixed(0) + "%)";
          ctx.lineWidth = 0.6 + k * k * 3.2;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
        }
      },
      dispose: function () {}
    };
  }

  function bubbles() {
    var ctx, w, h, list, bg;
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#1b0938"); bg.addColorStop(1, "#3a0a4a");
        list = [];
        var n = Math.round(Math.min(46, Math.max(22, w * h / 9000)));
        for (var i = 0; i < n; i++) {
          var r = rnd(0.04, 0.16) * Math.min(w, h);
          list.push({ x: rnd(0, w), y: rnd(-r, h + r), r: r, v: rnd(0.04, 0.12) * h, ph: rnd(0, TAU), hue: rnd(0, 360) });
        }
      },
      frame: function (t, dt) {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "lighter";
        for (var i = 0; i < list.length; i++) {
          var b = list[i];
          b.y -= b.v * dt;
          b.x += Math.sin(t * 0.5 + b.ph) * b.r * 0.25 * dt;
          if (b.y < -b.r) { b.y = h + b.r; b.x = rnd(0, w); }
          var hue = (b.hue + t * 18) % 360;
          var g = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.1, b.x, b.y, b.r);
          g.addColorStop(0, "hsla(" + hue.toFixed(0) + ",100%,75%,0.55)");
          g.addColorStop(0.7, "hsla(" + ((hue + 40) % 360).toFixed(0) + ",100%,55%,0.28)");
          g.addColorStop(1, "hsla(" + ((hue + 60) % 360).toFixed(0) + ",100%,50%,0)");
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
      },
      dispose: function () {}
    };
  }

  function spirograph() {
    var ctx, w, h, pens, acc = 0;
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        var s = Math.min(w, h) * 0.4;
        pens = [
          { R: 1, r: 0.37, d: 0.62, th: 0, v: 3.2, hue: 0, cx: 0.5, cy: 0.5, s: s },
          { R: 1, r: 0.23, d: 0.8, th: 1, v: 2.6, hue: 120, cx: 0.5, cy: 0.5, s: s * 0.82 },
          { R: 1, r: 0.61, d: 0.45, th: 2, v: 2.2, hue: 240, cx: 0.5, cy: 0.5, s: s * 1.1 }
        ];
        if (w > h * 1.3) { pens[0].cx = 0.28; pens[2].cx = 0.72; pens[1].s = s * 0.7; }
        pens.forEach(function (p) { p.last = null; });
        ctx.fillStyle = "#0c0420"; ctx.fillRect(0, 0, w, h);
      },
      frame: function (t, dt) {
        acc += perFrame(0.012, dt);
        if (acc >= 0.06) { ctx.globalAlpha = acc; ctx.fillStyle = "#0c0420"; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; acc = 0; }
        ctx.globalCompositeOperation = "lighter";
        ctx.lineWidth = Math.max(1.2, Math.min(w, h) / 260);
        ctx.lineCap = "round";
        for (var i = 0; i < pens.length; i++) {
          var p = pens[i], steps = Math.max(1, Math.ceil(p.v * dt / 0.03));
          var d = p.d * (0.8 + 0.3 * Math.sin(t * 0.05 + i * 2)), a = t * 0.04 * (i % 2 ? -1 : 1);
          ctx.strokeStyle = "hsl(" + ((p.hue + t * 20) % 360).toFixed(0) + ",100%,60%)";
          ctx.beginPath();
          for (var k = 0; k < steps; k++) {
            p.th += p.v * dt / steps;
            var q = p.R - p.r;
            var x = q * Math.cos(p.th) + d * Math.cos(q / p.r * p.th);
            var y = q * Math.sin(p.th) - d * Math.sin(q / p.r * p.th);
            var X = w * p.cx + (x * Math.cos(a) - y * Math.sin(a)) * p.s;
            var Y = h * p.cy + (x * Math.sin(a) + y * Math.cos(a)) * p.s;
            if (p.last) { ctx.moveTo(p.last[0], p.last[1]); ctx.lineTo(X, Y); }
            p.last = [X, Y];
          }
          ctx.stroke();
        }
        ctx.globalCompositeOperation = "source-over";
      },
      dispose: function () {}
    };
  }

  function ribbons() {
    var ctx, w, h, bg;
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, "#14062e"); bg.addColorStop(1, "#2a0838");
      },
      frame: function (t) {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "lighter";
        var n = 7, step = Math.max(6, w / 90);
        for (var i = 0; i < n; i++) {
          var base = h * (0.1 + i * 0.13), A = h * 0.09, B = h * 0.05, th = h * 0.07;
          var top = [], bot = [];
          for (var x = -step; x <= w + step; x += step) {
            var y = base + A * Math.sin(x / w * 4.2 + t * 0.32 * (1 + i * 0.08) + i) + B * Math.sin(x / w * 9.5 - t * 0.45 + i * 2.1);
            var tk = th * (0.6 + 0.5 * Math.sin(x / w * 5 + t * 0.38 + i * 1.3));
            top.push(x, y - tk / 2); bot.push(x, y + tk / 2);
          }
          var g = ctx.createLinearGradient(0, 0, w, 0), hue = i * 48 + t * 14;
          for (var s = 0; s <= 4; s++) g.addColorStop(s / 4, "hsla(" + ((hue + s * 45) % 360).toFixed(0) + ",100%,58%,0.5)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(top[0], top[1]);
          for (var j = 2; j < top.length; j += 2) ctx.lineTo(top[j], top[j + 1]);
          for (j = bot.length - 2; j >= 0; j -= 2) ctx.lineTo(bot[j], bot[j + 1]);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
      },
      dispose: function () {}
    };
  }

  // ---------------------------------------------------------------------------------------
  // More canvas 2D helpers and backgrounds
  // ---------------------------------------------------------------------------------------
  // Smooth value noise, 0..1.
  function hash2(x, y) {
    var n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function noise2(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    var a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // HSL (hue in turns, s and l 0..1) into out[o..o+2] as 0..255.
  function hslInto(hu, s, l, out, o) {
    hu = (hu - Math.floor(hu)) * 12;
    var a = s * (l < 0.5 ? l : 1 - l), k;
    k = hu % 12; out[o] = 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    k = (hu + 8) % 12; out[o + 1] = 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    k = (hu + 4) % 12; out[o + 2] = 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  }
  function hsla(h, s, l, a) {
    return "hsla(" + (((h % 360) + 360) % 360).toFixed(0) + "," + s + "%," + l.toFixed(0) + "%," + a.toFixed(3) + ")";
  }
  // A small low-resolution grid drawn with ImageData and scaled up onto the buffer.
  function grid(ctx, gw, gh) {
    var c = doc.createElement("canvas");
    c.width = gw; c.height = gh;
    var g = c.getContext("2d");
    return { canvas: c, ctx: g, img: g.createImageData(gw, gh) };
  }

  // Gray-Scott reaction-diffusion on a coarse grid: spots that grow, split and wander.
  function reaction() {
    var ctx, w, h, gw, gh, U, V, U2, V2, G, lut = new Uint8ClampedArray(256 * 3), nextSeed = 0;
    function seed(n) {
      for (var s = 0; s < n; s++) {
        var cx = (Math.random() * gw) | 0, cy = (Math.random() * gh) | 0;
        for (var y = -2; y <= 2; y++) for (var x = -2; x <= 2; x++) {
          var i = ((cy + y + gh) % gh) * gw + ((cx + x + gw) % gw);
          U[i] = 0.5; V[i] = 0.25 + Math.random() * 0.05;
        }
      }
    }
    function step(F, K) {
      for (var y = 0; y < gh; y++) {
        var up = ((y - 1 + gh) % gh) * gw, row = y * gw, dn = ((y + 1) % gh) * gw;
        for (var x = 0; x < gw; x++) {
          var l = x ? x - 1 : gw - 1, r = x < gw - 1 ? x + 1 : 0, i = row + x, u = U[i], v = V[i];
          var uvv = u * v * v;
          U2[i] = u + 0.2 * (U[row + l] + U[row + r] + U[up + x] + U[dn + x] - 4 * u) - uvv + F * (1 - u);
          V2[i] = v + 0.1 * (V[row + l] + V[row + r] + V[up + x] + V[dn + x] - 4 * v) + uvv - (F + K) * v;
        }
      }
      var s = U; U = U2; U2 = s; s = V; V = V2; V2 = s;
    }
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        var cell = Math.max(2, Math.round(Math.min(w, h) / 70));
        gw = Math.ceil(w / cell); gh = Math.ceil(h / cell);
        U = new Float32Array(gw * gh).fill(1); V = new Float32Array(gw * gh);
        U2 = new Float32Array(gw * gh); V2 = new Float32Array(gw * gh);
        G = grid(ctx, gw, gh);
        seed(Math.max(6, Math.round(gw * gh / 120)));
        for (var i = 0; i < 700; i++) step(0.037, 0.064);
      },
      frame: function (t, dt) {
        var F = 0.037 + 0.006 * Math.sin(t * 0.04), K = 0.0625 + 0.0015 * Math.sin(t * 0.04 + 1);
        var n = Math.min(10, Math.max(1, Math.round(dt * 60 * 3)));
        for (var i = 0; i < n; i++) step(F, K);
        if (t > nextSeed) { seed(1); nextSeed = t + 3; }
        for (i = 0; i < 256; i++) { var f = i / 255; hslInto(0.7 + f * 0.55 + t * 0.008, 0.9, 0.07 + 0.55 * f, lut, i * 3); }
        var d = G.img.data;
        for (i = 0; i < gw * gh; i++) {
          var k = Math.min(255, Math.max(0, V[i] * 700)) | 0, o = i * 4;
          d[o] = lut[k * 3]; d[o + 1] = lut[k * 3 + 1]; d[o + 2] = lut[k * 3 + 2]; d[o + 3] = 255;
        }
        G.ctx.putImageData(G.img, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(G.canvas, 0, 0, w, h);
      },
      dispose: function () {}
    };
  }

  // Neon wireframe ridges rolling towards you, each one a new colour.
  function ridges() {
    var ctx, w, h, sky, seed = rnd(0, 500), N = 40;
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#04020c"); sky.addColorStop(0.3, "#22093d"); sky.addColorStop(1, "#05020e");
      },
      frame: function (t) {
        ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
        var hz = h * 0.36, F = h * 0.32, fx = w * 0.5, pos = t * 1.1, step = Math.max(4, w / 110);
        var glow = ctx.createLinearGradient(0, hz - h * 0.25, 0, hz + h * 0.05);
        glow.addColorStop(0, "rgba(255,80,200,0)"); glow.addColorStop(1, "rgba(255,80,200,0.35)");
        ctx.fillStyle = glow; ctx.fillRect(0, hz - h * 0.25, w, h * 0.3);
        ctx.lineJoin = "round";
        for (var r = Math.floor(pos) + N; r > pos; r--) {
          var z = r - pos, d = 0.4 + z * 0.4;
          var a = Math.min(1, (N - z) / 4, (z - 0.15) / 0.8);
          if (a <= 0) continue;
          var pts = [];
          for (var x = -step; x <= w + step; x += step) {
            var X = (x - w / 2) * d / fx, n = noise2(X * 1.1 + seed, r * 0.23);
            var Y = (0.1 + n * n * 2.4) * (0.3 + Math.min(1, Math.abs(X) * 0.5));
            pts.push(x, hz + F * (1 - Y) / d);
          }
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (var j = 0; j < pts.length; j += 2) ctx.lineTo(pts[j], pts[j + 1]);
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.globalAlpha = a;
          ctx.fillStyle = "#0a0418"; ctx.fill();
          ctx.beginPath();
          for (j = 0; j < pts.length; j += 2) ctx[j ? "lineTo" : "moveTo"](pts[j], pts[j + 1]);
          var hue = r * 11 + t * 10;
          ctx.strokeStyle = hsla(hue, 100, 60, 0.3); ctx.lineWidth = Math.max(3, h / 90) / Math.sqrt(d); ctx.stroke();
          ctx.strokeStyle = hsla(hue, 100, 68, 1); ctx.lineWidth = Math.max(1.2, h / 300) / Math.sqrt(d); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      },
      dispose: function () {}
    };
  }

  // A field of spinning cubes drifting towards you, flat shaded, with dark outlines.
  function cubes() {
    var ctx, w, h, list, bg;
    var VX = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
    var FACES = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5], [0, 1, 5, 4], [3, 2, 6, 7]];
    var L = [-0.35, -0.55, -0.76];
    function cube(z) {
      var a = rnd(0, TAU), rr = rnd(1.3, 3.4);
      return { x: Math.cos(a) * rr, y: Math.sin(a) * rr * 0.8, z: z, s: rnd(0.25, 0.45), ax: rnd(0, TAU), ay: rnd(0, TAU),
        vx: rnd(-0.7, 0.7), vy: rnd(-0.7, 0.7), hue: rnd(0, 360) };
    }
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
        bg.addColorStop(0, "#2a0f4a"); bg.addColorStop(1, "#090314");
        list = [];
        for (var i = 0; i < 26; i++) list.push(cube(rnd(1, 9)));
      },
      frame: function (t, dt) {
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        var f = Math.min(w, h) * 0.9, spin = t * 0.05, cs = Math.cos(spin), sn = Math.sin(spin);
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(1, Math.min(w, h) / 260);
        list.forEach(function (c) { c.z -= 0.35 * dt; c.ax += c.vx * dt; c.ay += c.vy * dt; if (c.z < 0.8) { var n = cube(9); for (var k in n) c[k] = n[k]; } });
        list.sort(function (a, b) { return b.z - a.z; });
        for (var i = 0; i < list.length; i++) {
          var c = list[i], alpha = Math.min(1, (9 - c.z) / 2, (c.z - 0.8) / 0.8);
          if (alpha <= 0) continue;
          var ca = Math.cos(c.ax), sa = Math.sin(c.ax), cb = Math.cos(c.ay), sb = Math.sin(c.ay);
          var cx = c.x * cs - c.y * sn, cy = c.x * sn + c.y * cs, P = [];
          for (var v = 0; v < 8; v++) {
            var x = VX[v][0] * c.s, y = VX[v][1] * c.s, z = VX[v][2] * c.s;
            var y1 = y * ca - z * sa, z1 = y * sa + z * ca;
            var x2 = x * cb + z1 * sb, z2 = -x * sb + z1 * cb;
            P.push([x2 + cx, y1 + cy, z2 + c.z]);
          }
          ctx.globalAlpha = alpha;
          for (var fi = 0; fi < 6; fi++) {
            var q = FACES[fi], A = P[q[0]], B = P[q[1]], D = P[q[3]];
            var ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = D[0] - A[0], wy = D[1] - A[1], wz = D[2] - A[2];
            var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
            var mx = (A[0] + P[q[2]][0]) / 2, my = (A[1] + P[q[2]][1]) / 2, mz = (A[2] + P[q[2]][2]) / 2;
            if (nx * (mx - cx) + ny * (my - cy) + nz * (mz - c.z) < 0) { nx = -nx; ny = -ny; nz = -nz; }
            if (nx * mx + ny * my + nz * mz >= 0) continue;
            var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
            var shade = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / nl);
            ctx.beginPath();
            for (var k = 0; k < 4; k++) { var p = P[q[k]]; ctx[k ? "lineTo" : "moveTo"](w / 2 + p[0] / p[2] * f, h / 2 + p[1] / p[2] * f); }
            ctx.closePath();
            ctx.fillStyle = hsla(c.hue + t * 12, 85, 28 + 38 * shade, 1);
            ctx.fill();
            ctx.strokeStyle = "#1d1a2f"; ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      },
      dispose: function () {}
    };
  }

  // Fireflies wandering through a slow rainbow fog.
  function fireflies() {
    var ctx, w, h, flies, sprites = [], seed = rnd(0, 500);
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        for (var s = 0; s < 12; s++) {
          var sp = doc.createElement("canvas"); sp.width = sp.height = 64;
          var g = sp.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
          gr.addColorStop(0, "hsla(" + (s * 30) + ",100%,92%,1)");
          gr.addColorStop(0.18, "hsla(" + (s * 30) + ",100%,70%,0.9)");
          gr.addColorStop(1, "hsla(" + (s * 30) + ",100%,55%,0)");
          g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
          sprites.push(sp);
        }
        flies = [];
        var n = Math.round(Math.min(90, Math.max(40, w * h / 3000)));
        for (var i = 0; i < n; i++) flies.push({ x: rnd(0, w), y: rnd(0, h), r: rnd(0.012, 0.026) * Math.min(w, h), ph: rnd(0, TAU), rate: rnd(0.7, 1.5), hue: (Math.random() * 12) | 0 });
      },
      frame: function (t, dt) {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#070414"; ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "lighter";
        var m = Math.max(w, h);
        for (var b = 0; b < 5; b++) {
          var bx = w * (0.5 + 0.45 * Math.sin(t * (0.05 + b * 0.013) + b * 2.1)), by = h * (0.5 + 0.45 * Math.cos(t * (0.04 + b * 0.011) + b * 1.3));
          var g = ctx.createRadialGradient(bx, by, 0, bx, by, m * 0.6);
          g.addColorStop(0, hsla(b * 72 + t * 8, 90, 50, 0.3)); g.addColorStop(1, hsla(b * 72 + t * 8, 90, 50, 0));
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        }
        var sc = 2.5 / Math.min(w, h), v = Math.min(w, h) * 0.035;
        for (var i = 0; i < flies.length; i++) {
          var f = flies[i], a = noise2(f.x * sc + seed, f.y * sc + t * 0.05) * TAU * 2;
          f.x += Math.cos(a) * v * dt; f.y += Math.sin(a) * v * dt;
          if (f.x < -20) f.x += w + 40; if (f.x > w + 20) f.x -= w + 40;
          if (f.y < -20) f.y += h + 40; if (f.y > h + 20) f.y -= h + 40;
          ctx.globalAlpha = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * f.rate + f.ph));
          var R = f.r * 4;
          ctx.drawImage(sprites[(f.hue + Math.floor(t / 12)) % 12], f.x - R, f.y - R, R * 2, R * 2);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      },
      dispose: function () {}
    };
  }

  // A blocky glitch picture with sorted colour streaks sliding down its columns.
  function pixelsort() {
    var ctx, w, h, gw, gh, G, cols, seed = rnd(0, 500), C = [0, 0, 0];
    function streak(first) {
      return { head: first ? rnd(-gh * 0.5, gh * 1.2) : rnd(-gh * 0.8, -2), len: rnd(0.15, 0.6) * gh, v: rnd(0.07, 0.22) * gh };
    }
    function base(x, y, t) {
      return 0.62 + 0.45 * noise2(x * 0.05 + seed, y * 0.018 + t * 0.03) + t * 0.006;
    }
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        var cell = Math.max(2, Math.round(Math.min(w, h) / 110));
        gw = Math.ceil(w / cell); gh = Math.ceil(h / cell);
        G = grid(ctx, gw, gh);
        cols = [];
        for (var x = 0; x < gw; x++) cols.push(Math.random() < 0.75 ? streak(true) : null);
      },
      frame: function (t, dt) {
        var d = G.img.data;
        for (var y = 0; y < gh; y++) {
          for (var x = 0; x < gw; x++) {
            var o = (y * gw + x) * 4, n2 = noise2(x * 0.02 - t * 0.02, y * 0.06 + seed);
            hslInto(base(x, y, t), 0.85, 0.1 + 0.32 * n2 * n2, d, o);
            d[o + 3] = 255;
          }
        }
        for (x = 0; x < gw; x++) {
          var s = cols[x];
          if (!s) { if (Math.random() < dt * 0.15) cols[x] = streak(false); continue; }
          s.head += s.v * dt;
          var top = s.head - s.len;
          if (top > gh) { cols[x] = Math.random() < 0.8 ? streak(false) : null; continue; }
          var hu = base(x, Math.max(0, top), t);
          for (y = Math.max(0, Math.ceil(top)); y <= Math.min(gh - 1, Math.floor(s.head)); y++) {
            var f = (y - top) / s.len;
            hslInto(hu + f * 0.08, 0.95, 0.14 + 0.5 * f, C, 0);
            o = (y * gw + x) * 4; d[o] = C[0]; d[o + 1] = C[1]; d[o + 2] = C[2];
          }
        }
        G.ctx.putImageData(G.img, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(G.canvas, 0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
      },
      dispose: function () {}
    };
  }

  // Text-mode plasma: a rolling wave drawn with ASCII characters, denser where it's brighter.
  function ascii() {
    var ctx, w, h, fs, cw, cols, rows, acc = 1, RAMP = " .:-=+*#%@".split("");
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        fs = Math.max(9, Math.round(Math.min(w, h) / 30));
        cw = fs * 0.62;
        cols = Math.ceil(w / cw); rows = Math.ceil(h / fs);
      },
      frame: function (t, dt) {
        acc += dt;
        if (acc < 1 / 30) return; // text only needs 30 fps
        acc = 0;
        ctx.fillStyle = "#0a0716"; ctx.fillRect(0, 0, w, h);
        ctx.font = "700 " + fs + "px ui-monospace, Menlo, Consolas, monospace";
        ctx.textBaseline = "top";
        var m = Math.min(w, h);
        for (var r = 0; r < rows; r++) {
          for (var c = 0; c < cols; c++) {
            var X = (c * cw - w / 2) / m, Y = (r * fs - h / 2) / m;
            var v = 0.5 + 0.2 * Math.sin(X * 6 + t * 0.6) + 0.2 * Math.sin(Y * 5 - t * 0.45 + Math.sin(X * 3 + t * 0.25) * 2)
              + 0.15 * Math.sin(Math.sqrt(X * X + Y * Y) * 10 - t * 0.8);
            v = Math.max(0, Math.min(0.999, v));
            var g = RAMP[(v * RAMP.length) | 0];
            if (g === " ") continue;
            ctx.fillStyle = hsla(v * 140 + X * 80 + t * 14, 90, 32 + 40 * v, 1);
            ctx.fillText(g, c * cw, r * fs);
          }
        }
      },
      dispose: function () {}
    };
  }

  // Big shapes bouncing off the edges like an old DVD logo, leaving rainbow trails and echoes.
  function bounce() {
    var ctx, w, h, shapes, acc = 0, stampAt = 0, BG = "#120a24";
    function path(s) {
      var r = s.r;
      ctx.beginPath();
      if (s.kind === 0) ctx.arc(0, 0, r, 0, TAU);
      else if (s.kind === 4) { ctx.arc(0, 0, r, 0, TAU); ctx.moveTo(r * 0.5, 0); ctx.arc(0, 0, r * 0.5, 0, TAU, true); }
      else {
        var n = s.kind === 1 ? 3 : s.kind === 2 ? 4 : 10;
        for (var i = 0; i < n; i++) {
          var a = i / n * TAU - Math.PI / 2, rr = s.kind === 3 && i % 2 ? r * 0.45 : r;
          ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
      }
    }
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        var m = Math.min(w, h);
        shapes = [];
        for (var k = 0; k < 6; k++) {
          var r = m * rnd(0.1, 0.15), a = rnd(0, TAU), v = m * rnd(0.12, 0.2);
          shapes.push({ kind: k % 5, r: r, x: rnd(r, w - r), y: rnd(r, h - r), vx: Math.cos(a) * v, vy: Math.sin(a) * v, ang: rnd(0, TAU), va: rnd(-0.6, 0.6), hue: k * 60 });
        }
        ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h);
      },
      frame: function (t, dt) {
        acc += perFrame(0.03, dt);
        if (acc >= 0.06) { ctx.globalAlpha = acc; ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; acc = 0; }
        var stamp = t >= stampAt;
        if (stamp) stampAt = t + 0.2;
        for (var i = 0; i < shapes.length; i++) {
          var s = shapes[i];
          s.x += s.vx * dt; s.y += s.vy * dt; s.ang += s.va * dt;
          if (s.x < s.r) { s.x = s.r; s.vx = Math.abs(s.vx); } else if (s.x > w - s.r) { s.x = w - s.r; s.vx = -Math.abs(s.vx); }
          if (s.y < s.r) { s.y = s.r; s.vy = Math.abs(s.vy); } else if (s.y > h - s.r) { s.y = h - s.r; s.vy = -Math.abs(s.vy); }
          ctx.save();
          ctx.translate(s.x, s.y); ctx.rotate(s.ang);
          path(s);
          ctx.fillStyle = hsla(s.hue + t * 30, 95, 60, 1);
          ctx.fill("evenodd");
          if (stamp) { ctx.lineWidth = Math.max(1.5, s.r * 0.06); ctx.strokeStyle = "#1d1a2f"; ctx.stroke(); }
          ctx.restore();
        }
      },
      dispose: function () {}
    };
  }

  // Candy sprinkles tumbling down like snow.
  function sprinkles() {
    var ctx, w, h, list, bg, COLORS = ["#ff5f9e", "#ffd23f", "#3fd8ff", "#7dff6b", "#b48cff", "#ff8a3d", "#fffdf6"];
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#2d1740"); bg.addColorStop(1, "#140a20");
        var m = Math.min(w, h), n = Math.round(Math.min(320, Math.max(110, w * h / 1000)));
        list = [];
        for (var i = 0; i < n; i++) {
          var z = rnd(0.45, 1);
          list.push({ x: rnd(0, w), y: rnd(0, h), z: z, len: m * 0.045 * z, v: h * rnd(0.05, 0.1) * z, ang: rnd(0, TAU), spin: rnd(-1.8, 1.8), ph: rnd(0, TAU), c: pick(COLORS) });
        }
        list.sort(function (a, b) { return a.z - b.z; });
      },
      frame: function (t, dt) {
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
        ctx.lineCap = "round";
        for (var i = 0; i < list.length; i++) {
          var s = list[i];
          s.y += s.v * dt; s.x += Math.sin(t * 0.7 + s.ph) * s.len * 0.8 * dt; s.ang += s.spin * dt;
          if (s.y > h + s.len) { s.y = -s.len; s.x = rnd(0, w); }
          var dx = Math.cos(s.ang) * s.len / 2, dy = Math.sin(s.ang) * s.len / 2;
          ctx.globalAlpha = 0.45 + 0.55 * s.z;
          ctx.strokeStyle = s.c; ctx.lineWidth = s.len * 0.34;
          ctx.beginPath(); ctx.moveTo(s.x - dx, s.y - dy); ctx.lineTo(s.x + dx, s.y + dy); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      },
      dispose: function () {}
    };
  }

  // Particles following a slowly turning noise field, leaving silky trails coloured by direction.
  function flowfield() {
    var ctx, w, h, ps, acc = 0, seed = rnd(0, 500), BG = "#070312", BUCKETS = 12;
    function spawn(p) { p.x = rnd(0, w); p.y = rnd(0, h); p.life = rnd(2, 6); return p; }
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        ps = [];
        var n = Math.round(Math.min(1400, Math.max(350, w * h / 260)));
        for (var i = 0; i < n; i++) ps.push(spawn({}));
        ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h);
      },
      frame: function (t, dt) {
        acc += perFrame(0.02, dt);
        if (acc >= 0.06) { ctx.globalAlpha = acc; ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; acc = 0; }
        var m = Math.min(w, h), sc = 2.2 / m, v = m * 0.07, paths = [];
        for (var b = 0; b < BUCKETS; b++) paths.push([]);
        for (var i = 0; i < ps.length; i++) {
          var p = ps[i];
          p.life -= dt;
          if (p.life <= 0 || p.x < 0 || p.x > w || p.y < 0 || p.y > h) { spawn(p); continue; }
          var a = noise2(p.x * sc + seed, p.y * sc + t * 0.03) * TAU * 2;
          var nx = p.x + Math.cos(a) * v * dt, ny = p.y + Math.sin(a) * v * dt;
          var k = ((((a / TAU) % 1) + 1) % 1 * BUCKETS) | 0;
          paths[k].push(p.x, p.y, nx, ny);
          p.x = nx; p.y = ny;
        }
        ctx.lineWidth = Math.max(1.5, m / 200);
        ctx.lineCap = "round";
        for (b = 0; b < BUCKETS; b++) {
          var q = paths[b];
          if (!q.length) continue;
          ctx.beginPath();
          for (var j = 0; j < q.length; j += 4) { ctx.moveTo(q[j], q[j + 1]); ctx.lineTo(q[j + 2], q[j + 3]); }
          ctx.strokeStyle = hsla(b / BUCKETS * 360 + t * 12, 100, 62, 0.9);
          ctx.stroke();
        }
      },
      dispose: function () {}
    };
  }

  // Times-table string art: points round a circle joined to point i x m, with m slowly changing.
  function stringart() {
    var ctx, w, h, N = 240, GROUPS = 24;
    return {
      init: function (c, W, H) { ctx = c; w = W; h = H; },
      frame: function (t) {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#07040f"; ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "lighter";
        var cx = w / 2, cy = h / 2, R = Math.max(Math.min(w, h) * 0.45, Math.max(w, h) * 0.42), m = 7 - 5 * Math.cos(t * 0.035), rot = t * 0.03;
        ctx.lineWidth = Math.max(0.8, R / 320);
        for (var g = 0; g < GROUPS; g++) {
          ctx.beginPath();
          for (var i = g * N / GROUPS; i < (g + 1) * N / GROUPS; i++) {
            var a1 = rot + TAU * i / N, a2 = rot + TAU * i * m / N;
            ctx.moveTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
            ctx.lineTo(cx + Math.cos(a2) * R, cy + Math.sin(a2) * R);
          }
          ctx.strokeStyle = hsla(g / GROUPS * 360 + t * 18, 100, 60, 0.42);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = "source-over";
      },
      dispose: function () {}
    };
  }

  // Nested neon rings tumbling on their own axes, like a gyroscope.
  function gyro() {
    var ctx, w, h, rings, SEG = 72;
    return {
      init: function (c, W, H) {
        ctx = c; w = W; h = H;
        rings = [];
        for (var i = 0; i < 11; i++) rings.push({ r: 0.1 + i * 0.034, a: 0.1 + i * 0.021, b: 0.07 + i * 0.016, pa: rnd(0, TAU), pb: rnd(0, TAU) });
      },
      frame: function (t) {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#08051a"; ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "lighter";
        var m = Math.max(Math.min(w, h), Math.max(w, h) * 0.9), cx = w / 2, cy = h / 2, D = m * 1.6;
        ctx.lineCap = "round";
        for (var i = 0; i < rings.length; i++) {
          var g = rings[i], r = g.r * m, ax = t * g.a + g.pa, ay = t * g.b + g.pb;
          var ca = Math.cos(ax), sa = Math.sin(ax), cb = Math.cos(ay), sb = Math.sin(ay), pts = [];
          for (var j = 0; j <= SEG; j++) {
            var th = TAU * j / SEG, x = Math.cos(th) * r, y = Math.sin(th) * r;
            var y1 = y * ca, z1 = y * sa, x2 = x * cb + z1 * sb, z2 = -x * sb + z1 * cb, s = D / (D + z2);
            pts.push(cx + x2 * s, cy + y1 * s, z2);
          }
          var hue = i * 33 + t * 15;
          for (var pass = 0; pass < 2; pass++) {
            ctx.beginPath();
            for (j = 0; j < SEG; j++) {
              var k = j * 3, front = pts[k + 2] + pts[k + 5] < 0;
              if (front !== !!pass) continue;
              ctx.moveTo(pts[k], pts[k + 1]); ctx.lineTo(pts[k + 3], pts[k + 4]);
            }
            ctx.strokeStyle = hsla(hue, 100, pass ? 62 : 45, pass ? 0.95 : 0.35);
            ctx.lineWidth = Math.max(1, m / (pass ? 160 : 300));
            ctx.stroke();
          }
        }
        ctx.globalCompositeOperation = "source-over";
      },
      dispose: function () {}
    };
  }

  // ---------------------------------------------------------------------------------------
  // The forty
  // ---------------------------------------------------------------------------------------
  var ARCADE = ["#ff6b4a", "#ffd23f", "#3fd8ff", "#ff5fd2", "#7dff6b", "#b48cff"];

  var LIST = [
    { id: "matrix-rain", name: "Matrix Rain", kind: "2d", res: 1, still: 6,
      make: rain({ rows: 38, min: 12, speed: [7, 17], fade: 0.05, bg: "#020a04", glyphs: KATAKANA,
        head: function () { return "#d9ffe2"; },
        body: function () { return "#1fe05a"; } }) },
    { id: "rainbow-rain", name: "Rainbow Rain", kind: "2d", res: 1, still: 6,
      make: rain({ rows: 34, min: 12, speed: [7, 16], fade: 0.04, bg: "#06020f", glyphs: KATAKANA,
        head: function () { return "#ffffff"; },
        body: function (i, n, t) { return "hsl(" + ((i / n * 360 + t * 22) % 360).toFixed(0) + ",100%,60%)"; } }) },
    { id: "arcade-rain", name: "Arcade Rain", kind: "2d", res: 1, still: 6,
      make: rain({ rows: 20, min: 16, speed: [3, 8], fade: 0.06, bg: "#1d1a2f", weight: "400",
        font: "\"Segoe UI Symbol\", \"Apple Symbols\", \"DejaVu Sans\", sans-serif",
        glyphs: "★♥♦♣♠●▲■◆✿☺♪✦⬟".split(""),
        head: function () { return "#fffdf6"; },
        body: function (i) { return ARCADE[i % ARCADE.length]; } }) },

    { id: "rainbow-plasma", name: "Rainbow Plasma", kind: "gl", frag: [
      "void main(){vec2 p=U()*3.2;float t=T*.32;",
      "float v=sin(p.x+t)+sin((p.y+t)*.9)+sin((p.x+p.y+t)*.6)",
      " +sin(length(p+vec2(sin(t*.7),cos(t*.5))*1.8)*1.5+t)+sin(length(p-vec2(cos(t*.4),sin(t*.6))*2.)*1.1-t*.8);",
      "vec3 c=rainbow(v*.16+t*.06);",
      "gl_FragColor=vec4(c*.92+.04,1.);}"].join("\n") },

    { id: "kaleidoscope", name: "Kaleidoscope", kind: "gl", frag: [
      "void main(){vec2 p=U();float t=T*.18;",
      "float r=length(p),a=atan(p.y,p.x)+t*.5;",
      "float n=8.,s=TAU/n;a=mod(a,s);a=abs(a-s*.5);",
      "vec2 q=vec2(cos(a),sin(a))*r*2.6;",
      "float f=0.;",
      "for(int i=0;i<5;i++){q=abs(q)-vec2(.55,.35);q*=rot(t*.7+float(i)*.9);f+=sin(q.x*3.1+t)*cos(q.y*2.7-t*.6);}",
      "vec3 c=rainbow(f*.09+r*.55-t*.35);",
      "c*=.58+.42*smoothstep(-1.4,1.4,f);",
      "c+=.1*smoothstep(.3,0.,r)*rainbow(t);",
      "gl_FragColor=vec4(c,1.);}"].join("\n") },

    { id: "rainbow-tunnel", name: "Rainbow Tunnel", kind: "gl", frag: [
      "void main(){vec2 p=U();p+=vec2(sin(T*.21),cos(T*.17))*.06;float r=length(p),a=atan(p.y,p.x)/TAU;",
      "float z=.32/max(r,.001)+T*.55;",
      "float tw=a+T*.03+.06/max(r,.05);",
      "float ring=.5+.5*sin(z*TAU);",
      "float seg=.5+.5*sin((tw*12.+z*.5)*TAU);",
      "vec3 c=rainbow(z*.12+a+T*.02);",
      "c*=.5+.5*mix(ring,seg,.45);",
      "float glow=smoothstep(.22,.0,r);",
      "c=mix(c*smoothstep(0.,.5,r)+.06,vec3(1.,.95,.85),glow*.85);",
      "gl_FragColor=vec4(c,1.);}"].join("\n") },

    { id: "hue-swirl", name: "Hue Swirl", kind: "gl", frag: [
      "void main(){vec2 p=U();float r=length(p),a=atan(p.y,p.x);",
      "float sw=a+r*3.4-T*.35+sin(r*4.-T*.5)*.7+fbm(p*2.+T*.05)*1.5;",
      "vec3 c=hsv(fract(sw/TAU*2.+T*.03),.78,.95);",
      "c*=.82+.18*sin(r*9.-T*.9);",
      "gl_FragColor=vec4(c,1.);}"].join("\n") },

    { id: "lava-lamp", name: "Lava Lamp", kind: "gl", frag: [
      "void main(){vec2 p=U();float asp=R.x/R.y;float f=0.;vec3 acc=vec3(0.);",
      "for(int i=0;i<8;i++){float fi=float(i);",
      " vec2 c=vec2(sin(T*(.11+fi*.019)+fi*1.7)*.42*max(asp,1.),sin(T*(.09+fi*.015)+fi*2.3)*.42/min(asp,1.));",
      " float rr=.15+.05*sin(fi*3.1+T*.2);float w=rr*rr/dot(p-c,p-c);",
      " f+=w;acc+=w*hsv(fract(fi/8.+T*.015),.85,1.);}",
      "vec3 blob=acc/f;",
      "float m=smoothstep(.95,1.15,f);",
      "vec3 bg=mix(vec3(.1,.02,.18),vec3(.26,.04,.3),gl_FragCoord.y/R.y)+blob*.3*smoothstep(.25,1.,f);",
      "vec3 c=mix(bg,blob*(.75+.25*smoothstep(1.1,3.,f)),m);",
      "c+=m*.25*smoothstep(2.5,6.,f);",
      "gl_FragColor=vec4(c,1.);}"].join("\n") },

    { id: "moire-ripples", name: "Moiré Ripples", kind: "gl", frag: [
      "void main(){vec2 p=U();",
      "vec2 c1=vec2(sin(T*.11),cos(T*.13))*.4,c2=vec2(cos(T*.09+1.),sin(T*.12+2.))*.4,c3=vec2(sin(T*.07+4.),cos(T*.1+3.))*.3;",
      "float v=sin(length(p-c1)*36.)+sin(length(p-c2)*36.)+sin(length(p-c3)*30.);",
      "vec3 c=rainbow(v*.1+T*.025+length(p)*.25);",
      "c*=.5+.5*(v/6.+.5);",
      "gl_FragColor=vec4(c,1.);}"].join("\n") },

    { id: "warp-speed", name: "Warp Speed", kind: "2d", res: 0.75, still: 3, make: warp },

    { id: "hypno-spiral", name: "Hypno Spiral", kind: "gl", frag: [
      "void main(){vec2 p=U();float r=length(p),a=atan(p.y,p.x);float lr=log(max(r,.002));",
      "float s=sin(a*5.+lr*7.-T*1.1);",
      "vec3 c=rainbow(lr*.35-T*.07+a/TAU);",
      "c*=.55+.45*smoothstep(-.35,.35,s);",
      "c=mix(c,vec3(1.,.97,.9),smoothstep(.1,0.,r)*.9);",
      "gl_FragColor=vec4(c,1.);}"].join("\n") },

    { id: "liquid-marble", name: "Liquid Marble", kind: "gl", frag: [
      "void main(){vec2 p=U()*2.2;float t=T*.07;",
      "vec2 q=vec2(fbm(p+t),fbm(p+vec2(5.2,1.3)-t));",
      "vec2 r=vec2(fbm(p+3.5*q+vec2(1.7,9.2)+t*1.4),fbm(p+3.5*q+vec2(8.3,2.8)-t*1.2));",
      "float f=fbm(p+3.5*r);",
      "vec3 c=rainbow(f*1.6+length(q)*.6+t*.8);",
      "c*=.45+.75*f;",
      "c+=.15*smoothstep(.55,.9,f);",
      "gl_FragColor=vec4(c,1.);}"].join("\n") },

    { id: "rainbow-ribbons", name: "Rainbow Ribbons", kind: "2d", res: 0.6, still: 8, make: ribbons },

    { id: "tie-dye", name: "Tie-Dye", kind: "gl", frag: [
      "void main(){vec2 p=U();p*=rot(T*.03);float r=length(p),a=atan(p.y,p.x);",
      "float k=a*3.+sin(r*6.-T*.45)*1.3+r*4.5+fbm(p*2.5+T*.04)*2.2;",
      "vec3 c=hsv(fract(k/TAU+T*.02),.85,.95);",
      "c=mix(c,vec3(1.,.98,.94),smoothstep(.78,.97,.5+.5*sin(k*3.))*.55);",
      "gl_FragColor=vec4(c,1.);}"].join("\n") },

    { id: "julia-dream", name: "Julia Dream", kind: "gl", frag: [
      "void main(){vec2 z=U()*2.4*rot(T*.02);",
      "vec2 c=vec2(-.79+.05*sin(T*.03),.16+.03*cos(T*.025));",
      "float n=0.;for(int i=0;i<90;i++){z=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y)+c;if(dot(z,z)>64.)break;n+=1.;}",
      "vec3 col;",
      "if(n>89.){col=vec3(.07,.02,.14);}else{float sm=n-log2(log2(dot(z,z)))+4.;",
      " col=rainbow(sm*.035+T*.03)*(.35+.65*sqrt(clamp(sm/40.,0.,1.)));}",
      "gl_FragColor=vec4(col,1.);}"].join("\n") },

    { id: "hex-disco", name: "Hex Disco", kind: "gl", frag: [
      "void main(){vec2 p=U()*7.;vec2 s=vec2(1.,1.7320508);",
      "vec2 a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5;vec2 g=dot(a,a)<dot(b,b)?a:b;vec2 id=p-g;",
      "vec2 ag=abs(g);float e=max(dot(ag,normalize(s)),ag.x);",
      "float wave=.5+.5*sin(length(id)*.55-T*1.1);",
      "vec3 c=hsv(fract(h21(id)*.25+length(id)*.04-T*.05),.75,.5+.45*wave);",
      "c=mix(vec3(.11,.1,.18),c,smoothstep(.5,.43,e));",
      "gl_FragColor=vec4(c,1.);}"].join("\n") },

    { id: "retro-sun", name: "Retro Sun", kind: "gl", frag: [
      "void main(){vec2 p=U();float hz=-.06;vec3 col;",
      "if(p.y>hz){",
      " col=mix(vec3(1.,.38,.55),vec3(.16,.05,.36),smoothstep(hz,.6,p.y));",
      " vec2 sc=vec2(0.,.17);float d=length(p-sc);",
      " float cut=p.y>sc.y?1.:smoothstep(-.25,.25,sin((p.y-sc.y)*55.+T*1.2)+(p.y-sc.y)*9.);",
      " vec3 sun=mix(vec3(1.,.3,.62),vec3(1.,.88,.25),smoothstep(-.28,.3,p.y-sc.y));",
      " col=mix(col,sun,smoothstep(.31,.3,d)*cut);",
      " col+=vec3(1.,.4,.6)*.35*exp(-max(d-.3,0.)*6.);",
      "}else{",
      " float z=.22/(hz-p.y+.001);",
      " vec2 g=vec2(p.x*z,z+T*.7);",
      " vec2 f=abs(fract(g)-.5);",
      " float lw=.05+.02*z;",
      " float l=max(smoothstep(.5-lw,.5,f.x),smoothstep(.5-lw*.7,.5,f.y));",
      " vec3 gc=hsv(fract(T*.02+p.x*.1),.7,1.);",
      " col=mix(vec3(.09,.02,.2),gc,l*exp(-z*.12));",
      " col+=vec3(1.,.35,.7)*.35*exp(-(hz-p.y)*14.);",
      "}",
      "gl_FragColor=vec4(col,1.);}"].join("\n") },

    { id: "bubble-party", name: "Bubble Party", kind: "2d", res: 0.5, still: 8, make: bubbles },

    { id: "spirograph", name: "Spirograph", kind: "2d", res: 0.75, still: 14, make: spirograph },

    { id: "northern-lights", name: "Northern Lights", kind: "gl", frag: [
      "void main(){vec2 uv=gl_FragCoord.xy/R;vec2 p=U();",
      "vec3 col=mix(vec3(.01,.02,.07),vec3(.05,.03,.17),uv.y);",
      "vec2 sp=floor(gl_FragCoord.xy/2.);float st=step(.997,h21(sp));col+=st*.6*(.6+.4*sin(T*.8+h21(sp+3.)*TAU));",
      "for(int i=0;i<4;i++){float fi=float(i);float x=p.x*1.4+fi*1.7;",
      " float y0=-.15+fi*.09+.3*(fbm(vec2(x*.7,T*.06+fi*3.))-.5);",
      " float d=p.y-y0;",
      " float band=exp(-max(d,0.)*3.5)*smoothstep(-.03,.04,d)*(.45+.55*fbm(vec2(x*5.,T*.15+fi)));",
      " col+=rainbow(fi*.22+x*.08+T*.02+.25)*band*.55;}",
      "gl_FragColor=vec4(col,1.);}"].join("\n") },

    // The second twenty.
    { id: "stained-glass", name: "Stained Glass", kind: "gl", frag: [
      "void main(){vec2 u=U();vec2 p=u*4.2;vec2 ip=floor(p),fp=fract(p);",
      "float d1=9.,d2=9.;vec2 cid=vec2(0.);",
      "for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j));",
      " vec2 o=vec2(h21(ip+g),h21(ip+g+19.7));o=.5+.4*sin(T*.06+TAU*o);",
      " float d=length(g+o-fp);",
      " if(d<d1){d2=d1;d1=d;cid=ip+g;}else if(d<d2){d2=d;}}",
      "vec3 glass=rainbow(h21(cid)*.8+T*.012);",
      "glass*=.6+.5*fbm(p*2.5+cid*3.);",
      "float bx=dot(u,vec2(.8,.6))-sin(T*.09)*.9;",
      "glass*=.55+.6*exp(-bx*bx*5.);",
      "gl_FragColor=vec4(mix(vec3(.06,.05,.1),glass,smoothstep(.05,.11,d2-d1)),1.);}"].join("\n") },

    { id: "reaction-diffusion", name: "Turing Spots", kind: "2d", res: 0.5, still: 4, make: reaction },

    { id: "mandelbrot-dive", name: "Mandelbrot Dive", kind: "gl", still: 60, frag: [
      "void main(){float z=.5-.5*cos(T*.035);float s=1.5*exp(-z*7.);",
      "vec2 c=vec2(-.743643887,.131825904)+U()*rot(T*.03)*s;",
      "vec2 q=vec2(0.);float n=0.;",
      "for(int i=0;i<140;i++){q=vec2(q.x*q.x-q.y*q.y,2.*q.x*q.y)+c;if(dot(q,q)>256.)break;n+=1.;}",
      "vec3 col=.06+.1*rainbow(T*.02);",
      "if(n<139.){float sm=max(n-log2(log2(dot(q,q)))+4.,1.);",
      " col=rainbow(log(sm)*.55+T*.02+.3)*(.25+.75*smoothstep(0.,1.,sm/50.));}",
      "gl_FragColor=vec4(col,1.);}"].join("\n") },

    { id: "neon-ridges", name: "Neon Ridges", kind: "2d", res: 0.6, still: 4, make: ridges },

    { id: "op-art", name: "Op-Art Warp", kind: "gl", frag: [
      "void main(){vec2 p=U();float r=length(p);",
      "vec2 q=p*(1.+.45*sin(r*3.2-T*.25));",
      "q*=rot(.5*sin(T*.06)+r*1.2*sin(T*.045));",
      "q*=20.;",
      "float m=smoothstep(-.07,.07,sin(q.x)*sin(q.y));",
      "vec3 a=mix(vec3(1.,.98,.93),hsv(fract(T*.012+r*.2),.6,1.),.45),b=hsv(fract(T*.012+r*.2+.55),.7,.2);",
      "gl_FragColor=vec4(mix(b,a,m),1.);}"].join("\n") },

    { id: "cube-field", name: "Cube Field", kind: "2d", res: 0.6, still: 6, make: cubes },

    { id: "liquid-chrome", name: "Liquid Chrome", kind: "gl", frag: [
      "float f3(vec2 p){return .5*noise(p)+.25*noise(p*2.03+7.1)+.125*noise(p*4.01+3.3);}",
      "float H(vec2 x){vec2 w=vec2(f3(x+T*.03),f3(x+4.1-T*.03));return f3(x*1.2+vec2(T*.05,-T*.04)+w*1.2);}",
      "void main(){vec2 p=U()*1.6;float e=.02;float h=H(p);",
      "vec2 g=vec2(H(p+vec2(e,0.))-h,H(p+vec2(0.,e))-h)/e;",
      "vec3 n=normalize(vec3(-g*.5,1.));",
      "vec3 r=reflect(vec3(0.,0.,-1.),n);",
      "float y=r.y*.5+.5;",
      "vec3 c=mix(vec3(.1,.06,.2),vec3(.8,.86,.98),smoothstep(.3,.85,y));",
      "c+=rainbow(r.x*.8+T*.02)*.55*exp(-abs(y-.5)*5.);",
      "c+=.55*pow(max(dot(n,normalize(vec3(.4,.6,1.))),0.),60.);",
      "gl_FragColor=vec4(c*.9,1.);}"].join("\n") },

    { id: "firefly-fog", name: "Firefly Fog", kind: "2d", res: 0.5, still: 6, make: fireflies },

    { id: "truchet-tiles", name: "Truchet Tiles", kind: "gl", frag: [
      "void main(){vec2 p=U()*6.+vec2(T*.15,T*.08);vec2 id=floor(p),f=fract(p)-.5;",
      "float ph=T*.12+h21(id)*9.,o=mod(floor(ph),2.),k=smoothstep(.75,1.,fract(ph));",
      "vec2 fa=vec2(o>.5?-f.x:f.x,f.y),fb=vec2(-fa.x,f.y);",
      "float da=min(abs(length(fa-vec2(.5))-.5),abs(length(fa+vec2(.5))-.5));",
      "float db=min(abs(length(fb-vec2(.5))-.5),abs(length(fb+vec2(.5))-.5));",
      "float line=mix(smoothstep(.13,.09,da),smoothstep(.13,.09,db),k);",
      "float halo=mix(smoothstep(.32,.1,da),smoothstep(.32,.1,db),k);",
      "vec3 c=rainbow(dot(id,vec2(.07,.05))+T*.03+f.x*.15);",
      "vec3 col=mix(vec3(.09,.07,.16),c,line)+c*.22*halo;",
      "gl_FragColor=vec4(col,1.);}"].join("\n") },

    { id: "pixel-sort", name: "Pixel Sort", kind: "2d", res: 0.5, still: 4, make: pixelsort },

    { id: "halftone-wave", name: "Halftone Wave", kind: "gl", frag: [
      "void main(){vec2 p=U()*rot(.35);float sc=22.;vec2 g=p*sc;vec2 id=floor(g),f=fract(g)-.5;",
      "vec2 c=(id+.5)/sc;",
      "float v=.5+.3*sin(c.x*5.+T*.5)+.2*sin(length(c-vec2(.3*sin(T*.1),.2*cos(T*.13)))*9.-T*.7);",
      "float r=.06+.42*clamp(v,0.,1.);",
      "vec3 col=rainbow(c.x*.35-c.y*.2+T*.03)*(.7+.3*v);",
      "gl_FragColor=vec4(mix(vec3(.08,.06,.15),col,smoothstep(r,r-.09,length(f))),1.);}"].join("\n") },

    { id: "ascii-wave", name: "ASCII Wave", kind: "2d", res: 0.75, still: 4, make: ascii },

    { id: "nested-squares", name: "Nested Squares", kind: "gl", frag: [
      "void main(){vec2 p=U();float r0=length(p);",
      "vec2 q=p*rot(sin(T*.12)*.6+r0*1.6*sin(T*.07));",
      "float v=max(abs(q.x),abs(q.y))*9.-T*.55;float f=fract(v);",
      "float gap=smoothstep(0.,.12,f)*smoothstep(1.,.88,f);",
      "gl_FragColor=vec4(rainbow(v*.07+T*.01)*(.3+.65*gap),1.);}"].join("\n") },

    { id: "bounce-shapes", name: "Bounce House", kind: "2d", res: 0.6, still: 6, make: bounce },

    { id: "vhs-dream", name: "VHS Dream", kind: "gl", frag: [
      "vec3 sc(vec2 uv){vec3 c=hsv(fract(floor(uv.x*8.)/8.*.9+T*.008),.55,.85);",
      " c=mix(c,hsv(fract(.5-floor(uv.x*8.)/8.*.9+T*.008),.6,.45),smoothstep(.3,.26,uv.y));",
      " return c*(.8+.2*uv.y);}",
      "void main(){vec2 uv=gl_FragCoord.xy/R;",
      "float ty=fract(T*.045)*1.6-.3;float tb=exp(-(uv.y-ty)*(uv.y-ty)*180.);",
      "float wob=.006*sin(uv.y*30.+T*1.3)+.004*sin(uv.y*7.-T*.8)+tb*.05*(noise(vec2(uv.y*40.,T*.5))-.5);",
      "vec2 a=uv+vec2(wob,0.),o=vec2(.005,0.);",
      "vec3 c=vec3(sc(a+o).r,sc(a).g,sc(a-o).b);",
      "c+=tb*.12;",
      "c*=.86+.14*sin(gl_FragCoord.y*1.5708);",
      "vec2 vg=uv-.5;c*=1.-dot(vg,vg)*.3;",
      "gl_FragColor=vec4(c,1.);}"].join("\n") },

    { id: "sprinkles", name: "Sprinkle Snow", kind: "2d", res: 0.75, still: 6, make: sprinkles },

    { id: "two-tone-goo", name: "Two-Tone Goo", kind: "gl", frag: [
      "void main(){vec2 p=U();float asp=R.x/R.y;float A=0.,B=0.;",
      "for(int i=0;i<10;i++){float fi=float(i);",
      " vec2 c=vec2(sin(T*(.13+fi*.017)+fi*2.1)*.5*max(asp,1.),cos(T*(.11+fi*.021)+fi*1.3)*.45/min(asp,1.));",
      " float rr=.11+.03*sin(fi*1.7);float w=rr*rr/dot(p-c,p-c);",
      " if(i<5)A+=w;else B+=w;}",
      "float f=A+B,side=(A-B)/f;",
      "vec3 goo=mix(vec3(.3,.92,.74),vec3(1.,.38,.7),smoothstep(-.06,.06,side));",
      "goo*=.82+.22*smoothstep(1.,4.,f);",
      "vec3 ink=vec3(.11,.1,.18);",
      "vec3 bg=mix(vec3(.16,.07,.26),vec3(.07,.04,.14),length(p));",
      "vec3 col=mix(bg,ink,smoothstep(.8,.85,f));",
      "col=mix(col,goo,smoothstep(.97,1.02,f));",
      "col=mix(col,ink,smoothstep(.07,.03,abs(side))*smoothstep(.97,1.02,f));",
      "gl_FragColor=vec4(col,1.);}"].join("\n") },

    { id: "flow-field", name: "Flow Field", kind: "2d", res: 0.6, still: 8, make: flowfield },

    { id: "string-art", name: "String Art", kind: "2d", res: 0.75, still: 6, make: stringart },

    { id: "gyro-rings", name: "Gyro Rings", kind: "2d", res: 0.75, still: 6, make: gyro }
  ];

  // The thirty that cycle, in order, alternating shaders and canvas ones where it can.
  var PICKS = ["rainbow-plasma", "matrix-rain", "kaleidoscope", "lava-lamp", "rainbow-rain",
    "hex-disco", "liquid-marble", "warp-speed", "rainbow-tunnel", "retro-sun",
    "stained-glass", "neon-ridges", "mandelbrot-dive", "cube-field", "op-art", "flow-field",
    "liquid-chrome", "firefly-fog", "truchet-tiles", "pixel-sort", "halftone-wave", "string-art",
    "nested-squares", "bounce-shapes", "vhs-dream", "sprinkles", "two-tone-goo", "reaction-diffusion",
    "gyro-rings", "ascii-wave"];

  var BY_ID = {};
  LIST.forEach(function (d) { BY_ID[d.id] = d; });

  // ---------------------------------------------------------------------------------------
  // Painters: one running copy of a background, drawn onto a 2D context of W x H.
  // ---------------------------------------------------------------------------------------
  function painter(id, W, H, opts) {
    var def = BY_ID[id];
    if (!def) return null;
    opts = opts || {};
    var t = def.kind === "gl" ? rnd(0, 120) : 0;
    var self = { id: id, name: def.name, kind: def.kind };

    if (def.kind === "gl") {
      var G = sharedGL();
      if (!G || G.lost) return null;
      var prog = program(G, def);
      if (!prog) return null;
      // The shared context can be lost or handed back; each paint asks for the current one.
      var current = function () {
        var g = sharedGL();
        if (!g || g.lost) return false;
        if (g !== G) { G = g; prog = program(G, def); }
        return !!prog;
      };
      var scale = opts.glScale || 0.5, gw, gh;
      self.resize = function (w, h) {
        W = w; H = h;
        var k = Math.min(scale, 720 / Math.max(W, H));
        gw = Math.max(16, Math.round(W * k)); gh = Math.max(16, Math.round(H * k));
      };
      self.resize(W, H);
      self.paint = function (ctx, dt, alpha) {
        t += dt;
        if (!current()) return false;
        var gl = G.gl, c = G.canvas;
        if (c.width < gw || c.height < gh) { c.width = Math.max(c.width, gw); c.height = Math.max(c.height, gh); }
        gl.viewport(0, 0, gw, gh);
        gl.useProgram(prog.p);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(prog.R, gw, gh);
        gl.uniform1f(prog.T, t);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        ctx.globalAlpha = alpha;
        ctx.drawImage(c, 0, c.height - gh, gw, gh, 0, 0, W, H);
        ctx.globalAlpha = 1;
        return true;
      };
      self.still = function (ctx) { t = def.still || 14; return self.paint(ctx, 0, 1); };
      self.dispose = function () {};
      return self;
    }

    var buf = doc.createElement("canvas"), bctx = buf.getContext("2d"), inst = null;
    var res = (def.res || 0.6) * (opts.res2d || 1);
    function start(warm) {
      if (inst) inst.dispose();
      var k = Math.min(res, 1280 / Math.max(W, H));
      buf.width = Math.max(16, Math.round(W * k));
      buf.height = Math.max(16, Math.round(H * k));
      inst = def.make();
      inst.init(bctx, buf.width, buf.height);
      t = 0;
      // Run a few seconds up front, so trails and particles are already on screen.
      for (var i = 0, n = Math.round((warm || 2) * 30); i < n; i++) { t += 1 / 30; inst.frame(t, 1 / 30); }
    }
    self.resize = function (w, h) { W = w; H = h; start(2); };
    start(2);
    self.paint = function (ctx, dt, alpha) {
      t += dt;
      if (dt > 0) inst.frame(t, dt);
      ctx.globalAlpha = alpha;
      ctx.drawImage(buf, 0, 0, W, H);
      ctx.globalAlpha = 1;
      return true;
    };
    self.still = function (ctx) { start(def.still || 6); return self.paint(ctx, 0, 1); };
    self.dispose = function () { if (inst) inst.dispose(); inst = null; buf.width = buf.height = 1; };
    return self;
  }

  function hasGL() { var G = sharedGL(); return !!(G && !G.lost); }

  function prefersReduced() {
    return !!(win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  // ---------------------------------------------------------------------------------------
  // Options, from the script tag that loaded this file
  // ---------------------------------------------------------------------------------------
  var VERSION = "0.3.0";
  var root = doc.documentElement;
  var me = doc.currentScript;
  if (!me) {
    var all = doc.getElementsByTagName("script");
    for (var si = all.length - 1; si >= 0; si--) if (/weirdmode/.test(all[si].src || "")) { me = all[si]; break; }
  }
  function opt(n) { return me && me.getAttribute ? me.getAttribute(n) : null; }
  var SWITCH = opt("data-switch") || "on";
  if (SWITCH !== "off" && SWITCH !== "weird-only") SWITCH = "on";
  var POSITION = opt("data-switch-position") || "bottom-right";
  if (!/^(top|bottom)-(left|right)$/.test(POSITION)) POSITION = "bottom-right";
  var LAYER = opt("data-layer") || "behind";
  if (LAYER !== "over") LAYER = "behind";
  var PAUSE = opt("data-pause") || null;
  var REMEMBER = opt("data-remember") !== "off";
  var START = opt("data-start") === "weird" ? "weird" : "normal";

  // ---------------------------------------------------------------------------------------
  // Mode: saved choice, URL, attribute on <html>
  // ---------------------------------------------------------------------------------------
  var KEY = "weirdmode.mode", BG_KEY = "weirdmode.bg", HOLD_KEY = "weirdmode.hold";
  function clean(m) { return m === "weird" ? "weird" : "normal"; }
  function load(k) { if (!REMEMBER) return null; try { return win.localStorage.getItem(k); } catch (e) { return null; } }
  function save(k, v) { if (!REMEMBER) return; try { win.localStorage.setItem(k, v); } catch (e) {} }

  var search = "";
  try { search = String(win.location.search || ""); } catch (e) {}
  var fromUrl = /[?&]weirdmode=(normal|weird)(?:&|$)/.exec(search);
  var wantBg = /[?&]weirdmode-bg=([a-z0-9-]+)/.exec(search);
  wantBg = wantBg && BY_ID[wantBg[1]] ? wantBg[1] : null;
  if (!wantBg) { var savedBg = load(BG_KEY); if (savedBg && BY_ID[savedBg]) wantBg = savedBg; }

  var saved = load(KEY);
  var mode = fromUrl ? fromUrl[1] : (saved === "weird" || saved === "normal") ? saved : START;
  if (fromUrl) save(KEY, mode);

  // Seconds between automatic changes: fixed if the page or URL asks, else 30 to 45.
  var INTERVAL = parseFloat((/[?&]weirdmode-interval=([0-9.]+)/.exec(search) || [])[1] || opt("data-interval") || "");
  INTERVAL = INTERVAL >= 1 ? INTERVAL : 0;
  var holding = load(HOLD_KEY) === "1";

  function mark() { root.setAttribute("data-weirdmode", mode); }
  mark();

  var ready = false;

  // ---------------------------------------------------------------------------------------
  // The engine: one full-viewport canvas, cycling the picks. It exists only in Weird mode;
  // in Normal mode there is no canvas, no style, no timer and no animation frame.
  // ---------------------------------------------------------------------------------------
  var order = null, idx = 0, eng = null;

  function pickOrder() {
    order = PICKS.filter(function (id) { return BY_ID[id]; });
    if (!hasGL()) {
      order = order.filter(function (id) { return BY_ID[id].kind === "2d"; });
      if (!order.length) order = LIST.filter(function (d) { return d.kind === "2d"; }).map(function (d) { return d.id; });
    }
    if (wantBg && (BY_ID[wantBg].kind === "2d" || hasGL())) {
      if (order.indexOf(wantBg) < 0) order.unshift(wantBg);
      idx = order.indexOf(wantBg);
    } else {
      idx = (Math.random() * order.length) | 0;
    }
  }

  // Is the page under the middle of the screen dark? Decides the blend of the "over" layer.
  function rgbaOf(c) {
    var m = /rgba?\(([^)]+)\)/.exec(c || "");
    if (!m) return null;
    var p = m[1].split(/[\s,\/]+/).filter(function (x) { return x !== ""; }).map(parseFloat);
    if (p.length < 3) return null;
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function pageIsDark() {
    var el = null;
    try { el = doc.elementFromPoint(win.innerWidth / 2, win.innerHeight / 2); } catch (e) {}
    var chain = [];
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) chain.push(n);
    if (doc.body) chain.push(doc.body);
    chain.push(root);
    for (var i = 0; i < chain.length; i++) {
      var c = rgbaOf(win.getComputedStyle(chain[i]).backgroundColor);
      if (c && c.a > 0.5) return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255 < 0.45;
    }
    return false; // nothing opaque found: the browser paints the page white
  }

  // "over" sits above the page and never takes a click. On a light page it multiplies:
  // dark text stays dark and white areas take the colors. The canvas is first lifted into a
  // light, saturated range so the page never gets darker than about 60% gray. On a dark page
  // it screens instead: light text stays light and dark areas glow.
  var OVER_LIGHT = "mix-blend-mode:multiply!important;opacity:.72!important;filter:contrast(.45) brightness(1.55) saturate(2.2)!important;";
  var OVER_DARK = "mix-blend-mode:screen!important;opacity:.4!important;filter:saturate(1.4)!important;";
  var BEHIND_CSS = "html[data-weirdmode=weird],html[data-weirdmode=weird]>body{background:transparent!important}";

  function startEngine() {
    if (eng || !ready) return;
    if (!order) pickOrder();
    var mqReduce = win.matchMedia ? win.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var phone = (win.matchMedia && win.matchMedia("(pointer: coarse)").matches) || win.innerWidth < 768;
    var minFrame = 1000 / (phone ? 30 : 60);
    var FADE = 2.5, SKIP_FADE = 0.6;
    function nextDelay() { return INTERVAL || rnd(30, 45); }

    var style = null;
    var css = "position:fixed!important;top:0!important;left:0!important;right:auto!important;bottom:auto!important;" +
      "width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;" +
      "margin:0!important;padding:0!important;border:0!important;display:block!important;" +
      "pointer-events:none!important;transform:none!important;visibility:visible!important;";
    if (LAYER === "over") {
      css += "z-index:2147483646!important;" + (pageIsDark() ? OVER_DARK : OVER_LIGHT);
    } else {
      css += "z-index:-2147483647!important;opacity:1!important;";
      style = doc.createElement("style");
      style.id = "weirdmode-style";
      style.textContent = BEHIND_CSS;
      (doc.head || root).appendChild(style);
    }
    var canvas = doc.createElement("canvas");
    canvas.id = "weirdmode-canvas";
    canvas.setAttribute("aria-hidden", "true");
    canvas.setAttribute("data-layer", LAYER);
    canvas.style.cssText = css;
    root.appendChild(canvas);
    var ctx = canvas.getContext("2d", { alpha: false });

    var W = 0, H = 0, cur = null, old = null, fade = 1, fadeLen = FADE, elapsed = 0, nextAt = nextDelay();
    var raf = 0, last = 0, state = "", stillDone = false, paused = false, resizeTimer = 0;
    var lastW = win.innerWidth, lastH = win.innerHeight, observer = null;

    function size() {
      var w = win.innerWidth, h = win.innerHeight;
      var k = Math.min(1, 1600 / Math.max(w, h));
      W = Math.max(32, Math.round(w * k)); H = Math.max(32, Math.round(h * k));
      canvas.width = W; canvas.height = H;
    }
    function make(i) {
      for (var n = 0; n < order.length; n++) {
        var id = order[(i + n) % order.length], p = painter(id, W, H);
        if (p) { idx = (i + n) % order.length; return p; }
      }
      return null;
    }
    function label() {
      if (cur) save(BG_KEY, cur.id);
      syncSwitch();
      if (cur) fire("weirdmode:background", { id: cur.id, name: cur.name });
    }
    function draw(dt) {
      E.frames++;
      if (old) {
        fade += dt / fadeLen;
        if (fade >= 1) { old.dispose(); old = null; fade = 1; }
      }
      if (old) {
        old.paint(ctx, dt, 1);
        cur.paint(ctx, dt, fade * fade * (3 - 2 * fade));
      } else if (cur) {
        cur.paint(ctx, dt, 1);
      }
    }
    function advance(len, to) {
      if (!cur) return false;
      // A change asked for mid-crossfade finishes the old one at once.
      if (old) { old.dispose(); old = null; fade = 1; }
      var nx = make(to == null ? idx + 1 : to);
      if (!nx) return false;
      if (nx.id === cur.id) { nx.dispose(); return false; }
      old = cur; cur = nx; fade = 0; fadeLen = len; elapsed = 0; nextAt = nextDelay();
      label();
      return true;
    }
    function tick(now) {
      raf = 0;
      if (state !== "running") return;
      raf = win.requestAnimationFrame(tick);
      if (last && now - last < minFrame - 1.5) return;
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      if (!old && !holding) { elapsed += dt; if (elapsed >= nextAt) advance(FADE); }
      draw(dt);
    }
    function still() {
      if (old) { old.dispose(); old = null; fade = 1; }
      if (cur) cur.still(ctx);
      stillDone = true;
    }
    function update() {
      var reduce = !!(mqReduce && mqReduce.matches);
      var s = paused ? "paused" : doc.hidden ? "hidden" : reduce ? "still" : "running";
      if (s === state) return;
      state = s;
      if (s === "running") {
        stillDone = false;
        if (!raf) { last = 0; raf = win.requestAnimationFrame(tick); }
      } else if (raf) {
        win.cancelAnimationFrame(raf); raf = 0;
      }
      if (s === "still" && !stillDone) still();
    }
    function next(to) {
      if (!cur) return false;
      if (typeof to !== "number") to = idx + 1;
      if (state === "running") return advance(SKIP_FADE, to);
      var p = make(to);
      if (!p) return false;
      if (old) { old.dispose(); old = null; }
      cur.dispose(); cur = p; elapsed = 0;
      label();
      cur.still(ctx);
      return true;
    }
    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resizeTimer = 0;
        var w = win.innerWidth, h = win.innerHeight;
        // Ignore the phone address bar sliding in and out: only real size changes re-render.
        if (w === lastW && Math.abs(h - lastH) < lastH * 0.25) return;
        lastW = w; lastH = h;
        size();
        if (old) { old.dispose(); old = null; fade = 1; }
        if (cur) cur.resize(W, H);
        if (state === "still") still(); else if (cur) cur.paint(ctx, 0, 1);
      }, 200);
    }
    function onReduce() { stillDone = false; state = ""; update(); }
    function checkPause() {
      var p = false;
      try { p = !!doc.querySelector(PAUSE); } catch (e) {}
      if (p !== paused) { paused = p; update(); }
    }

    size();
    cur = make(idx);
    if (cur) cur.paint(ctx, 0, 1);
    win.addEventListener("resize", onResize);
    doc.addEventListener("visibilitychange", update);
    if (mqReduce) { if (mqReduce.addEventListener) mqReduce.addEventListener("change", onReduce); else if (mqReduce.addListener) mqReduce.addListener(onReduce); }
    if (PAUSE && win.MutationObserver) {
      observer = new MutationObserver(checkPause);
      observer.observe(doc.body || root, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "class", "open"] });
      win.addEventListener("hashchange", checkPause);
      checkPause();
    }

    var E = {
      frames: 0,
      canvas: canvas,
      get state() { return state; },
      get cur() { return cur; },
      next: next,
      // Restart the wait for the next automatic change.
      rest: function () { elapsed = 0; nextAt = nextDelay(); },
      stop: function () {
        if (raf) win.cancelAnimationFrame(raf);
        raf = 0; state = "stopped";
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = 0;
        win.removeEventListener("resize", onResize);
        doc.removeEventListener("visibilitychange", update);
        if (mqReduce) { if (mqReduce.removeEventListener) mqReduce.removeEventListener("change", onReduce); else if (mqReduce.removeListener) mqReduce.removeListener(onReduce); }
        if (observer) { observer.disconnect(); observer = null; win.removeEventListener("hashchange", checkPause); }
        if (old) { old.dispose(); old = null; }
        if (cur) { cur.dispose(); cur = null; }
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
        canvas.width = canvas.height = 1;
        if (style && style.parentNode) style.parentNode.removeChild(style);
        releaseGL();
      }
    };
    eng = E;
    if (cur) label();
    update();
  }

  function stopEngine() {
    if (!eng) return;
    var e = eng;
    eng = null;
    e.stop();
  }

  // ---------------------------------------------------------------------------------------
  // The floating switch. Its look lives in a shadow root, so the page's styles cannot reach
  // it and its styles cannot reach the page.
  // ---------------------------------------------------------------------------------------
  var ICON_NEXT = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 5l9 7-9 7zM18 5v14"/></svg>';
  var SWITCH_CSS = [
    ":host{all:initial}",
    ".wm-sw{display:inline-flex;align-items:center;gap:2px;padding:3px;border:2px solid #1d1a2f;border-radius:999px;background:#fffdf6;color:#1d1a2f;",
    " box-shadow:0 2px 10px rgba(0,0,0,.25);font:700 13px/1 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-text-size-adjust:100%}",
    ".wm-sw button{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;height:30px;min-width:30px;padding:0 11px;",
    " border-radius:999px;background:transparent;color:inherit;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".wm-sw button:hover{background:rgba(29,26,47,.1)}",
    ".wm-sw button:focus-visible{outline:2px solid #3f7dff;outline-offset:1px}",
    ".wm-sw button[aria-pressed=true]{background:#1d1a2f;color:#fffdf6}",
    ".wm-sw button.wm-weird[aria-pressed=true]{background:linear-gradient(90deg,#ff5f6d,#ffc371,#7dff6b,#3fd8ff,#b48cff);color:#1d1a2f}",
    ".wm-sw .wm-next{padding:0;width:30px}",
    ".wm-sw .wm-next[hidden]{display:none}",
    ".wm-sw svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}",
    "@media (prefers-color-scheme: dark){.wm-sw{background:#1d1a2f;color:#fffdf6;border-color:#fffdf6}",
    " .wm-sw button:hover{background:rgba(255,253,246,.14)}",
    " .wm-sw button[aria-pressed=true]{background:#fffdf6;color:#1d1a2f}}",
    "@media (prefers-reduced-motion: no-preference){.wm-sw button{transition:background-color .15s}}"
  ].join("\n");

  var sw = null; // { host, buttons }

  function buildSwitch() {
    if (sw || !ready) return;
    var host = doc.createElement("weirdmode-switch");
    host.id = "weirdmode-switch";
    var v = POSITION.split("-");
    host.style.cssText = "all:initial!important;position:fixed!important;z-index:2147483647!important;display:block!important;" +
      "margin:0!important;padding:0!important;border:0!important;width:auto!important;height:auto!important;transform:none!important;" +
      v[0] + ":max(12px,env(safe-area-inset-" + v[0] + ",0px))!important;" +
      v[1] + ":max(12px,env(safe-area-inset-" + v[1] + ",0px))!important;";
    var shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var cls = host.attachShadow ? "" : "weirdmode-switch-fallback";
    var html = '<div class="wm-sw ' + cls + '" role="group" aria-label="Weird mode">' +
      '<button type="button" class="wm-normal" data-set="normal" aria-pressed="false">Normal</button>' +
      '<button type="button" class="wm-weird" data-set="weird" aria-pressed="false">Weird</button>' +
      '<button type="button" class="wm-next" aria-label="Next background" title="Next background">' + ICON_NEXT + '</button>' +
      '</div>';
    if (host.attachShadow) {
      shadow.innerHTML = "<style>" + SWITCH_CSS + "</style>" + html;
    } else {
      // Old browsers: plain elements, every rule scoped to the switch's own id.
      shadow.innerHTML = "<style>" + SWITCH_CSS.replace(/:host\{all:initial\}/, "").replace(/\.wm-sw/g, "#weirdmode-switch .wm-sw") + "</style>" + html;
    }
    var q = function (s) { return shadow.querySelector(s); };
    var b = { normal: q(".wm-normal"), weird: q(".wm-weird"), next: q(".wm-next") };
    b.normal.addEventListener("click", function () { set("normal"); });
    b.weird.addEventListener("click", function () { set("weird"); });
    b.next.addEventListener("click", function () { next(); });
    root.appendChild(host);
    sw = { host: host, b: b };
  }

  function removeSwitch() {
    if (!sw) return;
    if (sw.host.parentNode) sw.host.parentNode.removeChild(sw.host);
    sw = null;
  }

  function syncSwitch() {
    var weird = mode === "weird";
    if (ready) {
      if (SWITCH === "on" || (SWITCH === "weird-only" && weird)) buildSwitch(); else removeSwitch();
    }
    if (sw) {
      sw.b.normal.setAttribute("aria-pressed", String(!weird));
      sw.b.weird.setAttribute("aria-pressed", String(weird));
      sw.b.next.hidden = !weird;
      var c = eng && eng.cur;
      sw.b.next.title = c ? "Next background (now: " + c.name + ")" : "Next background";
    }
    if (doc.querySelectorAll) {
      var btns = doc.querySelectorAll("[data-weirdmode-set]"), i;
      for (i = 0; i < btns.length; i++) btns[i].setAttribute("aria-pressed", String(btns[i].getAttribute("data-weirdmode-set") === mode));
      var holds = doc.querySelectorAll("input[data-weirdmode-hold]");
      for (i = 0; i < holds.length; i++) holds[i].checked = holding;
    }
  }

  // ---------------------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------------------
  function fire(type, d) {
    var e;
    try { e = new CustomEvent(type, { bubbles: true, detail: d }); }
    catch (x) { e = doc.createEvent("CustomEvent"); e.initCustomEvent(type, true, false, d); }
    doc.dispatchEvent(e);
  }

  function apply() {
    mark();
    if (mode === "weird") startEngine(); else stopEngine();
    syncSwitch();
  }

  function get() { return mode; }
  function set(m) {
    m = clean(m);
    save(KEY, m);
    if (m === mode) return mode;
    mode = m;
    apply();
    fire("weirdmode:change", { mode: mode });
    return mode;
  }
  function toggle() { return set(mode === "weird" ? "normal" : "weird"); }
  function current() { var c = eng && eng.cur; return c ? c.id : null; }
  // Go to position i of the cycle. In Normal, that becomes the first background of Weird.
  function goTo(i) {
    if (!order) pickOrder();
    if (!order.length) return null;
    i = ((i % order.length) + order.length) % order.length;
    if (eng) { eng.next(i); return current(); }
    idx = i;
    save(BG_KEY, order[i]);
    set("weird");
    return current() || order[i];
  }
  function next() { if (!order) pickOrder(); return goTo(idx + 1); }
  function prev() { if (!order) pickOrder(); return goTo(idx - 1); }
  function shuffle() {
    if (!order) pickOrder();
    if (order.length < 2) return goTo(idx);
    return goTo(idx + 1 + Math.floor(Math.random() * (order.length - 1)));
  }
  function show(id) {
    if (!BY_ID[id]) return null;
    if (!order) pickOrder();
    var i = order.indexOf(id);
    if (i < 0) {
      if (BY_ID[id].kind === "gl" && !hasGL()) return null;
      order.splice(idx + 1, 0, id); i = idx + 1;
    }
    return goTo(i);
  }
  function hold(on) {
    on = !!on;
    save(HOLD_KEY, on ? "1" : "0");
    if (on === holding) return holding;
    holding = on;
    if (!on && eng) eng.rest();
    syncSwitch();
    fire("weirdmode:hold", { holding: holding });
    return holding;
  }

  // One still frame of a background, drawn into a canvas the page owns. No animation loop is
  // left running. Shader backgrounds borrow the shared WebGL context, which is handed back to
  // the browser shortly after the last preview unless Weird is running.
  var previewTimer = 0;
  function preview(canvas, id) {
    if (!canvas || !canvas.getContext || !BY_ID[id]) return false;
    var w = canvas.width, h = canvas.height, ctx = canvas.getContext("2d");
    if (!ctx || w < 2 || h < 2) return false;
    var p = null;
    try { p = painter(id, w, h, { glScale: 1, res2d: 1.5 }); } catch (e) { p = null; }
    var ok = false;
    if (p) {
      try { ok = p.still(ctx); } catch (e) { ok = false; }
      p.dispose();
    }
    if (BY_ID[id].kind === "gl") {
      clearTimeout(previewTimer);
      previewTimer = setTimeout(function () { previewTimer = 0; releaseGL(); }, 1500);
    }
    return ok === true;
  }

  // Live thumbnails: small running copies of backgrounds in canvases the page owns. One loop
  // for all of them; only tiles on screen draw, each about 12 times a second, a few per frame;
  // shader tiles share the one WebGL context. Nothing runs while the tab is hidden or when no
  // tile is on screen. Under reduced motion each tile gets one still picture. If drawing takes
  // too long the rate halves, then the tiles fall back to stills. A tile that fails is tried
  // once more after two seconds before options.onfail is called.
  function thumbnails(items, o) {
    o = o || {};
    var FPS = Math.max(1, Math.min(30, +o.fps || 12));
    var MAX = Math.max(32, +o.maxSize || 320);
    var BUDGET = Math.max(0.02, +o.budget || 0.2); // share of the main thread the tiles may use
    var FIT = o.fit !== false;
    var onfail = typeof o.onfail === "function" ? o.onfail : null;
    var ondraw = typeof o.ondraw === "function" ? o.ondraw : null;
    var mqReduce = win.matchMedia ? win.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var now0 = win.performance && win.performance.now ? function () { return win.performance.now(); } : function () { return Date.now(); };
    var tiles = [], raf = 0, stopped = false, cursor = 0, level = 0, fps = FPS;
    var work = 0, workFrom = 0, over = 0, resizeTimer = 0, timers = [];
    var io = win.IntersectionObserver ? new win.IntersectionObserver(onSeen) : null;
    thumbsAlive++;

    function reduced() { return !!(mqReduce && mqReduce.matches); }
    function still() { return reduced() || level >= 2; }
    function find(canvas) {
      for (var i = 0; i < tiles.length; i++) if (tiles[i].canvas === canvas) return tiles[i];
      return null;
    }
    function fit(T) {
      if (!FIT) return;
      var r = T.canvas.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      var d = Math.min(2, win.devicePixelRatio || 1), w = r.width * d, h = r.height * d;
      var k = Math.min(1, MAX / Math.max(w, h));
      w = Math.max(16, Math.round(w * k)); h = Math.max(16, Math.round(h * k));
      if (w === T.canvas.width && h === T.canvas.height) return;
      T.canvas.width = w; T.canvas.height = h;
      if (T.p) T.p.resize(w, h);
      T.stillDone = false;
    }
    function dispose(T) {
      if (T.p) { try { T.p.dispose(); } catch (e) {} T.p = null; }
    }
    function later(ms) {
      var id = setTimeout(function () { timers.splice(timers.indexOf(id), 1); wake(); }, ms);
      timers.push(id);
    }
    function fail(T, now) {
      dispose(T);
      T.failed++;
      if (T.failed < 2) { T.retryAt = now + 2000; later(2050); return; }
      T.dead = true;
      if (onfail) { try { onfail(T.canvas, T.id); } catch (e) {} }
    }
    function create(T, now) {
      T.retryAt = 0;
      fit(T);
      var p = null;
      try { p = painter(T.id, T.canvas.width, T.canvas.height, { glScale: 1, res2d: 1 }); } catch (e) { p = null; }
      if (!p) { fail(T, now); return false; }
      T.p = p; T.last = 0; T.ctx = T.ctx || T.canvas.getContext("2d");
      return true;
    }
    function drawOne(T, now, asStill) {
      var ok = false;
      try {
        if (asStill) ok = T.p.still(T.ctx);
        else {
          var dt = T.last ? (now - T.last) / 1000 : 0;
          ok = T.p.paint(T.ctx, Math.min(T.p.kind === "2d" ? 0.1 : 0.5, dt), 1);
        }
      } catch (e) { ok = false; }
      T.last = now;
      if (ok !== true) { fail(T, now); return; }
      T.failed = 0;
      if (asStill) T.stillDone = true;
      if (!T.drawn) { T.drawn = true; if (ondraw) { try { ondraw(T.canvas, T.id); } catch (e) {} } }
    }
    function due(T, now) {
      return T.seen && !T.dead && !(T.retryAt && now < T.retryAt);
    }
    function needed() {
      var now = now0(), s = still();
      for (var i = 0; i < tiles.length; i++) if (due(tiles[i], now) && (!s || !tiles[i].stillDone)) return true;
      return false;
    }
    function wake() {
      if (stopped || raf || doc.hidden || !needed()) return;
      workFrom = 0;
      raf = win.requestAnimationFrame(tick);
    }
    function account(ms, now) {
      if (!workFrom) { workFrom = now; work = 0; return; }
      work += ms;
      if (now - workFrom < 1500) return;
      C.load = work / (now - workFrom);
      over = C.load > BUDGET ? over + 1 : 0;
      // Two slow stretches in a row: halve the rate; two more: stills.
      if (over >= 2 && level < 2) {
        over = 0;
        level++;
        fps = Math.max(1, Math.round(FPS / 2));
        if (level >= 2) for (var i = 0; i < tiles.length; i++) tiles[i].stillDone = false;
      }
      workFrom = now; work = 0;
    }
    function tick(now) {
      raf = 0;
      if (stopped || doc.hidden) return;
      now = now0();
      var s = still(), n = tiles.length, seen = 0, drew = 0, made = 0, spent = 0, i, k, T;
      for (i = 0; i < n; i++) if (due(tiles[i], now)) seen++;
      var max = s ? 2 : Math.max(1, Math.ceil(seen * fps / 60) + 1), gap = 1000 / fps - 4;
      for (k = 0; k < n && drew < max; k++) {
        i = (cursor + k) % n; T = tiles[i];
        if (!due(T, now)) continue;
        if (s ? T.stillDone : (T.last && now - T.last < gap)) continue;
        if (!T.p) {
          if (made) continue; // at most one new painter a frame
          made++;
          if (!create(T, now)) continue;
        }
        var t0 = now0(), first = !T.drawn || !T.last;
        drawOne(T, now, s);
        // A tile's first frame pays one-off costs (shader compile, warm-up): not counted.
        if (!first) spent += now0() - t0;
        drew++;
        cursor = i + 1;
      }
      if (n) cursor %= n;
      if (drew) C.frames++;
      if (!s) account(spent, now);
      if (!stopped && !doc.hidden && needed()) raf = win.requestAnimationFrame(tick);
    }
    function onSeen(entries) {
      for (var i = 0; i < entries.length; i++) {
        var T = find(entries[i].target);
        if (!T) continue;
        T.seen = entries[i].isIntersecting;
        if (T.seen) T.last = 0;
      }
      wake();
    }
    function onVisible() {
      if (doc.hidden) { if (raf) win.cancelAnimationFrame(raf); raf = 0; return; }
      for (var i = 0; i < tiles.length; i++) tiles[i].last = 0;
      wake();
    }
    function onReduce() {
      for (var i = 0; i < tiles.length; i++) { tiles[i].stillDone = false; tiles[i].last = 0; }
      wake();
    }
    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resizeTimer = 0;
        for (var i = 0; i < tiles.length; i++) if (tiles[i].p) fit(tiles[i]);
        wake();
      }, 200);
    }

    function add(list) {
      if (stopped) return C;
      list = list && list.length != null ? list : [list];
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        if (!it || !it.canvas || !it.canvas.getContext || !BY_ID[it.id] || find(it.canvas)) continue;
        var T = { canvas: it.canvas, id: it.id, ctx: null, p: null, seen: !io, last: 0, failed: 0, retryAt: 0, drawn: false, stillDone: false, dead: false };
        tiles.push(T);
        if (io) io.observe(T.canvas);
      }
      wake();
      return C;
    }
    function remove(canvas) {
      var T = find(canvas);
      if (!T) return C;
      if (io) io.unobserve(canvas);
      dispose(T);
      tiles.splice(tiles.indexOf(T), 1);
      return C;
    }
    function stop() {
      if (stopped) return;
      stopped = true;
      if (raf) win.cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(resizeTimer);
      for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
      timers = [];
      if (io) io.disconnect();
      doc.removeEventListener("visibilitychange", onVisible);
      win.removeEventListener("resize", onResize);
      if (mqReduce) { if (mqReduce.removeEventListener) mqReduce.removeEventListener("change", onReduce); else if (mqReduce.removeListener) mqReduce.removeListener(onReduce); }
      for (i = 0; i < tiles.length; i++) dispose(tiles[i]);
      tiles = [];
      thumbsAlive--;
      releaseGL();
    }

    var C = { frames: 0, load: 0, add: add, remove: remove, stop: stop };
    Object.defineProperty(C, "fps", { get: function () { return stopped ? 0 : still() ? 0 : fps; } });
    Object.defineProperty(C, "state", { get: function () {
      return stopped ? "stopped" : doc.hidden ? "hidden" : raf ? (still() ? "still" : "running") : "idle";
    } });
    doc.addEventListener("visibilitychange", onVisible);
    win.addEventListener("resize", onResize);
    if (mqReduce) { if (mqReduce.addEventListener) mqReduce.addEventListener("change", onReduce); else if (mqReduce.addListener) mqReduce.addListener(onReduce); }
    add(items || []);
    return C;
  }

  var api = {
    version: VERSION,
    get: get,
    set: set,
    toggle: toggle,
    next: next,
    prev: prev,
    shuffle: shuffle,
    show: show,
    hold: hold,
    preview: preview,
    thumbnails: thumbnails,
    current: current,
    backgrounds: LIST.map(function (d) { return d.id; }),
    picks: PICKS.slice(),
    names: (function () { var o = {}; LIST.forEach(function (d) { o[d.id] = d.name; }); return o; })(),
    hasWebGL: hasGL
  };
  Object.defineProperty(api, "state", { get: function () { return eng ? eng.state : mode === "weird" ? "waiting" : "normal"; } });
  Object.defineProperty(api, "frames", { get: function () { return eng ? eng.frames : 0; } });
  Object.defineProperty(api, "layer", { get: function () { return LAYER; } });
  Object.defineProperty(api, "holding", { get: function () { return holding; } });
  win.weirdmode = api;

  // Page buttons and the hold checkbox.
  doc.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest("[data-weirdmode-set]");
    if (b) { set(b.getAttribute("data-weirdmode-set")); return; }
    if (t.closest("[data-weirdmode-toggle]")) { toggle(); return; }
    if (t.closest("[data-weirdmode-next]")) { next(); return; }
    if (t.closest("[data-weirdmode-prev]")) { prev(); return; }
    if (t.closest("[data-weirdmode-shuffle]")) shuffle();
  });
  doc.addEventListener("change", function (e) {
    var t = e.target;
    if (t && t.matches && t.matches("input[data-weirdmode-hold]")) hold(t.checked);
  });

  function go() {
    if (ready) return;
    ready = true;
    apply();
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", go); else go();
})(window, document);
