/* ==========================================================================
   DIY.chart: one kit for every chart on the site (round3/visualization.md, B1).

   const ch = DIY.chart.create(host, {
     aspect: 0.40,                 // height = width × aspect on wide cards
     compactBelow: 560, aspectCompact: 0.62,
     minHeight: 180, maxHeight: 420,
     margin: {t, r, b, l}, marginCompact: {t, r, b, l},   // the plot's inset, in CSS px
     signal,                       // the demo's AbortSignal: the chart stops with the demo
     label: "Loss curve",          // aria-label prefix; describe() is appended after every draw
     describe: ()=> "Step 800 of 2,000, loss 1.42.",
     draw: k=> { ... },            // k = the draw context below, all in CSS px
   });
   ch.redraw()                     // coalesced to one frame
   ch.animateDomain("x", [0, 500], 300)   // eases a named domain; instant under reduced motion
   ch.domain("x", fallback)        // the current value of a named domain
   ch.destroy()

   Sizing: the canvas takes the host's real width (a ResizeObserver) and a backing store of
   round(width × devicePixelRatio), DPR capped at 3. Text is drawn at fixed CSS sizes, so it never
   shrinks with the card: 12px is the smallest text on any chart.
   Theme: the chart redraws in place on "diy:theme"; it never re-mounts.
   Test hook: host.__chart.scene = {plot, fontMinPx, labels, dropped, marks, domain, describe}.
   ========================================================================== */
