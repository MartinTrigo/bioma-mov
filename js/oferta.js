/* ============================================================
   Oferta (19/12): repartir el stock de la semana entre el bolsón y los
   puntos de venta, viendo cuánto queda de cada cosa para que no sobre nada.
   Reemplaza la hoja DISTRIBUCION VENTAS de la planilla de comercialización.

   · El stock es lo de Tica listo para el jueves (pestaña Stock, traído de
     AMA Producción) más lo que cargamos de otros productores.
   · Cada punto de venta tiene, por producto, cuánto se le asigna. Un bolsón
     tiene además cuántos bolsones y su precio, y su cantidad es la de UN
     bolsón: al stock se le descuenta por la cantidad de bolsones.
   · Se guarda en db.oferta → hoja «oferta» de bioma-db. El renglón del punto
     sin producto guarda en cantidad los bolsones y en precio el del bolsón.
   ============================================================ */

const PUNTOS_OFERTA = ['Bolsones', 'Extras', 'Cocina Viva', 'Al Margen', 'Verdulerías', 'Otro'];
const OFERTA_PUNTO_KEY = 'bioma-oferta-punto';
const RESUMEN = '__resumen';

const esBolson = punto => /^bols/i.test(punto);
const kgTxt = n => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });

let ofertaPunto = (() => { try { return localStorage.getItem(OFERTA_PUNTO_KEY) || 'Bolsones'; } catch (e) { return 'Bolsones'; } })();
// Productos sumados a mano a un punto que todavía no tienen cantidad (no se guardan).
const ofertaAgregados = {};

function entrarOferta() {
  renderOferta();
  // Sin stock traído todavía, se pide (lo mismo que al entrar a Stock).
  if (!semanaPedida && typeof traerSemana === 'function') traerSemana(false);
}

// Lo llama la pestaña Stock cuando llega el stock o cambian los productores.
function alCambiarStock() {
  if ($('#tab-oferta') && $('#tab-oferta').classList.contains('active')) renderOferta();
}

/* ================= El stock de la semana ================= */

const claveStock = (nombre, unidad) => clave(nombre) + '|' + (clave(unidad) === 'kg' ? 'kg' : clave(unidad));

/* Un renglón por producto (y unidad): lo de Tica listo para el jueves más lo
   de otros productores. Los nombres se llevan al del catálogo, así «Lechuga
   mantecosa» de Tica y «Lechuga» de Rizoma suman juntas. */
function stockOferta(semana) {
  const pool = new Map();
  const sumar = (nombreCrudo, unidad, cantidad, fuente, extra = {}) => {
    if (!(cantidad > 0)) return;
    const p = productoParaCultivo(nombreCrudo);
    const nombre = p ? p.nombre : nombreCrudo;
    const k = claveStock(nombre, unidad);
    const e = pool.get(k) || { k, nombre, unidad: clave(unidad) === 'kg' ? 'kg' : unidad, producto: p,
      hay: 0, fuentes: {}, variedades: [], tipo: extra.tipo || '' };
    e.hay += cantidad;
    e.fuentes[fuente] = (e.fuentes[fuente] || 0) + cantidad;
    if (extra.variedad && !e.variedades.includes(extra.variedad)) e.variedades.push(extra.variedad);
    pool.set(k, e);
  };
  const r = semanaDatos && semanaDatos.r;
  if (r && r.tica && !r.ticaError) {
    ticaPorCultivo(r.tica, masDias(semana, 6)).filter(g => g.ahora).forEach(g => {
      if (g.kg > 0) sumar(g.cultivo, 'kg', g.kg, 'Tica', g);
      else Object.entries(g.unidades).forEach(([f, n]) => sumar(g.cultivo, f, n, 'Tica', g));
    });
  }
  productoresDe(semana).forEach(x => {
    if (clave(x.unidad) === 'kg') sumar(x.producto, 'kg', num(x.cantidad), x.productor);
    else if (num(x.peso) > 0) sumar(x.producto, 'kg', num(x.cantidad) * num(x.peso), x.productor);
    else sumar(x.producto, x.unidad || 'unidad', num(x.cantidad), x.productor);
  });
  return pool;
}

