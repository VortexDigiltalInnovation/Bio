/* === Bio v4.7: controllo di peso e misure (valido con ogni protocollo) ===
 * BMI: classi OMS per adulti. Rapporto vita/altezza: fasce NICE NG246. */
(function(){
  var F={w:{l:'Peso',u:'kg',min:30,max:300},waist:{l:'Vita',u:'cm',min:40,max:200},hips:{l:'Fianchi',u:'cm',min:40,max:200},chest:{l:'Torace',u:'cm',min:40,max:200},thigh:{l:'Coscia',u:'cm',min:20,max:120},arm:{l:'Braccio',u:'cm',min:10,max:80}};
  var metric='w';
  function B(){return state.body;}
  function fmt(n){return (Math.round(n*10)/10).toString().replace('.',',');}
  function itDate(d){return d.split('-').reverse().join('/');}
  function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
  function series(k){return B().entries.filter(function(e){return e[k]>0;});}
  function last(k){var s=series(k);return s.length?s[s.length-1]:null;}
  function num(v){return parseFloat(String(v).replace(',','.'));}
  function adult(){return B().age>=18;}
  function bmi(w){return w/Math.pow(B().height/100,2);}

  window.saveBodyProfile=function(){
    var h=num(document.getElementById('bd-height').value),a=num(document.getElementById('bd-age').value),g=num(document.getElementById('bd-goal').value);
    B().height=h>=100&&h<=230?h:0;B().age=a>=5&&a<=110?Math.floor(a):0;
    B().goal=0;
    if(g>=30&&g<=300){
      if(!adult()||!B().height)toast('Per un obiettivo servono età (da 18 anni) e altezza');
      else if(bmi(g)<18.5)toast('Obiettivo non salvato: sarebbe sottopeso per la tua altezza. Parlane con un medico.');
      else B().goal=g;
    }
    saveState();renderBody();
  };
  window.addBodyEntry=function(){
    var d=document.getElementById('bd-date').value,e={d:d},n=0,bad=[];
    if(!d||d>today()){toast('Scegli una data valida');return;}
    Object.keys(F).forEach(function(k){
      var raw=document.getElementById('bd-'+k).value.trim();if(!raw)return;
      var v=num(raw);if(v>=F[k].min&&v<=F[k].max){e[k]=v;n++;}else bad.push(F[k].l);
    });
    if(bad.length){toast('Controlla il valore di: '+bad.join(', '));return;}
    if(!n){toast('Inserisci almeno una misura');return;}
    var old=B().entries.filter(function(x){return x.d===d;})[0];
    B().entries=B().entries.filter(function(x){return x.d!==d;});
    B().entries.push(Object.assign({},old,e));
    B().entries.sort(function(a,b){return a.d<b.d?-1:1;});
    B().entries=B().entries.slice(-520);
    var lw=last('w');if(e.w&&lw&&lw.d===d&&state.sport.weight){state.sport.weight=e.w;renderPlan();}
    Object.keys(F).forEach(function(k){document.getElementById('bd-'+k).value='';});
    saveState();renderBody();toast('Misure salvate');
  };
  window.delBodyEntry=function(d){
    if(!confirm('Eliminare le misure del '+itDate(d)+'?'))return;
    B().entries=B().entries.filter(function(x){return x.d!==d;});saveState();renderBody();
  };
  window.setBodyMetric=function(k){metric=k;renderBody();};

  function chart(){
    var s=series(metric).slice(-26),u=F[metric].u;
    if(s.length<2)return '<div class="muted" style="font-size:var(--fs-sm);">Il grafico compare dalla seconda rilevazione.</div>';
    var t=s.map(function(e){return Date.parse(e.d);}),v=s.map(function(e){return e[metric];});
    var goal=metric==='w'&&B().goal?B().goal:null,all=goal?v.concat(goal):v;
    var lo=Math.min.apply(null,all),hi=Math.max.apply(null,all),pad=Math.max((hi-lo)*.15,1);lo-=pad;hi+=pad;
    function x(i){return 38+(t[i]-t[0])/(t[t.length-1]-t[0]||1)*254;}
    function y(n){return 112-(n-lo)/(hi-lo)*100;}
    return '<svg viewBox="0 0 300 132" style="width:100%;max-width:560px;height:auto;" role="img" aria-label="Andamento '+F[metric].l+' da '+fmt(v[0])+' a '+fmt(v[v.length-1])+' '+u+'">'+
      [lo+pad,hi-pad].map(function(n){return '<line x1="38" x2="292" y1="'+y(n)+'" y2="'+y(n)+'" stroke="currentColor" stroke-opacity=".15"/><text x="0" y="'+(y(n)+4)+'" font-size="10" fill="currentColor">'+fmt(n)+'</text>';}).join('')+
      (goal?'<line x1="38" x2="292" y1="'+y(goal)+'" y2="'+y(goal)+'" stroke="var(--cyan)" stroke-dasharray="5 4"/>':'')+
      '<polyline fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" points="'+v.map(function(n,i){return x(i)+','+y(n);}).join(' ')+'"/>'+
      v.map(function(n,i){return '<circle cx="'+x(i)+'" cy="'+y(n)+'" r="3" fill="var(--accent)"/>';}).join('')+
      '<text x="38" y="129" font-size="10" fill="currentColor">'+itDate(s[0].d)+'</text><text x="292" y="129" font-size="10" text-anchor="end" fill="currentColor">'+itDate(s[s.length-1].d)+'</text></svg>';
  }
  function indices(){
    var out=[],w=last('w'),wa=last('waist'),h=B().height;
    if(!adult()||!h)return '<div class="muted" style="font-size:var(--fs-sm);">Inserisci altezza ed età per vedere gli indici (le fasce valgono dai 18 anni).</div>';
    if(w){var b=bmi(w.w);out.push('<div><strong>BMI '+fmt(b)+'</strong> · '+(b<18.5?'sottopeso: parlane con un medico':b<25?'normopeso':b<30?'sovrappeso':'obesità')+'</div>');}
    if(wa){var q=wa.waist/h;q=Math.floor(q*100)/100;out.push('<div><strong>Vita/altezza '+q.toFixed(2).replace('.',',')+'</strong> · '+(q<0.4?'sotto la fascia di riferimento':q<0.5?'nessun rischio aggiuntivo':q<0.6?'rischio aumentato':'rischio alto')+'</div>');}
    return out.length?out.join('')+'<div class="muted" style="font-size:var(--fs-xs);">Indicatori orientativi, non una diagnosi. Il BMI non distingue muscolo e grasso e non vale in gravidanza.</div>':'';
  }
  window.renderBody=function(){
    var box=document.getElementById('body-out');if(!box)return;
    var b=B();
    ['height','age','goal'].forEach(function(k){var el=document.getElementById('bd-'+k);if(el!==document.activeElement)el.value=b[k]||'';});
    var dt=document.getElementById('bd-date');dt.max=today();if(!dt.value)dt.value=today();
    var summary=Object.keys(F).map(function(k){
      var s=series(k);if(!s.length)return '';
      var cur=s[s.length-1][k],diff=cur-s[0][k];
      return '<div class="row font-mono" style="font-size:var(--fs-sm);"><span>'+F[k].l+'</span><span><strong>'+fmt(cur)+' '+F[k].u+'</strong>'+(s.length>1?' <span class="muted">('+(diff>0?'+':'')+fmt(diff)+' dal '+itDate(s[0].d)+')</span>':'')+'</span></div>';
    }).join('');
    var lw=last('w'),goal='';
    if(b.goal&&lw){var left=lw.w-b.goal;goal='<div style="font-size:var(--fs-sm);">Obiettivo '+fmt(b.goal)+' kg · '+(Math.abs(left)<0.5?'raggiunto':'differenza '+fmt(Math.abs(left))+' kg')+'</div>';}
    if(!b.entries.length){box.innerHTML='<div class="muted" style="font-size:var(--fs-sm);">Nessuna misura registrata.</div>'+indices();return;}
    box.innerHTML=summary+goal+
      '<div class="row-gap" style="gap:6px;">'+Object.keys(F).filter(function(k){return series(k).length;}).map(function(k){return '<button type="button" class="pill-btn'+(k===metric?' active':'')+'" aria-pressed="'+(k===metric)+'" onclick="setBodyMetric(\''+k+'\')">'+F[k].l+'</button>';}).join('')+'</div>'+
      chart()+indices()+
      '<details><summary style="font-size:var(--fs-sm);font-weight:800;cursor:pointer;">Storico ('+b.entries.length+')</summary><div class="stack" style="gap:6px;margin-top:8px;">'+
      b.entries.slice().reverse().map(function(e){return '<div class="row" style="flex-wrap:nowrap;gap:8px;"><span style="font-size:var(--fs-xs);">'+itDate(e.d)+' · '+Object.keys(F).filter(function(k){return e[k];}).map(function(k){return F[k].l+' '+fmt(e[k]);}).join(' · ')+'</span><button type="button" class="btn icon-btn" aria-label="Elimina" onclick="delBodyEntry(\''+e.d+'\')">✕</button></div>';}).join('')+'</div></details>';
  };
  var _rk=window.renderKPIs;window.renderKPIs=function(){_rk.apply(this,arguments);renderBody();remind();};
  function remind(){
    var el=document.getElementById('measure-reminder');if(!el)return;
    var e=B().entries,last=e.length?e[e.length-1].d:'',until='';try{until=localStorage.getItem('bio_measure_snooze')||'';}catch(x){}
    var days=last?Math.round((Date.parse(today())-Date.parse(last))/864e5):0;
    el.classList.toggle('hidden',!(days>=7&&until<today()));
  }
  window.openMeasures=function(){switchTab('kpi');var d=document.querySelector('#body-panel details');d.open=true;d.scrollIntoView({block:'center'});};
  window.snoozeMeasures=function(){var d=new Date(Date.now()+2*864e5);try{localStorage.setItem('bio_measure_snooze',d.toISOString().slice(0,10));}catch(x){}remind();};
  var _rpm=window.renderPlan;window.renderPlan=function(){_rpm.apply(this,arguments);remind();};
  window.addEventListener('DOMContentLoaded',remind);
  window.addEventListener('DOMContentLoaded',renderBody);
})();
