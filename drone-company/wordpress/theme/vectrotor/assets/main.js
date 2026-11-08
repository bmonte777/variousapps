(function(){var r=document.documentElement,b=document.getElementById('vt-theme');
function set(t){r.setAttribute('data-theme',t);try{localStorage.setItem('vt-theme',t)}catch(e){}label(t)}
function label(t){if(!b)return;var d=t==='dark';b.setAttribute('aria-pressed',d?'true':'false');b.setAttribute('aria-label',d?b.dataset.day:b.dataset.night);b.querySelector('span').textContent=d?b.dataset.dayshort:b.dataset.nightshort}
if(b){label(r.getAttribute('data-theme')||'light');b.addEventListener('click',function(){set(r.getAttribute('data-theme')==='dark'?'light':'dark')})}
var m=document.getElementById('vt-menu'),n=document.getElementById('vt-nav');if(m&&n){m.addEventListener('click',function(){var o=n.classList.toggle('open');m.setAttribute('aria-expanded',o?'true':'false')})}
})();
