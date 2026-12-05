/* glow.js — auro-style glowing gradient blob for empty / loading states.
   Standalone: no edits to index.html are needed beyond <script src="glow.js"></script>.
   API:
     FNO_GLOW.mount(el, {label, size, loading})  -> renders the blob into el, returns the node
     FNO_GLOW.unmount(el)                        -> removes it
     FNO_GLOW.auto()                             -> fills every empty `.empty .big` slot (runs automatically)
   Palette (from refs): espresso #1a1410, burnt orange #c8641e, amber #f2b46b, cream #f6e7cf, slate #8fa3ad. */
(function () {
  if (window.FNO_GLOW) return;
  var CSS = "" +
    ".fg-wrap{position:relative;display:flex;align-items:center;justify-content:center;margin:0 auto 22px;width:var(--fg-s,148px);height:calc(var(--fg-s,148px)*1.18)}" +
    ".fg-halo{position:absolute;inset:-18%;border-radius:50%;background:radial-gradient(closest-side,rgba(242,180,107,.38),rgba(200,100,30,.12) 60%,transparent);filter:blur(18px);animation:fg-breathe 6s ease-in-out infinite}" +
    ".fg-blob{position:relative;width:100%;height:100%;border-radius:34%/30%;overflow:hidden;isolation:isolate;" +
      "background:#f6e7cf;box-shadow:0 0 0 1px rgba(255,240,220,.06),0 18px 50px -10px rgba(200,100,30,.45),0 0 70px -6px rgba(242,180,107,.35);" +
      "animation:fg-float 9s ease-in-out infinite}" +
    ".fg-blob i{position:absolute;border-radius:50%;filter:blur(22px);will-change:transform}" +
    ".fg-blob .a{width:120%;height:85%;left:-25%;top:-28%;background:radial-gradient(closest-side,#1a1410 30%,#3a2416 70%,transparent);animation:fg-a 11s ease-in-out infinite}" +
    ".fg-blob .b{width:55%;height:95%;left:-22%;top:-5%;background:radial-gradient(closest-side,#c8641e,rgba(200,100,30,0) 75%);animation:fg-b 13s ease-in-out infinite}" +
    ".fg-blob .c{width:75%;height:70%;right:-30%;top:-22%;background:radial-gradient(closest-side,#8fa3ad,rgba(143,163,173,0) 75%);opacity:.85;animation:fg-c 10s ease-in-out infinite}" +
    ".fg-blob .d{width:130%;height:80%;left:-15%;bottom:-38%;background:radial-gradient(closest-side,#fbe9c8,#f2b46b 55%,rgba(242,180,107,0) 80%);animation:fg-d 12s ease-in-out infinite}" +
    ".fg-grain{position:absolute;inset:0;opacity:.22;mix-blend-mode:overlay;pointer-events:none;background-image:url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")}" +
    ".fg-label{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:2;color:#fff;font:600 15px/1 Inter,-apple-system,system-ui,sans-serif;letter-spacing:.2px;text-shadow:0 1px 10px rgba(26,20,16,.35)}" +
    ".fg-wrap.fg-loading .fg-blob{animation:fg-float 9s ease-in-out infinite,fg-pulse 2.4s ease-in-out infinite}" +
    ".fg-wrap.fg-loading .fg-blob i{animation-duration:4s,4s}" +
    "@keyframes fg-float{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-6px) rotate(-1.2deg)}}" +
    "@keyframes fg-breathe{0%,100%{opacity:.75;transform:scale(1)}50%{opacity:1;transform:scale(1.06)}}" +
    "@keyframes fg-pulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.14)}}" +
    "@keyframes fg-a{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(12%,6%) scale(1.08)}}" +
    "@keyframes fg-b{0%,100%{transform:translate(0,0)}50%{transform:translate(8%,-10%)}}" +
    "@keyframes fg-c{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(-12%,10%) scale(.9)}}" +
    "@keyframes fg-d{0%,100%{transform:translate(0,0)}50%{transform:translate(-6%,-8%)}}" +
    "@media (prefers-reduced-motion:reduce){.fg-wrap *{animation:none!important}}";

  function style() {
    if (document.getElementById("fg-style")) return;
    var s = document.createElement("style");
    s.id = "fg-style";
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function mount(el, o) {
    if (!el) return null;
    o = o || {};
    style();
    var w = document.createElement("div");
    w.className = "fg-wrap" + (o.loading ? " fg-loading" : "");
    if (o.size) w.style.setProperty("--fg-s", typeof o.size === "number" ? o.size + "px" : o.size);
    w.innerHTML = '<div class="fg-halo"></div><div class="fg-blob"><i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i><div class="fg-grain"></div></div>' +
      (o.label ? '<div class="fg-label"></div>' : "");
    if (o.label) w.querySelector(".fg-label").textContent = o.label;
    el.innerHTML = "";
    el.appendChild(w);
    return w;
  }

  // Fill the empty `.empty .big` slot index.html already renders in every empty state.
  // Loading-ish copy ("Waiting…", "Building…") gets the pulsing variant.
  function auto() {
    var slots = document.querySelectorAll(".empty .big");
    for (var i = 0; i < slots.length; i++) {
      var b = slots[i];
      if (b.firstChild) continue;
      var box = b.closest(".empty");
      var txt = box ? box.textContent : "";
      mount(b, { loading: /waiting|building|loading/i.test(txt), label: "night out" });
    }
  }

  function unmount(el) { if (el) { var w = el.querySelector(".fg-wrap"); if (w) w.remove(); } }

  window.FNO_GLOW = { mount: mount, unmount: unmount, auto: auto };

  function start() {
    style();
    auto();
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () { pending = false; auto(); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
