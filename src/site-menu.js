(function(){
  var b=document.getElementById('menu-btn'),n=document.getElementById('main-nav'),r=document.documentElement,w=false;
  if(!b||!n)return;
  var t=[].slice.call(document.querySelectorAll('.tabbar a')),home=document.querySelector('.hero');
  function setOpen(o){n.classList.toggle('open',o);b.setAttribute('aria-expanded',o?'true':'false');}
  b.addEventListener('click',function(){var o=!n.classList.contains('open');setOpen(o);if(o){var f=n.querySelector('a');if(f)f.focus({preventScroll:true});}});
  document.addEventListener('click',function(e){if(n.classList.contains('open')&&!b.contains(e.target)&&(!n.contains(e.target)||e.target.tagName==='A'))setOpen(false);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&n.classList.contains('open')){setOpen(false);b.focus();}});
  [].slice.call(n.querySelectorAll('a')).concat(t).forEach(function(a){
    var h=a.getAttribute('href');
    if(!home)a.setAttribute('href','/'+h);
    else if(!document.querySelector(h)){a.remove();t=t.filter(function(x){return x!==a;});}
  });
  if(!home||!t.length)return;
  var pos=[],end=0,cur=null;
  function measure(){pos=t.map(function(a){return document.querySelector(a.hash).offsetTop;});end=r.scrollHeight;mark();}
  function mark(){
    w=false;
    var y=window.scrollY+window.innerHeight*.4,c=t[0];
    if(window.scrollY>60&&window.innerHeight+window.scrollY>=end-40)c=t[t.length-1];
    else{var m=-1;pos.forEach(function(o,i){if(o<=y&&o>=m){m=o;c=t[i];}});}
    if(c===cur)return;cur=c;
    t.forEach(function(a){a.classList.toggle('on',a===c);if(a===c)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');});
  }
  window.addEventListener('scroll',function(){if(!w){w=true;requestAnimationFrame(mark);}},{passive:true});
  if(window.ResizeObserver)new ResizeObserver(measure).observe(document.body);else window.addEventListener('resize',measure);
  measure();
})();
