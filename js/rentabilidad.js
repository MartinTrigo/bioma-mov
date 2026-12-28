/* ============================================================
   Rentabilidad por punto de venta (28/12, pedido de Martín).

   Lo principal es la guía de costos de cada canal (js/canales.js). Lo de
   acá, armado con los egresos registrados, quedó como control.

   Dos preguntas distintas, que no se mezclan:
     1. ¿Qué deja cada punto? Lo que se vendió ahí menos los egresos que
        existen POR ese punto (comisión, flete, atención, lo que se les compró
        a otros productores para venderlo ahí). Eso es el MARGEN.
     2. ¿Alcanza? La suma de los márgenes contra lo que cuesta la chacra
        entera (el trabajo, los insumos, la obra).

   El costo de la chacra NO se reparte entre los puntos: repartirlo según lo
   vendido le saca a todos el mismo porcentaje, no dice nada de ninguno, y
   parece un dato. Tampoco se calcula por producto: hoy el detalle de ventas
   casi siempre es «1 bolsón» por el total.

   De qué punto es un egreso lo dice una marca en sus observaciones:
     [pv: Núcleo km8 + Núcleo Peni]   (o  [pv: chacra] : de ninguno)
   Va ahí para no necesitar otra versión del script. La app SUGIERE por el
   nombre («comision km8» → Núcleo km8), pero nunca asigna sola.
   ============================================================ */

const PV_CHACRA = 'chacra';
const PV_MARCA = /\s*\[pv:\s*([^\]]*)\]/i;

// Entra plata, pero no es una venta.
const NO_ES_VENTA = /^(prestamos?|talleres|taller|rendimiento financiero|aportes?|subsidios?)\b/;
// Sale plata, pero no es un costo de esta temporada.
const NO_ES_COSTO = /^(pago deuda|devolucion|prestamos?|horas temporada anterior)\b/;
// Lo que se gasta para vender: se pregunta de qué punto es.
const COSTO_DE_VENTA = /^(comision (?!billetera)|productores|transporte|flete|honorarios)/;
const ES_INVERSION = /^(infraestructura|herramientas)\b/;

const esVenta = m => m.tipo === 'ingreso' && !NO_ES_VENTA.test(clave(m.concepto)) &&
  !/saldo inicial/.test(clave(m.obs));
// Los sueldos no se asignan: el trabajo se cuenta por las horas, no por el pago.
const esCosto = m => m.tipo === 'egreso' && !esConceptoSueldo(m.concepto) && !NO_ES_COSTO.test(clave(m.concepto));

/* ================= La marca ================= */
// null = nadie dijo de quién es · [] = de toda la chacra · [nombres]
function puntosDeEgreso(m) {
  const r = String(m.obs || '').match(PV_MARCA);
  if (!r) return null;
  const l = r[1].split(' + ').map(s => s.trim()).filter(Boolean);
  return !l.length || clave(l[0]) === PV_CHACRA ? [] : l;
}
const obsSinMarca = obs => String(obs || '').replace(PV_MARCA, '').trim();
function obsConMarca(obs, puntos) {
  const limpia = obsSinMarca(obs);
  if (puntos === null) return limpia;
  return `${limpia} [pv: ${puntos.length ? puntos.join(' + ') : PV_CHACRA}]`.trim();
}
const nombresPV = puntos => (puntos.length ? puntos.join(' + ') : 'toda la chacra');

