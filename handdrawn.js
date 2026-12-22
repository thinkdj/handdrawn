/* Handdrawn's script: the few things HTML and CSS can't do alone. Nothing to call to start it, it reads the page:
 *   data-hd-tabs            tabs, with arrow keys
 *   data-hd-open="id"       open a <dialog>. data-hd-close closes the one it's in
 *   popovertarget="id"      a menu (.hd-menu) or a popover (.hd-pop) lands under the button that opened it. Arrow keys walk a menu
 *   data-hd-peek="id"       on a link: point at it, or Tab to it, and that .hd-pop shows. Give the .hd-pop popover="manual"
 *   data-hd-burger          the button in a .hd-top that opens its nav at the side, when there's no room for it
 *   data-hd-reveal          a button beside a password that shows it
 *   data-hd-draw            the mark is drawn when it scrolls into view
 *   data-hd-turn            a button that turns the sheet over, day and night. Fires "hd:turn" on the document
 *   data-hd-copy="id"       copies that element's text
 *   data-hd-toast="words"   a button that shows them
 *   selected text           is scribbled in with the red end, on a canvas behind the words
 * And two functions: Handdrawn.toast("Saved", { action: "Undo", onAction }), and Handdrawn.start(element) for HTML that arrives later */
(function (global) {
  "use strict";
  var doc = document, root = doc.documentElement;
  root.classList.add("hd-js");
  function all(sel, from) { return Array.prototype.slice.call((from || doc).querySelectorAll(sel)); }
  function make(tag, attrs, kids) {
    var el = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (k) { el.append(k); });
    return el;
  }
  function icon(name) { return make("i", { class: "hd-icon", "data-icon": name, "aria-hidden": "true" }); }
  var uid = 0, lang = root.lang || undefined;
  function tell(el, type) { el.dispatchEvent(new Event(type, { bubbles: true })); }
  // each thing is set up once, however often start() is called
  function once(sel, from, fn) {
    var seen = fn.seen || (fn.seen = new WeakSet());
    all(sel, from).forEach(function (el) { if (!seen.has(el)) { seen.add(el); fn(el); } });
  }
  // arrow keys inside a group: the next one along, round the ends
  function walk(e, items, back, on) {
    var i = items.indexOf(doc.activeElement), n = items.length, to = e.key === on ? i + 1 : e.key === back ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
    if (to === null || !n) return null;
    e.preventDefault();
    var next = items[(to + n) % n];
    next.focus();
    return next;
  }

  // ---------- tabs ----------
  function tabs(box) {
    var list = all('[role="tab"]', box);
    function show(tab) {
      list.forEach(function (t) {
        var on = t === tab, panel = doc.getElementById(t.getAttribute("aria-controls"));
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        if (panel) panel.hidden = !on;
      });
    }
    box.addEventListener("click", function (e) { var t = e.target.closest('[role="tab"]'); if (t) show(t); });
    box.addEventListener("keydown", function (e) {
      if (!e.target.closest('[role="tab"]')) return;
      var next = walk(e, list, "ArrowLeft", "ArrowRight");
      if (next) show(next);
    });
    show(list.filter(function (t) { return t.getAttribute("aria-selected") === "true"; })[0] || list[0]);
  }

  // ---------- menus and popovers: under their button, or above it when there's no room ----------
  function place(el, by) {
    var b = by.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, gap = 14, edge = 20, over = b.top - gap - h, under = b.bottom + gap;
    var fits = under + h < innerHeight - edge, top = fits || over < edge ? under : over;
    if (!fits && over < edge && b.bottom > 0 && b.top < innerHeight) top = Math.max(edge, innerHeight - edge - h); // no room either way: over the button, but all of it on screen
    el.style.left = Math.max(edge, Math.min(b.left, innerWidth - w - edge)) + "px";
    el.style.top = top + "px";
  }
  // while it's open it stays with what opened it. then(open) runs each time it opens or closes
  function stick(el, by, then) {
    function follow() { place(el, by); }
    el.addEventListener("toggle", function (e) {
      var open = e.newState === "open";
      (open ? addEventListener : removeEventListener)("scroll", follow, true);
      (open ? addEventListener : removeEventListener)("resize", follow);
      if (open) follow();
      if (then) then(open);
    });
    return follow;
  }
  function buttonFor(el) { return doc.querySelector('[popovertarget="' + el.id + '"]'); }
  function menu(el) {
    var button = buttonFor(el);
    if (!button) return;
    function items() { return all('.hd-menu-item:not(:disabled)', el); }
    button.setAttribute("aria-haspopup", "menu");
    stick(el, button, function (open) {
      button.setAttribute("aria-expanded", String(open));
      if (open && items()[0]) items()[0].focus({ preventScroll: true });
    });
    el.addEventListener("keydown", function (e) { walk(e, items(), "ArrowUp", "ArrowDown"); });
    el.addEventListener("click", function (e) { if (e.target.closest(".hd-menu-item")) el.hidePopover(); });
  }
  function pop(el) {
    var button = buttonFor(el);
    if (!button) return;
    if (el.getAttribute("role") === "dialog") button.setAttribute("aria-haspopup", "dialog");
    stick(el, button, function (open) { button.setAttribute("aria-expanded", String(open)); });
  }
  // a look at where a link goes. You can move onto it, and Esc puts it away
  function peek(link) {
    var el = doc.getElementById(link.dataset.hdPeek), timer;
    if (!el || !el.showPopover) return;
    var follow = stick(el, link);
    function set(open, wait) {
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (open === el.matches(":popover-open") || !el.isConnected) return;
        if (open) { el.showPopover(); follow(); } else el.hidePopover();
      }, wait);
    }
    link.setAttribute("aria-describedby", el.id);
    [link, el].forEach(function (x) {
      x.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") set(true, x === el ? 0 : 220); });
      x.addEventListener("pointerleave", function () { set(false, 180); });
    });
    link.addEventListener("focus", function () { if (link.matches(":focus-visible")) set(true, 0); });
    link.addEventListener("blur", function () { set(false, 0); });
    link.addEventListener("click", function () { set(false, 0); });
    doc.addEventListener("keydown", function (e) { if (e.key === "Escape" && el.matches(":popover-open")) set(false, 0); });
  }

  // ---------- the top of a page: no room for the nav, so its links open at the side ----------
  function burger(button) {
    var bar = button.closest(".hd-top"), nav = bar && bar.querySelector("nav"), sheet;
    if (!nav) return;
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", function () {
      if (!sheet) {
        sheet = make("dialog", { class: "hd-dialog", "data-side": "right", "aria-label": button.getAttribute("aria-label") || "Menu" }, [
          make("button", { class: "hd-ring", type: "button", "data-hd-close": "", "aria-label": "Close" }, [icon("cross")]),
          make("nav", { class: "hd-dialog-body", "aria-label": nav.getAttribute("aria-label") || "Pages" })]);
        // a link to somewhere on this page has to show it
        sheet.addEventListener("click", function (e) { if (e.target.closest("a[href]")) sheet.close(); });
        doc.body.append(sheet);
      }
      // copied when it opens, so it always says what the nav says now
      sheet.lastChild.replaceChildren(make("ul", { class: "hd-nav hd-ways", "data-down": "" }, all("a[href]", nav).map(function (a) {
        var copy = a.cloneNode(true);
        ["class", "id", "role", "tabindex"].forEach(function (k) { copy.removeAttribute(k); });
        return make("li", {}, [copy]);
      })));
      sheet.showModal();
    });
    if (global.ResizeObserver) new ResizeObserver(function () { if (sheet && sheet.open && getComputedStyle(button).display === "none") sheet.close(); }).observe(bar);
  }

  // ---------- toasts ----------
  var shelf;
  function toast(words, o) {
    o = o || {};
    if (!shelf) {
      shelf = make("div", { class: "hd-toasts", role: "status", popover: "manual" });
      doc.body.append(shelf);
    }
    // last one in has to be on top of any open dialog, so the shelf re-enters the top layer
    if (shelf.showPopover) { if (shelf.matches(":popover-open")) shelf.hidePopover(); shelf.showPopover(); }
    var close = make("button", { class: "hd-ring", "data-kind": "plain", "data-size": "small", type: "button", "aria-label": "Dismiss" }, [icon("cross")]);
    var el = make("div", { class: "hd-toast" }, [icon(o.icon || "check"), make("span", {}, [words])]), timer;
    function gone() {
      clearTimeout(timer);
      el.remove();
      if (!shelf.children.length && shelf.hidePopover && shelf.matches(":popover-open")) shelf.hidePopover();
    }
    if (o.action) {
      var act = make("button", { class: "hd-btn", "data-size": "small", type: "button" }, [o.action]);
      act.addEventListener("click", function () { gone(); if (o.onAction) o.onAction(); });
      el.append(act);
    }
    close.addEventListener("click", gone);
    el.append(close);
    shelf.append(el);
    function wait() { timer = setTimeout(gone, o.action ? 8000 : 4500); }
    el.addEventListener("pointerenter", function () { clearTimeout(timer); });
    el.addEventListener("pointerleave", wait);
    el.addEventListener("focusin", function () { clearTimeout(timer); });
    el.addEventListener("focusout", wait);
    wait();
    return gone;
  }

  // ---------- small ones, all by delegation ----------
  function slide(input) { var span = (input.max || 100) - (input.min || 0); input.parentNode.style.setProperty("--v", span ? (input.value - (input.min || 0)) / span : 0); }
  // `from` is the button it was turned with: the other side spills out from there
  function turn(to, from) {
    function flip() {
      root.dataset.hdPaper = to;
      all("[data-hd-turn]").forEach(function (b) { b.setAttribute("aria-pressed", String(to === "night")); });
      try { localStorage.setItem("handdrawn.paper", to); } catch (e) {}
      doc.dispatchEvent(new CustomEvent("hd:turn", { detail: { paper: to } }));
    }
    if (!from || !doc.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return flip();
    var r = from.getBoundingClientRect();
    root.style.setProperty("--hd-x", r.left + r.width / 2 + "px");
    root.style.setProperty("--hd-y", r.top + r.height / 2 + "px");
    doc.startViewTransition(flip);
  }
  function reveal(button, show) {
    var input = button.parentNode.querySelector("input"), eye = button.querySelector(".hd-icon");
    input.type = show ? "text" : "password";
    button.setAttribute("aria-pressed", String(show));
    if (eye) eye.dataset.icon = show ? "eye-off" : "eye";
  }
  // hidden again as it's sent, so the browser knows it's a password and offers to keep it
  doc.addEventListener("submit", function (e) { all('[data-hd-reveal][aria-pressed="true"]', e.target).forEach(function (b) { reveal(b, false); }); }, true);
  doc.addEventListener("input", function (e) { if (e.target.matches(".hd-slider > input")) slide(e.target); });
  doc.addEventListener("click", function (e) {
    var t = e.target.closest("[data-hd-open], [data-hd-close], [data-hd-turn], [data-hd-copy], [data-hd-toast], [data-hd-step], [data-hd-reveal]"), el;
    if (e.target.matches("dialog.hd-dialog")) { // the backdrop belongs to the dialog, so a click outside its box closes it
      var r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
    }
    if (!t) return;
    if (t.dataset.hdOpen) { el = doc.getElementById(t.dataset.hdOpen); if (el) el.showModal(); }
    if (t.hasAttribute("data-hd-close")) { el = t.closest("dialog"); if (el) el.close(t.value); }
    if (t.hasAttribute("data-hd-turn")) turn(root.dataset.hdPaper === "night" ? "day" : "night", t);
    if (t.dataset.hdToast) toast(t.dataset.hdToast);
    if (t.hasAttribute("data-hd-reveal")) reveal(t, t.getAttribute("aria-pressed") !== "true");
    if (t.dataset.hdStep) {
      el = t.parentNode.querySelector("input");
      el[t.dataset.hdStep === "up" ? "stepUp" : "stepDown"]();
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (t.dataset.hdCopy) {
      el = doc.getElementById(t.dataset.hdCopy);
      navigator.clipboard.writeText(el.textContent.trim()).then(function () { toast("Copied"); }, function () { toast("Couldn't copy. Select it and press Ctrl+C", { icon: "warning" }); });
    }
  });
  // a tooltip can be put away with Esc without moving
  doc.addEventListener("keydown", function (e) { if (e.key === "Escape") all(".hd-tip").forEach(function (t) { t.classList.add("is-off"); }); });
  ["pointerover", "focusin"].forEach(function (type) { doc.addEventListener(type, function (e) { var t = e.target.closest && e.target.closest(".hd-tip"); if (t && !t.contains(e.relatedTarget)) t.classList.remove("is-off"); }); });

  // ---------- selected text ----------
  // CSS can only put a flat block behind selected words. This shades them instead, a stroke at a time as you drag. Every piece of
  // paper the selection touches (the page, a card, a dialog) gets a canvas of its own, over the paper and under the words
  function shade() {
    var GAP = 4.4, EDGE = 14, pads = new Map(), queued = false, looping = false, quiet = false, dragging = false, changed = 0, lastScroll = 0, grain;
    var calm = matchMedia("(prefers-reduced-motion: reduce)");
    root.classList.add("hd-shades");

    function noise(n) { var x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); }
    function solid(colour) { return colour !== "transparent" && (/^rgba|\//.test(colour) ? parseFloat(colour.split(/[,/]/).pop()) > 0.5 : true); }

    // the paper an element is on, and anything that scrolls or crops between the two
    function paperOf(el, known) {
      if (known.has(el)) return known.get(el);
      var crops = [], found = null;
      for (var at = el; at && at !== root; at = at.parentElement) {
        var css = getComputedStyle(at);
        if (css.userSelect === "none" || css.webkitUserSelect === "none" || (at === el && css.visibility === "hidden")) break;
        if (at === doc.body) { found = { host: at, crops: crops }; break; }
        if (/auto|scroll|hidden/.test(css.overflowX + css.overflowY)) crops.push(at.getBoundingClientRect());
        if (solid(css.backgroundColor)) { found = css.display === "inline" ? null : { host: at, crops: crops }; break; }
      }
      known.set(el, found);
      return found;
    }

    // from the window to the paper. A card can lie at an angle, so its lines are turned back straight
    function flatten(host) {
      if (host === doc.body) return function (r) { return { l: r.left + scrollX, r: r.right + scrollX, t: r.top + scrollY, b: r.bottom + scrollY }; };
      var box = host.getBoundingClientRect(), a = (parseFloat(getComputedStyle(host).rotate) || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = c * c - s * s;
      return function (r) {
        var dx = (r.left + r.right - box.left - box.right) / 2, dy = (r.top + r.bottom - box.top - box.bottom) / 2, W = r.right - r.left, H = r.bottom - r.top, S = Math.abs(s);
        var x = dx * c + dy * s + host.offsetWidth / 2, y = dy * c - dx * s + host.offsetHeight / 2, w = (W * c - H * S) / k, h = (H * c - W * S) / k;
        return { l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 };
      };
    }

    // every selected line, on the paper it's on
    function selected() {
      var sel = getSelection(), out = [];
      if (!sel || !sel.rangeCount || sel.isCollapsed) return out;
      var range = sel.getRangeAt(0), top = range.commonAncestorContainer, known = new Map(), maps = new Map(), nodes = [], node;
      if (top.nodeType === 3) nodes.push(top);
      else for (var walker = doc.createTreeWalker(top, 4); (node = walker.nextNode());) if (range.intersectsNode(node)) nodes.push(node);
      nodes.forEach(function (n) {
        if (!/\S/.test(n.data)) return;
        var paper = paperOf(n.parentElement, known), part = doc.createRange();
        if (!paper) return;
        part.selectNodeContents(n);
        if (n === range.startContainer) part.setStart(n, range.startOffset);
        if (n === range.endContainer) part.setEnd(n, range.endOffset);
        if (!maps.has(paper.host)) maps.set(paper.host, flatten(paper.host));
        [].forEach.call(part.getClientRects(), function (q) {
          var r = { left: q.left, right: q.right, top: q.top, bottom: q.bottom };
          paper.crops.forEach(function (c) { r.left = Math.max(r.left, c.left); r.right = Math.min(r.right, c.right); r.top = Math.max(r.top, c.top); r.bottom = Math.min(r.bottom, c.bottom); });
          if (r.right - r.left < 1 || r.bottom - r.top < 4 || r.bottom < -innerHeight || r.top > 2 * innerHeight) return;
          var p = maps.get(paper.host)(r), h = p.b - p.t, line;
          p.host = paper.host;
          p.t += h * 0.12; // the box round a line of text is taller than its letters
          p.b -= h * 0.08;
          // words next to each other on a line are one stretch of shading
          line = out.slice(-6).filter(function (o) { return o.host === p.host && Math.abs(o.t + o.b - p.t - p.b) < h * 0.8 && p.l < o.r + EDGE && p.r > o.l - EDGE; })[0];
          if (!line) return out.push(p);
          line.l = Math.min(line.l, p.l); line.r = Math.max(line.r, p.r); line.t = Math.min(line.t, p.t); line.b = Math.max(line.b, p.b);
        });
      });
      return out;
    }

    // which strokes each line has now, and when each new one starts. Lines that aren't selected any more are rubbed out
    function update() {
      queued = false;
      var now = performance.now(), still = quiet || calm.matches, fresh = 0;
      quiet = false;
      pads.forEach(function (pad) { pad.lines.forEach(function (l) { l.kept = false; }); });
      selected().forEach(function (p) {
        var pad = pads.get(p.host);
        if (!pad) {
          pad = { canvas: make("canvas", { class: "hd-shade-pad", "aria-hidden": "true" }), lines: [] };
          p.host.classList.add("hd-shade-under"); // the page as well: it has paper of its own, which would cover the canvas
          if (p.host !== doc.body && getComputedStyle(p.host).position === "static") p.host.style.position = "relative";
          p.host.append(pad.canvas);
          pads.set(p.host, pad);
        }
        var mid = (p.t + p.b) / 2, line = pad.lines.filter(function (l) { return !l.gone && !l.kept && Math.abs(l.mid - mid) < 7 && p.l < l.r + 24 && p.r > l.l - 24; })[0];
        var isNew = !line, from = Math.ceil((p.l - 3) / GAP), to = Math.floor((p.r + 3) / GAP), i, add = [];
        if (isNew) pad.lines.push((line = { mid: mid, strokes: new Map() }));
        line.kept = true;
        line.l = p.l; line.r = p.r; line.t = p.t; line.b = p.b;
        line.strokes.forEach(function (_, k) { if (k < from || k > to) line.strokes.delete(k); });
        for (i = from; i <= to; i++) if (!line.strokes.has(i)) add.push(i);
        if (line.strokes.size && add[0] < line.strokes.keys().next().value) add.reverse(); // growing to the left
        var wait = isNew ? Math.min(fresh++ * 26, 220) : 0, step = Math.min(6, 150 / (add.length || 1));
        add.forEach(function (k, n) { line.strokes.set(k, still ? -1e4 : now + wait + n * step); });
      });
      pads.forEach(function (pad) { pad.lines.forEach(function (l) { if (!l.kept && !l.gone) l.gone = still ? -1e4 : now; }); });
      if (!looping) { looping = true; paint(now); }
    }

    function paint(now) {
      var busy = false, redraw = dragging && now - changed < 220 && !calm.matches ? 1 + Math.floor(now / 110) % 3 : 0; // the lines shimmer while you're dragging
      now = Math.max(now, performance.now());
      pads.forEach(function (pad, host) {
        pad.lines = pad.lines.filter(function (l) { return !l.gone || now - l.gone < 120; });
        if (!pad.lines.length) {
          pad.canvas.remove();
          host.classList.remove("hd-shade-under");
          return pads.delete(host);
        }
        var x = Infinity, y = Infinity, x2 = -Infinity, y2 = -Infinity, scale = Math.min(global.devicePixelRatio || 1, 2), css = getComputedStyle(host), red = css.getPropertyValue("--hd-red").trim();
        pad.lines.forEach(function (l) { x = Math.min(x, l.l); y = Math.min(y, l.t); x2 = Math.max(x2, l.r); y2 = Math.max(y2, l.b); });
        x = Math.floor(x - EDGE); y = Math.floor(y - EDGE);
        var w = Math.ceil((x2 + EDGE - x) / 40) * 40, h = Math.ceil((y2 + EDGE - y) / 40) * 40, c = pad.canvas, W, H;
        if (host === doc.body) w = Math.min(w, root.clientWidth - x); // or it could make a narrow page scroll sideways
        W = Math.round(w * scale); H = Math.round(h * scale);
        if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
        c.style.cssText = "left:" + x + "px;top:" + y + "px;width:" + w + "px;height:" + h + "px";
        var ctx = c.getContext("2d");
        ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
        ctx.clearRect(x, y, w, h);
        ctx.strokeStyle = ctx.fillStyle = red;
        ctx.lineCap = "round";
        pad.lines.forEach(function (l) {
          var tall = l.b - l.t, lean = tall * 0.3, fade = l.gone ? 1 - (now - l.gone) / 120 : 1, seed = Math.round(l.mid) * 7 + redraw * 997;
          if (l.gone) busy = true;
          ctx.globalAlpha = 0.96 * fade;
          l.strokes.forEach(function (born, k) {
            var p = Math.min(1, (now - born) / 85);
            if (p < 1) busy = true;
            if (p <= 0) return;
            var a = noise(seed + k), b = noise(seed + k + 0.37), far = k % 6 === 0 ? 3 : 0, at = k * GAP;
            var x0 = at - lean / 2 + (a - 0.5) * 3, y0 = l.b + 1 + b * 3.5 + far, x1 = at + lean / 2 + (b - 0.5) * 3, y1 = l.t - 1 - a * 3.5 - far, t;
            if (k % 2) { t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; } // up, then down
            ctx.lineWidth = GAP * (0.66 + a * 0.42);
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.quadraticCurveTo((x0 + x1) / 2 + (a - 0.5) * 2, (y0 + y1) / 2, x0 + (x1 - x0) * p, y0 + (y1 - y0) * p);
            ctx.stroke();
          });
        });
        ctx.globalAlpha = 1;
        // the paper shows through the pencil...
        if (grain) {
          ctx.globalCompositeOperation = "destination-in";
          ctx.fillStyle = grain;
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = red;
        }
        // ...and a light first pass goes under it at once, so the words can always be read
        ctx.globalCompositeOperation = "destination-over";
        pad.lines.forEach(function (l) {
          var seed = Math.round(l.mid), n = Math.max(1, Math.round((l.r - l.l) / 34)), i;
          ctx.globalAlpha = l.gone ? 0.7 * (1 - (now - l.gone) / 120) : 0.7;
          ctx.beginPath();
          for (i = 0; i <= n; i++) ctx.lineTo(l.l - 3 + ((l.r - l.l + 6) * i) / n, l.t - noise(seed + i) * 2.4);
          for (i = n; i >= 0; i--) ctx.lineTo(l.l - 5 + ((l.r - l.l + 6) * i) / n, l.b + noise(seed + i + 0.5) * 2.4);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      });
      looping = busy || (dragging && pads.size > 0);
      if (looping) requestAnimationFrame(paint);
    }

    function soon() { if (!queued) { queued = true; requestAnimationFrame(update); } }
    function moved() { if (pads.size) { quiet = true; soon(); } }
    doc.addEventListener("selectionchange", function () { changed = performance.now(); soon(); });
    doc.addEventListener("pointerdown", function () { dragging = true; }, true);
    ["pointerup", "pointercancel", "dragend"].forEach(function (e) { global.addEventListener(e, function () { dragging = false; }, true); });
    global.addEventListener("resize", moved);
    doc.addEventListener("scroll", function (e) {
      // the page's own lines scroll with it, so only look again now and then. A scrolling box moves its words under the paper
      if (e.target !== doc || Math.abs(scrollY - lastScroll) > innerHeight / 3) { lastScroll = scrollY; moved(); }
    }, true);
    doc.addEventListener("hd:turn", moved);

    var tile = /url\(["']?([^"')]+)/.exec(getComputedStyle(root).getPropertyValue("--hd-grain")), img = new Image();
    if (!tile) return;
    img.onload = function () {
      grain = doc.createElement("canvas").getContext("2d").createPattern(img, "repeat");
      if (grain && grain.setTransform) grain.setTransform(new DOMMatrix([128 / img.width, 0, 0, 128 / img.height, 0, 0]));
    };
    img.src = tile[1];
  }
  if (global.CanvasRenderingContext2D && !matchMedia("(forced-colors: active)").matches) shade();

  // the width of the page's scrollbar, for when a dialog takes it away
  if (global.ResizeObserver) new ResizeObserver(function () {
    if (!doc.querySelector("dialog.hd-dialog[open]")) root.style.setProperty("--hd-bar", Math.max(0, innerWidth - root.clientWidth) + "px");
  }).observe(root);

  function start(from) {
    once("[data-hd-tabs]", from, tabs);
    once(".hd-menu[popover][id]", from, menu);
    once(".hd-pop[popover][id]:not([data-hd-date] > *)", from, pop);
    once("[data-hd-peek]", from, peek);
    once("[data-hd-burger]", from, burger);
    all(".hd-slider > input", from).forEach(slide);
    all(".hd-check[data-mixed]", from).forEach(function (c) { c.indeterminate = true; });
    all("[data-hd-turn]", from).forEach(function (b) { b.setAttribute("aria-pressed", String(root.dataset.hdPaper === "night")); });
    var marks = all("[data-hd-draw]", from);
    if (!("IntersectionObserver" in global)) return marks.forEach(function (m) { m.classList.add("hd-seen"); });
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("hd-seen"); io.unobserve(e.target); } }); }, { threshold: 0.6 });
    marks.forEach(function (m) { io.observe(m); });
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", function () { start(); }); else start();
  global.Handdrawn = { toast: toast, turn: turn, start: start };
})(window);
