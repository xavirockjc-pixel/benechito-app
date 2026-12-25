// Alarma de pedidos nuevos para la máquina del local (Chrome 56): JS clásico, sin
// React, sin ?. ni ??. Hace lo mismo que ../AlarmaPedidos.tsx y comparte con ella
// los pedidos ya vistos. Va dentro de NavPOS, así que suena en todas las pantallas.
export const ALARMA_POS = `
(function(){
  var CLAVE='pedidosVistos', caja=document.getElementById('posx-alarma');
  if(!caja||window.__alarmaPOS)return; window.__alarmaPOS=true;
  var ctx=null, sinVer=[], fallas=0, reloj=null, esPedidos=caja.getAttribute('data-pedidos')==='1';
  function leer(){try{var v=JSON.parse(localStorage.getItem(CLAVE)||'[]');return v&&v.length?v:[];}catch(e){return [];}}
  function guardar(ids){try{var v=leer();for(var i=0;i<ids.length;i++){if(v.indexOf(ids[i])<0)v.push(ids[i]);}localStorage.setItem(CLAVE,JSON.stringify(v.slice(-200)));}catch(e){}}
  function suena(){return !!ctx&&ctx.state==='running';}
  function despertar(){
    try{
      if(!ctx){var AC=window.AudioContext||window.webkitAudioContext;ctx=new AC();ctx.onstatechange=pintar;}
      if(ctx.state!=='running'&&ctx.resume)ctx.resume();
    }catch(e){}
    pintar();
  }
  function tono(t,f){
    var o=ctx.createOscillator(),g=ctx.createGain();o.connect(g);g.connect(ctx.destination);
    o.type='square';o.frequency.value=f;
    g.gain.setValueAtTime(0.001,t);g.gain.exponentialRampToValueAtTime(0.6,t+0.02);g.gain.exponentialRampToValueAtTime(0.001,t+0.3);
    o.start(t);o.stop(t+0.32);
  }
  function sonar(){
    if(!suena())return; var fs=[880,1100,1320];
    for(var v=0;v<2;v++){for(var i=0;i<3;i++){tono(ctx.currentTime+v*1.2+i*0.33,fs[i]);}}
  }
  function pintar(){
    var h='';
    if(sinVer.length)h+='<a class="posx-alarma-n" href="/caja/pos/pedidos">🔔 Entró un pedido nuevo. Toca para verlo.</a>';
    if(!suena())h+='<div class="posx-alarma-x">🔇 Los pedidos no van a sonar. Toca aquí para activar el sonido.</div>';
    if(fallas>=3)h+='<div class="posx-alarma-x">Sin conexión: los pedidos nuevos no van a avisar.</div>';
    if(caja.innerHTML!==h)caja.innerHTML=h;
    if(sinVer.length&&suena()){if(!reloj){sonar();reloj=setInterval(sonar,8000);}}
    else if(reloj){clearInterval(reloj);reloj=null;}
  }
  function revisar(){
    var x=new XMLHttpRequest();x.open('GET','/api/caja/pedidos-nuevos');x.timeout=10000;
    x.onload=function(){
      var d=null;try{if(x.status===200)d=JSON.parse(x.responseText);}catch(e){}
      if(!d||!d.nuevos){fallas++;pintar();return;}
      fallas=0;var v=leer(),s=[];
      for(var i=0;i<d.nuevos.length;i++){if(v.indexOf(d.nuevos[i])<0)s.push(d.nuevos[i]);}
      sinVer=s;pintar();
      var b=document.getElementById('posx-nav-n');if(b){b.textContent=d.pendientes;b.style.display=d.pendientes>0?'inline-block':'none';}
    };
    x.onerror=x.ontimeout=function(){fallas++;pintar();};
    x.send();
  }
  // En la pantalla Pedidos, lo que ya se está mostrando queda visto.
  if(esPedidos){var ids=caja.getAttribute('data-ids');if(ids)guardar(ids.split(','));}
  document.addEventListener('touchend',despertar);document.addEventListener('click',despertar);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)revisar();});
  despertar();revisar();setInterval(revisar,12000);
})();`;
