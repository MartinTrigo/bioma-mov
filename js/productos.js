/* ============================================================
   Catálogo de productos y precios.

   Se carga UN solo precio por producto: el de chacra. Los otros tres
   salen de un porcentaje sobre ese (desde el 18/12, los de hortalizas de
   la hoja PRECIOS: Comarca +35%, Bariloche +60%, Verdulerías −30%),
   configurable en la hoja "listas".

   Si un producto necesita un precio distinto en una lista (por estado
   de la mercadería o por estrategia), se puede fijar a mano: ese valor
   queda escrito y deja de seguir el porcentaje hasta que se borre.
   ============================================================ */

const UNIDADES = ['kg', 'atado', 'unidad', 'bandeja', 'bolsa', 'planta', 'docena',
  'pack', 'frasco', 'botella', 'maple'];

/* Rubros del catálogo. Con ~120 productos, un desplegable sin filtrar es
   inusable: la categoría es lo que hace navegable el catálogo y lo que
   después permite mirar las ventas por rubro.
   "bolsón" es un producto compuesto: se vende como unidad y además se
   abre en lo que lleva adentro (Fase 4). */
const CATEGORIAS = ['hortaliza', 'fruta', 'congelado', 'elaborado',
  'bioinsumo', 'animal', 'bolsón', 'otro'];

function listaPorClave(clave) {
  return db.listas.find(l => l.clave === clave) || { clave, nombre: clave, ajuste: 0 };
}

// ¿El producto tiene un precio escrito a mano para esta lista?
function precioFijado(p, clave) {
  if (clave === 'chacra') return true;
  const v = p[clave];
  return v !== '' && v != null && num(v) > 0;
}

function precioDe(p, clave) {
  const base = num(p.chacra);
  if (clave === 'chacra') return base;
  if (precioFijado(p, clave)) return num(p[clave]);
  return Math.round(base * (1 + num(listaPorClave(clave).ajuste) / 100));
}

function categoriaDe(p) {
  return String(p.categoria || 'hortaliza').trim().toLowerCase();
}

function productosOrdenados() {
  const q = clave($('#buscar-producto').value || '');
  const cat = $('#filtro-categoria') ? $('#filtro-categoria').value : '';
  return db.productos
    .filter(p => !cat || categoriaDe(p) === cat)
    .filter(p => !q || clave(p.nombre).includes(q) || clave(p.proveedor || '').includes(q))
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
}

// Rellena el filtro con las categorías que realmente tienen productos
function initFiltroCategorias() {
  const sel = $('#filtro-categoria');
  if (!sel) return;
  const actual = sel.value;
  const cuenta = {};
  db.productos.forEach(p => {
    const c = categoriaDe(p);
    cuenta[c] = (cuenta[c] || 0) + 1;
  });
  sel.innerHTML = '<option value="">Todas las categorías</option>';
  CATEGORIAS.filter(c => cuenta[c]).forEach(c => {
    const o = document.createElement('option');
    o.value = c;
    o.textContent = c.charAt(0).toUpperCase() + c.slice(1) + ' (' + cuenta[c] + ')';
    sel.appendChild(o);
  });
  if (actual && [...sel.options].some(o => o.value === actual)) sel.value = actual;
}

/* ================= La tabla: precio por kg, presentación y precio =================
   Una lista de precios a la vez (Chacra, Comarca, Bariloche, Verdulerías).
   Por producto: el precio por kg en esa lista, la presentación al público
   —cuántos kg lleva la unidad que se ofrece, y se cambia en la tabla misma
   porque va cambiando en la temporada: repollos más grandes, una oferta— y
   el precio de esa unidad, que sale solo de multiplicar los dos.

   "publico" va aparte de "presentacion" a propósito: la presentación
   identifica al producto ("Miel 500 g" y "Miel 1 kg" son dos) y de ella las
   ventas sacan los kilos. Cambiarla por una oferta rompería las dos cosas. */

// Desde esta versión el script de la planilla guarda "publico". Contra uno
// anterior no se deja editar: la próxima sincronización lo borraría.
const API_PUBLICO = 10;
// La marca o proveedor (20/12): igual, solo contra un script que la guarde.
const API_PROVEEDOR = 15;
function proveedorEditable() { return (db.apiServidor || 0) >= API_PROVEEDOR; }
// «Cocina Viva» debajo del nombre, en chico. Vacío si no tiene.
function marcaHTML(p) {
  return p.proveedor ? `<small class="prod-marca">${esc(p.proveedor)}</small>` : '';
}
const LISTA_PRODUCTOS_KEY = 'bioma-lista-productos';

function listaElegida() {
  const sel = $('#lista-productos');
  return (sel && sel.value) || 'chacra';
}

/* Lo que se puede pesar aunque se venda por unidad: un atado, una lechuga,
   una bandeja. Un frasco, una botella o un bolsón no: ahí el precio es por
   unidad y no hay kg que valgan. */
