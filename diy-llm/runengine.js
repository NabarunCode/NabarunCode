/* ==========================================================================
   DIY.run: one engine and one control for every demo that runs over time
   (watch it learn, find the valley, the activation demo, the training pass, the simulated runs).

   const run = DIY.run.create({
     total: 2000,                 // steps in a full run
     durationMs: 12000,           // how long a full run takes on screen at 1x
     ease: "slow-start",          // "slow-start" (early steps play slowly) or "linear"
     step(){ ... },               // advance the model one step
     draw(){ ... },               // repaint once per frame
     isDone(){ return false },    // optional early stop (e.g. the valley floor)
     snapshots: [0, 10, 25 ...],  // optional; onSnapshot fires as each is passed
   });
   run.start() / pause(reason) / resume() / reset() / skipToEnd() / stepBy(n)
   run.status: "ready" | "training" | "paused" | "paused (scrolled away)" | "done"
   run.on("status" | "step" | "done" | "snapshot", fn)

   Timing: each frame computes goal = total × ease(activeMs / durationMs) and runs step() until it gets
   there or 6 ms pass, then draws once. activeMs only grows while the run is running and the page is
   visible, so coming back from another tab never jumps to the end. Under reduced motion a run jumps
   from snapshot to snapshot (or finishes at once) and draws only there.

   DIY.run.controls(run, opts) builds the run control (decision 12): STATUS and STEP cells plus any
   metric cells, a primary button with a fixed width whose label cycles
   Train → Pause → Resume → Train again, batch buttons (+10, +100...), Skip to end and Reset, and a
   visually hidden status line that screen readers hear.
   ========================================================================== */
