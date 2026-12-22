/* ============================================================
   Temporadas (22/12, pedido de Martín): cómo le fue al establecimiento en
   cada una, qué quedó sin cobrar y quién aportó qué.

   Lo de las temporadas cerradas viene de la hoja «temporadas» de bioma-db
   (API 19), cargada a mano y de solo lectura acá: un renglón por dato, con
   temporada · tipo · persona · concepto · monto · nota. Los tipos:
     resultado  un renglón de la cuenta (lo que entró en +, lo que salió en −)
     horas      horas trabajadas de esa persona
     deuda      lo que quedó sin cobrar al cerrar
     plata      plata que puso · bienes  lo que puso en bienes
     devuelto   lo que puso y ya se le devolvió
   La temporada en curso sale de los movimientos y las horas, como siempre.

   Los porcentajes de TODAS las temporadas juntas son solo informativos
   (decisión de Martín): un pago se reparte con los de una sola temporada.
   ============================================================ */

const API_TEMPORADAS = 19;
/* El pago de una deuda de horas de una temporada cerrada. NO es `sueldos` a
   propósito: Cuentas.gs y Pagos lo descontarían de las horas de esta
   temporada, y cada uno aparecería cobrando lo que no cobró. */
const CONCEPTO_HORAS_VIEJAS = 'horas temporada anterior';

let temporadaVer = '';
const temporadaActual = () => temporadaDe(hoy().slice(0, 7));
const pct1 = n => `${(Number(n) || 0).toLocaleString('es-AR', { maximumFractionDigits: 1 })} %`;
const esPrestamo = c => clave(c).startsWith('prestamo');

const renglonesDe = (tipo, t) => (db.temporadas || [])
  .filter(r => r.tipo === tipo && (!t || r.temporada === t));

/* Lo que quedó debiéndose de una temporada cerrada, menos lo pagado después. */
function deudaDeTemporada(t) {
  const gente = {};
  renglonesDe('deuda', t).forEach(r => {
    const k = clave(r.persona);
    const p = gente[k] || (gente[k] = { k, nombre: r.persona, deuda: 0, pagado: 0 });
    p.deuda += num(r.monto);
  });
  db.movimientos.forEach(m => {
    if (m.tipo !== 'egreso' || clave(m.concepto) !== clave(CONCEPTO_HORAS_VIEJAS)) return;
    const p = gente[clave(m.persona)];
    if (p && String(m.obs || '').includes(t)) p.pagado += num(m.monto);
  });
  return Object.values(gente)
    .map(p => Object.assign(p, { falta: Math.max(0, p.deuda - p.pagado) }))
    .sort((a, b) => b.falta - a.falta || a.nombre.localeCompare(b.nombre, 'es'));
}
const temporadasConDeuda = () => [...new Set(renglonesDe('deuda').map(r => r.temporada))].sort().reverse()
  .filter(t => deudaDeTemporada(t).some(p => p.falta >= 1));

/* Horas de cada persona en una temporada. Si db.horas tiene esa temporada,
   manda; lo que diga la hoja no se suma encima. */
function horasDeTemporada(t) {
  const gente = {};
  const sumar = (nombre, h) => {
    const k = clave(nombre);
    if (!k || !num(h)) return;
    (gente[k] || (gente[k] = { k, nombre, horas: 0 })).horas += num(h);
  };
  const vivas = (db.horas || []).filter(h => temporadaDe(h.mes) === t);
  if (vivas.length) vivas.forEach(h => sumar(h.trabajador, h.horas));
  else renglonesDe('horas', t).forEach(r => sumar(r.persona, r.monto));
  return gente;
}

// Plata y bienes que puso cada uno. Sin temporada, los de todas.
function aportes(t) {
  const gente = {};
  ['plata', 'bienes', 'devuelto'].forEach(tipo => renglonesDe(tipo, t).forEach(r => {
    const k = clave(r.persona);
    const p = gente[k] || (gente[k] = { k, nombre: r.persona, plata: 0, bienes: 0, devuelto: 0, total: 0 });
    p[tipo] += num(r.monto);
    if (tipo !== 'devuelto') p.total += num(r.monto);
  }));
  return Object.values(gente).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
}

/* ================= Pantalla ================= */

const filaCuenta = (nombre, monto, nota) => `<li><div class="mov-info"><div class="mov-concepto">${esc(nombre)}</div>
  ${nota ? `<div class="tp-nota">${esc(nota)}</div>` : ''}</div>
  <span class="mov-monto ${monto < 0 ? 'monto-out' : 'monto-in'}">${monto < 0 ? '−' : ''}${plata0(Math.abs(monto))}</span></li>`;

