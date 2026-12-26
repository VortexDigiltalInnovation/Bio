/* === Bio v4.1: spesa calcolata dai piatti === */
(function(){
  var VEG='Verdure di stagione ('+new Date().toLocaleDateString('it-IT',{month:'long'})+')';
  var GRP={verdure:VEG,legumi:'Legumi e proteine vegetali',pesce:'Pesce, carne e uova',carne:'Pesce, carne e uova',uova:'Pesce, carne e uova',
    latticini:'Latticini, cereali e frutta',cereali:'Latticini, cereali e frutta',frutta:'Latticini, cereali e frutta','frutta secca':'Latticini, cereali e frutta',condimenti:'Dispensa & Spezie',personale:'Altro'};
  var ORDER=[VEG,'Legumi e proteine vegetali','Pesce, carne e uova','Latticini, cereali e frutta','Dispensa & Spezie','Altro'];
  var GPRICE={legumi:3.5,cereali:3.5,verdure:3,frutta:2.5,latticini:6,uova:7,pesce:12,carne:11,'frutta secca':14,condimenti:9,personale:5};
  var IPRICE={tofu:9,tempeh:14,hummus:8,avena:3,farro:5,pasta_int:2.5,pane_int:3,manzo:15,pollo:9,tacchino:12,bresaola:30,sarde:6,alici:9,sgombro:8,merluzzo:14,nasello:10,tonno_nat:15,yogurt_greco:5,skyr:7,fiocchi_latte:6,cavolo_nero:4,spinaci:5,mela:2.2,pera:2.5,arancia:2};
  var PIECES={uova:[50,'uova','Uova'],mela:[150,'pz','Mele'],pera:[150,'pz','Pere'],arancia:[130,'pz','Arance'],limone:[40,'pz','Limoni']};
  var lastInfo={meals:0,legacy:0};
  window.groceryGroups=function(){
    var tot={},meals=0,legacy=0;
    DAYS.forEach(function(d){['colazione','pranzo','cena'].forEach(function(m){
      if(state.skippedMeals[d+'-'+m])return;
      var e=getEffectiveMeal(d,m);if(e.legacy||!e.dish){legacy++;return;}
      var dd=getDish(e.dish);if(!dd||!dd.items.length)return;meals++;
      dd.items.forEach(function(it){tot[it[0]]=(tot[it[0]]||0)+it[1]*e.k;});
    });});
    DAYS.forEach(function(d){sportSnacks(d).forEach(function(s){s.items.forEach(function(it){tot[it[0]]=(tot[it[0]]||0)+it[1];});});});
    lastInfo={meals:meals,legacy:legacy};
    var groups={};
    Object.keys(tot).forEach(function(id){
      var f=getFood(id);if(!f)return;
      var g=tot[id],pc=PIECES[id],item,price=(IPRICE[id]||GPRICE[f.g]||5)*g/1000;
      if(pc)item={id:'g_'+id,name:pc[2],qty:Math.ceil(g/pc[0]),unit:pc[1]};
      else item={id:'g_'+id,name:f.name,qty:Math.ceil(g/10)*10,unit:'g'};
      var cat=GRP[f.g]||'Altro';
      (groups[cat]=groups[cat]||{cat:cat,est:0,items:[]});groups[cat].items.push(item);groups[cat].est+=price;
    });
    var disp=(groups['Dispensa & Spezie']=groups['Dispensa & Spezie']||{cat:'Dispensa & Spezie',est:0,items:[]});
    disp.est+=13;
    if(!tot.evo)disp.items.unshift({id:'d1',name:"Olio extravergine d'oliva",qty:1,unit:'bottiglia'});
    disp.items.unshift({id:'d2',name:'Alloro, cumino, zenzero, peperoncino',qty:1,unit:'set'},{id:'d3',name:'Aceto di mele / Senape',qty:1,unit:'set'});
    return ORDER.filter(function(c){return groups[c];}).map(function(c){
      var gr=groups[c];gr.items.sort(function(a,b){return a.name.localeCompare(b.name,'it');});gr.est=Math.round(gr.est*10)/10;return gr;});
  };
  window.fmtGroc=function(i,p){
    if(i.unit==='set'||i.unit==='bottiglia')return '1 '+i.unit;
    var q=i.qty*p;
    if(i.unit==='g')return q>=1000?(Math.round(q/100)/10).toString().replace('.',',')+' kg':Math.ceil(q/10)*10+' g';
    return (q%1===0?q:q.toFixed(1))+' '+i.unit;
  };
  var _rg=window.renderGrocery;
  window.renderGrocery=function(){
    _rg.apply(this,arguments);
    var n=document.getElementById('grocery-note');
    if(n)n.textContent='Calcolata dai '+lastInfo.meals+' pasti pianificati (pasti saltati esclusi) · quantità per '+state.peopleCount+(state.peopleCount===1?' persona':' persone')+' · prezzi stimati'+(lastInfo.legacy?' · '+lastInfo.legacy+' pasto/i a voce libera non inclusi':'')+'.';
  };
  var _rp=window.renderPlan;
  window.renderPlan=function(){_rp.apply(this,arguments);renderGrocery();};
})();
