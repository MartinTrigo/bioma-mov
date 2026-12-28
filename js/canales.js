/* ============================================================
   Canales de venta: la guía de costos de cada uno (28/12, idea de Martín).

   La mercadería vale PRECIO CHACRA, propia o de otros productores. Lo que la
   lista le suma (Bariloche +60, Comarca +35) es lo que hay para pagar el
   costo de vender. Entonces, en cada salida (una fecha con ventas):

     queda = vendido − mercadería a precio chacra − comisión − costos

   Si da cero o más, el canal devolvió el precio chacra completo. No hace
   falta clasificar compras una por una ni el detalle de productos: alcanza
   con lo vendido. El recargo es el de la lista, salvo que se cargue el REAL:
   los elaborados y los huevos suman bastante menos que la verdura, así que
   lo que se vende mezclado rinde menos de lo que dice la lista.

   Un canal junta los puntos que comparten el viaje: el flete a Bariloche es
   uno, vayan uno o tres nodos. Se guarda en db.oferta, en una semana que no
   existe (SEMANA_CANALES), como los puntos de js/puntos.js: así viaja sin
   otra versión del script. punto = nombre, lista = lista de precios,
   cantidad = comisión %, precio = recargo real % (vacío = el de la lista), obs = «puntos: A + B | Flete=100 | Tienda=50/mes»,
   unidad = «canal» («quitado» si se sacó). Los montos NUNCA van en el código:
   el repositorio es público.
   ============================================================ */

const SEMANA_CANALES = '9999-12-30';

function canalDeFila(x) {
  const [puntos, ...costos] = String(x.obs || '').split(' | ');
  return {
    id: x.id, nombre: x.punto, lista: x.lista || 'chacra', comision: num(x.cantidad),
    recargo: x.precio === '' || x.precio == null ? '' : num(x.precio),
    puntos: puntos.replace(/^puntos:\s*/, '').split(' + ').map(s => s.trim()).filter(Boolean),
    costos: costos.map(c => {
      const i = c.lastIndexOf('='), v = c.slice(i + 1);
      return { nombre: c.slice(0, i).trim(), monto: num(v), mes: /\/mes$/.test(v) };
    }).filter(c => c.nombre)
  };
}
const sinSeparadores = s => String(s || '').replace(/[|=]/g, ' ').replace(/\s+/g, ' ').trim();
const obsDeCanal = c => [`puntos: ${c.puntos.join(' + ')}`,
  ...c.costos.filter(k => sinSeparadores(k.nombre))
    .map(k => `${sinSeparadores(k.nombre)}=${num(k.monto)}${k.mes ? '/mes' : ''}`)].join(' | ');

// Los que vienen propuestos, sin montos. Se guardan recién al completarlos.
function canalesBase() {
  const nombres = puntosParaAsignar().map(p => p.nombre);
  const lista = re => (db.listas.find(l => re.test(clave(l.clave + ' ' + l.nombre))) || { clave: 'chacra' }).clave;
  const costo = (nombre, mes = false) => ({ nombre, monto: 0, mes });
  return [
    { id: 'canal-nodos', nombre: 'Nodos Bariloche', lista: lista(/bari/), comision: 0,
      puntos: nombres.filter(n => /^(nucleo|nodo)/.test(clave(n))),
      costos: [costo('Flete'), costo('Horas de comercialización'), costo('Tienda virtual', true)] },
    { id: 'canal-feria', nombre: 'Feria', lista: lista(/comarca/), comision: 0,
      puntos: nombres.filter(n => /feria/.test(clave(n))),
      costos: [costo('Flete'), costo('Atención al público'), costo('Bolsas y otros gastos')] }
  ];
}
function canales() {
  const filas = db.oferta.filter(x => x.semana === SEMANA_CANALES);
  const base = canalesBase().filter(c => !filas.some(x => x.id === c.id));
  return [...base, ...filas.filter(x => x.unidad !== 'quitado').map(canalDeFila)]
    .sort((a, b) => a.nombre === b.nombre ? 0 : a.nombre < b.nombre ? 1 : -1);
}
function guardarCanal(c, quitado) {
  let x = db.oferta.find(f => f.id === c.id);
  if (!x) { x = { id: c.id, semana: SEMANA_CANALES }; db.oferta.push(x); }
  Object.assign(x, { punto: sinSeparadores(c.nombre), producto: '', cantidad: num(c.comision), unidad: quitado ? 'quitado' : 'canal',
    precio: c.recargo === '' || c.recargo == null ? '' : num(c.recargo), lista: c.lista, obs: obsDeCanal(c), mod: Date.now() });
  save();
  sincronizarPronto();
}