const UNIDADES_SIN_PESO = ['frasco', 'botella', 'maple', 'docena'];
const CATEGORIAS_SIN_PESO = ['bolsón', 'elaborado', 'bioinsumo', 'animal'];
function sePuedePesar(p) {
  return clave(p.unidad) === 'kg'
    || (!UNIDADES_SIN_PESO.includes(clave(p.unidad)) && !CATEGORIAS_SIN_PESO.includes(categoriaDe(p)));
}

/* Cuántos kg pesa una unidad de lo que se vende. Primero lo que diga la
   presentación del producto ("atado 100g"); si no dice, lo que se anotó en la
   columna Presentación de la tabla. Así un atado de rúcula sin peso en su
   nombre igual tiene precio por kg —y suma en la Proyección— con solo poner
   cuánto pesa (28/09: la rúcula no sumaba y no había dónde cargarlo). */
function kgPorUnidadDe(p) {
  const peso = pesoUnitarioKg(p);
  if (peso) return peso;
  if (sePuedePesar(p) && num(p.publico) > 0) return num(p.publico);
  return null;
}

// Precio por kg en la lista. Null si el producto no tiene equivalencia en kg
// (un frasco de 10 ml, un maple, o un atado del que no se sabe el peso).
function precioKgDe(p, lista) {
  const peso = kgPorUnidadDe(p);
  if (!peso) return null;
  return precioDe(p, lista) / peso;
}

// Cuántos kg lleva la unidad al público: lo elegido; si no, el peso de su
// presentación (el atado de 100 g); si no, 1 kg.
function kgPublicoDe(p) {
  return num(p.publico) > 0 ? num(p.publico) : (kgPorUnidadDe(p) || 1);
}

// Lo que se le cobra al público por una unidad, en la lista elegida.
function precioPublicoDe(p, lista) {
  const kg = precioKgDe(p, lista);
  if (kg === null) return precioDe(p, lista);
  return Math.round(kg * kgPublicoDe(p));
}

// "0,5 kg", "1 kg", "150 g": como se lee en una lista de precios.
function textoKg(kg) {
  if (kg < 1) return Math.round(kg * 1000) + ' g';
  return String(Math.round(kg * 100) / 100).replace('.', ',') + ' kg';
}

/* La vista «Planilla» (18/12): todas las listas lado a lado, agrupadas por
   categoría, como la hoja PRECIOS de la planilla de comercialización. Es la
   que se abre por defecto: desde acá Luna y Jota actualizan los precios en
   vez de hacerlo en esa hoja. Las vistas de una sola lista siguen para
   compartir y descargar la lista de un punto de venta. */
const PLANILLA = '_planilla';
function enPlanilla() { return listaElegida() === PLANILLA; }

function initListaProductos() {
  const sel = $('#lista-productos');
  if (!sel) return;
  const antes = sel.value || (() => {
    try { return localStorage.getItem(LISTA_PRODUCTOS_KEY) || ''; } catch (e) { return ''; }
  })() || PLANILLA;
  sel.innerHTML = `<option value="${PLANILLA}">Planilla: todas las listas</option>` +
    db.listas.map(l => `<option value="${esc(l.clave)}">Lista ${esc(l.nombre)}</option>`).join('');
  if (antes === PLANILLA || db.listas.some(l => l.clave === antes)) sel.value = antes;
}

/* Un precio tipeado. num() lee "6.000" como 6 (punto decimal); en un precio
   argentino el punto es de miles: "6.000" y "12.500" son pesos enteros. */
