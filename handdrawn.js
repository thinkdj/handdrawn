/* Handdrawn's script: the few things HTML and CSS can't do alone. Nothing to call to start it, it reads the page:
 *   data-hd-tabs            tabs, with arrow keys
 *   data-hd-open="id"       open a <dialog>. data-hd-close closes the one it's in
 *   popovertarget="id"      a menu (.hd-menu) or a popover (.hd-pop) lands under the button that opened it. Arrow keys walk a menu
 *   data-hd-peek="id"       on a link: point at it, or Tab to it, and that .hd-pop shows. Give the .hd-pop popover="manual"
 *   data-hd-burger          the button in a .hd-top that opens its nav at the side, when there's no room for it. data-hd-burger="id"
 *                           opens a nav that's somewhere else on the page, and your own CSS says when the button shows
 *   data-hd-calendar        a month to pick a day from. data-min and data-max are its ends, data-hd-off="sat sun 2027-01-26" the days
 *                           that are taken, and data-hd-range picks a first and last day. Fires "hd:pick" with detail.date, from and to
 *   data-hd-date            on a .hd-input: its date field opens a calendar. Two fields are a first and last day. min and max come
 *                           from the inputs, and data-hd-off works here too
 *   data-hd-pick            on a .hd-input: its <select> can be typed into. multiple picks several. On the select, data-placeholder is
 *                           what it says when it's empty. On an option, data-note is the small words beside it
 *   data-hd-check           on a <form>: what needs fixing is listed at the top, and it isn't sent until that's done
 *   data-hd-count="id"      how much room is left in that field: its maxlength, or data-hd-max if going over is allowed for now
 *   data-hd-reveal          a button beside a password that shows it
 *   data-hd-zoom="words"    on a link to a picture: open it here, with those words. In a .hd-gallery, arrow keys go to the next one
 *   data-hd-chart="line"    on a .hd-chart round a table: draw it. "columns" stacks the series, so nothing in it can be below zero.
 *                           data-hd-unit names the scale, and --hd-tall sets the height. Cells can say ₹4,200, 12% or 4.2K. For
 *                           anything else, such as 1.200,50 or 3 lakh, put the plain number in the cell's data-value
 *   data-hd-draw            the mark is drawn when it scrolls into view
 *   data-hd-scribble        words that stay scribbled in, the way selected text is. The pencil keeps going back over them
 *   data-hd-turn            a button that turns the sheet over, day and night. Fires "hd:turn" on the document
 *   data-hd-up              on a .hd-up link: back to top. It comes in most of a screen down, and is shaded in the further you go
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
    var bar = button.closest(".hd-top"), nav = button.dataset.hdBurger ? doc.getElementById(button.dataset.hdBurger) : bar && bar.querySelector("nav"), sheet;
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
      // a long list opens at where you are in it
      var here = sheet.querySelector("[aria-current]"), list = sheet.lastChild;
      if (here) list.scrollTop += here.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientHeight / 2;
    });
    if (global.ResizeObserver) new ResizeObserver(function () { if (sheet && sheet.open && getComputedStyle(button).display === "none") sheet.close(); }).observe(bar || root);
  }

  // ---------- back to top. The link does the going, this only says when it's there and how far down you are ----------
  function up(link) {
    var queued = false;
    function look() {
      queued = false;
      var end = root.scrollHeight - innerHeight;
      link.classList.toggle("is-on", scrollY > innerHeight * 0.8);
      link.style.setProperty("--hd-far", end > 0 ? Math.max(0, Math.min(1, scrollY / end)).toFixed(3) : "0");
    }
    function soon() { if (!queued) { queued = true; requestAnimationFrame(look); } }
    global.addEventListener("scroll", soon, { passive: true });
    global.addEventListener("resize", soon);
    // the arrow goes first, and a new one is drawn in its place
    link.addEventListener("click", function () { link.classList.add("is-away"); });
    link.addEventListener("animationend", function (e) { if (e.animationName === "hd-up-away") link.classList.remove("is-away"); });
    look();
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

  // ---------- calendar ----------
  var DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function noon(key) { return new Date(key + "T12:00"); }
  // why a day can't be had: it's past one of the ends, or it's taken. "" when it can
  function closed(key, o) {
    if ((o.min && key < o.min) || (o.max && key > o.max)) return "past";
    var off = (o.off || "").toLowerCase().split(/\s+/);
    return off.indexOf(key) > -1 || off.indexOf(DAYS[noon(key).getDay()]) > -1 ? "taken" : "";
  }
  function calendar(el, o) {
    var d = el.dataset, given = (d.hdCalendar || "").split(/\s+/);
    o = o || { min: d.min, max: d.max, off: d.hdOff, range: "hdRange" in d };
    var today = iso(new Date()), from = given[0] || "", to = (o.range && given[1]) || "", at;
    var title = make("span", { "aria-live": "polite" }), grid = make("table", {}), says = make("p", { class: "hd-hint", "aria-live": "polite" });
    var back = step("left", "Previous month", -1), on = step("right", "Next month", 1);
    function step(name, label, by) {
      var b = make("button", { class: "hd-ring", "data-size": "small", type: "button", "aria-label": label }, [icon(name)]);
      b.addEventListener("click", function () { if (b.getAttribute("aria-disabled") !== "true") { move(0, by); draw(); } });
      return b;
    }
    // it never goes past the ends
    function go(date) { var key = iso(date); at = noon(o.min && key < o.min ? o.min : o.max && key > o.max ? o.max : key); }
    // months are different lengths: 31 January plus a month is the last of February
    function move(days, months) {
      if (months) {
        var last = new Date(at.getFullYear(), at.getMonth() + months + 1, 0).getDate();
        go(new Date(at.getFullYear(), at.getMonth() + months, Math.min(at.getDate(), last), 12));
      } else go(new Date(at.getFullYear(), at.getMonth(), at.getDate() + days, 12));
    }
    function buttons() { return all("[data-day]", grid); }
    // the circles and the shading between them, put on the buttons that are there, so they're seen being drawn
    function mark(maybe) {
      var a = from, b = to || maybe || "";
      if (a && b && b < a) { a = b; b = from; }
      buttons().forEach(function (x) {
        var key = x.dataset.day, cell = x.parentNode, within = o.range && a && b && a !== b && key >= a && key <= b;
        x.setAttribute("aria-pressed", String(key === from || key === to));
        x.tabIndex = key === iso(at) ? 0 : -1;
        if (within) cell.dataset.in = to ? "yes" : "maybe"; else delete cell.dataset.in;
        if (within && (key === a || key === b)) cell.dataset.edge = key === a ? "from" : "to"; else delete cell.dataset.edge;
      });
      if (!o.range) return;
      var said = "Pick the first day.";
      if (from && !to) said = "Now the last day.";
      if (from && to) { var n = Math.round((noon(to) - noon(from)) / 864e5) + 1; said = new Intl.DateTimeFormat(lang, { day: "numeric", month: "long" }).formatRange(noon(from), noon(to)) + ", " + n + (n === 1 ? " day" : " days"); }
      if (says.textContent !== said) says.textContent = said;
    }
    function draw(focus) {
      var y = at.getFullYear(), m = at.getMonth(), lead = (new Date(y, m, 1).getDay() + 6) % 7, count = new Date(y, m + 1, 0).getDate();
      title.textContent = at.toLocaleDateString(lang, { month: "long", year: "numeric" });
      back.setAttribute("aria-disabled", String(!!o.min && iso(new Date(y, m, 0, 12)) < o.min));
      on.setAttribute("aria-disabled", String(!!o.max && iso(new Date(y, m + 1, 1, 12)) > o.max));
      var head = make("tr", {}), body = make("tbody", {}), row;
      for (var i = 0; i < 7; i++) {
        var day = new Date(2024, 0, 1 + i); // a Monday
        head.append(make("th", { scope: "col", abbr: day.toLocaleDateString(lang, { weekday: "long" }) }, [day.toLocaleDateString(lang, { weekday: "short" }).slice(0, 2)]));
      }
      for (i = 0; i < lead + count; i++) {
        if (i % 7 === 0) body.append((row = make("tr", {})));
        if (i < lead) { row.append(make("td", {})); continue; }
        var date = new Date(y, m, i - lead + 1, 12), key = iso(date), off = closed(key, o);
        var b = make("button", { type: "button", "data-day": key, "aria-label": date.toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long" }) }, [String(date.getDate())]);
        if (key === today) b.setAttribute("aria-current", "date");
        // these can still be reached with the arrow keys, or you'd fall into the gaps
        if (off) { b.setAttribute("aria-disabled", "true"); b.dataset.off = off; }
        row.append(make("td", {}, [b]));
      }
      grid.replaceChildren(make("thead", {}, [head]), body);
      mark();
      if (focus) grid.querySelector('[tabindex="0"]').focus();
    }
    grid.addEventListener("click", function (e) {
      var b = e.target.closest("[data-day]");
      if (!b || b.dataset.off) return;
      var key = b.dataset.day;
      if (!o.range) { from = key; to = ""; }
      else if (!from || to) { from = key; to = ""; }
      else if (key < from) { to = from; from = key; }
      else to = key;
      at = noon(key);
      mark();
      if (!o.range || to) el.dispatchEvent(new CustomEvent("hd:pick", { bubbles: true, detail: { date: from, from: from, to: to || from } }));
    });
    if (o.range) ["pointerover", "focusin"].forEach(function (type) {
      grid.addEventListener(type, function (e) { var b = e.target.closest("[data-day]"); if (b && from && !to) mark(b.dataset.day); });
    });
    grid.addEventListener("keydown", function (e) {
      var by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], month = { PageUp: -1, PageDown: 1 }[e.key];
      if (!by && !month) return;
      e.preventDefault();
      move(by || 0, (month || 0) * (e.shiftKey ? 12 : 1));
      draw(true);
    });
    el.replaceChildren(make("header", {}, [back, title, on]), grid);
    if (o.range) el.append(says);
    go(noon(from || today));
    draw();
    return { el: el, set: function (a, b) { from = a || ""; to = (o.range && b) || ""; go(noon(from || today)); draw(); }, focus: function () { grid.querySelector('[tabindex="0"]').focus({ preventScroll: true }); } };
  }

  // ---------- a date field: the browser's own, with our calendar. Typing still works ----------
  function dateField(box) {
    var a = all('input[type="date"]', box), b = a[1], id = "hd-date-" + ++uid, cal;
    a = a[0];
    if (!a || !box.showPopover) return;
    function limits() { return { min: a.min, max: (b || a).max, off: box.dataset.hdOff, range: !!b }; }
    var button = make("button", { class: "hd-ring", "data-kind": "plain", "data-size": "small", type: "button", popovertarget: id, "aria-haspopup": "dialog", "aria-label": "Open the calendar" }, [icon("calendar")]);
    var sheet = make("div", { class: "hd-pop", id: id, popover: "", role: "dialog", "aria-label": b ? "Pick the first and last day" : "Pick a day" });
    button.disabled = a.disabled || a.readOnly;
    box.append(button, sheet);
    box.dataset.hdDate = "on";
    stick(sheet, box, function (open) {
      button.setAttribute("aria-expanded", String(open));
      if (open) cal.focus();
    });
    // made afresh each time, since the ends may have moved
    sheet.addEventListener("beforetoggle", function (e) {
      if (e.newState !== "open") return;
      cal = calendar(make("div", { class: "hd-cal" }), limits());
      cal.set(a.value, b && b.value);
      sheet.replaceChildren(cal.el);
    });
    sheet.addEventListener("hd:pick", function (e) {
      a.value = e.detail.from;
      if (b) b.value = e.detail.to;
      [a, b].forEach(function (x) { if (x) { tell(x, "input"); tell(x, "change"); } });
      sheet.hidePopover();
      button.focus();
    });
    // what's typed is held to the same days
    function check() {
      a.setCustomValidity(a.value && closed(a.value, limits()) === "taken" ? "That day is taken" : "");
      if (b) b.setCustomValidity(b.value && a.value && b.value < a.value ? "It ends before it starts" : b.value && closed(b.value, limits()) === "taken" ? "That day is taken" : "");
    }
    box.addEventListener("input", check);
    check();
  }

  // ---------- picking from a long list: a face for a <select>, which keeps the answer and sends it with the form ----------
  var faces = new WeakMap(); // from the real field to the one you see
  function plain(words) { return words.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
  function picker(box) {
    var select = box.querySelector("select");
    if (!select || !box.showPopover) return;
    var many = select.multiple, id = (select.id || "hd-pick-" + ++uid) + "-", label = select.labels[0], name = select.getAttribute("aria-label") || (label ? label.textContent.trim() : "");
    var none = [].filter.call(select.options, function (o) { return !o.value; })[0], hint = select.dataset.placeholder || (none ? none.textContent.trim() : "");
    var input = make("input", { type: "text", id: id + "find", role: "combobox", autocomplete: "off", autocapitalize: "none", spellcheck: "false", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": id + "list" });
    var list = make("div", { class: "hd-options-list", id: id + "list", role: "listbox", "aria-label": name }), says = make("span", { class: "hd-sr", role: "status" });
    var shelf = make("div", { class: "hd-menu hd-options", popover: "manual" }, [list]), shown = [], at = -1, typed = false;
    if (many) list.setAttribute("aria-multiselectable", "true");
    if (label) label.htmlFor = input.id; else input.setAttribute("aria-label", name);
    if (select.getAttribute("aria-describedby")) input.setAttribute("aria-describedby", select.getAttribute("aria-describedby"));
    if (select.required) input.setAttribute("aria-required", "true");
    input.disabled = select.disabled;
    faces.set(select, input);
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");
    select.after(input);
    box.append(says, shelf);
    box.dataset.hdPick = "on";
    var follow = stick(shelf, box);

    function open() { return shelf.matches(":popover-open"); }
    function picked() { return [].filter.call(select.options, function (o) { return o.selected && o.value; }); }
    // what the closed field shows: the words of the one you picked, or a chip for each
    function sync() {
      typed = false;
      var now = picked();
      if (!many) input.value = now[0] ? now[0].textContent.trim() : "";
      else {
        input.value = "";
        all(".hd-chip", box).forEach(function (c) { c.remove(); });
        now.forEach(function (o) {
          var words = o.textContent.trim(), off = make("button", { type: "button", "aria-label": "Remove " + words }, [icon("cross")]);
          off.disabled = select.disabled;
          off.addEventListener("click", function () { choose(o); input.focus(); });
          input.before(make("span", { class: "hd-chip" }, [words, off]));
        });
      }
      input.placeholder = many && now.length ? "" : hint;
    }
    function render() {
      var words = typed ? plain(input.value) : "", first = [], rest = [];
      [].forEach.call(select.options, function (o) {
        var i = o.value && !o.disabled ? plain(o.textContent).indexOf(words) : -1;
        if (i === 0) first.push(o); else if (i > 0) rest.push(o);
      });
      shown = first.concat(rest); // the ones that start with it come first
      list.replaceChildren.apply(list, shown.map(function (o, i) {
        var note = o.dataset.note || (o.parentNode.label || "");
        var item = make("div", { class: "hd-menu-item", role: "option", id: id + i, "aria-selected": String(o.selected) }, [make("span", {}, [o.textContent.trim()])]);
        if (note) item.append(make("small", {}, [note]));
        item.append(icon("check"));
        return item;
      }));
      if (!shown.length) list.append(make("p", { class: "hd-hint" }, ["Nothing matches “" + input.value.trim() + "”"]));
      says.textContent = !typed ? "" : shown.length ? shown.length + (shown.length === 1 ? " match" : " matches") : "Nothing matches";
      var now = shown.findIndex(function (o) { return o.selected; });
      point(typed ? (shown.length ? 0 : -1) : many ? -1 : now);
    }
    function point(i) {
      at = i;
      all(".hd-menu-item", list).forEach(function (x, n) { x.classList.toggle("is-at", n === i); });
      var el = list.children[i];
      if (i < 0 || !el) return input.removeAttribute("aria-activedescendant");
      input.setAttribute("aria-activedescendant", el.id);
      // only the list scrolls, never the page
      var top = el.offsetTop - list.offsetTop, low = top + el.offsetHeight;
      if (top < list.scrollTop) list.scrollTop = top; else if (low > list.scrollTop + list.clientHeight) list.scrollTop = low - list.clientHeight;
    }
    function show() {
      if (input.disabled) return;
      shelf.style.inlineSize = box.offsetWidth + "px";
      if (!open()) { shelf.showPopover(); input.setAttribute("aria-expanded", "true"); }
      render();
      follow();
    }
    function hide() {
      if (open()) shelf.hidePopover();
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      says.textContent = "";
    }
    function choose(o) {
      if (many) o.selected = !o.selected; else select.value = o.value;
      sync();
      tell(select, "input");
      tell(select, "change");
      if (!many) hide(); else if (open()) { render(); point(shown.indexOf(o)); follow(); }
    }
    input.addEventListener("input", function () { typed = true; show(); });
    input.addEventListener("keydown", function (e) {
      if (e.isComposing) return;
      var n = shown.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!open()) { show(); if (at < 0 && shown.length) point(e.key === "ArrowDown" ? 0 : shown.length - 1); return; }
        if (n) point(e.key === "ArrowDown" ? (at + 1) % n : at < 1 ? n - 1 : at - 1);
      } else if (e.key === "Enter" && open()) { e.preventDefault(); if (at > -1) choose(shown[at]); }
      else if (e.key === "Escape" && open()) { e.preventDefault(); e.stopPropagation(); hide(); sync(); }
      else if (e.key === "Backspace" && many && !input.value && picked().length) { choose(picked().pop()); }
    });
    // a press on the list, the arrow or the gap between the chips leaves you typing where you were
    box.addEventListener("pointerdown", function (e) {
      if (e.target === input || e.target.closest(".hd-chip") || list.contains(e.target)) return;
      e.preventDefault();
      input.focus();
      if (open()) hide(); else show();
    });
    box.addEventListener("mousedown", function (e) { if (e.target !== input) e.preventDefault(); });
    input.addEventListener("click", function () { if (!open()) { if (!many) input.select(); show(); } });
    list.addEventListener("click", function (e) { var i = [].indexOf.call(list.children, e.target.closest(".hd-menu-item")); if (shown[i]) choose(shown[i]); });
    list.addEventListener("pointermove", function (e) { var i = [].indexOf.call(list.children, e.target.closest(".hd-menu-item")); if (i > -1 && i !== at) point(i); });
    input.addEventListener("blur", function () {
      // rubbing out the words rubs out the answer, if there's an empty one to go back to
      if (!many && typed && !input.value.trim() && none && picked().length) { select.value = none.value; tell(select, "input"); tell(select, "change"); }
      hide();
      sync();
    });
    select.addEventListener("focus", function () { input.focus(); }); // where the browser sends you when it's been left empty
    select.addEventListener("change", sync);
    if (select.form) select.form.addEventListener("reset", function () { setTimeout(sync); });
    sync();
  }

  // ---------- a form that says what needs fixing, all of it, in one place ----------
  function checked(form) {
    var note = form.querySelector("[data-hd-errors]"), ours = new Set(), asked = false;
    form.noValidate = true; // the browser would stop at the first one, and say it in a bubble
    if (!note) form.prepend((note = make("div", {})));
    [["class", "hd-note"], ["data-hd-errors", ""], ["data-tone", "red"], ["role", "group"], ["tabindex", "-1"], ["hidden", ""]].forEach(function (k) { note.setAttribute(k[0], k[1]); });
    function face(el) { return faces.get(el) || el; }
    function words(el) { var copy = el.cloneNode(true); all("small, input, select, textarea", copy).forEach(function (x) { x.remove(); }); return copy.textContent.trim().replace(/\s+/g, " "); }
    function nameOf(el) {
      var set = el.closest("fieldset"), legend = set && set.querySelector("legend"), label = face(el).labels && face(el).labels[0], own = el.getAttribute("aria-label") || (label ? words(label) : "");
      if (!legend || (own && el.type !== "radio" && !el.hasAttribute("aria-label"))) return own || el.name;
      return el.type === "radio" || !own ? words(legend) : words(legend) + ", " + own.toLowerCase();
    }
    function noteOf(el) { var field = el.closest(".hd-field"); return field && field.querySelector(".hd-error"); }
    function wrong() {
      var names = {};
      return [].filter.call(form.elements, function (el) {
        if (!el.willValidate || el.validity.valid) return false;
        if (el.type !== "radio") return true;
        return names[el.name] ? false : (names[el.name] = true); // one line for the group
      });
    }
    function mark(el, bad) {
      if (bad === ours.has(el)) return;
      var said = noteOf(el);
      if (bad) ours.add(el); else ours.delete(el);
      [el, face(el)].forEach(function (x) {
        if (bad) x.setAttribute("aria-invalid", "true"); else x.removeAttribute("aria-invalid");
        if (!bad || !said) return;
        said.id = said.id || "hd-error-" + ++uid;
        var by = (x.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
        if (by.indexOf(said.id) < 0) x.setAttribute("aria-describedby", by.concat(said.id).join(" "));
      });
    }
    function list(bad) {
      note.hidden = !bad.length;
      note.replaceChildren(make("strong", {}, [bad.length === 1 ? "One thing to fix" : bad.length + " things to fix"]), make("ul", {}, bad.map(function (el) {
        var to = face(el), said = noteOf(el), link;
        to.id = to.id || "hd-field-" + ++uid;
        link = make("a", { class: "hd-link", href: "#" + to.id }, [nameOf(el)]);
        link.addEventListener("click", function (e) { e.preventDefault(); to.focus(); to.scrollIntoView({ block: "center" }); });
        return make("li", {}, [link, ": " + (said && said.textContent.trim() ? said.textContent.trim() : el.validationMessage)]);
      })));
      note.setAttribute("aria-label", note.firstChild.textContent);
    }
    // said to have gone well once you've finished with it, and taken back the moment it hasn't
    function well(el, done) {
      var field = el.closest(".hd-field");
      if (!field || !field.querySelector(".hd-ok")) return;
      var ok = all("input, select, textarea", field).every(function (x) { return !x.willValidate || x.getAttribute("role") === "combobox" || (x.validity.valid && x.value); });
      if (done || !ok) field.toggleAttribute("data-ok", ok);
    }
    // it runs before the page's own submit handlers, so they only hear about a form that's ready
    form.addEventListener("submit", function (e) {
      if (e.submitter && e.submitter.formNoValidate) return;
      var bad = wrong();
      asked = true;
      ours.forEach(function (el) { if (bad.indexOf(el) < 0) mark(el, false); });
      bad.forEach(function (el) { mark(el, true); });
      list(bad);
      if (!bad.length) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      note.focus();
    }, true);
    // put right as you type; marked wrong only when you leave
    function again(e) {
      [].forEach.call(form.elements, function (el) { if (ours.has(el) && el.validity.valid) mark(el, false); });
      well(e.target, e.type === "change");
      if (asked && !note.hidden) list(wrong().filter(function (el) { return ours.has(el); }));
    }
    form.addEventListener("input", again);
    form.addEventListener("change", again);
    form.addEventListener("focusout", function (e) { setTimeout(function () { if (e.target.matches(":user-invalid")) mark(e.target, true); }); });
    form.addEventListener("reset", function () { setTimeout(function () { asked = false; note.hidden = true; ours.forEach(function (el) { mark(el, false); }); all("[data-ok]", form).forEach(function (f) { f.removeAttribute("data-ok"); }); }); });
  }

  // ---------- how much room is left ----------
  function count(out) {
    var el = doc.getElementById(out.dataset.hdCount), soft = el && +el.dataset.hdMax, max = soft || (el && el.maxLength), says = make("span", { class: "hd-sr", role: "status" }), timer;
    if (!(max > 0)) return;
    function say() {
      var left = max - el.value.length, words = left < 0 ? -left + " too many" : left + " left";
      out.textContent = words;
      if (left < 0) out.dataset.tone = "red"; else if (left <= max / 10) out.dataset.tone = "amber"; else delete out.dataset.tone;
      if (soft) el.setCustomValidity(left < 0 ? "Take out " + -left + (left === -1 ? " character" : " characters") : "");
      clearTimeout(timer);
      timer = setTimeout(function () { says.textContent = left <= max / 10 && doc.activeElement === el ? words : ""; }, 900); // read out near the end, once you stop
    }
    out.after(says);
    el.addEventListener("input", say);
    if (el.form) el.form.addEventListener("reset", function () { setTimeout(say); });
    say();
  }

  // ---------- pictures, held up close ----------
  var held;
  function hold(link) {
    var set = link.closest(".hd-gallery"), links = set ? all("a[data-hd-zoom]", set) : [link], at = links.indexOf(link);
    if (!held) {
      var ring = function (name, label) { return make("button", { class: "hd-ring", "data-size": "small", type: "button", "aria-label": label }, [icon(name)]); };
      held = { img: make("img", {}), words: make("span", { "aria-live": "polite" }), back: ring("left", "Previous picture"), on: ring("right", "Next picture") };
      held.box = make("dialog", { class: "hd-dialog hd-zoom" }, [make("button", { class: "hd-ring", type: "button", "data-hd-close": "", "aria-label": "Close" }, [icon("cross")]),
        make("figure", {}, [held.img, make("figcaption", {}, [held.back, held.words, held.on])])]);
      held.back.addEventListener("click", function () { held.step(-1); });
      held.on.addEventListener("click", function () { held.step(1); });
      held.box.addEventListener("keydown", function (e) { var by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); held.step(by); } });
      doc.body.append(held.box);
    }
    function show() {
      var a = links[at], small = a.querySelector("img"), alt = small ? small.alt : "", caption = a.dataset.hdZoom || "", big = new Image();
      if (small) held.img.src = small.currentSrc || small.src; // the small one until the big one is here
      held.img.alt = alt;
      big.onload = function () { if (held.now === a) held.img.src = big.src; };
      big.onerror = function () { if (held.now === a && !small) { held.box.close(); location.href = a.href; } };
      held.now = a;
      big.src = a.href;
      held.words.replaceChildren(caption);
      if (links.length > 1) held.words.append(make("small", {}, [at + 1 + " of " + links.length]));
      held.box.setAttribute("aria-label", caption || alt || "Picture");
      held.back.hidden = held.on.hidden = links.length < 2;
    }
    held.step = function (by) { at = (at + by + links.length) % links.length; show(); };
    show();
    held.box.showModal();
  }
  doc.addEventListener("click", function (e) {
    var a = e.target.closest("a[data-hd-zoom]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // a new tab is still a new tab
    e.preventDefault();
    hold(a);
  });

  // ---------- charts, from the table they're about ----------
  var SVG = "http://www.w3.org/2000/svg";
  // series differ by dash and by mark first, then by colour
  var DASHES = ["", "11 7", "2 7", "15 6 2 6", "6 5", "20 8"], SHADES = [3, 2, 1, 4, 2, 3];
  function svg(tag, attrs, kids) { var el = doc.createElementNS(SVG, tag); Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); }); (kids || []).forEach(function (k) { el.append(k); }); return el; }
  function dot(n, x, y) {
    var r = 5.2, d = [null, "M-r -r L r -r L r r L -r r Z", "M0 -s L s r L -s r Z", "M0 -s L s 0 L0 s L-s 0 Z", "M-s -t L s -t L 0 s Z", "M-s -t L s -t L s t L -s t Z"][n % 6];
    var paint = { fill: "currentColor", stroke: "var(--hd-paper)", "stroke-width": 2, "paint-order": "stroke" };
    if (!d) { paint.cx = x; paint.cy = y; paint.r = r + 0.4; return svg("circle", paint); }
    paint.d = d.replace(/s/g, 6.6).replace(/t/g, 3.2).replace(/r/g, r);
    paint.transform = "translate(" + x + " " + y + ")";
    return svg("path", paint);
  }
  function key(one, kind) {
    if (kind === "columns") return make("i", { class: "hd-status", "data-tone": one.tone, "data-press": one.press, "aria-hidden": "true" });
    var line = svg("path", { d: "M2 7 L32 7", "stroke-width": 3 });
    if (one.dash) line.setAttribute("stroke-dasharray", one.dash);
    return svg("svg", { class: "hd-svg", viewBox: "0 0 34 14", "aria-hidden": "true" }, [svg("g", { "data-tone": one.tone }, [line, dot(one.i, 17, 7)])]);
  }
  function chart(fig) {
    var table = fig.querySelector("table"), kind = fig.dataset.hdChart === "columns" ? "columns" : "line", data, at = -1, wide = 0;
    if (!table) return;
    var title = table.caption ? table.caption.textContent.trim() : "", caption = fig.querySelector("figcaption");
    var y = make("div", { class: "hd-plot-y", "aria-hidden": "true" }), x = make("div", { class: "hd-plot-x", "aria-hidden": "true" }), ends = make("div", { class: "hd-plot-ends", "aria-hidden": "true" });
    var ink = make("div", { class: "hd-plot-ink", "aria-hidden": "true" }), tip = make("div", { class: "hd-plot-tip", "aria-hidden": "true", hidden: "" }), guide = make("i", { class: "hd-line", "data-down": "", hidden: "" }), says = make("span", { class: "hd-sr", role: "status" });
    var area = make("div", { class: "hd-plot-in", tabindex: "0", role: "group", "aria-label": (title ? title + ". " : "") + "Chart. Arrow keys read it out, and the numbers are in the table under it" });
    var plot = make("div", { class: "hd-plot", "data-hd-draw": "" }, [y, area, ends, x]), legend = make("ul", { class: "hd-legend" });
    var fold = make("details", { class: "hd-fold" }, [make("summary", {}, ["The numbers", icon("down")]), make("div", { class: "hd-scroll" })]);
    var top = [];
    if (title) top.push(make("strong", { class: "hd-h4", "aria-hidden": "true" }, [title]));
    top.push(legend);
    if (fig.dataset.hdUnit) top.push(make("span", { class: "hd-plot-unit", "aria-hidden": "true" }, [fig.dataset.hdUnit]));
    var spot = table.closest(".hd-scroll") || table;
    spot.replaceWith(fold);
    fold.lastChild.append(table);
    fold.before.apply(fold, top.concat(plot));
    if (caption) fold.before(caption);

    // the first number in the cell, whatever is written round it. "Rs. 4,200" is 4200, "-₹500" is -500 and "4.2K" is 4200
    function number(cell) {
      var m = cell && /(-?)[^\d\s-]{0,4}?\s?(\d[\d,]*(?:\.\d+)?|\.\d+)([KMB]\b|k\b)?/.exec((cell.dataset.value || cell.textContent).replace(/\u2212/g, "-"));
      return m ? (m[1] ? -1 : 1) * m[2].replace(/,/g, "") * ({ K: 1e3, k: 1e3, M: 1e6, B: 1e9 }[m[3]] || 1) : null;
    }
    function read() {
      var head = [].slice.call(table.tHead.rows[table.tHead.rows.length - 1].cells, 1), rows = [].slice.call(table.tBodies[0].rows), sample = rows.length && rows[0].cells[1] ? rows[0].cells[1].textContent.trim() : "";
      data = {
        labels: rows.map(function (r) { return r.cells[0].textContent.trim(); }),
        cells: rows.map(function (r) { return [].slice.call(r.cells, 1).map(function (c) { return c.textContent.trim() || "none"; }); }),
        before: (/^[-\u2212]?((?:[^\d\s.\u2212-][^\d\s\u2212-]*\s?)?)(?=\.?\d)/.exec(sample) || ["", ""])[1], after: (/%$/.exec(sample) || [""])[0], // ₹ and % go on the scale too
        series: head.map(function (h, i) { return { i: i, name: h.textContent.trim(), tone: h.dataset.tone || (i < 6 ? String(i + 1) : ""), dash: DASHES[i % 6], press: SHADES[i % 6], values: rows.map(function (r) { return number(r.cells[i + 1]); }) }; })
      };
    }
    // round numbers, about four of them, always from zero
    function scale() {
      var hi = 0, lo = 0, whole = true;
      data.labels.forEach(function (_, i) {
        var sum = 0;
        data.series.forEach(function (one) {
          var v = one.values[i];
          if (v === null) return;
          if (v % 1) whole = false;
          if (kind === "columns") sum += Math.max(0, v); else { hi = Math.max(hi, v); lo = Math.min(lo, v); }
        });
        hi = Math.max(hi, sum);
      });
      if (hi === lo) hi = 1;
      var rough = (hi - lo) / 4, ten = Math.pow(10, Math.floor(Math.log10(rough))), step = [1, 2, 5, 10].map(function (n) { return n * ten; }).filter(function (n) { return n >= rough * 0.999; })[0];
      if (whole) step = Math.max(1, step);
      var first = Math.floor(lo / step + 1e-9), last = Math.ceil(hi / step - 1e-9), ticks = [];
      for (var i = first; i <= last; i++) ticks.push(+(i * step).toPrecision(12));
      return { lo: first * step, hi: last * step, ticks: ticks };
    }
    function draw() {
      var n = data.labels.length, W = area.clientWidth, H = area.clientHeight, s = scale(), big = s.hi >= 1e4 || s.lo <= -1e4;
      if (!W || !n) return;
      var say = new Intl.NumberFormat(lang, big ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 6 });
      function up(v) { return (s.hi - v) / (s.hi - s.lo); }
      function across(i) { return (i + 0.5) / n; }
      y.replaceChildren.apply(y, s.ticks.map(function (t) { return make("span", { style: "--at: " + up(t) }, [(t < 0 ? "\u2212" : "") + data.before + say.format(Math.abs(t)) + data.after]); }));
      all(".hd-line:not([data-down])", area).forEach(function (l) { l.remove(); });
      s.ticks.forEach(function (t) { var line = make("i", { class: "hd-line", style: "--at: " + up(t) }); if (!t) line.dataset.base = ""; area.prepend(line); });

      // names at the ends of the lines when they sit well apart, or else a legend
      var last = data.series.map(function (one) { for (var i = n - 1; i >= 0; i--) if (one.values[i] !== null) return i === n - 1 ? up(one.values[i]) * H : null; return null; });
      var sorted = last.slice().sort(function (a, b) { return a - b; });
      var named = kind === "line" && data.series.length > 1 && data.series.length < 5 && fig.clientWidth > 420 && last.indexOf(null) < 0 && sorted.every(function (v, i) { return !i || v - sorted[i - 1] > 21; });
      ends.replaceChildren.apply(ends, named ? data.series.map(function (one, i) { return make("span", { style: "--at: " + last[i] / H }, [one.name]); }) : []);
      ends.hidden = !named;
      legend.hidden = named || data.series.length < 2;
      legend.style.display = legend.hidden ? "none" : "";
      legend.replaceChildren.apply(legend, data.series.map(function (one) { return kind === "columns" ? make("li", { class: "hd-status", "data-tone": one.tone, "data-press": one.press }, [one.name]) : make("li", { class: "hd-key" }, [key(one, kind), one.name]); }));
      W = area.clientWidth; // the names may have taken some of it

      if (kind === "columns") {
        ink.replaceChildren.apply(ink, data.labels.map(function (_, i) {
          return make("span", { class: "hd-column", style: "--at: " + across(i) + "; --_w: " + Math.min(38, Math.max(6, (W / n) * 0.62)) + "px" }, [make("span", { class: "hd-pile" }, data.series.filter(function (one) { return one.values[i] > 0; }).map(function (one) {
            return make("i", { "data-tone": one.tone, "data-press": one.press, style: "--v: " + one.values[i] / s.hi });
          }))]);
        }));
      } else {
        ink.replaceChildren(svg("svg", { class: "hd-svg", viewBox: "0 0 " + W + " " + H }, data.series.map(function (one) {
          var d = "", pen = false, before, marks = [];
          one.values.forEach(function (v, i) {
            if (v === null) { pen = false; return; } // a gap where there's no number
            var px = +(across(i) * W).toFixed(1), py = +(up(v) * H).toFixed(1), stray = Math.sin((i + 1) * 12.9 + one.i * 7.3) * 1.6; // a hand's line isn't quite straight, but it goes through every point
            d += pen ? " Q" + ((before[0] + px) / 2 + stray).toFixed(1) + " " + ((before[1] + py) / 2 - stray).toFixed(1) + " " + px + " " + py : " M" + px + " " + py;
            if (n <= 12 || i === n - 1 || (!pen && one.values[i + 1] == null)) marks.push(dot(one.i, px, py));
            before = [px, py];
            pen = true;
          });
          var line = svg("path", { d: d || "M0 0", "stroke-width": 3 });
          if (one.dash) line.setAttribute("stroke-dasharray", one.dash);
          return svg("g", { "data-tone": one.tone }, [line].concat(marks));
        })));
      }

      // as many of the words along the bottom as fit, counting back from the last
      x.replaceChildren.apply(x, data.labels.map(function (l) { return make("span", {}, [l]); }));
      var most = Math.max.apply(null, all("span", x).map(function (l) { return l.offsetWidth; })), every = Math.max(1, Math.ceil((most + 12) / (W / n)));
      all("span", x).forEach(function (l, i) { l.hidden = (n - 1 - i) % every !== 0; });
      if (at >= 0) point(Math.min(at, n - 1));
    }
    function point(i, aloud) {
      at = i;
      tip.hidden = guide.hidden = i < 0;
      if (i < 0) { says.textContent = ""; return; }
      var spot = (i + 0.5) / data.labels.length, W = area.clientWidth;
      guide.style.setProperty("--at", spot);
      tip.replaceChildren.apply(tip, [make("strong", {}, [data.labels[i]])].concat(data.series.map(function (one) { return make("span", {}, [key(one, kind), one.name, make("b", {}, [data.cells[i][one.i] || "none"])]); })));
      var w = tip.offsetWidth, px = spot * W, side = px + 16 + w < W ? px + 16 : px - 16 - w;
      tip.style.insetInlineStart = Math.max(-8, Math.min(side, W - w + 8)) + "px";
      if (aloud) says.textContent = data.labels[i] + ": " + data.series.map(function (one) { return one.name + " " + (data.cells[i][one.i] || "none"); }).join(", ");
    }
    area.append(ink, guide, tip, says);
    area.addEventListener("pointermove", function (e) { var r = area.getBoundingClientRect(), i = Math.max(0, Math.min(data.labels.length - 1, Math.floor(((e.clientX - r.left) / r.width) * data.labels.length))); if (i !== at) point(i); });
    area.addEventListener("pointerleave", function () { if (doc.activeElement !== area) point(-1); });
    area.addEventListener("blur", function () { point(-1); });
    area.addEventListener("keydown", function (e) {
      var n = data.labels.length, to = { ArrowRight: Math.min(n - 1, at + 1), ArrowLeft: at < 0 ? n - 1 : Math.max(0, at - 1), Home: 0, End: n - 1, Escape: -1 }[e.key];
      if (to === undefined) return;
      if (e.key !== "Escape") e.preventDefault();
      point(to, true);
    });
    read();
    draw();
    if (global.ResizeObserver) new ResizeObserver(function () { if (fig.clientWidth !== wide) { wide = fig.clientWidth; draw(); } }).observe(fig);
    // change the table and the chart follows
    new MutationObserver(function () { read(); draw(); }).observe(table, { childList: true, characterData: true, subtree: true });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(draw); // the words are measured, so measure them again in their own face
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
  // paper the selection touches (the page, a card, a dialog) gets a canvas of its own, over the paper and under the words. So does
  // anything with data-hd-scribble, which stays shaded. Gives back the function that starts one of those
  function shade() {
    var GAP = 4.4, EDGE = 14, pads = new Map(), lit = new Map(), queued = false, looping = false, quiet = false, shifted = false, dragging = false, changed = 0, lastScroll = 0, grain;
    var STEP = 14, DRAW = 85, LIFT = 90, REST = 1100; // going back over words: ms from one stroke to the next, to draw one, to rub the old one out first, and between rounds
    var calm = matchMedia("(prefers-reduced-motion: reduce)");
    root.classList.add("hd-shades");

    function noise(n) { var x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); }
    function solid(colour) { return colour !== "transparent" && (/^rgba|\//.test(colour) ? parseFloat(colour.split(/[,/]/).pop()) > 0.5 : true); }

    // the paper an element is on, and anything that scrolls or crops between the two
    function paperOf(el, known, kept) {
      if (known.has(el)) return known.get(el);
      var crops = [], found = null;
      for (var at = el; at && at !== root; at = at.parentElement) {
        var css = getComputedStyle(at);
        if ((!kept && (css.userSelect === "none" || css.webkitUserSelect === "none")) || (at === el && css.visibility === "hidden")) break;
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

    function selected() {
      var sel = getSelection();
      return sel && sel.rangeCount && !sel.isCollapsed ? linesOf(sel.getRangeAt(0)) : [];
    }

    // every line of text in a range, on the paper it's on
    function linesOf(range, kept) {
      var out = [], top = range.commonAncestorContainer, known = new Map(), maps = new Map(), nodes = [], node;
      if (top.nodeType === 3) nodes.push(top);
      else for (var walker = doc.createTreeWalker(top, 4); (node = walker.nextNode());) if (range.intersectsNode(node)) nodes.push(node);
      nodes.forEach(function (n) {
        if (!/\S/.test(n.data)) return;
        var paper = paperOf(n.parentElement, known, kept), part = doc.createRange();
        if (!paper) return;
        part.selectNodeContents(n);
        if (n === range.startContainer) part.setStart(n, range.startOffset);
        if (n === range.endContainer) part.setEnd(n, range.endOffset);
        if (!maps.has(paper.host)) maps.set(paper.host, flatten(paper.host));
        [].forEach.call(part.getClientRects(), function (q) {
          var r = { left: q.left, right: q.right, top: q.top, bottom: q.bottom };
          paper.crops.forEach(function (c) { r.left = Math.max(r.left, c.left); r.right = Math.min(r.right, c.right); r.top = Math.max(r.top, c.top); r.bottom = Math.min(r.bottom, c.bottom); });
          if (r.right - r.left < 1 || r.bottom - r.top < 4 || (!kept && (r.bottom < -innerHeight || r.top > 2 * innerHeight))) return;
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

    function padFor(key, host) {
      var pad = pads.get(key);
      if (pad && pad.host === host) return pad;
      if (pad) drop(pad, key); // the words were moved to other paper
      pad = { canvas: make("canvas", { class: "hd-shade-pad", "aria-hidden": "true" }), host: host, lines: [] };
      host.classList.add("hd-shade-under"); // the page as well: it has paper of its own, which would cover the canvas
      if (host !== doc.body && getComputedStyle(host).position === "static") host.style.position = "relative";
      host.append(pad.canvas);
      pads.set(key, pad);
      return pad;
    }
    function drop(pad, key) {
      var shared = false;
      pad.canvas.remove();
      pads.delete(key);
      if (pad.lit) key.classList.remove("is-lit");
      pads.forEach(function (p) { if (p.host === pad.host) shared = true; });
      if (!shared) pad.host.classList.remove("hd-shade-under");
    }

    // where the words that stay lit are now. Their strokes are numbered from the first line to the last, the order they're drawn in
    function relight(at, el) {
      var range = doc.createRange(), n = 0, lines, pad;
      if (!el.isConnected) { at.stop(); lit.delete(el); }
      else if (!at.since) return; // not on screen yet
      range.selectNodeContents(el);
      lines = el.isConnected ? linesOf(range, true) : [];
      if (!lines.length) { if (pads.has(el)) drop(pads.get(el), el); return; }
      pad = padFor(el, lines[0].host);
      pad.lit = at;
      pad.lines = lines.filter(function (l) { return l.host === pad.host; }).map(function (l) {
        var strokes = new Map(), to = Math.floor((l.r + 3) / GAP);
        for (var k = Math.ceil((l.l - 3) / GAP); k <= to; k++) strokes.set(k, n++);
        return { mid: (l.t + l.b) / 2, l: l.l, r: l.r, t: l.t, b: l.b, strokes: strokes };
      });
      at.count = n;
      pad.dirty = true;
      el.classList.add("is-lit");
    }

    // which strokes each line has now, and when each new one starts. Lines that aren't selected any more are rubbed out
    function update() {
      queued = false;
      var now = performance.now(), still = quiet || calm.matches, fresh = 0;
      quiet = false;
      if (shifted) lit.forEach(relight);
      shifted = false;
      pads.forEach(function (pad) { pad.lines.forEach(function (l) { l.kept = false; }); });
      selected().forEach(function (p) {
        var pad = padFor(p.host, p.host), mid = (p.t + p.b) / 2, line = pad.lines.filter(function (l) { return !l.gone && !l.kept && Math.abs(l.mid - mid) < 7 && p.l < l.r + 24 && p.r > l.l - 24; })[0];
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
      pads.forEach(function (pad) {
        if (pad.lit) return;
        pad.lines.forEach(function (l) { if (!l.kept && !l.gone) l.gone = still ? -1e4 : now; });
        pad.dirty = true;
      });
      if (!looping) { looping = true; paint(now); }
    }

    function paint(now) {
      var going = false, shimmer = calm.matches ? 0 : 1 + Math.floor(now / 110) % 3;
      now = Math.max(now, performance.now());
      pads.forEach(function (pad, key) {
        var host = pad.host, stay = pad.lit, busy = false, redraw = 0, round = 0, since = 0;
        if (stay) {
          round = stay.count * STEP + REST;
          since = now - stay.since;
          busy = stay.seen && !calm.matches;
          redraw = since % round < stay.count * STEP + DRAW ? shimmer : 0; // the lines shimmer while the pencil's moving
          going = going || busy;
          if (!pad.dirty && (!busy || (pad.still && !redraw && round - since % round > LIFT))) return; // off screen, or resting
          pad.still = !redraw;
        } else {
          if (!pad.dirty && !pad.busy && !dragging) return;
          redraw = dragging && now - changed < 220 ? shimmer : 0; // and while you're dragging
          busy = redraw > 0;
        }
        pad.dirty = false;
        pad.lines = pad.lines.filter(function (l) { return !l.gone || now - l.gone < 120; });
        if (!pad.lines.length) return drop(pad, key);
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
            var p, s = seed + k, age;
            if (!stay) {
              p = Math.min(1, (now - born) / DRAW);
              if (p < 1) busy = true;
            } else if (calm.matches) p = 1;
            else {
              // here it's the stroke's number. Its turn comes once a round: the old one is rubbed out, then it's drawn again, a little differently
              age = since - born * STEP;
              s += Math.floor(age / round) * 313;
              age = age < 0 ? age : age % round;
              p = Math.min(1, age / DRAW);
              ctx.globalAlpha = 0.96 * Math.min(1, Math.max(0, (round - age) / LIFT));
            }
            if (p <= 0) return;
            var a = noise(s), b = noise(s + 0.37), far = k % 6 === 0 ? 3 : 0, at = k * GAP;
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
          ctx.globalAlpha = l.gone ? 0.7 * (1 - (now - l.gone) / 120) : stay && !calm.matches ? 0.7 * Math.min(1, since / 180) : 0.7;
          ctx.beginPath();
          for (i = 0; i <= n; i++) ctx.lineTo(l.l - 3 + ((l.r - l.l + 6) * i) / n, l.t - noise(seed + i) * 2.4);
          for (i = n; i >= 0; i--) ctx.lineTo(l.l - 5 + ((l.r - l.l + 6) * i) / n, l.b + noise(seed + i + 0.5) * 2.4);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
        pad.busy = busy;
        going = going || busy || (dragging && !stay);
      });
      looping = going;
      if (looping) requestAnimationFrame(paint);
    }

    function soon() { if (!queued) { queued = true; requestAnimationFrame(update); } }
    function moved() { if (pads.size || lit.size) { quiet = shifted = true; soon(); } }
    doc.addEventListener("selectionchange", function () { changed = performance.now(); soon(); });
    doc.addEventListener("pointerdown", function () { dragging = true; }, true);
    ["pointerup", "pointercancel", "dragend"].forEach(function (e) { global.addEventListener(e, function () { dragging = false; }, true); });
    global.addEventListener("resize", moved);
    doc.addEventListener("scroll", function (e) {
      // the page's own lines scroll with it, so only look again now and then. A scrolling box moves its words under the paper
      if (e.target !== doc || Math.abs(scrollY - lastScroll) > innerHeight / 3) { lastScroll = scrollY; moved(); }
    }, true);
    doc.addEventListener("hd:turn", moved);
    calm.addEventListener("change", moved);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(moved); // the words are somewhere else once their own typeface is in

    var tile = /url\(["']?([^"')]+)/.exec(getComputedStyle(root).getPropertyValue("--hd-grain")), img = new Image();
    img.onload = function () {
      grain = doc.createElement("canvas").getContext("2d").createPattern(img, "repeat");
      if (grain && grain.setTransform) grain.setTransform(new DOMMatrix([128 / img.width, 0, 0, 128 / img.height, 0, 0]));
      moved();
    };
    if (tile) img.src = tile[1];

    return function (el) {
      var at = { since: 0, seen: false, count: 0, stop: function () { if (eye) eye.disconnect(); if (size) size.disconnect(); } }, eye, size;
      function look(on) {
        at.seen = on;
        if (on && !at.since) at.since = performance.now();
        if (on) moved();
      }
      lit.set(el, at);
      // it only moves while it's on screen
      if (global.IntersectionObserver) { eye = new IntersectionObserver(function (es) { look(es[es.length - 1].isIntersecting); }); eye.observe(el); }
      else look(true);
      // and follows the words when something above them, or the column they're in, changes size
      if (global.ResizeObserver) { size = new ResizeObserver(moved); size.observe(doc.body); if (el.parentElement !== doc.body) size.observe(el.parentElement); }
    };
  }
  var scribble = global.CanvasRenderingContext2D && !matchMedia("(forced-colors: active)").matches ? shade() : function () {};

  // the width of the page's scrollbar, for when a dialog takes it away
  if (global.ResizeObserver) new ResizeObserver(function () {
    if (!doc.querySelector("dialog.hd-dialog[open]")) root.style.setProperty("--hd-bar", Math.max(0, innerWidth - root.clientWidth) + "px");
  }).observe(root);

  function month(el) { calendar(el); }
  function start(from) {
    once("[data-hd-tabs]", from, tabs);
    once(".hd-menu[popover][id]", from, menu);
    once(".hd-pop[popover][id]:not([data-hd-date] > *)", from, pop);
    once("[data-hd-peek]", from, peek);
    once("[data-hd-burger]", from, burger);
    once("[data-hd-calendar]", from, month);
    once("[data-hd-date]", from, dateField);
    once("[data-hd-pick]", from, picker);
    once("form[data-hd-check]", from, checked);
    once("[data-hd-count]", from, count);
    once("[data-hd-chart]", from, chart);
    once("[data-hd-scribble]", from, scribble);
    once("[data-hd-up]", from, up);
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
