/* ============================================================
   Egresos: alta, listado y baja.

   Los ingresos se cargan desde la pantalla de Ventas, que escribe el
   renglón de ingreso y —si hay productos— su detalle. Tener dos
   pantallas obligaba a cargar la misma venta dos veces.
   ============================================================ */

/* Conceptos que liquidan horas registradas: al elegirlos hay que decir a
   quién se le paga, porque de ahí sale el saldo pendiente de cada persona. */
const CONCEPTOS_SUELDO = ['sueldos'];

/* `honorarios` también pide el nombre, pero sin obligar: es plata para
   alguien de afuera —un tallerista, un gasista— que no tiene horas
   registradas ni cuenta. Sirve saber a quién se le pagó; no arma ninguna
   cuenta, porque Cuentas.gs solo mira los egresos de `sueldos`.
   No sumar `honorarios` a CONCEPTOS_SUELDO: ensuciaría las liquidaciones
   con pagos a gente que nunca registró una hora. */
const CONCEPTOS_CON_PERSONA = CONCEPTOS_SUELDO.concat(['honorarios']);

function esConceptoSueldo(c) {
  return CONCEPTOS_SUELDO.includes(clave(c));
}

function pidePersona(c) {
  return CONCEPTOS_CON_PERSONA.includes(clave(c));
}

/* Nombres seguros (07/10, objetivo 6). Un sueldo a "Lucas" cuando en las
   horas figura "Luqui" no da error: abre una cuenta aparte, con el pago de un
   lado y la deuda del otro. Por eso el nombre se ELIGE, nunca se escribe:
     · el equipo de Config de la planilla de horas (db.trabajadores), que es
       la lista oficial e incluye a quien todavía no cargó horas (adelantos);
     · más quien tenga horas y ya no esté en Config: se fue, pero se le
       puede deber.
   Escrito como figura en las horas si las tiene: así se agrupa su cuenta. */
function trabajadoresParaPagar() {
  const vistos = {};
  (db.horas || []).forEach(h => {
    if (h.trabajador && !vistos[clave(h.trabajador)]) vistos[clave(h.trabajador)] = h.trabajador;
  });
  (db.trabajadores || []).forEach(n => {
    if (n && !vistos[clave(n)]) vistos[clave(n)] = n;
  });
  return Object.values(vistos).sort((a, b) => a.localeCompare(b, 'es'));
}

function llenarTrabajadores() {
  const sel = $('#form-egreso select[name=trabajador]');
  const actual = sel.value;
  sel.innerHTML = '<option value="">— elegí a quién —</option>' +
    trabajadoresParaPagar().map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  sel.value = actual;
}

function initConceptos() {
  llenarSelect($('#form-egreso select[name=concepto]'), db.conceptos.egresos, true);
  llenarTrabajadores();
  mostrarPersona();
}

function mostrarPersona() {
  const f = $('#form-egreso');
  const sueldo = esConceptoSueldo(f.concepto.value);
  $('#label-persona').classList.toggle('hidden', !pidePersona(f.concepto.value));
  // Medio y "hasta qué día cubre": solo para sueldos (hoja "pagos").
  $('#datos-pago').classList.toggle('hidden', !sueldo);
  // Un sueldo no es de un punto de venta: el trabajo se cuenta por las horas.
  $('#egreso-puntos-caja').classList.toggle('hidden', sueldo);
  // Sueldos: lista de quienes tienen horas. Honorarios: texto libre, porque
  // es alguien de afuera y sugerirle "Tomi" sería empujar al error.
  f.trabajador.classList.toggle('hidden', !sueldo);
  f.persona.classList.toggle('hidden', sueldo);
}

// "+ agregar nuevo…" en los desplegables de concepto
['egreso'].forEach(tipo => {
  $(`#form-${tipo} select[name=concepto]`).addEventListener('change', e => {
    if (e.target.value !== '__nuevo__') return;
    const lista = db.conceptos[tipo + 's'];
    const nuevo = prompt('Nombre del nuevo concepto:');
    if (nuevo && nuevo.trim()) {
      const limpio = nuevo.trim();
      if (!lista.includes(limpio)) {
        lista.push(limpio);
        db.conceptosNuevos[tipo + 's'].push(limpio);
        save();
        sincronizar(true);
      }
      llenarSelect(e.target, lista, true);
      e.target.value = limpio;
    } else {
      e.target.value = lista[0] || '';
    }
    mostrarPersona();
  });
});

