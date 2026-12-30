// DAWN OF LIBERTY: the mailbox (chunk L, "one pop-up at a time"). Everything that wants to tell the player something at
// the start of a year arrives as an envelope on the right: the opening note, the news from London, word of trouble.
// Envelopes are opened one at a time; each letter folds back into its envelope. The advisor waits until all are read.
// The words of the letters are drawn by DolCards (kinds "note", "news", "trouble"); this file only keeps the post.
// Public: DolLetters.deliver(list), .open(id), .list(), .clear(), .unread(), .mayAdvise(state), .isLetter(kind), .queue()
// "letterlist" is the list of this year's letters: a card like a letter, so the advisor never talks over it.
(function () {
  "use strict";
  const KINDS = { note: true, news: true, trouble: true, letterlist: true };   // the card kinds that are letters
  const FLY_MS = 320;                                         // an envelope unfolding into its letter, and folding back
  const NAMES = { note: "A note", news: "From London", trouble: "Trouble" };

  // ---- 1. The post itself (no page needed, so tools/tests/letters.js can check it) ----------------------------------------
  // A letter: { id, kind, spec (what DolCards opens), read }. onAllRead runs once, when the last unread one is read.
  function queue(onAllRead) {
    let list = [];
    const unread = function () { return list.filter(function (l) { return !l.read; }).length; };
    return {
      deliver: function (letters) {
        letters.forEach(function (l) {
          list = list.filter(function (o) { return o.id !== l.id; });
          list.push({ id: l.id, kind: l.kind, spec: l.spec || { kind: l.kind, id: l.id }, read: false });
        });
      },
      // A letter card closed (or was replaced): that letter has been read.
      closed: function (kind) {
        const l = list.filter(function (o) { return o.spec.kind === kind && !o.read; })[0];
        if (!l) return false;
        l.read = true;
        if (!unread() && onAllRead) onAllRead();
        return true;
      },
      clear: function () { list = []; },
      unread: unread,
      list: function () { return list.slice(); }
    };
  }

  // The advisor's turn. state: { opening, unread, sweeping, card (kind of the open card, or null), cardStep (the step is about
  // that card), modal, modalStep, mat, matStep, overPost }. He speaks only when nothing else is speaking, or about the thing on
  // screen. overPost: a step of the first year's introduction, which may speak beside sealed envelopes (never over an open one),
  // so a player who leaves the letters unread still gets it.
  function mayAdvise(s) {
    if (s.opening || s.sweeping || (s.unread > 0 && !s.overPost)) return false;
    if (s.card && (KINDS[s.card] || !s.cardStep)) return false;
    if (s.modal && !s.modalStep) return false;
    if (s.mat && !s.matStep) return false;
    return true;
  }

  // ---- 2. The mailbox on the page -----------------------------------------------------------------------------------------
  const hasPage = typeof document !== "undefined" && !!document.body;
  let box = null, folded = false, openRect = null, openId = null;
  const listNow = function () { return post.list(); };
  const post = queue(function () { folded = true; if (handlers.allRead) handlers.allRead(); });
  const handlers = { allRead: null, changed: null };

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function changed() { if (handlers.changed) handlers.changed(); }

  function render() {
    if (!hasPage) return;
    if (!box) { box = el("nav", "mailbox"); box.id = "mailbox"; box.setAttribute("aria-label", "Your letters"); document.body.appendChild(box); }
    const list = post.list();
    box.hidden = !list.length;
    box.textContent = "";
    if (!list.length) return;
    if (folded && !post.unread()) {   // all read: one small envelope that opens the year's post again
      const b = envelope({ kind: "news", read: true }, "Letters");
      b.classList.add("folded"); b.title = "See this year's letters";
      b.addEventListener("click", function () { if (typeof DolCards !== "undefined") DolCards.open({ kind: "letterlist" }); });
      box.appendChild(b);
      return;
    }
    list.forEach(function (l) {
      const b = envelope(l, NAMES[l.kind] || "A letter");
      b.dataset.letter = l.id;
      b.addEventListener("click", function () { open(l.id); });
      box.appendChild(b);
    });
  }
  function envelope(l, label) {
    const b = el("button", "envelope " + l.kind + (l.read ? " read" : " unread")); b.type = "button";
    const paper = el("span", "envpaper"); paper.appendChild(el("i", "envseal"));
    b.appendChild(paper); b.appendChild(el("span", "envname", label));
    b.setAttribute("aria-label", label + (l.read ? " (read)" : " (not yet read)"));
    return b;
  }
  function envRect(id) {
    const e = box && (box.querySelector('[data-letter="' + id + '"] .envpaper') || box.querySelector(".envpaper"));
    return e ? e.getBoundingClientRect() : null;
  }
  // A sheet of parchment that travels between the envelope and the letter card. Decoration only.
  function fly(from, to) {
    if (!from || !to || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    const g = el("div", "envghost"), put = function (r) { g.style.left = r.left + "px"; g.style.top = r.top + "px"; g.style.width = r.width + "px"; g.style.height = r.height + "px"; };
    put(from); document.body.appendChild(g); void g.offsetWidth; put(to); g.classList.add("gone");
    setTimeout(function () { g.remove(); }, FLY_MS + 40);
  }

  function open(id) {
    const l = post.list().filter(function (o) { return o.id === id; })[0];
    if (!l || typeof DolCards === "undefined") return false;
    const from = envRect(id);
    if (!DolCards.open(l.spec)) return false;
    const card = document.querySelector(".dolcard");
    openId = id;
    openRect = card ? { left: card.offsetLeft, top: card.offsetTop, width: card.offsetWidth, height: card.offsetHeight } : null;
    fly(from, openRect);
    return true;
  }
  function deliver(letters) { folded = false; post.deliver(letters); render(); changed(); }
  function clear() { folded = false; openId = null; post.clear(); render(); changed(); }

  if (typeof DolBus !== "undefined") DolBus.on("card:close", function (d) {
    if (!d || !KINDS[d.kind]) return;
    const rect = openRect, id = openId; openRect = null; openId = null;
    const was = post.unread();
    post.closed(d.kind);
    render();
    if (rect && !(typeof DolCards !== "undefined" && DolCards.isOpen())) fly(rect, envRect(id));
    if (was !== post.unread()) changed();
  });

  globalThis.DolLetters = { deliver: deliver, open: open, list: listNow, clear: clear, unread: post.unread, mayAdvise: mayAdvise, queue: queue,
    isLetter: function (kind) { return !!KINDS[kind]; },
    on: function (name, fn) { handlers[name] = fn; } };
})();