/* ================= La oferta guardada ================= */

function filasOferta(semana) { return db.oferta.filter(x => x.semana === semana); }
function cabeceraPunto(semana, punto) {
  return db.oferta.find(x => x.semana === semana && x.punto === punto && !x.producto);
}
function bolsonesDe(semana, punto) {
  if (!esBolson(punto)) return 1;
  const c = cabeceraPunto(semana, punto);
  return c ? num(c.cantidad) : 0;
}
function listaDePunto(semana, punto) {
  const c = cabeceraPunto(semana, punto);
  if (c && c.lista && db.listas.some(l => l.clave === c.lista)) return c.lista;
  const busca = re => (db.listas.find(l => re.test(l.clave + ' ' + l.nombre)) || {}).clave;
  const porDefecto = /verdul/i.test(punto) ? busca(/verdul/i)
    : /cocina|margen|otro/i.test(punto) ? busca(/comarca/i)
    : busca(/bari/i);
  return porDefecto || 'chacra';
}
function puntosDe(semana) {
  const usados = filasOferta(semana).map(x => x.punto);
  return [...new Set([...PUNTOS_OFERTA, ...usados])];
}

function guardarCabecera(semana, punto, cambios) {
  let c = cabeceraPunto(semana, punto);
  if (!c) {
    c = { id: uid(), semana, punto, producto: '', cantidad: '', unidad: '', precio: '', lista: '', obs: '', mod: 0 };
    db.oferta.push(c);
  }
  Object.assign(c, cambios, { mod: Date.now() });
  save();
  sincronizarPronto();
}

function filaDe(semana, punto, e) {
  return db.oferta.find(x => x.semana === semana && x.punto === punto && x.producto &&
    claveStock(x.producto, x.unidad) === e.k);
}

function guardarCantidad(semana, punto, e, valor) {
  const v = num(valor);
  const f = filaDe(semana, punto, e);
  if (!(v > 0)) {
    if (f) { sepultar(f.id); db.oferta.splice(db.oferta.indexOf(f), 1); }
  } else if (f) {
    f.cantidad = v; f.mod = Date.now();
  } else {
    db.oferta.push({ id: uid(), semana, punto, producto: e.nombre, cantidad: v, unidad: e.unidad,
      precio: '', lista: '', obs: '', mod: Date.now() });
  }
  save();
  sincronizarPronto();
}

/* Lo asignado de cada producto en total y por punto (un bolsón cuenta por
   la cantidad de bolsones). */
function asignado(semana) {
  const tot = new Map(), porPunto = {};
  filasOferta(semana).filter(x => x.producto).forEach(x => {
    const k = claveStock(x.producto, x.unidad);
    const c = num(x.cantidad) * bolsonesDe(semana, x.punto);
    tot.set(k, (tot.get(k) || 0) + c);
    const pp = porPunto[x.punto] || (porPunto[x.punto] = new Map());
    pp.set(k, (pp.get(k) || 0) + c);
  });
  return { tot, porPunto };
}

/* Todo lo que se puede repartir: el stock y lo que ya se asignó aunque no
   esté en el stock (algo comprado aparte, o un producto que se agotó). */
function renglonesOferta(semana) {
  const pool = stockOferta(semana);
  filasOferta(semana).filter(x => x.producto).forEach(x => {
    const k = claveStock(x.producto, x.unidad);
    if (!pool.has(k)) pool.set(k, { k, nombre: x.producto, unidad: x.unidad || 'kg',
      producto: productoParaCultivo(x.producto), hay: 0, fuentes: {}, variedades: [], tipo: '' });
  });
  Object.values(ofertaAgregados).flat().forEach(e => { if (!pool.has(e.k)) pool.set(e.k, e); });
  const orden = GRUPOS_SEMANA;
  return [...pool.values()].map(e => ({ ...e, grupo: grupoDeStock({ tipo: e.tipo, cultivo: e.nombre, producto: e.producto }) }))
    .sort((a, b) => orden.indexOf(a.grupo) - orden.indexOf(b.grupo) || b.hay - a.hay ||
      a.nombre.localeCompare(b.nombre, 'es'));
}