/* ================= La cuenta ================= */
const recargoDeLista = lista => num((db.listas.find(l => l.clave === lista) || {}).ajuste);
const conRecargoReal = c => c.recargo !== '' && c.recargo != null;
const recargoDe = c => (conRecargoReal(c) ? num(c.recargo) : recargoDeLista(c.lista)) / 100;

function cuentaCanal(c, periodo) {
  const cae = filtroDePeriodo(periodo);
  const suyos = new Set(c.puntos.map(clave));
  const rec = recargoDe(c), com = num(c.comision) / 100;
  const salidas = {}, porMes = {}, puntos = {};
  db.movimientos.forEach(m => {
    if (!esVenta(m) || !num(m.monto) || !suyos.has(clave(m.concepto))) return;
    const f = String(m.fecha);
    (porMes[f.slice(0, 7)] = porMes[f.slice(0, 7)] || new Set()).add(f);
    if (!cae(f.slice(0, 7))) return;
    (salidas[f] = salidas[f] || { fecha: f, ventas: 0 }).ventas += num(m.monto);
    puntos[m.concepto] = (puntos[m.concepto] || 0) + num(m.monto);
  });
  const r = { ventas: 0, chacra: 0, comision: 0, queda: 0, costos: c.costos.map(() => 0), salidas: [], puntos: [] };
  Object.values(salidas).sort((a, b) => b.fecha.localeCompare(a.fecha)).forEach(s => {
    s.chacra = s.ventas / (1 + rec);
    s.comision = s.ventas * com;
    // Lo que se paga por mes se reparte entre las salidas de ese mes.
    const costos = c.costos.map(k => num(k.monto) / (k.mes ? porMes[s.fecha.slice(0, 7)].size : 1));
    s.fijo = costos.reduce((a, b) => a + b, 0);
    s.queda = s.ventas - s.chacra - s.comision - s.fijo;
    ['ventas', 'chacra', 'comision', 'queda'].forEach(k => { r[k] += s[k]; });
    costos.forEach((v, i) => { r.costos[i] += v; });
    r.salidas.push(s);
  });
  const n = r.salidas.length;
  r.fijo = r.costos.reduce((a, b) => a + b, 0);
  // Lo que deja cada peso vendido para pagar los costos de la salida.
  r.aporte = 1 - 1 / (1 + rec) - com;
  r.minimo = n && r.aporte > 0 ? r.fijo / n / r.aporte : null;
  // Lo que aporta cada punto a los costos que comparten.
  r.puntos = Object.entries(puntos).map(([nombre, v]) => ({ nombre, ventas: v, aporta: v * r.aporte }))
    .sort((a, b) => b.ventas - a.ventas);
  r.completo = c.costos.some(k => num(k.monto) > 0);
  return r;
}

/* ================= La pantalla ================= */
// El borrador vive afuera del dibujo: una sincronización no lo borra.
let canalEditando = null;

