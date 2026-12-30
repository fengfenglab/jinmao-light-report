/* 白天/夜晚光影对比交互（复用已验证的 v3 机制，适配多页滚动汇报） */
(function(){
'use strict';
var W=window,D=document;
function now(){return W.performance&&W.performance.now?W.performance.now():Date.now();}
function clamp(v){return Math.max(0,Math.min(100,v));}

function initCompare(wrap){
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
}

function boot(){
  var wraps=D.querySelectorAll('.dn-wrap');
  for(var i=0;i<wraps.length;i++)initCompare(wraps[i]);
}
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',boot);else boot();
})();