// Precio de una unidad de este renglón (un kg, un atado) en la lista.
function precioUnitario(e, lista) {
  if (!e.producto) return 0;
  if (e.unidad === 'kg') return precioPorKg(e.producto, lista).valor || 0;
  return clave(e.producto.unidad) === 'kg' ? 0 : precioDe(e.producto, lista);
}

const unidadTxt = (e, n) => e.unidad === 'kg' ? 'kg' : plural(e.unidad, n);
const cantTxt = (e, n) => e.unidad === 'kg' ? `${kgTxt(n)} kg` : `${kgTxt(n)} ${plural(e.unidad, n)}`;
// En el bolsón se dice como en la tienda: «Acelga 500 g», «Pak choi 3 unidades».
const enBolsonTxt = (e, n) => e.unidad === 'kg' ? pesoTexto(n) : `${kgTxt(n)} ${plural(e.unidad, n)}`;

/* ================= Dibujo ================= */

function renderOferta() {
  const cont = $('#oferta-contenido');
  if (!cont) return;
  const semana = semanaDeStock();
  const jueves = masDias(semana, 6);
  $('#oferta-semana').textContent = `viernes ${diaCorto(semana)} · entrega el jueves ${diaCorto(jueves)}`;

  const puntos = puntosDe(semana);
  if (ofertaPunto !== RESUMEN && !puntos.includes(ofertaPunto)) ofertaPunto = 'Bolsones';
  $('#oferta-puntos').innerHTML = [
    `<button type="button" class="of-chip ${ofertaPunto === RESUMEN ? 'activo' : ''}" data-punto="${RESUMEN}">Resumen</button>`,
    ...puntos.map(p => `<button type="button" class="of-chip ${ofertaPunto === p ? 'activo' : ''}" data-punto="${esc(p)}">${esc(p)}</button>`),
    '<button type="button" class="of-chip of-mas" id="btnNuevoPunto" title="Agregar un punto de venta">＋</button>'
  ].join('');
  $$('#oferta-puntos [data-punto]').forEach(b => b.addEventListener('click', () => {
    ofertaPunto = b.dataset.punto;
    try { localStorage.setItem(OFERTA_PUNTO_KEY, ofertaPunto); } catch (e) {}
    renderOferta();
  }));
  $('#btnNuevoPunto').addEventListener('click', () => {
    const nombre = (prompt('Nombre del punto de venta (si empieza con «Bolsón» se arma como bolsón):') || '').trim();
    if (!nombre) return;
    guardarCabecera(semana, nombre, {});
    ofertaPunto = nombre;
    renderOferta();
  });

  const renglones = renglonesOferta(semana);
  const sinStock = !(semanaDatos && semanaDatos.r) && !productoresDe(semana).length;
  const aviso = semanaCargando ? '<p class="hint">Trayendo el stock de la semana…</p>'
    : sinStock ? '<p class="hint alerta">Todavía no hay stock de esta semana: traelo en la pestaña Stock (↻ Actualizar) o cargá lo de otros productores.</p>'
    : '';
  cont.innerHTML = aviso + (ofertaPunto === RESUMEN ? resumenHTML(semana, renglones) : puntoHTML(semana, ofertaPunto, renglones));
  conectarOferta(semana, renglones);
}

function quedaClase(q) { return q < -1e-9 ? 'of-pasado' : q > 1e-9 ? 'of-sobra' : 'of-justo'; }
function quedaTexto(e, q) {
  if (Math.abs(q) < 1e-9) return 'no queda';
  return q < 0 ? `faltan ${cantTxt(e, -q)}` : `quedan ${cantTxt(e, q)}`;
}

