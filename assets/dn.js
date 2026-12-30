/* 白天/夜晚光影对比交互（v3 滑块机制 + 视口窗口按需加载与显存释放，适配手机微信 WebKit） */
(function(){
'use strict';
var W=window,D=document;
var BLANK='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
var LOAD_RADIUS=2;
var MAX_ACTIVE_PAGES=6; // <= 12 active real images at any moment
var UNLOAD_DIST=4;      // unload pages at distance >= 4 from current page

function now(){return W.performance&&W.performance.now?W.performance.now():Date.now();}
function clamp(v){return Math.max(0,Math.min(100,v));}

function initCompare(wrap){
  if(wrap.getAttribute('data-dn-init')==='1'){
    return wrap.__dnApi||null;
  }
  wrap.setAttribute('data-dn-init','1');

  var box=wrap.querySelector('.dn-compare');
  var day=wrap.querySelector('.dn-day');
  var dayClip=wrap.querySelector('.dn-day-clip');
  var divider=wrap.querySelector('.dn-divider');
  var tagDay=wrap.querySelector('.dn-tag-day');
  var tagNight=wrap.querySelector('.dn-tag-night');
  var scrubber=wrap.querySelector('.dn-scrubber');
  var mini=wrap.querySelector('.dn-mini');
  var fine=wrap.querySelector('.dn-fine');
  var controls=wrap.querySelector('.dn-controls');
  var buttons=wrap.querySelectorAll('.dn-controls button[data-pos]');
  var natW=parseFloat(wrap.getAttribute('data-w'))||2272;
  var natH=parseFloat(wrap.getAttribute('data-h'))||1760;
  var ratio=natW/natH;

  var pos=50;
  var gesture=null;
  var touchControlled=false;
  var lastTouchEnd=-1000;

  function resize(){
    var aw=wrap.clientWidth;
    var ah=wrap.clientHeight;
    if(!aw||!ah)return;
    var fh=fine?fine.offsetHeight+8:36;
    var ch=controls?controls.offsetHeight+8:36;
    var availH=Math.max(120,ah-fh-ch-6);
    var stageW=Math.min(aw,availH*ratio);
    var stageH=stageW/ratio;
    var pw=Math.max(1,Math.floor(stageW));
    var ph=Math.max(1,Math.floor(stageH));
    box.style.width=pw+'px';
    box.style.height=ph+'px';
    box.style.setProperty('--dn-h',ph+'px');
    day.style.width=pw+'px';
    day.style.height=ph+'px';
    if(fine)fine.style.width=pw+'px';
  }

  function render(source){
    dayClip.style.width=pos+'%';
    divider.style.left=pos+'%';
    var value=String(Math.round(pos*10)/10);
    if(source!==scrubber&&scrubber.value!==value)scrubber.value=value;
    if(source!==mini&&mini.value!==value)mini.value=value;
    var label='白天 '+Math.round(pos)+'%';
    scrubber.setAttribute('aria-valuetext',label);
    mini.setAttribute('aria-valuetext',label);
    if(tagDay)tagDay.style.opacity=pos<16?'0':'1';
    if(tagNight)tagNight.style.opacity=pos>84?'0':'1';
    for(var i=0;i<buttons.length;i++){
      buttons[i].classList.toggle('active',Math.abs(pos-Number(buttons[i].getAttribute('data-pos')))<0.6);
    }
  }

  function setPos(v,source){
    if(isNaN(v))return;
    pos=clamp(v);
    render(source);
  }

  function fromX(x){
    var r=box.getBoundingClientRect();
    return r.width?clamp((x-r.left)/r.width*100):pos;
  }

  function fromMini(x){
    var r=mini.getBoundingClientRect();
    var usable=r.width-20;
    return usable>0?clamp((x-r.left-10)/usable*100):pos;
  }

  [scrubber,mini].forEach(function(input){
    function sync(){
      if(input===scrubber&&gesture&&(gesture.mode==='horizontal'||gesture.mode==='vertical')){
        scrubber.value=String(Math.round(pos*10)/10);
        return;
      }
      if(input===scrubber&&!gesture&&touchControlled&&now()-lastTouchEnd<500){
        scrubber.value=String(Math.round(pos*10)/10);
        return;
      }
      setPos(parseFloat(input.value),input);
    }
    input.addEventListener('input',sync);
    input.addEventListener('change',sync);
    ['touchstart','pointerdown','mousedown'].forEach(function(type){
      input.addEventListener(type,function(e){
        e.stopPropagation();
        if(type!=='touchstart'&&!gesture&&now()-lastTouchEnd>=500){
          touchControlled=false;
        }
      },{passive:true});
    });
    input.addEventListener('keydown',function(e){
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.stopPropagation();touchControlled=false;}
    });
  });

  function findTouch(list,id){
    for(var i=0;i<list.length;i++){if(list[i].identifier===id)return list[i];}
    return null;
  }

  box.addEventListener('touchstart',function(e){
    if(e.touches.length!==1){gesture=null;return;}
    var t=e.touches[0];
    touchControlled=false;
    gesture={id:t.identifier,x:t.clientX,y:t.clientY,mode:'pending',start:pos};
  },{passive:true});

  box.addEventListener('touchmove',function(e){
    if(!gesture)return;
    var t=findTouch(e.touches,gesture.id);
    if(!t)return;
    var dx=Math.abs(t.clientX-gesture.x);
    var dy=Math.abs(t.clientY-gesture.y);
    if(gesture.mode==='pending'){
      if(dx<3&&dy<3)return;
      gesture.mode=dx>=dy?'horizontal':'vertical';
      if(gesture.mode==='vertical')setPos(gesture.start);
    }
    if(gesture.mode==='horizontal'){
      e.stopPropagation();
      touchControlled=true;
      setPos(fromX(t.clientX));
    }
  },{passive:true});

  function endTouch(e){
    if(!gesture)return;
    var t=findTouch(e.changedTouches,gesture.id);
    if(!t)return;
    if(e.type==='touchend'&&(gesture.mode==='horizontal'||gesture.mode==='pending')){
      touchControlled=true;
      setPos(fromX(t.clientX));
    }
    gesture=null;
    lastTouchEnd=now();
  }
  box.addEventListener('touchend',endTouch,{passive:true});
  box.addEventListener('touchcancel',endTouch,{passive:true});

  var miniTap=null;
  mini.addEventListener('touchstart',function(e){
    if(e.touches.length!==1){miniTap=null;return;}
    var t=e.touches[0];
    miniTap={id:t.identifier,x:t.clientX,y:t.clientY};
    e.stopPropagation();
  },{passive:true});
  mini.addEventListener('touchmove',function(e){
    if(!miniTap)return;
    var t=findTouch(e.touches,miniTap.id);
    if(t&&(Math.abs(t.clientX-miniTap.x)>8||Math.abs(t.clientY-miniTap.y)>8))miniTap=null;
    e.stopPropagation();
  },{passive:true});
  mini.addEventListener('touchend',function(e){
    if(!miniTap)return;
    var t=findTouch(e.changedTouches,miniTap.id);
    miniTap=null;
    if(t)setPos(fromMini(t.clientX));
  },{passive:true});
  mini.addEventListener('touchcancel',function(){miniTap=null;},{passive:true});

  for(var i=0;i<buttons.length;i++){
    buttons[i].addEventListener('click',function(e){
      e.stopPropagation();
      touchControlled=false;
      setPos(Number(this.getAttribute('data-pos')));
    });
  }

  if(W.ResizeObserver){
    var ro=new ResizeObserver(resize);
    ro.observe(wrap);
  }
  W.addEventListener('resize',resize);
  W.addEventListener('orientationchange',resize);
  W.addEventListener('pageshow',function(){resize();render();});
  resize();
  render();

  var api={resize:resize,render:render};
  wrap.__dnApi=api;
  return api;
}

function initWindowLoader(){
  var pages=Array.prototype.slice.call(D.querySelectorAll('section.pg'));
  if(!pages.length)return;

  var items=[];
  for(var i=0;i<pages.length;i++){
    var pg=pages[i];
    if(!pg.classList.contains('dn-slide'))continue;
    var wrap=pg.querySelector('.dn-wrap');
    if(!wrap)continue;
    var api=initCompare(wrap);
    var imgs=Array.prototype.slice.call(wrap.querySelectorAll('img.dn-night, img.dn-day'));
    var item={idx:i,pg:pg,wrap:wrap,api:api,imgs:imgs,active:false};
    (function(it){
      it.imgs.forEach(function(img){
        img.addEventListener('load',function(){
          if(img.getAttribute('data-dn-state')==='loading'&&img.src!==BLANK&&img.naturalWidth>0){
            img.setAttribute('data-dn-state','loaded');
            if(it.api){
              it.api.resize();
              if(W.requestAnimationFrame)W.requestAnimationFrame(it.api.resize);
            }
          }
        });
        img.addEventListener('error',function(){
          if(img.getAttribute('data-dn-state')!=='loading')return;
          var realSrc=img.getAttribute('data-src')||'';
          if(realSrc&&realSrc.indexOf('data:')!==0&&img.getAttribute('data-dn-retry')!=='1'){
            img.setAttribute('data-dn-retry','1');
            var sep=realSrc.indexOf('?')===-1?'?':'&';
            img.src=realSrc+sep+'r=1';
          }else{
            img.setAttribute('data-dn-state','error');
          }
        });
      });
    })(item);
    items.push(item);
  }
  if(!items.length)return;

  function loadItem(it){
    it.active=true;
    for(var j=0;j<it.imgs.length;j++){
      var img=it.imgs[j];
      var realSrc=img.getAttribute('data-src');
      if(!realSrc)continue;
      var st=img.getAttribute('data-dn-state');
      if(st==='loaded'||st==='loading')continue;
      img.setAttribute('data-dn-retry','0');
      img.setAttribute('data-dn-state','loading');
      img.loading='eager';
      img.src=realSrc;
      if(img.complete&&img.naturalWidth>0&&img.src!==BLANK){
        img.setAttribute('data-dn-state','loaded');
        if(it.api)it.api.resize();
      }
    }
  }

  function unloadItem(it){
    if(!it.active)return;
    it.active=false;
    for(var j=0;j<it.imgs.length;j++){
      var img=it.imgs[j];
      var st=img.getAttribute('data-dn-state');
      if(st==='loaded'||st==='loading'||st==='error'){
        img.setAttribute('data-dn-state','idle');
        img.loading='lazy';
        img.src=BLANK;
      }
    }
  }

  function detectCurrentIndex(){
    var vh=W.innerHeight||D.documentElement.clientHeight||800;
    var bestIdx=0;
    var bestOverlap=-1;
    var bestTopDist=Infinity;
    for(var i=0;i<pages.length;i++){
      var r=pages[i].getBoundingClientRect();
      var overlap=Math.max(0,Math.min(r.bottom,vh)-Math.max(r.top,0));
      var topDist=Math.abs(r.top);
      if(overlap>bestOverlap||(overlap===bestOverlap&&topDist<bestTopDist)){
        bestOverlap=overlap;
        bestTopDist=topDist;
        bestIdx=i;
      }
    }
    return bestIdx;
  }

  function updateWindow(forcedIdx){
    var center=(typeof forcedIdx==='number'&&!isNaN(forcedIdx))
      ?Math.max(0,Math.min(pages.length-1,forcedIdx))
      :detectCurrentIndex();

    // 1. Unload distant pages first to free GPU/WebKit bitmap memory before loading new ones
    for(var i=0;i<items.length;i++){
      var dist=Math.abs(items[i].idx-center);
      if(dist>=UNLOAD_DIST){
        unloadItem(items[i]);
      }
    }

    // 2. Load pages in [center - LOAD_RADIUS, center + LOAD_RADIUS]
    for(var k=0;k<items.length;k++){
      if(Math.abs(items[k].idx-center)<=LOAD_RADIUS){
        loadItem(items[k]);
      }
    }

    // 3. Hard cap active pages at MAX_ACTIVE_PAGES (<= 12 real images) by evicting furthest
    var activeList=[];
    for(var a=0;a<items.length;a++){
      if(items[a].active)activeList.push(items[a]);
    }
    if(activeList.length>MAX_ACTIVE_PAGES){
      activeList.sort(function(x,y){
        return Math.abs(y.idx-center)-Math.abs(x.idx-center);
      });
      while(activeList.length>MAX_ACTIVE_PAGES){
        unloadItem(activeList.shift());
      }
    }
  }

  // IntersectionObserver for viewport entry
  if('IntersectionObserver' in W){
    var io=new IntersectionObserver(function(entries){
      var hit=false;
      for(var i=0;i<entries.length;i++){
        if(entries[i].isIntersecting){hit=true;break;}
      }
      if(hit)updateWindow();
    },{threshold:[0.15,0.55]});
    for(var p=0;p<pages.length;p++)io.observe(pages[p]);
  }

  // 120ms throttled scroll + trailing check (WeChat WKWebView inertial scroll fallback)
  var lastScrollRun=0;
  var scrollTimer=null;
  function onScroll(){
    var t=now();
    if(t-lastScrollRun>=120){
      lastScrollRun=t;
      updateWindow();
    }
    if(scrollTimer)clearTimeout(scrollTimer);
    scrollTimer=setTimeout(function(){
      lastScrollRun=now();
      updateWindow();
    },140);
  }
  W.addEventListener('scroll',onScroll,{passive:true});

  // Hashchange & direct jump clicks (plan room dots/list, TOC, chapter dots)
  function checkHash(){
    var m=/^#p(\d+)$/.exec(W.location.hash||'');
    if(m)updateWindow(parseInt(m[1],10)-1);
    else updateWindow();
  }
  W.addEventListener('hashchange',checkHash);

  D.addEventListener('click',function(e){
    var el=e.target&&e.target.closest?e.target.closest('[data-go], #toc li[data-i], #dots button[data-ci]'):null;
    if(!el)return;
    var target=null;
    if(el.hasAttribute('data-go'))target=parseInt(el.getAttribute('data-go'),10);
    else if(el.hasAttribute('data-i'))target=parseInt(el.getAttribute('data-i'),10);
    if(target!==null&&!isNaN(target)){
      updateWindow(target);
      setTimeout(function(){updateWindow(target);},350);
      setTimeout(function(){updateWindow();},800);
    }else{
      setTimeout(function(){updateWindow();},250);
    }
  },true);

  W.addEventListener('resize',function(){updateWindow();});
  W.addEventListener('pageshow',function(){updateWindow();});

  // Initial load
  checkHash();
}

function boot(){
  if(W.__dnBooted)return;
  W.__dnBooted=true;
  var wraps=D.querySelectorAll('.dn-wrap');
  for(var i=0;i<wraps.length;i++)initCompare(wraps[i]);
  initWindowLoader();
}
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',boot);else boot();
})();
