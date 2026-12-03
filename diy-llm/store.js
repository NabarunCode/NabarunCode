/* ==========================================================================
   DIY.store: the only code that touches browser storage.
   - Keys live under "diy:<key>" as {v: SCHEMA, d: <data>}. A value saved under an older schema is carried
     forward through MIGRATE and written back; only a value that fails to parse, or one from a newer or unknown
     schema, reads as the fallback and is removed (review 2026-12 ENG-01: a schema bump must never wipe progress).
   - When the browser blocks storage (private windows, "block all cookies"), everything works from an
     in-memory Map for the session and is forgotten on reload. Nothing throws.
   - on(key, fn) hears changes made in other tabs (the "storage" event), so two tabs stay in sync.
   - DIY.store.session: the same API over sessionStorage, for demo state that should survive
     navigation and theme switches but not a new visit.
   ========================================================================== */
(function(){
  const DIY = window.DIY = window.DIY || {};
  const SCHEMA = 1, PREFIX = "diy:";
  // MIGRATE[n](key, data) turns schema n data into schema n + 1. Add one entry with every SCHEMA bump.
  const MIGRATE = {};

  function backend(name){
    const mem = new Map();
    let s = null;
    try{ s = window[name]; const k = "__diy_probe"; s.setItem(k, "1"); s.removeItem(k); }catch(e){ s = null; }
    return {
      ok: !!s,
      get(k){ if(s){ try{ return s.getItem(k); }catch(e){} } return mem.has(k) ? mem.get(k) : null; },
      set(k, v){ if(s){ try{ s.setItem(k, v); return; }catch(e){} } mem.set(k, v); },
      remove(k){ if(s){ try{ s.removeItem(k); }catch(e){} } mem.delete(k); },
    };
  }

  function makeStore(b){
    const listeners = new Map();
    const api = {
      available: b.ok,
      get(key, fallback){
        const raw = b.get(PREFIX + key);
        if(raw == null) return fallback;
        try{
          const box = JSON.parse(raw);
          if(box && box.v === SCHEMA && "d" in box) return box.d;
          if(box && "d" in box && Number.isInteger(box.v) && box.v < SCHEMA){
            let v = box.v, d = box.d;
            while(v < SCHEMA && MIGRATE[v]){ d = MIGRATE[v](key, d); v++; }
            if(v === SCHEMA){ api.set(key, d); return d; }
          }
        }catch(e){}
        b.remove(PREFIX + key);          // corrupt or from another schema: forget it
        return fallback;
      },
      set(key, value){ b.set(PREFIX + key, JSON.stringify({v: SCHEMA, d: value})); },
      remove(key){ b.remove(PREFIX + key); },
      on(key, fn){
        if(!listeners.has(key)) listeners.set(key, new Set());
        listeners.get(key).add(fn);
        return ()=> listeners.get(key).delete(fn);
      },
      _emit(key){ (listeners.get(key) || []).forEach(fn=>{ try{ fn(api.get(key)); }catch(e){ console.error(e); } }); },
    };
    return api;
  }

  const local = backend("localStorage");
  const store = makeStore(local);
  store.session = makeStore(backend("sessionStorage"));

  // another tab changed a key: tell whoever listens
  window.addEventListener("storage", e=>{
    if(e.storageArea === (function(){ try{ return localStorage; }catch(x){ return null; } })() && e.key && e.key.startsWith(PREFIX))
      store._emit(e.key.slice(PREFIX.length));
  });

  // one-time migration from the first release's keys
  (function migrate(){
    const old = k => { const r = local.get(k); if(r == null) return undefined; local.remove(k); return r; };
    const theme = old("lmc-theme");
    if(theme === "dark" || theme === "light") store.set("theme", theme);
    const parse = r => { try{ return JSON.parse(r); }catch(e){ return null; } };
    const done = old("lmc-completed");
    if(done !== undefined){
      const arr = parse(done), now = Date.now(), read = store.get("read", {});
      if(Array.isArray(arr)) arr.forEach(k=>{ if(typeof k === "string" && !(k in read)) read[k] = now; });
      store.set("read", read);
    }
    const parts = old("lmc-collapsed-parts");
    if(parts !== undefined){ const arr = parse(parts); store.set("parts-collapsed", Array.isArray(arr) ? arr.filter(x=> typeof x === "string") : []); }
  })();

  DIY.store = store;
})();