/* ================= Puntos y sugerencias ================= */
// Los de la lista de conceptos más los que tienen ventas, los que más venden primero.
function puntosParaAsignar() {
  const m = new Map();
  (db.conceptos.ingresos || []).filter(n => n && !NO_ES_VENTA.test(clave(n)))
    .forEach(n => m.set(clave(n), { nombre: n, total: 0 }));
  db.movimientos.filter(esVenta).forEach(v => {
    const k = clave(v.concepto);
    if (!m.has(k)) m.set(k, { nombre: v.concepto, total: 0 });
    m.get(k).total += num(v.monto);
  });
  return [...m.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
}

const palabrasPV = s => clave(s).split(/[^a-z0-9ñ]+/).filter(p => p.length > 2);
const PALABRAS_VACIAS = ['nucleo', 'nucleos', 'varios', 'varias', 'bolson', 'bolsones', 'los', 'las', 'del'];

/* Por el nombre, y solo hacia puntos que ya vendieron algo. Una palabra que
   comparten dos puntos («feria» con Feria Puelo y Feria Franca) no sirve. */
function sugeridor() {
  const de = {};
  puntosParaAsignar().filter(p => p.total > 0).forEach(p => palabrasPV(p.nombre)
    .filter(w => !PALABRAS_VACIAS.includes(w))
    .forEach(w => { (de[w] = de[w] || new Set()).add(p.nombre); }));
  return m => {
    const r = new Set();
    palabrasPV(`${m.concepto} ${obsSinMarca(m.obs)} ${m.persona || ''}`).forEach(w => {
      if (de[w] && de[w].size === 1) r.add([...de[w]][0]);
    });
    return [...r];
  };
}

/* ================= La cuenta ================= */
/* Un egreso de varios puntos se reparte según lo que vendió cada uno ESE mes
   (si ninguno vendió, en esa temporada; si tampoco, en partes iguales). No
   depende del período que se esté mirando: así los meses suman la temporada. */
function partesDeEgreso(m, puntos) {
  if (puntos.length === 1) return [1];
  const ym = String(m.fecha).slice(0, 7);
  const vendido = cae => puntos.map(p => db.movimientos.reduce((s, v) =>
    s + (esVenta(v) && clave(v.concepto) === clave(p) && cae(String(v.fecha).slice(0, 7)) ? num(v.monto) : 0), 0));
  for (const cae of [x => x === ym, x => temporadaDe(x) === temporadaDe(ym)]) {
    const v = vendido(cae), t = v.reduce((a, b) => a + b, 0);
    if (t > 0) return v.map(x => x / t);
  }
  return puntos.map(() => 1 / puntos.length);
}

function rentabilidad(periodo) {
  const cae = filtroDePeriodo(periodo);
  const enPeriodo = m => cae(String(m.fecha || '').slice(0, 7));
  const puntos = new Map();
  const punto = n => {
    const k = clave(n);
    if (!puntos.has(k)) puntos.set(k, { k, nombre: n, ventas: 0, veces: 0, costos: 0, por: {} });
    return puntos.get(k);
  };
  const r = { ventas: 0, costos: 0, margen: 0, noVentas: 0, noVentasDe: new Set(),
              pendientes: [], pendiente: 0, trabajo: 0, inversion: 0, gastos: 0 };

  db.movimientos.filter(enPeriodo).forEach(m => {
    const monto = num(m.monto);
    if (m.tipo === 'ingreso') {
      if (!esVenta(m)) { r.noVentas += monto; r.noVentasDe.add(m.concepto); return; }
      if (!monto) return;
      const p = punto(m.concepto);
      p.ventas += monto; p.veces++; r.ventas += monto;
      return;
    }
    if (!esCosto(m)) return;
    const suyos = puntosDeEgreso(m);
    if (suyos && suyos.length) {
      const partes = partesDeEgreso(m, suyos);
      suyos.forEach((n, i) => {
        const p = punto(n), parte = monto * partes[i];
        p.costos += parte;
        p.por[m.concepto] = (p.por[m.concepto] || 0) + parte;
      });
      r.costos += monto;
      return;
    }
    if (suyos === null && COSTO_DE_VENTA.test(clave(m.concepto))) { r.pendientes.push(m); r.pendiente += monto; return; }
    if (ES_INVERSION.test(clave(m.concepto))) r.inversion += monto; else r.gastos += monto;
  });
  (db.horas || []).filter(h => cae(String(h.mes))).forEach(h => { r.trabajo += num(h.devengado); });

  r.margen = r.ventas - r.costos;
  r.chacra = r.trabajo + r.gastos + r.inversion;
  r.resultado = r.margen - r.pendiente - r.chacra;
  r.puntos = [...puntos.values()].map(p => ({ ...p, margen: p.ventas - p.costos }))
    .sort((a, b) => b.margen - a.margen);
  r.pendientes.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || num(b.monto) - num(a.monto));
  return r;
}

/* ================= Elegir los puntos de un egreso ================= */
/* Lo tildado y sin guardar, por egreso ('nuevo' = el formulario de Egresos).
   Vive afuera del dibujo: al llegar una sincronización no se pierde. */