function comoFueHTML(t) {
  if (t === temporadaActual()) {
    const suyos = db.movimientos.filter(m => temporadaDe(String(m.fecha).slice(0, 7)) === t);
    const suma = f => suyos.filter(f).reduce((s, m) => s + num(m.monto), 0);
    const prest = suma(m => m.tipo === 'ingreso' && esPrestamo(m.concepto));
    const otros = suma(m => m.tipo === 'ingreso' && !esPrestamo(m.concepto));
    const egr = suma(m => m.tipo === 'egreso');
    const debe = cuentasTrabajadores().filter(c => c.conocido).reduce((s, c) => s + Math.max(0, c.saldo), 0);
    return `<ul class="mov-list">
      ${filaCuenta('Ventas y otros ingresos', otros)}
      ${prest ? filaCuenta('Préstamos que entraron', prest, 'Hay que devolverlos: no son ganancia') : ''}
      ${filaCuenta('Egresos', -egr, 'Incluye las horas ya pagadas')}</ul>
      <div class="horas-saldo"><span>En la caja, hasta ahora</span>
        <strong class="${prest + otros - egr < 0 ? 'neg' : ''}">${plata0(prest + otros - egr)}</strong></div>
      <div class="horas-saldo"><span>Horas trabajadas sin pagar</span><strong class="${debe ? 'neg' : ''}">${plata0(debe)}</strong></div>`;
  }
  const filas = renglonesDe('resultado', t);
  if (!filas.length) return '<p class="empty">No hay un cierre cargado de esta temporada.</p>';
  const total = filas.reduce((s, r) => s + num(r.monto), 0);
  return `<ul class="mov-list">${filas.map(r => filaCuenta(r.concepto, num(r.monto), r.nota)).join('')}</ul>
    <div class="horas-saldo"><span>${Math.abs(total) < 1 ? 'La cuenta cierra' : total < 0 ? 'Diferencia sin explicar' : 'Quedó en la caja'}</span>
      <strong>${total < 0 ? '−' : ''}${plata0(Math.abs(total))}</strong></div>`;
}

function deudaTemporadaHTML(t) {
  const gente = deudaDeTemporada(t);
  if (!gente.length) return '';
  const falta = gente.reduce((s, p) => s + p.falta, 0);
  const pagado = gente.reduce((s, p) => s + p.pagado, 0);
  return `<div class="card"><h3>Quedó sin cobrar de ${esc(t)}</h3>
    <p class="hm-numero"><strong>${plata0(falta)}</strong></p>
    <p class="hm-nota">Horas de esa temporada que todavía se deben${pagado ? `; ya se pagaron ${plata0(pagado)}` : ''}. Va aparte de las horas de esta temporada.</p>
    <ul class="mov-list">${gente.map(p => `<li><div class="mov-info"><div class="mov-concepto">${esc(p.nombre)}</div>
      ${p.pagado ? `<div class="mov-detalle">eran ${plata0(p.deuda)} · cobró ${plata0(p.pagado)}</div>` : ''}</div>
      <span class="mov-monto ${p.falta ? 'monto-debt' : 'monto-in'}">${p.falta ? plata0(p.falta) : '✓ saldada'}</span></li>`).join('')}</ul>
    ${falta ? `<button type="button" class="btn btn-sec" data-tp-repartir="${esc(t)}">Repartir un pago</button>` : ''}</div>`;
}

function tablaHorasHTML(ts) {
  const col = ts.map(horasDeTemporada);
  const gente = {};
  col.forEach((g, i) => Object.values(g).forEach(p => {
    const x = gente[p.k] || (gente[p.k] = { nombre: p.nombre, de: ts.map(() => 0), total: 0 });
    x.de[i] += p.horas; x.total += p.horas;
  }));
  const filas = Object.values(gente).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
  const total = filas.reduce((s, p) => s + p.total, 0);
  if (!total) return '<p class="empty">No hay horas cargadas.</p>';
  const n = h => (h ? h.toLocaleString('es-AR', { maximumFractionDigits: 1 }) : '–');
  return `<div class="hm-tabla-caja"><table class="hm-tabla"><thead><tr><th scope="col">Persona</th>
    ${ts.map(t => `<th scope="col">${esc(t)}</th>`).join('')}<th scope="col">Total</th><th scope="col">%</th></tr></thead>
    <tbody>${filas.map(p => `<tr><th scope="row">${esc(p.nombre)}</th>${p.de.map(h => `<td>${n(h)}</td>`).join('')}
      <td class="tot">${n(p.total)}</td><td>${pct1(p.total / total * 100)}</td></tr>`).join('')}</tbody>
    <tfoot><tr class="suma"><th scope="row">Total</th>${ts.map((_, i) => `<td>${n(filas.reduce((s, p) => s + p.de[i], 0))}</td>`).join('')}
      <td>${n(total)}</td><td></td></tr></tfoot></table></div>`;
}

