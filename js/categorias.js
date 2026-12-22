/* ============================================================
   Ajustes → Categorías de productos (22/12, API 17).

   Cada establecimiento define las suyas: el nombre es libre y «qué es»
   dice cómo la trata el sistema. El código mira SIEMPRE el tipo
   (tipoDeCategoria), nunca el nombre: «hortaliza» puede llamarse como sea.
   Viven en la hoja «categorias» de bioma-db; AMA Producción las lee de ahí.
   ============================================================ */

const API_CATEGORIAS = 17;

/* Qué puede ser una categoría. pesable: se vende por kilo (o se puede pesar);
   grupo: dónde sale en Stock y Oferta. */
const TIPOS_CATEGORIA = {
  verdura: { texto: 'Verdura fresca', pesable: true, grupo: 'Verduras' },
  fruta: { texto: 'Fruta fresca', pesable: true, grupo: 'Frutas' },
  congelado: { texto: 'Congelado o seco, por kilo', pesable: true, grupo: 'Almacén' },
  elaborado: { texto: 'Elaborado, por frasco o unidad', pesable: false, grupo: 'Almacén' },
  plantin: { texto: 'Plantines', pesable: false, grupo: 'Plantines' },
  unidad: { texto: 'Otra cosa, por unidad', pesable: false, grupo: 'Almacén' },
  bolson: { texto: 'Bolsón (lleva otros productos)', pesable: false, grupo: 'Otros' },
  otro: { texto: 'Otra cosa, por kilo', pesable: true, grupo: 'Otros' }
};

const nombresCategorias = () => db.categorias.map(c => c.nombre);
const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);

function tipoDeCategoria(nombre) {
  const c = db.categorias.find(x => x.nombre === nombre) ||
    CATEGORIAS_DEFAULT.find(x => x.nombre === nombre);
  return c && TIPOS_CATEGORIA[c.tipo] ? c.tipo : 'otro';
}
const infoCategoria = nombre => TIPOS_CATEGORIA[tipoDeCategoria(nombre)];

// La de un producto que no dice ninguna. La misma regla que el servidor.
function categoriaPorDefecto() {
  const cs = db.categorias;
  return (cs.find(c => c.nombre === 'hortaliza') || cs.find(c => c.tipo === 'verdura') || cs[0]).nombre;
}

// Las que aparecen, en el orden elegido; las que no están definidas, al final.
function ordenarCategorias(presentes) {
  const orden = nombresCategorias();
  return [...orden.filter(c => presentes.includes(c)), ...presentes.filter(c => !orden.includes(c))];
}

/* ================= El editor ================= */

