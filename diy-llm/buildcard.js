/* DIY LLM: the build card (round3 motivation E6), loaded on demand by app.js the first time someone saves one.
   It draws an exported picture, not a page element: fixed pixel sizes in the course's own faces (Inter and
   Source Serif 4, never the text-size-aware chart kit), and the light palette whatever the theme, so the card
   reads the same anywhere it is posted. qa/fonts.py checks that it names only the course's faces. */
(function(){
"use strict";
const h = window.h;
// Honest by construction: it says "simulated runs" and never "trained". Available to everyone from the Recap blueprint.
const BC = {bg:"#ffffff", band:"#f3f6fd", ink:"#1b1e27", dim:"#4d5566", faint:"#8a93a5", rule:"#e3e7ef", accent:"#3a5fe0", attn:"#6b7385", mlp:"#b8327a"};
async function draw(){
  const M = DIY.model, rec = M.get(), c = rec.shape, W = 1200, H = 630, X = 64;
  try{ await Promise.all(["700 28px Inter", "500 22px Inter", "400 18px Inter", "600 64px 'Source Serif 4'"].map(f=> document.fonts.load(f))); }catch(e){}
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const font = (w, px, fam)=> `${w} ${px}px ${fam === "serif" ? "'Source Serif 4', Georgia, serif" : "Inter, 'Segoe UI', system-ui, sans-serif"}`;
  const text = (t, x, y, f, col, max)=>{ g.font = f; g.fillStyle = col;
    let s = String(t);
    if(max && g.measureText(s).width > max){ while(s.length > 1 && g.measureText(s + "…").width > max) s = s.slice(0, -1); s = s.trimEnd() + "…"; }
    g.fillText(s, x, y); return g.measureText(s).width; };
  g.fillStyle = BC.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = BC.band; g.fillRect(0, 0, W, 108);
  // wordmark: three pills, then the name
  [0, 1, 2].forEach(i=>{ g.fillStyle = BC.accent; g.globalAlpha = 1 - i * .3; g.beginPath(); g.roundRect(X + i * 16, 50, 12, 24, 6); g.fill(); });
  g.globalAlpha = 1;
  text("DIY LLM", X + 56, 72, font(700, 28), BC.ink);
  g.textAlign = "right"; text("Designed in DIY LLM · simulated runs", W - X, 70, font(500, 18), BC.dim); g.textAlign = "left";
  // the model's name and what it is
  text(rec.name, X, 184, font(600, 60, "serif"), BC.ink, W - 2 * X);
  text(`${M.paramsText(rec)} parameters · a decoder-only transformer`, X, 226, font(500, 22), BC.dim, W - 2 * X);
  // the blocks, as the Recap blueprint draws them: one thin bar per attention head (up to 8) over a taller MLP bar
  const n = c.blocks, heads = Math.min(c.heads, 8), gap = n > 16 ? 6 : 10, top = 258;
  const colW = Math.min(36, (W - 2 * X - gap * (n - 1)) / n), barH = 6, barGap = 3;
  for(let i = 0; i < n; i++){
    const x = X + i * (colW + gap);
    g.fillStyle = BC.attn;
    for(let k = 0; k < heads; k++){ g.beginPath(); g.roundRect(x, top + k * (barH + barGap), colW, barH, 2); g.fill(); }
    g.fillStyle = BC.mlp; g.beginPath(); g.roundRect(x, top + heads * (barH + barGap) + 4, colW, 44, 3); g.fill();
  }
  // four numbers
  const stats = [["Blocks", String(c.blocks)], ["Width", String(c.width)], ["Heads", String(c.heads)], ["Context", `${c.context.toLocaleString("en-US")} tokens`]];
  stats.forEach(([k, v], i)=>{ const x = X + i * 272; text(k.toUpperCase(), x, 404, font(600, 14), BC.faint); text(v, x, 442, font(700, 34), BC.ink); });
  // what went into it, and which stages ran (all simulated)
  text(`Base: ${rec.base === "own" ? "from scratch" : M.baseLabel(rec)} · Data: ${M.dataLabel(rec)}`, X, 500, font(400, 20), BC.dim, W - 2 * X);
  const kind = r=> !r ? "not run" : r.imported ? "imported, simulated" : r.sample ? "sample checkpoint" : "simulated";
  text(`Pre-training: ${kind(rec.runs.base)} · Fine-tuning: ${kind(rec.runs.sft)} · Preference tuning: ${kind(rec.runs.dpo)}`, X, 532, font(400, 20), BC.dim, W - 2 * X);
  g.fillStyle = BC.rule; g.fillRect(X, 568, W - 2 * X, 1);
  text("Take a language model apart, piece by piece.", X, 604, font(400, 18), BC.faint);
  return cv;
}
async function save(btn){
  const M = DIY.model, label = btn.textContent;
  btn.disabled = true; btn.textContent = "Drawing…";
  try{
    const cv = await draw();
    const blob = await new Promise(r=> cv.toBlob(r, "image/png"));
    const a = h("a",{href: URL.createObjectURL(blob), download:`diy-llm-${M.slug()}.png`});
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=> URL.revokeObjectURL(a.href), 4000);
  }catch(e){ console.error(e); }
  btn.disabled = false; btn.textContent = label;
}
DIY.buildCard = {draw, save};
})();
