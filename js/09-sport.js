/* === Bio v4.5: diete per sportivi ===
 * Riferimenti: ACSM / Academy of Nutrition and Dietetics / Dietitians of Canada 2016;
 * ISSN protein and exercise 2017; consenso CIO sul REDs 2023.
 * Solo adulti, solo apporto di mantenimento (nessun deficit). */
(function(){
  var TYPES={resistenza:{label:'Resistenza',p:1.6},forza:{label:'Forza',p:1.8},squadra:{label:'Squadra / intermittenti',p:1.6}};
  /* carboidrati g/kg: dentro le fasce ACSM 3-5, 5-7, 6-10, 8-12 */
  var LOADS={riposo:{label:'Riposo',c:3},leggero:{label:'Leggero',c:4},moderato:{label:'Moderato (circa 1 h)',c:6},alto:{label:'Alto (1-3 h)',c:8},molto:{label:'Molto alto (oltre 4 h)',c:10}};
  var FAT_SHARE=0.25, MEALS=['colazione','pranzo','cena'];

  function cfg(){return state.sport;}
  function ready(){var s=cfg();return state.dietMode==='sport'&&s.weight>=35&&s.weight<=150&&s.age>=18&&s.age<=99;}
  window.sportReady=ready;
  function targets(d){
    var s=cfg(),w=s.weight,c=LOADS[s.days[d]].c*w,p=TYPES[s.type].p*w,kcal=(4*c+4*p)/(1-FAT_SHARE);
    return {c:c,p:p,f:kcal*FAT_SHARE/9,kcal:kcal};
  }
  function training(d){return cfg().days[d]!=='riposo';}
  function heavy(d){return cfg().days[d]==='alto'||cfg().days[d]==='molto';}
  function shares(d){
    if(heavy(d))return {colazione:.20,merenda:.14,pre:.12,pranzo:.22,post:.12,cena:.20};
    return training(d)?{colazione:.25,pre:.10,pranzo:.30,post:.10,cena:.25}:{colazione:.30,pranzo:.40,cena:.30};
  }

  /* Modelli: [nome, categoria, proteine, carboidrati, contorni fissi, condimento] */
  var B=[['Yogurt greco, avena e frutta','jolly','yogurt_greco',[['avena',.65],['banana',.35]],[['mirtilli',100]],'noci'],
         ['Skyr, pane, miele e frutta','jolly','skyr',[['pane_int',.75],['miele',.25]],[['kiwi',120]],'mandorle']];
  var BV=[B[0],B[1]];
  function M(name,cat,prot,carbs,veg,fat){return [name,cat,prot,carbs,veg,fat||'evo'];}
  var RISO=[['riso_basmati',1]],PASTA=[['pasta_semola',.75],['pane_comune',.25]],PANE=[['pane_int',1]],PATATE=[['patate',.6],['pane_comune',.4]],FARRO=[['farro',.7],['pane_int',.3]],GNOCCHI=[['gnocchi_patate',.8],['pane_comune',.2]];
  var PLAN={
    Lun:[M('Pasta al pollo e broccoli','bianca','pollo',PASTA,[['broccoli',150]]),M('Merluzzo, patate e bietole','pesce','merluzzo',PATATE,[['bietole',200]])],
    Mar:[M('Riso, tacchino e zucchine','bianca','tacchino',RISO,[['zucchine',200]]),M('Uova, pane e spinaci','jolly','uova',PANE,[['spinaci',150]])],
    Mer:[M('Farro con pollo, ceci e finocchi','bianca','pollo',FARRO,[['ceci',120],['finocchi',150]]),M('Salmone, riso e cavolfiore','pesce','salmone_fresco',RISO,[['cavolfiore',200]])],
    Gio:[M('Gnocchi al manzo e carote','rossa','filetto_manzo',GNOCCHI,[['carote',150]]),M('Fiocchi di latte, pane e finocchi','jolly','fiocchi_latte',PANE,[['finocchi',150]])],
    Ven:[M('Pasta al tonno con spinaci','pesce','tonno_nat',PASTA,[['spinaci',150]]),M('Pollo, patate e cicoria','bianca','pollo',PATATE,[['cicoria',150]])],
    Sab:[M('Riso, lenticchie, uova e zucca','legumi','uova',RISO,[['lenticchie',150],['zucca',200]]),M('Orata, pane e carciofi','pesce','orata',PANE,[['carciofi',150]])],
    Dom:[M('Pasta, fagioli, parmigiano e cavolo nero','legumi','parmigiano',PASTA,[['borlotti',150],['cavolo_nero',120]]),M('Tacchino, patate e broccoli','bianca','tacchino',PATATE,[['broccoli',150]])]
  };
  var PLANV={
    Lun:[M('Pasta al tofu e broccoli','legumi','tofu',PASTA,[['broccoli',150]]),M('Uova, patate e bietole','jolly','uova',PATATE,[['bietole',200]])],
    Mar:[M('Riso, ceci, tofu e zucchine','legumi','tofu',RISO,[['ceci',120],['zucchine',200]]),M('Seitan, pane e spinaci','legumi','seitan',PANE,[['spinaci',150]])],
    Mer:[M('Farro, tempeh e finocchi','legumi','tempeh',FARRO,[['finocchi',150]]),M('Fiocchi di latte, riso e cavolfiore','jolly','fiocchi_latte',RISO,[['cavolfiore',200]])],
    Gio:[M('Gnocchi al seitan e carote','legumi','seitan',GNOCCHI,[['carote',150]]),M('Tofu, pane e finocchi','legumi','tofu',PANE,[['finocchi',150]])],
    Ven:[M('Pasta, lenticchie, seitan e spinaci','legumi','seitan',PASTA,[['lenticchie',120],['spinaci',150]]),M('Uova, patate e cicoria','jolly','uova',PATATE,[['cicoria',150]])],
    Sab:[M('Riso, edamame, uova e zucca','legumi','uova',RISO,[['edamame',120],['zucca',200]]),M('Tempeh, pane e carciofi','legumi','tempeh',PANE,[['carciofi',150]])],
    Dom:[M('Pasta, fagioli, parmigiano e cavolo nero','legumi','parmigiano',PASTA,[['borlotti',150],['cavolo_nero',120]]),M('Tofu, patate e broccoli','legumi','tofu',PATATE,[['broccoli',150]])]
  };
  var SNACK={pre:[['banana',.5],['gallette_riso',.3],['miele',.2]],post:[['pane_comune',.5],['miele',.3],['banana',.2]],merenda:[['banana',.35],['gallette_riso',.3],['miele',.35]]};

  function model(d,m){
    var v=cfg().veg,i=DAYS.indexOf(d);
    return m==='colazione'?(v?BV:B)[i%2]:(v?PLANV:PLAN)[d][m==='pranzo'?0:1];
  }
  /* Risolve i grammi: fonte di carboidrati, proteica e grassa per centrare il bersaglio del pasto */
  function solve(t,prot,carbs,veg,fat){
    var P=getFood(prot),F=getFood(fat),C=carbs.map(function(x){return [getFood(x[0]),x[1]];});
    var mix={c:0,p:0,f:0};C.forEach(function(x){['c','p','f'].forEach(function(k){mix[k]+=x[0][k]*x[1]/100;});});
    var fix={c:0,p:0,f:0};veg.forEach(function(x){var f=getFood(x[0]);['c','p','f'].forEach(function(k){fix[k]+=f[k]*x[1]/100;});});
    var cap={uova:150,yogurt_greco:300,skyr:300,fiocchi_latte:250,parmigiano:50}[prot]||250,B2=getFood('albume');
    var gc=0,gp=0,gf=0,gb=0,minP={uova:100,parmigiano:20}[prot]||40;
    for(var i=0;i<30;i++){
      gc=Math.max(0,(t.c-fix.c-(P.c*gp+B2.c*gb)/100-F.c*gf/100)/mix.c);
      var need=t.p-fix.p-mix.p*gc-F.p*gf/100;
      gp=Math.min(cap,Math.max(minP,need/(P.p/100)));
      gb=Math.min(300,Math.max(0,(need-P.p*gp/100)/(B2.p/100)));
      gf=Math.max(0,(t.f-fix.f-mix.f*gc-(P.f*gp+B2.f*gb)/100)/(F.f/100));
    }
    var items=[[prot,gp],['albume',gb]].concat(C.map(function(x){return [x[0].id,gc*x[1]];}),veg,[[fat,gf]]);
    return items.map(function(x){return [x[0],Math.round(x[1]/5)*5];}).filter(function(x){return x[1]>0;});
  }
  function mealTarget(d,m){var t=targets(d),s=shares(d)[m];return {c:t.c*s,p:t.p*s,f:t.f*s,kcal:t.kcal*s};}
  function sportDish(d,m){
    var md=model(d,m),load=cfg().days[d],veg=md[4],carbs=md[3];
    if(load==='alto'||load==='molto'){
      carbs=carbs.map(function(x){return [x[0]==='pane_int'?'pane_comune':x[0],x[1]];});
      if(m!=='colazione')veg=veg.concat(load==='molto'?[['banana',150],['miele',20]]:[['banana',100]]);
    }
    if(load==='molto'&&cfg().type!=='forza')veg=veg.map(function(x){return /^(ceci|lenticchie|borlotti|edamame)$/.test(x[0])?[x[0],Math.round(x[1]*.5)]:x;});
    return {id:'sp_'+d+'_'+m,name:md[0],cat:md[1],items:solve(mealTarget(d,m),md[2],carbs,veg,md[5])};
  }
  /* Spuntini: tre piccole fonti di carboidrati; dopo l'allenamento si aggiunge lo yogurt per le proteine */
  function snack(d,m){
    var t=mealTarget(d,m),items=[];
    var protId=m!=='pre'?(cfg().veg?'yogurt_soia':'yogurt_greco'):null,c=t.c;
    if(protId){var f=getFood(protId),g=Math.min(300,Math.round((t.p*(m==='merenda'?.5:.65))/(f.p/100)/5)*5);items.push([protId,g]);c-=f.c*g/100;}
    if(m==='merenda'){var nf=getFood('mandorle'),ng=Math.round(Math.min(30,t.f*.7/(nf.f/100))/5)*5;if(ng>0){items.push(['mandorle',ng]);c-=nf.c*ng/100;}}
    SNACK[m].forEach(function(x){var f=getFood(x[0]),g=Math.round(Math.max(0,c*x[1])/(f.c/100)/5)*5;if(g>0)items.push([x[0],g]);});
    return items;
  }
  window.sportSnacks=function(d){
    if(!ready()||!training(d))return [];
    return (heavy(d)?[{key:'merenda',label:'Merenda',items:snack(d,'merenda')}]:[]).concat([{key:'pre',label:'Spuntino prima dell\'allenamento',items:snack(d,'pre')},{key:'post',label:'Recupero dopo l\'allenamento',items:snack(d,'post')}]);
  };

  var baseDish=window.getDish;
  window.getDish=function(id){
    var x=/^sp_([A-Za-z]{3})_(colazione|pranzo|cena)$/.exec(id||'');
    if(x)return ready()?sportDish(x[1],x[2]):baseDish(PLAN_DISHES[x[1]][x[2]]);
    return baseDish(id);
  };
  var baseEff=window.getEffectiveMeal;
  window.getEffectiveMeal=function(d,m){
    if(!ready())return baseEff(d,m);
    var key=d+'-'+m,sw=state.sportSwaps[key],dd=sw&&getDish(sw.dish),n,k=1,portion=1;
    if(dd){portion=sw.portion||1;var base=dishNutri(dd,1).kcal;k=base?mealTarget(d,m).kcal/base*portion:portion;}
    else{dd=window.getDish('sp_'+d+'_'+m);sw=null;}
    n=dishNutri(dd,k);
    return {dish:dd.id,text:dd.name,cat:dd.cat,swapped:!!sw,adapted:false,tags:[],portion:portion,k:k,n:n,legacy:false};
  };

  /* In modalità sportivo le sostituzioni restano separate dal piano invernale */
  var basePick=window.applyMealSwap;
  window.applyMealSwap=function(id,portion){
    if(!ready())return basePick(id,portion);
    if(!swapTarget)return;state.sportSwaps[swapTarget.day+'-'+swapTarget.meal]={dish:id,portion:portion||1};
    saveState();closeSwapModal();renderPlan();renderKPIs();toast('Pasto salvato: grammi adattati al tuo fabbisogno');
  };
  var baseReset=window.resetMealSwap;
  window.resetMealSwap=function(){
    if(!ready())return baseReset.apply(this,arguments);
    delete state.sportSwaps[swapTarget.day+'-'+swapTarget.meal];saveState();closeSwapModal();renderPlan();renderKPIs();
  };
  var basePortion=window.setPortion;
  window.setPortion=function(p){
    if(!ready())return basePortion(p);
    toast('In modalità sportivo i grammi seguono peso e allenamento');
  };
  var baseBal=window.autoBalanceWeek;
  window.autoBalanceWeek=function(){
    if(state.dietMode!=='sport')return baseBal.apply(this,arguments);
    toast('La dieta sportiva è già calcolata sui tuoi dati');
  };

  /* Pannello impostazioni */
  function opts(map,sel){return Object.keys(map).map(function(k){return '<option value="'+k+'"'+(k===sel?' selected':'')+'>'+map[k].label+'</option>';}).join('');}
  function renderBox(){
    var box=document.getElementById('sport-box');if(!box)return;
    var on=state.dietMode==='sport';box.classList.toggle('hidden',!on);
    document.getElementById('goal-pills').classList.toggle('hidden',on);
    if(!on)return;
    var s=cfg();
    box.innerHTML='<div class="row-gap" style="flex-wrap:nowrap;"><label class="stack" style="flex:1;gap:4px;font-size:var(--fs-xs);">Peso (kg)<input id="sp-weight" class="input" type="number" inputmode="decimal" min="35" max="150" value="'+(s.weight||'')+'" onchange="setSport(\'weight\',this.value)"></label>'+
      '<label class="stack" style="flex:1;gap:4px;font-size:var(--fs-xs);">Età<input id="sp-age" class="input" type="number" inputmode="numeric" min="18" max="99" value="'+(s.age||'')+'" onchange="setSport(\'age\',this.value)"></label></div>'+
      '<label class="stack" style="gap:4px;font-size:var(--fs-xs);">Tipo di sport<select id="sp-type" class="input" onchange="setSport(\'type\',this.value)">'+opts(TYPES,s.type)+'</select></label>'+
      '<label class="row-gap" style="font-size:var(--fs-sm);"><input id="sp-veg" type="checkbox"'+(s.veg?' checked':'')+' onchange="setSport(\'veg\',this.checked)"> Vegetariana</label>'+
      '<div style="font-size:var(--fs-xs);">Allenamento della settimana</div>'+
      DAYS.map(function(d){return '<label class="row-gap" style="flex-wrap:nowrap;font-size:var(--fs-sm);"><span style="width:34px;">'+d+'</span><select id="sp-day-'+d+'" class="input" style="flex:1;" onchange="setSportDay(\''+d+'\',this.value)">'+opts(LOADS,s.days[d])+'</select></label>';}).join('')+
      (ready()?'':'<div class="coach-alert warn">Inserisci peso (35-150 kg) ed età (da 18 anni) per calcolare la dieta. Fino ad allora resta il piano base.</div>')+
      '<div class="muted" style="font-size:var(--fs-xs);">Per adulti sani. Con patologie (per esempio renali o diabete), gravidanza, allattamento o disturbi alimentari, parlane prima con medico o dietista.</div>';
  }
  function refresh(){saveState();renderBox();renderPlan();renderKPIs();renderGrocery();}
  window.setSport=function(k,v){
    if(k==='weight'||k==='age')v=Math.max(0,parseFloat(v)||0);
    cfg()[k]=v;refresh();
  };
  window.setSportDay=function(d,v){if(LOADS[v]){cfg().days[d]=v;refresh();}};
  /* Riquadro nella scheda del giorno: bersaglio, spuntini, indicazioni */
  function r(n){return Math.round(n);}
  function itemsText(items){return items.map(function(it){var f=getFood(it[0]);return esc(f.name)+' '+it[1]+' g';}).join(' · ');}
  function renderDay(){
    var el=document.getElementById('sport-day');if(!el)return;
    el.classList.toggle('hidden',!ready());if(!ready())return;
    var d=state.selectedDay,t=targets(d),w=cfg().weight,l=LOADS[cfg().days[d]];
    el.innerHTML='<h2 style="font-size:15px;font-weight:800;">Sport · '+esc(DAY_NAMES[d])+' · '+esc(l.label)+'</h2>'+
      '<div class="font-mono" style="font-size:var(--fs-sm);">Obiettivo: '+r(t.kcal)+' kcal · P '+r(t.p)+' g · C '+r(t.c)+' g · G '+r(t.f)+' g</div>'+
      sportSnacks(d).map(function(s){return '<div class="stack" style="gap:2px;"><strong style="font-size:var(--fs-sm);">'+s.label+'</strong><span class="muted" style="font-size:var(--fs-xs);">'+itemsText(s.items)+'</span></div>';}).join('')+
      '<div class="muted" style="font-size:var(--fs-xs);line-height:1.45;">Acqua: '+r(5*w)+'-'+r(10*w)+' ml nelle 2-4 ore prima'+(training(d)?'; durante 0,4-0,8 litri l\'ora':'')+'.'+
      (cfg().days[d]==='alto'||cfg().days[d]==='molto'?' Oltre 1 ora di lavoro: 30-60 g di carboidrati l\'ora (fino a 90 g oltre 2 ore e mezza).':'')+
      '<br>Grammature a crudo per pasta, riso, carne e pesce. È una stima da verificare su fame, peso e rendimento: stanchezza persistente, cali di prestazione, infortuni ripetuti o ciclo irregolare richiedono un medico.</div>';
  }
  var _p=window.renderPlan;window.renderPlan=function(){_p.apply(this,arguments);renderDay();renderBox();};
})();
