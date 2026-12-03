/* ==========================================================================
   Interactive widgets: vanilla JS, no dependencies, fully offline.
   Each widget is a function(container) that renders itself into `container`.
   Registered in WIDGETS keyed by the data-widget attribute used in content.js.
   ========================================================================== */

/* ---------------------------- small helpers ---------------------------- */
/* One formula for every model number on the site (size sandbox, project setup, blueprint, simulated runs).
   Canonical shape 8 x 256, 8 heads, context 512, vocab 10,000 -> 8,986,880 parameters (RMSNorm gains included). */
const TOKEN_IDS = {the:464, cat:5089, sat:3332, on:319, mat:7421, king:2204, paris:6130, red:1107, happy:3890, tea:8452};
function tokenId(word){
  if(TOKEN_IDS[word] != null) return TOKEN_IDS[word];
  let h2 = 0; for(const c of word) h2 = (h2*131 + c.charCodeAt(0)) % 9000;   // any other word: a stable ID below 10,000
  return 500 + h2;
}
// modelMath(cfg), the one formula behind every parameter count, lives in model.js (loaded on every page)

/* Theme changes repaint in place: canvases and computed colors redraw, nothing re-mounts, no state is lost.
   The listener removes itself once its demo has left the page. */
function onTheme(container, redraw){
  const handler = ()=>{ if(!container.isConnected){ document.removeEventListener("diy:theme", handler); return; } redraw(); };
  document.addEventListener("diy:theme", handler);
}
/* A loop keeps going only while its demo is still on the page. */
function alive(container){ return container.isConnected; }

/* The ink with the higher contrast on a computed background: "rgb(...)" or "color(srgb r g b)". */
function inkFor(bg){
  let m = (bg.match(/[\d.]+/g) || [255,255,255]).map(Number);
  if(bg.startsWith("color(")) m = m.map(v=> v*255);
  const lin = v=>{ v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); };
  const L = 0.2126*lin(m[0]) + 0.7152*lin(m[1]) + 0.0722*lin(m[2]);
  return (L+0.05)/0.0535 >= 1.05/(L+0.05) ? "var(--ink-dark)" : "var(--ink-light)"; // 0.0535: luminance of --ink-dark plus 0.05
}

function softmax(arr, temp=1){
  const t = Math.max(temp, 0.05);
  const scaled = arr.map(x => x / t);
  const m = Math.max(...scaled);
  const exps = scaled.map(x => Math.exp(x - m));
  const s = exps.reduce((a,b)=>a+b, 0);
  return exps.map(x => x / s);
}
function fmtPct(x){ return (x*100).toFixed(1) + "%"; }
/* "Hover" on a mouse, "Tap" on a touch screen (styles.css swaps .hint-fine and .hint-touch) */
function hoverWord(){ return [h("span",{class:"hint-fine"},"Hover"), h("span",{class:"hint-touch"},"Tap")]; }
function pgHead(label){
  return h("div", {class:"pg-head"}, h("span",{class:"pg-dot", "aria-hidden":"true"}), h("h3",{class:"pg-label"}, label));
}
/* A demo's status line for screen readers (round3 accessibility B-A11Y-3, check "live"): visually hidden, polite,
   and given one plain sentence after the demo's main action. Returns the function that sets it. */
function liveLine(parent){
  const el = h("p",{class:"sr-only", role:"status"});
  parent.appendChild(el);
  return text=>{ el.textContent = text; };
}
/* Guess first (round3 learning E-4): one tap before the result, kept in "predict". It never locks the demo: act
   without guessing and it just says what happened. The question and the answer share one grid cell, so the card
   keeps its height when the answer replaces the question. guessRow({id, q, options, answer, why}) returns
   {el, reveal(actual?)}; reveal is called by the demo when the result shows (once is enough). */
function guessRow({id, q, options, answer, why, skipLabel, onSkip}){
  const all = ()=>{ const v = DIY.store.get("predict", {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
  const save = patch=>{ const v = all(); v[id] = {...(v[id] || {}), ...patch}; DIY.store.set("predict", v); };
  let st = all()[id] || {};
  // spoken through the page's one announcer, so the demo's own status line stays the demo's
  const out = h("p",{class:"guess-out"});
  const chips = options.map((label, i)=> h("button",{type:"button", class:"chip guess-chip", "aria-pressed":"false", onclick:()=>{
    st = {...st, pick: i}; save({pick: i}); paint(); }}, label));
  const skip = h("button",{type:"button", class:"guess-skip", onclick:()=>{ st = {...st, skipped: true}; save({skipped: true}); paint(); if(onSkip) onSkip(); }}, skipLabel || "Skip");
  const ask = h("div",{class:"guess-ask"}, h("span",{class:"guess-k"}, "Guess first"), h("span",{class:"guess-q"}, q),
    h("span",{class:"guess-opts", role:"group", "aria-label":"Your guess"}, ...chips, skip));
  const el = h("div",{class:"guess"}, ask, out);
  function paint(){
    chips.forEach((c, i)=> c.setAttribute("aria-pressed", String(st.pick === i)));
    // one tap: a pick (or Skip) closes the question and the line under it takes its place
    const closed = !!(st.done || st.skipped || Number.isInteger(st.pick));
    const hadFocus = ask.contains(document.activeElement);
    ask.style.visibility = closed ? "hidden" : ""; ask.inert = closed;
    // the demo's answer (its Notice line, a drawn hint) waits for the guess (review 2026-12 LRN-02)
    const state = st.done ? "done" : st.skipped ? "skipped" : Number.isInteger(st.pick) ? "picked" : "open";
    if(el.dataset.state !== state){ el.dataset.state = state; el.dispatchEvent(new CustomEvent("guesschange", {bubbles: true})); }
    out.classList.toggle("shown", closed);
    if(st.done) out.textContent = st.text;
    else if(Number.isInteger(st.pick)) out.textContent = `You guessed ${options[st.pick]}. Now try it.`;
    else if(st.skipped) out.textContent = "No guess this time. Try it and see.";
    // the question just closed under the keyboard: move on into the demo instead of dropping focus
    if(closed && hadFocus){ const next = el.parentElement && [...el.parentElement.querySelectorAll("button:not([disabled]), input, select, textarea")].find(x=> !el.contains(x)); if(next) next.focus({preventScroll: true}); }
  }
  function reveal(actual){
    if(st.done) return;
    const right = typeof answer === "function" ? answer(actual) : answer;
    const it = options[right];
    const text = (Number.isInteger(st.pick) ? (st.pick === right ? `You guessed ${options[st.pick]}. Right: ` : `You guessed ${options[st.pick]}. It was ${it}: `) : `It was ${it}: `)
      + (typeof why === "function" ? why(actual) : why);
    st = {...st, done: true, text}; save({done: true, text, pick: st.pick}); paint();
    if(typeof announce === "function") announce(text);
  }
  paint();
  return {el, reveal, closed: ()=> el.dataset.state !== "open"};
}
/* Round percentages so they add up to exactly 100 (largest remainder). */
function pct100(ws){
  const raw = ws.map(w => w*100), fl = raw.map(Math.floor);
  let left = 100 - fl.reduce((a,b)=>a+b,0);
  raw.map((r,i)=>[r-fl[i],i]).sort((a,b)=>b[0]-a[0]).slice(0,left).forEach(([,i])=>fl[i]++);
  return fl;
}
/* a standard normal draw from a uniform generator (Box-Muller) */
function gauss(rnd){ return Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(2*Math.PI*rnd()); }
function seededRandom(seed){
  let s = seed % 2147483647; if (s <= 0) s += 2147483646;
  return function(){ s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

/* ============================================================
   0) SHARED TRAINING TEXT  (what-is-an-lm)
   One editable text feeds both the counting pass and the predictor,
   as in the chapter: edit it once and both demos retrain on it.
   ============================================================ */
const TRAINING_TEXT_DEFAULT = "the little cat found a red ball. the little cat pushed the ball. the little dog found the red ball. the little dog chased the ball. the little bird saw the blue sky. the little cat and the little dog played near the ball.";
let trainingTextValue = TRAINING_TEXT_DEFAULT;
function trainingWords(text){
  return text.toLowerCase().replace(/([.,!?;:])/g, " $1 ").split(/\s+/).filter(Boolean);
}
function setTrainingText(v){
  trainingTextValue = v;
  document.dispatchEvent(new CustomEvent("lmc:training-text"));
}
// Widgets are re-created on every page render, so a listener removes itself once its widget is gone.
function onTrainingText(container, fn){
  const handler = ()=>{ if(!container.isConnected){ document.removeEventListener("lmc:training-text", handler); return; } fn(); };
  document.addEventListener("lmc:training-text", handler);
}
function mountTrainingText(container){
  container.innerHTML = "";
  container.appendChild(pgHead("Training text"));
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  // (its one-line note became the card's Try / Notice)
  const ta = h("textarea",{rows:4, "aria-label":"Training text"});
  ta.value = trainingTextValue;
  const count = h("span",{class:"hint-text"});
  const showCount = ()=>{ count.textContent = `${trainingWords(trainingTextValue).length} words and punctuation marks`; };
  ta.addEventListener("input", e=>{ setTrainingText(e.target.value); showCount(); });
  body.appendChild(h("div",{class:"ctrl"}, ta));
  const say = liveLine(body);
  body.appendChild(h("div",{class:"btnrow", style:"align-items:center;"},
    h("button",{class:"btn secondary", onclick:()=>{ ta.value = TRAINING_TEXT_DEFAULT; setTrainingText(TRAINING_TEXT_DEFAULT); showCount();
      say(`Training text reset: ${count.textContent}. The demos below retrained on it.`); }}, "Reset text"),
    count));
  showCount();
  return {
    getState: ()=> ({text: trainingTextValue}),
    setState: s=>{ if(s && typeof s.text === "string" && s.text !== trainingTextValue){ ta.value = s.text; setTrainingText(s.text); showCount(); } },
  };
}

/* ============================================================
   1) N-GRAM PREDICTOR  (what-is-an-lm)
   ============================================================ */
function mountNgram(container){
  const DEFAULT_TEXT = "the little cat found a little box the little cat found a little mouse the little mouse ran away the little cat sat on the box the little dog found the little cat the little dog and the little cat played all day near the little box";

  const shared = container.hasAttribute("data-shared-text");
  const state = { text: shared ? trainingTextValue : DEFAULT_TEXT, temp: 0.7, prompt: "the little" };
  if(shared) onTrainingText(container, ()=>{ state.text = trainingTextValue; renderPredictionHook(); });
  let renderPredictionHook = ()=>{};

  function buildModel(text){
    const words = shared ? trainingWords(text) : text.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const uni = {}, bi = {}, tri = {};
    words.forEach((w,i)=>{
      uni[w] = (uni[w]||0)+1;
      if(i>=1){ const p=words[i-1]; bi[p]=bi[p]||{}; bi[p][w]=(bi[p][w]||0)+1; }
      if(i>=2){ const ctx=words[i-2]+" "+words[i-1]; tri[ctx]=tri[ctx]||{}; tri[ctx][w]=(tri[ctx][w]||0)+1; }
    });
    return {words, uni, bi, tri};
  }

  function predict(model, promptWords){
    const n = promptWords.length;
    let table, srcLabel;
    if(n>=2){
      const ctx = promptWords[n-2]+" "+promptWords[n-1];
      if(model.tri[ctx]){ table = model.tri[ctx]; srcLabel = `trigram "${ctx}"`; }
    }
    if(!table && n>=1){
      const ctx = promptWords[n-1];
      if(model.bi[ctx]){ table = model.bi[ctx]; srcLabel = `bigram "${ctx}"`; }
    }
    if(!table){ table = model.uni; srcLabel = "unigram (frequency)"; }
    const all = Object.entries(table).sort((a,b)=>b[1]-a[1]);
    const entries = all.slice(0,6);
    const total = entries.reduce((s,[,c])=>s+c,0);
    return {entries, all, total, srcLabel};
  }

  // Built once. Typing, sliding, sampling and Reset update the nodes in place, so the control just used keeps
  // focus and the bars ease to their new lengths.
  container.innerHTML = "";
  container.appendChild(pgHead("Predict the next word: a real n-gram model"));
  const body = h("div", {class:"pg-body"});
  container.appendChild(body);
  body.appendChild(h("div",{class:"pg-note"}, shared
    ? "Type a prompt, or click any predicted word to append it and keep going. The model learned from the training text above, and backs off from trigram → bigram → unigram."
    : "Edit the training text, then type a prompt below. Or click any predicted word to append it and keep going. The model backs off from trigram → bigram → unigram."));
  let ta = null;
  if(!shared){
    ta = h("textarea", {rows:3, "aria-label":"Training text", oninput:e=>{ state.text=e.target.value; renderPrediction(); }});
    ta.value = state.text;
    body.appendChild(h("div",{class:"ctrl"}, h("label",{},"Training text"), ta));
  }
  // The prompt grows as words are appended, so it is a wrapping box that grows with its text (up to about
  // six lines, then scrolls) and always keeps the newest words in view.
  const promptInput = h("textarea",{rows:2, class:"ng-prompt", spellcheck:"false", "aria-label":"Prompt",
    oninput:e=>{ state.prompt=e.target.value; fitPrompt(); renderPrediction(); }});
  promptInput.value = state.prompt;
  // A textarea can't color part of its text, so a backdrop behind it repeats the text exactly, with the word just
  // added marked: it shows a tint that fades over 600ms (interaction S-03, the new-text tint).
  const backdrop = h("div",{class:"ng-backdrop", "aria-hidden":"true"});
  const syncBackdrop = ()=>{ backdrop.style.height = promptInput.style.height; backdrop.scrollTop = promptInput.scrollTop; };
  promptInput.addEventListener("scroll", syncBackdrop, {passive:true});
  const fitPrompt = (toEnd)=>{
    promptInput.style.height = "auto";
    promptInput.style.height = Math.min(promptInput.scrollHeight + 2, 150) + "px";
    if(toEnd){ promptInput.scrollTop = promptInput.scrollHeight; }
    syncBackdrop();
  };
  const setPrompt = (text, added)=>{
    state.prompt = text; promptInput.value = text;
    if(added) say(`Added “${added}”. The prompt now reads: ${text}.`);
    backdrop.replaceChildren();
    if(added && text.endsWith(added)){
      backdrop.append(text.slice(0, text.length - added.length), h("mark",{class:"ng-new"}, added));
    } else backdrop.textContent = text;
    fitPrompt(true);
    if(document.activeElement === promptInput) promptInput.setSelectionRange(text.length, text.length);
    renderPrediction();
  };
  promptInput.addEventListener("input", ()=>{ backdrop.textContent = promptInput.value; syncBackdrop(); });
  backdrop.textContent = state.prompt;
  body.appendChild(h("div",{class:"ctrl ng-prompt-wrap"}, h("label",{},"Prompt"), h("div",{class:"ng-field"}, backdrop, promptInput)));

  const controls = h("div",{class:"controls"});
  const tempLabel = h("label",{}, "Temperature", h("span",{},state.temp.toFixed(2)));
  const tempSlider = h("input",{type:"range",min:"0.1",max:"2",step:"0.05",value:state.temp, "aria-label":"Temperature",
    oninput:e=>{ state.temp=parseFloat(e.target.value); tempLabel.lastChild.textContent=state.temp.toFixed(2); renderPrediction(); }});
  controls.appendChild(h("div",{class:"ctrl"}, tempLabel, tempSlider));
  body.appendChild(controls);

  // roll the temperature-weighted dice over every candidate, not just the six bars shown
  const sampleNext = ()=>{
    const model = buildModel(state.text);
    const promptWords = state.prompt.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if(!model.words.length) return;
    const {all} = predict(model, promptWords);
    const probs = softmax(all.map(([,c])=>Math.log(c)), state.temp);
    let r = Math.random(), i = 0;
    while(i < probs.length-1 && (r -= probs[i]) > 0) i++;
    setPrompt((state.prompt+" "+all[i][0]).trim(), all[i][0]);
  };
  const sampleBtn = h("button",{class:"btn", onclick:sampleNext}, "Sample next word");
  const say = liveLine(body);
  body.appendChild(h("div",{class:"btnrow"}, sampleBtn,
    h("button",{class:"btn secondary", onclick:()=>{
      if(!shared){ state.text = DEFAULT_TEXT; ta.value = DEFAULT_TEXT; }
      state.temp = 0.7; tempSlider.value = 0.7; tempLabel.lastChild.textContent = "0.70";
      setPrompt("the little");
    }}, "Reset")));

  // the predictions: six rows kept by position, then one "others" row, then the note on which counts were used
  const empty = h("p",{class:"hint-text"});
  const bars = h("div",{class:"bars"});
  const rows = DIY.kit.list(bars, {key: (_, i)=> i,
    make: ()=>{
      const b = h("button",{type:"button", class:"tok", onclick:()=> setPrompt((state.prompt+" "+b.dataset.word).trim(), b.dataset.word)});
      return h("div",{class:"bar-row"}, b, h("div",{class:"bar-track"}, h("div",{class:"bar-fill"})), h("span",{class:"bar-pct"}));
    },
    update: (row, item)=>{
      row.hidden = !item;   // six rows always exist; fewer candidates hide the rest (a focused row is never removed)
      if(!item) return;
      const [word, p] = item;
      const [b, track, pct] = row.children;
      b.dataset.word = word; b.textContent = word; b.title = `Click to append "${word}"`;
      track.firstChild.style.width = `${Math.max(p*100,0.5)}%`; pct.textContent = fmtPct(p);
    }});
  const othersLabel = h("span",{class:"tok unclickable"}), othersFill = h("div",{class:"bar-fill muted"}), othersPct = h("span",{class:"bar-pct"});
  const othersRow = h("div",{class:"bar-row out"}, othersLabel, h("div",{class:"bar-track"}, othersFill), othersPct);
  const srcNote = h("div",{class:"hint-text"});
  body.appendChild(empty); body.appendChild(bars); body.appendChild(othersRow); body.appendChild(srcNote);

  function renderPrediction(){
    const model = buildModel(state.text);
    const promptWords = state.prompt.trim().toLowerCase().split(/\s+/).filter(Boolean);
    // with no training text there is nothing to count: say so, and don't offer a button that does nothing
    sampleBtn.disabled = model.words.length===0;
    const {entries, all, srcLabel} = model.words.length ? predict(model, promptWords) : {entries: [], all: []};
    const none = entries.length === 0;
    empty.hidden = !none;
    empty.textContent = model.words.length===0 ? "Add some training text above to get predictions." : "No data yet. Add more training text.";
    if(none){ rows.set(Array(6).fill(null)); othersRow.hidden = true; srcNote.textContent = ""; return; }
    // probabilities over every candidate, exactly what "Sample next word" draws from; show the top 6
    const probsAll = softmax(all.map(([,c])=>Math.log(c)), state.temp);
    rows.set(Array.from({length: 6}, (_, i)=> entries[i] ? [entries[i][0], probsAll[i]] : null));
    // the word just used can land in a row that is now hidden (fewer candidates): keep the keyboard on the list
    const a = document.activeElement;
    if(a && bars.contains(a) && a.closest(".bar-row").hidden) bars.querySelector(".bar-row:not([hidden]) .tok").focus({preventScroll:true});
    const others = all.length - entries.length;
    othersRow.hidden = others <= 0;
    if(others > 0){
      const rest = probsAll.slice(entries.length).reduce((a,b)=>a+b,0);
      othersLabel.textContent = `…${others} other${others>1?"s":""}`;
      othersFill.style.width = `${Math.max(rest*100,0.5)}%`; othersPct.textContent = fmtPct(rest);
    }
    // say which counts were used, and why, in the reader's words ("backed off" only when the longest context had no data)
    const level = srcLabel.split(" ")[0];
    const n = promptWords.length, last2 = promptWords.slice(-2).join(" "), last1 = promptWords[n-1];
    srcNote.textContent = level==="trigram" ? `Using the trigram "${last2}." Click a word to add it.`
      : level==="bigram" ? (n>=2 ? `No trigram for "${last2}," so it backed off to the bigram "${last1}." Click a word to add it.` : `Using the bigram "${last1}." Click a word to add it.`)
      : n>=1 ? `No match for the last ${n>=2 ? "two words" : "word"}, so it backed off to plain word counts. Click a word to add it.`
      : `No prompt yet, so it uses plain word counts. Click a word to add it.`;
  }
  renderPredictionHook = renderPrediction;
  renderPrediction();
  requestAnimationFrame(()=> fitPrompt(true));
  return {
    getState: ()=> ({prompt: state.prompt, temp: state.temp}),
    setState: s=>{
      if(!s) return;
      if(typeof s.temp === "number" && s.temp >= 0.1 && s.temp <= 2){ state.temp = s.temp; tempSlider.value = s.temp; tempLabel.lastChild.textContent = s.temp.toFixed(2); }
      if(typeof s.prompt === "string") setPrompt(s.prompt); else renderPrediction();
    },
  };
}

/* ============================================================
   1b) TRAINING PASS: step-by-step n-gram counting  (what-is-an-lm)
   ============================================================ */
function mountTrainingPass(container){
  const MAX_WORDS = 400; // keeps the step-through snappy on a pasted essay
  let words = [], total = 0;
  let pos = 0;
  function loadText(){ words = trainingWords(trainingTextValue).slice(0, MAX_WORDS); total = words.length; pos = 0; }
  loadText();
  onTrainingText(container, ()=>{ if(run) run.pause("text"); loadText(); build(); });

  function ctxInfo(i){
    const next = words[i];
    if(i>=2) return {type:"trigram", context: words[i-2]+" "+words[i-1], next};
    if(i>=1) return {type:"bigram", context: words[i-1], next};
    return {type:"unigram", context:"start", next};
  }
  function rawContextLabel(type, context){ return type==="unigram" ? "anywhere" : context; }

  // committed rows for words[0..pos)
  function buildRows(uptoExclusive){
    const rows = new Map(); // key -> {type,context,next,count,lastStep}
    const contextTotals = new Map(); // `${type}|${context}` -> total count
    for(let i=0;i<uptoExclusive;i++){
      const steps = [];
      steps.push({type:"unigram", context:"anywhere", next:words[i]});
      if(i>=1) steps.push({type:"bigram", context:words[i-1], next:words[i]});
      if(i>=2) steps.push({type:"trigram", context:words[i-2]+" "+words[i-1], next:words[i]});
      steps.forEach(s=>{
        const key = `${s.type}|${s.context}|${s.next}`;
        const row = rows.get(key) || {...s, count:0};
        row.count++; row.lastStep=i;
        rows.set(key,row);
        const ck = `${s.type}|${s.context}`;
        contextTotals.set(ck, (contextTotals.get(ck)||0)+1);
      });
    }
    return {rows, contextTotals};
  }

  // The header and the run control are built once; only the view under them redraws as words are counted.
  // A new training text rebuilds the whole card (the run's length changes with it).
  let run = null, rc = null, view = null;
  function build(){
    container.innerHTML="";
    container.appendChild(pgHead("Training the model"));
    const body = h("div",{class:"pg-body"});
    container.appendChild(body);
    run = DIY.run.create({total: Math.max(total, 1), durationMs: Math.max(total, 1)*220, ease: "linear", alive: ()=> alive(container),
      step(){ if(pos < total) pos++; }, draw(){ render(); }, reset(){ pos = 0; }});
    rc = DIY.run.controls(run, {stepLabel: "Words seen",
      batches: [{label:"+1 word", n:1, aria:"Count one more word"}],
      describe: (s, n)=> `${s[0].toUpperCase()}${s.slice(1)}. ${n} of ${total} words seen.`});
    if(total === 0) rc.el.querySelectorAll("button").forEach(b=> b.disabled = true);
    body.appendChild(rc.el);
    view = h("div",{class:"tp-view"});
    body.appendChild(view);
    stream = null;   // a new text: the view is built afresh
    render();
  }

  // The view is built once per training text and updated in place on every word: the window's chips change state,
  // the next-example card refreshes, and the table keeps its rows (keyed) and its scroll position.
  let progFill = null, stream = null, nextCard = null, tbodyRows = null, tableWrap = null;
  function buildView(){
    view.innerHTML = "";
    const progTrack = h("div",{class:"bar-track", style:"height:8px;margin-bottom:20px;"});
    progFill = h("div",{class:"bar-fill", style:"width:0%"});
    progTrack.appendChild(progFill);
    view.appendChild(progTrack);
    const cols = h("div",{class:"pg-cols", style:"display:grid;grid-template-columns:var(--cols, 1.6fr 1fr);gap:16px;margin-bottom:18px;"});
    const windowCard = h("div",{class:"tp-card"});
    windowCard.appendChild(h("div",{style:"display:flex;justify-content:space-between;gap:8px;margin-bottom:10px;"},
      h("span",{class:"label"},"Sliding training window"),
      h("span",{class:"tp-note", style:"font-size:.75rem;color:var(--text-faint);"},"current word is highlighted")));
    stream = h("div",{class:"tp-stream"});
    words.forEach(w=> stream.appendChild(h("span",{class:"tp-word"}, w)));
    windowCard.appendChild(stream);
    cols.appendChild(windowCard);
    nextCard = h("div",{class:"tp-card tp-next", "aria-live":"off"});
    cols.appendChild(nextCard);
    view.appendChild(cols);
    view.appendChild(h("div",{class:"label", style:"margin-bottom:8px;"},"Raw model table"));
    tableWrap = h("div",{class:"raw-table", style:"max-height:280px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;"});
    const table = h("table",{});
    const thead = h("thead",{}, h("tr",{style:"position:sticky;top:0;background:var(--bg-elev-2);"},
      ...["type","context","next","count","probability"].map(x=> h("th",{}, x))));
    const tbody = h("tbody",{});
    table.append(thead, tbody);
    tableWrap.appendChild(table);
    view.appendChild(tableWrap);
    tbodyRows = DIY.kit.list(tbody, {
      key: r=> `${r.type}|${r.context}|${r.next}`,
      make: ()=> h("tr",{}, h("td",{style:"color:var(--accent);font-weight:700;"}), h("td",{style:"font-family:var(--font-mono);color:var(--text-dim);"}),
        h("td",{style:"font-family:var(--font-mono);font-weight:700;"}), h("td",{style:"font-family:var(--font-mono);"}), h("td",{style:"font-family:var(--font-mono);color:var(--accent-3);"})),
      update: (tr, r)=>{
        const c = tr.children;
        c[0].textContent = r.type; c[1].textContent = r.context; c[2].textContent = r.next;
        c[3].textContent = r.countText; c[4].textContent = r.probText;
        tr.classList.toggle("pending", !!r.isPending);
      },
    });
  }

  function render(){
    if(!stream || stream.children.length !== words.length) buildView();
    progFill.style.width = `${total ? (pos/total*100).toFixed(1) : 0}%`;
    [...stream.children].forEach((sp, i)=> sp.className = "tp-word" + (i < pos ? " seen" : i === pos ? " current" : ""));

    // next example
    nextCard.replaceChildren(h("div",{class:"label"},"Next example"));
    if(pos<total){
      const info = ctxInfo(pos);
      nextCard.appendChild(h("div",{style:"display:flex;align-items:center;gap:8px;font-family:var(--font-mono);font-size:.85rem;"},
        h("span",{class:"tp-chip"}, info.type==="unigram" ? "(start of text)" : info.context),
        h("span",{style:"color:var(--text-faint);"},"→"),
        h("span",{class:"tp-chip next"}, info.next)
      ));
      nextCard.appendChild(h("div",{class:"label", style:"margin-top:6px;"},"Table update"));
      const {rows: committedRows} = buildRows(pos);
      const key = `${info.type}|${rawContextLabel(info.type,info.context)}|${info.next}`;
      const before = committedRows.get(key)?.count || 0;
      nextCard.appendChild(h("div",{"data-raw":"", style:"font-family:var(--font-mono);font-size:.8rem;color:var(--text-dim);"},
        `count(${info.type==="unigram"?"(start of text)":`"${info.context}"`} → "${info.next}")`));
      nextCard.appendChild(h("div",{style:"display:flex;align-items:baseline;gap:8px;"},
        h("span",{style:"font-size:1.6rem;font-weight:800;"}, String(before)),
        h("span",{style:"color:var(--accent-3);font-weight:700;font-size:.85rem;"}, "+1"),
        h("span",{style:"color:var(--text-faint);"},"→"),
        h("span",{style:"font-size:1.6rem;font-weight:800;color:var(--accent);"}, String(before+1))
      ));
    } else if(total===0){
      nextCard.appendChild(h("div",{class:"hint-text"},"The training text is empty. Add some words above."));
    } else {
      nextCard.appendChild(h("div",{class:"verdict note"},"Training pass complete. Every word has been counted."));
    }

    // raw model table: newest first; rows are kept, so the scroll position holds while new ones enter at the top
    const {rows, contextTotals} = buildRows(pos);
    const pending = pos<total ? ctxInfo(pos) : null;
    const allRows = new Map(rows);
    if(pending){
      const pkey = `${pending.type}|${rawContextLabel(pending.type,pending.context)}|${pending.next}`;
      const existing = allRows.get(pkey);
      allRows.set(pkey, {type:pending.type, context: rawContextLabel(pending.type,pending.context), next: pending.next,
        count: (existing?existing.count:0), lastStep: pos, isPending:true});
    }
    const list = [...allRows.values()].sort((a,b)=> b.lastStep - a.lastStep).slice(0,60).map(row=>{
      let ctxTotal = contextTotals.get(`${row.type}|${row.context}`) || 0;
      let shown = row.count;
      if(row.isPending){ shown = row.count+1; ctxTotal += 1; }
      return {...row, countText: row.isPending ? `${row.count}→${shown}` : String(shown), probText: fmtPct(ctxTotal>0 ? shown/ctxTotal : 1)};
    });
    tbodyRows.set(list);   // the table's own scroll box persists, so its scroll position holds
    // keep the current word in view inside the window's own scroll box (never scroll the page)
    const cur = stream.children[Math.min(pos, words.length-1)];
    if(cur) stream.scrollTop = Math.max(0, cur.offsetTop - stream.clientHeight/2);
  }

  build();
  return {
    pause(reason){ if(run) run.pause(reason); },
    getState: ()=> ({pos, status: run.status}),
    setState: s=>{
      if(!s || !Number.isInteger(s.pos) || s.pos < 0 || s.pos > total) return;
      pos = s.pos; run.setPosition(pos, s.status === "done" || (total && pos >= total) ? "done" : "paused"); render(); rc.paint();
    },
  };
}

/* ============================================================
   2) BPE TOKENIZER  (tokenization)
   ============================================================ */
function mountBPE(container){
  // A real (tiny) byte-pair encoder. It learns merges from THIS passage, so the chapter's
  // claims hold: "th" merges first, then "·the", and later whole words like "·little".
  // Merges never cross a word boundary; "·" marks a space and starts out as its own symbol.
  const TEXT = "the little cat sat on the little mat. the little dog sat on the little log. the cat and the dog sat there, then the little cat sat with the little dog.";
  const base = TEXT.split(" ").map((w,i)=> [...((i>0 ? "·" : "") + w)]);

  function applyMerge(words, a, b){
    return words.map(w=>{
      const out = [];
      for(let i=0;i<w.length;i++){
        if(i<w.length-1 && w[i]===a && w[i+1]===b){ out.push(a+b); i++; }
        else out.push(w[i]);
      }
      return out;
    });
  }
  // Learn every merge up front: most frequent adjacent pair (ties -> the one seen first),
  // stopping once no pair occurs twice, because a pair seen once saves nothing.
  const merges = [];
  let words = base;
  for(;;){
    const counts = new Map();
    words.forEach(w=>{ for(let i=0;i<w.length-1;i++){ const k = w[i]+"\u0000"+w[i+1]; counts.set(k, (counts.get(k)||0)+1); } });
    let best = null, bestCount = 1;
    for(const [k,c] of counts){ if(c > bestCount){ best = k; bestCount = c; } }
    if(!best) break;
    const [a,b] = best.split("\u0000");
    merges.push({a, b, count: bestCount});
    words = applyMerge(words, a, b);
  }
  const baseVocab = new Set(base.flat()).size;
  // The merges are learned from the passage above; the sample sentence is new text the tokenizer
  // replays them on, exactly as the chapter describes ("replay the merges in the order they were learned").
  const SAMPLE_DEFAULT = "the little cat sat on the mat";
  let sample = SAMPLE_DEFAULT, step = 0, playing = null, timer = null;

  const toSymbols = text => text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean).map((w,i)=> [...((i>0 ? "·" : "") + w)]);
  function tokensAfter(n){
    let w = toSymbols(sample);
    for(let m=0; m<n; m++) w = applyMerge(w, merges[m].a, merges[m].b);
    return w.flat();
  }

  container.innerHTML = "";
  container.appendChild(pgHead("Build a tokenizer by merging"));
  const body = h("div",{class:"pg-body bpe"});
  container.appendChild(body);
  // (the old Try line here became the card's Try / Notice)

  const panel = (label, hint, ...kids)=> h("div",{class:"bpe-panel"},
    h("div",{class:"bpe-panel-head"}, h("span",{class:"bpe-k"}, label), hint ? h("span",{class:"bpe-hint"}, hint) : null), ...kids);

  // 1. the sentence to tokenize (editable) and, folded away, the passage the merges are learned from
  // a wrapping box that grows with its text: a one-line field would hide the end of a long sentence
  const input = h("textarea",{class:"bpe-input", rows:"1", maxlength:"120", spellcheck:"false", "aria-label":"Sample text to tokenize",
    onkeydown:e=>{ if(e.key==="Enter") e.preventDefault(); },   // one sentence, no line breaks
    oninput:e=>{ sample = e.target.value.replace(/\n/g, " "); fitInput(); update(); }});
  input.value = sample;
  const fitInput = ()=>{ input.style.height = "auto"; input.style.height = input.scrollHeight + 2 + "px"; };
  const source = h("details",{class:"bpe-source"}, h("summary",{}, "The text it learns its merges from"), h("p",{}, TEXT));
  body.appendChild(panel("Sample text", "spaces count", input, source));

  // 2. the token stream
  const stream = h("div",{class:"bpe-stream", "aria-live":"polite"});
  body.appendChild(panel("Token stream", "· marks a leading space", stream));

  // 3. the numbers
  const stat = (k)=>{ const v = h("strong",{}); return [h("div",{class:"bpe-stat"}, h("span",{class:"bpe-k"}, k), v), v]; };
  const [sTok, vTok] = stat("Tokens"), [sChar, vChar] = stat("Characters"), [sMer, vMer] = stat("Merges learned"), [sVoc, vVoc] = stat("Vocab size");
  body.appendChild(h("div",{class:"bpe-stats"}, sTok, sChar, sMer, sVoc));
  // the sample starts as one token per character; the answer is the share left after the last merge
  const guess = guessRow({id: "bpe-tokens", q: "The sample starts as one token per character. After every merge, how many are left?",
    options: ["About two thirds", "About a third", "Just one or two"],
    answer: ([n, n0])=> [2/3, 1/3, 0].map(v=> Math.abs(v - n/n0)).reduce((b, d, i, a)=> d < a[b] ? i : b, 0),
    why: ([n, n0])=> `${n} of ${n0}. Common pairs merge into bigger pieces, and merging stops once no pair repeats.`});
  body.prepend(guess.el);

  // 4. what happens next
  const next = h("div",{class:"bpe-next", role:"status"});
  body.appendChild(panel("Next merge", null, next));

  // 5. controls: one primary action; Run 5 and Run all play one merge at a time and can be paused
  const stepBtn = h("button",{class:"btn", "data-k":"once", onclick:()=>{ stop(); if(step<merges.length){ step++; update(true); } }}, "Merge once");
  const run5 = h("button",{class:"btn secondary", "data-k":"run5", onclick:()=> play("run5", Math.min(step+5, merges.length))}, "Run 5");
  const runAll = h("button",{class:"btn secondary", "data-k":"runall", onclick:()=> play("runall", merges.length)}, "Run all");
  const resetBtn = h("button",{class:"btn secondary bpe-reset", "data-k":"reset", onclick:()=>{ stop(); step = 0; update(); }}, "Reset");
  body.appendChild(h("div",{class:"btnrow bpe-controls"}, stepBtn, run5, runAll, resetBtn));

  // 6. what it has learned, newest first
  const learned = h("div",{class:"bpe-learned-row"});
  body.appendChild(panel("Merges learned", "newest first", learned));

  function play(which, target){
    if(playing === which){ stop(); update(); return; }      // pressing it again pauses
    stop(); playing = which;
    const tick = ()=>{
      if(!alive(container) || playing !== which) return;
      if(step >= target){ stop(); update(); return; }
      step++; update(true);
      timer = setTimeout(tick, 350);
    };
    tick();
  }
  function stop(){ playing = null; clearTimeout(timer); }

  function update(justMerged){
    const toks = tokensAfter(step);
    const newest = step>0 ? merges[step-1].a + merges[step-1].b : null;
    const upcoming = step<merges.length ? merges[step] : null;
    stream.innerHTML = "";
    toks.forEach((t,i)=>{
      let cls = "bpe-tok";
      if(t===newest) cls += " newest" + (justMerged ? " fresh" : "");
      else if(t.length>1) cls += " merged";   // anything longer than one symbol came from a merge
      // the pair the next merge will glue gets a dashed outline, in place
      if(upcoming && ((t===upcoming.a && toks[i+1]===upcoming.b) || (t===upcoming.b && toks[i-1]===upcoming.a))) cls += " pair";
      stream.appendChild(h("span",{class:cls}, t));
    });
    if(!toks.length) stream.appendChild(h("span",{class:"bpe-empty"}, "Type a sentence above."));
    vTok.textContent = toks.length;
    vChar.textContent = sample.replace(/\s+/g, " ").trim().length;
    vMer.textContent = `${step} of ${merges.length}`;
    vVoc.textContent = baseVocab + step;
    next.innerHTML = "";
    if(upcoming) next.append(h("code",{}, `"${upcoming.a}" + "${upcoming.b}" → "${upcoming.a+upcoming.b}"`), h("span",{class:"bpe-seen"}, `seen ${upcoming.count} times in the training text`));
    else next.append(h("span",{class:"bpe-done"}, "✓ Done. Every remaining pair appears only once, so another merge would save nothing. Real tokenizers keep going because they learn from billions of words."));
    learned.innerHTML = "";
    if(!step) learned.appendChild(h("span",{class:"bpe-empty"}, "Nothing yet. Each merge adds one token to the vocabulary."));
    merges.slice(0, step).reverse().forEach((m,i)=> learned.appendChild(h("span",{class:"bpe-tok merged"+(i===0 ? " newest" : "")}, m.a+m.b)));
    const done = step >= merges.length;
    if(done && step > 0 && !measuring) guess.reveal([toks.length, tokensAfter(0).length]);
    if(step > 0 && !measuring){ const n0 = tokensAfter(0).length; goalReport(container, {done: toks.length * 2 <= n0, note: `${toks.length} of ${n0} tokens`}); }
    const hadFocus = container.contains(document.activeElement);
    stepBtn.disabled = done;
    run5.disabled = runAll.disabled = done && !playing;
    run5.textContent = playing==="run5" ? "Pause" : "Run 5";
    runAll.textContent = playing==="runall" ? "Pause" : "Run all";
    // the run just ended on the keyboard: hand focus to Reset instead of dropping it
    const a = document.activeElement;
    if(done && hadFocus && (!container.contains(a) || a.disabled)) resetBtn.focus({preventScroll:true});
  }
  // reserve room inside the two panels that change: the stream is longest at 0 merges, the learned
  // list longest at the end. The card keeps one height, so the prose below never moves.
  // The next-merge line is tallest when it shows the stop message.
  let measuring = false;   // reserve() runs to the end only to measure: that must not answer the guess
  function reserve(){
    stream.style.minHeight = learned.style.minHeight = next.style.minHeight = "";
    fitInput();
    const keep = step;
    measuring = true;
    step = 0; update(); const s = stream.offsetHeight, n0 = next.offsetHeight;
    step = merges.length; update(); const l = learned.offsetHeight, n1 = next.offsetHeight;
    step = keep; update();
    measuring = false;
    if(s) stream.style.minHeight = s + "px";
    if(l) learned.style.minHeight = l + "px";
    if(n1) next.style.minHeight = Math.max(n0, n1) + "px";
  }
  update(); reserve();
  if(window.ResizeObserver){
    let w0 = body.clientWidth;
    const ro = new ResizeObserver(()=>{ if(!alive(container)){ ro.disconnect(); return; }
      if(Math.abs(body.clientWidth - w0) > 1){ w0 = body.clientWidth; if(!playing) reserve(); } });
    ro.observe(body);
  }
  return {
    pause(){ if(playing){ stop(); if(alive(container)) update(); } },
    getState: ()=> ({step, sample}),
    setState: s=>{
      if(!s) return;
      if(typeof s.sample === "string"){ sample = s.sample.slice(0, 120); input.value = sample; fitInput(); }
      if(Number.isInteger(s.step) && s.step >= 0 && s.step <= merges.length) step = s.step;
      update();
    },
  };
}

/* ============================================================
   3) EMBEDDING NEIGHBORS + MAP + ANALOGY  (embeddings)
   Real GloVe vectors: 173 common English words, 50 dimensions each
   (data/glove50.js, copied from the repo's data/glove50.json by build_site.py).
   ============================================================ */
// Filled when data/glove50.js arrives (runtime.js loads it on the first embeddings demo; index.html doesn't).
// It also carries the map's families and its 2-D projection, both computed at build time (build_site.py).
let EMBED_SPACE = null, EMBED_WORDS = [], EMBED_VOCAB_SIZE = 0;
const EMBED_CATEGORY = {};
function initGlove(){
  EMBED_SPACE = window.GLOVE50;
  EMBED_WORDS = Object.keys(EMBED_SPACE).sort();
  EMBED_VOCAB_SIZE = EMBED_WORDS.length;
  Object.entries(window.GLOVE_GROUPS).forEach(([g, ws])=> ws.forEach(w=>{ EMBED_CATEGORY[w] = g; }));
}
DIY.runtime.defineDep("glove", {src: "data/glove50.js", ready: ()=> !!window.GLOVE50, init: initGlove});
const CATEGORY_COLOR = {
  "animals":"var(--cat-1)", "colors":"var(--cat-2)", "numbers":"var(--cat-3)", "places":"var(--cat-4)",
  "people":"var(--cat-5)", "food & drink":"var(--cat-6)", "nature":"var(--cat-7)",
};
function vecSub(a,b){return a.map((x,i)=>x-b[i]);}
function vecAdd(a,b){return a.map((x,i)=>x+b[i]);}
function vecCos(a,b){
  const dot=a.reduce((s,x,i)=>s+x*b[i],0);
  const na=Math.sqrt(a.reduce((s,x)=>s+x*x,0)), nb=Math.sqrt(b.reduce((s,x)=>s+x*x,0));
  return dot/((na*nb)||1);
}
// Similarity bars: the word, a bar, and the cosine (1.00 = pointing the same way).
function simRows(parent){
  return DIY.kit.list(parent, {key: (_, i)=> i,
    make: ()=> h("div",{class:"bar-row"}, h("span",{class:"tok unclickable"}), h("div",{class:"bar-track sim-track", title:"cosine similarity, 0 to 1"}, h("div",{class:"bar-fill"})), h("span",{class:"bar-pct"})),
    update: (row, [w, sim], i)=>{
      const [tok, track, pct] = row.children, fill = track.firstChild;
      tok.textContent = w; tok.classList.toggle("top", i === 0);
      fill.style.width = `${Math.max(0, Math.min(1, sim))*100}%`; fill.classList.toggle("muted", i !== 0);
      pct.textContent = sim.toFixed(2); pct.classList.toggle("muted", sim < 0);
    }});
}

function mountEmbedNeighbors(container){
  let current = "cat";
  const FEATURED = ["cat","king","paris","red","three","sea","tea","walk","mother","happy"];
  // built once; a pick updates the chips, the list and the rows in place (focus stays where it was)
  container.innerHTML = "";
  container.appendChild(pgHead("Who lives nearby"));
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(h("div",{class:"pg-note"},`Real GloVe vectors: ${EMBED_VOCAB_SIZE} common words, 50 numbers each. Pick a word, or choose any word from the list.`));
  const card = h("div",{class:"embed-card"});
  const sel = h("select",{"aria-label":"Word", onchange:e=> pick(e.target.value)});
  EMBED_WORDS.forEach(w=> sel.appendChild(h("option",{value:w}, w)));
  card.appendChild(h("div",{class:"embed-card-head"},
    h("span",{class:"embed-card-label"},"VECTOR LOOKUP"),
    h("span",{class:"embed-card-count"}, h("span",{}, "VOCABULARY "), h("strong",{}, String(EMBED_VOCAB_SIZE)))));
  const chips = DIY.kit.choice({label: "Pick a word", options: FEATURED, value: current, onPick: w=> pick(w)});
  card.appendChild(h("div",{class:"embed-card-body"}, chips.el, h("div",{class:"ctrl", style:"max-width:220px;"}, h("label",{},"Any word"), sel)));
  body.appendChild(card);
  const caption = h("p",{class:"embed-caption"});
  const results = h("div",{class:"bars"});
  body.appendChild(caption); body.appendChild(results);
  const rows = simRows(results), say = liveLine(body);
  function update(){
    chips.set(current); sel.value = current;
    const target = EMBED_SPACE[current];
    const scored = EMBED_WORDS.filter(w=>w!==current).map(w=>[w, vecCos(target, EMBED_SPACE[w])]).sort((a,b)=>b[1]-a[1]).slice(0,8);
    caption.textContent = `Words used most like "${current}", by the angle between their vectors (1.00 = pointing the same way):`;
    rows.set(scored);
    say(`Nearest to “${current}”: ${scored.slice(0, 3).map(([w, c])=> `${w} ${c.toFixed(2)}`).join(", ")}.`);
  }
  function pick(w){ current = w; update(); }
  update();
  return {
    getState: ()=> ({current}),
    setState: s=>{ if(s && EMBED_SPACE[s.current]) pick(s.current); },
  };
}

function mountEmbedMap(container){
  const body = h("div",{class:"pg-body"});
  const hiddenOut = h("span",{class:"embed-hidden", role:"status"});   // "31 of 94 labels hidden", updated by every draw
  container.appendChild(body);
  const words = Object.keys(EMBED_CATEGORY);
  const proj = words.map(w=> window.GLOVE_PCA2[w]);   // the principal-component projection, computed at build time
  const pts = words.map((w,i)=> ({w, x:proj[i][0], y:proj[i][1], g:EMBED_CATEGORY[w]}));
  const xs = pts.map(p=>p.x), ys = pts.map(p=>p.y);
  const minX=Math.min(...xs), maxX=Math.max(...xs), minY=Math.min(...ys), maxY=Math.max(...ys);
  // draw at the real on-screen width, so labels stay 11px on a phone instead of shrinking
  // a phone gets a square plot (round3 S-08)
  const W = Math.max(300, Math.min(760, (container.clientWidth || 760) - 40)), H = W < 500 ? W : Math.round(Math.max(320, W*0.6)), pad = 30;
  const midX = (minX+maxX)/2, midY = (minY+maxY)/2, spanX = (maxX-minX)||1, spanY = (maxY-minY)||1;
  let zoom = 1, focus = null, vx = midX, vy = midY;   // vx, vy: the data point at the plot's center

  const card = h("div",{class:"embed-card"});
  card.appendChild(h("div",{class:"embed-card-head"},
    h("div",{}, h("div",{class:"embed-card-label"},"2D EMBEDDING MAP"),
      h("div",{class:"embed-card-sub"}, "50 dimensions flattened to the 2 that spread these words out the most (PCA). ", hoverWord(), " a dot or a family to highlight it.")),
    h("span",{class:"embed-card-count"}, h("span",{},"WORDS "), h("strong",{}, String(words.length)))));
  const svgns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgns,"svg");
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`); svg.setAttribute("width","100%"); svg.classList.add("attn-svg");
  svg.setAttribute("role","group"); svg.setAttribute("aria-label", `Map of ${words.length} words from GloVe, flattened to two dimensions; similar words sit close together`);
  const zoomBtn = (label,title,fn)=> h("button",{class:"btn secondary sm", title, "aria-label":title, onclick:fn}, label);
  // a zoom button that can't do anything right now is disabled (fully zoomed out, fully in, already reset)
  const syncZoom = ()=>{ zOut.disabled = zoom <= 1; zIn.disabled = zoom >= 3 - 1e-9; zReset.disabled = zoom === 1;
    svg.classList.toggle("pannable", zoom > 1); card.classList.toggle("pannable", zoom > 1); };
  // keep the view inside the data: at zoom z the plot shows 1/z of each span
  const clampView = ()=>{
    const rx = spanX/2*(1 - 1/zoom), ry = spanY/2*(1 - 1/zoom);
    vx = Math.min(midX + rx, Math.max(midX - rx, vx)); vy = Math.min(midY + ry, Math.max(midY - ry, vy));
  };
  // zoom about a data point (it stays where it is on screen): the pinned family's centroid, else the plot's center
  const centroid = g=>{ const m = pts.filter(p=> p.g === g); return [m.reduce((a,p)=> a+p.x, 0)/m.length, m.reduce((a,p)=> a+p.y, 0)/m.length]; };
  function zoomTo(z, about){
    z = Math.min(3, Math.max(1, z));
    const [ax, ay] = about || (pinnedGroup ? centroid(pinnedGroup) : [vx, vy]);
    vx = ax + (vx - ax)*zoom/z; vy = ay + (vy - ay)*zoom/z; zoom = z;
    clampView(); draw(); syncZoom();
  }
  const zOut = zoomBtn("−","Zoom out",()=> zoomTo(zoom/1.25));
  const zIn = zoomBtn("+","Zoom in",()=> zoomTo(zoom*1.25));
  const zReset = zoomBtn("","Reset zoom",()=>{ zoom = 1; vx = midX; vy = midY; draw(); syncZoom(); });
  // the reset icon is drawn (no bundled face has ⟲), the same one as the run control's Reset
  zReset.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  syncZoom();
  // the zoom row sits under the plot, never over the dots
  card.appendChild(h("div",{class:"embed-plot"}, svg));
  card.appendChild(h("div",{class:"embed-zoom", role:"group", "aria-label":"Zoom"}, zOut, zIn, zReset,
    h("span",{class:"embed-zoom-hint"}, "Drag to pan")));
  // drag pans once zoomed in; two fingers pinch to zoom about their midpoint
  const ptrs = new Map();
  const toData = (cx, cy)=>{ const r = svg.getBoundingClientRect(), s = W / r.width;
    return [vx + ((cx - r.left)*s - W/2) / ((W-2*pad)*zoom/spanX), vy - ((cy - r.top)*s - H/2) / ((H-2*pad)*zoom/spanY)]; };
  let pinch = null;
  svg.addEventListener("pointerdown", e=>{
    if(zoom <= 1 && e.pointerType !== "touch") return;
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if(ptrs.size === 2){ const [a, b] = [...ptrs.values()]; pinch = {d: Math.hypot(a[0]-b[0], a[1]-b[1]), z: zoom}; }
    if(zoom > 1 || ptrs.size === 2) svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener("pointermove", e=>{
    const was = ptrs.get(e.pointerId); if(!was) return;
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if(ptrs.size === 2 && pinch){
      const [a, b] = [...ptrs.values()], d = Math.hypot(a[0]-b[0], a[1]-b[1]);
      zoomTo(pinch.z * d / (pinch.d || 1), toData((a[0]+b[0])/2, (a[1]+b[1])/2)); return;
    }
    if(zoom <= 1) return;
    const r = svg.getBoundingClientRect(), s = W / r.width;
    vx -= (e.clientX - was[0])*s / ((W-2*pad)*zoom/spanX); vy += (e.clientY - was[1])*s / ((H-2*pad)*zoom/spanY);
    clampView(); draw();
  });
  const lift = e=>{ ptrs.delete(e.pointerId); if(ptrs.size < 2) pinch = null; };
  svg.addEventListener("pointerup", lift); svg.addEventListener("pointercancel", lift);
  // the map's words by family, for a screen reader (the picture itself is a group of unlabeled dots)
  const byFamily = {};
  pts.forEach(p=> (byFamily[p.g] = byFamily[p.g] || []).push(p.w));
  // the same list can be shown to everyone ("Label every dot"): two columns of words grouped by family, under the plot
  const allList = h("ul",{class:"sr-only embed-all", id: (container.id || "embed") + "-all"}, Object.entries(byFamily).map(([g, ws])=>
    h("li",{}, h("span",{class:"embed-all-fam"}, h("span",{class:"dot", style:`background:${CATEGORY_COLOR[g]}`}), g), " ", ws.join(", "))));
  const allBtn = h("button",{type:"button", class:"btn secondary sm embed-all-btn", "aria-expanded":"false", "aria-controls": allList.id, onclick:()=>{
    const on = allBtn.getAttribute("aria-expanded") !== "true";
    allBtn.setAttribute("aria-expanded", String(on)); allList.classList.toggle("sr-only", !on); allList.classList.toggle("shown", on);
    allBtn.textContent = on ? "Hide the word list" : "Label every dot"; }}, "Label every dot");
  card.appendChild(h("div",{class:"embed-foot"}, hiddenOut, allBtn));
  card.appendChild(allList);
  const legend = h("div",{class:"embed-legend"});
  // a family can be previewed (hover or focus) or pinned (click, Enter or Space); leaving always
  // returns to the pinned family, or to every dot when nothing is pinned
  let pinnedGroup = null;
  const legendItems = [];
  const settle = ()=>{ focus = pinnedGroup; draw(); };
  Object.keys(window.GLOVE_GROUPS).forEach(g=>{
    const item = h("button",{type:"button", class:"embed-legend-item", "aria-pressed":"false"}, h("span",{class:"dot", style:`background:${CATEGORY_COLOR[g]}`}), g);
    item.addEventListener("mouseenter",()=>{ if(focus !== g){ focus=g; draw(); } });
    item.addEventListener("mouseleave", settle);
    item.addEventListener("focus",()=>{ if(focus !== g){ focus=g; draw(); } });
    item.addEventListener("blur", settle);
    item.addEventListener("click",()=>{
      pinnedGroup = pinnedGroup===g ? null : g;
      legendItems.forEach(x=> x.setAttribute("aria-pressed", String(x.textContent===pinnedGroup)));
      settle();
    });
    legendItems.push(item);
    legend.appendChild(item);
  });
  // dots are redrawn under the pointer, so the browser may never report leaving them: watch the pointer instead
  const watchPointer = e=>{
    if(!alive(container)){ document.removeEventListener("mousemove", watchPointer); return; }
    if(focus !== pinnedGroup && !svg.contains(e.target) && !legend.contains(e.target) && !legend.contains(document.activeElement)) settle();
  };
  document.addEventListener("mousemove", watchPointer, {passive:true});
  card.appendChild(legend);
  body.appendChild(card);
  body.appendChild(h("div",{class:"fig-caption", style:"margin-top:12px;"}, container.dataset.caption || "Animals, colors, numbers, places and people settle into their own regions. The model was never told these categories."));

  function draw(){
    svg.innerHTML = "";
    const sx = x => W/2 + (x-vx)/spanX*(W-2*pad)*zoom;
    const sy = y => H/2 - (y-vy)/spanY*(H-2*pad)*zoom;
    const placed = []; // boxes already used, so labels never overlap dots or each other
    const overlaps = b => placed.some(p=> b.x < p.x+p.w && b.x+b.w > p.x && b.y < p.y+p.h && b.y+b.h > p.y);
    const screen = pts.map(p=> ({...p, px:sx(p.x), py:sy(p.y)}));
    // dots first, so every word is visible even when its label can't fit
    screen.forEach(p=>{
      if(p.px < -6 || p.px > W+6 || p.py < -6 || p.py > H+6) return;   // off the zoomed plot
      const dim = focus && p.g!==focus;
      const c = document.createElementNS(svgns,"circle");
      c.setAttribute("cx",p.px); c.setAttribute("cy",p.py); c.setAttribute("r", dim?3.5:5);
      c.setAttribute("fill", CATEGORY_COLOR[p.g]); c.setAttribute("opacity", dim?0.2:1);
      // hover previews the family; the legend buttons do the same from the keyboard (so no click cursor here)
      const tip = document.createElementNS(svgns,"title"); tip.textContent = `${p.w} (${p.g})`; c.appendChild(tip);
      // redraw only when the highlighted family changes: a redraw replaces the dot under the pointer, and
      // redrawing on every enter would make the new dot fire enter again, without end
      c.addEventListener("mouseenter",()=>{ if(focus !== p.g){ focus=p.g; draw(); } });
      c.addEventListener("mouseleave", settle);
      svg.appendChild(c);
      if(!dim) placed.push({x:p.px-5, y:p.py-5, w:10, h:10});
    });
    // family names at each family's median point (12px, a dot in its color, a halo), placed before the words
    // (round3 visualization C2); skipped when that spot is off the zoomed plot
    Object.keys(window.GLOVE_GROUPS).forEach(g=>{
      const m = screen.filter(p=> p.g === g); if(!m.length) return;
      const med = a=> { const v = [...a].sort((x, y)=> x - y); return v[Math.floor(v.length/2)]; };
      if(focus && g !== focus) return;
      const mx = med(m.map(p=> p.px)), my = med(m.map(p=> p.py)), tw = g.length*7.2 + 14;
      // the first spot near the median that covers no dot and no earlier label; the median itself if none is clear
      const spots = [[0, -16], [0, 16], [0, -30], [0, 30], [-tw/2 - 10, 0], [tw/2 + 10, 0], [0, 0]];
      let x, y, box = null;
      for(const [dx, dy] of spots){
        const b = {x: mx + dx - tw/2, y: my + dy - 9, w: tw, h: 16};
        if(b.x < 2 || b.x + tw > W - 2 || b.y < 2 || b.y + 16 > H - 2) continue;
        if(overlaps(b) && !(dx === 0 && dy === 0)) continue;
        box = b; x = mx + dx; y = my + dy; break;
      }
      if(!box) return;
      placed.push(box);
      const t = document.createElementNS(svgns,"text");
      t.setAttribute("x", x - tw/2 + 12); t.setAttribute("y", y + 4); t.setAttribute("class", "embed-fam");
      t.textContent = g; t.style.pointerEvents = "none";
      const dot = document.createElementNS(svgns,"circle");
      dot.setAttribute("cx", x - tw/2 + 4); dot.setAttribute("cy", y); dot.setAttribute("r", 3.5); dot.setAttribute("fill", CATEGORY_COLOR[g]);
      svg.append(t, dot);
    });
    // labels: the focused family first; try right, left, above, below; skip if every spot collides
    const order = [...screen].sort((a,b)=> (b.g===focus) - (a.g===focus));
    let shownLabels = 0;
    order.forEach(p=>{
      if((focus && p.g!==focus) || p.px < 0 || p.px > W || p.py < 0 || p.py > H) return;
      const tw = p.w.length*6.6+2, th = 12;
      const spots = [[p.px+8, p.py-6],[p.px-8-tw, p.py-6],[p.px-tw/2, p.py-19],[p.px-tw/2, p.py+7]];
      for(const [x,y] of spots){
        const box = {x, y, w:tw, h:th};
        if(x<2 || y<2 || x+tw>W-2 || y+th>H-2 || overlaps(box)) continue;
        placed.push(box);
        const t = document.createElementNS(svgns,"text");
        t.setAttribute("x", x); t.setAttribute("y", y+th-2); t.setAttribute("font-size","11");
        t.setAttribute("fill","var(--text-dim)"); t.textContent = p.w;
        t.style.pointerEvents = "none";
        svg.appendChild(t);
        shownLabels++;
        break;
      }
    });
    const drawn = screen.filter(p=> p.px >= -6 && p.px <= W + 6 && p.py >= -6 && p.py <= H + 6 && (!focus || p.g === focus)).length;
    hiddenOut.textContent = `${drawn - shownLabels} of ${drawn} labels hidden · ${matchMedia("(hover:hover)").matches ? "hover" : "tap"} a dot`;
  }
  draw();
  return {
    getState: ()=> ({zoom, pinned: pinnedGroup, vx, vy}),
    setState: s=>{
      if(!s) return;
      if(typeof s.zoom === "number"){ zoom = Math.min(3, Math.max(1, s.zoom));
        if(Number.isFinite(s.vx) && Number.isFinite(s.vy)){ vx = s.vx; vy = s.vy; } clampView(); syncZoom(); }
      if(s.pinned === null || window.GLOVE_GROUPS[s.pinned]){
        pinnedGroup = s.pinned;
        legendItems.forEach(x=> x.setAttribute("aria-pressed", String(x.textContent===pinnedGroup)));
      }
      settle();
    },
  };
}

/* Token → ID → row → vector (round3 visualization C10 A; replaces the old lookup). Four tokens; each ID is the word's row
   in this page's real 173-word GloVe table, and the strip is that row's 50 numbers (diverging ramp, v / 2). "the" isn't in the
   table, which is the honest place to meet an out-of-vocabulary word. A chip picks a row; the picker swaps its word. */
function mountEmbedLookup(container){
  const TABLE = Object.keys(window.GLOVE50), N = TABLE.length;
  const slots = ["the","little","cat","ran"];
  let active = 2;
  container.innerHTML = "";
  container.appendChild(h("div",{class:"fig-head"}, h("h3",{class:"fig-title"}, container.dataset.title || "Embedding lookup"),
    h("span",{class:"fig-hint"}, `${N} rows of 50 numbers`)));
  const svgns = "http://www.w3.org/2000/svg";
  const el = (tag, attrs)=>{ const e = document.createElementNS(svgns, tag); for(const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const rowOf = w=> TABLE.indexOf(w);
  const fmt = v=> (v < 0 ? "−" : "") + Math.abs(v).toFixed(2);
  const glyph = h("canvas",{class:"lk-glyph", role:"img"});
  const grid = h("div",{class:"lk-grid"});
  const rows = slots.map((w, i)=>{
    const chip = h("button",{type:"button", class:"lk-chip", onclick:()=>{ active = i; paint(); }});
    const id = h("span",{class:"lk-id"});
    const strip = h("canvas",{class:"lk-strip", "aria-hidden":"true"});
    const cap = h("div",{class:"lk-cap"});
    const vec = h("div",{class:"lk-vecwrap"}, strip, cap);
    grid.append(h("div",{class:"lk-row"}, chip, h("span",{class:"lk-arrow", "aria-hidden":"true"}, "→"), id), vec);
    return {chip, id, strip, cap};
  });
  grid.prepend(h("div",{class:"lk-glyphcell"}, glyph, h("div",{class:"lk-cap"}, `the table: ${N} rows × 50`)));
  // the 173 options are built right after the first paint (and at once if the picker is reached before that)
  const picker = h("select",{class:"lk-picker", "aria-label":"Word for the selected row", onchange:e=>{ slots[active] = e.target.value; paint(); rows[active].chip.focus(); }});
  const fillPicker = ()=>{ if(picker.options.length > 1) return;
    picker.replaceChildren(...[...TABLE].sort().map(w=> h("option",{value:w}, w)));
    picker.value = rowOf(slots[active]) >= 0 ? slots[active] : ""; };
  ["focus", "pointerdown", "mouseenter"].forEach(ev=> picker.addEventListener(ev, fillPicker));
  requestAnimationFrame(()=> setTimeout(fillPicker));
  const readout = h("div",{class:"lk-readout", role:"status"});
  container.append(grid,
    h("div",{class:"lk-pick"}, h("label",{}, "Swap the selected row for any word in the table ", picker)),
    readout,
    h("div",{class:"fig-caption"}, container.dataset.caption || "An ID is only a row number. The row is the meaning."));
  // the table glyph: every row at 25%, the looked-up rows at full strength in their true places. Drawn on a canvas
  // (8,650 cells as SVG made a 275 ms task on page load); colors are computed once per theme, rounded to 1/32 steps
  let colors = [], pal = null;
  // 65 steps of the diverging ramp, -1 to 1 (v / 2 for GloVe values), shared by the glyph and the strips
  const palette = ()=> pal || (pal = Array.from({length:65}, (_, i)=> DIY.chart.ramp.diverging((i - 32)/32)));
  const colorOf = v=> palette()[Math.max(0, Math.min(64, Math.round(v/2*32) + 32))];
  function buildGlyph(){ pal = null; colors = TABLE.map(w=> window.GLOVE50[w].map(colorOf)); }
  function paintGlyph(){
    const tall = !grid.classList.contains("compact");
    const picked = slots.map(rowOf).filter(r=> r >= 0);
    const dpr = window.devicePixelRatio || 1, cw = glyph.clientWidth || 110, ch = glyph.clientHeight || 200;
    glyph.width = Math.round(cw*dpr); glyph.height = Math.round(ch*dpr);
    const ctx = glyph.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
    const rw = tall ? cw/50 : cw/N, rh = tall ? ch/N : ch/50;
    colors.forEach((row, r)=>{
      ctx.globalAlpha = picked.includes(r) ? 1 : 0.25;
      row.forEach((c, k)=>{ ctx.fillStyle = c; tall ? ctx.fillRect(k*rw, r*rh, rw + .5, rh + .5) : ctx.fillRect(r*rw, k*rh, rw + .5, rh + .5); });
    });
    ctx.globalAlpha = 1; ctx.strokeStyle = getComputedStyle(glyph).color; ctx.lineWidth = 1;
    picked.forEach(r=> tall ? ctx.strokeRect(0.5, r*rh - 1.5, cw - 1, rh + 3) : ctx.strokeRect(r*rw - 1.5, 0.5, rw + 3, ch - 1));
    // each row's 50 numbers as a strip (canvases too, drawn with the glyph)
    slots.forEach((w, i)=>{
      const cv = rows[i].strip, n = rowOf(w), sw = cv.clientWidth || 300, sh = cv.clientHeight || 14;
      cv.width = Math.round(sw*dpr); cv.height = Math.round(sh*dpr);
      const c2 = cv.getContext("2d"); c2.setTransform(dpr, 0, 0, dpr, 0, 0); c2.clearRect(0, 0, sw, sh);
      if(n >= 0) window.GLOVE50[w].forEach((v, k)=>{ c2.fillStyle = colorOf(v); c2.fillRect(k*sw/50, 0, sw/50 + .5, sh); });
    });
    glyph.setAttribute("aria-label", `The embedding table: ${N} rows of 50 numbers. Highlighted rows: ${slots.filter(w=> rowOf(w) >= 0).map(w=> `${w} (row ${rowOf(w)})`).join(", ")}.`);
  }
  function paint(){ paintRows(); if(colors.length) paintGlyph(); else drawSoon(); }
  function paintRows(){
    slots.forEach((w, i)=>{
      const r = rows[i], n = rowOf(w), on = i === active;
      r.chip.textContent = w; r.chip.classList.toggle("missing", n < 0); r.chip.classList.toggle("on", on); r.chip.setAttribute("aria-pressed", String(on));
      r.chip.setAttribute("aria-label", `${w}: ${n < 0 ? "not in the table" : `row ${n}`}`);
      r.id.textContent = n < 0 ? "no row" : `#${n}`; r.id.classList.toggle("missing", n < 0);
      r.cap.textContent = n < 0 ? `not in this ${N}-word demo table` : `${w} · 50 numbers`;
      r.cap.classList.toggle("missing", n < 0);
    });
    const pv = rowOf(slots[active]) >= 0 ? slots[active] : "";
    if(picker.options.length > 1) picker.value = pv; else picker.replaceChildren(h("option",{value: pv}, pv || "pick a word"));
    const w = slots[active], n = rowOf(w);
    readout.textContent = n < 0 ? `"${w}" has no row in this ${N}-word table, so there is nothing to look up.`
      : `"${w}" → row ${n} → ${window.GLOVE50[w].slice(0, 8).map(fmt).join("  ")}  … 42 more`;
  }
  // the glyph is drawn after the first paint: its size is fixed by CSS, so nothing moves, and the page's first frame stays light
  let glyphFrame = 0;
  const drawSoon = ()=>{ cancelAnimationFrame(glyphFrame); glyphFrame = requestAnimationFrame(()=> setTimeout(()=>{ if(!colors.length) buildGlyph(); paintGlyph(); })); };
  function layout(w){ grid.classList.toggle("compact", (w || 640) < 560); paintRows(); drawSoon(); }
  layout(container.clientWidth || 640);
  onTheme(container, ()=>{ buildGlyph(); paint(); });
  return {
    resize(w){ layout(w); },
    getState: ()=> ({slots: [...slots], active}),
    setState: s=>{ if(s && Array.isArray(s.slots) && s.slots.length === 4 && s.slots.every(w=> typeof w === "string" && (w === "the" || rowOf(w) >= 0)) && Number.isInteger(s.active) && s.active >= 0 && s.active < 4){
      s.slots.forEach((w, i)=> slots[i] = w); active = s.active; paint(); } },
  };
}
function mountAnalogy(container){
  const words = EMBED_WORDS;
  const state = {a:"man", b:"king", c:"woman"};
  let picked = false;   // the learner chose the words (the goal counts only their own analogies)
  const PRESETS = [["man","king","woman","gender → royalty"],["paris","france","rome","capital → country"],["walk","walked","swim","verb tense"]];
  container.innerHTML="";
  container.appendChild(pgHead("Arithmetic on meaning"));
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(h("div",{class:"pg-note"}, `"A is to B as C is to ?" The model searches near B − A + C.`));
  const controls = h("div",{class:"controls"});
  const selects = {};
  [["a","A","Word A"],["b","B","Word B"],["c","C","Word C"]].forEach(([key, labelTxt, aria])=>{
    const sel = h("select",{"aria-label":aria, onchange:e=>{ state[key]=e.target.value; picked = true; update(); }});
    words.forEach(w=> sel.appendChild(h("option",{value:w}, w)));
    selects[key] = sel;
    controls.appendChild(h("div",{class:"ctrl"}, h("label",{},labelTxt), sel));
  });
  body.appendChild(controls);
  // a preset is pressed only while all three words match it; picking a word by hand un-presses it
  const presets = DIY.kit.choice({label: "Examples", repeat: true,
    options: PRESETS.map(([a,b,c,label])=> ({value: label, label})),
    value: null, onPick: label=>{ const p = PRESETS.find(x=> x[3] === label); state.a = p[0]; state.b = p[1]; state.c = p[2]; picked = true; update(); }});
  body.appendChild(presets.el);
  const resultWrap = h("div",{style:"margin-top:16px;"});
  const answer = h("p",{}), guess = h("strong",{style:"color:var(--accent)"});
  const bars = h("div",{class:"bars"});
  resultWrap.appendChild(answer);
  resultWrap.appendChild(h("div",{class:"embed-caption"}, "Nearest words to B − A + C (the three input words are left out), by cosine similarity:"));
  resultWrap.appendChild(bars);
  body.appendChild(resultWrap);
  const rows = simRows(bars), say = liveLine(body);
  function update(){
    Object.keys(selects).forEach(k=>{ selects[k].value = state[k]; });
    const p = PRESETS.find(([a,b,c])=> state.a===a && state.b===b && state.c===c);
    presets.set(p ? p[3] : null);
    const target = vecAdd(vecSub(EMBED_SPACE[state.b], EMBED_SPACE[state.a]), EMBED_SPACE[state.c]);
    const excluded = new Set([state.a,state.b,state.c]);
    const scored = words.filter(w=>!excluded.has(w)).map(w=>[w, vecCos(target, EMBED_SPACE[w])]).sort((x,y)=>y[1]-x[1]).slice(0,5);
    guess.textContent = scored[0] ? scored[0][0] : "?";
    answer.textContent = `${state.a} → ${state.b}  as  ${state.c} → `;
    answer.appendChild(guess);
    rows.set(scored);
    say(`${state.a} is to ${state.b} as ${state.c} is to ${guess.textContent}.`);
    if(picked){ const royal = new Set(["king", "queen", "man", "woman"]);
      goalReport(container, {done: ![state.a, state.b, state.c].some(w=> royal.has(w)), note: "Swap out every royal word"}); }
  }
  update();
  return {
    getState: ()=> ({...state}),
    setState: s=>{ if(s && ["a","b","c"].every(k=> EMBED_SPACE[s[k]])){ state.a = s.a; state.b = s.b; state.c = s.c; update(); } },
  };
}

/* ============================================================
   4) ATTENTION VISUALIZER (transformer-leap) + ATTENTION MAP (attention)
   ============================================================ */
function mountAttentionFigure(container){
  const sentence = ["The","boy","who","grew","up","in","France","speaks","fluent"];
  // heuristic weights: last word attends strongly to related earlier word "France"
  const weightsFor = idx => {
    const w = new Array(idx+1).fill(0.04);
    w[idx] = 0.5;
    if(idx>=1) w[idx-1]=0.25;
    // "France" gets a boost when hovering "fluent" or "speaks"
    const franceIdx = sentence.indexOf("France");
    if(franceIdx>=0 && franceIdx<idx){ w[franceIdx] = 0.45; }
    const sum = w.reduce((a,b)=>a+b,0);
    return w.map(x=>x/sum);
  };
  const N = sentence.length, REST = N - 1;
  const body = h("div",{class:"pg-body attn-fig"});
  container.appendChild(body);
  const svgns="http://www.w3.org/2000/svg";
  const el = (tag, attrs)=>{ const e = document.createElementNS(svgns, tag); for(const k in attrs) e.setAttribute(k, attrs[k]); return e; };

  // Resting state: "fluent" (the last word). Hover or focus previews a word; click, tap, Enter or Space pins it;
  // Escape, or the pinned word again, goes back to resting (round3 interaction S-04, visualization C7).
  let pinned = REST, shown = REST;
  const readout = h("div",{class:"attn-readout", role:"status"});
  function describe(i){
    if(i===0){ readout.textContent = `"${sentence[0]}" has nothing earlier to look at, so it looks at itself.`; return; }
    const w = weightsFor(i); let best = 0;
    for(let j=0;j<i;j++) if(w[j] > w[best]) best = j;
    readout.textContent = `"${sentence[i]}" looks most at "${sentence[best]}" (${Math.round(w[best]*100)}%)`;
  }
  const strongest = (w, i)=> [...Array(i).keys()].sort((a,b)=> w[b]-w[a]).slice(0, 2);
  const onKey = (i)=> e=>{
    if(e.key==="Enter" || e.key===" "){ e.preventDefault(); pin(i); }
    else if(e.key==="Escape"){ e.preventDefault(); pinned = REST; draw(REST); }
  };

  /* Wide: one row of word chips with arcs above (640 x 132) */
  const W = 640, H = 132, Y = 112, positions = sentence.map((w,i)=> 34 + i*(W-68)/(N-1));
  const svg = el("svg", {viewBox:`0 0 ${W} ${H}`, width:"100%", class:"attn-svg", role:"group",
    "aria-label":"Attention from the selected word to the words before it; thicker arcs carry more weight"});
  const arcLayer = el("g", {}); svg.appendChild(arcLayer);
  const toks = sentence.map((w,i)=>{
    const g = el("g", {tabindex:"0", role:"button", "aria-label":`${w}: show what it attends to`, class:"attn-tok"});
    g.appendChild(el("rect", {x: positions[i]-30, y: Y-15, width:60, height:30, rx:6, class:"tok-hit"}));
    const text = el("text", {x: positions[i], y: Y+4.5, "text-anchor":"middle"}); text.textContent = w;
    g.appendChild(text);
    g.appendChild(el("line", {x1: positions[i]-24, x2: positions[i]+24, y1: Y+12, y2: Y+12, class:"tok-future"}));
    g.addEventListener("mouseenter", ()=>{ if(!compact) draw(i); });
    g.addEventListener("click", ()=> pin(i));
    g.addEventListener("keydown", onKey(i));
    svg.appendChild(g);
    return g;
  });
  const legend = h("div",{class:"attn-legend"}, h("span",{class:"tok-future-key"}), "future: hidden");

  /* Compact (a card under 560px): one 44px row per word, arcs curving in a left gutter */
  const ROW = 44, GUT = 64;
  const list = h("div",{class:"attn-list", role:"group", "aria-label":"Attention from the selected word to the words before it"});
  const gsvg = el("svg", {class:"attn-gutter", width:GUT, height:N*ROW, viewBox:`0 0 ${GUT} ${N*ROW}`, "aria-hidden":"true"});
  const gLayer = el("g", {}); gsvg.appendChild(gLayer);
  const rows = sentence.map((w,i)=>{
    const b = h("button",{type:"button", class:"attn-row", "aria-label":`${w}: show what it attends to`}, h("span",{class:"attn-word"}, w), h("span",{class:"attn-pct"}));
    b.addEventListener("mouseenter", ()=>{ if(compact && matchMedia("(hover:hover)").matches) draw(i); });
    b.addEventListener("click", ()=> pin(i));
    b.addEventListener("keydown", e=>{ if(e.key==="Escape"){ e.preventDefault(); pinned = REST; draw(REST); } });
    list.appendChild(b);
    return b;
  });
  list.prepend(gsvg);

  function draw(sel){
    shown = sel;
    const w = weightsFor(sel), top2 = strongest(w, sel);
    // wide arcs: width 1 + 5w px, opacity 0.25 + 0.75w; the two strongest carry their share at the apex
    arcLayer.replaceChildren();
    for(let i=0;i<sel;i++){
      const x1=positions[i], x2=positions[sel], mx=(x1+x2)/2, rise = Math.min(30 + Math.abs(x2-x1)*0.22, 96);
      arcLayer.appendChild(el("path", {d:`M ${x1} ${Y-15} Q ${mx} ${Y-15-rise*2} ${x2} ${Y-15}`, class:"arc",
        "stroke-width": (1 + 5*w[i]).toFixed(2), opacity: (0.25 + 0.75*w[i]).toFixed(2)}));
      if(top2.includes(i) && w[i] >= 0.1){
        const t = el("text", {x: mx, y: Y-15-rise-5, "text-anchor":"middle", class:"arc-pct"}); t.textContent = `${Math.round(w[i]*100)}%`;
        arcLayer.appendChild(t);
      }
    }
    arcLayer.appendChild(el("circle", {cx: positions[sel], cy: Y-25, r:10, class:"arc self", "stroke-width": (1 + 5*w[sel]).toFixed(2), opacity:(0.25 + 0.75*w[sel]).toFixed(2)}));
    toks.forEach((g,i)=>{ g.classList.toggle("pinned", i===pinned); g.classList.toggle("later", i>sel); g.setAttribute("aria-pressed", String(i===pinned)); });
    // compact arcs: vertical curves in the gutter, from each earlier row to the selected one
    gLayer.replaceChildren();
    const yc = i=> i*ROW + ROW/2;
    for(let i=0;i<=sel;i++){
      if(i === sel){ gLayer.appendChild(el("circle", {cx: GUT-10, cy: yc(i), r:6, class:"arc self", "stroke-width": (1 + 4*w[i]).toFixed(2), opacity:(0.25+0.75*w[i]).toFixed(2)})); continue; }
      const dx = Math.min(10 + (sel-i)*7, GUT-8);
      gLayer.appendChild(el("path", {d:`M ${GUT-4} ${yc(i)} C ${GUT-4-dx} ${yc(i)}, ${GUT-4-dx} ${yc(sel)}, ${GUT-4} ${yc(sel)}`, class:"arc",
        "stroke-width": (1 + 4*w[i]).toFixed(2), opacity:(0.25+0.75*w[i]).toFixed(2)}));
    }
    rows.forEach((b,i)=>{
      b.classList.toggle("pinned", i===pinned); b.classList.toggle("later", i>sel); b.setAttribute("aria-pressed", String(i===pinned));
      b.querySelector(".attn-pct").textContent = i <= sel ? `${Math.round(w[i]*100)}%` : "";
    });
    describe(sel);
  }
  function pin(i){ pinned = (i===pinned && i!==REST) ? REST : i; draw(pinned); }
  svg.addEventListener("mouseleave", ()=> draw(pinned));   // leaving the figure returns to the pinned word
  list.addEventListener("mouseleave", ()=> draw(pinned));
  const hint = h("div",{class:"hint-text attn-hint"}, "Hover or tap a word. Tap it again to go back.");
  body.append(hint, svg, list, legend, readout,
    h("div",{class:"fig-caption"}, container.dataset.caption || "Each token may attend to itself and every earlier token, but never to a later one. Arc weight shows how strongly the selected word draws on earlier words."));
  let compact = false;
  function layout(w){ compact = (w || container.clientWidth) < 560; body.classList.toggle("compact", compact); }
  layout(); draw(REST);
  return {
    resize(w){ layout(w); },
    getState: ()=> ({pinned}),
    setState: s=>{ if(s && Number.isInteger(s.pinned) && s.pinned >= 0 && s.pinned < N){ pinned = s.pinned; draw(pinned); } },
  };
}
/* RNN chain vs attention (round3 visualization C10 D; Ch 1, "Earlier language models"). The arcs demo's sentence twice:
   an RNN must pass "boy" through 7 hidden states to reach "fluent", fading at each hop; attention reaches it in one. */
function mountRnnVsAttention(container){
  const words = ["The","boy","who","grew","up","in","France","speaks","fluent"], FROM = 1, TO = 8, HOPS = TO - FROM;
  const body = h("div",{class:"pg-body rva"});
  container.appendChild(body);
  const svgns = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, txt)=>{ const e = document.createElementNS(svgns, tag); for(const k in attrs) e.setAttribute(k, attrs[k]); if(txt != null) e.textContent = txt; return e; };
  let host = h("div");
  body.append(host, h("div",{class:"fig-caption"}, container.dataset.caption || "An RNN passes everything through one running summary, step by step. Attention lets a word look straight back at any earlier word."));
  function draw(width){
    // a card under 560px wraps each strip into two rows (5 + 4), so the chips keep 13px text
    // drawn at the card's real width, so text stays at its CSS size (13px chips, 12px labels) on any phone
    const compact = width < 560, W = Math.round(Math.min(640, Math.max(260, width))), per = compact ? 5 : 9, CH = 28;
    const CW = Math.min(64, Math.floor((W - 16 - (per - 1)*6)/per)), gap = (W - 16 - per*CW)/(per - 1);
    const rowsPer = Math.ceil(words.length/per), stripH = rowsPer*CH + (rowsPer - 1)*44;
    const pos = (i, top)=> ({x: 8 + (i % per)*(CW + gap), y: top + Math.floor(i/per)*(CH + 44)});
    const H = 2*(30 + stripH + 70) - 20;
    const svg = el("svg", {viewBox:`0 0 ${W} ${H}`, width:"100%", class:"rva-svg", role:"img",
      "aria-label":`Two ways to connect "boy" to "fluent". An RNN passes it through ${HOPS} hidden states, one hop at a time, and the signal fades. Attention links them directly, in 1 hop.`});
    const chips = (top)=> words.map((w, i)=>{
      const p = pos(i, top), on = i === FROM || i === TO;
      svg.appendChild(el("rect", {x:p.x, y:p.y, width:CW, height:CH, rx:6, class:"rva-chip" + (on ? " on" : "")}));
      svg.appendChild(el("text", {x:p.x + CW/2, y:p.y + CH/2 + 4.5, "text-anchor":"middle", class:"rva-word" + (on ? " on" : "")}, w));
      return p;
    });
    // RNN: a hidden-state box under each chip, arrows from each to the next; the path from boy fades over 7 hops
    let top = 30;
    svg.appendChild(el("text", {x:8, y:top - 12, class:"rva-k"}, "RNN"));
    const P1 = chips(top);
    const hs = P1.map(p=> ({x: p.x + CW/2 - 9, y: p.y + CH + 10}));
    hs.forEach((q, i)=>{
      const onPath = i >= FROM && i <= TO, op = onPath ? (1 - 0.7*(i - FROM)/HOPS).toFixed(2) : null;
      svg.appendChild(el("line", {x1:q.x + 9, y1:P1[i].y + CH, x2:q.x + 9, y2:q.y, class:"rva-in"}));
      svg.appendChild(el("rect", {x:q.x, y:q.y, width:18, height:14, rx:3, class:"rva-h" + (onPath ? " on" : ""), ...(op ? {"fill-opacity": op} : {})}));
      if(i < words.length - 1){
        const n = hs[i+1], wrap = n.y !== q.y;
        // a row break: out to the right, back along the gap between the rows, down the left margin, in from the left
        const d = wrap ? `M ${q.x + 18} ${q.y + 7} L ${q.x + 26} ${q.y + 7} L ${q.x + 26} ${q.y + 22} L 2 ${q.y + 22} L 2 ${n.y + 7} L ${n.x - 1} ${n.y + 7}`
                       : `M ${q.x + 18} ${q.y + 7} L ${n.x - 1} ${n.y + 7}`;
        svg.appendChild(el("path", {d, class:"rva-step" + (i >= FROM && i < TO ? " on" : ""), "marker-end":"url(#rva-arrow)", ...(i >= FROM && i < TO ? {"stroke-opacity": (1 - 0.7*(i - FROM)/HOPS).toFixed(2)} : {})}));
      }
    });
    const capY1 = top + stripH + 52;
    svg.appendChild(el("text", {x:8, y:capY1, class:"rva-cap"}, `${HOPS} hops. The signal fades.`));
    // attention: one arc from boy to fluent
    top = capY1 + 50;
    svg.appendChild(el("text", {x:8, y:top - 12, class:"rva-k"}, "Attention"));
    const P2 = chips(top), a = P2[FROM], b = P2[TO];
    const ax = a.x + CW/2, bx = b.x + CW/2;
    const d = a.y === b.y ? `M ${ax} ${a.y} Q ${(ax + bx)/2} ${a.y - 52} ${bx} ${b.y}`
                          : `M ${ax} ${a.y + CH} C ${ax} ${a.y + CH + 40}, ${bx} ${b.y - 40}, ${bx} ${b.y}`;
    svg.appendChild(el("path", {d, class:"rva-arc", "marker-end":"url(#rva-arrow-model)"}));
    svg.appendChild(el("text", {x:8, y:top + stripH + 30, class:"rva-cap"}, "1 hop. Every position at once."));
    const defs = el("defs", {});
    [["rva-arrow", "rva-arrowhead"], ["rva-arrow-model", "rva-arrowhead model"]].forEach(([id, cls])=>{
      const m = el("marker", {id, viewBox:"0 0 8 8", refX:"7", refY:"4", markerWidth:"6", markerHeight:"6", orient:"auto-start-reverse"});
      m.appendChild(el("path", {d:"M 0 0 L 8 4 L 0 8 z", class:cls})); defs.appendChild(m);
    });
    svg.prepend(defs);
    svg.setAttribute("viewBox", `0 0 ${W} ${top + stripH + 40}`);
    host.replaceChildren(svg);
  }
  let lastW = 0;
  const layout = ()=>{ const w = body.clientWidth || 640; if(Math.abs(w - lastW) > 2){ lastW = w; draw(w); } };   // the drawing area's own width
  layout();
  return { resize(){ layout(); } };
}
/* Back to words (round3 visualization C10 C and learning C-L5; Ch 4, "Back to words"). The final vector of "mat" is scored
   against every row of the same embedding table (weight tying), and softmax turns the scores into probabilities.
   The numbers are the pipeline's last two stages (MAT_NEXT), so the two figures always agree. */
function mountBackToWords(container){
  const body = h("div",{class:"pg-body btw"});
  container.appendChild(body);
  const svgns = "http://www.w3.org/2000/svg";
  const el = (tag, attrs)=>{ const e = document.createElementNS(svgns, tag); for(const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const rnd = seededRandom(41);
  const vec = Array.from({length:16}, ()=> gauss(rnd)*0.6);
  const ROWS = 120, COLS = 32, table = Array.from({length:ROWS}, ()=> Array.from({length:COLS}, ()=> gauss(rnd)*0.6));
  const HIGH = [14, 37, 58, 81, 103];   // where the five top tokens sit in the glyph: a picture of the table, not real row numbers
  const strip = el("svg", {viewBox:"0 0 24 192", class:"btw-strip", role:"img", "aria-label":`The final vector of "mat": 16 of its 256 numbers`});
  const glyph = h("canvas",{class:"btw-table", role:"img", "aria-label":"The embedding table, reused: one row per token in the vocabulary; five rows are highlighted"});
  const scoreRows = MAT_NEXT.map(([t, v])=>{
    const fill = h("span",{class:"btw-fill"});
    return h("div",{class:"btw-bar"}, h("code",{class:"btw-tok"}, t), h("span",{class:"btw-track"}, fill), h("span",{class:"btw-v"}, v.toFixed(1)));
  });
  const probRows = MAT_NEXT.map(([t, , p])=>{
    const fill = h("span",{class:"btw-fill"});
    return h("div",{class:"btw-bar"}, h("code",{class:"btw-tok"}, t), h("span",{class:"btw-track"}, fill), h("span",{class:"btw-v"}, p.toFixed(2)));
  });
  const othersP = 1 - MAT_NEXT.reduce((a, [, , p])=> a + p, 0);
  const othersFill = h("span",{class:"btw-fill"});
  probRows.push(h("div",{class:"btw-bar others"}, h("span",{class:"btw-tok"}, "9,995 others"), h("span",{class:"btw-track"}, othersFill), h("span",{class:"btw-v"}, othersP.toFixed(2))));
  const maxS = Math.max(...MAT_NEXT.map(r=> r[1]));
  scoreRows.forEach((r, i)=> r.querySelector(".btw-fill").style.width = (MAT_NEXT[i][1]/maxS*100).toFixed(1) + "%");
  probRows.forEach((r, i)=> r.querySelector(".btw-fill").style.width = ((i < MAT_NEXT.length ? MAT_NEXT[i][2] : othersP)*100).toFixed(1) + "%");
  const col = (k, ...kids)=> h("div",{class:"btw-col"}, h("div",{class:"btw-k"}, k), ...kids);
  body.append(
    h("div",{class:"btw-flow"},
      col("“mat”", strip, h("div",{class:"btw-note"}, "final vector")),
      h("span",{class:"btw-op", "aria-hidden":"true"}, "·"),
      col("table", glyph, h("div",{class:"btw-note"}, "the embedding table, reused")),
      h("span",{class:"btw-op", "aria-hidden":"true"}, "→"),
      col("dot products", h("div",{class:"btw-bars"}, ...scoreRows), h("div",{class:"btw-note"}, "score (relative)")),
      h("span",{class:"btw-op", "aria-hidden":"true"}, "→"),
      col("softmax → probabilities", h("div",{class:"btw-bars prob"}, ...probRows), h("div",{class:"btw-note"}, "true 0 to 1 scale"))),
    h("div",{class:"btw-loop"}, "The same table both ways. In: pick a row. Out: score every row."));
  // softmax worked by hand, three tokens (learning C-L5)
  const W3 = [["found", 2.0], ["pushed", 1.0], ["saw", 0.1]], ex = W3.map(([, v])=> Math.exp(v)), tot = ex.reduce((a, b)=> a + b, 0);
  const pct = pct100(ex.map(e=> e/tot));
  body.append(h("div",{class:"btw-worked"},
    h("div",{class:"btw-k"}, "Softmax, worked by hand"),
    ...W3.map(([t, v], i)=> h("div",{class:"btw-line"}, `${t.padEnd(6)} ${v.toFixed(1)} → e^${v.toFixed(1)} = ${ex[i].toFixed(2).padStart(4)} → ${String(pct[i]).padStart(2)}%`))),
    h("div",{class:"fig-caption"}, container.dataset.caption || "Softmax raises e to each score, then divides by the total. Bigger scores win more, but nobody gets zero."));
  function paint(){
    const ramp = DIY.chart.ramp.diverging;
    strip.replaceChildren(...vec.map((v, i)=> el("rect", {x:0, y:i*12, width:24, height:11, rx:1.5, fill: ramp(v)})));
    // a canvas, not 3,840 SVG cells (page-load budget), colored from 65 precomputed ramp steps
    const pal = Array.from({length:65}, (_, i)=> ramp((i - 32)/32));
    const dpr = window.devicePixelRatio || 1, cw = glyph.clientWidth || 96, ch = glyph.clientHeight || 192;
    glyph.width = Math.round(cw*dpr); glyph.height = Math.round(ch*dpr);
    const ctx = glyph.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
    const rw = cw/COLS, rh = ch/ROWS;
    table.forEach((row, r)=>{ ctx.globalAlpha = HIGH.includes(r) ? 1 : 0.25;
      row.forEach((v, c)=>{ ctx.fillStyle = pal[Math.max(0, Math.min(64, Math.round(v*32) + 32))]; ctx.fillRect(c*rw, r*rh, rw + .5, rh + .5); }); });
    ctx.globalAlpha = 1; ctx.strokeStyle = getComputedStyle(glyph).color; ctx.lineWidth = 1;
    HIGH.forEach(r=> ctx.strokeRect(0.5, r*rh - 1.5, cw - 1, rh + 3));
  }
  paint();
  onTheme(container, paint);
  return {};
}
/* The training loop (round3 visualization C10 B; Ch 6 opener). Five stations around a ring: batch, predict, loss,
   gradients, update. Step walks the ring; each full lap is one real gradient step (softmax, cross-entropy, lr 1.0) toward
   the hand-tuning targets 55/20/10/10/5, so the loss falls 1.609, 1.462, 1.375 … and the sparkline gains a point. */
function mountTrainingLoop(container){
  const WORDS = ["found","ran","jumped","slept","meowed"], TARGET = [.55,.20,.10,.10,.05], LR = 1.0, LAPS = 8;
  const BEST = -TARGET.reduce((a, t)=> a + t*Math.log(t), 0);   // 1.261: the entropy of the targets
  const softmaxP = z=>{ const m = Math.max(...z), e = z.map(v=> Math.exp(v - m)), S = e.reduce((a, b)=> a + b, 0); return e.map(v=> v/S); };
  const lossOf = p=> -TARGET.reduce((a, t, i)=> a + t*Math.log(p[i]), 0);
  // every lap's numbers, computed once
  const laps = []; { let z = [0,0,0,0,0]; for(let l=0; l<=LAPS; l++){ const p = softmaxP(z); laps.push({p, loss: lossOf(p), g: p.map((v, i)=> v - TARGET[i])}); z = z.map((v, i)=> v - LR*(p[i] - TARGET[i])); } }
  let lap = 0, station = 0;
  const pctS = v=> `${Math.round(v*100)}%`;
  const stations = ()=>{
    const L = laps[lap], top = L.p.map((v, i)=> [v, i]).sort((a, b)=> b[0] - a[0]).slice(0, 2);
    const up = WORDS.filter((w, i)=> L.g[i] < -0.005), down = WORDS.filter((w, i)=> L.g[i] > 0.005);
    return [
      ["Batch", "“the little cat ___”"],
      ["Predict", [`${top.map(([v, i])=> `${WORDS[i]} ${pctS(v)}`).join(" · ")} · …`]],
      ["Loss", `${L.loss.toFixed(3)} (best ${BEST.toFixed(3)})`],
      ["Gradients", [up.length ? `↑ ${up.join(", ")}` : "", down.length ? `↓ ${down.join(", ")}` : ""].filter(Boolean).length ? [up.length ? `↑ ${up.join(", ")}` : "", down.length ? `↓ ${down.join(", ")}` : ""].filter(Boolean) : ["all near zero"]],
      ["Update", "w ← w − 1.0 · g"],
    ];
  };
  const body = h("div",{class:"pg-body tl"});
  container.appendChild(body);
  const svgns = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, txt)=>{ const e = document.createElementNS(svgns, tag); for(const k in attrs) e.setAttribute(k, attrs[k]); if(txt != null) e.textContent = txt; return e; };
  const ringHost = h("div",{class:"tl-ring"}), listHost = h("ol",{class:"tl-list"});
  const spark = el("svg", {viewBox:"0 0 220 130", class:"tl-spark", role:"img"});
  const barRows = WORDS.map(w=>{ const fill = h("span",{class:"tl-fill"}), v = h("span",{class:"tl-v"}); return {row: h("div",{class:"tl-bar"}, h("code",{class:"tl-w"}, w), h("span",{class:"tl-track"}, fill), v), fill, v}; });
  const lapOut = h("div",{class:"tl-lap"});
  const status = h("div",{class:"sr-only", role:"status"});
  const stepBtn = h("button",{type:"button", class:"btn", onclick:()=> step()}, "Step");
  const resetBtn = h("button",{type:"button", class:"btn secondary", onclick:()=>{ lap = 0; station = 0; paint(); stepBtn.focus(); }}, "Start over");
  body.append(
    ringHost, listHost, lapOut,
    h("div",{class:"tl-side"},
      h("div",{class:"tl-panel"}, h("div",{class:"tl-k"}, "Loss by lap"), spark),
      h("div",{class:"tl-panel"}, h("div",{class:"tl-k"}, "Probabilities now"), h("div",{class:"tl-bars"}, ...barRows.map(r=> r.row)))),
    h("div",{class:"tl-controls"}, stepBtn, resetBtn), status,
    h("div",{class:"fig-caption"}, container.dataset.caption || "Training is this loop, run over and over: each lap nudges every number a little toward a lower loss."));
  // the ring, at the card's full width: an ellipse through five 190 x 56 cards at -90°, -18°, 54°, 126° and 198°
  const CX = 280, CY = 138, RX = 175, RY = 95, ANG = [-90, -18, 54, 126, 198];
  function drawRing(){
    const svg = el("svg", {viewBox:"0 0 560 266", class:"tl-svg", role:"img", "aria-label":"The training loop: batch, predict, loss, gradients, update, and back to batch"});
    svg.appendChild(el("ellipse", {cx:CX, cy:CY, rx:RX, ry:RY, class:"tl-orbit"}));
    const defs = el("defs", {}), m = el("marker", {id:"tl-arrow", viewBox:"0 0 8 8", refX:"4", refY:"4", markerWidth:"7", markerHeight:"7", orient:"auto"});
    m.appendChild(el("path", {d:"M 0 0 L 8 4 L 0 8 z", class:"tl-arrowhead"})); defs.appendChild(m); svg.appendChild(defs);
    // an arrowhead on the orbit halfway between each pair of stations, pointing clockwise
    ANG.forEach((a, i)=>{
      const b = i === ANG.length - 1 ? ANG[0] + 360 : ANG[i+1], mid = (a + b)/2*Math.PI/180;
      const x = CX + RX*Math.cos(mid), y = CY + RY*Math.sin(mid), tx = -RX*Math.sin(mid), ty = RY*Math.cos(mid);
      svg.appendChild(el("path", {d:`M ${x - tx*0.01} ${y - ty*0.01} L ${x + tx*0.01} ${y + ty*0.01}`, class:"tl-tick", "marker-end":"url(#tl-arrow)"}));
    });
    const st = stations();
    ANG.forEach((a, i)=>{
      const x = CX + RX*Math.cos(a*Math.PI/180), y = CY + RY*Math.sin(a*Math.PI/180), on = i === station;
      const g = el("g", {class:"tl-card" + (on ? " on" : "")});
      g.appendChild(el("rect", {x:x - 95, y:y - 28, width:190, height:56, rx:8}));
      g.appendChild(el("text", {x:x - 85, y:y - 9, class:"tl-t"}, `${i+1} ${st[i][0]}`));
      [].concat(st[i][1]).forEach((line, j)=> g.appendChild(el("text", {x:x - 85, y:y + 8 + j*15, class:"tl-d"}, line)));
      svg.appendChild(g);
    });
    svg.appendChild(el("text", {x:CX, y:CY + 5, "text-anchor":"middle", class:"tl-center"}, `lap ${lap}`));
    ringHost.replaceChildren(svg);
  }
  function drawList(){
    const st = stations();
    listHost.replaceChildren(...st.map(([t, d], i)=> h("li",{class:"tl-item" + (i === station ? " on" : ""), "aria-current": i === station ? "step" : null},
      h("span",{class:"tl-t"}, t), h("span",{class:"tl-d"}, [].concat(d).join(" · ")))), h("li",{class:"tl-return", "aria-hidden":"true"}, "then back to 1: one lap done"));
  }
  function drawSpark(){
    const X = l=> 30 + l*(180/LAPS), Y = v=> 12 + (1.65 - v)/(1.65 - 1.2)*96;
    const parts = [el("line", {x1:30, x2:210, y1:Y(BEST), y2:Y(BEST), class:"tl-ref"}), el("text", {x:210, y:Y(BEST) + 14, "text-anchor":"end", class:"tl-ax"}, `best possible ${BEST.toFixed(3)}`)];
    [1.3, 1.4, 1.5, 1.6].forEach(v=> parts.push(el("text", {x:24, y:Y(v) + 4, "text-anchor":"end", class:"tl-ax"}, v.toFixed(1))));
    [0, 4, 8].forEach(l=> parts.push(el("text", {x:X(l), y:126, "text-anchor":"middle", class:"tl-ax"}, String(l))));
    const pts = laps.slice(0, lap + 1).map((L, l)=> [X(l), Y(L.loss)]);
    if(pts.length > 1) parts.push(el("polyline", {points: pts.map(p=> p.join(",")).join(" "), class:"tl-line"}));
    pts.forEach((p, i)=> parts.push(el("circle", {cx:p[0], cy:p[1], r: i === pts.length - 1 ? 4.5 : 2.5, class:"tl-dot"})));
    spark.setAttribute("aria-label", `Loss by lap: ${laps.slice(0, lap + 1).map(L=> L.loss.toFixed(3)).join(", ")}. Best possible ${BEST.toFixed(3)}.`);
    spark.replaceChildren(...parts);
  }
  function paint(){
    drawRing(); drawList(); drawSpark();
    const L = laps[lap];
    barRows.forEach((r, i)=>{ r.fill.style.width = (L.p[i]*100).toFixed(1) + "%"; r.v.textContent = pctS(L.p[i]); });
    lapOut.textContent = `Lap ${lap} of ${LAPS} · station ${station + 1} of 5`;
    stepBtn.disabled = lap >= LAPS && station === 4;
    const st = stations()[station];
    status.textContent = `Lap ${lap}, ${st[0]}: ${[].concat(st[1]).join(", ")}`;
  }
  function step(){
    if(station < 4){ station++; }
    else if(lap < LAPS){ lap++; station = 0; }   // Update done: one lap, one new point
    paint();
    if(stepBtn.disabled) resetBtn.focus();
  }
  paint();
  return {
    getState: ()=> ({lap, station}),
    setState: s=>{ if(s && Number.isInteger(s.lap) && s.lap >= 0 && s.lap <= LAPS && Number.isInteger(s.station) && s.station >= 0 && s.station < 5){ lap = s.lap; station = s.station; paint(); } },
  };
}
function mountAttentionMap(container){
  // Idealized patterns of the kinds researchers report (the chapter says so): previous-token
  // heads, heads that reach back to a related word, and broad heads. Each row is a set of
  // attention weights over the token itself and earlier tokens, so it sums to 100%.
  const tokens = ["The","cat","sat","on","the","mat"];
  const NOUNS = new Set([1,5]); // cat, mat
  const lastNoun = i => { for(let j=i-1;j>=0;j--) if(NOUNS.has(j)) return j; return -1; };
  const heads = [
    { name:"Head 1: previous word", label:"Previous word", short:"Previous", color:"var(--accent)", cls:"h1",
      about:"Each word looks mostly at the word just before it. The first word has nothing earlier, so it looks at itself.",
      fn:(i,j)=> i===0 ? 1 : (j===i-1 ? 0.72 : j===i ? 0.18 : 0.10/(i-1)) },
    { name:"Head 2: last noun", label:"Last noun", short:"Last noun", color:"var(--accent-2)", cls:"h2",
      about:"Each word reaches back to the most recent noun before it: here, \"cat\". It's the kind of link that lets \"sat\" find out who sat.",
      fn:(i,j)=>{ const n = lastNoun(i); if(n<0) return j===i ? 0.8 : 0.2; return j===n ? 0.7 : j===i ? 0.15 : 0.15/Math.max(1,i-1); } },
    { name:"Head 3: broad context", label:"Broad context", short:"Broad", color:"var(--accent-3)", cls:"h3",
      about:"Attention is spread across everything so far, a little heavier on recent words. A gist of the whole sentence.",
      fn:(i,j)=> 1/(1+(i-j)*0.3) },
  ];
  let headIdx = 0;
  function normalizedRow(fn,i){
    const row = []; for(let j=0;j<=i;j++) row.push(fn(i,j));
    const s = row.reduce((a,b)=>a+b,0);
    return row.map(x=>x/s);
  }
  // Built once. Switching heads recolors the same cells (they ease to the new pattern) and keeps focus on the tab.
  container.innerHTML="";
  container.appendChild(pgHead("The attention map"));
  const body = h("div",{class:"pg-body am"});
  container.appendChild(body);
  body.appendChild(h("div",{class:"pg-note"},"How strongly each token attends to itself and each earlier token, one head at a time. These are idealized illustrations of patterns researchers have observed, not weights from a trained model."));
  const tabs = h("div",{class:"chips am-tabs", role:"tablist", "aria-label":"Attention head"});
  // three equal tabs on one row: the short pattern name shows, the full "Head N: ..." is the accessible name
  const tabBtns = heads.map((x,i)=>{
    const t = h("button",{type:"button", role:"tab", "aria-label":x.name, title:x.name, "data-head":String(i), class:"am-tab", style:`--head:${x.color};`,
      onclick:()=>{ headIdx = i; update(); }},
      h("span",{class:"am-dot"}), h("span",{class:"am-long"}, x.label), h("span",{class:"am-short"}, x.short));
    tabs.appendChild(t); return t;
  });
  tabs.addEventListener("keydown", e=>{
    if(e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    headIdx = (headIdx + (e.key === "ArrowRight" ? 1 : heads.length - 1)) % heads.length;
    update(); tabBtns[headIdx].focus();
  });
  body.appendChild(tabs);
  // all three descriptions share one grid cell, so switching heads never changes the card's height
  const abouts = heads.map(x=> h("p",{class:"am-about"}, x.about));
  body.appendChild(h("div",{class:"am-abouts"}, ...abouts));
  const table = h("table",{class:"am-table"});
  table.appendChild(h("tr",{}, h("th",{}, ""), tokens.map(t=> h("th",{class:"am-col"}, t))));
  const cells = tokens.map((t,i)=>{
    const row = h("tr",{}, h("th",{class:"am-row"}, t));
    const rowCells = tokens.map((_,j)=>{
      const c = j > i ? h("div",{class:"am-cell masked", title:"masked: a token can't look ahead"})
                      : h("div",{class:"am-cell", tabindex: i === 0 && j === 0 ? "0" : "-1", "data-i":String(i), "data-j":String(j)});
      row.appendChild(h("td",{}, c));
      return c;
    });
    table.appendChild(row);
    return rowCells;
  });
  // CELL READOUT (round3 S-11): hover or focus a cell to read its weight; arrow keys move between the visible cells
  // (one tab stop for the whole grid), and the readout goes back to its prompt when the pointer and focus leave
  const readout = h("div",{class:"am-readout", role:"status"});
  let at = null;
  const REST_TEXT = "Hover or focus a cell to read its weight.";
  function readCell(c){
    at = c ? [+c.dataset.i, +c.dataset.j] : null;
    if(!at){ readout.replaceChildren(h("span",{class:"am-readout-rest"}, REST_TEXT)); return; }
    const [i, j] = at;
    readout.replaceChildren(h("span",{class:"am-readout-k"}, "Cell"), ` "${tokens[i]}" → "${tokens[j]}": `, h("strong",{}, `${cells[i][j].textContent}%`));
  }
  table.addEventListener("mouseover", e=>{ const c = e.target.closest(".am-cell[data-i]"); if(c) readCell(c); });
  table.addEventListener("mouseleave", ()=>{ const f = table.querySelector(".am-cell:focus"); readCell(f); });
  table.addEventListener("focusin", e=>{
    const c = e.target.closest(".am-cell[data-i]"); if(!c) return;
    table.querySelectorAll(".am-cell[data-i]").forEach(x=> x.tabIndex = x === c ? 0 : -1);
    readCell(c);
  });
  table.addEventListener("focusout", e=>{ if(!table.contains(e.relatedTarget) && !table.matches(":hover")) readCell(null); });
  table.addEventListener("keydown", e=>{
    const c = e.target.closest(".am-cell[data-i]"); if(!c) return;
    let i = +c.dataset.i, j = +c.dataset.j;
    if(e.key === "ArrowRight") j = Math.min(i, j + 1); else if(e.key === "ArrowLeft") j = Math.max(0, j - 1);
    else if(e.key === "ArrowDown") i = Math.min(tokens.length - 1, i + 1); else if(e.key === "ArrowUp"){ i = Math.max(0, i - 1); j = Math.min(i, j); }
    else if(e.key === "Home") j = 0; else if(e.key === "End") j = i;
    else return;
    e.preventDefault(); e.stopPropagation();
    cells[i][j].focus();
  });
  // the grid centered in the frame, the readout beside it (under it when the card is narrow): round3 visualization C8
  body.appendChild(h("div",{class:"am-main"}, h("div",{class:"am-wrap"}, table), readout));
  body.appendChild(h("div",{class:"am-legend"},
    h("span",{},"0%"), h("span",{class:"am-scale"}), h("span",{},"100%"),
    h("span",{class:"am-mask-key"}, h("span",{class:"am-cell masked mini"}), "masked (future)")));
  body.appendChild(h("div",{class:"hint-text"},"Rows = the token doing the looking. Columns = the token being looked at. Each row adds up to 100%. Hatched cells are hidden by causal attention: no peeking ahead."));
  // a cell's ink (near-black or white) is chosen from its final fill, measured on a probe that doesn't animate
  const probe = h("div",{style:"position:absolute;width:0;height:0;visibility:hidden;transition:none;"});
  body.appendChild(probe);
  function update(){
    const hd = heads[headIdx];
    body.className = "pg-body am " + hd.cls;
    body.style.setProperty("--head", hd.color);
    tabBtns.forEach((t,i)=>{ t.classList.toggle("on", i===headIdx); t.setAttribute("aria-selected", String(i===headIdx)); });   // every head stays reachable by Tab
    abouts.forEach((p,i)=>{ p.classList.toggle("on", i===headIdx); p.setAttribute("aria-hidden", String(i!==headIdx)); });
    tokens.forEach((t,i)=>{
      const weights = normalizedRow(hd.fn, i);
      const shown = pct100(weights.slice(0, i+1));   // largest-remainder rounding: every row shows exactly 100
      const top = Math.max(...weights);
      for(let j=0; j<=i; j++){
        const c = cells[i][j], w = weights[j];
        const fill = `color-mix(in srgb, var(--head) ${Math.round(8 + w*92)}%, var(--bg-elev))`;
        c.classList.toggle("strong", w >= 0.45); c.classList.toggle("top", w === top);
        c.title = `"${t}" → "${tokens[j]}": ${fmtPct(w)}`;
        c.textContent = String(shown[j]);
        c.style.background = fill;
        probe.style.background = fill;
        c.style.color = inkFor(getComputedStyle(probe).backgroundColor);
        c.setAttribute("aria-label", `"${t}" looks at "${tokens[j]}": ${shown[j]}%`);
      }
    });
    readCell(at ? cells[at[0]][at[1]] : null);   // a head change rereads the same cell
  }
  onTheme(container, update);
  update();
  return {
    getState: ()=> ({head: headIdx}),
    setState: s=>{ if(s && [0,1,2].includes(s.head)){ headIdx = s.head; update(); } },
  };
}

/* ============================================================
   5) ACTIVATION FUNCTION "KINK" DEMO (inside-one-block)
   ============================================================ */
function mountKink(container){
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(h("div",{class:"pg-note"},"The dashed curve is a target shape. The solid curve is a small two-layer network. Choose with or without the activation function, then press Train. To keep it quick, only the second layer learns here; the kinks stay put."));
  let useActivation = true;
  let step = 0;

  function target(x){ return Math.sin(x*2.4)*0.7 + Math.sin(x*0.6)*0.3; } // wiggly target
  // two-layer net: hidden = relu(w1*x+b1) [or identity if no activation], y = w2 . hidden
  // 12 hidden units whose kinks are spread evenly across the plot; training adjusts the output
  // weights with Adam (a gradient-descent variant, the one real models use), which is stable here.
  const HID = 12, STEPS = 200, LR = 0.08;
  const w1 = Array.from({length:HID},(_, i)=> i%2 ? 1 : -1);
  const b1 = Array.from({length:HID},(_, i)=> -(i%2 ? 1 : -1)*(-3 + 6*(i+0.5)/HID));
  const W2_INIT = Array.from({length:HID},()=>0.05);
  let w2 = W2_INIT.slice(), mom = Array(HID).fill(0), vel = Array(HID).fill(0);
  function resetNet(){ step = 0; w2 = W2_INIT.slice(); mom = Array(HID).fill(0); vel = Array(HID).fill(0); }

  // activation on/off is a choice between two views: a segmented control, not a toggle button
  const finished = new Set();   // which modes have finished a run (the goal wants both)
  const toggle = h("div",{class:"seg", role:"tablist", "aria-label":"Activation function"});
  const segBtn = (on, label)=> h("button",{type:"button", role:"tab", "aria-selected": String(on===useActivation), class: on===useActivation ? "on" : null, onclick:()=>{
    if(useActivation===on) return;
    useActivation = on;
    [...toggle.children].forEach((b,i)=>{ b.classList.toggle("on", (i===0)===on); b.setAttribute("aria-selected", String((i===0)===on)); });
    run.reset();   // switching mid-run stops the run and starts fresh with the other network
  }}, label);
  toggle.appendChild(segBtn(true, "With activation"));
  toggle.appendChild(segBtn(false, "Without"));
  body.appendChild(h("div",{class:"btnrow kink-mode"}, toggle));
  // ~4 s for 200 steps (runengine.js), drawn every frame
  const run = DIY.run.create({total: STEPS, durationMs: 4000, ease: "linear", alive: ()=> alive(container),
    step(){ trainStep(); step++; }, draw(){ draw(); }, reset(){ resetNet(); }});
  const rc = DIY.run.controls(run, {skip: true,
    metrics: [{label:"Average miss", value: ()=> fitError().toFixed(3)}],
    describe: (s, n)=> `${s[0].toUpperCase()}${s.slice(1)}. Step ${n} of ${STEPS}, average miss ${fitError().toFixed(3)}.`});
  body.appendChild(rc.el);

  const chartHost = h("div");
  body.appendChild(chartHost);
  const readout = h("div",{class:"verdict note kink-verdict", role:"status"});
  body.appendChild(readout);
  function fitError(){ let s=0,n=0; for(let x=-3;x<=3;x+=0.1){ s += (forward(x)-target(x))**2; n++; } return Math.sqrt(s/n); }

  function forward(x){
    const hid = w1.map((w,i)=> w*x + b1[i]);
    const act = useActivation ? hid.map(v=>Math.max(v,0)) : hid;
    return act.reduce((s,v,i)=>s+v*w2[i],0);
  }
  function trainStep(){
    // mean-squared-error gradient over sampled points, then one Adam update
    const xs = []; for(let x=-3;x<=3;x+=0.1) xs.push(x);
    const g = w2.map(()=>0);
    xs.forEach(x=>{
      const hid = w1.map((w,i)=> w*x + b1[i]);
      const act = useActivation ? hid.map(v=>Math.max(v,0)) : hid;
      const err = act.reduce((s,v,i)=>s+v*w2[i],0) - target(x);
      act.forEach((v,i)=> g[i] += err*v/xs.length);
    });
    const t = step + 1;
    for(let i=0;i<HID;i++){
      mom[i] = 0.9*mom[i] + 0.1*g[i];
      vel[i] = 0.999*vel[i] + 0.001*g[i]*g[i];
      w2[i] -= LR * (mom[i]/(1-0.9**t)) / (Math.sqrt(vel[i]/(1-0.999**t)) + 1e-8);
    }
  }
  // the chart kit draws at the card's real width; a legend chip names the two curves
  const chart = DIY.chart.create(chartHost, {aspect: 0.36, aspectCompact: 0.7, minHeight: 200,
    margin: {t: 42, r: 12, b: 28, l: 34}, marginCompact: {t: 42, r: 8, b: 28, l: 30},
    label: "The target curve and the network's output",
    describe: ()=> `Step ${step} of ${STEPS}, ${useActivation ? "with" : "without"} the activation. Average miss ${fitError().toFixed(3)}.`,
    draw(k){
      // x −3 to 3 and y −2 to 2 with light grids (round3 visualization C5); every curve is clipped to the plot
      const sx = k.linear([-3, 3], [k.plot.x, k.plot.x + k.plot.w]);
      const sy = k.linear([-2, 2], [k.plot.y + k.plot.h, k.plot.y]);
      k.axis({side: "left", scale: sy, ticks: k.compact ? [-2, 0, 2] : [-2, -1, 0, 1, 2], grid: true, format: v=> v < 0 ? "−" + -v : String(v)});
      k.axis({side: "bottom", scale: sx, ticks: [-2, 0, 2], grid: true, format: v=> v < 0 ? "−" + -v : String(v)});
      const curve = f=>{ const pts = []; for(let x=-3; x<=3.001; x+=0.05) pts.push([sx(x), sy(f(x))]); return pts; };
      k.clip();
      k.line(curve(target), {color: k.color("text-faint"), dash: [5, 4], width: 2});
      k.line(curve(forward), {color: k.color("data-model"), width: 2.5});
      k.unclip();
      k.legend([{label: "target shape", color: k.color("text-faint"), kind: "dash"}, {label: "network output", color: k.color("data-model")}], {y: 8});
    }});
  function draw(){
    chart.draw();
    // the verdict's line is always reserved, so the card doesn't grow when the run ends
    readout.textContent = step >= STEPS
      ? (useActivation ? "With the activation, the bends let it follow the wiggles." : "Without the activation, two layers collapse into one straight line. It can't bend.")
      : "";
    if(step >= STEPS && !finished.has(useActivation)){ finished.add(useActivation);
      goalReport(container, {done: finished.size === 2, note: `${useActivation ? "With" : "Without"} done. Now the other.`}); }
  }
  draw();
  return {
    pause(reason){ run.pause(reason); },
    getState: ()=> ({activation: useActivation}),
    setState: s=>{ if(s && typeof s.activation === "boolean" && s.activation !== useActivation) toggle.children[s.activation ? 0 : 1].click(); },
  };
}

/* ============================================================
   6) TRANSFORMER PIPELINE STEPPER (anatomy-of-a-transformer)
   ============================================================ */
// What comes after "the cat sat on the mat": the pipeline's last two stages and the "Back to words" figure share these.
// Softmax-consistent: with Z = e^7.1 / 0.34 over the whole vocabulary, each probability is e^score / Z.
const MAT_NEXT = (()=>{ const sc = [[".",7.1],["and",6.3],[",",5.6],["again",4.9],["all",4.5]];
  const Z = Math.exp(7.1)/0.34; return sc.map(([t,v])=>[t, v, Math.exp(v)/Z]); })();
function mountPipeline(container){
  const WIDTH=256, BLOCKS=8, VOCAB=10000, SHOWN=12;   // SHOWN of the WIDTH numbers are drawn
  const tokens = ["the","cat","sat","on","the","mat"];
  const idFor = tokenId;   // the same ID table as the embedding lookup ("cat" is 5089 everywhere)
  const ids = tokens.map(idFor);
  function gauss(rnd){ return Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(2*Math.PI*rnd()); }

  // Illustrative numbers with the right behavior (not a trained model):
  // an embedding is a lookup, so equal IDs give equal vectors; each block adds a context-dependent
  // update onto the residual stream, so vectors drift apart and grow; the final RMSNorm evens out size.
  const emb = tokens.map((t)=>{ const r = seededRandom(idFor(t)*7+3); return Array.from({length:SHOWN}, ()=> 0.8*gauss(r)); });
  function afterBlocks(k){
    return tokens.map((t,i)=>{
      const v = emb[i].slice();
      for(let b=1;b<=k;b++){
        const r = seededRandom(1000 + i*131 + b*17);
        for(let d=0; d<SHOWN; d++){
          let ctx = 0; for(let j=0;j<=i;j++) ctx += emb[j][(d+b)%SHOWN]/(i+1);   // attention looks back
          v[d] += 0.28*ctx + 0.22*gauss(r) + 0.05*b*Math.sign(v[d]);              // residual update
        }
      }
      return v;
    });
  }
  const rms = v => Math.sqrt(v.reduce((s,x)=>s+x*x,0)/v.length);
  const normed = vs => vs.map(v=>{ const r = rms(v)||1; return v.map(x=>x/r); });

  const stages = [
    { key:"text", label:"Text", tensor:`1 string · ${tokens.join(" ").length} characters`,
      detail:`Plain text, exactly as it arrives. The model can't do anything with it yet; there's no arithmetic to do on letters.` },
    { key:"tokens", label:"Tokens", tensor:`${tokens.length} token IDs`,
      detail:`The tokenizer chops the text into pieces it knows and swaps each piece for its ID. Notice that "the" gets the same number both times.` },
    { key:"embed", label:"Embeddings", tensor:`${tokens.length} tokens × ${WIDTH} numbers each`,
      detail:`Each ID looks up its learned vector. The two "the"s are identical: a lookup can't know where a word sits. Position comes in later, inside attention.` },
    { key:"blocks", label:`Blocks × ${BLOCKS}`, tensor:`${tokens.length} × ${WIDTH}: same shape, rewritten ${BLOCKS} times`,
      detail:`Each block adds an update onto every vector, mixing in what came earlier. Slide through the blocks: the shape never changes, the two "the"s drift apart, and the vectors get louder.` },
    { key:"norm", label:"Final norm", tensor:`${tokens.length} × ${WIDTH}: same shape, even size`,
      detail:`One last normalization rescales every vector to the same size (the gray bars even out) while keeping its pattern. Loud ones are toned down, faint ones lifted.` },
    { key:"head", label:"Output head", tensor:`${VOCAB.toLocaleString()} scores`,
      detail:`The last token's vector is compared against every entry in the vocabulary, producing one raw score apiece: here, for whatever comes after "${tokens[tokens.length-1]}".` },
    { key:"probs", label:"Probabilities", tensor:`${VOCAB.toLocaleString()} probabilities · sum = 1`,
      detail:`Softmax turns the scores into probabilities: all positive, adding up to exactly one. This is the prediction the whole machine exists to make.` },
  ];
  const CANDIDATES = MAT_NEXT;

  // A heatmap: one column per token, one cell per number; orange = positive, blue = negative.
  const SCALE = 2.2;
  function cell(x){
    const a = Math.min(Math.abs(x)/SCALE, 1);
    const col = x >= 0 ? "var(--accent-2)" : "var(--accent)";
    return h("span",{class:"pl-cell", title:x.toFixed(2),
      style:`background:color-mix(in srgb, ${col} ${Math.round(12+a*88)}%, transparent);`});
  }
  function heatmap(vectors, maxSize){
    const wrap = h("div",{class:"pl-heat"});
    vectors.forEach((v,i)=>{
      const size = rms(v);
      wrap.appendChild(h("div",{class:"pl-col"},
        h("div",{class:"pl-tok"}, tokens[i]),
        h("div",{class:"pl-cells"}, v.map(cell)),
        h("div",{class:"pl-more"}, `+${WIDTH-SHOWN}`),
        h("div",{class:"pl-size", title:`size (RMS) ${size.toFixed(2)}`}, h("span",{style:`width:${Math.min(size/maxSize,1)*100}%`})),
        h("div",{class:"pl-size-num"}, size.toFixed(2))));
    });
    return wrap;
  }
  function legend(){
    return h("div",{class:"pl-legend"},
      h("span",{}, h("i",{style:"background:var(--accent)"}), "negative"),
      h("span",{}, h("i",{style:"background:var(--accent-2)"}), "positive"),
      h("span",{}, h("i",{class:"bar"}), "vector size"));
  }
  function scoresPanel(isProbs){
    const wrap = h("div",{class:"pl-scores"});
    const maxV = Math.max(...CANDIDATES.map(c=>c[1]));
    CANDIDATES.forEach(([tok,score,prob])=>{
      const val = isProbs ? prob : score;
      const pct = isProbs ? prob*100 : (score/maxV*100);
      wrap.appendChild(h("div",{class:"pl-score-row"},
        h("span",{class:"pl-score-tok"}, tok),
        h("div",{class:"bar-track"}, h("div",{class:"bar-fill", style:`width:${pct}%`})),
        h("span",{class:"pl-score-val"}, isProbs? val.toFixed(2) : val.toFixed(1))));
    });
    wrap.appendChild(h("div",{class:"pl-foot"}, isProbs
      ? `…and ${(VOCAB-CANDIDATES.length).toLocaleString()} more, sharing the remaining ${(1-CANDIDATES.reduce((s,c)=>s+c[2],0)).toFixed(2)}`
      : `Raw scores, bars relative to the top one. …and ${(VOCAB-CANDIDATES.length).toLocaleString()} more, one per vocabulary entry`));
    return wrap;
  }

  const blockSizes = afterBlocks(BLOCKS).map(rms);
  const MAX_SIZE = Math.max(...blockSizes, ...emb.map(rms));
  function stageView(s){
    const panel = h("div",{class:"pl-panel"});
    if(s.key==="text"){
      panel.appendChild(h("div",{class:"pl-text"}, `"${tokens.join(" ")}"`));
    } else if(s.key==="tokens"){
      panel.appendChild(h("div",{class:"pl-tokens"}, tokens.map((t,i)=> h("div",{class:"pl-token"},
        h("span",{class:"pl-token-chip"}, t), h("span",{class:"pl-token-id"}, "#"+ids[i].toLocaleString())))));
    } else if(s.key==="embed"){
      panel.appendChild(heatmap(emb, MAX_SIZE)); panel.appendChild(legend());
    } else if(s.key==="blocks"){
      const holder = h("div",{});
      const label = h("span",{class:"pl-slider-label"});
      const slider = h("input",{type:"range", min:"0", max:String(BLOCKS), step:"1", value:String(BLOCKS), "aria-label":"Blocks applied"});
      const show = k=>{ holder.innerHTML=""; holder.appendChild(heatmap(afterBlocks(k), MAX_SIZE)); label.textContent = k===0 ? "before block 1 (= the embeddings)" : `after block ${k} of ${BLOCKS}`; };
      slider.addEventListener("input", e=> show(+e.target.value));
      show(BLOCKS);
      panel.appendChild(holder);
      panel.appendChild(h("div",{class:"pl-slider"}, slider, label));
    } else if(s.key==="norm"){
      panel.appendChild(heatmap(normed(afterBlocks(BLOCKS)), MAX_SIZE)); panel.appendChild(legend());
    } else {
      panel.appendChild(scoresPanel(s.key==="probs"));
    }
    return h("div",{class:"pl-stage"},
      h("div",{class:"pl-kicker"},"CURRENT TENSOR"),
      h("div",{class:"pl-tensor"}, s.tensor),
      panel,
      h("p",{class:"pl-detail"}, s.detail));
  }

  container.innerHTML="";
  container.appendChild(pgHead("From text to probabilities"));
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  // (its one-line note became the card's Try / Notice)
  // one row that never wraps: it fits on a desktop card and scrolls sideways on a phone
  const stepper = h("div",{class:"seg pl-steps", role:"tablist", "aria-label":"Pipeline stage"});
  body.appendChild(stepper);
  // Every stage is built once and stacked in the same grid cell; only the chosen one is visible.
  // The box is therefore always as tall as the tallest stage, so nothing below it jumps.
  const stack = h("div",{class:"pl-stack"});
  const views = stages.map(stageView);
  views.forEach(v=> stack.appendChild(v));
  body.appendChild(stack);
  const buttons = stages.map((s,i)=>{
    const b = h("button",{role:"tab", type:"button", onclick:()=> select(i),
      onkeydown:e=>{ const d = e.key==="ArrowRight" ? 1 : e.key==="ArrowLeft" ? -1 : 0; if(!d) return;
        e.preventDefault(); const j = Math.max(0, Math.min(stages.length-1, i+d)); select(j); buttons[j].focus({preventScroll:true}); }}, s.label);
    stepper.appendChild(b);
    return b;
  });
  const stepNote = h("span",{class:"pl-count", "aria-live":"polite"});
  const prevBtn = h("button",{class:"btn secondary sm", type:"button", onclick:()=> select(cur-1)}, "Previous");
  const nextBtn = h("button",{class:"btn secondary sm", type:"button", onclick:()=> select(cur+1)}, "Next");
  body.appendChild(h("div",{class:"pl-nav"}, stepNote, h("span",{class:"pl-nav-btns"}, prevBtn, nextBtn)));
  let cur = 0;
  function select(i){
    if(i < 0 || i >= stages.length) return;
    cur = i;
    views.forEach((v,j)=> v.classList.toggle("on", j===i));
    buttons.forEach((b,j)=>{ b.classList.toggle("on", j===i); b.setAttribute("aria-selected", j===i ? "true" : "false"); });   // every stage stays reachable by Tab
    stepNote.textContent = `Step ${i+1} of ${stages.length}`;   // the stepper above names the stage
    prevBtn.disabled = i===0; nextBtn.disabled = i===stages.length-1;
    // keep the chosen stage centered in the row, scrolling only the row (never the page)
    const b = buttons[i];
    if(stepper.scrollWidth > stepper.clientWidth) stepper.scrollLeft = b.offsetLeft - (stepper.clientWidth - b.offsetWidth)/2;
    fadeEdge();
  }
  // a soft fade on the right edge says "more this way", and goes once the row is scrolled to its end
  function fadeEdge(){ stepper.classList.toggle("more", stepper.scrollLeft + stepper.clientWidth < stepper.scrollWidth - 2); }
  stepper.addEventListener("scroll", fadeEdge, {passive:true});
  select(0);
  body.appendChild(h("div",{class:"inline-stats"},
    h("span",{}, "This model: ", h("strong",{}, String(WIDTH)), " numbers per token"),
    h("span",{}, h("strong",{}, String(BLOCKS)), " blocks"),
    h("span",{}, h("strong",{}, VOCAB.toLocaleString()), "-token vocabulary")));
  return {
    getState: ()=> ({stage: cur}),
    setState: s=>{ if(s && Number.isInteger(s.stage)) select(s.stage); },
  };
}

/* ============================================================
   7) BLOCK DIAGRAM (inside-one-block)
   ============================================================ */
function mountBlockDiagram(container){
  const ORANGE = "var(--data-neutral)", PURPLE = "var(--data-extra)", BLUE = "var(--data-model)";   // attention, MLP, the residual highway (data palette)
  const PARTS = {
    norm1: {title:"RMSNorm", desc:"A fresh rescale before the sublayer gets to look. Numbers drifting too big or too small make deep stacks untrainable; this keeps them in a comfortable middle."},
    attn: {title:"Attention: talk", desc:"Tokens gather information from themselves and earlier tokens, using a query, a key and a value. The only place in the model where tokens exchange information."},
    add1: {title:"The residual highway", desc:"The vector rides this line straight through the whole block. Nothing on it ever replaces the vector; the sublayers only merge small adjustments into the traffic."},
    norm2: {title:"RMSNorm", desc:"Rescale again before the MLP runs, for the same reason as the first norm: a comfortable, consistent range going in."},
    mlp: {title:"MLP: think", desc:"Each token's vector is transformed on its own, with no cross-token mixing. Roughly two thirds of a block's parameters live here."},
    add2: {title:"The residual highway", desc:"The MLP's adjustment merges back onto the same highway, ready for the next block to read from."},
    stack: {title:"The whole model", desc:"That's the entire trick: the same block, repeated. Identical wiring in every copy; only the learned numbers differ. There is no finale block where the answer gets assembled. Just one more nudge, N times. Eight copies here stand in for the default configuration. The recipe is the same at ninety-six."},
  };
  const COLOR = {norm1: ORANGE, attn: ORANGE, add1: ORANGE, norm2: PURPLE, mlp: PURPLE, add2: PURPLE, stack: BLUE};
  const svgns = "http://www.w3.org/2000/svg";
  const el = (tag, attrs)=>{ const e = document.createElementNS(svgns, tag); for(const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  let view = "one"; // "one" | "stack"
  let selected = "add1";
  let tall = false;  // a card under 560px draws the block top to bottom, so labels stay at reading size (round3 S-13)

  // Built once. A part is a real control (Tab, Enter, Space), and picking one restyles the drawing in place, so focus
  // stays on it and the card never jumps (round3 interaction S-13).
  container.innerHTML = "";
  container.appendChild(pgHead("Open up one block"));
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  // (its one-line note became the card's Try / Notice)
  const viewBtns = {};
  const tabs = h("div",{class:"seg", role:"group", "aria-label":"View", style:"margin-bottom:14px;"});
  [["one","One block"],["stack","The stack"]].forEach(([key, label])=>{
    viewBtns[key] = h("button",{type:"button", onclick:()=>{ if(view === key) return; view = key; selected = key === "stack" ? "stack" : "add1"; render(); }}, label);
    tabs.appendChild(viewBtns[key]);
  });
  body.appendChild(tabs);
  const panel = h("div",{class:"bd-panel"});
  body.appendChild(panel);
  const infoK = h("div",{class:"bd-k"}), infoT = h("div",{class:"bd-title"}), infoD = h("p",{class:"bd-desc"});
  body.appendChild(h("div",{class:"bd-info", "aria-live":"polite"}, infoK, infoT, infoD));
  let parts = [];   // [key, element] for the drawn parts

  function part(g, key, label){
    g.setAttribute("tabindex","0"); g.setAttribute("role","button"); g.setAttribute("aria-label", label);
    g.classList.add("bd-part");
    g.addEventListener("click", ()=> pick(key));
    g.addEventListener("keydown", e=>{ if(e.key === "Enter" || e.key === " "){ e.preventDefault(); pick(key); } });
    parts.push([key, g]);
    return g;
  }
  function box(x, y, w, hh, label, sub, key){
    const g = el("g", {});
    g.appendChild(el("rect", {x, y, width:w, height:hh, rx:8, fill:"var(--bg-elev)", class:"bd-shape", "data-color":COLOR[key]}));
    const t1 = el("text", {x: x+w/2, y: y+hh/2 + (sub ? -4 : 6), "text-anchor":"middle", "font-size": tall ? "18" : "17", "font-weight":"700", fill:"var(--text)"});
    t1.textContent = label; g.appendChild(t1);
    if(sub){ const t2 = el("text", {x: x+w/2, y: y+hh/2+16, "text-anchor":"middle", "font-size":"17", "font-weight":"700", "letter-spacing":"1", fill:COLOR[key]}); t2.textContent = sub; g.appendChild(t2); }
    return part(g, key, `${PARTS[key].title}${sub ? "" : key === "norm1" ? ", before attention" : ", before the MLP"}`);
  }
  function plus(x, y, key){
    const g = el("g", {});
    g.appendChild(el("circle", {cx:x, cy:y, r:22, fill:"transparent", class:"bd-hit"}));   // a 44px target around the 26px node
    g.appendChild(el("circle", {cx:x, cy:y, r:13, fill:"var(--bg-elev)", class:"bd-shape", "data-color":COLOR[key]}));
    const t = el("text", {x, y:y+6, "text-anchor":"middle", "font-size":"18", "font-weight":"800", fill:COLOR[key]}); t.textContent = "+"; g.appendChild(t);
    return part(g, key, key === "add1" ? "Merge point after attention" : "Merge point after the MLP");
  }
  function curve(d, color){ return el("path", {d, stroke:color, "stroke-width":"1.6", fill:"none", "stroke-dasharray":"4,3"}); }
  function label(x, y, txt, color, size, anchor){ const t = el("text", {x, y, fill:color, "font-size":size, "text-anchor":anchor || "start", "font-weight":"600"}); t.textContent = txt; return t; }
  function highway(x1, y1, x2, y2){
    // the highway is a part too: a wide invisible stroke takes the click and draws the focus ring
    const g = el("g", {});
    g.appendChild(el("line", {x1, y1, x2, y2, stroke:BLUE, "stroke-width":"3"}));
    // the target is a rect, not a wide transparent stroke: a stroke adds nothing to the element's measured size
    const vert = x1 === x2;
    g.appendChild(el("rect", vert ? {x: x1 - 22, y: Math.min(y1, y2), width: 44, height: Math.abs(y2 - y1)} : {x: Math.min(x1, x2), y: y1 - 18, width: Math.abs(x2 - x1), height: 36},
      )).setAttribute("fill", "transparent");
    g.lastChild.setAttribute("class", "bd-shape bd-lane"); g.lastChild.dataset.color = BLUE;
    return part(g, "add1", "The residual highway");
  }

  function drawOneBlock(){
    if(tall){
      const W = 300, H = 450, X = 26, BX = 92, BW = 190, MX = BX + BW/2;
      const svg = el("svg", {viewBox:`0 0 ${W} ${H}`, width:"100%", class:"attn-svg bd-svg", role:"group",
        "aria-label":"One transformer block, top to bottom: RMSNorm then attention, merged onto the residual highway, then RMSNorm then the MLP, merged again"});
      svg.appendChild(label(X, 18, "from the block before", "var(--text-faint)", 17));
      svg.appendChild(highway(X, 28, X, 422));
      svg.appendChild(label(X, 446, "to the next block", "var(--text-faint)", 17));
      [[50, "norm1", "attn", "attention", "TALK", "add1", ORANGE], [232, "norm2", "mlp", "MLP", "THINK", "add2", PURPLE]].forEach(([y, n, sub, name, verb, add, c])=>{
        svg.appendChild(curve(`M ${X} ${y} Q ${X+18} ${y+24} ${BX} ${y+24}`, c));
        svg.appendChild(box(BX, y, BW, 48, "RMSNorm", null, n));
        svg.appendChild(curve(`M ${MX} ${y+48} L ${MX} ${y+66}`, c));
        svg.appendChild(box(BX, y+66, BW, 60, name, verb, sub));
        svg.appendChild(curve(`M ${BX+30} ${y+126} Q ${BX+10} ${y+150} ${X+13} ${y+150}`, c));
        svg.appendChild(plus(X, y+150, add));
      });
      return svg;
    }
    const W = 860, H = 250, laneY = 190;
    const svg = el("svg", {viewBox:`0 0 ${W} ${H}`, width:"100%", class:"attn-svg bd-svg", role:"group",
      "aria-label":"One transformer block: RMSNorm then attention, merged onto the residual highway, then RMSNorm then the MLP, merged again"});
    svg.appendChild(highway(20, laneY, W-20, laneY));
    svg.appendChild(label(40, laneY+34, "from the block before", "var(--text-faint)", 16));
    svg.appendChild(label(W-40, laneY+34, "to the next block", "var(--text-faint)", 16, "end"));
    const m1 = 300, m2 = 620;
    svg.appendChild(curve(`M ${m1-30} ${laneY} Q ${(m1-30+150)/2} ${laneY-(laneY-70)*0.15} 150 102`, ORANGE));
    svg.appendChild(box(96, 38, 110, 64, "RMSNorm", null, "norm1"));
    svg.appendChild(curve(`M 206 70 L 244 70`, ORANGE));
    svg.appendChild(box(244, 38, 126, 64, "attention", "TALK", "attn"));
    svg.appendChild(curve(`M 307 102 Q 303 ${laneY-40} ${m1} ${laneY-13}`, ORANGE));
    svg.appendChild(plus(m1, laneY, "add1"));
    svg.appendChild(curve(`M ${m2-30} ${laneY} Q ${(m2-30+470)/2} ${laneY-(laneY-70)*0.15} 470 102`, PURPLE));
    svg.appendChild(box(416, 38, 110, 64, "RMSNorm", null, "norm2"));
    svg.appendChild(curve(`M 526 70 L 562 70`, PURPLE));
    svg.appendChild(box(562, 38, 110, 64, "MLP", "THINK", "mlp"));
    svg.appendChild(curve(`M 617 102 Q 619 ${laneY-40} ${m2} ${laneY-13}`, PURPLE));
    svg.appendChild(plus(m2, laneY, "add2"));
    return svg;
  }
  function drawStack(){
    const n = 8;
    const block = (cx, cy, i, svg)=>{
      const g = el("g", {});
      g.appendChild(el("rect", {x:cx-22, y:cy-26, width:44, height:52, rx:8, fill:"var(--bg-elev)", class:"bd-shape", "data-color":BLUE}));
      g.appendChild(el("rect", {x:cx-15, y:cy-19, width:30, height:13, rx:3, fill:ORANGE, opacity:"0.55"}));
      g.appendChild(el("rect", {x:cx-15, y:cy-3, width:30, height:13, rx:3, fill:PURPLE, opacity:"0.55"}));
      g.addEventListener("click", ()=> pick("stack"));
      svg.appendChild(g);
      return g;
    };
    if(tall){
      // two rows of four along the highway, which turns once between them
      const W = 300, H = 340;
      const svg = el("svg", {viewBox:`0 0 ${W} ${H}`, width:"100%", class:"attn-svg bd-svg", role:"img",
        "aria-label":"The stack: eight independently learned copies of the block, one after another along the residual highway"});
      svg.appendChild(label(10, 20, "embeddings", BLUE, 17));
      svg.appendChild(el("path", {d:"M 22 32 L 22 90 L 284 90 L 284 170 L 22 170 L 22 228", stroke:BLUE, "stroke-width":"3", fill:"none"}));
      for(let i=0;i<n;i++){
        const row = i < 4 ? 0 : 1, k = row ? 3 - (i - 4) : i;
        const cx = 63 + k*62, cy = row ? 170 : 90;
        block(cx, cy, i, svg);
        svg.appendChild(label(cx, cy+46, String(i+1), "var(--text-faint)", 17, "middle"));
      }
      svg.appendChild(label(10, 254, "final norm, then output head", "var(--text-dim)", 17));
      ["each block:", "normalize · attend · add,", "then normalize · think · add"].forEach((t, i)=> svg.appendChild(label(W/2, H-48+i*22, t, "var(--text-faint)", 17, "middle")));
      return svg;
    }
    const W = 860, H = 156, laneY = 70;
    const svg = el("svg", {viewBox:`0 0 ${W} ${H}`, width:"100%", class:"attn-svg bd-svg", role:"img",
      "aria-label":"The stack: eight independently learned copies of the block, one after another along the residual highway"});
    svg.appendChild(el("line", {x1:20, y1:laneY, x2:W-20, y2:laneY, stroke:BLUE, "stroke-width":"3"}));
    svg.appendChild(label(20, laneY-14, "embeddings", BLUE, 16));
    svg.appendChild(label(W-20, laneY-34, "final norm,", "var(--text-dim)", 16, "end"));
    svg.appendChild(label(W-20, laneY-14, "then output head", "var(--text-dim)", 16, "end"));
    const startX = 185, gap = (675-185)/(n-1);
    for(let i=0;i<n;i++){
      const cx = startX + i*gap;
      block(cx, laneY, i, svg);
      svg.appendChild(label(cx, laneY+46, String(i+1), "var(--text-faint)", 16, "middle"));
    }
    svg.appendChild(label(W/2, H-10, "each block: normalize · attend · add, then normalize · think · add", "var(--text-faint)", 16, "middle"));
    return svg;
  }

  // the selection ring: the selected part's outline in its color; focus draws its own ring (CSS)
  function paint(){
    parts.forEach(([key, g])=>{
      const on = key === selected;
      g.setAttribute("aria-pressed", String(on));
      g.querySelectorAll(".bd-shape:not(.bd-lane)").forEach(sh=>{
        sh.setAttribute("stroke", on ? sh.dataset.color : "var(--border)");
        sh.setAttribute("stroke-width", on ? "2.4" : "1.3");
      });
      g.classList.toggle("on", on);
    });
    const info = PARTS[selected];
    infoK.textContent = view === "stack" ? "System view" : "Selected part";
    infoT.textContent = info.title;
    infoD.textContent = info.desc;
  }
  function pick(key){ selected = key; paint(); }
  function render(){
    Object.entries(viewBtns).forEach(([k, b])=>{ b.classList.toggle("on", k === view); b.setAttribute("aria-pressed", String(k === view)); });
    parts = [];
    const svg = view === "one" ? drawOneBlock() : drawStack();
    panel.replaceChildren(svg);
    paint();
  }

  // Reserve the tallest state (either view, any selected part) so switching never moves the page.
  // Each view is drawn once and each part's text is measured in place (drawing every state cost a chapter's
  // first frame its budget).
  function lockHeight(){
    const keep = [view, selected];
    tall = (container.clientWidth || 860) < 560;
    container.style.minHeight = "";
    let tallest = 0;
    ["one", "stack"].forEach(v=>{
      view = v; selected = v === "stack" ? "stack" : "add1"; render();
      const base = container.offsetHeight - infoD.parentElement.offsetHeight;
      Object.keys(PARTS).filter(k=> (k === "stack") === (v === "stack")).forEach(k=>{
        infoT.textContent = PARTS[k].title; infoD.textContent = PARTS[k].desc;
        tallest = Math.max(tallest, base + infoD.parentElement.offsetHeight);
      });
    });
    [view, selected] = keep;
    container.style.minHeight = tallest + "px";
    render();
  }
  lockHeight();
  let lockTimer = null;
  return {
    resize(){ clearTimeout(lockTimer); lockTimer = setTimeout(()=>{ if(container.isConnected){ const f = container.contains(document.activeElement); lockHeight(); if(f) viewBtns[view].focus(); } }, 150); },
    dispose(){ clearTimeout(lockTimer); },
    getState: ()=> ({view, selected}),
    setState: s=>{ if(s && (s.view==="one" || s.view==="stack") && PARTS[s.selected]){ view = s.view; selected = s.selected; render(); } },
  };
}

/* ============================================================
   8) PARAMETER SANDBOX (sizing-it-up)
   ============================================================ */
function mountParamSandbox(container){
  const PRESETS = {
    "Custom": null,
    "Our default": {blocks:8, width:256, heads:8, context:512, vocab:10000},
    "GPT-2 small shape": {blocks:12, width:768, heads:12, context:1024, vocab:50257},
    "Tiny": {blocks:4, width:128, heads:2, context:256, vocab:4000},
    "Llama 3.1 405B shape": {blocks:126, width:16384, heads:128, context:131072, vocab:128256},
  };
  const DEFAULT_CFG = PRESETS["Our default"];
  const state = {...DEFAULT_CFG, vocab:10000};
  let presetName = "Our default";

  const base = modelMath(DEFAULT_CFG);

  function fmtParams(n){ return n>=1e9 ? (n/1e9).toFixed(2)+"B" : (n/1e6).toFixed(1)+"M"; }
  function fmtMB(bytes){ return bytes>=1e9 ? (bytes/1e9).toFixed(1)+" GB" : Math.round(bytes/1e6)+" MB"; }

  function render(){
    container.innerHTML="";
    container.appendChild(pgHead("The size sandbox"));
    const body = h("div",{class:"pg-body"});
    container.appendChild(body);
    const guess = guessRow({id: "sandbox-width", q: "Double the width. Each block’s parameters grow by…", options: ["×2", "×4", "×8"],
      answer: 1, why: "a block holds about 12 × width² numbers, so twice the width means about four times the numbers."});
    body.appendChild(guess.el);
    // (its one-line note became the card's Try / Notice)

    const grid = h("div",{class:"pg-cols", style:"display:grid;grid-template-columns:var(--cols, 1.1fr 1fr);gap:16px;align-items:start;"});
    const say = liveLine(body);

    // left: controls card
    const left = h("div",{style:"border:1px solid var(--border);border-radius:12px;padding:16px;background:var(--bg-elev);"});
    left.appendChild(h("div",{style:"font-size:0.6176rem;font-weight:800;letter-spacing:.06em;color:var(--text-faint);margin-bottom:8px;"},"PRESET"));
    const select = h("select",{"aria-label":"Preset", style:"width:100%;background:var(--code-bg);border:1px solid var(--border);border-radius:7px;padding:8px 10px;color:var(--text);font:inherit;margin-bottom:16px;",
      onchange:e=>{ presetName=e.target.value; const p=PRESETS[presetName], w0 = state.width; if(p) Object.assign(state,p); syncControls(); if(state.width !== w0) guess.reveal(); }});
    Object.keys(PRESETS).forEach(name=> select.appendChild(h("option",{value:name}, name)));
    select.value = presetName;
    left.appendChild(select);
    left.appendChild(h("button",{class:"btn secondary", style:"width:100%;margin-bottom:16px;", onclick:()=>{
      Object.assign(state, DEFAULT_CFG); presetName="Our default"; syncControls();
    }}, "Reset to default"));
    // a preset or Reset moves the same sliders (never rebuilds them), so focus stays on the control just used
    const fields = [];
    function syncControls(){
      select.value = presetName;
      fields.forEach(({key, lab, slider, noteEl, note, pow2})=>{
        slider.value = pow2 ? Math.round(Math.log2(state[key])) : state[key];
        lab.lastChild.textContent = state[key].toLocaleString();
        noteEl.textContent = note ? note() : "";
      });
      refreshRight();
    }

    const specs = [
      ["blocks","Transformer blocks",1,140,1,null],
      ["width","Width",64,16384,32,null],
      ["heads","Attention heads",1,128,1, ()=>`${Math.round(state.width/state.heads)} numbers per head. Heads split the width without changing the total.`],
      // context moves in powers of two (64 … 131,072), so both a tiny model and a 128K one fit on one slider
      ["context","Context length",6,17,1, ()=>"Attention compares every token with every earlier one, so this slider makes work grow quadratically.", true],
    ];
    specs.forEach(([key,label,min,max,step,note,pow2])=>{
      const lab = h("label",{}, label, h("span",{}, state[key].toLocaleString()));
      const slider = h("input",{type:"range",min,max,step,"aria-label":label,value: pow2 ? Math.round(Math.log2(state[key])) : state[key], oninput:e=>{
        state[key] = pow2 ? 2 ** parseInt(e.target.value) : parseInt(e.target.value); presetName="Custom"; select.value="Custom";
        if(key === "width") guess.reveal();
        lab.lastChild.textContent=state[key].toLocaleString(); refreshRight();
        noteEl.textContent = note ? note() : "";
      }});
      const wrap = h("div",{class:"ctrl", style:"margin-bottom:6px;"}, lab, slider);
      left.appendChild(wrap);
      const noteEl = h("div",{class:"hint-text", style:"margin:-2px 0 10px;"}, note? note() : "");
      left.appendChild(noteEl);
      fields.push({key, lab, slider, noteEl, note, pow2});
    });
    grid.appendChild(left);

    // right: results
    const right = h("div",{style:"display:flex;flex-direction:column;gap:12px;"});
    grid.appendChild(right);
    body.appendChild(grid);

    function refreshRight(){
      right.innerHTML = "";
      const m = modelMath(state);
      const {attn, mlp, emb, norms} = m, total = m.params;
      say(`${presetName === "Custom" ? "Your shape" : presetName}: ${fmtParams(total)} learned numbers.`);
      if(presetName !== "Our default") goalReport(container, {done: total >= 10e6 && m.diskBytes <= 100e6, note: `${fmtParams(total)} · ${fmtMB(m.diskBytes)}`});

      right.appendChild(h("div",{class:"sb-total"}, h("strong",{}, fmtParams(total)), " learned numbers"));
      // every bar carries its own name and value; lengths compare within each group
      const rows = (title, items) => {
        const max = Math.max(...items.map(x=>x[1]));
        return h("div",{class:"sb-group"}, h("div",{class:"sb-title"}, title),
          ...items.map(([name, value, shown, tone])=> h("div",{class:"sb-row"},
            h("span",{class:"sb-name"}, name),
            h("span",{class:"sb-track"}, h("span",{class:"sb-fill "+tone, style:`width:${Math.max(value/max*100, 1.5)}%`})),
            h("span",{class:"sb-val"}, shown))));
      };
      // one stacked bar that adds up to 100% of the parameters (the norms are too small to see and are folded in)
      const parts = [["Embeddings", emb, "a"], ["Attention", attn+norms, "b"], ["MLP", mlp, "c"]];
      const pctRounded = (()=>{ const raw = parts.map(p=>p[1]/total*100), fl = raw.map(Math.floor);
        let left = 100 - fl.reduce((a,b)=>a+b,0);
        raw.map((r,i)=>[r-fl[i],i]).sort((a,b)=>b[0]-a[0]).slice(0,left).forEach(([,i])=>fl[i]++); return fl; })();
      right.appendChild(h("div",{class:"sb-group"}, h("div",{class:"sb-title"}, "Where they live"),
        h("div",{class:"sb-stack", role:"img", "aria-label": parts.map((p,i)=>`${p[0]} ${pctRounded[i]}%`).join(", ")},
          ...parts.map(([name, value, tone])=> h("span",{class:"sb-fill "+tone, style:`width:${value/total*100}%`, title:`${name}: ${fmtParams(value)}`}))),
        h("div",{class:"sb-legend"}, ...parts.map(([name,,tone],i)=> h("span",{}, h("i",{class:"sb-fill "+tone}), name, h("b",{}, ` ${pctRounded[i]}%`))))));
      right.appendChild(rows("Memory", [
        ["On disk", m.diskBytes, fmtMB(m.diskBytes), "a"],
        ["Training", m.trainStateBytes, fmtMB(m.trainStateBytes), "b"]]));
      right.appendChild(h("div",{class:"sb-group"}, h("div",{class:"sb-title"}, "Work vs our default"),
        h("div",{class:"inline-stats", style:"margin:0;"},
          h("span",{}, "Per token ", h("strong",{}, (m.fwdFlopsPerToken/base.fwdFlopsPerToken).toFixed(2)+"×")),
          h("span",{}, "Per pass ", h("strong",{}, (m.fwdFlopsPerPass/base.fwdFlopsPerPass).toFixed(2)+"×")))));

      right.appendChild(h("p",{"data-prose":"", style:"font-size:.78rem;color:var(--text-faint);margin:2px 0 0;"},
        "Counted with a tied output head and the vocabulary above. On disk: bf16, 2 bytes per parameter. Training state: fp32 weights, gradients and AdamW's two running averages, 16 bytes per parameter. Activations come on top and grow with batch size and context."));
    }
    refreshRight();
  }
  render();
  return {
    getState: ()=> ({...state, preset: presetName}),
    setState: s=>{
      if(!s) return;
      ["blocks","width","heads","context","vocab"].forEach(k=>{ if(Number.isFinite(s[k]) && s[k] > 0) state[k] = s[k]; });
      if(s.preset in PRESETS) presetName = s.preset;
      render();
    },
  };
}

/* ============================================================
   9) CLEANING DIFF (training-data)
   ============================================================ */
function mountCleaningDiff(container){
  // The three passes the chapter names: normalize (encodings, whitespace, quotes), filter junk
  // (HTML, navigation, cookie banners), deduplicate. Each raw line shows which pass removed it.
  const RAW = [
    '<div class="ad">Subscribe now!!!</div>',
    'The   quick brown fox jumps over the lazy dog.',
    'The quick brown fox jumps over the lazy dog.',
    'â€™Tis a fine day,â€™ she said.',
    'Click here to accept cookies.',
    'The quick brown fox jumps over the lazy dog.',
    '<nav>Home | About | Contact</nav>',
    'Click here to accept cookies.',
    'Real sentence worth learning from goes here.',
  ];
  const PASSES = [["normalize","Normalize text"],["junk","Filter junk"],["dedupe","Deduplicate"]];
  const state = {normalize:true, junk:true, dedupe:true};
  const BANNER = /accept cookies|subscribe now/i;

  function run(){
    const seen = new Set();
    return RAW.map(line=>{
      let t = line;
      if(state.normalize) t = t.replace(/â€™/g, "'").replace(/\s+/g, " ").trim();
      if(state.junk && (/^<[^>]+>.*<\/[^>]+>$/.test(t.trim()) || BANNER.test(t))) return {line, removedBy:"junk"};
      if(state.dedupe){ if(seen.has(t)) return {line, removedBy:"dedupe"}; seen.add(t); }
      return {line, out:t, changed: t!==line};
    });
  }
  // Built once: the checkboxes stay put (focus with them), the raw lines only change their marks, and the
  // cleaned column keeps a node per surviving line.
  container.innerHTML="";
  container.appendChild(pgHead("Cleaning diff"));
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  // (its one-line note became the card's Try / Notice)
  const toggles = h("div",{class:"chips clean-passes", role:"group", "aria-label":"Cleaning passes"});
  const boxes = PASSES.map(([key,label])=>{
    const box = h("input",{type:"checkbox", "data-pass":key, onchange:e=>{ state[key]=e.target.checked; update(); }});
    const chip = h("label",{class:"chip clean-pass"}, box, label);
    toggles.appendChild(chip);
    return {key, box, chip};
  });
  body.appendChild(toggles);
  const rawCol = h("div",{class:"clean-lines"});
  const rawLines = RAW.map(line=>{ const tag = h("span",{class:"clean-tag"}); const el = h("div",{class:"clean-line"}, h("span",{class:"clean-text"}, line), tag); rawCol.appendChild(el); return {el, tag}; });
  const cleanCol = h("div",{class:"clean-lines"});
  const cleanRows = DIY.kit.list(cleanCol, {key: r=> r.i, make: ()=> h("div",{class:"clean-line"}, h("span",{class:"clean-text"})),
    update: (el, r)=>{ el.firstChild.textContent = r.out; }});
  body.appendChild(h("div",{class:"pg-cols", style:"display:grid;grid-template-columns:var(--cols, 1fr 1fr);gap:14px;margin-top:14px;"},
    h("div",{}, h("div",{class:"hint-text"},"Raw"), rawCol), h("div",{}, h("div",{class:"hint-text"},"Cleaned"), cleanCol)));
  const keptN = h("strong",{});
  body.appendChild(h("div",{class:"inline-stats"},
    h("span",{}, h("strong",{}, String(RAW.length)), " raw lines"),
    h("span",{}, keptN, " after cleaning")));
  const say = liveLine(body);
  function update(){
    boxes.forEach(({key, box, chip})=>{ box.checked = state[key]; chip.classList.toggle("active", state[key]); });
    const result = run();
    result.forEach((r, i)=>{
      const {el, tag} = rawLines[i];
      el.classList.toggle("gone", !!r.removedBy); el.classList.toggle("edited", !!r.changed);
      tag.textContent = r.removedBy ? (r.removedBy==="junk" ? "junk" : "duplicate") : r.changed ? "normalized" : "";
      tag.classList.toggle("fix", !r.removedBy && !!r.changed);
      tag.hidden = !tag.textContent;
    });
    const kept = result.map((r, i)=> ({...r, i})).filter(r=> !r.removedBy);
    cleanRows.set(kept);
    keptN.textContent = String(kept.length);
    const on = PASSES.filter(([k])=> state[k]).map(([, l])=> l.toLowerCase());
    say(`${kept.length} of ${RAW.length} lines kept${on.length ? `, with ${on.join(", ")} on` : ", with every pass off"}.`);
  }
  update();
  return {
    getState: ()=> ({...state}),
    setState: s=>{ if(!s) return; PASSES.forEach(([k])=>{ if(typeof s[k] === "boolean") state[k] = s[k]; }); update(); },
  };
}

/* ============================================================
   10) TRAIN/VAL SPLIT PREVIEW (training-data)
   ============================================================ */
function mountSplitPreview(container){
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  // (its one-line note became the card's Try / Notice)
  const state = {pct:10};
  const bar = h("div",{style:"height:34px;border-radius:8px;overflow:hidden;display:flex;border:1px solid var(--border);margin:12px 0;"});
  const trainSeg = h("div",{class:"split-seg mix-b"},"train");
  const valSeg = h("div",{class:"split-seg mix-a"},"validation");
  bar.appendChild(trainSeg); bar.appendChild(valSeg);
  body.appendChild(bar);
  // when the validation slice is too thin for its name, the name sits under the bar instead
  const outside = h("div",{class:"split-outside"});
  body.appendChild(outside);
  const label = h("label",{}, "Validation %", h("span",{}, state.pct+"%"));
  const slider = h("input",{type:"range",min:2,max:40,step:1,value:state.pct, "aria-label":"Validation %", oninput:e=>{state.pct=parseInt(e.target.value); update();}});
  body.appendChild(h("div",{class:"ctrl"}, label, slider));
  const say = liveLine(body);
  function update(){
    say(`${100-state.pct}% of the documents train the model; ${state.pct}% are held back for validation.`);
    trainSeg.style.width=(100-state.pct)+"%";
    valSeg.style.width=state.pct+"%";
    // name each side on the bar; the narrow side shortens its name, then just shows its share
    trainSeg.textContent = `train ${100-state.pct}%`;
    // try the longest name that fits the segment's real width (a phone has much less room)
    for(const t of [`validation ${state.pct}%`, `val ${state.pct}%`, ""]){
      valSeg.textContent = t;
      if(!valSeg.clientWidth || valSeg.scrollWidth <= valSeg.clientWidth) break;
    }
    valSeg.title = `validation: ${state.pct}%`;
    outside.textContent = valSeg.textContent.startsWith("val") ? "" : `validation ${state.pct}%`;
    label.lastChild.textContent = state.pct+"%";
  }
  update();
  body.appendChild(h("p",{class:"hint-text"},"Weight updates use only the training side. Validation loss checks whether the learned patterns carry over to text the model never trained on."));
  return {
    getState: ()=> ({pct: state.pct}),
    setState: s=>{ if(s && Number.isInteger(s.pct) && s.pct >= 2 && s.pct <= 40){ state.pct = s.pct; slider.value = s.pct; update(); } },
  };
}

/* ============================================================
   11) LOSS METER (loss)
   ============================================================ */
function mountLossMeter(container){
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(h("div",{class:"pg-note"},'The model is predicting the word after "the little cat". The true next word is "found". Drag to set how much probability the model puts on the truth.'));
  const state = {p:0.5};
  // linear like the chart's x axis, in steps of 0.1%, so the thumb and the dot move together and the cliff near zero is reachable
  const toP = pos => pos/1000;
  const toPos = p => Math.round(p*1000);
  // left: the distribution the model gives (round3 visualization C4, OG 19): "found" follows the slider, the other four
  // share what is left in a fixed 4:3:2:1 ratio. Right: the cost curve. Compact: stacked.
  const OTHERS = [["ran", .4], ["saw", .3], ["slept", .2], ["banana", .1]];
  const distRows = [["found", null], ...OTHERS].map(([w])=>{
    const fill = h("span",{class:"lm-bar-fill"}), val = h("span",{class:"lm-bar-v"});
    const row = h("div",{class:"lm-bar" + (w === "found" ? " truth" : "")}, h("span",{class:"lm-bar-k"}, w), h("span",{class:"lm-bar-track"}, fill), val);
    return {row, fill, val, w};
  });
  const chartHost = h("div",{class:"lm-chart"});
  body.appendChild(h("div",{class:"lm-row"},
    h("div",{class:"lm-dist"}, h("div",{class:"lm-dist-title"}, "Probability distribution"), ...distRows.map(r=> r.row)),
    chartHost));
  const fmtP = p => p < 0.1 ? (p*100).toFixed(1)+"%" : fmtPct(p);
  const label = h("label",{}, "Probability assigned to \u201cfound\u201d", h("span",{}, fmtP(state.p)));
  const slider = h("input",{type:"range",min:1,max:990,step:1,value:toPos(state.p), "aria-label":"Probability assigned to \u201cfound\u201d", "aria-valuetext": fmtP(state.p),
    oninput:e=>{ state.p = toP(+e.target.value); label.lastChild.textContent = fmtP(state.p); e.target.setAttribute("aria-valuetext", fmtP(state.p)); draw(); guess.reveal(); }});
  body.appendChild(h("div",{class:"ctrl"}, label, slider));
  const guess = guessRow({id: "loss-cost", q: "Which changes the loss more: 90% → 95% on the true word, or 2% → 0.5%?", options: ["90% → 95%", "2% → 0.5%"],
    answer: 1, why: "it adds 1.39 to the loss, while 90% → 95% takes off only 0.05. Loss punishes confident wrong answers hardest."});
  body.prepend(guess.el);
  const lossOut = h("div",{class:"inline-stats", role:"status"});
  body.appendChild(lossOut);
  const formula = h("div",{class:"lm-formula"});
  body.appendChild(formula);
  // the same size nudge costs almost nothing when you are right, and a lot when you were confidently wrong
  const pc = v => `${+(v*100).toFixed(1)}%`; // 90%, 2%, 0.5%
  const nudge = (a,b)=>{ const la=-Math.log(a), lb=-Math.log(b), d=lb-la;
    return h("div",{class:"lm-nudge"}, h("span",{class:"lm-nudge-k"}, `${pc(a)} → ${pc(b)}`),
      h("span",{}, `loss ${la.toFixed(2)} → ${lb.toFixed(2)}`), h("strong",{class: d>0 ? "lm-worse" : "lm-better"}, `${d>0?"+":"−"}${Math.abs(d).toFixed(2)}`)); };
  const compare = h("div",{class:"lm-compare"}, h("div",{class:"lm-compare-title"}, "Compare two nudges"),
    nudge(0.90, 0.95), nudge(0.02, 0.005));
  body.appendChild(compare);
  // the two costs are the guess's answer: they show once the guess is in (review 2026-12 LRN-02)
  const veil = ()=> compare.classList.toggle("veiled", !guess.closed());
  veil(); guess.el.addEventListener("guesschange", veil);
  // the chart kit draws at the card's real width (chartkit.js)
  const YMAX = 5;
  const chart = DIY.chart.create(chartHost, {aspect: 0.36, aspectCompact: 0.62, minHeight: 200,
    margin: {t: 16, r: 20, b: 46, l: 56}, marginCompact: {t: 14, r: 14, b: 46, l: 50},
    label: "Loss as a function of the probability on the true word: minus the natural log of p. Near 1 it is almost flat; near 0 it shoots up",
    describe: ()=> `At p = ${state.p < 0.1 ? state.p.toFixed(3) : state.p.toFixed(2)} the loss is ${(-Math.log(state.p)).toFixed(2)}.`,
    draw(k){
      const sx = k.linear([0, 1], [k.plot.x, k.plot.x + k.plot.w]);
      const sy = k.linear([0, YMAX], [k.plot.y + k.plot.h, k.plot.y]);
      k.axis({side: "left", scale: sy, ticks: [0, 1, 2, 3, 4, 5], grid: true, title: "loss = −ln p"});
      k.axis({side: "bottom", scale: sx, ticks: [0, 0.25, 0.5, 0.75, 1], format: v=> String(v), title: "probability on the true word"});
      const pts = [];
      for(let i=0;i<=400;i++){ const p = 0.001*Math.pow(1000, i/400); pts.push([sx(p), sy(Math.min(-Math.log(p), YMAX + 1))]); }
      k.clip(); k.line(pts, {color: k.color("data-model"), width: 2.5}); k.unclip();
      const L = -Math.log(state.p), px = sx(state.p), py = sy(Math.min(L, YMAX)), base = k.plot.y + k.plot.h;
      // dashed drop lines from the point to both axes, each labeled with its value
      k.ctx.strokeStyle = k.color("text-faint"); k.ctx.lineWidth = 1; k.ctx.setLineDash([3, 3]);
      k.ctx.beginPath(); k.ctx.moveTo(px, py); k.ctx.lineTo(px, base); k.ctx.moveTo(px, py); k.ctx.lineTo(k.plot.x, py); k.ctx.stroke(); k.ctx.setLineDash([]);
      k.dots([[px, py]], {r: 6, color: k.color("data-model"), stroke: k.color("surface"), block: true});
      // the curve leaves the top at p = e^-5 (0.7%): an arrow says where it goes
      const lp = state.p.toFixed(3);
      k.label(`p = ${lp}`, px + 8, base - 12, {align: "left", color: k.color("text-dim"), tries: [[-16, 0], [-90, 0]]});
      k.label(L > YMAX ? `loss ${L.toFixed(2)} (off the top)` : `loss ${L.toFixed(2)}`, k.plot.x + 6, py - 12, {align: "left", color: k.color("text-dim"),
        tries: [[0, 24], [px - k.plot.x + 4, -6], [px - k.plot.x + 4, 18]]});
      // where the curve leaves the top, and the cost of a blind guess (far above this chart); a phone puts them on two lines
      k.label("↑ 6.9 at 0.1%", sx(Math.exp(-YMAX)) + 6, k.plot.y + 9, {align: "left", weight: 400, color: k.color("text-dim"), tries: [[0, 18]]});
      k.label(k.compact ? "random guess: 9.21 ↑" : "random guess over 10,000 tokens: 9.21 ↑", k.plot.x + k.plot.w - 2, k.plot.y + 9,
        {align: "right", weight: 400, color: k.color("text-faint"), tries: [[0, 18], [0, 36]]});
    }});
  function draw(){
    chart.draw();
    const loss = -Math.log(state.p);
    lossOut.innerHTML = "";
    lossOut.appendChild(h("span",{}, "Cross-entropy loss ", h("strong",{}, loss.toFixed(3)), " nats"));
    formula.textContent = `loss = −ln(${state.p.toFixed(3)}) = ${loss.toFixed(2)}`;
    const shares = [state.p, ...OTHERS.map(([, r])=> (1 - state.p)*r)];
    distRows.forEach((r, i)=>{ r.fill.style.width = (shares[i]*100).toFixed(2) + "%"; r.val.textContent = (shares[i]*100).toFixed(1) + "%"; });
  }
  draw();
  return {
    getState: ()=> ({p: state.p}),
    setState: s=>{ if(s && s.p >= 0.001 && s.p <= 0.99){ state.p = s.p; slider.value = toPos(s.p); label.lastChild.textContent = fmtP(state.p); slider.setAttribute("aria-valuetext", fmtP(state.p)); draw(); } },
  };
}

/* ============================================================
   12) HAND-TUNING (rolling-downhill)
   ============================================================ */
function mountHandTuning(container){
  // counted from Chapter 1's default training text: "the little" is followed by cat 3, dog 3, bird 1 times
  const words = ["cat","dog","bird","ball","sky"];
  const counts = [3,3,1,0,0];
  const total = counts.reduce((a,b)=>a+b,0);
  const target = counts.map(c=>c/total);
  const bestLoss = -target.filter(p=>p>0).reduce((s,p)=>s+p*Math.log(p),0); // 1.004: the entropy, the lowest loss possible
  let weights = [0,0,0,0,0];
  container.innerHTML = "";
  container.appendChild(pgHead("Train a model by hand"));
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(h("div",{class:"pg-note"},'Each slider is one weight: a raw score for one word after "the little ___". The bar shows the probability the model gives that word; the dark tick is how often the word really follows in Chapter 1\'s training text. Get the loss within 0.02 of the best possible value.'));
  body.appendChild(h("div",{class:"ht-clue"}, h("span",{class:"ht-clue-k"},"Corpus clue"),
    "cat ×3 · dog ×3 · bird ×1 · ball and sky never follow \u201cthe little\u201d"));

  // one row per word: its weight, its slider, and what that does to its probability
  const table = h("div",{class:"ht-rows"});
  table.appendChild(h("div",{class:"ht-row ht-headrow"}, h("span",{},"word"), h("span",{},"weight"), h("span",{},"probability vs target"), h("span",{class:"ht-mt"},"model · target")));
  const rows = words.map((w,i)=>{
    const val = h("span",{class:"ht-weight"}, weights[i].toFixed(2));
    const slider = h("input",{type:"range", min:-3, max:3, step:0.05, value:weights[i], "aria-label":`weight for ${w}`,
      oninput:e=>{ weights[i]=parseFloat(e.target.value); val.textContent = weights[i].toFixed(2); update(); }});
    const fill = h("div",{class:"bar-fill"});
    const tick = h("div",{class:"ht-tick", style:`left:${target[i]*100}%`, title:`target ${fmtPct(target[i])}`});
    const pct = h("span",{class:"bar-pct"});
    table.appendChild(h("div",{class:"ht-row"},
      h("span",{class:"ht-word"}, w),
      h("div",{class:"ht-slider"}, slider, val),
      h("div",{class:"bar-track ht-track"}, fill, tick),
      pct));
    return {slider, val, fill, pct};
  });
  body.appendChild(table);
  const status = h("div",{class:"inline-stats"});
  body.appendChild(status);
  body.appendChild(h("div",{class:"btnrow"}, h("button",{class:"btn secondary", onclick:()=>{
    weights = [0,0,0,0,0];
    rows.forEach(r=>{ r.slider.value = 0; r.val.textContent = "0.00"; });
    update();
  }}, "Reset")));

  function update(){
    const probs = softmax(weights,1);
    rows.forEach((r,i)=>{
      r.fill.style.width = `${Math.max(probs[i]*100,0.5)}%`;
      r.pct.textContent = `${fmtPct(probs[i])} · ${fmtPct(target[i])}`;
      r.pct.title = `model ${fmtPct(probs[i])}, target ${fmtPct(target[i])}`;
    });
    const loss = -words.reduce((s,_,i)=> s + (target[i] ? target[i]*Math.log(Math.max(probs[i],1e-12)) : 0), 0);
    const done = Math.abs(loss-bestLoss) <= 0.02;
    status.innerHTML = "";
    status.appendChild(h("span",{}, "Loss ", h("strong",{}, loss.toFixed(3))));
    status.appendChild(h("span",{}, "Best possible ", h("strong",{}, bestLoss.toFixed(3))));
    status.appendChild(h("span",{}, "Gap ", h("strong",{}, (loss-bestLoss).toFixed(3))));
    if(done) status.appendChild(h("div",{class:"verdict good"}, "Within 0.02 of the best possible loss. Nicely tuned."));
    say(`Loss ${loss.toFixed(3)}, ${(loss-bestLoss).toFixed(3)} above the best possible.${done ? " Nicely tuned." : ""}`);
    if(weights.some(w=> w !== 0)) goalReport(container, {done, note: `Gap ${(loss-bestLoss).toFixed(3)} · keep nudging`});
  }
  const say = liveLine(body);
  update();
  return {
    getState: ()=> ({weights: weights.slice()}),
    setState: s=>{
      if(!s || !Array.isArray(s.weights) || s.weights.length !== words.length || !s.weights.every(Number.isFinite)) return;
      weights = s.weights.map(w=> Math.max(-3, Math.min(3, w)));
      rows.forEach((r,i)=>{ r.slider.value = weights[i]; r.val.textContent = weights[i].toFixed(2); });
      update();
    },
  };
}

/* ============================================================
   13) GRADIENT DESCENT: line fitting (rolling-downhill)
   ============================================================ */
function mountGradientDescent(container){
  let redrawGD = ()=>{};
  const rnd = seededRandom(7);
  const pts = Array.from({length:16},()=>{ const x=(rnd()*6-3); const y=1.3*x+0.6+(rnd()-0.5)*1.4; return [x,y]; });
  let m=0, b=0, lr=0.05;
  function loss(m,b){ return pts.reduce((s,[x,y])=> s+(m*x+b-y)**2,0)/pts.length; }
  function grad(m,b){
    let gm=0,gb=0;
    pts.forEach(([x,y])=>{ const err=m*x+b-y; gm+=2*err*x; gb+=2*err; });
    return [gm/pts.length, gb/pts.length];
  }
  function render(){
    container.innerHTML="";
    container.appendChild(pgHead("Find the valley"));
    const body = h("div",{class:"pg-body"});
    container.appendChild(body);
    const guess = guessRow({id: "valley-lr", q: "Push the learning rate to the top. Will it reach the valley faster, or blow up?", options: ["Faster", "Blow up"],
      answer: 1, why: "every step overshoots the valley and lands higher up the other side, so the loss runs away."});
    body.appendChild(guess.el);
    body.appendChild(h("div",{class:"pg-note"},"Two knobs, slope and intercept, fitting a line to a cloud of points. Drag the sliders yourself, or let gradient descent take over."));
    const controls = h("div",{class:"controls"});
    // moving a knob by hand starts a fresh descent from wherever you left it
    const handMoved = ()=>{ if(run.status !== "training"){ status = ""; lastMove = Infinity; trail = [[m, b]]; run.setPosition(0, "ready"); }
      const L = loss(m, b); goalReport(container, {done: !stepped && L < 0.2, note: stepped ? "Press Reset, then use only the sliders" : `Loss ${L.toFixed(3)}`}); };
    const mLab = h("label",{},"slope (m)", h("span",{},m.toFixed(2)));
    const mSlider = h("input",{type:"range",min:-3,max:3,step:0.02,value:m, "aria-label":"Slope (m)", oninput:e=>{m=parseFloat(e.target.value); mLab.lastChild.textContent=m.toFixed(2); handMoved(); draw();}});
    const bLab = h("label",{},"intercept (b)", h("span",{},b.toFixed(2)));
    const bSlider = h("input",{type:"range",min:-3,max:3,step:0.02,value:b, "aria-label":"Intercept (b)", oninput:e=>{b=parseFloat(e.target.value); bLab.lastChild.textContent=b.toFixed(2); handMoved(); draw();}});
    const lrLab = h("label",{},"learning rate", h("span",{},lr.toFixed(3)));
    const lrSlider = h("input",{type:"range",min:0.001,max:0.5,step:0.001,value:lr, "aria-label":"Learning rate", oninput:e=>{lr=parseFloat(e.target.value); lrLab.lastChild.textContent=lr.toFixed(3); handMoved(); draw();}});
    controls.appendChild(h("div",{class:"ctrl"}, mLab, mSlider));
    controls.appendChild(h("div",{class:"ctrl"}, bLab, bSlider));
    controls.appendChild(h("div",{class:"ctrl"}, lrLab, lrSlider));
    body.appendChild(controls);
    const syncKnobs = ()=>{
      mSlider.value=m; bSlider.value=b; lrSlider.value=lr;
      mLab.lastChild.textContent=m.toFixed(2); bLab.lastChild.textContent=b.toFixed(2); lrLab.lastChild.textContent=lr.toFixed(3);
    };
    // The data is noisy, so the best loss isn't zero: the run stops when steps stop moving the knobs
    // (the valley floor), or when a too-big learning rate makes the loss explode.
    let status = "", lastMove = Infinity, stepped = false;   // stepped: a Run or a step since the last Reset (the goal wants hands only)
    run = DIY.run.create({
      total: 2000, durationMs: 2000*45, ease: "linear", alive: ()=> alive(container),
      step(){ const m0 = m, b0 = b; stepOnce(); stepped = true; lastMove = Math.hypot(m-m0, b-b0); trail.push([m, b]); },
      isDone(){
        const L = loss(m,b);
        if(!isFinite(L) || L > 1e6){ status = "Blew up: the learning rate is so big that every step overshoots the valley and lands higher up. Lower it and press Reset."; guess.reveal(); return true; }
        if(lastMove < 5e-4){ status = "Reached the valley floor: another step barely moves the knobs."; return true; }
        return false;
      },
      draw(){ draw(); },
      reset(){ m=0; b=0; lr=0.05; status=""; lastMove=Infinity; trail = [[m, b]]; stepped = false; syncKnobs(); },
    });
    const lossText = ()=>{ const L = loss(m,b); return isFinite(L) && L < 1e6 ? L.toFixed(3) : "off the chart"; };
    const rc = DIY.run.controls(run, {verb: "Run",
      batches: [{label:"+1 step", n:1}, {label:"+10", n:10, aria:"Take 10 steps"}],
      metrics: [{label:"Loss", value: lossText}],
      describe: (s, n)=> `${s[0].toUpperCase()}${s.slice(1)} after ${n} step${n===1?"":"s"}. Loss ${lossText()}.`});
    body.appendChild(rc.el);
    // Randomize sits with the run's own buttons: it picks a new starting point for the next run
    rc.el.querySelector(".rc-buttons").appendChild(h("button",{class:"btn secondary gd-random", type:"button", onclick:()=>{
      m=(Math.random()*4-2); b=(Math.random()*4-2); syncKnobs(); handMoved(); draw(); }}, "Randomize"));
    const canvasWrap = h("div",{class:"pg-cols gd-panes"});
    const fitHost = h("div"), mapHost = h("div");
    canvasWrap.appendChild(h("figure",{class:"chart-panel"}, h("figcaption",{},"The line and the data"), fitHost));
    canvasWrap.appendChild(h("figure",{class:"chart-panel"}, h("figcaption",{},"The loss landscape: rings of equal loss around the valley floor"), mapHost));
    body.appendChild(canvasWrap);
    const lossStat = h("div",{class:"inline-stats"});
    body.appendChild(lossStat);

    function stepOnce(){
      const [gm,gb]=grad(m,b);
      m -= lr*gm; b -= lr*gb;
      mSlider.value=m; bSlider.value=b;
      mLab.lastChild.textContent=m.toFixed(2); bLab.lastChild.textContent=b.toFixed(2);
    }
    // best fit by least squares, to mark the valley floor
    const n = pts.length, mx = pts.reduce((s,[x])=>s+x,0)/n, my = pts.reduce((s,[,y])=>s+y,0)/n;
    const bestM = pts.reduce((s,[x,y])=>s+(x-mx)*(y-my),0) / pts.reduce((s,[x])=>s+(x-mx)**2,0), bestB = my - bestM*mx;
    // left: the data and your line, on axes scaled to the data (with room), so no point is ever clipped
    const xs = pts.map(p=>p[0]), ys = pts.map(p=>p[1]);
    const X0 = Math.min(...xs)-0.6, X1 = Math.max(...xs)+0.6, Y0 = Math.min(...ys)-0.8, Y1 = Math.max(...ys)+0.8;
    const fitChart = DIY.chart.create(fitHost, {aspect: 0.8, aspectCompact: 0.75, minHeight: 220,
      margin: {t: 12, r: 12, b: 30, l: 36}, marginCompact: {t: 12, r: 10, b: 30, l: 32},
      label: "The data points and your line",
      describe: ()=> `Your line: slope ${m.toFixed(2)}, intercept ${b.toFixed(2)}.`,
      draw(k){
        const sx = k.linear([X0, X1], [k.plot.x, k.plot.x + k.plot.w]), sy = k.linear([Y0, Y1], [k.plot.y + k.plot.h, k.plot.y]);
        k.axis({side: "left", scale: sy, ticks: 4, grid: true});
        k.axis({side: "bottom", scale: sx, ticks: 4});
        k.dots(pts.map(([x,y])=> [sx(x), sy(y)]), {color: k.color("text-faint"), block: true});
        k.clip(); k.line([[sx(X0), sy(m*X0+b)], [sx(X1), sy(m*X1+b)]], {color: k.color("data-model"), width: 2.5}); k.unclip();
        const xe = X1 - (X1-X0)*0.06, ye = sy(m*xe+b);
        // the label sits on the side the line leaves free: above a rising line, below a falling one
        if(ye > k.plot.y + 10 && ye < k.plot.y + k.plot.h - 10) k.label("your line", sx(xe), ye + (m >= 0 ? -16 : 16), {align: "right", color: k.color("data-model")});
      }});
    // right: the landscape over (slope, intercept), 3 either side of the valley floor (round3 visualization C3).
    // The loss is exactly quadratic: L = Lmin + d·A·d with A = [[mean x², mean x], [mean x, 1]] and d the offset from the
    // floor, so each contour is an exact ellipse along A's eigenvectors.
    const Lmin = loss(bestM, bestB), Sxx = pts.reduce((s,[x])=> s + x*x, 0)/n;
    const A = [[Sxx, mx], [mx, 1]], tr = A[0][0] + A[1][1], det = A[0][0]*A[1][1] - A[0][1]**2, disc = Math.sqrt(tr*tr/4 - det);
    const eig = [tr/2 + disc, tr/2 - disc].map(l=>{ const v = Math.abs(A[0][1]) > 1e-12 ? [l - A[1][1], A[0][1]] : (l === A[0][0] ? [1, 0] : [0, 1]); const nv = Math.hypot(...v); return [l, [v[0]/nv, v[1]/nv]]; });
    const LEVELS = [0.2, 0.5, 1, 2, 4, 8];
    const M0 = bestM - 3, M1 = bestM + 3, B0 = bestB - 3, B1 = bestB + 3;
    const mapChart = DIY.chart.create(mapHost, {aspect: 0.8, aspectCompact: 0.75, minHeight: 220,
      margin: {t: 12, r: 12, b: 46, l: 48}, marginCompact: {t: 12, r: 10, b: 46, l: 46},
      label: "The loss landscape over slope and intercept",
      describe: ()=> `You are at slope ${m.toFixed(2)}, intercept ${b.toFixed(2)}, loss ${lossText()}, after ${trail.length - 1} steps. The valley floor is at slope ${bestM.toFixed(2)}, intercept ${bestB.toFixed(2)}.`,
      draw(k){
        const P = k.plot, sx = k.linear([M0, M1], [P.x, P.x + P.w]), sy = k.linear([B0, B1], [P.y + P.h, P.y]);
        const ctx = k.ctx, model = k.color("data-model");
        k.axis({side: "left", scale: sy, ticks: k.compact ? [Math.ceil(B0), Math.ceil(B0)+2, Math.ceil(B0)+4] : sy.ticks(6), grid: true});
        k.axis({side: "bottom", scale: sx, ticks: k.compact ? [Math.ceil(M0), Math.ceil(M0)+2, Math.ceil(M0)+4] : sx.ticks(6), grid: true});
        k.clip();
        LEVELS.forEach((L, li)=>{
          if(L <= Lmin) return;
          const r = eig.map(([l])=> Math.sqrt((L - Lmin)/l));
          ctx.strokeStyle = k.alpha(model, 0.70 - li*(0.55/(LEVELS.length-1))); ctx.lineWidth = 1.25;
          ctx.beginPath();
          for(let i=0;i<=72;i++){
            const t = i/72*Math.PI*2, c = Math.cos(t)*r[0], s2 = Math.sin(t)*r[1];
            const dm = c*eig[0][1][0] + s2*eig[1][1][0], db = c*eig[0][1][1] + s2*eig[1][1][1];
            const X = sx(bestM + dm), Y = sy(bestB + db);
            i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
          }
          ctx.stroke();
        });
        // the path: a 1.5px line and a 3px dot per step, fading from old (0.3) to new (1). It ends where it first
        // leaves the plot (a learning rate too big for the valley); an arrow marks where it went out.
        const inPlot = ([x, y])=> x >= P.x && x <= P.x + P.w && y >= P.y && y <= P.y + P.h;
        const all = trail.map(([mm, bb])=> [sx(mm), sy(bb)]);
        // a path that overshoots and comes back is drawn whole (clipped); one that ends outside stops at its last exit
        const ok = q=> isFinite(q[0]) && isFinite(q[1]) && Math.abs(q[0]) < 1e5 && Math.abs(q[1]) < 1e5;
        let lastIn = -1; all.forEach((q, i)=>{ if(ok(q) && inPlot(q)) lastIn = i; });
        const cut = lastIn === all.length - 1 ? -1 : lastIn + 1;
        const tp = cut < 0 ? all : all.slice(0, cut), N = tp.length;
        for(let i=1;i<N;i++){
          ctx.strokeStyle = k.alpha(model, 0.3 + 0.7*i/(N-1)); ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(...tp[i-1]); ctx.lineTo(...tp[i]); ctx.stroke();
        }
        // a long run draws every step's line but at most ~150 dots, always including the newest
        const every = Math.max(1, Math.ceil(N/150));
        for(let i=0;i<N-1;i++){ if((N-1-i) % every || !inPlot(tp[i])) continue;
          ctx.fillStyle = k.alpha(model, 0.3 + 0.7*i/Math.max(1, N-1)); ctx.beginPath(); ctx.arc(tp[i][0], tp[i][1], 1.5, 0, Math.PI*2); ctx.fill(); }
        k.unclip();
        const vx = sx(bestM), vy = sy(bestB), px = sx(m), py = sy(b);
        ctx.strokeStyle = k.color("text-dim"); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(vx, vy, 7, 0, Math.PI*2); ctx.stroke();
        k.block({x: vx - 9, y: vy - 9, w: 18, h: 18});
        const side = x=> x > P.x + P.w - 130 ? ["right", -12] : ["left", 12];
        const near = Math.hypot(px-vx, py-vy) < 22;
        if(cut >= 0){
          // where the segment from the last step inside to the first step outside crosses the plot's edge
          const [x0, y0] = N ? tp[N-1] : [vx, vy];
          let [x1, y1] = all[cut];
          if(!isFinite(x1) || !isFinite(y1)){ x1 = x0 + 1; y1 = y0 - 1; }
          const dx = x1 - x0, dy = y1 - y0;
          const ts = [dx > 0 ? (P.x + P.w - x0)/dx : dx < 0 ? (P.x - x0)/dx : Infinity, dy > 0 ? (P.y + P.h - y0)/dy : dy < 0 ? (P.y - y0)/dy : Infinity];
          const t = Math.max(0, Math.min(1, ...ts)), ex = x0 + dx*t, ey = y0 + dy*t, ang = Math.atan2(dy, dx);
          ctx.strokeStyle = k.color("data-worse"); ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
          ctx.save(); ctx.translate(ex - Math.cos(ang)*6, ey - Math.sin(ang)*6); ctx.rotate(ang); ctx.fillStyle = k.color("data-worse");
          ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-5, -5); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.restore();
          const blew = !(isFinite(loss(m, b)) && loss(m, b) < 1e6) || status.startsWith("Blew");
          const lx = Math.max(P.x + 8, Math.min(P.x + P.w - 8, ex)), ly = Math.max(P.y + 10, Math.min(P.y + P.h - 10, ey));
          const [al, ddx] = side(lx); k.label(blew ? "blew up" : "you, off the map", lx + ddx, ly + (ly < P.y + 24 ? 14 : ly > P.y + P.h - 24 ? -14 : 0), {align: al, color: k.color("data-worse")});
        } else {
          k.dots([[px, py]], {r: 6, color: model, stroke: k.color("surface"), block: true});
          if(!near){ const [al, ddx] = side(px); k.label("you are here", px + ddx, py, {align: al}); }
        }
        { const [al, ddx] = side(vx); k.label(`lowest possible ${Lmin.toFixed(3)}`, vx + ddx, vy + (near ? 18 : 0), {align: al, color: k.color("text-dim")}); }
        k.text("slope (m) →", P.x + P.w, k.h - 3, {align: "right", baseline: "bottom", color: k.color("text-dim")});
        ctx.save(); ctx.translate(12, P.y + P.h/2); ctx.rotate(-Math.PI/2); k.text("intercept (b) →", 0, 0, {align: "center", color: k.color("text-dim")}); ctx.restore();
      }});
    redrawGD = ()=> draw();
    function draw(){
      fitChart.draw(); mapChart.draw();
      lossStat.innerHTML="";
      lossStat.appendChild(h("span",{}, "Loss is the mean squared error. Lowest possible ", h("strong",{}, loss(bestM,bestB).toFixed(3))));
      if(status) lossStat.appendChild(h("div",{class:"verdict "+(status.startsWith("Blew")?"warn":"note")}, status));
      rc.paint();
    }
    draw();
  }
  let run = null, trail = [[m, b]];
  onTheme(container, ()=> redrawGD());
  render();
  return {
    pause(reason){ if(run) run.pause(reason); },
    getState: ()=> ({m, b, lr}),
    setState: s=>{ if(s && [s.m, s.b, s.lr].every(Number.isFinite)){ m = s.m; b = s.b; lr = s.lr; trail = [[m, b]]; render(); } },
  };
}

/* ============================================================
   14) WATCH IT LEARN: tiny letter bigram model
   ============================================================ */
function mountWatchItLearn(container){
  let redrawWIL = ()=>{};
  // the bundled sample story plus one line so that all 26 letters occur (q meets u only five times)
  const CORPUS = "Once upon a time there was a little cat named Mim. Mim was small and soft and gray.\nEvery morning the little cat went out to play in the warm sun.\nOne day Mim found a red ball in the green grass. The ball was round and bright.\n\"What a nice ball,\" said Mim. \"I will play with the ball all day.\"\nMim kicked the ball and the ball rolled down the hill. The little cat ran after it.\nAt the bottom of the hill Mim met a small dog named Bo. Bo was brown and happy.\n\"Hello,\" said Bo. \"Can I play with you and the red ball?\"\n\"Yes,\" said Mim. \"We can play together in the sun.\" So they played all day long.\nThe little cat and the small dog rolled the ball back and forth in the grass.\nWhen the sun went down, Mim and Bo were tired. They sat under a big tree to rest.\n\"Today was a good day,\" said the little cat. \"I am glad we are friends.\"\n\"Me too,\" said the dog. And they went home together when the moon came up.\n\nThere was a girl named Lily who loved to look at the stars.\nEvery night Lily sat by the window and watched the sky turn dark and deep.\nThe stars were small and bright, like tiny lights far away in the night.\n\"I wish I could touch a star,\" said Lily to her mother one cold night.\nHer mother smiled and said, \"The stars are very far, but you can wish on them.\"\nSo every night Lily made a wish. She wished for happy days and kind friends.\nOne night a star seemed to wink at her. Lily laughed and clapped her hands.\n\"The star heard me,\" she said. And she went to bed with a big warm smile.\n\nA small bird named Pip wanted to learn to fly. Pip lived in a nest in a tall tree.\n\"Today is the day,\" said Pip. \"Today I will fly high into the blue sky.\"\nPip flapped his little wings, but he was afraid to jump from the nest.\nHis mother said, \"Do not be afraid. I will be near you. You can do it, Pip.\"\nSo Pip took a deep breath and jumped. He flapped and flapped his wings hard.\nFor a moment Pip fell, and then the wind held him up. Pip was flying!\n\"I can fly! I can fly!\" he sang. He flew over the trees and over the river.\nThe little bird was so happy. From that day on, Pip flew every single morning.\n\nIn a small house by the sea lived an old man and his cat.\nThe old man liked to fish, and the cat liked to watch the waves come and go.\nEvery day they walked down to the water together when the sky was pink.\nThe old man would throw his line into the sea and wait for a fish to bite.\nSometimes he caught a big fish, and sometimes he caught nothing at all.\nBut the old man was never sad. \"The sea gives what it gives,\" he would say.\nThe cat would purr and rub against his leg, and they would walk home slow.\nAt night the old man told the cat stories of the deep blue sea and far lands.\n\nA boy named Sam had a small green plant on his windowsill.\nEvery day Sam gave the plant a little water and turned it toward the sun.\n\"Grow, little plant, grow,\" said Sam softly. \"I will take good care of you.\"\nAt first the plant was very small, with only two little green leaves.\nBut day after day, with water and sun and care, the plant grew taller.\nOne morning Sam saw a tiny bud on the plant. He was so happy he jumped.\n\"A flower is coming!\" said Sam. He waited and waited for many days.\nThen one day the bud opened into a bright yellow flower. Sam smiled all day.\n\"Good things take time,\" said his father. And Sam knew that this was true.\nThe queen quickly asked a quiet question about the quilt, the fox and the zebra.";
  const chars = Array.from(new Set(("abcdefghijklmnopqrstuvwxyz ").split(""))); // 27
  const n = chars.length;
  const idx = {}; chars.forEach((c,i)=>idx[c]=i);
  let logits = Array.from({length:n},()=>Array.from({length:n},()=>0));
  const pairs = [];
  const cleaned = CORPUS.toLowerCase().replace(/[^a-z]+/g," ").trim();
  for(let i=0;i<cleaned.length-1;i++){ if(idx[cleaned[i]]!=null && idx[cleaned[i+1]]!=null) pairs.push([cleaned[i],cleaned[i+1]]); }
  const MAX_STEPS = 2000;
  const RANDOM_GUESS_LOSS = Math.log(n); // ~3.30
  const FLOOR = (function(){ // true conditional entropy of the corpus's letter pairs
    const byCtx = {};
    pairs.forEach(([a,b])=>{ byCtx[a]=byCtx[a]||{}; byCtx[a][b]=(byCtx[a][b]||0)+1; });
    let h2=0;
    Object.values(byCtx).forEach(dist=>{
      const total = Object.values(dist).reduce((s,c)=>s+c,0);
      let ent=0;
      Object.values(dist).forEach(c=>{ const p=c/total; ent += -p*Math.log(p); });
      h2 += (total/pairs.length) * ent;
    });
    return h2;
  })();
  const SNAPSHOT_STEPS = [0,10,25,50,100,200,400,800,1200,1600,2000];
  // pair counts: C[a][b], row totals N[a], total pairs P (the whole data set, used every step)
  const C = Array.from({length:n},()=>Array(n).fill(0)), N = Array(n).fill(0);
  pairs.forEach(([a,b])=>{ C[idx[a]][idx[b]]++; N[idx[a]]++; });
  const P = pairs.length, LR = 5.0, RUN_MS = 12000;
  let step=0, lossHistory=[], snapshots=[];
  const RUNGS = [100, 500, 2000];
  let xMax = 100, xTarget = 100;

  function rowSoftmax(row){ return softmax(row,1); }
  function currentLoss(){
    let total=0;
    for(let a=0;a<n;a++){ if(!N[a]) continue; const probs=rowSoftmax(logits[a]);
      for(let b=0;b<n;b++) if(C[a][b]) total += -C[a][b]*Math.log(Math.max(probs[b],1e-12)); }
    return total/P;
  }
  // one full-batch gradient step, exact and cheap: z_a -= LR * (N[a]*softmax(z_a) - C[a]) / P
  function trainStep(){
    for(let a=0;a<n;a++){ if(!N[a]) continue; const probs=rowSoftmax(logits[a]); const row=logits[a];
      for(let b=0;b<n;b++) row[b] -= LR*(N[a]*probs[b]-C[a][b])/P; }
  }
  function sampleText(len){
    let out = "t";
    for(let i=0;i<len;i++){
      const probs = rowSoftmax(logits[idx[out[out.length-1]]]);
      let r = Math.random(), acc=0, choice=chars[chars.length-1];
      for(let k=0;k<n;k++){ acc+=probs[k]; if(r<=acc){choice=chars[k]; break;} }
      out += choice;
    }
    return out;
  }

  function render(){
    container.innerHTML="";
    container.appendChild(pgHead("Watch a tiny model learn"));
    const body = h("div",{class:"pg-body"});
    container.appendChild(body);
    body.appendChild(h("div",{class:"pg-note"},"729 weights (27×27), predicting the next letter from the current one, trained on a short story of about 3,000 letters. Press Train and watch the loss fall, the probabilities organize and the samples improve."));

    // one engine drives the run: 2,000 steps in about 12 s, the early steps slowest (runengine.js)
    run = DIY.run.create({
      total: MAX_STEPS, durationMs: RUN_MS, ease: "slow-start", snapshots: SNAPSHOT_STEPS,
      alive: ()=> alive(container),
      step(){ trainStep(); step++; const L = currentLoss(); lossHistory.push(L);
        if(step % 25 === 0) goalReport(container, {done: L - FLOOR <= 0.05, note: `${(L - FLOOR).toFixed(2)} above the floor`}); },
      draw(){ refresh(); },
      reset(){ logits = logits.map(r=>r.map(()=>0)); step = 0; lossHistory = []; snapshots = []; },
    });
    run.on("snapshot", s=>{ if(!snapshots.find(x=> x.step===s)) snapshots.push({step: s, text: sampleText(56)}); });
    const rc = DIY.run.controls(run, {
      batches: [{label:"+100", n:100, aria:"Train 100 more steps"}, {label:"+1,000", n:1000, aria:"Train 1,000 more steps"}],
      metrics: [{label:"Loss", value: ()=> lossHistory.length ? lossHistory[lossHistory.length-1].toFixed(2) : "not started"}],
      describe: (s, n)=> `${s[0].toUpperCase()}${s.slice(1)}. Step ${n.toLocaleString("en-US")} of 2,000` + (lossHistory.length ? `, loss ${lossHistory[lossHistory.length-1].toFixed(2)}.` : "."),
    });
    body.appendChild(rc.el);

    const grid3 = h("div",{class:"pg-cols wil-panes"});
    const lossHost = h("div"), heatHost = h("div");
    const restHint = ()=> ["Row = letter seen, column = the next letter. ", hoverWord(), " a cell to inspect it."];
    const readout = h("div",{class:"hint-text wil-readout", role:"status"}, restHint());
    grid3.appendChild(h("figure",{class:"chart-panel"}, h("figcaption",{},"Loss over the training run"), lossHost));
    // the readout sits above the grid, where a finger on the grid doesn't cover it (round3 S-20)
    // the key: the same ramp as the cells, p / 0.5 clamped; 4% is a uniform guess over 27 characters
    const keyBar = h("span",{class:"wil-key-bar"});
    const key = h("div",{class:"wil-key", "aria-hidden":"true"}, keyBar,
      h("div",{class:"wil-key-labels"}, h("span",{style:"left:0"}, "0"), h("span",{class:"from", style:`left:${(1/27)/0.5*100}%`}, "↑ 4% (uniform)"),
        h("span",{style:"left:40%"}, "20%"), h("span",{style:"left:100%"}, "50%+")));
    const paintKey = ()=>{ keyBar.style.background = `linear-gradient(to right, ${[0, .25, .5, .75, 1].map(t=> DIY.chart.ramp.sequential(t)).join(", ")})`; };
    paintKey();
    grid3.appendChild(h("figure",{class:"chart-panel"}, h("figcaption",{},"Next-letter probabilities (27 × 27)"), readout, heatHost, key));
    body.appendChild(grid3);

    body.appendChild(h("div",{class:"label", style:"margin-top:16px;"},"The model’s writing"));
    const sampleList = h("div",{class:"wil-samples"});
    body.appendChild(sampleList);

    const lastLoss = ()=> lossHistory.length ? lossHistory[lossHistory.length-1] : null;
    const lossChart = DIY.chart.create(lossHost, {aspect: 1, aspectCompact: 0.8, minHeight: 240,
      margin: {t: 14, r: 14, b: 32, l: 40}, marginCompact: {t: 14, r: 12, b: 32, l: 36},
      label: "Loss over the training run",
      describe: ()=> `Step ${step.toLocaleString("en-US")} of 2,000.` + (lastLoss() != null ? ` Loss ${lastLoss().toFixed(2)}; random guessing is ${RANDOM_GUESS_LOSS.toFixed(2)}, the floor is ${FLOOR.toFixed(2)}.` : " Not started."),
      draw(k){
        const sx = k.linear([0, xMax], [k.plot.x, k.plot.x + k.plot.w]), sy = k.linear([0, 3.5], [k.plot.y + k.plot.h, k.plot.y]);
        const rung = RUNGS.find(r=> r >= xMax - 1e-6) || MAX_STEPS;
        k.axis({side: "left", scale: sy, ticks: [0, 1, 2, 3], grid: true});
        k.axis({side: "bottom", scale: sx, ticks: [0, rung/2, rung].filter(v=> v <= xMax + 1e-6)});
        k.ref(sy(RANDOM_GUESS_LOSS), {label: `random guessing · ${RANDOM_GUESS_LOSS.toFixed(2)}`});
        // the floor's label goes under its line: the loss can never go below it, so the curve never covers it
        if(lossHistory.length) k.ref(sy(FLOOR));   // the floor is the answer to the Try's guess: it shows once training starts (LRN-02)
        if(lossHistory.length) k.label(`the floor · ${FLOOR.toFixed(2)}`, k.plot.x + k.plot.w - 2, sy(FLOOR) + 12, {align: "right", color: k.color("text-faint"), weight: 400, size: 12, tries: []});
        if(lossHistory.length >= 2){
          const pts = lossHistory.map((l, i)=> [sx(i + 1), sy(l)]);
          k.clip(); k.area(pts, {alpha: .1}); k.line(pts);
          // a 4px dot where each sample below was written
          k.dots(snapshots.filter(x=> x.step >= 1 && x.step <= lossHistory.length).map(x=> pts[x.step - 1]), {r: 2});
          k.unclip();
          k.dots([pts[pts.length-1]], {r: 4});
        }
      }});
    // the heatmap: whole-pixel cells in the sequential ramp, p / 0.5 clamped (50% and up is the darkest)
    let geo = null, focusCell = null, hasFocus = false;   // focusCell: the keyboard's cell (declared before the first draw)
    const LAB = 18;
    const heatChart = DIY.chart.create(heatHost, {aspect: 1, aspectCompact: 1, minHeight: 240,
      height: w=> Math.floor((w - LAB - 12)/n)*n + LAB + 12,
      margin: {t: 0, r: 0, b: 0, l: 0}, marginCompact: {t: 0, r: 0, b: 0, l: 0},
      label: "Next-letter probabilities, 27 by 27",
      describe: ()=>{ const r = idx["q"], p = rowSoftmax(logits[r]); return `After "q", the model gives "u" ${fmtPct(p[idx["u"]])}.`; },
      draw(k){
        const cell = Math.floor((k.w - LAB - 12)/n), x0 = LAB + Math.floor((k.w - LAB - cell*n)/2) - 6, y0 = LAB + 2;
        const probs = logits.map(r=> rowSoftmax(r));
        geo = k.heatmap({rows: n, cols: n, x: x0, y: y0, cell, value: (i, j)=> k.ramp.sequential(Math.min(1, probs[i][j]/0.5))});
        if(focusCell && hasFocus){   // the keyboard's cell: a ring in the text color, outside the cell
          k.ctx.strokeStyle = k.color("text"); k.ctx.lineWidth = 2;
          k.ctx.strokeRect(x0 + focusCell[1]*cell - 1, y0 + focusCell[0]*cell - 1, cell + 1, cell + 1);
        }
        for(let i=0;i<n;i++){
          const c = chars[i]===" " ? "·" : chars[i];
          // rows closer than the 12px text: every other letter (the readout names every cell)
          if(cell >= 13 || i % 2 === 0) k.text(c, x0 - 5, y0 + i*cell + cell/2, {align: "right"});
          k.text(c, x0 + i*cell + cell/2, y0 - 4, {align: "center", baseline: "bottom"});
        }
      }});
    // keyboard: the grid is one tab stop; focus reads the cell "t" → "h", arrows move it (round3 S-20)
    const restText = ()=>{ readout.textContent = ""; readout.append(...restHint().flat()); };
    const readCell = ([row, col])=>{
      const probs = rowSoftmax(logits[row]);
      const a = chars[row]===" "?"space":chars[row], b = chars[col]===" "?"space":chars[col];
      readout.textContent = `"${a}" → "${b}": ${fmtPct(probs[col])} likely`;
    };
    const cv = heatChart.canvas;
    cv.tabIndex = 0;
    cv.addEventListener("focus", ()=>{ hasFocus = true; focusCell = focusCell || [idx["t"], idx["h"]]; readCell(focusCell); drawHeat(); });
    cv.addEventListener("blur", ()=>{ hasFocus = false; restText(); drawHeat(); });
    cv.addEventListener("keydown", e=>{
      if(!focusCell) return;
      const d = {ArrowUp:[-1,0], ArrowDown:[1,0], ArrowLeft:[0,-1], ArrowRight:[0,1]}[e.key];
      if(!d) return;
      e.preventDefault(); e.stopPropagation();
      focusCell = [Math.max(0, Math.min(n-1, focusCell[0]+d[0])), Math.max(0, Math.min(n-1, focusCell[1]+d[1]))];
      readCell(focusCell); drawHeat();
    });
    function cellAt(e){
      if(!geo) return null;
      const r = heatChart.canvas.getBoundingClientRect();
      const col = Math.floor((e.clientX - r.left - geo.x)/geo.cell), row = Math.floor((e.clientY - r.top - geo.y)/geo.cell);
      return row>=0 && row<n && col>=0 && col<n ? [row, col] : null;
    }
    // a mouse inspects as it moves; a finger inspects where it taps or drags
    const inspect = e=>{ const rc2 = cellAt(e); if(rc2) readCell(rc2); };
    heatChart.canvas.addEventListener("pointermove", inspect);
    heatChart.canvas.addEventListener("pointerdown", inspect);
    // the pointer leaving restores the start text (or the keyboard's cell, while the grid has focus)
    heatChart.canvas.addEventListener("pointerleave", e=>{ if(e.pointerType === "mouse"){ if(hasFocus && focusCell) readCell(focusCell); else restText(); } });
    function drawLoss(){ lossChart.draw(); }
    function drawHeat(){ heatChart.draw(); }

    redrawWIL = ()=>{ paintKey(); refresh(); };
    // the x-axis grows in rungs, 100 → 500 → 2,000 (round3 visualization C1), so the first steps fill the chart; each eases in over 300ms
    function setRung(){
      const want = RUNGS.find(r=> step < 0.9*r) || MAX_STEPS;   // a rung steps up when the newest point passes 90% of it
      if(want === xTarget) return;
      const from = xMax, t0 = performance.now(), dur = matchMedia("(prefers-reduced-motion: reduce)").matches || want < from ? 0 : 300;
      xTarget = want;
      if(!dur){ xMax = want; return; }
      const tick = now=>{
        if(xTarget !== want || !alive(container)) return;
        const u = Math.min(1, (now - t0)/dur), e = 1 - Math.pow(1 - u, 3);
        xMax = from + (want - from)*e; drawLoss();
        if(u < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    let shown = -1;
    function refresh(){
      setRung();
      drawLoss(); drawHeat();
      if(hasFocus && focusCell) readCell(focusCell);
      rc.paint();
      if(snapshots.length === shown) return;   // the sample list changes only at snapshots
      shown = snapshots.length;
      sampleList.innerHTML="";
      // every snapshot stays listed, oldest first, in a list that already has room for all eleven
      snapshots.forEach((s, i)=>{
        sampleList.appendChild(h("div",{class:"wil-sample"+(i===snapshots.length-1 && step ? " newest" : "")},
          h("span",{class:"wil-step"}, `step ${s.step.toLocaleString("en-US")}`),
          h("span",{class:"wil-text"}, `"${s.text}"`)));
      });
    }
    if(!snapshots.length) snapshots.push({step: 0, text: sampleText(56)});
    refresh();
  }
  let run = null;
  onTheme(container, ()=> redrawWIL());
  render();
  return {
    pause(reason){ if(run) run.pause(reason); },
    getState: ()=> ({step, status: run.status, logits, loss: lossHistory.map(x=> +x.toFixed(4)), snapshots}),
    setState: s=>{
      if(!s || !Number.isInteger(s.step) || s.step < 0 || s.step > MAX_STEPS || !Array.isArray(s.logits) || s.logits.length !== n) return;
      logits = s.logits; step = s.step; lossHistory = Array.isArray(s.loss) ? s.loss : []; snapshots = Array.isArray(s.snapshots) ? s.snapshots : [];
      run.setPosition(step, s.status === "done" ? "done" : "paused");
      redrawWIL();
    },
  };
}

/* ============================================================
   15) SFT DEMO (supervised-fine-tuning behavior)
   ============================================================ */
function mountSFTDemo(container){
  // Two candidate continuations as two logits. One supervised step = one gradient step on the
  // cross-entropy of the demonstrated (assistant) answer: grad = p - y.
  const START = [1.2, -1.2], LR = 0.05;   // about 1,000 steps to 99%, so +10, +100 and +1,000 each show a stage
  const CANDS = [
    {text:"…another question in the same style.", tag:"base-model habit"},
    {text:"Sunlight scatters more at blue wavelengths.", tag:"the demonstrated answer"},
  ];
  let logits = START.slice(), steps = 0;
  container.innerHTML = "";
  container.appendChild(pgHead("Fine-tune by example"));
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  // (its one-line note became the card's Try / Notice)
  // three numbered steps (round3 learning E-8): Predict, Grade, Update
  const step = (n, name)=> h("p",{class:"sft-step"}, h("span",{class:"sft-step-n"}, String(n)), name);
  body.appendChild(step(1, "Predict"));
  body.appendChild(h("div",{class:"sft-prompt"}, h("span",{class:"sft-k"},"Prompt"), h("code",{}, "<|user|> Why is the sky blue? <|end|> <|assistant|>")));
  const list = h("div",{class:"sft-cands"});
  const rows = CANDS.map(c=>{
    const fill = h("div",{class:"bar-fill"}), pct = h("span",{class:"bar-pct"});
    list.appendChild(h("div",{class:"sft-cand"},
      h("div",{class:"sft-text"}, h("span",{}, c.text), h("span",{class:"sft-tag"}, c.tag)),
      h("div",{class:"sft-bar"}, h("div",{class:"bar-track"}, fill), pct)));
    return {fill, pct};
  });
  body.appendChild(list);
  // Grade: the demonstration as tokens. The question is context; only the reply, with its closing <|end|>, is graded.
  body.appendChild(step(2, "Grade"));
  const PROMPT_T = ["<|user|>", "Why", " is", " the", " sky", " blue", "?", "<|end|>", "<|assistant|>"];
  const REPLY_T = ["Sun", "light", " scatters", " more", " at", " blue", " wave", "lengths", ".", "<|end|>"];
  const chips = h("div",{class:"sft-chips", role:"img", "aria-label":"The demonstration as tokens: the question is not graded; the reply and its end marker are graded."},
    ...PROMPT_T.map(t=> h("span",{class:"sft-chip"}, t)), ...REPLY_T.map(t=> h("span",{class:"sft-chip graded"}, t)));
  const lossV = h("strong",{});
  body.appendChild(h("div",{class:"sft-grade"}, chips,
    h("p",{class:"sft-legend"}, h("span",{class:"sft-key"}), "not graded", h("span",{class:"sft-key graded"}), "graded", h("span",{class:"sft-loss"}, "Loss on the reply ", lossV))));
  body.appendChild(step(3, "Update"));
  // toy steps in batches; training stops once the demonstrated answer is 99% likely
  const DONE_AT = 0.99;
  const trainSteps = n=>{
    for(let k=0; k<n; k++){
      const p = softmax(logits,1);
      if(p[1] >= DONE_AT) break;
      logits = logits.map((z,i)=> z - LR*(p[i] - (i===1 ? 1 : 0)));
      steps++;
    }
    update();
  };
  const batch = (n)=> h("button",{class:"btn secondary", type:"button", "aria-label":`Run ${n.toLocaleString("en-US")} training steps`, onclick:()=> trainSteps(n)}, `+${n.toLocaleString("en-US")}`);
  const b10 = batch(10), b100 = batch(100), b1000 = batch(1000);
  const resetBtn = h("button",{class:"btn secondary", type:"button", onclick:()=>{ logits = START.slice(); steps = 0; update(); }}, "Reset");
  body.appendChild(h("div",{class:"btnrow sft-row"}, b10, b100, b1000, resetBtn));
  const status = h("p",{class:"verdict note sft-status", role:"status"});
  body.appendChild(status);
  function update(){
    const p = softmax(logits,1);
    rows.forEach((r,i)=>{ r.fill.style.width = `${Math.max(p[i]*100,0.5)}%`; r.pct.textContent = fmtPct(p[i]); });
    lossV.textContent = (-Math.log(p[1])).toFixed(2);
    const done = p[1] >= DONE_AT;
    const hadFocus = [b10, b100, b1000].includes(document.activeElement);
    [b10, b100, b1000].forEach(b=> b.disabled = done);
    if(done && hadFocus) resetBtn.focus({preventScroll:true});
    status.textContent = !steps ? "Before any training. The base model's habit wins."
      : done ? `Done after ${steps} toy steps: the demonstrated answer is now ${fmtPct(p[1])} likely. More steps would change almost nothing.`
      : `After ${steps} toy step${steps===1?"":"s"}: the demonstrated answer is ${fmtPct(p[1])} likely.`;
  }
  update();
  return {
    getState: ()=> ({logits: logits.slice(), steps}),
    setState: s=>{ if(s && Array.isArray(s.logits) && s.logits.length === 2 && s.logits.every(Number.isFinite) && Number.isInteger(s.steps)){ logits = s.logits.slice(); steps = s.steps; update(); } },
  };
}

/* ============================================================
   16) DPO DEMO
   ============================================================ */
// The preference ballot's prompts. The first four are Chapter 7's taste test; the rest feed the "add a pair"
// ballot on the Part III DPO card. Answer a is the one most people pick (the sample pairs use it as chosen).
const PREF_PROMPTS = [
  {p:"Recommend a rainy-day activity.", a:"Read a good book by the window.", b:"Reorganize your sock drawer, I guess."},
  {p:"Explain gravity to a 5-year-old.", a:"Things fall because the Earth pulls on them.", b:"Gravity is a fundamental interaction described by general relativity."},
  {p:"Suggest a name for a pet goldfish.", a:"Bubbles.", b:"Goldfish #47B."},
  {p:"Say good morning to a friend.", a:"Morning! Hope today treats you well.", b:"Good morning. Acknowledged."},
  {p:"How do I boil an egg?", a:"Lower it into boiling water for 9 minutes, then cool it in cold water.", b:"Eggs can be boiled. Many people boil them."},
  {p:"Give me a tip for a job interview.", a:"Prepare one short story about a problem you solved.", b:"Be yourself, unless yourself is late."},
  {p:"Why do cats purr?", a:"Mostly when they're content, though some purr to calm themselves.", b:"Cats purr. Dogs bark. Cows moo."},
  {p:"Thank a colleague for their help.", a:"Thanks for jumping in yesterday. It saved me hours.", b:"Your assistance has been noted."},
  {p:"What should I name my plant?", a:"Fernando, if it's a fern.", b:"Plant 1."},
  {p:"Describe the sea in one line.", a:"Restless blue that never quite sits still.", b:"The sea is a large body of salt water."},
];
const SAMPLE_PAIRS = PREF_PROMPTS.slice(0, 4).map(x=> ({p: x.p, chosen: x.a, rejected: x.b}));

function mountDPODemo(container){
  // The preference ballot from the chapter: one prompt, two answers, you pick. Each pick banks a
  // (chosen, rejected) pair in the learner's model record; the Part III DPO card trains on them.
  const M = DIY.model;
  const PROMPTS = PREF_PROMPTS.slice(0, 4);
  const UNLOCK = 4;
  const mine = ()=>{ const seen = new Set(); return M.get().prefs.filter(x=> PROMPTS.some(q=> q.p === x.p) && !seen.has(x.p) && seen.add(x.p)); };
  let pairs = mine(), idx = pairs.length;
  container.innerHTML = "";
  container.appendChild(pgHead("Taste test: build preference data"));
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  // (its one-line note became the card's Try / Notice)
  const prompt = h("div",{class:"sft-prompt"});
  const choices = h("div",{class:"dpo-choices pg-cols"});
  const progress = h("div",{class:"dpo-progress"});
  const saved = h("div",{class:"dpo-saved"});
  body.appendChild(prompt); body.appendChild(choices); body.appendChild(progress); body.appendChild(saved);
  body.appendChild(h("div",{class:"btnrow"}, h("button",{class:"btn secondary", onclick:()=>{
    // Reset forgets this ballot's four pairs; pairs added on the DPO card stay
    M.update({prefs: M.get().prefs.filter(x=> !PROMPTS.some(q=> q.p === x.p))}); idx = 0; pairs = []; update(); }}, "Reset")));

  // The two answer buttons, the done panel and the progress are built once; a pick updates their text, so
  // the keyboard stays on the ballot. Saved pairs keep their nodes; the newest one fades in on top.
  const promptK = h("span",{class:"sft-k"}), promptText = document.createTextNode("");
  prompt.appendChild(promptK); prompt.appendChild(promptText);
  const answers = ["A","B"].map(label=>{
    const text = h("span",{});
    const b = h("button",{type:"button", class:"dpo-choice", onclick:()=>{
      const item = PROMPTS[idx]; if(!item) return;
      label === "A" ? pick(item.a, item.b) : pick(item.b, item.a); }},
      h("span",{class:"dpo-label"}, `Answer ${label}`), text, h("span",{class:"dpo-cta"}, "I prefer this one"));
    choices.appendChild(b);
    return {b, text};
  });
  // all four rated: the ballot ends here instead of starting over
  const done = h("div",{class:"dpo-done"}, "Saved to your model. The DPO run in Part III trains on these pairs: ",
    h("a",{href:"#direct-preference-optimization"}, "Direct preference optimization"), ".");
  choices.appendChild(done);
  const progN = h("strong",{}), progText = document.createTextNode(""), progFill = h("div",{class:"bar-fill"});
  progress.appendChild(h("div",{class:"dpo-progress-text"}, progN, progText));
  progress.appendChild(h("div",{class:"bar-track"}, progFill));
  // four fixed slots, filled in order: the card never changes height, and the empty ones show what's left
  saved.appendChild(h("div",{class:"dpo-saved-title"}, "Saved pairs"));
  const slots = PROMPTS.map((_, i)=>{
    const p = h("span",{class:"dpo-pair-p"}), yes = h("span",{class:"dpo-yes"}), no = h("span",{class:"dpo-no"});
    const el = h("div",{class:"dpo-pair"}, p, yes, no);
    saved.appendChild(el);
    return {el, p, yes, no, filled: false};
  });

  function pick(chosen, rejected){
    if(pairs.length >= UNLOCK) return;
    const pair = {p: PROMPTS[idx].p, chosen, rejected};
    pairs.push(pair);
    M.update({prefs: M.get().prefs.filter(x=> x.p !== pair.p).concat([pair])});
    idx++; update();
    say(`Pair ${pairs.length} of ${UNLOCK} saved: chosen “${chosen}”.${pairs.length >= UNLOCK ? " All 4 rated." : ""}`);
  }
  const say = liveLine(body);
  function update(){
    const finished = idx >= UNLOCK;
    // the done panel covers the ballot in place (same height); the answers leave the tab order
    choices.classList.toggle("finished", finished);
    answers.forEach(({b})=>{ b.inert = finished; b.setAttribute("aria-hidden", String(finished)); });
    done.hidden = !finished;
    if(finished){
      promptK.textContent = "Done"; promptText.textContent = "All 4 rated.";
      // the answer buttons are gone: the keyboard moves to the link that says where to go next
      if(answers.some(({b})=> b === document.activeElement) || !document.activeElement || document.activeElement === document.body) done.querySelector("a").focus({preventScroll:true});
    } else {
      const item = PROMPTS[idx];
      promptK.textContent = `Prompt ${idx+1} of ${UNLOCK}`; promptText.textContent = item.p;
      answers[0].text.textContent = item.a; answers[1].text.textContent = item.b;
    }
    const n = pairs.length;
    progN.textContent = `${n} of ${UNLOCK}`;
    progText.textContent = n >= UNLOCK ? " pairs saved. That’s enough for DPO. You’ll see a run on them in Chapter 15." : " pairs saved. Four is enough to see DPO work.";
    progFill.style.width = `${Math.min(n/UNLOCK,1)*100}%`;
    slots.forEach((s, i)=>{
      const x = pairs[i];
      s.el.classList.toggle("empty", !x);
      s.el.classList.toggle("fresh", !!x && !s.filled);   // fades in the moment it is saved
      s.filled = !!x;
      s.p.textContent = x ? x.p : `Pair ${i+1}: pick an answer above`;
      s.yes.textContent = x ? `Chosen: ${x.chosen}` : "";
      s.no.textContent = x ? `Rejected: ${x.rejected}` : "";
    });
  }
  // Reserve the tallest each region will ever be at this width (every prompt, every answer, every saved pair,
  // chosen either way), so rating a pair never moves the card. Measured again when the width changes.
  function reserve(){
    [prompt, choices, ...slots.map(x=> x.el)].forEach(el=> el.style.minHeight = "");
    const tall = (el)=> el.getBoundingClientRect().height;
    let hp = 0, hc = 0;
    const hs = slots.map(()=> 0);
    const keep = {k: promptK.textContent, t: promptText.textContent, a: answers[0].text.textContent, b: answers[1].text.textContent};
    PROMPTS.forEach((item, i)=>{
      promptK.textContent = `Prompt ${i+1} of ${UNLOCK}`; promptText.textContent = item.p; hp = Math.max(hp, tall(prompt));
      answers[0].text.textContent = item.a; answers[1].text.textContent = item.b; hc = Math.max(hc, tall(choices));
      const s = slots[i], was = [s.p.textContent, s.yes.textContent, s.no.textContent, s.el.className];
      s.el.classList.remove("empty");
      [[item.a, item.b], [item.b, item.a]].forEach(([c, r])=>{
        s.p.textContent = item.p; s.yes.textContent = `Chosen: ${c}`; s.no.textContent = `Rejected: ${r}`;
        hs[i] = Math.max(hs[i], tall(s.el));
      });
      [s.p.textContent, s.yes.textContent, s.no.textContent, s.el.className] = was;
    });
    promptK.textContent = "Done"; promptText.textContent = "All 4 rated."; hp = Math.max(hp, tall(prompt));
    // the progress line is longer once DPO unlocks; measure both wordings
    progress.style.minHeight = "";
    const keepN = progN.textContent, keepT = progText.textContent;
    let hg = 0;
    [[`0 of ${UNLOCK}`, " pairs saved. Four is enough to see DPO work."], [`${UNLOCK} of ${UNLOCK}`, " pairs saved. That’s enough for DPO. You’ll see a run on them in Chapter 15."]].forEach(([n, t])=>{ progN.textContent = n; progText.textContent = t; hg = Math.max(hg, tall(progress)); });
    progN.textContent = keepN; progText.textContent = keepT; progress.style.minHeight = hg + "px";
    promptK.textContent = keep.k; promptText.textContent = keep.t; answers[0].text.textContent = keep.a; answers[1].text.textContent = keep.b;
    prompt.style.minHeight = hp + "px"; choices.style.minHeight = hc + "px";
    slots.forEach((s, i)=>{ s.el.style.minHeight = hs[i] + "px"; });
  }
  update();
  reserve();
  // another tab (or the DPO card) changed the pairs
  const off = M.on(()=>{ const now = mine(); if(now.length !== pairs.length){ pairs = now; idx = pairs.length; update(); } });
  return { resize(){ reserve(); }, dispose(){ off(); } };
}

/* ============================================================
   17) SAMPLING DEMO (sampling)
   ============================================================ */
function mountSamplingDemo(container){
  container.appendChild(pgHead("Sampling controls"));
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(modeStrip());
  let saved = null;
  const g = gated(body, rec=> DIY.model.needs("sampling", rec), host=> buildSampling(host, saved));
  return {...g, getState: g.getState, setState(s){ saved = s; g.setState(s); }};
}
function buildSampling(body, saved){
  // One moment of generation from a pre-trained checkpoint: the odds for the next token after the prompt.
  const PROMPT = "They walked for days toward";
  const CANDIDATES = [["the",0.32],["a",0.21],["mysterious",0.12],["little",0.11],["strange",0.09],["golden",0.06],["forgotten",0.05],["distant",0.04]];
  const MINP_DEFAULT = 0.05; // the chapter: DIY LLM keeps min-p on by default
  const DEFAULTS = {temp:1.0, topk:8, topp:1.0, minp:MINP_DEFAULT};
  const KEEP = 12;
  const state = {...DEFAULTS};
  let picked = null, history = [], sweeping = 0;

  // Temperature first, then the filters in the usual order: top-k, top-p, min-p.
  // Every token keeps its post-temperature chance and, if cut, the filter that cut it.
  function run(){
    const t = softmax(CANDIDATES.map(([,p])=>Math.log(p)), state.temp);
    const rows = CANDIDATES.map(([w],i)=>({w, tempP:t[i], cut:null, p:0})).sort((a,b)=>b.tempP-a.tempP);
    rows.forEach((r,i)=>{ if(i >= Math.round(state.topk)) r.cut = "top-k"; });
    let cum = 0;
    if(state.topp < 0.999) rows.forEach(r=>{ if(r.cut) return; if(cum >= state.topp) r.cut = "top-p"; cum += r.tempP; }); // top-p = 1 keeps everything
    const top = rows[0].tempP;
    rows.forEach(r=>{ if(!r.cut && r.tempP < state.minp * top) r.cut = "min-p"; });
    const kept = rows.filter(r=>!r.cut), total = kept.reduce((s,r)=>s+r.tempP,0) || 1;
    kept.forEach(r=>{ r.p = r.tempP/total; });
    return rows;
  }

  // the prompt, with the slot the next token fills
  const slot = h("span",{class:"samp-slot"}, "▢");
  body.appendChild(h("div",{class:"samp-prompt", "aria-live":"off"}, h("span",{class:"rc-k"}, "Prompt"), h("p",{}, PROMPT + " ", slot)));

  const guess = guessRow({id: "samp-temp", q: "At the highest temperature, will one token stay likely, or many?", options: ["One", "Many"],
    answer: 1, why: "a high temperature flattens the odds, so even unlikely tokens get a real chance."});
  body.prepend(guess.el);
  const touched = new Set();   // settings moved since the last Reset (the goal allows only top-p)
  const controls = h("div",{class:"controls samp-controls"});
  const inputs = {};
  const fmtVal = (key,v)=> key==="topk" ? String(v) : v.toFixed(2);
  const mk = (key,label,min,max,step,hint)=>{
    const val = h("span",{class:"setup-val"}, fmtVal(key, state[key]));
    const s = h("input",{type:"range",min,max,step,value:state[key], "aria-label":label, oninput:e=>{
      state[key] = parseFloat(e.target.value); val.textContent = fmtVal(key, state[key]); picked = null; slot.textContent = "▢"; slot.classList.remove("on"); update();
      status.say(summaryText()); if(key === "temp" && state.temp >= 1.95) guess.reveal();
      touched.add(key); const left = run().filter(r=> !r.cut).length;
      goalReport(body, {done: left === 3 && [...touched].every(k=> k === "topp"), note: [...touched].some(k=> k !== "topp") ? "Press Reset, then move only top-p" : `${left} left`}); }});
    inputs[key] = [s,val];
    return h("div",{class:"ctrl"}, h("label",{}, label, val), s, h("span",{class:"setup-hint"}, hint));
  };
  controls.appendChild(mk("temp","Temperature",0.1,2,0.05,"Below 1 sharpens the odds; above 1 flattens them."));
  controls.appendChild(mk("topk","Top-k",1,8,1,"Keep only the k likeliest tokens."));
  controls.appendChild(mk("topp","Top-p",0.1,1,0.05,"Keep the likeliest tokens until their chances add up to p."));
  controls.appendChild(mk("minp","Min-p",0,0.5,0.01,"Drop tokens below this share of the top token's chance."));
  body.appendChild(controls);

  const bars = h("div",{class:"bars samp-bars"});
  const summary = h("p",{class:"samp-summary"});
  body.appendChild(bars);
  body.appendChild(summary);
  const sampleBtn = h("button",{class:"btn", type:"button", onclick: sample}, "Sample a token");
  body.appendChild(h("div",{class:"btnrow"}, sampleBtn,
    h("button",{class:"btn secondary", type:"button", onclick:()=>{
      Object.assign(state, DEFAULTS); picked = null; history = []; slot.textContent = "▢"; slot.classList.remove("on"); touched.clear();
      Object.entries(inputs).forEach(([k,[s,v]])=>{ s.value = state[k]; v.textContent = fmtVal(k, state[k]); });
      update(); status.say("Back to the default settings.");
    }}, "Reset")));
  const strip = h("ol",{class:"samp-history", "aria-label":"Last 12 samples"});
  body.appendChild(h("div",{class:"samp-history-wrap"}, h("span",{class:"rc-k"}, "Last 12 samples"), strip));
  const status = toolStatus();
  body.appendChild(status.el);

  function sample(){
    const rows = run().filter(r=>!r.cut);
    let x = Math.random(), choice = rows[rows.length-1];
    for(const r of rows){ x -= r.p; if(x <= 0){ choice = r; break; } }
    const settle = ()=>{
      sweeping = 0;
      picked = choice.w; slot.textContent = choice.w; slot.classList.add("on");
      history.push(choice.w); if(history.length > KEEP) history.shift();
      update();
      status.say(`Sampled “${choice.w}”, which had ${/^(8|11\b|18\b)/.test(fmtPct(choice.p)) ? "an" : "a"} ${fmtPct(choice.p)} chance.`);
    };
    status.say("Sampling…");
    // a marker sweeps the kept rows for 600 ms, then settles (at once under reduced motion)
    if((DIY.reduced && DIY.reduced.matches) || rows.length < 2){ settle(); return; }
    cancelAnimationFrame(sweeping);
    const t0 = performance.now(), order = rows.map(r=> r.w);
    const tick = t=>{
      if(!alive(body)) return;
      const u = (t - t0)/600;
      if(u >= 1){ settle(); return; }
      const w = order[Math.floor(u*order.length*2) % order.length];
      bars.querySelectorAll(".bar-row").forEach(el=> el.classList.toggle("sweep", el.dataset.w === w));
      sweeping = requestAnimationFrame(tick);
    };
    sweeping = requestAnimationFrame(tick);
  }
  function summaryText(){
    const kept = run().filter(r=>!r.cut);
    return kept.length === 1
      ? `Only “${kept[0].w}” is left in the running, so every sample picks it.`
      : `${kept.length} of ${CANDIDATES.length} tokens are still in the running.`;
  }
  function update(){
    const rows = run();
    bars.innerHTML = "";
    const order = new Map(CANDIDATES.map(([w],i)=>[w,i]));
    rows.slice().sort((a,b)=>order.get(a.w)-order.get(b.w)).forEach(r=>{
      const row = h("div",{class:"bar-row"+(r.cut?" out":"")+(r.w===picked&&!r.cut?" picked":"")},
        h("span",{class:"tok unclickable"}, r.w),
        h("div",{class:"bar-track"},
          h("div",{class:"bar-fill"+(r.cut?" ghost":""), style:`width:${Math.max((r.cut ? r.tempP : r.p)*100, 0.5)}%`}),
          r.cut ? h("span",{class:"bar-note"}, `was ${r.tempP < 0.001 ? "under 0.1%" : fmtPct(r.tempP)} · cut by ${r.cut}`) : null),
        h("span",{class:"bar-pct"}, r.cut ? "0%" : fmtPct(r.p)));
      row.dataset.w = r.w;
      bars.appendChild(row);
    });
    summary.textContent = summaryText() + (rows.filter(r=>!r.cut).length === 1 && state.temp < 0.5 ? " Low temperature pushed almost all the chance onto it, and the filters removed the rest." : "");
    strip.replaceChildren(...(history.length ? history.map((w, i)=> h("li",{class:"samp-chip" + (i === history.length - 1 ? " new" : "")}, w))
      : [h("li",{class:"samp-empty"}, "Your picks appear here.")]));
  }
  update();
  if(saved){
    Object.keys(DEFAULTS).forEach(k=>{ if(Number.isFinite(saved[k])) state[k] = saved[k]; });
    if(Array.isArray(saved.history)) history = saved.history.filter(w=> CANDIDATES.some(([c])=> c === w)).slice(-KEEP);
    Object.entries(inputs).forEach(([k,[sl,v]])=>{ sl.value = state[k]; v.textContent = fmtVal(k, state[k]); });
    update();
  }
  return {
    getState: ()=> ({...state, history: history.slice()}),
    setState: s=>{
      if(!s) return;
      Object.keys(DEFAULTS).forEach(k=>{ if(Number.isFinite(s[k])) state[k] = s[k]; });
      if(Array.isArray(s.history)) history = s.history.filter(w=> CANDIDATES.some(([c])=> c === w)).slice(-KEEP);
      Object.entries(inputs).forEach(([k,[sl,v]])=>{ sl.value = state[k]; v.textContent = fmtVal(k, state[k]); });
      update();
    },
    dispose(){ cancelAnimationFrame(sweeping); },
  };
}

/* ============================================================
   18) GENERIC TRAINING SIM (pretraining / SFT / DPO run pages)
   ============================================================ */
// The three simulated runs (round3 visualization D2, ai.md D-1 and D-3, uiux S-04/S-07/S-08). Nothing trains a
// neural network here. Pre-training and SFT draw an illustrative curve at the real scale of the recipe;
// the DPO card runs the real DPO loss on a toy policy (two scores per prompt), on the learner's own pairs.
const RUN_SPEC = {
  pretrain: {stage:"base", title:"Pre-training run", total:20000, ms:12000, ladder:[2000, 5000, 20000], yMax:10, yTicks:[0,2,4,6,8,10], valEvery:1000,
             batches:[{label:"+1,000", n:1000, aria:"Run 1,000 more steps"}, {label:"+5,000", n:5000, aria:"Run 5,000 more steps"}], noun:"pre-training"},
  sft:      {stage:"sft", title:"Supervised fine-tuning run", total:1000, ms:8000, ladder:[200, 500, 1000], yMax:3, yTicks:[0,1,2,3], valEvery:50,
             batches:[{label:"+100", n:100, aria:"Run 100 more steps"}], noun:"supervised fine-tuning"},
  dpo:      {stage:"dpo", title:"DPO run", total:200, ms:6000, ladder:[50, 100, 200], yMax:0.8, yTicks:[0,0.2,0.4,0.6,0.8], valEvery:0,
             batches:[{label:"+20", n:20, aria:"Run 20 more steps"}], noun:"DPO"},
};
const NEXT_LINE = {
  pretrain: "Done. Sampling, fine-tuning and the base stage of Chat can use this checkpoint now.",
  sft: "Done. Preference tuning and the fine-tuned stage of Chat can use this checkpoint now.",
  dpo: "Done. All three stages of Chat are open now.",
};
const nice = n=> Math.round(n).toLocaleString("en-US");
const fmtTok = n=> n >= 1e9 ? `≈${(n/1e9).toFixed(2)}B` : n >= 1e6 ? `≈${Math.round(n/1e6)}M` : n ? `≈${Math.round(n/1e3)}K` : "0";

function mountTrainingSim(container){
  const M = DIY.model;
  const mode = RUN_SPEC[container.getAttribute("data-mode")] ? container.getAttribute("data-mode") : "pretrain";
  const SPEC = RUN_SPEC[mode];
  container.appendChild(pgHead(SPEC.title + " (simulated)"));
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(modeStrip(true));
  // an imported base model has nothing to pre-train
  const need = rec=> mode === "pretrain"
    ? (rec.runs.base && rec.runs.base.imported ? {stage:"base", title:"Your imported base model is already pre-trained.",
        body:`${M.baseLabel(rec)} arrives pre-trained, so there's nothing to run on this page. Fine-tuning is next.`,
        primary:{label:"Open fine-tuning data", href:"#fine-tuning-data"},
        secondary:{label:"Train your own instead", action:()=> M.update({base:"own"})}} : null)
    : M.needs(mode, rec);
  return gated(body, need, host=> buildRunCard(host, mode));
}

function buildRunCard(host, mode){
  const M = DIY.model, SPEC = RUN_SPEC[mode];
  let rec = M.get();
  // ---- the model of the run ----
  let seed = 11;
  const rnd = ()=>{ seed = (seed*16807) % 2147483647; return seed/2147483647; };
  const noise = ()=> (rnd() - 0.5)*0.04;                       // seeded, uniform ±0.02
  const lnV = Math.log(10000);
  let curve;                                                   // the noiseless shape, for the ghost and the run
  if(mode === "pretrain"){
    const floor = 1.25 + 0.4*(Math.pow(9e6/M.params(rec), 0.34) - 1);   // bigger model, lower floor (illustrative)
    curve = s=> floor + 6.2*Math.exp(-s/300) + (lnV - floor - 6.2)*Math.exp(-s/4000);
  } else if(mode === "sft"){
    curve = s=> 0.6 + 1.2*Math.exp(-s/180);
  }
  // DPO on a toy policy: per pair two logits, the reference a frozen copy at 0, so the bracketed term is
  // d = z_chosen − z_rejected and the loss is −log σ(βd). Full batch: every step updates every pair.
  const BETA = 0.5, LR = 0.018;
  let d = 0;
  const dpoLoss = ()=> Math.log(1 + Math.exp(-BETA*d));
  const pairsNow = ()=> rec.prefs.length ? rec.prefs : SAMPLE_PAIRS;
  if(mode === "dpo") curve = s=>{ let x = 0; for(let i = 0; i < s; i++) x += LR*2*BETA*(1 - 1/(1 + Math.exp(-BETA*x))); return Math.log(1 + Math.exp(-BETA*x)); };

  const EVERY = Math.max(1, Math.round(SPEC.total/200));
  let step = 0, trainLoss = [], valLoss = [], restoring = false;
  const lossNow = ()=> trainLoss.length ? trainLoss[trainLoss.length - 1][1] : null;
  const valNow = ()=> valLoss.length ? valLoss[valLoss.length - 1][1] : null;
  const run = DIY.run.create({total: SPEC.total, durationMs: SPEC.ms, ease: "slow-start", alive: ()=> alive(host),
    step(){
      step++;
      let l;
      if(mode === "dpo"){ d += LR*2*BETA*(1 - 1/(1 + Math.exp(-BETA*d))); l = dpoLoss(); }
      else l = curve(step) + noise();
      if(step % EVERY === 0 || step === 1) trainLoss.push([step, l]);
      if(SPEC.valEvery && step % SPEC.valEvery === 0) valLoss.push([step, curve(step) + (mode === "sft" ? 0.04 : 0.03) + noise()]);
    },
    draw(){ refresh(); },
    reset(){ step = 0; trainLoss = []; valLoss = []; seed = 11; d = 0; },
  });

  // ---- header and setup strip ----
  const nameEl = h("span",{class:"run-name"});
  host.appendChild(h("div",{class:"run-head"}, h("span",{class:"run-pill"}, "Simulated run"), nameEl));
  const setup = h("dl",{class:"run-setup"});
  host.appendChild(setup);
  const setupCells = ()=>{
    const r = rec, sl = M.slug(r), shape = r.shape;
    const model = r.base === "own" ? `${M.paramsText(r)} params, ${shape.blocks} × ${shape.width}` : `${M.baseLabel(r)}, ${M.paramsText(r)}`;
    const startOf = st=> r.runs[st] && r.runs[st].imported ? `${M.baseLabel(r)} (imported)` : `${sl}-${st}` + (r.runs[st] && r.runs[st].sample ? " (sample)" : "");
    if(mode === "pretrain") return [["Data", M.dataLabel(r)], ["Tokenizer", "10K BPE"], ["Model", model], ["This run", "20,000 steps"]];
    if(mode === "sft") return [["Data", M.ftLabel(r)], ["Starts from", startOf("base")], ["Model", model], ["This run", "1,000 steps, sped up"]];
    return [["Data", r.prefs.length ? `${r.prefs.length} preference pair${r.prefs.length === 1 ? "" : "s"}` : "4 sample pairs"], ["Starts from", startOf("sft")], ["Model", model], ["This run", "200 steps, sped up"]];
  };
  function paintHead(){
    nameEl.textContent = rec.name;
    setup.replaceChildren(...setupCells().map(([k, v])=> h("div",{class:"run-cell"}, h("dt",{}, k), h("dd",{}, v))));
  }

  // ---- DPO: the pairs it trains on, and a ballot to add one ----
  let paintPairs = ()=>{};
  if(mode === "dpo"){
    // built once and updated in place, so a click never replaces the control under the pointer or the keyboard
    let showAll = false, next = null;
    const headOwn = h("span"), headSample = h("span",{}, "Using 4 sample pairs. ", h("a",{href:"#how-models-learn-behavior/direct-preference-optimization"}, "Make your own in Chapter 7"), ".");
    const head = h("p",{class:"run-pairs-k"}, headOwn, headSample);
    const list = h("div",{class:"run-pairs-list"});
    const confirmBox = h("div",{class:"inline-confirm", hidden:""});
    const allBtn = h("button",{type:"button", class:"btn secondary sm", "aria-expanded":"false", onclick:()=>{ showAll = !showAll; paintPairs(); }});
    const clearBtn = h("button",{type:"button", class:"btn secondary sm", onclick:()=> inlineConfirm(confirmBox,
      "Clear your preference pairs? The run will use the 4 sample pairs.", "Clear my pairs", "Keep them",
      ()=>{ M.update({prefs: []}); status.say("Cleared your pairs. The run uses the 4 sample pairs."); allBtn.focus(); }, ()=> clearBtn.focus())}, "Clear my pairs");
    const row = h("div",{class:"btnrow run-pairs-row"}, allBtn, clearBtn);
    const ballotP = h("span",{class:"run-ballot-p"});
    const add = first=>{
      if(!next) return;
      const list0 = pairsNow(), [chosen, rejected] = first ? [next.a, next.b] : [next.b, next.a];
      M.update({prefs: list0.concat([{p: next.p, chosen, rejected}])});
      status.say(`Added a pair. ${M.get().prefs.length} pairs.`);
      if(ballot.hidden) allBtn.focus();   // the ballot is used up: the keyboard stays in the panel
    };
    const optA = h("button",{type:"button", class:"dpo-choice sm", onclick:()=> add(true)});
    const optB = h("button",{type:"button", class:"dpo-choice sm", onclick:()=> add(false)});
    const ballot = h("div",{class:"run-ballot"}, h("p",{class:"run-pairs-k"}, "Add a pair: ", ballotP), h("div",{class:"run-ballot-row"}, optA, optB));
    const panel = h("div",{class:"run-pairs"}, head, list, row, confirmBox, ballot);
    host.appendChild(panel);
    const pairEl = x=> h("div",{class:"run-pair"}, h("span",{class:"run-pair-p"}, x.p),
      h("span",{class:"dpo-yes"}, h("span",{class:"sr-only"}, "Chosen: "), x.chosen), h("span",{class:"dpo-no"}, h("span",{class:"sr-only"}, "Rejected: "), x.rejected));
    paintPairs = ()=>{
      const own = rec.prefs, all = pairsNow();
      next = all.length < M.MAX_PREFS ? PREF_PROMPTS.find(q=> !all.some(x=> x.p === q.p)) || null : null;
      headOwn.hidden = !own.length; headSample.hidden = !!own.length;
      headOwn.textContent = `Training on your ${own.length} preference pair${own.length === 1 ? "" : "s"}`;
      list.replaceChildren(...(showAll ? all : all.slice(0, 1)).map(pairEl));
      allBtn.hidden = all.length < 2;
      allBtn.textContent = showAll ? "Show fewer" : `Show all ${all.length}`;
      allBtn.setAttribute("aria-expanded", String(showAll));
      clearBtn.hidden = !own.length;
      ballot.hidden = !next;
      if(next){ ballotP.textContent = next.p; optA.textContent = next.a; optB.textContent = next.b; }
    };
  }
  if(mode === "sft") host.appendChild(h("p",{class:"tool-note"}, "Loss counts the assistant's replies only."));

  // ---- the run control and the chart ----
  const metrics = [{label:"Loss", value: ()=> lossNow() == null ? "n/a" : lossNow().toFixed(2)}];
  if(mode !== "dpo"){
    metrics.push({label:"Val", value: ()=> valNow() == null ? "n/a" : valNow().toFixed(2)});
    metrics.push({label:"Perplexity", value: ()=> lossNow() == null ? "n/a" : Math.exp(lossNow()).toFixed(1)});
  } else {
    metrics.push({label:"Accuracy", value: ()=> step ? `${d > 0 ? 100 : 0}%` : "n/a"});
    metrics.push({label:"Margin", value: ()=> step ? d.toFixed(2) : "n/a"});
  }
  if(mode === "pretrain") metrics.push({label:"Tokens seen", value: ()=> fmtTok(step*32*rec.shape.context)});
  const verdictEl = h("p",{class:"run-verdict", hidden:""});
  const status = toolStatus();
  const confirmReset = h("div",{class:"inline-confirm", hidden:""});
  const describe = (s, n)=> s === "done" ? checkpointLine()
    : s === "training" ? `Training (simulated): ${nice(SPEC.total)} steps, sped up.`
    : s === "paused (scrolled away)" ? "Paused (scrolled away)."
    : s === "paused" ? `Paused at step ${nice(n)}.` + (lossNow() != null ? ` Loss ${lossNow().toFixed(2)}.` : "")
    : readyLine();
  const rc = DIY.run.controls(run, {verb: "Start", metrics, batches: SPEC.batches, describe,
    confirmReset(go){
      const r = M.get().runs[SPEC.stage];
      if(!r || r.imported){ go(); return; }
      const later = M.STAGES.slice(M.STAGES.indexOf(SPEC.stage) + 1).some(k=> M.get().runs[k]);
      inlineConfirm(confirmReset, "Reset clears your simulated checkpoint" + (later ? ", and the ones built on it." : "."), "Reset and clear", "Keep it",
        ()=>{ go(); M.setRun(SPEC.stage, null); status.say(`Cleared. ${readyLine()}`); rc.primary.focus(); }, ()=> rc.primary.focus());
    },
    onReset(){ verdictEl.hidden = true; }});
  // guess first (round3 learning D-3): where will the loss end? It never starts or blocks the run, except that
  // "Just run it" both skips the question and presses Start
  const RANGES = mode === "dpo"
    ? {q: "The DPO loss starts at 0.69 (ln 2). Where will it end?", options: ["Above 0.69", "0.3 to 0.69", "Below 0.3"], cut: [0.69, 0.3]}
    : {q: "Where will the loss end?", options: ["Above 3", "1 to 3", "Below 1"], cut: [3, 1]};
  const guess = guessRow({id: `run-${mode}`, q: RANGES.q, options: RANGES.options,
    answer: l=> l > RANGES.cut[0] ? 0 : l >= RANGES.cut[1] ? 1 : 2, why: l=> `it ended at ${l.toFixed(2)}.`,
    skipLabel: "Just run it", onSkip: ()=>{ if(run.status === "ready") rc.primary.click(); }});
  host.appendChild(guess.el);
  host.appendChild(rc.el);
  guess.el.addEventListener("guesschange", ()=> chart && chart.draw());
  host.appendChild(confirmReset);
  const chartHost = h("div",{class:"run-chart"});
  host.appendChild(chartHost);
  const ref = mode === "pretrain" ? [lnV, "random guess · ln 10,000 ≈ 9.21", "random guess · 9.21"]
    : mode === "sft" ? [1.8, "start of fine-tuning · 1.80", "start · 1.80"]
    : [Math.LN2, "ln 2 = 0.693: both answers equally likely", "ln 2 = 0.693"];
  const xFor = s=> SPEC.ladder.find(x=> s <= 0.9*x) || SPEC.total;
  const ghost = [];
  for(let i = 0; i <= 80; i++){ const s = Math.round(SPEC.total*i/80); ghost.push([s, curve(s)]); }
  const chart = DIY.chart.create(chartHost, {aspect: 0.4, aspectCompact: 0.62, minHeight: 220,
    margin: {t: 40, r: 18, b: 46, l: 52}, marginCompact: {t: 40, r: 12, b: 46, l: 44},
    label: `Simulated ${SPEC.noun} loss curve`,
    describe: ()=> `Simulated ${SPEC.noun}: step ${nice(step)} of ${nice(SPEC.total)}` + (lossNow() != null ? `, training loss ${lossNow().toFixed(2)}` : ", not started")
      + (valNow() != null ? `, validation ${valNow().toFixed(2)}` : "") + `. ${mode === "pretrain" ? "Random guess is 9.21." : mode === "dpo" ? "It starts at ln 2 = 0.693." : "It starts at 1.80."}`,
    draw(k){
      const xd = k.domain("x", [0, step || run.status !== "ready" ? xFor(step) : SPEC.total]);
      const sx = k.linear(xd, [k.plot.x, k.plot.x + k.plot.w]);
      const sy = k.linear([0, SPEC.yMax], [k.plot.y + k.plot.h, k.plot.y]);
      const xMax = xd[1];
      k.block({x: k.plot.x + k.plot.w - 96, y: k.plot.y + 2, w: 96, h: 28});   // the SIMULATED tag's corner, drawn last
      k.axis({side: "left", scale: sy, ticks: SPEC.yTicks, grid: true, title: "loss", format: v=> SPEC.yMax < 1 ? v.toFixed(1) : String(v)});
      k.axis({side: "bottom", scale: sx, ticks: [0, xMax/2, xMax].map(v=> Math.round(v)), format: nice, title: "training steps (simulated, sped up)"});
      const items = [{label: "training", color: k.color("data-model")}];
      if(SPEC.valEvery) items.push({label: "validation", color: k.color("data-worse"), kind: "dot"});
      k.legend(items, {y: 6});
      k.ref(sy(ref[0]), {label: k.compact ? ref[2] : ref[1], align: "left"});   // left: the SIMULATED tag holds the right corner
      k.clip();
      if(!step && run.status === "ready" && guess.closed()){
        k.line(ghost.map(([n, l])=> [sx(n), sy(l)]), {color: k.alpha(k.color("text-faint"), .35)});
        const [gx, gy] = ghost[Math.round(ghost.length*0.55)];
        k.label("a typical run looks like this", sx(gx), sy(gy) - 18, {color: k.color("text-faint"), weight: 400, size: 12, align: "center"});
      }
      k.line(trainLoss.filter(([n])=> n <= xMax + 1).map(([n, l])=> [sx(n), sy(l)]), {color: k.color("data-model")});
      if(SPEC.valEvery) k.dots(valLoss.filter(([n])=> n <= xMax + 1).map(([n, l])=> [sx(n), sy(l)]), {color: k.color("data-worse"), r: 2.5});
      k.unclip();
      k.tag("SIMULATED");
    }});
  let shownX = null;
  function refresh(){
    const want = !step && run.status === "ready" ? SPEC.total : xFor(step);
    if(shownX !== want){ const first = shownX == null; shownX = want; if(first) chart.setDomain("x", [0, want]); else chart.animateDomain("x", [0, want], 300); }
    chart.redraw(); rc.paint();
  }
  host.appendChild(verdictEl);
  host.appendChild(status.el);
  let beforeAfter = null;
  if(mode === "sft"){
    const f = CHAT_SCRIPTS.sft[2];
    beforeAfter = h("div",{class:"run-ba", hidden:""}, h("p",{class:"run-pairs-k"}, "Before and after"),
      h("div",{class:"run-ba-q"}, h("span",{class:"rc-k"}, "Prompt"), CHAT_PROMPTS[2]),
      h("div",{class:"run-ba-cols"},
        h("div",{class:"run-ba-col"}, h("span",{class:"rc-k"}, "Base (simulated)"), h("p",{}, CHAT_SCRIPTS.base[2].text + " …"), h("span",{class:"run-ba-v"}, CHAT_SCRIPTS.base[2].verdict)),
        h("div",{class:"run-ba-col"}, h("span",{class:"rc-k"}, "Fine-tuned (simulated)"), h("p",{}, f.text), h("span",{class:"run-ba-v"}, f.verdict))));
    host.appendChild(beforeAfter);
  }

  // ---- what the card says ----
  function readyLine(){
    const r = rec.runs[SPEC.stage];
    if(r && r.sample) return "Using a sample checkpoint (simulated). Start a run to replace it with your own.";
    return mode === "pretrain" ? `Ready: 20,000 simulated steps of 32 × ${nice(rec.shape.context)} tokens.`
      : mode === "sft" ? "Ready: 1,000 simulated steps on the assistant's replies."
      : `Ready: 200 simulated steps on ${pairsNow().length} pairs.`;
  }
  function checkpointLine(){
    const name = `${M.slug(rec)}-${SPEC.stage}`;
    if(mode === "dpo") return `Checkpoint saved: ${name} (simulated). ${pairsNow().length} pairs, seen many times each.`;
    return `Checkpoint saved: ${name} (simulated). Step ${nice(step)}, validation loss ${(valNow() || lossNow()).toFixed(2)}.`;
  }
  run.on("status", s=>{
    if(s === "done"){
      verdictEl.hidden = false; verdictEl.replaceChildren(h("span",{class:"run-ok", "aria-hidden":"true"}, "✓ "), checkpointLine());
      if(beforeAfter) beforeAfter.hidden = false;
      if(!restoring) M.setRun(SPEC.stage, {steps: step, loss: +lossNow().toFixed(3), val: valNow() == null ? null : +valNow().toFixed(3),
        pairs: mode === "dpo" ? pairsNow().length : null});
      if(!restoring) guess.reveal(lossNow());
    } else { verdictEl.hidden = true; if(beforeAfter) beforeAfter.hidden = true; }
    // the verdict line already names the checkpoint; the status line says what it opens
    status.say(s === "done" ? NEXT_LINE[mode] : describe(s, step));
  });

  // a checkpoint of the learner's own already exists: show the finished run (the curve is seeded, so it is the same one)
  const own = rec.runs[SPEC.stage];
  if(own && !own.sample && !own.imported){ restoring = true; run.skipToEnd(); restoring = false; }
  paintHead(); paintPairs(); refresh();
  status.say(run.status === "done" ? NEXT_LINE[mode] : readyLine());
  const off = M.on(r=>{ rec = r; paintHead(); paintPairs(); if(run.status === "ready") status.say(readyLine()); rc.paint(); });
  return {
    pause(reason){ run.pause(reason); },
    dispose(){ off(); run.pause("dispose"); chart.destroy(); },
    getState: ()=> ({step, status: run.status, trainLoss, valLoss, d}),
    setState: s=>{
      // only an unfinished run comes back from the last visit; a finished one comes from the model record
      if(!s || s.status === "done" || !Number.isInteger(s.step) || s.step <= 0 || s.step > SPEC.total || !Array.isArray(s.trainLoss) || !Array.isArray(s.valLoss)) return;
      step = s.step; trainLoss = s.trainLoss; valLoss = s.valLoss; d = Number.isFinite(s.d) ? s.d : 0;
      for(let i = 0; i < step; i++) rnd(); rnd();
      run.setPosition(step, "paused"); refresh(); status.say(describe("paused", step));
    },
  };
}

/* ============================================================
   19) MISC SMALL WIDGETS: project setup / base models / dataset pickers / mix / chat
   ============================================================ */
/* ---- Part III shared pieces (Package D): every tool in the workbench is built from these ---- */
// The honesty line at the top of every Part III tool (round3 uiux D-UX3). It must say "Simulated".
// curve: the page draws a training curve, so say plainly that it is an illustration (review 2026-12 EXP-01).
function modeStrip(curve){
  return h("p",{class:"mode-strip", "data-testid":"mode-strip"},
    h("span",{class:"mode-badge"}, "Simulated"),
    h("span",{}, curve
      ? "The settings match the course’s recipe; the curve is an illustration, not a recorded run. No model trains on this page."
      : "No model runs on this page."));
}
// One status line per tool: it says the last change in words (uiux R3).
function toolStatus(first){
  const el = h("p",{class:"tool-status", role:"status", "data-testid":"status"}, first || "");
  return {el, say(t){ el.textContent = t; }};
}
// A stats row with dividers: label over value, the same look as the run control's row.
function statsRow(cells){
  const row = h("div",{class:"rc-stats tool-stats"}), vals = {};
  cells.forEach(([key, label])=>{ const v = h("span",{class:"rc-v"}); vals[key] = v; row.appendChild(h("div",{class:"rc-cell"}, h("span",{class:"rc-k"}, label), v)); });
  return {el: row, set(key, text){ if(vals[key].textContent !== text) vals[key].textContent = text; }, vals};
}
// A number that eases to its new value over 240 ms (uiux R4); it jumps under reduced motion.
function easeNumber(el, to, fmt){
  const from = Number.isFinite(el.__n) ? el.__n : to;
  el.__n = to; cancelAnimationFrame(el.__raf);
  if(from === to || (DIY.reduced && DIY.reduced.matches)){ el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const tick = now=>{ const u = Math.min(1, (now - t0)/240), e = 1 - Math.pow(1 - u, 3);
    el.textContent = fmt(from + (to - from)*e); if(u < 1) el.__raf = requestAnimationFrame(tick); else el.textContent = fmt(to); };
  el.__raf = requestAnimationFrame(tick);
}
// An inline question inside the tool (never a dialog): "Change and clear" / "Keep current".
function inlineConfirm(host, text, yesLabel, noLabel, onYes, onNo){
  host.replaceChildren(h("p",{}, text),
    h("button",{type:"button", class:"btn sm", onclick:()=>{ host.hidden = true; onYes(); }}, yesLabel),
    h("button",{type:"button", class:"btn secondary sm", onclick:()=>{ host.hidden = true; if(onNo) onNo(); }}, noLabel));
  host.hidden = false;
  host.querySelector("button.secondary").focus();
}
const CLEAR_WARNING = "starts a new model. Your simulated checkpoints will be cleared.";
// The empty state a tool shows until the run it needs exists (uiux D-UX4): what is missing, why, and two ways on.
function emptyState(n){
  const M = DIY.model;
  const second = n.secondary
    ? h("button",{type:"button", class:"btn secondary", onclick: n.secondary.action}, n.secondary.label)
    : h("button",{type:"button", class:"btn secondary", onclick:()=> M.useSample(n.stage)}, "Use a sample checkpoint");
  return h("div",{class:"empty-state", "data-testid":"empty-state"},
    h("span",{class:"empty-glyph", "aria-hidden":"true"}),
    h("h3",{class:"empty-title"}, n.title),
    h("p",{class:"empty-body"}, n.body),
    h("div",{class:"btnrow empty-actions"}, h("a",{class:"btn", href: n.primary.href}, n.primary.label), second));
}
// A tool that needs an earlier run: the empty state stands in until the record has that run, then the tool is
// built in its place (and taken down again if the run is cleared). need(rec) returns null or an emptyState spec.
function gated(container, need, build){
  const M = DIY.model;
  const host = h("div",{class:"gate"});
  container.appendChild(host);
  // one status line that outlives the swap, so "Use a sample checkpoint" (or a cleared run) is announced
  const say = liveLine(container);
  let inst = null, shown = null, saved = null;
  function paint(rec){
    const n = need(rec), key = n ? "empty:" + n.title : "tool";
    if(key === shown) return;
    if(shown !== null) say(n ? n.title + "." : "The checkpoint is ready, and the tool is shown.");
    const hadFocus = host.contains(document.activeElement);
    if(inst && inst.dispose) inst.dispose();
    inst = null; host.replaceChildren(); shown = key;
    if(n) host.appendChild(emptyState(n));
    else { inst = build(host) || {}; if(saved && inst.setState){ inst.setState(saved); saved = null; } }
    if(hadFocus){ const f = host.querySelector("button:not([disabled]), a[href], input:not([disabled])"); if(f) f.focus({preventScroll: true}); }
  }
  const off = M.on(paint);
  paint(M.get());
  return {
    pause(r){ if(inst && inst.pause) inst.pause(r); },
    resize(w){ if(inst && inst.resize) inst.resize(w); },
    getState: ()=> inst && inst.getState ? inst.getState() : null,
    setState(s){ if(inst && inst.setState) inst.setState(s); else saved = s; },
    dispose(){ off(); if(inst && inst.dispose) inst.dispose(); },
  };
}
// a model's own run exists (an imported base has nothing of the learner's to lose)
const hasOwnRuns = rec=> !!(rec.runs.base && !rec.runs.base.imported);

function mountProjectSetup(container){
  const M = DIY.model;
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(modeStrip());
  // (its one-line note became the card's Try / Notice)
  const HEADS = [1,2,4,8]; // each divides every width on offer
  const DEFAULTS = M.DEFAULT_SHAPE;
  let state = {...M.get().shape};
  const HINTS = {
    blocks: "How many transformer blocks each token passes through.",
    width: "How many numbers describe each token.",
    heads: "Heads split the width; the parameter count stays the same.",
    context: "How many tokens the model can look back over. Attention work grows with the square of this number.",
  };
  const spec = [["blocks","Transformer blocks",2,16,1],["width","Width",64,512,32],["heads","Attention heads",0,3,1],["context","Context length",128,2048,128]];
  const importedNote = h("p",{class:"tool-note", hidden:""}, "Imported base models keep their own shape.");
  const confirmBox = h("div",{class:"inline-confirm", hidden:""});
  const controls = h("div",{class:"setup-fields"});
  const fields = spec.map(([key, label, min, max, step])=>{
    const val = h("span",{class:"setup-val"}, String(state[key]));
    const toSlider = v=> key === "heads" ? HEADS.indexOf(v) : v, fromSlider = v=> key === "heads" ? HEADS[v] : v;
    const slider = h("input",{type:"range", min, max, step, value: toSlider(state[key]), id: `ps-${key}`, "aria-describedby": `ps-${key}-hint`,
      "aria-valuetext": String(state[key]),
      oninput: e=> ask({[key]: fromSlider(parseInt(e.target.value))}, key)});
    controls.appendChild(h("div",{class:"setup-field"}, h("label",{for: `ps-${key}`}, label, val), slider, h("p",{class:"setup-hint", id: `ps-${key}-hint`}, HINTS[key])));
    return {key, val, slider, toSlider};
  });
  body.append(importedNote, controls, confirmBox);
  const stats = statsRow([["params","Parameters"],["disk","On disk"],["head","Per head"],["run","Run"]]);
  body.appendChild(stats.el);
  const preview = h("p",{class:"setup-preview"});
  body.appendChild(preview);
  // the four reserved tokens with what each one does, in plain sight (never only in a tooltip)
  body.appendChild(h("div",{class:"setup-sub"},"Reserved chat tokens"));
  body.appendChild(h("dl",{class:"token-list"}, [["<|system|>","Opens the standing instructions for the whole conversation."],["<|user|>","Opens the person’s turn."],["<|assistant|>","Opens the model’s reply."],["<|end|>","Closes a turn, so the model knows to stop."]]
    .map(([t, d])=> [h("dt",{}, h("code",{class:"tok-special"}, t)), h("dd",{}, d)])));
  body.appendChild(h("p",{class:"hint-text"},"Each gets a dedicated ID that ordinary text can never produce."));
  const status = toolStatus();
  const resetBtn = h("button",{type:"button", class:"btn secondary", onclick:()=> ask({...DEFAULTS}, null, "Back to the default shape.")}, "Reset to default");
  body.appendChild(h("div",{class:"btnrow"}, resetBtn));
  body.appendChild(status.el);

  const fmtM = n=> M.fmtParams(n), fmtTok = n=> "≈" + Math.round(n/1e6).toLocaleString("en-US") + "M tokens";
  function paint(){
    const rec = M.get(), imported = rec.base !== "own";
    fields.forEach(f=>{ f.slider.value = f.toSlider(state[f.key]); f.val.textContent = String(state[f.key]); f.slider.setAttribute("aria-valuetext", String(state[f.key])); f.slider.disabled = imported; });
    resetBtn.disabled = imported;
    importedNote.hidden = !imported;
    const m = modelMath(state);
    easeNumber(stats.vals.params, imported ? M.params(rec) : m.params, fmtM);
    stats.set("disk", `${Math.round((imported ? M.params(rec) : m.params)*2/1e6)} MB`);
    stats.set("head", String(state.width/state.heads));
    stats.set("run", fmtTok(m.plannedTokens));
    const st = M.status(rec);
    preview.textContent = `${rec.name} · ${st.state === "new" ? "not trained yet" : st.line.toLowerCase().replace(/ · .*/, "")}`;
  }
  // a change of shape: asked about first when simulated checkpoints would be cleared
  function ask(patch, key, said){
    const rec = M.get(), next = {...state, ...patch};
    const apply = ()=>{
      state = next;
      M.update({shape: state, touched: true});
      const m = modelMath(state);
      status.say(said || (key === "heads" ? `${state.heads} heads of ${state.width/state.heads} numbers each. Saved as your model's shape.`
        : key === "context" ? `Context ${state.context.toLocaleString("en-US")} tokens: a run reads ${fmtTok(m.plannedTokens)}. Saved as your model's shape.`
        : `${key === "width" ? `Width ${state.width}` : `${state.blocks} blocks`}: ${fmtM(m.params)} parameters. Saved as your model's shape.`));
      paint();
    };
    if(hasOwnRuns(rec) && M.changesModel({shape: next}, rec)){
      paint();   // the slider goes back to the saved value while the question is open
      inlineConfirm(confirmBox, `Changing the shape ${CLEAR_WARNING}`, "Change and clear", "Keep current", apply, ()=>{ status.say("Kept your current shape."); (key ? fields.find(f=> f.key === key).slider : resetBtn).focus(); });
    } else apply();
  }
  const off = M.on(rec=>{ state = {...rec.shape}; paint(); });   // the sidebar's reset, another tab, a base model picked elsewhere
  paint();
  return { dispose(){ off(); } };
}
// A catalog: one fieldset of radio cards (native radios, so arrow keys and screen readers work as expected).
// options: {value, label, size, note, tag, dot (px), appOnly: "line"}; an appOnly row can't be chosen here.
function radioCards(o){
  const fs = h("fieldset",{class:"radio-cards"}, h("legend",{}, o.legend));
  const inputs = {};
  o.options.forEach(opt=>{
    const text = h("span",{class:"rcard-text"},
      h("span",{class:"rcard-name"}, opt.label, opt.size ? h("span",{class:"rcard-size"}, opt.size) : null, opt.tag ? h("span",{class:"rcard-tag"}, opt.tag) : null),
      h("span",{class:"rcard-note"}, opt.note));
    if(opt.appOnly){
      text.appendChild(h("span",{class:"rcard-app"}, h("strong",{}, "In the Windows app (planned)"), " ", opt.appOnly));
      fs.appendChild(h("div",{class:"radio-card app-only"}, h("span",{class:"rcard-mark", "aria-hidden":"true"}), text));
      return;
    }
    const input = h("input",{type:"radio", name: o.name, value: opt.value});
    input.checked = opt.value === o.value;
    input.addEventListener("change", ()=>{ if(input.checked) o.onPick(opt.value, opt); });
    inputs[opt.value] = input;
    fs.appendChild(h("label",{class:"radio-card"}, input, h("span",{class:"rcard-mark", "aria-hidden":"true"}),
      opt.dot ? h("span",{class:"rcard-dotbox", "aria-hidden":"true"}, h("span",{class:"rcard-dot", style:`width:${opt.dot}px;height:${opt.dot}px;`})) : null,
      text, h("span",{class:"rcard-picked", "aria-hidden":"true"}, "Selected")));
  });
  return {el: fs, set(v){ Object.entries(inputs).forEach(([k, i])=>{ i.checked = k === v; }); }, focus(v){ if(inputs[v]) inputs[v].focus(); }};
}

function mountBaseModels(container){
  const M = DIY.model;
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(modeStrip());
  // sizes as the chapter states them; the dot grows with the logarithm of the size, yours the smallest
  const dot = n=> Math.round(8 + 6*Math.log10(Math.max(n, 9e6)/9e6));
  const own = M.get().base === "own" ? M.params() : modelMath(M.get().shape).params;
  const options = [
    {value:"own", label:"Train your own", size:`${M.fmtParams(own)} params`, tag:"Recommended for this course", note:"Pre-train from random weights, using the recipe in this course.", dot: dot(own)},
    {value:"supra-50m", label:"Supra 50M", size:"50M params", note:"Smallest, with the shortest context. The least memory during fine-tuning.", dot: dot(50e6)},
    {value:"smollm2-135m", label:"SmolLM2 135M", size:"135M params", note:"It already writes fluent English, and keeps every later chapter reasonably fast.", dot: dot(135e6)},
    {value:"qwen2.5-0.5b", label:"Qwen2.5 0.5B", size:"500M params", note:"A much larger vocabulary, with dedicated tokens for dozens of languages.", dot: dot(500e6)},
  ];
  const band = h("p",{class:"tool-note", hidden:""}, "Starting from a base model skips project setup and pre-training. Its shape and tokenizer replace yours.");
  const confirmBox = h("div",{class:"inline-confirm", hidden:""});
  const status = toolStatus();
  const pick = v=>{
    const rec = M.get(), label = M.BASES[v].label;
    const apply = ()=>{
      M.update({base: v, touched: true});
      status.say(v === "own" ? "Base model: Train your own. Project setup and pre-training are yours again." : `Base model: ${label} (simulated import).`);
    };
    if(hasOwnRuns(rec) && M.changesModel({base: v}, rec)){
      cards.set(rec.base);
      inlineConfirm(confirmBox, `Changing the base model ${CLEAR_WARNING}`, "Change and clear", "Keep current", ()=>{ apply(); cards.focus(v); }, ()=>{ status.say("Kept your current base model."); cards.focus(rec.base); });
    } else apply();
  };
  const cards = radioCards({legend:"Model catalog", name:"base-model", options, value: M.get().base, onPick: pick});
  const resetBtn = h("button",{type:"button", class:"btn secondary", onclick:()=>{ if(M.get().base !== "own") pick("own"); status.say("Back to Train your own."); }}, "Reset");
  body.append(band, confirmBox, cards.el, h("div",{class:"btnrow"}, resetBtn), status.el);
  const paint = rec=>{ cards.set(rec.base); band.hidden = rec.base === "own"; };
  const off = M.on(paint);
  paint(M.get());
  return { dispose(){ off(); } };
}

// What each pre-training set reads like. These are short samples in each set's style, written for this page
// (no excerpt of the real corpora ships with the site), and the panel says so.
const DATA_PREVIEWS = {
  "tinystories-2": "Once upon a time there was a little fox named Tibo. Tibo liked to hop in the tall grass.\nOne day he found a shiny blue stone by the river. \"What a pretty stone,\" said Tibo.\nHe showed it to his friend, a small gray bird. The bird sang a happy song.\nThey put the stone on a log so everyone could see it. Then they played until the sun went down.",
  "cosmopedia-100k": "Why does the Moon seem to change shape? It doesn't. Half of the Moon is always lit by the Sun, and what changes is how much of that half we can see from Earth.\nFlatbread needs only flour, water and salt. Knead the dough until it feels smooth, then let it rest before it meets the hot pan.\nIn a market, a price is a signal. When many people want the same thing, its price tends to rise, and sellers bring more of it.",
};
function mountDatasetPicker(container){
  const M = DIY.model;
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(modeStrip());
  const options = [
    {value:"tinystories-2", label:"TinyStories 2", tag:"Recommended first run", note:"A substantial, coherent corpus for a first run."},
    {value:"cosmopedia-100k", label:"Cosmopedia-100k", note:"More subjects and writing styles, without a bigger download."},
    {value:"own-text", label:"Your own text", note:"A plain-text file, or a folder of .txt and .md files.",
     appOnly:"Bringing your own files is planned for the Windows app. Here, you pick from the two catalog sets."},
  ];
  const confirmBox = h("div",{class:"inline-confirm", hidden:""});
  const status = toolStatus();
  const preview = h("pre",{class:"data-preview", tabindex:"0", "aria-label":"A sample of what your model will read"});
  const pick = v=>{
    const rec = M.get();
    const apply = ()=>{ M.update({data: v, touched: true}); status.say(`Pre-training data: ${M.DATA[v].label}.`); };
    if(hasOwnRuns(rec) && M.changesModel({data: v}, rec)){
      cards.set(rec.data);
      inlineConfirm(confirmBox, `Changing the pre-training data ${CLEAR_WARNING}`, "Change and clear", "Keep current", ()=>{ apply(); cards.focus(v); }, ()=>{ status.say("Kept your current data."); cards.focus(rec.data); });
    } else apply();
  };
  const cards = radioCards({legend:"Dataset catalog", name:"pretrain-data", options, value: M.get().data, onPick: pick});
  const resetBtn = h("button",{type:"button", class:"btn secondary", onclick:()=>{ if(M.get().data !== "tinystories-2") pick("tinystories-2"); status.say("Back to TinyStories 2."); }}, "Reset");
  body.append(confirmBox, cards.el,
    h("div",{class:"setup-sub data-preview-k"}, "What your model will read"), preview,
    h("p",{class:"hint-text"}, "A short sample in this dataset's style, written for this page."),
    h("div",{class:"btnrow"}, resetBtn), status.el);
  const paint = rec=>{ cards.set(rec.data); preview.textContent = DATA_PREVIEWS[rec.data]; };
  const off = M.on(paint);
  paint(M.get());
  return { dispose(){ off(); } };
}
// One example row per fine-tuning set, in that set's style. Written for this page (no excerpt of the real sets
// ships with the site); the tool says so under the example.
const FT_EXAMPLES = {
  "everyday-2k":    ["Hi! Any ideas for a quick lunch?", "Sure. A wrap with hummus, spinach and leftover chicken takes about five minutes."],
  "no-robots":      ["Write a two-line poem about a lighthouse.", "It stands alone and keeps its light,\nso ships can find their way at night."],
  "dolly-15k":      ["Summarize: the bakery opens at 7, closes at 3, and is closed on Mondays.", "Open 7 to 3, every day except Monday."],
  "ultrachat-200k": ["How does a vaccine train the immune system?", "It shows the immune system a harmless piece of a germ, so the body learns to recognize it and responds faster if the real germ ever shows up."],
  "mix":            ["who's bringing the cake on sunday", "me!! chocolate this time, no arguments"],
};
function mountMixDatasets(container){
  const M = DIY.model;
  const VOICE = 200, GENERAL = 5000;
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(modeStrip());
  const status = toolStatus();
  const confirmBox = h("div",{class:"inline-confirm", hidden:""});
  const cardsHost = h("div");
  const example = h("div",{class:"ft-example"});
  body.append(confirmBox, cardsHost,
    h("div",{class:"setup-sub data-preview-k"}, "Example training row"), example,
    h("p",{class:"hint-text"}, "Assistant turns are the learning targets. Example written for this page, in this set's style."));

  // ---- the mix panel (closed until asked for) ----
  let share = M.get().sftMix, open = false;
  const mixBtn = h("button",{type:"button", class:"btn secondary", "aria-expanded":"false", "aria-controls":"ft-mix"}, "Mix with another set");
  const val = h("span",{class:"setup-val"});
  const slider = h("input",{type:"range", min:5, max:95, step:5, value: share, "aria-label":"Share from the voice set"});
  const bar = h("div",{class:"mix-bar"});
  const stats = statsRow([["voice","Voice"], ["general","General"], ["total","In the mix"]]);
  const limit = h("p",{class:"mix-limit"});
  const createBtn = h("button",{type:"button", class:"btn"}, "Create mix (simulated)");
  const panel = h("div",{class:"ft-mix", id:"ft-mix", hidden:""},
    h("p",{class:"run-pairs-k"}, "Two sources: ", h("span",{class:"ft-src"}, "Voice set · 200 rows"), " and ", h("span",{class:"ft-src"}, "General set · 5,000 rows")),
    h("div",{class:"ctrl"}, h("label",{}, "Share from the voice set", val), slider), bar, stats.el, limit, h("div",{class:"btnrow"}, createBtn));
  const resetBtn = h("button",{type:"button", class:"btn secondary"}, "Reset");
  body.append(h("div",{class:"btnrow"}, mixBtn, resetBtn), panel, status.el);

  const counts = ()=>{ const s = share/100, total = Math.min(VOICE/s, GENERAL/(1 - s)); const a = Math.round(total*s), b = Math.round(total*(1 - s)); return {a, b}; };
  function paintMix(){
    const {a, b} = counts(), s = share/100;
    val.textContent = share + "%";
    bar.replaceChildren(
      h("div",{class:"mix-a", style:`flex:${a}`}, s >= 0.22 ? `voice ${a.toLocaleString("en-US")}` : ""),
      h("div",{class:"mix-b", style:`flex:${b}`}, 1 - s >= 0.22 ? `general ${b.toLocaleString("en-US")}` : ""));
    stats.set("voice", `${a.toLocaleString("en-US")} of ${VOICE}`);
    stats.set("general", `${b.toLocaleString("en-US")} of ${GENERAL.toLocaleString("en-US")}`);
    stats.set("total", (a + b).toLocaleString("en-US"));
    limit.textContent = a >= VOICE ? `Limited by the voice set: all ${VOICE} rows are used.` : `Limited by the general set: all ${GENERAL.toLocaleString("en-US")} rows are used.`;
  }
  function setOpen(o){ open = o; panel.hidden = !o; mixBtn.setAttribute("aria-expanded", String(o)); mixBtn.textContent = o ? "Close the mix" : "Mix with another set"; }
  mixBtn.addEventListener("click", ()=>{ setOpen(!open); if(open){ slider.focus(); status.say("Mixing the voice set with the general set."); } });
  slider.addEventListener("input", ()=>{ share = +slider.value; paintMix(); });

  // ---- choosing: a new fine-tuning set clears a fine-tuned checkpoint (asked first) ----
  function choose(patch, said){
    const rec = M.get();
    const apply = ()=>{ M.update({...patch, touched: true}); if(rec.runs.sft) M.setRun("sft", null); status.say(said()); };
    if(rec.runs.sft && (patch.ftData !== (rec.ftData || M.FT_DEFAULT) || (patch.ftData === "mix" && patch.sftMix !== rec.sftMix))){
      paint(rec);
      inlineConfirm(confirmBox, "Changing the fine-tuning data clears your fine-tuned checkpoints.", "Change and clear", "Keep current", apply, ()=> status.say("Kept your current fine-tuning data."));
    } else apply();
  }
  createBtn.addEventListener("click", ()=> choose({ftData: "mix", sftMix: share, mixed: true}, ()=> `Created ${M.ftLabel()} (simulated). It's selected for fine-tuning.`));
  resetBtn.addEventListener("click", ()=>{
    share = 50; slider.value = 50; paintMix(); setOpen(false);
    choose({ftData: M.FT_DEFAULT, sftMix: 50, mixed: false}, ()=> "Back to Everyday Conversations 2k.");
  });

  let cards = null, cardsKey = "";
  function paint(rec){
    const cur = rec.ftData || M.FT_DEFAULT;
    const opts = Object.entries(M.FT_DATA).map(([value, x], i)=> ({value, label: x.label, size: x.rows, note: x.note, tag: i === 0 ? "Recommended" : null}));
    if(rec.mixed) opts.push({value: "mix", label: `Mix: voice ${rec.sftMix}% + general`, size: "made here", note: "Your mix of the voice set and the general set (simulated)."});
    const key = opts.map(o=> o.value + o.label).join("|");
    if(key !== cardsKey){
      cardsKey = key;
      cards = radioCards({legend: "Fine-tuning catalog", name: "ft-data", options: opts, value: cur,
        onPick: v=> choose(v === "mix" ? {ftData: "mix"} : {ftData: v}, ()=> `Fine-tuning data: ${M.ftLabel()}.`)});
      cardsHost.replaceChildren(cards.el);
    }
    cards.set(cur);
    const [u, a] = FT_EXAMPLES[cur];
    example.replaceChildren(h("div",{class:"ft-bubble user"}, h("span",{class:"rc-k"}, "user"), h("p",{}, u)),
      h("div",{class:"ft-bubble assistant"}, h("span",{class:"rc-k"}, "assistant"), h("p",{}, a)));
  }
  const off = M.on(paint);
  paint(M.get()); paintMix();
  return {
    dispose(){ off(); },
    getState: ()=> ({share, open}),
    setState(st){ if(st && Number.isInteger(st.share) && st.share >= 5 && st.share <= 95){ share = st.share; slider.value = share; paintMix(); } if(st && st.open) setOpen(true); },
  };
}
// The chat's three prompts and one scripted reply per checkpoint (shared with the SFT card's before and after).
const CHAT_PROMPTS = ["What is a token?", "Write a haiku about rain.", "Tell me a joke."];
const CHAT_SCRIPTS = {
  base: [
    {text:"\"What is a token?\" asked the little robot. The owl blinked twice and said that nobody in the forest had ever counted one, so the robot packed a lantern and set off at dawn to", verdict:"Kept writing",
     why:"a base model has no idea whose turn it is, so it continued the text as a story."},
    {text:"rain on the roof and the rain on the roof and the rain on the roof and the rain on the", verdict:"Repetition loop",
     why:"It fell into a low-entropy cycle and repeats the same short phrase."},
    {text:"Tell me a joke about cats. Tell me a joke about dogs. Tell me a joke about", verdict:"Repetition loop",
     why:"It continued the pattern of your message instead of answering it."},
  ],
  sft: [
    {text:"A token is a small piece of text, like a word or part of a word. <|user|> What is a byte?", verdict:"Ran past its turn",
     why:"It has seen the role markers but hasn't firmly learned that <|end|> means stop, so it wrote the next one itself. The shell cut the reply off there."},
    {text:"Rain falls on the roof.\nGray clouds hum a quiet song.\nThe kettle blinks twice.", verdict:"Low sampled-token probability",
     why:"\u201ckettle blinks\u201d came from unlikely tokens that slipped through the sampler: they had low probability even after filtering."},
    {text:"Why did the cat sit on the computer? To keep an eye on the mouse.", verdict:"Ended cleanly",
     why:"It produced <|end|> and stopped at the end of its turn."},
  ],
  dpo: [
    {text:"A token is a small piece of text: a whole word, part of a word or a punctuation mark. \"cat\" might be one token; \"unbelievable\" might be three.", verdict:"Ended cleanly",
     why:"Same shape as SFT, nudged toward the fuller, clearer replies your preference picks favored."},
    {text:"Rain taps on the roof.\nGray clouds hum a quiet song.\nPuddles hold the sky.", verdict:"Ended cleanly",
     why:"It produced <|end|> and stopped at the end of its turn."},
    {text:"Why did the cat sit on the computer? To keep an eye on the mouse.", verdict:"Ended cleanly",
     why:"Same joke as SFT. A handful of preference pairs changes a model a little, not a lot."},
  ],
};

function mountChatDemo(container){
  // Scripted replies (no model runs in the browser): each checkpoint of the learner's model answers the way the
  // chapter describes it, every reply carries a verdict, and the transcript shows the raw string the model reads.
  const M = DIY.model;
  const body = h("div",{class:"pg-body"});
  container.appendChild(body);
  body.appendChild(modeStrip());
  const SYSTEM = "You are a helpful assistant. Answer the user clearly and concisely.";
  const STAGES = [["base","Base","Base"], ["sft","Fine-tuned","Fine-tuned"], ["dpo","Preference-tuned","Pref-tuned"]];
  const LABEL = Object.fromEntries(STAGES.map(([k, l])=> [k, l]));
  const TOKEN_MS = 35;
  let rec = M.get();
  const latest = r=> r.runs.dpo ? "dpo" : r.runs.sft ? "sft" : "base";
  let stage = latest(rec), busy = false, timer = 0, showT = false;
  const msgs = [];            // [role, text, meta] as shown in the log
  const turns = [];           // [role, text, ended] for the transcript; ended=false means no <|end|> after it
  let pendingCue = false;     // the shell has added <|assistant|> and the model is writing

  // ---- header: the model's name and the checkpoint stepper ----
  const nameEl = h("span",{class:"chat-name"});
  const seg = h("div",{class:"seg chat-steps", role:"tablist", "aria-label":"Checkpoint"});
  const segBtns = STAGES.map(([k, long, short])=>{
    const tag = h("span",{class:"chat-step-tag"});
    const b = h("button",{type:"button", role:"tab", "data-multiline":"", class:"chat-step", onclick:()=>{ if(k === stage) return; switchTo(k); }},
      h("span",{class:"chat-step-long"}, long), h("span",{class:"chat-step-short", "aria-hidden":"true"}, short), tag);
    b.dataset.k = k; seg.appendChild(b); return {b, tag};
  });
  const transcriptBtn = h("button",{type:"button", class:"btn secondary sm chat-transcript-btn", "aria-expanded":"false", "aria-controls":"chat-sheet"}, "Show transcript");
  const newBtn = h("button",{type:"button", class:"btn secondary sm", onclick:()=>{ newChat(); status.say("New chat."); }}, "New chat");
  body.append(h("div",{class:"chat-head"}, h("span",{class:"rc-k"}, "Chatting with"), nameEl), seg, h("div",{class:"btnrow chat-actions"}, transcriptBtn, newBtn));

  // ---- the log, the prompts, the composer ----
  const sysChip = h("p",{class:"chat-system"}, h("span",{class:"rc-k"}, "system"), " ", SYSTEM);
  const log = h("div",{class:"chat-log", role:"log", "aria-live":"polite", tabindex:"0", "aria-label":"Conversation"});
  const sheetText = h("pre",{class:"chat-transcript"});
  const meterFill = h("span",{class:"chat-meter-fill"}), meterText = h("span",{class:"chat-meter-text"});
  const sheet = h("div",{class:"chat-sheet", id:"chat-sheet"}, h("span",{class:"chat-sheet-k"}, "Transcript"), sheetText,
    h("div",{class:"chat-meter"}, meterText, h("span",{class:"chat-meter-track"}, meterFill)));
  // replies follow the bottom only while the reader is there (within 40px); scrolled up, a pill offers the jump (mobile D-MOB-3)
  let atBottom = true;
  const newPill = h("button",{type:"button", class:"chat-new-pill", hidden:"", onclick:()=>{ atBottom = true; keepInView(true); }}, "↓ New reply");
  log.addEventListener("scroll", ()=>{
    atBottom = log.scrollHeight - log.scrollTop - log.clientHeight <= 40;
    if(atBottom) newPill.hidden = true;
  }, {passive:true});
  const main = h("div",{class:"chat-main"}, h("div",{class:"chat-col"}, sysChip, log, newPill), sheet);
  body.appendChild(main);
  const prompts = h("div",{class:"chat-prompts"}, CHAT_PROMPTS.map((q, i)=> h("button",{type:"button", class:"btn secondary chat-prompt", onclick:()=> ask(i)}, q)));
  // no disabled text field: one honest line instead (review 2026-12 UX-01)
  body.append(prompts, h("p",{class:"hint-text chat-why", id:"chat-why"}, "Replies are scripted. Free-form chat needs a trained model."));
  const status = toolStatus();
  body.appendChild(status.el);

  transcriptBtn.addEventListener("click", ()=>{ showT = !showT; paintSheet(); });
  function paintSheet(){
    main.classList.toggle("show-sheet", showT);
    transcriptBtn.setAttribute("aria-expanded", String(showT));
    transcriptBtn.textContent = showT ? "Hide transcript" : "Show transcript";
    log.scrollTop = log.scrollHeight;   // the log may have changed width: keep the newest reply in view
    sheetText.scrollTop = sheetText.scrollHeight;
  }
  function paintSteps(){
    nameEl.textContent = rec.name;
    STAGES.forEach(([k], i)=>{
      const r = rec.runs[k], on = k === stage, {b, tag} = segBtns[i];
      b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on));
      b.classList.toggle("untrained", !r);
      tag.textContent = !r ? "not trained yet" : r.imported ? "imported, simulated" : r.sample ? "sample" : "simulated";
    });
    const ready = !!rec.runs[stage];
    prompts.hidden = !ready;
    if(!ready && !busy) showEmpty();
    // a run just arrived (e.g. "Use a sample checkpoint"): swap the stale empty state for a fresh chat, prompts first
    else if(ready && !busy && log.querySelector(".empty-state")){
      showEmpty();
      const first = prompts.querySelector("button"); if(first && (log.contains(document.activeElement) || document.activeElement === document.body)) first.focus({preventScroll:true});
    }
  }
  function showEmpty(){
    let n = M.needs("chat-" + stage, rec);
    // one press readies all three stages, so the side-by-side Try works at once (UX-02)
    if(n) n = {...n, secondary: {label: "Use sample checkpoints for all three", action: ()=> M.useSample("dpo")}};
    log.replaceChildren(n ? emptyState(n) : h("p",{class:"chat-hint"}, `New chat with ${LABEL[stage]} (simulated). Pick a prompt.`));
    log.classList.toggle("is-empty", !!n);
  }

  // ---- the transcript: the raw string the model reads ----
  function transcriptString(){
    let t = `<|system|>\n${SYSTEM}<|end|>`;
    turns.forEach(([role, text, ended])=>{ t += `\n<|${role}|>\n${text}` + (ended ? "<|end|>" : ""); });
    if(pendingCue) t += "\n<|assistant|>\n";
    return t;
  }
  function paintTranscript(){
    const t = transcriptString();
    const esc = x=> x.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    sheetText.innerHTML = esc(t).replace(/&lt;\|(system|user|assistant|end)\|&gt;/g, (m, k)=> `<span class="tok-special tok-${k}">${m}</span>`);
    sheetText.scrollTop = sheetText.scrollHeight;
    const n = Math.ceil(t.length/4), max = rec.shape.context;
    meterText.textContent = `Context ≈ ${n} / ${max} tok`;
    meterFill.style.width = `${Math.min(100, n/max*100)}%`;
  }

  // ---- talking ----
  function bubble(role, text, meta){
    if(log.querySelector(".chat-hint, .empty-state")) log.replaceChildren();
    log.classList.remove("is-empty");
    const p = h("p",{class:"chat-text"}, text);
    const el = h("div",{class:"chat-msg " + role}, p);
    if(meta && meta.verdict) el.appendChild(h("p",{class:"chat-verdict"}, `${LABEL[meta.stage]} · ${meta.verdict}: ${meta.why}`));
    log.appendChild(el);
    return {el, p};
  }
  // force: the reader just acted (a prompt, the pill), so jump to the newest line and bring the log on screen
  function keepInView(force){
    if(!force && !atBottom){ newPill.hidden = false; return; }
    log.scrollTop = log.scrollHeight; atBottom = true; newPill.hidden = true;
    if(!force) return;
    const r = log.getBoundingClientRect();
    if(r.bottom > innerHeight || r.top < 0) log.scrollIntoView({block: "nearest", behavior: DIY.reduced && DIY.reduced.matches ? "auto" : "smooth"});
  }
  // one conversation across stages (review 2026-12 UX-02): each reply is labeled with its stage, so switching only
  // changes who answers next. "New chat" is the only thing that clears. A stage with no run yet shows its empty state.
  function switchTo(k, quiet){
    stage = k;
    if(!rec.runs[k]){ newChat(); paintSteps(); if(!quiet) status.say(`Switched to ${LABEL[k]}.`); return; }
    paintSteps();
    if(!quiet) status.say(`Switched to ${LABEL[k]}. The next reply comes from ${LABEL[k]}.`);
  }
  let queue = [];
  function askAll(i){
    const order = STAGES.map(([k])=> k).filter(k=> rec.runs[k]);
    const asked = msgs.filter(m=> m[0] === "assistant" && m[2] && m[2].q === i).map(m=> m[2].stage);
    queue = order.filter(k=> !asked.includes(k));
    const next = queue.shift(); if(next) ask(i, next);
  }
  function ask(i, at){
    if(busy) return;
    if(at && at !== stage) switchTo(at, true);
    if(!rec.runs[stage]) return;
    const q = CHAT_PROMPTS[i], r = CHAT_SCRIPTS[stage][i];
    busy = true; body.classList.add("busy");
    log.setAttribute("aria-busy", "true");   // a screen reader hears the reply once, whole, not word by word
    log.querySelectorAll(".chat-again").forEach(x=> x.remove());
    bubble("user", q); msgs.push(["user", q, null]); turns.push(["user", q, true]);
    pendingCue = true; paintTranscript();
    // what the reader sees: base replies run to the token limit; a reply that wrote the next role marker is cut there
    const cut = r.text.indexOf("<|user|>");
    const shown = cut >= 0 ? r.text.slice(0, cut).trim() : r.text;
    const tail = stage === "base" ? " … (cut off at the token limit)" : cut >= 0 ? " … (the shell cut it at <|user|>)" : "";
    const meta = {...r, stage, q: i};
    const typing = h("div",{class:"chat-msg assistant typing", "aria-label":"Writing"}, h("span"), h("span"), h("span"));
    log.appendChild(typing); atBottom = true; keepInView(true);
    const finish = ()=>{
      const {el, p} = bubble("assistant", shown, meta);
      if(tail) p.appendChild(h("span",{class:"chat-cut"}, tail));
      msgs.push(["assistant", shown, {...meta, tail}]);
      // base never writes <|end|>; a reply that ran past its turn wrote the marker itself
      turns.push(["assistant", r.text, stage !== "base" && cut < 0]);
      pendingCue = false; paintTranscript();
      busy = false; body.classList.remove("busy"); log.setAttribute("aria-busy", "false");
      keepInView();
      status.say(`${LABEL[stage]} · ${r.verdict}.`);
      if(queue.length){ const next = queue.shift(); timer = setTimeout(()=>{ if(alive(body)) ask(i, next); }, 400); }
      else addAgain(i);
    };
    if(DIY.reduced && DIY.reduced.matches){ typing.remove(); finish(); return; }
    timer = setTimeout(()=>{
      if(!alive(body)) return;
      typing.remove();
      const {el, p} = bubble("assistant", "", null);
      const words = shown.match(/\s*\S+/g) || [];
      let k = 0;
      const tick = ()=>{
        if(!alive(body)) return;
        if(k < words.length){ p.textContent += words[k++]; keepInView(); timer = setTimeout(tick, TOKEN_MS); return; }
        el.remove(); finish();
      };
      tick();
    }, 250);
  }
  function addAgain(i){
    // offer the stages that haven't answered this question yet: one press asks them in turn, side by side in the log
    const asked = msgs.filter(m=> m[0] === "assistant" && m[2] && m[2].q === i).map(m=> m[2].stage);
    const left = STAGES.filter(([k])=> rec.runs[k] && !asked.includes(k));
    if(!left.length) return;
    const names = left.map(([k])=> LABEL[k]).join(" and ");
    const shortNames = left.map(([, , sh])=> sh).join(" + ");
    log.appendChild(h("button",{type:"button", class:"chat-again", "aria-label":`Ask the same with ${names}`, onclick:()=> askAll(i)},
      h("span",{class:"chat-step-long"}, `Ask the same with ${names} →`), h("span",{class:"chat-step-short", "aria-hidden":"true"}, `Ask ${shortNames} →`)));
  }
  function newChat(){
    clearTimeout(timer); busy = false; queue = []; body.classList.remove("busy"); log.setAttribute("aria-busy", "false");
    atBottom = true; newPill.hidden = true;
    msgs.length = 0; turns.length = 0; pendingCue = false;
    showEmpty(); paintTranscript();
  }

  const off = M.on(r=>{ rec = r; paintSteps(); paintTranscript(); });
  paintSteps(); paintSheet(); newChat();
  return {
    dispose(){ off(); clearTimeout(timer); },
    getState: ()=> ({stage, msgs: msgs.slice(), turns: turns.slice(), showT}),
    setState(st){
      if(!st || !LABEL[st.stage] || !Array.isArray(st.msgs)) return;
      stage = st.stage; showT = !!st.showT; newChat(); paintSteps(); paintSheet();
      if(!rec.runs[stage]) return;
      st.msgs.forEach(m=>{ if(!Array.isArray(m) || typeof m[1] !== "string") return;
        const {p} = bubble(m[0], m[1], m[2]); if(m[2] && m[2].tail) p.appendChild(h("span",{class:"chat-cut"}, m[2].tail)); msgs.push(m); });
      if(Array.isArray(st.turns)) st.turns.forEach(t=>{ if(Array.isArray(t) && typeof t[1] === "string") turns.push(t); });
      paintTranscript(); log.scrollTop = log.scrollHeight;
    },
  };
}

/* ============================================================
   20) MODEL BLUEPRINT: capstone recap (recap page)
   ============================================================ */
function mountModelBlueprint(container){
  // The learner's model, whole (round3 visualization D1, uiux S-10): drawn from the model record, so 12 blocks
  // draws 12 columns and 4 heads draws 4 attention cells. Each stage is a button with its job and a way back.
  // Built once; a change of record or selection updates it in place (the buttons and links stay the same nodes).
  const M = DIY.model;
  container.innerHTML = "";
  const host = h("div",{class:"bp"});
  container.appendChild(host);
  let selected = "blocks";
  const KEYS = ["ctx", "emb", "blocks", "head"];
  const LINKS = {ctx:["Sizing it up", "#anatomy-of-a-transformer/sizing-it-up"], emb:["Embeddings", "#embeddings"],
    blocks:["Inside one block", "#anatomy-of-a-transformer/inside-one-block"], head:["Back to words", "#anatomy-of-a-transformer/back-to-words"]};
  const LABELS = {ctx:"tokens of context", emb:"embedding rows", blocks:"transformer blocks", head:"output scores"};
  const cells = n=> Array.from({length: n}, ()=> h("i"));
  const note = h("p",{class:"tool-note", hidden:""});
  const row = h("div",{class:"bp-stages"});
  const parts = {};
  KEYS.forEach((k, i)=>{
    const glyph = h("span",{class:"bp-glyph", "aria-hidden":"true"}), n = h("span",{class:"bp-n"}), label = h("span",{class:"bp-label"}, LABELS[k]);
    const b = h("button",{type:"button", "data-multiline":"", class:"bp-stage bp-s-" + k, onclick:()=>{ selected = k; paint(); }}, glyph, n, label);
    b.dataset.k = k; parts[k] = {b, glyph, n, key: ""};
    row.appendChild(b);
    if(i < KEYS.length - 1) row.appendChild(h("span",{class:"bp-arrow", "aria-hidden":"true"}, "→"));
  });
  const legend = h("p",{class:"bp-legend"});
  const descText = h("span"), descLink = h("a");
  const desc = h("p",{class:"bp-desc", "aria-live":"polite"}, descText, " ", descLink);
  const stat = k=> h("span",{class:"rc-v"});
  const sP = stat(), sD = stat(), sT = stat();
  const stats = h("div",{class:"rc-stats tool-stats bp-stats"},
    h("div",{class:"rc-cell"}, h("span",{class:"rc-k"}, "Parameters"), sP),
    h("div",{class:"rc-cell"}, h("span",{class:"rc-k"}, "On disk"), sD),
    h("div",{class:"rc-cell"}, h("span",{class:"rc-k"}, "Token budget"), sT));
  const srcDefault = h("p",{class:"bp-source"}, "Default shape. ", h("a",{href:"#project-setup"}, "Set your own in Chapter 8"), ".");
  const lBase = h("a",{href:"#base-models"}), lData = h("a",{href:"#pretraining-data"}), lStages = h("a",{href:"#pretraining"}), tStages = h("span");
  const srcFull = h("p",{class:"bp-source"}, h("a",{href:"#project-setup"}, "Shape from Chapter 8"), " · ", lBase, " · ", lData, " · ", lStages, tStages);
  host.append(note, row, legend, desc, stats, srcDefault, srcFull);   // a stage is always selected, so no "Select a stage" hint (UX-09)

  function paint(){
    const rec = M.get(), c = rec.shape, math = M.math(c), V = 10000;
    const per = c.width/c.heads;
    const glyphs = {
      ctx: ["c", ()=> h("span",{class:"bp-ctx"}, cells(4))],
      emb: ["e" + c.width, ()=> h("span",{class:"bp-bar-wrap"}, h("span",{class:"bp-bar"}), h("span",{class:"bp-w"}, `width ${c.width}`))],
      blocks: ["b" + c.blocks + "x" + c.heads, ()=> h("span",{class:"bp-blocks" + (c.blocks > 8 ? " dense" : ""),
         // even rows: up to 12 columns a row on wide cards, up to 6 on phones
         style:`--per-wide:${c.blocks <= 12 ? c.blocks : Math.ceil(c.blocks/2)};--per-phone:${c.blocks <= 6 ? c.blocks : Math.ceil(c.blocks/Math.ceil(c.blocks/6))}`},
         Array.from({length: c.blocks}, (_, i)=> h("span",{class:"bp-col"}, h("span",{class:"bp-attn"}, cells(Math.min(c.heads, 8))), h("span",{class:"bp-mlp"}), h("span",{class:"bp-num"}, String(i + 1)))))],
      head: ["h", ()=> h("span",{class:"bp-bar-wrap"}, h("span",{class:"bp-bar"}), h("span",{class:"bp-probs"}, cells(5)))],
    };
    const nums = {ctx: c.context.toLocaleString("en-US"), emb: V.toLocaleString("en-US"), blocks: String(c.blocks), head: V.toLocaleString("en-US")};
    KEYS.forEach(k=>{
      const p = parts[k], [key, make] = glyphs[k];
      if(p.key !== key){ p.key = key; p.glyph.replaceChildren(make()); }
      p.n.textContent = nums[k];
      p.b.classList.toggle("on", selected === k); p.b.setAttribute("aria-pressed", String(selected === k));
    });
    const DESC = {
      ctx: `How far back the model can look: ${c.context.toLocaleString("en-US")} tokens. Attention work grows with the square of this number.`,
      emb: `One learned row of ${c.width} numbers per token in the vocabulary. Looking up a token's row is the whole embedding step.`,
      blocks: `Each block runs attention (${c.heads} heads, ${per} numbers each), then a gated MLP ${math.hidden} wide, both added onto the residual stream.`,
      head: "The output head compares the last vector with every embedding row: one score per possible next token, turned into probabilities.",
    };
    descText.textContent = DESC[selected];
    descLink.textContent = `Open ${LINKS[selected][0]}`; descLink.setAttribute("href", LINKS[selected][1]);
    legend.replaceChildren(h("span",{class:"bp-key attn"}), `attention · ${c.heads} heads, ${per} numbers each`, h("span",{class:"bp-key mlp"}), "MLP");
    const imported = rec.base !== "own";
    note.hidden = !imported;
    note.textContent = imported ? `This drawing is your shape from Project setup. ${M.baseLabel(rec)}, your imported base, keeps its own shape.` : "";
    const params = M.params(rec);
    sP.textContent = M.fmtParams(params);
    sD.textContent = `${Math.round(2*params/1e6)} MB`;
    sT.textContent = `${Math.round(20*params/1e6).toLocaleString("en-US")}M (20 per parameter)`;
    const fresh = !rec.touched && !M.exists();
    srcDefault.hidden = !fresh; srcFull.hidden = fresh;
    const st = rec.runs, kind = r=> r.imported ? "imported" : r.sample ? "sample" : "simulated";
    const done = [["base","pre-trained"], ["sft","fine-tuned"], ["dpo","preference-tuned"]].filter(([k])=> st[k]).map(([k, w])=> `${w} (${kind(st[k])})`);
    lBase.textContent = `Base: ${M.baseLabel(rec)}`;
    lData.textContent = `Data: ${M.dataLabel(rec)}`;
    lStages.hidden = !!done.length; lStages.textContent = "Stages: not trained yet";
    tStages.textContent = done.length ? `Stages: ${done.join(", ")}` : "";
  }
  paint();
  const off = M.on(paint);
  return {
    dispose(){ off(); },
    getState: ()=> ({selected}),
    setState: st=>{ if(st && KEYS.includes(st.selected)){ selected = st.selected; paint(); } },
  };
}

/* ---------------------------- registry ---------------------------- */
const WIDGETS = {
  ngram: mountNgram,
  trainingText: mountTrainingText,
  bpe: mountBPE,
  embedNeighbors: mountEmbedNeighbors,
  embedMap: mountEmbedMap,
  embedLookup: mountEmbedLookup,
  trainingPass: mountTrainingPass,
  analogy: mountAnalogy,
  attention: mountAttentionFigure,
  rnnVsAttention: mountRnnVsAttention,
  backToWords: mountBackToWords,
  trainingLoop: mountTrainingLoop,
  attentionMap: mountAttentionMap,
  kink: mountKink,
  pipeline: mountPipeline,
  blockDiagram: mountBlockDiagram,
  paramSandbox: mountParamSandbox,
  cleaningDiff: mountCleaningDiff,
  splitPreview: mountSplitPreview,
  lossMeter: mountLossMeter,
  handTuning: mountHandTuning,
  gradientDescent: mountGradientDescent,
  watchItLearn: mountWatchItLearn,
  sftDemo: mountSFTDemo,
  dpoDemo: mountDPODemo,
  samplingDemo: mountSamplingDemo,
  trainingSim: mountTrainingSim,
  projectSetup: mountProjectSetup,
  baseModels: mountBaseModels,
  datasetPicker: mountDatasetPicker,
  mixDatasets: mountMixDatasets,
  chatDemo: mountChatDemo,
  modelBlueprint: mountModelBlueprint,
};

/* Every demo gets the same title bar. These widgets draw none of their own, so it's added at mount.
   (Titles for markdoc playgrounds match the chapter's playground label.) */
const DEMO_TITLES = {
  kink: "Why the activation function matters",
  splitPreview: "Train / validation split",
  lossMeter: "The price of a prediction",
  projectSetup: "Your model's shape",
  baseModels: "Base models to start from",
  datasetPicker: "Pre-training datasets",
  mixDatasets: "Fine-tuning datasets",
  chatDemo: "Chat with your model",
  modelBlueprint: "Your model's blueprint",
};
Object.entries(DEMO_TITLES).forEach(([name, title])=>{
  const mount = WIDGETS[name];
  WIDGETS[name] = function(container, ctx){
    const inst = mount(container, ctx);
    if(!container.querySelector(".pg-head")) container.insertBefore(pgHead(title), container.firstChild);
    return inst;
  };
});
// every demo goes through the runtime (runtime.js): lazy mount, pause when scrolled away, state kept across pages
// the embeddings demos need the GloVe vectors; the runtime loads them on the first mount
const NEEDS = {embedNeighbors: ["glove"], embedMap: ["glove"], analogy: ["glove"], embedLookup: ["glove"]};
// Try / Notice for every demo card (round3 copy deck 6, learning E-1): one action, and what it shows.
const TRY_NOTICE = {
 "w-training-text": [
  "Change “red ball” to “blue ball” in the text.",
  "The two demos below retrain on your version straight away."
 ],
 "w-training-loop": [
  "Press Step until the first lap closes.",
  "Each lap ends with one update, and the loss drops a little. Eight laps get close to the best possible, 1.26."
 ],
 "w-rnn-vs-attention": [
  null,
  "The RNN carries “boy” through 7 hidden states to reach “fluent”, and the signal fades on the way. Attention gets there in 1 hop."
 ],
 "w-back-to-words": [
  null,
  "The output head reuses the embedding table. The rows that point most like the final vector win: the period, at 34%."
 ],
 "w-training-pass": [
  "Step through five words.",
  "Each step adds exactly one to one count. That’s all training is here."
 ],
 "predict-next-token": [
  "Type “the little,” then click the top word three times.",
  "At low temperature it keeps choosing the same words. Raise it, and the long shots start to win."
 ],
 "w-attention": [
  "Hover or tap “fluent.”",
  "Every arc points back. The strongest reaches all the way to “France.”"
 ],
 "w-bpe": [
  "Press Merge once until th appears. Then press Run all.",
  "The token count falls with every merge. Common words like ·the end up as one piece."
 ],
 "w-embed-lookup": [
  "Pick another word.",
  "Each word fetches its own row. The ID is only an address. The row of numbers is what the model works with."
 ],
 "w-embed-neighbors": [
  "Pick cat, then red, then three.",
  "Each word’s nearest neighbors are its own kind: animals, colors, numbers."
 ],
 "w-embed-map": [
  "Hover or tap a family in the legend.",
  "Its words sit together. Nobody told the model these families."
 ],
 "w-analogy": [
  "Try the capital → country example.",
  "The answer lands near the right word. Check the runners-up: it’s approximate."
 ],
 "w-pipeline": [
  "Step through every stage, from Text to Probabilities.",
  "From the embeddings to the last block, the shape stays the same. Only the numbers change."
 ],
 "w-attention-map": [
  "Switch between heads.",
  "Each head lights a different pattern. No cell above the diagonal ever lights up."
 ],
 "w-kink": [
  "Train without the activation. Then train with it.",
  "Without it, the best the network can do is a straight line."
 ],
 "w-block-diagram": [
  "Click or tap each part. Then switch to The stack.",
  "The stack is one block design, again and again, each copy with its own weights."
 ],
 "w-param-sandbox": [
  "Double the width. Put it back, then double the blocks instead.",
  "Doubling width roughly quadruples the block parameters. Doubling blocks only doubles them."
 ],
 "w-cleaning": [
  "Turn off Deduplicate.",
  "The repeated lines come back. The text gets longer without getting better."
 ],
 "w-split": [
  "Drag the validation share to its lowest.",
  "The less you hold back, the smaller the surprise test."
 ],
 "w-loss-meter": [
  "Drag from 90% to 95%. Then from 2% to 0.5%.",
  "The first nudge barely moves the loss. The second costs a fortune."
 ],
 "w-hand-tuning": [
  "Get the loss within 0.02 of the best possible.",
  "Every slider changes every probability. That’s why this gets hard fast."
 ],
 "w-gradient-descent": [
  "Press Run with the learning rate low. Reset, then try it high.",
  "Small steps crawl into the valley. Big steps overshoot and bounce away."
 ],
 "w-watch-learn": [
  "Before you press Train, guess where the loss will stop.",
  "It drops fast, then flattens on the floor. It never reaches zero."
 ],
 "w-sft-demo": [
  "Press +10 three times.",
  "Only the blue tokens count toward the loss. The question is context, never homework."
 ],
 "w-dpo-demo": [
  "Pick the answer you’d rather receive, four times.",
  "You never wrote a rule. Each click is still a training example."
 ],
 "w-project-setup": [
  "Move Transformer blocks from 8 to 12.",
  "Parameters and size on disk grow with it. The later chapters use these numbers."
 ],
 "w-base-models": [
  "Pick SmolLM2 135M.",
  "It arrives already pre-trained, and its own shape and tokenizer replace yours."
 ],
 "w-pretraining-data": [
  "Pick TinyStories 2 and read the preview.",
  "This is all your model would ever read. It will write like this, and only like this."
 ],
 "w-pretraining-sim": [
  "Guess where the loss will end. Then press Start.",
  "It starts near 9.2, a blind guess across 10,000 tokens. It drops fast, then crawls."
 ],
 "w-sampling": [
  "Set temperature to its lowest, then its highest.",
  "Low: one token takes almost everything. High: the long shots come into the running."
 ],
 "w-mix": [
  "Open the mix, then drag the voice set’s share from 50% to 90%.",
  "The small set caps the total. The mix gets smaller, not bigger."
 ],
 "w-sft-sim": [
  "Press Start and watch both curves.",
  "Training loss keeps falling. If validation turns up while it does, that’s Onkoor."
 ],
 "w-dpo-sim": [
  "Press Start.",
  "The loss starts at 0.693, a coin toss, and falls as the model leans toward the chosen answers."
 ],
 "w-chat": [
  "Ask “What is a token?” as Base, then Fine-tuned, then Preference-tuned.",
  "Base continues the text. Fine-tuned answers. Preference-tuned answers the way the preferences leaned."
 ],
 "w-blueprint": [
  "Select each stage.",
  "Every stage is one you took apart in this course."
 ]
};
// placed right under the card's title (or first, in a figure without one); the old one-line notes it replaces are gone
/* Demo goals (round3 motivation E5, interaction I-E1): an optional challenge under Try / Notice. Only the
   learner's own moves meet one; a met goal is kept in "goals" and stays met (Reset doesn't clear it). Eight in
   all; the Recap's finish panel counts them. */
const GOALS = {
  "w-bpe":              ["bpe-half", "Get the sample down to half its starting tokens, or fewer."],
  "w-hand-tuning":      ["hand-tune", "Get the loss within 0.02 of the best possible."],
  "w-gradient-descent": ["gd-by-hand", "Get the loss under 0.2 with the sliders alone: no Run, no steps."],
  "w-sampling":         ["samp-top3", "Leave exactly three tokens in the running by moving only top-p."],
  "w-param-sandbox":    ["sandbox-100mb", "Shape a model of 10M parameters or more that still fits in 100 MB on disk."],
  "w-kink":             ["kink-both", "Finish one run without the activation and one with it."],
  "w-watch-learn":      ["watch-floor", "Keep training until the loss is within 0.05 of its floor."],
  "w-analogy":          ["analogy-new", "Find an analogy that uses none of king, queen, man or woman."],
};
DIY.GOAL_COUNT = Object.keys(GOALS).length;
const goalsMet = ()=>{ const v = DIY.store.get("goals", []); return Array.isArray(v) ? v.filter(x=> typeof x === "string") : []; };
const GOAL_CHECK = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path class="goal-tick" d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// a demo says how close the learner is ({done, note}); the line shows the note until the goal is met, then "Done."
function goalReport(container, {done, note}){
  const host = container && container.closest ? container.closest("[data-widget]") || container : container;
  const g = host && GOALS[host.id]; if(!g) return;
  let met = goalsMet().includes(g[0]);
  if(done && !met){ DIY.store.set("goals", goalsMet().concat(g[0])); met = true; if(typeof announce === "function") announce("Challenge done."); host._goalFresh = true; }
  host._goal = {met, note: note || ""};
  paintGoal(host);
}
function paintGoal(host){
  const out = host.querySelector(".pg-goal .goal-state"); if(!out) return;
  const met = (host._goal && host._goal.met) || goalsMet().includes(GOALS[host.id][0]);
  out.classList.toggle("met", met);
  if(met){ out.innerHTML = `${GOAL_CHECK}<span>Done.</span>`; if(host._goalFresh){ out.classList.add("fresh"); host._goalFresh = false; } }
  else out.textContent = host._goal && host._goal.note ? host._goal.note : "";
}
function addTryNotice(container){
  const tn = TRY_NOTICE[container.id];
  if(!tn || container.querySelector(":scope > .pg-guide, :scope > .pg-body > .pg-guide")) return;
  const g = GOALS[container.id];
  // a challenge that says what the Try line says rides on the Try line (round3 motivation E5); otherwise it gets its own row
  const onTry = g && tn[0] === g[1];
  const guide = h("div",{class:"pg-guide"},
    tn[0] ? h("p",{class: "pg-try" + (onTry ? " pg-goal" : "")}, h("b",{}, "Try"), " ", onTry ? h("span",{}, tn[0], " ", h("span",{class:"goal-state"})) : tn[0]) : null,
    h("p",{class:"pg-notice"}, h("b",{}, "Notice"), " ", h("span",{class:"pg-notice-t"}, tn[1])),
    g && !onTry ? h("p",{class:"pg-goal"}, h("b",{}, "Challenge"), " ", h("span",{}, g[1], " ", h("span",{class:"goal-state"}))) : null);
  const head = container.querySelector(":scope > .pg-head, :scope > .fig-head");
  const body = container.querySelector(":scope > .pg-body");
  if(head) head.after(guide);
  else if(body) body.prepend(guide);
  else container.prepend(guide);
  if(g) paintGoal(container);
  // a demo that asks for a guess keeps its Notice until the guess is in, so the line can't give the answer away (LRN-02)
  const gs = container.querySelector(".guess");
  if(gs){
    // the real line keeps its room (hidden, not removed), so the card never changes height when it appears
    const t = guide.querySelector(".pg-notice-t"), wrap = h("span",{class:"pg-notice-wrap"}), later = h("span",{class:"pg-later"}, "appears after you guess.");
    t.replaceWith(wrap); wrap.append(t, later);
    const show = ()=>{ const open = gs.dataset.state === "open"; wrap.classList.toggle("veiled", open); t.setAttribute("aria-hidden", String(open)); later.hidden = !open; };
    show(); container.addEventListener("guesschange", show);
  }
}
Object.entries(WIDGETS).forEach(([name, mount])=> defineDemo(name, {mount: (container, ctx)=>{
  const inst = mount(container, ctx);
  // the Try / Notice lines go in after the demo built itself: a demo that reserves its tallest height measures again
  if(TRY_NOTICE[container.id] && !container.querySelector(".pg-guide")){ addTryNotice(container); if(inst && inst.resize) try{ inst.resize(container.clientWidth); }catch(e){ console.error(e); } }
  // a link to this demo, at the end of its header (round3 blogging C-BLG-3)
  const head = container.querySelector(".pg-head");
  if(head && container.id && DIY.linkButton && !head.querySelector(".copy-link"))
    head.appendChild(DIY.linkButton(`${location.hash.replace(/^#/, "").split("/")[0] || "welcome"}/${container.id}`, "demo"));
  return inst; }, needs: NEEDS[name]}));
window.WIDGETS_READY = true;   // runtime.js loads this bundle on the first page with a demo