const pvTildado = new Map();
const pvAbiertos = new Set();
let pvTodos = false;

function chipsPV(id, elegidos) {
  const es = n => elegidos && elegidos.some(x => clave(x) === clave(n));
  const chip = (v, texto, activo) => `<button type="button" class="of-chip ${activo ? 'activo' : ''}"
    data-pv-id="${esc(id)}" data-pv-punto="${esc(v)}" aria-pressed="${!!activo}">${esc(texto)}</button>`;
  return `<div class="rt-chips">${puntosParaAsignar().map(p => chip(p.nombre, p.nombre, es(p.nombre))).join('')}${
    chip('', 'Toda la chacra', elegidos && !elegidos.length)}</div>`;
}
function tocarChip(actual, valor) {
  if (!valor) return actual && !actual.length ? null : [];
  const l = (actual || []).slice(), i = l.findIndex(x => clave(x) === clave(valor));
  if (i < 0) l.push(valor); else l.splice(i, 1);
  return l.length ? l : null;
}

function asignarPuntos(cambios) {
  const ahora = Date.now();
  let n = 0;
  cambios.forEach(([id, puntos]) => {
    const m = db.movimientos.find(x => x.id === id);
    pvTildado.delete(id);
    if (!m) return;
    m.obs = obsConMarca(m.obs, puntos);
    m.mod = ahora;
    n++;
  });
  if (!n) return;
  save();
  sincronizarPronto();
  renderLista('egreso');
  renderRentabilidad();
  toast(n === 1 ? 'Guardado ✓' : `${n} egresos asignados ✓`);
}

// El selector del formulario «Nuevo egreso» (movimientos.js lo guarda).
function pintarPuntosEgreso() {
  const c = $('#egreso-puntos');
  if (!c) return;
  c.innerHTML = chipsPV('nuevo', pvTildado.has('nuevo') ? pvTildado.get('nuevo') : null);
}
$('#egreso-puntos').addEventListener('click', e => {
  const b = e.target.closest('[data-pv-punto]');
  if (!b) return;
  pvTildado.set('nuevo', tocarChip(pvTildado.get('nuevo') || null, b.dataset.pvPunto));
  pintarPuntosEgreso();
});

/* ================= La pantalla ================= */
const plataRt = n => (n < 0 && Math.round(n) ? '−' : '') + fmt(Math.abs(Math.round(n)));
const pctRt = (a, b) => (a / b * 100).toLocaleString('es-AR', { maximumFractionDigits: 0 }) + '%';

function puntoHTML(p, max) {
  const conCosto = p.costos > 0;
  const ancho = v => (Math.max(0, v) / max * 100).toFixed(1);
  const costos = Object.entries(p.por).sort((a, b) => b[1] - a[1]);
  return `<details class="rt-punto" data-rt="${esc(p.k)}" ${pvAbiertos.has(p.k) ? 'open' : ''}>
    <summary>
      <span class="rt-cab"><b>${esc(p.nombre)}</b>
        <span class="rt-margen ${p.margen < 0 ? 'neg' : ''}">${conCosto ? plataRt(p.margen) : fmt(Math.round(p.ventas))}
          <small>${conCosto ? (p.ventas ? 'margen ' + pctRt(p.margen, p.ventas) : 'sin ventas') : 'sin costos asignados'}</small></span></span>
      <span class="rt-barra" aria-hidden="true"><i class="${conCosto ? 'ok' : 'nose'}" style="width:${ancho(conCosto ? p.margen : p.ventas)}%"></i><i class="costo" style="width:${ancho(p.costos)}%"></i></span>
      <span class="mov-detalle">vendió ${fmt(Math.round(p.ventas))} en ${p.veces} ${p.veces === 1 ? 'operación' : 'operaciones'}${
        conCosto ? ` · costó ${fmt(Math.round(p.costos))}` : ''}</span>
    </summary>
    <div class="rt-detalle">
      ${conCosto ? costos.map(([c, v]) => `<div><span>${esc(c)}</span><b>${fmt(Math.round(v))}${
        p.ventas ? ` <small>${pctRt(v, p.ventas)}</small>` : ''}</b></div>`).join('')
        : '<p class="hint">Todavía no hay ningún egreso marcado como suyo: no se puede decir qué deja.</p>'}
      ${conCosto && p.veces ? `<div class="rt-total"><span>Deja por operación, en promedio</span><b>${plataRt(p.margen / p.veces)}</b></div>` : ''}
    </div>
  </details>`;
}

