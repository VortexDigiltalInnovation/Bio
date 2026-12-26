/* === Stagioni: piatti, spesa e nome seguono il mese corrente === */
var SEASON=['inverno','inverno','primavera','primavera','primavera','estate','estate','estate','autunno','autunno','autunno','inverno'][new Date().getMonth()];
var seasonalize=(function(){
  var SUB={verza:['cappuccio'],broccoli:['zucchine'],cavolfiore:['peperoni','zucchine'],cavolo_nero:['bietole','zucchine'],bietole:['fagiolini'],cicoria:['insalata'],finocchi:['cetrioli','pomodori'],radicchio:['rucola'],spinaci:['zucchine','bietole'],zucca:['melanzane','carote'],porro:['cipolle'],carciofi:['pomodori','zucchine'],zucchine:['spinaci','carote'],arancia:['pesca','mela'],pera:['pesca','mela'],kiwi:['pesca','mela'],mirtilli:['kiwi','mela']};
  var WORD={verza:'verza',broccoli:'broccoli',cavolfiore:'cavolfiore',cavolo_nero:'cavolo nero',bietole:'bietole',cicoria:'cicoria',finocchi:'finocchi',radicchio:'radicchio',spinaci:'spinaci',zucca:'zucca',porro:'porro',carciofi:'carciofi',zucchine:'zucchine',arancia:'arancia',pera:'pera',kiwi:'kiwi',mirtilli:'mirtilli',
    cappuccio:'cappuccio',peperoni:'peperoni',fagiolini:'fagiolini',insalata:'insalata',cetrioli:'cetrioli',pomodori:'pomodori',rucola:'rucola',melanzane:'melanzane',carote:'carote',cipolle:'cipolle',pesca:'pesca',mela:'mela'};
  function ok(id){var m=FOOD_META[id];return !m||!m[2].length||m[2].indexOf(SEASON)>=0;}
  function sub(id){if(ok(id)||!SUB[id])return id;var s=SUB[id].filter(ok)[0];return s||id;}
  function text(t){
    Object.keys(SUB).forEach(function(id){var s=sub(id);if(s===id)return;
      t=t.replace(new RegExp('\\b'+WORD[id]+'\\b','gi'),function(m){var w=WORD[s];return m[0]===m[0].toUpperCase()?w[0].toUpperCase()+w.slice(1):w;});});
    return t;
  }
  return {dish:function(d){d.name=text(d.name);d.items=d.items.map(function(it){return [sub(it[0]),it[1]];});return d;},text:text};
})();
DISHES.forEach(seasonalize.dish);
