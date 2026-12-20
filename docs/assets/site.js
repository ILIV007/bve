(function(){
  var r=document.documentElement;
  var b=document.getElementById('themeBtn');
  if(!b)return;
  b.addEventListener('click',function(){
    var t=r.dataset.theme==='light'?'dark':'light';
    r.dataset.theme=t; r.style.colorScheme=t;
    try{localStorage.setItem('bve-theme',t)}catch(e){}
  });
})();
