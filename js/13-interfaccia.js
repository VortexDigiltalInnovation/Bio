/* === v4.8: sezioni richiudibili === */
(function(){
  function acc(title,nodes,open){
    nodes=nodes.filter(Boolean);if(!nodes.length)return;
    var d=document.createElement('details'),b=document.createElement('div');d.className='acc';d.open=!!open;b.className='acc-body';
    d.innerHTML='<summary>'+title+'</summary>';nodes[0].parentNode.insertBefore(d,nodes[0]);d.appendChild(b);nodes.forEach(function(n){b.appendChild(n);});return d;
  }
  function panelOf(id){var e=document.getElementById(id);return e&&e.closest('.panel');}
  var kpi=document.getElementById('tab-kpi'),body=document.getElementById('body-panel'),first=panelOf('kpi-ring');
  if(first&&body)kpi.insertBefore(first.parentNode,body);
  acc('Andamento della settimana',[panelOf('kpi-chart'),panelOf('kpi-nutri')]);
  acc('Come ti senti',[panelOf('micro-check')]);
  acc('Cucina in anticipo e timer',[document.querySelector('#tab-spesa .section-label'),document.getElementById('timers-grid'),panelOf('batch-list')]);
  var audit=panelOf('edge-audit-results');if(audit)audit.id='edge-audit-panel';
  var tips=document.querySelector('#tab-regole .grid-2:not([id])'),cards=panelOf('protocols-cards'),quick=panelOf('pianob-cards'),data=panelOf('diag-stats');
  var guide=document.querySelector('#tab-regole > .panel'),food=panelOf('food-table');
  var style=document.createElement('button');style.type='button';style.className='btn';style.textContent='Cambia stile grafico';style.onclick=function(){cycleUiStyle();};guide.appendChild(style);
  acc('Alimenti e foto',[food]);
  acc('Le diete spiegate',[cards]);
  acc('Idee veloci e consigli',[quick,tips]);
  acc('Salva ed esporta i dati',[data]);
  acc('Guida, stampa e aspetto',[guide]);
  var tab=document.getElementById('tab-regole'),banner=document.getElementById('pwa-install-banner');if(banner)tab.appendChild(banner);
  window.togglePhotoEdit=function(btn){var on=document.getElementById('food-table').classList.toggle('editing');btn.classList.toggle('active',on);btn.setAttribute('aria-pressed',on);};
  window.toggleNote=function(btn){var i=btn.closest('.meal-card').querySelector('.meal-note');i.classList.toggle('open');if(i.classList.contains('open'))i.focus();};
  var closed=[];
  window.addEventListener('beforeprint',function(){closed=[].slice.call(document.querySelectorAll('details.acc:not([open])'));closed.forEach(function(d){d.open=true;});});
  window.addEventListener('afterprint',function(){closed.forEach(function(d){d.open=false;});});
})();