function leerPrecio(txt) {
  const s = String(txt || '').trim().replace(/[$\s]/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return num(s.replace(/\./g, ''));
  return num(s);
}

// Un precio como se escribe en un casillero: sin $ ni puntos de miles, coma decimal.
function textoPrecio(n) {
  return n ? String(Math.round(num(n) * 100) / 100).replace('.', ',') : '';
}

/* En la computadora la tabla va en dos columnas (20/12, pedido de Martín):
   verduras y frutas a la izquierda, el resto —congelados, elaborados…— a la
   derecha. En el celular las dos quedan una debajo de la otra, en el mismo
   orden de siempre. */
const CATEGORIAS_IZQUIERDA = ['hortaliza', 'fruta'];
function partirCategorias(cats) {
  const izq = cats.filter(c => CATEGORIAS_IZQUIERDA.includes(c));
  const der = cats.filter(c => !CATEGORIAS_IZQUIERDA.includes(c));
  return [izq, der].filter(l => l.length);
}

function renderPlanilla(cont, items, editable) {
  const derivadas = db.listas.filter(l => l.clave !== 'chacra');
  const porCat = {};
  items.forEach(p => { (porCat[categoriaDe(p)] = porCat[categoriaDe(p)] || []).push(p); });
  const cats = [...CATEGORIAS.filter(c => porCat[c]),
    ...Object.keys(porCat).filter(c => !CATEGORIAS.includes(c))];

  const celdaPrecio = (p, clave) => {
    const esChacra = clave === 'chacra';
    const fijado = !esChacra && precioFijado(p, clave);
    const auto = esChacra ? '' : precioDe(p, clave);
    const valor = esChacra ? textoPrecio(p.chacra) : (fijado ? textoPrecio(p[clave]) : '');
    // La segunda línea es el precio de la unidad al público, el «(F)» de PRECIOS.
    const pk = precioKgDe(p, clave);
    const f = num(p.chacra) > 0 && pk !== null && kgPublicoDe(p) !== 1
      ? `<small class="pl-f" data-f="${esc(p.id)}|${clave}">${fmt(precioPublicoDe(p, clave))}</small>` : '';
    return `<td class="pl-precio${fijado ? ' fijado' : ''}">
      <input type="text" inputmode="decimal" class="pl-inp" data-id="${esc(p.id)}" data-clave="${clave}"
        value="${valor}" placeholder="${esChacra ? '—' : (num(p.chacra) > 0 ? textoPrecio(auto) : '—')}"
        title="${esChacra ? 'Precio de chacra por ' + esc(p.unidad || 'unidad')
          : (fijado ? 'Fijado a mano. Borralo para volver al porcentaje' : 'Automático (porcentaje de la lista). Escribí un precio para fijarlo')}">${f}</td>`;
  };

  const filasDe = lista => lista.map(c => {
    const cab = `<tr class="pl-cat"><th colspan="${4 + db.listas.length}"><span class="pl-cat-t">${esc(c.toUpperCase())}
      <small>${porCat[c].length}</small></span></th></tr>`;
    return cab + porCat[c].map(p => {
      const pesable = sePuedePesar(p);
      const sinPeso = pesable && kgPorUnidadDe(p) === null;
      const f = !pesable ? '<span class="prod-por">—</span>'
        : `<input type="text" inputmode="decimal" class="prod-kg${sinPeso ? ' falta' : ''}" data-publico="${esc(p.id)}"
             value="${num(p.publico) > 0 ? String(num(p.publico)).replace('.', ',') : ''}"
             placeholder="${sinPeso ? '¿kg?' : String(kgPublicoDe(p)).replace('.', ',')}"
             title="Cuántos kg lleva la unidad al público"${editable ? '' : ' disabled'}>`;
      return `<tr class="${p.activo === false ? 'inactivo' : ''}">
        <td class="pl-act"><input type="checkbox" data-activo="${esc(p.id)}" ${p.activo !== false ? 'checked' : ''}
          title="Activo: se ofrece esta semana"></td>
        <td class="prod-nom" data-editar="${esc(p.id)}" title="Editar el producto"><b>${esc(p.nombre)}</b>${marcaHTML(p)}</td>
        <td class="pl-u">${esc(p.presentacion || p.unidad || '')}</td>
        <td class="pl-kg">${f}</td>
        ${celdaPrecio(p, 'chacra')}
        ${derivadas.map(l => celdaPrecio(p, l.clave)).join('')}
      </tr>`;
    }).join('');
  }).join('');

  const pct = l => `${l.ajuste > 0 ? '+' : ''}${l.ajuste}%`;
  const cabecera = `<thead><tr><th title="Activo">✓</th><th>Producto</th><th>u</th><th title="Kg de la unidad al público">F (kg)</th>
      <th class="n">Chacra</th>
      ${derivadas.map(l => `<th class="n">${esc(l.nombre)}<small>${pct(l)}</small></th>`).join('')}</tr></thead>`;
  cont.innerHTML = `<div class="prod-columnas planilla-columnas">${partirCategorias(cats).map(lista =>
    `<div class="pl-scroll"><table class="prod-tabla planilla">${cabecera}
    <tbody>${filasDe(lista)}</tbody>
  </table></div>`).join('')}</div>
  <p class="pl-ayuda">Los precios van por kg (o por unidad si no es kg). Abajo, en chico, el precio de la
    presentación F. En gris, el que sale solo del porcentaje; en ocre, uno fijado a mano.
    Borrá un precio fijado para que vuelva al porcentaje.</p>`;

  cont.querySelectorAll('[data-editar]').forEach(td =>
    td.addEventListener('click', () => abrirProducto(td.dataset.editar)));
  cont.querySelectorAll('[data-publico]').forEach(inp => {
    inp.addEventListener('change', () => cambiarPublico(inp));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  });
  cont.querySelectorAll('.pl-inp').forEach(inp => {
    inp.addEventListener('change', () => cambiarPrecioPlanilla(inp));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  });
  cont.querySelectorAll('[data-activo]').forEach(chk =>
    chk.addEventListener('change', () => cambiarActivo(chk)));
}

// Subir a la planilla un rato después del último cambio: cambiar diez precios
// seguidos no son diez sincronizaciones.
let subirCambiosProductos = null;
function programarSubida() {
  clearTimeout(subirCambiosProductos);
  subirCambiosProductos = setTimeout(() => sincronizar(true), 2500);
}

/* Un precio cambiado en la planilla. Chacra se guarda tal cual. En las otras
   listas: vacío vuelve al porcentaje, y un valor igual al que daría el
   porcentaje también (no tiene sentido fijar lo que ya sale solo). */
function cambiarPrecioPlanilla(inp) {
  const p = db.productos.find(x => x.id === inp.dataset.id);
  if (!p) return;
  const k = inp.dataset.clave;
  const txt = inp.value.trim();
  const v = txt === '' ? 0 : leerPrecio(txt);
  if (txt !== '' && !(v > 0)) { toast('El precio tiene que ser un número'); renderProductos(); return; }
  if (k === 'chacra') {
    p.chacra = v;
  } else {
    const auto = Math.round(num(p.chacra) * (1 + num(listaPorClave(k).ajuste) / 100));
    p[k] = (!v || Math.round(v) === auto) ? '' : v;
  }
  p.mod = Date.now();
  save();
  renderProductos();
  programarSubida();
}

function cambiarActivo(chk) {
  const p = db.productos.find(x => x.id === chk.dataset.activo);
  if (!p) return;
  p.activo = chk.checked;
  p.mod = Date.now();
  save();
  chk.closest('tr').classList.toggle('inactivo', !chk.checked);
  programarSubida();
}

function renderProductos() {
  const cont = $('#lista-producto');
  initFiltroCategorias();
  initListaProductos();
  const lista = listaElegida();
  const items = productosOrdenados();
  const activos = db.productos.filter(p => p.activo !== false).length;
  const sinPrecio = db.productos.filter(p => !num(p.chacra)).length;
  const editable = (db.apiServidor || 0) >= API_PUBLICO;

  $('#producto-resumen').innerHTML =
    `<span>${db.productos.length} productos · ${activos} activos</span>` +
    (sinPrecio ? `<span class="alerta">${sinPrecio} sin precio</span>` : '') +
    (editable ? '' : `<span class="alerta">La presentación se podrá cambiar cuando se actualice
      el script de la planilla</span>`);

  if (!items.length) {
    cont.innerHTML = '<p class="empty">Sin productos. Tocá «+ Nuevo» o cargalos en la planilla.</p>';
    return;
  }
  if (lista === PLANILLA) { renderPlanilla(cont, items, editable); return; }

  /* Agrupada por categoría con su título, como la Planilla (19/12, pedido
     de Martín): con «todas las categorías» se leía como una sola lista. */
  const porCat = {};
  items.forEach(p => { (porCat[categoriaDe(p)] = porCat[categoriaDe(p)] || []).push(p); });
  const cats = [...CATEGORIAS.filter(c => porCat[c]),
    ...Object.keys(porCat).filter(c => !CATEGORIAS.includes(c))];
  const filaDe = p => {
    const pk = precioKgDe(p, lista);
    const conPrecio = num(p.chacra) > 0;
    const fijado = lista !== 'chacra' && precioFijado(p, lista);
    // Lo que no se puede pesar (un frasco) va por unidad. Lo que sí, lleva el
    // casillero: en un atado sin peso conocido, ahí se anota cuánto pesa.
    const sinPeso = pk === null && sePuedePesar(p);
    const presentacion = !sePuedePesar(p)
      ? `<span class="prod-por">por ${esc(p.unidad || 'unidad')}</span>`
      : `<input type="text" inputmode="decimal" class="prod-kg${sinPeso ? ' falta' : ''}" data-publico="${esc(p.id)}"
           value="${num(p.publico) > 0 ? String(num(p.publico)).replace('.', ',') : ''}"
           placeholder="${sinPeso ? '¿kg?' : String(kgPublicoDe(p)).replace('.', ',')}"
           title="${sinPeso ? `¿Cuánto pesa un ${esc(p.unidad || 'unidad')}? En kg: 0,15`
             : 'Cuántos kg lleva la unidad al público'}"${editable ? '' : ' disabled'}><span class="prod-u">kg</span>`;
    return `<tr class="${p.activo === false ? 'inactivo' : ''}">
      <td class="prod-nom" data-editar="${esc(p.id)}" title="Editar el producto">
        <b>${esc(p.nombre)}</b>
        ${p.presentacion || p.unidad ? `<small>${esc(p.presentacion || p.unidad)}${
          p.proveedor ? ` · <span class="prod-marca">${esc(p.proveedor)}</span>` : ''}</small>`
          : marcaHTML(p)}
      </td>
      <td class="n${fijado ? ' fijado' : ''}" title="${fijado ? 'Precio fijado a mano en esta lista' : ''}">${
        !conPrecio ? '—' : pk === null ? '—' : fmt(Math.round(pk))}</td>
      <td class="prod-pres">${presentacion}</td>
      <td class="n"><b data-precio="${esc(p.id)}">${conPrecio ? fmt(precioPublicoDe(p, lista)) : '—'}</b></td>
    </tr>`;
  };
  const filasDe = lista => lista.map(c => `<tr class="pl-cat"><th colspan="4"><span class="pl-cat-t">${esc(c.toUpperCase())}
      <small>${porCat[c].length}</small></span></th></tr>` + porCat[c].map(filaDe).join('')).join('');

  cont.innerHTML = `<div class="prod-columnas">${partirCategorias(cats).map(lista => `<table class="prod-tabla">
    <thead><tr><th>Producto</th><th class="n">$/kg</th><th>Presentación</th><th class="n">Precio</th></tr></thead>
    <tbody>${filasDe(lista)}</tbody>
  </table>`).join('')}</div>`;

  cont.querySelectorAll('[data-editar]').forEach(td =>
    td.addEventListener('click', () => abrirProducto(td.dataset.editar)));
  cont.querySelectorAll('[data-publico]').forEach(inp => {
    inp.addEventListener('change', () => cambiarPublico(inp));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  });
}

/* Cambiar la presentación en la tabla misma. Se guarda en el dispositivo al
   instante y se sube a la planilla un rato después: cambiar diez productos
   seguidos no son diez sincronizaciones. */
function cambiarPublico(inp) {
  const p = db.productos.find(x => x.id === inp.dataset.publico);
  if (!p) return;
  const txt = inp.value.trim();
  const kg = txt === '' ? '' : num(txt);
  if (txt !== '' && !(kg > 0 && kg <= 100)) {
    toast('La presentación va en kg: 0,5 · 1 · 2,5');
    inp.value = num(p.publico) > 0 ? String(num(p.publico)).replace('.', ',') : '';
    return;
  }
  p.publico = kg;
  p.mod = Date.now();
  save();
  // En un atado sin peso, lo que se anotó define el precio por kg: se redibuja
  // la tabla entera. En el resto alcanza con el precio de la fila.
  if (enPlanilla() || (!pesoUnitarioKg(p) && clave(p.unidad) !== 'kg')) { renderProductos(); }
  else {
    const b = document.querySelector(`[data-precio="${CSS.escape(p.id)}"]`);
    if (b && num(p.chacra) > 0) b.textContent = fmt(precioPublicoDe(p, listaElegida()));
    inp.placeholder = String(kgPublicoDe(p)).replace('.', ',');
  }
  programarSubida();
}

$('#lista-productos').addEventListener('change', () => {
  try { localStorage.setItem(LISTA_PRODUCTOS_KEY, listaElegida()); } catch (e) {}
  renderProductos();
});

/* ================= Alta y edición ================= */

let productoEditando = null;

function abrirProducto(id) {
  productoEditando = id || null;
  const p = id ? db.productos.find(x => x.id === id) : null;
  const f = $('#form-producto');

  llenarSelect(f.unidad, UNIDADES, false);
  llenarSelect(f.categoria, CATEGORIAS, false);
  f.nombre.value = p ? p.nombre : '';
  f.unidad.value = p && p.unidad ? p.unidad : 'kg';
  // Al crear, se propone la categoría que está filtrada en pantalla
  f.categoria.value = p ? categoriaDe(p)
    : (($('#filtro-categoria') && $('#filtro-categoria').value) || 'hortaliza');
  f.presentacion.value = p ? (p.presentacion || '') : '';
  f.sku.value = p ? (p.sku || '') : '';
  f.proveedor.value = p ? (p.proveedor || '') : '';
  f.proveedor.disabled = !proveedorEditable();
  $('#proveedor-nota').textContent = proveedorEditable() ? ''
    : '(se podrá cargar cuando se actualice el script de la planilla)';
  $('#proveedores-conocidos').innerHTML = [...new Set(db.productos.map(x => x.proveedor).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es')).map(v => `<option value="${esc(v)}">`).join('');
  f.chacra.value = p && num(p.chacra) ? num(p.chacra) : '';
  f.activo.checked = p ? p.activo !== false : true;

  // Un campo por lista derivada: vacío = sigue el porcentaje
  $('#precios-derivados').innerHTML = db.listas
    .filter(l => l.clave !== 'chacra')
    .map(l => `
      <label>${esc(l.nombre)} <small>(${l.ajuste > 0 ? '+' : ''}${l.ajuste}%)</small>
        <input type="number" inputmode="decimal" step="1" min="0"
               name="precio-${l.clave}" data-clave="${l.clave}"
               placeholder="automático">
      </label>`).join('');
  db.listas.filter(l => l.clave !== 'chacra').forEach(l => {
    const inp = f.querySelector(`[name="precio-${l.clave}"]`);
    if (p && precioFijado(p, l.clave)) inp.value = num(p[l.clave]);
  });

  $('#producto-titulo').textContent = id ? 'Editar producto' : 'Nuevo producto';
  $('#btnBorrarProducto').classList.toggle('hidden', !id);
  actualizarPreviewPrecios();
  $('#modal-producto').classList.remove('hidden');
  f.nombre.focus();
}

// Muestra cómo quedarían los precios mientras se escribe el de chacra
function actualizarPreviewPrecios() {
  const f = $('#form-producto');
  const ficticio = { chacra: num(f.chacra.value) };
  db.listas.filter(l => l.clave !== 'chacra').forEach(l => {
    const inp = f.querySelector(`[name="precio-${l.clave}"]`);
    ficticio[l.clave] = inp.value;
    inp.placeholder = num(f.chacra.value)
      ? 'automático: ' + fmt(Math.round(num(f.chacra.value) * (1 + num(l.ajuste) / 100)))
      : 'automático';
  });
}

$('#form-producto').addEventListener('input', e => {
  if (e.target.name === 'chacra') actualizarPreviewPrecios();
});

$('#form-producto').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  const nombre = f.nombre.value.trim();
  if (!nombre) return;

  const datos = {
    nombre,
    unidad: f.unidad.value,
    categoria: f.categoria.value,
    presentacion: f.presentacion.value.trim(),
    sku: f.sku.value.trim(),
    chacra: num(f.chacra.value),
    // Contra un script viejo no se toca: la sincronización lo borraría.
    ...(proveedorEditable() ? { proveedor: f.proveedor.value.trim() } : {}),
    activo: f.activo.checked,
    mod: Date.now()
  };
  db.listas.filter(l => l.clave !== 'chacra').forEach(l => {
    const v = f.querySelector(`[name="precio-${l.clave}"]`).value;
    datos[l.clave] = v === '' ? '' : num(v);
  });

  if (productoEditando) {
    const p = db.productos.find(x => x.id === productoEditando);
    Object.assign(p, datos);
  } else {
    db.productos.push(Object.assign({ id: uid() }, datos));
  }
  save();
  cerrarProducto();
  renderProductos();
  toast(productoEditando ? 'Producto actualizado ✓' : 'Producto agregado ✓');
  sincronizar(true);
});

function cerrarProducto() {
  productoEditando = null;
  $('#modal-producto').classList.add('hidden');
}

$('#btnCerrarProducto').addEventListener('click', cerrarProducto);
$('#modal-producto').addEventListener('click', e => {
  if (e.target.id === 'modal-producto') cerrarProducto();
});
$('#btnNuevoProducto').addEventListener('click', () => abrirProducto(null));
$('#buscar-producto').addEventListener('input', renderProductos);
$('#filtro-categoria').addEventListener('change', renderProductos);

$('#btnBorrarProducto').addEventListener('click', () => {
  const p = db.productos.find(x => x.id === productoEditando);
  if (!p) return;
  if (!confirm(`¿Eliminar el producto "${p.nombre}"?`)) return;
  db.productos = db.productos.filter(x => x.id !== p.id);
  sepultar(p.id);
  save();
  cerrarProducto();
  renderProductos();
  toast('Producto eliminado');
  sincronizar(true);
});

/* ================= Aumento general ================= */

$('#btnAumentar').addEventListener('click', () => {
  const txt = prompt(
    'Aumentar el precio de chacra de TODOS los productos activos.\n' +
    'Porcentaje (podés poner un número negativo para bajar):', '10');
  if (txt === null) return;
  const pct = num(txt);
  if (!pct) { toast('Porcentaje inválido'); return; }

  const afectados = db.productos.filter(p => p.activo !== false && num(p.chacra) > 0);
  if (!afectados.length) { toast('No hay productos con precio'); return; }
  if (!confirm(`Se van a ajustar ${afectados.length} productos en ${pct > 0 ? '+' : ''}${pct}%.\n¿Confirmás?`)) return;

  afectados.forEach(p => {
    p.chacra = Math.round(num(p.chacra) * (1 + pct / 100));
    p.mod = Date.now();
  });
  save();
  renderProductos();
  toast(`${afectados.length} precios actualizados ✓`);
  sincronizar(true);
});

/* ================= Importar catálogo desde CSV =================
   Sirve para la carga inicial y para actualizaciones en bloque hechas
   en una planilla. Se reconoce por el nombre del producto: los que ya
   existen se actualizan, los nuevos se agregan. Nunca borra productos
   ni pisa un precio existente con un valor vacío o cero. */

// Divide una línea de CSV respetando las comillas dobles.
function partirCsv(linea, sep) {
  const out = [];
  let campo = '', dentro = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (dentro) {
      if (c === '"' && linea[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') dentro = false;
      else campo += c;
    } else if (c === '"') dentro = true;
    else if (c === sep) { out.push(campo); campo = ''; }
    else campo += c;
  }
  out.push(campo);
  return out.map(s => s.trim());
}

// Nombre de columna sin acentos ni mayúsculas, para reconocer encabezados
function clave(s) {
  const ACENTOS = new RegExp('[\u0300-\u036f]', 'g');
  return String(s || '').trim().toLowerCase().normalize('NFD').replace(ACENTOS, '');
}

function leerCsvProductos(texto) {
  const limpio = texto.replace(/^﻿/, ''); // marca de orden de bytes
  const lineas = limpio.split(/\r?\n/).filter(l => l.trim());
  if (!lineas.length) throw new Error('el archivo está vacío');

  // Separador: coma o punto y coma, el que más aparezca en el encabezado
  const sep = (lineas[0].split(';').length > lineas[0].split(',').length) ? ';' : ',';
  const cab = partirCsv(lineas[0], sep).map(clave);

  const col = nombres => {
    for (const n of nombres) {
      const i = cab.indexOf(n);
      if (i > -1) return i;
    }
    return -1;
  };
  const iNombre = col(['nombre', 'producto']);
  if (iNombre < 0) throw new Error('no encuentro la columna "nombre" (o "producto")');
  const idx = {
    unidad: col(['unidad']),
    categoria: col(['categoria', 'rubro']),
    sku: col(['sku', 'codigo']),
    presentacion: col(['presentacion']),
    chacra: col(['chacra', 'precio chacra']),
    comarca: col(['comarca', 'comarca (fijo)']),
    bariloche: col(['bariloche', 'bariloche (fijo)']),
    verduleria: col(['verduleria', 'verdulerias', 'verdulerias (fijo)']),
    activo: col(['activo'])
  };

  const filas = [];
  for (let i = 1; i < lineas.length; i++) {
    const c = partirCsv(lineas[i], sep);
    const nombre = (c[iNombre] || '').trim();
    if (!nombre) continue;
    const val = k => (idx[k] > -1 ? (c[idx[k]] || '').trim() : '');
    filas.push({
      nombre,
      unidad: val('unidad'),
      categoria: val('categoria'),
      sku: val('sku'),
      presentacion: val('presentacion'),
      chacra: val('chacra'),
      comarca: val('comarca'),
      bariloche: val('bariloche'),
      verduleria: val('verduleria'),
      activo: val('activo')
    });
  }
  return filas;
}

/* Un producto se identifica por nombre + presentación, no solo por nombre:
   "Miel 500 g" y "Miel 1 kg" son dos productos distintos con el mismo
   nombre. Identificarlos solo por el nombre hacía que uno pisara al otro
   al importar. */
function claveProducto(nombre, presentacion) {
  return clave(nombre) + '|' + clave(presentacion || '');
}

function aplicarImportacion(filas) {
  const porClave = {};
  db.productos.forEach(p => { porClave[claveProducto(p.nombre, p.presentacion)] = p; });

  let nuevos = 0, actualizados = 0, sinPrecio = 0;
  filas.forEach(f => {
    const k = claveProducto(f.nombre, f.presentacion);
    const existente = porClave[k];
    const p = existente || { id: uid(), nombre: f.nombre, chacra: 0 };

    if (f.unidad) p.unidad = f.unidad;
    else if (!p.unidad) p.unidad = 'kg';
    if (f.categoria) p.categoria = f.categoria.trim().toLowerCase();
    else if (!p.categoria) p.categoria = 'hortaliza';
    if (f.sku) p.sku = f.sku.trim();
    else if (p.sku === undefined) p.sku = '';
    if (f.presentacion) p.presentacion = f.presentacion;
    // Un precio vacío o en cero no pisa lo que ya había cargado
    if (num(f.chacra) > 0) p.chacra = num(f.chacra);
    ['comarca', 'bariloche', 'verduleria'].forEach(k => {
      if (num(f[k]) > 0) p[k] = num(f[k]);
      else if (p[k] === undefined) p[k] = '';
    });
    if (f.activo) p.activo = !/^(no|false|0|inactivo)$/i.test(f.activo);
    else if (p.activo === undefined) p.activo = true;
    p.mod = Date.now();

    if (!num(p.chacra)) sinPrecio++;
    if (existente) { actualizados++; } else {
      db.productos.push(p);
      porClave[claveProducto(p.nombre, p.presentacion)] = p;
      nuevos++;
    }
  });
  return { nuevos, actualizados, sinPrecio };
}

$('#btnImportarProductos').addEventListener('click', () => $('#inputProductos').click());

$('#inputProductos').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const filas = leerCsvProductos(String(reader.result));
      if (!filas.length) { toast('El archivo no tiene productos'); return; }

      const conocidos = new Set(db.productos.map(p => claveProducto(p.nombre, p.presentacion)));
      const aCrear = filas.filter(f => !conocidos.has(claveProducto(f.nombre, f.presentacion))).length;
      const aActualizar = filas.length - aCrear;
      const msg = `El archivo tiene ${filas.length} productos:\n` +
        `· ${aCrear} nuevos\n· ${aActualizar} que ya existen y se actualizan\n\n` +
        'No se borra ningún producto ni se pisan precios con valores vacíos.\n¿Importar?';
      if (!confirm(msg)) return;

      const r = aplicarImportacion(filas);
      save();
      renderProductos();
      toast(`${r.nuevos} nuevos, ${r.actualizados} actualizados ✓`);

      // Importar sin sincronización configurada dejaba el catálogo en un
      // solo equipo sin que nada lo dijera: ahora se avisa fuerte.
      if (!urlSync()) {
        setTimeout(() => alert(
          'Los productos quedaron guardados SOLO en este dispositivo.\n\n' +
          'Para que lleguen a la planilla y a los demás teléfonos, configurá ' +
          'la URL de sincronización en el botón ⭳.'), 300);
        return;
      }
      if (r.sinPrecio) {
        setTimeout(() => toast(`${r.sinPrecio} quedaron sin precio de chacra`), 2400);
      }
      sincronizar(false); // con aviso: importar es demasiado importante para fallar en silencio
    } catch (err) {
      alert('No se pudo leer el archivo: ' + err.message);
    }
  };
  reader.readAsText(file, 'utf-8');
  e.target.value = '';
});

