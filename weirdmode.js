/*! weirdmode 0.16.2 | https://github.com/jwildfire/weirdmode */
/* Weird mode for any web page: a Light | Dark | Weird switch, and in Weird a set of animated
 * backgrounds (57 in all: 22 WebGL, 18 canvas and 17 seasonal; thirty in the cycle), and page
 * features you opt into by attribute. One file, no dependencies, no build step.
 *
 *   <script src="weirdmode.js"></script>
 *
 * Options, all optional, as attributes on that script tag:
 *   data-switch="on|off|weird-only|controls"  the floating switch (default on); "controls": no mode buttons, only the
 *                                      control buttons (theme picture, skip, settings), shown in Weird only
 *   data-switch-style="modes|toggle|segments"  hexes: Light, Dark, Weird (default; Light and Dark ask the page for
 *                                      that look), one mode button, or the two-part Normal | Weird switch. With no
 *                                      style, a toggle face or toggle label on the tag means the toggle
 *   data-schemes="auto|both|one"       modes: Light and Dark (both), or one hex for the page's own look (one);
 *                                      auto: both if a style sheet has a [<scheme attribute> selector
 *   data-toggle-face="words|emoji|both|hex"  what the toggle shows (default words: "Get weird?" / "Meh")
 *   data-toggle-on-label, data-toggle-off-label  replace the two words (the accessible name only, for emoji and hex)
 *   data-title-skip="19,7"             title styles (1 to 19) that are never chosen
 *   data-switch-position="bottom-right|bottom-left|top-right|top-left"
 *   data-switch-offset="16" | "12 24"      px in from the corner, x then y (default 12); or --weirdmode-switch-x / -y on the root; not while docked
 *   data-sidebar-top="64"                px: the sidebar opens below a site header; or --weirdmode-sidebar-top on the root (default 0; not on phones)
 *   data-layer="behind|over"           where the backgrounds go (default behind)
 *   data-panel="<css selector list>"   behind only: these elements get an opaque reading panel in Weird
 *   data-theme="light|dark"            force the light/dark verdict (default: judged from the page)
 *   data-scheme-attribute="data-theme|data-*|off"  the attribute the Light and Dark hexes set on <html>
 *                                      (default data-theme; off: set nothing, listen for "weirdmode:scheme";
 *                                      data-weirdmode and data-weirdmode-* are refused)
 *   data-start="weird"                 first visit starts in Weird
 *   data-pause="<css selector>"        hold the animation while this selector matches
 *   data-remember="off"                do not save the choice
 *   data-interval="<seconds>"          change background every N seconds (default 30 to 45)
 *   data-rotate="<seconds>"            titles, taglines and pictures change every N seconds (default 12)
 *   data-fonts="off"                   no Google Fonts request; titles use system fonts
 *   data-seasonal="on"                 seasonal backgrounds take turns in their months (default off)
 *   data-controls="switch|sidebar"      the most the standard controls offer (default sidebar; "full" is an old name for it)
 *   data-catalog="orange|<address>"     a picture catalog for source:catalog slots (see README)
 *   data-pack="holiday"                a pack every visitor starts with (default none: All)
 *
 * Standard controls, two levels: 1 the switch; 2 a sidebar (in Weird, the switch's settings
 * button) with Previous, Next, Shuffle and an on/off switch per part. A part with something to
 * pick has an expand button that pops open its picker (beside the sidebar, or under the row on
 * narrow windows) to choose exactly. Parts: backgrounds, seasonal, titles, taglines, pictures,
 * ticker, scenes (shown as Skits). Turning a part off puts it back as in Normal while the rest stays Weird.
 * API: window.weirdmode.get() set("normal"|"weird") toggle() next() nextBackground() prev() shuffle() show(id)
 *      hold(true|false) preview(canvas, id) current()
 *      thumbnails([{canvas, id}, ...], {fps, maxSize, fit, budget, ondraw, onfail})
 *        -> { add(items), remove(canvas), stop(), fps, state, frames }: live tiles. Only tiles on
 *        screen draw, about 12 fps each, a few per frame, through the one shared WebGL context;
 *        nothing runs when the tab is hidden; stills under reduced motion or on slow devices.
 *      panel(selector|null) -> the selector now in use; .panelSelector
 *      .dark (the page judged dark) .backgrounds (ids) .picks (ids that cycle) .names .holding
 *      .version .state .frames .layer
 *      .seasonal (ids) .season (the set taking turns now) info(id) -> {id, name, kind, seasonal, months}
 *      refresh() rescans the page for titles, taglines, pictures, placements and page buttons
 *      scheme() -> "light"|"dark" (the verdict); scheme("light"|"dark") asks the page, as the hexes do
 *      .schemes "both"|"one" (the modes switch: Light and Dark, or one page hex)
 *      switch.get() switch.set({style, face}) redraws the script-level switch now (not saved; fires "weirdmode:switch")
 *      rotate() taglines(el, [lines]) images.source(name, fn) images.next(img) .rotating
 *      controls.open("sidebar") ("full" works as "sidebar") controls.close() controls.level controls.max
 *      parts.get(name) parts.set(name, on) parts.all() parts.used()
 *      skits.names (catalog skit ids, then "cat", "parade", "saucer", "fishing") skits.about(name) -> {id, name, alt}
 *        for a catalog skit, else null. skits.play(name[, seconds]) -> true if it started
 *        (false in Normal, with Skits off, under reduced motion, in a hidden tab, while data-pause
 *        matches, or for saucer and fishing with no ticker) skits.stop() skits.playing (name or null).
 *        Skits play by themselves in Weird: first 8-15 s in, then a skit every 25-45 s, one at a time.
 *      pin(part, value|null) pins(): backgrounds an id (shows and holds it), titles a style
 *        number 1-19 (every title), taglines a line's text, pictures a list entry or "source:name".
 *      next, prev, shuffle, show and controls.open turn Weird on when it is off.
 *      catalog(source, base) .catalogState catalogAssets(type); parts and pins "catalog:<type>".
 *      .charactersState characters() clip(id, state, look); catalog(object, base, characters) (see README).
 *      .backgroundsState: the catalog's backgrounds file (backgrounds-v1.json beside it; see README), whose
 *        pictures and recipes join the backgrounds list and picker (holiday ones the Holiday pack), not the main cycle.
 *      pack() pack(name|null) .packs: a pack narrows every part of Weird to things that belong
 *        together (the controls call packs "Themes"); catalog pictures join by tag.
 * Events on document: "weirdmode:change" (detail.mode), "weirdmode:background" (detail.id, .name),
 *      "weirdmode:hold" (detail.holding), "weirdmode:rotate" (detail.count, .title),
 *      "weirdmode:theme" (detail.dark), "weirdmode:ready" (detail.mode, .version; once, as the script runs),
 *      "weirdmode:parts" (detail.part, .on), "weirdmode:controls" (detail.level),
 *      "weirdmode:pin" (detail.part, .value), "weirdmode:catalog" (detail = catalogState), "weirdmode:characters",
 *      "weirdmode:backgrounds" (detail = backgroundsState),
 *      "weirdmode:pack" (detail.pack, null for All), "weirdmode:skit" (detail.name, .playing),
 *      "weirdmode:scheme" (detail.scheme "light"|"dark"; cancelable: then no attribute is set).
 * Attribute: <html data-weirdmode="normal|weird">, set in both modes as soon as the script runs.
 * Page features, active in Weird only, put back exactly in Normal:
 *   [data-weirdmode-title="" | "1".."19"]  a title style (empty rotates); child [data-weirdmode-title-accent]
 *   [data-weirdmode-taglines="a | b | c"]  rotating text
 *   img[data-weirdmode-images="a.png, source:name"]  rotating pictures; [data-weirdmode-tilt] frames it;
 *                                           data-weirdmode-click="off" stops a click from advancing it
 *   img[data-weirdmode-character="orange" data-state="sit" data-look="plain"]  a character's still picture
 *   [data-weirdmode-ticker]                a full-width scrolling strip flush with the bottom of the window;
 *                                           a bottom switch docks inside it at the end, as one bar
 *   [data-weirdmode-only="weird|normal"]    shown in that mode only
 * Page buttons: [data-weirdmode-set="normal|weird"] [data-weirdmode-toggle] (both get aria-pressed)
 *               [data-weirdmode-next] [data-weirdmode-prev] [data-weirdmode-shuffle]; checkbox [data-weirdmode-hold];
 *               [data-weirdmode-controls="sidebar|close"] ("full" works as "sidebar"; gets aria-expanded);
 *               [data-weirdmode-pack="holiday|all"] (gets aria-pressed; a pack turns Weird on).
 * Reading panel variables: --weirdmode-panel-bg, --weirdmode-panel-radius, --weirdmode-panel-padding,
 *               --weirdmode-panel-shadow.
 * Saved: localStorage "weirdmode.mode", "weirdmode.bg", "weirdmode.hold", "weirdmode.parts"
 *      (the parts turned off), "weirdmode.pins" (titles, taglines, pictures) and "weirdmode.pack".
 * URL: ?weirdmode=weird|normal (this page view only; not saved), ?weirdmode-bg=<id>,
 *      ?weirdmode-interval=<seconds>, ?weirdmode-rotate=<seconds>, ?weirdmode-season=<month 1-12>,
 *      ?weirdmode-seasonal=<id>, ?weirdmode-seasonal-interval=<seconds>, ?weirdmode-seasonal-only=1.
 * Console: one console.info line when a shader background is asked for and WebGL is missing, and
 *      one when a catalog cannot be used, and one when a pack name is unknown (All is used).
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
  // The forty that are not seasonal (22 WebGL, 18 canvas); the seventeen seasonal ones join below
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


  // ---------------------------------------------------------------------------------------
  // Seasonal backgrounds (data-seasonal="on"). Canvas 2D only. They take turns with the main
  // cycle in the months listed in SETS; outside those months they show only when picked.
  // ---------------------------------------------------------------------------------------
  var SEASONAL = (function () {
    var PI = Math.PI;
    function hsl(h, s, l, a) { return "hsla(" + ((((h % 360) + 360) % 360) | 0) + "," + s + "%," + l + "%," + (a == null ? 1 : a) + ")"; }
    function byZ(a, b) { return a.z - b.z; }

    function leafStorm() {
      var c, w, h, m, L;
      return {
        init: function (C, W, H) {
          c = C; w = W; h = H; m = Math.min(w, h); L = [];
          var n = Math.round(Math.min(110, Math.max(45, w * h / 9000)));
          for (var i = 0; i < n; i++) {
            var z = rnd(0.4, 1);
            L.push({ x: rnd(0, w), y: rnd(0, h), z: z, s: m * 0.05 * z, v: m * rnd(0.08, 0.16) * z, a: rnd(0, TAU), sp: rnd(-1.2, 1.2), ph: rnd(0, TAU), hu: rnd(-12, 40), odd: Math.random() < 0.17 });
          }
          L.sort(byZ);
          c.fillStyle = "#1c0b26"; c.fillRect(0, 0, w, h);
        },
        frame: function (t, dt) {
          c.fillStyle = "rgba(28,11,38," + perFrame(0.16, dt).toFixed(3) + ")"; c.fillRect(0, 0, w, h);
          var wind = Math.sin(t * 0.25) * 0.7;
          for (var i = 0; i < L.length; i++) {
            var l = L[i];
            l.x += (wind + 0.5 * Math.sin(t * 0.6 + l.ph)) * l.v * dt * 1.4;
            l.y += l.v * dt * (0.7 + 0.3 * Math.sin(t * 0.9 + l.ph));
            l.a += l.sp * dt;
            if (l.y > h + l.s * 2) { l.y = -l.s * 2; l.x = rnd(0, w); }
            if (l.x < -l.s * 2) l.x = w + l.s * 2; else if (l.x > w + l.s * 2) l.x = -l.s * 2;
            c.save();
            c.translate(l.x, l.y); c.rotate(l.a);
            c.scale(l.s * (0.3 + 0.7 * Math.abs(Math.cos(t * l.sp * 1.3 + l.ph))), l.s);
            c.fillStyle = l.odd ? hsl(285 + 40 * Math.sin(t * 0.5 + l.ph), 90, 58) : hsl(22 + l.hu + 18 * Math.sin(t * 0.6 + l.ph), 95, 44 + 12 * l.z);
            c.beginPath(); c.moveTo(0, -1); c.bezierCurveTo(0.95, -0.55, 0.75, 0.55, 0, 1); c.bezierCurveTo(-0.75, 0.55, -0.95, -0.55, 0, -1); c.fill();
            c.strokeStyle = "rgba(40,10,10,.55)"; c.lineWidth = 0.08;
            c.beginPath(); c.moveTo(0, -0.9); c.lineTo(0, 1.4); c.stroke();
            c.restore();
          }
        }
      };
    }

    function turkeyDisco() {
      var c, w, h, m;
      return {
        init: function (C, W, H) { c = C; w = W; h = H; m = Math.min(w, h); },
        frame: function (t) {
          var cx = w / 2, cy = h * 0.62, R = Math.sqrt(w * w + h * h), i;
          c.fillStyle = "#150a22"; c.fillRect(0, 0, w, h);
          var n = 24;
          for (i = 0; i < n; i++) {
            var a = i / n * TAU + t * 0.07;
            c.fillStyle = hsl(18 + i * 15 + t * 10, 75, i % 2 ? 24 : 17);
            c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
            c.lineTo(cx + Math.cos(a + TAU / n) * R, cy + Math.sin(a + TAU / n) * R); c.fill();
          }
          for (var layer = 2; layer >= 0; layer--) {
            var N = 11 + layer * 2, len = m * (0.27 + layer * 0.08) * (1 + 0.05 * Math.sin(t * 1.3 + layer)), spread = 1.7 + 0.1 * Math.sin(t * 0.7 + layer);
            for (i = 0; i < N; i++) {
              var f = i / (N - 1), hue = f * 300 + t * 45 + layer * 70;
              c.save();
              c.translate(cx, cy); c.rotate((f - 0.5) * 2 * spread + 0.06 * Math.sin(t * 0.9 + layer));
              c.fillStyle = hsl(hue, 95, 52); c.strokeStyle = "rgba(20,8,30,.8)"; c.lineWidth = Math.max(1.5, m * 0.004);
              c.beginPath(); c.ellipse(0, -len * 0.55, len * 0.12, len * 0.5, 0, 0, TAU); c.fill(); c.stroke();
              c.fillStyle = hsl(hue + 160, 95, 62);
              c.beginPath(); c.arc(0, -len * 0.86, len * 0.07, 0, TAU); c.fill();
              c.fillStyle = "#1d1a2f";
              c.beginPath(); c.arc(0, -len * 0.86, len * 0.03, 0, TAU); c.fill();
              c.restore();
            }
          }
          var bob = Math.sin(t * 2) * m * 0.008, u = m * 0.01;
          c.strokeStyle = "#ff9f1c"; c.lineWidth = u * 0.7; c.lineCap = "round";
          for (i = -1; i <= 1; i += 2) {
            c.beginPath(); c.moveTo(cx + i * u * 4, cy + u * 13); c.lineTo(cx + i * u * 4, cy + u * 19);
            c.moveTo(cx + i * u * 4 - u * 2.4, cy + u * 20.5); c.lineTo(cx + i * u * 4, cy + u * 19); c.lineTo(cx + i * u * 4 + u * 2.4, cy + u * 20.5); c.stroke();
          }
          c.fillStyle = "#7a4a21"; c.beginPath(); c.ellipse(cx, cy + u * 4 + bob, u * 11, u * 12.5, 0, 0, TAU); c.fill();
          c.fillStyle = "#5e3716"; c.beginPath(); c.ellipse(cx, cy + u * 7 + bob, u * 7, u * 8, 0, 0, TAU); c.fill();
          var hy = cy - u * 11 + bob * 2;
          c.fillStyle = "#8b5a2b"; c.beginPath(); c.arc(cx, hy, u * 6, 0, TAU); c.fill();
          c.fillStyle = "#e4002b"; c.beginPath(); c.ellipse(cx + u * 1.6 + Math.sin(t * 2.2) * u * 0.5, hy + u * 4.8, u * 1.3, u * 3, 0.15 * Math.sin(t * 2.2), 0, TAU); c.fill();
          c.fillStyle = "#ffd23f"; c.beginPath(); c.moveTo(cx - u * 1.8, hy + u * 1.3); c.lineTo(cx + u * 1.8, hy + u * 1.3); c.lineTo(cx, hy + u * 4.6); c.fill();
          var ex = Math.cos(t * 0.8) * u * 0.7, ey = Math.sin(t * 1.1) * u * 0.6;
          for (i = -1; i <= 1; i += 2) {
            c.fillStyle = "#fffdf6"; c.beginPath(); c.arc(cx + i * u * 2.3, hy - u * 1, u * 1.9, 0, TAU); c.fill();
            c.fillStyle = "#1d1a2f"; c.beginPath(); c.arc(cx + i * u * 2.3 + ex, hy - u * 1 + ey, u * 0.85, 0, TAU); c.fill();
          }
        }
      };
    }

    function pieHypnosis() {
      var c, w, h, m;
      return {
        init: function (C, W, H) { c = C; w = W; h = H; m = Math.min(w, h); },
        frame: function (t) {
          var cx = w / 2, cy = h / 2, R = Math.sqrt(w * w + h * h) / 2, step = m * 0.12, zoom = t * 0.1, base = Math.floor(zoom), ph = zoom - base;
          var K = Math.ceil(R / step) + 1, n = 8;
          c.fillStyle = "#2a1206"; c.fillRect(0, 0, w, h);
          for (var k = K; k >= 0; k--) {
            var id = k - base, odd = ((id % 2) + 2) % 2, r = (k + ph) * step, rot = (odd ? 1 : -1) * t * 0.22 + id * 0.6;
            for (var j = 0; j < n; j++) {
              var a0 = rot + j / n * TAU;
              c.fillStyle = j % 2 ? hsl(27 + 9 * Math.sin(t * 0.3 + id), 92, 50 - (((id + j) % 3) + 3) % 3 * 4) : (odd ? "#f6e3b4" : hsl(16 + 6 * Math.sin(t * 0.2 + id), 72, 32));
              c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r, a0, a0 + TAU / n); c.closePath(); c.fill();
            }
            c.strokeStyle = "#c98b3a"; c.lineWidth = step * 0.12;
            c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
          }
          var d = step * (0.42 + 0.05 * Math.sin(t * 1.5));
          c.fillStyle = "#fffdf6"; c.beginPath();
          for (var q = 0; q <= 40; q++) { var qa = q / 40 * TAU, qr = d * (1 + 0.12 * Math.sin(qa * 6 + t * 0.8)); c.lineTo(cx + Math.cos(qa) * qr, cy + Math.sin(qa) * qr); }
          c.fill();
        }
      };
    }

    function plaidMelt() {
      var c, w, h, m;
      return {
        init: function (C, W, H) { c = C; w = W; h = H; m = Math.min(w, h); },
        frame: function (t) {
          var A = m * 0.035, S = m * 0.24, off = (t * 9) % S, dh = 14 * Math.sin(t * 0.15), x, y, i;
          function wy(x, y) { return Math.sin(x * 0.006 + t * 0.6) * A + Math.sin(y * 0.004 - t * 0.4 + x * 0.002) * A * 0.6; }
          function wx(y, x) { return Math.sin(y * 0.007 - t * 0.5) * A + Math.sin(x * 0.005 + t * 0.35 + y * 0.003) * A * 0.6; }
          function hband(y0, th, col) {
            c.fillStyle = col; c.beginPath();
            for (x = -30; x <= w + 30; x += 28) c.lineTo(x, y0 + wy(x, y0));
            for (x = w + 30; x >= -30; x -= 28) c.lineTo(x, y0 + th + wy(x, y0 + th));
            c.fill();
          }
          function vband(x0, th, col) {
            c.fillStyle = col; c.beginPath();
            for (y = -30; y <= h + 30; y += 28) c.lineTo(x0 + wx(y, x0), y);
            for (y = h + 30; y >= -30; y -= 28) c.lineTo(x0 + th + wx(y, x0 + th), y);
            c.fill();
          }
          c.fillStyle = hsl(6 + dh, 72, 34); c.fillRect(0, 0, w, h);
          var BANDS = [[0, 0.34, hsl(150 + dh, 60, 16, 0.55)], [0.11, 0.12, "rgba(10,6,14,.4)"], [0.5, 0.05, hsl(44 + dh, 95, 55, 0.8)], [0.62, 0.025, "rgba(255,248,231,.7)"], [0.8, 0.07, hsl(285 + dh, 70, 45, 0.5)]];
          for (i = 0; i < BANDS.length; i++) for (y = -S + off; y < h + S; y += S) hband(y + BANDS[i][0] * S, BANDS[i][1] * S, BANDS[i][2]);
          for (i = 0; i < BANDS.length; i++) for (x = -S - off; x < w + S; x += S) vband(x + BANDS[i][0] * S, BANDS[i][1] * S, BANDS[i][2]);
        }
      };
    }

    function gourdWarp() {
      var c, w, h, m, P;
      function reset(p, far) { p.x = rnd(-1, 1); p.y = rnd(-1, 1); p.z = far ? 1 : rnd(0.08, 1); p.hu = rnd(-10, 14); p.sp = rnd(-0.8, 0.8); p.odd = Math.random() < 0.15; }
      return {
        init: function (C, W, H) { c = C; w = W; h = H; m = Math.min(w, h); P = []; for (var i = 0; i < 64; i++) { var p = {}; reset(p, false); P.push(p); } },
        frame: function (t, dt) {
          var cx = w / 2, cy = h / 2, R = Math.sqrt(w * w + h * h) / 2, i;
          c.fillStyle = "#160a1e"; c.fillRect(0, 0, w, h);
          for (i = 0; i < 10; i++) {
            var f = (i / 10 + t * 0.05) % 1, r = Math.pow(f, 1.7) * R;
            c.strokeStyle = hsl(25 + i * 9 + t * 8, 85, 40, 0.55 * f); c.lineWidth = 2 + 10 * f;
            c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
          }
          P.sort(function (a, b) { return b.z - a.z; });
          for (i = 0; i < P.length; i++) {
            var p = P[i];
            p.z -= dt * 0.2;
            var sx = cx + p.x / p.z * m * 0.5, sy = cy + p.y / p.z * m * 0.5, s = m * 0.03 / p.z;
            if (p.z < 0.05 || sx < -s * 2 || sx > w + s * 2 || sy < -s * 2 || sy > h + s * 2) { reset(p, true); continue; }
            c.save();
            c.globalAlpha = Math.min(1, (1 - p.z) * 3);
            c.translate(sx, sy); c.rotate(p.sp * t);
            var hue = (p.odd ? 285 : 24) + p.hu + 6 * Math.sin(t * 0.4 + p.hu);
            c.fillStyle = "#3d7a2a"; c.fillRect(-s * 0.12, -s * 1.05, s * 0.24, s * 0.4);
            c.fillStyle = hsl(hue, 95, 42); c.beginPath(); c.ellipse(-s * 0.48, 0, s * 0.5, s * 0.72, 0, 0, TAU); c.ellipse(s * 0.48, 0, s * 0.5, s * 0.72, 0, 0, TAU); c.fill();
            c.fillStyle = hsl(hue + 4, 95, 52); c.beginPath(); c.ellipse(0, 0, s * 0.52, s * 0.8, 0, 0, TAU); c.fill();
            c.restore();
          }
          c.globalAlpha = 1;
        }
      };
    }

    function cranberrySauce() {
      var c, w, h, m, B;
      return {
        init: function (C, W, H) {
          c = C; w = W; h = H; m = Math.min(w, h); B = [];
          var HUES = [345, 355, 335, 42, 22, 300, 348, 30, 320, 12, 50];
          for (var i = 0; i < HUES.length; i++) B.push({ fx: rnd(0.07, 0.19), fy: rnd(0.07, 0.19), px: rnd(0, TAU), py: rnd(0, TAU), r: rnd(0.3, 0.55), hue: HUES[i] });
        },
        frame: function (t) {
          c.globalCompositeOperation = "source-over";
          c.fillStyle = "#1a0410"; c.fillRect(0, 0, w, h);
          c.globalCompositeOperation = "lighter";
          for (var i = 0; i < B.length; i++) {
            var b = B[i], x = w * (0.5 + 0.48 * Math.sin(t * b.fx + b.px)), y = h * (0.5 + 0.48 * Math.sin(t * b.fy + b.py)), r = m * b.r * (1 + 0.15 * Math.sin(t * 0.5 + b.px));
            var hue = b.hue + 15 * Math.sin(t * 0.2 + b.py), g = c.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, hsl(hue, 92, 46, 0.8)); g.addColorStop(0.55, hsl(hue, 92, 40, 0.32)); g.addColorStop(1, hsl(hue, 92, 30, 0));
            c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
          }
          c.globalCompositeOperation = "source-over";
        }
      };
    }


    function blizzardWarp() {
      var c, w, h, m, P;
      function reset(p, far) { p.x = rnd(-1, 1); p.y = rnd(-1, 1); p.z = far ? 1 : rnd(0.06, 1); p.rot = rnd(0, TAU); p.sp = rnd(-1, 1); p.hu = rnd(-25, 90); }
      return {
        init: function (C, W, H) { c = C; w = W; h = H; m = Math.min(w, h); P = []; for (var i = 0; i < 150; i++) { var p = {}; reset(p, false); P.push(p); } c.fillStyle = "#060a22"; c.fillRect(0, 0, w, h); },
        frame: function (t, dt) {
          var cx = w / 2 + Math.sin(t * 0.2) * w * 0.08, cy = h / 2 + Math.cos(t * 0.17) * h * 0.06;
          c.fillStyle = "rgba(6,10,34," + perFrame(0.2, dt).toFixed(3) + ")"; c.fillRect(0, 0, w, h);
          c.lineCap = "round";
          for (var i = 0; i < P.length; i++) {
            var p = P[i];
            p.z -= dt * 0.28; p.rot += p.sp * dt;
            var sx = cx + p.x / p.z * m * 0.5, sy = cy + p.y / p.z * m * 0.5, s = Math.min(m * 0.08, m * 0.011 / p.z);
            if (p.z < 0.04 || sx < -s || sx > w + s || sy < -s || sy > h + s) { reset(p, true); continue; }
            c.strokeStyle = hsl(190 + p.hu + 40 * Math.sin(t * 0.3), 90, 76, Math.min(1, (1 - p.z) * 2.5));
            c.lineWidth = Math.max(1, s * 0.13);
            c.beginPath();
            for (var k = 0; k < 6; k++) {
              var a = p.rot + k * PI / 3, ca = Math.cos(a), sa = Math.sin(a);
              c.moveTo(sx, sy); c.lineTo(sx + ca * s, sy + sa * s);
              if (s > 9) {
                var bx = sx + ca * s * 0.6, by = sy + sa * s * 0.6;
                c.moveTo(bx, by); c.lineTo(bx + Math.cos(a + 0.9) * s * 0.3, by + Math.sin(a + 0.9) * s * 0.3);
                c.moveTo(bx, by); c.lineTo(bx + Math.cos(a - 0.9) * s * 0.3, by + Math.sin(a - 0.9) * s * 0.3);
              }
            }
            c.stroke();
          }
        }
      };
    }

    function twinkleWires() {
      var c, w, h, m, S, stars, bg;
      return {
        init: function (C, W, H) {
          c = C; w = W; h = H; m = Math.min(w, h); S = []; stars = [];
          for (var i = 0; i < 7; i++) S.push({ y: h * (i + 0.5) / 7, f: rnd(3, 7) / w, ph: rnd(0, TAU), amp: h * rnd(0.035, 0.06), sp: rnd(0.3, 0.7) });
          for (i = 0; i < 80; i++) stars.push([rnd(0, w), rnd(0, h), rnd(0, TAU)]);
          bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#071028"); bg.addColorStop(1, "#020510");
        },
        frame: function (t) {
          var PAL = [0, 120, 48, 210, 300, 28], i, x, r = Math.max(4, m * 0.011), gap = Math.max(34, w / 26);
          c.fillStyle = bg; c.fillRect(0, 0, w, h);
          c.fillStyle = "#cfe3ff";
          for (i = 0; i < stars.length; i++) { c.globalAlpha = 0.35 + 0.25 * Math.sin(t * 0.8 + stars[i][2]); c.fillRect(stars[i][0], stars[i][1], 2, 2); }
          c.globalAlpha = 1;
          for (i = 0; i < S.length; i++) {
            var s = S[i];
            var yy = function (x) { return s.y + Math.sin(x * s.f * TAU + t * s.sp + s.ph) * s.amp + Math.sin(x * s.f * TAU * 2.3 - t * 0.2) * s.amp * 0.3; };
            c.strokeStyle = "#0e3b22"; c.lineWidth = 3; c.beginPath();
            for (x = -10; x <= w + 10; x += 16) c.lineTo(x, yy(x));
            c.stroke();
            var j = 0;
            for (x = gap / 2 + (i % 2) * gap / 2; x < w; x += gap, j++) {
              var y = yy(x) + r * 1.3, hue = PAL[(j + i) % 6] + t * 9, b = 0.55 + 0.45 * Math.sin(t * 1.1 + j * 1.7 + i);
              c.fillStyle = hsl(hue, 100, 60, 0.11 * b); c.beginPath(); c.arc(x, y, r * 3.4, 0, TAU); c.fill();
              c.fillStyle = hsl(hue, 100, 60, 0.22 * b); c.beginPath(); c.arc(x, y, r * 1.9, 0, TAU); c.fill();
              c.fillStyle = hsl(hue, 100, 42 + 28 * b); c.beginPath(); c.ellipse(x, y, r * 0.8, r * 1.15, 0, 0, TAU); c.fill();
            }
          }
        }
      };
    }

    function candyCaneSwirl() {
      var c, w, h;
      return {
        init: function (C, W, H) { c = C; w = W; h = H; },
        frame: function (t) {
          var cx = w / 2, cy = h / 2, R = Math.sqrt(w * w + h * h) / 2 * 1.05, N = 16, rot = t * 0.17, tw = 1.5 * Math.sin(t * 0.17) + 0.5 * Math.sin(t * 0.31);
          function ang(i, s) { return rot + i / N * TAU + tw * s + 0.1 * Math.sin(s * 6 - t); }
          c.fillStyle = "#fffdf6"; c.fillRect(0, 0, w, h);
          for (var i = 0; i < N; i += 2) {
            c.fillStyle = (i / 2) % 2 ? hsl(146 + 8 * Math.sin(t * 0.2), 85, 30) : hsl(350 + 8 * Math.sin(t * 0.23), 95, 46);
            var wd = (i / 2) % 2 ? 0.55 : 1, s, a;
            c.beginPath();
            for (s = 0; s <= 1.001; s += 0.04) { a = ang(i, s); c.lineTo(cx + Math.cos(a) * s * R, cy + Math.sin(a) * s * R); }
            for (s = 1; s >= -0.001; s -= 0.04) { a = ang(i + wd, s); c.lineTo(cx + Math.cos(a) * s * R, cy + Math.sin(a) * s * R); }
            c.fill();
          }
        }
      };
    }

    function kaleidoflake() {
      var c, w, h, m, pens;
      return {
        init: function (C, W, H) {
          c = C; w = W; h = H; m = Math.min(w, h);
          pens = [{ fr: 0.37, fa: 0.53, p: 0 }, { fr: 0.23, fa: 0.41, p: 2 }, { fr: 0.61, fa: 0.29, p: 4 }];
          c.fillStyle = "#050818"; c.fillRect(0, 0, w, h);
        },
        frame: function (t, dt) {
          var cx = w / 2, cy = h / 2, R = Math.max(w, h) * 0.5;
          c.fillStyle = "rgba(5,8,24," + perFrame(0.004, dt).toFixed(4) + ")"; c.fillRect(0, 0, w, h);
          c.lineCap = "round";
          for (var i = 0; i < pens.length; i++) {
            var pen = pens[i], r = R * (0.06 + 0.94 * (0.5 + 0.5 * Math.sin(t * pen.fr + pen.p))), a = (PI / 6) * (0.5 + 0.5 * Math.sin(t * pen.fa + pen.p * 1.3));
            var x = r * Math.cos(a), y = r * Math.sin(a);
            if (pen.x != null) {
              c.strokeStyle = hsl(195 + 70 * Math.sin(t * 0.11 + pen.p) + pen.p * 18, 95, 70, 0.9);
              c.lineWidth = 1.5 + 2.5 * r / R;
              for (var k = 0; k < 6; k++) for (var mir = -1; mir <= 1; mir += 2) {
                c.save(); c.translate(cx, cy); c.rotate(k * PI / 3 + t * 0.03); c.scale(1, mir);
                c.beginPath(); c.moveTo(pen.x, pen.y); c.lineTo(x, y); c.stroke();
                c.restore();
              }
            }
            pen.x = x; pen.y = y;
          }
        }
      };
    }

    function auroraPines() {
      var c, w, h, m, trees, stars, snow, sky;
      return {
        init: function (C, W, H) {
          c = C; w = W; h = H; m = Math.min(w, h); trees = []; stars = []; snow = [];
          for (var x = -20; x < w + 30; x += rnd(16, 38)) trees.push({ x: x, hg: h * rnd(0.07, 0.2), wd: m * rnd(0.03, 0.055) });
          for (var i = 0; i < 90; i++) stars.push([rnd(0, w), rnd(0, h * 0.7), rnd(0, TAU)]);
          for (i = 0; i < 110; i++) snow.push({ x: rnd(0, w), y: rnd(0, h), v: h * rnd(0.03, 0.08), ph: rnd(0, TAU), r: rnd(1, 2.6) });
          sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#030615"); sky.addColorStop(1, "#0b1840");
        },
        frame: function (t, dt) {
          var i, x, HUES = [140, 165, 290, 190];
          c.globalCompositeOperation = "source-over";
          c.fillStyle = sky; c.fillRect(0, 0, w, h);
          c.fillStyle = "#e8f0ff";
          for (i = 0; i < stars.length; i++) { c.globalAlpha = 0.45 + 0.3 * Math.sin(t * 0.8 + stars[i][2]); c.fillRect(stars[i][0], stars[i][1], 2, 2); }
          c.globalAlpha = 1;
          c.globalCompositeOperation = "lighter";
          for (var k = 0; k < 4; k++) {
            var hue = HUES[k] + 25 * Math.sin(t * 0.1 + k), top = [], g = c.createLinearGradient(0, h * 0.05, 0, h * 0.7);
            g.addColorStop(0, hsl(hue, 90, 62, 0)); g.addColorStop(0.25, hsl(hue, 90, 58, 0.5)); g.addColorStop(1, hsl(hue + 40, 90, 45, 0));
            c.fillStyle = g; c.beginPath();
            for (x = -20; x <= w + 20; x += 14) {
              var y = h * (0.1 + 0.08 * k) + h * 0.07 * Math.sin(x * 0.005 * (1 + k * 0.3) + t * (0.25 + 0.06 * k) + k * 2) + h * 0.03 * Math.sin(x * 0.013 - t * 0.4 + k);
              top.push(y); c.lineTo(x, y);
            }
            for (x = w + 20, i = top.length - 1; i >= 0; x -= 14, i--) c.lineTo(x, top[i] + h * 0.3 * (0.7 + 0.3 * Math.sin(x * 0.01 + t * 0.3 + k)));
            c.fill();
          }
          c.globalCompositeOperation = "source-over";
          c.fillStyle = "#f4f8ff";
          for (i = 0; i < snow.length; i++) {
            var s = snow[i];
            s.y += s.v * dt; s.x += Math.sin(t * 0.6 + s.ph) * 12 * dt;
            if (s.y > h) { s.y = -4; s.x = rnd(0, w); }
            c.globalAlpha = 0.75; c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.fill();
          }
          c.globalAlpha = 1;
          c.fillStyle = "#04080f";
          c.beginPath(); c.moveTo(0, h);
          for (x = 0; x <= w + 20; x += 20) c.lineTo(x, h * 0.93 + Math.sin(x * 0.004) * h * 0.02);
          c.lineTo(w, h); c.fill();
          for (i = 0; i < trees.length; i++) {
            var tr = trees[i], by = h * 0.94;
            for (var q = 0; q < 3; q++) {
              var ty = by - tr.hg * (0.25 + q * 0.25), wd = tr.wd * (1 - q * 0.25);
              c.beginPath(); c.moveTo(tr.x - wd, ty); c.lineTo(tr.x + wd, ty); c.lineTo(tr.x, ty - tr.hg * 0.5); c.fill();
            }
            c.fillRect(tr.x - tr.wd * 0.12, by - tr.hg * 0.3, tr.wd * 0.24, tr.hg * 0.3);
          }
        }
      };
    }

    function ornamentDrift() {
      var c, w, h, m, O, bg;
      return {
        init: function (C, W, H) {
          c = C; w = W; h = H; m = Math.min(w, h); O = [];
          var n = Math.round(Math.min(26, Math.max(12, w * h / 60000)));
          for (var i = 0; i < n; i++) { var z = rnd(0.5, 1); O.push({ x: rnd(0, w), y: rnd(0, h), z: z, r: m * 0.065 * z, vy: m * rnd(0.012, 0.03) * z, ph: rnd(0, TAU), hue: pick([0, 120, 48, 200, 300, 28]), pat: (Math.random() * 3) | 0 }); }
          O.sort(byZ);
          bg = c.createLinearGradient(0, 0, w * 0.3, h); bg.addColorStop(0, "#07301f"); bg.addColorStop(1, "#03130d");
        },
        frame: function (t, dt) {
          c.fillStyle = bg; c.fillRect(0, 0, w, h);
          c.strokeStyle = "rgba(120,220,150,.06)"; c.lineWidth = m * 0.03;
          var gap = m * 0.14, off = (t * 10) % gap, x;
          c.beginPath();
          for (x = -h + off; x < w; x += gap) { c.moveTo(x, 0); c.lineTo(x + h, h); }
          c.stroke();
          for (var i = 0; i < O.length; i++) {
            var o = O[i], r = o.r;
            o.y -= o.vy * dt;
            if (o.y < -r * 4) { o.y = h + r * 4; o.x = rnd(0, w); }
            var hue = o.hue + t * 14;
            c.save();
            c.translate(o.x + Math.sin(t * 0.5 + o.ph) * m * 0.03, o.y); c.rotate(0.22 * Math.sin(t * 1.2 + o.ph));
            c.strokeStyle = "rgba(255,210,63,.6)"; c.lineWidth = Math.max(1, r * 0.05);
            c.beginPath(); c.moveTo(0, -r * 1.2); c.lineTo(0, -r * 3); c.stroke();
            c.fillStyle = "#e0b73a"; c.fillRect(-r * 0.22, -r * 1.22, r * 0.44, r * 0.3);
            var g = c.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.05, 0, 0, r);
            g.addColorStop(0, hsl(hue, 95, 82)); g.addColorStop(0.45, hsl(hue, 92, 50)); g.addColorStop(1, hsl(hue + 25, 90, 24));
            c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
            c.strokeStyle = "rgba(255,253,246,.6)"; c.fillStyle = "rgba(255,253,246,.75)"; c.lineWidth = r * 0.09;
            if (o.pat === 1) { c.beginPath(); c.ellipse(0, r * 0.05, r * 0.97, r * 0.28, 0, 0, PI); c.stroke(); }
            else if (o.pat === 2) { for (var d = 0; d < 5; d++) { c.beginPath(); c.arc(Math.cos(d / 5 * TAU + t * 0.3) * r * 0.55, Math.sin(d / 5 * TAU + t * 0.3) * r * 0.55, r * 0.09, 0, TAU); c.fill(); } }
            c.restore();
          }
        }
      };
    }

    function quilt(kind) {
      var c, w, h, m;
      var F = [[352, 85, 42], [145, 70, 28], [42, 80, 90], [44, 92, 55], [160, 60, 14], [215, 60, 22]];
      function fab(n, wv, dl) { var f = F[((n % F.length) + F.length) % F.length]; return hsl(f[0] + (wv || 0), f[1], f[2] + (dl || 0)); }
      function tri(a, b, d, e, f, g) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.lineTo(f, g); c.fill(); }
      function dot(x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
      var BLOCK = {
        stars: function (i, j, t, wv) {
          var p = (i + j) & 1, k;
          c.fillStyle = fab(2, wv * 0.3); c.fillRect(-0.5, -0.5, 1, 1);
          c.fillStyle = fab(p ? 0 : 1, wv);
          for (k = 0; k < 4; k++) { c.rotate(PI / 2); tri(-0.25, -0.5, -0.25, -0.25, 0, -0.25); tri(0.25, -0.5, 0.25, -0.25, 0, -0.25); }
          c.fillRect(-0.25, -0.25, 0.5, 0.5);
          c.fillStyle = fab(p ? 1 : 0, wv); for (k = 0; k < 4; k++) { c.rotate(PI / 2); c.fillRect(-0.5, -0.5, 0.25, 0.25); }
          c.rotate((p ? 1 : -1) * t * 0.4); c.fillStyle = fab(3, wv); c.fillRect(-0.13, -0.13, 0.26, 0.26);
        },
        cabin: function (i, j, t, wv) {
          c.rotate((((i + 2 * j) % 4) + 4) % 4 * PI / 2);
          for (var k = 4; k >= 1; k--) {
            var hh = 0.1 + k * 0.1, roll = 30 * Math.sin(t * 0.8 - k * 0.9 + i + j);
            c.fillStyle = fab((k + i + j) % 2 ? 0 : 1, wv + roll, -k * 2); tri(-hh, -hh, hh, -hh, -hh, hh);
            c.fillStyle = fab(k % 2 ? 2 : 3, wv + roll * 0.4); tri(hh, hh, hh, -hh, -hh, hh);
          }
          c.fillStyle = fab(3, wv); c.fillRect(-0.1, -0.1, 0.2, 0.2);
        },
        pinwheels: function (i, j, t, wv) {
          c.fillStyle = fab(2, wv * 0.3); c.fillRect(-0.5, -0.5, 1, 1);
          c.rotate(((i + j) & 1 ? 1 : -1) * t * 0.35); c.scale(0.7, 0.7);
          for (var k = 0; k < 4; k++) {
            c.rotate(PI / 2);
            c.fillStyle = fab((k + i) % 2 ? 0 : 1, wv); tri(0, 0, 0, -0.5, 0.5, -0.5);
            c.fillStyle = fab(3, wv, (k % 2) * 8); tri(0, 0, 0.5, -0.5, 0.5, 0);
          }
          c.fillStyle = fab(2); dot(0, 0, 0.07);
        },
        geese: function (i, j, t, wv) {
          c.fillStyle = fab(2, wv * 0.3); c.fillRect(-0.5, -0.5, 1, 1);
          c.rotate(j & 1 ? PI / 2 : -PI / 2);
          c.fillStyle = fab((i + j) % 2 ? 0 : 1, wv); tri(-0.5, 0.5, 0.5, 0.5, 0, 0);
          c.fillStyle = fab((i + j) % 2 ? 3 : 0, wv, 4); tri(-0.5, 0, 0.5, 0, 0, -0.5);
        },
        trees: function (i, j, t, wv) {
          if ((i + j) & 1) {
            c.fillStyle = fab(5); c.fillRect(-0.5, -0.5, 1, 1);
            c.fillStyle = "#6b4423"; c.fillRect(-0.06, 0.28, 0.12, 0.14);
            c.fillStyle = fab(1, wv, 8); tri(0, -0.4, -0.2, -0.15, 0.2, -0.15); tri(0, -0.27, -0.28, 0.08, 0.28, 0.08); tri(0, -0.1, -0.36, 0.3, 0.36, 0.3);
            var O = [[-0.08, -0.2], [0.1, -0.02], [-0.14, 0.02], [0.02, 0.2], [0.2, 0.22], [-0.22, 0.24]];
            for (var n = 0; n < O.length; n++) { c.fillStyle = hsl(n * 60 + t * 40 + i * 50 + j * 80, 100, 62, 0.6 + 0.4 * Math.sin(t * 1.3 + n * 1.9 + i)); dot(O[n][0], O[n][1], 0.035); }
            c.fillStyle = fab(3, 0, 10); dot(0, -0.4, 0.05);
          } else {
            var q = (((i - j) / 2) | 0) & 1;
            c.fillStyle = fab(q ? 0 : 3, wv); c.fillRect(-0.5, -0.5, 1, 1);
            c.fillStyle = fab(q ? 2 : 1, wv); c.fillRect(-0.08, -0.5, 0.16, 1); c.fillRect(-0.5, -0.08, 1, 0.16);
            c.fillStyle = fab(q ? 3 : 0, wv, 6); dot(-0.1, 0, 0.1); dot(0.1, 0, 0.1); dot(0, 0, 0.06);
          }
        }
      };
      return {
        init: function (C, W, H) { c = C; w = W; h = H; m = Math.min(w, h); },
        frame: function (t) {
          var S = m * 0.24, R = Math.sqrt(w * w + h * h) / 2 * 1.05, ox = t * S * 0.07, oy = t * S * 0.045, draw = BLOCK[kind];
          c.fillStyle = fab(4); c.fillRect(0, 0, w, h);
          c.save();
          c.translate(w / 2, h / 2); c.rotate(0.06 * Math.sin(t * 0.21));
          var z = 1.08 + 0.06 * Math.sin(t * 0.33); c.scale(z, z);
          for (var j = Math.floor((oy - R) / S); j <= Math.ceil((oy + R) / S); j++) {
            var rx = ox + (kind === "geese" ? (j & 1 ? 1 : -1) * t * S * 0.12 : 0);
            for (var i = Math.floor((rx - R) / S); i <= Math.ceil((rx + R) / S); i++) {
              var puff = 0.93 + 0.035 * Math.sin(t * 1.1 + i * 1.3 + j * 0.8);
              c.save();
              c.translate(i * S - rx, j * S - oy); c.scale(S * puff, S * puff);
              c.save(); draw(i, j, t, 22 * Math.sin(t * 0.5 + i * 0.7 + j * 0.9)); c.restore();
              c.strokeStyle = "rgba(255,248,231,.75)"; c.lineWidth = 0.012; c.setLineDash([0.04, 0.03]);
              c.strokeRect(-0.455, -0.455, 0.91, 0.91); c.setLineDash([]);
              c.restore();
            }
          }
          c.restore();
        }
      };
    }

    function d(id, name, months, res, still, make, warm) {
      return { id: id, name: name, kind: "2d", seasonal: true, months: months, res: res, still: still, warm: warm, make: make };
    }
    function q(kind) { return function () { return quilt(kind); }; }
    return [
      d("leaf-storm", "Leaf Storm", [11], 0.75, 8, leafStorm),
      d("turkey-disco", "Turkey Disco", [11], 0.75, 3, turkeyDisco),
      d("pie-hypnosis", "Pie Hypnosis", [11], 0.75, 3, pieHypnosis),
      d("plaid-melt", "Plaid Melt", [11], 0.6, 3, plaidMelt),
      d("gourd-warp", "Gourd Warp", [11], 0.75, 5, gourdWarp),
      d("cranberry-sauce", "Cranberry Sauce", [11], 0.5, 3, cranberrySauce),
      d("blizzard-warp", "Blizzard Warp", [], 0.75, 6, blizzardWarp),
      d("twinkle-wires", "Twinkle Wires", [], 0.75, 3, twinkleWires),
      d("candy-cane-swirl", "Candy Cane Swirl", [], 0.75, 3, candyCaneSwirl),
      d("kaleidoflake", "Kaleidoflake", [], 0.75, 40, kaleidoflake, 30),
      d("aurora-pines", "Aurora Pines", [], 0.6, 5, auroraPines),
      d("ornament-drift", "Ornament Drift", [], 0.75, 5, ornamentDrift),
      d("quilt-stars", "Quilt: Sawtooth Stars", [12], 0.75, 4, q("stars")),
      d("quilt-cabin", "Quilt: Log Cabin", [12], 0.75, 4, q("cabin")),
      d("quilt-pinwheels", "Quilt: Pinwheels", [12], 0.75, 4, q("pinwheels")),
      d("quilt-geese", "Quilt: Flying Geese", [12], 0.75, 4, q("geese")),
      d("quilt-trees", "Quilt: Tree Farm", [12], 0.75, 4, q("trees"))
    ];
  })();
  SEASONAL.forEach(function (d) { LIST.push(d); });

  // Month (1 to 12) -> the seasonal set that takes turns with the main cycle that month.
  var SETS = {
    11: { name: "Fall", ids: ["leaf-storm", "turkey-disco", "pie-hypnosis", "plaid-melt", "gourd-warp", "cranberry-sauce"] },
    12: { name: "Winter quilts", ids: ["quilt-stars", "quilt-cabin", "quilt-pinwheels", "quilt-geese", "quilt-trees"] }
  };

  var BY_ID = {};
  LIST.forEach(function (d) { BY_ID[d.id] = d; });

  // ---------------------------------------------------------------------------------------
  // Painters: one running copy of a background, drawn onto a 2D context of W x H.
  // ---------------------------------------------------------------------------------------
  function painter(id, W, H, opts) {
    var def = BY_ID[id];
    if (!def || (def.wait && def.wait())) return null; // a catalog picture not yet fetched and checked
    opts = opts || {};
    var t = def.kind === "gl" ? rnd(0, 120) : 0;
    var self = { id: id, name: def.name, kind: def.kind, seasonal: !!def.seasonal };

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
      if (inst && inst.dispose) inst.dispose();
      var k = Math.min(res, 1280 / Math.max(W, H));
      buf.width = Math.max(16, Math.round(W * k));
      buf.height = Math.max(16, Math.round(H * k));
      inst = def.make();
      inst.init(bctx, buf.width, buf.height);
      t = 0;
      // Run a few seconds up front, so trails and particles are already on screen.
      for (var i = 0, n = Math.round((warm || 2) * 30); i < n; i++) { t += 1 / 30; inst.frame(t, 1 / 30); }
    }
    self.resize = function (w, h) { W = w; H = h; start(def.warm || 2); };
    start(def.warm || 2);
    self.paint = function (ctx, dt, alpha) {
      t += dt;
      if (dt > 0) inst.frame(t, dt);
      ctx.globalAlpha = alpha;
      ctx.drawImage(buf, 0, 0, W, H);
      ctx.globalAlpha = 1;
      return true;
    };
    self.still = function (ctx) { start(def.still || 6); return self.paint(ctx, 0, 1); };
    self.dispose = function () { if (inst && inst.dispose) inst.dispose(); inst = null; buf.width = buf.height = 1; };
    return self;
  }

  function hasGL() { var G = sharedGL(); return !!(G && !G.lost); }

  function prefersReduced() {
    return !!(win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  // ---------------------------------------------------------------------------------------
  // Options, from the script tag that loaded this file
  // ---------------------------------------------------------------------------------------
  var VERSION = "0.16.2";
  var root = doc.documentElement;
  var me = doc.currentScript;
  if (!me) {
    var all = doc.getElementsByTagName("script");
    for (var si = all.length - 1; si >= 0; si--) if (/weirdmode/.test(all[si].src || "")) { me = all[si]; break; }
  }
  function opt(n) { return me && me.getAttribute ? me.getAttribute(n) : null; }
  var SWITCH = opt("data-switch") || "on";
  if (SWITCH !== "off" && SWITCH !== "weird-only" && SWITCH !== "controls") SWITCH = "on";
  // data-switch-style: "modes" (Light, Dark, Weird hexes, the default), "toggle" (one mode button) or "segments" (Normal | Weird).
  // The face, and the two words, as options. A page that names a toggle face or label and no style keeps the toggle.
  function swStyle(v) { return v === "segments" || v === "toggle" ? v : "modes"; }
  function faceSet(el) { return el.hasAttribute("data-toggle-face") || el.hasAttribute("data-toggle-on-label") || el.hasAttribute("data-toggle-off-label"); }
  var SW_NAMED = swStyle(opt("data-switch-style")) === opt("data-switch-style");
  var SW_STYLE = !SW_NAMED && me && me.hasAttribute && faceSet(me) ? "toggle" : swStyle(opt("data-switch-style"));
  // data-schemes: "both" (Light and Dark), "one" (the page's own look and Weird) or auto (judged; SCHEMES, null until then).
  var SCHEMES_OPT = opt("data-schemes"), SCHEMES = null;
  function faceName(v) { return v === "emoji" || v === "both" || v === "hex" ? v : "words"; }
  var FACE = faceName(opt("data-toggle-face"));
  // data-title-skip="19,7": title styles never chosen (ignored when it would leave none; set after NSTYLES is known).
  var SKIP_RAW = opt("data-title-skip");
  var POSITION = opt("data-switch-position") || "bottom-right";
  if (!/^(top|bottom)-(left|right)$/.test(POSITION)) POSITION = "bottom-right";
  // data-switch-offset="16" or "12 24" (x then y, px): how far the floating switch sits in from its corner (default 12).
  // The CSS variables --weirdmode-switch-x and --weirdmode-switch-y on the root win. Ignored while docked in the ticker strip.
  var OFFSET = (opt("data-switch-offset") || "").replace(/^\s+|\s+$/g, "").split(/[\s,]+/);
  var OFF_X = parseFloat(OFFSET[0]), OFF_Y = OFFSET.length > 1 ? parseFloat(OFFSET[1]) : OFF_X;
  OFF_X = OFF_X >= 0 && OFF_X < 2000 ? OFF_X : 12; OFF_Y = OFF_Y >= 0 && OFF_Y < 2000 ? OFF_Y : 12;
  function cornerPos(hs, docked) {
    var v = POSITION.split("-");
    function e(axis, n, edge) { return "max(" + (docked ? "12px" : "var(--weirdmode-switch-" + axis + "," + n + "px)") + ",env(safe-area-inset-" + edge + ",0px))"; }
    hs.setProperty(v[0], e("y", OFF_Y, v[0]), "important");
    hs.setProperty(v[1], e("x", OFF_X, v[1]), "important");
  }
  var LAYER = opt("data-layer") || "behind";
  if (LAYER !== "over") LAYER = "behind";
  var PAUSE = opt("data-pause") || null;
  var REMEMBER = opt("data-remember") !== "off";
  var START = opt("data-start") === "weird" ? "weird" : "normal";
  // The light/dark verdict, forced by the page or judged (null until first judged).
  var THEME = opt("data-theme");
  if (THEME !== "light" && THEME !== "dark") THEME = null;
  // The attribute the Light and Dark hexes set on <html> (never stored, never set at load); "off": none.
  var SCHEME_ATTR = opt("data-scheme-attribute");
  // Never the library's own state attributes (data-weirdmode, data-weirdmode-*).
  if (SCHEME_ATTR !== "off" && (!/^data-[a-z0-9-]{1,40}$/.test(SCHEME_ATTR || "") || /^data-weirdmode(-|$)/.test(SCHEME_ATTR))) SCHEME_ATTR = "data-theme";
  // A CSS selector list, or null. One the browser cannot parse is ignored, never thrown.
  function validSelector(s) {
    if (typeof s !== "string") return null;
    s = s.replace(/^\s+|\s+$/g, "");
    if (!s || /\/\*|[{}<;]/.test(s)) return null;
    try { doc.createDocumentFragment().querySelector(s); } catch (e) { return null; }
    return s;
  }
  var PANEL = validSelector(opt("data-panel"));
  var CAT_ATTR = opt("data-catalog");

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
  var urlBg = wantBg; // asked for in the address, for the one console note when WebGL is missing
  if (!wantBg) { var savedBg = load(BG_KEY); if (savedBg && BY_ID[savedBg]) wantBg = savedBg; }

  var saved = load(KEY);
  // A mode in the address applies to this page view only: the saved choice is left alone, so a
  // shared link never changes the visitor's own setting. Switching on the page saves as usual.
  var mode = fromUrl ? fromUrl[1] : (saved === "weird" || saved === "normal") ? saved : START;

  // Seconds between automatic changes: fixed if the page or URL asks, else 30 to 45.
  var INTERVAL = parseFloat((/[?&]weirdmode-interval=([0-9.]+)/.exec(search) || [])[1] || opt("data-interval") || "");
  INTERVAL = INTERVAL >= 1 ? INTERVAL : 0;
  var holding = load(HOLD_KEY) === "1";

  // Parts of Weird a reader turned off, and choices pinned in the pickers.
  var PARTS_KEY = "weirdmode.parts", PINS_KEY = "weirdmode.pins";
  var PART_NAMES = ["backgrounds", "seasonal", "titles", "taglines", "pictures", "ticker", "scenes"];
  var OFF = {}, PINS = {};
  (function () {
    var off = null, p = null;
    try { off = JSON.parse(load(PARTS_KEY) || "null"); p = JSON.parse(load(PINS_KEY) || "null"); } catch (e) {}
    if (off && off.length) for (var i = 0; i < off.length; i++) if (PART_NAMES.indexOf(off[i]) >= 0 || isCatPart(off[i])) OFF[off[i]] = true;
    if (p && typeof p === "object") {
      if (parseInt(p.titles, 10) >= 1) PINS.titles = parseInt(p.titles, 10);
      if (typeof p.taglines === "string") PINS.taglines = p.taglines;
      if (typeof p.pictures === "string") PINS.pictures = p.pictures;
      for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k) && isCatPart(k) && typeof p[k] === "string" && p[k]) PINS[k] = p[k];
    }
  })();

  // Packs narrow each part of Weird to things that belong together: existing backgrounds and title
  // styles, and taglines and ticker lines of their own. Catalog pictures join by tag (the name).
  // The controls say "Themes"; in this file "theme" means the light or dark look.
  var PACKS_LABEL = "Themes", PACK_KEY = "weirdmode.pack";
  var PACKS = {
    holiday: { label: "Holiday", emoji: "\uD83C\uDF84",
      backgrounds: ["blizzard-warp", "twinkle-wires", "candy-cane-swirl", "kaleidoflake", "aurora-pines", "ornament-drift",
        "quilt-stars", "quilt-cabin", "quilt-pinwheels", "quilt-geese", "quilt-trees"],
      titles: [4, 8, 9, 14, 19],
      taglines: ["Happy holidays. The background is wearing a sweater.", "Now with seasonal levels of sparkle.",
        "Snow is falling. The buttons still work.", "Out with the old year, in with the wobble.", "Warm cocoa for your web page."],
      ticker: ["Happy holidays from weirdmode", "Snow on the screen, never in your boots", "Eleven winter backgrounds, no shoveling",
        "Normal still puts every page back, even in December", "Happy New Year from the wobble department"] }
  };
  // "" is All. An unknown name is All, with one line in the console.
  function packName(n) {
    n = n == null ? "" : String(n);
    if (n === "" || n === "all" || own(PACKS, n)) return n === "all" ? "" : n;
    if (win.console && console.info) console.info('weirdmode: no pack named "' + n.slice(0, 40) + '"; showing All');
    return "";
  }
  var PACK = load(PACK_KEY);
  PACK = packName(PACK !== null ? PACK : opt("data-pack"));
  function packList(k) { return PACK ? PACKS[PACK][k] : null; }

  // A per-type catalog part or pin name: "catalog:<type>".
  function isCatPart(n) { return typeof n === "string" && /^catalog:[a-z][a-z0-9-]{0,23}$/.test(n); }

  function param(name) {
    var m = new RegExp("[?&]" + name + "=([^&#]*)").exec(search);
    if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch (e) { return null; }
  }

  // The seasonal layer: off unless the script tag says data-seasonal="on". In a month with a
  // set, a seasonal background takes a turn after each one from the main cycle.
  var SEASONAL_ON = opt("data-seasonal") === "on";
  var SEASON_MONTH = parseInt(param("weirdmode-season"), 10);
  if (!(SEASON_MONTH >= 1 && SEASON_MONTH <= 12)) SEASON_MONTH = new Date().getMonth() + 1;
  var SEASON_WANT = param("weirdmode-seasonal");
  if (!(SEASON_WANT && BY_ID[SEASON_WANT] && BY_ID[SEASON_WANT].seasonal)) SEASON_WANT = null;
  var SEASON_ONLY = param("weirdmode-seasonal-only") === "1";
  var SEASON_TURN = parseFloat(param("weirdmode-seasonal-interval") || "");
  SEASON_TURN = SEASON_TURN >= 1 ? SEASON_TURN : 0;
  var SEASON_IDS = [];
  if (SEASONAL_ON || SEASON_WANT) {
    SEASON_IDS = (SETS[SEASON_MONTH] ? SETS[SEASON_MONTH].ids : []).filter(function (id) { return BY_ID[id]; });
    for (var sj = SEASON_IDS.length - 1; sj > 0; sj--) { var sk = (Math.random() * (sj + 1)) | 0, st = SEASON_IDS[sj]; SEASON_IDS[sj] = SEASON_IDS[sk]; SEASON_IDS[sk] = st; }
    if (SEASON_WANT) { SEASON_IDS = SEASON_IDS.filter(function (id) { return id !== SEASON_WANT; }); SEASON_IDS.unshift(SEASON_WANT); }
  }

  // Titles, taglines and pictures change together every ROTATE seconds (default 12).
  var ROTATE = parseFloat(param("weirdmode-rotate") || opt("data-rotate") || "");
  ROTATE = ROTATE >= 0.5 ? ROTATE : 12;
  var FONTS = opt("data-fonts") !== "off";

  function mark() { root.setAttribute("data-weirdmode", mode); }
  mark();

  var ready = false;

  // ---------------------------------------------------------------------------------------
  // Page features, all opt-in by attribute, all active only in Weird:
  //   [data-weirdmode-title]     drawn in one of nineteen title styles
  //   [data-weirdmode-taglines]  text rotates through a list
  //   img[data-weirdmode-images] steps through pictures; click or Enter for the next
  //   [data-weirdmode-ticker]    becomes a scrolling strip at the bottom of the window
  //   [data-weirdmode-only]      shown in one mode only
  // Titles, taglines and pictures change together, on one shared timer. In Normal every
  // element is put back exactly as it was: no style, no timer, no extra attribute.
  // ---------------------------------------------------------------------------------------
  var DISPLAY = 'Impact,"Arial Black","Helvetica Neue",system-ui,sans-serif';
  var PIXEL = '"Courier New",ui-monospace,monospace';
  var SCRIPT = '"Brush Script MT","Snell Roundhand","Segoe Script",cursive';
  var ROUND = '"Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
  // [font, fallback, color, stroke, shadow, accent color, extra]. Sizes are in em, so a
  // style scales with whatever size the page gives its title.
  var TITLE_STYLES = [
    ["Bungee", DISPLAY, "#7bafd4", ".054em #1d1a2f", ".07em .07em 0 #1d1a2f,.14em .14em 0 #ff3ea5", "#ff3ea5"],
    ["Press Start 2P", PIXEL, "#39ff14", ".036em #000", ".07em .07em 0 #000", "#ff4fd8", "letter-spacing:-.02em;"],
    ["Creepster", DISPLAY, "#b6ff3b", ".054em #2a0033", "0 .11em 0 #2a0033", "#ff7b00", "letter-spacing:.03em;"],
    ["Bangers", DISPLAY, "#fff", ".054em #000", ".09em .09em 0 #e4002b", "#7bafd4", "letter-spacing:.04em;"],
    ["Pacifico", SCRIPT, "#ffe3f1", ".054em #5b1a8a", ".07em .07em 0 #5b1a8a", "#ff5fa2"],
    ["Monoton", DISPLAY, "#00f0ff", "0 transparent", ".054em .054em 0 #10002b,0 0 .14em #00f0ff", "#ff2bd6"],
    ["Shrikhand", DISPLAY, "#ff9f1c", ".054em #3d0c02", ".09em .09em 0 #3d0c02", "#2ec4b6"],
    ["Titan One", ROUND, "#7df9ff", ".054em #002a5c", "0 .09em 0 #002a5c,0 .16em 0 #ff5aa5", "#7bafd4"],
    ["Fredericka the Great", DISPLAY, "#fff8e7", ".027em #1d1a2f", ".054em .054em 0 #1d1a2f", "#7bafd4"],
    ["Righteous", ROUND, "#c77dff", ".054em #10002b", ".09em .09em 0 #10002b", "#72efdd"],
    ["Lobster", SCRIPT, "#ff5d73", ".054em #3a0ca3", ".07em .07em 0 #3a0ca3", "#7bafd4"],
    ["Rubik Glitch", DISPLAY, "#fff", ".036em #000", "-.07em 0 0 #ff0055,.07em 0 0 #00e5ff", "#00ffd5"],
    ["Bungee Shade", DISPLAY, "#7bafd4", "0 transparent", ".054em .054em 0 #1d1a2f", "#ff006e"],
    ["Chewy", ROUND, "#a0ff6e", ".054em #213a00", ".07em .07em 0 #213a00", "#ff8fab"],
    ["Faster One", DISPLAY, "#ff3c38", ".036em #1d1a2f", ".11em .054em 0 #1d1a2f", "#7bafd4"],
    ["Rampart One", ROUND, "#fff", "0 transparent", ".07em .07em 0 #240046", "#c77dff"],
    ["Silkscreen", PIXEL, "#fefae0", ".036em #000", ".07em .07em 0 #3a86ff,.14em .14em 0 #000", "#ff6b4a"],
    ["Fascinate", DISPLAY, "#f72585", ".054em #1d1a2f", ".09em .09em 0 #4cc9f0", "#4cc9f0"],
    ["Rubik Moonrocks", DISPLAY, "#e0e1dd", ".036em #0d1b2a", ".09em .09em 0 #0d1b2a", "#ffb703"]
  ];
  var NSTYLES = TITLE_STYLES.length;
  var FONT_URL = "https://fonts.googleapis.com/css2?" + TITLE_STYLES.map(function (s) { return "family=" + s[0].replace(/ /g, "+"); })
    .concat(["family=Lilita+One", "family=Nunito:wght@600;800"]).join("&") + "&display=swap";

  var W8 = "html[data-weirdmode=weird] ";
  var FEATURES_CSS = (function () {
    var T = W8 + "[data-weirdmode-title][data-weirdmode-style", out = [
      T + "]{paint-order:stroke fill;font-weight:400!important;font-style:normal;overflow-wrap:anywhere;line-height:1.15;" +
        "-webkit-text-stroke:var(--wm-stroke);text-shadow:var(--wm-shadow)}",
      T + "] [data-weirdmode-title-accent]{color:var(--wm-accent)!important}",
      W8 + "[data-weirdmode-only=normal]{display:none!important}",
      W8 + "img[data-weirdmode-images]:not([data-weirdmode-click=off]){cursor:pointer}",
      W8 + "img[data-weirdmode-images]:focus-visible{outline:3px solid #3f7dff;outline-offset:3px}",
      W8 + "img[data-weirdmode-tilt]{box-sizing:border-box;border:3px solid #1d1a2f;border-radius:18px;background:#fffdf6;" +
        "box-shadow:4px 4px 0 #1d1a2f;transform:rotate(-4deg)}",
      "@media (prefers-reduced-motion: no-preference){" + W8 + "img[data-weirdmode-tilt]{transition:transform .25s ease}" +
        W8 + "img[data-weirdmode-tilt]:hover," + W8 + "img[data-weirdmode-tilt]:focus-visible{transform:rotate(3deg) scale(1.04)}}"
    ];
    TITLE_STYLES.forEach(function (s, i) {
      out.push(T + '="' + (i + 1) + '"]{font-family:"' + s[0] + '",' + s[1] + ";color:" + s[2] + ";--wm-stroke:" + s[3] +
        ";--wm-shadow:" + s[4] + ";--wm-accent:" + s[5] + ";" + (s[6] || "letter-spacing:normal;") + "}");
    });
    return out.join("\n");
  })();

  var TICKER_CSS = [
    "#weirdmode-ticker{all:initial;position:fixed;z-index:2147483645;left:0;right:0;bottom:0;height:calc(var(--wm-h,44px) + env(safe-area-inset-bottom,0px));box-sizing:border-box;",
    " padding-bottom:env(safe-area-inset-bottom,0px);display:flex;align-items:center;overflow:hidden;border-top:3px solid #1d1a2f;background:#fffdf6;color:#1d1a2f;",
    " font:800 14px/1.2 Nunito,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}",
    "@media (max-width:639px){#weirdmode-ticker{height:calc(var(--wm-h,34px) + env(safe-area-inset-bottom,0px));font-size:12px}}",
    "#weirdmode-ticker .wm-view{flex:1 1 auto;min-width:0;align-self:stretch;display:flex;align-items:center;overflow:hidden}",
    "#weirdmode-ticker .wm-track{display:flex;flex-wrap:nowrap;width:max-content;animation:weirdmode-tick 40s linear infinite}",
    "#weirdmode-ticker .wm-track>*{display:flex!important;flex-wrap:nowrap!important;align-items:center;margin:0!important;padding:0 0 0 18px!important;",
    " list-style:none!important;white-space:nowrap;gap:0;border:0;background:none;position:static!important;width:auto!important;max-width:none!important}",
    "#weirdmode-ticker .wm-track>*>*{display:inline-flex;align-items:center;gap:6px;margin:0!important;padding:0 28px 0 0!important;list-style:none!important;white-space:nowrap;font:inherit;color:inherit}",
    "#weirdmode-ticker a{color:inherit;text-decoration:underline}",
    "#weirdmode-ticker .wm-kb{position:absolute;left:6px;top:50%;transform:translateY(-50%);z-index:2;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);padding:0;border:0;margin:0;font:inherit}",
    "#weirdmode-ticker .wm-kb:focus-visible{width:auto;height:auto;min-height:24px;overflow:visible;clip-path:none;padding:2px 10px;border:2px solid #1d1a2f;border-radius:99px;background:#fffdf6;color:#1d1a2f;cursor:pointer;outline:3px solid #3f7dff;outline-offset:1px}",
    "#weirdmode-ticker.wm-dark .wm-kb:focus-visible{background:#1d1a2f;color:#fffdf6;border-color:#fffdf6}",
    "#weirdmode-ticker .wm-kb[hidden]{display:none}",
    "#weirdmode-ticker a:focus-visible{outline:2px solid #3f7dff;outline-offset:2px}",
    "#weirdmode-ticker:hover .wm-track,#weirdmode-ticker:focus-within .wm-track{animation-play-state:paused}",
    "#weirdmode-ticker.wm-dark{background:#1d1a2f;color:#fffdf6;border-top-color:#fffdf6}",
    "#weirdmode-ticker.wm-still .wm-view{overflow-x:auto;overflow-y:hidden}",
    "#weirdmode-ticker.wm-still .wm-track{animation:none}",
    "@keyframes weirdmode-tick{to{transform:translateX(-50%)}}",
    "@media (prefers-reduced-motion: reduce){#weirdmode-ticker .wm-track{animation:none}}"
  ].join("\n");

  var featureStyle = null, fontLink = null;
  function addFeatureStyle() {
    if (featureStyle) return;
    featureStyle = doc.createElement("style");
    featureStyle.id = "weirdmode-features";
    featureStyle.textContent = FEATURES_CSS;
    (doc.head || root).appendChild(featureStyle);
  }
  function removeFeatureStyle() {
    if (featureStyle && featureStyle.parentNode) featureStyle.parentNode.removeChild(featureStyle);
    featureStyle = null;
  }
  // The title fonts come from Google Fonts: a request to a third party, made only in Weird,
  // only when the page has a title to draw, and never with data-fonts="off".
  function addFonts() {
    if (!FONTS || fontLink || !doc.querySelector("[data-weirdmode-title]")) return;
    fontLink = doc.createElement("link");
    fontLink.id = "weirdmode-fonts";
    fontLink.rel = "stylesheet";
    fontLink.href = FONT_URL;
    (doc.head || root).appendChild(fontLink);
  }
  function removeFonts() {
    if (fontLink && fontLink.parentNode) fontLink.parentNode.removeChild(fontLink);
    fontLink = null;
  }

  function toArray(list) { var a = []; for (var i = 0; i < list.length; i++) a.push(list[i]); return a; }
  function qsa(sel) { return doc.querySelectorAll ? toArray(doc.querySelectorAll(sel)) : []; }
  function setClass(el, c, on) {
    if (!el) return;
    var has = (" " + el.className + " ").indexOf(" " + c + " ") >= 0;
    if (on && !has) el.className = (el.className ? el.className + " " : "") + c;
    else if (!on && has) el.className = (" " + el.className + " ").replace(" " + c + " ", " ").replace(/^\s+|\s+$/g, "");
  }
  function inPage(el) { return !!(el && el.isConnected !== false && root.contains(el)); }
  function setAttr(el, n, v) { if (v === null || v === undefined) el.removeAttribute(n); else el.setAttribute(n, v); }
  var featuresOn = false, rotTimer = 0, rotCount = 0;
  var SKIP = [];
  String(SKIP_RAW || "").split(",").forEach(function (x) {
    var n = parseInt(x, 10);
    if (n >= 1 && n <= NSTYLES && SKIP.indexOf(n) < 0) SKIP.push(n);
  });
  if (SKIP.length >= NSTYLES) SKIP = [];
  var titleStyle = 1 + ((Math.random() * NSTYLES) | 0);
  if (PACK) titleStyle = PACKS[PACK].titles[(Math.random() * 5) | 0];

  // Titles.
  // A pinned style outside the pack is set aside while the pack is on.
  function titlePin() { var L = packList("titles"); return L && L.indexOf(PINS.titles) < 0 ? undefined : PINS.titles; }
  function nextStyle() {
    var L = packList("titles"), s = titleStyle, i;
    for (i = 0; i < NSTYLES + 40; i++) {
      s = L ? L[(L.indexOf(s) + 1) % L.length] : 1 + (s % NSTYLES);
      if (SKIP.indexOf(s) < 0) break;
    }
    titleStyle = s;
  }
  if (SKIP.indexOf(titleStyle) >= 0) nextStyle();
  function titleFor(el) {
    var p = titlePin(), pin = p <= NSTYLES ? p : parseInt(el.getAttribute("data-weirdmode-title"), 10);
    return pin >= 1 && pin <= NSTYLES ? pin : titleStyle;
  }
  function drawTitles() {
    if (OFF.titles) return;
    qsa("[data-weirdmode-title]").forEach(function (el) { el.setAttribute("data-weirdmode-style", String(titleFor(el))); });
  }
  function clearTitles() {
    qsa("[data-weirdmode-title][data-weirdmode-style]").forEach(function (el) { el.removeAttribute("data-weirdmode-style"); });
  }

  // Taglines. The element's own nodes are kept aside and put back unchanged in Normal.
  var TAGS = [];
  function tagRec(el) { for (var i = 0; i < TAGS.length; i++) if (TAGS[i].el === el) return TAGS[i]; return null; }
  function splitTags(s) { return String(s || "").split("|").map(function (x) { return x.replace(/^\s+|\s+$/g, ""); }).filter(Boolean); }
  function scanTags() {
    qsa("[data-weirdmode-taglines]").forEach(function (el) {
      var r = tagRec(el), list = splitTags(el.getAttribute("data-weirdmode-taglines"));
      if (!r) { r = { el: el, list: list, nodes: null, i: -1, attr: true }; TAGS.push(r); }
      else if (r.attr) r.list = list;
    });
  }
  // A pack's lines stand in for the page's while it is on.
  function tagList(r) { return packList("taglines") || r.list; }
  function showTag(r, step) {
    var L = tagList(r);
    if (OFF.taglines || !L.length || !inPage(r.el)) return;
    var p = PINS.taglines != null ? L.indexOf(PINS.taglines) : -1;
    if (p >= 0) r.i = p; else if (r.i < 0) r.i = (Math.random() * L.length) | 0; else r.i = (r.i + step) % L.length;
    if (!r.nodes) r.nodes = toArray(r.el.childNodes);
    r.el.textContent = L[r.i];
  }
  function restoreTag(r) {
    if (!r.nodes) return;
    r.el.textContent = "";
    for (var i = 0; i < r.nodes.length; i++) r.el.appendChild(r.nodes[i]);
    r.nodes = null;
  }
  function taglines(el, list) {
    if (!el || el.nodeType !== 1) return null;
    var r = tagRec(el);
    list = (list || []).map(function (x) { return String(x); }).filter(Boolean);
    if (!list.length) {
      if (r) { restoreTag(r); TAGS.splice(TAGS.indexOf(r), 1); }
      return null;
    }
    if (!r) { r = { el: el, list: list, nodes: null, i: -1, attr: false }; TAGS.push(r); }
    else { r.list = list; r.attr = false; r.i = Math.min(r.i, list.length - 1); }
    if (featuresOn) { showTag(r, 0); syncTimer(); }
    return el;
  }

  // Pictures. A list of addresses, or "source:name" entries for pictures a script provides.
  // Each one is loaded before it is shown; one that fails is skipped.
  var IMGS = [], SOURCES = {};
  function imgRec(el) { for (var i = 0; i < IMGS.length; i++) if (IMGS[i].el === el) return IMGS[i]; return null; }
  function parseImgs(s) {
    var o = { list: [], sources: [], kinds: {} };
    String(s || "").split(",").forEach(function (x) {
      x = x.replace(/^\s+|\s+$/g, "");
      if (!x) return;
      var m = /^source:\s*(.+)$/.exec(x);
      if (m) { var parts = m[1].split(":"), nm = parts[0].replace(/\s+$/, ""); o.sources.push(nm); o.kinds[nm] = parts.slice(1).join(":").replace(/^\s+|\s+$/g, ""); }
      else o.list.push(x);
    });
    return o;
  }
  function scanImgs() {
    qsa("img[data-weirdmode-images]").forEach(function (el) {
      var r = imgRec(el), p = parseImgs(el.getAttribute("data-weirdmode-images"));
      if (!r) { r = { el: el, list: p.list, sources: p.sources, kinds: p.kinds, i: -1, si: -1, using: null, token: 0, orig: null }; IMGS.push(r); }
      else { r.list = p.list; r.sources = p.sources; r.kinds = p.kinds; }
    });
    // Character slots: a catalog picture named by the characters file (an images slot wins).
    qsa("img[data-weirdmode-character]").forEach(function (el) {
      if (!imgRec(el) && !el.hasAttribute("data-weirdmode-images")) IMGS.push({ el: el, chr: true, list: [], sources: [], kinds: {}, i: -1, si: -1, using: null, token: 0, orig: null });
    });
    catalogMaybeLoad();
    chrMaybeLoad();
  }
  function liveSource(r) {
    for (var i = 0; i < r.sources.length; i++) if (typeof SOURCES[r.sources[i]] === "function") return r.sources[i];
    return null;
  }
  function asUrl(x) {
    if (!x) return null;
    if (typeof x === "string") return x;
    if (typeof x.toDataURL === "function") { try { return x.toDataURL("image/png"); } catch (e) { return null; } }
    return null;
  }
  // data-weirdmode-click="off": a click does not advance this picture (the page handles it), so it is not made a button.
  // A character slot is never a button.
  function clickOff(el) { return el.getAttribute("data-weirdmode-click") === "off" || !el.hasAttribute("data-weirdmode-images"); }
  function claim(r) {
    if (r.orig) return;
    var el = r.el, alt = el.getAttribute("alt");
    r.orig = { src: el.getAttribute("src"), srcset: el.getAttribute("srcset"), tabindex: el.getAttribute("tabindex"),
      role: el.getAttribute("role"), label: el.getAttribute("aria-label"), alt: alt };
    el.removeAttribute("srcset");
    if (clickOff(el)) return;
    el.setAttribute("tabindex", "0");
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", (alt ? alt + ". " : "") + "Show the next picture");
  }
  function releaseImg(r) {
    r.token++;
    if (!r.orig) return;
    var el = r.el, o = r.orig;
    el.removeAttribute("data-weirdmode-asset"); el.removeAttribute("data-weirdmode-asset-type");
    setAttr(el, "src", o.src); setAttr(el, "srcset", o.srcset); setAttr(el, "tabindex", o.tabindex);
    setAttr(el, "role", o.role); setAttr(el, "aria-label", o.label); setAttr(el, "alt", o.alt);
    r.orig = null;
  }
  // The second argument a source gets: which try, a seed, the wanted kind and the size on screen.
  function imgRequest(r, name) {
    var b = r.el.getBoundingClientRect(), dpr = Math.min(win.devicePixelRatio || 1, 2);
    var size = Math.round(Math.max(b.width, b.height, 32) * dpr);
    var cap = function (n) { return Math.min(Math.round(Math.max(n, 1) * dpr), 2048); };
    return { index: r.si, seed: (Math.random() * 2147483647) | 0, kind: (r.kinds && r.kinds[name]) || "",
      size: Math.min(size, 512), width: cap(b.width), height: cap(b.height), element: r.el };
  }
  // A pinned picture: an entry of this element's list, or one of its sources.
  function imgPin(r) { var p = PINS.pictures; return p != null && r.list.indexOf(p) >= 0 ? p : null; }
  function imgPinSource(r) {
    var p = PINS.pictures, n = p != null && p.indexOf("source:") === 0 ? p.slice(7) : null;
    return n && r.sources.indexOf(n) >= 0 && typeof SOURCES[n] === "function" ? n : null;
  }
  function stepImg(r) {
    if (!featuresOn || OFF.pictures || !inPage(r.el)) return;
    var token = ++r.token, tries = 0, ca = r.chr && chrAsset(r.el);
    r.catPicks = {};
    // A character slot with no still picture to show keeps (or goes back to) its own.
    if (r.chr && !ca) { releaseImg(r); return; }
    var fixed = imgPin(r), name = fixed ? null : (imgPinSource(r) || liveSource(r));
    // A catalog slot with nothing to show goes back to its own picture.
    if (!fixed && name === "catalog" && !catPool(r).length) { releaseImg(r); return; }
    if (name !== r.using) { r.using = name; r.si = -1; }
    var count = ca || fixed ? 1 : name ? 6 : r.list.length;
    if (!count) return;
    claim(r);
    function attempt() {
      if (token !== r.token || !featuresOn) return;
      if (tries++ >= count) return;
      var got;
      if (ca) got = catShow(r, ca);
      else if (fixed) got = fixed;
      else if (name) {
        r.si++;
        try { got = SOURCES[name](r.si, imgRequest(r, name)); } catch (e) { got = null; }
      } else {
        r.i = r.i < 0 ? (Math.random() * r.list.length) | 0 : (r.i + 1) % r.list.length;
        got = r.list[r.i];
      }
      if (got && typeof got.then === "function") got.then(function (v) { show(asUrl(v)); }, function () { show(null); });
      else show(asUrl(got));
    }
    function show(url) {
      if (token !== r.token || !featuresOn) return;
      if (!url) { attempt(); return; }
      if (url === r.el.getAttribute("src") && tries < count) { attempt(); return; }
      var im = new Image();
      im.onload = function () { if (token === r.token && featuresOn) { r.el.setAttribute("src", url); catMark(r, url); } };
      im.onerror = function () { attempt(); };
      im.src = url;
    }
    attempt();
  }
  var images = {
    // fn(index, request) returns an address, a canvas, or a promise of either. Pass null to remove.
    // request is { index, seed, kind, size, width, height, element }; "source:name:kind" in the list sets kind.
    source: function (name, fn) {
      name = String(name || "");
      if (!name) return false;
      if (typeof fn === "function") SOURCES[name] = fn; else delete SOURCES[name];
      if (featuresOn) {
        scanImgs();
        IMGS.forEach(function (r) { if (r.sources.indexOf(name) >= 0) stepImg(r); });
        syncTimer();
      }
      return typeof fn === "function";
    },
    next: function (el) { var r = imgRec(el); if (r && featuresOn) { stepImg(r); return true; } return false; },
    get sources() { return Object.keys(SOURCES); }
  };
  function imgTarget(t) {
    if (!featuresOn || !t || !t.closest) return null;
    var el = t.closest("img[data-weirdmode-images]");
    return el ? imgRec(el) : null;
  }
  doc.addEventListener("click", function (e) { var r = imgTarget(e.target); if (r && r.orig && !clickOff(r.el)) stepImg(r); });
  doc.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " " && e.key !== "Spacebar") return;
    var r = imgTarget(e.target);
    if (r && r.orig && e.target === r.el && !clickOff(r.el)) { e.preventDefault(); stepImg(r); }
  });

  // Pictures from a catalog ("weirdmode-catalog" version 1, as the Hex Machine publishes). Fetched
  // once per page view, in Weird only, after load, only when a slot names "catalog". Bad assets
  // are dropped one by one. The source is registered only when ready, so a failure changes nothing.
  var CAT_ORANGE = "https://jwildfire.github.io/hexmachine/catalog-v1.json";
  var CAT_MAX_BYTES = 262144, CAT_MAX_ASSETS = 500;
  var CAT_LABELS = { character: "Characters", background: "Background pictures", hex: "Hexes", header: "Headers",
    footer: "Footers", scene: "Scenes", legacy: "Classic Orange" };
  var RE_CAT_ID = /^[a-z0-9][a-z0-9-]{0,63}$/, RE_CAT_TYPE = /^[a-z][a-z0-9-]{0,23}$/;
  var CAT = { state: "off", url: null, count: 0, dropped: 0, types: [], error: null, src: null,
    labels: {}, credit: "", home: "", sheets: 0, sheetsDropped: 0, skits: 0, skitsDropped: 0 };
  var CAT_ASSETS = [], CAT_BASE = 0, CAT_STILLS = {}, catSched = false;
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function catalogState() {
    return { state: CAT.state, url: CAT.url, count: CAT.count, dropped: CAT.dropped, types: CAT.types.slice(), error: CAT.error,
      sheets: CAT.sheets, sheetsDropped: CAT.sheetsDropped, skits: CAT.skits, skitsDropped: CAT.skitsDropped };
  }
  function catSet(state, error) {
    CAT.state = state;
    if (state !== "ready") chrOff(); // the characters file goes with its catalog
    if (error !== undefined) CAT.error = error;
    if ((state === "failed" || state === "unsupported" || state === "empty") && win.console && console.info) {
      console.info("weirdmode: catalog " + (CAT.url || (typeof CAT.src === "string" ? CAT.src : "object")) +
        " not used (" + state + ", " + CAT.error + ")");
    }
    fire("weirdmode:catalog", catalogState());
  }
  function absUrl(s) {
    var a = doc.createElement("a");
    a.href = s;
    return { href: a.href, protocol: a.protocol };
  }
  // The path rule: lower-case segments, no custom or figures folder, .png or .gif (still: .png).
  function catPathOk(p, still) {
    if (typeof p !== "string" || !p || p.length > 120) return false;
    var segs = p.split("/");
    for (var i = 0; i < segs.length; i++) {
      if (!/^[a-z0-9][a-z0-9._-]*$/.test(segs[i]) || segs[i] === "custom" || segs[i] === "figures") return false;
    }
    return still ? /\.png$/.test(p) : /\.(png|gif)$/.test(p);
  }
  function catInt(n, lo, hi) { return typeof n === "number" && n % 1 === 0 && n >= lo && n <= hi; }
  function catText(x, n) {
    if (typeof x !== "string") return null;
    x = x.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/^\s+|\s+$/g, "");
    return x ? x.slice(0, n) : null;
  }
  function catPicture(o, dir) {
    if (!o || typeof o !== "object" || !catPathOk(o.file, false)) return null;
    if (!catInt(o.width, 1, 4096) || !catInt(o.height, 1, 4096) || !catInt(o.bytes, 1, 1572864)) return null;
    var out = { file: dir + o.file, width: o.width, height: o.height };
    if (o.frames !== undefined) {
      if (!catInt(o.frames, 2, 1e9) || !catInt(o.ms, 1, 1e12) || typeof o.loop !== "boolean") return null;
      out.frames = o.frames; out.ms = o.ms; out.loop = o.loop;
    }
    if (o.still !== undefined && catPathOk(o.still, true)) out.still = dir + o.still;
    return out;
  }
  // Sprite sheets and skits ("sheets", "skits"). The limits are the library's own; the catalog's
  // "limits" is never read. A sheet's file is one known folder and a plain .png name, under the
  // catalog's own folder. Anything that fails is dropped (and the skits that need it).
  var RE_SHEET = /^skits\/[A-Za-z0-9][A-Za-z0-9._-]{0,59}\.png$/;
  var CAT_SHEETS = {}, CAT_SKITS = [], SHEET_OK = {}, SHEET_BAD = {};
  // An id or path: the whole string matches, and no control character anywhere (no trailing line break).
  function catId(s, re) { return typeof s === "string" && !/[\u0000-\u001f\u007f-\u009f]/.test(s) && re.test(s); }
  function catNum(n, lo, hi) { return typeof n === "number" && isFinite(n) && n >= lo && n <= hi; }
  function catOpt(o, k, lo, hi, int, def) {
    return o[k] === undefined ? def : (int ? catInt(o[k], lo, hi) : catNum(o[k], lo, hi)) ? o[k] : null;
  }
  function catLine(x, n) { var t = catText(x, 1e4); return t && t.length <= n ? t : null; }
  function catTags(t) {
    return t === undefined || (t instanceof Array && t.length <= 8 && t.every(function (x) { return catId(x, RE_CAT_TYPE); }));
  }
  function catSheet(o, dir) {
    if (!o || typeof o !== "object" || !catId(o.id, RE_CAT_ID)) return null;
    var name = catLine(o.name, 60), alt = catLine(o.alt, 200), f = o.file;
    if (!name || !alt || !catId(f, RE_SHEET) || f.indexOf("..") >= 0 || !catTags(o.tags) ||
        !catInt(o.cellWidth, 1, 2048) || !catInt(o.cellHeight, 1, 2048) || !catInt(o.frames, 1, 32) || !catInt(o.fps, 1, 30) ||
        !catInt(o.bytes, 1, 200000) || typeof o.loop !== "boolean" || !catInt(o.width, 1, 2048) || !catInt(o.height, 1, 2048) ||
        o.width !== o.cellWidth * o.frames || o.height !== o.cellHeight) return null;
    return { id: o.id, name: name, alt: alt, url: dir + f, width: o.width, height: o.height, cw: o.cellWidth, ch: o.cellHeight,
      frames: o.frames, fps: o.fps, loop: o.loop };
  }
  function catStep(s, max) {
    if (!s || typeof s !== "object") return null;
    if (s["do"] === "move") return catNum(s.from, -0.2, 1.2) && catNum(s.to, -0.2, 1.2) && catInt(s.ms, 1, max) ? { k: "move", from: s.from, to: s.to, ms: s.ms } : null;
    if (s["do"] === "hold") return catInt(s.ms, 1, max) ? { k: "hold", ms: s.ms } : null;
    if (s["do"] === "sheet") return catId(s.sheet, RE_CAT_ID) && own(CAT_SHEETS, s.sheet) ? { k: "sheet", sheet: s.sheet } : null;
    return s["do"] === "once" ? { k: "once" } : null;
  }
  function catActor(a, max) {
    if (!a || typeof a !== "object" || !catId(a.id, RE_CAT_ID) || a.id.length > 32 ||
        !catId(a.sheet, RE_CAT_ID) || !own(CAT_SHEETS, a.sheet) || !catNum(a.height, 16, 200) ||
        !(a.steps instanceof Array) || a.steps.length > 12 || (a.follow !== undefined && a.attach !== undefined)) return null;
    var x = { id: a.id, sheet: a.sheet, height: a.height, lift: catOpt(a, "lift", 0, 300, 0, 0), z: catOpt(a, "z", 0, 10, 1, 0),
      x: catOpt(a, "x", -0.2, 1.2, 0, undefined), delay: catOpt(a, "delay", 0, max, 1, 0), steps: [] }, f = a.follow, t = a.attach;
    if (x.lift === null || x.z === null || x.x === null || x.delay === null) return null;
    if (f !== undefined) {
      if (!f || typeof f !== "object" || !catId(f.actor, RE_CAT_ID) || !catNum(f.gap, 0, 1000)) return null;
      x.follow = { actor: f.actor, gap: f.gap };
    }
    if (t !== undefined) {
      if (!t || typeof t !== "object" || !catId(t.actor, RE_CAT_ID) || (t.at === undefined) === (t.ms === undefined)) return null;
      var dx = catOpt(t, "dx", -500, 500, 0, 0), dy = catOpt(t, "dy", -500, 500, 0, 0);
      if (dx === null || dy === null || (t.at !== undefined ? !catNum(t.at, 0, 1) : !catInt(t.ms, 0, max))) return null;
      x.attach = { actor: t.actor, dx: dx, dy: dy, at: t.at, ms: t.ms };
    }
    if (!a.steps.length && !x.follow) return null;
    for (var i = 0; i < a.steps.length; i++) { var s = catStep(a.steps[i], max); if (!s) return null; x.steps.push(s); }
    if (!x.follow && !x.attach && x.x === undefined && !x.steps.some(function (s) { return s.k === "move"; })) return null;
    return x;
  }
  function catSkit(k) {
    if (!k || typeof k !== "object" || !catId(k.id, RE_CAT_ID) || k.format !== 1) return null;
    var name = catLine(k.name, 60), alt = catLine(k.alt, 200), dir = k.direction, max = k.maxMs, by = {}, out = [];
    if (!name || !alt || (dir !== "ltr" && dir !== "rtl" && dir !== "random") || !catInt(max, 1, 60000) || !catTags(k.tags) ||
        !(k.actors instanceof Array) || k.actors.length < 1 || k.actors.length > 6) return null;
    for (var i = 0; i < k.actors.length; i++) {
      var a = catActor(k.actors[i], max);
      if (!a || own(by, a.id)) return null;
      by[a.id] = a; out.push(a);
    }
    // Each link names another actor of the skit, and no chain of links comes back on itself.
    for (i = 0; i < out.length; i++) {
      var at = out[i], n = 0;
      while (at && (at.follow || at.attach)) {
        var to = (at.follow || at.attach).actor;
        if (!own(by, to) || to === at.id || ++n > out.length) return null;
        at = by[to];
      }
    }
    return { id: k.id, name: name, alt: alt, dir: dir, maxMs: max, actors: out, by: by };
  }
  function catSkitsRead(d, dir) {
    CAT_SHEETS = {}; CAT_SKITS = [];
    var sh = d.sheets instanceof Array ? d.sheets : [], sk = d.skits instanceof Array ? d.skits : [], ns = 0, i, x;
    for (i = 0; i < sh.length; i++) {
      x = ns < 64 ? catSheet(sh[i], dir) : null;
      if (x && !own(CAT_SHEETS, x.id)) { CAT_SHEETS[x.id] = x; ns++; }
    }
    for (i = 0; i < sk.length; i++) {
      x = CAT_SKITS.length < 24 ? catSkit(sk[i]) : null;
      if (x && !CAT_SKITS.some(function (k) { return k.id === x.id; })) CAT_SKITS.push(x);
    }
    CAT.sheets = ns; CAT.sheetsDropped = sh.length - ns;
    CAT.skits = CAT_SKITS.length; CAT.skitsDropped = sk.length - CAT_SKITS.length;
  }
  function catRead(d, base) {
    if (!d || typeof d !== "object" || d.format !== "weirdmode-catalog" || d.version !== 1) { catSet("unsupported", null); return; }
    var types = d.types && typeof d.types === "object" && !(d.types instanceof Array) ? d.types : {};
    if (!(d.assets instanceof Array)) { catSet("failed", "no-assets"); return; }
    var dir = String(base).replace(/[?#].*$/, "").replace(/[^\/]*$/, "");
    var seen = {}, kept = [], dropped = 0, order = [];
    for (var i = 0; i < d.assets.length; i++) {
      var a = d.assets[i], name, alt, pic, on;
      if (kept.length >= CAT_MAX_ASSETS || !a || typeof a !== "object" ||
          typeof a.id !== "string" || !RE_CAT_ID.test(a.id) || typeof a.type !== "string" || !RE_CAT_TYPE.test(a.type) ||
          own(seen, a.id) || a.public !== true || !(name = catText(a.name, 60)) || !(alt = catText(a.alt, 200)) ||
          !(pic = catPicture(a, dir))) { dropped++; continue; }
      on = a.on === undefined ? "any" : a.on;
      if (on !== "any" && on !== "light" && on !== "dark") { dropped++; continue; }
      seen[a.id] = true;
      var x = { id: a.id, type: a.type, name: name, alt: alt, file: pic.file, width: pic.width, height: pic.height, on: on, tags: [] };
      if (pic.frames) { x.frames = pic.frames; x.ms = pic.ms; x.loop = pic.loop; }
      if (pic.still) x.still = pic.still;
      if (a.tags instanceof Array) a.tags.forEach(function (t) {
        if (typeof t === "string" && /^[a-z0-9][a-z0-9-]{0,23}$/.test(t) && x.tags.indexOf(t) < 0 && x.tags.length < 8) x.tags.push(t);
      });
      if (a.months instanceof Array) {
        var ms = a.months.filter(function (m) { return catInt(m, 1, 12); });
        if (ms.length) x.months = ms;
      }
      if (a.dark !== undefined) { var dv = catPicture(a.dark, dir); if (dv) x.dark = dv; }
      kept.push(x);
      if (order.indexOf(x.type) < 0) order.push(x.type);
    }
    CAT_ASSETS = kept;
    CAT.count = kept.length; CAT.dropped = dropped; CAT.types = order;
    CAT.labels = {};
    for (var t in types) if (own(types, t) && RE_CAT_TYPE.test(t) && catText(types[t], 32)) CAT.labels[t] = catText(types[t], 32);
    CAT.credit = catText(d.credit, 120) || "";
    CAT.home = typeof d.home === "string" && /^https:\/\/[^\s"<>]+$/.test(d.home) && d.home.length <= 200 ? d.home : "";
    catSkitsRead(d, dir);
    if (!kept.length && !CAT_SKITS.length) { catSet("empty", null); return; }
    CAT_BASE = (Math.random() * 1000) | 0;
    chrRaw(d);
    catSet("ready", null);
    chrMaybeLoad();
    bgsMaybeLoad();
    if (!kept.length) return;
    images.source("catalog", catalogPick);
    catRebuild();
  }
  function catalog(source, base, chars) {
    if (source === undefined) return catalogState();
    if (CAT.src !== null) {
      if (source !== CAT.src && win.console && console.info) console.info("weirdmode: catalog already set; this one is not used");
      return catalogState();
    }
    if (source === null || source === "" || source === "off") return catalogState();
    CAT.src = source;
    if (typeof source === "object") {
      var b = absUrl(typeof base === "string" && base ? base : (doc.baseURI || win.location.href));
      CAT.url = null;
      catRead(source, b.href);
      // Its characters come only as a third argument (an object, checked the same way); never fetched.
      if (chars && CAT.state === "ready") chrTake(chars, null);
      return catalogState();
    }
    var s = String(source), u = absUrl(s === "orange" ? CAT_ORANGE : s);
    if (u.protocol !== "http:" && u.protocol !== "https:") { CAT.url = s; catSet("failed", "bad-url"); return catalogState(); }
    CAT.url = u.href;
    catSet("waiting", null);
    catalogMaybeLoad();
    return catalogState();
  }
  function catSlots() { return IMGS.filter(function (r) { return inPage(r.el) && r.sources.indexOf("catalog") >= 0; }); }
  function chrSlots() { return IMGS.filter(function (r) { return r.chr && inPage(r.el); }); }
  function catWant() { return catSlots().length || chrSlots().length || CHR_WANT || skitAlive() || !OFF.backgrounds; }
  function catalogMaybeLoad() {
    if (CAT.state !== "waiting" || catSched || !featuresOn || !catWant()) return;
    catSched = true;
    function idle() {
      if (win.requestIdleCallback) win.requestIdleCallback(fetchNow, { timeout: 2000 }); else setTimeout(fetchNow, 200);
    }
    function fetchNow() {
      catSched = false;
      if (CAT.state === "waiting" && featuresOn && catWant()) catFetch();
    }
    if (doc.readyState === "complete") idle();
    else win.addEventListener("load", function onLoad() { win.removeEventListener("load", onLoad); idle(); });
  }
  // One GET, the same for the catalog and its characters file: no credentials, 8 s, at most max
  // characters. done(error word or null, text, the address the answer came from).
  function xget(url, max, done) {
    var x, fin = false;
    function end(err, t) { if (!fin) { fin = true; done(err, t, x && x.responseURL); } }
    try {
      x = new XMLHttpRequest();
      x.open("GET", url, true);
      x.withCredentials = false;
      x.timeout = 8000;
      x.onprogress = function (e) { if (e.loaded > max) { end("too-large"); try { x.abort(); } catch (er) {} } };
      x.ontimeout = function () { end("timeout"); };
      x.onerror = function () { end("network"); };
      x.onabort = function () { end("network"); };
      x.onload = function () {
        if (x.status < 200 || x.status > 299) { end(x.status ? "http-" + x.status : "network"); return; }
        var t = String(x.responseText || "");
        if (t.length > max) { end("too-large"); return; }
        end(null, t);
      };
      x.send();
    } catch (e) { end("network"); }
  }
  function catFetch() {
    catSet("loading", null);
    xget(CAT.url, CAT_MAX_BYTES, function (err, text) {
      if (err) { catSet("failed", err); return; }
      var d;
      try { d = JSON.parse(text); } catch (e) { catSet("failed", "not-json"); return; }
      // The sha256 of the catalog as read (its text as UTF-8), for the characters file to compare.
      // Only the digest's promise is kept, not the text. No crypto.subtle (plain http): none.
      CHR_HASH = null;
      try {
        CHR_HASH = win.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (b) {
          var a = new Uint8Array(b), h = "";
          for (var i = 0; i < a.length; i++) h += (a[i] < 16 ? "0" : "") + a[i].toString(16);
          return h;
        }, function () { return null; });
      } catch (e) {}
      catRead(d, CAT.url);
    });
  }
  // A slot's types: "source:catalog:hex+character"; none named means all.
  function catKinds(r) {
    var out = [];
    String((r.kinds && r.kinds.catalog) || "").split("+").forEach(function (w) {
      w = w.replace(/^\s+|\s+$/g, "");
      if (RE_CAT_TYPE.test(w) && out.indexOf(w) < 0) out.push(w);
    });
    return out;
  }
  function catSlotTypes(r) {
    var k = catKinds(r);
    return k.length ? k.filter(function (t) { return CAT.types.indexOf(t) >= 0; }) : CAT.types.slice();
  }
  function catUsedTypes() {
    if (CAT.state !== "ready") return [];
    var used = {};
    catSlots().forEach(function (r) { catSlotTypes(r).forEach(function (t) { used[t] = true; }); });
    return CAT.types.filter(function (t) { return used[t]; });
  }
  function catHas(type, id) {
    for (var i = 0; i < CAT_ASSETS.length; i++) if (CAT_ASSETS[i].type === type && CAT_ASSETS[i].id === id) return CAT_ASSETS[i];
    return null;
  }
  function pageDark() { return dark === null ? (THEME ? THEME === "dark" : !!measure(pageIsDarkRaw)) : dark; }
  // A slot's pool: the pins of its types that are on, else what suits the theme and month.
  function catPool(r) {
    if (CAT.state !== "ready") return [];
    var types = catSlotTypes(r).filter(function (t) { return partOn("catalog:" + t); }), pinned = [];
    types.forEach(function (t) { var p = PINS["catalog:" + t], a = p != null ? catHas(t, p) : null; if (a) pinned.push(a); });
    var dk = pageDark(), month = new Date().getMonth() + 1;
    function fits(a) { return types.indexOf(a.type) >= 0 && !(dk ? !(a.dark || a.on !== "light") : a.on === "dark"); }
    function now(a) { return !a.months || a.months.indexOf(month) >= 0; }
    if (!PACK) return pinned.length ? pinned : CAT_ASSETS.filter(function (a) { return fits(a) && now(a); });
    // With a pack: per type, its tagged pictures in any month, or all of the type if under three.
    var pool = [];
    types.forEach(function (t) {
      var fit = CAT_ASSETS.filter(function (a) { return a.type === t && fits(a); });
      pool = pool.concat(catTagged(fit) || fit.filter(now));
    });
    pinned = pinned.filter(function (a) { return pool.indexOf(a) >= 0; });
    return pinned.length ? pinned : pool;
  }
  function catTagged(list) {
    var p = list.filter(function (a) { return a.tags.indexOf(PACK) >= 0; });
    return PACK && p.length >= 3 ? p : null;
  }
  function catalogPick(index, request) {
    var r = imgRec(request && request.element);
    if (!r) return null;
    var pool = catPool(r);
    if (!pool.length) return null;
    return catShow(r, pool[(CAT_BASE + Math.max(catSlots().indexOf(r), 0) + index) % pool.length]);
  }
  // One catalog asset in slot r: its dark version on a dark page; under reduced motion a still.
  function catShow(r, a) {
    var v = pageDark() && a.dark ? a.dark : a, info = { id: a.id, type: a.type, alt: a.alt };
    // Which asset each address stands for, kept on the slot itself and cleared at each step:
    // two assets may share one file, so a table shared by all slots would mix them up.
    function mark(u) { r.catPicks[u] = info; return u; }
    if (!v.frames || !prefersReduced()) return mark(v.file);
    if (v.still) return mark(v.still);
    // Reduced motion, animated, no still: the first frame, kept in memory.
    if (own(CAT_STILLS, v.file)) return mark(CAT_STILLS[v.file]);
    if (typeof Promise !== "function") return null;
    return new Promise(function (ok, no) {
      var im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = function () {
        try {
          var c = doc.createElement("canvas");
          c.width = v.width; c.height = v.height;
          c.getContext("2d").drawImage(im, 0, 0, v.width, v.height);
          var u = c.toDataURL("image/png");
          CAT_STILLS[v.file] = u;
          ok(mark(u));
        } catch (e) { no(e); }
      };
      im.onerror = function () { no(new Error("load")); };
      im.src = v.file;
    });
  }
  function catMark(r, url) {
    var el = r.el, c = r.catPicks && own(r.catPicks, url) ? r.catPicks[url] : null, alt = el.getAttribute("alt");
    setAttr(el, "data-weirdmode-asset", c ? c.id : null);
    setAttr(el, "data-weirdmode-asset-type", c ? c.type : null);
    if (r.chr && c) el.setAttribute("alt", c.alt);
    if (clickOff(el)) return;
    el.setAttribute("aria-label", c ? c.alt.replace(/\.$/, "") + ". Show the next picture" : (alt ? alt + ". " : "") + "Show the next picture");
  }
  function catRepick() {
    if (!featuresOn || CAT.state !== "ready") return;
    scanImgs();
    catSlots().concat(chrSlots()).forEach(function (r) { stepImg(r); });
    syncTimer();
  }
  doc.addEventListener("weirdmode:theme", catRepick);

  // Characters ("hexmachine-characters" version 1, characters-v1.json beside the catalog): which catalog
  // picture or sheet is which character, state and look. Fetched once, in Weird, from the catalog's own
  // folder, only after the catalog is ready and only when a character slot or characters()/clip() asks.
  // Checked as the Hex Machine's validate-characters.py does; any fault and none of it is used. A catalog
  // sha256 that is not the one loaded means another release: "stale", not used.
  var CHR = { state: "off", reason: null, count: 0, checked: null }, CHR_LIST = [], CHR_WANT = false, CHR_TOK = 0,
    CHR_HASH = null, CHR_RAW = null, CHR_MAX = 65536;
  var CHR_TRAPS = "constructor prototype tostring tolocalestring valueof hasownproperty isprototypeof propertyisenumerable __proto__ __definegetter__ __definesetter__ __lookupgetter__ __lookupsetter__ tojson then".split(" ");
  var CHR_DOC = "format version name title home updated credit license catalog states characters props cast unclassified".split(" ");
  var CHR_CLIP = "state look sheet asset play scale faces travels then feet stride".split(" ");
  var RE_CHR_BAD = /[\u0000-\u001f\u007f<>\\\/@]/; // control characters, HTML, paths, addresses ("://" has a "/")
  function charactersState() { return { state: CHR.state, reason: CHR.reason, count: CHR.count, checked: CHR.checked }; }
  function chrSet(state, reason, list, checked) {
    CHR.state = state; CHR.reason = reason; CHR_LIST = list || []; CHR.count = CHR_LIST.length; CHR.checked = checked || null;
    if ((state === "failed" || state === "stale") && win.console && console.info) console.info("weirdmode: characters not used (" + state + ", " + reason + ")");
    fire("weirdmode:characters", charactersState());
    if (featuresOn) chrSlots().forEach(stepImg);
  }
  function chrOff() { CHR_TOK++; CHR_RAW = null; if (CHR.state !== "off") chrSet("off", null); }
  // The catalog document's own ids (as the validator reads it, before weirdmode drops anything): per
  // asset its type, cell and how it plays; per sheet its cell and how it plays; the skit ids.
  function chrRaw(d) {
    function idx(l, f) {
      var o = Object.create(null);
      if (l instanceof Array) l.forEach(function (x) { if (x && typeof x === "object" && typeof x.id === "string") o[x.id] = f(x); });
      return o;
    }
    function play(x) { return x.loop === true ? "loop" : "once"; }
    CHR_RAW = {
      a: idx(d.assets, function (x) { return { t: x.type, w: x.width, h: x.height, p: own(x, "frames") ? play(x) : "still" }; }),
      s: idx(d.sheets, function (x) { return { w: x.cellWidth, h: x.cellHeight, p: play(x) }; }),
      k: idx(d.skits, function () { return 1; })
    };
  }
  function chrMaybeLoad() {
    if (CHR.state !== "off" || !(CHR_WANT || chrSlots().length) || !featuresOn || CAT.state !== "ready" || !CAT.url || !CHR_RAW) return;
    var tok = ++CHR_TOK, url = CAT.url.replace(/[?#].*$/, "").replace(/[^\/]*$/, "") + "characters-v1.json", hash = CHR_HASH;
    function host(u) { return (/^https?:\/\/[^\/?#]*/i.exec(u || "") || [""])[0].toLowerCase(); }
    chrSet("loading", null);
    xget(url, CHR_MAX, function (err, t, from) {
      if (tok !== CHR_TOK) return;
      if (!err && from && host(from) !== host(url)) err = "redirect";
      if (err) { chrSet(err === "http-404" ? "none" : "failed", err); return; }
      var d, n = -1;
      // The cap is in bytes (UTF-8), before parsing.
      try { n = encodeURIComponent(t).replace(/%[0-9A-F]{2}/g, "x").length; d = JSON.parse(t); } catch (e) {}
      if (n < 0 || n > CHR_MAX) { chrSet("failed", n < 0 ? "not-json" : "too-large"); return; }
      if (d === undefined) { chrSet("failed", "not-json"); return; }
      chrTake(d, hash);
    });
  }
  // d: a parsed characters document. hash: a promise of the loaded catalog's sha256, or null (not checked).
  function chrTake(d, hash) {
    var tok = CHR_TOK, list = null;
    try { list = chrRead(d); } catch (e) {}
    if (!list) { chrSet("failed", "invalid"); return; }
    if (!hash) { chrSet("ready", null, list, "unchecked"); return; }
    hash.then(function (h) {
      if (tok !== CHR_TOK) return;
      if (h === null) chrSet("failed", "hash");
      else if (h === d.catalog.sha256) chrSet("ready", null, list, "sha256"); else chrSet("stale", "sha256");
    });
  }
  function chrId(v) { return typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(v) && CHR_TRAPS.indexOf(v) < 0; }
  function chrText(s, hi) { return typeof s === "string" && s.length >= 1 && s.length <= hi && !RE_CHR_BAD.test(s); }
  function chrObj(o) { return !!o && typeof o === "object" && !(o instanceof Array); }
  // Only the keys in "keys", all of "need" present.
  function chrKeys(o, keys, need) {
    for (var k in o) if (own(o, k) && keys.indexOf(k) < 0) return false;
    return need.every(function (k) { return own(o, k); });
  }
  // Every string under v, keys included: no control character, HTML, path or address.
  function chrClean(v) {
    if (typeof v === "string") return !RE_CHR_BAD.test(v);
    if (v && typeof v === "object") for (var k in v) if (own(v, k) && (RE_CHR_BAD.test(k) || !chrClean(v[k]))) return false;
    return true;
  }
  function chrClip(c, S) {
    if (!chrObj(c) || !chrKeys(c, CHR_CLIP, [])) return null;
    var st = c.state, sh = own(c, "sheet"), pic = sh ? c.sheet : c.asset, ref, f = c.feet;
    if (typeof st !== "string" || !S[st] || !chrId(c.look) || c.look.length > 32 || sh === own(c, "asset") || !chrId(pic)) return null;
    ref = (sh ? CHR_RAW.s : CHR_RAW.a)[pic];
    if (!ref || c.play !== ref.p || (c.scale !== "small" && c.scale !== "large") || typeof c.travels !== "boolean" ||
        (own(c, "faces") && c.faces !== "right" && c.faces !== "left") ||
        (own(c, "then") && (typeof c.then !== "string" || !S[c.then] || c.then === st || c.play !== "once")) ||
        (own(c, "feet") && !(f instanceof Array && f.length === 2 && catInt(ref.w, 1, 4096) && catInt(ref.h, 1, 4096) &&
          catInt(f[0], 0, ref.w - 1) && catInt(f[1], 0, ref.h - 1))) ||
        (own(c, "stride") && (!catInt(c.stride, 1, 2048) || c.travels !== true))) return null;
    var x = {};
    CHR_CLIP.forEach(function (k) { if (own(c, k)) x[k] = k === "feet" ? f.slice() : c[k]; });
    return x;
  }
  // The whole document, or null. Clips whose picture weirdmode's own catalog checks dropped are left out.
  function chrRead(d) {
    var R = CHR_RAW, seen = Object.create(null), used = Object.create(null), chars = Object.create(null), unc = Object.create(null),
      out = [], cr = d && d.catalog, S = Object.create(null), k, i;
    if (!R || !chrObj(d) || !chrKeys(d, CHR_DOC, CHR_DOC) || d.format !== "hexmachine-characters" || d.version !== 1 ||
        typeof d.name !== "string" || !/^[a-z0-9][a-z0-9-]{0,31}$/.test(d.name) || !chrText(d.title, 80) || !chrText(d.credit, 120) ||
        !chrText(d.license, 40) || typeof d.home !== "string" || !/^https:\/\/[^\s"'<>@]{1,192}$/.test(d.home) ||
        typeof d.updated !== "string" || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d.updated) ||
        !chrObj(cr) || !chrKeys(cr, ["file", "sha256"], ["file", "sha256"]) || typeof cr.file !== "string" ||
        !/^[a-z0-9][a-z0-9._-]{0,59}\.json$/.test(cr.file) || typeof cr.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(cr.sha256) ||
        !(d.states instanceof Array) || d.states.length < 1 || d.states.length > 64) return null;
    // The file's own "states" list is the authority: each word an id of at most 32 characters, none twice.
    for (i = 0; i < d.states.length; i++) {
      if (!chrId(d.states[i]) || d.states[i].length > 32 || S[d.states[i]]) return null;
      S[d.states[i]] = 1;
    }
    for (k in d) if (own(d, k) && k !== "home" && !chrClean(d[k])) return null;
    function owners(list, kind) {
      if (!(list instanceof Array)) return false;
      for (var i = 0; i < list.length; i++) {
        var o = list[i], keys = Object.create(null), by = Object.create(null), clips = [], j, c, s;
        if (!chrObj(o) || !chrKeys(o, ["id", "name", "alt", "clips"], []) || !chrId(o.id) || seen[o.id] ||
            !chrText(o.name, 60) || !chrText(o.alt, 200) || !(o.clips instanceof Array) || o.clips.length < 1 || o.clips.length > 128) return false;
        seen[o.id] = 1;
        for (j = 0; j < o.clips.length; j++) {
          c = chrClip(o.clips[j], S);
          if (!c) return false;
          var key = c.state + " " + c.look + " " + c.scale, pic = c.sheet || c.asset;
          if (keys[key] || used[pic]) return false;
          keys[key] = used[pic] = 1;
          (by[c.state] = by[c.state] || []).push(c.look);
          clips.push(c);
        }
        for (s in by) if (by[s].indexOf("plain") < 0) return false;
        if (clips.some(function (c) { return c.then && !by[c.then]; })) return false;
        if (kind === "character") chars[o.id] = 1;
        out.push({ id: o.id, name: o.name, alt: o.alt, kind: kind, clips: clips.filter(function (c) {
          return c.asset ? !!catById(c.asset) : own(CAT_SHEETS, c.sheet);
        }) });
      }
      return true;
    }
    if (!owners(d.characters, "character") || !owners(d.props, "prop") || !(d.unclassified instanceof Array)) return null;
    // Every catalog sheet is a clip or unclassified (once), every character picture is a clip.
    for (i = 0; i < d.unclassified.length; i++) {
      var u = d.unclassified[i];
      if (!chrObj(u) || !chrKeys(u, ["sheet", "reason"], ["sheet", "reason"]) || !chrId(u.sheet) || !R.s[u.sheet] ||
          used[u.sheet] || unc[u.sheet] || !chrId(u.reason)) return null;
      unc[u.sheet] = 1;
    }
    for (k in R.s) if (!used[k] && !unc[k]) return null;
    for (k in R.a) if (R.a[k].t === "character" && !used[k]) return null;
    // Who appears in which catalog asset, skit or sheet: catalog ids, character ids.
    if (!chrObj(d.cast)) return null;
    for (k in d.cast) {
      if (!own(d.cast, k)) continue;
      var m = d.cast[k], L = k === "assets" ? R.a : k === "sheets" ? R.s : k === "skits" ? R.k : null;
      if (!L || !chrObj(m)) return null;
      for (var id in m) {
        if (!own(m, id)) continue;
        var who = m[id];
        if (!chrId(id) || !L[id] || (k === "assets" && L[id].t === "character") || !(who instanceof Array) || who.length < 1 ||
            who.length > 16 || !who.every(function (w, n) { return typeof w === "string" && chars[w] && who.indexOf(w) === n; })) return null;
      }
    }
    return out;
  }
  function catById(id) { for (var i = 0; i < CAT_ASSETS.length; i++) if (CAT_ASSETS[i].id === id) return CAT_ASSETS[i]; return null; }
  // The clip for (state, look), else (state, "plain"), else null.
  function chrFind(id, st, look) {
    var o = null, i;
    for (i = 0; CHR.state === "ready" && i < CHR_LIST.length; i++) if (CHR_LIST[i].id === id) o = CHR_LIST[i];
    function at(l) { for (var j = 0; o && j < o.clips.length; j++) if (o.clips[j].state === st && o.clips[j].look === l) return o.clips[j]; return null; }
    return at(look) || at("plain");
  }
  // A character slot's catalog asset: a clip with an asset (a sheet clip is not shown here).
  function chrAsset(el) {
    var c = chrFind(el.getAttribute("data-weirdmode-character"), el.getAttribute("data-state") || "sit", el.getAttribute("data-look") || "plain");
    return c && c.asset ? catById(c.asset) : null;
  }
  function chrAsk() { if (!CHR_WANT) { CHR_WANT = true; catalogMaybeLoad(); chrMaybeLoad(); } }
  function characters() {
    chrAsk();
    return CHR.state !== "ready" ? [] : CHR_LIST.map(function (o) {
      var st = [], lk = [];
      o.clips.forEach(function (c) { if (st.indexOf(c.state) < 0) st.push(c.state); if (lk.indexOf(c.look) < 0) lk.push(c.look); });
      return { id: o.id, name: o.name, alt: o.alt, kind: o.kind, states: st, looks: lk };
    });
  }
  function clip(id, st, look) {
    chrAsk();
    var c = chrFind(id, st, look == null ? "plain" : look), x, p;
    if (!c) return null;
    x = JSON.parse(JSON.stringify(c));
    if (c.asset) { p = catById(c.asset); x.url = p.file; x.width = p.width; x.height = p.height; }
    else {
      p = CAT_SHEETS[c.sheet];
      x.url = p.url; x.width = p.width; x.height = p.height; x.cellWidth = p.cw; x.cellHeight = p.ch; x.frames = p.frames; x.fps = p.fps; x.loop = p.loop;
    }
    return x;
  }

  // Backgrounds ("hexmachine-backgrounds" version 1, backgrounds-v1.json beside the catalog): picture
  // backgrounds and recipes for six drawing engines. Fetched once, in Weird, from the catalog's own
  // folder, only after the catalog is ready and while backgrounds are on. The head is checked as the
  // Hex Machine's validate-backgrounds.py does (any fault and none of it is used). A picture or recipe
  // that fails its own checks or names an engine weirdmode does not draw is left out alone, and so is
  // one with the id of a built-in background (the built-in one is kept). Each picture file is fetched
  // only when first shown, from the same host, and used only if its bytes, sha256, PNG chunks and size
  // are the ones the file gives; one that fails is never drawn.
  var BGS = { state: "off", reason: null, url: null, recipes: 0, pictures: 0, builtin: 0, skipped: 0, refused: [] },
    BGS_TOK = 0, BGS_MAX = 65536, BGS_PIC_MAX = 1572864, BGS_BUDGET = 8388608, BGS_SPENT = 0, BGS_ASK = null, BGS_Q = [], BGS_RUN = 0;
  var BGS_DOC = "format version name title home updated credit license engines pictures recipes".split(" ");
  var BGS_PIC = "id name alt fit light dark drift layer tags months added".split(" ");
  var BGS_REC = "id name alt engine light dark speed density direction pattern tags months added".split(" ");
  var BGS_FILE = "file width height bytes sha256".split(" ");
  var BGS_FITS = { tile: [512, 512], cover: [1280, 720] };
  // The Hex Machine's winter recipes of 15 December 2026 (v0.8.0), for the Holiday pack; pictures join it by the tag "holiday".
  var BGS_HOLIDAY = ("snowfall gift-rain holly-jolly north-star tinsel fair-isle cocoa-swirl sugar-plum poinsettia-spin " +
    "quilt-snowflakes quilt-holly quilt-gifts quilt-peppermint").split(" ");
  var RE_BGS_BAD = /[\u0000-\u001f\u007f<>\\\/@＠]/, RE_BGS_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  function backgroundsState() {
    return { state: BGS.state, reason: BGS.reason, url: BGS.url, recipes: BGS.recipes, pictures: BGS.pictures,
      builtin: BGS.builtin, skipped: BGS.skipped, refused: BGS.refused.slice() };
  }
  function bgsSet(state, reason) {
    BGS.state = state; BGS.reason = reason;
    if (state === "failed" && win.console && console.info) console.info("weirdmode: backgrounds file not used (" + reason + ")");
    fire("weirdmode:backgrounds", backgroundsState());
  }
  function bgsHost(u) { return (/^https?:\/\/[^\/?#]*/i.exec(u || "") || [""])[0].toLowerCase(); }
  function bgsMaybeLoad() {
    if (BGS.state !== "off" || OFF.backgrounds || !featuresOn || CAT.state !== "ready" || !CAT.url) return;
    var tok = ++BGS_TOK, url = CAT.url.replace(/[?#].*$/, "").replace(/[^\/]*$/, "") + "backgrounds-v1.json";
    BGS.url = url;
    bgsSet("loading", null);
    xget(url, BGS_MAX, function (err, t, from) {
      if (tok !== BGS_TOK) return;
      if (!err && from && bgsHost(from) !== bgsHost(url)) err = "redirect";
      if (err) { bgsSet(err === "http-404" ? "none" : "failed", err); return; }
      var d, n = -1, got = null;
      // The cap is in bytes (UTF-8), before parsing.
      try { n = encodeURIComponent(t).replace(/%[0-9A-F]{2}/g, "x").length; d = JSON.parse(t); } catch (e) {}
      if (n < 0 || n > BGS_MAX) { bgsSet("failed", n < 0 ? "not-json" : "too-large"); return; }
      if (d === undefined) { bgsSet("failed", "not-json"); return; }
      try { got = bgsRead(d, url.replace(/[^\/]*$/, "")); } catch (e) { got = null; }
      if (!got) { bgsSet("failed", "invalid"); return; }
      bgsUse(got);
    });
  }
  function bgsText(s, hi) { return typeof s === "string" && s.length >= 1 && s.length <= hi && !RE_BGS_BAD.test(s); }
  // Only the keys in "keys", in that order, all of "need" present.
  function bgsKeys(o, keys, need) {
    var at = -1;
    if (!chrObj(o)) return false;
    for (var k in o) {
      if (!own(o, k)) continue;
      var i = keys.indexOf(k);
      if (i <= at) return false;
      at = i;
    }
    return need.every(function (k) { return own(o, k); });
  }
  function bgsDrift(v) {
    return bgsKeys(v, ["x", "y"], ["x", "y"]) && catInt(v.x, -60, 60) && catInt(v.y, -60, 60) && (v.x !== 0 || v.y !== 0);
  }
  // One picture file: { file, width, height, bytes, sha256 }, no larger than its fit allows, named nowhere else.
  function bgsFile(f, fit, files) {
    var m = BGS_FITS[fit];
    if (!bgsKeys(f, BGS_FILE, BGS_FILE) || typeof f.file !== "string" || !/^backgrounds\/[a-z0-9][a-z0-9._-]{0,59}\.png$/.test(f.file) ||
        f.file.indexOf("..") >= 0 || files[f.file] || !catInt(f.width, 1, m[0]) || !catInt(f.height, 1, m[1]) ||
        !catInt(f.bytes, 1, BGS_PIC_MAX) || typeof f.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(f.sha256)) return null;
    files[f.file] = 1;
    return { file: f.file, width: f.width, height: f.height, bytes: f.bytes, sha256: f.sha256 };
  }
  function bgsPair(o, fit, files) {
    var a = bgsFile(o.light, fit, files), b = a && bgsFile(o.dark, fit, files);
    return b && a.width === b.width && a.height === b.height ? { light: a, dark: b } : null;
  }
  function bgsColors(o) {
    return bgsKeys(o, ["colors"], ["colors"]) && o.colors instanceof Array && o.colors.length >= 2 && o.colors.length <= 8 &&
      o.colors.every(function (c) { return typeof c === "string" && /^#[0-9a-f]{6}$/.test(c); }) ? o.colors.slice() : null;
  }
  // What a picture and a recipe share: id, name, alt, tags, months, added.
  function bgsCommon(e) {
    var tg = e.tags, m = e.months;
    return chrId(e.id) && bgsText(e.name, 40) && bgsText(e.alt, 120) && tg instanceof Array && tg.length <= 8 &&
      tg.every(function (x, i) { return typeof x === "string" && /^[a-z0-9][a-z0-9-]{0,23}$/.test(x) && tg.indexOf(x) === i; }) &&
      (m === undefined || (m instanceof Array && m.length > 0 && m.every(function (x, i) { return catInt(x, 1, 12) && (!i || x > m[i - 1]); }))) &&
      typeof e.added === "string" && RE_BGS_DATE.test(e.added);
  }
  function bgsPicture(e, files) {
    if (!bgsKeys(e, BGS_PIC, ["id", "name", "alt", "fit", "light", "dark", "tags", "added"]) || !bgsCommon(e) ||
        (e.fit !== "tile" && e.fit !== "cover") || (own(e, "drift") && !bgsDrift(e.drift))) return null;
    var f = {}, base = bgsPair(e, e.fit, f), lay = null, L = e.layer;
    if (!base) return null;
    if (own(e, "layer")) {
      if (!bgsKeys(L, ["light", "dark", "drift"], ["light", "dark"]) || (own(L, "drift") && !bgsDrift(L.drift))) return null;
      lay = bgsPair(L, e.fit, f);
      if (!lay || (e.fit === "cover" && (lay.light.width !== base.light.width || lay.light.height !== base.light.height))) return null;
      lay.drift = own(L, "drift") ? { x: L.drift.x, y: L.drift.y } : null;
    }
    for (var k in f) if (own(f, k)) { if (files[k]) return null; files[k] = 1; }
    return { fit: e.fit, light: base.light, dark: base.dark, drift: own(e, "drift") ? { x: e.drift.x, y: e.drift.y } : null, layer: lay,
      v: { light: null, dark: null } };
  }
  function bgsRecipe(e, engines) {
    if (!bgsKeys(e, BGS_REC, ["id", "name", "alt", "engine", "light", "dark", "speed", "density", "tags", "added"]) || !bgsCommon(e) ||
        engines.indexOf(e.engine) < 0 || !catInt(e.speed, 0, 10) || !catInt(e.density, 0, 10)) return null;
    var lc = bgsColors(e.light), dc = bgsColors(e.dark), p = e.pattern, n;
    if (!lc || !dc || lc.length !== dc.length) return null;
    if (own(e, "direction") && (e.engine !== "fall" || (e.direction !== "down" && e.direction !== "up"))) return null;
    if (own(e, "pattern")) {
      n = lc.length;
      if (!(p instanceof Array) || p.length < 1 || p.length > 16 || !p.every(function (r) {
        return typeof r === "string" && r.length === String(p[0]).length && /^[0-9.]{1,16}$/.test(r) &&
          r.split("").every(function (c) { return c === "." || +c < n; });
      })) return null;
    }
    return { engine: e.engine, light: lc, dark: dc, speed: e.speed, density: e.density, up: e.direction === "up",
      pattern: own(e, "pattern") ? p.slice() : null };
  }
  // The whole document, or null when its head fails. Each entry: a background def, or a skip.
  function bgsRead(d, dir) {
    if (!bgsKeys(d, BGS_DOC, BGS_DOC) || d.format !== "hexmachine-backgrounds" || d.version !== 1 ||
        typeof d.name !== "string" || !/^[a-z0-9][a-z0-9-]{0,31}$/.test(d.name) || !bgsText(d.title, 80) || !bgsText(d.credit, 120) ||
        !bgsText(d.license, 40) || typeof d.home !== "string" || !/^https:\/\/[^\s"'<>@＠\\]{1,192}$/.test(d.home) ||
        typeof d.updated !== "string" || !RE_BGS_DATE.test(d.updated) || !(d.engines instanceof Array) || d.engines.length < 1 ||
        d.engines.length > 12 || !(d.pictures instanceof Array) || d.pictures.length > 64 || !(d.recipes instanceof Array) || d.recipes.length > 128) return null;
    for (var i = 0; i < d.engines.length; i++) {
      var w = d.engines[i];
      if (typeof w !== "string" || !/^[a-z][a-z-]{0,19}$/.test(w) || CHR_TRAPS.indexOf(w) >= 0 || d.engines.indexOf(w) !== i) return null;
    }
    // The engines this file names that weirdmode draws; a recipe for any other is left out.
    var engines = d.engines.filter(function (x) { return own(BGS_ENGINES, x); });
    var seen = Object.create(null), files = Object.create(null), out = { defs: [], builtin: 0, skipped: 0, holiday: [] };
    function each(list, pic) {
      list.forEach(function (e) {
        var id = chrObj(e) && typeof e.id === "string" ? e.id : null, x = null;
        if (id !== null && seen[id]) { out.skipped++; return; }
        if (id !== null) seen[id] = 1;
        try { x = pic ? bgsPicture(e, files) : bgsRecipe(e, engines); } catch (er) { x = null; }
        if (!x) { out.skipped++; return; }
        if (BY_ID[id]) { out.builtin++; return; }
        var def = { id: id, name: e.name, kind: "2d", seasonal: false, catalog: true, alt: e.alt };
        if (e.months) def.months = e.months.slice();
        if (pic) {
          def.pic = x; def.dir = dir; def.res = 1; def.still = 0.04; def.warm = 0.04;
          def.wait = function () { return !bgsPicReady(def, true); };
          def.make = function () { return bgsPicMake(def); };
          if (e.tags.indexOf("holiday") >= 0) out.holiday.push(id);
        } else {
          def.res = 0.75; def.still = 4; def.recipe = x;
          def.make = function () { return BGS_ENGINES[x.engine](x, pageDark() ? x.dark : x.light); };
          if (BGS_HOLIDAY.indexOf(id) >= 0) out.holiday.push(id);
        }
        out.defs.push(def);
      });
    }
    each(d.pictures, true);
    each(d.recipes, false);
    return out;
  }
  // The file is good: its backgrounds join the list (and the Holiday pack, the ones that belong there).
  function bgsUse(got) {
    got.defs.forEach(function (def) {
      LIST.push(def); BY_ID[def.id] = def;
      if (api) { api.backgrounds.push(def.id); api.names[def.id] = def.name; }
    });
    BGS.recipes = got.defs.filter(function (x) { return x.recipe; }).length;
    BGS.pictures = got.defs.length - BGS.recipes;
    BGS.builtin = got.builtin; BGS.skipped = got.skipped;
    var L = PACKS.holiday.backgrounds;
    got.holiday.forEach(function (id) {
      if (L.indexOf(id) < 0) L.push(id);
      if (PACK === "holiday" && order && order.indexOf(id) < 0) order.push(id);
    });
    bgsSet(got.defs.length ? "ready" : "empty", null);
    if (got.defs.length) catRebuild();
  }

  // Pictures. A look ("light" or "dark") is ready when its file and its layer's file are both fetched and checked.
  function bgsPicReady(def, load) {
    var P = def.pic, a = pageDark() ? "dark" : "light", b = a === "dark" ? "light" : "dark";
    if (P.v[a] && P.v[a].base) return true;
    if (load) {
      if (!P.v[a]) bgsPicLoad(def, a);
      else if (P.v[a] === "bad" && !P.v[b]) bgsPicLoad(def, b);
    }
    return !!(P.v[b] && P.v[b].base);
  }
  function bgsRefuse(def, why) {
    if (BGS.refused.indexOf(def.id) < 0) {
      BGS.refused.push(def.id);
      if (win.console && console.info) console.info("weirdmode: background picture " + def.id + " not used (" + why + ")");
      fire("weirdmode:backgrounds", backgroundsState());
    }
  }
  function bgsPicLoad(def, look) {
    var P = def.pic, fs = [P[look]].concat(P.layer ? [P.layer[look]] : []), got = [];
    P.v[look] = "loading";
    (function step(i) {
      if (i === fs.length) {
        P.v[look] = { base: got[0], layer: got[1] || null };
        fire("weirdmode:backgrounds", backgroundsState());
        if (BGS_ASK === def.id && mode === "weird") { BGS_ASK = null; pin("backgrounds", def.id); }
        return;
      }
      bgsFetch(def.dir, fs[i], function (err, im) {
        if (err) { P.v[look] = "bad"; bgsRefuse(def, err); return; }
        got.push(im);
        step(i + 1);
      });
    })(0);
  }
  // At most two picture files in flight; the rest wait their turn.
  function bgsFetch(dir, f, done) { BGS_Q.push([dir, f, done]); bgsPump(); }
  function bgsPump() {
    while (BGS_RUN < 2 && BGS_Q.length) {
      BGS_RUN++;
      (function (j) { bgsGet(j[0], j[1], function (err, im) { BGS_RUN--; j[2](err, im); bgsPump(); }); })(BGS_Q.shift());
    }
  }
  // One picture file: no credentials, 8 s, exactly its bytes, same host, PNG with only plain chunks, its sha256, its size.
  function bgsGet(dir, f, done) {
    var url = dir + f.file, x, fin = false;
    function end(err, im) { if (!fin) { fin = true; done(err, im); } }
    var S = win.crypto && win.crypto.subtle;
    if (!S || !win.Uint8Array || !win.Blob) { end("no-crypto"); return; }
    if (BGS_SPENT + f.bytes > BGS_BUDGET) { end("budget"); return; }
    BGS_SPENT += f.bytes;
    try {
      x = new XMLHttpRequest();
      x.open("GET", url, true);
      x.withCredentials = false;
      x.responseType = "arraybuffer";
      x.timeout = 8000;
      x.onprogress = function (e) {
        if (e.loaded > f.bytes) { end(x.status > 299 ? "http-" + x.status : "too-large"); try { x.abort(); } catch (er) {} }
      };
      x.ontimeout = function () { end("timeout"); };
      x.onerror = x.onabort = function () { end("network"); };
      x.onload = function () {
        if (x.status < 200 || x.status > 299) { end(x.status ? "http-" + x.status : "network"); return; }
        if (x.responseURL && bgsHost(x.responseURL) !== bgsHost(url)) { end("redirect"); return; }
        var buf = x.response, u = buf ? new Uint8Array(buf) : null;
        if (!u || u.length !== f.bytes) { end("bytes"); return; }
        if (!bgsPng(u, f.width, f.height)) { end("not-png"); return; }
        S.digest("SHA-256", buf).then(function (h) {
          var a = new Uint8Array(h), s = "";
          for (var i = 0; i < a.length; i++) s += (a[i] < 16 ? "0" : "") + a[i].toString(16);
          if (s !== f.sha256) { end("sha256"); return; }
          bgsDecode(new win.Blob([buf], { type: "image/png" }), function (im) {
            if (!im || im.width !== f.width || im.height !== f.height) end("decode"); else end(null, im);
          });
        }, function () { end("sha256"); });
      };
      x.send();
    } catch (e) { end("network"); }
  }
  // PNG magic, IHDR first with the given size, only IHDR PLTE tRNS IDAT IEND, ending exactly at IEND.
  function bgsPng(u, w, h) {
    var M = [137, 80, 78, 71, 13, 10, 26, 10], i, n, k, last = "";
    if (u.length < 33) return false;
    for (i = 0; i < 8; i++) if (u[i] !== M[i]) return false;
    function u32(p) { return ((u[p] << 24) >>> 0) + (u[p + 1] << 16) + (u[p + 2] << 8) + u[p + 3]; }
    if (String.fromCharCode(u[12], u[13], u[14], u[15]) !== "IHDR" || u32(16) !== w || u32(20) !== h) return false;
    for (i = 8; i < u.length; i += 12 + n) {
      if (i + 12 > u.length) return false;
      n = u32(i); k = String.fromCharCode(u[i + 4], u[i + 5], u[i + 6], u[i + 7]);
      if (["IHDR", "PLTE", "tRNS", "IDAT", "IEND"].indexOf(k) < 0) return false;
      last = k;
      if (k === "IEND") { i += 12 + n; break; }
    }
    return last === "IEND" && i === u.length;
  }
  function bgsDecode(blob, done) {
    if (win.createImageBitmap) { win.createImageBitmap(blob).then(done, function () { done(null); }); return; }
    var U = win.URL, src = U && U.createObjectURL ? U.createObjectURL(blob) : null, im = new Image();
    if (!src) { done(null); return; }
    im.onload = function () { U.revokeObjectURL(src); done({ width: im.naturalWidth, height: im.naturalHeight, img: im }); };
    im.onerror = function () { U.revokeObjectURL(src); done(null); };
    im.src = src;
  }
  // A picture background: cover (fills the window, cropped) or tile (repeated at its own size), each
  // layer drifting its pixels a second. Under reduced motion nothing drifts.
  function bgsPicMake(def) {
    var P = def.pic, dk = pageDark(), s = P.v[dk ? "dark" : "light"], c, w, h, k, pats = [];
    if (!(s && s.base)) { s = P.v[dk ? "light" : "dark"]; dk = !dk; }
    var still = prefersReduced();
    function src(im) { return im.img || im; }
    function layer(i, im, dr, t) {
      var iw = im.width, ih = im.height, dx = still || !dr ? 0 : dr.x * t * k, dy = still || !dr ? 0 : dr.y * t * k;
      if (P.fit === "cover") {
        var z = Math.max(w / iw, h / ih), dw = iw * z, dh = ih * z, x0 = (w - dw) / 2, y0 = (h - dh) / 2;
        x0 += dx % dw; y0 += dy % dh;
        for (var a = dx ? -1 : 0; a <= (dx ? 1 : 0); a++)
          for (var b = dy ? -1 : 0; b <= (dy ? 1 : 0); b++) c.drawImage(src(im), x0 + a * dw, y0 + b * dh, dw, dh);
        return;
      }
      var tw = iw * k, th = ih * k;
      if (!pats[i]) pats[i] = c.createPattern(src(im), "repeat");
      c.save();
      c.translate(((dx % tw) + tw) % tw - tw, ((dy % th) + th) % th - th);
      c.scale(k, k);
      c.fillStyle = pats[i];
      c.fillRect(0, 0, (w + 2 * tw) / k, (h + 2 * th) / k);
      c.restore();
    }
    return {
      init: function (ctx, W, H) { c = ctx; w = W; h = H; k = Math.max(0.25, w / Math.max(1, win.innerWidth || w)); },
      frame: function (t) {
        c.fillStyle = dk ? "#10131c" : "#f4f1ea";
        c.fillRect(0, 0, w, h);
        layer(0, s.base, P.drift, t);
        if (s.layer) layer(1, s.layer, P.layer.drift, t);
      }
    };
  }

  // The six recipe engines. Each draws on its own: colors[0] is the ground, the rest are inks; speed and
  // density run 0 to 10 (5 is normal, speed 0 stands still); a pattern's rows of digits (colors) and dots
  // (clear) are a little picture drawn as one pixel a cell. They are the library's own drawings of the
  // recipe, not the Hex Machine's.
  function bgsSprite(R, col) {
    if (!R.pattern) return null;
    var cv = doc.createElement("canvas"), g, rows = R.pattern;
    cv.width = rows[0].length; cv.height = rows.length;
    g = cv.getContext("2d");
    rows.forEach(function (r, y) { for (var x = 0; x < r.length; x++) if (r[x] !== ".") { g.fillStyle = col[+r[x]]; g.fillRect(x, y, 1, 1); } });
    return cv;
  }
  function bgsStamp(c, spr, x, y, s, rot) {
    var m = Math.max(spr.width, spr.height), sw = s * spr.width / m, sh = s * spr.height / m;
    c.imageSmoothingEnabled = false;
    if (rot) { c.save(); c.translate(x, y); c.rotate(rot); c.drawImage(spr, -sw / 2, -sh / 2, sw, sh); c.restore(); }
    else c.drawImage(spr, x - sw / 2, y - sh / 2, sw, sh);
  }
  function bgsInk(col, i) { return col[1 + (i % (col.length - 1))]; }
  var BGS_ENGINES = {
    // Things falling (or rising), swaying as they go.
    fall: function (R, col) {
      var c, w, h, P = [], spr = bgsSprite(R, col), v = R.speed / 5;
      return {
        init: function (ctx, W, H) {
          c = ctx; w = W; h = H; P = [];
          var n = Math.round((8 + R.density * 10) * Math.max(0.5, Math.min(2, W * H / 230400)));
          for (var i = 0; i < n; i++) P.push({ x: Math.random() * W, y: Math.random() * H, z: rnd(0.45, 1), ph: rnd(0, 6.3), ink: i });
        },
        frame: function (t, dt) {
          var m = Math.min(w, h);
          c.fillStyle = col[0]; c.fillRect(0, 0, w, h);
          P.forEach(function (p) {
            p.y += (R.up ? -1 : 1) * dt * h * 0.1 * v * p.z;
            if (p.y > h + m * 0.05) p.y -= h + m * 0.1; else if (p.y < -m * 0.05) p.y += h + m * 0.1;
            var x = p.x + Math.sin(t * (0.4 + v * 0.5) + p.ph) * m * 0.025;
            if (spr) bgsStamp(c, spr, x, p.y, m * 0.06 * p.z, Math.sin(t * 0.6 * v + p.ph) * 0.4);
            else { c.fillStyle = bgsInk(col, p.ink); c.beginPath(); c.arc(x, p.y, m * 0.01 * p.z + 1, 0, 6.2832); c.fill(); }
          });
        }
      };
    },
    // A rush out from the middle, as if flying through it.
    warp: function (R, col) {
      var c, w, h, P = [], spr = bgsSprite(R, col), v = R.speed / 5;
      return {
        init: function (ctx, W, H) {
          c = ctx; w = W; h = H; P = [];
          for (var i = 0, n = 20 + R.density * 14; i < n; i++) P.push({ a: rnd(0, 6.2832), r: rnd(0.03, 1.2), ink: i });
        },
        frame: function (t, dt) {
          var R0 = Math.sqrt(w * w + h * h) / 2, m = Math.min(w, h);
          c.fillStyle = col[0]; c.fillRect(0, 0, w, h);
          P.forEach(function (p) {
            p.r *= 1 + dt * v * 0.8;
            if (p.r > 1.25) { p.r = rnd(0.03, 0.12); p.a = rnd(0, 6.2832); }
            var x = w / 2 + Math.cos(p.a) * p.r * R0, y = h / 2 + Math.sin(p.a) * p.r * R0;
            if (spr) bgsStamp(c, spr, x, y, m * (0.015 + 0.07 * p.r), 0);
            else { c.fillStyle = bgsInk(col, p.ink); c.beginPath(); c.arc(x, y, m * 0.012 * p.r + 0.8, 0, 6.2832); c.fill(); }
          });
        }
      };
    },
    // Rings of wedges turning, each ring the other way.
    spin: function (R, col) {
      var c, w, h, spr = bgsSprite(R, col), v = R.speed / 5, n = 4 + R.density * 2;
      return {
        init: function (ctx, W, H) { c = ctx; w = W; h = H; },
        frame: function (t) {
          var R0 = Math.sqrt(w * w + h * h) / 2, step = 6.2832 / n;
          c.fillStyle = col[0]; c.fillRect(0, 0, w, h);
          for (var r = 0; r < 4; r++) {
            var rad = R0 * (1 - r * 0.22), a0 = t * v * 0.5 * (r % 2 ? -1 : 1) + r * 0.4;
            for (var i = 0; i < n; i++) {
              c.fillStyle = i % 2 ? col[0] : bgsInk(col, i / 2 + r);
              c.beginPath(); c.moveTo(w / 2, h / 2); c.arc(w / 2, h / 2, rad, a0 + i * step, a0 + (i + 1) * step); c.closePath(); c.fill();
            }
          }
          if (spr) bgsStamp(c, spr, w / 2, h / 2, Math.min(w, h) * 0.25, t * v * 0.3);
        }
      };
    },
    // Stripes across and down, like a woven cloth, sliding slowly. A pattern's first row sets the
    // stripes down, its second (or first) the stripes across.
    weave: function (R, col) {
      var c, w, h, v = R.speed / 5, seq = [], i;
      if (R.pattern) seq = [R.pattern[0], R.pattern[1] || R.pattern[0]];
      else { var s = ""; for (i = 1; i < col.length; i++) s += i + "."; seq = [s, s]; }
      return {
        init: function (ctx, W, H) { c = ctx; w = W; h = H; },
        frame: function (t) {
          var b = Math.min(w, h) / (6 + R.density * 1.6), off = t * v * b * 0.6;
          c.fillStyle = col[0]; c.fillRect(0, 0, w, h);
          c.globalAlpha = 0.7;
          [0, 1].forEach(function (ax) {
            var q = seq[ax], L = q.length, o = ((ax ? -off : off) % (b * L) + b * L) % (b * L);
            for (var x = -b * L + o, j = 0; x < (ax ? h : w); x += b, j++) {
              var ch = q[j % L];
              if (ch === ".") continue;
              c.fillStyle = col[+ch];
              if (ax) c.fillRect(0, x, w, b * 0.8); else c.fillRect(x, 0, b * 0.8, h);
            }
          });
          c.globalAlpha = 1;
        }
      };
    },
    // Soft waves of color running into each other. A pattern stands along the bottom, repeated.
    plasma: function (R, col) {
      var c, w, h, v = R.speed / 5, spr = bgsSprite(R, col), sm = doc.createElement("canvas"), g, img, pal = [], gw = 64, gh = 36;
      var rgb = col.map(function (x) { return [parseInt(x.slice(1, 3), 16), parseInt(x.slice(3, 5), 16), parseInt(x.slice(5, 7), 16)]; });
      for (var i = 0; i < 256; i++) {
        var p = i / 256 * rgb.length, a = rgb[p | 0], b = rgb[((p | 0) + 1) % rgb.length], f = p - (p | 0);
        pal.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
      }
      return {
        init: function (ctx, W, H) {
          c = ctx; w = W; h = H;
          gh = Math.max(8, Math.round(gw * H / Math.max(1, W)));
          sm.width = gw; sm.height = gh; g = sm.getContext("2d"); img = g.createImageData(gw, gh);
        },
        frame: function (t) {
          var fq = 0.05 + R.density * 0.02, T = t * (0.2 + v * 0.6), d = img.data;
          for (var y = 0; y < gh; y++) for (var x = 0; x < gw; x++) {
            var q = Math.sin(x * fq + T) + Math.sin(y * fq * 1.4 - T * 0.7) + Math.sin((x + y) * fq * 0.6 + T * 0.5) +
              Math.sin(Math.sqrt((x - gw / 2) * (x - gw / 2) + (y - gh / 2) * (y - gh / 2)) * fq * 1.2 - T);
            var e = pal[(((q + 4) / 8 * 255 * 2) | 0) % 256], o = (y * gw + x) * 4;
            d[o] = e[0]; d[o + 1] = e[1]; d[o + 2] = e[2]; d[o + 3] = 255;
          }
          g.putImageData(img, 0, 0);
          c.imageSmoothingEnabled = true;
          c.drawImage(sm, 0, 0, w, h);
          if (spr) { var s = h * 0.16; for (var k = s / 2; k < w + s; k += s * 0.9) bgsStamp(c, spr, k, h - s / 2, s, 0); }
        }
      };
    },
    // Quilt blocks: the pattern in each square (or half-square triangles), turned every other block,
    // with stitched seams, the whole quilt panning slowly.
    quilt: function (R, col) {
      var c, w, h, v = R.speed / 5, spr = bgsSprite(R, col);
      return {
        init: function (ctx, W, H) { c = ctx; w = W; h = H; },
        frame: function (t) {
          var S = Math.min(w, h) / (2.5 + R.density * 0.5), ox = t * v * S * 0.25, oy = t * v * S * 0.1;
          c.fillStyle = col[0]; c.fillRect(0, 0, w, h);
          for (var j = Math.floor(oy / S) - 1; j * S - oy < h + S; j++) {
            for (var i = Math.floor(ox / S) - 1; i * S - ox < w + S; i++) {
              var x = i * S - ox, y = j * S - oy, rot = ((i + j) & 1) * 1.5708;
              if (spr) bgsStamp(c, spr, x + S / 2, y + S / 2, S * 0.96, rot);
              else {
                c.fillStyle = bgsInk(col, (i * 3 + j) & 7);
                c.beginPath();
                if ((i + j) & 1) { c.moveTo(x, y); c.lineTo(x + S, y); c.lineTo(x, y + S); }
                else { c.moveTo(x + S, y); c.lineTo(x + S, y + S); c.lineTo(x, y + S); }
                c.closePath(); c.fill();
              }
              c.strokeStyle = "rgba(255,248,231,.7)"; c.lineWidth = Math.max(1, S * 0.012); c.setLineDash([S * 0.04, S * 0.03]);
              c.strokeRect(x + S * 0.03, y + S * 0.03, S * 0.94, S * 0.94); c.setLineDash([]);
            }
          }
        }
      };
    }
  };

  // The ticker: the element moves into a strip fixed to the bottom of the window, followed by a
  // copy hidden from assistive tech so the loop has no gap. A comment marks its place in the
  // page; in Normal it goes back there and the strip is removed.
  var tick = null; // { el, mark, strip, track, copy, style }
  function mountTicker() {
    if (tick || OFF.ticker) return;
    var el = doc.querySelector("[data-weirdmode-ticker]");
    if (!el || !el.parentNode || !el.children.length) return;
    var still = prefersReduced(), kids = null, lines = packList("ticker"), tag = el.children[0].tagName;
    // A pack's lines stand in for the element's own, kept aside.
    if (lines) {
      kids = toArray(el.childNodes);
      el.textContent = "";
      lines.forEach(function (x) { var n = doc.createElement(tag); n.textContent = x; el.appendChild(n); });
    }
    var mark0 = doc.createComment("weirdmode-ticker");
    el.parentNode.insertBefore(mark0, el);
    var strip = doc.createElement("div");
    strip.id = "weirdmode-ticker";
    if (still) strip.className = "wm-still";
    setClass(strip, "wm-dark", !!dark);
    var style = doc.createElement("style");
    style.textContent = TICKER_CSS;
    var track = doc.createElement("div");
    track.className = "wm-track";
    track.appendChild(el);
    var copy = null;
    if (!still) {
      copy = el.cloneNode(true);
      copy.removeAttribute("data-weirdmode-ticker");
      copy.removeAttribute("id");
      toArray(copy.querySelectorAll("[id]")).forEach(function (n) { n.removeAttribute("id"); });
      toArray(copy.querySelectorAll("a,button,input,select,textarea,[tabindex]")).forEach(function (n) { n.setAttribute("tabindex", "-1"); });
      copy.setAttribute("aria-hidden", "true");
      copy.setAttribute("inert", "");
      track.appendChild(copy);
    }
    strip.appendChild(style);
    var view = doc.createElement("div");
    view.className = "wm-view";
    view.appendChild(track);
    strip.appendChild(view);
    // A click on the moving text plays a new skit at once (not one that is playing, or played last).
    // Links, buttons and the docked switch keep working as they do; the text is not made a button for
    // screen readers. A small control, shown only on keyboard focus, does the same for the keyboard.
    var kb = doc.createElement("button");
    kb.type = "button"; kb.className = "wm-kb"; kb.textContent = "Play a skit";
    kb.setAttribute("aria-label", "Play a skit");
    strip.insertBefore(kb, view);
    function hint() { var on = skitAlive(); view.title = on ? "Click for a skit" : ""; view.style.cursor = on ? "pointer" : ""; kb.hidden = !on; }
    function playNew() {
      var n = skitPick();
      if (n && skitReady()) playSkit(n);
    }
    view.addEventListener("mouseover", hint);
    view.addEventListener("click", function (e) {
      var t = e.target;
      if (t && t.closest && t.closest("a,button,input,select,textarea,summary,label,[role=button]")) return;
      playNew();
    });
    kb.addEventListener("focus", hint);
    kb.addEventListener("click", playNew);
    hint();
    root.appendChild(strip);
    // About 50 pixels a second, whatever the length of the lines.
    if (!still) track.style.animationDuration = Math.max(12, Math.round(track.scrollWidth / 2 / 50)) + "s";
    tick = { el: el, mark: mark0, strip: strip, track: track, copy: copy, style: style, kids: kids };
    fitTicker();
    win.addEventListener("resize", fitTicker);
  }
  function unmountTicker() {
    if (!tick) return;
    var t = tick;
    tick = null;
    win.removeEventListener("resize", fitTicker);
    if (t.kids) { t.el.textContent = ""; t.kids.forEach(function (n) { t.el.appendChild(n); }); }
    if (t.mark.parentNode) { t.mark.parentNode.insertBefore(t.el, t.mark); t.mark.parentNode.removeChild(t.mark); }
    if (t.strip.parentNode) t.strip.parentNode.removeChild(t.strip);
    footSync();
    if (skit && skit.needsTick) endSkit();
  }
  // The strip is flush with the bottom of the window, full width. The floating switch (when it is
  // at the bottom) and the sidebar are lifted above it; both go back when the strip goes.
  // The page gets the same room at its foot, so its last lines can scroll clear of the strip.
  // Usually that is a spacer after the body's content (body::after). When body is a grid or a
  // flex row, a spacer would land beside the content, not under it, so body gets the room as
  // extra bottom padding instead, added to its own. (Padding alone fails the other way: on a
  // body of fixed height whose content overflows it, padding sits under the box, not under
  // the content.) The rule lives in the strip's own style element, so it goes with the strip.
  // With the strip and a bottom switch both on the page, the switch docks inside the strip (one
  // bar): it stays the real switch, fixed over the strip's end, its own outline and shadow
  // dropped; the strip keeps that room clear of the scrolling text. A narrow window that cannot
  // spare 45% of its width for the text puts the switch on a row of the bar above the text.
  function dockSync() {
    var st = tick && tick.strip, on = !!(st && sw && POSITION.indexOf("bottom") === 0), hs = sw && sw.host.style;
    if (st) { st.style.removeProperty("--wm-h"); st.style.paddingTop = st.style.paddingLeft = st.style.paddingRight = ""; }
    if (sw) setClass(sw.box, "wm-dock", on);
    if (!sw) return;
    cornerPos(hs, on);
    if (!on) return;
    var W = win.innerWidth, text = W < 640 ? 34 : 44, r = sw.box.getBoundingClientRect(), hh = Math.ceil(r.height) || 40, ww = Math.ceil(r.width) || 250;
    var row = W < 640 && W - ww - 36 < W * 0.45, bar = row ? text + hh + 8 : Math.max(text, hh + 9);
    st.style.setProperty("--wm-h", bar + "px");
    if (row) st.style.paddingTop = hh + 8 + "px"; else st.style[POSITION === "bottom-left" ? "paddingLeft" : "paddingRight"] = ww + 24 + "px";
    hs.setProperty("bottom", "calc(env(safe-area-inset-bottom,0px) + " + (row ? text + 1 : Math.round((bar - 3 - hh) / 2)) + "px)", "important");
  }
  function footSync() {
    dockSync();
    if (ctl) ctl.host.style.setProperty("--wm-foot", (tick ? tick.strip.offsetHeight : 0) + "px");
  }
  function fitTicker() {
    if (!tick) return;
    dockSync();
    var room = tick.strip.offsetHeight + 10, rule = "html[data-weirdmode=weird]>body::after{content:'';display:block;height:" + room + "px}";
    var sheet = tick.style.sheet, bs = doc.body && win.getComputedStyle(doc.body);
    if (bs && (/grid/.test(bs.display) || (/flex/.test(bs.display) && !/column/.test(bs.flexDirection)))) {
      if (sheet) sheet.disabled = true;
      var own = parseFloat(bs.paddingBottom) || 0;
      if (sheet) sheet.disabled = false;
      rule = "html[data-weirdmode=weird]>body{padding-bottom:" + Math.round(own + room) + "px!important}";
    }
    tick.style.textContent = TICKER_CSS + "\n" + rule;
    footSync();
  }

  // Skits: short scenes that play over the page, on the top edge of the ticker strip (the
  // bottom of the window when there is no ticker). One at a time, with a quiet gap between.
  // The layer is one fixed element with inline SVG built here, never clickable or focusable. It
  // exists only while a skit plays: when one ends, in Normal, with the part off, under reduced
  // motion, or in a hidden tab, it is gone with its style and its timers.
  var SKIT_NAMES = ["cat", "parade", "saucer", "fishing"];
  var SKIT_NEEDS = { saucer: 1, fishing: 1 }; // these two need the ticker
  var SKIT_REAL = { cat: "cat-yarn" }; // a catalog skit by another name that is the real one (parade, saucer, fishing share theirs)
  var SKIT_H = { cat: 90, parade: 132, saucer: 175, fishing: 155 }; // tallest point above the floor, in drawing units
  var SKIT_NS = "http://www.w3.org/2000/svg", INK = "#1d1a2f";
  var SKIT_CSS = [
    "#weirdmode-skits{all:initial;position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483646;pointer-events:none;display:block}",
    "#weirdmode-skits svg{position:absolute;left:0;bottom:0;overflow:visible}",
    "#weirdmode-skits *{pointer-events:none}",
    ".wmk-go{animation:wmk-go linear both}",
    ".wmk-lf,.wmk-lb{transform-box:fill-box;transform-origin:50% 8%;animation:wmk-leg .3s ease-in-out infinite alternate}",
    ".wmk-lb{animation-direction:alternate-reverse}",
    "@keyframes wmk-leg{from{transform:rotate(-24deg)}to{transform:rotate(24deg)}}",
    ".wmk-bob{animation:wmk-bob .3s ease-in-out infinite alternate}.wmk-b2{animation-delay:.15s}",
    "@keyframes wmk-bob{to{transform:translateY(-5px)}}",
    ".wmk-spin{transform-box:fill-box;transform-origin:center;animation:wmk-spin .7s linear infinite}",
    "@keyframes wmk-spin{to{transform:rotate(360deg)}}",
    ".wmk-wave{transform-box:fill-box;transform-origin:0 50%;animation:wmk-wave .5s ease-in-out infinite alternate}",
    "@keyframes wmk-wave{from{transform:skewY(-8deg)}to{transform:skewY(6deg)}}",
    ".wmk-hit{transform-box:fill-box;transform-origin:0 0;animation:wmk-hit .3s ease-in-out infinite alternate}",
    "@keyframes wmk-hit{from{transform:rotate(-18deg)}to{transform:rotate(12deg)}}",
    ".wmk-hover{animation:wmk-hover 1.6s ease-in-out infinite alternate}",
    "@keyframes wmk-hover{from{transform:translateY(-6px)}to{transform:translateY(6px)}}",
    ".wmk-beam{animation:wmk-beam .9s ease-in-out infinite alternate}",
    "@keyframes wmk-beam{from{opacity:.55}to{opacity:.9}}",
    ".wmk-rise{transform-box:fill-box;transform-origin:center;animation:wmk-rise 3s ease-in infinite}",
    "@keyframes wmk-rise{0%{transform:translateY(0);opacity:1}65%{transform:translateY(-70px);opacity:1}100%{transform:translateY(-100px) scale(.3);opacity:0}}",
    ".wmk-drop{animation:wmk-drop linear both}",
    "@keyframes wmk-drop{0%{transform:translateY(-160px);opacity:0}12%{transform:none;opacity:1}88%{transform:none;opacity:1}100%{transform:translateY(-160px);opacity:0}}",
    ".wmk-float{animation:wmk-float 1.1s ease-in-out infinite alternate}",
    "@keyframes wmk-float{from{transform:translateY(-2px)}to{transform:translateY(3px)}}",
    ".wmk-ripple{transform-box:fill-box;transform-origin:center;animation:wmk-ripple 1.6s ease-out infinite}",
    "@keyframes wmk-ripple{from{transform:scale(.6);opacity:1}to{transform:scale(1.3);opacity:.2}}",
    ".wmk-jump{transform-box:fill-box;transform-origin:center;animation:wmk-jump 3s ease-in-out 1s infinite both}",
    "@keyframes wmk-jump{0%{transform:translate(-45px,40px) rotate(-60deg)}50%{transform:translate(0,-42px) rotate(0)}100%{transform:translate(45px,40px) rotate(60deg)}}"
  ].join("\n");

  // Small builders for the drawings: every shape is made with createElementNS from literals here.
  function se(tag, a, kids) {
    var e = doc.createElementNS(SKIT_NS, tag), k;
    for (k in a) if (own(a, k) && a[k] != null) e.setAttribute(k, a[k]);
    for (k = 0; kids && k < kids.length; k++) e.appendChild(kids[k]);
    return e;
  }
  function sh(tag, a, f, w) { a.fill = f; if (w !== 0) { a.stroke = INK; a["stroke-width"] = w || 3; } return se(tag, a); }
  function gr(a, kids) { return se("g", a, kids); }
  function ci(x, y, r, f, w, c) { return sh("circle", { cx: x, cy: y, r: r, "class": c }, f, w); }
  function el(x, y, rx, ry, f, w) { return sh("ellipse", { cx: x, cy: y, rx: rx, ry: ry }, f, w); }
  function rc(x, y, w, h, r, f, c) { return sh("rect", { x: x, y: y, width: w, height: h, rx: r, "class": c }, f); }
  function pa(d, f, w, c) { return sh("path", { d: d, "stroke-linejoin": "round", "class": c }, f, w); }
  function ln(d, w, c, k) { return se("path", { d: d, fill: "none", stroke: c, "stroke-width": w, "stroke-linecap": "round", "class": k }); }
  function eye(x, y, r) { return gr({}, [ci(x, y, r, "#fff", 2), ci(x + r / 3, y, r / 2, INK, 0)]); }
  function leg(x, y, w, h, f, c) { return rc(x, y, w, h, w / 2, f, c); }

  // Each drawing stands on y=0 (the floor), in units that the layer scales; u is the width in units.
  function skCat(u) {
    return { from: -190, to: u + 30, g: gr({ transform: "translate(0 -84)" }, [
      gr({ "class": "wmk-bob" }, [
        leg(30, 58, 10, 26, "#d97706", "wmk-lb"), leg(77, 58, 10, 26, "#d97706", "wmk-lf"),
        ln("M26 50C10 46 3 30 10 13", 13, INK), ln("M26 50C10 46 3 30 10 13", 7, "#f59e0b"),
        el(58, 52, 36, 19, "#f59e0b"), el(60, 61, 22, 6, "#ffe9b8", 0), ln("M44 35q4 8 0 14M56 33q4 8 0 15M68 34q4 8 0 14", 3.5, "#c2410c"),
        leg(38, 58, 11, 26, "#f59e0b", "wmk-lf"), leg(85, 58, 11, 26, "#f59e0b", "wmk-lb"),
        pa("M81 24L83 4L97 17Z", "#f59e0b"), pa("M101 17L113 5L115 27Z", "#f59e0b"), pa("M85 19L86 10L92 16ZM104 16L110 10L111 21Z", "#ff6aa8", 0),
        ci(98, 34, 19, "#f59e0b"), el(96, 31, 3.4, 4.4, INK, 0), el(107, 31, 3.4, 4.4, INK, 0), ci(97.2, 29.4, 1.3, "#fff", 0), ci(108.2, 29.4, 1.3, "#fff", 0),
        pa("M100 38L106 38L103 41.5Z", "#e11d74", 0), ln("M103 41.5q-2 4-5 2M103 41.5q2 4 5 2", 2, INK), ln("M110 38L124 35M110 41L124 43", 1.6, INK)]),
      ln("M138 80Q122 92 104 85", 3, "#e11d74"),
      gr({ "class": "wmk-spin" }, [ci(152, 68, 16, "#ff6aa8"), ln("M140 61Q152 72 164 62M139 71Q152 82 165 71M146 54Q158 66 157 83", 2, "#7a2c52")])]) };
  }
  function skParade() {
    var P = function (x, n, kids) { return gr({ transform: "translate(" + x + " 0)" }, [gr({ "class": "wmk-bob" + (n ? " wmk-b2" : "") }, kids)]); };
    return { from: -560, to: null, g: gr({}, [
      P(0, 0, [leg(-10, -14, 8, 14, "#d97706", "wmk-lf"), leg(3, -14, 8, 14, "#d97706", "wmk-lb"),
        pa("M0 -62C22 -42 24 -12 0 -12C-24 -12-22 -42 0 -62Z", "#ffc23a"), ci(-6, -32, 2.8, INK, 0), ci(7, -32, 2.8, INK, 0),
        ci(-12, -24, 3, "#ff6aa8", 0), ci(13, -24, 3, "#ff6aa8", 0), pa("M14 -30L34 -40L34 -22Z", "#ff7a59", 2.5)]),
      P(95, 1, [leg(-13, -16, 9, 16, "#e11d74", "wmk-lb"), leg(4, -16, 9, 16, "#e11d74", "wmk-lf"), ln("M0 -60L-4 -78", 3, INK),
        ci(-4, -81, 5, "#ffc23a", 2.5), ci(0, -38, 26, "#ff6aa8"), eye(-11, -42, 5), eye(1, -49, 5), eye(12, -42, 5), ln("M-8 -28q8 7 16 0", 2.5, INK)]),
      P(195, 0, [ln("M-10 -16L-10 0", 5, INK, "wmk-lf"), ln("M10 -16L10 0", 5, INK, "wmk-lb"), rc(-26, -66, 52, 52, 9, "#7bd88f"),
        ci(0, -46, 13, "#fff", 2.5), ci(4, -45, 6, INK, 0), ln("M-8 -25L8 -25", 3, INK), ln("M-26 -40L-36 -32M26 -40L36 -48", 4, INK)]),
      P(295, 1, [leg(-14, -18, 9, 18, "#4d2c7e", "wmk-lb"), leg(4, -18, 9, 18, "#4d2c7e", "wmk-lf"), rc(-22, -74, 44, 60, 22, "#8ea6ff"),
        eye(-8, -56, 5.5), eye(8, -56, 5.5), ln("M-6 -46q6 5 12 0", 2, INK), rc(-14, -100, 28, 24, 3, "#e11d74"), rc(-21, -80, 42, 7, 3.5, INK),
        ci(0, -105, 6, "#ffc23a", 2.5), rc(-19, -38, 38, 20, 0, "#ff5f6d"), el(0, -38, 19, 5, "#fff6e0"),
        gr({ "class": "wmk-hit" }, [ln("M-12 -58L-4 -42", 3.5, INK), ci(-4, -42, 3.5, "#ffc23a", 2)])]),
      P(400, 0, [leg(-14, -18, 9, 18, "#1d6fd0", "wmk-lf"), leg(2, -18, 9, 18, "#1d6fd0", "wmk-lb"), ln("M24 -28L24 -128", 4, INK),
        pa("M24 -128L62 -117L24 -104Z", "#ffc23a", 3, "wmk-wave"), el(0, -34, 23, 19, "#3fa9ff"),
        ln("M2 -50C2 -66 4 -76 8 -84", 14, INK), ln("M2 -50C2 -66 4 -76 8 -84", 8, "#3fa9ff"), ci(10, -90, 14, "#3fa9ff"),
        eye(8, -93, 5), eye(19, -91, 4), ln("M10 -83q5 4 10 0", 2, INK), ln("M14 -34L24 -36", 5, INK)])]) };
  }
  function skSaucer(u, dur) {
    var star = function (x, y) { return pa("M" + x + " " + (y - 8) + "L" + (x + 2.7) + " " + (y - 2.7) + "L" + (x + 8) + " " + y + "L" + (x + 2.7) + " " + (y + 2.7) + "L" + x + " " + (y + 8) + "L" + (x - 2.7) + " " + (y + 2.7) + "L" + (x - 8) + " " + y + "L" + (x - 2.7) + " " + (y - 2.7) + "Z", "#fff", 2); };
    var lamp = function (x, y) { return ci(x, y, 6, "#ffc23a", 2); };
    var chip = se("text", { x: 0, y: -12, "text-anchor": "middle", fill: "#fff6e0", "font-size": 18, "font-weight": 600, "font-family": "system-ui,sans-serif" });
    chip.textContent = "confetti";
    return { g: gr({ transform: "translate(" + Math.round(u * (0.3 + Math.random() * 0.4)) + " 0)" }, [gr({ "class": "wmk-drop", style: "animation-duration:" + dur + "s" }, [
      pa("M-34 -108L34 -108L92 0L-92 0Z", "rgba(255,243,160,.72)", 3, "wmk-beam"),
      gr({ "class": "wmk-rise" }, [rc(-52, -34, 104, 34, 6, INK), chip, star(-62, -44), star(64, -26)]),
      gr({ transform: "translate(0 -118)" }, [gr({ "class": "wmk-hover" }, [
        pa("M-42 -8A42 38 0 0 1 42 -8Z", "#c9f1ff", 0), ln("M-9 -38L-14 -52M9 -38L14 -52", 2.5, INK), ci(-14, -53, 3.5, "#ffc23a", 0), ci(14, -53, 3.5, "#ffc23a", 0),
        ci(0, -22, 16, "#7bd88f", 2.5), eye(-6, -25, 4), eye(6, -25, 4), ln("M-5 -15q5 3 10 0", 2, INK),
        ln("M-42 -8A42 38 0 0 1 42 -8", 3.5, INK), ln("M-28 -24A30 30 0 0 1 -10 -40", 4, "#fff"),
        el(0, 18, 38, 10, "#565b7e"), el(0, 0, 104, 24, "#b8b2ca", 3.5), lamp(-72, 2), lamp(-36, 5), lamp(0, 5), lamp(36, 5), lamp(72, 2)])])])]) };
  }
  function skFishing(u, dur) {
    var x = Math.round(u * (0.3 + Math.random() * 0.25)), fx = x + 178;
    return { g: gr({}, [
      gr({ transform: "translate(" + x + " -45)" }, [
        rc(-16, -6, 11, 42, 5.5, "#3fa9ff"), el(-9, 38, 10, 7, "#ff5f6d"), rc(2, -6, 11, 42, 5.5, "#3fa9ff"), el(9, 38, 10, 7, "#ff5f6d"),
        el(-2, -36, 34, 37, "#3fa9ff"), el(4, -22, 20, 16, "#c9f1ff", 0), eye(4, -50, 6), eye(20, -50, 6), ln("M6 -36q7 6 14 0", 2.5, INK),
        pa("M-30 -66Q-2 -96 26 -66Z", "#ffc23a"), el(-2, -66, 38, 7, "#ffc23a"), ln("M-26 -74L22 -74", 4, "#ff5f6d"),
        ln("M14 -24L38 -30", 11, INK), ln("M14 -24L38 -30", 6, "#3fa9ff"), ln("M24 -16L150 -104", 8, INK), ln("M24 -16L150 -104", 4, "#b7793a"), ci(38, -30, 6, "#3fa9ff", 2.5)]),
      ln("M" + (x + 150) + " -149Q" + (fx - 2) + " -60 " + fx + " -8", 2, INK),
      gr({ "class": "wmk-ripple" }, [sh("ellipse", { cx: fx, cy: 0, rx: 24, ry: 4, "stroke-width": 2.5, stroke: "#3fd8ff" }, "none", 0), sh("ellipse", { cx: fx, cy: 0, rx: 40, ry: 6, "stroke-width": 2, stroke: "#3fd8ff" }, "none", 0)]),
      gr({ "class": "wmk-float" }, [ci(fx, -6, 8, "#fff", 2.5), pa("M" + (fx - 8) + " -6A8 8 0 0 1 " + (fx + 8) + " -6Z", "#ff5f6d", 2.5)]),
      gr({ transform: "translate(" + (fx + 38) + " 0)" }, [gr({ "class": "wmk-jump" }, [pa("M-12 0L-22 -7L-22 7Z", "#ff7a59", 2), el(0, 0, 13, 7, "#ff7a59", 2.5), ci(6, -2, 1.8, INK, 0)])])]) };
  }
  var SKITS = { cat: skCat, parade: skParade, saucer: skSaucer, fishing: skFishing };

  var skit = null, skitTimer = 0; // skit: { name, layer, timer, needsTick }
  var skitLast = "";
  function skitAlive() { return featuresOn && !OFF.scenes && !prefersReduced(); }
  function skitPaused() {
    var p = false;
    if (PAUSE) { try { p = !!doc.querySelector(PAUSE); } catch (e) {} }
    return p;
  }
  function skitReady() { return skitAlive() && !doc.hidden && !skitPaused(); }
  function removeSkit() {
    if (!skit) return;
    var s = skit;
    skit = null;
    clearTimeout(s.timer);
    if (s.raf) skitUnraf(s.raf);
    if (s.layer && s.layer.parentNode) s.layer.parentNode.removeChild(s.layer);
    if (s.on) fire("weirdmode:skit", { name: s.name, playing: false });
  }
  // A skit is over: the layer goes, and the next one is set for later while skits are still on.
  function endSkit() {
    removeSkit();
    if (skitAlive() && !skitTimer) skitSchedule(false);
  }
  function stopSkits() { clearTimeout(skitTimer); skitTimer = 0; removeSkit(); }
  function skitSchedule(first) {
    clearTimeout(skitTimer);
    skitTimer = 0;
    if (skitAlive()) skitTimer = setTimeout(skitStep, (first ? 8 + Math.random() * 7 : 25 + Math.random() * 20) * 1000);
    catalogMaybeLoad();
  }
  function skitStep() {
    skitTimer = 0;
    if (!skitAlive()) return;
    if (!skitReady()) { skitTimer = setTimeout(skitStep, 5000); return; }
    var n = skitPick();
    if (!n || !playSkit(n)) skitSchedule(false);
  }
  // Every name: the catalog's skits (once it is ready), then the built-in ones it does not replace.
  function skitNames() {
    var c = CAT_SKITS.map(function (k) { return k.id; });
    return c.concat(SKIT_NAMES.filter(function (n) { return !catSkitOf(n) && !catSkitOf(SKIT_REAL[n]); }));
  }
  function catSkitOf(n) {
    for (var i = 0; i < CAT_SKITS.length; i++) if (CAT_SKITS[i].id === n) return CAT_SKITS[i];
    return null;
  }
  function skitSheetIds(k) {
    var o = [];
    k.actors.forEach(function (a) {
      [a.sheet].concat(a.steps.map(function (s) { return s.sheet; })).forEach(function (id) { if (id && o.indexOf(id) < 0) o.push(id); });
    });
    return o;
  }
  function skitBad(k) { return skitSheetIds(k).some(function (id) { return SHEET_BAD[id]; }); }
  function vecPool() { return SKIT_NAMES.filter(function (n) { return tick || !SKIT_NEEDS[n]; }); }
  // A random skit: from the catalog's skits whose sheets have not failed when there are any, else
  // the built-in ones that can play here. Never the one playing, nor the last one when there is a choice.
  function skitPick() {
    var cur = skit && skit.name, pool = CAT_SKITS.filter(function (k) { return !skitBad(k); }).map(function (k) { return k.id; });
    if (!pool.length) pool = vecPool();
    var p = pool.filter(function (n) { return n !== cur && n !== skitLast; });
    if (!p.length) p = pool.filter(function (n) { return n !== cur; });
    return p.length ? p[(Math.random() * p.length) | 0] : null;
  }
  // Play one now: true if it started. Not in Normal, with the part off, under reduced motion, in a
  // hidden tab, while data-pause matches, or (saucer, fishing) without a ticker on the page.
  // A catalog skit is true once its sheets are on their way; if one fails, a built-in one plays.
  function playSkit(name, secs) {
    name = String(name);
    var k = catSkitOf(name) || (own(SKIT_REAL, name) ? catSkitOf(SKIT_REAL[name]) : null);
    return k ? playCat(k) : playVec(name, secs);
  }
  function playVec(name, secs) {
    if (!own(SKITS, name) || !skitReady() || (SKIT_NEEDS[name] && !tick)) return false;
    clearTimeout(skitTimer);
    skitTimer = 0;
    removeSkit();
    var W = win.innerWidth, H = win.innerHeight, floor = tick ? tick.strip.offsetHeight : 0;
    var s = Math.max(0.3, Math.min(W < 640 ? 0.7 : 1, (H / 4 - floor) / SKIT_H[name]));
    var sh2 = Math.ceil(SKIT_H[name] * s) + floor + 14, fy = sh2 - floor;
    var dur = secs > 0 ? Math.min(60, secs) : 8 + Math.random() * 6;
    var d = SKITS[name](W / s, dur), css = SKIT_CSS, inner = d.g;
    if (d.from != null) {
      var to = d.to == null ? W / s + 40 : d.to;
      css += "\n@keyframes wmk-go{from{transform:translateX(" + d.from + "px)}to{transform:translateX(" + to + "px)}}";
      inner = gr({ "class": "wmk-go", style: "animation-duration:" + dur + "s" }, [d.g]);
    }
    var svg = se("svg", { width: W, height: sh2, viewBox: "0 0 " + W + " " + sh2, "aria-hidden": "true", focusable: "false" }, [
      se("defs", {}, [se("clipPath", { id: "wmk-clip" }, [se("rect", { x: -2000, y: -5000, width: W + 4000, height: fy + 5000 + 2 })])]),
      gr({ "clip-path": "url(#wmk-clip)" }, [gr({ transform: "translate(0 " + fy + ") scale(" + s + ")" }, [inner])])]);
    var layer = skitLayer(css);
    layer.appendChild(svg);
    skitLast = name;
    skit = { name: name, layer: layer, on: true, needsTick: !!SKIT_NEEDS[name], timer: setTimeout(endSkit, dur * 1000 + 300) };
    fire("weirdmode:skit", { name: name, playing: true });
    return true;
  }
  function skitLayer(css) {
    var layer = doc.createElement("div"), style = doc.createElement("style");
    layer.id = "weirdmode-skits";
    layer.setAttribute("aria-hidden", "true");
    style.textContent = css;
    layer.appendChild(style);
    root.appendChild(layer);
    return layer;
  }
  // A catalog skit whose sheets failed: the built-in one of the same name, else another built-in one.
  function skitFallback(n) {
    for (var d in SKIT_REAL) if (own(SKIT_REAL, d) && SKIT_REAL[d] === n) n = d;
    if (!own(SKITS, n) || (SKIT_NEEDS[n] && !tick)) {
      var p = vecPool(), q = p.filter(function (x) { return x !== skitLast; });
      if (q.length) p = q;
      n = p.length ? p[(Math.random() * p.length) | 0] : "";
    }
    return n ? playVec(n) : false;
  }
  function skitNow() { return win.performance && performance.now ? performance.now() : +new Date(); }
  var skitRaf = win.requestAnimationFrame ? function (f) { return win.requestAnimationFrame(f); } : function (f) { return setTimeout(f, 16); };
  var skitUnraf = win.cancelAnimationFrame ? function (i) { win.cancelAnimationFrame(i); } : clearTimeout;
  // Sheets load as pictures only now, each checked against its declared size; a sheet that fails
  // is not tried again while the page is open.
  function playCat(k) {
    if (!skitReady()) return false;
    if (skitBad(k)) return skitFallback(k.id);
    clearTimeout(skitTimer);
    skitTimer = 0;
    removeSkit();
    var need = skitSheetIds(k), left = need.length, s = { name: k.id, layer: null, needsTick: !!tick, timer: 0, raf: 0 };
    skit = s;
    skitLast = k.id;
    function go() {
      if (skit !== s) return;
      if (skitBad(k)) { skit = null; if (!skitFallback(k.id)) endSkit(); return; }
      if (!skitReady()) { endSkit(); return; }
      catRun(k, s);
    }
    need.forEach(function (id) {
      if (SHEET_OK[id]) { if (!--left) go(); return; }
      var sh = CAT_SHEETS[id], im = new Image(), fin = false, t = setTimeout(function () { end(false); }, 8000);
      function end(ok) {
        if (fin) return;
        fin = true;
        clearTimeout(t);
        if (ok && im.naturalWidth === sh.width && im.naturalHeight === sh.height) SHEET_OK[id] = true; else SHEET_BAD[id] = true;
        if (!--left) go();
      }
      im.onload = function () { end(true); };
      im.onerror = function () { end(false); };
      im.src = sh.url;
    });
    return true;
  }
  var SPRITE_CSS = "#weirdmode-skits .wmk-a,#weirdmode-skits .wmk-a img{all:initial;position:absolute;display:block;pointer-events:none}" +
    "#weirdmode-skits .wmk-a{overflow:hidden}#weirdmode-skits .wmk-a img{left:0;top:0;max-width:none;visibility:inherit;image-rendering:crisp-edges;image-rendering:pixelated}";
  // Positions are worked out left to right, the actor's bottom middle, in pixels; right to left
  // mirrors them and flips the pictures. A follower walks its leader's path gap pixels behind (and
  // finishes it); an attached actor rides along with its leader from its time on.
  function catRun(k, s) {
    var W = win.innerWidth, H = win.innerHeight, floor = tick ? tick.strip.offsetHeight : 0, P = {}, top = 1;
    var rtl = k.dir === "rtl" || (k.dir === "random" && Math.random() < 0.5);
    function base(a) { return a.attach ? base(k.by[a.attach.actor]) + a.attach.dy : a.lift; }
    k.actors.forEach(function (a) { top = Math.max(top, base(a) + a.height); });
    var z = Math.max(0.3, Math.min(W < 640 ? 0.75 : 1, (H / 4 - floor) / top));
    function plan(a) {
      if (P[a.id]) return P[a.id];
      var sh = CAT_SHEETS[a.sheet], x = a.x, t = 0, segs = [], sw = [{ t: 0, sh: sh }], mv = [], S = 0, L;
      a.steps.forEach(function (st) { if (x === undefined && st.k === "move") x = st.from; });
      if (x === undefined) x = 0.5;
      a.steps.forEach(function (st) {
        if (st.k === "sheet") { sh = CAT_SHEETS[st.sheet]; sw.push({ t: t, sh: sh }); return; }
        var ms = st.k === "once" ? 1000 * sh.frames / sh.fps : st.ms, x1 = st.k === "move" ? st.to : x, x0 = st.k === "move" ? st.from : x;
        segs.push({ t0: t, t1: t + ms, x0: x0 * W, x1: x1 * W, once: st.k === "once" });
        if (st.k === "move") { mv.push(segs[segs.length - 1]); S += Math.abs(x1 - x0) * W; }
        x = x1; t += ms;
      });
      var p = P[a.id] = { a: a, sc: a.height * z / CAT_SHEETS[a.sheet].ch, dur: t, segs: segs, sw: sw, S: S, start: a.delay,
        hide: a.steps.length && a.steps[a.steps.length - 1].k === "once" }, last = segs[segs.length - 1];
      var fx = segs.length ? segs[0].x0 : x * W, lx = segs.length ? last.x1 : fx;
      p.v = last && mv.indexOf(last) >= 0 ? Math.abs(last.x1 - last.x0) / (last.t1 - last.t0) : 0;
      p.y = function () { return a.lift * z; };
      p.x = function (tt) {
        var u = tt - p.start;
        for (var i = 0; i < segs.length; i++) {
          var g = segs[i];
          if (u <= g.t1) return u <= g.t0 ? g.x0 : g.x0 + (g.x1 - g.x0) * (u - g.t0) / (g.t1 - g.t0);
        }
        return lx;
      };
      // Distance along the path at a time (past the end it runs on at the last speed), and the place at a distance.
      p.s = function (tt) {
        var u = tt - p.start, d = 0;
        for (var i = 0; i < mv.length; i++) {
          var g = mv[i], len = Math.abs(g.x1 - g.x0);
          if (u <= g.t0) return d;
          if (u < g.t1) return d + len * (u - g.t0) / (g.t1 - g.t0);
          d += len;
        }
        return S + Math.max(0, u - p.dur) * p.v;
      };
      p.at = function (d) {
        if (d <= 0) return fx + d * (mv.length && mv[0].x1 < mv[0].x0 ? -1 : 1);
        for (var i = 0; i < mv.length; i++) {
          var g = mv[i], len = Math.abs(g.x1 - g.x0);
          if (d <= len) return g.x0 + (g.x1 > g.x0 ? d : -d);
          d -= len;
        }
        return lx;
      };
      p.end = p.start + p.dur;
      if (a.follow) {
        L = plan(k.by[a.follow.actor]);
        var r = L.root || L, gap = (L.root ? L.gap : 0) + a.follow.gap * z;
        p.start = L.start + a.delay;
        if (r.S > 0) {
          p.root = r; p.gap = gap;
          p.x = function (tt) { return r.at(Math.min(r.S, r.s(tt) - gap)); };
          p.end = Math.max(p.start + p.dur, r.end + (r.v > 0 ? gap / r.v : 0));
        } else {
          p.x = function (tt) { return L.x(tt) - a.follow.gap * z; };
          p.end = Math.max(p.start + p.dur, L.end);
        }
      } else if (a.attach) {
        L = plan(k.by[a.attach.actor]);
        p.start = L.start + (a.attach.at !== undefined ? a.attach.at * (L.end - L.start) : a.attach.ms) + a.delay;
        p.end = p.start + p.dur;
        p.x = function (tt) { return L.x(tt) + a.attach.dx * z; };
        p.y = function (tt) { return L.y(tt) + a.attach.dy * z; };
      }
      return p;
    }
    var endT = 0, layer = skitLayer(SKIT_CSS + "\n" + SPRITE_CSS);
    k.actors.forEach(function (a) {
      var p = plan(a), sh = CAT_SHEETS[a.sheet];
      endT = Math.max(endT, p.end);
      p.box = doc.createElement("div"); p.img = doc.createElement("img");
      p.box.className = "wmk-a";
      p.img.alt = "";
      p.img.setAttribute("draggable", "false");
      p.box.style.zIndex = String(a.z);
      p.box.style.width = sh.cw * p.sc + "px";
      if (rtl) p.box.style.transform = "scaleX(-1)";
      p.box.appendChild(p.img);
      layer.appendChild(p.box);
    });
    endT = Math.min(endT, k.maxMs, 60000);
    function draw(tt) {
      k.actors.forEach(function (a) {
        var p = P[a.id], u = tt - p.start, b = p.box, on = u >= 0 && !(p.hide && tt > p.end), sw = p.sw[0], g = null, i, f;
        b.style.visibility = on ? "visible" : "hidden";
        if (!on) return;
        for (i = 1; i < p.sw.length; i++) if (p.sw[i].t <= u) sw = p.sw[i];
        for (i = 0; i < p.segs.length; i++) if (p.segs[i].once && u >= p.segs[i].t0 && u < p.segs[i].t1) g = p.segs[i];
        var sh = sw.sh, w = sh.cw * p.sc, x = p.x(tt);
        f = Math.floor((u - (g ? g.t0 : sw.t)) * sh.fps / 1000);
        f = g || !sh.loop ? Math.min(f, sh.frames - 1) : f % sh.frames;
        if (p.img.getAttribute("src") !== sh.url) {
          p.img.src = sh.url;
          p.img.style.width = sh.width * p.sc + "px"; p.img.style.height = sh.ch * p.sc + "px";
          b.style.width = w + "px"; b.style.height = sh.ch * p.sc + "px";
        }
        p.img.style.left = -f * w + "px";
        b.style.left = ((rtl ? W - x : x) - w / 2) + "px";
        b.style.bottom = floor + p.y(tt) + "px";
        b.setAttribute("data-frame", String(f));
      });
    }
    var t0 = skitNow();
    function tickf() {
      if (skit !== s) return;
      var tt = skitNow() - t0;
      if (tt >= endT) { endSkit(); return; }
      draw(tt);
      s.raf = skitRaf(tickf);
    }
    s.layer = layer; s.on = true; s.rtl = rtl; s.t0 = t0;
    s.timer = setTimeout(endSkit, endT + 500);
    draw(0);
    s.raf = skitRaf(tickf);
    fire("weirdmode:skit", { name: k.id, playing: true });
  }
  // A hidden tab or a resized window ends the skit on the spot (its drawing no longer fits).
  doc.addEventListener("visibilitychange", function () { if (doc.hidden && skit) endSkit(); });
  win.addEventListener("resize", function () { if (skit) endSkit(); });

  // Shown in one mode only: the hidden attribute, plus a rule in Weird so nothing flashes.
  function onlyMode() {
    qsa("[data-weirdmode-only]").forEach(function (el) {
      var want = el.getAttribute("data-weirdmode-only");
      if (want !== "weird" && want !== "normal") return;
      if (want === mode) el.removeAttribute("hidden"); else el.setAttribute("hidden", "");
    });
  }

  // The shared timer.
  function rotating() {
    if (!OFF.taglines && TAGS.some(function (r) {
      var L = tagList(r);
      return L.length > 1 && inPage(r.el) && !(PINS.taglines != null && L.indexOf(PINS.taglines) >= 0);
    })) return true;
    if (!OFF.pictures && IMGS.some(function (r) { return inPage(r.el) && !imgPin(r) && (r.list.length > 1 || liveSource(r)); })) return true;
    return !OFF.titles && titlePin() == null && qsa("[data-weirdmode-title]").some(function (el) { return titleFor(el) === titleStyle; });
  }
  function syncTimer() {
    var want = featuresOn && !prefersReduced() && rotating();
    if (want && !rotTimer) rotTimer = setInterval(function () { if (!doc.hidden) rotate(); }, ROTATE * 1000);
    else if (!want && rotTimer) { clearInterval(rotTimer); rotTimer = 0; }
  }
  function rotate() {
    if (!featuresOn) return false;
    scanTags(); scanImgs();
    if (!OFF.titles) nextStyle();
    drawTitles();
    TAGS.forEach(function (r) { showTag(r, 1); });
    IMGS.forEach(function (r) { if (!imgPin(r) && !r.chr) stepImg(r); });
    rotCount++;
    fire("weirdmode:rotate", { count: rotCount, title: titleStyle });
    return true;
  }

  function enterFeatures() {
    if (featuresOn) return;
    featuresOn = true;
    addFeatureStyle();
    addFonts();
    onlyMode();
    drawTitles();
    scanTags(); scanImgs();
    TAGS.forEach(function (r) { showTag(r, 1); });
    IMGS.forEach(function (r) { stepImg(r); });
    mountTicker();
    syncTimer();
    skitSchedule(true);
    catalogMaybeLoad();
    chrMaybeLoad();
    bgsMaybeLoad();
  }
  function leaveFeatures() {
    if (rotTimer) { clearInterval(rotTimer); rotTimer = 0; }
    var was = featuresOn;
    featuresOn = false;
    onlyMode();
    if (!was) return;
    stopSkits();
    unmountTicker();
    IMGS.forEach(releaseImg);
    TAGS.forEach(restoreTag);
    clearTitles();
    removeFonts();
    removeFeatureStyle();
    IMGS = IMGS.filter(function (r) { return inPage(r.el); });
  }
  function onMotionChange() {
    if (!featuresOn) return;
    unmountTicker(); mountTicker();
    if (prefersReduced()) stopSkits(); else skitSchedule(true);
    syncTimer();
    catRepick();
  }
  (function () {
    var mq = win.matchMedia ? win.matchMedia("(prefers-reduced-motion: reduce)") : null;
    if (mq) { if (mq.addEventListener) mq.addEventListener("change", onMotionChange); else if (mq.addListener) mq.addListener(onMotionChange); }
  })();
  // A page loaded in Weird gets the rules at once, before its body is drawn.
  if (mode === "weird") addFeatureStyle();

  // ---------------------------------------------------------------------------------------
  // The engine: one full-viewport canvas, cycling the picks. It exists only in Weird mode;
  // in Normal mode there is no canvas, no style, no timer and no animation frame.
  // ---------------------------------------------------------------------------------------
  var order = null, idx = 0, eng = null;

  function pickOrder() {
    var pk = packList("backgrounds");
    order = (pk || PICKS).filter(function (id) { return BY_ID[id]; });
    if (!hasGL()) {
      order = order.filter(function (id) { return BY_ID[id].kind === "2d"; });
      if (!order.length) order = LIST.filter(function (d) { return d.kind === "2d" && !d.seasonal; }).map(function (d) { return d.id; });
    }
    if (wantBg && (!pk || pk.indexOf(wantBg) >= 0) && (BY_ID[wantBg].kind === "2d" || hasGL())) {
      if (order.indexOf(wantBg) < 0) order.unshift(wantBg);
      idx = order.indexOf(wantBg);
    } else {
      idx = (Math.random() * order.length) | 0;
    }
  }

  // Is the page under the middle of the screen dark? Decides the blend of the "over" layer,
  // the look of the switch and the ticker, and the reading panel's color. See measure().
  function rgbaOf(c) {
    var m = /rgba?\(([^)]+)\)/.exec(c || "");
    if (!m) return null;
    var p = m[1].split(/[\s,\/]+/).filter(function (x) { return x !== ""; }).map(parseFloat);
    if (p.length < 3) return null;
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function lum(c) { return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255; }
  function pageIsDarkRaw() {
    var el = null;
    try { el = doc.elementFromPoint(win.innerWidth / 2, win.innerHeight / 2); } catch (e) {}
    var chain = [];
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) chain.push(n);
    if (doc.body) chain.push(doc.body);
    chain.push(root);
    for (var i = 0; i < chain.length; i++) {
      var c = rgbaOf(win.getComputedStyle(chain[i]).backgroundColor);
      if (c && c.a > 0.5) return lum(c) < 0.45;
    }
    // Nothing opaque found. The browser paints its own canvas: white, unless the page asked for
    // a dark color scheme, and then its text is light. So light body text means a dark page.
    var t = rgbaOf(win.getComputedStyle(doc.body || root).color);
    return !!(t && t.a > 0.5 && lum(t) > 0.6);
  }
  // The page's own background color, for the reading panel: body, then html, the first that is
  // mostly opaque, as rgb() without its alpha. null when neither is.
  function readPageBg() {
    var list = doc.body ? [doc.body, root] : [root];
    for (var i = 0; i < list.length; i++) {
      var c = rgbaOf(win.getComputedStyle(list[i]).backgroundColor);
      if (c && c.a > 0.5) return "rgb(" + Math.round(c.r) + "," + Math.round(c.g) + "," + Math.round(c.b) + ")";
    }
    return null;
  }

  // "over" sits above the page and never takes a click. On a light page it multiplies:
  // dark text stays dark and white areas take the colors. The canvas is first lifted into a
  // light, saturated range so the page never gets darker than about 60% gray. On a dark page
  // it screens instead: light text stays light and dark areas glow.
  var OVER_LIGHT = "mix-blend-mode:multiply!important;opacity:.72!important;filter:contrast(.45) brightness(1.55) saturate(2.2)!important;";
  var OVER_DARK = "mix-blend-mode:screen!important;opacity:.4!important;filter:saturate(1.4)!important;";
  var BEHIND_CSS = "html[data-weirdmode=weird],html[data-weirdmode=weird]>body{background:transparent!important}";

  // ---------------------------------------------------------------------------------------
  // Site theme and the reading panel
  // ---------------------------------------------------------------------------------------
  // The verdict: true when the page is dark. Forced by data-theme, else judged from the page,
  // and judged again whenever the site may have changed its theme: an attribute change on
  // html or body (a class, data-theme, style), the system light/dark setting, or the end of
  // a color transition on html or body.
  var dark = THEME ? THEME === "dark" : null;
  var pageBg = null;    // the page's own background color, for the reading panel
  var panelEl = null;   // <style id="weirdmode-panel">, present only in Weird, behind, with a panel
  var themeTimer = 0, lastJudge = 0;

  // How the page looks without weirdmode. In Weird with the layer behind, our own stylesheet
  // makes html and body transparent (and the panel sheet colors the panels), so a plain read
  // would find no color and call every page light. Instead, for one synchronous read, our
  // sheets are switched off (sheet.disabled), the colors read, and the sheets switched back on.
  // The browser paints nothing in between, so nothing flashes. A probe sheet holds transitions
  // off on html, body and the panels for that moment: a color transition would otherwise
  // report its first value, not the page's. (A color transition already running on those
  // elements ends at once; while ours are on, the page does not show those colors anyway.)
  function measure(fn) {
    var ours = [doc.getElementById("weirdmode-style"), panelEl].filter(function (st) {
      return st && st.sheet && !st.sheet.disabled;
    });
    if (!ours.length) return fn();
    var probe = doc.createElement("style");
    probe.textContent = "html,html>body" + (PANEL ? ",:where(" + PANEL + ")" : "") + "{transition:none!important}";
    (doc.head || root).appendChild(probe);
    win.getComputedStyle(root).backgroundColor;
    var out;
    try {
      ours.forEach(function (st) { st.sheet.disabled = true; });
      out = fn();
    } finally {
      ours.forEach(function (st) { st.sheet.disabled = false; });
      win.getComputedStyle(root).backgroundColor;
      if (doc.body) win.getComputedStyle(doc.body).backgroundColor;
      if (probe.parentNode) probe.parentNode.removeChild(probe);
    }
    return out;
  }

  function judge() {
    if (!ready) return;
    lastJudge = Date.now();
    var r = measure(function () { return { dark: pageIsDarkRaw(), bg: readPageBg() }; });
    if (r.bg !== pageBg) { pageBg = r.bg; writePanel(); }
    var d = THEME ? THEME === "dark" : r.dark;
    if (d === dark) return;
    var first = dark === null;
    dark = d;
    if (eng) eng.setDark(dark);
    (sws || []).forEach(function (z) { setClass(z.box, "wm-dark", dark); if (z.b.lt) mdPress(z); });
    if (tick) setClass(tick.strip, "wm-dark", dark);
    if (ctl) setClass(ctl.box, "wm-dark", dark);
    if (!first) fire("weirdmode:theme", { dark: dark });
  }
  // A change at once when there has not been one in the last quarter second (MutationObserver
  // callbacks run before the next paint, so the panel never shows the old color with the new
  // text), and one more after things settle (style sheets that load or swap a moment later).
  function rejudge() {
    if (!ready) return;
    if (Date.now() - lastJudge > 250) judge();
    clearTimeout(themeTimer);
    themeTimer = setTimeout(function () { themeTimer = 0; judge(); }, 120);
  }
  function watchTheme() {
    if (win.MutationObserver) {
      var mo = new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          if (!/^data-weirdmode/.test(list[i].attributeName || "")) { rejudge(); return; }
        }
      });
      mo.observe(root, { attributes: true });
      if (doc.body) mo.observe(doc.body, { attributes: true });
    }
    var mq = win.matchMedia ? win.matchMedia("(prefers-color-scheme: dark)") : null;
    if (mq) { if (mq.addEventListener) mq.addEventListener("change", rejudge); else if (mq.addListener) mq.addListener(rejudge); }
    doc.addEventListener("transitionend", function (e) {
      if ((e.target === root || e.target === doc.body) && /color/.test(e.propertyName || "")) rejudge();
    });
  }

  // The reading panel: in Weird, behind, the elements data-panel names get the page's own
  // background back, so text over a busy background stays readable. Everything goes through
  // variables a site can set, and :where() keeps it at zero specificity, so any rule of the
  // site's own wins. Padding is added only when the site sets --weirdmode-panel-padding, and
  // then at the weight of html[data-weirdmode=weird] so it beats the element's own padding.
  function panelColor() {
    if (pageBg) return pageBg;
    try { if (win.CSS && CSS.supports && CSS.supports("color", "Canvas")) return "Canvas"; } catch (e) {}
    return "#fff";
  }
  function writePanel() {
    if (!(ready && PANEL && mode === "weird" && LAYER === "behind" && !OFF.backgrounds)) {
      if (panelEl && panelEl.parentNode) panelEl.parentNode.removeChild(panelEl);
      panelEl = null;
      return;
    }
    var pad = "";
    try {
      pad = win.getComputedStyle(root).getPropertyValue("--weirdmode-panel-padding");
      if (!/\S/.test(pad)) { var first = doc.querySelector(PANEL); if (first) pad = win.getComputedStyle(first).getPropertyValue("--weirdmode-panel-padding"); }
    } catch (e) {}
    var css = ":where(html[data-weirdmode=weird]) :where(" + PANEL + "){" +
      "background-color:var(--weirdmode-panel-bg," + panelColor() + ");" +
      "border-radius:var(--weirdmode-panel-radius,14px);" +
      "box-shadow:var(--weirdmode-panel-shadow,0 10px 36px rgba(0,0,0,.22),0 2px 8px rgba(0,0,0,.12))" +
      "}" +
      // Asked for by the site, so it must beat the element's own padding: a little more weight.
      (/\S/.test(pad || "") ? "\nhtml[data-weirdmode=weird] :where(" + PANEL + "){padding:var(--weirdmode-panel-padding)}" : "");
    if (!panelEl) {
      panelEl = doc.createElement("style");
      panelEl.id = "weirdmode-panel";
      (doc.head || root).appendChild(panelEl);
    }
    if (panelEl.textContent !== css) panelEl.textContent = css;
  }
  // weirdmode.panel(selector): set or change the panel selector; null turns it off. A selector
  // the browser cannot read changes nothing. Returns the selector now in use.
  function panel(sel) {
    if (sel === undefined) return PANEL;
    if (sel === null || sel === "") PANEL = null;
    else { var v = validSelector(sel); if (!v) return PANEL; PANEL = v; }
    writePanel();
    return PANEL;
  }

  // The one console line: a shader background was asked for and cannot be shown here.
  var glNoted = false;
  function noteGL(asked, shown) {
    if (glNoted) return;
    glNoted = true;
    try {
      if (win.console && console.info) console.info("weirdmode: asked for the WebGL background \"" + asked +
        "\", but WebGL is not available here; " + (shown ? "showing \"" + shown + "\" instead." : "nothing changed."));
    } catch (e) {}
  }

  function startEngine() {
    if (eng || !ready || OFF.backgrounds) return;
    catalogMaybeLoad(); bgsMaybeLoad(); // the catalog's backgrounds file, when the part is turned back on
    if (!order) pickOrder();
    var mqReduce = win.matchMedia ? win.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var phone = (win.matchMedia && win.matchMedia("(pointer: coarse)").matches) || win.innerWidth < 768;
    var minFrame = 1000 / (phone ? 30 : 60);
    var FADE = 2.5, SKIP_FADE = 0.6;
    function nextDelay(p) { return p && p.turn ? (SEASON_TURN || rnd(30, 45)) : (INTERVAL || rnd(30, 45)); }

    var style = null;
    var css = "position:fixed!important;top:0!important;left:0!important;right:auto!important;bottom:auto!important;" +
      "width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;" +
      "margin:0!important;padding:0!important;border:0!important;display:block!important;" +
      "pointer-events:none!important;transform:none!important;visibility:visible!important;";
    if (LAYER === "over") {
      css += "z-index:2147483646!important;";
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
    canvas.style.cssText = css + (LAYER === "over" ? (dark ? OVER_DARK : OVER_LIGHT) : "");
    root.appendChild(canvas);
    var ctx = canvas.getContext("2d", { alpha: false });

    var W = 0, H = 0, cur = null, old = null, fade = 1, fadeLen = FADE, elapsed = 0, nextAt = 0, sIdx = 0;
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
    // The next seasonal background, for its turn. Turns are not saved as the chosen background.
    function makeTurn() {
      for (var n = 0; n < SEASON_IDS.length; n++) {
        var k = (sIdx + n) % SEASON_IDS.length, p = painter(SEASON_IDS[k], W, H);
        if (p) { sIdx = k + 1; p.turn = true; return p; }
      }
      return null;
    }
    function label() {
      if (cur && !cur.turn && !PACK) save(BG_KEY, cur.id);
      syncSwitch();
      if (cur) fire("weirdmode:background", { id: cur.id, name: cur.name, seasonal: cur.seasonal });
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
    function swapTo(nx, len) {
      if (!nx) return false;
      if (nx.id === cur.id) { nx.dispose(); return false; }
      old = cur; cur = nx; fade = 0; fadeLen = len; elapsed = 0; nextAt = nextDelay(cur);
      label();
      return true;
    }
    function advance(len, to) {
      if (!cur) return false;
      // A change asked for mid-crossfade finishes the old one at once.
      if (old) { old.dispose(); old = null; fade = 1; }
      return swapTo(make(to == null ? idx + 1 : to), len);
    }
    // The automatic change: a seasonal turn after each main one, when the layer is on.
    function auto() {
      if (SEASON_IDS.length && !OFF.seasonal && !PACK && (SEASON_ONLY || !cur.turn)) {
        if (old) { old.dispose(); old = null; fade = 1; }
        return swapTo(makeTurn(), FADE);
      }
      return advance(FADE);
    }
    function tick(now) {
      raf = 0;
      if (state !== "running") return;
      raf = win.requestAnimationFrame(tick);
      if (last && now - last < minFrame - 1.5) return;
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      if (!old && !holding) {
        elapsed += dt;
        if (elapsed >= nextAt && !auto()) { elapsed = 0; nextAt = nextDelay(cur); }
      }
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
    cur = SEASON_WANT && SEASON_IDS.length && !OFF.seasonal && !PACK ? makeTurn() : null;
    if (!cur) cur = make(idx);
    // A shader background asked for in the address that cannot be drawn: say so, once.
    if (urlBg && BY_ID[urlBg].kind === "gl" && !(cur && cur.turn) && (!cur || cur.id !== urlBg)) noteGL(urlBg, cur && cur.id);
    urlBg = null;
    nextAt = nextDelay(cur);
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
      rest: function () { elapsed = 0; nextAt = nextDelay(cur); },
      // The over layer's blend follows the page's light/dark verdict.
      setDark: function (d) { if (LAYER === "over") canvas.style.cssText = css + (d ? OVER_DARK : OVER_LIGHT); },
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
  var ICON_SET = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h9M19 7h1M4 17h3M13 17h7"/>' +
    '<circle cx="16" cy="7" r="2.5"/><circle cx="10" cy="17" r="2.5"/></svg>';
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
    ".wm-sw .wm-next,.wm-sw .wm-set{padding:0;width:30px}",
    ".wm-sw .wm-next[hidden],.wm-sw .wm-set[hidden],.wm-sw .wm-th[hidden]{display:none}",
    ".wm-sw .wm-th{padding:0;width:30px}",
    ".wm-sw img{width:20px;height:20px;object-fit:contain;display:block;pointer-events:none}",
    ".wm-sw .wm-ni{margin-right:5px}.wm-sw .wm-e{font:17px/1 sans-serif}",
    ".wm-sw.wm-big{max-width:100%;padding:4px;border-width:3px;gap:4px;font-size:19px}",
    ".wm-big button{height:52px;min-width:52px;padding:0 20px}",
    ".wm-sw.wm-big .wm-next,.wm-sw.wm-big .wm-set,.wm-sw.wm-big .wm-th{padding:0;width:52px}",
    ".wm-big svg{width:22px;height:22px}.wm-big img{width:32px;height:32px}.wm-big .wm-ni{width:26px;height:26px}.wm-big .wm-e{font-size:28px}",
    "@media (max-width:480px){.wm-sw.wm-big{padding:3px;border-width:2px;gap:2px;font-size:15px}.wm-big button{height:44px;min-width:44px;padding:0 9px}",
    ".wm-sw.wm-big .wm-next,.wm-sw.wm-big .wm-set,.wm-sw.wm-big .wm-th{width:44px}.wm-big img{width:28px;height:28px}.wm-big .wm-ni{width:22px;height:22px}.wm-big .wm-e{font-size:24px}}",
    ".wm-sw svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}",
    // Dark pages (the page's own verdict, not the system setting): a dark pill.
    ".wm-sw.wm-dark{background:#1d1a2f;color:#fffdf6;border-color:#fffdf6}",
    ".wm-sw.wm-dark button:hover{background:rgba(255,253,246,.14)}",
    ".wm-sw.wm-dark button[aria-pressed=true]{background:#fffdf6;color:#1d1a2f}",
    ".wm-sw.wm-dock{background:transparent;border-color:transparent;box-shadow:none}",
    // The one-button toggle (data-switch-style="toggle"): 40px targets, 44px in the big size.
    ".wm-sw .wm-f{display:inline-flex;align-items:center;gap:6px}",
    ".wm-sw .wm-f[hidden],.wm-sw .wm-sep[hidden]{display:none}",
    ".wm-sw .wm-sep{width:1px;height:22px;background:currentColor;opacity:.25;margin:0 3px}",
    ".wm-sw.wm-tg button{height:40px;min-width:40px}",
    ".wm-sw.wm-tg .wm-main{padding:0 14px;white-space:nowrap}",
    ".wm-sw.wm-tg .wm-main.wm-ic{padding:0;width:44px}",
    ".wm-sw.wm-tg .wm-next,.wm-sw.wm-tg .wm-set,.wm-sw.wm-tg .wm-th{padding:0;width:40px}",
    ".wm-sw.wm-tg .wm-e{font:20px/1 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif}",
    ".wm-sw.wm-tg .wm-th .wm-e{font-size:18px}",
    ".wm-sw.wm-tg .wm-main[aria-pressed=true]{background:#e6e3dc;color:#4d4a5a}",
    ".wm-sw.wm-tg .wm-main[aria-pressed=true]:hover{background:#d9d5cc}",
    ".wm-sw.wm-tg.wm-dark .wm-main[aria-pressed=true]{background:#3a3650;color:#d2cee0}",
    ".wm-sw.wm-tg.wm-dark .wm-main[aria-pressed=true]:hover{background:#4a4666}",
    ".wm-sw .wm-hxs{width:26px;height:26px;display:block;flex:none}",
    ".wm-sw .wm-hxp{stroke:#1d1a2f}",
    ".wm-sw.wm-dark .wm-hxp{stroke:#fffdf6}",
    ".wm-sw .wm-main[aria-pressed=true] .wm-hxp{fill:#a19dab;stroke:#6d6977}",
    ".wm-sw.wm-tg.wm-big{font-size:17px}",
    ".wm-sw.wm-tg.wm-big button{height:48px;min-width:48px}",
    ".wm-sw.wm-tg.wm-big .wm-main.wm-ic{width:52px}",
    ".wm-sw.wm-tg.wm-big .wm-next,.wm-sw.wm-tg.wm-big .wm-set,.wm-sw.wm-tg.wm-big .wm-th{width:48px}",
    ".wm-sw.wm-tg.wm-big .wm-e{font-size:24px}.wm-sw.wm-tg.wm-big .wm-hxs{width:30px;height:30px}",
    "@media (max-width:480px){.wm-sw.wm-tg.wm-big{padding:3px;border-width:2px;font-size:15px}.wm-sw.wm-tg.wm-big button{height:44px;min-width:44px}",
    ".wm-sw.wm-tg.wm-big .wm-main{padding:0 10px}.wm-sw.wm-tg.wm-big .wm-main.wm-ic{width:48px}",
    ".wm-sw.wm-tg.wm-big .wm-next,.wm-sw.wm-tg.wm-big .wm-set,.wm-sw.wm-tg.wm-big .wm-th{width:44px}}",
    // The bare hex for a page's own light/dark control: no pill, sized to the text around it.
    ".wm-sw.wm-hx{font-size:inherit;padding:0;gap:0;border:0;background:transparent;box-shadow:none;border-radius:0}",
    ".wm-sw.wm-hx button{height:auto;min-height:40px;min-width:40px;padding:0 6px}",
    ".wm-sw.wm-hx button[aria-pressed=true],.wm-sw.wm-hx.wm-dark button[aria-pressed=true]{background:transparent}",
    ".wm-sw.wm-hx .wm-hxs{width:1.5em;height:1.5em}",
    // Light, Dark, Weird (data-switch-style="modes"): three hexes, the toggle's sizes; the pressed one is larger and ringed.
    ".wm-sw.wm-md .wm-hb{padding:0;width:40px}",
    ".wm-sw.wm-md .wm-hb[aria-pressed]{background:transparent;color:inherit}",
    ".wm-sw.wm-md .wm-hb:hover{background:rgba(29,26,47,.1)}.wm-sw.wm-md.wm-dark .wm-hb:hover{background:rgba(255,253,246,.14)}",
    ".wm-sw.wm-md .wm-hb[aria-pressed=true]{box-shadow:inset 0 0 0 2px currentColor}",
    ".wm-sw.wm-md .wm-hb .wm-hxs{width:22px;height:22px}",
    ".wm-sw.wm-md .wm-hb[aria-pressed=true] .wm-hxs{width:28px;height:28px}",
    ".wm-sw.wm-md.wm-big .wm-hb{width:48px}.wm-sw.wm-md.wm-big .wm-hb .wm-hxs{width:26px;height:26px}",
    ".wm-sw.wm-md.wm-big .wm-hb[aria-pressed=true] .wm-hxs{width:34px;height:34px}",
    "@media (max-width:480px){.wm-sw.wm-md.wm-big .wm-hb{width:44px}}",
    // "bare" in a site header: no pill, no shadow.
    ".wm-sw.wm-bare{padding:0;background:transparent;border-color:transparent;box-shadow:none}",
    "@media (prefers-reduced-motion: no-preference){.wm-sw button{transition:background-color .15s}.wm-sw.wm-md .wm-hxs{transition:width .15s,height .15s}}"
  ].join("\n");

  var sw = null, sws = []; // sw: the corner switch; sws: every switch drawn, with those in [data-weirdmode-switch]
  var THEME_IMG = '<span class="wm-e" aria-hidden="true">\u2728</span>';

  // The rainbow hex mark: full color in Normal, gray in Weird (the CSS does the graying).
  var HEX_SVG = '<svg class="wm-hxs" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><defs><linearGradient id="wm-rb" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#ff5f6d"/><stop offset=".25" stop-color="#ffc371"/><stop offset=".5" stop-color="#7dff6b"/>' +
    '<stop offset=".75" stop-color="#3fd8ff"/><stop offset="1" stop-color="#b48cff"/></linearGradient></defs>' +
    '<path class="wm-hxp" d="M12 1.6l9 5.2v10.4l-9 5.2-9-5.2V6.8z" fill="url(#wm-rb)" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  var FACE_EMOJI = ["\uD83C\uDF86", "\uD83E\uDDD1\u200D\uD83D\uDCBC"]; // fireworks, office worker
  var FACE_WORDS = ["Get weird?", "Meh"];
  var ACT_NAMES = ["Turn Weird mode on", "Back to Normal"];
  // A Light or Dark hex for the modes switch: a white or near-black fill, outlined in the pill's ink.
  function mdHex(c, part, fill, name) {
    return '<button type="button" class="wm-hb ' + c + '" part="' + part + '" aria-pressed="false" aria-label="' + name + '" title="' + name + '">' +
      (fill ? '<svg class="wm-hxs" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="wm-hxp" d="M12 1.6l9 5.2v10.4l-9 5.2-9-5.2V6.8z" fill="' +
      fill + '" stroke-width="1.6" stroke-linejoin="round"/></svg>' : HEX_SVG) + "</button>";
  }

  // data-schemes auto: "both" if a readable same-document style sheet has a selector with "[" + the scheme attribute (the
  // page answers the Light and Dark request), or the attribute is "off" (the page handles the event); else "one".
  // A plain indexOf, at most 5000 rules; a sheet or rule list that cannot be read is skipped.
  function schemesFor() {
    if (SCHEMES_OPT === "both" || SCHEMES_OPT === "one") return SCHEMES_OPT;
    if (SCHEME_ATTR === "off") return "both";
    var key = "[" + SCHEME_ATTR, n = 0, hit = false, ss = doc.styleSheets || [], j;
    function walk(sh) {
      var rs;
      try { rs = sh && sh.cssRules; } catch (e) { return; }
      for (var i = 0; rs && i < rs.length && !hit && ++n < 5000; i++) {
        var r = rs[i];
        if (typeof r.selectorText === "string" && r.selectorText.indexOf(key) >= 0) hit = true;
        else walk(r.styleSheet || r);
      }
    }
    for (j = 0; j < ss.length && !hit; j++) walk(ss[j]);
    return hit ? "both" : "one";
  }

  // The settings of one switch: its kind and, for a toggle, its face and words. A placement element can carry its own
  // data-toggle-face and labels; the rest come from the script tag.
  function switchSpec(parent) {
    var at = function (n) { var v = parent && parent.getAttribute(n); return v == null ? (n === "data-toggle-face" ? FACE : opt(n)) : v; };
    var v = parent ? String(parent.getAttribute("data-weirdmode-switch") || "").toLowerCase() : "", tk = v.split(/\s+/);
    var has = function (w) { return tk.indexOf(w) >= 0; };
    var kind = !parent ? (SWITCH === "controls" ? "controls" : SW_STYLE) :
      has("hex") ? "hex" : has("toggle") ? "toggle" : has("segments") ? "segments" : has("modes") ? "modes" : !SW_NAMED && faceSet(parent) ? "toggle" : SW_STYLE;
    var face = kind === "hex" ? "hex" : faceName(at("data-toggle-face"));
    if (kind === "modes" && !SCHEMES) SCHEMES = schemesFor();
    return { kind: kind, big: has("big"), bare: has("bare"), sig: kind + "|" + has("big") + has("bare") + "|" + face + "|" + at("data-toggle-on-label") + "|" + at("data-toggle-off-label") +
      (kind === "modes" ? SCHEMES : ""), face: face, labels: [at("data-toggle-on-label"), at("data-toggle-off-label")] };
  }
  function faceHtml(sp) {
    if (sp.face === "hex") return '<span class="wm-f">' + HEX_SVG + "</span>";
    var out = "", i;
    for (i = 0; i < 2; i++) {
      out += '<span class="wm-f ' + (i ? "wm-fw" : "wm-fn") + '"' + (i ? " hidden" : "") + ">" +
        (sp.face !== "words" ? '<span class="wm-e" aria-hidden="true">' + FACE_EMOJI[i] + "</span>" : "") +
        (sp.face !== "emoji" ? '<span class="wm-t"></span>' : "") + "</span>";
    }
    return out;
  }

  // Draw one switch. A corner one is fixed to the window; an inline one fills a page element (big or not).
  function mkSwitch(parent, sp) {
    sp = sp || switchSpec(parent);
    var big = sp.big, kind = sp.kind;
    var host = doc.createElement("weirdmode-switch");
    if (!parent) {
      host.id = "weirdmode-switch";
      var v = POSITION.split("-");
      host.style.cssText = "all:initial!important;position:fixed!important;z-index:2147483647!important;display:block!important;" +
        "margin:0!important;padding:0!important;border:0!important;width:auto!important;height:auto!important;transform:none!important;" +
        v[0] + ":max(var(--weirdmode-switch-y," + OFF_Y + "px),env(safe-area-inset-" + v[0] + ",0px))!important;" +
        v[1] + ":max(var(--weirdmode-switch-x," + OFF_X + "px),env(safe-area-inset-" + v[1] + ",0px))!important;";
    } else if (!host.attachShadow) return null;
    else host.style.cssText = "all:initial!important;display:inline-block!important;max-width:100%!important;" +
      (kind === "hex" ? "font-size:inherit!important;vertical-align:middle!important;line-height:1!important" : sp.bare ? "vertical-align:middle!important" : "");
    var shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var cls = host.attachShadow ? "" : "weirdmode-switch-fallback";
    if (dark) cls += " wm-dark";
    if (big) cls += " wm-big";
    if (kind === "toggle" || kind === "modes") cls += " wm-tg";
    if (kind === "modes") cls += " wm-md";
    if (kind === "hex") cls += " wm-hx";
    if (sp.bare) cls += " wm-bare";
    var ni = opt("data-icon-normal");
    var ctls = '<button type="button" class="wm-th" part="theme" hidden></button>' +
      '<button type="button" class="wm-next" part="next" aria-label="Next: new background, titles and pictures" title="Next: new background, titles and pictures">' + ICON_NEXT + '</button>' +
      '<button type="button" class="wm-set" part="settings" aria-label="Weird mode settings" title="Weird mode settings" aria-expanded="false" hidden>' + ICON_SET + '</button>';
    // "bare": the mode buttons only, for a site header (no theme, skip or settings buttons).
    if (sp.bare) ctls = "";
    var inner, sep = sp.bare ? "" : '<span class="wm-sep" aria-hidden="true" hidden></span>';
    if (kind === "toggle" || kind === "hex") {
      inner = '<button type="button" class="wm-main' + (sp.face === "emoji" || sp.face === "hex" ? " wm-ic" : "") + '" part="toggle" aria-pressed="false">' + faceHtml(sp) + "</button>" +
        (kind === "toggle" ? sep + ctls : "");
    } else if (kind === "modes") {
      // One page hex (data-schemes one): the page's own look, named and filled as the verdict says (mdPress keeps it so).
      inner = (SCHEMES === "one" ? mdHex("wm-lt wm-pg", "light", "#fff", "Light mode") : mdHex("wm-lt", "light", "#fff", "Light mode") + mdHex("wm-dk", "dark", "#1d1a2f", "Dark mode")) +
        mdHex("wm-weird", "weird", "", "Weird mode") + sep + ctls;
    } else if (kind === "controls") inner = ctls;
    else inner = '<button type="button" class="wm-normal" part="normal" data-set="normal" aria-pressed="false">' + (ni ? '<img class="wm-ni" alt="" src="' + esc(ni) + '">' : "") + 'Normal</button>' +
      '<button type="button" class="wm-weird" part="weird" data-set="weird" aria-pressed="false">Weird</button>' + ctls;
    var html = '<div class="wm-sw ' + cls + '"' + (kind === "hex" ? "" : ' role="group" aria-label="' + (kind === "controls" ? "Weird mode controls" : kind === "modes" ? "Light, Dark or Weird" : "Weird mode") + '"') + ">" + inner + "</div>";
    if (host.attachShadow) {
      shadow.innerHTML = "<style>" + SWITCH_CSS + "</style>" + html;
    } else {
      // Old browsers: plain elements, every rule scoped to the switch's own id.
      shadow.innerHTML = "<style>" + SWITCH_CSS.replace(/:host\{all:initial\}/, "").replace(/\.wm-sw/g, "#weirdmode-switch .wm-sw") + "</style>" + html;
    }
    var q = function (s) { return shadow.querySelector(s); };
    var b = { normal: q(".wm-normal"), weird: q(".wm-weird"), th: q(".wm-th"), next: q(".wm-next"), set: q(".wm-set"), main: q(".wm-main"), lt: q(".wm-lt"), dk: q(".wm-dk") };
    if (b.main) {
      b.normal = b.weird = b.main;
      b.main.addEventListener("click", function () { set(mode === "weird" ? "normal" : "weird"); });
      // The words, set as text (never as markup).
      var tn = q(".wm-fn .wm-t"), tw = q(".wm-fw .wm-t");
      if (tn) tn.textContent = sp.labels[0] || FACE_WORDS[0];
      if (tw) tw.textContent = sp.labels[1] || FACE_WORDS[1];
    } else if (b.lt) {
      // Light and Dark: back to Normal, then ask the page for that look; focus stays on the hex pressed.
      // The page hex: back to Normal only (no request, no attribute).
      [b.lt, b.dk].forEach(function (x) { if (x) x.addEventListener("click", function () { if (b.dk) askScheme(x === b.dk ? "dark" : "light"); else set("normal"); x.focus(); }); });
      b.weird.addEventListener("click", function () { set("weird"); });
      b.normal = b.lt;
    } else {
      if (b.normal) b.normal.addEventListener("click", function () { set("normal"); });
      if (b.weird) b.weird.addEventListener("click", function () { set("weird"); });
    }
    if (b.th) {
      b.th.addEventListener("click", function () {
        var n = [""].concat(Object.keys(PACKS));
        setPack(n[(n.indexOf(PACK) + 1) % n.length]);
      });
      b.next.addEventListener("click", function () { skip(); });
      b.set.addEventListener("click", function () { if (ctlLevel === "switch") openControls("sidebar", b.set); else closeControls(); });
    }
    (parent || root).appendChild(host);
    var r = { host: host, b: b, box: q(".wm-sw"), parent: parent, kind: kind, spec: sp };
    sws.push(r);
    return r;
  }
  function buildSwitch() { if (!sw && ready) { sw = mkSwitch(null, false); footSync(); } }

  function dropInline(z) {
    if (z.host.parentNode) z.host.parentNode.removeChild(z.host);
    sws.splice(sws.indexOf(z), 1);
  }
  function removeSwitch() {
    if (!sw) return;
    if (sw.host.parentNode) sw.host.parentNode.removeChild(sw.host);
    sws.splice(sws.indexOf(sw), 1);
    sw = null;
    dockSync();
  }
  // The theme button's picture: the page's own (data-icon-<theme>), else the theme's emoji.
  function themeIcon(n) {
    var u = opt("data-icon-" + (n || "all"));
    return u ? '<img alt="" src="' + esc(u) + '">' : n && PACKS[n].emoji ? '<span class="wm-e" aria-hidden="true">' + PACKS[n].emoji + "</span>" : THEME_IMG;
  }

  // The modes switch: exactly one hex pressed, from the truth (Weird, else the page's verdict), never from the request.
  function mdPress(z) {
    var w = mode === "weird", d = !w && !!dark, b = z.b, n = dark ? "dark" : "light", nm = dark ? "Dark mode" : "Light mode";
    if (b.dk) b.dk.setAttribute("aria-pressed", String(d));
    else if (b.lt.getAttribute("part") !== n) {
      b.lt.setAttribute("part", n); b.lt.setAttribute("aria-label", nm); b.lt.title = nm;
      b.lt.querySelector("path").setAttribute("fill", dark ? "#1d1a2f" : "#fff");
    }
    b.lt.setAttribute("aria-pressed", String(!w && !(b.dk && d)));
    b.weird.setAttribute("aria-pressed", String(w));
  }
  // Light or Dark: Normal first, then a cancelable "weirdmode:scheme"; unless canceled, the attribute on <html>.
  // Stores nothing: keeping the choice is the page's job. The verdict (and the pressed hex) follows the page.
  function askScheme(n) {
    if (n !== "light" && n !== "dark") return false;
    if (mode === "weird") set("normal");
    if (fire("weirdmode:scheme", { scheme: n }, true) && SCHEME_ATTR !== "off") root.setAttribute(SCHEME_ATTR, n);
    return true;
  }

  function syncSwitch() {
    var weird = mode === "weird";
    if (ready) {
      if (SWITCH === "on" || ((SWITCH === "weird-only" || SWITCH === "controls") && weird)) buildSwitch(); else removeSwitch();
    }
    if (ready && doc.querySelectorAll) {
      var hs = doc.querySelectorAll("[data-weirdmode-switch]"), j, k;
      // Forget placements that left the page; redraw one whose attributes changed.
      for (k = sws.length - 1; k >= 0; k--) {
        if (sws[k].parent && (!inPage(sws[k].parent) || sws[k].spec.sig !== switchSpec(sws[k].parent).sig)) dropInline(sws[k]);
      }
      for (j = 0; j < hs.length; j++) {
        for (k = 0; k < sws.length && sws[k].parent !== hs[j]; k++);
        if (k === sws.length) mkSwitch(hs[j]);
      }
    }
    var c = eng && eng.cur, th = PACK ? PACKS[PACK].label : "All", i2;
    for (i2 = 0; i2 < sws.length; i2++) {
      var z = sws[i2], zb = z.b;
      if (zb.main) {
        zb.main.setAttribute("aria-pressed", String(weird));
        var fn = zb.main.querySelector(".wm-fn"), fw = zb.main.querySelector(".wm-fw");
        if (fn) fn.hidden = weird;
        if (fw) fw.hidden = !weird;
        var sp = z.spec, wi = weird ? 1 : 0, lab = sp.labels[wi], act = ACT_NAMES[wi];
        // The name always says what a press does; a visible word comes first, so the name contains it.
        var nm = sp.face === "emoji" || sp.face === "hex" ? (lab || act) : (lab || FACE_WORDS[wi]) + ". " + act;
        if (zb.main.getAttribute("aria-label") !== nm) { zb.main.setAttribute("aria-label", nm); zb.main.title = sp.face === "emoji" || sp.face === "hex" ? nm : act; }
      } else if (zb.lt) mdPress(z);
      else if (zb.normal) {
        zb.normal.setAttribute("aria-pressed", String(!weird));
        zb.weird.setAttribute("aria-pressed", String(weird));
      }
      var sep = z.box.querySelector(".wm-sep");
      if (sep) sep.hidden = !weird;
      if (!zb.th) continue;
      zb.next.hidden = !weird;
      zb.next.title = c ? "Next: new background, titles and pictures (now: " + c.name + ")" : "Next: new background, titles and pictures";
      zb.th.hidden = !weird;
      var tt = "Theme: " + th + ". Change theme";
      if (zb.th.title !== tt) { zb.th.title = tt; zb.th.setAttribute("aria-label", tt); zb.th.innerHTML = themeIcon(PACK); }
      zb.set.hidden = !weird || MAX === "switch";
      zb.set.setAttribute("aria-expanded", String(ctlLevel !== "switch"));
    }
    if (doc.querySelectorAll) {
      var btns = doc.querySelectorAll("[data-weirdmode-set]"), i;
      for (i = 0; i < btns.length; i++) btns[i].setAttribute("aria-pressed", String(btns[i].getAttribute("data-weirdmode-set") === mode));
      var togs = doc.querySelectorAll("[data-weirdmode-toggle]");
      for (i = 0; i < togs.length; i++) togs[i].setAttribute("aria-pressed", String(weird));
      var holds = doc.querySelectorAll("input[data-weirdmode-hold]");
      for (i = 0; i < holds.length; i++) holds[i].checked = holding;
      var cbs = doc.querySelectorAll("[data-weirdmode-controls]");
      for (i = 0; i < cbs.length; i++) {
        var lv = cbs[i].getAttribute("data-weirdmode-controls");
        if (lv === "sidebar" || lv === "full") cbs[i].setAttribute("aria-expanded", String(ctlLevel === "sidebar"));
      }
      var pks = doc.querySelectorAll("[data-weirdmode-pack]");
      for (i = 0; i < pks.length; i++) pks[i].setAttribute("aria-pressed", String(pks[i].getAttribute("data-weirdmode-pack").replace(/^all$/, "") === PACK));
    }
    if (tick && sw) footSync(); // a toggle changes width with the mode, so the dock is measured again
    syncControls();
  }

  // ---------------------------------------------------------------------------------------
  // Parts and pins. Each part of Weird can be turned off by itself; off puts it back exactly
  // as in Normal while the rest stays Weird. Titles, taglines and pictures can be pinned to one
  // choice; a background is "pinned" by showing it and holding it.
  // ---------------------------------------------------------------------------------------
  var PART_LABEL = { backgrounds: "Backgrounds", seasonal: "Seasonal backgrounds", titles: "Titles",
    taglines: "Taglines", pictures: "Pictures", ticker: "Ticker", scenes: "Skits" };
  // Seasonal counts as on only where it takes turns: data-seasonal="on" and a set this month.
  function partOn(n) {
    if (isCatPart(n)) return CAT.state === "ready" && CAT.types.indexOf(n.slice(8)) >= 0 && !OFF[n];
    return PART_NAMES.indexOf(n) >= 0 && !OFF[n] && (n !== "seasonal" || SEASON_IDS.length > 0);
  }
  // A part's label (callers esc() it): built-in, the catalog's, a default, or the type word.
  function partLabel(n) {
    if (own(PART_LABEL, n)) return PART_LABEL[n];
    if (!isCatPart(n)) return n;
    var t = n.slice(8);
    return own(CAT.labels, t) ? CAT.labels[t] : own(CAT_LABELS, t) ? CAT_LABELS[t] : t;
  }
  // The parts this page uses, in a fixed order.
  function partsUsed() {
    scanTags(); scanImgs();
    var out = PART_NAMES.filter(function (n) {
      if (n === "seasonal") return SEASON_IDS.length > 0;
      if (n === "titles") return !!doc.querySelector("[data-weirdmode-title]");
      if (n === "taglines") return TAGS.some(function (r) { return r.list.length && inPage(r.el); });
      if (n === "pictures") return IMGS.some(function (r) { return inPage(r.el); });
      if (n === "ticker") return !!(tick || doc.querySelector("[data-weirdmode-ticker]"));
      return true;
    });
    var cat = catUsedTypes().map(function (t) { return "catalog:" + t; }), at = out.indexOf("pictures");
    out.splice.apply(out, [at >= 0 ? at + 1 : out.length, 0].concat(cat));
    return out;
  }
  function applyPart(n) {
    if (mode !== "weird" || !ready) return;
    if (isCatPart(n)) { catRepick(); return; }
    if (n === "backgrounds") {
      if (OFF.backgrounds) stopEngine(); else startEngine();
      writePanel();
    } else if (n === "seasonal") {
      if (OFF.seasonal && eng && eng.cur && eng.cur.turn) eng.next();
    } else if (featuresOn) {
      if (n === "titles") { if (OFF.titles) clearTitles(); else drawTitles(); }
      else if (n === "taglines") { scanTags(); TAGS.forEach(function (r) { if (OFF.taglines) restoreTag(r); else showTag(r, 1); }); }
      else if (n === "pictures") { scanImgs(); IMGS.forEach(function (r) { if (OFF.pictures) releaseImg(r); else stepImg(r); }); }
      else if (n === "ticker") { if (OFF.ticker) unmountTicker(); else mountTicker(); }
      else if (n === "scenes") { if (OFF.scenes) stopSkits(); else skitSchedule(true); }
      syncTimer();
    }
  }
  function setPart(n, on) {
    if (PART_NAMES.indexOf(n) < 0 && !isCatPart(n)) return null;
    on = !!on;
    if (!OFF[n] === on) return partOn(n);
    if (on) delete OFF[n]; else OFF[n] = true;
    save(PARTS_KEY, JSON.stringify(Object.keys(OFF)));
    applyPart(n);
    syncSwitch();
    fire("weirdmode:parts", { part: n, on: partOn(n) });
    return partOn(n);
  }
  function pins() {
    var o = { backgrounds: holding ? current() : null, titles: PINS.titles == null ? null : PINS.titles,
      taglines: PINS.taglines == null ? null : PINS.taglines, pictures: PINS.pictures == null ? null : PINS.pictures };
    for (var k in PINS) if (own(PINS, k) && isCatPart(k)) o[k] = PINS[k];
    return o;
  }
  // pin(part, value): choose one exactly; null goes back to changing by itself. A value turns
  // its part on. Returns the value now pinned (null when none, or when the value was not valid).
  function pin(part, v) {
    var none = v === null || v === undefined || v === "";
    if (part === "backgrounds") {
      if (none) hold(false);
      else { if (!show(String(v))) return null; hold(true); }
      v = none ? null : current();
    } else {
      if (part === "titles") {
        v = none ? null : parseInt(v, 10);
        if (v !== null && !(v >= 1 && v <= NSTYLES)) return null;
      } else if (part === "taglines" || part === "pictures") v = none ? null : String(v);
      else if (isCatPart(part)) {
        v = none ? null : String(v);
        if (v !== null && CAT.state === "ready" && !catHas(part.slice(8), v)) return null;
      } else return null;
      if (v === null) delete PINS[part]; else { PINS[part] = v; setPart(part, true); }
      save(PINS_KEY, JSON.stringify(PINS));
      if (featuresOn) {
        if (part === "titles") drawTitles();
        else if (part === "taglines") { scanTags(); TAGS.forEach(function (r) { showTag(r, 0); }); }
        else if (isCatPart(part)) catRepick();
        else { scanImgs(); IMGS.forEach(function (r) { if (imgPin(r) || imgPinSource(r)) stepImg(r); }); }
        syncTimer();
      }
    }
    syncControls();
    fire("weirdmode:pin", { part: part, value: v });
    return v;
  }

  // ---------------------------------------------------------------------------------------
  // The standard controls. Level 1 is the switch above. Level 2, the sidebar: a drawer at the
  // right edge (a sheet at the bottom on narrow windows), not modal, with an on/off switch per
  // part. A part with something to pick has an expand button: its picker opens in a panel
  // beside the sidebar, or under its row on narrow windows. All live in one shadow root, exist
  // only while open, and only in Weird. data-controls="switch" keeps only the switch.
  // ---------------------------------------------------------------------------------------
  var MAX = opt("data-controls"); // "full" is the old name for "sidebar"
  if (MAX !== "switch") MAX = "sidebar";
  var RANK = { "switch": 0, sidebar: 1 };
  // data-sidebar-top="64" (px) or --weirdmode-sidebar-top on the root: the sidebar opens below a site's header. Not on phones (bottom sheet).
  var SIDE_TOP = parseFloat(opt("data-sidebar-top")); SIDE_TOP = SIDE_TOP > 0 && SIDE_TOP < 2000 ? SIDE_TOP : 0;
  var ST = "max(12px,var(--weirdmode-sidebar-top," + SIDE_TOP + "px))";
  var ctlLevel = "switch", ctl = null; // { host, root, box, side, pick, opener, thumbs, open, wide }
  var ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ICON_MORE = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6"/></svg>';
  var MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  var CTL_CSS = [
    ":host{all:initial}",
    ".wm-c{font:500 14px/1.35 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1d1a2f;-webkit-text-size-adjust:100%}",
    ".wm-c *{box-sizing:border-box}",
    ".wm-c [hidden]{display:none!important}",
    ".wm-c .wm-side,.wm-c .wm-pick{position:fixed;background:#fffdf6;color:#1d1a2f;border:2px solid #1d1a2f;box-shadow:0 10px 40px rgba(0,0,0,.35);overscroll-behavior:contain}",
    ".wm-c .wm-side{top:" + ST + ";right:12px;bottom:calc(12px + var(--wm-foot,0px));width:320px;max-width:calc(100% - 24px);overflow:auto;border-radius:18px;padding:12px 16px 18px}",
    ".wm-c .wm-pick{top:" + ST + ";bottom:calc(12px + var(--wm-foot,0px));right:344px;width:min(400px,calc(100% - 356px));display:flex;flex-direction:column;border-radius:18px;overflow:hidden}",
    ".wm-c .wm-body{overflow:auto;padding:4px 18px 22px;flex:1 1 auto;min-height:0}",
    "@media (max-width:599px){.wm-c .wm-side{top:auto;left:0;right:0;bottom:var(--wm-foot,0px);width:auto;max-width:none;max-height:72vh;border-radius:18px 18px 0 0;",
    " border-bottom:0;padding-bottom:max(18px,env(safe-area-inset-bottom,0px))}",
    " .wm-c .wm-pick{display:none!important}",
    " .wm-c.wm-c.wm-c button{min-height:44px;min-width:44px}}",
    ".wm-c .wm-side:focus,.wm-c .wm-pick:focus{outline:none}",
    ".wm-c .wm-head{display:flex;align-items:center;gap:8px;padding:2px 0 8px}",
    ".wm-c .wm-pick>.wm-head{padding:10px 14px;border-bottom:2px solid rgba(29,26,47,.15)}",
    ".wm-c h2{flex:1;margin:0;font:800 18px/1.2 inherit;font-family:inherit}",
    ".wm-c h3{margin:16px 0 6px;font:800 12px/1.2 inherit;font-family:inherit;text-transform:uppercase;letter-spacing:.06em;opacity:.75}",
    ".wm-c h4{margin:14px 0 6px;font:700 14px/1.2 inherit;font-family:inherit}",
    ".wm-c p{margin:8px 0}",
    ".wm-c button{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;min-width:40px;",
    " padding:0 12px;border-radius:12px;font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".wm-c button:hover{background:rgba(29,26,47,.08)}",
    ".wm-c button:focus-visible{outline:3px solid #3f7dff;outline-offset:2px}",
    ".wm-c svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}",
    ".wm-c .wm-x{padding:0}",
    ".wm-c .wm-btn{border:2px solid currentColor;font-weight:700}",
    ".wm-c .wm-wide{width:100%;margin-top:14px}",
    ".wm-c .wm-row{display:flex;gap:6px}",
    ".wm-c .wm-row button{flex:1;padding:0 6px}",
    ".wm-c .wm-seg{display:flex;gap:2px;padding:3px;border:2px solid currentColor;border-radius:999px}",
    ".wm-c .wm-seg button{flex:1;border-radius:999px;font-weight:700;min-height:36px}",
    ".wm-c .wm-seg button[aria-pressed=true]{background:#1d1a2f;color:#fffdf6}",
    ".wm-c .wm-seg .wm-w[aria-pressed=true]{background:linear-gradient(90deg,#ff5f6d,#ffc371,#7dff6b,#3fd8ff,#b48cff);color:#1d1a2f}",
    ".wm-c .wm-now{font-weight:700;overflow-wrap:anywhere}",
    ".wm-c .wm-tg{display:flex;width:100%;justify-content:space-between;padding:0 2px;font-weight:600}",
    ".wm-c .wm-knob{position:relative;flex:none;width:42px;height:24px;border-radius:999px;background:#bdb8ad}",
    ".wm-c .wm-knob::after{content:'';position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.4)}",
    ".wm-c [aria-checked=true] .wm-knob,.wm-c.wm-dark [aria-checked=true] .wm-knob{background:linear-gradient(90deg,#ff5f6d,#ffc371,#7dff6b,#3fd8ff,#b48cff);box-shadow:inset 0 0 0 2px rgba(29,26,47,.55)}",
    ".wm-c [aria-checked=true] .wm-knob::after{left:21px;box-shadow:0 0 0 1.5px #1d1a2f,0 1px 3px rgba(0,0,0,.4)}",
    ".wm-c .wm-sh{display:flex;align-items:center;gap:8px}",
    ".wm-c .wm-sh .wm-dis{flex:1;justify-content:flex-start;margin:0;padding:0 2px;font-weight:600}",
    ".wm-c .wm-sh .wm-tg{width:auto}",
    ".wm-c .wm-sub{padding-left:18px}",
    ".wm-c .wm-pi .wm-grid{grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}",
    ".wm-c .wm-dis[aria-expanded=true] svg{transform:rotate(90deg)}",
    ".wm-c .wm-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}",
    ".wm-c .wm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin:8px 0}",
    ".wm-c .wm-tile{flex-direction:column;align-items:stretch;justify-content:flex-start;gap:4px;padding:4px;border:2px solid transparent;text-align:left;font-size:13px;font-weight:600}",
    ".wm-c .wm-tile canvas,.wm-c .wm-tile img,.wm-c .wm-face{display:block;width:100%;aspect-ratio:16/10;border-radius:8px;background:#d9d4c7;object-fit:contain}",
    ".wm-c .wm-face{display:flex;align-items:center;justify-content:center;padding:6px;text-align:center;font-weight:800;font-size:17px;" +
      "background:linear-gradient(135deg,#ff5f6d,#ffc371,#7dff6b,#3fd8ff,#b48cff);color:#1d1a2f}",
    ".wm-c .wm-tile small{opacity:.75;font-weight:500}",
    ".wm-c .wm-tile[aria-current=true]{border-color:currentColor}",
    ".wm-c .wm-tile[aria-pressed=true],.wm-c .wm-line[aria-pressed=true]{border-color:#3f7dff;box-shadow:0 0 0 2px #3f7dff}",
    ".wm-c .wm-tt .wm-face{background:linear-gradient(135deg,#2d2747,#5b4a8a);color:#fffdf6;font-size:22px;font-weight:400;white-space:nowrap;overflow:hidden}",
    ".wm-c .wm-lines{display:flex;flex-direction:column;gap:6px;margin:8px 0}",
    ".wm-c .wm-line{justify-content:flex-start;text-align:left;border:2px solid rgba(29,26,47,.2);padding:8px 12px}",
    ".wm-c .wm-credit{margin:14px 0 0;opacity:.8}",
    ".wm-c .wm-credit a{color:inherit}",
    ".wm-c.wm-dark .wm-side,.wm-c.wm-dark .wm-pick{background:#1d1a2f;color:#fffdf6;border-color:#fffdf6}",
    ".wm-c.wm-dark button:hover{background:rgba(255,253,246,.14)}",
    ".wm-c.wm-dark .wm-seg button[aria-pressed=true]{background:#fffdf6;color:#1d1a2f}",
    ".wm-c.wm-dark .wm-knob{background:#5d5874}",
    ".wm-c.wm-dark .wm-pick>.wm-head{border-color:rgba(255,253,246,.2)}",
    ".wm-c.wm-dark [aria-checked=true] .wm-knob{box-shadow:inset 0 0 0 2px rgba(255,253,246,.7)}",
    ".wm-c.wm-dark .wm-line{border-color:rgba(255,253,246,.25)}",
    ".wm-c.wm-dark .wm-tile canvas,.wm-c.wm-dark .wm-tile img{background:#37324d}",
    "@keyframes weirdmode-in{from{transform:translateX(24px);opacity:0}}",
    "@keyframes weirdmode-up{from{transform:translateY(24px);opacity:0}}",
    "@media (prefers-reduced-motion: no-preference){.wm-c .wm-side,.wm-c .wm-pick{animation:weirdmode-in .18s ease-out}" +
      ".wm-c .wm-knob::after{transition:left .15s}}",
    "@media (prefers-reduced-motion: no-preference) and (max-width:599px){.wm-c .wm-side{animation-name:weirdmode-up}}"
  ].join("\n");

  function esc(x) { return String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function deepActive() {
    var a = doc.activeElement;
    while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
    return a;
  }
  // An on/off switch. The header ones keep their name for screen readers only.
  function tg(attr, label, quiet) {
    return '<button type="button" class="wm-tg" role="switch" aria-checked="false" ' + attr + '><span' +
      (quiet ? ' class="wm-vh"' : "") + ">" + label + '</span><span class="wm-knob" aria-hidden="true"></span></button>';
  }
  function partTg(n, quiet) { return tg('data-part="' + esc(n) + '"', esc(partLabel(n)), quiet); }

  function hasPicker(n) {
    if (n === "ticker" || n === "scenes") return false;
    if (n === "seasonal") return !PACK && SEASONAL.length > 0;
    return true;
  }
  function secId(n) { return "wm-s-" + String(n).replace(/[^a-z0-9-]/g, "_"); }
  function row(n) {
    return '<div class="wm-prow' + (isCatPart(n) ? " wm-sub" : "") + '"><div class="wm-sh">' +
      '<button type="button" class="wm-dis" data-act="sec" data-sec="' + esc(n) + '" aria-expanded="false" aria-controls="' + secId(n) + '">' +
        ICON_MORE + esc(partLabel(n)) + "</button>" + partTg(n, true) + '</div><div class="wm-pi" id="' + secId(n) + '" hidden></div></div>';
  }

  function sideHtml() {
    var used = partsUsed();
    return '<div class="wm-head"><h2 id="wm-side-h">Weird mode</h2>' +
      '<button type="button" class="wm-x" data-act="close" aria-label="Close settings">' + ICON_X + "</button></div>" +
      '<div class="wm-seg" role="group" aria-label="Mode"><button type="button" data-act="normal" aria-pressed="false">Normal</button>' +
      '<button type="button" class="wm-w" data-act="weird" aria-pressed="false">Weird</button></div>' + packSeg() +
      '<p class="wm-now" aria-live="polite"></p>' +
      '<div class="wm-row"><button type="button" class="wm-btn" data-act="prev">Previous</button>' +
      '<button type="button" class="wm-btn" data-act="next">Next</button><button type="button" class="wm-btn" data-act="shuffle">Shuffle</button></div>' +
      "<h3>Parts</h3>" + used.map(function (n) { return hasPicker(n) ? row(n) : partTg(n); }).join("") +
      "<h3>Behavior</h3>" + tg("data-auto", "Change by itself");
  }
  function packSeg() {
    return "<h3>" + PACKS_LABEL + '</h3><div class="wm-seg" role="group" aria-label="' + PACKS_LABEL + '">' +
      [""].concat(Object.keys(PACKS)).map(function (n) {
        return '<button type="button" data-act="pack" data-v="' + n + '" aria-pressed="false">' + (n ? esc(PACKS[n].label) : "All") + "</button>";
      }).join("") + "</div>";
  }
  function catGrid(t) {
    var dk = pageDark(), still = prefersReduced(), label = esc(partLabel("catalog:" + t)), et = esc(t);
    return '<div class="wm-grid"><button type="button" class="wm-tile" data-act="cat" data-type="' + et + '" data-v="" aria-pressed="false">' +
      '<span class="wm-face">?</span><span>Rotate</span></button>' +
      (function (l) { return catTagged(l) || l; })(CAT_ASSETS.filter(function (a) { return a.type === t; })).map(function (a) {
        var v = dk && a.dark ? a.dark : a, pic = v.still || (v.frames && still ? null : v.file);
        return '<button type="button" class="wm-tile" data-act="cat" data-type="' + et + '" data-v="' + esc(a.id) + '" aria-pressed="false">' +
          (pic ? '<img alt="" loading="lazy" decoding="async" src="' + esc(pic) + '">' : '<span class="wm-face">' + label + "</span>") +
          "<span>" + esc(a.name) + "</span></button>";
      }).join("") + "</div>";
  }
  function bgTile(d) {
    var m = d.months && d.months.length ? " <small>" + d.months.map(function (x) { return MONTHS[x - 1]; }).join(", ") + "</small>" : "";
    return '<button type="button" class="wm-tile" data-act="bg" data-id="' + d.id + '" aria-pressed="false">' +
      '<canvas aria-hidden="true"></canvas><span>' + esc(d.name) + m + "</span></button>";
  }
  function pickBody(n) {
    var used = partsUsed(), out = "";
    if (n === "backgrounds") {
      var main = packList("backgrounds") || PICKS.concat(LIST.filter(function (d) { return !d.seasonal && PICKS.indexOf(d.id) < 0; }).map(function (d) { return d.id; }));
      out = '<div class="wm-grid"><button type="button" class="wm-tile" data-act="bg" data-id="" aria-pressed="false">' +
        '<span class="wm-face">?</span><span>Surprise me</span></button>' +
        main.map(function (id) { return BY_ID[id] ? bgTile(BY_ID[id]) : ""; }).join("") + "</div>" + (PACK || hasPicker("seasonal") ? "" :
        "<h4>Seasonal</h4><p><small>Shown only when you choose one here.</small></p>" +
        '<div class="wm-grid">' + SEASONAL.map(bgTile).join("") + "</div>");
    } else if (n === "seasonal") {
      out = "<p><small>These take turns in their months.</small></p>" + '<div class="wm-grid">' + SEASONAL.map(bgTile).join("") + "</div>";
    } else if (n === "titles") {
      var t0 = doc.querySelector("[data-weirdmode-title]"), text = t0 ? String(t0.textContent).replace(/\s+/g, " ").replace(/^ | $/g, "") : "";
      text = esc((text || "Weird").slice(0, 28));
      var tiles = ['<button type="button" class="wm-tile" data-act="title" data-v="" aria-pressed="false"><span class="wm-face">Aa</span><span>Rotate</span></button>'];
      TITLE_STYLES.forEach(function (s, i) {
        if (PACK && packList("titles").indexOf(i + 1) < 0) return;
        var css = 'font-family:"' + s[0] + '",' + s[1] + ";color:" + s[2] + ";-webkit-text-stroke:" + s[3] + ";text-shadow:" + s[4] +
          ";paint-order:stroke fill;" + (s[6] || "");
        tiles.push('<button type="button" class="wm-tile wm-tt" data-act="title" data-v="' + (i + 1) + '" aria-pressed="false">' +
          '<span class="wm-face" style="' + esc(css) + '">' + text + "</span><span>Style " + (i + 1) + "</span></button>");
      });
      out = '<div class="wm-grid">' + tiles.join("") + "</div>";
    } else if (n === "taglines") {
      var tags = TAGS.filter(function (r) { return r.list.length && inPage(r.el); });
      out = tags.map(function (r, k) {
        return (tags.length > 1 ? "<h4>Tagline " + (k + 1) + "</h4>" : "") + '<div class="wm-lines">' +
          '<button type="button" class="wm-line" data-act="tag" data-v="" aria-pressed="false">Rotate</button>' +
          tagList(r).map(function (x) { return '<button type="button" class="wm-line" data-act="tag" data-v="' + esc(x) + '" aria-pressed="false">' + esc(x) + "</button>"; }).join("") +
          "</div>";
      }).join("");
    } else if (n === "pictures") {
      var ims = IMGS.filter(function (r) { return inPage(r.el) && !r.chr; });
      out = ims.map(function (r, k) {
        return (ims.length > 1 ? "<h4>Picture " + (k + 1) + "</h4>" : "") + '<div class="wm-grid">' +
          '<button type="button" class="wm-tile" data-act="pic" data-v="" aria-pressed="false"><span class="wm-face">?</span><span>Rotate</span></button>' +
          r.sources.map(function (s) {
            return '<button type="button" class="wm-tile" data-act="pic" data-v="source:' + esc(s) + '" aria-pressed="false">' +
              '<span class="wm-face">From a script</span><span>' + esc(s) + "</span></button>";
          }).join("") +
          r.list.map(function (x) {
            return '<button type="button" class="wm-tile" data-act="pic" data-v="' + esc(x) + '" aria-pressed="false">' +
              '<img alt="" src="' + esc(x) + '"><span>' + esc(x.split("/").pop()) + "</span></button>";
          }).join("") + "</div>";
      }).join("");
    } else if (isCatPart(n)) {
      out = catGrid(n.slice(8)) + (CAT.credit ? '<p class="wm-credit"><small>' + esc(CAT.credit) + (CAT.home.indexOf("https://") === 0 ?
        ' <a href="' + esc(CAT.home) + '" target="_blank" rel="noopener noreferrer">More</a>' : "") + "</small></p>" : "");
    }
    return "<p><small>" + (PACK ? "Only what is in " + esc(PACKS[PACK].label) +
      " is shown here: its backgrounds, title styles, taglines, ticker lines and pictures. All shows everything." :
      "All: everything is shown here. A theme narrows each part to things that belong together.") + "</small></p>" + out;
  }

  function buildControls() {
    if (ctl) return;
    var host = doc.createElement("weirdmode-controls");
    host.id = "weirdmode-controls";
    host.style.cssText = "all:initial!important;position:fixed!important;z-index:2147483647!important;display:block!important;top:0!important;" +
      "left:0!important;width:0!important;height:0!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;";
    var shadow = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var css = host.attachShadow ? CTL_CSS : CTL_CSS.replace(/:host\{all:initial\}/, "").replace(/\.wm-c(?![\w-])/g, "#weirdmode-controls .wm-c");
    shadow.innerHTML = "<style>" + css + '</style><div class="wm-c' + (dark ? " wm-dark" : "") + '">' +
      '<div class="wm-side" role="dialog" aria-labelledby="wm-side-h" tabindex="-1" hidden></div>' +
      '<div class="wm-pick" role="dialog" aria-labelledby="wm-pick-h" tabindex="-1" hidden></div></div>';
    var q = function (s) { return shadow.querySelector(s); };
    ctl = { host: host, root: shadow, box: q(".wm-c"), side: q(".wm-side"), pick: q(".wm-pick"), opener: null, thumbs: null, open: null, wide: false };
    ctl.box.addEventListener("click", onCtlClick);
    ctl.box.addEventListener("keydown", onCtlKey);
    root.appendChild(host);
    footSync();
  }
  function onCtlKey(e) {
    if (e.key === "Escape" || e.key === "Esc") { e.preventDefault(); e.stopPropagation(); if (!closePicker(true)) closeControls(); }
  }
  function secBtn(n) {
    var l = ctl.root.querySelectorAll("[data-act=sec]");
    for (var i = 0; i < l.length; i++) if (l[i].getAttribute("data-sec") === n) return l[i];
    return null;
  }
  function onCtlClick(e) {
    var b = e.target && e.target.closest ? e.target.closest("button") : null;
    if (!b) return;
    var a = b.getAttribute("data-act"), v = b.getAttribute("data-v"), p = b.getAttribute("data-part");
    if (p) { setPart(p, b.getAttribute("aria-checked") !== "true"); return; }
    if (b.hasAttribute("data-auto")) { hold(!holding); return; }
    if (a === "close") closeControls();
    else if (a === "pickclose") closePicker(true);
    else if (a === "normal" || a === "weird") set(a);
    else if (a === "pack") setPack(v);
    else if (a === "next") next();
    else if (a === "prev") prev();
    else if (a === "shuffle") shuffle();
    else if (a === "sec") {
      var n = b.getAttribute("data-sec");
      if (ctl.open === n) closePicker(true); else openPicker(n, true);
    } else if (a === "bg") { v = b.getAttribute("data-id"); if (!v) setPart("backgrounds", true); pin("backgrounds", v); }
    else if (a === "cat") {
      var cp = "catalog:" + b.getAttribute("data-type");
      if (!v) setPart(cp, true);
      pin(cp, v);
    } else if (a === "title" || a === "tag" || a === "pic") {
      var part = a === "title" ? "titles" : a === "tag" ? "taglines" : "pictures";
      if (!v) setPart(part, true);
      pin(part, v);
    }
  }
  // A part's picker: beside the sidebar if there is room, else under its row.
  function openPicker(n, focus) {
    if (!ctl || !hasPicker(n) || partsUsed().indexOf(n) < 0) return false;
    var btn = secBtn(n);
    if (!btn) return false;
    closePicker(false);
    var wide = (win.innerWidth || 0) >= 720, label = partLabel(n), box;
    ctl.open = n; ctl.wide = wide;
    if (wide) {
      ctl.pick.innerHTML = '<div class="wm-head"><h2 id="wm-pick-h">' + esc(label) + '</h2><button type="button" class="wm-x" data-act="pickclose" aria-label="Close ' +
        esc(label) + '">' + ICON_X + '</button></div><div class="wm-body">' + pickBody(n) + "</div>";
      ctl.pick.hidden = false;
      btn.setAttribute("aria-controls", "wm-pick");
      box = ctl.pick;
    } else {
      box = btn.parentNode.parentNode.querySelector(".wm-pi");
      box.innerHTML = pickBody(n);
      box.hidden = false;
    }
    btn.setAttribute("aria-expanded", "true");
    toArray(box.querySelectorAll("img")).forEach(function (im) {
      im.addEventListener("error", function () { im.parentNode.hidden = true; });
    });
    syncControls();
    startThumbs();
    if (focus) (wide ? ctl.pick : btn).focus();
    return true;
  }
  function closePicker(refocus) {
    if (!ctl || !ctl.open) return false;
    var n = ctl.open, btn = secBtn(n);
    stopThumbs();
    ctl.open = null;
    ctl.pick.hidden = true; ctl.pick.innerHTML = "";
    toArray(ctl.root.querySelectorAll(".wm-pi")).forEach(function (x) { x.hidden = true; x.innerHTML = ""; });
    if (btn) { btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", secId(n)); }
    if (refocus && btn) btn.focus();
    return true;
  }
  function startThumbs() {
    if (!ctl || ctl.thumbs || !ctl.open) return;
    var cs = toArray(ctl.root.querySelectorAll(".wm-pick canvas,.wm-pi canvas"));
    if (!cs.length) return;
    ctl.thumbs = thumbnails(cs.map(function (c) {
      return { canvas: c, id: c.parentNode.getAttribute("data-id") };
    }), { maxSize: 240, onfail: function (c) { c.parentNode.hidden = true; } });
  }
  function stopThumbs() { if (ctl && ctl.thumbs) { ctl.thumbs.stop(); ctl.thumbs = null; } }
  function onCtlResize() {
    if (!ctl || !ctl.open || ((win.innerWidth || 0) >= 720) === ctl.wide) return;
    var n = ctl.open, f = deepActive(), had = f && (ctl.pick.contains(f) || f === ctl.pick);
    closePicker(false);
    openPicker(n, false);
    if (had) { var b = secBtn(n); if (b) b.focus(); }
  }

  function openControls(lv, opener) {
    if (lv === "full") lv = "sidebar"; // the old name
    if (lv !== "sidebar" || RANK[lv] > RANK[MAX] || !ready) return ctlLevel;
    if (mode !== "weird") set("weird");
    if (mode !== "weird" || lv === ctlLevel) return ctlLevel;
    if (!ctl) { buildControls(); ctl.opener = opener || deepActive(); }
    ctlLevel = lv;
    ctl.side.innerHTML = sideHtml();
    ctl.side.hidden = false;
    win.addEventListener("resize", onCtlResize);
    syncSwitch();
    ctl.side.focus();
    fire("weirdmode:controls", { level: ctlLevel });
    return ctlLevel;
  }
  // Catalog ready or Theme changed with the controls open: redraw, keeping picker, scroll and focus.
  function catRebuild() {
    if (!ctl) return;
    var n = ctl.open, f = deepActive(), sc = ctl.side.scrollTop, sig = null, inPick = false;
    function sg(x) { return ["act", "v", "sec", "part", "auto"].map(function (k) { return x.getAttribute("data-" + k); }).join("|"); }
    if (f && f.getAttribute && ctl.root.contains(f)) { if (ctl.pick.contains(f) || f === ctl.pick) inPick = true; else sig = sg(f); }
    closePicker(false);
    ctl.side.innerHTML = sideHtml();
    ctl.side.scrollTop = sc;
    if (n && hasPicker(n) && partsUsed().indexOf(n) >= 0) openPicker(n, false);
    if (inPick && ctl.open) ctl.pick.focus();
    else if (sig) toArray(ctl.side.querySelectorAll("button")).some(function (x) { return sg(x) === sig && (x.focus(), true); });
    syncControls();
  }
  function closeControls() {
    if (!ctl) return ctlLevel;
    var c = ctl, op = c.opener;
    stopThumbs();
    win.removeEventListener("resize", onCtlResize);
    ctl = null;
    ctlLevel = "switch";
    if (c.host.parentNode) c.host.parentNode.removeChild(c.host);
    syncSwitch();
    // Focus goes back where it came from; if that is gone or hidden, to the switch.
    try { if (op && op.isConnected !== false && op.getClientRects().length) op.focus(); } catch (e) {}
    if (sw && deepActive() !== op) { var fb = sw.b[mode === "weird" ? "weird" : "normal"] || sw.b.set; if (fb) fb.focus(); }
    fire("weirdmode:controls", { level: ctlLevel });
    return ctlLevel;
  }
  function syncControls() {
    if (!ctl) return;
    var R = ctl.root, weird = mode === "weird", c = current();
    var pv = { title: PINS.titles == null ? "" : String(PINS.titles), tag: PINS.taglines == null ? "" : PINS.taglines,
      pic: PINS.pictures == null ? "" : PINS.pictures };
    function each(sel, fn) { var l = R.querySelectorAll(sel); for (var j = 0; j < l.length; j++) fn(l[j]); }
    each("[data-act=pack]", function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-v") === PACK)); });
    each("[data-act=normal]", function (b) { b.setAttribute("aria-pressed", String(!weird)); });
    each("[data-act=weird]", function (b) { b.setAttribute("aria-pressed", String(weird)); });
    each("[data-part]", function (b) { b.setAttribute("aria-checked", String(partOn(b.getAttribute("data-part")))); });
    each("[data-auto]", function (b) { b.setAttribute("aria-checked", String(!holding)); });
    each(".wm-now", function (p) {
      var t = eng && eng.cur ? eng.cur.name : OFF.backgrounds ? "the page's own background" : "…";
      if (p.textContent !== "Showing: " + t) p.textContent = "Showing: " + t;
    });
    each("[data-act=bg]", function (b) {
      var id = b.getAttribute("data-id");
      if (!id) { b.setAttribute("aria-pressed", String(!holding)); return; }
      setAttr(b, "aria-current", id === c ? "true" : null);
      b.setAttribute("aria-pressed", String(holding && id === c));
    });
    each("[data-act=title],[data-act=tag],[data-act=pic]", function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-v") === pv[b.getAttribute("data-act")]));
    });
    each("[data-act=cat]", function (b) {
      var p = PINS["catalog:" + b.getAttribute("data-type")];
      b.setAttribute("aria-pressed", String(b.getAttribute("data-v") === (p == null ? "" : p)));
    });
  }


  // ---------------------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------------------
  function fire(type, d, c) {
    var e;
    try { e = new CustomEvent(type, { bubbles: true, cancelable: !!c, detail: d }); }
    catch (x) { e = doc.createEvent("CustomEvent"); e.initCustomEvent(type, true, !!c, d); }
    return doc.dispatchEvent(e);
  }

  function apply() {
    mark();
    judge(); // before our sheets change anything, so the panel gets the page's color at once
    if (mode === "weird") startEngine(); else stopEngine();
    writePanel();
    syncSwitch();
    if (mode !== "weird") closeControls();
    if (mode === "weird" && ready) enterFeatures(); else leaveFeatures();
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
  // Rescan the page for everything bound at start and bring it to the current mode. Safe to repeat.
  function refresh() {
    if (!ready) return mode;
    TAGS = TAGS.filter(function (r) { if (inPage(r.el)) return true; restoreTag(r); return false; });
    IMGS = IMGS.filter(function (r) { if (inPage(r.el)) return true; releaseImg(r); return false; });
    onlyMode();
    if (mode === "weird" && featuresOn) {
      addFonts();
      drawTitles();
      scanTags(); scanImgs();
      TAGS.forEach(function (r) { if (!r.nodes) showTag(r, 1); });
      IMGS.forEach(function (r) { if (!r.orig || r.chr) stepImg(r); });
      mountTicker();
      syncTimer();
    }
    // Judge Light and Dark again; a corner modes switch whose verdict changed is drawn anew (placements by their sig).
    if (SCHEMES && SCHEMES !== (SCHEMES = schemesFor()) && sw && sw.kind === "modes") removeSwitch();
    syncSwitch();
    return mode;
  }
  function current() { var c = eng && eng.cur; return c ? c.id : null; }
  // Go to position i of the cycle. In Normal, that becomes the first background of Weird.
  function goTo(i) {
    if (!order) pickOrder();
    if (!order.length) return null;
    i = ((i % order.length) + order.length) % order.length;
    if (eng) { eng.next(i); return current(); }
    idx = i;
    if (!PACK) save(BG_KEY, order[i]);
    if (OFF.backgrounds) setPart("backgrounds", true);
    set("weird");
    return current() || order[i];
  }
  function next() { if (!order) pickOrder(); return goTo(idx + 1); }
  function prev() { if (!order) pickOrder(); return goTo(idx - 1); }
  // The skip button and weirdmode.next(): in Weird, one press moves the background, every title's style,
  // every tagline and every picture on (rotate() does the last three, and honors what is switched off or
  // pinned), then the titles, taglines and pictures start their timer again. Skits and the ticker stay.
  // In Normal it works as before: it turns Weird on, at the next background.
  function skip() {
    if (mode !== "weird" || !featuresOn) return next();
    var id = OFF.backgrounds ? current() : next();
    rotate();
    if (rotTimer) { clearInterval(rotTimer); rotTimer = 0; }
    syncTimer();
    return id;
  }
  function shuffle() {
    if (!order) pickOrder();
    if (order.length < 2) return goTo(idx);
    return goTo(idx + 1 + Math.floor(Math.random() * (order.length - 1)));
  }
  function show(id) {
    if (!BY_ID[id]) return null;
    // A catalog picture is shown once fetched and checked (then chosen, as from the picker).
    if (BY_ID[id].wait && BY_ID[id].wait()) { BGS_ASK = id; return null; }
    if (!order) pickOrder();
    var gl = BY_ID[id].kind === "gl";
    var i = order.indexOf(id);
    if (i < 0) {
      if (gl && !hasGL()) { noteGL(id, null); return null; }
      order.splice(idx + 1, 0, id); i = idx + 1;
    }
    var got = goTo(i);
    if (gl && got !== id) noteGL(id, got);
    return got;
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

  // Choose a pack ("" or "all" for All).
  function setPack(n) {
    n = packName(n);
    save(PACK_KEY, n);
    if (n === PACK) return PACK;
    PACK = n;
    var L = packList("titles");
    if (L && L.indexOf(titleStyle) < 0) nextStyle();
    order = null;
    if (mode === "weird" && ready) {
      pickOrder();
      if (eng) eng.next(idx);
      if (featuresOn) {
        drawTitles();
        scanTags(); TAGS.forEach(function (r) { r.i = -1; showTag(r, 0); });
        if (tick) { unmountTicker(); mountTicker(); }
        catRepick();
        syncTimer();
      }
    }
    if (ctl) catRebuild();
    syncSwitch();
    fire("weirdmode:pack", { pack: PACK || null });
    return PACK;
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
    refresh: refresh,
    next: skip,
    nextBackground: next,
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
    seasonal: SEASONAL.map(function (d) { return d.id; }),
    info: function (id) {
      var d = BY_ID[id];
      return d ? { id: d.id, name: d.name, kind: d.kind, seasonal: !!d.seasonal, months: (d.months || []).slice() } : null;
    },
    hasWebGL: hasGL,
    rotate: rotate,
    taglines: taglines,
    images: images,
    panel: panel,
    controls: { open: function (lv) { return openControls(lv); }, close: function () { return closeControls(); } },
    parts: {
      get: partOn,
      set: setPart,
      all: function () {
        var o = {};
        PART_NAMES.forEach(function (n) { o[n] = partOn(n); });
        if (CAT.state === "ready") CAT.types.forEach(function (t) { o["catalog:" + t] = partOn("catalog:" + t); });
        return o;
      },
      used: partsUsed
    },
    "switch": {
      get: function () { return { style: SW_STYLE, face: FACE }; },
      // Redraws the script-level switch (and placements that follow it) now. Not saved.
      set: function (o) {
        o = o || {};
        if (swStyle(o.style) === o.style) { SW_STYLE = o.style; SW_NAMED = true; }
        if (o.face === "words" || o.face === "emoji" || o.face === "both" || o.face === "hex") FACE = o.face;
        if (ready) { removeSwitch(); syncSwitch(); }
        fire("weirdmode:switch", { style: SW_STYLE, face: FACE });
        return { style: SW_STYLE, face: FACE };
      }
    },
    skits: {
      play: playSkit, stop: function () { removeSkit(); },
      // A skit's name and description: the catalog's words (plain text), or null for a built-in one.
      about: function (n) { var k = catSkitOf(String(n)); return k ? { id: k.id, name: k.name, alt: k.alt } : null; }
    },
    scheme: function (n) { return arguments.length ? askScheme(n) : api.dark ? "dark" : "light"; },
    pin: pin,
    pins: pins,
    pack: function (n) { return (arguments.length ? setPack(n) : PACK) || null; },
    catalog: catalog, characters: characters, clip: clip,
    catalogAssets: function (type) {
      if (CAT.state !== "ready") return [];
      return CAT_ASSETS.filter(function (a) { return type == null || a.type === type; }).map(function (a) { return JSON.parse(JSON.stringify(a)); });
    }
  };
  Object.defineProperty(api.skits, "playing", { get: function () { return skit ? skit.name : null; } });
  Object.defineProperty(api.skits, "names", { get: skitNames, enumerable: true });
  Object.defineProperty(api.controls, "level", { get: function () { return ctlLevel; } });
  Object.defineProperty(api.controls, "max", { get: function () { return MAX; } });
  Object.defineProperty(api, "state", { get: function () { return eng ? eng.state : mode === "weird" ? "waiting" : "normal"; } });
  Object.defineProperty(api, "frames", { get: function () { return eng ? eng.frames : 0; } });
  Object.defineProperty(api, "layer", { get: function () { return LAYER; } });
  Object.defineProperty(api, "holding", { get: function () { return holding; } });
  // The seasonal set taking turns right now ([] when data-seasonal is off or the month has none).
  Object.defineProperty(api, "season", { get: function () { return SEASON_IDS.slice(); } });
  Object.defineProperty(api, "rotating", { get: function () { return !!rotTimer; } });
  // The page's light/dark verdict (data-theme forces it).
  Object.defineProperty(api, "dark", { get: function () {
    if (dark === null) return THEME ? THEME === "dark" : !!measure(pageIsDarkRaw);
    return dark;
  } });
  Object.defineProperty(api, "schemes", { get: function () { return SCHEMES || (SCHEMES = schemesFor()); } });
  Object.defineProperty(api, "panelSelector", { get: function () { return PANEL; } });
  Object.defineProperty(api, "catalogState", { get: catalogState });
  Object.defineProperty(api, "charactersState", { get: charactersState });
  Object.defineProperty(api, "backgroundsState", { get: backgroundsState });
  Object.defineProperty(api, "packs", { get: function () { return JSON.parse(JSON.stringify(PACKS)); } });
  win.weirdmode = api;
  if (CAT_ATTR && CAT_ATTR !== "off") catalog(CAT_ATTR);

  // Page buttons and the hold checkbox.
  doc.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest("[data-weirdmode-set]");
    if (b) { set(b.getAttribute("data-weirdmode-set")); return; }
    if (t.closest("[data-weirdmode-toggle]")) { toggle(); return; }
    if (t.closest("[data-weirdmode-next]")) { next(); return; }
    if (t.closest("[data-weirdmode-prev]")) { prev(); return; }
    var pb = t.closest("[data-weirdmode-pack]");
    if (pb) { if (setPack(pb.getAttribute("data-weirdmode-pack"))) set("weird"); return; }
    var cb = t.closest("[data-weirdmode-controls]");
    if (cb) {
      var lv = cb.getAttribute("data-weirdmode-controls");
      if (lv === "full") lv = "sidebar";
      if (lv === "close" || lv === ctlLevel) closeControls(); else openControls(lv, cb);
      return;
    }
    if (t.closest("[data-weirdmode-shuffle]")) shuffle();
  });
  doc.addEventListener("change", function (e) {
    var t = e.target;
    if (t && t.matches && t.matches("input[data-weirdmode-hold]")) hold(t.checked);
  });

  function go() {
    if (ready) return;
    ready = true;
    watchTheme();
    apply();
  }
  fire("weirdmode:ready", { mode: mode, version: VERSION }); // once, as the script runs; html[data-weirdmode] is already set
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", go); else go();
})(window, document);
