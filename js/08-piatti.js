/* === Bio v4.0: database ingredienti e piatti === */
(function(){
  var GOAL_MULT={legumi:1.33,pesce:1.17,bianca:1.27,rossa:1,jolly:1.2},PLAN_SET={};Object.keys(PLAN_DISHES).forEach(function(d){Object.keys(PLAN_DISHES[d]).forEach(function(m){PLAN_SET[PLAN_DISHES[d][m]]=1;});});
  var EVO_G=10, pickCat='all', pickPortion=1, builder=[], PORTIONS=[0.5,0.75,1,1.25,1.5,2], ZERO={kcal:0,p:0,c:0,f:0,fi:0};
  var KEYS=['kcal','p','c','f','fi'];
  function foods(){return FOODS.concat(state.customFoods||[]);}
  function dishes(){return DISHES.concat(state.customDishes||[]);}
  window.getFood=function(id){var a=foods();for(var i=0;i<a.length;i++)if(a[i].id===id)return a[i];return null;};
  window.getDish=function(id){var a=dishes();for(var i=0;i<a.length;i++)if(a[i].id===id)return a[i];return null;};
  function sumItems(items,mult){var n={kcal:0,p:0,c:0,f:0,fi:0};(items||[]).forEach(function(it){var fd=getFood(it[0]);if(!fd)return;var k=it[1]*mult/100;KEYS.forEach(function(x){n[x]+=fd[x]*k;});});return n;}
  window.dishNutri=function(dd,portion){return sumItems(dd&&dd.items,portion||1);};
  function isVegDish(dd){return (dd.items||[]).every(function(it){var f=getFood(it[0]);return !f||(f.g!=='pesce'&&f.g!=='carne');});}
  function r(n){return Math.round(n);}
  function r1(n){return (Math.round(n*10)/10).toString().replace('.',',');}
  function chip(n){return r(n.kcal)+' kcal · P '+r(n.p)+' · C '+r(n.c)+' · G '+r(n.f)+' · Fibre '+r(n.fi);}
  function pStr(p){return String(p).replace('.',',');}
  function dishText(id){
    var dd=getDish(id);if(!dd)return 'Piatto non trovato';
    if(id==='if_finestra')return 'Finestra IF ('+state.ifWindow.start+'–'+state.ifWindow.end+'): colazione accorpata ai pasti';
    if(id==='pasto_libero')return 'Pasto libero (jolly)';
    return dd.name;
  }
  function setSwap(d,m,id,portion){var dd=getDish(id);state.mealSwaps[d+'-'+m]={dish:id,portion:portion||1,text:dishText(id),cat:dd.cat};}

  /* Adattamento al protocollo (vegetariano, digiuno 16:8 e 5:2) sui piatti del database */
  window.computeAdaptation=function(d,m,base){
    var p=DIETS[state.dietMode],dish=base.dish,cat=base.cat,tags=[];
    if(p.isVeg&&(cat==='pesce'||cat==='bianca'||cat==='rossa')){dish=(m==='cena')?'tofu_verdure_amare':'ceci_lenticchie_verdure';tags.push('VEG');}
    if(p.ifMode==='16_8'&&m==='colazione'){dish='if_finestra';tags.push('IF 16:8');}
    if(p.ifMode==='5_2'&&state.if52Days.indexOf(d)>=0){
      tags.push('5:2 ~550 KCAL');
      if(m==='colazione')dish='skyr100';
      if(m==='pranzo')dish=p.isVeg?'zuppa_legumi_light':'merluzzo_bietole_52';
      if(m==='cena')dish=p.isVeg?'uovo_cicoria_52':'tacchino_verdure_52';
    }
    var dd=getDish(dish);
    return {dish:dish,text:dishText(dish),cat:dd?dd.cat:cat,adapted:tags.length>0,tags:tags};
  };
  window.getEffectiveMeal=function(d,m){
    var sw=state.mealSwaps[d+'-'+m],dish,portion=1;
    if(sw){
      if(sw.dish&&getDish(sw.dish)){dish=sw.dish;portion=sw.portion||1;}
      else return {text:sw.text||'Voce libera',cat:sw.cat||'legumi',swapped:true,adapted:false,tags:[],dish:null,portion:1,n:ZERO,legacy:true};
    } else dish=PLAN_DISHES[d][m];
    var out;
    if(sw){var dd=getDish(dish);out={dish:dish,text:dishText(dish),cat:dd.cat,swapped:true,adapted:false,tags:[]};}
    else{var ad=computeAdaptation(d,m,{dish:dish,cat:getDish(dish).cat});out={dish:ad.dish,text:ad.text,cat:ad.cat,swapped:false,adapted:ad.adapted,tags:ad.tags};}
    out.portion=portion;out.k=portion*((state.goal==='mantenimento'&&PLAN_SET[out.dish]&&!out.tags.length)?(GOAL_MULT[out.cat]||1):1);out.n=dishNutri(getDish(out.dish),out.k);out.legacy=false;return out;
  };
  window.applyDietToSwaps=function(){
    DAYS.forEach(function(d){['colazione','pranzo','cena'].forEach(function(m){var b=PLAN_DISHES[d][m],ad=computeAdaptation(d,m,{dish:b,cat:getDish(b).cat});if(ad.adapted)setSwap(d,m,ad.dish,1);});});
    saveState();renderPlan();renderKPIs();toast('Protocollo applicato ai pasti');
  };
  window.autoBalanceWeek=function(){
    var changes=0,prof=DIETS[state.dietMode];
    if(!prof.isVeg){
      var rossa=0,pesce=0;
      DAYS.forEach(function(d){['colazione','pranzo','cena'].forEach(function(m){var c=getEffectiveMeal(d,m).cat;if(c==='rossa')rossa++;if(c==='pesce')pesce++;});});
      if(rossa>1){DAYS.slice().reverse().forEach(function(d){['cena','pranzo'].forEach(function(m){if(rossa>1&&getEffectiveMeal(d,m).cat==='rossa'){setSwap(d,m,'uova_amaro',1);rossa--;changes++;}});});}
      if(pesce<2){[['Gio','cena'],['Dom','cena']].forEach(function(x){if(pesce>=2)return;if(getEffectiveMeal(x[0],x[1]).cat!=='pesce'){setSwap(x[0],x[1],'sgombro_bietole_finocchi',1);pesce++;changes++;}});}
    }
    saveState();renderPlan();renderKPIs();toast(changes?'Auto-Bilancia: '+changes+' correzioni':'Settimana già bilanciata');
  };

  /* Editor pasto: selezione dal database, porzione, piatti propri */
  window.openSwapModal=function(day,meal,mode){
    swapTarget={day:day,meal:meal};pickCat='all';allDishes=false;
    var eff=getEffectiveMeal(day,meal);pickPortion=eff.portion||1;
    document.getElementById('swap-title').textContent='Cambia pasto';
    document.getElementById('swap-sub').textContent=DAY_NAMES[day]+' · '+meal.toUpperCase();
    var s=document.getElementById('dish-search');if(s)s.value='';
    renderMealEditor();document.getElementById('swap-modal').classList.add('open');
  };
  function vegOnly(){return DIETS[state.dietMode].isVeg;}
  function renderMealEditor(){
    if(!swapTarget)return;
    var eff=getEffectiveMeal(swapTarget.day,swapTarget.meal);
    var at=PORTIONS.indexOf(pickPortion);
    function step(d,l,t){var p=PORTIONS[at+d];return '<button type="button" class="btn icon-btn" aria-label="'+t+'"'+(p?' onclick="setPortion('+p+')"':' disabled')+'>'+l+'</button>';}
    var steps=step(-1,'−','Porzione più piccola')+'<strong style="min-width:48px;text-align:center;">×'+pStr(pickPortion)+'</strong>'+step(1,'+','Porzione più grande');
    document.getElementById('meal-current').innerHTML=(eff.legacy?'<div class="coach-alert warn">Questo pasto è una voce libera: scegli un piatto dal database per calcolare i nutrienti.</div>':'')+
      '<div style="font-weight:700;">'+esc(eff.text)+'</div>'+(eff.legacy?'':'<div class="muted" style="font-size:var(--fs-sm);">'+r(eff.n.kcal)+' kcal · proteine '+r(eff.n.p)+' g</div>')+
      (state.dietMode!=='sport'?'<div class="row-gap" style="gap:8px;"><span style="font-size:var(--fs-sm);">Porzione</span>'+steps+'</div>':'');
    fillFoodList();renderDishList();renderPb();renderBuilder();
  }
  window.setPortion=function(p){
    pickPortion=p;var eff=getEffectiveMeal(swapTarget.day,swapTarget.meal);
    if(!eff.legacy){setSwap(swapTarget.day,swapTarget.meal,eff.dish,p);saveState();renderPlan();renderKPIs();}
    renderMealEditor();
  };
  window.setDishFilter=function(c){pickCat=c;renderDishList();};
  function catMatch(dd){if(pickCat==='all')return true;if(pickCat==='carne')return dd.cat==='bianca'||dd.cat==='rossa';return dd.cat===pickCat;}
  var allDishes=false;window.showAllDishes=function(){allDishes=true;renderDishList();};
  window.renderDishList=function(){
    var q=(document.getElementById('dish-search').value||'').toLowerCase().trim(),veg=vegOnly();
    var CATS=[['all','Tutti'],['legumi','Vegetale'],['pesce','Pesce'],['carne','Carne'],['jolly','Jolly']];
    document.getElementById('dish-filters').innerHTML=CATS.map(function(c){return '<button type="button" class="pill-btn'+(pickCat===c[0]?' active':'')+'" onclick="setDishFilter(\''+c[0]+'\')">'+c[1]+'</button>';}).join('');
    var list=dishes().filter(function(dd){
      if(dd.id==='if_finestra'||(veg&&!isVegDish(dd))||!catMatch(dd))return false;
      if(!q)return true;
      var hay=(dd.name+' '+dd.items.map(function(it){var f=getFood(it[0]);return f?f.name:'';}).join(' ')).toLowerCase();
      return q.split(/\s+/).every(function(w){return hay.indexOf(w)>=0;});
    }).sort(function(a,b){return a.name.localeCompare(b.name,'it');});
    var total=list.length;list=list.slice(0,q||allDishes?40:6);
    var listEl=document.getElementById('dish-list');
    listEl.innerHTML=list.length?list.map(function(dd){
      var n=dishNutri(dd,pickPortion),own=dd.id.indexOf('x_')===0;
      var nutLabel=dd.id==='pasto_libero'?'Senza conteggio':r(n.kcal)+' kcal · proteine '+r(n.p)+' g';
      var pid=photoIdSet.has(dd.id)?dd.id:(dd.items.map(function(it){return it[0];}).filter(function(x){return photoIdSet.has(x);})[0]||'');
      var thumb=pid?'<div class="photo-thumb placeholder" data-photo-id="'+esc(pid)+'" style="align-self:center;">·</div>':'';
      var actions=own
        ? '<div class="row-gap" style="gap:4px;align-self:center;">'+(photoIdSet.has(dd.id)?'<button type="button" class="btn icon-btn" onclick="event.stopPropagation();removePhotoFor(\''+dd.id+'\',\'dish\')" title="Rimuovi foto" aria-label="Rimuovi foto">⊗</button>':'')+'<button type="button" class="btn icon-btn" onclick="event.stopPropagation();managePhotoFor(\''+dd.id+'\',\'dish\')" title="Aggiungi o cambia foto" aria-label="Gestisci foto"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></button><button type="button" class="btn icon-btn btn-danger" onclick="event.stopPropagation();delCustomDish(\''+dd.id+'\')" aria-label="Elimina piatto">✕</button></div>'
        : '';
      return '<div class="dish-row">'+thumb+'<button type="button" class="btn stack" style="text-align:left;align-items:flex-start;padding:10px 12px;border-radius:14px;flex:1;" onclick="pickDish(\''+dd.id+'\')"><span style="font-size:14px;font-weight:700;">'+esc(dd.name)+'</span><span class="muted font-mono" style="font-size:var(--fs-xs);">'+nutLabel+'</span></button>'+actions+'</div>';
    }).join(''):'<div class="muted" style="font-size:var(--fs-sm);">Nessun piatto trovato. Creane uno dagli ingredienti qui sotto.</div>';
    if(total>list.length&&!q&&!allDishes)listEl.innerHTML+='<button type="button" class="btn" onclick="showAllDishes()">Mostra tutti i '+total+' piatti</button>';
    listEl.querySelectorAll('[data-photo-id]').forEach(function(el){
      var id=el.getAttribute('data-photo-id');
      if(!photoIdSet.has(id)) return;
      getPhotoUrl(id).then(function(url){
        if(!url||!el.isConnected) return;
        var img=document.createElement('img');
        img.className='photo-thumb';
        img.alt='';
        img.src=url;
        img.style.alignSelf='center';
        img.setAttribute('data-photo-id',id);
        el.replaceWith(img);
      });
    });
  };
  function renderPb(){
    document.getElementById('swap-options').innerHTML=PIANO_B_DB.filter(function(it){var dd=getDish(it.dish);return dd&&(!vegOnly()||isVegDish(dd));}).map(function(it){
      var dd=getDish(it.dish);
      return '<button type="button" class="btn stack" style="text-align:left;align-items:flex-start;padding:12px 14px;border-radius:16px;" onclick="pickDish(\''+it.dish+'\')"><span class="font-mono" style="font-size:var(--fs-xs);color:var(--accent);">'+esc(it.title)+' →</span><span style="font-size:13px;">'+esc(dd.name)+'</span><span class="muted font-mono" style="font-size:var(--fs-xs);">'+r(dishNutri(dd,1).kcal)+' kcal · '+esc(it.limit)+'</span></button>';
    }).join('');
  }
  window.pickDish=function(id){applyMealSwap(id,pickPortion);};
  window.applyMealSwap=function(id,portion){
    if(!swapTarget)return;setSwap(swapTarget.day,swapTarget.meal,id,portion||1);
    saveState();closeSwapModal();renderPlan();renderKPIs();toast('Pasto salvato');
  };
  window.delCustomDish=async function(id){
    state.customDishes=(state.customDishes||[]).filter(function(d){return d.id!==id;});
    await deletePhoto(id);
    saveState();renderMealEditor();renderPlan();renderKPIs();toast('Piatto eliminato');
  };

  /* Creazione piatto da ingredienti */
  window.addBuilderItem=function(){
    var q=document.getElementById('nd-food').value.toLowerCase().trim(),g=parseFloat(document.getElementById('nd-g').value),a=foods();
    var fd=a.filter(function(f){return f.name.toLowerCase()===q;})[0]||(q?a.filter(function(f){return f.name.toLowerCase().indexOf(q)>=0;})[0]:null);
    if(!fd||!(g>0)){toast('Scegli un ingrediente e i grammi');return;}
    builder.push([fd.id,Math.min(g,2000)]);document.getElementById('nd-food').value='';document.getElementById('nd-g').value='';renderBuilder();
  };
  window.suggestPortion=function(){
    var q=document.getElementById('nd-food').value.toLowerCase().trim(),g=document.getElementById('nd-g');
    var fd=foods().filter(function(f){return f.name.toLowerCase()===q;})[0],m=fd&&FOOD_META[fd.id];
    if(g.value&&!g.dataset.auto)return;
    g.value=m?m[0]:'';g.dataset.auto=m?'1':'';
  };
  document.getElementById('nd-g').addEventListener('input',function(){this.dataset.auto='';});
  function cookedStr(id,g){var m=FOOD_META[id];return m&&m[1]!==1?' (circa '+r(g*m[1])+' g da cotto)':'';}
  window.rmBuilderItem=function(i){builder.splice(i,1);renderBuilder();};
  function renderBuilder(){
    var el=document.getElementById('nd-items');if(!el)return;
    el.innerHTML=builder.map(function(it,i){var f=getFood(it[0]);return '<div class="row"><span style="font-size:var(--fs-sm);">'+esc(f?f.name:it[0])+' · '+it[1]+' g'+cookedStr(it[0],it[1])+'</span><button type="button" class="btn icon-btn" onclick="rmBuilderItem('+i+')" aria-label="Rimuovi">✕</button></div>';}).join('');
    document.getElementById('nd-total').textContent=builder.length?chip(sumItems(builder,1)):'Aggiungi almeno un ingrediente';
  }
  window.saveBuilderDish=async function(){
    var name=document.getElementById('nd-name').value.trim();
    if(!name||!builder.length){toast('Serve un nome e almeno un ingrediente');return;}
    var id='x_'+Date.now().toString(36);
    state.customDishes=[{id:id,name:name.slice(0,60),cat:document.getElementById('nd-cat').value||'legumi',items:builder.slice()}].concat(state.customDishes||[]).slice(0,40);
    if(pendingDishPhoto){
      try{ await attachPhotoToId(id, pendingDishPhoto); }catch(e){ console.warn(e); toast('Piatto salvato, foto non caricata'); }
      clearPendingPhoto('dish');
    }
    builder=[];document.getElementById('nd-name').value='';
    saveState();applyMealSwap(id,1);
  };

  /* Archivio ingredienti (scheda Altro) */
  function fillFoodList(){var dl=document.getElementById('food-list');if(dl)dl.innerHTML=foods().map(function(f){return '<option value="'+esc(f.name)+'">';}).join('');}
  var seasonOnly=false,showAll=false;
  window.toggleAllFoods=function(){showAll=!showAll;var b=document.getElementById('food-all');b.classList.toggle('active',showAll);b.setAttribute('aria-pressed',showAll);renderFoodDb();};
  function season(){return ['inverno','inverno','primavera','primavera','primavera','estate','estate','estate','autunno','autunno','autunno','inverno'][new Date().getMonth()];}
  function inSeason(f){var m=FOOD_META[f.id];return (f.g==='verdure'||f.g==='frutta')&&!!m&&(!m[2].length||m[2].indexOf(season())>=0);}
  window.toggleSeason=function(){seasonOnly=!seasonOnly;var b=document.getElementById('food-season');b.classList.toggle('active',seasonOnly);b.setAttribute('aria-pressed',seasonOnly);renderFoodDb();};
  window.renderFoodDb=function(){
    var box=document.getElementById('food-table');if(!box)return;fillFoodList();
    var q=(document.getElementById('food-search').value||'').toLowerCase().trim();
    var list=foods().filter(function(f){return !q||f.name.toLowerCase().indexOf(q)>=0||(f.g&&f.g.indexOf(q)>=0);}).filter(function(f){return !seasonOnly||inSeason(f);}),shown=q||seasonOnly||showAll?list:list.slice(0,10);
    box.innerHTML=shown.map(function(f){
      var isCustom=f.id.indexOf('x_')===0;
      var thumb='<div class="photo-thumb placeholder" data-photo-id="'+esc(f.id)+'">·</div>';
      var actions=isCustom
        ? '<div class="row-gap" style="gap:4px;">'+(photoIdSet.has(f.id)?'<button type="button" class="btn icon-btn" onclick="removePhotoFor(\''+f.id+'\',\'food\')" title="Rimuovi foto" aria-label="Rimuovi foto">⊗</button>':'')+'<button type="button" class="btn icon-btn" onclick="managePhotoFor(\''+f.id+'\',\'food\')" title="Aggiungi o cambia foto" aria-label="Gestisci foto"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></button><button type="button" class="btn icon-btn btn-danger" onclick="delCustomFood(\''+f.id+'\')" aria-label="Elimina">✕</button></div>'
        : '<div class="row-gap" style="gap:4px;"><span class="badge font-mono">'+esc(f.g)+'</span><button type="button" class="btn icon-btn" onclick="managePhotoFor(\''+f.id+'\',\'food\')" title="Cambia foto" aria-label="Cambia foto"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></button>'+(photoIdSet.has(f.id)?'<button type="button" class="btn icon-btn" onclick="removePhotoFor(\''+f.id+'\',\'food\')" title="Rimuovi foto" aria-label="Rimuovi foto">⊗</button>':'')+'</div>';
      return '<div class="food-row-with-photo">'+thumb+'<div class="meta stack" style="gap:2px;"><span style="font-weight:700;">'+esc(f.name)+'</span><span class="muted font-mono" style="font-size:var(--fs-xs);">'+r(f.kcal)+' kcal · P '+r1(f.p)+' · C '+r1(f.c)+' · G '+r1(f.f)+' · Fibre '+r1(f.fi)+'</span></div>'+actions+'</div>';
    }).join('')+
      (!q&&!seasonOnly&&!showAll&&list.length>10?'<div class="muted" style="font-size:var(--fs-sm);padding-top:8px;">Altri '+(list.length-10)+' ingredienti: usa la ricerca.</div>':'')+(!list.length?'<div class="muted">Nessun ingrediente trovato.</div>':'');
    document.getElementById('food-count').textContent=foods().length+' ingredienti · '+dishes().length+' piatti · valori per 100 g';
    // resolve thumbnails asynchronously
    box.querySelectorAll('[data-photo-id]').forEach(function(el){
      var id=el.getAttribute('data-photo-id');
      if(!photoIdSet.has(id)) return;
      getPhotoUrl(id).then(function(url){
        if(!url||!el.isConnected) return;
        var img=document.createElement('img');
        img.className='photo-thumb';
        img.alt='';
        img.src=url;
        img.setAttribute('data-photo-id',id);
        img.onclick=function(){openPhotoSource(id);};
        el.replaceWith(img);
      });
    });
    refreshPhotoQuotaUI();
  };
  window.saveCustomFood=async function(){
    function v(id){return parseFloat(document.getElementById(id).value);}
    var name=document.getElementById('nf-name').value.trim(),kcal=v('nf-kcal'),p=v('nf-p'),c=v('nf-c'),f=v('nf-f'),fi=v('nf-fi')||0;
    if(!name||!(kcal>=0)||!(p>=0)||!(c>=0)||!(f>=0)){toast('Compila nome, kcal, proteine, carboidrati e grassi (per 100 g)');return;}
    var id='x_f'+Date.now().toString(36);
    state.customFoods=[{id:id,name:name.slice(0,50),g:'personale',kcal:kcal,p:p,c:c,f:f,fi:fi}].concat(state.customFoods||[]).slice(0,60);
    if(pendingFoodPhoto){
      try{ await attachPhotoToId(id, pendingFoodPhoto); }catch(e){ console.warn(e); toast('Ingrediente salvato, foto non caricata'); }
      clearPendingPhoto('food');
    }
    ['nf-name','nf-kcal','nf-p','nf-c','nf-f','nf-fi'].forEach(function(i){document.getElementById(i).value='';});
    saveState();renderFoodDb();toast('Ingrediente aggiunto'+(photoIdSet.has(id)?' con foto':''));
  };
  window.delCustomFood=async function(id){
    state.customFoods=(state.customFoods||[]).filter(function(f){return f.id!==id;});
    await deletePhoto(id);
    saveState();renderFoodDb();renderPlan();renderKPIs();
  };

  /* Nutrienti nelle schede pasto, nel giorno e nella settimana */
  window.mealDetailHtml=function(eff){
    if(eff.legacy)return '<div class="muted" style="font-size:var(--fs-xs);">Voce libera · senza nutrienti</div>';
    if(eff.dish==='pasto_libero')return '<div class="muted" style="font-size:var(--fs-xs);">Jolly · nutrienti non calcolati</div>';
    var dd=getDish(eff.dish);if(!dd||!dd.items.length)return '<div class="muted font-mono" style="font-size:var(--fs-xs);">Digiuno · 0 kcal</div>';
    var comp=dd.items.map(function(it){var f=getFood(it[0]);return f?esc(f.name)+' '+r(it[1]*eff.k)+' g':'';}).filter(Boolean).join(' · ');
    return (RECIPE_PREP[eff.dish]?'<div style="font-size:var(--fs-sm);line-height:1.35;">'+esc(RECIPE_PREP[eff.dish])+'</div>':'')+'<div class="muted" style="font-size:var(--fs-xs);line-height:1.35;">'+comp+(eff.portion!==1?' · ×'+pStr(eff.portion):'')+(eff.k!==eff.portion?' · mant. ×'+pStr(Math.round(eff.k/eff.portion*100)/100):'')+'</div><div style="font-size:var(--fs-sm);font-weight:700;color:var(--accent);margin-top:2px;">'+r(eff.n.kcal)+' kcal · proteine '+r(eff.n.p)+' g</div>';
  };
  window.weekMealKcal=function(eff){return (eff.legacy||!eff.n.kcal)?'':'<div class="muted font-mono" style="font-size:var(--fs-xs);">'+r(eff.n.kcal)+' kcal</div>';};
  function dayTotals(d){
    var t={kcal:0,p:0,c:0,f:0,fi:0},done=0,legacy=0;
    ['colazione','pranzo','cena'].forEach(function(m){var k=d+'-'+m;if(state.skippedMeals[k])return;var e=getEffectiveMeal(d,m);if(e.legacy)legacy++;KEYS.forEach(function(x){t[x]+=e.n[x];});if(state.completedMeals[k])done+=e.n.kcal;});
    var tracked=(state.evoCount[d]||0)*EVO_G,allow=sportReady()?0:((GOAL_TARGETS[state.goal]||{}).evoMax||0)*EVO_G,evo=Math.max(tracked,allow);
    sportSnacks(d).forEach(function(s){var n=sumItems(s.items,1);KEYS.forEach(function(x){t[x]+=n[x];});});
    t.kcal+=evo*8.84;t.f+=evo;done+=tracked*8.84;
    return {t:t,done:done,evo:evo,tracked:tracked,legacy:legacy};
  }
  function nbar(l,g,pc,col){return '<div class="stack" style="gap:2px;"><div class="row font-mono" style="font-size:var(--fs-xs);"><span>'+l+'</span><span>'+r(g)+' g · '+pc+'%</span></div><div class="nbar"><i style="width:'+Math.min(100,pc)+'%;background:'+col+';"></i></div></div>';}
  window.renderDayNutri=function(){
    var el=document.getElementById('day-nutri');if(!el)return;
    var d=state.selectedDay,x=dayTotals(d),t=x.t,E=(t.p*4+t.c*4+t.f*9)||1;
    function pc(v){return r(v/E*100);}
    el.innerHTML='<div class="row" style="align-items:baseline;"><div><div class="font-mono" style="font-size:var(--fs-xs);font-weight:800;color:var(--cyan);text-transform:uppercase;">Nutrienti · '+esc(DAY_NAMES[d])+'</div><div style="font-size:22px;font-weight:900;color:var(--accent);line-height:1.15;">'+r(t.kcal)+' <span class="muted" style="font-size:var(--fs-sm);font-weight:700;">kcal</span></div></div><div class="muted font-mono" style="font-size:var(--fs-xs);text-align:right;">fatte <strong style="color:var(--text);">'+r(x.done)+'</strong></div></div>'+
      nbar('Proteine',t.p,pc(t.p*4),'var(--accent)')+nbar('Carboidrati',t.c,pc(t.c*4),'var(--cyan)')+nbar('Grassi',t.f,pc(t.f*9),'#e0a85a')+
      '<div class="row font-mono" style="font-size:var(--fs-xs);"><span>Fibre</span><span>'+r1(t.fi)+' g</span></div>'+
      (x.legacy?'<div class="muted" style="font-size:var(--fs-xs);">'+x.legacy+' pasto/i senza dati database</div>':'')+
      '<div class="muted" style="font-size:10px;line-height:1.3;margin-top:2px;">Include olio ('+x.evo+' g). Valori indicativi.</div>';
  };
  window.renderNutriKpi=function(){
    var el=document.getElementById('kpi-nutri');if(!el)return;
    var rows=DAYS.map(function(d){return {d:d,t:dayTotals(d).t};});
    function avg(k){return rows.reduce(function(s,x){return s+x.t[k];},0)/rows.length;}
    var max=Math.max.apply(null,rows.map(function(x){return x.t.kcal;}).concat([1]));
    el.innerHTML='<h2 style="font-size:15px;font-weight:800;">Nutrienti · media settimanale</h2><div class="font-mono" style="font-size:var(--fs-md);">'+r(avg('kcal'))+' kcal/gg · P '+r(avg('p'))+' g · C '+r(avg('c'))+' g · G '+r(avg('f'))+' g · Fibre '+r1(avg('fi'))+' g</div><div class="stack" style="gap:6px;">'+
      rows.map(function(x){return '<div class="row-gap font-mono" style="font-size:var(--fs-sm);flex-wrap:nowrap;"><span style="width:34px;color:var(--accent);">'+x.d+'</span><div class="nbar" style="flex:1;"><i style="width:'+r(x.t.kcal/max*100)+'%;background:var(--accent);"></i></div><span style="width:56px;text-align:right;">'+r(x.t.kcal)+'</span></div>';}).join('')+'</div>';
  };
  var _rp=window.renderPlan;window.renderPlan=function(){_rp.apply(this,arguments);renderDayNutri();};
  var _rk=window.renderKPIs;window.renderKPIs=function(){_rk.apply(this,arguments);renderNutriKpi();};
  var _re=window.renderEvo;if(typeof _re==='function')window.renderEvo=function(){_re.apply(this,arguments);renderDayNutri();};
  window.addEventListener('DOMContentLoaded',function(){
    loadAllPhotoIds()
      .then(function(){ return seedBasePhotos(); })
      .then(function(n){
        if (n > 0) console.info('[Bio] Seeded', n, 'base ingredient photos');
        renderFoodDb();
        refreshPhotoQuotaUI();
      })
      .catch(function(){ renderFoodDb(); });
  });
})();
