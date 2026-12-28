/* ============================================================
   Bioma · Gestión económica
   Arranque de la app: pestañas y primer dibujado.

   El código está repartido en js/ por tema:
     util.js  db.js  sincro.js  movimientos.js
     deudas.js  productos.js  resumen.js  pagos.js  respaldo.js
   Este archivo se carga último y los coordina.
   ============================================================ */

/* ================= Pestañas ================= */
const AL_ENTRAR = {
  resumen: () => renderResumen(),
  proyeccion: () => entrarProyeccion(),
  semana: () => entrarSemana(),
  oferta: () => entrarOferta(),
  producto: () => renderProductos(),
  venta: () => renderUltimasVentas(),
  pagos: () => renderPagos(),
  temporadas: () => renderTemporadas(),
  rentab: () => renderRentabilidad()
};

document.querySelectorAll('.tabbar button').forEach(btn => {
  btn.addEventListener('click', () => {
    try { localStorage.setItem('bioma-area-tab-' + btn.dataset.area, btn.dataset.tab); } catch (e) {}
    document.querySelectorAll('.tabbar button').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    $('#tab-' + btn.dataset.tab).classList.add('active');
    const al = AL_ENTRAR[btn.dataset.tab];
    if (al) al();
  });
});

/* ================= Áreas (19/12) =================
   Contabilidad y Ventas, arriba: abajo quedan solo las pestañas del área
   elegida (eran nueve juntas). Cada área recuerda su última pestaña, y el
   área elegida queda guardada en este dispositivo. */
function elegirArea(area, entrar = true) {
  if (!document.querySelector(`.tabbar button[data-area="${area}"]`)) area = 'contabilidad';
  // Comercialización tiene solo Ventas (21/12): el servidor ni le manda lo demás.
  if (Acceso.soloVentas()) area = 'ventas';
  try { localStorage.setItem('bioma-area', area); } catch (e) {}
  document.querySelectorAll('.area-op').forEach(b => b.classList.toggle('active', b.dataset.area === area));
  // El botón de arriba dice dónde se está, con el ícono y el color del área.
  const op = document.querySelector(`.area-op[data-area="${area}"]`);
  $('#area-ico').innerHTML = op.querySelector('svg').outerHTML;
  $('#area-nombre').textContent = op.querySelector('b').textContent;
  document.documentElement.dataset.area = area;
  abrirMenuArea(false);
  document.querySelectorAll('.tabbar button').forEach(b => { b.hidden = b.dataset.area !== area; });
  const activa = document.querySelector('.tabbar button.active');
  if (!entrar && activa && activa.dataset.area === area) return;
  let guardada = '';
  try { guardada = localStorage.getItem('bioma-area-tab-' + area) || ''; } catch (e) {}
  const destino = document.querySelector(`.tabbar button[data-area="${area}"][data-tab="${guardada}"]`) ||
    document.querySelector(`.tabbar button[data-area="${area}"]`);
  destino.click();
}
function abrirMenuArea(abrir) {
  $('#area-menu').hidden = !abrir;
  $('#btnArea').setAttribute('aria-expanded', String(abrir));
}
$('#btnArea').addEventListener('click', e => { e.stopPropagation(); abrirMenuArea($('#area-menu').hidden); });
document.querySelectorAll('.area-op').forEach(b => b.addEventListener('click', () => elegirArea(b.dataset.area)));
// Tocar en cualquier otro lado (o Escape) lo cierra.
document.addEventListener('click', e => { if (!e.target.closest('.areas')) abrirMenuArea(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') abrirMenuArea(false); });
(() => {
  let area = 'contabilidad';
  try { area = localStorage.getItem('bioma-area') || area; } catch (e) {}
  elegirArea(area, false);
})();

/* ================= Apariencia (10/10) =================
   ◐ pasa por: como el teléfono → clara → oscura. Queda guardada en este
   dispositivo (bioma_tema) y la lee también index.html antes de dibujar. */
const TEMAS = ['', 'claro', 'oscuro'];
const NOMBRE_TEMA = { '': 'como el teléfono', claro: 'clara', oscuro: 'oscura' };
const COLOR_BARRA = { claro: '#E8B04A', oscuro: '#3A2A0C' };
function aplicarTema(tema) {
  const html = document.documentElement;
  if (tema === 'claro' || tema === 'oscuro') html.dataset.tema = tema;
  else delete html.dataset.tema;
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
    const propio = (m.media || '').includes('dark') ? COLOR_BARRA.oscuro : COLOR_BARRA.claro;
    m.content = COLOR_BARRA[tema] || propio;
  });
}
function temaGuardado() {
  try { return localStorage.getItem('bioma_tema') || ''; } catch (e) { return ''; }
}
$('#btnTema').addEventListener('click', () => {
  const siguiente = TEMAS[(TEMAS.indexOf(temaGuardado()) + 1) % TEMAS.length];
  try { localStorage.setItem('bioma_tema', siguiente); } catch (e) { /* sin almacenamiento: vale hasta cerrar */ }
  aplicarTema(siguiente);
  rotularTema();
  toast(`Apariencia ${NOMBRE_TEMA[siguiente]}`);
});
// El botón vive en Ajustes (la ruedita, como en AMA Producción) y dice cuál está puesta.
function rotularTema() {
  $('#btnTema').textContent = `◐ Apariencia: ${NOMBRE_TEMA[temaGuardado()]}`;
}
aplicarTema(temaGuardado());
rotularTema();

/* ================= Init ================= */
function initAll() {
  document.querySelectorAll('input[type=date]').forEach(i => { if (!i.value) i.value = hoy(); });
  initConceptos();
  renderLista('egreso');
  renderDeudas();
  renderProductos();
  renderFormVenta();
  renderUltimasVentas();
  renderResumen();
  renderPagos();
  renderTemporadas();
  renderRentabilidad();
  actualizarSyncInfo();
}

initAll();
configurarDesdeEnlace(); // alta de un dispositivo nuevo con #sync=<URL>
sincronizar(true);       // al abrir, trae los cambios del otro dispositivo

/* ================= Service worker (PWA offline) ================= */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