(function(){
  const DIY = window.DIY = window.DIY || {};
  const reduced = ()=> !!(DIY.reduced && DIY.reduced.matches);

  /* ---- colors: tokens resolved once per theme; OKLab mixing for the ramps ---- */
  let cache = {};
  document.addEventListener("diy:theme", ()=>{ cache = {}; });
  // Windows contrast themes: series in Highlight, text and lines in CanvasText, the ground in Canvas
  const forced = window.matchMedia ? matchMedia("(forced-colors: active)") : {matches: false};
  if(forced.addEventListener) forced.addEventListener("change", ()=>{ cache = {}; document.dispatchEvent(new CustomEvent("diy:theme")); });
  function systemColor(kw){
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;color:" + kw;
    document.body.appendChild(probe);
    const c = getComputedStyle(probe).color; probe.remove();
    return c;
  }
  function token(name){
    if(cache[name]) return cache[name];
    let v;
    if(forced.matches){
      v = systemColor(/^(surface|panel)$/.test(name) ? "Canvas" : /^(data-|cat-|accent)/.test(name) ? "Highlight" : "CanvasText");
    } else {
      v = getComputedStyle(document.documentElement).getPropertyValue("--" + name).trim();
    }
    return (cache[name] = v || "#888888");
  }
  function rgb(c){
    c = c.trim();
    if(c[0] === "#"){
      if(c.length === 4) c = "#" + [...c.slice(1)].map(x=> x + x).join("");
      return [1, 3, 5].map(i=> parseInt(c.slice(i, i + 2), 16));
    }
    const m = c.match(/[\d.]+/g) || [128, 128, 128];
    return m.slice(0, 3).map(Number);
  }
  function alpha(c, a){ const [r, g, b] = rgb(c); return `rgba(${r},${g},${b},${a})`; }
  const toLin = v=>{ v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const fromLin = v=> Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)));
  function oklab([r, g, b]){
    r = toLin(r); g = toLin(g); b = toLin(b);
    const l = Math.cbrt(0.4122214708*r + 0.5363325363*g + 0.0514459929*b);
    const m = Math.cbrt(0.2119034982*r + 0.6806995451*g + 0.1073969566*b);
    const s = Math.cbrt(0.0883024619*r + 0.2817188376*g + 0.6299787005*b);
    return [0.2104542553*l + 0.7936177850*m - 0.0040720468*s, 1.9779984951*l - 2.4285922050*m + 0.4505937099*s, 0.0259040371*l + 0.7827717662*m - 0.8086757660*s];
  }
  function fromOklab([L, a, b]){
    const l = (L + 0.3963377774*a + 0.2158037573*b) ** 3, m = (L - 0.1055613458*a - 0.0638541728*b) ** 3, s = (L - 0.0894841775*a - 1.2914855480*b) ** 3;
    return [fromLin(4.0767416621*l - 3.3077115913*m + 0.2309699292*s), fromLin(-1.2684380046*l + 2.6097574011*m - 0.3413193965*s), fromLin(-0.0041960863*l - 0.7034186147*m + 1.7076147010*s)];
  }
  // mix(a, b, t): t = 0 gives a, t = 1 gives b, interpolated in OKLab like CSS color-mix(in oklab)
  const mixCache = new Map();
  function mix(a, b, t){
    t = Math.max(0, Math.min(1, t));
    const key = a + "|" + b + "|" + t.toFixed(3);
    if(mixCache.has(key)) return mixCache.get(key);
    const A = oklab(rgb(a)), B = oklab(rgb(b));
    const [r, g, bl] = fromOklab(A.map((v, i)=> v + (B[i] - v) * t));
    const out = `rgb(${r},${g},${bl})`;
    if(mixCache.size > 4000) mixCache.clear();
    mixCache.set(key, out);
    return out;
  }
  // tokens.md 2.4: sequential ramp from --panel to --data-model with t = sqrt(p); diverging through --panel
  const ramp = {
    sequential: t=> mix(token("panel"), token("data-model"), Math.sqrt(Math.max(0, Math.min(1, t)))),
    diverging: t=> t >= 0 ? mix(token("panel"), token("data-model"), Math.min(1, t)) : mix(token("panel"), token("data-worse"), Math.min(1, -t)),
  };

  /* ---- scales ---- */
  function niceStep(span, n){
    const raw = span / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  }
  function linear(domain, range){
    const [d0, d1] = domain, [r0, r1] = range;
    const f = v=> r0 + (v - d0) / ((d1 - d0) || 1) * (r1 - r0);
    f.invert = p=> d0 + (p - r0) / ((r1 - r0) || 1) * (d1 - d0);
    f.domain = domain; f.range = range;
    f.ticks = n=>{
      const st = niceStep(Math.abs(d1 - d0), n || 5), out = [];
      for(let v = Math.ceil(Math.min(d0, d1) / st) * st; v <= Math.max(d0, d1) + st * 1e-9; v += st) out.push(+v.toFixed(10));
      return out;
    };
    return f;
  }

  /* ---- the chart ---- */
  const MIN_FONT = 12;
  function create(host, opts){
    opts = Object.assign({aspect: 0.4, compactBelow: 560, aspectCompact: 0.62, minHeight: 180, maxHeight: 440,
      margin: {t: 24, r: 16, b: 34, l: 44}, marginCompact: {t: 20, r: 10, b: 30, l: 36}}, opts || {});
    host.classList.add("chart");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img");
    host.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    let w = 0, hgt = 0, dpr = 1, raf = 0, dead = false, fontsReady = false;
    const domains = {}, anims = {};
    // chart text follows the reader's text-size setting: sizes are written for the default 17px root and grow with it
    const textScale = ()=> Math.max(1, (parseFloat(getComputedStyle(document.documentElement).fontSize) || 17) / 17);
    const font = (px, weight)=> `${weight || 400} ${Math.round(px * textScale() * 10) / 10}px ${getComputedStyle(document.body).getPropertyValue("--font-sans").trim() || "system-ui, sans-serif"}`;

    function size(){
      const cw = Math.round(host.clientWidth);
      if(!cw) return false;
      const compact = cw < opts.compactBelow;
      const ch = Math.round(Math.max(opts.minHeight, Math.min(opts.maxHeight, opts.height ? opts.height(cw, compact) : cw * (compact ? opts.aspectCompact : opts.aspect))));
      const d = Math.min(3, window.devicePixelRatio || 1);
      if(cw === w && ch === hgt && d === dpr) return false;
      w = cw; hgt = ch; dpr = d;
      canvas.style.width = w + "px"; canvas.style.height = hgt + "px";
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(hgt * dpr);
      return true;
    }

    function draw(){
      raf = 0;
      if(dead || !host.isConnected) return;
      size();
      if(!w) return;
      const compact = w < opts.compactBelow, m = compact ? opts.marginCompact : opts.margin;
      const plot = {x: m.l, y: m.t, w: Math.max(10, w - m.l - m.r), h: Math.max(10, hgt - m.t - m.b)};
      const scene = {plot, fontMinPx: Infinity, labels: [], dropped: [], marks: [], domain: {}, width: w, height: hgt, dpr, backing: canvas.width};
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, hgt);
      const used = [];   // boxes taken by labels and markers, for the collision check
      const hit = b=> used.some(u=> b.x < u.x + u.w && b.x + b.w > u.x && b.y < u.y + u.h && b.y + b.h > u.y);
      const inside = b=> b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= hgt;
      function setFont(px, weight){ ctx.font = font(px, weight); scene.fontMinPx = Math.min(scene.fontMinPx, px); }
      function text(t, x, y, o){
        o = o || {};
        setFont(Math.max(MIN_FONT, o.size || MIN_FONT), o.weight);
        ctx.textAlign = o.align || "left"; ctx.textBaseline = o.baseline || "middle";
        ctx.fillStyle = o.color || token("text-faint");
        ctx.fillText(t, x, y);
      }
      function boxOf(t, x, y, px, weight, align, baseline){
        setFont(px, weight);
        const tw = ctx.measureText(t).width;
        const bx = align === "right" ? x - tw : align === "center" ? x - tw / 2 : x;
        const by = baseline === "top" ? y : baseline === "bottom" ? y - px : y - px / 2;
        return {x: bx - 2, y: by - 2, w: tw + 4, h: px + 4};
      }
      const k = {
        ctx, w, h: hgt, plot, compact, dpr, scene,
        color: token, alpha, mix, ramp, linear,
        font: (px, weight)=> setFont(Math.max(MIN_FONT, px), weight),
        domain: (name, fallback)=> domains[name] || fallback,
        text,
        clip(){ ctx.save(); ctx.beginPath(); ctx.rect(plot.x, plot.y, plot.w, plot.h); ctx.clip(); },
        unclip(){ ctx.restore(); },
        // an axis: tick text 12px in tabular numerals, the axis line in --border, an optional light grid
        axis(o){
          const s = o.scale, ticks = Array.isArray(o.ticks) ? o.ticks : s.ticks(o.ticks || 5), fmt = o.format || (v=> v.toLocaleString("en-US"));
          ctx.strokeStyle = token("border"); ctx.lineWidth = 1;
          ctx.beginPath();
          if(o.side === "bottom"){ ctx.moveTo(plot.x, plot.y + plot.h + .5); ctx.lineTo(plot.x + plot.w, plot.y + plot.h + .5); }
          else { ctx.moveTo(plot.x + .5, plot.y); ctx.lineTo(plot.x + .5, plot.y + plot.h); }
          ctx.stroke();
          ticks.forEach((v, i)=>{
            const p = Math.round(s(v)) + .5;
            if(o.grid){ ctx.strokeStyle = alpha(token("border"), .6); ctx.beginPath();
              if(o.side === "bottom"){ ctx.moveTo(p, plot.y); ctx.lineTo(p, plot.y + plot.h); } else { ctx.moveTo(plot.x, p); ctx.lineTo(plot.x + plot.w, p); }
              ctx.stroke(); }
            if(o.side === "bottom"){
              const al = i === 0 && p - plot.x < 14 ? "left" : i === ticks.length - 1 && plot.x + plot.w - p < 14 ? "right" : "center";
              text(fmt(v), p, plot.y + plot.h + 6, {align: al, baseline: "top"});
              used.push(boxOf(fmt(v), p, plot.y + plot.h + 6, MIN_FONT, 400, al, "top"));
            } else {
              text(fmt(v), plot.x - 7, p, {align: "right"});
              used.push(boxOf(fmt(v), plot.x - 7, p, MIN_FONT, 400, "right", "middle"));
            }
          });
          if(o.title){
            if(o.side === "bottom") text(o.title, plot.x + plot.w / 2, hgt - 3, {align: "center", baseline: "bottom", color: token("text-dim")});
            else { ctx.save(); ctx.translate(13, plot.y + plot.h / 2); ctx.rotate(-Math.PI / 2); text(o.title, 0, 0, {align: "center", color: token("text-dim")}); ctx.restore(); }
          }
          scene.domain[o.side === "bottom" ? "x" : "y"] = s.domain.slice();
        },
        line(pts, o){
          o = o || {}; if(pts.length < 2) return;
          ctx.strokeStyle = o.color || token("data-model"); ctx.lineWidth = o.width || 2; ctx.lineJoin = "round"; ctx.lineCap = "round";
          ctx.setLineDash(o.dash || []);
          ctx.beginPath(); pts.forEach(([x, y], i)=> i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
          ctx.setLineDash([]);
          scene.marks.push({kind: "line", n: pts.length, bbox: bbox(pts)});
        },
        dots(pts, o){
          o = o || {}; const r = o.r || 3.5;
          ctx.fillStyle = o.color || token("data-model");
          pts.forEach(([x, y])=>{ ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
            if(o.stroke){ ctx.strokeStyle = o.stroke; ctx.lineWidth = o.strokeWidth || 2; ctx.stroke(); }
            if(o.block) used.push({x: x - r - 2, y: y - r - 2, w: 2 * r + 4, h: 2 * r + 4}); });
          scene.marks.push({kind: "dots", n: pts.length, bbox: bbox(pts)});
        },
        area(pts, o){
          o = o || {}; if(pts.length < 2) return;
          const base = o.base != null ? o.base : plot.y + plot.h;
          ctx.fillStyle = alpha(o.color || token("data-model"), o.alpha != null ? o.alpha : .12);
          ctx.beginPath(); ctx.moveTo(pts[0][0], base); pts.forEach(([x, y])=> ctx.lineTo(x, y)); ctx.lineTo(pts[pts.length - 1][0], base); ctx.closePath(); ctx.fill();
        },
        // a reference line: dashed, quiet, labeled above its right end
        ref(y, o){
          o = o || {};
          ctx.strokeStyle = token("text-faint"); ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.moveTo(plot.x, Math.round(y) + .5); ctx.lineTo(plot.x + plot.w, Math.round(y) + .5); ctx.stroke(); ctx.setLineDash([]);
          if(o.label){ const left = o.align === "left"; k.label(o.label, left ? plot.x + 6 : plot.x + plot.w - 2, y - 10, {align: left ? "left" : "right", color: token("text-faint"), weight: 400, size: MIN_FONT, tries: [[0, 20]]}); }
        },
        // a legend chip inside the plot: line, dash or dot swatches with 12px text
        legend(items, o){
          o = o || {};
          setFont(MIN_FONT);
          const widths = items.map(it=> 18 + 6 + ctx.measureText(it.label).width);
          const stacked = k.compact && items.length > 1 && widths.reduce((a, b)=> a + b + 14, 0) + 12 > plot.w;
          const bw = stacked ? Math.max(...widths) + 16 : widths.reduce((a, b)=> a + b, 0) + 14 * (items.length - 1) + 16;
          const bh = stacked ? items.length * 18 + 8 : 26;
          const x = o.corner === "tr" ? plot.x + plot.w - bw - 6 : plot.x + 6, y = o.y != null ? o.y : plot.y + 6;   // o.y: above the plot, in its top margin
          ctx.fillStyle = alpha(token("surface"), .9);
          roundRect(x, y, bw, bh, 6); ctx.fill();
          let cx = x + 8, cy = y + 13;
          items.forEach((it, i)=>{
            ctx.strokeStyle = ctx.fillStyle = it.color;
            if(it.kind === "dot"){ ctx.beginPath(); ctx.arc(cx + 9, cy, 3.5, 0, Math.PI * 2); ctx.fill(); }
            else { ctx.lineWidth = 2; ctx.setLineDash(it.kind === "dash" ? [4, 3] : []); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 18, cy); ctx.stroke(); ctx.setLineDash([]); }
            text(it.label, cx + 24, cy, {color: token("text-dim")});
            if(stacked) cy += 18; else cx += widths[i] + 14;
          });
          const b = {x, y, w: bw, h: bh}; used.push(b); scene.labels.push({text: items.map(i=> i.label).join(" / "), ...b, legend: true});
        },
        // a label with a halo; it never overlaps an earlier label or marker: it tries a few offsets, then drops
        label(t, x, y, o){
          o = o || {};
          const px = Math.max(MIN_FONT, o.size || 13), weight = o.weight != null ? o.weight : 600, al = o.align || "left";
          const tries = [[0, 0]].concat(o.tries || [[0, -16], [0, 16], [al === "right" ? -12 : 12, 0], [0, -30], [0, 30]]);
          for(const [dx, dy] of tries){
            let b = boxOf(t, x + dx, y + dy, px, weight, al, "middle");
            // keep it inside the figure by sliding, not by dropping
            const sx = b.x < 0 ? -b.x : b.x + b.w > w ? w - b.x - b.w : 0, sy = b.y < 0 ? -b.y : b.y + b.h > hgt ? hgt - b.y - b.h : 0;
            b = {x: b.x + sx, y: b.y + sy, w: b.w, h: b.h};
            if(hit(b) || !inside(b)) continue;
            setFont(px, weight);
            ctx.textAlign = al; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
            ctx.lineWidth = 4; ctx.strokeStyle = token("surface");
            ctx.strokeText(t, x + dx + sx, y + dy + sy);
            ctx.fillStyle = o.color || token("text"); ctx.fillText(t, x + dx + sx, y + dy + sy);
            used.push(b); scene.labels.push({text: t, ...b});
            return true;
          }
          scene.dropped.push(t);
          return false;
        },
        block(b){ used.push(b); },
        // a small letter-spaced tag in the plot's top-right corner (SIMULATED)
        tag(t){
          setFont(MIN_FONT, 650);
          const tw = ctx.measureText(t).width, bw = tw + 14, bh = 20, x = plot.x + plot.w - bw - 6, y = plot.y + 6;
          roundRect(x + .5, y + .5, bw, bh, 4); ctx.fillStyle = token("surface"); ctx.fill(); ctx.strokeStyle = token("border"); ctx.lineWidth = 1; ctx.stroke();
          text(t, x + 7, y + bh / 2 + .5, {weight: 650, color: token("text-faint")});
          const b = {x, y, w: bw, h: bh}; used.push(b); scene.labels.push({text: t, ...b});
        },
        // a heatmap with whole-pixel cells and 1px gaps
        heatmap(o){
          const cell = Math.max(2, Math.floor(o.cell)), gap = o.gap != null ? o.gap : 1, x0 = Math.round(o.x), y0 = Math.round(o.y);
          for(let i = 0; i < o.rows; i++) for(let j = 0; j < o.cols; j++){
            ctx.fillStyle = o.value(i, j);
            ctx.fillRect(x0 + j * cell, y0 + i * cell, cell - gap, cell - gap);
          }
          const b = {x: x0, y: y0, w: o.cols * cell, h: o.rows * cell};
          scene.marks.push({kind: "heatmap", bbox: b});
          return {x: x0, y: y0, cell};
        },
      };
      function roundRect(x, y, bw, bh, r){ ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + bw, y, x + bw, y + bh, r); ctx.arcTo(x + bw, y + bh, x, y + bh, r); ctx.arcTo(x, y + bh, x, y, r); ctx.arcTo(x, y, x + bw, y, r); ctx.closePath(); }
      try{ opts.draw(k); }catch(e){ console.error("chart draw failed", e); }
      if(scene.fontMinPx === Infinity) scene.fontMinPx = MIN_FONT;
      const d = opts.describe ? opts.describe() : "";
      canvas.setAttribute("aria-label", [opts.label, d].filter(Boolean).join(". "));
      scene.describe = d;
      host.__chart.scene = scene;
    }
    function bbox(pts){
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      pts.forEach(([x, y])=>{ x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
      return {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
    }
    function redraw(){ if(!raf && !dead) raf = requestAnimationFrame(draw); }
    function now(){ if(raf){ cancelAnimationFrame(raf); raf = 0; } draw(); }

    const ro = window.ResizeObserver ? new ResizeObserver(()=>{ if(size()) now(); }) : null;
    if(ro) ro.observe(host);
    const onTheme = ()=>{ if(host.isConnected) now(); else destroy(); };   // a chart whose demo left the page lets go
    document.addEventListener("diy:theme", onTheme);
    function destroy(){
      dead = true; if(raf) cancelAnimationFrame(raf);
      Object.values(anims).forEach(a=> cancelAnimationFrame(a));
      if(ro) ro.disconnect();
      document.removeEventListener("diy:theme", onTheme);
    }
    if(opts.signal) opts.signal.addEventListener("abort", destroy, {once: true});

    const api = {
      canvas, redraw, draw: now, destroy,
      domain: (name, fallback)=> domains[name] || fallback,
      setDomain(name, d){ domains[name] = d.slice(); },
      animateDomain(name, to, ms){
        const from = (domains[name] || to).slice();
        if(anims[name]) cancelAnimationFrame(anims[name]);
        if(reduced() || !ms){ domains[name] = to.slice(); redraw(); return; }
        const t0 = performance.now();
        const tick = t=>{
          const u = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - u, 3);
          domains[name] = from.map((v, i)=> v + (to[i] - v) * e);
          draw();
          anims[name] = u < 1 ? requestAnimationFrame(tick) : 0;
        };
        anims[name] = requestAnimationFrame(tick);
      },
      get width(){ return w; }, get height(){ return hgt; },
    };
    host.__chart = {scene: null, api};
    // the first draw waits for the web fonts, at most 300 ms, so labels are measured in the real face
    size(); draw();
    if(document.fonts && !fontsReady){
      Promise.race([document.fonts.ready, new Promise(r=> setTimeout(r, 300))]).then(()=>{ fontsReady = true; redraw(); });
    }
    return api;
  }

  DIY.chart = {create, ramp, mix, alpha, token, linear};
})();
