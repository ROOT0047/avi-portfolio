(function(){
  var $=function(s,r){return (r||document).querySelector(s)};
  var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
  var root=document.documentElement;

  /* Theme toggle */
  try{var saved=localStorage.getItem('avi-theme');if(saved==='dark'||saved==='light'){root.setAttribute('data-theme',saved)}}catch(e){}
  var themeBtn=$('#themeBtn');
  if(themeBtn){
    themeBtn.addEventListener('click',function(){
      var cur=root.getAttribute('data-theme');
      var dark=cur?cur==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;
      var next=dark?'light':'dark';
      root.setAttribute('data-theme',next);
      try{localStorage.setItem('avi-theme',next)}catch(e){}
    });
  }

  /* Toast + copy */
  var toast=$('#toast'),tt;
  function say(t){if(!toast)return;toast.textContent=t;toast.classList.add('show');clearTimeout(tt);tt=setTimeout(function(){toast.classList.remove('show')},1800)}
  function selectNode(el){var r=document.createRange();r.selectNodeContents(el);var s=window.getSelection();s.removeAllRanges();s.addRange(r)}
  function copyText(text,node){
    var p=null;
    try{p=navigator.clipboard&&navigator.clipboard.writeText(text)}catch(e){}
    if(p&&p.then){p.then(function(){say('Copied')},function(){selectNode(node);say('Selected. Press Ctrl+C to copy')})}
    else{selectNode(node);say('Selected. Press Ctrl+C to copy')}
  }
  $$('[data-copy]').forEach(function(b){
    b.addEventListener('click',function(){var n=document.getElementById(b.getAttribute('data-copy'));copyText(b.getAttribute('data-raw')||n.textContent,n)});
  });

  /* Interactive grid background (Three.js - lazy loaded & viewport-aware) */
  (function(){
    var canvas=$('#gridBg');
    if(!canvas)return;
    var still=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(still){canvas.style.display='none';return;}

    function initGrid(){
      if(typeof THREE==='undefined')return;
      try{
        var scene=new THREE.Scene();
        var camera=new THREE.PerspectiveCamera(45,1,1,15000);
        camera.position.z=1000;
        var renderer=new THREE.WebGLRenderer({canvas:canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
        renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
        var density=24,gridSize=520,half=gridSize/2,pts=[];
        for(var y=0;y<=density;y++){for(var x=0;x<=density;x++){pts.push(x/density*gridSize-half,y/density*gridSize-half,0);}}
        var geometry=new THREE.BufferGeometry();
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
        var material=new THREE.PointsMaterial({color:0x3447F5,size:3,transparent:true,opacity:0.5,sizeAttenuation:true});
        var points=new THREE.Points(geometry,material);scene.add(points);
        var mouse=new THREE.Vector2(-1,-1),target=new THREE.Vector2(-1,-1),time=0;
        function resize(){
          var r=canvas.parentElement.getBoundingClientRect();
          if(!r.width||!r.height)return;
          renderer.setSize(r.width,r.height);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();
        }
        window.addEventListener('resize',resize,{passive:true});resize();
        var stage=$('#stage');
        if(stage){
          stage.addEventListener('pointermove',function(e){
            var r=canvas.getBoundingClientRect();
            mouse.set((e.clientX-r.left)/r.width*2-1,(e.clientY-r.top)/r.height*2-1);
          },{passive:true});
          stage.addEventListener('pointerleave',function(){mouse.set(-1,-1);},{passive:true});
        }
        var rafId=0,inView=true;
        function tick(){
          if(!inView||document.hidden){rafId=0;return;}
          rafId=requestAnimationFrame(tick);
          time+=0.01;
          target.lerp(mouse,0.1);
          var pos=geometry.attributes.position;
          for(var i=0;i<pos.count;i++){
            var x=pos.getX(i),y=pos.getY(i);
            var dx=x-target.x*half,dy=y-target.y*half,dist=Math.sqrt(dx*dx+dy*dy);
            var falloff=Math.exp(-Math.pow(dist/(half*0.4),2));
            var z=Math.sin(time+x*0.01+y*0.01)*6+falloff*90;
            pos.setZ(i,z);
          }
          pos.needsUpdate=true;
          renderer.render(scene,camera);
        }
        function startLoop(){if(!rafId&&inView&&!document.hidden)rafId=requestAnimationFrame(tick);}
        function stopLoop(){if(rafId){cancelAnimationFrame(rafId);rafId=0;}}
        if('IntersectionObserver' in window&&stage){
          var visIo=new IntersectionObserver(function(entries){
            inView=entries[0]&&entries[0].isIntersecting;
            if(inView)startLoop();else stopLoop();
          },{threshold:0.01});
          visIo.observe(stage);
        }
        document.addEventListener('visibilitychange',function(){
          if(document.hidden)stopLoop();else startLoop();
        });
        startLoop();
      }catch(e){}
    }

    function loadThree(){
      if(typeof THREE!=='undefined'){initGrid();return;}
      var s=document.createElement('script');
      s.src='https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
      s.async=true;
      s.onload=initGrid;
      document.head.appendChild(s);
    }

    var schedule=function(){
      if('requestIdleCallback' in window){requestIdleCallback(loadThree,{timeout:1500});}
      else{setTimeout(loadThree,200);}
    };
    if(document.readyState==='complete'){schedule();}
    else{window.addEventListener('load',schedule,{once:true});}
  })();

  /* Sticky header elevation + active section highlight */
  (function(){
    var hdr=$('#siteHeader');
    if(hdr){
      var onScroll=function(){hdr.classList.toggle('scrolled',window.scrollY>12)};
      window.addEventListener('scroll',onScroll,{passive:true});
      onScroll();
    }
    var links=$$('.nav a.link[href^="#"], .nav-panel a.nav-link[href^="#"]');
    var sections=links.map(function(a){return document.getElementById(a.getAttribute('href').slice(1))}).filter(Boolean);
    if(sections.length&&'IntersectionObserver' in window){
      var setActive=function(id){
        links.forEach(function(a){
          a.classList.toggle('is-active',a.getAttribute('href')==='#'+id);
        });
      };
      var io=new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          if(entry.isIntersecting)setActive(entry.target.id);
        });
      },{rootMargin:'-30% 0px -55% 0px'});
      sections.forEach(function(sec){io.observe(sec)});
    }
  })();

  /* Mobile nav menu */
  (function(){
    var btn=$('#navMenu'),panel=$('#navPanel'),close=$('#navClose'),overlay=$('#navOverlay');
    if(!btn||!panel||!close||!overlay)return;
    function open(){panel.classList.add('open');overlay.classList.add('open');btn.setAttribute('aria-expanded','true');}
    function closeMenu(){panel.classList.remove('open');overlay.classList.remove('open');btn.setAttribute('aria-expanded','false');}
    btn.addEventListener('click',open);
    close.addEventListener('click',closeMenu);
    overlay.addEventListener('click',closeMenu);
    $$('#navPanel .nav-link, #navPanel .nav-panel-cta a').forEach(function(a){a.addEventListener('click',closeMenu);});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&panel.classList.contains('open'))closeMenu();});
  })();

/* Hero tilt */
  var stage=$('#stage'),stack=$('#stack');
  var still=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(stage&&stack&&!still){
    stage.addEventListener('pointermove',function(e){
      var r=stage.getBoundingClientRect();
      var x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
      stack.style.setProperty('--ry',(-14+x*26).toFixed(1)+'deg');
      stack.style.setProperty('--rx',(6-y*20).toFixed(1)+'deg');
    });
    stage.addEventListener('pointerleave',function(){stack.style.removeProperty('--ry');stack.style.removeProperty('--rx')});
  }

})();