/* Descargar y compartir la lista que se está mirando: la lista de precios
   elegida y el filtro de categoría y de búsqueda que haya puestos. Solo los
   activos con precio: una lista para el público no lleva "sin precio". */
function productosParaLista() {
  return productosOrdenados().filter(p => p.activo !== false && num(p.chacra) > 0);
}

$('#btnExportPrecios').addEventListener('click', () => {
  if (enPlanilla()) { exportarPlanilla(); return; }
  const lista = listaElegida();
  const nombreLista = listaPorClave(lista).nombre;
  const filas = [['categoría', 'producto', `precio por kg (${nombreLista})`,
    'presentación', `precio (${nombreLista})`]];
  productosParaLista().forEach(p => {
    const pk = precioKgDe(p, lista);
    filas.push([categoriaDe(p), p.nombre, pk === null ? '' : Math.round(pk),
      pk === null ? `por ${p.unidad || 'unidad'}` : textoKg(kgPublicoDe(p)),
      precioPublicoDe(p, lista)]);
  });
  if (filas.length === 1) { toast('No hay productos con precio'); return; }
  descargar(`precios-${clave(nombreLista).replace(/\s+/g, '-')}-${hoy()}.csv`,
    filas.map(f => f.map(csvCell).join(',')).join('\n'), 'text/csv');
  toast('Lista de precios descargada');
});

