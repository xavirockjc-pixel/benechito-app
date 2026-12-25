// CSS del formulario de PedidosYa. Va aparte de Tailwind porque el mismo formulario se
// usa en la máquina del local (Chrome 56: sin @layer, sin oklch, sin grid, sin gap).
export const PYA_CSS = `
.pya *{box-sizing:border-box;}
/* Tarjeta siempre blanca: así se lee igual con el tema oscuro del panel. */
.pya{color:#0f172a;font-size:16px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:14px;}
.pya button{font-family:inherit;cursor:pointer;border:0;}
.pya input,.pya select{font-family:inherit;font-size:17px;background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:12px;padding:12px;width:100%;min-height:48px;}
.pya label,.pya-lbl{display:block;font-weight:700;color:#475569;font-size:14px;margin:12px 0 4px;}
.pya-aviso{border-radius:12px;padding:12px;font-weight:700;font-size:14px;margin:0 0 12px;}
.pya-bien{background:#dcfce7;color:#166534;}
.pya-mal{background:#fee2e2;color:#b91c1c;}
.pya-prods{margin:8px 0 0;}
.pya-prod{display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:8px 10px;margin-bottom:6px;}
.pya-prod-on{border-color:#ea044e;background:#fff5f8;}
.pya-nom{-webkit-flex:1;flex:1;min-width:0;padding-right:8px;font-weight:700;font-size:15px;line-height:1.2;}
.pya-nom small{display:block;font-weight:600;color:#64748b;font-size:12px;margin-top:2px;}
.pya .pya-b{width:44px;height:44px;border-radius:10px;background:#eef2f7;color:#0f172a;font-weight:800;font-size:22px;line-height:1;-webkit-flex:0 0 auto;flex:0 0 auto;}
.pya .pya-c{width:58px;min-height:44px;padding:6px 2px;text-align:center;font-weight:800;margin:0 4px;-webkit-flex:0 0 auto;flex:0 0 auto;-moz-appearance:textfield;}
.pya-c::-webkit-inner-spin-button,.pya-c::-webkit-outer-spin-button{-webkit-appearance:none;margin:0;}
.pya-fila{display:-webkit-flex;display:flex;margin:0 -4px;}
.pya-fila > div{-webkit-flex:1;flex:1;min-width:0;padding:0 4px;}
.pya .pya-total{font-size:22px;font-weight:800;}
.pya-nota{color:#64748b;font-size:13px;margin:4px 0 0;}
.pya .pya-ok{width:100%;background:#ea044e;color:#fff;font-weight:800;font-size:18px;border-radius:14px;padding:15px;margin-top:14px;min-height:56px;}
.pya .pya-ok[disabled]{opacity:.5;}
.pya details{margin-top:10px;}
.pya summary{font-weight:700;color:#475569;font-size:14px;cursor:pointer;padding:6px 0;}
`;

// JS clásico (Chrome 56). Sin él, el formulario igual funciona escribiendo las cantidades.
// Escucha en el documento y busca el formulario al momento, así sirve también después de
// guardar, cuando React pone un formulario nuevo. Se puede correr más de una vez.
export const PYA_SCRIPT = `
(function(){
  if (window.__pya){ window.__pya(); return; }
  function el(id){ return document.getElementById(id); }
  function miles(n){ return String(Math.round(n)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, '.'); }
  function norm(s){ s=(s||'').toLowerCase(); return s.normalize ? s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'') : s; }
  function filas(){ return el('pyaForm') ? el('pyaForm').getElementsByClassName('pya-prod') : []; }
  function sumar(){
    var f = el('pyaForm'); if (!f){ return; }
    var fs = filas(), s = 0, n = 0;
    for (var i=0;i<fs.length;i++){
      var c = Number(fs[i].getElementsByClassName('pya-c')[0].value) || 0;
      s += c * (Number(fs[i].getAttribute('data-precio')) || 0); n += c;
      fs[i].className = c > 0 ? 'pya-prod pya-prod-on' : 'pya-prod';
    }
    if (!f.getAttribute('data-tocado')){ el('pyaTotal').value = s > 0 ? miles(s) : ''; }
    el('pyaNota').textContent = n > 0 && s > 0
      ? 'Con los precios de tu página serían ' + miles(s) + ' pesos. Cámbialo si en PedidosYa se cobró otro precio.'
      : 'Lo que sumaron tus productos en PedidosYa, sin contar el envío.';
  }
  function filtrar(){
    var q = norm(el('pyaBuscar').value), fs = filas();
    for (var i=0;i<fs.length;i++){
      var va = !q || norm(fs[i].getAttribute('data-nombre')).indexOf(q) !== -1 || fs[i].className.indexOf('pya-prod-on') !== -1;
      fs[i].style.display = va ? '' : 'none';
    }
  }
  document.addEventListener('click', function(ev){
    var t = ev.target, paso = t && t.getAttribute ? t.getAttribute('data-paso') : null;
    if (!paso){ return; }
    var c = t.parentNode.getElementsByClassName('pya-c')[0];
    var v = Math.max(0, (Number(c.value) || 0) + Number(paso));
    c.value = v > 0 ? String(v) : ''; sumar();
  });
  document.addEventListener('input', function(ev){
    var t = ev.target; if (!t || !t.id && !t.className){ return; }
    if (t.id === 'pyaTotal'){ if (t.value){ el('pyaForm').setAttribute('data-tocado','1'); } else { el('pyaForm').removeAttribute('data-tocado'); } }
    else if (t.id === 'pyaBuscar'){ filtrar(); }
    else if (t.className === 'pya-c'){ sumar(); }
  });
  document.addEventListener('keydown', function(ev){ if (ev.target && ev.target.id === 'pyaBuscar' && ev.keyCode === 13){ ev.preventDefault(); } });
  document.addEventListener('submit', function(ev){
    var f = ev.target; if (!f || f.id !== 'pyaForm'){ return; }
    if (f.getAttribute('data-enviado')){ ev.preventDefault(); ev.stopPropagation(); return; }
    f.setAttribute('data-enviado','1');
    setTimeout(function(){ f.removeAttribute('data-enviado'); }, 8000);
  }, true);
  window.__pya = sumar;
  sumar();
})();
`;