function canalHTML(c, periodo) {
  if (canalEditando && canalEditando.id === c.id) return editorCanalHTML(canalEditando);
  const r = cuentaCanal(c, periodo), n = r.salidas.length;
  const lista = db.listas.find(l => l.clave === c.lista) || { nombre: 'Chacra', ajuste: 0 };
  const cab = `<div class="resumen-selector"><h3>${esc(c.nombre)}</h3>
      <button type="button" class="btn-mini" data-canal-editar="${esc(c.id)}">${r.completo ? 'Editar costos' : 'Poner los costos'}</button></div>
    <p class="hint">${c.puntos.length ? esc(c.puntos.join(' · ')) : 'Sin puntos elegidos'} · lista ${esc(lista.nombre)} (${num(lista.ajuste) >= 0 ? '+' : '−'}${Math.abs(num(lista.ajuste))}%)${conRecargoReal(c) ? ` · recargo real <b>${num(c.recargo).toLocaleString('es-AR')}%</b>` : ''}</p>`;
  if (!r.completo) return `<div class="card">${cab}<p class="empty">Cargá una vez cuánto cuesta cada salida y se calcula solo.</p></div>`;
  if (!n) return `<div class="card">${cab}<p class="empty">Sin ventas en este período</p></div>`;
  const fila = (t, v, clase = '') => `<div class="${clase}"><span>${t}</span><b class="${v < 0 ? 'neg' : ''}">${plataRt(v)}</b></div>`;
  const bien = r.queda >= 0, llegaron = r.salidas.filter(s => s.queda >= 0).length;
  return `<div class="card">${cab}
    <p class="rt-veredicto ${bien ? 'bien' : 'mal'}"><b>${bien ? '✓ Rinde' : '✗ No llega'}</b>
      ${bien ? `Pagó la mercadería a precio chacra y sobraron ${plataRt(r.queda)}`
        : `Faltaron ${fmt(Math.round(-r.queda))} para cobrar el precio chacra completo`}
      en ${n} ${n === 1 ? 'salida' : 'salidas'}.</p>
    <div class="rt-detalle">
      ${fila('Vendido', r.ventas)}
      ${fila('Mercadería a precio chacra', -r.chacra)}
      ${r.comision ? fila(`Comisión ${num(c.comision).toLocaleString('es-AR')}%`, -r.comision) : ''}
      ${c.costos.map((k, i) => (r.costos[i] ? fila(esc(k.nombre), -r.costos[i]) : '')).join('')}
      ${fila('Queda', r.queda, 'rt-total')}
    </div>
    <p class="hint">${r.minimo === null ? 'Con esta lista y esta comisión no hay venta que alcance: el recargo no cubre ni la comisión.'
      : `Cada salida tiene que vender por lo menos <b>${fmt(Math.round(r.minimo))}</b>. Llegaron ${llegaron} de ${n}.`}</p>
    <details class="rt-punto" data-rt="salidas-${esc(c.id)}" ${pvAbiertos.has('salidas-' + c.id) ? 'open' : ''}><summary><b>Salida por salida ›</b></summary>
      <div class="rt-detalle">${r.salidas.map(s => `<div><span>${s.queda >= 0 ? '✓' : '✗'} ${fmtFecha(s.fecha)} · vendió ${fmt(Math.round(s.ventas))}</span>
        <b class="${s.queda < 0 ? 'neg' : ''}">${plataRt(s.queda)}</b></div>`).join('')}</div>
      ${r.puntos.length > 1 ? `<p class="hint">Lo que aportó cada uno a los costos que comparten:</p>
        <div class="rt-detalle">${r.puntos.map(p => fila(esc(p.nombre), p.aporta)).join('')}</div>` : ''}
    </details>
  </div>`;
}

function editorCanalHTML(c) {
  return `<form class="card form" id="form-canal" autocomplete="off">
    <label>Nombre <input type="text" data-canal="nombre" value="${esc(c.nombre)}" required></label>
    <div class="row">
      <label>Lista de precios <select data-canal="lista">${db.listas.map(l =>
        `<option value="${esc(l.clave)}" ${l.clave === c.lista ? 'selected' : ''}>${esc(l.nombre)}</option>`).join('')}</select></label>
      <label>Comisión (%) <input type="number" inputmode="decimal" step="any" min="0" data-canal="comision" value="${c.comision || ''}" placeholder="0"></label>
    </div>
    <label>Recargo real sobre precio chacra (%)
      <input type="number" inputmode="decimal" step="any" data-canal="recargo" value="${conRecargoReal(c) ? c.recargo : ''}" placeholder="vacío = el de la lista"></label>
    <p class="hint">Los elaborados y los huevos suman menos que la verdura. Si se venden juntos, poné el promedio.</p>
    <p class="hint">Qué puntos van en la misma salida:</p>
    <div class="rt-chips">${puntosParaAsignar().map(p => {
      const si = c.puntos.some(x => clave(x) === clave(p.nombre));
      return `<button type="button" class="of-chip ${si ? 'activo' : ''}" aria-pressed="${si}" data-canal-punto="${esc(p.nombre)}">${esc(p.nombre)}</button>`;
    }).join('')}</div>
    <p class="hint">Costos. Lo que se comparte con otro canal va con la parte que le toca a este.</p>
    ${c.costos.map((k, i) => `<div class="rt-costo">
      <input type="text" data-costo="${i}" data-campo="nombre" value="${esc(k.nombre)}" placeholder="Qué" aria-label="Costo">
      <input type="number" inputmode="decimal" step="any" min="0" data-costo="${i}" data-campo="monto" value="${k.monto || ''}" placeholder="$" aria-label="Monto">
      <select data-costo="${i}" data-campo="mes" aria-label="Cada cuánto"><option value="">por salida</option><option value="1" ${k.mes ? 'selected' : ''}>por mes</option></select>
      <button type="button" class="icon-x" data-costo-quitar="${i}" title="Quitar" aria-label="Quitar">✕</button></div>`).join('')}
    <button type="button" class="btn btn-sec" id="btnMasCosto">+ Otro costo</button>
    <button type="submit" class="btn">Guardar</button>
    <button type="button" class="btn btn-ghost" id="btnCanalCancelar">Cancelar</button>
    ${db.oferta.some(x => x.id === c.id) ? '<button type="button" class="btn btn-ghost" id="btnCanalQuitar">Quitar este canal</button>' : ''}
  </form>`;
}