function puntoHTML(semana, punto, renglones) {
  const bolson = esBolson(punto);
  const n = bolsonesDe(semana, punto);
  const cab = cabeceraPunto(semana, punto) || {};
  const lista = listaDePunto(semana, punto);
  const { tot } = asignado(semana);
  // La semana anterior en la que este punto tuvo algo, para copiarla.
  const anterior = [...new Set(db.oferta.filter(x => x.punto === punto && x.producto && x.semana < semana).map(x => x.semana))].sort().pop();
  const propios = filasOferta(semana).filter(x => x.punto === punto && x.producto);

  const filas = renglones.map(e => {
    const f = filaDe(semana, punto, e);
    const cant = f ? num(f.cantidad) : 0;
    const queda = e.hay - (tot.get(e.k) || 0);
    if (!e.hay && !cant && !(ofertaAgregados[punto] || []).some(a => a.k === e.k)) return '';
    const pu = precioUnitario(e, lista);
    return `<tr data-k="${esc(e.k)}" class="${cant ? 'of-con' : ''}">
      <td><b>${esc(e.nombre)}</b>${e.variedades.length ? ` <small class="en-linea">${esc(e.variedades.join(', '))}</small>` : ''}
        <small>hay ${e.hay ? cantTxt(e, e.hay) : 'nada en stock'}${Object.keys(e.fuentes).length > 1 || (Object.keys(e.fuentes)[0] && Object.keys(e.fuentes)[0] !== 'Tica')
          ? ' · ' + Object.entries(e.fuentes).map(([f, c]) => `${esc(f)} ${kgTxt(c)}`).join(', ') : ''}</small>
        <small class="of-queda ${quedaClase(queda)}">${quedaTexto(e, queda)}</small></td>
      <td class="of-celda">
        <input class="of-cant" inputmode="decimal" autocomplete="off" data-k="${esc(e.k)}"
          value="${cant ? String(cant).replace('.', ',') : ''}" placeholder="0" aria-label="${esc(e.nombre)}">
        <small class="of-uni">${bolson ? (e.unidad === 'kg' ? 'kg c/u' : unidadTxt(e, 2) + ' c/u') : unidadTxt(e, 2)}</small>
      </td>
      <td class="n"><button type="button" class="of-resto" data-resto="${esc(e.k)}" title="${bolson ? 'Repartir lo que queda entre los bolsones' : 'Darle todo lo que queda'}">${bolson ? '÷' : 'todo'}</button>
        <small class="of-plata">${pu && cant ? fmt(Math.round(pu * cant)) : ''}</small></td>
    </tr>`;
  }).join('');

  const productosFuera = db.productos.filter(p => p.activo !== false && categoriaDe(p) !== 'bolsón' &&
    !renglones.some(e => clave(e.nombre) === clave(p.nombre)));

  return `
    ${bolson ? `<div class="row of-bolson">
      <label>Cuántos bolsones <input id="of-n" inputmode="numeric" value="${n || ''}" placeholder="0"></label>
      <label>Precio del bolsón <input id="of-precio" inputmode="decimal" value="${num(cab.precio) || ''}" placeholder="$"></label>
    </div>` : ''}
    <div class="row">
      <label>Precios de la lista <select id="of-lista">${db.listas.map(l =>
        `<option value="${esc(l.clave)}" ${l.clave === lista ? 'selected' : ''}>${esc(l.nombre)}</option>`).join('')}</select></label>
    </div>
    <div id="of-resumen-punto" class="of-totales"></div>
    ${!propios.length && anterior ? `<button type="button" class="btn-mini" id="btnCopiarPunto">Usar lo de la semana del ${diaCorto(anterior)}</button>` : ''}
    <div class="proy-scroll"><table class="proy-tabla of-tabla">
      <thead><tr><th>Producto</th><th>${bolson ? 'En cada bolsón' : 'Para ' + esc(punto)}</th><th class="n"></th></tr></thead>
      <tbody>${filas || '<tr><td colspan="3" class="empty">No hay stock para repartir.</td></tr>'}</tbody>
    </table></div>
    <div class="row of-agregar">
      <label>Sumar un producto que no está en el stock
        <select id="of-agregar"><option value="">Elegí…</option>${productosFuera.map(p =>
          `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}</select></label>
    </div>
    <div class="stock-botones">
      <button type="button" class="btn-mini" id="btnCompartirPunto">Compartir ${bolson ? 'el bolsón' : 'la lista'}</button>
      ${PUNTOS_OFERTA.includes(punto) ? '' : '<button type="button" class="btn-mini" id="btnQuitarPunto">Quitar este punto</button>'}
    </div>`;
}

// Los totales del punto: kg, variedades, plata a precio de lista y, en un
// bolsón, contra su precio. Se rehace mientras se escribe.
function totalesPunto(semana, punto, renglones) {
  const lista = listaDePunto(semana, punto);
  const bolson = esBolson(punto);
  let kg = 0, plata = 0, variedades = 0, sinPrecio = 0;
  filasOferta(semana).filter(x => x.punto === punto && x.producto).forEach(x => {
    const e = renglones.find(r => r.k === claveStock(x.producto, x.unidad));
    if (!e) return;
    const c = num(x.cantidad);
    variedades++;
    if (e.unidad === 'kg') kg += c;
    const pu = precioUnitario(e, lista);
    if (pu) plata += pu * c; else sinPrecio++;
  });
  return { kg, plata: Math.round(plata), variedades, sinPrecio, lista, bolson };
}

function totalesHTML(semana, punto, renglones) {
  const t = totalesPunto(semana, punto, renglones);
  const nombreLista = listaPorClave(t.lista).nombre;
  if (!t.variedades) return '<p class="hint">Escribí cuánto va de cada producto: abajo de cada uno se ve cuánto queda.</p>';
  if (t.bolson) {
    const n = bolsonesDe(semana, punto);
    const precio = num((cabeceraPunto(semana, punto) || {}).precio);
    const dif = precio && t.plata ? Math.round(100 * (precio - t.plata) / t.plata) : null;
    return `<div class="kpis">
      <div class="kpi kpi-in"><span class="kpi-label">Cada bolsón a precio ${esc(nombreLista)}</span>
        <span class="kpi-val">${fmt(t.plata)}</span>
        ${dif != null ? `<span class="kpi-label">el bolsón a ${fmt(precio)}: ${dif > 0 ? '+' : ''}${dif} %</span>` : ''}</div>
      <div class="kpi kpi-bal"><span class="kpi-label">${t.variedades} variedades</span>
        <span class="kpi-val">${kgTxt(t.kg)} kg</span>
        <span class="kpi-label">${n ? `× ${n} bolsones = ${kgTxt(t.kg * n)} kg` : 'falta cuántos bolsones'}</span></div>
    </div>${t.sinPrecio ? `<p class="hint">${t.sinPrecio} producto(s) sin precio en esa lista: no suman.</p>` : ''}`;
  }
  return `<div class="kpis">
    <div class="kpi kpi-in"><span class="kpi-label">A precio ${esc(nombreLista)}</span><span class="kpi-val">${fmt(t.plata)}</span></div>
    <div class="kpi kpi-bal"><span class="kpi-label">${t.variedades} producto(s)</span><span class="kpi-val">${kgTxt(t.kg)} kg</span></div>
  </div>${t.sinPrecio ? `<p class="hint">${t.sinPrecio} producto(s) sin precio en esa lista: no suman.</p>` : ''}`;
}

// Lo que queda de cada producto y los totales, sin redibujar la tabla (así
// no se pierde el casillero en el que se está escribiendo).
function refrescarNumeros(semana, punto, renglones) {
  const { tot } = asignado(semana);
  const lista = listaDePunto(semana, punto);
  $$('#oferta-contenido tr[data-k]').forEach(tr => {
    const e = renglones.find(r => r.k === tr.dataset.k);
    if (!e) return;
    const q = e.hay - (tot.get(e.k) || 0);
    const s = tr.querySelector('.of-queda');
    s.className = 'of-queda ' + quedaClase(q);
    s.textContent = quedaTexto(e, q);
    const f = filaDe(semana, punto, e);
    const cant = f ? num(f.cantidad) : 0;
    tr.classList.toggle('of-con', !!cant);
    const pu = precioUnitario(e, lista);
    tr.querySelector('.of-plata').textContent = pu && cant ? fmt(Math.round(pu * cant)) : '';
  });
  const t = $('#of-resumen-punto');
  if (t) t.innerHTML = totalesHTML(semana, punto, renglones);
}

function conectarOferta(semana, renglones) {
  if (ofertaPunto === RESUMEN) {
    const bt = $('#btnOfertaTexto'), bc = $('#btnOfertaPlanilla');
    if (bt) bt.addEventListener('click', () => compartirTextoOferta(textoResumenOferta(semana, renglones)));
    if (bc) bc.addEventListener('click', () => descargarResumenOferta(semana, renglones));
    $$('#oferta-contenido [data-ir]').forEach(b => b.addEventListener('click', () => {
      ofertaPunto = b.dataset.ir; renderOferta();
    }));
    return;
  }
  const punto = ofertaPunto;
  const bolson = esBolson(punto);
  refrescarNumeros(semana, punto, renglones);

  $$('#oferta-contenido .of-cant').forEach(inp => {
    const e = renglones.find(r => r.k === inp.dataset.k);
    inp.addEventListener('input', () => { guardarCantidad(semana, punto, e, inp.value); refrescarNumeros(semana, punto, renglones); });
    inp.addEventListener('focus', () => inp.select());
  });
  $$('#oferta-contenido [data-resto]').forEach(b => b.addEventListener('click', () => {
    const e = renglones.find(r => r.k === b.dataset.resto);
    const f = filaDe(semana, punto, e);
    const actual = f ? num(f.cantidad) : 0;
    const n = bolson ? bolsonesDe(semana, punto) : 1;
    if (bolson && !n) { toast('Primero poné cuántos bolsones'); return; }
    const libre = e.hay - (asignado(semana).tot.get(e.k) || 0) + actual * n;   // lo que queda sin contar este punto
    if (!(libre > 0)) { toast('No queda nada de ' + e.nombre); return; }
    // En el bolsón se reparte entre todos, redondeado para abajo (a 50 g o a la unidad).
    const paso = e.unidad === 'kg' ? 0.05 : 1;
    const nuevo = bolson ? Math.floor(libre / n / paso + 1e-9) * paso : libre;
    if (!(nuevo > 0)) { toast(`No alcanza para ${n} bolsones`); return; }
    guardarCantidad(semana, punto, e, Math.round(nuevo * 1000) / 1000);
    renderOferta();
  }));
  const selLista = $('#of-lista');
  selLista.addEventListener('change', () => { guardarCabecera(semana, punto, { lista: selLista.value }); renderOferta(); });
  if (bolson) {
    $('#of-n').addEventListener('input', () => { guardarCabecera(semana, punto, { cantidad: num($('#of-n').value) || '' }); refrescarNumeros(semana, punto, renglones); });
    $('#of-precio').addEventListener('input', () => { guardarCabecera(semana, punto, { precio: num($('#of-precio').value) || '' }); refrescarNumeros(semana, punto, renglones); });
  }
  $('#of-agregar').addEventListener('change', () => {
    const p = db.productos.find(x => x.id === $('#of-agregar').value);
    if (!p) return;
    const unidad = clave(p.unidad) === 'kg' || kgPorUnidadDe(p) ? 'kg' : (p.unidad || 'unidad');
    (ofertaAgregados[punto] = ofertaAgregados[punto] || []).push({ k: claveStock(p.nombre, unidad), nombre: p.nombre,
      unidad, producto: p, hay: 0, fuentes: {}, variedades: [], tipo: '' });
    renderOferta();
    const inp = $(`#oferta-contenido .of-cant[data-k="${CSS.escape(claveStock(p.nombre, unidad))}"]`);
    if (inp) inp.focus();
  });
  const copiar = $('#btnCopiarPunto');
  if (copiar) copiar.addEventListener('click', () => {
    const anterior = [...new Set(db.oferta.filter(x => x.punto === punto && x.producto && x.semana < semana).map(x => x.semana))].sort().pop();
    db.oferta.filter(x => x.semana === anterior && x.punto === punto).forEach(x => {
      if (!x.producto && cabeceraPunto(semana, punto)) return;
      db.oferta.push({ ...x, id: uid(), semana, mod: Date.now() });
    });
    save(); sincronizarPronto(); renderOferta();
    toast('Copiado: ajustá lo que cambió esta semana');
  });
  $('#btnCompartirPunto').addEventListener('click', () => compartirTextoOferta(textoPunto(semana, punto, renglones)));
  const quitar = $('#btnQuitarPunto');
  if (quitar) quitar.addEventListener('click', () => {
    if (!confirm(`¿Quitar «${punto}» de la oferta de esta semana? Se borra lo que tenía asignado.`)) return;
    filasOferta(semana).filter(x => x.punto === punto).forEach(x => { sepultar(x.id); db.oferta.splice(db.oferta.indexOf(x), 1); });
    save(); sincronizarPronto();
    ofertaPunto = 'Bolsones'; renderOferta();
  });
}