/* La planilla entera como CSV: todas las listas, cada una por kg (o por
   unidad) y por presentación F, como las columnas de PRECIOS. */
function exportarPlanilla() {
  const cab = ['categoría', 'activo', 'producto', 'u', 'F (kg)'];
  db.listas.forEach(l => cab.push(`${l.nombre} $/u`, `${l.nombre} (F)`));
  const filas = [cab];
  productosOrdenados()
    .sort((a, b) => CATEGORIAS.indexOf(categoriaDe(a)) - CATEGORIAS.indexOf(categoriaDe(b)))
    .forEach(p => {
      const pk = precioKgDe(p, 'chacra');
      const f = [categoriaDe(p), p.activo === false ? 'no' : 'sí', p.nombre,
        p.presentacion || p.unidad || '', pk === null ? '' : kgPublicoDe(p)];
      db.listas.forEach(l => {
        const conPrecio = num(p.chacra) > 0;
        f.push(conPrecio ? Math.round(precioDe(p, l.clave)) : '', conPrecio ? precioPublicoDe(p, l.clave) : '');
      });
      filas.push(f);
    });
  descargar(`precios-planilla-${hoy()}.csv`, filas.map(f => f.map(csvCell).join(',')).join('\n'), 'text/csv');
  toast('Planilla de precios descargada');
}

