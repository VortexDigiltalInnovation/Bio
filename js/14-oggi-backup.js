/* === Schermata Oggi: aperta sul prossimo pasto, quelli fatti in una riga === */
(function(){
  var base=window.getDish;
  window.getDish=function(id){var d=base(id);return d&&/^sp_/.test(id)&&/^sp_/.test(d.id)?seasonalize.dish(d):d;};
  var open={};
  function focus(){
    if(state.selectedDay!==todayShort())return;
    var cards=document.querySelectorAll('#day-meals-container .meal-card'),h=new Date().getHours(),from=h<11?0:h<16?1:2,next=-1;
    ['colazione','pranzo','cena'].forEach(function(m,i){
      var k=state.selectedDay+'-'+m,c=cards[i];if(!c)return;
      var off=!!(state.completedMeals[k]||state.skippedMeals[k]);
      if(!off&&i>=from&&next<0){next=i;c.classList.add('next-meal');var t=document.createElement('div');t.className='next-tag';t.textContent='Prossimo pasto';c.insertBefore(t,c.firstChild);}
      if(off){c.classList.toggle('compact',!open[k]);c.addEventListener('click',function(e){if(e.target.closest('button,input,a'))return;open[k]=!open[k];c.classList.toggle('compact',!open[k]);});}
    });
  }
  var rp=window.renderPlan;window.renderPlan=function(){rp.apply(this,arguments);focus();};
  window.addEventListener('DOMContentLoaded',function(){
    document.querySelectorAll('[data-season]').forEach(function(e){e.textContent='Piano '+({inverno:'invernale',primavera:'di primavera',estate:'estivo',autunno:'autunnale'})[SEASON];});
    BATCH_ITEMS.forEach(function(b){b.text=seasonalize.text(b.text);});
    state.selectedDay=todayShort();renderPlan();if(typeof renderBatch==='function')renderBatch();
  });
})();

/* === Backup automatico cifrato ===
 * Il codice (casuale, 128 bit) resta sul dispositivo. Dal codice derivano l'identificativo e la chiave AES:
 * il server riceve solo dati cifrati che non può leggere. */
(function(){
  var URL_BASE='https://bio-backup.vortexdigitalinnovation.workers.dev',KEY='bio_backup_code',timer=0,lastSent='';
  function get(){try{return localStorage.getItem(KEY)||'';}catch(e){return '';}}
  function set(v){try{v?localStorage.setItem(KEY,v):localStorage.removeItem(KEY);}catch(e){}}
  function hex(b){return Array.from(new Uint8Array(b)).map(function(x){return x.toString(16).padStart(2,'0');}).join('');}
  function clean(c){return String(c||'').toLowerCase().replace(/[^0-9a-f]/g,'');}
  function pretty(c){return c.match(/.{4}/g).join('-');}
  async function derive(code){
    var enc=new TextEncoder(),id=hex(await crypto.subtle.digest('SHA-256',enc.encode('bio-id:'+code)));
    var raw=await crypto.subtle.digest('SHA-256',enc.encode('bio-key:'+code));
    return {id:id,key:await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])};
  }
  function b64(u){var s='';for(var i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s);}
  function unb64(s){return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0);});}
  function say(t){var e=document.getElementById('bk-status');if(e)e.textContent=t;}
  async function send(force){
    var code=get();if(!code)return;
    var body=JSON.stringify({data:state,proProfile:loadProProfile()});
    if(!force&&body===lastSent)return;
    try{
      var k=await derive(code),iv=crypto.getRandomValues(new Uint8Array(12));
      var ct=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},k.key,new TextEncoder().encode(body));
      var r=await fetch(URL_BASE+'/v1/'+k.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({iv:b64(iv),ct:b64(new Uint8Array(ct))})});
      if(!r.ok)throw new Error('HTTP '+r.status);
      lastSent=body;say('Ultimo salvataggio: '+new Date().toLocaleString('it-IT'));
    }catch(e){say('Salvataggio non riuscito: riprovo alla prossima modifica.');console.warn('backup',e.message);}
  }
  var save=window.saveState;
  window.saveState=function(){save.apply(this,arguments);if(get()){clearTimeout(timer);timer=setTimeout(send,15000);}};
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')send();});
  function render(){
    var b=document.getElementById('bk-box');if(!b)return;var code=get();
    b.innerHTML=code
      ?'<div style="font-size:var(--fs-sm);">Attivo. Conserva questo codice fuori dal telefono: è l\'unico modo per recuperare i dati.</div><code id="bk-code" style="font-size:15px;word-break:break-all;user-select:all;">'+pretty(code)+'</code>'+
        '<div class="row-gap"><button type="button" class="btn" onclick="backupCopy()">Copia codice</button><button type="button" class="btn" onclick="backupNow()">Salva ora</button><button type="button" class="btn btn-danger" onclick="backupOff()">Disattiva ed elimina la copia</button></div>'
      :'<div style="font-size:var(--fs-sm);">Salva piano e misure in forma cifrata su Cloudflare, a ogni modifica. Le foto restano sul telefono.</div><button type="button" class="btn btn-accent" onclick="backupOn()">Attiva backup automatico</button>'+
        '<label class="stack" style="gap:4px;font-size:var(--fs-sm);">Hai già un codice?<input id="bk-input" class="input" autocomplete="off" spellcheck="false" placeholder="Incolla il codice"></label><button type="button" class="btn" onclick="backupRestore()">Recupera i dati</button>';
  }
  window.backupOn=async function(){set(hex(crypto.getRandomValues(new Uint8Array(16))));render();await send(true);};
  window.backupNow=function(){send(true);};
  window.backupCopy=function(){navigator.clipboard.writeText(pretty(get())).then(function(){toast('Codice copiato');},function(){toast('Tieni premuto sul codice per copiarlo');});};
  window.backupOff=async function(){
    if(!confirm('Disattivare il backup e cancellare la copia online?'))return;
    clearTimeout(timer);
    try{var k=await derive(get()),r=await fetch(URL_BASE+'/v1/'+k.id,{method:'DELETE'});if(!r.ok)throw new Error();}
    catch(e){say('Cancellazione non riuscita: controlla la connessione e riprova.');return;}
    set('');lastSent='';render();say('Backup disattivato.');
  };
  window.backupRestore=async function(){
    var code=clean(document.getElementById('bk-input').value);
    if(code.length!==32){say('Il codice ha 32 caratteri: controllalo.');return;}
    try{
      var k=await derive(code),r=await fetch(URL_BASE+'/v1/'+k.id,{cache:'no-store'});
      if(r.status===404){say('Nessun backup trovato per questo codice.');return;}
      if(!r.ok)throw new Error('HTTP '+r.status);
      var j=await r.json(),plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(j.iv)},k.key,unb64(j.ct)),o=JSON.parse(new TextDecoder().decode(plain));
      if(!confirm('Sostituire i dati di questo telefono con il backup?'))return;
      localStorage.setItem(STORAGE_KEY,JSON.stringify(o));
      if(o.proProfile)localStorage.setItem(PRO_STORAGE_KEY,JSON.stringify(o.proProfile));
      set(code);state=loadState();save();init();render();say('Dati recuperati.');toast('Dati recuperati');
    }catch(e){say('Recupero non riuscito: controlla codice e connessione.');console.warn('restore',e.message);}
  };
  window.addEventListener('DOMContentLoaded',render);
})();
