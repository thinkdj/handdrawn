# Handdrawn

A design system made with one pencil, navy at one end and red at the other. It's plain CSS over the HTML you already write, so a button is a `<button>`.

There's no build step and nothing to install: two stylesheets and a small script.

![The top of the Handdrawn page: the name shaded in pencil, a pencil that is navy at one end and red at the other, a line of text scribbled over in red, and five boxes shaded from empty to filled in](assets/screenshot.png)

## See it

Open `index.html` in a browser. It shows every piece, with the HTML for each one underneath.

## Use it

Copy `handdrawn.art.css`, `handdrawn.css` and `handdrawn.js` into your project, then:

```html
<head>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=EB+Garamond:wght@400;500;600;800&family=Nunito+Sans:wght@400;600&family=Patrick+Hand&display=swap" />
  <link rel="stylesheet" href="handdrawn.art.css" />
  <link rel="stylesheet" href="handdrawn.css" />
  <script src="handdrawn.js" defer></script>
</head>
<body class="hd">
  <button class="hd-btn" data-kind="filled" type="button">Save</button>
  <button class="hd-btn" type="button">Cancel</button>
</body>
```

- **Night side:** put `data-hd-paper="night"` on `<html>`, or on one card to turn over only that.
- **Your own ink:** set `--hd-ink` on anything, and every line inside it follows.
- **HTML that arrives later:** call `Handdrawn.start(element)` with whatever it went into.

Everything the script does is listed at the top of `handdrawn.js`.

## Three rules

Navy does nearly all the drawing, so colour can't tell you what's on or what can be pressed. These do:

1. **Pressure says how much.** The harder the pencil is pressed, the more something is on, chosen or finished.
2. **Shape says what it's for.** Loops are pressed, trays are written in, and boxes hold things.
3. **Marks say where things stand.** Circled is where you are, struck out is finished, and red is what matters most.

## What's in here

| File | What it is |
| --- | --- |
| `handdrawn.css` | Everything you see, apart from the drawings |
| `handdrawn.art.css` | The drawings. Made by `draw.mjs`, so change that instead |
| `handdrawn.js` | Anything that opens, picks, checks or charts |
| `draw.mjs`, `icons.mjs` | The pencil, and the 64 icons it draws |
| `index.html` | The page that shows it all |
| `assets/` | The screenshot above |
| `assets.sample/` | Pictures for that page. You don't need them |

## Change a drawing

Each line is a small simulation of graphite catching on paper grain. Edit a drawing in `draw.mjs` or an icon in `icons.mjs`, then run:

```
node draw.mjs
```

The same seed always draws the same line, so only what you changed will change.

## Good to know

- It needs an up to date browser. It uses `:has()`, container queries, `@scope`, `@property` and popovers.
- It's an experiment, so names may still change.

## Licence

MIT, see `LICENSE`. The pictures in `assets.sample/` come from thinkdj's own projects. They're only there as samples and aren't covered by it.
