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