function tablaAportesHTML() {
  const todos = aportes();
  const filas = todos.filter(p => p.total);
  const suma = c => filas.reduce((s, p) => s + p[c], 0);
  const total = suma('total');
  const devueltos = todos.filter(p => p.devuelto);
  const n = v => (v ? plata0(v) : '–');
  return `${total ? `<div class="hm-tabla-caja"><table class="hm-tabla"><thead><tr><th scope="col">Persona</th>
      <th scope="col">%</th><th scope="col">Total</th><th scope="col">Plata</th><th scope="col">Bienes</th></tr></thead>
    <tbody>${filas.map(p => `<tr><th scope="row">${esc(p.nombre)}</th><td>${pct1(p.total / total * 100)}</td>
      <td class="tot">${n(p.total)}</td><td>${n(p.plata)}</td><td>${n(p.bienes)}</td></tr>`).join('')}</tbody>
    <tfoot><tr class="suma"><th scope="row">Total</th><td></td><td>${n(total)}</td><td>${n(suma('plata'))}</td><td>${n(suma('bienes'))}</td></tr></tfoot>
    </table></div>` : ''}
    ${devueltos.map(p => `<p class="hint">Además, ${esc(p.nombre)} puso ${plata0(p.devuelto)} y ya se le devolvió.</p>`).join('')}
    <p class="hint">Los bienes son un aporte al proyecto común, no una deuda.</p>`;
}

function prestamosHTML() {
  const suyos = db.deudas.filter(d => d.estado !== 'saldada' && !esNosDeben(d) && esPrestamo(d.concepto))
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  if (!suyos.length) return '';
  return `<div class="card"><h3>Préstamos por devolver</h3>
    <p class="hm-numero"><strong>${plata0(suyos.reduce((s, d) => s + num(d.monto), 0))}</strong></p>
    <ul class="mov-list">${suyos.map(d => `<li><div class="mov-info"><div class="mov-concepto">${esc(d.persona)}</div>
      <div class="tp-nota">${fmtFecha(d.fecha)} · ${esc(d.concepto)}</div></div>
      <span class="mov-monto monto-debt">${plata0(d.monto)}</span></li>`).join('')}</ul>
    <p class="hint">Se marcan como devueltos en Deudas.</p></div>`;
}

function renderTemporadas() {
  const caja = $('#temporadas-contenido');
  if (!caja) return;
  if (caja.contains(document.activeElement) && document.activeElement.matches('select')) document.activeElement.blur();
  const actual = temporadaActual();
  const ts = [...new Set((db.temporadas || []).map(r => r.temporada).concat(actual))].sort();
  if (!ts.includes(temporadaVer)) {
    // Abre en la última cerrada: es lo que esta solapa agrega.
    temporadaVer = ts.filter(t => t < actual && renglonesDe('resultado', t).length).pop() || actual;
  }
  const hay = (db.temporadas || []).length;
  caja.innerHTML = `
    <div class="card">
      <div class="resumen-selector"><h2>${temporadaVer === actual ? 'Cómo va' : 'Cómo fue'} la temporada</h2>
        <select id="tp-temporada" aria-label="Temporada">${ts.slice().reverse().map(t =>
          `<option ${t === temporadaVer ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
      ${comoFueHTML(temporadaVer)}
      ${hay ? '' : `<p class="hint">${(db.apiServidor || 0) >= API_TEMPORADAS
        ? 'Las temporadas cerradas se cargan en la hoja «temporadas» de la planilla.'
        : 'Para ver las temporadas cerradas falta actualizar el script de la planilla (Nueva versión).'}</p>`}
    </div>
    ${deudaTemporadaHTML(temporadaVer)}
    <div class="card"><h3>Horas de cada uno, todas las temporadas</h3>
      <p class="hint">Informativo, para el largo plazo. Los pagos se reparten con las horas de una sola temporada.</p>
      ${tablaHorasHTML(ts)}</div>
    ${aportes().length ? `<div class="card"><h3>Quién puso qué</h3>${tablaAportesHTML()}</div>` : ''}
    ${prestamosHTML()}`;
  $('#tp-temporada').addEventListener('change', e => { temporadaVer = e.target.value; renderTemporadas(); });
  const b = $('#temporadas-contenido [data-tp-repartir]');
  if (b) b.addEventListener('click', () => {
    Object.assign(reparto, { que: b.dataset.tpRepartir, abierto: true });
    repartoSin.clear();
    cuentaAbierta = '';
    $('.tabbar button[data-tab="pagos"]').click();
    $('#card-reparto').scrollIntoView({ block: 'start' });
  });
}
