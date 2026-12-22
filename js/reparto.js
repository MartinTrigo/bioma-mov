/* ============================================================
   Repartir plata (22/12, pedido de Martín), en Pagos: se escribe la cifra
   que hay y dice cuánto le toca a cada uno.

   Reglas que decidió Martín:
     · El % es el de UNA temporada: sus horas, o el capital puesto en ella.
       Nunca el de todas las temporadas juntas.
     · A nadie le toca más de lo que se le debe. Lo que no entra en uno se
       reparte entre los demás, con los mismos porcentajes.
     · La deuda de una temporada cerrada va aparte de las horas de esta.
   La cuenta no registra nada sola: cada pago se confirma de a uno.
   ============================================================ */

// No se guarda: al volver a abrir la app no queda una cifra vieja a la vista.
const reparto = { que: '', base: 'horas', monto: '', medio: '', abierto: false, pagando: '' };
const repartoSin = new Set();

/* gente: [{peso, tope}] → pesos enteros para cada uno. Se llena por vueltas:
   el que llega a su tope sale y lo que sobra se vuelve a repartir. */
function repartirMonto(monto, gente) {
  const da = gente.map(() => 0);
  const tope = gente.map(p => Math.round(Math.max(0, p.tope)));
  let resto = Math.max(0, Math.floor(monto));
  let vivos = gente.map((_, i) => i).filter(i => gente[i].peso > 0 && tope[i] > 0);
  while (resto > 0 && vivos.length) {
    const pesos = vivos.reduce((s, i) => s + gente[i].peso, 0);
    const llenos = vivos.filter(i => resto * gente[i].peso / pesos >= tope[i] - da[i]);
    if (llenos.length) {
      llenos.forEach(i => { resto -= tope[i] - da[i]; da[i] = tope[i]; });
      vivos = vivos.filter(i => !llenos.includes(i));
      continue;
    }
    // Entra todo: pesos enteros, y los que sobran al redondear, al mayor resto.
    const justo = vivos.map(i => ({ i, v: resto * gente[i].peso / pesos }));
    justo.forEach(x => { da[x.i] += Math.floor(x.v); });
    let faltan = resto - justo.reduce((s, x) => s + Math.floor(x.v), 0);
    justo.sort((a, b) => (b.v % 1) - (a.v % 1)).forEach(x => { if (faltan > 0) { da[x.i]++; faltan--; } });
    resto = 0;
  }
  return { da, sobra: resto };
}

function genteDelReparto() {
  const t = reparto.que || temporadaActual();
  const horas = horasDeTemporada(t);
  const capital = Object.fromEntries(aportes(t).map(p => [p.k, p.total]));
  const debe = reparto.que
    ? deudaDeTemporada(t).map(p => ({ k: p.k, nombre: p.nombre, tope: p.falta }))
    : cuentasTrabajadores().filter(c => c.conocido).map(c => ({ k: c.k, nombre: c.nombre, tope: Math.max(0, c.saldo) }));
  const peso = p => (reparto.base === 'capital' ? capital[p.k] || 0
    : reparto.base === 'deuda' ? p.tope : (horas[p.k] || {}).horas || 0);
  return debe.filter(p => p.tope >= 1).map(p => Object.assign(p, {
    fuera: repartoSin.has(p.k), peso: peso(p), horas: (horas[p.k] || {}).horas || 0, capital: capital[p.k] || 0
  })).sort((a, b) => b.peso - a.peso || a.nombre.localeCompare(b.nombre, 'es'));
}

function renderReparto() {
  const caja = $('#card-reparto');
  if (!caja) return;
  const viejas = temporadasConDeuda();
  if (reparto.que && !viejas.includes(reparto.que)) reparto.que = '';
  const hayAlgo = genteDelReparto().length || viejas.length;
  caja.classList.toggle('hidden', !!cuentaAbierta || !hayAlgo);
  if (caja.contains(document.activeElement) && document.activeElement.id === 'rep-monto') { pintarReparto(); return; }
  const t = reparto.que || temporadaActual();
  const hayCapital = aportes(t).some(p => p.total);
  if (reparto.base === 'capital' && !hayCapital) reparto.base = 'horas';
  const op = (v, txt, actual) => `<option value="${esc(v)}" ${v === actual ? 'selected' : ''}>${esc(txt)}</option>`;
  caja.innerHTML = `<details ${reparto.abierto ? 'open' : ''}><summary><h2>Repartir un pago</h2></summary>
    <form id="form-reparto" class="form" autocomplete="off">
      <label>Cuánta plata hay para repartir ($)
        <input type="text" id="rep-monto" inputmode="numeric" placeholder="ej: 500.000" value="${esc(reparto.monto)}"></label>
      <div class="row">
        <label>Para pagar <select id="rep-que">${op('', `horas de esta temporada`, reparto.que)}
          ${viejas.map(v => op(v, `lo que quedó de ${v}`, reparto.que)).join('')}</select></label>
        <label>Según <select id="rep-base">${op('horas', `horas trabajadas en ${t}`, reparto.base)}
          ${hayCapital ? op('capital', `capital puesto en ${t}`, reparto.base) : ''}
          ${op('deuda', 'lo que se le debe a cada uno', reparto.base)}</select></label>
      </div>
      ${reparto.que ? `<label>Medio de pago <select id="rep-medio">
        ${['', 'Efectivo', 'Transferencia', 'Otro'].map(m => op(m, m || '—', reparto.medio)).join('')}</select></label>` : ''}
    </form><div id="rep-resultado"></div></details>`;
  caja.querySelector('details').addEventListener('toggle', e => { reparto.abierto = e.target.open; });
  $('#form-reparto').addEventListener('submit', e => { e.preventDefault(); $('#rep-monto').blur(); });
  $('#rep-monto').addEventListener('input', e => { reparto.monto = e.target.value; pintarReparto(); });
  [['#rep-que', 'que'], ['#rep-base', 'base'], ['#rep-medio', 'medio']].forEach(([sel, campo]) => {
    if ($(sel)) $(sel).addEventListener('change', e => {
      reparto[campo] = e.target.value;
      if (campo === 'que') repartoSin.clear();
      renderReparto();
      $(sel) && $(sel).focus({ preventScroll: true });
    });
  });
  pintarReparto();
}