// {antes, filas: [{id, orig, nombre, tipo}], sacadas: [{orig, destino}], sueltas: [{nombre, destino}]}
// destino es el id de una fila: así sigue valiendo si se la renombra después.
let catEdicion = null;
let catGuardando = false;
const limpiarNombreCat = v => String(v || '').replace(/["\\]/g, '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 30);

function pintarBotonCategorias() {
  const b = $('#categorias-bloque');
  if (b) b.hidden = !Acceso.esAdmin();
}

$('#btnCategorias').addEventListener('click', () => {
  const p = $('#categorias-panel');
  p.hidden = !p.hidden;
  if (!p.hidden) abrirCategorias();
});

function cuentaPorCategoria() {
  const n = {};
  db.productos.forEach(p => { const c = categoriaDe(p); n[c] = (n[c] || 0) + 1; });
  return n;
}

function abrirCategorias() {
  const antes = db.categorias.map(c => ({ nombre: c.nombre, tipo: c.tipo }));
  catEdicion = {
    antes,
    filas: antes.map(c => ({ id: uid(), orig: c.nombre, nombre: mayus(c.nombre), tipo: c.tipo })),
    sacadas: [],
    sueltas: Object.keys(cuentaPorCategoria()).filter(c => !antes.some(a => a.nombre === c))
      .map(nombre => ({ nombre, destino: '' }))
  };
  pintarCategorias();
}

function pintarCategorias() {
  const p = $('#categorias-panel');
  if (urlSync() && !((db.apiServidor || 0) >= API_CATEGORIAS)) {
    p.innerHTML = '<p class="hint">Se van a poder cambiar cuando se actualice el script de la planilla (Nueva versión) y la app sincronice.</p>';
    return;
  }
  const { filas, sacadas, sueltas } = catEdicion;
  const cuenta = cuentaPorCategoria();
  const cuantos = n => `${n} ${n === 1 ? 'producto' : 'productos'}`;
  const tipos = sel => Object.entries(TIPOS_CATEGORIA).map(([k, t]) =>
    `<option value="${k}"${k === sel ? ' selected' : ''}>${t.texto}</option>`).join('');
  const destinos = sel => filas.map(f =>
    `<option value="${f.id}"${f.id === sel ? ' selected' : ''}>${esc(f.nombre || '(sin nombre)')}</option>`).join('');

  p.innerHTML = `
    <p class="hint">Las que maneja tu establecimiento, en el orden en que se muestran. El nombre es libre;
      «qué es» le dice a la app cómo tratarla: si va por kilo y en qué grupo del Stock y la Oferta aparece.</p>
    ${filas.map((f, i) => `<div class="cat-fila" data-i="${i}">
      <input type="text" class="cat-nombre" value="${esc(f.nombre)}" maxlength="30" placeholder="Nombre" aria-label="Nombre de la categoría">
      <span class="cat-botones">
        <button type="button" class="btn-chico" data-mover="-1" aria-label="Subir"${i ? '' : ' disabled'}>↑</button>
        <button type="button" class="btn-chico" data-mover="1" aria-label="Bajar"${i < filas.length - 1 ? '' : ' disabled'}>↓</button>
        <button type="button" class="btn-chico peligro" data-sacar aria-label="Sacar"${filas.length > 1 ? '' : ' disabled'}>✕</button>
      </span>
      <select class="cat-tipo" aria-label="Qué es">${tipos(f.tipo)}</select>
      <span class="hint">${f.orig && cuenta[f.orig] ? cuantos(cuenta[f.orig]) : 'sin productos'}</span>
    </div>`).join('')}
    <button type="button" class="btn btn-sec" id="btnCatNueva">+ Agregar categoría</button>
    ${sacadas.map((s, i) => `<label class="cat-pasar">Sacás «${esc(mayus(s.orig))}». ¿A cuál ${cuenta[s.orig] === 1 ? 'pasa su producto' : `pasan sus ${cuenta[s.orig]} productos`}?
      <select data-sacada="${i}"><option value="">Elegí…</option>${destinos(s.destino)}</select></label>`).join('')}
    ${sueltas.map((s, i) => `<label class="cat-pasar">«${esc(mayus(s.nombre))}» tiene ${cuantos(cuenta[s.nombre])} y no está en la lista.
      <select data-suelta="${i}"><option value="">Dejar así</option><option value="agregar">Agregarla a la lista</option>${destinos(s.destino)}</select></label>`).join('')}
    <button type="button" class="btn" id="btnCatGuardar">Guardar categorías</button>`;

  p.querySelectorAll('.cat-fila').forEach(div => {
    const i = Number(div.dataset.i);
    // Al salir del campo se redibuja: el nombre nuevo tiene que verse en los «¿a cuál pasan?».
    div.querySelector('.cat-nombre').oninput = e => {
      filas[i].nombre = e.target.value;
      p.querySelectorAll(`option[value="${filas[i].id}"]`).forEach(o => { o.textContent = e.target.value || '(sin nombre)'; });
    };
    div.querySelector('.cat-tipo').onchange = e => { filas[i].tipo = e.target.value; };
    div.querySelectorAll('[data-mover]').forEach(b => b.onclick = () => {
      const j = i + Number(b.dataset.mover);
      [filas[i], filas[j]] = [filas[j], filas[i]];
      pintarCategorias();
    });
    div.querySelector('[data-sacar]').onclick = () => {
      const [f] = filas.splice(i, 1);
      if (f.orig && cuenta[f.orig]) sacadas.push({ orig: f.orig, destino: '' });
      [...sacadas, ...sueltas].forEach(s => { if (s.destino === f.id) s.destino = ''; });
      pintarCategorias();
    };
  });
  p.querySelectorAll('[data-sacada]').forEach(s => s.onchange = () => { sacadas[s.dataset.sacada].destino = s.value; });
  p.querySelectorAll('[data-suelta]').forEach(s => s.onchange = () => {
    const suelta = sueltas[s.dataset.suelta];
    if (s.value !== 'agregar') { suelta.destino = s.value; return; }
    filas.push({ id: uid(), orig: suelta.nombre, nombre: mayus(suelta.nombre), tipo: 'otro' });
    sueltas.splice(s.dataset.suelta, 1);
    pintarCategorias();
  });
  $('#btnCatNueva').onclick = () => {
    filas.push({ id: uid(), orig: '', nombre: '', tipo: 'otro' });
    pintarCategorias();
    [...p.querySelectorAll('.cat-nombre')].pop().focus();
  };
  $('#btnCatGuardar').onclick = guardarCategorias;
}

// Espera a que no quede nada sin subir: si ya hay una sincronización en curso,
// a que termine. False si después de tres intentos sigue quedando algo.
async function subirPendientes() {
  for (let intento = 0; db.pendientes && intento < 3;) {
    if (sincronizando) { await new Promise(ok => setTimeout(ok, 300)); continue; }
    intento++;
    await sincronizar(true);
  }
  return !db.pendientes;
}

async function guardarCategorias() {
  if (catGuardando) return;
  const { antes, filas, sacadas, sueltas } = catEdicion;
  const lista = filas.map(f => ({ nombre: limpiarNombreCat(f.nombre), tipo: f.tipo }));
  if (lista.some(c => !c.nombre)) { toast('Hay una categoría sin nombre'); return; }
  if (new Set(lista.map(c => clave(c.nombre))).size !== lista.length) { toast('Hay dos categorías con el mismo nombre'); return; }
  if (sacadas.some(s => !s.destino)) { toast('Elegí a qué categoría pasan los productos de la que sacás'); return; }

  const nombreDe = id => limpiarNombreCat(filas.find(f => f.id === id).nombre);
  const pasar = {};
  filas.forEach(f => { if (f.orig && f.orig !== limpiarNombreCat(f.nombre)) pasar[f.orig] = limpiarNombreCat(f.nombre); });
  sacadas.forEach(s => { pasar[s.orig] = nombreDe(s.destino); });
  sueltas.forEach(s => { if (s.destino) pasar[s.nombre] = nombreDe(s.destino); });

  const boton = $('#btnCatGuardar');
  catGuardando = true;
  boton.disabled = true;
  boton.textContent = 'Guardando…';
  try {
    if (urlSync()) {
      /* Primero sube lo que este teléfono tenga sin enviar: un producto
         editado acá es más nuevo y volvería con la categoría vieja. */
      if (!await subirPendientes()) throw new Error('Hay cambios sin subir. Sincronizá y probá de nuevo.');
      const r = await pedirAlServicio({ action: 'categorias', antes, lista, pasar });
      if (!r.ok || !Array.isArray(r.categorias)) throw new Error('La planilla no confirmó el cambio.');
      /* Una sincronización que haya salido antes del cambio trae todavía lo
         viejo: se espera a que termine y recién ahí se pide de nuevo. */
      while (sincronizando) await new Promise(ok => setTimeout(ok, 200));
      db.categorias = r.categorias;
      save(!db.pendientes);
      await sincronizar(true);   // trae los productos con su categoría nueva
    } else {
      // Sin planilla conectada: vale solo en este dispositivo.
      db.productos.forEach(p => {
        const c = categoriaDe(p);
        if (pasar[c]) { p.categoria = pasar[c]; p.mod = Date.now(); }
      });
      db.categorias = lista;
      save();
    }
    initAll();
    abrirCategorias();
    toast('Categorías guardadas ✓');
  } catch (e) {
    // Lo editado queda en pantalla, para no tener que rehacerlo.
    toast(e.message);
  } finally {
    catGuardando = false;
    const b = $('#btnCatGuardar');
    if (b) { b.disabled = false; b.textContent = 'Guardar categorías'; }
  }
}
