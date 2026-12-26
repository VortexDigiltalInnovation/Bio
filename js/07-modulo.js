/* === Bio v3.9: wizard persistente, barra a scomparsa, gesture Android === */
(function(){
  var nav=document.getElementById('mobile-nav'), tgl=document.getElementById('bottom-nav-toggle');
  var manual=false, mPushed=false, tPushed=false, selfBack=0;
  function anyOpen(){return document.querySelectorAll('.modal.open').length>0;}

  /* Wizard: dopo "Nascondi" o "Applica" non si ripropone piu' */
  function markQsDone(){try{localStorage.setItem('bio_qs_done','1');}catch(e){} document.documentElement.classList.add('qs-done');}
  window.dismissQuickStart=function(){markQsDone(); if(typeof toast==='function')toast('Avvio Rapido nascosto');};
  var _apply=window.applyQuickStartSetup;
  if(typeof _apply==='function')window.applyQuickStartSetup=function(){var r=_apply.apply(this,arguments);markQsDone();return r;};

  /* Barra inferiore sempre a vista: collapse disabilitato */
  window.setBottomNavCollapsed=function(){
    if(!nav)return;
    nav.classList.remove('collapsed');
    if(tgl)tgl.classList.remove('visible');
    try{localStorage.removeItem('bio_nav_manual');}catch(e){}
  };
  // Pulisce eventuale stato collassato salvato in passato
  try{localStorage.removeItem('bio_nav_manual');}catch(e){}
  if(nav)nav.classList.remove('collapsed');
  if(tgl)tgl.classList.remove('visible');

  /* Tasto/gesto indietro Android: chiude pannelli, poi torna a "Oggi" */
  var _sw=window.switchTab;
  window.switchTab=function(id){
    _sw(id);
    var home=(state.activeTab==='settimana');
    if(!home&&!tPushed){history.pushState({bio:'t'},'');tPushed=true;}
    else if(home&&tPushed){tPushed=false;selfBack=Date.now();history.back();}
    if(!manual)window.setBottomNavCollapsed(false);
  };
  var mo=new MutationObserver(function(){
    var o=anyOpen();
    if(o&&!mPushed){history.pushState({bio:'m'},'');mPushed=true;}
    else if(!o&&mPushed){mPushed=false;selfBack=Date.now();history.back();}
  });
  document.querySelectorAll('.modal').forEach(function(m){mo.observe(m,{attributes:true,attributeFilter:['class']});});
  window.addEventListener('popstate',function(){
    if(Date.now()-selfBack<500)return;
    if(anyOpen()){mPushed=false;document.querySelectorAll('.modal.open').forEach(function(m){m.classList.remove('open');});return;}
    if(tPushed){tPushed=false;_sw('settimana');}
  });

  /* Swipe: cambia giorno/scheda; tira giu' per aggiornare; swipe giu' sulla barra la nasconde */
  var ptr=document.createElement('div');ptr.id='ptr';ptr.textContent='↻';document.body.appendChild(ptr);
  var sx,sy,st,axis,tgt,kind,blockX,atTop,pull;
  function hScroll(el){while(el&&el!==document.body){if(el.scrollWidth>el.clientWidth+4){var o=getComputedStyle(el).overflowX;if(o==='auto'||o==='scroll')return true;}el=el.parentElement;}return false;}
  function resetPtr(){ptr.style.opacity=0;ptr.style.transform='translateY(-70px)';}
  document.addEventListener('touchstart',function(e){
    kind=null; if(e.touches.length!==1||anyOpen())return;
    var t=e.touches[0]; sx=t.clientX; sy=t.clientY; st=Date.now(); axis=null; tgt=e.target; pull=0; atTop=window.scrollY<=0;
    if(tgt.closest&&tgt.closest('#mobile-nav'))kind='nav';
    else if(sy>window.innerHeight-36)kind='edge';
    else if(sx>24&&sx<window.innerWidth-24&&!(tgt.closest&&tgt.closest('input,textarea,select,[contenteditable]'))){kind='content';blockX=hScroll(tgt);}
  },{passive:true});
  document.addEventListener('touchmove',function(e){
    if(kind!=='content')return;
    var t=e.touches[0],dx=t.clientX-sx,dy=t.clientY-sy;
    if(!axis&&(Math.abs(dx)>10||Math.abs(dy)>10))axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
    if(axis==='y'&&atTop&&dy>0){pull=dy;ptr.style.opacity=Math.min(1,dy/90);ptr.style.transform='translateY('+Math.min(dy/1.6,64)+'px)';}
  },{passive:true});
  function swipe(dir){
    var inMeals=tgt.closest&&tgt.closest('#day-meals-container,#day-selector');
    if(state.activeTab==='settimana'&&state.planView==='day'&&inMeals){
      var n=DAYS.indexOf(state.selectedDay)+dir; if(n>=0&&n<DAYS.length){selectDay(DAYS[n]);return;}
    }
    var order=NAV_ITEMS.map(function(x){return x.id;}),j=order.indexOf(state.activeTab)+dir;
    if(j>=0&&j<order.length)window.switchTab(order[j]);
  }
  document.addEventListener('touchend',function(e){
    var t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy,dt=Date.now()-st;
    // barra sempre a vista: niente collapse da gesture
    if(kind==='content'){
      if(axis==='x'&&!blockX&&Math.abs(dx)>70&&Math.abs(dx)>1.5*Math.abs(dy)&&dt<700)swipe(dx<0?1:-1);
      else if(axis==='y'&&atTop&&pull>100){
        ptr.classList.add('spin');ptr.style.opacity=1;ptr.style.transform='translateY(40px)';
        var go=function(){location.reload();};
        if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration)navigator.serviceWorker.getRegistration().then(function(r){return r&&r.update();}).then(go,go); else go();
        return;
      }
    }
    resetPtr(); kind=null;
  },{passive:true});
  document.addEventListener('touchcancel',function(){resetPtr();kind=null;},{passive:true});
})();
