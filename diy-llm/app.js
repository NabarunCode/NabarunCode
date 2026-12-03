/* ==========================================================================
   App shell: sidebar nav, routing (hash-based), rendering, widget mounting.
   ========================================================================== */

const CHAPTER_DESCRIPTIONS = {
  welcome: "Start here.",
  introduction: "Why build a language model yourself.",
  "what-is-an-lm": "Next-token prediction, n-grams, RNNs and the transformer leap.",
  tokenization: "Turning text into the pieces a model can read.",
  embeddings: "Turning token IDs into meaningful vectors.",
  "anatomy-of-a-transformer": "The block, attention, the MLP and how big models get.",
  "training-data": "Where the text comes from, and how it’s cleaned.",
  "how-models-learn": "Parameters, loss, gradient descent and backpropagation.",
  "how-models-learn-behavior": "Supervised fine-tuning and preference tuning.",
  "project-setup": "Choosing your checkpoint’s shape.",
  "base-models": "Starting from someone else’s pre-training.",
  "pretraining-data": "Choosing what your model reads first.",
  pretraining: "Watching a model learn from scratch.",
  sampling: "Temperature, top-k, top-p and min-p.",
  "fine-tuning-data": "Choosing demonstrations for supervised fine-tuning.",
  "supervised-fine-tuning": "Running the fine-tuning pass.",
  "direct-preference-optimization": "Teaching taste from comparisons.",
  chat: "Three stages, one prompt, side by side."
};

let currentChapter = "welcome";
let currentSection = null;