function canalesHTML(periodo) {
  const l = canales();
  if (canalEditando && !l.some(c => c.id === canalEditando.id)) l.push(canalEditando);
  const cubiertos = new Set(l.flatMap(c => c.puntos.map(clave)));
  const fuera = rentabilidad(periodo).puntos.filter(p => p.ventas && !cubiertos.has(p.k));
  return l.map(c => canalHTML(c, periodo)).join('') + `<div class="card">
    ${fuera.length ? `<p class="hint">Sin guía de costos: ${fuera.map(p => `${esc(p.nombre)} (${fmt(Math.round(p.ventas))})`).join(', ')}.</p>` : ''}
    <button type="button" class="btn btn-sec" id="btnCanalNuevo">+ Otro canal de venta</button></div>`;
}

const abrirCanal = c => { canalEditando = structuredClone(c); renderRentabilidad(true); };
$('#rentab-contenido').addEventListener('click', e => {
  const t = s => e.target.closest(s);
  let b;
  if ((b = t('[data-canal-editar]'))) return abrirCanal(canales().find(c => c.id === b.dataset.canalEditar));
  if (t('#btnCanalNuevo')) {
    return abrirCanal({ id: 'canal-' + uid(), nombre: '', lista: 'chacra', comision: 0, puntos: [], costos: [{ nombre: 'Flete', monto: 0, mes: false }] });
  }
  if (!canalEditando) return;
  if ((b = t('[data-canal-punto]'))) canalEditando.puntos = tocarChip(canalEditando.puntos, b.dataset.canalPunto) || [];
  else if (t('#btnMasCosto')) canalEditando.costos.push({ nombre: '', monto: 0, mes: false });
  else if ((b = t('[data-costo-quitar]'))) canalEditando.costos.splice(Number(b.dataset.costoQuitar), 1);
  else if (t('#btnCanalCancelar')) canalEditando = null;
  else if (t('#btnCanalQuitar')) {
    if (!confirm(`¿Quitar «${canalEditando.nombre}»? Las ventas no se tocan.`)) return;
    guardarCanal(canalEditando, true);
    canalEditando = null;
  } else return;
  renderRentabilidad(true);
});
$('#rentab-contenido').addEventListener('input', e => {
  const d = e.target.dataset;
  if (!canalEditando) return;
  if (d.canal) canalEditando[d.canal] = d.canal === 'comision' ? num(e.target.value)
    : d.canal === 'recargo' && e.target.value.trim() ? num(e.target.value) : e.target.value.trimStart();
  else if (d.costo) {
    canalEditando.costos[d.costo][d.campo] = d.campo === 'mes' ? !!e.target.value
      : d.campo === 'monto' ? num(e.target.value) : e.target.value;
  }
});
$('#rentab-contenido').addEventListener('submit', e => {
  e.preventDefault();
  if (!canalEditando) return;
  if (!canalEditando.puntos.length) { toast('Elegí al menos un punto de venta'); return; }
  // Un punto en dos canales se contaría dos veces.
  const otro = canales().find(c => c.id !== canalEditando.id && c.puntos.some(p => canalEditando.puntos.some(x => clave(x) === clave(p))));
  if (otro) { toast(`Uno de esos puntos ya está en «${otro.nombre}»`); return; }
  guardarCanal(canalEditando);
  canalEditando = null;
  renderRentabilidad(true);
  toast('Guardado ✓');
});
