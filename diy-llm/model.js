/* ==========================================================================
   DIY.model: the learner's one model, "My first model" (Package D; round3 uiux D-UX1, motivation D1).
   One record in DIY.store under "model". Part III's tools write it (shape, base, data, fine-tuning data,
   preference pairs, the three simulated runs) and the sidebar card, the run cards, Sampling, Chat and the
   Recap read it. Nothing here is a trained model: every run is simulated and says so wherever it shows.

   get()                   a clean copy, defaults filled in (never null, even when storage is blocked)
   update(patch)           merge and save; {shape:{blocks:12}} merges into the shape; a new shape, base or
                           dataset clears the runs (changesModel(patch) tells a tool to ask first)
   setRun(stage, run)      "base" | "sft" | "dpo"; null clears that run and the ones after it
   useSample(stage)        fill that run and any missing earlier one with a sample checkpoint
   reset()                 forget the record (back to defaults)
   on(fn)                  hear every change, from this tab or another one
   status(rec)             what the sidebar card says: {line, dots, href}
   needs(tool, rec)        null, or the empty state a tool shows until an earlier step exists
   modelMath(cfg)          the one formula behind every parameter count on the site
   ========================================================================== */

/* Parameter and cost arithmetic for the architecture the course teaches: tied embeddings, attention
   Wqkv + Wo = 4d², a SwiGLU MLP with hidden = 64·ceil(floor(8d/3)/64), RMSNorm gains (2L+1)·d.
   Unit-tested by build/qa/test_modelmath.py. */
function modelMath({blocks:L, width:d, heads:H, context:C, vocab:V=10000, steps:S=20000, batch:B=32}){
  const hidden = 64*Math.ceil(Math.floor(8*d/3)/64);      // SwiGLU width, a multiple of 64
  const attn = L*4*d*d;                                   // Wqkv (d x 3d) + Wo (d x d)
  const mlp = L*3*d*hidden;                               // gate, up, down
  const emb = V*d;                                        // tied with the output head
  const norms = (2*L+1)*d;                                // RMSNorm gains
  const params = attn+mlp+emb+norms;
  const fwdFlopsPerToken = L*(2*(4*d*d+3*d*hidden) + 2*C*d) + 2*V*d;   // matmuls + causal attention (avg) + head
  const plannedTokens = S*B*C;
  return { hidden, headDim: d/H, attn, mlp, emb, norms, params,
    diskBytes: 2*params, trainStateBytes: 16*params,
    chinchillaTokens: 20*params, plannedTokens, tokensPerParam: plannedTokens/params,
    fwdFlopsPerToken, fwdFlopsPerPass: fwdFlopsPerToken*C, trainFlops: 3*fwdFlopsPerToken*plannedTokens,
    startLoss: Math.log(V), startPerplexity: V };
}