(function(){
  const DIY = window.DIY = window.DIY || {};
  const reduced = ()=> !!(DIY.reduced && DIY.reduced.matches);
  const EASES = {
    "slow-start": {f: t=> Math.pow(t, 2.2), inv: x=> Math.pow(x, 1/2.2)},
    "linear": {f: t=> t, inv: x=> x},
  };

  function create(opts){
    const ease = EASES[opts.ease || "slow-start"];
    const total = opts.total;
    const listeners = {status: [], step: [], done: [], snapshot: []};
    const emit = (k, ...a)=> listeners[k].forEach(fn=>{ try{ fn(...a); }catch(e){ console.error(e); } });
    let step = 0, status = "ready", activeMs = 0, lastT = 0, raf = 0, snapIdx = 0;
    const snaps = (opts.snapshots || []).slice().sort((a,b)=> a-b);

    function setStatus(s){
      if(s === status) return;
      status = s;
      // QA evidence: the last 40 status changes and the caller that made each one
      if(DIY.qa){ const log = DIY.qa.runlog = DIY.qa.runlog || []; log.push([Math.round(performance.now()), s, ((new Error().stack || "").split("\n")[2] || "").trim().slice(0, 90)]); if(log.length > 40) log.shift(); }
      emit("status", s);
    }
    function passSnapshots(){ while(snapIdx < snaps.length && snaps[snapIdx] <= step){ emit("snapshot", snaps[snapIdx]); snapIdx++; } }
    function doSteps(n, budgetMs){
      const t0 = performance.now();
      let k = 0;
      while(k < n && step < total){
        opts.step(); step++; k++;
        passSnapshots();
        if(opts.isDone && opts.isDone()){ finish(); return k; }
        if(budgetMs && performance.now() - t0 > budgetMs) break;
      }
      if(step >= total) finish();
      return k;
    }
    function syncClock(){ activeMs = opts.durationMs * ease.inv(Math.min(1, step / total)); }
    function finish(){
      cancelAnimationFrame(raf); raf = 0;
      if(status !== "done"){ setStatus("done"); opts.draw(); emit("step", step); emit("done"); }
    }
    function frame(t){
      raf = 0;
      if(status !== "training") return;
      if(opts.alive && !opts.alive()){ status = "paused"; return; }
      if(lastT && document.visibilityState === "visible") activeMs += Math.min(100, t - lastT);
      lastT = t;
      if(reduced()){
        // no animation: jump to the next snapshot (or the end) and draw only there
        const next = snaps.find(s=> s > step);
        doSteps((next != null ? next : total) - step, 0);
        syncClock();
      } else {
        // a short run (fewer steps than frames) waits between steps instead of taking one per frame
        const goal = Math.min(total, Math.max(step, Math.floor(total * ease.f(Math.min(1, activeMs / opts.durationMs)))));
        if(goal > step) doSteps(goal - step, 6);
        else if(activeMs >= opts.durationMs) finish();
      }
      if(status === "training"){ opts.draw(); emit("step", step); raf = requestAnimationFrame(frame); }
    }
    const run = {
      get step(){ return step; },
      get total(){ return total; },
      get status(){ return status; },
      on(k, fn){ listeners[k].push(fn); return run; },
      start(){
        if(status === "done") run.reset();
        if(status === "training") return;
        if(step === 0) passSnapshots();
        syncClock(); lastT = 0; setStatus("training");
        raf = requestAnimationFrame(frame);
      },
      pause(reason){
        if(status !== "training") return;
        cancelAnimationFrame(raf); raf = 0;
        setStatus(reason === "offscreen" ? "paused (scrolled away)" : "paused");
      },
      resume(){ if(status.startsWith("paused")) run.start(); },
      reset(){
        cancelAnimationFrame(raf); raf = 0;
        step = 0; activeMs = 0; lastT = 0; snapIdx = 0;
        if(opts.reset) opts.reset();
        status = "ready"; emit("status", "ready");
        passSnapshots(); opts.draw(); emit("step", step);
      },
      skipToEnd(){
        const was = status;
        doSteps(total - step, 0);
        if(status !== "done") finish();
        if(was === "training") cancelAnimationFrame(raf);
      },
      // a batch adds steps now; a running run keeps running from the new position
      stepBy(n){
        if(status === "done") return;
        doSteps(n, 0);
        if(status === "done") return;
        syncClock();
        if(status === "ready") setStatus("paused");
        opts.draw(); emit("step", step);
      },
      // restore a saved position (the steps were replayed by the demo itself)
      setPosition(s, st){
        step = Math.max(0, Math.min(total, s)); snapIdx = snaps.filter(x=> x <= step).length; syncClock();
        status = st === "done" ? "done" : step ? "paused" : "ready"; emit("status", status);
      },
    };
    return run;
  }

  /* ---- the run control ---- */
  const ICON = {
    play: '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor"/></svg>',
    again: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.5v3h-3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    skip: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3 3v10l7-5zM11 3h2v10h-2z" fill="currentColor"/></svg>',
    reset: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  function el(tag, cls, html){ const e = document.createElement(tag); if(cls) e.className = cls; if(html != null) e.innerHTML = html; return e; }

  /* opts: {verb:"Train" | "Run", stepLabel:"Step", total label via run.total, metrics:[{label, value:()=>string}],
            batches:[{label:"+100", n:100}], skip:true, onReset(), confirmReset(go), describe(status, step) } */
  function controls(run, opts){
    opts = opts || {};
    const verb = opts.verb || "Train";
    const wrap = el("div", "rc");
    const stats = el("div", "rc-stats");
    const cell = (label)=>{ const c = el("div", "rc-cell"); const k = el("span", "rc-k"); k.textContent = label; const v = el("span", "rc-v"); c.append(k, v); stats.appendChild(c); return v; };
    const statusV = cell("Status"); statusV.classList.add("rc-status");
    const stepV = cell(opts.stepLabel || "Step");
    const metricVs = (opts.metrics || []).map(m=> [m, cell(m.label)]);
    const btns = el("div", "rc-buttons");
    const primary = el("button", "btn rc-primary"); primary.type = "button";
    btns.appendChild(primary);
    const batchBtns = (opts.batches || []).map(b=>{
      const x = el("button", "btn secondary rc-batch"); x.type = "button"; x.textContent = b.label;
      if(b.aria) x.setAttribute("aria-label", b.aria);
      x.addEventListener("click", ()=> run.stepBy(b.n));
      btns.appendChild(x); return x;
    });
    let skipBtn = null;
    if(opts.skip !== false){
      skipBtn = el("button", "btn secondary rc-icon", ICON.skip); skipBtn.type = "button";
      skipBtn.setAttribute("aria-label", "Skip to end"); skipBtn.title = "Skip to end";
      skipBtn.addEventListener("click", ()=> run.skipToEnd());
      btns.appendChild(skipBtn);
    }
    const resetBtn = el("button", "btn secondary rc-icon rc-reset", ICON.reset); resetBtn.type = "button";
    resetBtn.setAttribute("aria-label", "Reset"); resetBtn.title = "Reset";
    // opts.confirmReset(go): the demo may ask first (an inline confirm) and call go() to reset
    const doReset = ()=>{ run.reset(); if(opts.onReset) opts.onReset(); };
    resetBtn.addEventListener("click", ()=>{ if(opts.confirmReset) opts.confirmReset(doReset); else doReset(); });
    btns.appendChild(resetBtn);
    const live = el("p", "sr-only"); live.setAttribute("role", "status");
    wrap.append(stats, btns, live);

    primary.addEventListener("click", ()=>{
      const s = run.status;
      if(s === "training") run.pause("user");
      else if(s.startsWith("paused")) run.resume();
      else run.start();
    });
    function paint(){
      const s = run.status;
      const [icon, label] = s === "training" ? [ICON.pause, "Pause"]
        : s.startsWith("paused") ? [ICON.play, "Resume"]
        : s === "done" ? [ICON.again, verb + " again"] : [ICON.play, verb];
      // only when the label changes: rewriting the button on every step would replace the label under a press in
      // progress, and the browser can drop a click whose press and release land on different nodes (a lost Pause)
      if(primary.dataset.label !== label){ primary.innerHTML = icon + "<span>" + label + "</span>"; primary.dataset.label = label; }
      statusV.textContent = s;
      statusV.dataset.state = s.startsWith("paused") ? "paused" : s;
      // phones: the control sticks, compacted, while training or paused (round3 I-C4, CSS). The compact form is shorter,
      // so a bottom margin makes up the difference: pressing Train never moves the text below.
      const st = statusV.dataset.state, prev = wrap.dataset.state;
      if(st !== prev){
        const live = x=> x === "training" || x === "paused";
        if(live(st) && !live(prev)){ wrap.style.marginBottom = ""; const h0 = wrap.offsetHeight; wrap.dataset.state = st; const d = h0 - wrap.offsetHeight;
          if(d > 0) wrap.style.marginBottom = `${parseFloat(getComputedStyle(wrap).marginBottom) + d}px`; }
        else { wrap.dataset.state = st; if(!live(st)) wrap.style.marginBottom = ""; }
      }
      stepV.textContent = `${run.step.toLocaleString("en-US")} of ${run.total.toLocaleString("en-US")}`;
      metricVs.forEach(([m, v])=>{ v.textContent = m.value(); });
      const done = s === "done";
      const hadFocus = wrap.contains(document.activeElement);
      batchBtns.forEach(b=> b.disabled = done);
      if(skipBtn) skipBtn.disabled = done;
      // a control that just became disabled hands focus to the primary button
      if(done && hadFocus && document.activeElement && document.activeElement.disabled) primary.focus({preventScroll:true});
      if(done && hadFocus && !wrap.contains(document.activeElement)) primary.focus({preventScroll:true});
    }
    let lastSaid = "";
    run.on("status", s=>{
      paint();
      const text = opts.describe ? opts.describe(s, run.step) : `${s[0].toUpperCase()}${s.slice(1)}. Step ${run.step.toLocaleString("en-US")} of ${run.total.toLocaleString("en-US")}.`;
      if(text !== lastSaid){ live.textContent = text; lastSaid = text; }
    });
    run.on("step", paint);
    paint();
    return {el: wrap, paint, primary, live};
  }

  DIY.run = {create, controls};
})();
