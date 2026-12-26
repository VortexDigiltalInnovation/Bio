/* Super AI Hub — ponte con Jarvis (v2): riepilogo in sola lettura e azioni che aprono solo schermate */
(function(){
(function () {
  "use strict";
  if (window.HubBridge && window.HubBridge.v >= 2) return;
  var NS = "hub:", MAX_SNAP = 8000, HEARTBEAT = 60000, DEBOUNCE = 2000, RETRIES = 8, RETRY_MS = 500;
  var has = Object.prototype.hasOwnProperty;
  function clean(v, d) {
    d = d || 0;
    var t = typeof v;
    if (v == null) return null;
    if (t === "string") return v.slice(0, 200);
    if (t === "boolean") return v;
    if (t === "number") return isFinite(v) ? v : null;
    if (d >= 2) return null;
    if (Array.isArray(v)) return v.slice(0, 20).map(function (x) { return clean(x, d + 1); });
    if (t === "object") {
      var o = {};
      Object.keys(v).slice(0, 20).forEach(function (k) {
        if (k === "__proto__" || k === "constructor" || k === "prototype") return;
        o[k.slice(0, 40)] = clean(v[k], d + 1);
      });
      return o;
    }
    return null;
  }
  function put(key, obj) { try { localStorage.setItem(NS + HB.app + ":" + key, JSON.stringify(obj)); } catch (e) {} }
  var HB = (window.HubBridge = {
    v: 2, app: null, appVersion: null, handlers: {}, snap: null, _last: "", _lastT: 0, _timer: 0, _hooked: false,
    register: function (app, opts) {
      opts = opts || {};
      HB.app = app; HB.appVersion = opts.version || null;
      HB.handlers = opts.actions || {}; HB.snap = opts.snapshot || null;
      put("manifest", { v: 2, t: Date.now(), app: app, appVersion: HB.appVersion, actions: Object.keys(HB.handlers) });
      HB.publish(true);
      HB.hook();
      document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") HB.publish(true); });
      window.addEventListener("pagehide", function () { HB.publish(true); });
      setInterval(function () { HB.publish(false); }, 15000);
      HB.runFromURL();
    },
    publish: function (force) {
      try {
        if (!HB.app || typeof HB.snap !== "function") return;
        var data = HB.snap(), s = JSON.stringify(data), now = Date.now();
        if (s.length > MAX_SNAP) { console.warn("[hub-bridge] riepilogo troppo grande (" + s.length + " B): non pubblicato"); return; }
        if (!force && s === HB._last && now - HB._lastT < HEARTBEAT) return;
        HB._last = s; HB._lastT = now;
        put("snapshot", { v: 2, t: now, app: HB.app, appVersion: HB.appVersion, data: data });
      } catch (e) {}
    },
    touch: function () { clearTimeout(HB._timer); HB._timer = setTimeout(function () { HB.publish(false); }, DEBOUNCE); },
    hook: function () {
      if (HB._hooked) return; HB._hooked = true;
      try {
        var P = Storage.prototype, setI = P.setItem, remI = P.removeItem;
        P.setItem = function (k) { var r = setI.apply(this, arguments); if (this === window.localStorage && String(k).indexOf(NS) !== 0) HB.touch(); return r; };
        P.removeItem = function (k) { var r = remI.apply(this, arguments); if (this === window.localStorage && String(k).indexOf(NS) !== 0) HB.touch(); return r; };
      } catch (e) {}
    },
    report: function (a, p, ok, err) {
      put("last_action", { t: Date.now(), action: a, params: p, ok: !!ok, error: err || null });
      try { window.dispatchEvent(new CustomEvent("hub:action", { detail: { action: a, params: p, ok: !!ok, error: err || null } })); } catch (e) {}
      if (!ok) console.warn("[hub-bridge]", a, err);
    },
    dispatch: function (a, p, done) {
      var n = 0, fin = function () { if (typeof done === "function") { try { done(); } catch (e) {} } };
      (function attempt() {
        var h = has.call(HB.handlers, a) ? HB.handlers[a] : null;
        if (typeof h !== "function") { HB.report(a, p, false, "azione sconosciuta"); return fin(); }
        var res;
        try { res = h(p); }
        catch (e) { if (++n < RETRIES) return setTimeout(attempt, RETRY_MS); HB.report(a, p, false, String((e && e.message) || e)); return fin(); }
        if (res === false) { if (++n < RETRIES) return setTimeout(attempt, RETRY_MS); HB.report(a, p, false, "app non pronta"); return fin(); }
        HB.report(a, p, true); fin();
      })();
    },
    runFromURL: function () {
      var q = new URLSearchParams(location.search), a = q.get("hub_action");
      if (!a) return;
      var raw = q.get("hub_params") || "{}", p = {};
      if (raw.length <= 2000) { try { p = clean(JSON.parse(raw)) || {}; } catch (e) {} }
      // i parametri si tolgono dall'URL solo a azione conclusa: se l'app si ricarica prima (es. il service worker prende il controllo), l'azione riparte
      var strip = function () {
        try {
          var u = new URL(location.href);
          u.searchParams.delete("hub_action"); u.searchParams.delete("hub_params");
          history.replaceState(null, "", u.pathname + u.search + u.hash);
        } catch (e) {}
      };
      var run = function () { HB.dispatch(a, p, strip); };
      if (document.readyState === "complete") setTimeout(run, 300);
      else window.addEventListener("load", function () { setTimeout(run, 300); });
    }
  });
})();

  function J(k,d){try{var v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}}
  HubBridge.register("bio",{
    version:(typeof APP_VERSION!=="undefined"?APP_VERSION:null),
    snapshot:function(){
      var s=J("piano_invernale_v2",{}),cm=s.completedMeals||{},oggi=["Dom","Lun","Mar","Mer","Gio","Ven","Sab"][new Date().getDay()],tot=0,hoy=0,k;
      for(k in cm){if(cm[k]){tot++;if(k.indexOf(oggi+"-")===0)hoy++;}}
      var evo=0,e=s.evoCount||{};for(k in e)evo+=e[k]||0;
      var settimana={},spesa=[];
      try{DAYS.forEach(function(d){settimana[d]=["colazione","pranzo","cena"].map(function(m){var k=d+"-"+m;return [m,String(getEffectiveMeal(d,m).text).slice(0,160),state.completedMeals[k]?1:state.skippedMeals[k]?-1:0];});});}catch(x){}
      try{groceryGroups().forEach(function(g){g.items.forEach(function(i){if(!state.groceryChecked[i.id])spesa.push(i.name+" · "+fmtGroc(i,state.peopleCount));});});
        (state.customGroceries||[]).forEach(function(c){if(!c.checked)spesa.unshift(String(c.name));});}catch(x){}
      var giorni={},PZ={uova:50,mela:150,pera:150,arancia:130,limone:40};
      try{DAYS.forEach(function(d){var tot={};["colazione","pranzo","cena"].forEach(function(m){
          if(state.skippedMeals[d+"-"+m])return;var e=getEffectiveMeal(d,m),dd=!e.legacy&&e.dish&&getDish(e.dish);if(!dd)return;
          dd.items.forEach(function(it){tot[it[0]]=(tot[it[0]]||0)+it[1]*e.k;});});
        giorni[d]=Object.keys(tot).map(function(id){var f=getFood(id);if(!f)return null;
          var q=PZ[id]?Math.ceil(tot[id]*state.peopleCount/PZ[id])+" pz":fmtGroc({unit:"g",qty:tot[id]},state.peopleCount);
          return (f.name+" · "+q).slice(0,60)+(state.groceryChecked["g_"+id]?" ✓":"");}).filter(Boolean).sort();});}catch(x){}
      var out={spesa_giorni:giorni,piatti_settimana:settimana,spesa_totale:spesa.length,lista_spesa:spesa.slice(0,60).map(function(v){return v.slice(0,60);}),protocollo:s.dietMode||"standard",aderenza_settimana:tot+"/21",pasti_completati_oggi:hoy+"/3",evo_medio_giorno:(evo/7).toFixed(1)};
      while(JSON.stringify(out).length>7800&&out.lista_spesa.length)out.lista_spesa.pop();
      if(JSON.stringify(out).length>7800){DAYS.forEach(function(d){settimana[d].forEach(function(m){m[1]=m[1].slice(0,80);});});}
      return out;
    },
    actions:{
      log_checkin:function(){switchTab("kpi");},
      open_plan:function(p){
        switchTab("settimana");
        var d=p&&typeof p.day==="string"?p.day:"";
        if(d&&DAYS.indexOf(d)>=0){if(typeof selectDay!=="function")return false;selectDay(d);}
      },
      open_grocery:function(){switchTab("spesa");},
      open_rules:function(){switchTab("regole");}
    }
  });
})();
