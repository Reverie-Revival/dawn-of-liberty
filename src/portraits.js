// DAWN OF LIBERTY: cartoon portraits. Every face in the game is painted here, by our own code, from a short "spec"
// (a list of choices such as skin tone, hair and hat). Nothing is copied from any painting or photo: the shapes are
// simple, chunky and friendly, like a board-game illustration.
//
// Same spec in, same face out (no randomness anywhere), so a person always looks like themselves.
//
// Numbered sections: 1 settings and word tables, 2 small drawing helpers, 3 the painter, 4 public functions.
var DolPortraits = (function () {
  "use strict";

  // ---- 1. Settings and word tables -------------------------------------------------------------------------------
  // The picture is drawn on a fixed 200 x 240 "sheet" and scaled to whatever size is asked for, so one set of
  // numbers works at every size. The canvas is a little taller than wide (portrait shape, like a real oval frame).
  const W = 200, H = 240;

  // Skin tones: a real range. A spec may use one of these names or its own "#rrggbb".
  const SKIN = { fair: "#f6d3b3", light: "#f1c59c", tan: "#d9a577", brown: "#a9714a", dark: "#7a4a30", deep: "#5a3524" };
  const HAIR = { white: "#f1ede2", grey: "#b9b6ae", black: "#2a2220", brown: "#5a3a26", chestnut: "#7b4a2a", red: "#a8502a", blond: "#d8b25e" };
  const AGE_DEFAULT = "middle";

  // What a spec may contain (anything left out gets a sensible default):
  //   skin    name from SKIN or "#hex"            age   "young" | "middle" | "old"       sex  "m" | "f"
  //   hair    "wig" (powdered, side curls, tied queue) | "tied" (own hair tied back) | "curls" (short curls)
  //           | "bald" | "long" (a woman's hair, parted, mostly under her cap)
  //   hairColor  name from HAIR or "#hex"          hat   "none" | "tricorn" | "round" | "cap" | "mobcap" | "straw"
  //   coat, vest  "#hex"                           neck  "cravat" | "jabot" | "kerchief" | "none"
  //   specs   true for round spectacles            bg    "#hex" background colour of the oval
  const DEFAULTS = { skin: "light", age: AGE_DEFAULT, sex: "m", hair: "tied", hairColor: "brown", hat: "none",
    coat: "#3b5a82", vest: "#e8d9a8", neck: "cravat", specs: false, bg: "#9fb8a8" };

  const cache = {};   // spec text + size -> data URL

  // ---- 2. Small drawing helpers ----------------------------------------------------------------------------------
  function col(table, v) { return table[v] || v; }
  // Mix a colour toward black (amount < 0) or white (amount > 0): gives shadows and highlights from one base colour.
  function shade(hex, amount) {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function f(c) { return Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount); }
    return "rgb(" + f(r) + "," + f(g) + "," + f(b) + ")";
  }
  function ellipse(c, x, y, rx, ry, fill, stroke, lw) {
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.lineWidth = lw || 2; c.strokeStyle = stroke; c.stroke(); }
  }
  function outline(c, fill, ink) { c.fillStyle = fill; c.fill(); c.lineWidth = 2.2; c.strokeStyle = ink; c.lineJoin = "round"; c.stroke(); }

  // ---- 3. The painter -----------------------------------------------------------------------------------------------
  function paint(c, spec) {
    const s = Object.assign({}, DEFAULTS, spec || {});
    const skin = col(SKIN, s.skin), old = s.age === "old", young = s.age === "young", female = s.sex === "f";
    let hairC = col(HAIR, s.hairColor);
    if (old && s.hair !== "wig") hairC = HAIR.grey;           // an old man or woman has grey hair
    if (s.hair === "wig") hairC = col(HAIR, s.hairColor === "brown" ? "white" : s.hairColor);   // wigs are powdered white unless told otherwise
    const ink = "#2b1d14", cx = 100, headY = 108;

    // Everything inside the oval is clipped to it, so nothing leaks past the frame.
    c.save();
    c.beginPath(); c.ellipse(100, 120, 90, 110, 0, 0, Math.PI * 2); c.clip();
    // background: a soft glow so the head stands out
    const g = c.createRadialGradient(100, 100, 10, 100, 120, 130);
    g.addColorStop(0, shade(s.bg, 0.35)); g.addColorStop(1, shade(s.bg, -0.15));
    c.fillStyle = g; c.fillRect(0, 0, W, H);

    // behind the head: the wig's back mass, the tied-back hair and the queue ribbon
    if (s.hair === "wig") { ellipse(c, cx, headY - 2, 56, 62, hairC, shade(hairC, -0.35), 2); }
    if (s.hair === "tied") { ellipse(c, cx, headY - 4, 46, 54, hairC, ink, 2); }
    if (s.hair === "long") { ellipse(c, cx, headY + 4, 50, 62, hairC, ink, 2); }

    // shoulders and coat (a little narrower for a woman)
    const sw = female ? 66 : 80;
    c.beginPath(); c.moveTo(cx - sw - 24, 245); c.quadraticCurveTo(cx - sw - 14, 176, cx - 26, 164);
    c.lineTo(cx + 26, 164); c.quadraticCurveTo(cx + sw + 14, 176, cx + sw + 24, 245); c.closePath();
    outline(c, s.coat, ink);
    // coat fold lines and gold buttons
    c.strokeStyle = shade(s.coat, -0.3); c.lineWidth = 2;
    c.beginPath(); c.moveTo(cx - 46, 200); c.quadraticCurveTo(cx - 40, 220, cx - 44, 240); c.moveTo(cx + 46, 200); c.quadraticCurveTo(cx + 40, 220, cx + 44, 240); c.stroke();
    // waistcoat: a V in the middle
    c.beginPath(); c.moveTo(cx - 26, 164); c.lineTo(cx, 214); c.lineTo(cx + 26, 164); c.lineTo(cx + 26, 245); c.lineTo(cx - 26, 245); c.closePath();
    if (female) { outline(c, shade(s.coat, 0.12), ink); } else { outline(c, s.vest, ink); }
    if (!female) { c.fillStyle = "#c9a24b"; for (let i = 0; i < 3; i++) { ellipse(c, cx, 200 + i * 15, 2.6, 2.6, "#c9a24b", ink, 1); } }

    // neck
    c.beginPath(); c.rect(cx - 17, headY + 30, 34, 34); outline(c, shade(skin, -0.08), ink);

    // neckwear
    const nw = female && s.neck === "cravat" ? "kerchief" : s.neck;
    if (nw === "kerchief") {            // a white triangle tucked into the neckline
      c.beginPath(); c.moveTo(cx - 34, 160); c.quadraticCurveTo(cx, 176, cx + 34, 160); c.lineTo(cx, 206); c.closePath(); outline(c, "#fbf6e8", ink);
    } else if (nw === "cravat") {       // a white stock wrapped at the throat
      c.beginPath(); c.roundRect(cx - 24, 150, 48, 20, 8); outline(c, "#fbf6e8", ink);
      c.strokeStyle = "#cfc6ac"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - 14, 156); c.lineTo(cx + 14, 156); c.moveTo(cx - 16, 163); c.lineTo(cx + 16, 163); c.stroke();
    } else if (nw === "jabot") {        // frilly lace down the chest
      c.beginPath(); c.roundRect(cx - 24, 150, 48, 16, 8); outline(c, "#fbf6e8", ink);
      // three rows of small frills, narrowing downward
      for (let i = 0; i < 3; i++) { for (let j = -1; j <= 1; j++) { ellipse(c, cx + j * (9 - i * 2), 172 + i * 10, 7 - i, 6, "#fbf6e8", ink, 1.4); } }
    }

    // head: a friendly egg shape with a chin shadow
    ellipse(c, cx, headY, 38, 46, skin, ink, 2.4);
    ellipse(c, cx - 3, headY + 4, 31, 38, shade(skin, 0.06));
    // ears
    ellipse(c, cx - 38, headY + 4, 6, 10, skin, ink, 2); ellipse(c, cx + 38, headY + 4, 6, 10, skin, ink, 2);

    // hair in front of the head
    if (s.hair === "wig") {
      // powdered wig: a dome with a curved hairline, and two rows of side curls
      c.beginPath(); c.moveTo(cx - 46, headY - 4); c.quadraticCurveTo(cx - 54, headY - 60, cx, headY - 62);
      c.quadraticCurveTo(cx + 54, headY - 60, cx + 46, headY - 4); c.quadraticCurveTo(cx + 36, headY - 34, cx, headY - 30);
      c.quadraticCurveTo(cx - 36, headY - 34, cx - 46, headY - 4); c.closePath(); outline(c, hairC, shade(hairC, -0.4));
      [-1, 1].forEach(function (d) {
        for (let i = 0; i < 3; i++) { ellipse(c, cx + d * (46 - i * 1), headY + 2 + i * 13, 9, 8, hairC, shade(hairC, -0.4), 1.8); }
      });
      // a tiny curl texture
      c.strokeStyle = shade(hairC, -0.25); c.lineWidth = 1.4;
      for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(cx - 28 + i * 14, headY - 46 + Math.abs(i - 2) * 5, 5, 0.2, 2.9); c.stroke(); }
    } else if (s.hair === "tied") {
      c.beginPath(); c.moveTo(cx - 40, headY - 6); c.quadraticCurveTo(cx - 44, headY - 52, cx, headY - 52);
      c.quadraticCurveTo(cx + 44, headY - 52, cx + 40, headY - 6); c.quadraticCurveTo(cx + 30, headY - 30, cx, headY - 26);
      c.quadraticCurveTo(cx - 30, headY - 30, cx - 40, headY - 6); c.closePath(); outline(c, hairC, ink);
    } else if (s.hair === "curls") {
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + (i / 6) * Math.PI; ellipse(c, cx + Math.cos(a) * 36, headY - 8 + Math.sin(a) * 40, 11, 11, hairC, ink, 1.8);
      }
      ellipse(c, cx, headY - 40, 30, 14, hairC);
    } else if (s.hair === "long") {
      c.beginPath(); c.moveTo(cx - 40, headY + 4); c.quadraticCurveTo(cx - 44, headY - 48, cx, headY - 46);
      c.quadraticCurveTo(cx + 44, headY - 48, cx + 40, headY + 4); c.quadraticCurveTo(cx + 26, headY - 28, cx, headY - 34);
      c.quadraticCurveTo(cx - 26, headY - 28, cx - 40, headY + 4); c.closePath(); outline(c, hairC, ink);
    }

    // face: eyebrows, big kind eyes, nose, smile, rosy cheeks
    const ey = headY + 2;
    // brows (hair colour; bushier when old)
    c.strokeStyle = s.hair === "bald" || s.hair === "wig" ? shade(old ? HAIR.grey : hairC === HAIR.white ? HAIR.grey : hairC, -0.1) : hairC;
    c.lineWidth = old ? 4.4 : 3.2; c.lineCap = "round";
    c.beginPath(); c.moveTo(cx - 29, ey - 15); c.quadraticCurveTo(cx - 20, ey - 21, cx - 10, ey - 15);
    c.moveTo(cx + 10, ey - 15); c.quadraticCurveTo(cx + 20, ey - 21, cx + 29, ey - 15); c.stroke();
    [-1, 1].forEach(function (d) {
      const ex = cx + d * 19;
      ellipse(c, ex, ey, 9.5, 10.5, "#fffdf6", ink, 1.8);
      ellipse(c, ex + d * 0.5, ey + 1, 6, 6.6, young ? "#3b7aa8" : "#5a3a22");
      ellipse(c, ex + d * 0.5, ey + 1, 3.2, 3.4, "#1a120c");
      ellipse(c, ex + d * 0.5 - 2, ey - 2, 2, 2, "#ffffff");
      if (old) { c.strokeStyle = shade(skin, -0.3); c.lineWidth = 1.3; c.beginPath(); c.moveTo(ex + d * 11, ey + 4); c.lineTo(ex + d * 17, ey + 7); c.moveTo(ex + d * 11, ey + 8); c.lineTo(ex + d * 16, ey + 12); c.stroke(); }
    });
    // nose: a soft curve, not a line
    c.strokeStyle = shade(skin, -0.38); c.lineWidth = 2.4; c.beginPath(); c.moveTo(cx - 1, ey + 5); c.quadraticCurveTo(cx - 7, ey + 19, cx + 1, ey + 20); c.stroke();
    // cheeks
    ellipse(c, cx - 26, ey + 18, 9, 6, "rgba(226,104,96,0.38)"); ellipse(c, cx + 26, ey + 18, 9, 6, "rgba(226,104,96,0.38)");
    // smile (wider and more lopsided-friendly for the young)
    c.strokeStyle = "#7a2f25"; c.lineWidth = 2.8; c.beginPath(); c.moveTo(cx - 13, ey + 30); c.quadraticCurveTo(cx, ey + (young ? 44 : 41), cx + 13, ey + 30); c.stroke();
    if (old) { c.strokeStyle = shade(skin, -0.28); c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - 24, ey + 26); c.quadraticCurveTo(cx - 20, ey + 34, cx - 16, ey + 36); c.moveTo(cx + 24, ey + 26); c.quadraticCurveTo(cx + 20, ey + 34, cx + 16, ey + 36);
      c.moveTo(cx - 16, headY - 26); c.lineTo(cx + 16, headY - 26); c.moveTo(cx - 12, headY - 21); c.lineTo(cx + 12, headY - 21); c.stroke(); }
    else if (!young) { c.strokeStyle = shade(skin, -0.2); c.lineWidth = 1.3; c.beginPath(); c.moveTo(cx - 22, ey + 27); c.quadraticCurveTo(cx - 19, ey + 33, cx - 16, ey + 34); c.moveTo(cx + 22, ey + 27); c.quadraticCurveTo(cx + 19, ey + 33, cx + 16, ey + 34); c.stroke(); }

    // spectacles: two thin gold rings and a bridge
    if (s.specs) {
      c.strokeStyle = "#a07a2a"; c.lineWidth = 2.2;
      [-1, 1].forEach(function (d) { c.beginPath(); c.ellipse(cx + d * 19, ey, 13, 12, 0, 0, Math.PI * 2); c.stroke(); });
      c.beginPath(); c.moveTo(cx - 6, ey - 2); c.quadraticCurveTo(cx, ey - 6, cx + 6, ey - 2); c.moveTo(cx - 32, ey - 1); c.lineTo(cx - 38, ey - 3); c.moveTo(cx + 32, ey - 1); c.lineTo(cx + 38, ey - 3); c.stroke();
      c.fillStyle = "rgba(255,255,255,0.18)"; [-1, 1].forEach(function (d) { ellipse(c, cx + d * 19, ey, 12, 11, "rgba(255,255,255,0.16)"); });
    }

    // hats
    const hatC = "#2d2a33";
    if (s.hat === "tricorn") {
      // a cocked hat seen from the front: a dark lens with a gold edge and a rounded crown
      ellipse(c, cx, headY - 44, 30, 16, hatC, ink, 2);
      c.beginPath(); c.moveTo(cx - 62, headY - 34); c.quadraticCurveTo(cx, headY - 78, cx + 62, headY - 34);
      c.quadraticCurveTo(cx, headY - 12, cx - 62, headY - 34); c.closePath(); outline(c, hatC, ink);
      c.strokeStyle = "#c9a24b"; c.lineWidth = 3; c.beginPath(); c.moveTo(cx - 60, headY - 33); c.quadraticCurveTo(cx, headY - 11, cx + 60, headY - 33); c.stroke();
      ellipse(c, cx + 52, headY - 36, 4, 4, "#c9a24b");   // the cockade button on the corner
    } else if (s.hat === "round") {
      ellipse(c, cx, headY - 34, 62, 14, "#3a3346", ink, 2);
      c.beginPath(); c.moveTo(cx - 36, headY - 36); c.lineTo(cx - 32, headY - 76); c.quadraticCurveTo(cx, headY - 86, cx + 32, headY - 76); c.lineTo(cx + 36, headY - 36); c.closePath(); outline(c, "#3a3346", ink);
      c.fillStyle = "#c9a24b"; c.fillRect(cx - 35, headY - 50, 70, 7);
    } else if (s.hat === "cap") {
      c.beginPath(); c.moveTo(cx - 44, headY - 24); c.quadraticCurveTo(cx - 40, headY - 70, cx + 6, headY - 66); c.quadraticCurveTo(cx + 50, headY - 62, cx + 44, headY - 24);
      c.quadraticCurveTo(cx, headY - 34, cx - 44, headY - 24); c.closePath(); outline(c, "#8a3b34", ink);
      ellipse(c, cx + 6, headY - 68, 4, 4, "#c9a24b", ink, 1);
    } else if (s.hat === "mobcap") {
      // a linen mob cap: a puffy white dome with a ruffled frill around the face
      c.beginPath(); c.moveTo(cx - 48, headY + 2); c.quadraticCurveTo(cx - 60, headY - 70, cx, headY - 66); c.quadraticCurveTo(cx + 60, headY - 70, cx + 48, headY + 2);
      c.quadraticCurveTo(cx + 36, headY - 32, cx, headY - 30); c.quadraticCurveTo(cx - 36, headY - 32, cx - 48, headY + 2); c.closePath(); outline(c, "#fbf6e8", ink);
      for (let i = 0; i < 7; i++) { const a = Math.PI * 1.05 + (i / 6) * Math.PI * 0.9; ellipse(c, cx + Math.cos(a) * 44, headY - 2 + Math.sin(a) * 40, 8, 8, "#fbf6e8", "#8a7d60", 1.6); }
      c.strokeStyle = "#d8cfb4"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - 20, headY - 56); c.quadraticCurveTo(cx, headY - 44, cx + 20, headY - 56); c.stroke();
      c.fillStyle = "#c9707a"; c.beginPath(); c.moveTo(cx + 2, headY - 62); c.lineTo(cx + 18, headY - 70); c.lineTo(cx + 14, headY - 56); c.closePath(); c.fill();
    } else if (s.hat === "straw") {
      ellipse(c, cx, headY - 30, 74, 18, "#d9b86a", ink, 2);
      c.beginPath(); c.moveTo(cx - 34, headY - 34); c.quadraticCurveTo(cx - 34, headY - 74, cx, headY - 74); c.quadraticCurveTo(cx + 34, headY - 74, cx + 34, headY - 34); c.closePath(); outline(c, "#e6c97a", ink);
      c.fillStyle = "#b5483e"; c.fillRect(cx - 34, headY - 48, 68, 8);
      c.strokeStyle = "#b8963f"; c.lineWidth = 1.2; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(cx + i * 20, headY - 26); c.lineTo(cx + i * 22, headY - 20); c.stroke(); }
    }
    c.restore();

    // the gilt frame: layered gold rings with a shine, drawn outside the clip
    const fg = c.createLinearGradient(10, 10, 190, 230);
    fg.addColorStop(0, "#f3d98a"); fg.addColorStop(0.45, "#b98f34"); fg.addColorStop(0.7, "#e6c36a"); fg.addColorStop(1, "#8a6a2e");
    c.lineWidth = 9; c.strokeStyle = fg; c.beginPath(); c.ellipse(100, 120, 93, 113, 0, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 1.6; c.strokeStyle = "#5a431a"; c.beginPath(); c.ellipse(100, 120, 98, 118, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.ellipse(100, 120, 88.5, 108.5, 0, 0, Math.PI * 2); c.stroke();
  }

  // ---- 4. Public functions ---------------------------------------------------------------------------------------
  // A canvas sizePx wide (and 1.2 times as tall). Drawn at double resolution so it stays crisp on iPad screens.
  function canvas(spec, sizePx) {
    const w = Math.max(24, Math.round(sizePx || 120)), h = Math.round(w * H / W), ratio = 2;
    const cv = document.createElement("canvas");
    cv.width = w * ratio; cv.height = h * ratio; cv.style.width = w + "px"; cv.style.height = h + "px";
    const c = cv.getContext("2d");
    c.scale(cv.width / W, cv.height / H);
    paint(c, spec);
    return cv;
  }
  function url(spec, sizePx) {
    const key = JSON.stringify(spec || {}) + "@" + (sizePx || 120);
    if (!cache[key]) cache[key] = canvas(spec, sizePx).toDataURL("image/png");
    return cache[key];
  }
  return { canvas: canvas, url: url, SKIN: SKIN, HAIR: HAIR };
})();