/* Per-chapter sidebar icons: {svg path fragment, color}. Simple line/duotone glyphs, no external icon set. */
const CHAPTER_ICON = {
  "welcome": {color:"#7aa2ff", svg:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/>'},
  "introduction": {color:"#ff9d7a", svg:'<path d="M6 3v18M6 4h12l-2.2 4L18 12H6" fill="none" stroke-width="1.8" stroke-linejoin="round"/>'},
  "what-is-an-lm": {color:"#ffb35a", svg:'<path d="M12 3a6 6 0 00-3.2 11.1c.6.5.9 1.2.9 2v.4h4.6v-.4c0-.8.3-1.5.9-2A6 6 0 0012 3z" fill="none" stroke-width="1.6"/><path d="M10 19.5h4M10.6 21h2.8" fill="none" stroke-width="1.6"/>'},
  "tokenization": {color:"#ff9d7a", text:"Abc"},
  "embeddings": {color:"#c98aff", svg:'<circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><circle cx="12" cy="6" r="2"/><path d="M7.4 16.8L11 7.6M16.6 16.8L13 7.6M8 18h8" fill="none" stroke-width="1.3"/>'},
  "anatomy-of-a-transformer": {color:"#3fd6c4", svg:'<path d="M12 3l8 4-8 4-8-4 8-4z" fill="none" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4" fill="none" stroke-width="1.6" stroke-linejoin="round"/>'},
  "training-data": {color:"#6fa8ff", svg:'<rect x="4" y="13" width="4" height="7" rx="1"/><rect x="10" y="8" width="4" height="12" rx="1"/><rect x="16" y="4" width="4" height="16" rx="1"/>'},
  "how-models-learn": {color:"#5fce8f", svg:'<path d="M3 17l6-6 4 4 8-9" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 6h6v6" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'},
  "how-models-learn-behavior": {color:"#3fbfc4", svg:'<path d="M12 4L2 9l10 5 8-4.3V15" fill="none" stroke-width="1.6" stroke-linejoin="round"/><path d="M6 11.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5" fill="none" stroke-width="1.6"/>'},
  "project-setup": {color:"#6fa8ff", svg:'<rect x="5" y="5" width="14" height="16" rx="2" fill="none" stroke-width="1.6"/><rect x="9" y="3" width="6" height="4" rx="1" fill="none" stroke-width="1.6"/><path d="M9 12h6M9 16h4" fill="none" stroke-width="1.6" stroke-linecap="round"/>'},
  "base-models": {color:"#6fa8ff", svg:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" fill="none" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 7.5L12 12l8-4.5M12 12v9" fill="none" stroke-width="1.6"/>'},
  "pretraining-data": {color:"#3fd6c4", svg:'<path d="M7 17a4 4 0 01-.6-7.9A5.5 5.5 0 0117 9.5 4 4 0 0117 17H7z" fill="none" stroke-width="1.5"/><path d="M12 12v6M9.5 15.5L12 18l2.5-2.5" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'},
  "pretraining": {color:"#e08fff", svg:'<circle cx="9" cy="12" r="5.5" fill="none" stroke-width="1.5"/><circle cx="15" cy="12" r="5.5" fill="none" stroke-width="1.5"/>'},
  "sampling": {color:"#6fa8ff", svg:'<rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke-width="1.6"/><circle cx="8.5" cy="8.5" r="1.3"/><circle cx="15.5" cy="8.5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="8.5" cy="15.5" r="1.3"/><circle cx="15.5" cy="15.5" r="1.3"/>'},
  "fine-tuning-data": {color:"#6fa8ff", svg:'<circle cx="5" cy="7" r="1.4"/><circle cx="5" cy="12" r="1.4"/><circle cx="5" cy="17" r="1.4"/><path d="M9 7h11M9 12h11M9 17h7" fill="none" stroke-width="1.7" stroke-linecap="round"/>'},
  "supervised-fine-tuning": {color:"#6fa8ff", svg:'<path d="M12 4L2 9l10 5 10-5-10-5z" fill="none" stroke-width="1.6" stroke-linejoin="round"/><path d="M6 11.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5" fill="none" stroke-width="1.6"/>'},
  "direct-preference-optimization": {color:"#6fa8ff", svg:'<path d="M8 21V10M3 12v7a2 2 0 002 2h10.5a2 2 0 002-1.6l1.3-6A2 2 0 0016.8 11H13l.7-4.3A1.8 1.8 0 0012 4.6L8 10" fill="none" stroke-width="1.5" stroke-linejoin="round"/>'},
  "chat": {color:"#6fa8ff", svg:'<path d="M4 5h16v11H9l-4 4v-4H4V5z" fill="none" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.5" cy="10.3" r="0.9"/><circle cx="12" cy="10.3" r="0.9"/><circle cx="15.5" cy="10.3" r="0.9"/>'},
  "recap": {color:"#3fbf7f", svg:'<path d="M4 6h11M4 12h11M4 18h7" fill="none" stroke-width="1.9" stroke-linecap="round"/><path d="M15 15l4 3-4 3" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'},
  "glossary": {color:"#7aa2ff", svg:'<path d="M5 4h11a2 2 0 012 2v14H7a2 2 0 01-2-2V4z M5 18a2 2 0 012-2h11" fill="none" stroke-width="1.7" stroke-linejoin="round"/><path d="M9 8h5M9 11h3" fill="none" stroke-width="1.7" stroke-linecap="round"/>'},
  "acknowledgements": {color:"#e0607e", svg:'<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="none" stroke-width="1.8" stroke-linejoin="round"/>'},
};
function partColor(cid){
  const i = PARTS.findIndex(p=> p.chapters.includes(cid));
  const id = i >= 0 ? PARTS[i].id : "";
  return /^part\d$/.test(id) ? `var(--part-${id.slice(4)})` : "var(--part-0)";
}
function chapterIconEl(cid){
  const spec = CHAPTER_ICON[cid];
  if(!spec) return h("span",{class:"num", "aria-hidden":"true"}, "•");
  if(spec.text){
    return h("span",{class:"nav-icon", "aria-hidden":"true", style:`--ic:${partColor(cid)};font-weight:800;font-size:0.7059rem;font-style:italic;`}, h("span",{}, spec.text));
  }
  const span = h("span",{class:"nav-icon", "aria-hidden":"true", style:`--ic:${partColor(cid)};`});
  span.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" stroke="currentColor">${spec.svg}</svg>`;
  return span;
}

/* Storage goes through DIY.store (store.js): versioned keys, safe when storage is blocked. */
const DIY = window.DIY = window.DIY || {};
const asArray = v => Array.isArray(v) ? v : [];
const asObject = v => (v && typeof v === "object" && !Array.isArray(v)) ? v : {};
const collapsedParts = new Set(asArray(DIY.store.get("parts-collapsed", [])).filter(x=> typeof x === "string"));
function saveCollapsedParts(){ DIY.store.set("parts-collapsed", [...collapsedParts]); }

// read pages: {"cid/sec": time first read}
let readTimes = asObject(DIY.store.get("read", {}));
const completedSections = new Set(Object.keys(readTimes));
function saveCompleted(){
  completedSections.forEach(k=>{ if(!(k in readTimes)) readTimes[k] = Date.now(); });
  DIY.store.set("read", readTimes);
}
// another tab read a page: show it here too
DIY.store.on("read", v=>{ readTimes = asObject(v); completedSections.clear(); Object.keys(readTimes).forEach(k=> completedSections.add(k)); updateReadMarks(); });
// A page counts as read once you reach its end (the bottom Next/Previous bar scrolls into
// view) or move on with Next. No button to remember.
function markRead(cid, sec){
  const key = `${cid}/${sec}`;
  if(completedSections.has(key)) return;
  completedSections.add(key);
  saveCompleted();
  updateReadMarks();
}
function isChapterRead(cid){ return CHAPTERS[cid].sections.every(s=> completedSections.has(`${cid}/${s.id}`)); }
function chapterFraction(cid){ const s = CHAPTERS[cid].sections; return s.filter(x=> completedSections.has(`${cid}/${x.id}`)).length / s.length; }
function updateReadMarks(){
  document.querySelectorAll(".nav-chapter").forEach(b=>{
    const cid = b.getAttribute("data-chapter"), f = chapterFraction(cid);
    b.classList.toggle("read", f === 1);
    b.classList.toggle("partial", f > 0 && f < 1);
    b.style.setProperty("--p", f.toFixed(3));
    const chk = isChecked(cid), star = b.querySelector(".nav-checked");
    if(star) star.hidden = !chk;
    const say = b.querySelector(".nav-state");   // a screen reader hears ", read" or ", half read" with the title
    if(say) say.textContent = (f === 1 ? ", read" : f > 0 ? ", partly read" : "") + (chk && star ? ", quick check answered" : "");
  });
  document.querySelectorAll(".nav-section").forEach(b=>{
    const cid = b.closest("[data-chapter-sections]").getAttribute("data-chapter-sections");
    const read = completedSections.has(`${cid}/${b.getAttribute("data-section")}`);
    b.classList.toggle("read", read);
    const say = b.querySelector(".nav-state"); if(say) say.textContent = read ? ", read" : "";
  });
  // a section's quiet "Next section" link carries a small check once that section is read
  document.querySelectorAll(".next-section[data-sec]").forEach(n=> n.classList.toggle("read", completedSections.has(`${currentChapter}/${n.dataset.sec}`)));
  // Progress counts chapters, the way the course is numbered: "9 of 16"
  const nums = Object.keys(CHAPTER_NUMBERS);
  const n = nums.filter(isChapterRead).length;
  const el = document.getElementById("readBar");
  if(el){
    // tooltip: the share of sections read; at 16 of 16 the label says Finished and the tooltip gives the date
    const secs = nums.reduce((a, c)=> a + CHAPTERS[c].sections.length, 0);
    const secRead = nums.reduce((a, c)=> a + CHAPTERS[c].sections.filter(x=> completedSections.has(`${c}/${x.id}`)).length, 0);
    const fin = n === nums.length ? finishedAt() : null;
    el.innerHTML = "";
    el.setAttribute("role", "progressbar"); el.setAttribute("aria-valuemin", "0"); el.setAttribute("aria-valuemax", String(nums.length));
    el.setAttribute("aria-valuenow", String(n)); el.setAttribute("aria-valuetext", `${n} of ${nums.length} chapters read`);
    el.setAttribute("aria-label", "Progress");
    el.title = n === nums.length && Number.isFinite(fin) ? `Finished ${fmtDay(fin)}` : `${Math.round(secRead / secs * 100)}% · ${secRead} of ${secs} sections`;
    el.appendChild(h("div",{class:"read-count-text", "aria-hidden":"true"}, h("span",{}, "Progress"),
      h("strong",{}, n === nums.length ? "Finished" : `${n} of ${nums.length} chapters`)));
    el.appendChild(h("div",{class:"read-count-track", "aria-hidden":"true"}, h("div",{class:"read-count-fill", style:`width:${(n / nums.length * 100).toFixed(1)}%`})));
  }
  if(typeof paintModelCard === "function") paintModelCard();
  // "Completed" marks on the open page appear the moment it counts as read
  const done = CHAPTERS[currentChapter] && isChapterRead(currentChapter);
  document.querySelectorAll(".done-flag:not(.checked-flag)").forEach(f=> f.hidden = !done);
  document.querySelectorAll(".part-end").forEach(f=> f.hidden = !done);
}
const DONE_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M4.8 8.3l2.1 2.1 4.3-4.6" fill="none" stroke="var(--bg-elev)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/* Term definitions (round3 learning E-7, a11y E-A11Y-3): a keyTerm is a button. Hover (after 300 ms), focus or a tap
   opens a small popover with the definition and a link to the Glossary; it stays open while the pointer is on the
   term or the popover, and closes on Escape (focus stays on the term), blur or a tap outside. */
const termPop = {el: null, term: null, timer: 0};
function openTerm(btn){
  if(termPop.term === btn) return;
  closeTerm();
  const pop = h("div",{class:"term-pop", id:"term-pop", role:"tooltip"},
    h("p",{}, btn.dataset.def), h("a",{href:`#glossary/term-${btn.dataset.term}`, class:"term-pop-link"}, "Glossary"));
  pop.addEventListener("pointerenter", ()=> clearTimeout(termPop.timer));
  pop.addEventListener("pointerleave", e=>{ if(e.pointerType === "mouse") termPop.timer = setTimeout(closeTerm, 200); });
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect(), w = Math.min(320, window.innerWidth - 32);
  pop.style.width = w + "px";
  const left = Math.max(16, Math.min(window.innerWidth - w - 16, r.left + r.width / 2 - w / 2));
  const below = r.bottom + 8 + pop.offsetHeight < window.innerHeight;
  pop.style.left = left + "px";
  pop.style.top = (below ? r.bottom + 8 : r.top - 8 - pop.offsetHeight) + window.scrollY + "px";
  btn.setAttribute("aria-expanded", "true"); btn.setAttribute("aria-describedby", "term-pop");
  termPop.el = pop; termPop.term = btn; termPop.at = performance.now();
}
function closeTerm(){
  clearTimeout(termPop.timer);
  if(termPop.term){ termPop.term.setAttribute("aria-expanded", "false"); termPop.term.removeAttribute("aria-describedby"); }
  if(termPop.el) termPop.el.remove();
  termPop.el = null; termPop.term = null;
}
document.addEventListener("click", e=>{
  const t = e.target.closest && e.target.closest(".keyterm");
  // a click right after the focus that opened it (the same press) leaves it open; a second click closes it
  if(t){ if(termPop.term === t){ if(performance.now() - termPop.at > 400) closeTerm(); } else openTerm(t); return; }
  if(termPop.el && !termPop.el.contains(e.target)) closeTerm();
});
document.addEventListener("focusin", e=>{
  const t = e.target.closest && e.target.closest(".keyterm");
  if(t) openTerm(t); else if(termPop.el && !termPop.el.contains(e.target)) closeTerm();
});
document.addEventListener("keydown", e=>{ if(e.key === "Escape" && termPop.el){ const t = termPop.term; closeTerm(); if(t) t.focus({preventScroll:true}); } });
document.addEventListener("pointerover", e=>{
  if(e.pointerType !== "mouse") return;
  const t = e.target.closest && e.target.closest(".keyterm");
  if(t){ clearTimeout(termPop.timer); if(termPop.term !== t) termPop.timer = setTimeout(()=> openTerm(t), 300); }
});
document.addEventListener("pointerout", e=>{
  if(e.pointerType !== "mouse") return;
  const t = e.target.closest && e.target.closest(".keyterm");
  if(t && !(e.relatedTarget && (t.contains(e.relatedTarget) || (termPop.el && termPop.el.contains(e.relatedTarget))))){
    clearTimeout(termPop.timer); if(termPop.term === t) termPop.timer = setTimeout(closeTerm, 200); }
});
window.addEventListener("hashchange", closeTerm);

/* Quick checks (round3 learning E-3, a11y E-A11Y-2): three optional questions at a chapter's end. Native radios in a
   fieldset; one pick shows "Right." or "Not quite." and why, and the answer can change. No score, no gate. Once all
   three are answered, a "Checked" chip joins the chapter's eyebrow. Saved in DIY.store "checks". */
const STAR_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1.8l1.8 3.9 4.2.5-3.1 2.9.8 4.2L8 11.2l-3.7 2.1.8-4.2L2 6.2l4.2-.5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
function checksState(){ const c = DIY.store.get("checks", {}); return c && typeof c === "object" && !Array.isArray(c) ? c : {}; }
function isChecked(cid){ const a = (checksState()[cid] || {}).answers || {}; return [0, 1, 2].every(i=> Number.isInteger(a[i])); }
function paintChecked(){ document.querySelectorAll(".checked-flag").forEach(f=> f.hidden = !isChecked(currentChapter)); if(typeof updateReadMarks === "function") updateReadMarks(); }
// the questions live in data/checks.js and load the first time a page has a quick check (they sit at a chapter's end)
DIY.runtime.defineDep("checks", {src: "data/checks.js", ready: ()=> typeof QUICK_CHECKS !== "undefined"});
function mountQuickChecks(root){
  if(!root.querySelector(".quick-check[data-cid]")) return;
  if(typeof QUICK_CHECKS === "undefined"){
    DIY.runtime.loadDep("checks").then(()=>{ if(root.isConnected) mountQuickChecks(root); }).catch(err=> console.error(err));
    return;
  }
  // answers saved before the options were reordered (review 2026-12 LRN-01) are remapped once, by meaning
  { const st = checksState();
    if(st.__v !== 2){
      Object.keys(st).forEach(c=>{ const a = (st[c] || {}).answers, qs = QUICK_CHECKS[c]; if(!a || !qs) return;
        Object.keys(a).forEach(qi=>{ const m = qs[qi] && qs[qi].m; if(m && Number.isInteger(a[qi]) && m[a[qi]] !== undefined) a[qi] = m[a[qi]]; }); });
      st.__v = 2; DIY.store.set("checks", st);
    } }
  root.querySelectorAll(".quick-check[data-cid]").forEach(host=>{
    const cid = host.dataset.cid, qs = QUICK_CHECKS[cid];
    if(!qs || host.childElementCount) return;
    host.appendChild(h("p",{class:"qc-k"}, cid === "recap" ? "Review" : "Quick check", h("span",{class:"qc-sub"}, ` · optional · ${qs.length} questions` + (cid === "recap" ? "" : ", then the one-breath recap"))));
    qs.forEach((q, qi)=>{
      const fb = h("p",{class:"qc-fb", role:"status"});
      const name = `qc-${cid}-${qi}`;
      const fs = h("fieldset",{class:"qc-q"}, h("legend",{html: q.q}));
      let misses = 0;
      const show = (pick, fresh)=>{
        const right = pick === q.a;
        if(fresh && !right) misses++;
        fb.className = "qc-fb " + (right ? "right" : "wrong");
        // the words carry the verdict; the glyph is drawn (no font has to hold it) and green or red is a second channel
        const glyph = right ? '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
          : '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
        fb.innerHTML = `<b>${glyph} ${right ? "Right." : "Not quite."}</b> ${q.why}`;
        // a wrong answer offers the way back to where it's explained (round3 learning E-3)
        if(!right && q.r && CHAPTERS[q.r[0]]){
          const [rc, rs] = q.r, ch = CHAPTERS[rc], sec = rs && ch.sections.find(x=> x.id === rs);
          const label = sec && sec !== ch.sections[0] ? sec.title : (CHAPTER_NUMBERS[rc] && rc !== currentChapter ? `Chapter ${CHAPTER_NUMBERS[rc]}, ${ch.title}` : ch.title);
          fb.append(" ", h("a",{class:"qc-reread", href: hrefFor(rc, rs || ch.sections[0].id), onclick: e=>{ if(rc === currentChapter) sectionLink(e, rc, rs || ch.sections[0].id); }}, `Reread: ${label}`));
        }
        // a second wrong pick shows the right answer, so nobody leaves without it (review 2026-12 UX-10)
        const tell = !right && misses >= 2;
        if(tell){ const ans = document.createElement("span"); ans.innerHTML = q.o[q.a]; const rr = fb.querySelector(".qc-reread"), bits = [" The answer: ", h("b",{class:"qc-answer"}, ans.textContent.replace(/[.!?]$/, "")), ". "]; if(rr) rr.before(...bits); else fb.append(...bits); }
        fs.querySelectorAll("label").forEach((l, i)=>{ l.classList.toggle("picked", i === pick); l.classList.toggle("is-right", (right && i === pick) || (tell && i === q.a)); l.classList.toggle("is-wrong", !right && i === pick); });
      };
      q.o.forEach((o, oi)=>{
        const input = h("input",{type:"radio", name, value: String(oi)});
        input.addEventListener("change", ()=>{
          const st = checksState(); st[cid] = st[cid] || {answers: {}}; st[cid].answers = st[cid].answers || {};
          st[cid].answers[qi] = oi; DIY.store.set("checks", st);
          show(oi, true); paintChecked();
        });
        fs.appendChild(h("label",{class:"qc-opt"}, input, h("span",{html: o})));
      });
      fs.appendChild(fb);
      host.appendChild(fs);
      const saved = ((checksState()[cid] || {}).answers || {})[qi];
      if(Number.isInteger(saved) && saved >= 0 && saved < 3){ fs.querySelectorAll("input")[saved].checked = true; show(saved); fb.removeAttribute("role"); requestAnimationFrame(()=> fb.setAttribute("role", "status")); }
    });
  });
}
function doneFlag(label){
  return h("span",{class:"done-flag", hidden:true, title:"You've reached the end of this page", html:`${DONE_ICON}<span>${label || "Completed"}</span>`});
}
function buildSidebar(){
  const nav = document.getElementById("sidebarNav");
  nav.innerHTML = "";
  PARTS.forEach(part=>{
    let partBody = null;
    if(part.label){
      const collapsed = collapsedParts.has(part.id);
      const partHeader = h("button",{
          class:"part-toggle"+(collapsed?" collapsed":""),
          "aria-expanded": String(!collapsed), title: collapsed ? "Show this part" : "Hide this part",
          "data-part":part.id,
          onclick:()=>{
            if(collapsedParts.has(part.id)) collapsedParts.delete(part.id); else collapsedParts.add(part.id);
            saveCollapsedParts();
            buildSidebar();
            highlightActive();
          }
        },
        h("span",{}, part.label.replace(/^Part [IVX]+:\s*/, "")),
        h("span",{class:"part-chevron", "aria-hidden":"true"})
      );
      nav.appendChild(partHeader);
      partBody = h("div",{class:"part-body", style: collapsed?"display:none;":""});
      nav.appendChild(partBody);
    }
    if(!part.label){
      const name = part.id === "front" ? "Getting started" : part.id === "end" ? "After the course" : null;
      if(name) nav.appendChild(h("div",{class:"nav-label"}, name));
    }
    const target = partBody || nav;
    part.chapters.forEach(cid=>{
      const chapter = CHAPTERS[cid];
      const num = CHAPTER_NUMBERS[cid];
      const group = h("div",{class:"nav-group"});
      // no number in the row (the breadcrumb and eyebrow carry it); it stays available on hover
      const btn = h("a",{class:"nav-chapter" + (num != null ? " counted" : ""), href:hrefFor(cid), "data-chapter":cid, title: num!=null ? `Chapter ${num}` : null},
        chapterIconEl(cid),
        h("span",{class:"nav-title"}, chapter.title, h("span",{class:"sr-only nav-state"})),
        // the quick check answered: a small star chip, not a second tick (round3 learning E-3, CPM decision 13)
        num != null ? h("span",{class:"nav-checked", "aria-hidden":"true", title:"Quick check answered", hidden:true, html:STAR_ICON}) : null,
        num != null ? h("span",{class:"nav-read", "aria-hidden":"true", html:DONE_ICON}) : null
      );
      group.appendChild(btn);
      if(chapter.sections.length>1){
        // one page per chapter: the open chapter lists its h2 sections as jumps within the page
        const secWrap = h("div",{class:"nav-sections", "data-chapter-sections":cid});
        chapter.sections.slice(1).forEach(sec=>{
          secWrap.appendChild(h("a",{class:"nav-section", href:hrefFor(cid, sec.id), "data-section":sec.id,
            onclick:e=> sectionLink(e, cid, sec.id)}, h("span",{class:"nav-dot", "aria-hidden":"true"}),
            h("span",{class:"nav-sec-title", "data-text": sec.title}, h("span",{}, sec.title), h("span",{class:"sr-only nav-state"})),
            (times(cid).sections || {})[sec.id] ? h("span",{class:"nav-sec-time", "aria-hidden":"true"}, `${times(cid).sections[sec.id]} min`) : ""));
        });
        group.appendChild(secWrap);
      }
      target.appendChild(group);
    });
  });
  updateReadMarks();
}

function partIdForChapter(cid){
  const part = PARTS.find(p=>p.chapters.includes(cid));
  return part ? part.id : null;
}

// the faded edge above Progress shows only while more of the list is below it
function fadeSidebar(){
  const sb = document.getElementById("sidebar");
  if(sb) sb.classList.toggle("more-below", sb.scrollTop + sb.clientHeight < sb.scrollHeight - 4);
}
function revealActiveRow(){
  const sb = document.getElementById("sidebar");
  const row = document.querySelector(".nav-section.active") || document.querySelector(".nav-chapter.active");
  if(!sb || !row || sb.scrollHeight <= sb.clientHeight) return;
  const brand = sb.querySelector(".brand"), foot = document.getElementById("readCount");
  const top = (brand ? brand.offsetHeight : 0) + 8, bottom = sb.clientHeight - (foot ? foot.offsetHeight : 0) - 8;
  const r = row.getBoundingClientRect(), s = sb.getBoundingClientRect();
  const y0 = r.top - s.top, y1 = r.bottom - s.top;
  if(y0 < top) sb.scrollTop += y0 - top;
  else if(y1 > bottom) sb.scrollTop += y1 - bottom;
}
function highlightActive(){
  document.querySelectorAll(".nav-chapter").forEach(b=>{
    const on = b.getAttribute("data-chapter")===currentChapter;
    b.classList.toggle("active", on);
    if(on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    b.parentElement.classList.toggle("current", on); // only the open chapter lists its sections
  });
  document.querySelectorAll(".nav-section").forEach(b=>{
    const on = b.getAttribute("data-section")===currentSection && b.closest("[data-chapter-sections]").getAttribute("data-chapter-sections")===currentChapter;
    b.classList.toggle("active", on);
    if(on) b.setAttribute("aria-current", "location"); else b.removeAttribute("aria-current");
  });
  revealActiveRow();
  fadeSidebar();
}

/* Routing: every way to move is a real link to a hash (#cid or #cid/sec). The hashchange listener is
   the only code that renders a page. goto() only sets the hash (used by the arrow keys). */
function hrefFor(cid, sec){
  return "#" + (sec && CHAPTERS[cid].sections.length>1 && sec !== CHAPTERS[cid].sections[0].id ? `${cid}/${sec}` : cid);
}
/* The part-end card and the finish panel fade and slide in once, when 40% of them is in view (round3 interaction
   I-E3). They are visible before that (nothing waits on an observer to be readable); never under reduced motion. */
function riseOnce(els){
  if(!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const io = new IntersectionObserver(es=> es.forEach(e=>{
    if(!e.isIntersecting || e.target.hidden) return;
    e.target.classList.add("rise"); io.unobserve(e.target);
  }), {threshold: 0.4});
  els.forEach(el=> io.observe(el));
}
/* Copy a link to a section or a demo (round3 blogging C-BLG-3, mobile E-MOB-3): a small button at the end of each
   section heading and demo header. It copies the full address and says "Link copied" in a polite status line. The
   button holds only an icon, so the heading's own text is unchanged. */
const LINK_ICON = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M6.8 9.2a2.8 2.8 0 0 0 4 0l2.2-2.2a2.8 2.8 0 0 0-4-4l-.9.9M9.2 6.8a2.8 2.8 0 0 0-4 0L3 9a2.8 2.8 0 0 0 4 4l.9-.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const COPIED_ICON = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
let toastEl = null;
function toast(msg){
  if(!toastEl){ toastEl = h("div",{class:"toast", role:"status"}); document.body.appendChild(toastEl); }
  toastEl.textContent = msg; toastEl.classList.add("show");
  clearTimeout(toastEl._t); toastEl._t = setTimeout(()=> toastEl.classList.remove("show"), 2000);
}
async function copyText(text){
  try{ await navigator.clipboard.writeText(text); return true; }
  catch(e){
    const ta = h("textarea",{class:"sr-only", "aria-hidden":"true"}); ta.value = text; document.body.appendChild(ta); ta.select();
    let ok = false; try{ ok = document.execCommand("copy"); }catch(x){}
    ta.remove(); return ok;
  }
}
// A copied link points at the chapter's share page, so a pasted link previews as that chapter, not as Welcome; the
// page forwards to the section. The base is the canonical address, so arrival junk (?theme, index.html, fbclid) is
// never copied (review 2026-12 PUB-03, ENG-06).
const siteBase = ()=> { const c = document.querySelector('link[rel=canonical]');
  return c ? c.href.replace(/[?#].*$/, "") : location.href.split(/[?#]/)[0].replace(/index\.html$/, ""); };
const absoluteLink = frag=> { const [cid, sec] = frag.split("/");
  return CHAPTERS[cid] && !CHAPTERS[cid].hero ? `${siteBase()}share/${cid}.html${sec ? "#" + sec : ""}` : `${siteBase()}#${frag}`; };
function linkButton(frag, what){
  return h("button",{type:"button", class:"copy-link", "aria-label": `Copy link to this ${what}`, title: "Copy link", html: LINK_ICON,
    onclick: async e=>{ e.preventDefault(); e.stopPropagation(); const b = e.currentTarget;
      const done = await copyText(absoluteLink(frag));
      toast(done ? "Link copied" : "Couldn’t copy. Select the address bar to copy the link.");
      // the button itself says so for two seconds, in words beside a check
      b.innerHTML = (done ? COPIED_ICON : "") + `<span class="copy-link-said">${done ? "Copied" : "Couldn’t copy"}</span>`;
      b.setAttribute("aria-label", done ? "Link copied" : "Couldn’t copy the link"); b.classList.add("copied");
      clearTimeout(b._t); b._t = setTimeout(()=>{ b.innerHTML = LINK_ICON; b.setAttribute("aria-label", `Copy link to this ${what}`); b.classList.remove("copied"); }, 2000); }});
}
DIY.linkButton = linkButton;
function addCopyLinks(root, cid){
  root.querySelectorAll("h2[id], h3[id]").forEach(hd=>{
    if(hd.closest("[data-widget], .quick-check, .finish-panel, .card-gallery, .go-further") || hd.querySelector(".copy-link")) return;
    // a section's h2 carries "h-<section>"; its link is the section's own address
    const sec = hd.id.startsWith("h-") && CHAPTERS[cid].sections.some(x=> x.id === hd.id.slice(2)) ? hd.id.slice(2) : null;
    hd.appendChild(linkButton(sec ? hrefFor(cid, sec).slice(1) : `${cid}/${hd.id}`, "section"));
  });
}
// A link to a section of the chapter on screen scrolls there: no new render, so demos keep running and keep
// their state. It still adds a history entry, so Back returns to where the reader was.
function sectionLink(e, cid, sec){
  if(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // new tab or window: the browser's job
  if(cid !== renderedChapter) return;                                         // another chapter: the router renders it
  e.preventDefault();
  try{ history.replaceState({y: Math.round(window.scrollY)}, ""); history.pushState(null, "", hrefFor(cid, sec)); }catch(x){}
  scrollToSection(sec, true);
}
// Keep a deep-linked target in place while demos and images above it mount and change height (review 2026-12
// UX-03): re-anchor on every resize of #content for up to 2 s, and stop at the reader's first wheel, touch or key.
let unpin = null;
function pinTarget(el, block){
  if(unpin) unpin();
  const content = document.getElementById("content");
  if(!el || !content || !window.ResizeObserver) return;
  let done = false;
  const ro = new ResizeObserver(()=>{ if(!done && el.isConnected) el.scrollIntoView({block}); });
  const stop = ()=>{ if(done) return; done = true; ro.disconnect(); clearTimeout(timer);
    ["wheel", "touchstart", "keydown", "mousedown"].forEach(t=> window.removeEventListener(t, stop, true)); unpin = null; };
  const timer = setTimeout(stop, 2000);
  ["wheel", "touchstart", "keydown", "mousedown"].forEach(t=> window.addEventListener(t, stop, {capture: true, passive: true}));
  ro.observe(content); unpin = stop;
}
// Bring a section's h2 to the top (under the app bar) and give it focus; the chapter's first section is its top.
let spyLock = null;
function scrollToSection(sec, smooth){
  const first = CHAPTERS[currentChapter].sections[0].id;
  const el = sec && sec !== first ? document.getElementById(sec) : null;
  const behavior = smooth && !(DIY.reduced && DIY.reduced.matches) ? "smooth" : "auto";
  spyLock = sec || first;   // the spy follows this jump until the reader scrolls on their own
  jumping = true;
  if(el){ el.scrollIntoView({behavior, block:"start"}); const h2 = el.querySelector("h2"); if(h2) h2.focus({preventScroll:true}); if(behavior === "auto") pinTarget(el, "start"); }
  else { window.scrollTo({top:0, behavior}); const h1 = document.querySelector("#content h1"); if(h1){ h1.setAttribute("tabindex","-1"); h1.focus({preventScroll:true}); } }
  setSection(spyLock);
}
// The reader's own input ends a jump: the spy follows the scroll again, and the phone app bar may step away again
// (a jump or a restored position is not the reader reading down, so it never hides the bar).
let jumping = false;
["wheel","touchstart","keydown","mousedown"].forEach(ev=> window.addEventListener(ev, ()=>{ spyLock = null; jumping = false; }, {passive:true, capture:true}));
// chapters in reading order: what the footer, the breadcrumb arrows and the arrow keys move between
function chapterSequence(){
  return allChapterIds().map(cid=> ({cid, sec: CHAPTERS[cid].sections[0].id, title: CHAPTERS[cid].title}));
}
function goto(chapterId, sectionId){
  const hash = hrefFor(chapterId, sectionId);
  savePos();
  if(location.hash !== hash) location.hash = hash;   // the hashchange listener renders (once)
  else route();
}

function renderChapterGrid(targetId){
  const wrap = document.getElementById(targetId);
  if(!wrap) return;
  wrap.innerHTML = "";
  PARTS.filter(p=>p.label).forEach(part=>{
    const group = h("div",{class:"chapter-grid-group"});
    group.appendChild(h("div",{class:"chapter-grid-label"}, part.label));
    const grid = h("div",{class:"chapter-grid"});
    part.chapters.forEach(id=>{
      const ch = CHAPTERS[id];
      const num = CHAPTER_NUMBERS[id];
      grid.appendChild(h("a",{class:"chapter-card", href:hrefFor(id)},
        h("div",{class:"n"}, num?`CHAPTER ${num}`:""),
        h("div",{class:"t"}, ch.title),
        h("div",{class:"d"}, CHAPTER_DESCRIPTIONS[id]||"")
      ));
    });
    group.appendChild(grid);
    wrap.appendChild(group);
  });
}

/* ---- Welcome (round3 uiux E-UX1, aesthetics AES-E1/E2, copy deck 3.1; owner: generated token-field art) ---- */
const TEASERS = {
  "what-is-an-lm": "Your keyboard already runs one. Here’s how it guesses.",
  "tokenization": "Models can’t read. Here’s what they see instead.",
  "embeddings": "How “king − man + woman” lands on “queen”.",
  "anatomy-of-a-transformer": "The one machine inside every chatbot, taken apart.",
  "training-data": "Before a model can write, it has to read. A lot.",
  "how-models-learn": "Nine million knobs, one score, and a walk downhill.",
  "how-models-learn-behavior": "Turning a text-continuer into an assistant.",
  "project-setup": "Pick a model’s shape. It’s for keeps.",
  "base-models": "Or borrow someone else’s pre-training. Most teams do.",
  "pretraining-data": "What should a model read first?",
  "pretraining": "Random numbers in. Stories out.",
  "sampling": "Same model, different dice.",
  "fine-tuning-data": "The examples that teach a model to answer.",
  "supervised-fine-tuning": "Teach it to answer, not just continue.",
  "direct-preference-optimization": "Put human taste into a model.",
  "chat": "Why a chat is still next-token prediction.",
};
const FAVORITE_DEMOS = [
  ["Do math on words: king − man + woman", "embeddings", "w-analogy"],
  ["Build a tokenizer by merging", "tokenization", "w-bpe"],
  ["Train a model by hand", "how-models-learn", "w-hand-tuning"],
  ["Watch a tiny model learn, for real", "how-models-learn", "w-watch-learn"],
  ["See what attention looks at", "anatomy-of-a-transformer", "w-attention-map"],
];
const ROMAN = ["", "I", "II", "III"];
const times = cid=> (typeof READING_TIMES !== "undefined" && READING_TIMES[cid]) || {total: 5, demos: 0, sections: {}};
const plural = (n, w)=> `${n} ${w}${n === 1 ? "" : "s"}`;
// the reader's next step: the first section not yet read, from the Introduction on
function nextUp(){
  // where the reader was, if that section isn't finished; otherwise the first section not yet read
  const l = typeof readLast === "function" ? readLast() : null;
  if(l && !completedSections.has(`${l.cid}/${l.section}`)){
    const ch = CHAPTERS[l.cid], sec = ch.sections.find(x=> x.id === l.section);
    return {cid: l.cid, sec: l.section, title: sec === ch.sections[0] ? ch.title : sec.title};
  }
  for(const cid of ["introduction", ...Object.keys(CHAPTER_NUMBERS)]){
    const sec = CHAPTERS[cid].sections.find(x=> !completedSections.has(`${cid}/${x.id}`));
    if(sec) return {cid, sec: sec.id, title: sec === CHAPTERS[cid].sections[0] ? CHAPTERS[cid].title : sec.title};
  }
  return null;
}
// a small state mark: a tick once read, a ring filled to the share read, nothing before
function stateMark(cid){
  const f = chapterFraction(cid);
  if(f === 1) return h("span",{class:"wl-state read", html: DONE_ICON, title:"Read"});
  if(f > 0) return h("span",{class:"wl-state ring", style:`--p:${(f * 100).toFixed(0)}%`, title:`${Math.round(f * 100)}% read`});
  return h("span",{class:"wl-state"});
}
const ARROW = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TILE = {
  read: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5v13c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z M12 6v13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  build: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5L12 12l8-4.5M12 12v9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
};
// "Dec 2026", from the date the build stamps into index.html (review 2026-12 BEN-11)
function updatedLabel(){
  const m = document.querySelector('meta[name="diy-updated"]'), d = m && new Date(m.content + "T12:00:00Z");
  return d && !isNaN(d) ? d.toLocaleDateString("en-US", {month:"short", year:"numeric", timeZone:"UTC"}) : "Dec 2026";
}
function buildWelcome(){
  const nums = Object.keys(CHAPTER_NUMBERS), done = nums.filter(isChapterRead).length, total = nums.length;
  const next = nextUp(), started = completedSections.size > 0 || !!readLast();
  const wrap = h("div",{class:"welcome"});
  wrap.appendChild(h("header",{class:"wl-band"},
    h("h1",{class:"wl-title"}, "DIY LLM"),
    h("p",{class:"wl-promise"}, "Take a language model apart, piece by piece. Every piece is a demo you can play with."),
    h("p",{class:"wl-meta"}, h("span",{class:"nw"}, "Free · About 2½ hours"), h("span",{class:"sep"}, " · "), h("span",{class:"nw"}, "Runs in your browser · No install")),
    h("p",{class:"wl-byline"}, "By ", h("a",{href:"https://github.com/NabarunCode", rel:"author"}, "Nabarun"), ` · Updated ${updatedLabel()}`)));
  // three action cards, each one link with its own heading
  const card = (cls, href, tile, title, line, extra)=> h("a",{class:"wl-card " + cls, href},
    h("span",{class:"wl-tile", html: TILE[tile]}), h("span",{class:"wl-arrow", html: ARROW}),
    h("h2",{class:"wl-card-title"}, title), h("p",{class:"wl-card-line"}, line), extra || "");
  const bar = h("div",{class:"wl-progress", role:"progressbar", "aria-valuemin":"0", "aria-valuemax": String(total), "aria-valuenow": String(done),
      "aria-valuetext": `${done} of ${total} chapters read`},
    h("span",{class:"wl-progress-track", "aria-hidden":"true"}, h("span",{class:"wl-progress-fill", style:`width:${(done / total * 100).toFixed(1)}%`})),
    h("span",{class:"wl-progress-n", "aria-hidden":"true"}, started ? `${done} of ${total} chapters` : `0 of ${total}`));
  const M = DIY.model;
  wrap.appendChild(h("nav",{class:"wl-actions", "aria-label":"Start here"},
    done === total
      // every chapter read (round3 motivation E1): start again from the top, with the day it was finished
      ? card("continue resume", hrefFor("introduction"), "read", "Read it again", `Finished ${fmtDay(finishedAt())}`, bar)
      : card("continue resume", next ? hrefFor(next.cid, next.sec) : hrefFor("recap"), "read",
          started ? "Continue learning" : "Start reading", next ? `Next up: ${next.title}` : "Every chapter read. The recap is waiting.", bar),
    card("build", M ? M.status().href : "#project-setup", "build", "Build your model",
      "Walk through building one small model, step by step. Every run is a simulation.", h("span",{class:"mode-badge wl-badge"}, "Simulated")),
    card("demos", "#welcome/demos", "play", "Try the demos", "Five favorites. No reading required.")));
  // the chapter map, one band per part
  const map = h("div",{class:"wl-map"});
  PARTS.filter(p=> /^part\d$/.test(p.id)).forEach(part=>{
    const n = +part.id.slice(4), name = part.label.replace(/^Part [IVX]+:\s*/, "");
    const mins = part.chapters.reduce((a, c)=> a + times(c).total, 0);
    const band = h("section",{class:"wl-part", "aria-labelledby": `wl-${part.id}`, style:`--part:var(--part-${n})`},
      h("div",{class:"wl-part-head"}, h("span",{class:"wl-part-k"}, `Part ${ROMAN[n]}`),
        h("h2",{class:"wl-part-name", id: `wl-${part.id}`}, name),
        h("span",{class:"wl-part-meta"}, `${plural(part.chapters.length, "chapter")} · about ${mins} min`)));
    const grid = h("div",{class:"wl-grid"});
    part.chapters.forEach(cid=>{
      const t = times(cid);
      grid.appendChild(h("a",{class:"wl-ch", href: hrefFor(cid)},
        h("span",{class:"wl-ch-top"}, chapterIconEl(cid), h("span",{class:"wl-ch-n"}, String(CHAPTER_NUMBERS[cid]).padStart(2, "0")), stateMark(cid)),
        h("span",{class:"wl-ch-title"}, CHAPTERS[cid].title),
        h("span",{class:"wl-ch-teaser"}, TEASERS[cid] || ""),
        h("span",{class:"wl-ch-meta"}, `${t.total} min · ${plural(t.demos, "demo")}`)));
    });
    band.appendChild(grid);
    map.appendChild(band);
  });
  wrap.querySelector(".wl-card.resume").addEventListener("click", ()=>{ try{ DIY.store.session.set("resume", true); }catch(e){} });
  wrap.appendChild(map);
  // one quiet line under the map (round3 benchmark BEN-04; the owner chose it in Package H): no link until the app exists
  wrap.appendChild(h("p",{class:"wl-windows"}, "Want to train it for real? A Windows app is on the way."));
  // five favorite demos, one click each
  const demos = h("section",{class:"wl-demos", id:"demos", "aria-labelledby":"wl-demos-h"}, h("h2",{class:"wl-demos-h", id:"wl-demos-h"}, "Try the demos"));
  FAVORITE_DEMOS.forEach(([title, cid, wid])=> demos.appendChild(h("a",{class:"wl-demo", href:`#${cid}/${wid}`},
    chapterIconEl(cid), h("span",{class:"wl-demo-title"}, title), h("span",{class:"wl-demo-ch"}, CHAPTERS[cid].title), h("span",{class:"wl-arrow", html: ARROW}))));
  wrap.appendChild(demos);
  return wrap;
}

const PART_DONE = {
  part1: "Part I done. Text becomes tokens, tokens become vectors, and every model guesses the next token. Next: the machine itself.",
  part2: "Part II done. You know how a transformer works, what it reads and how it learns. Next: walk through building one.",
  part3: "Part III done. Shape, data, pre-training, sampling, fine-tuning, preferences, chat. That’s the whole pipeline.",
};
function partEndCard(cid){
  const i = PARTS.findIndex(p=> /^part\d$/.test(p.id) && p.chapters[p.chapters.length - 1] === cid);
  if(i < 0) return null;
  const nextPart = PARTS.slice(i + 1).find(p=> /^part\d$/.test(p.id));
  const name = n=> n.label.replace(/^Part [IVX]+:\s*/, "");
  const next = nextPart
    ? h("a",{href: hrefFor(nextPart.chapters[0])}, `Next: ${name(nextPart)} · ${plural(nextPart.chapters.length, "chapter")} · about ${nextPart.chapters.reduce((a, c)=> a + times(c).total, 0)} min`)
    : h("a",{href: hrefFor("recap")}, `Next: ${CHAPTERS.recap ? CHAPTERS.recap.title : "the recap"}`);
  return h("aside",{class:"part-end", hidden: true, "aria-label": "End of the part"},
    h("p",{class:"part-end-k"}, `${name(PARTS[i])}, done.`), h("p",{}, PART_DONE[PARTS[i].id] || ""), h("p",{class:"part-end-next"}, next));
}

/* The finish line on the Recap (round3 motivation E4, copy deck "Finish panel at 16 of 16", CPM decision 14).
   At 16 of 16: the panel, with the date it first showed (saved once, never overwritten). Before that: one quiet line
   naming what is left. Nothing is locked either way. */
// the eight optional demo challenges live in widgets.js (GOALS); only their count is needed here
const GOAL_TOTAL = 8;
function goalCount(){ const v = DIY.store.get("goals", []); return Array.isArray(v) ? new Set(v.filter(x=> typeof x === "string")).size : 0; }
function fmtDay(t){ return new Date(t).toLocaleDateString("en-US", {month:"short", day:"numeric", year:"numeric"}); }   // "Dec 2, 2026" (American style, EXP-X-07)
// the day all 16 chapters were first read: saved the first time it is seen, never overwritten (round3 motivation E4)
function finishedAt(){
  let at = DIY.store.get("finished", null);
  if(!Number.isFinite(at)){ at = Date.now(); DIY.store.set("finished", at); }
  return at;
}
const FINISH_TITLE = "Now you know how it’s built.";
const FINISH_LINE = "Every stage of a language model, taken apart and put back together. The giants use the same recipe, at a scale no PC can match.";
function finishBlock(){
  const nums = Object.keys(CHAPTER_NUMBERS), unread = nums.filter(c=> !isChapterRead(c));
  if(unread.length){
    const links = unread.slice(0, 3).map(c=> h("a",{href: hrefFor(c)}, CHAPTERS[c].title));
    const list = [];
    links.forEach((a, i)=>{ if(i) list.push(i === links.length - 1 && unread.length <= 3 ? " and " : ", "); list.push(a); });
    if(unread.length > 3) list.push(`, and ${unread.length - 3} more`);
    return h("p",{class:"finish-todo"}, `You’ve read ${nums.length - unread.length} of ${nums.length} chapters. Still to read: `, ...list, ".");
  }
  const at = finishedAt();
  const M = DIY.model, rec = M.get();
  const when = fmtDay(at);
  const jump = (id, label)=> h("a",{class:"btn secondary sm", href:`#recap/${id}`, onclick:e=>{
    const t = document.getElementById(id); if(!t) return;
    e.preventDefault(); t.scrollIntoView({block:"start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
    t.classList.remove("anchor-flash"); void t.offsetWidth; t.classList.add("anchor-flash"); }}, label);
  return h("section",{class:"finish-panel", "aria-labelledby":"finish-h"},
    h("h2",{class:"finish-title", id:"finish-h"}, FINISH_TITLE),
    h("p",{class:"finish-line"}, FINISH_LINE),
    h("p",{class:"finish-meta"}, `Finished ${when} · ${rec.name} · ${M.paramsText(rec)} params`),
    // the optional demo challenges (round3 motivation E5): counted here and nowhere else
    goalCount() ? h("p",{class:"finish-meta"}, `Challenges done: ${goalCount()} of ${GOAL_TOTAL}`) : null,   // no zero for someone who just finished (EXP-X-07)
    h("p",{class:"finish-actions"}, jump("w-blueprint", "See your model, recapped"), jump("cards-h", "Browse the chapter cards")));
}

/* The build card (round3 motivation E6) is drawn by buildcard.js, which loads the first time someone asks for it. */
DIY.runtime.defineDep("buildcard", {src: "buildcard.js", ready: ()=> !!DIY.buildCard});
function buildCardRow(){
  return h("p",{class:"build-card-row"},
    h("button",{type:"button", class:"btn secondary sm", onclick: e=>{ const b = e.currentTarget;
      DIY.runtime.loadDep("buildcard").then(()=> DIY.buildCard.save(b)).catch(err=> console.error(err)); }}, "Save your build card"),
    h("span",{class:"hint-text"}, "A 1200 × 630 picture of your model to keep or share. Every run on it says simulated."));
}

/* The chapter cards: a gallery on the Recap and a lightbox (a <dialog>: Esc closes it, focus returns) with ← → between
   cards and the full PNG to download. */
const cardTitle = n=> CHAPTERS[Object.keys(CHAPTER_NUMBERS).find(c=> CHAPTER_NUMBERS[c] === n)].title;
function cardGallery(){
  const grid = h("div",{class:"card-grid"});
  Object.keys(CARDS).map(Number).sort((a, b)=> a - b).forEach(n=> grid.appendChild(h("button",{type:"button", class:"card-thumb", onclick:()=> openCard(n),
    "aria-label": `Chapter ${n} card: ${cardTitle(n)}`},
    h("img",{src:`img/cards/${CARDS[n]}-thumb.webp`, alt:"", width:"240", height:"278", loading:"lazy", decoding:"async"}))));
  return h("section",{class:"card-gallery", "aria-labelledby":"cards-h"}, h("h2",{id:"cards-h"}, "The course on 16 cards"), grid);
}
let cardDialog = null;
function openCard(n){
  const nums = Object.keys(CARDS).map(Number).sort((a, b)=> a - b);
  const back = document.activeElement;
  if(!cardDialog){
    cardDialog = h("dialog",{class:"card-dialog", "aria-label":"Chapter card"});
    document.body.appendChild(cardDialog);
    cardDialog.addEventListener("close", ()=>{ if(cardDialog._back && cardDialog._back.focus) cardDialog._back.focus({preventScroll:true}); });
    cardDialog.addEventListener("click", e=>{ if(e.target === cardDialog) cardDialog.close(); });
  }
  cardDialog._back = back;
  const show = k=>{
    const i = nums.indexOf(k), name = CARDS[k];
    cardDialog.replaceChildren(
      h("div",{class:"card-dialog-mat"}, h("img",{src:`img/cards/${name}.webp`, alt:`Chapter ${k} summary card: ${cardTitle(k)}`, width:"1080", height:"1250"})),
      h("div",{class:"card-dialog-bar"},
        h("button",{type:"button", class:"btn secondary sm", "aria-label":"Previous card", disabled: i === 0 ? "" : null, onclick:()=> show(nums[i - 1])}, "←"),
        h("span",{class:"card-dialog-cap"}, `Chapter ${k} · ${cardTitle(k)}`),
        h("button",{type:"button", class:"btn secondary sm", "aria-label":"Next card", disabled: i === nums.length - 1 ? "" : null, onclick:()=> show(nums[i + 1])}, "→"),
        h("a",{class:"btn secondary sm", href:`img/cards/${name}.png`, download:`${name}.png`}, "Download PNG"),
        h("button",{type:"button", class:"btn sm", onclick:()=> cardDialog.close()}, "Close")));
    const f = cardDialog.querySelector(".card-dialog-bar button:not([disabled])"); if(f) f.focus({preventScroll:true});
  };
  show(n);
  if(!cardDialog.open) cardDialog.showModal();
}
document.addEventListener("keydown", e=>{
  if(!cardDialog || !cardDialog.open || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  const b = cardDialog.querySelector(`[aria-label="${e.key === "ArrowLeft" ? "Previous" : "Next"} card"]:not([disabled])`);
  if(b){ e.preventDefault(); b.click(); }
});

function flatSequence(){
  const seq = [];
  allChapterIds().forEach(cid=>{
    CHAPTERS[cid].sections.forEach(sec=> seq.push({cid, sec: sec.id, title: sec.title, chapterTitle: CHAPTERS[cid].title}));
  });
  return seq;
}

// One quiet line under every page: a way to report a mistake, prefilled with the page, and the privacy note
// (review 2026-12 BEN-05, PUB-08). Issues go to the public repo that serves the site.
const ISSUES_URL = "https://github.com/NabarunCode/NabarunCode/issues/new";
function pageFoot(){
  const ch = CHAPTERS[currentChapter], title = ch ? ch.title : "DIY LLM";
  const page = absoluteLink(currentSection && ch && currentSection !== ch.sections[0].id ? `${currentChapter}/${currentSection}` : currentChapter);
  const url = `${ISSUES_URL}?title=${encodeURIComponent("DIY LLM: " + title)}&body=${encodeURIComponent("Page: " + page + "\n\nWhat looks wrong:\n")}`;
  return h("p",{class:"page-foot"},
    "Found a mistake? ", h("a",{href: url, target:"_blank", rel:"noopener"}, "Tell me on GitHub"), " · ",
    h("a",{href:"#acknowledgements/privacy"}, "Privacy"));
}
function buildPager(compact){
  const seq = chapterSequence();
  const idx = seq.findIndex(s=>s.cid===currentChapter);
  const prev = seq[idx-1], next = seq[idx+1];
  const pager = h("nav",{class:"pager", "aria-label":"Page navigation"});
  // left: a quiet link back; middle: "Page completed" once read; right: one solid Next button
  pager.appendChild(prev
    ? h("a",{href:hrefFor(prev.cid, prev.sec), class:"navlink prev", title:"Previous page", "aria-label":`Previous page: ${prev.title}`},
        h("span",{class:"navlink-arrow", "aria-hidden":"true", html:'<svg viewBox="0 0 16 16" width="14" height="14"><path d="M13 8H3m4-4L3 8l4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'}), h("span",{class:"navlink-title"}, prev.title))
    : h("span",{class:"spacer"}));
  // the mark belongs to THIS page: a centered line above both buttons (see styles.css)
  pager.appendChild(h("div",{class:"pager-mid"}, doneFlag("Page completed")));
  const right = h("div",{class:"pager-right"});
  if(next) right.appendChild(h("a",{href:hrefFor(next.cid, next.sec), class:"navlink next", title:"Next page", "aria-label":`Next page: ${next.title}`},
    h("span",{class:"navlink-title"}, next.title), h("span",{class:"navlink-arrow", "aria-hidden":"true", html:'<svg viewBox="0 0 16 16" width="14" height="14"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'})));
  if(!next) right.appendChild(h("a",{href:"#welcome", class:"navlink next start-over", title:"Back to the start", "aria-label":"Back to the start"},
    h("span",{class:"navlink-title"}, "Back to the start"), h("span",{class:"navlink-arrow", "aria-hidden":"true", html:'<svg viewBox="0 0 16 16" width="14" height="14"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'})));
  pager.appendChild(right);
  return pager;
}

// Top of the page: back/forward arrows (previous/next page) and where you are: Part › Chapter › Page · N of 16
const NUMBERED_TOTAL = Math.max(...Object.values(CHAPTER_NUMBERS));
function buildContextBar(){
  const seq = chapterSequence();
  const idx = seq.findIndex(s=>s.cid===currentChapter);
  const part = PARTS.find(p=>p.chapters.includes(currentChapter));
  const where = part && part.label ? part.label.replace(/^Part [IVX]+:\s*/, "")
    : (["recap","glossary","acknowledgements"].includes(currentChapter) ? "After the course" : "Getting started");
  const chapter = CHAPTERS[currentChapter];
  const section = chapter.sections.find(s=>s.id===currentSection);
  const arrow = (dir)=>{
    const to = seq[idx + dir];
    return h("a",{class:"crumb-nav", href: to ? hrefFor(to.cid, to.sec) : null, "aria-disabled": to ? null : "true",
      title: to ? `${dir<0 ? "Previous" : "Next"}: ${to.title} (${dir<0 ? "←" : "→"} key)` : null,
      "aria-label": to ? `${dir<0 ? "Previous" : "Next"} chapter: ${to.title}` : (dir<0 ? "Previous chapter" : "Next chapter")},
      h("span",{"aria-hidden":"true", html: dir<0
        ? '<svg viewBox="0 0 16 16" width="15" height="15"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        : '<svg viewBox="0 0 16 16" width="15" height="15"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'}));
  };
  const sep = (cls)=> h("span",{class:"crumb-sep" + (cls ? " "+cls : ""), "aria-hidden":"true"}, "›");
  // on phones the part name drops out so the trail stays on one line (see styles.css)
  const merged = chapter.sections.length>1;
  const atTop = !section || section === chapter.sections[0];
  const trail = h("nav",{class:"crumbs" + (atTop ? " at-top" : ""), "aria-label":"Breadcrumb"}, h("span",{class:"crumb-part"}, where), sep("crumb-part"),
    h("span",{class:"crumb-chapter crumb-here", "aria-current": atTop ? "page" : null}, chapter.title));
  // one-page chapters: the section in view joins the trail once the reader is past the opening (setSection)
  if(merged) trail.append(sep("crumb-chapter crumb-sec-sep"), h("span",{class:"crumb-sec", "aria-current": atTop ? null : "page"}, atTop ? "" : section.title));
  const num = CHAPTER_NUMBERS[currentChapter];
  if(num) trail.appendChild(h("span",{class:"crumb-count"}, `${num} of ${NUMBERED_TOTAL}`));
  return h("header",{class:"context-bar"}, h("span",{class:"crumb-arrows"}, arrow(-1), arrow(1)), trail,
    h("i",{class:"cb-progress", "aria-hidden":"true"}));
}
/* ---- Phone section sheet (round3 mobile C-MOB-2): the app bar's title opens a bottom sheet listing the chapter's
   sections with their reading time and a read tick. It closes on the scrim, Escape, a pick, or a swipe down on its
   handle, traps focus while open and returns it to the title. ---- */
let sheetOpen = false;
function paintSheet(){
  const list = document.getElementById("sheetList");
  if(!list || !CHAPTERS[currentChapter]) return;
  const chapter = CHAPTERS[currentChapter], times = (typeof READING_TIMES !== "undefined" ? READING_TIMES : {})[currentChapter];
  list.innerHTML = "";
  document.getElementById("sheetTitle").textContent = chapter.title;
  chapter.sections.forEach((s, i)=>{
    const read = completedSections.has(`${currentChapter}/${s.id}`);
    const mins = times && times.sections[s.id];
    list.appendChild(h("a",{href: hrefFor(currentChapter, s.id), "aria-current": s.id === currentSection ? "location" : null,
        onclick:e=>{ closeSheet(); sectionLink(e, currentChapter, s.id); }},
      h("span",{class:"sheet-dot" + (read ? " read" : ""), "aria-hidden":"true"}),
      h("span",{class:"sheet-name"}, i === 0 ? "Start of chapter" : s.title),
      h("span",{class:"sheet-time"}, (mins ? `${mins} min` : "") + (read ? " · read" : ""))));
  });
}
function openSheet(){
  const sheet = document.getElementById("sheet"), title = document.getElementById("abTitle");
  if(!sheet || !title || title.disabled) return;
  paintSheet();
  sheetOpen = true;
  sheet.hidden = false; document.getElementById("sheetScrim").hidden = false;
  requestAnimationFrame(()=> sheet.classList.add("open"));
  title.setAttribute("aria-expanded", "true");
  const cur = sheet.querySelector("a[aria-current]") || sheet.querySelector("a");
  if(cur) cur.focus({preventScroll:true});
}
function closeSheet(silent){
  const sheet = document.getElementById("sheet");
  if(!sheet || !sheetOpen){ if(sheet){ sheet.hidden = true; sheet.classList.remove("open"); document.getElementById("sheetScrim").hidden = true; } return; }
  sheetOpen = false;
  sheet.classList.remove("open"); document.getElementById("sheetScrim").hidden = true;
  const title = document.getElementById("abTitle");
  if(title) title.setAttribute("aria-expanded", "false");
  const done = ()=>{ if(!sheetOpen) sheet.hidden = true; };
  if(DIY.reduced && DIY.reduced.matches) done(); else setTimeout(done, 240);
  if(!silent && title) title.focus({preventScroll:true});
}
function initSheet(){
  const title = document.getElementById("abTitle"), sheet = document.getElementById("sheet");
  if(!title || !sheet) return;
  title.addEventListener("click", ()=> sheetOpen ? closeSheet() : openSheet());
  document.getElementById("sheetScrim").addEventListener("click", ()=> closeSheet());
  document.addEventListener("keydown", e=>{
    if(!sheetOpen) return;
    if(e.key === "Escape"){ e.preventDefault(); closeSheet(); return; }
    if(e.key !== "Tab") return;
    const items = [...sheet.querySelectorAll("a, button")];
    const i = items.indexOf(document.activeElement), n = items.length;
    e.preventDefault();
    items[i === -1 ? 0 : (i + (e.shiftKey ? -1 : 1) + n) % n].focus();
  });
  // a swipe down of more than 80px on the handle closes it
  const grab = sheet.querySelector(".grab"); let y0 = null;
  grab.addEventListener("touchstart", e=>{ y0 = e.touches[0].clientY; }, {passive:true});
  grab.addEventListener("touchend", e=>{ if(y0 != null && e.changedTouches[0].clientY - y0 > 80) closeSheet(); y0 = null; }, {passive:true});
  window.matchMedia("(min-width:901px)").addEventListener("change", e=>{ if(e.matches) closeSheet(true); });
}
// Keep the breadcrumb on one line by dropping whole names, never cutting them: the part name goes
// first, then the chapter name (the eyebrow under it names the chapter anyway).
function fitCrumbs(){
  const t = document.querySelector(".crumbs");
  if(!t) return;
  t.classList.remove("no-part", "no-chapter");
  const here = t.querySelector(".crumb-here");
  const fits = ()=> t.scrollWidth <= t.clientWidth + 1 && (!here || here.scrollWidth <= here.clientWidth + 1);
  if(!fits()) t.classList.add("no-part");
  if(!fits()) t.classList.add("no-chapter");
}
let fitTimer = null;
window.addEventListener("resize", ()=>{ clearTimeout(fitTimer); fitTimer = setTimeout(fitCrumbs, 100); });

DIY.qa = DIY.qa || {renders:0};   // test hook: counts full page renders
/* KaTeX's stylesheet (21 KB) is only needed where math is on screen: load it, into the lowest cascade layer, on
   the first page that shows math outside a closed drawer, or when a drawer holding math first opens. */
let mathCss = false;
function loadMathCss(){
  if(mathCss) return; mathCss = true;
  const s = document.createElement("style");
  s.textContent = '@import url("vendor/katex/katex.min.css") layer(vendor);';
  document.head.appendChild(s);
}
function needMath(root){
  if(mathCss) return;
  if([...root.querySelectorAll(".katex")].some(k=> !k.closest("details:not([open])"))) loadMathCss();
}
document.addEventListener("toggle", e=>{ if(e.target.open && e.target.querySelector && e.target.querySelector(".katex")) loadMathCss(); }, true);

function render(){
  DIY.qa.renders++;
  const chapter = CHAPTERS[currentChapter];
  const pidx = PARTS.findIndex(p=> p.chapters.includes(currentChapter));
  document.body.dataset.part = /^part\d$/.test((PARTS[pidx] || {}).id || "") ? PARTS[pidx].id.slice(4) : "0";
  // opening Part III brings the model card in, and it stays (round3 uiux D-UX5)
  if(document.body.dataset.part === "3" && !DIY.store.get("model-card", false)){ DIY.store.set("model-card", true); paintModelCard(); }
  const section = chapter.sections.find(s=>s.id===currentSection) || chapter.sections[0];
  const content = document.getElementById("content");
  DIY.runtime.disposeAll();   // save each demo's state, stop its timers and listeners
  content.innerHTML = "";
  content.classList.remove("has-workbench", "wb-side");
  content.classList.toggle("is-welcome", !!chapter.hero);

  if(!chapter.hero){
    content.appendChild(buildContextBar());
  }

  if(chapter.hero){
    content.appendChild(buildWelcome());
  } else {
    const num = CHAPTER_NUMBERS[currentChapter];
    // the opener (round3 visual C4): a line naming the part where one begins, the eyebrow in the part's color with
    // the Completed chip, the title, the lede and its rule. The Introduction has no eyebrow.
    const part = PARTS.find(p=> p.chapters.includes(currentChapter));
    if(part && part.label && part.chapters[0] === currentChapter)
      content.appendChild(h("p",{class:"part-opener"}, part.label.replace(/^(Part [IVX]+):\s*/, "$1 · ")));
    // the eyebrow carries the chapter's reading time (round3 uiux E-UX5): "Chapter 4 · 25 min"
    const t = times(currentChapter);
    const eyebrow = chapter.eyebrow || (num ? `Chapter ${num} · ${t.total} min${t.demos ? " · " + plural(t.demos, "demo") : ""}` : null);
    if(eyebrow) content.appendChild(h("div",{class:"eyebrow-row"}, h("div",{class:"eyebrow"}, eyebrow), doneFlag(),
      h("span",{class:"done-flag checked-flag", hidden:true, title:"You answered this chapter's quick check", html:`${STAR_ICON}<span>Checked</span>`})));
    content.appendChild(h("h1",{class:"page-title"}, chapter.title));
    const bodyEl = chapterBody(currentChapter);
    content.appendChild(document.body.dataset.part === "3" ? buildWorkbench(bodyEl, content) : bodyEl);
  }

  // the chapter's one-page summary card (round3 visualization E2, CPM decision 15)
  const cn = CHAPTER_NUMBERS[currentChapter];
  if(cn && typeof CARDS !== "undefined" && CARDS[cn]) content.appendChild(h("button",{type:"button", class:"card-row", onclick:()=> openCard(cn)},
    h("img",{src:`img/cards/${CARDS[cn]}-thumb.webp`, alt:"", width:"42", height:"48", loading:"lazy", decoding:"async"}),
    h("span",{}, "Chapter card: a one-page summary")));
  if(currentChapter === "recap"){
    // the cumulative review (round3 learning E-9): eight questions, then the sixteen recaps, then the cards
    const prose = content.querySelector(".prose");
    // the finish panel, or the still-to-read line, sits under the Recap's lede (round3 motivation E4)
    { const fin = finishBlock(), lede = prose.querySelector(".lede"); if(lede) lede.after(fin); else prose.prepend(fin); }
    const bpw = prose.querySelector("#w-blueprint");
    if(bpw) bpw.after(buildCardRow());
    prose.appendChild(h("h2",{class:"recap-h"}, "Can you explain it?"));
    prose.appendChild(h("div",{class:"quick-check recap-check", "data-cid":"recap"}));
    if(typeof RECAPS !== "undefined"){
      const list = h("ol",{class:"recap-list"});
      Object.keys(CHAPTER_NUMBERS).forEach(cid=> RECAPS[cid] && list.appendChild(h("li",{},
        h("a",{href: hrefFor(cid), class:"recap-list-t"}, `${CHAPTER_NUMBERS[cid]}. ${CHAPTERS[cid].title}`), h("p",{html: RECAPS[cid]}))));   // our own build output; keeps <code> (review 2026-12 VIS-06)
      prose.appendChild(h("section",{class:"recap-all", "aria-labelledby":"recap-all-h"}, h("h2",{id:"recap-all-h"}, "Every chapter, in one breath"), list));
    }
    if(typeof CARDS !== "undefined") prose.appendChild(cardGallery());
    // Go further, then the one share ask (round3 blogging E-BLG-5): three links into Acknowledgments, and the site's address
    const ack = id=> `#acknowledgements/${id}`;
    prose.appendChild(h("section",{class:"callout note go-further", "aria-labelledby":"go-further-h"},
      h("h2",{class:"callout-title", id:"go-further-h"}, "Go further"),
      h("ul",{},
        h("li",{}, h("a",{href: ack("nanogpt-citation")}, "nanoGPT"), ", to read a real trainer from end to end."),
        h("li",{}, h("a",{href: ack("transformer-citation")}, "Attention Is All You Need"), ". You can read it now."),
        h("li",{}, h("a",{href: ack("tinystories-credit")}, "TinyStories"), ", on how small a model can be and still write."))));
    prose.appendChild(h("p",{class:"share-ask"}, "If this helped, send it to one friend who keeps asking how ChatGPT works. ",
      h("button",{type:"button", class:"btn secondary sm", onclick: async ()=> toast(await copyText(location.href.split(/[?#]/)[0])
        ? "Link copied" : "Couldn’t copy. Select the address bar to copy the link.")}, "Copy link")));
  }
  // the end of a part: a card once its last chapter is read (round3 uiux E-UX4, copy deck 8)
  const pe = partEndCard(currentChapter);
  if(pe) content.appendChild(pe);
  // bottom pager
  content.appendChild(buildPager(false));
  content.appendChild(pageFoot());

  // demos: the runtime mounts each one as it nears the screen (runtime.js)
  DIY.runtime.mountAll(content);
  needMath(content);
  mountQuickChecks(content);
  addCopyLinks(content, currentChapter);
  riseOnce(content.querySelectorAll(".part-end, .finish-panel"));
  // some blocks are rebuilt as the page settles (math, step lists): add the buttons they lost
  { const cid = currentChapter; DIY.runtime.pending.then(()=>{ if(cid === currentChapter) addCopyLinks(content, cid); }); }
  paintChecked();

  // "?open" in the URL opens every Under-the-hood drawer (handy for review and printing)
  if(new URLSearchParams(location.search).has("open")) content.querySelectorAll("details").forEach(d=>{ d.open = true; });

  // fill special grids
  renderChapterGrid("frontChapterGrid");
  renderChapterGrid("introChapterGrid");

  // xrefs
  content.querySelectorAll("[data-goto]").forEach(a=>{ if(a.tagName === "A") a.setAttribute("href", hrefFor(a.getAttribute("data-goto"))); });

  nameHeadings(content);
  requestAnimationFrame(()=> setTimeout(()=> markOverflow(content)));   // after the first paint: reading widths now would force a layout
  renderedChapter = currentChapter;
  watchSections(content);
  fitCrumbs();
  const abTitle = document.getElementById("abTitle");
  if(abTitle){
    abTitle.textContent = chapter.hero ? "DIY LLM" : chapter.title;
    const sheetable = chapter.sections.length > 1;
    abTitle.disabled = !sheetable;
    if(sheetable){ abTitle.setAttribute("aria-haspopup", "dialog"); abTitle.setAttribute("aria-label", `${chapter.title}: sections`); }
    else { abTitle.removeAttribute("aria-haspopup"); abTitle.removeAttribute("aria-label"); }
  }
  closeSheet(true);
  const bar = document.getElementById("appbar");
  if(bar){ bar.classList.remove("away"); bar.style.setProperty("--read", "0%"); }

  // sidebar active states and read marks
  highlightActive();
  updateReadMarks();

  updateProgress();
  setTitle();

  // deep link to an element inside the page, e.g. #acknowledgements/gpt2-citation
  if(pendingAnchor){
    const target = document.getElementById(pendingAnchor);
    pendingAnchor = null;
    if(target){
      // a demo or heading lands at the top, under the bar; a citation or term in the middle (UX-03)
      const block = target.matches("[data-widget], h2, h3, .ch-section") ? "start" : "center";
      target.scrollIntoView({block}); // element is already in the DOM; no need to wait a frame
      pinTarget(target, block);
      target.classList.remove("anchor-flash"); void target.offsetWidth; target.classList.add("anchor-flash");
    }
  }
}

// The chapter as one page: the first section's body under the opener, then each later section as
// <section id=…> with its h2, its one-line lede (from the build), its body and a quiet "Next section" link.
// Every section ends in a sentinel the read tracker watches.
let renderedChapter = null;
function chapterBody(cid){
  const secs = CHAPTERS[cid].sections;
  const prose = h("div",{class:"prose"});
  secs.forEach((sec, i)=>{
    let host = h("div",{class:"ch-intro", "data-sec": sec.id});
    if(i === 0) prose.appendChild(host);
    else {
      host = h("section",{class:"ch-section", id: sec.id, "data-sec": sec.id, "aria-labelledby": "h-" + sec.id});
      const mins = (times(cid).sections || {})[sec.id];
      host.appendChild(h("h2",{id: "h-" + sec.id, tabindex:"-1", "data-time": mins ? `${mins} min` : null}, sec.title));
      prose.appendChild(host);
    }
    host.insertAdjacentHTML("beforeend", sec.body);
    const next = secs[i + 1];
    if(next) host.appendChild(h("p",{class:"next-section", "data-sec": sec.id},
      h("a",{href: hrefFor(cid, next.id), onclick:e=> sectionLink(e, cid, next.id)}, `Next section: ${next.title} `,
        h("span",{"aria-hidden":"true"}, "\u2193"))));
    host.appendChild(h("i",{class:"sec-end", "data-sec": sec.id, "aria-hidden":"true"}));
  });
  return prose;
}
/* Part III workbench (round3 uiux D-UX2, a11y D-A11Y-1): the tool first, then the chapter's prose as "About this
   step". At 1440 and wider the prose is a reading pane beside the tool (it scrolls on its own; the context bar
   hides or shows it). From 901 to 1439, or with the pane hidden, the prose is a drawer under the tool, open on
   the first visit to each chapter and remembered per chapter. At 900 and below it simply follows the tool. */
function buildWorkbench(prose, content){
  const tools = [...prose.querySelectorAll(".playground[data-widget]")];
  if(!tools.length) return prose;
  const cid = currentChapter;
  content.classList.add("has-workbench");
  const frag = document.createDocumentFragment();
  // the opener's lede: the chapter's first paragraph sits above the tool
  const lede = prose.querySelector(".ch-intro > .lede");
  if(lede) frag.appendChild(h("div",{class:"prose wb-opener"}, lede));
  const wb = h("div",{class:"workbench"});
  const paneH = h("h2",{class:"wb-pane-h", id:"wb-pane-h", tabindex:"-1"}, "About this step");
  // a button, not a link: a "#..." href is a route on this site
  const readLink = h("button",{type:"button", class:"wb-readlink", onclick:()=>{ setOpen(true); paneH.focus({preventScroll:true}); paneH.scrollIntoView({block:"nearest"}); }}, "Read about this step");
  const tool = h("section",{class:"wb-tool", "aria-label":"Tool"}, readLink);
  tools.forEach(t=> tool.appendChild(t));
  const toggle = h("button",{type:"button", class:"wb-toggle", "aria-controls":"wb-pane-body"}, h("span",{}, "Read about this step"));
  const body = h("div",{class:"wb-pane-body", id:"wb-pane-body"}, prose);
  const pane = h("aside",{class:"wb-pane", "aria-labelledby":"wb-pane-h"}, paneH, toggle, body);
  pane.addEventListener("scroll", ()=>{ userScrolled = true; }, {passive:true});
  wb.append(tool, pane);
  frag.appendChild(wb);
  const key = "pane-open:" + cid;
  function setOpen(o){ wb.classList.toggle("pane-open", o); toggle.setAttribute("aria-expanded", String(o)); try{ DIY.store.set(key, o); }catch(e){} }
  setOpen(true);   // the text always shows now (review 2026-12 decision 6); the toggle stays hidden
  toggle.addEventListener("click", ()=> setOpen(!wb.classList.contains("pane-open")));
  // the reading pane switch lives in the context bar (wide screens only)
  const showPane = DIY.store.get("pane", true) !== false;
  wb.classList.toggle("pane-off", !showPane); content.classList.toggle("wb-side", showPane);
  const bar = content.querySelector(".context-bar");
  if(bar){
    const sw = h("button",{type:"button", class:"wb-pane-switch", "aria-pressed": String(showPane)}, "Reading pane");
    sw.addEventListener("click", ()=>{ const on = sw.getAttribute("aria-pressed") !== "true"; sw.setAttribute("aria-pressed", String(on)); wb.classList.toggle("pane-off", !on); content.classList.toggle("wb-side", on); DIY.store.set("pane", on); });
    bar.appendChild(sw);
  }
  // side by side, the tool stays in view while the text scrolls, unless it is taller than the window
  const tall = ()=> wb.classList.toggle("wb-tall", tool.offsetHeight > innerHeight - 84);
  requestAnimationFrame(()=> setTimeout(tall, 0));
  if(window.ResizeObserver) new ResizeObserver(tall).observe(tool);
  return frag;
}
// Code wider than its frame fades at the right edge until it has been scrolled to its end
function markOverflow(root){
  // every width is read before any class changes, so the page lays out once, not once per code block
  const pres = [...(root || document).querySelectorAll(".prose pre")];
  const overs = pres.map(pre=> pre.scrollWidth > pre.clientWidth + 1);
  pres.forEach((pre, i)=>{
    const over = overs[i];
    pre.classList.toggle("overflows", over);
    if(over && !pre.__fade){ pre.__fade = true; pre.addEventListener("scroll", ()=> pre.classList.toggle("at-end", pre.scrollLeft + pre.clientWidth >= pre.scrollWidth - 2), {passive:true}); }
  });
}
let overflowTimer = null;
window.addEventListener("resize", ()=>{ clearTimeout(overflowTimer); overflowTimer = setTimeout(()=> markOverflow(), 150); });
// Headings and demos get ids from their text (shared deep links such as #embeddings/s-directions-mean-things-too)
function nameHeadings(content){
  const used = new Set([...content.querySelectorAll("[id]")].map(e=> e.id));
  const slug = t => { const base = "s-" + (t.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"") || "part");
    let id = base, n = 2; while(used.has(id)) id = base + "-" + n++; used.add(id); return id; };
  content.querySelectorAll(".prose h3:not(.pg-label):not(.fig-title), .prose h2:not([id]), [data-widget]").forEach(target=>{
    const label = target.matches("[data-widget]") ? target.querySelector(".pg-label, .fig-title") : target;
    const text = label ? label.textContent.trim() : "";
    if(text && !target.id) target.id = slug(text);
  });
}
// Which section the reader is in: the last h2 section whose top has passed the upper third of the window (the
// chapter's opening section before that), and the last one at the very bottom of the page.
let spySections = [], spyQueued = false;
function spy(){
  spyQueued = false;
  if(!spySections.length) return;
  let cur = CHAPTERS[currentChapter].sections[0].id;
  spySections.forEach(s=>{ if(s.getBoundingClientRect().top < window.innerHeight * 0.33) cur = s.id; });
  if(window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = spySections[spySections.length - 1].id;
  if(spyLock) cur = spyLock;
  if(cur !== currentSection) setSection(cur, true);
}
window.addEventListener("scroll", ()=>{ if(!spyQueued && spySections.length){ spyQueued = true; requestAnimationFrame(spy); } }, {passive:true});
// The reader is now in this section: sidebar row, breadcrumb, tab title and the address (replaced, never a new
// history entry, so Back still leaves the chapter in one step).
function setSection(sec, fromScroll){
  currentSection = sec;
  highlightActive();
  const chapter = CHAPTERS[currentChapter], first = chapter.sections[0].id;
  const s = chapter.sections.find(x=> x.id === sec);
  const crumb = document.querySelector(".crumb-sec");
  if(crumb){
    const top = sec === first;
    crumb.textContent = top ? "" : (s ? s.title : "");
    crumb.parentElement.classList.toggle("at-top", top);
    if(top) crumb.removeAttribute("aria-current"); else crumb.setAttribute("aria-current", "page");
    const ch = crumb.parentElement.querySelector(".crumb-chapter");
    if(ch){ if(top) ch.setAttribute("aria-current", "page"); else ch.removeAttribute("aria-current"); }
    fitCrumbs();
  }
  paintSheet();
  setTitle();
  if(fromScroll) saveLast();
  if(fromScroll){
    // only while the address still names this chapter: a link to another chapter changes the address before its
    // hashchange arrives, and rewriting it in between would send the reader back here
    const want = hrefFor(currentChapter, sec);
    const inThisChapter = (location.hash.replace(/^#/, "").split("/")[0] || "welcome") === currentChapter;
    if(inThisChapter && location.hash !== want) try{ history.replaceState(history.state, "", want); }catch(e){}
  }
}
function setTitle(){
  const chapter = CHAPTERS[currentChapter];
  if(!chapter) return;
  const s = chapter.sections.find(x=> x.id === currentSection);
  document.title = chapter.hero ? "DIY LLM: take a language model apart, piece by piece"
    : (s && s !== chapter.sections[0] ? `${s.title} · ${chapter.title} · DIY LLM` : `${chapter.title} · DIY LLM`);
}
// A section counts as read when both hold (round3 motivation C1):
//  1. its end has been on screen after the reader scrolled (a page that fits the window counts at once);
//  2. it has filled at least a quarter of the window (or a quarter of itself, when shorter) for 8 seconds in all,
//     counted only while the tab is visible. Jumping past a section with a link never reads it.
// Next, the breadcrumb arrows and the arrow keys never mark anything read.
const DWELL_MS = 8000;
let endWatcher = null, userScrolled = false, dwellTimer = null;
window.addEventListener("scroll", ()=>{ userScrolled = true; }, {passive:true});
function watchSections(content){
  spySections = [...content.querySelectorAll(".ch-section")];
  if(endWatcher) endWatcher.disconnect();
  clearInterval(dwellTimer); dwellTimer = null;
  userScrolled = false;
  const cid = currentChapter;
  const units = [...content.querySelectorAll(".ch-intro, .ch-section")].map(el=> ({el, sec: el.dataset.sec, ms: 0, seen: false}))
    .filter(u=> !completedSections.has(`${cid}/${u.sec}`));
  if(!units.length) return;
  const settle = u=>{
    if(u.seen && u.ms >= (DIY.qa.dwellMs || DWELL_MS) && cid === currentChapter) markRead(cid, u.sec);
  };
  if("IntersectionObserver" in window){
    endWatcher = new IntersectionObserver(entries=>{
      if(cid !== currentChapter) return;
      // the page height is read only when it matters (no scroll yet): reading it on every call forced a layout
      let fitsMemo = null;
      const fits = ()=> fitsMemo !== null ? fitsMemo : (fitsMemo = document.documentElement.scrollHeight <= window.innerHeight + 4);
      entries.forEach(e=>{
        const u = units.find(x=> x.sec === e.target.dataset.sec);
        if(u && e.isIntersecting && (userScrolled || fits())){ u.seen = true; endWatcher.unobserve(e.target); settle(u); }
      });
    });
    content.querySelectorAll(".sec-end").forEach(el=> endWatcher.observe(el));
  }
  let last = performance.now();
  dwellTimer = setInterval(()=>{
    const now = performance.now(), dt = Math.min(1000, now - last); last = now;
    if(cid !== currentChapter){ clearInterval(dwellTimer); return; }
    if(document.hidden) return;
    const vh = window.innerHeight;
    units.forEach(u=>{
      if(completedSections.has(`${cid}/${u.sec}`)) return;
      const r = u.el.getBoundingClientRect();
      const shown = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      if(shown >= Math.min(r.height, vh) * 0.25) u.ms += dt;
      settle(u);
    });
    if(units.every(u=> completedSections.has(`${cid}/${u.sec}`))){ clearInterval(dwellTimer); dwellTimer = null; }
  }, 250);
}

function updateProgress(){
  const seq = chapterSequence();
  const idx = seq.findIndex(s=>s.cid===currentChapter);
  const pct = seq.length ? ((idx+1)/seq.length*100) : 0;
  const fill = document.getElementById("progressFill");
  if(fill) fill.style.width = pct+"%";
}

// "#chapter/x": x is a section id if the chapter has one by that name; otherwise it is an
// element id inside the page (a citation anchor) that render() scrolls to.
let pendingAnchor = null;
function parseHash(){
  const raw = location.hash.replace(/^#/,"");
  if(!raw) return {cid:"welcome", sec:null};
  const [cid, sec] = raw.split("/");
  if(!CHAPTERS[cid]) return {cid:"welcome", sec:null};
  const isSection = !!sec && CHAPTERS[cid].sections.some(s=>s.id===sec);
  pendingAnchor = (sec && !isSection) ? sec : null;
  return {cid, sec: isSection ? sec : null};
}

const THEME_ICONS = {
  // shown in dark mode: a sun, "switch to light"
  light: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>',
  // shown in light mode: a moon, "switch to dark"
  dark: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
};
function currentTheme(){
  return document.documentElement.getAttribute("data-theme") || "light"; // light is DIY LLM's default
}
function paintThemeButtons(){
  const target = currentTheme() === "dark" ? "light" : "dark";
  document.querySelectorAll("[data-theme-toggle]").forEach(b=>{
    b.innerHTML = THEME_ICONS[target];
    b.title = `Switch to ${target} theme`;
    b.setAttribute("aria-label", `Switch to ${target} theme`);
  });
}
// demos repaint their canvases and computed colors in place; nothing re-mounts, so no demo loses its state
function applyTheme(t){
  if(t !== "dark" && t !== "light") return;
  if(currentTheme() === t) return;
  document.documentElement.setAttribute("data-theme", t);
  paintThemeButtons();
  document.dispatchEvent(new Event("diy:theme"));
}
function initTheme(){
  const preview = new URLSearchParams(location.search).get("theme");   // ?theme= previews without saving
  const saved = DIY.store.get("theme", null);
  if(!preview && (saved === "dark" || saved === "light")) document.documentElement.setAttribute("data-theme", saved);
  document.querySelectorAll("[data-theme-toggle]").forEach(b=> b.addEventListener("click", ()=>{
    const next = currentTheme() === "dark" ? "light" : "dark";
    DIY.store.set("theme", next);
    applyTheme(next);
  }));
  DIY.store.on("theme", applyTheme);      // switching in another tab switches this one
  paintThemeButtons();
}

document.addEventListener("keydown", e=>{
  if(e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
  const t = e.target;
  // arrows belong to whatever has focus: a demo, a control, a tab or a slider never turns the page
  // (the page title the router focuses after a move counts as the page itself, so arrows keep turning pages)
  const onPage = t === document.body || t === document.documentElement || (t && t.matches && t.matches("#content h1, #content h2"));
  if(t && !onPage &&
     (t.isContentEditable || (t.closest && t.closest("[data-widget], .sidebar, .appbar, button, a, summary, input, textarea, select, [role], [tabindex]")))) return;
  if(e.key!=="ArrowLeft" && e.key!=="ArrowRight") return;
  const seq = chapterSequence();
  const idx = seq.findIndex(s=>s.cid===currentChapter);
  const to = seq[idx + (e.key==="ArrowRight" ? 1 : -1)];
  if(!to) return;
  goto(to.cid);
});

/* route(): the only path that renders a page. It runs on every hash change (links, arrows, Back and
   Forward) and once at load. A new page opens at its top; Back and Forward return to where you were
   (the position is kept in history.state). Keyboard and screen-reader users land on the page title. */
if("scrollRestoration" in history) history.scrollRestoration = "manual";
let readyResolve = null;
DIY.qa.ready = new Promise(r=> readyResolve = r);
DIY.qa.state = ()=> ({cid: currentChapter, sec: currentSection});
DIY.qa.chapters = ()=> allChapterIds().map(cid=> ({cid, title: CHAPTERS[cid].title,
  sections: CHAPTERS[cid].sections.map(s=> ({sec: s.id, title: s.title, url: hrefFor(cid, s.id)}))}));
// one entry per page (a chapter is one page; its sections are places in it): what "every page" checks walk
DIY.qa.pages = ()=> allChapterIds().map(cid=> ({cid, title: CHAPTERS[cid].title, url: hrefFor(cid)}));
let bundleFailed = false;
function route(initial){
  const {cid, sec} = parseHash();
  // A page with demos waits for the demo code before its first paint, so nothing moves when the demos mount
  // (only the first such page ever waits: the code is then loaded for good). Welcome never loads it.
  const hasDemos = CHAPTERS[cid] && CHAPTERS[cid].sections.some(s=> (s.body || "").includes("data-widget"));
  if(hasDemos && !window.WIDGETS_READY && !bundleFailed){
    // the sidebar shows where the reader is from the first paint (opening the chapter later would move it)
    currentChapter = cid; currentSection = sec || CHAPTERS[cid].sections[0].id;
    highlightActive();
    DIY.runtime.loadBundle().then(()=> route(initial), ()=>{ bundleFailed = true; route(initial); });   // failed: render anyway, the demos say so
    return;
  }
  const toAnchor = !!pendingAnchor;   // render() scrolls to the anchor itself
  const st = history.state;
  jumping = true;
  if(!initial && cid === renderedChapter && document.querySelector("#content h1")){
    // same chapter (a section link, an old #chapter/section link, Back or Forward between sections): scroll only
    if(toAnchor){ const el = document.getElementById(pendingAnchor); pendingAnchor = null; if(el) el.scrollIntoView({block:"center"}); }
    else if(st && typeof st.y === "number"){ window.scrollTo(0, st.y); spyLock = null; spy(); }
    else scrollToSection(sec || CHAPTERS[cid].sections[0].id, true);
    return;
  }
  currentChapter = cid; currentSection = sec || CHAPTERS[cid].sections[0].id;
  const pid = partIdForChapter(cid);
  if(pid && collapsedParts.has(pid)){ collapsedParts.delete(pid); saveCollapsedParts(); buildSidebar(); }
  if(typeof closeDrawer === "function") closeDrawer(true);
  const done = readyResolve;
  DIY.qa.ready = new Promise(r=> readyResolve = r);
  render();
  if(!toAnchor){
    if(st && typeof st.y === "number"){   // Back / Forward: the position again once the demos have settled their heights
      window.scrollTo(0, st.y); spy();
      DIY.runtime.pending.then(()=> requestAnimationFrame(()=>{ if(jumping && renderedChapter === cid){ window.scrollTo(0, st.y); spy(); } }));
    }
    else if(sec && sec !== CHAPTERS[cid].sections[0].id){ window.scrollTo(0, 0); scrollToSection(sec, false); }   // a section link
    else window.scrollTo(0, 0);
  }
  if(!toAnchor && !(st && typeof st.y === "number")) resumeIfAsked(cid, sec);
  const chapter = CHAPTERS[cid], section = chapter.sections.find(s=> s.id===currentSection);
  if(!initial && !(sec && sec !== chapter.sections[0].id)){
    const title = document.querySelector("#content h1");
    if(title){ title.setAttribute("tabindex", "-1"); title.focus({preventScroll:true}); }
    const num = CHAPTER_NUMBERS[cid];
    const say = document.getElementById("announcer");
    if(say) say.textContent = chapter.title + (num ? `, chapter ${num} of ${NUMBERED_TOTAL}` : "") +
      (section && section.title !== chapter.title ? `: ${section.title}` : "");
  }
  // ready once the page's demos are set up (their code loads on the first page that has one), plus a frame
  DIY.runtime.pending.then(()=> requestAnimationFrame(()=>{ readyResolve(); if(done) done(); }));
}
window.addEventListener("hashchange", ()=> route(false));
// remember the reading position of this history entry, so Back returns to it
/* Resume (round3 uiux E-UX2, motivation E1): where the reader was, as {cid, section, frac, ts}. Written on a section
   change and every 2 s while scrolling. Continue on Welcome lands on that spot when it is the section it opens. */
let lastTimer = 0, lastAt = 0;
function sectionEl(cid, sec){ return sec === CHAPTERS[cid].sections[0].id ? document.querySelector("#content .ch-intro") : document.getElementById(sec); }
function saveLast(){
  const cid = currentChapter;
  if(cid !== renderedChapter || !(CHAPTER_NUMBERS[cid] || cid === "introduction")) return;
  const el = sectionEl(cid, currentSection);
  if(!el) return;
  const r = el.getBoundingClientRect(), frac = Math.max(0, Math.min(1, (90 - r.top) / Math.max(1, r.height)));
  DIY.store.set("last", {cid, section: currentSection, frac: +frac.toFixed(3), ts: Date.now()});
  lastAt = performance.now();
}
window.addEventListener("scroll", ()=>{
  if(performance.now() - lastAt > 2000){ saveLast(); return; }
  clearTimeout(lastTimer); lastTimer = setTimeout(saveLast, 2000);
}, {passive:true});
function readLast(){
  const l = DIY.store.get("last", null);
  return l && CHAPTERS[l.cid] && CHAPTERS[l.cid].sections.some(x=> x.id === l.section) && Number.isFinite(l.frac) && Number.isFinite(l.ts) ? l : null;
}
// Continue was pressed: once the page is drawn, return to the saved spot if this is that section
function resumeIfAsked(cid, sec){
  let ask = null;
  try{ ask = DIY.store.session.get("resume", null); DIY.store.session.remove("resume"); }catch(e){}
  const l = readLast();
  if(!ask || !l || l.cid !== cid || l.section !== (sec || CHAPTERS[cid].sections[0].id)) return;
  const go = ()=>{ const el = sectionEl(cid, l.section); if(!el) return; const r = el.getBoundingClientRect();
    window.scrollTo(0, Math.max(0, window.scrollY + r.top + r.height * l.frac - 90)); spy(); };
  go(); DIY.runtime.pending.then(()=> requestAnimationFrame(()=>{ if(renderedChapter === cid) go(); }));
}
// Back after a day or more: one quiet line under the app bar, gone after 8 s or on scroll
function welcomeBack(){
  const l = readLast();
  // on Welcome the Continue card already says it; the strip is for a reader who lands straight on a chapter
  if(!l || Date.now() - l.ts < 24 * 3600e3 || parseHash().cid === "welcome") return;
  // the first sentence of that chapter's In one breath; without one, the chapter's title
  const recap = typeof RECAPS !== "undefined" && RECAPS[l.cid] ? String(RECAPS[l.cid]).match(/^.*?[.!?](?=\s|$)/) : null;
  const line = recap ? `Last time: ${recap[0]}` : `You were reading ${CHAPTERS[l.cid].title}.`;
  const strip = h("div",{class:"welcome-back", role:"status"},
    h("span",{}, h("strong",{}, "Welcome back. "), line),
    h("a",{href: hrefFor(l.cid, l.section), onclick:()=>{ try{ DIY.store.session.set("resume", true); }catch(e){} close(); }}, "Pick up where you were"),
    h("button",{type:"button", class:"welcome-back-x", "aria-label":"Dismiss", onclick:()=> close()}, "×"));
  function close(){ strip.classList.add("gone"); setTimeout(()=> strip.remove(), 300); window.removeEventListener("scroll", onScroll); document.removeEventListener("keydown", onKey); }
  const onKey = e=>{ if(e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  let y0 = window.scrollY;
  const onScroll = ()=>{ if(Math.abs(window.scrollY - y0) > 40) close(); };
  document.body.appendChild(strip);
  setTimeout(()=> window.addEventListener("scroll", onScroll, {passive:true}), 400);
  setTimeout(close, 8000);
}

let posTimer = null;
// ...and save it the moment the reader leaves, before the address changes: the timer below may not have run yet
function savePos(){
  clearTimeout(posTimer);
  if((location.hash.replace(/^#/, "").split("/")[0] || "welcome") !== renderedChapter) return;
  try{ history.replaceState({y: Math.round(window.scrollY)}, ""); }catch(e){}
}
document.addEventListener("click", e=>{
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if(a && !e.defaultPrevented && !e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) savePos();
}, true);
window.addEventListener("scroll", ()=>{
  clearTimeout(posTimer);
  posTimer = setTimeout(()=>{
    // not once a link has moved the address to another chapter (its hashchange is still on the way)
    if((location.hash.replace(/^#/, "").split("/")[0] || "welcome") !== renderedChapter) return;
    try{ history.replaceState({y: Math.round(window.scrollY)}, ""); }catch(e){}
  }, 200);
}, {passive:true});

// A focused control that disables itself (Reset zoom once reset, Next on the last step) must not drop the keyboard
// to <body>: current browsers apply the HTML "focus fixup" rule and blur it. Focus moves to the nearest enabled
// control beside it, unless the demo has already put focus somewhere itself.
const ENABLED_CONTROLS = "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
let lastFocused = null;
document.addEventListener("focusin", e=>{ lastFocused = e.target; });
function keepFocus(el){
  if(el !== lastFocused || !el.disabled) return;
  const a = document.activeElement;
  if(a && a !== el && a !== document.body) return;          // the demo moved focus on purpose
  for(let scope = el.parentElement; scope && scope !== document.body; scope = scope.parentElement){
    const c = [...scope.querySelectorAll(ENABLED_CONTROLS)].filter(x=> x !== el && x.getClientRects().length);
    if(c.length){
      // the first enabled control after it in reading order, else the last one before it
      const after = c.find(x=> el.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
      (after || c[c.length - 1]).focus({preventScroll: true});
      return;
    }
    if(scope.matches("[data-widget], main, #sidebar, header")) return;
  }
}
// one polite line for screen readers (the page's live region)
function announce(text){
  const say = document.getElementById("announcer");
  if(say){ say.textContent = ""; requestAnimationFrame(()=>{ say.textContent = text; }); }
}
/* The sidebar's model card (round3 uiux D-UX5, motivation D2): the learner's one model, its simulated stage and
   three stage dots. It appears once Part III is opened or a choice is saved, and a click goes to the next
   unfinished step. The options button renames the model or resets it (with an inline confirm). */
function paintModelCard(){
  const card = document.getElementById("modelCard");
  if(!card || !DIY.model) return;
  const rec = DIY.model.get(), st = DIY.model.status(rec);
  card.hidden = !(rec.touched || DIY.model.exists() || DIY.store.get("model-card", false));
  document.getElementById("mcName").textContent = rec.name;
  document.getElementById("mcStatus").textContent = st.line;
  const main = document.getElementById("mcMain");
  main.setAttribute("href", st.href);
  const names = ["Pre-training", "Fine-tuning", "Preference tuning"], said = {empty: "not run", sample: "sample checkpoint", done: "simulated"};
  main.setAttribute("aria-label", `${rec.name}: ${st.line}. ${names.map((n, i)=> `${n}: ${said[st.dots[i]]}`).join(", ")}. Open the next step.`);
  main.title = `${rec.name} \u00b7 ${DIY.model.paramsText(rec)} params \u00b7 Data: ${DIY.model.dataLabel(rec)} \u00b7 Base: ${DIY.model.baseLabel(rec)}`;
  [...document.getElementById("mcDots").children].forEach((d, i)=>{ d.className = st.dots[i]; });
  // the growing mark (round3 aesthetics AES-D5): one pill per part, filled in the part's color when Part I is read,
  // when Part II is read, and once Part III's pre-training has run (simulated or a sample checkpoint)
  const partRead = id=>{ const p = PARTS.find(x=> x.id === id); return !!p && p.chapters.every(isChapterRead); };
  const fills = [partRead("part1"), partRead("part2"), !!rec.runs.base];
  const mark = document.getElementById("mcMark");
  if(mark) fills.forEach((on, i)=> mark.classList.toggle("f" + (i + 1), on));
  main.setAttribute("aria-label", main.getAttribute("aria-label") + ` Parts filled in: ${fills.filter(Boolean).length} of 3.`);
}
/* Progress options (round3 motivation E2): "Reset reading progress" asks inline, then clears what was read, where
   the reader was, the quick-check answers and the finish date. The model stays (the model card resets it). */
function initProgressMenu(){
  const more = document.getElementById("rcMore"), panel = document.getElementById("rcPanel");
  if(!more || !panel) return;
  const resetBtn = document.getElementById("rcReset"), confirmBox = document.getElementById("rcConfirm"), ask = document.getElementById("rcAsk");
  const asking = on=>{ confirmBox.hidden = !on; resetBtn.hidden = on; };
  const close = focus=>{ panel.hidden = true; asking(false); more.setAttribute("aria-expanded", "false"); if(focus) more.focus(); };
  more.addEventListener("click", ()=>{
    if(!panel.hidden){ close(false); return; }
    panel.hidden = false; more.setAttribute("aria-expanded", "true"); resetBtn.focus();
  });
  panel.addEventListener("keydown", e=>{ if(e.key === "Escape"){ e.stopPropagation(); close(true); } });
  resetBtn.addEventListener("click", ()=>{
    const n = Object.keys(CHAPTER_NUMBERS).filter(isChapterRead).length;
    ask.textContent = `Clear ${plural(n, "chapter")} of progress, your quick-check answers, guesses and challenges? Your model stays. This can’t be undone.`;
    asking(true); document.getElementById("rcNo").focus();
  });
  document.getElementById("rcNo").addEventListener("click", ()=>{ asking(false); resetBtn.focus(); });
  document.getElementById("rcYes").addEventListener("click", ()=>{
    readTimes = {}; completedSections.clear();
    ["read", "last", "checks", "finished", "goals", "predict"].forEach(k=> DIY.store.remove(k));
    announce("Reading progress cleared.");
    close(true);
    render();
  });
}
function initModelCard(){
  const card = document.getElementById("modelCard");
  if(!card || !DIY.model) return;
  const more = document.getElementById("mcMore"), panel = document.getElementById("mcPanel"), input = document.getElementById("mcInput");
  const confirmBox = document.getElementById("mcConfirm"), resetBtn = document.getElementById("mcReset");
  const renameForm = document.getElementById("mcRename");
  // while the reset confirm shows, the rename row steps aside: one solid button at a time (calm rule 1)
  const asking = on=>{ confirmBox.hidden = !on; resetBtn.hidden = on; renameForm.hidden = on; };
  const close = focus=>{ panel.hidden = true; asking(false); more.setAttribute("aria-expanded", "false"); if(focus) more.focus(); };
  more.addEventListener("click", ()=>{
    if(!panel.hidden){ close(false); return; }
    panel.hidden = false; more.setAttribute("aria-expanded", "true"); input.value = DIY.model.get().name; input.focus(); input.select();
  });
  renameForm.addEventListener("submit", e=>{
    e.preventDefault();
    DIY.model.update({name: input.value.trim() || DIY.model.DEFAULT_NAME, touched: true});
    announce(`Model renamed to ${DIY.model.get().name}.`); close(true);
  });
  panel.addEventListener("keydown", e=>{ if(e.key === "Escape"){ e.stopPropagation(); close(true); } });
  document.getElementById("mcName").addEventListener("dblclick", e=>{ e.preventDefault(); if(panel.hidden) more.click(); });
  resetBtn.addEventListener("click", ()=>{ asking(true); document.getElementById("mcResetNo").focus(); });
  document.getElementById("mcResetNo").addEventListener("click", ()=>{ asking(false); resetBtn.focus(); });
  document.getElementById("mcResetYes").addEventListener("click", ()=>{
    DIY.model.reset(); DIY.store.set("model-card", true);       // the card stays: the learner is still in the workbench
    announce("Your model is back to the defaults."); close(true);
  });
  DIY.model.on(paintModelCard);
  paintModelCard();
}
document.addEventListener("DOMContentLoaded", ()=>{
  initModelCard();
  initProgressMenu();
  new MutationObserver(muts=> muts.forEach(m=> keepFocus(m.target)))
    .observe(document.body, {attributes: true, attributeFilter: ["disabled"], subtree: true});
  const sb = document.getElementById("sidebar");
  if(sb){ sb.addEventListener("scroll", fadeSidebar, {passive:true}); window.addEventListener("resize", fadeSidebar); }
  const {cid} = parseHash();
  const pid = partIdForChapter(cid);
  if(pid) collapsedParts.delete(pid);
  buildSidebar();
  // storage blocked (private mode, strict settings): say so once, quietly, instead of forgetting silently (review 2026-12 ENG-09)
  if(!DIY.store.available){ const rc = document.getElementById("readCount"); if(rc && !rc.querySelector(".storage-note")) rc.appendChild(h("p",{class:"storage-note", "data-testid":"storage-note"}, "This browser isn’t saving anything, so your progress resets when you close the tab.")); }
  initTheme();
  welcomeBack();
  route(true);
  initAppBar();
  initSheet();
  // "Skip to content": straight to the page title, without touching the hash (the router owns it)
  const skip = document.querySelector(".skip-link");
  if(skip) skip.addEventListener("click", e=>{
    e.preventDefault();
    const t = document.querySelector("#content h1");
    if(t){ t.setAttribute("tabindex", "-1"); t.focus(); }
  });
});

/* ---- Keep keyboard focus when a demo redraws itself ----
   Many demos rebuild their card on a click. The clicked control is then gone and focus would fall to
   <body>, so a keyboard user loses their place. After the event, if that happened, focus the control's
   replacement: the same kind of control with the same label, else the one in the same position. */
const FOCUSABLE = "button, input, select, textarea, [tabindex]:not([tabindex='-1'])";
["click", "change", "keydown"].forEach(type => document.addEventListener(type, e=>{
  if(type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
  const el = e.target && e.target.closest ? e.target.closest(FOCUSABLE) : null;
  const w = el && el.closest("[data-widget]");
  if(!w) return;
  const all = [...w.querySelectorAll(FOCUSABLE)];
  const key = {tag: el.tagName, text: (el.textContent || "").trim(), label: el.getAttribute("aria-label"), pos: all.indexOf(el)};
  const same = x => x.tagName === key.tag && (x.textContent || "").trim() === key.text && x.getAttribute("aria-label") === key.label;
  const nth = all.filter(same).indexOf(el);
  setTimeout(()=>{
    if((el.isConnected && !el.disabled) || !w.isConnected) return;   // still usable, or the whole demo left
    const a = document.activeElement;
    if(a && a !== document.body && a !== document.documentElement) return;
    const every = [...w.querySelectorAll(FOCUSABLE)];
    const usable = x => !x.disabled && x.getClientRects().length;
    const matches = every.filter(x => usable(x) && same(x));
    // else the control now in the same place; if that one is disabled (a run just started or ended),
    // the nearest usable control after it, then before it
    let to = matches[nth] || matches[0];
    if(!to && key.pos >= 0){
      to = every.slice(key.pos).find(usable) || every.slice(0, key.pos).reverse().find(usable);
    }
    if(to) to.focus({preventScroll:true});
  }, 0);
}, true));

/* ---- Phone app bar and drawer ----
   At 900px and below the sidebar is an off-canvas drawer: a scrim behind it, Escape and a tap outside
   close it, Tab stays inside it while open, and while closed it is inert (not focusable, not read out). */
const phoneMQ = window.matchMedia("(max-width:900px)");
const MENU_ICONS = {
  open: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
function drawerOpen(){ const sb = document.getElementById("sidebar"); return !!(sb && sb.classList.contains("open")); }
function syncDrawer(){
  const sb = document.getElementById("sidebar"), tg = document.getElementById("mobileToggle"), scrim = document.getElementById("scrim");
  if(!sb || !tg) return;
  const open = phoneMQ.matches && drawerOpen();
  sb.inert = phoneMQ.matches && !open;
  document.body.classList.toggle("sidebar-open", open);
  if(scrim) scrim.hidden = !open;
  tg.setAttribute("aria-expanded", String(open));
  tg.setAttribute("aria-label", open ? "Close chapters" : "Chapters");
  tg.innerHTML = open ? MENU_ICONS.close : MENU_ICONS.open;
}
function openDrawer(){
  const sb = document.getElementById("sidebar");
  if(!sb) return;
  sb.classList.add("open"); syncDrawer();
  document.getElementById("appbar").classList.remove("away");
  const row = sb.querySelector(".nav-section.active") || sb.querySelector(".nav-chapter.active") || sb.querySelector("button, a");
  if(row){ row.scrollIntoView({block:"center"}); row.focus({preventScroll:true}); }
}
function closeDrawer(fromNav){
  const sb = document.getElementById("sidebar");
  if(!sb || !sb.classList.contains("open")) { syncDrawer(); return; }
  sb.classList.remove("open"); syncDrawer();
  if(!fromNav) document.getElementById("mobileToggle").focus();
}
function initAppBar(){
  const tg = document.getElementById("mobileToggle"), scrim = document.getElementById("scrim"), bar = document.getElementById("appbar");
  if(!tg || !bar) return;
  tg.addEventListener("click", ()=> drawerOpen() ? closeDrawer() : openDrawer());
  if(scrim) scrim.addEventListener("click", ()=> closeDrawer());
  document.addEventListener("keydown", e=>{
    if(!drawerOpen() || !phoneMQ.matches) return;
    if(e.key === "Escape"){ e.preventDefault(); closeDrawer(); return; }
    if(e.key !== "Tab") return;
    // focus trap: the drawer's controls plus the toggle that closes it
    const sb = document.getElementById("sidebar");
    const items = [tg, ...[...sb.querySelectorAll("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])")]
      .filter(el => !el.disabled && el.getClientRects().length)];
    // move focus ourselves on every Tab, so it can never slip to the app bar's other buttons
    const i = items.indexOf(document.activeElement), n = items.length;
    e.preventDefault();
    items[i === -1 ? 0 : (i + (e.shiftKey ? -1 : 1) + n) % n].focus();
  });
  const onMQ = ()=>{ if(!phoneMQ.matches) document.getElementById("sidebar").classList.remove("open"); syncDrawer(); };
  if(phoneMQ.addEventListener) phoneMQ.addEventListener("change", onMQ); else phoneMQ.addListener(onMQ);
  // the bar steps out of the way while you read down, and comes back as soon as you scroll up
  const shortMQ = window.matchMedia("(min-width:901px) and (max-height:700px)");
  let lastY = window.scrollY, ticking = false;
  // the page knows when the phone bar has stepped away (a class on <html>, cheaper than a body:has() rule), so a
  // stuck run control can sit at the top edge instead of under the bar (round3 I-C4)
  new MutationObserver(()=> document.documentElement.classList.toggle("bar-away", bar.classList.contains("away")))
    .observe(bar, {attributes: true, attributeFilter: ["class"]});
  window.addEventListener("scroll", ()=>{
    if(ticking) return; ticking = true;
    requestAnimationFrame(()=>{
      ticking = false;
      const y = window.scrollY, dy = y - lastY; lastY = y;
      const focusInBar = bar.contains(document.activeElement);
      if(jumping) bar.classList.remove("away");
      else if(y > 120 && dy > 8 && !focusInBar && !drawerOpen()) bar.classList.add("away");
      else if(dy < -4 || y < 120 || focusInBar) bar.classList.remove("away");
      bar.classList.toggle("scrolled", y > 8);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const read = (max > 0 ? Math.min(100, y/max*100) : 0).toFixed(1) + "%";
      bar.style.setProperty("--read", read);
      const cb = document.querySelector(".content > .context-bar");
      if(cb){
        cb.style.setProperty("--read", read);
        cb.classList.toggle("scrolled", y > 8);
        const inBar = cb.contains(document.activeElement);
        if(!shortMQ.matches || jumping || inBar || dy < -4 || y < 120) cb.classList.remove("away");
        else if(dy > 8) cb.classList.add("away");
      }
    });
  }, {passive:true});
  bar.addEventListener("focusin", ()=> bar.classList.remove("away"));
  syncDrawer();
}
