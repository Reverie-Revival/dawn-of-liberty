// DAWN OF LIBERTY: the message bus. A tiny "noticeboard" the parts of the game use to tell each other what just
// happened ("a town was clicked", "the year ended") without knowing about each other. The advisor listens here to know
// when you have done what it asked. Event names are listed in docs/decisions/2026-12-27-slice-3a-contract.md.
var DolBus = (function () {
  "use strict";
  var listeners = {};   // event name -> list of functions to call

  // Listen for an event. Returns a function that stops listening.
  function on(name, fn) {
    (listeners[name] = listeners[name] || []).push(fn);
    return function off() {
      var list = listeners[name] || [], i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    };
  }
  // Listen for the next time only.
  function once(name, fn) {
    var off = on(name, function (data) { off(); fn(data); });
    return off;
  }
  // Tell everyone listening. A listener that breaks is reported but never stops the others (or the game).
  function emit(name, data) {
    (listeners[name] || []).slice().forEach(function (fn) {
      try { fn(data || {}); } catch (e) { if (typeof console !== "undefined") console.error("DolBus listener for " + name + " failed:", e); }
    });
  }
  return { on: on, once: once, emit: emit };
})();
