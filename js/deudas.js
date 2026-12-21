/* ============================================================
   Deudas: lo que debemos y lo que nos deben.

   Saldar (20/12, pedido de Martín): antes había un botón «Pendiente» que al
   tocarlo pasaba la deuda a saldada y la hacía desaparecer de la vista de
   pendientes, sin decir nada, y el pago había que cargarlo aparte en
   Egresos. Ahora «Saldar…» abre debajo de la deuda lo que hace falta para
   registrar el pago: fecha, concepto y medio. Al confirmar, la deuda queda
   saldada y se guarda el egreso (o el ingreso, si era una deuda que nos
   debían), así no se carga dos veces.

   El movimiento lleva el id `deuda-<id de la deuda>-<cuándo>`: así se lo
   encuentra al reabrir la deuda, sin sumar una columna a ninguna hoja. El
   «cuándo» hace falta porque un id borrado queda sepultado para siempre:
   si se reabre y se vuelve a saldar, el pago nuevo necesita otro id.
   ============================================================ */

function idPagoDeuda(d, cuando) { return 'deuda-' + d.id + '-' + cuando.toString(36); }
function pagoDeDeuda(d) {
  const pre = 'deuda-' + d.id + '-';
  return db.movimientos.find(m => String(m.id).startsWith(pre));
}
function redibujarMovimientos() {
  if (typeof renderLista === 'function') renderLista('egreso');
  if (typeof renderUltimasVentas === 'function') renderUltimasVentas();
}
function esNosDeben(d) { return d.direccion === 'nos_deben'; }

$('#form-deuda').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  db.deudas.push({
    id: uid(),
    fecha: f.fecha.value,
    persona: f.persona.value.trim(),
    concepto: f.concepto.value.trim(),
    monto: num(f.monto.value),
    direccion: f.direccion.value,
    estado: 'pendiente',
    mod: Date.now()
  });
  save();
  f.monto.value = ''; f.persona.value = ''; f.concepto.value = '';
  renderDeudas();
  toast('Deuda registrada ✓');
  sincronizar(true);
});

// La deuda que tiene abierto el panel de saldar (una sola a la vez).
let deudaSaldando = null;

/* El concepto que se propone: el de la deuda si coincide con uno de la lista
   («semillas» en «semillas de nabo»); si no, ninguno, y hay que elegirlo. */
function conceptoPropuesto(d, lista) {
  const c = clave(d.concepto);
  return lista.find(x => clave(x) === c) ||
    lista.find(x => clave(x).length > 3 && c.includes(clave(x))) || '';
}