$('#form-egreso select[name=concepto]').addEventListener('change', mostrarPersona);

['egreso'].forEach(tipo => {
  $(`#form-${tipo}`).addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    const esSueldo = esConceptoSueldo(f.concepto.value);
    if (esSueldo && !f.trabajador.value) {
      toast('Elegí a quién se le paga');
      f.trabajador.focus();
      return;
    }
    db.movimientos.push({
      id: uid(),
      tipo,
      fecha: f.fecha.value,
      concepto: f.concepto.value,
      monto: num(f.monto.value),
      // De qué punto de venta es, si se dijo (js/rentabilidad.js)
      obs: esSueldo ? f.obs.value.trim() : obsConMarca(f.obs.value, pvTildado.get('nuevo') || null),
      persona: esSueldo ? f.trabajador.value
        : pidePersona(f.concepto.value) ? f.persona.value.trim() : '',
      medio: esSueldo ? f.medio.value : '',
      periodo: esSueldo ? f.periodo.value : '',
      mod: Date.now()
    });
    save();
    f.monto.value = '';
    f.obs.value = '';
    f.persona.value = '';
    f.trabajador.value = '';
    f.medio.value = '';
    f.periodo.value = '';
    pvTildado.delete('nuevo');
    pintarPuntosEgreso();
    renderLista(tipo);
    toast(tipo === 'ingreso' ? 'Ingreso registrado ✓' : 'Egreso registrado ✓');
    sincronizar(true);
  });
});

function renderLista(tipo) {
  const ul = $('#lista-' + tipo);
  const filtro = $('#filtro-' + tipo).value; // 'YYYY-MM' o ''
  let items = db.movimientos.filter(m => m.tipo === tipo);
  if (filtro) items = items.filter(m => String(m.fecha).startsWith(filtro));
  items.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) ||
    String(b.id).localeCompare(String(a.id)));
  if (!filtro) items = items.slice(0, 30);

  ul.innerHTML = '';
  if (!items.length) {
    ul.innerHTML = '<li class="empty">Sin movimientos registrados</li>';
    return;
  }
  items.forEach(m => {
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="mov-info">
        <div class="mov-concepto">${esc(m.concepto)}</div>
        <div class="mov-detalle">${fmtFecha(m.fecha)}${
          m.persona ? ' · ' + esc(m.persona) : ''}${
          m.medio ? ' · ' + esc(m.medio.toLowerCase()) : ''}${
          m.periodo ? ' · horas hasta ' + fmtFecha(m.periodo) : ''}${
          obsSinMarca(m.obs) ? ' · ' + esc(obsSinMarca(m.obs)) : ''}${
          puntosDeEgreso(m) ? ' · para ' + esc(nombresPV(puntosDeEgreso(m))) : ''}</div>
      </div>
      <span class="mov-monto ${tipo === 'ingreso' ? 'monto-in' : 'monto-out'}">${tipo === 'ingreso' ? '+' : '−'}${fmt(m.monto)}</span>
      <button class="mov-del" title="Eliminar">✕</button>`;
    li.querySelector('.mov-del').addEventListener('click', () => borrarMovimiento(m.id, tipo));
    ul.appendChild(li);
  });
}

function borrarMovimiento(id, tipo) {
  const m = db.movimientos.find(x => x.id === id);
  if (!m) return;
  if (!confirm(`¿Eliminar ${m.tipo} de ${fmt(m.monto)} (${m.concepto})?`)) return;
  db.movimientos = db.movimientos.filter(x => x.id !== id);
  sepultar(id);
  save();
  renderLista(tipo);
  toast('Movimiento eliminado');
  sincronizar(true);
}

$('#filtro-egreso').addEventListener('change', () => renderLista('egreso'));