function egresoHTML(m, sugerir) {
  const guardado = puntosDeEgreso(m);
  const sug = guardado === null ? sugerir(m) : [];
  const tocado = pvTildado.has(m.id);
  const elegidos = tocado ? pvTildado.get(m.id) : guardado || (sug.length ? sug : null);
  const obs = obsSinMarca(m.obs);
  return `<li class="rt-egreso">
    <div class="rt-cab"><span><b>${esc(m.concepto)}</b>
      <span class="mov-detalle">${fmtFecha(m.fecha)}${m.persona ? ' · ' + esc(m.persona) : ''}${obs ? ' · ' + esc(obs) : ''}</span></span>
      <span class="mov-monto monto-out">${fmt(m.monto)}</span></div>
    ${chipsPV(m.id, elegidos)}
    ${elegidos && (tocado || guardado === null) ? `<button type="button" class="btn-mini" data-pv-guardar="${esc(m.id)}">Guardar: ${
      esc(nombresPV(elegidos))}${!tocado && sug.length ? ' (sugerido)' : ''}</button>` : ''}
    ${guardado !== null && tocado && !elegidos ? `<button type="button" class="btn-mini" data-pv-guardar="${esc(m.id)}">Quitar la asignación</button>` : ''}
  </li>`;
}

function renderRentabilidad(forzar) {
  pintarPuntosEgreso();
  const cont = $('#rentab-contenido');
  if (!cont) return;
  // Si llegan datos mientras se escribe en la guía, no se le saca el campo.
  const activo = document.activeElement;
  if (forzar !== true && activo && activo.matches('input, select') && cont.contains(activo)) return;
  // Los mismos períodos que Resumen, y arranca en la temporada en curso.
  const sel = $('#rentab-periodo'), antes = sel.value;
  sel.innerHTML = $('#resumen-periodo').innerHTML;
  const porDefecto = 'temp:' + temporadaDe(hoy().slice(0, 7));
  const hayOpcion = v => [...sel.options].some(o => o.value === v);
  sel.value = antes && hayOpcion(antes) ? antes : hayOpcion(porDefecto) ? porDefecto : 'general';

  const r = rentabilidad(sel.value);
  const max = Math.max(1, ...r.puntos.map(p => Math.max(p.ventas, p.costos)));
  const sugerir = sugeridor();
  const cae = filtroDePeriodo(sel.value);
  const lista = pvTodos
    ? db.movimientos.filter(m => esCosto(m) && cae(String(m.fecha).slice(0, 7)))
      .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
    : r.pendientes;
  const sugeridos = r.pendientes.filter(m => !pvTildado.has(m.id) && sugerir(m).length);
  const fila = (t, v, clase = '') => `<div class="${clase}"><span>${t}</span><b class="${v < 0 ? 'neg' : ''}">${plataRt(v)}</b></div>`;

  const alcanza = `
    <div class="card">
      <h3>¿Alcanza para la chacra?</h3>
      <div class="rt-detalle">
        ${fila('Ventas', r.ventas)}
        ${fila('Comisiones, fletes, honorarios y compras a productores', -(r.costos + r.pendiente))}
        ${fila('Trabajo (horas, pagadas o no)', -r.trabajo)}
        ${fila('Insumos y otros gastos', -r.gastos)}
        ${fila('Infraestructura y herramientas', -r.inversion)}
        ${fila('Resultado', r.resultado, 'rt-total')}
      </div>
      <p class="hint">Con los egresos y las horas registrados. La infraestructura se cuenta entera aunque dure varios años.
        No es el balance de Resumen: acá no van los préstamos y sí las horas que todavía se deben.</p>
    </div>`;

  // El control, plegado: la guía de cada canal no lo necesita.
  const control = `
    <div class="card">
      <h3>Cada punto, según los egresos</h3>
      <p class="hint">Lo que vendió menos los egresos marcados como suyos. Tocá uno para ver sus costos.</p>
      ${r.pendiente ? `<p class="hint"><span class="alerta">⚠ Provisorio: faltan asignar ${fmt(Math.round(r.pendiente))}</span>
        (${r.pendientes.length} egresos). Estos márgenes van a bajar.</p>` : ''}
      ${r.puntos.length ? `<div class="rt-leyenda"><span><i class="ok"></i>margen</span><span><i class="costo"></i>costos</span><span><i class="nose"></i>sin costos asignados</span></div>
        ${r.puntos.map(p => puntoHTML(p, max)).join('')}` : '<p class="empty">Sin ventas en este período</p>'}
      ${r.noVentas ? `<p class="hint">No se cuentan ${fmt(Math.round(r.noVentas))} que no son ventas (${
        esc([...r.noVentasDe].join(', '))}).</p>` : ''}
    </div>
    <div class="card">
      <div class="resumen-selector"><h3>De qué punto es cada egreso</h3>
        <button type="button" class="btn-mini" id="rentab-todos">${pvTodos ? 'Solo sin asignar' : 'Ver todos'}</button></div>
      <p class="hint">Si es de varios, tocá todos: se reparte según lo que vendió cada uno ese mes.
        Si no es de ninguno, «Toda la chacra».</p>
      ${sugeridos.length && !pvTodos ? `<button type="button" class="btn btn-sec" id="rentab-sugeridos">Guardar ${
        sugeridos.length === 1 ? 'el sugerido' : `los ${sugeridos.length} sugeridos`} por el nombre</button>` : ''}
      ${lista.length ? `<ul class="mov-list rt-lista">${lista.map(m => egresoHTML(m, sugerir)).join('')}</ul>`
        : '<p class="empty">Todo asignado ✓</p>'}
    </div>`;

  cont.innerHTML = `<div class="rt-col">${canalesHTML(sel.value)}</div>
    <div class="rt-col">${alcanza}
      <details class="card rt-punto rt-control" data-rt="control" ${pvAbiertos.has('control') ? 'open' : ''}>
        <summary><b>Control: lo registrado en Egresos ›</b>
          <span class="mov-detalle">Opcional. Marcar de qué punto fue cada gasto sirve para comparar con la guía.</span></summary>
        ${control}
      </details></div>`;
}