function panelSaldar(d) {
  const nosDeben = esNosDeben(d);
  const lista = nosDeben ? db.conceptos.ingresos : db.conceptos.egresos;
  const propuesto = conceptoPropuesto(d, lista);
  return `
    <form class="saldar" autocomplete="off">
      <p class="saldar-titulo">${nosDeben ? 'Cobrar' : 'Pagar'} ${fmt(d.monto)} ${nosDeben ? 'de' : 'a'} ${esc(d.persona)}</p>
      <div class="row">
        <label>Fecha
          <input type="date" name="fecha" value="${hoy()}" required>
        </label>
        <label>Medio
          <select name="medio">
            <option value="efectivo">Efectivo</option>
            <option value="transferencia">Transferencia</option>
            <option value="otro">Otro</option>
          </select>
        </label>
      </div>
      <label class="saldar-check">
        <input type="checkbox" name="registrar" checked>
        Registrar también el ${nosDeben ? 'ingreso' : 'egreso'}
      </label>
      <label class="saldar-concepto">${nosDeben ? 'Punto de venta / concepto del ingreso' : 'Concepto del egreso'}
        <select name="concepto">
          ${propuesto ? '' : '<option value="">— elegí el concepto —</option>'}
          ${lista.map(c => `<option value="${esc(c)}" ${c === propuesto ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select>
      </label>
      <div class="saldar-botones">
        <button type="submit" class="btn">Marcar saldada</button>
        <button type="button" class="btn btn-ghost" data-cancelar>Cancelar</button>
      </div>
    </form>`;
}

function saldarDeuda(d, f) {
  const registrar = f.registrar.checked;
  if (registrar && !f.concepto.value) {
    toast('Elegí el concepto');
    f.concepto.focus();
    return;
  }
  const ahora = Date.now();
  d.estado = 'saldada';
  d.mod = ahora;
  if (registrar) {
    const nosDeben = esNosDeben(d);
    const mov = {
      id: idPagoDeuda(d, ahora),
      tipo: nosDeben ? 'ingreso' : 'egreso',
      fecha: f.fecha.value || hoy(),
      concepto: f.concepto.value,
      monto: num(d.monto),
      obs: `Deuda ${nosDeben ? 'de' : 'con'} ${d.persona}${d.concepto ? ': ' + d.concepto : ''}`,
      mod: ahora
    };
    if (!nosDeben) {
      // El egreso de sueldos u honorarios necesita a quién se le pagó.
      mov.persona = pidePersona(mov.concepto) ? d.persona : '';
      mov.medio = f.medio.value;
      mov.periodo = '';
    }
    const previo = pagoDeDeuda(d);
    if (previo) Object.assign(previo, mov, { id: previo.id });
    else db.movimientos.push(mov);
  }
  deudaSaldando = null;
  save();
  renderDeudas();
  redibujarMovimientos();
  toast(registrar ? `Saldada ✓ · ${esNosDeben(d) ? 'ingreso' : 'egreso'} registrado` : 'Saldada ✓');
  sincronizar(true);
}

function reabrirDeuda(d) {
  const pago = pagoDeDeuda(d);
  const msg = pago
    ? `¿Volver a poner pendiente la deuda de ${d.persona}?\nSe borra también el ${pago.tipo} de ${fmt(pago.monto)} que se registró al saldarla.`
    : `¿Volver a poner pendiente la deuda de ${d.persona}?`;
  if (!confirm(msg)) return;
  d.estado = 'pendiente';
  d.mod = Date.now();
  if (pago) {
    db.movimientos = db.movimientos.filter(m => m.id !== pago.id);
    sepultar(pago.id);
  }
  save();
  renderDeudas();
  redibujarMovimientos();
  toast('La deuda volvió a pendiente');
  sincronizar(true);
}

function renderDeudas() {
  const ul = $('#lista-deuda');
  const filtro = $('#filtro-deuda').value;
  let items = [...db.deudas];
  if (filtro !== 'todas') items = items.filter(d => d.estado === filtro);
  items.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

  ul.innerHTML = '';
  if (!items.length) ul.innerHTML = '<li class="empty">Sin deudas en esta vista</li>';

  items.forEach(d => {
    const li = document.createElement('li');
    li.className = 'deuda-item';
    const dir = esNosDeben(d) ? 'nos debe' : 'le debemos';
    const saldada = d.estado === 'saldada';
    const pago = saldada ? pagoDeDeuda(d) : null;
    li.innerHTML = `
      <div class="deuda-fila">
        <div class="mov-info">
          <div class="mov-concepto">${esc(d.persona)} <small style="color:var(--gris);font-weight:400">(${dir})</small></div>
          <div class="mov-detalle">${fmtFecha(d.fecha)} · ${esc(d.concepto)}</div>
          ${saldada ? `<div class="mov-detalle deuda-saldada">Saldada${pago
            ? ` el ${fmtFecha(pago.fecha)} · ${pago.tipo} en «${esc(pago.concepto)}»` : ''}</div>` : ''}
        </div>
        <span class="mov-monto ${esNosDeben(d) ? 'monto-in' : 'monto-debt'}">${fmt(d.monto)}</span>
        ${saldada
          ? `<button class="mov-check pagada" data-reabrir title="Volver a ponerla pendiente">Saldada ✓</button>`
          : `<button class="btn-saldar" data-saldar>${esNosDeben(d) ? 'Cobrar…' : 'Saldar…'}</button>`}
        <button class="mov-del" title="Eliminar">✕</button>
      </div>
      ${deudaSaldando === d.id && !saldada ? panelSaldar(d) : ''}`;

    const bSaldar = li.querySelector('[data-saldar]');
    if (bSaldar) bSaldar.addEventListener('click', () => {
      deudaSaldando = deudaSaldando === d.id ? null : d.id;
      renderDeudas();
    });
    const bReabrir = li.querySelector('[data-reabrir]');
    if (bReabrir) bReabrir.addEventListener('click', () => reabrirDeuda(d));
    const form = li.querySelector('form.saldar');
    if (form) {
      form.addEventListener('submit', e => { e.preventDefault(); saldarDeuda(d, form); });
      form.querySelector('[data-cancelar]').addEventListener('click', () => {
        deudaSaldando = null;
        renderDeudas();
      });
      // Sin registrar el movimiento, el concepto no hace falta.
      form.registrar.addEventListener('change', () =>
        form.querySelector('.saldar-concepto').classList.toggle('hidden', !form.registrar.checked));
    }
    li.querySelector('.mov-del').addEventListener('click', () => {
      const pagoD = pagoDeDeuda(d);
      if (!confirm(`¿Eliminar deuda de ${d.persona} por ${fmt(d.monto)}?` +
        (pagoD ? `\n(El ${pagoD.tipo} que se registró al saldarla queda: borralo desde su pestaña si hace falta.)` : ''))) return;
      db.deudas = db.deudas.filter(x => x.id !== d.id);
      sepultar(d.id);
      save();
      renderDeudas();
      toast('Deuda eliminada');
      sincronizar(true);
    });
    ul.appendChild(li);
  });

  const pend = db.deudas.filter(d => d.estado === 'pendiente');
  const debemos = pend.filter(d => !esNosDeben(d)).reduce((s, d) => s + num(d.monto), 0);
  const nosDeben = pend.filter(d => esNosDeben(d)).reduce((s, d) => s + num(d.monto), 0);
  $('#deuda-totales').innerHTML = `
    <div><span class="dr-label">Debemos</span><span class="dr-val" style="color:var(--neg)">${fmt(debemos)}</span></div>
    <div><span class="dr-label">Nos deben</span><span class="dr-val" style="color:var(--pos)">${fmt(nosDeben)}</span></div>
    <div><span class="dr-label">Neto</span><span class="dr-val">${fmt(nosDeben - debemos)}</span></div>`;
}

$('#filtro-deuda').addEventListener('change', renderDeudas);