/* Los renglones por grupo, en el orden de Stock (Verduras, Frutas, Almacén,
   Plantines, Otros) y por nombre dentro de cada uno (20/12: antes iba todo
   junto, ordenado por cuánto había). */
function porGrupoOferta(renglones) {
  return GRUPOS_SEMANA.map(g => [g, renglones.filter(e => e.grupo === g)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))]).filter(([, del]) => del.length);
}

/* ---- Resumen: todo el reparto en una tabla, como DISTRIBUCION VENTAS ---- */
function resumenHTML(semana, renglones) {
  const { tot, porPunto } = asignado(semana);
  const puntos = puntosDe(semana).filter(p => porPunto[p]);
  const conAlgo = renglones.filter(e => e.hay || tot.get(e.k));
  const sobran = conAlgo.filter(e => e.hay - (tot.get(e.k) || 0) > 1e-9);
  const pasados = conAlgo.filter(e => e.hay - (tot.get(e.k) || 0) < -1e-9);
  const plataDe = p => totalesPunto(semana, p, renglones);
  const totalPlata = puntos.reduce((a, p) => a + plataDe(p).plata * (esBolson(p) ? bolsonesDe(semana, p) : 1), 0);
  return `
    <div class="kpis">
      <div class="kpi kpi-in"><span class="kpi-label">Todo lo repartido, a precio de lista</span><span class="kpi-val">${fmt(totalPlata)}</span></div>
      <div class="kpi ${sobran.length ? 'kpi-debt' : 'kpi-bal'}"><span class="kpi-label">Productos con sobrante</span><span class="kpi-val">${sobran.length} de ${conAlgo.length}</span></div>
    </div>
    ${pasados.length ? `<p class="hint alerta">Se repartió más de lo que hay: ${pasados.map(e => esc(e.nombre)).join(', ')}.</p>` : ''}
    ${puntos.length ? `<div class="proy-scroll"><table class="proy-tabla of-resumen">
      <thead><tr><th>Producto</th><th class="n">Hay</th>${puntos.map(p =>
        `<th class="n"><button type="button" class="of-ir" data-ir="${esc(p)}">${esc(p)}${esBolson(p) && bolsonesDe(semana, p) ? ` ×${bolsonesDe(semana, p)}` : ''}</button></th>`).join('')}<th class="n">Queda</th></tr></thead>
      <tbody>${porGrupoOferta(conAlgo).map(([grupo, del]) =>
        `<tr class="of-grupo"><td colspan="${puntos.length + 3}"><b>${esc(grupo)}</b> <small class="en-linea">${del.length}</small></td></tr>` +
        del.map(e => {
        const q = e.hay - (tot.get(e.k) || 0);
        return `<tr><td><b>${esc(e.nombre)}</b> <small class="en-linea">${esc(unidadTxt(e, 2))}</small></td>
          <td class="n">${kgTxt(e.hay)}</td>
          ${puntos.map(p => { const c = porPunto[p].get(e.k) || 0; return `<td class="n">${c ? kgTxt(c) : ''}</td>`; }).join('')}
          <td class="n"><b class="${quedaClase(q)}">${Math.abs(q) < 1e-9 ? '0' : kgTxt(q)}</b></td></tr>`;
      }).join('')).join('')}</tbody>
      <tfoot><tr><td><b>$ a lista</b></td><td></td>${puntos.map(p => {
        const t = plataDe(p); const n = esBolson(p) ? bolsonesDe(semana, p) : 1;
        return `<td class="n"><b>${t.plata ? fmt(t.plata * n) : ''}</b></td>`; }).join('')}<td></td></tr></tfoot>
    </table></div>` : '<p class="empty">Todavía no se repartió nada esta semana. Elegí un punto de venta arriba.</p>'}
    <div class="stock-botones">
      <button type="button" class="btn-mini" id="btnOfertaTexto">Compartir texto</button>
      <button type="button" class="btn-mini" id="btnOfertaPlanilla">Bajar planilla</button>
    </div>
    <p class="hint proy-nota">Hay = lo de Tica listo para el jueves más lo de otros productores. Queda en
      verde si no sobra nada, en ocre si sobra y en rojo si se repartió de más. Cantidades en la unidad de cada producto.</p>`;
}