function pintarReparto() {
  const caja = $('#rep-resultado');
  if (!caja) return;
  const gente = genteDelReparto();
  const cuentan = gente.filter(p => !p.fuera);
  const monto = leerPrecio(reparto.monto) || 0;
  const { da, sobra } = repartirMonto(monto, cuentan);
  cuentan.forEach((p, i) => { p.da = da[i]; });
  const pesos = cuentan.reduce((s, p) => s + p.peso, 0);
  const debe = cuentan.reduce((s, p) => s + p.tope, 0);
  const detalle = p => (reparto.base === 'capital' ? `puso ${plata0(p.capital)}` : reparto.base === 'deuda' ? '' : h1(p.horas));
  const sinPeso = cuentan.filter(p => !p.peso);
  caja.innerHTML = `
    <div class="horas-saldo"><span>Se les debe</span><strong>${plata0(debe)}</strong></div>
    ${sinContarHTML(gente, '')}
    <ul class="mov-list hm-gente">${gente.map(p => `<li class="${p.fuera ? 'fuera' : ''}">
      <label class="hm-tilde"><input type="checkbox" data-rep-cuenta="${esc(p.k)}" ${p.fuera ? '' : 'checked'} aria-label="Contar a ${esc(p.nombre)}">
        <div class="mov-info"><div class="mov-concepto">${esc(p.nombre)}${p.fuera || !pesos ? '' : ` <span class="rep-pct">${pct1(p.peso / pesos * 100)}</span>`}</div>
          <div class="tp-nota">${[detalle(p), `se le debe ${plata0(p.tope)}`].filter(Boolean).join(' · ')}</div></div>
        ${p.fuera || !monto ? '' : `<span class="hm-falta"><b>${plata0(p.da)}</b><small>${p.da >= Math.round(p.tope) ? 'queda al día' : `faltan ${plata0(p.tope - p.da)}`}</small></span>`}</label>
      ${p.da ? `<button type="button" class="rep-pagar" data-rep-pagar="${esc(p.k)}" data-rep-monto="${p.da}">Pagar</button>` : ''}</li>`).join('')}</ul>
    ${sobra ? `<p class="hint"><span class="alerta">Sobran ${plata0(sobra)}.</span> ${sinPeso.length
      ? `A ${esc(enLista(sinPeso.map(p => p.nombre)))} no le toca nada con esta forma de repartir.` : 'Alcanza para dejar a todos al día.'}</p>` : ''}
    <p class="hint">A nadie le toca más de lo que se le debe; lo que sobra va a los demás. Nada se registra hasta que confirmes cada pago.</p>`;
}

/* Lo ya entregado sale de la cifra, y esa persona de la lista: lo que queda
   es para los que faltan, y a cada uno le sigue tocando lo mismo. */
function repartoEntregado(k, monto) {
  const quedan = Math.max(0, (leerPrecio(reparto.monto) || 0) - monto);
  reparto.monto = quedan ? quedan.toLocaleString('es-AR') : '';
  reparto.pagando = '';
  repartoSin.add(k);
}

/* Lo de esta temporada se paga en la cuenta de la persona, con el monto
   puesto. Lo de una cerrada se registra acá, con su propio concepto. */
function pagarDelReparto(k, monto) {
  if (!reparto.que) {
    irACuenta(k);
    reparto.pagando = k;
    const f = $('#form-pago');
    if (f) { f.monto.value = monto; f.scrollIntoView({ block: 'center' }); }
    return;
  }
  const p = deudaDeTemporada(reparto.que).find(x => x.k === k);
  if (!p || !confirm(`¿Registrar que se le pagaron ${fmt(monto)} a ${p.nombre}, de lo que quedó de ${reparto.que}?`)) return;
  db.movimientos.push({ id: uid(), tipo: 'egreso', fecha: hoy(), concepto: CONCEPTO_HORAS_VIEJAS, monto,
    obs: `Horas de la temporada ${reparto.que}`, persona: p.nombre, medio: reparto.medio, periodo: '', mod: Date.now() });
  repartoEntregado(k, monto);
  save();
  renderLista('egreso');
  renderPagos();
  toast(`Pago a ${p.nombre} registrado ✓`);
  sincronizar(true);
}

$('#card-reparto').addEventListener('change', e => {
  const k = e.target.dataset.repCuenta;
  if (k === undefined) return;
  if (e.target.checked) repartoSin.delete(k); else repartoSin.add(k);
  pintarReparto();
  const b = $$('#rep-resultado [data-rep-cuenta]').find(x => x.dataset.repCuenta === k);
  if (b) b.focus({ preventScroll: true });
});
$('#card-reparto').addEventListener('click', e => {
  const b = e.target.closest('[data-rep-pagar]');
  if (b) { pagarDelReparto(b.dataset.repPagar, Number(b.dataset.repMonto)); return; }
  if (e.target.closest('[data-hm-todos]')) { repartoSin.clear(); pintarReparto(); }
  if (e.target.closest('[data-hm-ninguno]')) { genteDelReparto().forEach(p => repartoSin.add(p.k)); pintarReparto(); }
});
