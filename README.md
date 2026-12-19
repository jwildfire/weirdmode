# weirdmode

A Light | Dark | Weird switch for your web pages (a one-button toggle and a Normal | Weird two-part switch are options). In Weird, animated backgrounds run behind (or over) the page: 57 in all (22 WebGL, 18 canvas and 17 seasonal), thirty of them in a slow crossfading cycle. Your titles, taglines, pictures and a news ticker can join in. One file, no dependencies, no build step, plain ES5-style JavaScript that runs on old tablets.

Demo: `index.html` in this folder (served at https://jwildfire.github.io/weirdmode/ once published).

## Use

Whoever runs the site adds one line:

```html
<script src="https://jwildfire.github.io/weirdmode/weirdmode.js"></script>
```

Put it in `<head>` (no `defer`) so `<html data-weirdmode="...">` is set before the page paints. A small floating switch appears in the bottom-right corner: three hexes, Light, Dark and Weird (two, the page's own look and Weird, on a page with no dark look; see [The Light and Dark hexes](#the-light-and-dark-hexes)). The choice of Weird is remembered, and in Weird the backgrounds run behind the page.

## Behind or over

Most sites paint opaque backgrounds on `html`, `body` and big containers, so a canvas placed behind them is invisible. weirdmode has two layers:

| Layer | What it does | Best for |
|---|---|---|
| `behind` | A full-viewport canvas under the page. In Weird, a stylesheet makes `html` and `body` backgrounds transparent; it is removed in Normal. Your cards and panels keep their own backgrounds, so text stays on them. | Sites that adopt weirdmode and can give their content a card or panel. |
| `over` | A full-viewport canvas above the page with `pointer-events: none`, so every link, button and field still works. On a light page it blends with `multiply`: dark text stays dark and light areas take the colors; the canvas is first lifted into a light, saturated range so nothing gets darker than about 60% gray. On a dark page (judged from the background under the middle of the screen) it uses `screen` at 40%: light text stays light and dark areas glow. | Pages whose backgrounds you cannot easily make transparent. |

The default is `behind`: the effect is strongest there (full colors, no tint over text), and a site that adds the line can give its content a card or panel. Choose `over` for pages where that is hard; on a plain white page the checks measure body text contrast above 6:1 across all 57 backgrounds (4.5:1 is the usual bar).

Turning Weird off removes the canvas and the stylesheet and stops every animation frame and timer, so the page looks exactly as it did.

## Options

All optional, as attributes on the script tag.

| Attribute | Values | Default |
|---|---|---|
| `data-switch` | `on`, `off` (no floating switch; use your own buttons, below), `weird-only` (switch shown only while Weird), `controls` (no mode button: only the theme, next and settings buttons, and only in Weird; use your own buttons to turn Weird on) | `on` |
| `data-switch-style` | `modes` (three hexes: Light, Dark and Weird, or two; see [The Light and Dark hexes](#the-light-and-dark-hexes)), `toggle` (one button that turns Weird on and off, the default before 0.15.0) or `segments` (the two-part Normal \| Weird switch, as in 0.11.0). Anything else means `modes`, except that a tag with `data-toggle-face`, `data-toggle-on-label` or `data-toggle-off-label` and no valid style gets the toggle, so a site that set up its toggle keeps it. | `modes` |
| `data-schemes` | `modes` only: `both` (Light and Dark hexes), `one` (one hex for the page's own look, then Weird) or `auto` (`both` when the page looks like it answers the request, else `one`; see [The Light and Dark hexes](#the-light-and-dark-hexes)) | `auto` |
| `data-toggle-face` | `words` ("Get weird?" / "Meh"), `emoji` (fireworks / office worker), `both`, `hex` (a rainbow hexagon, gray in Weird) | `words` |
| `data-toggle-on-label`, `data-toggle-off-label` | Your own words for the button: the on label is the text and name while Normal (press to turn Weird on), the off label while Weird. With the emoji and hex faces they are the accessible name only. Text only, never markup. | Get weird? / Meh |
| `data-switch-offset` | `16`, or `12 24` (x then y, px): how far the floating switch sits in from its corner. The CSS variables `--weirdmode-switch-x` and `--weirdmode-switch-y` on the root win if set. Ignored while the switch is docked in the ticker strip. To put the switch somewhere else entirely, mount it with a [`data-weirdmode-switch` placement](#the-switch-inside-your-page) (including `hex`). | `12` |
| `data-sidebar-top` | Pixels (`64`): the settings sidebar opens below a site's header, and its height shrinks to fit. The CSS variable `--weirdmode-sidebar-top` on the root wins if set. A bottom sheet on phones (under 600px) is not affected. | `0` (12px from the top) |
| `data-title-skip` | Title styles never to use, as numbers: `19,7`. Skipped styles are left out of every shuffle; a style pinned in the page (`data-weirdmode-title="7"`) or by a visitor still shows. If every style is skipped the list is ignored. | none |
| `data-switch-position` | `bottom-right`, `bottom-left`, `top-right`, `top-left` | `bottom-right` |
| `data-layer` | `behind`, `over` | `behind` |
| `data-panel` | A CSS selector list, for example `main.post` or `article, .sidebar`. With the `behind` layer, in Weird, these elements get a reading panel: the page's own background color, rounded corners and a soft shadow. See [Text-heavy sites](#text-heavy-sites). | none |
| `data-theme` | `light` or `dark`: tell weirdmode what the page is instead of letting it judge. See [Light and dark pages](#light-and-dark-pages). | judged |
| `data-scheme-attribute` | The attribute the `modes` switch's Light and Dark hexes set on `<html>`: `data-` and up to 40 lowercase letters, digits or dashes (`data-color-mode`), or `off` to set nothing (listen for `weirdmode:scheme` instead). `data-weirdmode` and any name starting `data-weirdmode-` are refused (they are weirdmode's own state), as is anything else that does not fit: those mean the default. | `data-theme` |
| `data-start` | `weird`: a first visit starts in Weird | Normal |
| `data-catalog` | `orange` (the Hex Machine's catalog) or the address of a catalog file: pictures for `source:catalog` slots. See [Pictures from a catalog](#pictures-from-a-catalog). | none |
| `data-pause` | A CSS selector. The animation holds while it matches (for example a game overlay that is open). | none |
| `data-remember` | `off`: do not save anything (mode, background, hold, parts, pins) | saved |
| `data-interval` | Seconds between automatic changes | 30 to 45, random |
| `data-rotate` | Seconds between title, tagline and picture changes | 12 |
| `data-fonts` | `off`: no Google Fonts request; titles use system fonts | on |
| `data-seasonal` | `on`: seasonal backgrounds take turns in their months | off |
| `data-controls` | `switch` or `sidebar`: the highest level of the [standard controls](#controls) visitors can open (`full` is an old name for `sidebar`) | `sidebar` |
| `data-pack` | `holiday`: every visitor starts with this pack until they choose another. See [Packs](#packs). | none (All) |
| `data-icon-all`, `data-icon-holiday`, `data-icon-<pack>` | The address of a picture for that theme's button in the switch. See [The theme button](#the-theme-button). | an emoji |
| `data-icon-normal` | The address of a small picture shown before the word Normal in the switch | none |

For example, a page that should simply be weird, with the switch only there to turn it off, and nothing saved:

```html
<script src="weirdmode.js" data-layer="over" data-start="weird" data-remember="off" data-switch="weird-only"></script>
```

Your own buttons, anywhere on the page:

```html
<button data-weirdmode-set="normal">Normal</button>
<button data-weirdmode-set="weird">Weird</button>
<button data-weirdmode-toggle>Toggle</button>
<button data-weirdmode-prev>Previous background</button>
<button data-weirdmode-next>Next background</button>
<button data-weirdmode-shuffle>Shuffle</button>
<label><input type="checkbox" data-weirdmode-hold> Stay on this one</label>
<button data-weirdmode-controls="sidebar">Settings</button>
<button data-weirdmode-controls="close">Close the controls</button>
<button data-weirdmode-pack="holiday">Holiday</button>
<button data-weirdmode-pack="all">Everything</button>
```

Kept in step with the mode:
- `[data-weirdmode-set]` buttons get `aria-pressed="true"` on the one for the current mode, `"false"` on the other.
- `[data-weirdmode-toggle]` buttons get `aria-pressed="true"` in Weird and `"false"` in Normal.
- `[data-weirdmode-hold]` checkboxes get `checked`.
- `[data-weirdmode-pack]` buttons get `aria-pressed="true"` on the one for the pack in use (`all` when none is).

Previous, Next and Shuffle turn Weird on first when it is off. So do the `data-weirdmode-controls` buttons, which also get `aria-expanded` while the sidebar is open. The value `"full"` is an old name for `"sidebar"` and still works.

URL:
- `?weirdmode=weird` or `?weirdmode=normal` shows that mode for this page view only. It does not change the visitor's saved choice, so a shared link never switches anyone's setting. Switching on the page afterwards saves as usual.
- `?weirdmode-bg=<id>` starts on one background.
- `?weirdmode-interval=<seconds>` changes the automatic interval (handy for testing).

## API

```js
weirdmode.get()             // "normal" or "weird"
weirdmode.set("weird")      // saves it, fires the event
weirdmode.toggle()
weirdmode.next()            // the skip button: next background AND new titles, taglines and pictures (see below)
weirdmode.nextBackground()  // next background only
weirdmode.prev()            // previous one
weirdmode.shuffle()         // a random different one
weirdmode.show("lava-lamp") // a particular one
                            // (these four turn Weird on first when it is off)
weirdmode.hold(true)        // stay on this background: no automatic change (saved)
weirdmode.holding           // true or false
weirdmode.preview(canvas, "lava-lamp") // draw one still frame into your own canvas; true if drawn
weirdmode.thumbnails([{ canvas, id: "lava-lamp" }, ...], options) // live tiles; see below
weirdmode.current()         // id now showing, or null in Normal
weirdmode.backgrounds       // all 57 ids (the seasonal ones too)
weirdmode.picks             // the thirty that cycle
weirdmode.names             // id -> display name
weirdmode.seasonal          // the seventeen seasonal ids (also in .backgrounds)
weirdmode.info("leaf-storm") // { id, name, kind, seasonal, months }
weirdmode.rotate()          // change titles, taglines and pictures now
weirdmode.taglines(el, ["One", "Two"])
weirdmode.images.source("name", fn)
weirdmode.panel("main.post") // set or change the reading panel; null turns it off; returns the selector in use
weirdmode.panelSelector     // the selector in use, or null
weirdmode.dark              // true when the page is judged (or set by data-theme) dark
weirdmode.scheme()          // "light" or "dark": the same verdict, as a word
weirdmode.scheme("dark")    // what the Dark hex does: back to Normal, then ask the page; true for "light"/"dark", else false
weirdmode.controls.open("sidebar") // turns Weird on first ("full" is an old name for it). See Controls.
weirdmode.parts.set("ticker", false) // turn one part off (saved); see Controls
weirdmode.pin("titles", 7)  // always this title style; null lets it change again
weirdmode.skits.play("cat") // play a skit now; names in weirdmode.skits.names; see Skits
weirdmode.skits.about("cat-yarn") // { id, name, alt } of a catalog skit, or null; see Skits from a catalog
weirdmode.pack()            // the pack in use, or null for All; see Packs
weirdmode.pack("holiday")   // choose one (saved); null or "all" for All
weirdmode.packs             // what each pack holds
weirdmode.refresh()         // bind elements added after load (titles, taglines, pictures, tickers, set buttons, switch placements); safe to call again
weirdmode.schemes           // "both" or "one": the modes switch shows Light and Dark, or one hex for the page's look (read-only)
weirdmode.switch.get()      // { style: "modes"|"toggle"|"segments", face: "words"|"emoji"|"both"|"hex" } (style "modes" by default)
weirdmode.switch.set({ style: "toggle", face: "emoji" }) // redraw every switch now; not saved; unknown values are ignored
weirdmode.version           // "0.16.2"
weirdmode.state             // "normal", "running", "still", "hidden" or "paused"

document.addEventListener("weirdmode:change", e => e.detail.mode);
document.addEventListener("weirdmode:background", e => e.detail.id);
document.addEventListener("weirdmode:hold", e => e.detail.holding);
document.addEventListener("weirdmode:rotate", e => e.detail.count);
document.addEventListener("weirdmode:theme", e => e.detail.dark);
document.addEventListener("weirdmode:scheme", e => e.detail.scheme); // "light" or "dark"; cancelable
document.addEventListener("weirdmode:parts", e => [e.detail.part, e.detail.on]);
document.addEventListener("weirdmode:pin", e => [e.detail.part, e.detail.value]);
document.addEventListener("weirdmode:controls", e => e.detail.level);
document.addEventListener("weirdmode:pack", e => e.detail.pack);
document.addEventListener("weirdmode:switch", e => [e.detail.style, e.detail.face]); // after switch.set()
document.addEventListener("weirdmode:ready", e => [e.detail.mode, e.detail.version]); // once, as the script runs
```

`<html data-weirdmode="normal">` or `"weird"` is set in both modes as soon as the script runs, before the page paints when the script is in `<head>`. It is a supported hook: style anything off it, your own switch included.

```css
html[data-weirdmode="weird"] .panel { ... }
html[data-weirdmode="weird"] .my-switch .weird { font-weight: 700; }
html[data-weirdmode="normal"] .my-switch .normal { font-weight: 700; }
```

The same attribute is the way for a site to hide its own buttons until the library is there: `html:not([data-weirdmode]) .my-weird-button { display: none }`. `weirdmode:ready` fires on `document` once, as the script runs, with `detail.mode` and `detail.version`; a listener added after the script has run misses it, so check the attribute instead.

`next()` is what the switch's skip button calls. In Weird, one call moves the background, every title to a new style, every tagline to a new line and every picture to its next one (catalog slots included), and each part restarts its timer. It leaves the ticker text and skits alone. A part that is switched off or pinned stays put, `data-title-skip` still applies, and a picture marked `data-weirdmode-click="off"` still advances. `weirdmode:rotate` fires. The page buttons `data-weirdmode-next` still move only the background, as does `nextBackground()`. In Normal, `next()` is the background call as before.

`preview` sizes the picture to the canvas's `width` and `height`, leaves no animation running, and hands the shared WebGL context back to the browser shortly after the last preview (unless Weird or thumbnails are running). Without WebGL it returns `false` for the shader backgrounds.

### Live thumbnails

```js
const tiles = weirdmode.thumbnails(
  [{ canvas: c1, id: "lava-lamp" }, { canvas: c2, id: "matrix-rain" }],
  { ondraw(canvas, id) {}, onfail(canvas, id) {} }
);
tiles.add([{ canvas: c3, id: "tie-dye" }]);
tiles.remove(c1);
tiles.stop();                // stops the loop and frees everything
tiles.fps; tiles.state;      // 12 (6 or 0 after slowing down); "running", "still", "idle", "hidden" or "stopped"
```

Each canvas shows its background running, in Normal and in Weird. Picture backgrounds from a catalog's backgrounds file are fetched when a tile shows them, and those fetches count against the 8 MiB picture budget (see [Backgrounds from a catalog](#backgrounds-from-a-catalog)). The library sizes each canvas to its box on screen (device pixel ratio capped at 2, longest side at most `maxSize`, default 320; pass `fit: false` to keep your own `width` and `height`).

What it costs, and the limits it keeps:

- One loop for all tiles. Only tiles on screen draw (IntersectionObserver); a tile scrolled away keeps its last picture and costs nothing.
- About 12 frames a second per tile (`fps`, at most 30), and only a few tiles per animation frame, so no one frame draws them all.
- Shader tiles share the one WebGL context the page background uses: each is drawn there and copied into its own canvas. A page never has more than one weirdmode WebGL context.
- Nothing runs while the tab is hidden, or when no tile is on screen.
- Under `prefers-reduced-motion: reduce` each tile gets one still picture and no loop.
- If drawing the tiles takes more than a fifth of the main thread (`budget`, default 0.2) for two stretches of 1.5 s, the rate halves; if it stays slow, the tiles become stills.
- A tile that fails to draw is tried once more two seconds later; then `onfail` is called. Shader tiles need WebGL.

## Controls

Every site that uses weirdmode gets the same controls, in two levels. Visitors move between them; nothing on your page has to be built.

1. The switch. Three hexes in the corner, Light, Dark and Weird (or two; see [The Light and Dark hexes](#the-light-and-dark-hexes)). `data-switch-style="toggle"` gives the one-button toggle ("Get weird?") that was the default before 0.15.0, and `data-switch-style="segments"` the two-part Normal | Weird switch. In Weird it also has a theme button, a next button and a settings button (a sliders icon, "Weird mode settings") that opens the sidebar.
2. The sidebar. A panel at the right edge (a sheet at the bottom on screens under 600px wide). It has Normal | Weird, the background now showing with Previous, Next and Shuffle, the Themes choice, a list of the parts the page uses, and "Change by itself". It does not block the page. Esc or the close button closes it, and focus goes back to the button that opened it.

Every part in the list has an on/off switch at the right. When a part has something to pick, its row also has an expand button (an arrow and the part's name). Expanding it pops open that part's picker:

- Backgrounds: live thumbnails of every background with "Surprise me" first. The seasonal backgrounds, with their months, are their own row when the page uses them.
- Titles: samples of the nineteen title styles. Taglines: the page's lines. Pictures: the page's pictures. Each Hex Machine picture type has its own row.
- Picking one shows it and keeps it; "Rotate" or "Surprise me" lets that part change by itself again.
- On a window at least 720px wide the picker is a panel beside the sidebar. Only one is open at a time; opening another replaces it. On narrower windows and phones it opens under its row, inside the sidebar.
- Esc closes the picker first, and a second Esc closes the sidebar. Closing a picker puts focus back on its expand button.
- Only the thumbnails of an open picker draw, and they stop when it closes.

Switches show their state with the knob position, and a switch that is on also has a rainbow track.

The parts are `backgrounds`, `seasonal`, `titles`, `taglines`, `pictures`, `ticker` and `scenes` (shown as Skits; see Skits). The controls list only the parts a page uses (seasonal only with `data-seasonal="on"` in a month that has a set). Turning a part off puts it back to Normal at once; turning backgrounds off also removes the page transparency and the reading panel. Switching to Normal closes the controls and leaves nothing behind.

Cap the levels on the script tag:

```html
<script src="weirdmode.js" data-controls="switch"></script>  <!-- only the switch -->
<script src="weirdmode.js" data-controls="sidebar"></script> <!-- the default: the sidebar and its pickers -->
```

`data-switch="off"` still hides the switch; your own `data-weirdmode-controls` buttons can open the sidebar instead.

```js
weirdmode.controls.open("sidebar")   // capped by data-controls; "full" works as "sidebar"
weirdmode.controls.close()
weirdmode.controls.level             // "switch" or "sidebar"
weirdmode.controls.max               // the cap
weirdmode.parts.get("titles")        // true or false
weirdmode.parts.set("titles", false) // saved; fires weirdmode:parts
weirdmode.parts.all()                // { backgrounds: true, ... }
weirdmode.parts.used()               // the parts this page uses
weirdmode.pin("backgrounds", "lava-lamp") // show it and hold it
weirdmode.pin("titles", 7)           // style 1 to 19 for every title
weirdmode.pin("taglines", "Two")     // that line wherever a list has it
weirdmode.pin("pictures", "a.png")   // a list entry, or "source:name"
weirdmode.pin("titles", null)        // change by itself again
weirdmode.pins()                     // { backgrounds, titles, taglines, pictures }
```

The sidebar also has a Themes choice near the top: All, or one of the [packs](#packs). When a pack is chosen, every picker shows only what is in it, and says so.

### The theme button

In Weird, a round button after Weird shows the picture of the theme that is on. One click steps to the next theme in `weirdmode.packs` order, starting with All and wrapping around. It does what `weirdmode.pack(...)` does, so the saved choice, the `weirdmode:pack` event, the sidebar and the full view stay in step, and the button follows when the theme changes any other way. It is a real button, labeled for example "Theme: Holiday. Change theme", and keeps focus after a click.

By default each theme has an emoji (sparkles for All, a tree for Holiday; a pack with no `emoji` uses sparkles), so other sites need nothing. A page can name its own pictures on the script tag:

```html
<script src="weirdmode.js" data-icon-all="cat.png" data-icon-holiday="tree.png" data-icon-normal="hex.png"></script>
```

`data-icon-<pack>` is the general rule. `data-icon-normal` puts a small picture before the word Normal; without it Normal is as before. Pictures are `<img alt="">`; nothing is requested from another host unless the page names one.

### The switch inside your page

An element with `data-weirdmode-switch` gets the same standard switch drawn inside it, in the style the script tag sets (`modes` unless `data-switch-style` says `toggle` or `segments`; with no valid style on the script tag, a placement that carries its own `data-toggle-face` or toggle label gets the toggle). The value picks a variant: `big` (large, tap targets at least 44px, fitting a 375px screen), `toggle`, `hex`, `segments` and `modes` force that style for this placement, and `bare` draws only the mode buttons, with no pill, no shadow and no theme, skip or settings buttons in Weird. `bare` is for a site header: `<span data-weirdmode-switch="modes bare"></span>` in place of a moon and sun button, with `data-switch="off"` on the script tag to hide the corner switch (then put `<button data-weirdmode-controls="sidebar">` somewhere, or readers cannot reach the settings). It works with `toggle` and `segments` too. `hex` is a lone hexagon button of about 1.5em with no control buttons and no pill, made to sit inline, for example beside a site's own Light and Dark buttons: pressing it turns Weird on and off and does not change the page's own light or dark state. `data-toggle-face`, `data-toggle-on-label` and `data-toggle-off-label` on the placement override the script's for that one. The corner switch is unaffected (set `data-switch="off"` to hide it), and every copy stays in sync. Its parts are exposed as `part` names (`normal`, `weird`, `theme`, `next`, `settings`, and `light`, `dark`, `weird` in `modes`), so your CSS can reach them, for example `weirdmode-switch::part(theme)`.

```html
<div data-weirdmode-switch="big"></div>
```

A Light / Dark / Weird row, drawn by weirdmode:

```html
<div data-weirdmode-switch="modes"></div>
```

Its Light and Dark hexes ask your page for that look (see [Light and dark pages](#light-and-dark-pages)). The old way still works: your own Light and Dark buttons beside a lone hex, `<span data-weirdmode-switch="hex"></span>`.

The toggle is one real button with `aria-pressed`. Its accessible name always says what pressing does ("Get weird?. Turn Weird mode on", "Meh. Back to Normal"), it is at least 40px tall (44px in `big`), it has a visible focus ring, and reduced motion is respected. In Weird it is followed by the control buttons. Corner, docked in the ticker strip, or inline, it works the same. Switch markup added later is drawn by `weirdmode.refresh()`.

The `modes` switch is three real buttons in one group, named "Light mode", "Dark mode" and "Weird mode", each with `aria-pressed`. Exactly one is pressed: Weird while Weird is on, otherwise Dark or Light from the page's light or dark verdict (what the page is, not what was asked for). The pressed hex is larger and ringed. Each is 40px (44px in `big`); in Weird the control buttons follow them. Without shadow DOM support only the corner switch is drawn.

The controls sit in their own shadow root, follow the page's light or dark look, work from the keyboard, and respect reduced motion.

## Packs

A pack narrows every part of Weird to things that belong together. The controls call packs "Themes"; in code and in this README they are packs, and "theme" keeps meaning the page's light or dark look.

```html
<script src="weirdmode.js" data-pack="holiday"></script>
```

```js
weirdmode.pack()            // "holiday", or null for All
weirdmode.pack("holiday")   // saved as weirdmode.pack; fires weirdmode:pack
weirdmode.pack(null)        // All again ("all" and "" work too)
weirdmode.packs             // { holiday: { label, emoji, backgrounds, titles, taglines, ticker } }
```

With no pack (All) everything behaves exactly as before. With one:

- Backgrounds: only the pack's backgrounds cycle, in any month, and seasonal turns stop. Picking one in the controls is not saved as the chosen background while a pack is on.
- Titles: only the pack's title styles. A pinned style outside the pack is set aside until the pack is off.
- Taglines: the pack's own lines stand in for the page's, in every tagline element. The page's text comes back exactly when the pack is off, in Normal, or when the part is off.
- Ticker: the pack's own lines stand in for the ticker's items, using the same element as your first item. Your items come back exactly when the pack is off, in Normal, or when the part is off.
- Catalog pictures: for each picture type, only the catalog's pictures whose `tags` include the pack's name, in any month. A type with fewer than three tagged pictures shows its usual pictures instead, so a slot is never empty. Nothing else is fetched; the catalog format is unchanged.
- Your own picture lists (`data-weirdmode-images`) are not changed.

The visitor's choice is saved like the other controls and wins over `data-pack`. An unknown name means All, with one line in the console. Normal leaves nothing behind.

Holiday ("Holiday" in the controls) is winter, the end-of-year holidays and New Year:
- the eleven winter seasonal backgrounds (Blizzard Warp, Twinkle Wires, Candy Cane Swirl, Kaleidoflake, Aurora Pines, Ornament Drift and the five quilts);
- title styles 4, 8, 9, 14 and 19 (red on white, icy, cream, green, snow and gold);
- five taglines and five ticker lines of its own;
- catalog pictures tagged `holiday`;
- from a catalog's backgrounds file: pictures tagged `holiday` and the recipes `snowfall`, `gift-rain`, `holly-jolly`, `north-star`, `tinsel`, `fair-isle`, `cocoa-swirl`, `sugar-plum`, `poinsettia-spin`, `quilt-snowflakes`, `quilt-holly`, `quilt-gifts` and `quilt-peppermint`.

## Page features

Opt in by putting an attribute on your own elements. Each feature shows only in Weird; in Normal every element is put back exactly as it was loaded (the checks compare `document.body.innerHTML` before and after), with no injected style, no timer and no extra attribute left behind.

### Titles

```html
<h1 data-weirdmode-title><span data-weirdmode-title-accent>My</span> Site</h1>
<h2 data-weirdmode-title="7">Always style 7</h2>
```

In Weird the element is drawn in one of nineteen title styles: a display font, a color, an outline and a hard shadow. An empty value rotates through the styles on the shared timer; a number from 1 to 19 pins one. A child marked `data-weirdmode-title-accent` takes the style's contrasting color. Sizes scale with the element's own `font-size`, and long words wrap rather than push the page sideways.

The styles are injected as one scoped `<style id="weirdmode-features">` while Weird is on and removed in Normal.

Fonts: the title fonts come from Google Fonts.
- That is a request to a third party (fonts.googleapis.com, then fonts.gstatic.com for the font files), which can see the visitor's address and the page that asked.
- It is made only when Weird is first turned on and the page has a `data-weirdmode-title` element; never in Normal, and never on a page without a title.
- `data-fonts="off"` on the script tag turns it off; titles then use system display fonts (Impact, Arial Black, Courier, Brush Script and similar).

### Taglines

```html
<p data-weirdmode-taglines="Now with extra wobble | Serious on weekdays only | Fully caffeinated">Our usual slogan.</p>
```

```js
weirdmode.taglines(document.querySelector(".slogan"), ["One", "Two", "Three"]); // from script; [] stops it
```

In Weird the text becomes one of the lines, starting at a random one and moving to the next on each tick. In Normal the element's original content, child elements included, is put back unchanged.

### Pictures

```html
<img src="logo.png" alt="Our logo" data-weirdmode-images="logo-1.png, logo-2.png, logo-3.png" data-weirdmode-tilt>
```

In Weird the picture steps through the list on each tick, and a click, Enter or Space shows the next one (add `data-weirdmode-click="off"` to stop clicks and keys: it gets no button role or tab stop and keeps the ordinary cursor, and still changes on the timer and on skip). While Weird is on it is focusable, with `role="button"` and a label built from its `alt`. In Normal its `src`, `srcset`, `tabindex`, `role` and `aria-label` go back to what they were. Each picture is loaded before it is shown, so there is no flash; one that fails to load is skipped quietly. `data-weirdmode-tilt` gives it a frame, a hard shadow and a slight tilt.

Pictures from script:

```js
weirdmode.images.source("doodles", function (i) {
  return "doodles/" + (i % 8) + ".png";   // an address, a canvas, or a promise of either
});
```

```html
<img src="doodle.png" alt="A doodle" data-weirdmode-images="source:doodles, doodle-1.png, doodle-2.png">
```

The function is called as `fn(index, request)`, where `request` is `{ index, seed, kind, size, width, height, element }`: `kind` is whatever follows a second colon (`source:doodles:round` gives `"round"`), `size` is the picture's longest side on screen in device pixels (at most 512), and `width` and `height` are its box in device pixels (at most 2048 each), for wide pictures such as a banner. It returns an address, a canvas, or a promise of either. A script that loads before weirdmode can wait for the `weirdmode:ready` event on `document` and register then.

A `source:name` entry wins once that source is registered, even if it is registered after the page has loaded; until then the plain addresses in the list are used.

### Pictures from a catalog

A catalog is a JSON file listing pictures (format `weirdmode-catalog`, version 1). The Hex Machine publishes one at `https://jwildfire.github.io/hexmachine/catalog-v1.json`: Orange the cat as characters, hexes, headers, footers and scenes. `data-catalog="orange"` is short for that address.

This project's home page (`index.html`) uses it: in Weird, a Hex Machine corner picture beside the title, character, scene and footer; in Normal, none of them, and no request.

```html
<script src="weirdmode.js" data-catalog="orange"></script>
<img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
     data-weirdmode-images="source:catalog:footer" data-weirdmode-only="weird">
<img src="logo.png" alt="Site logo" data-weirdmode-images="source:catalog:hex+character">
```

- A slot names the source `catalog`, then the types it takes, joined by `+`. No types means every type.
- `data-catalog` takes `orange` or any address (resolved against the page). `""` or `off` means none.
- The first catalog set on a page is the one used, backgrounds file included. A later `weirdmode.catalog(...)` with another source is ignored (one `console.info` line says so); the catalog is not swapped or reloaded.
- Fetched once per page view, only in Weird, only when a catalog slot is on the page, after the page has loaded and gone idle; one request, 8-second timeout, at most 256 KB. Nothing is fetched in Normal and nothing is stored. Picture addresses can only be in the catalog's own folder or below.
- Each asset is checked on its own; a bad one is dropped and the rest still work. Paths under a `custom` or `figures` folder, anything but PNG or GIF, and assets not marked `public` are refused.
- A slot shows the assets of its types that are switched on and suit the page now: light or dark (an asset's dark variant is used on a dark page), and its months, if it lists any. When nothing fits, the slot goes back to its own picture. Under reduced motion an animated asset shows its still, or its first frame.
- The picture carries `data-weirdmode-asset` and `data-weirdmode-asset-type`, and an `aria-label` from the asset's `alt`.
- Each type is its own part, `catalog:<type>`: an indented switch under "Pictures" in the sidebar, and a picker (an expandable row) to pin one asset or go back to Rotate. `weirdmode.parts.set("catalog:footer", false)` and `weirdmode.pin("catalog:footer", "gif-hacker-small")` do the same from script.
- If anything goes wrong (bad address, network, timeout, an HTTP error, too large, not JSON, another version, no usable asset), the page looks exactly as it would without a catalog, and one `console.info` line says why.

From script:

```js
weirdmode.catalog("orange");            // or an address, or a catalog object: weirdmode.catalog(obj, baseAddress)
weirdmode.catalogState;                 // {state, url, count, dropped, types, error}
weirdmode.catalogAssets("footer");      // copies of the kept assets, addresses resolved
document.addEventListener("weirdmode:catalog", function (e) { /* e.detail is the state */ });
```

The first source set wins (the script tag's counts as set when the script runs); a later different one changes nothing. `state` is one of `off`, `waiting`, `loading`, `ready`, `empty`, `failed` and `unsupported`.

For a blog, keep readers at the sidebar level and size the slots in your own CSS (weirdmode sets no size). The recipe below is the one checked end to end on a blog-shaped page:

- The switch is on, so a reader can find Weird and turn it off again. With `data-switch="off"`, put your own `<button data-weirdmode-toggle>` and `<button data-weirdmode-controls="sidebar">` somewhere a reader sees them, or nobody reaches the pictures.
- `data-panel` names every block of text, not only the post: the site header and footer too (Jekyll's minima theme calls them `.site-header` and `.site-footer`). Text left outside a panel sits straight on the moving background in Weird.
- Leave about 72 pixels under the last text on the page (here, the footer's bottom margin), so the floating switch never covers it on a phone.
- One slot per kind of picture you want: a header banner at the top of the post, an avatar from hexes with characters, a scene in the text, a footer at the end. Leave out any you do not want.

```html
<script src="/weirdmode/weirdmode.js" data-switch="on" data-layer="behind"
        data-panel="header.site-header, main, footer.site-footer"
        data-controls="sidebar" data-catalog="orange"></script>
...
<img class="orange-banner" alt=""
     src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
     data-weirdmode-images="source:catalog:header" data-weirdmode-only="weird">
<img class="author" alt="The author" src="/assets/me.png"
     data-weirdmode-images="source:catalog:hex+character">
<img class="orange-scene" alt=""
     src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
     data-weirdmode-images="source:catalog:scene" data-weirdmode-only="weird">
<img class="orange-footer" alt=""
     src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
     data-weirdmode-images="source:catalog:footer" data-weirdmode-only="weird">
```

The avatar keeps its own picture in Normal (no `data-weirdmode-only`); the other three show only in Weird.

```css
.orange-banner, .orange-scene, .orange-footer { display: block; width: 100%; max-width: 504px; height: auto; object-fit: contain; }
.orange-banner:not([data-weirdmode-asset]), .orange-scene:not([data-weirdmode-asset]),
.orange-footer:not([data-weirdmode-asset]) { display: none; }
[hidden] { display: none !important; }
.site-footer { margin-bottom: 72px; }
```

The second rule matters: until a catalog picture is in the slot (and whenever it goes back to its own picture, for example when the catalog cannot be reached or has nothing of that type), the 1×1 placeholder would otherwise stretch to a blank square 504 pixels high. Because the first rule gives the slots a `display` of their own, the `[hidden]` rule is needed too, or the slots show in Normal.

### Assets from the Hex Machine

New pictures reach every page with `data-catalog="orange"` without a weirdmode release: the Hex Machine adds the file and its catalog entry (marked `public`, with an `alt`), rebuilds `catalog-v1.json`, and publishes it. Pages pick it up within about ten minutes (the Pages cache).

For an offline copy, or for the checks, `tools/pull-catalog.mjs` copies a catalog and its files from a local checkout of the hexmachine repository, checking every path, size and checksum first; it writes nothing if any check fails:

```sh
node tools/pull-catalog.mjs --from ../hexmachine --catalog ../hexmachine/catalog-v1.json --to catalog
```

### Characters

Since 0.16.0 a catalog may have a characters file beside it, `characters-v1.json` (the Hex Machine's `hexmachine-characters` format, version 1). It says which catalog picture or sprite sheet shows which character or prop, in which state (`sit`, `wave`, `cast` and so on) and look (`plain`, `santa` and so on). Since 0.16.1 the state words come from the file's own `states` list (1 to 64 words, each a lowercase id of at most 32 characters, none twice), so a catalog may add states without a weirdmode release. A clip's `state` and `then` must be in that list. A character slot shows one of them:

```html
<img src="orange.png" alt="Orange" data-weirdmode-character="orange" data-state="wave" data-look="santa">
```

`data-state` defaults to `sit` and `data-look` to `plain`; a look the character does not have falls back to `plain`. In Weird the slot shows that clip's picture, with the catalog's alt text, its dark copy on a dark page and its still under reduced motion; in Normal it is put back exactly. A slot keeps its own picture when the state has no clip, when the clip is a sprite sheet (sheets are not shown in slots yet), or when there is no characters file. It is never a button. Change `data-state` or `data-look`, then call `weirdmode.refresh()`.

The file is read once, in Weird, from the catalog's own folder, only after the catalog is ready and only when the page has a character slot or calls `characters()` or `clip()`. It is never read in Normal or without a catalog. It is read with the same settings as the catalog (no credentials, 8 seconds), at most 65,536 bytes, and checked as the Hex Machine's own validator checks it: any fault and none of it is used. Its `catalog.sha256` must be the SHA-256 of the catalog as loaded; if not, the file belongs to another catalog release and is not used (`stale`). Where the browser cannot compute it (`crypto.subtle` needs https or localhost), the file is used and marked `unchecked`.

```js
weirdmode.charactersState   // { state, reason, count, checked }
// state: off | loading | ready | none (no file) | failed | stale; checked: "sha256" | "unchecked" | null
weirdmode.characters()      // [{ id, name, alt, kind: "character"|"prop", states, looks }], a copy
weirdmode.clip("orange", "wave", "santa")  // the clip, falling back to look "plain", else null; with
                                           // url, width and height (a sheet adds cellWidth, cellHeight,
                                           // frames, fps, loop)
weirdmode.catalog(catalogObject, base, charactersObject)  // the object form: characters come only
                                           // as this third argument, checked the same way, "unchecked"
```

A character's `name` and `alt` are plain text and may hold quotes and ampersands: put them on your page with `textContent` or `setAttribute`, never into markup built from strings. The sha256 check shows the characters file and the catalog are from one release, not who served them; on plain http the file is used with `checked: "unchecked"`, so a page that cares reads `charactersState.checked`.

`weirdmode:characters` fires on `document` at each change of state, with `charactersState` as its detail.

### Backgrounds from a catalog

A catalog may have a backgrounds file beside it, `backgrounds-v1.json` (the Hex Machine's `hexmachine-backgrounds` format, version 1). It holds pictures (a PNG drawn as a cover or as a tiled pattern, light and dark, with an optional layer, either drifting a few pixels a second) and recipes (an engine word, colors and a few numbers, drawn by weirdmode). They join the background list and the picker; the holiday ones join the Holiday pack.

- What is read: the file, once, in Weird, from the catalog's own folder, after the catalog is ready. Never in Normal, never without `data-catalog` (a catalog given as an object has no backgrounds file), never when the backgrounds part is off.
- How: no credentials, 8 seconds, at most 65,536 bytes, the same host as the catalog (a redirect elsewhere is refused). Any fault in the file's head and none of it is used; a picture or recipe with a fault (an unknown field, an engine weirdmode does not draw, a bad value) is left out and counted. An id weirdmode already has keeps the built-in background.
- Pictures: each file only when that background is about to show, the page's look (light or dark) first. At most two at a time, at most 1,572,864 bytes each and 8 MiB in all per page view, no credentials, 8 seconds, same host, exactly the bytes the file gives, a PNG with only plain chunks, its SHA-256 and its width and height. A picture that fails any of these is never drawn (`refused`) and the background stays as it was.
- The picture budget is shared: the picker's live thumbnails (see [Live thumbnails](#live-thumbnails)) fetch each picture background they show, so a long picker session can use up the 8 MiB. Once it is used up, no more pictures load on that page view; recipes and the built-in backgrounds are not affected.
- Under reduced motion nothing drifts. Without the file, or with one that fails, weirdmode is as it was.

```js
weirdmode.backgroundsState  // { state, reason, url, recipes, pictures, builtin, skipped, refused }
// state: off | loading | ready | empty | none (no file) | failed; refused: ids of pictures not used
```

`weirdmode:backgrounds` fires on `document` at each change of state and when a picture is fetched or refused.

### One shared timer

Titles, taglines and pictures all change on the same tick, every 12 seconds by default.

```html
<script src="weirdmode.js" data-rotate="8"></script>
```

- `data-rotate="<seconds>"` on the script tag, or `?weirdmode-rotate=<seconds>` in the URL, sets the interval.
- There is one timer, only in Weird, only when something on the page rotates. None in Normal.
- Ticks are skipped while the tab is hidden.
- Under `prefers-reduced-motion: reduce` the timer never starts: each element shows one pick and stays.
- `weirdmode.rotate()` forces a tick; each tick fires `weirdmode:rotate`.

### Ticker

```html
<ul data-weirdmode-ticker aria-label="News">
  <li>New flavors on Tuesday</li>
  <li>Closed for the holiday on Friday</li>
  <li><a href="/news">All the news</a></li>
</ul>
```

In Normal the list stays where it is, untouched. In Weird it moves into a full-width strip fixed flush to the bottom of the window (44 px tall, 34 px under 640 px wide, plus the device's bottom safe area) and scrolls left in a seamless loop. The second copy that makes the loop is `aria-hidden` and cannot be focused. It pauses on hover and while anything in it has keyboard focus. A switch at a bottom position docks inside the strip at its end (the left end for bottom-left) as one bar with one top border; the text scrolls in the width that is left. The strip grows if the switch needs more height, and on a window too narrow to leave about 45% of its width for the text, the switch takes a row of the bar above the text. With a top switch, no ticker, the ticker part off, or in Normal, the switch floats as before. The page gets the same room at its foot, so its last lines can scroll clear (a spacer after the content, or extra bottom padding on `body` when it is a grid or a flex row). Clicking the scrolling text plays a new random skit (see [Skits](#skits)); the strip shows a pointer cursor and the tooltip "Click for a skit". Pause on hover and focus stays as it was. The strip's switch, its buttons and links inside ticker items do not trigger it. The strip is dark on a dark page, and the bottom of the sidebar and pickers stays above it. Under reduced motion it is a still row that scrolls sideways by hand. In Normal the list goes back to its place.

### Skits

Short scenes that play now and then over the page in Weird, on the top edge of the ticker strip (the bottom of the window when there is no ticker): a cat chasing yarn along the floor, a parade of five small characters behind a flag, a saucer beaming a chip up out of the strip, and a small fisher with a float on the strip's edge and a jumping fish. Saucer and fishing need a ticker on the page; with none, only the cat and the parade play. Nothing to add to your page: skits are on by default, and Skits has a plain switch in the sidebar (the part is called `scenes`, because "scenes" already names a Hex Machine kind).

- One skit at a time. The first comes 8 to 15 seconds after Weird starts, then one every 25 to 45 seconds, in random order and never the same twice in a row. Each lasts 8 to 14 seconds.
- Characters stay in the bottom quarter of the window and scale down under 640 px wide. The drawing is inline SVG in one fixed layer above the page and the ticker and below the switch and sidebar. It takes no clicks and no focus, and is hidden from assistive technology.
- Never in Normal, with the part off, under `prefers-reduced-motion`, while the tab is hidden, or while the `data-pause` selector matches. Turning the part off or leaving Weird removes the layer, its style and every timer at once.
- `weirdmode.skits.names` lists the names; `weirdmode.skits.play(name, seconds)` plays one now (the seconds are optional, up to 60) and returns `true` if it started, `false` if it may not (see above, or an unknown name). It replaces any skit already playing. Clicking the ticker text calls the same path with a random name that is neither the one playing nor the last one played (nothing happens with Skits off, in Normal or under reduced motion); for the keyboard the strip has a small "Play a skit" button that is clipped out of sight until it gets focus. `weirdmode.skits.stop()` ends one; `weirdmode.skits.playing` is the name playing or `null`. The document gets `weirdmode:skit` with `detail.name` and `detail.playing`.

#### Skits from a catalog

A catalog (see [Pictures from a catalog](#pictures-from-a-catalog)) may also hold sprite sheets and skits made from them, in two optional arrays, `sheets` and `skits`. Orange the cat's catalog at https://jwildfire.github.io/hexmachine/catalog-v1.json is the one `data-catalog="orange"` reads. When it has skits that pass the checks, they replace the four drawn ones in the random picks; the four still play by name, and are what plays when no catalog skit can.

- The catalog is fetched in Weird when Skits is on, even on a page with no picture slot. A page without `data-catalog` makes no new request, and nothing is fetched in Normal.
- A sheet is one row of equal frames in a PNG. Its `file` must be `skits/` and then one file name of letters, digits, dot, hyphen and underscore, at most 64 characters with its `.png`. It is fetched from the catalog's own folder (never from its `home`), and only when a skit that needs it is about to play. If the picture's size is not the one the catalog gives, or it does not load, that sheet is not tried again on the page and a drawn skit plays instead.
- A skit has up to 6 actors, each with up to 12 steps: `move` (`from` and `to` across the window, 0 to 1), `hold`, `once` (play the sheet's frames once) and `sheet` (change pictures). An actor may `follow` another along its path, `gap` pixels behind, or be `attach`ed to one at an offset from a time in its walk. `height`, `lift`, `z`, `delay`, `x` and `direction` (`ltr`, `rtl` or `random`; `rtl` mirrors the walk and flips the pictures) are honored, and every skit stops at its `maxMs`, and at 60 seconds whatever it says.
- The limits are weirdmode's own (the catalog's `limits` is not read). Since 0.16.2 a catalog may carry up to 64 sheets (it was 48); any beyond that are counted in `sheetsDropped`. A sheet or skit that fails any check is left out and counted in `weirdmode.catalogState` (`sheets`, `sheetsDropped`, `skits`, `skitsDropped`); a skit that names a sheet that was left out goes too.
- A catalog skit plays with the same rules as the drawn ones: one at a time, never in Normal, with Skits off, under reduced motion, while the tab is hidden or while `data-pause` matches. The pictures are drawn pixelated in the same layer, hidden from assistive technology. Everything goes when the skit ends, when Weird or Skits is turned off, on `weirdmode.skits.stop()` and when the ticker goes.
- A catalog skit whose id is a drawn skit's name (for example `parade`) takes its place in `weirdmode.skits.names`, which lists the catalog's skits first, then the drawn ones. The catalog's `cat-yarn` takes the place of the drawn `cat` the same way: `cat` leaves the names, and `weirdmode.skits.play("cat")` plays `cat-yarn` (so `skits.playing` and the `weirdmode:skit` event say `cat-yarn`); if its sheets fail, the drawn cat plays. `weirdmode.skits.play(id)` plays it; the seconds are ignored, since the catalog sets its length. `weirdmode.skits.about(id)` gives its `name` and `alt` as plain text for a button or a label; weirdmode itself never puts them in the page.
- A catalog with neither array behaves as before.

`tools/pull-catalog.mjs` copies the sheets too, checking each path, size and checksum.

### Content for one mode

```html
<p data-weirdmode-only="weird" hidden>You found Weird.</p>
<p data-weirdmode-only="normal">Switch to Weird for a surprise.</p>
```

The element is hidden in the other mode, with the `hidden` attribute and a style rule. Write `hidden` on weird-only elements yourself, so nothing flashes before the script runs. A page loaded in Weird gets the rule at once, so normal-only content never flashes either.

### Seasonal backgrounds

```html
<script src="weirdmode.js" data-seasonal="on"></script>
```

Off by default. When it is on, in a month that has a seasonal set, a seasonal background takes a turn after each one from the main cycle: November has six autumn ones, December five quilts. Six winter ones are listed for picking but are in no month's set. Under reduced motion a seasonal background is one still frame, like the others. Turns are not saved as the chosen background.

- `weirdmode.seasonal`: the seventeen seasonal ids. They are also in `weirdmode.backgrounds`, so `thumbnails()` and `show()` work with them.
- `weirdmode.info(id)`: `{ id, name, kind, seasonal, months }`.
- `weirdmode.season`: the set taking turns now (empty when off or out of season).
- For testing: `?weirdmode-season=<month 1-12>`, `?weirdmode-seasonal=<id>` (start on that one), `?weirdmode-seasonal-interval=<seconds>`, `?weirdmode-seasonal-only=1` (never go back to the main cycle).

## Text-heavy sites

With the `behind` layer, text that sits straight on `body` ends up over a moving picture. Blogs and articles have a lot of it. Two ways to keep it readable:

- Give the text column a reading panel: `data-panel="main"` (or whatever wraps your text). In Weird it gets back the page's own background color, so the background runs around the column, not under the words. Nothing changes in Normal.
- Or use `data-layer="over"`: the page stays as it is and the background is blended over it.

```html
<script src="https://jwildfire.github.io/weirdmode/weirdmode.js" data-panel="main.post, .site-header"></script>
```

The panel's color is read from the page itself (the background of `body`, else `html`) before Weird makes them transparent, and read again when the site changes its theme. Its look comes from variables you can set in your own CSS:

| Variable | Default |
|---|---|
| `--weirdmode-panel-bg` | the page's own background color |
| `--weirdmode-panel-radius` | `14px` |
| `--weirdmode-panel-padding` | not set: the element keeps its own padding, so nothing moves |
| `--weirdmode-panel-shadow` | a soft shadow |

```css
:root { --weirdmode-panel-padding: 1.5rem; --weirdmode-panel-radius: 8px; }
```

The panel rule is one injected `<style id="weirdmode-panel">` with zero specificity (`:where()`), so any rule of your own wins. The one exception is `--weirdmode-panel-padding`: when you set it, it is applied with the weight of `html[data-weirdmode="weird"]`, so it replaces the element's own padding. It exists only in Weird with the `behind` layer and is removed in Normal. `--weirdmode-panel-padding` is read when the panel is set up (entering Weird, a theme change, or `weirdmode.panel()`), so set it in your stylesheet rather than later from script.

## Loading it late

The script is about 210 KB (60 KB gzipped). Put in the `<head>` as shown above, it is ready before the first paint. If you load it with `defer` instead, a reader who chose Weird sees the Normal page for a moment on each visit, until the script arrives. One line in the head, before your stylesheets, closes most of that gap:

```html
<script>try{if(localStorage.getItem("weirdmode.mode")==="weird")document.documentElement.setAttribute("data-weirdmode","weird")}catch(e){}</script>
<script src="weirdmode.js" defer></script>
```

Your own `html[data-weirdmode="weird"]` styles then apply from the first paint; the animated background appears when the script has loaded. Until then weirdmode's own styles (the reading panel, titles) are not there yet, so the page shows its own Weird styles over its usual background for that moment. Do not recolor `html` or `body` in those styles: weirdmode reads their background to pick the reading panel's color and to judge light or dark. Leave the line out if you use `data-remember="off"` or `data-start`. `test/deferred.html` is an example.

## Light and dark pages

weirdmode judges whether the page is dark: the first mostly opaque background under the middle of the screen, then `body`, then `html`; if none is opaque, light body text means dark. That verdict picks the `over` layer's blend, and the look of the floating switch and the ticker (dark pill on a dark page). It follows the page, not the system setting: a light page on a computer set to dark mode keeps a light switch.

It is judged again when the site changes its theme:
- any attribute change on `<html>` or `<body>` (a class, `data-theme`, a `style`), except weirdmode's own `data-weirdmode` attributes;
- a change of the system light/dark setting;
- the end of a color transition on `html` or `body`.

When the verdict changes, weirdmode updates the blend, the switch, the ticker and the panel color, and fires `weirdmode:theme` with `detail.dark`. In Weird with the `behind` layer, `html` and `body` are transparent, so weirdmode reads the page's colors with its own stylesheets switched off for that one moment; nothing is painted in between, so nothing flashes.

`data-theme="dark"` (or `"light"`) on the script tag sets the verdict and stops the judging. `weirdmode.dark` reads it.

### The Light and Dark hexes

The `modes` switch (the default, or `data-weirdmode-switch="modes"` in your page) has a Light hex and a Dark hex beside the Weird one. weirdmode has no light or dark look of its own to give your page, so pressing one asks your page for it:

1. If Weird is on, it goes back to Normal first, exactly as the Weird hex or `set("normal")` would.
2. It fires `weirdmode:scheme` on `document` with `detail.scheme` `"light"` or `"dark"`. The event is cancelable.
3. Unless a listener called `preventDefault()`, it sets `<html data-theme="dark">` (or `"light"`). `data-scheme-attribute="data-color-mode"` on the script tag names another attribute; `data-scheme-attribute="off"` sets none, so only your listener acts.

```js
document.addEventListener("weirdmode:scheme", e => {
  e.preventDefault();                        // set nothing on <html>; do it your way
  myTheme.use(e.detail.scheme);              // "light" or "dark"
  localStorage.setItem("my-scheme", e.detail.scheme);
});
```

Your page keeps the choice: weirdmode stores nothing for it and never sets the attribute when the page loads. Remember it yourself and apply it in `<head>` before the first paint, as this repository's `index.html` does. The pressed hex follows the verdict, judged again after the change, so a page that ignores the request keeps showing its real look. `weirdmode.scheme("dark")` does what the Dark hex does; `weirdmode.scheme()` returns the verdict as `"light"` or `"dark"`.

With `data-theme` on the script tag, the verdict is forced: the hexes still fire the event and set the attribute, but the pressed hex always shows the forced look.

The Light and Dark pair only helps a page that answers the request. `data-schemes` on the script tag decides:

- `auto` (the default): both hexes when a style sheet in the page has a selector containing `[` and the scheme attribute (for example `html[data-theme="dark"] body`, also inside `@media`, `@supports` and imported sheets), or when `data-scheme-attribute="off"` (your page handles the event itself). Otherwise one. Style sheets from another site that the browser will not let a page read are skipped. It is judged when the switch is first drawn and again on `weirdmode.refresh()`.
- `both`: Light and Dark always.
- `one`: one hex for the page's own look, then Weird.

The one hex is white and named "Light mode" on a light page, near-black and named "Dark mode" on a dark one, with the `part` name `light` or `dark` to match, and it follows the verdict as it changes. It is pressed in Normal. In Weird, pressing it goes back to Normal; it fires no `weirdmode:scheme` event and sets no attribute. `weirdmode.schemes` reads the result (`"both"` or `"one"`); `weirdmode.scheme("dark")` still sends the request in either form.

To get the one-button toggle of earlier versions back, put `data-switch-style="toggle"` on the script tag.

### The sticker sheet on your own colors

`weirdmode-sticker.css` is an optional companion stylesheet: cream cards, thick outlines and hard shadows in Weird. Its colors are `--wm-*` variables set on `html[data-weirdmode="weird"]`. To have it use your site's colors, and follow your light and dark themes, point them at your own variables in a stylesheet loaded after it:

```css
html[data-weirdmode="weird"] {
  --wm-ink: var(--ink);           /* text and outlines */
  --wm-paper: var(--page-bg);     /* cards and fields */
  --wm-highlight: var(--accent);  /* buttons, table heads, marks */
  --wm-wash: var(--accent-soft);  /* pale accent for highlighted blocks */
  --wm-link: var(--link);         /* links inside cards */
  --wm-pop: var(--accent);        /* badges */
}
```

Because the values are `var()` references, they switch with your theme: when `<html data-theme="dark">` changes `--ink` and `--page-bg`, the cards follow. If your stylesheet loads before the sticker sheet, use a more specific selector, such as `html[data-weirdmode="weird"][data-theme]`.

## Storage

`localStorage` keys `weirdmode.mode`, `weirdmode.bg`, `weirdmode.hold`, `weirdmode.parts` (the parts turned off) `weirdmode.pins` (the picks from the pickers) and `weirdmode.pack` (the Themes choice, written only once a visitor makes one) only (catalog parts and pins are saved there too, as `catalog:<type>`; the catalog itself is never stored), all wrapped so private browsing cannot break the page. With `data-remember="off"` none of them is written. Loading the file twice is safe: the second copy does nothing.

## Comfort and performance

- No flashing: colors change smoothly, and no pixel swings between bright and dark faster than about twice a second.
- `prefers-reduced-motion: reduce` shows a still picture instead of animation.
- Pauses while the tab is hidden; renders at reduced resolution; phones are capped at 30 fps.
- Without WebGL, only the canvas 2D backgrounds are used. If a shader background is asked for by name (`?weirdmode-bg=` or `weirdmode.show()`), one `console.info` line says what was asked for and what is shown instead; nothing else is ever written to the console.
- Crossfades to the next background every 30 to 45 seconds, unless held.

## Limits

- It runs only on pages whose owner adds the script line. Sites with a strict Content Security Policy must allow the script's address.
- Reduced motion gives a still picture, by design, for the page background and the thumbnails.
- Thumbnails are small and low frame rate on purpose; they are a picker, not a second background.
- `over` tints images and videos too, and on pages with both very light and very dark areas the blend is chosen for the middle of the screen.
- A panel selector that the browser cannot read is ignored: `data-panel` then does nothing, and `weirdmode.panel()` keeps the one it had.

## Checks

Serve this folder and run the browser checks (needs Playwright with Chromium):

```sh
python3 -m http.server 4897 --bind 127.0.0.1
node tools/check.mjs http://127.0.0.1:4897/
```

`tools/check-catalog.mjs` checks pictures from a catalog against `test/catalog.html`, using the copy of the fixture catalog in `test/catalog/` (made with `tools/pull-catalog.mjs`); `tools/check-sticker.mjs` checks the sticker sheet; `tools/check-toggle.mjs` checks the home page's big switch and theme button (against the two-part `segments` arrangement, which `check.mjs` and these older checks request with `data-switch-style="segments"`); `tools/check-modes.mjs` checks the Light, Dark, Weird switch (the default), the `weirdmode:scheme` request, `data-schemes` and the one page hex, the refused attribute names, the `bare` token and the home page's stepper and remembered look; `tools/check-switch-style.mjs` checks the toggle (asked for by name), its faces and labels, the hex placement, `refresh()`, `data-switch="controls"`, click-off, title-skip, skip, the ticker click, the home page's pager, the corner offset, the ready hook and the sidebar offset; `tools/check-skits.mjs` checks skits from a catalog with tiny sheets and a catalog it makes itself, served by request interception (no files needed); `tools/check-packs.mjs` checks packs and the Themes control, with the holiday fixture `test/catalog/catalog-holiday.json` (code-drawn placeholders, made with `tools/make-holiday-fixture.mjs`); `tools/check-characters.mjs` checks the characters file and character slots against `test/characters.html`, with copies of the Hex Machine's contract fixtures in `test/characters/` and a set of hostile files (set `WEIRDMODE_CONTRACT` to the contract folder to have its `validate-characters.py` judge each one too); `tools/check-backgrounds.mjs` checks the backgrounds file against `test/backgrounds.html`, with the fixture in `test/backgrounds/` (made with `tools/make-backgrounds-fixture.mjs`) and a set of refused files (set `WEIRDMODE_REAL_BACKGROUNDS` to a Hex Machine folder to load its real files too). All take the same address.

The home page (`index.html`) uses `data-catalog="orange"`. In the checks, requests to the Hex Machine's address are answered from the same fixture in `test/catalog/`, so no check reaches the network. `tools/check-catalog.mjs` checks the home page's slots, switches, pickers and offline behavior (checks w1 to w7). One separate run reads the real public catalog. It needs the network, and it is not part of the offline checks:

```sh
node tools/check-catalog.mjs --live http://127.0.0.1:4897/
```

Set `WEIRDMODE_CHANNEL=chrome` to run any of the checks in the installed Chrome instead of Playwright's Chromium.

If Playwright is installed somewhere else, set `WEIRDMODE_PLAYWRIGHT` to that `node_modules` folder. Screenshots go to `shots/`. `test/plain-site.html` is an ordinary page with no weirdmode on it; the checks add the script to it with `data-layer="over"`. `test/features.html` uses every page-feature attribute. `test/blog-like.html` is a text-heavy page with its own light and dark themes and a reading panel. The checks never contact Google Fonts: they answer those requests themselves with an empty stylesheet and only check whether a request was made.

## Moving GameOn to weirdmode

What GameOn's pages would change, old name to new:

| GameOn today | weirdmode |
|---|---|
| `assets/mode.js` and `assets/backgrounds.js` (two tags) | one `weirdmode.js` tag in `<head>`, with `data-switch="off" data-pause="#player:not([hidden])"` (GameOn keeps its own switch) |
| `window.gameonMode.get()` / `.set()` | `window.weirdmode.get()` / `.set()` |
| `gameonMode.shuffle()` in Weird | `weirdmode.shuffle()` (the Normal-mode wall shuffle stays in GameOn's own code) |
| event `gameon:mode` | event `weirdmode:change` |
| `<html data-mode="normal\|weird">`, CSS `html[data-mode="weird"]` | `<html data-weirdmode="...">`, CSS `html[data-weirdmode="weird"]` |
| `[data-mode-set]` buttons | `[data-weirdmode-set]` |
| `[data-shuffle]` button | `[data-weirdmode-shuffle]` |
| `?mode=weird` | `?weirdmode=weird` |
| `?bg=<id>` | `?weirdmode-bg=<id>` |
| `?bgInterval=<seconds>` | `?weirdmode-interval=<seconds>` or `data-interval` |
| localStorage `gameon.arcade.mode` | `weirdmode.mode` (a one-time copy keeps players' choice) |
| `window.GameOnBackgrounds` (`list`, `picks`, `runner`, `preview`) | `weirdmode.backgrounds`, `.picks`, `.names`, `.current()`, `.thumbnails([{canvas, id}])` (live tiles) or `.preview(canvas, id)` (one still frame) |
| `.gob-canvas`, `.gob-ctl` corner control (name, next, shuffle) | `#weirdmode-canvas`; next and shuffle via `data-weirdmode-next` / `data-weirdmode-shuffle` buttons, or the floating switch's Next button |
| `<html data-bg>`, `data-bg-state` | `weirdmode.current()`, `weirdmode.state`, event `weirdmode:background` |

GameOn's wordmark and taglines could use `data-weirdmode-title` and `data-weirdmode-taglines`; its Normal-mode walls and CSS variables stay in GameOn.

## License

No license has been chosen yet.
