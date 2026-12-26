function openPlanSettings(){var m=document.getElementById('plan-settings-modal');if(m)m.classList.add('open');}
function closePlanSettings(){var m=document.getElementById('plan-settings-modal');if(m)m.classList.remove('open');}
function openActions(){var m=document.getElementById('actions-modal');if(m)m.classList.add('open');}
function closeActions(){var m=document.getElementById('actions-modal');if(m)m.classList.remove('open');}
document.addEventListener('keydown',function(e){if(e.key==='Escape'){closePlanSettings();closeActions();}});
(function(){var m=document.querySelector('meta[name="theme-color"]');
function sync(){if(m)m.setAttribute('content',document.documentElement.classList.contains('dark')?'#0b191c':'#f4f1ea');}
sync();new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('.mob-nav-btn')&&navigator.vibrate)navigator.vibrate(8);});})();
