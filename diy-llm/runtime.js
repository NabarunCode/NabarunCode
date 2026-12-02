/* ==========================================================================
   DIY.runtime: the life of every demo on a page.
   - defineDemo(name, def): def.mount(el, ctx) builds the demo once and may return an instance with
     optional hooks: pause(reason), resume(), getState(), setState(s), resize(width), dispose().
   - mountAll(root): each [data-widget] mounts when it comes within about a screen of the viewport
     (lazy), with its last known height reserved so the page never jumps. A keyboard user tabbing
     into a demo that hasn't mounted yet mounts it on the spot.
   - A mounted demo that is fully scrolled away, or whose tab is hidden, gets pause("offscreen") or
     pause("hidden"). The runtime never resumes it: the learner presses Resume.
   - disposeAll() runs before the page changes: it saves each demo's getState() for this visit
     (sessionStorage), aborts ctx.signal (which removes every listener registered with it), and calls
     dispose(). Coming back to the page restores the saved state through setState().
   - A demo that throws while mounting shows a short message instead of breaking the page.
   ========================================================================== */
(function(){
  const DIY = window.DIY = window.DIY || {};
  DIY.qa = DIY.qa || {renders: 0};
  DIY.qa.shifts = DIY.qa.shifts || [];
  DIY.qa.errors = DIY.qa.errors || [];
  const defs = new Map();
  let live = [];                 // {el, id, name, inst, ctrl, ro}
  let lazyIO = null, visIO = null;
  const reduced = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : {matches:false};
  DIY.reduced = reduced;

  // A slider's filled track on touch screens reads --fill (styles.css). It follows the value however it
  // changes: the learner dragging, or a demo setting .value itself (a run moving the knobs, Reset, restore).
  function setFill(el){ const min = +el.min || 0, max = el.max === "" ? 100 : +el.max; el.style.setProperty("--fill", ((+el.value - min) / ((max - min) || 1) * 100) + "%"); }
  const valueProp = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  Object.defineProperty(HTMLInputElement.prototype, "value", {configurable: true, enumerable: valueProp.enumerable,
    get(){ return valueProp.get.call(this); },
    set(v){ valueProp.set.call(this, v); if(this.type === "range") setFill(this); }});
  document.addEventListener("input", e=>{ if(e.target.type === "range") setFill(e.target); }, true);
  DIY.setFill = setFill;

  function defineDemo(name, def){ defs.set(name, typeof def === "function" ? {mount: def} : def); }

  // Data a demo needs that most pages don't (the GloVe vectors): loaded once, on the first mount that asks for it,
  // by script injection so it also works from file://. A demo declares it with defineDemo(name, {mount, needs}).
  const VERSION = ((document.currentScript && document.currentScript.src) || "").split("?")[1] || "";
  const deps = {};
  function defineDep(name, d){ deps[name] = Object.assign({loaded: false}, d); }
  function loadDep(name){
    const d = deps[name];
    if(!d) return Promise.reject(new Error("unknown dependency " + name));
    if(d.promise) return d.promise;
    const done = ()=>{ if(!d.loaded){ d.loaded = true; if(d.init) d.init(); } };
    if(d.ready && d.ready()){ done(); return d.promise = Promise.resolve(); }
    return d.promise = new Promise((resolve, reject)=>{
      const s = document.createElement("script");
      s.src = d.src + (VERSION ? "?" + VERSION : "");
      s.onload = ()=>{ done(); resolve(); };
      s.onerror = ()=>{ d.promise = null; reject(new Error("could not load " + d.src)); };
      document.head.appendChild(s);
    });
  }

  function keyFor(el){ return (location.hash.replace(/^#/, "").split("/")[0] || "welcome") + "/" + (el.id || el.getAttribute("data-widget")); }

  function mountOne(el){
    if(el.__diyMounted) return;
    el.__diyMounted = true;
    if(lazyIO) lazyIO.unobserve(el);
    const name = el.getAttribute("data-widget");
    const def = defs.get(name);
    if(!def) return;
    // not everything it needs is here yet: hold the reserved space with a quiet placeholder, load, then mount
    if(def.needs && !def.needs.every(n=> deps[n] && deps[n].loaded)){
      const hadFocus = el.contains(document.activeElement);
      el.querySelectorAll(".demo-stub").forEach(s=> s.remove());
      const wait = document.createElement("div");
      wait.className = "pg-body demo-loading"; wait.textContent = "Loading\u2026";
      el.appendChild(wait);
      Promise.all(def.needs.map(loadDep)).then(()=>{
        if(!el.isConnected) return;
        wait.remove(); el.__diyMounted = false; mountOne(el);
        const first = hadFocus && el.querySelector("button:not([disabled]), input, select, textarea, a[href]");
        if(first) first.focus();
      }).catch(err=>{
        console.error(err); DIY.qa.errors.push(name + ": " + err.message);
        wait.textContent = "This demo failed to load. Reload the page to try again.";
        wait.classList.add("demo-error");
      });
      return;
    }
    const id = keyFor(el);
    const ctrl = new AbortController();
    const ctx = {
      id, signal: ctrl.signal,
      saved: DIY.store ? DIY.store.session.get("demo:" + id, null) : null,
      reducedMotion: reduced.matches,
      get width(){ return el.clientWidth; },
      get rem(){ return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16; },
      announce(text){ const s = el.querySelector("[role=status]"); if(s) s.textContent = text; },
    };
    let inst = null;
    // the runtime reserves height through its own variable, so a demo's own min-height is never touched
    const reserved = parseFloat(el.style.getPropertyValue("--reserve")) || 0;
    try{
      el.querySelectorAll(".demo-stub").forEach(s=> s.remove());
      inst = def.mount(el, ctx) || null;
      el.querySelectorAll("input[type=range]").forEach(setFill);
      if(DIY.kit) DIY.kit.watchProse(el, ctrl.signal);   // curly quotes and real dashes in the demo's prose
      if(inst && ctx.saved != null && typeof inst.setState === "function"){
        try{ inst.setState(ctx.saved); }catch(e){ console.error("setState failed:", name, e); }
      }
    }catch(err){
      console.error("Demo failed:", name, err);
      DIY.qa.errors.push(name + ": " + (err && err.message));
      el.innerHTML = "";
      el.appendChild(Object.assign(document.createElement("div"), {className: "pg-body demo-error",
        textContent: "This demo failed to load. Reload the page to try again."}));
    }
    // release the reserved height on the next frame, measure, and log any jump (batched with the other demos
    // mounted this frame: all releases, then all reads, so the page lays out once)
    queueRelease({el, id, reserved});
    // the first width comes from the observer's own first call (reading it here would force a layout per mount)
    let w0 = el.clientWidth;
    const ro = window.ResizeObserver ? new ResizeObserver(()=>{
      const w = el.clientWidth;
      if(Math.abs(w - w0) > 1){ w0 = w; if(inst && inst.resize) try{ inst.resize(w); }catch(e){ console.error(e); } }
    }) : null;
    if(ro) ro.observe(el);
    fitTitleLevel(el);
    const rec = {el, id, name, inst, ctrl, ro, offscreen: false};
    live.push(rec);
    if(visIO) visIO.observe(el);
  }

  // The demo code (run engine, chart kit, demo kit, the demos) is only needed on pages with demos: it loads, in
  // order, the first time a page has one. Welcome and plain reading pages never parse it.
  const BUNDLE = ["runengine.js", "chartkit.js", "kit.js", "widgets.js"];
  let bundle = null;
  function loadBundle(){
    if(bundle) return bundle;
    // all four download at once and still run in order (async=false), so a slow link waits one round trip, not four
    return bundle = Promise.all(BUNDLE.map(src=> new Promise((resolve, reject)=>{
      const s = document.createElement("script");
      s.async = false;
      s.src = src + (VERSION ? "?" + VERSION : "");
      s.onload = resolve; s.onerror = ()=> reject(new Error("could not load " + src));
      document.head.appendChild(s);
    })));
  }
  let pending = Promise.resolve();
  // returns a promise that settles once every demo on the page has been set up (app.js waits for it)
  // A demo's title is a heading one level under the heading before it in the page (round3 accessibility C-A11Y-1):
  // an h2 when the demo sits right under the page title, otherwise an h3. Other demos' titles don't count.
  function fitTitleLevel(el){
    const t = el.querySelector(".pg-label, .fig-title");
    if(!t || !/^H[1-6]$/.test(t.tagName)) return;
    let prev = 1;
    for(const hd of document.querySelectorAll("#content :is(h1, h2, h3)")){
      if(hd.closest("[data-widget]")) continue;
      if(hd.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) prev = +hd.tagName[1]; else break;
    }
    const want = "H" + Math.min(prev + 1, 3);
    if(t.tagName === want) return;
    const n = document.createElement(want);
    for(const a of t.attributes) n.setAttribute(a.name, a.value);
    while(t.firstChild) n.appendChild(t.firstChild);
    t.replaceWith(n);
  }
  let releaseQ = [];
  function queueRelease(rec){
    if(!releaseQ.length) requestAnimationFrame(()=>{
      const q = releaseQ; releaseQ = [];
      q.forEach(r=> r.el.style.removeProperty("--reserve"));
      q.forEach(({el, id, reserved})=>{
        const hgt = el.offsetHeight;
        if(reserved && Math.abs(hgt - reserved) > 2) DIY.qa.shifts.push({id, reserved, actual: hgt});
        try{ if(DIY.store && hgt) DIY.store.session.set("h:" + id, hgt); }catch(e){}
      });
    });
    releaseQ.push(rec);
  }
  function mountAll(root){
    if(!root.querySelector("[data-widget]")) return pending = Promise.resolve();
    if(window.WIDGETS_READY) return pending = mountAllNow(root);
    return pending = loadBundle().then(()=> root.isConnected ? mountAllNow(root) : null).catch(err=>{
      console.error(err); DIY.qa.errors.push(err.message);
      root.querySelectorAll("[data-widget]").forEach(el=>{ el.textContent = "This demo failed to load. Reload the page to try again."; el.classList.add("demo-error"); });
    });
  }
  function mountAllNow(root){
    const els = [...root.querySelectorAll("[data-widget]")];
    // ?eager mounts everything at once. Automated browsers (navigator.webdriver) do too, so the QA suite
    // sees every demo without scrolling; ?lazy forces lazy mounting there, for the tests of lazy mounting.
    const q = new URLSearchParams(location.search);
    const eager = q.has("eager") || !("IntersectionObserver" in window) || (navigator.webdriver && !q.has("lazy"));
    visIO = ("IntersectionObserver" in window) ? new IntersectionObserver(entries=>{
      entries.forEach(e=>{
        const rec = live.find(r=> r.el === e.target);
        if(!rec) return;
        // an entry can arrive late on a busy page (the first one says "off screen" from before the reader
        // scrolled to the demo and pressed Train), so check where the demo is now before pausing it
        const r = e.target.getBoundingClientRect();
        rec.offscreen = !e.isIntersecting && (r.bottom <= 0 || r.top >= window.innerHeight);
        if(rec.offscreen && rec.inst && rec.inst.pause) try{ rec.inst.pause("offscreen"); }catch(x){ console.error(x); }
      });
    }, {threshold: 0}) : null;
    lazyIO = eager ? null : new IntersectionObserver(entries=>{
      entries.forEach(e=>{ if(e.isIntersecting) mountOne(e.target); });
    }, {rootMargin: "150% 0px"});
    // demos on or near the first screen mount now, before the first paint (mounting them later would push the
    // text below them down); the rest wait until the reader comes within about a screen and a half of them
    const top0 = root.getBoundingClientRect().top, near = window.innerHeight * 2.5;
    // titles and reserved heights first, then every position in one read: reading a position after each mount
    // forced a fresh layout per demo (most of a chapter's first-frame time)
    els.forEach(el=>{
      fitTitleLevel(el);
      const h = DIY.store ? DIY.store.session.get("h:" + keyFor(el), 0) : 0;
      const def = defs.get(el.getAttribute("data-widget"));
      const reserve = h || (def && def.height) || 0;
      if(reserve) el.style.setProperty("--reserve", reserve + "px");
    });
    const tops = eager ? null : els.map(el=> el.getBoundingClientRect().top - top0);
    // the first screen mounts before the first paint; the rest of the near zone right after it (below the fold,
    // so nothing the reader sees moves), and pending covers both, so a jump or a Back restore waits for them
    const first = window.innerHeight * 1.1, later = [];
    els.forEach((el, i)=>{
      if(eager || tops[i] < first){ mountOne(el); return; }
      if(tops[i] < near){ later.push(el); return; }
      // a keyboard user can't skip a demo that hasn't mounted: tabbing to it mounts it and moves on inside
      const stub = document.createElement("button");
      stub.type = "button"; stub.className = "demo-stub";
      stub.textContent = "Open demo: " + (el.getAttribute("data-title") || el.getAttribute("data-label") || "interactive demo");
      stub.addEventListener("focus", ()=>{
        mountOne(el);
        const first = el.querySelector("button:not([disabled]), input, select, textarea, a[href], [tabindex]:not([tabindex='-1'])");
        if(first) first.focus();
      });
      el.appendChild(stub);
      lazyIO.observe(el);
    });
    if(!later.length) return Promise.resolve();
    return new Promise(res=> requestAnimationFrame(()=> setTimeout(()=>{
      later.forEach(el=>{ if(el.isConnected) mountOne(el); }); res();
    })));
  }

  function disposeAll(){
    live.forEach(rec=>{
      try{ if(rec.inst && rec.inst.getState && DIY.store) DIY.store.session.set("demo:" + rec.id, rec.inst.getState()); }catch(e){ console.error(e); }
      try{ if(rec.inst && rec.inst.pause) rec.inst.pause("dispose"); }catch(e){}
      rec.ctrl.abort();
      try{ if(rec.inst && rec.inst.dispose) rec.inst.dispose(); }catch(e){ console.error(e); }
      if(rec.ro) rec.ro.disconnect();
    });
    live = [];
    if(lazyIO){ lazyIO.disconnect(); lazyIO = null; }
    if(visIO){ visIO.disconnect(); visIO = null; }
  }

  // a hidden tab pauses whatever is running; coming back never restarts it
  document.addEventListener("visibilitychange", ()=>{
    if(document.visibilityState === "hidden") live.forEach(r=>{ if(r.inst && r.inst.pause) try{ r.inst.pause("hidden"); }catch(e){} });
  });

  DIY.runtime = {defineDemo, defineDep, loadDep, mountAll, disposeAll, mountOne, loadBundle, get pending(){ return pending; }, get live(){ return live.slice(); }};
  window.defineDemo = defineDemo;

  /* h(tag, attrs, ...kids): the one small DOM builder the app and every demo use. */
  function h(tag, attrs, ...kids){
    const el = document.createElement(tag);
    if(attrs) for(const k in attrs){
      if(attrs[k] == null || attrs[k] === false) continue; // absent, not the string "null"
      if(k === "class") el.className = attrs[k];
      else if(k === "html") el.innerHTML = attrs[k];
      else if(k.startsWith("on")) el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    }
    for(const kid of kids.flat(Infinity)){
      if(kid == null) continue;
      const isNode = kid instanceof Node;
      el.appendChild(isNode ? kid : document.createTextNode(String(kid)));
    }
    if(tag === "input" && el.type === "range" && DIY.setFill) DIY.setFill(el);   // the touch slider's filled track
    return el;
  }
  window.h = h;
  // QA: mount every demo on the page now (lazy mounting otherwise waits for scrolling)
  DIY.qa.mountAll = ()=> document.querySelectorAll("#content [data-widget]").forEach(mountOne);
})();