$('#rentab-periodo').addEventListener('change', () => renderRentabilidad(true));
$('#rentab-contenido').addEventListener('click', e => {
  const chip = e.target.closest('[data-pv-punto]');
  if (chip) {
    const id = chip.dataset.pvId, m = db.movimientos.find(x => x.id === id);
    if (!m) return;
    const sug = sugeridor()(m);
    const actual = pvTildado.has(id) ? pvTildado.get(id) : puntosDeEgreso(m) || (sug.length ? sug : null);
    pvTildado.set(id, tocarChip(actual, chip.dataset.pvPunto));
    renderRentabilidad();
    return;
  }
  const b = e.target.closest('[data-pv-guardar]');
  if (b) {
    const id = b.dataset.pvGuardar, m = db.movimientos.find(x => x.id === id);
    if (m) asignarPuntos([[id, pvTildado.has(id) ? pvTildado.get(id) : sugeridor()(m)]]);
    return;
  }
  if (e.target.closest('#rentab-todos')) { pvTodos = !pvTodos; renderRentabilidad(); return; }
  if (e.target.closest('#rentab-sugeridos')) {
    const s = sugeridor();
    const l = rentabilidad($('#rentab-periodo').value).pendientes.filter(m => !pvTildado.has(m.id))
      .map(m => [m.id, s(m)]).filter(x => x[1].length);
    const total = l.reduce((t, [id]) => t + num(db.movimientos.find(m => m.id === id).monto), 0);
    if (confirm(`¿Asignar ${l.length} egreso(s) por ${fmt(total)} a los puntos sugeridos?\nSe pueden corregir después en «Ver todos».`)) asignarPuntos(l);
  }
});
// «toggle» no sube: se escucha en la captura.
$('#rentab-contenido').addEventListener('toggle', e => {
  const k = e.target.dataset && e.target.dataset.rt;
  if (k) pvAbiertos[e.target.open ? 'add' : 'delete'](k);
}, true);
