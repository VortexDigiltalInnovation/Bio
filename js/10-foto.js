/* === Bio v4.6: foto degli alimenti da Wikipedia (immagini libere), salvate sul dispositivo === */
(function(){
  var W={ceci:'',lenticchie:'Lentil soup',cannellini:'Cannellini',borlotti:'Cranberry bean',tofu:'Tofu',tempeh:'Tempeh',farro:'Farro',cavolfiore:'Cauliflower',verza:'Savoy cabbage',cappuccio:'Cabbage',cavolo_nero:'Lacinato kale',bietole:'Chard',cicoria:'Chicory',radicchio:'Radicchio',porro:'Leek',yogurt_greco:'Strained yogurt',skyr:'Skyr',fiocchi_latte:'Cottage cheese',mandorle:'Almond',merluzzo:'Cod as food',nasello:'Hake',sgombro:'Mackerel as food',alici:'Anchovies as food',tonno_nat:'Canned fish',pollo:'Chicken as food',tacchino:'Turkey meat',bresaola:'Bresaola',manzo:'Beef',evo:'Olive oil',sedano:'Celery',
  albume:'Egg white',bistecca_vitellone:'Beefsteak',prosciutto_crudo:'Prosciutto',lonza_maiale:'Pork loin',salmone_fresco:'Salmon as food',orata:'Gilt-head bream',gamberi:'Shrimp and prawn as food',lenticchie_secche:'Lentil',ceci_secchi:'',fagioli_cannellini:'Cannellini',piselli:'Pea',fave_secche:'Vicia faba',ricotta_vacca:'Ricotta',parmigiano:'Parmesan',mozzarella:'Mozzarella',latte_ps:'Milk',riso_basmati:'Basmati',pasta_semola:'Pasta',patate:'Potato',fette_biscottate:'Zwieback',zucchine:'Zucchini',pomodori:'Tomato',melanzane:'Eggplant',peperoni:'Bell pepper',banana:'Banana',kiwi:'Kiwifruit',avocado:'Avocado',macinato_bovino:'Ground beef',cosce_pollo:'Chicken thighs',prosciutto_cotto:'Ham',speck:'Speck Alto Adige PGI',coniglio:'Rabbit meat',branzino:'European seabass',pesce_spada:'Swordfish',calamari:'Squid as food',polpo:'Octopus as food',salmone_affumicato:'Smoked salmon',tonno_olio:'Canned fish',lupini:'Lupin bean',grana_padano:'Grana Padano',pecorino_romano:'Pecorino Romano',stracchino:'Stracchino',kefir:'Kefir',quinoa:'Quinoa',cous_cous:'Couscous',patate_dolci:'Sweet potato',gallette_riso:'Rice cake',pane_comune:'Bread',polenta:'Polenta',carciofi:'Artichoke',asparagi:'Asparagus',funghi_champignon:'Agaricus bisporus',cetrioli:'Cucumber',lattuga:'Romaine lettuce',rucola:'Eruca vesicaria',fagiolini:'Green bean',cipolle:'Onion',cardi:'Cardoon',fragole:'Strawberry',mirtilli:'Blueberry',pesca:'Peach',mandarino:'Clementine',nocciole:'Hazelnut',pistacchi:'Pistachio',semi_chia:'Chia seed',cioccolato_fondente:'Dark chocolate',
  filetto_pollo:'Chicken fillet',tacchino_affettato:'Lunch meat',filetto_manzo:'Beef tenderloin',salsiccia_maiale:'Sausage',seitan:'Wheat gluten (food)',tonno_fresco:'Tuna as food',sardine:'Sardines as food',cozze:'Mussel',vongole:'Clam',seppie:'Cuttlefish as food',baccala:'Dried and salted cod',fagioli_cannellini_cotti:'Cannellini',fagioli_borlotti_cotti:'Cranberry bean',edamame:'Edamame',farina_ceci:'Gram flour',scamorza:'Scamorza',feta:'Feta',mozzarella_bufala:'Buffalo mozzarella',yogurt_intero:'Yogurt',gnocchi_patate:'Gnocchi',riso_venere:'Black rice',grano_saraceno:'Buckwheat',miglio:'Millet',piadina:'Piadina',friselle_integrali:'Frisella',crackers_integrali:'Cracker (food)',farina_00:'Flour',ravanelli:'Radish',cime_rapa:'Rapini',melograno:'Pomegranate',cachi:'Persimmon',uva:'Grape',albicocche:'Apricot',anguria:'Watermelon',melone:'Cantaloupe',anacardi:'Cashew',pinoli:'Pine nut',semi_lino:'Flax seed',semi_zucca:'Pumpkin seed',burro_arachidi:'Peanut butter',burro:'Butter',olive_verdi:'Olive',passata_pomodoro:'Tomato purée',fesa_vitello:'Veal',arista_maiale:'Pork loin',carne_cavallo:'Horse meat',fegato_bovino:'Liver (food)',macinato_pollo:'Ground meat',mortadella:'Mortadella',uova_quaglia:'Quail eggs',roast_beef:'Roast beef',trota:'Trout',sogliola:'Sole (fish)',triglia:'Red mullet',platessa:'European plaice',sgombro_naturale:'Canned fish',gamberetti:'Shrimp and prawn as food',moscardini:'Eledone',lenticchie_rosse:'',fagioli_neri:'Black turtle bean',fagioli_borlotti:'Cranberry bean',hummus:'Hummus',ricotta_pecora:'Ricotta',robiola:'Robiola',provolone_dolce:'Provolone',latte_intero:'Milk',riso_carnaroli:'Carnaroli',bulgur:'Bulgur',pasta_uovo:'Tagliatelle',pane_segale:'Rye bread',taralli:'Taralli',castagne:'Chestnut',farina_integrale:'Whole-wheat flour',cavoletti_bruxelles:'Brussels sprout',scarola:'Endive',valeriana:'Valerianella locusta',barbabietole:'Beetroot',topinambur:'Jerusalem artichoke',cipollotto:'Scallion',aglio:'Garlic',zenzero:'Ginger',fichi:'Common fig',ciliegie:'Cherry',lamponi:'Raspberry',more:'Blackberry',ananas:'Pineapple',pompelmo:'Grapefruit',noci_pecan:'Pecan',semi_girasole:'Sunflower seed',tahina:'Tahini',olive_nere:'Olive',pesto:'Pesto',miele:'Honey'};
  var API='https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pilicense=free&pithumbsize=480&titles=';
  var busy=false;
  function say(t){var el=document.getElementById('photo-dl-status');if(el)el.textContent=t;}
  function wait(ms){return new Promise(function(r){setTimeout(r,ms);});}
  async function getJson(u){var r=await fetch(u);if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}
  window.downloadFoodPhotos=async function(){
    if(busy)return;busy=true;
    try{
      await loadAllPhotoIds();
      var todo=Object.keys(W).filter(function(id){return W[id]&&!photoIdSet.has(id)&&getFood(id);});
      if(!todo.length){say('Non mancano foto da scaricare.');return;}
      var titles=Array.from(new Set(todo.map(function(id){return W[id];}))),thumb={};
      say('Cerco le immagini…');
      for(var i=0;i<titles.length;i+=40){
        var part=titles.slice(i,i+40),q=(await getJson(API+encodeURIComponent(part.join('|')))).query||{},alias={};
        (q.normalized||[]).concat(q.redirects||[]).forEach(function(x){alias[x.from]=x.to;});
        var byTitle={};Object.keys(q.pages||{}).forEach(function(k){var p=q.pages[k];if(p.thumbnail)byTitle[p.title]=p.thumbnail.source;});
        part.forEach(function(t){var x=t,n=0;while(alias[x]&&n++<3)x=alias[x];if(byTitle[x])thumb[t]=byTitle[x];});
      }
      var ok=0,ko=[],cache={};
      for(var j=0;j<todo.length;j++){
        var id=todo[j],t=W[id];say('Scarico '+(j+1)+' di '+todo.length+'…');
        try{
          if(!thumb[t])throw new Error('nessuna immagine');
          if(!cache[t]){var r=await fetch(thumb[t]);if(!r.ok)throw new Error('HTTP '+r.status);var b=await r.blob();cache[t]=await processImageFile(new File([b],id,{type:b.type}));await wait(120);}
          await putPhoto(id,cache[t],{source:'https://en.wikipedia.org/wiki/'+encodeURIComponent(t.replace(/ /g,'_'))});ok++;
        }catch(e){ko.push(getFood(id).name);}
      }
      renderFoodDb();renderPlan();refreshPhotoQuotaUI();
      say('Scaricate '+ok+' foto.'+(ko.length?' Non trovate ('+ko.length+'): '+ko.join(', ')+'. Riprova o aggiungile a mano.':'')+' Controllale con "Mostra tutti".');
    }catch(e){say('Download non riuscito: controlla la connessione e riprova.');console.warn(e);}
    finally{busy=false;}
  };
  window.openPhotoSource=async function(id){
    var rec=await getPhotoRecord(id);
    if(rec&&rec.source)window.open(rec.source,'_blank','noopener');
  };
})();
