/* ==========================================================================
   DIY.kit: the demo kit's building blocks (round3/accessibility.md B-A11Y-3, interaction.md I-B2).
   Every piece is built once and updated in place, so a control the learner just used is never replaced
   (focus stays put, and values can ease instead of jumping).

   const pick = DIY.kit.choice({label: "Pick a word", options: ["cat", "king"], value: "cat", onPick: v=> ...});
     A group of buttons with aria-pressed; Left and Right move between them. pick.el, pick.set(value).
     options may be strings or {value, label, title}.
   const rows = DIY.kit.list(parentEl, {key: item=> item.id, make: item=> node, update: (node, item, i)=> {}});
     rows.set(items): reuses the node of every key it has seen, makes new ones, drops the rest, keeps order.
   ========================================================================== */
(function(){
  const DIY = window.DIY = window.DIY || {};
  function el(tag, cls, text){ const e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; }

  function choice(o){
    const wrap = el("div", o.className || "chips");
    wrap.setAttribute("role", "group");
    if(o.label) wrap.setAttribute("aria-label", o.label);
    const opts = o.options.map(x=> typeof x === "object" ? x : {value: x, label: String(x)});
    let value = o.value;
    const buttons = opts.map(opt=>{
      const b = el("button", o.buttonClass || "chip", opt.label);
      b.type = "button";
      if(opt.title) b.title = opt.title;
      b.addEventListener("click", ()=>{ if(value !== opt.value || o.repeat){ set(opt.value); if(o.onPick) o.onPick(opt.value); } });
      wrap.appendChild(b);
      return b;
    });
    // arrow keys move along the row (Tab still leaves it)
    wrap.addEventListener("keydown", e=>{
      if(e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const i = buttons.indexOf(document.activeElement);
      if(i < 0) return;
      e.preventDefault();
      const n = buttons.length, j = (i + (e.key === "ArrowRight" ? 1 : -1) + n) % n;
      buttons[j].focus();
    });
    function set(v){
      value = v;
      opts.forEach((opt, i)=>{
        const on = opt.value === v;
        buttons[i].setAttribute("aria-pressed", String(on));
        buttons[i].classList.toggle("active", on);
      });
    }
    set(value);
    return {el: wrap, set, get value(){ return value; }, buttons};
  }

  function list(parent, o){
    const nodes = new Map();
    function set(items){
      const seen = new Set();
      items.forEach((item, i)=>{
        const k = o.key(item, i);
        seen.add(k);
        let node = nodes.get(k);
        if(!node){ node = o.make(item, i); nodes.set(k, node); }
        if(o.update) o.update(node, item, i);
        if(parent.children[i] !== node) parent.insertBefore(node, parent.children[i] || null);
      });
      nodes.forEach((node, k)=>{ if(!seen.has(k)){ node.remove(); nodes.delete(k); } });
    }
    return {set};
  }

  /* The build's typography (build_site.smart) for text a demo writes at runtime: curly quotes and apostrophes,
     ellipses, en dashes in numeric ranges, true minus. Only prose-like parts of a demo get it (descriptions,
     captions, hints, status lines), never tokens, data, inputs or the transcript. */
  function smart(t){
    return t.replace(/\.\.\./g, "\u2026")
      .replace(/(?<=\d)-(?=\d)/g, "\u2013")
      .replace(/(?<![\w\-\u2013])-(?=\d)/g, "\u2212")
      .replace(/(?<=[A-Za-z])'(?=[A-Za-z])/g, "\u2019")
      .replace(/(^|[\s(\[])'(?=(?:em|til|cause|n|tis|twas)\b|\d0s)/g, "$1\u2019")
      .replace(/(^|[\s(\[\u201c\u2013/])'/g, "$1\u2018")
      .replace(/'/g, "\u2019")
      .replace(/(^|[\s(\[\u2018\u2013/])"/g, "$1\u201c")
      .replace(/"/g, "\u201d");
  }
  const PROSE = ".pg-note, .pl-detail, .am-about, .embed-caption, .fig-caption, .hint-text, .verdict, .pg-label, .attn-readout, .sft-status, .dpo-done, .rc-live, [data-prose]";
  const RAW = "code, pre, kbd, samp, .tok, .token-chip, input, textarea, [data-raw]";
  function smartIn(root){
    root.querySelectorAll(PROSE).forEach(el=>{
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for(let n = w.nextNode(); n; n = w.nextNode()){
        if(n.parentElement.closest(RAW)) continue;
        const s = smart(n.textContent);
        if(s !== n.textContent) n.textContent = s;
      }
    });
  }
  // keep a demo's prose smart as it updates in place (smart() is idempotent, so its own writes settle at once)
  function watchProse(root, signal){
    smartIn(root);
    let queued = false;
    const mo = new MutationObserver(()=>{ if(queued) return; queued = true; queueMicrotask(()=>{ queued = false; smartIn(root); }); });
    mo.observe(root, {subtree: true, childList: true, characterData: true});
    if(signal) signal.addEventListener("abort", ()=> mo.disconnect(), {once: true});
  }

  DIY.kit = {choice, list, smart, watchProse};
})();