// Como texto, para WhatsApp: un renglón por producto, agrupado por categoría.
function textoListaPrecios() {
  const lista = listaElegida();
  const productos = productosParaLista();
  if (!productos.length) return '';
  const porCat = {};
  productos.forEach(p => { (porCat[categoriaDe(p)] = porCat[categoriaDe(p)] || []).push(p); });
  const partes = [`*Lista de precios · ${listaPorClave(lista).nombre}*`, fmtFecha(hoy()), ''];
  const cats = [...CATEGORIAS.filter(c => porCat[c]),
    ...Object.keys(porCat).filter(c => !CATEGORIAS.includes(c))];
  cats.forEach(c => {
    partes.push(`_${c.charAt(0).toUpperCase() + c.slice(1)}_`);
    porCat[c].forEach(p => {
      const pk = precioKgDe(p, lista);
      const que = pk === null ? (p.presentacion || p.unidad || '') : textoKg(kgPublicoDe(p));
      partes.push(`• ${p.nombre}${que ? ` (${que})` : ''}: ${fmt(precioPublicoDe(p, lista))}`);
    });
    partes.push('');
  });
  return partes.join('\n').trim();
}

$('#btnCompartirPrecios').addEventListener('click', async () => {
  if (enPlanilla()) { toast('Elegí arriba la lista que querés compartir (Comarca, Bariloche…)'); return; }
  const texto = textoListaPrecios();
  if (!texto) { toast('No hay productos con precio'); return; }
  // En el teléfono abre el menú de compartir (WhatsApp, mail…). En la
  // computadora, donde casi nunca está, se copia para pegar.
  if (navigator.share) {
    try { await navigator.share({ title: 'Lista de precios', text: texto }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(texto);
    toast('Lista copiada: pegala en WhatsApp');
  } catch (e) {
    prompt('Copiá la lista:', texto);
  }
});