/* ---- Compartir ---- */
function textoPunto(semana, punto, renglones) {
  const bolson = esBolson(punto);
  const t = totalesPunto(semana, punto, renglones);
  const filas = filasOferta(semana).filter(x => x.punto === punto && x.producto).map(x => {
    const e = renglones.find(r => r.k === claveStock(x.producto, x.unidad)) ||
      { nombre: x.producto, unidad: x.unidad || 'kg' };
    return { e, c: num(x.cantidad) };
  }).sort((a, b) => a.e.nombre.localeCompare(b.e.nombre, 'es'));
  if (!filas.length) return '';
  if (bolson) {
    const precio = num((cabeceraPunto(semana, punto) || {}).precio);
    return [`*${punto} · semana del ${diaCorto(semana)}*${precio ? ` — ${fmt(precio)}` : ''}`,
      ...filas.map(({ e, c }) => `• ${e.nombre} ${enBolsonTxt(e, c)}`),
      `${t.variedades} variedades · ${kgTxt(t.kg)} kg`].join('\n');
  }
  return [`*${punto} · semana del ${diaCorto(semana)}*`,
    ...filas.map(({ e, c }) => `• ${e.nombre}: ${cantTxt(e, c)}`)].join('\n');
}

function textoResumenOferta(semana, renglones) {
  const partes = puntosDe(semana).map(p => textoPunto(semana, p, renglones)).filter(Boolean);
  const { tot } = asignado(semana);
  const sobra = porGrupoOferta(renglones.filter(e => e.hay - (tot.get(e.k) || 0) > 1e-9))
    .flatMap(([grupo, del]) => [`_${grupo}_`, ...del.map(e => `• ${e.nombre}: ${cantTxt(e, e.hay - (tot.get(e.k) || 0))}`)]);
  if (sobra.length) partes.push(['*Sobra*', ...sobra].join('\n'));
  return partes.join('\n\n');
}

function descargarResumenOferta(semana, renglones) {
  const { tot, porPunto } = asignado(semana);
  const puntos = puntosDe(semana).filter(p => porPunto[p]);
  const filas = [['Grupo', 'Producto', 'Unidad', 'Hay', ...puntos, 'Queda']];
  porGrupoOferta(renglones.filter(e => e.hay || tot.get(e.k))).forEach(([grupo, del]) => del.forEach(e =>
    filas.push([grupo, e.nombre, e.unidad, kgTxt(e.hay),
      ...puntos.map(p => kgTxt(porPunto[p].get(e.k) || 0)), kgTxt(e.hay - (tot.get(e.k) || 0))])));
  descargar(`oferta_${semana.replace(/-/g, '')}.csv`,
    '\ufeff' + filas.map(f => f.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
}

async function compartirTextoOferta(texto) {
  if (!texto) { toast('Todavía no hay nada para compartir'); return; }
  try {
    if (navigator.share) { await navigator.share({ text: texto }); return; }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(texto);
    toast('Copiado: pegalo donde quieras ✓');
  } catch (e) {
    descargar('oferta.txt', '\ufeff' + texto.replace(/\n/g, '\r\n'), 'text/plain;charset=utf-8');
  }
}