(function(){
  const DIY = window.DIY = window.DIY || {};
  const KEY = "model";
  const DEFAULT_NAME = "My first model";
  const DEFAULT_SHAPE = {blocks: 8, width: 256, heads: 8, context: 512};
  const LIMITS = {blocks: [1, 24], width: [64, 1024], heads: [1, 16], context: [64, 2048]};
  // base models: "own" trains from scratch; the others are imported (simulated), with the sizes the chapter states
  const BASES = {
    "own":           {label: "Train your own", params: null},
    "supra-50m":     {label: "Supra 50M", params: 50e6},
    "smollm2-135m":  {label: "SmolLM2 135M", params: 135e6},
    "qwen2.5-0.5b":  {label: "Qwen2.5 0.5B", params: 500e6},
  };
  const DATA = {
    "tinystories-2":   {label: "TinyStories 2"},
    "cosmopedia-100k": {label: "Cosmopedia-100k"},
  };
  // fine-tuning sets: the app's recommended catalog (row counts rounded), plus a mix the learner makes in the chapter
  const FT_DATA = {
    "everyday-2k":    {label: "Everyday Conversations 2k", rows: "about 2,000 rows", note: "Short, friendly everyday chats. Small and focused: right for a tiny model."},
    "no-robots":      {label: "No Robots", rows: "about 10,000 rows", note: "Instructions and answers written by people, across many kinds of task."},
    "dolly-15k":      {label: "Dolly 15k", rows: "about 15,000 rows", note: "Questions, summaries and brainstorms written by employees of one company."},
    "ultrachat-200k": {label: "UltraChat 200k", rows: "about 200,000 rows", note: "Intentionally oversized for this tiny model. A smaller set may teach the behavior you want more clearly."},
  };
  const FT_DEFAULT = "everyday-2k";
  const STAGES = ["base", "sft", "dpo"];
  const MAX_PREFS = 40;

  const fresh = ()=> ({name: DEFAULT_NAME, shape: {...DEFAULT_SHAPE}, base: "own", data: "tinystories-2",
    ftData: null, sftMix: 50, mixed: false, prefs: [], runs: {base: null, sft: null, dpo: null}, touched: false, updated: null});

  const clampInt = (v, [lo, hi], fallback)=> Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : fallback;
  function cleanRun(r){
    if(!r || typeof r !== "object") return null;
    const num = v=> Number.isFinite(v) ? v : null;
    return {steps: num(r.steps), loss: num(r.loss), val: num(r.val), t: num(r.t),
      simulated: true, sample: !!r.sample, imported: !!r.imported, pairs: num(r.pairs)};
  }
  // whatever is in storage (an older shape, a hand-edited value, nothing at all) comes out as a valid record
  function clean(raw){
    const rec = fresh();
    if(!raw || typeof raw !== "object") return rec;
    if(typeof raw.name === "string" && raw.name.trim()) rec.name = raw.name.trim().slice(0, 24);
    const s = raw.shape || {};
    Object.keys(DEFAULT_SHAPE).forEach(k=>{ rec.shape[k] = clampInt(s[k], LIMITS[k], DEFAULT_SHAPE[k]); });
    if(rec.shape.width % rec.shape.heads) rec.shape.heads = DEFAULT_SHAPE.heads;
    if(BASES[raw.base]) rec.base = raw.base;
    if(DATA[raw.data]) rec.data = raw.data;
    if(FT_DATA[raw.ftData] || raw.ftData === "mix") rec.ftData = raw.ftData;
    rec.sftMix = clampInt(raw.sftMix, [5, 95], 50);
    rec.mixed = !!raw.mixed;
    if(Array.isArray(raw.prefs)) rec.prefs = raw.prefs.filter(p=> p && typeof p.p === "string" && typeof p.chosen === "string" && typeof p.rejected === "string")
      .slice(-MAX_PREFS).map(p=> ({p: p.p.slice(0, 200), chosen: p.chosen.slice(0, 400), rejected: p.rejected.slice(0, 400)}));
    const runs = raw.runs || {};
    STAGES.forEach(k=>{ rec.runs[k] = cleanRun(runs[k]); });
    // an imported base is already pre-trained; training your own never carries an imported run
    if(rec.base !== "own") rec.runs.base = {...(rec.runs.base || cleanRun({})), imported: true, sample: false};
    else if(rec.runs.base && rec.runs.base.imported) rec.runs = {base: null, sft: null, dpo: null};
    // a later run can't outlive the one it was built on
    if(!rec.runs.base){ rec.runs.sft = null; rec.runs.dpo = null; }
    if(!rec.runs.sft) rec.runs.dpo = null;
    rec.touched = !!raw.touched;
    rec.updated = typeof raw.updated === "string" ? raw.updated : null;
    return rec;
  }

  const listeners = new Set();
  const store = ()=> DIY.store;
  function get(){ return clean(store() ? store().get(KEY, null) : null); }
  function exists(){ return !!(store() && store().get(KEY, null)); }
  function emit(){ const rec = get(); listeners.forEach(fn=>{ try{ fn(rec); }catch(e){ console.error(e); } }); }
  function save(rec){
    rec.updated = new Date().toISOString();
    if(store()) store().set(KEY, rec);
    emit();
    return get();
  }
  // A different shape, base or pre-training data is a different model: the simulated checkpoints built on the
  // old one are cleared. (The tool asks the learner first; see changesModel.)
  function changesModel(patch, rec){
    rec = rec || get(); patch = patch || {};
    return (patch.base !== undefined && patch.base !== rec.base) || (patch.data !== undefined && patch.data !== rec.data)
      || (!!patch.shape && Object.keys(patch.shape).some(k=> k in DEFAULT_SHAPE && patch.shape[k] !== rec.shape[k]));
  }
  function update(patch){
    const rec = get();
    const {shape, runs, ...rest} = patch || {};
    if(changesModel(patch, rec)) rec.runs = {base: null, sft: null, dpo: null};
    Object.assign(rec, rest);
    if(shape) rec.shape = {...rec.shape, ...shape};
    if(runs) rec.runs = {...rec.runs, ...runs};
    return save(clean(rec));
  }
  function setRun(stage, run){
    if(!STAGES.includes(stage)) return get();
    const rec = get();
    rec.runs[stage] = run ? {...run, simulated: true, t: Date.now()} : null;
    // clearing a run clears what was built on it (clean() does the cascade)
    return save(clean(rec));
  }
  function clearRuns(){ const rec = get(); rec.runs = {base: null, sft: null, dpo: null}; return save(clean(rec)); }
  // the recorded default run, for a learner who wants to look around before running anything (ai.md D-2)
  const SAMPLE = {base: {steps: 20000, loss: 1.26, val: 1.29}, sft: {steps: 1000, loss: 0.62, val: 0.66}, dpo: {steps: 200, loss: 0.39, val: null, pairs: 4}};
  function useSample(stage){
    const rec = get(), upTo = STAGES.indexOf(stage);
    STAGES.slice(0, upTo + 1).forEach(k=>{ if(!rec.runs[k]) rec.runs[k] = {...SAMPLE[k], sample: true, simulated: true, t: Date.now()}; });
    rec.touched = true;
    return save(clean(rec));
  }
  function reset(){ if(store()) store().remove(KEY); emit(); return get(); }
  function on(fn){ listeners.add(fn); return ()=> listeners.delete(fn); }

  /* ---- what the record says ---- */
  const fmtParams = n=> n >= 1e9 ? (n/1e9).toFixed(2) + "B" : n >= 99.5e6 ? Math.round(n/1e6) + "M" : (n/1e6).toFixed(1) + "M";
  function params(rec){ rec = rec || get(); return rec.base !== "own" ? BASES[rec.base].params : modelMath(rec.shape).params; }
  const paramsText = rec=> fmtParams(params(rec));
  const slug = rec=> ((rec || get()).name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "my-first-model");
  const kind = run=> run && run.sample ? "sample checkpoint" : "simulated";
  // the sidebar card: one status line, three stage dots and where a click goes (the next unfinished step)
  function status(rec){
    rec = rec || get();
    const r = rec.runs, dot = x=> !x ? "empty" : x.sample ? "sample" : "done";
    const dots = STAGES.map(k=> dot(r[k]));
    if(r.dpo) return {state: "dpo", line: `Preference-tuned (${kind(r.dpo)})`, dots, href: "#chat"};
    if(r.sft) return {state: "sft", line: `Fine-tuned (${kind(r.sft)})`, dots, href: "#direct-preference-optimization"};
    if(r.base && r.base.imported) return {state: "imported", line: `Pre-trained (imported, simulated) · ${paramsText(rec)}`, dots, href: "#fine-tuning-data"};
    if(r.base) return {state: "base", line: `Pre-trained (${kind(r.base)}) · ${paramsText(rec)}`, dots, href: "#fine-tuning-data"};
    return {state: "new", line: `Not trained yet · ${paramsText(rec)} params`, dots, href: rec.touched ? "#pretraining" : "#project-setup"};
  }
  // what a tool needs before it can show anything: the missing run, and the two ways forward (uiux D-UX4)
  const NEEDS = {
    sampling: {stage: "base", title: "No checkpoint to sample from yet", body: "Sampling needs a pre-trained model. The pre-training simulation takes about fifteen seconds.",
               primary: {label: "Open pre-training", href: "#pretraining"}},
    sft:      {stage: "base", title: "Pre-train a base model first", body: "Fine-tuning starts from a pre-trained checkpoint. The pre-training simulation takes about fifteen seconds.",
               primary: {label: "Open pre-training", href: "#pretraining"}},
    dpo:      {stage: "sft", title: "Run supervised fine-tuning first", body: "Preference tuning starts from your fine-tuned checkpoint.",
               primary: {label: "Open fine-tuning", href: "#supervised-fine-tuning"}},
    "chat-base": {stage: "base", title: "No checkpoint to chat with yet", body: "The base stage needs a pre-trained model.",
               primary: {label: "Open pre-training", href: "#pretraining"}},
    "chat-sft": {stage: "sft", title: "Not fine-tuned yet", body: "This stage needs the supervised fine-tuning run.",
               primary: {label: "Open fine-tuning", href: "#supervised-fine-tuning"}},
    "chat-dpo": {stage: "dpo", title: "Not preference-tuned yet", body: "This stage needs the DPO run.",
               primary: {label: "Open preference tuning", href: "#direct-preference-optimization"}},
  };
  function needs(tool, rec){
    const n = NEEDS[tool]; rec = rec || get();
    return n && !rec.runs[n.stage] ? {...n} : null;
  }

  // another tab changed the record
  if(DIY.store && DIY.store.on) DIY.store.on(KEY, ()=> emit());

  DIY.model = {DEFAULT_NAME, DEFAULT_SHAPE, LIMITS, BASES, DATA, STAGES, MAX_PREFS,
    math: modelMath, get, exists, update, changesModel, setRun, clearRuns, useSample, reset, on,
    params, paramsText, fmtParams, slug, status, needs,
    FT_DATA, FT_DEFAULT,
    ftLabel(rec){ rec = rec || get(); return rec.ftData === "mix" ? `Mix: voice ${rec.sftMix}% + general` : FT_DATA[rec.ftData || FT_DEFAULT].label; },
    dataLabel: rec=> (DATA[(rec || get()).data] || DATA["tinystories-2"]).label,
    baseLabel: rec=> BASES[(rec || get()).base].label};
})();
