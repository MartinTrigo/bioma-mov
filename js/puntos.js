/* ============================================================
   Los puntos de venta de la Oferta (22/12): cuáles son, en qué orden, qué
   se les ofrece y con qué lista de precios. Se editan en la misma pestaña
   (botón «✎ Editar»), para que otro grupo pueda poner los suyos.

   Se guardan en db.oferta, en una semana que no existe (SEMANA_FIJA): así
   viajan a los demás teléfonos con el script que ya está implementado (la
   hoja «oferta» acepta cualquier fecha y manda siempre las más nuevas).
   De ese renglón: punto = nombre, unidad = qué se le ofrece (TIPOS_PUNTO),
   lista = su lista de precios, cantidad = orden, obs = «quitado» si se sacó.
   Quitar uno NO usa una tumba: el id sale del nombre, y con tumba no se
   podría volver a agregar nunca más.
   ============================================================ */

const SEMANA_FIJA = '9999-12-31';
const TIPOS_PUNTO = {
  todo: 'Todo, por categorías',
  verduras: 'Solo verduras',
  bolson: 'Bolsón (solo verduras, cantidad de cada uno)'
};
// Los que vienen puestos. Lo que se edite manda sobre esto.
const PUNTOS_BASE = [
  ['Bolsones', 'bolson'], ['Extras', 'todo'], ['Feria', 'todo'], ['Cocina Viva', 'verduras'],
  ['Al Margen', 'todo'], ['Verdulerías', 'todo'], ['Otro', 'todo']
];

const renglonDePunto = nombre =>
  db.oferta.find(x => x.semana === SEMANA_FIJA && clave(x.punto) === clave(nombre));

// Todos, también los quitados (activo: false), en orden.
function puntosConfigurados() {
  const m = new Map();
  PUNTOS_BASE.forEach(([nombre, tipo], i) =>
    m.set(clave(nombre), { nombre, tipo, lista: '', orden: (i + 1) * 10, activo: true }));
  db.oferta.filter(x => x.semana === SEMANA_FIJA && x.punto).forEach(x => {
    const base = m.get(clave(x.punto)) || {};
    m.set(clave(x.punto), {
      nombre: x.punto,
      tipo: TIPOS_PUNTO[x.unidad] ? x.unidad : (base.tipo || tipoPorNombre(x.punto)),
      lista: x.lista || '', orden: num(x.cantidad) || base.orden || 999, activo: x.obs !== 'quitado'
    });
  });
  return [...m.values()].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'));
}
const tipoPorNombre = nombre => (/^bols/i.test(nombre) ? 'bolson' : 'todo');
function tipoDePunto(nombre) {
  const p = puntosConfigurados().find(x => clave(x.nombre) === clave(nombre));
  return p ? p.tipo : tipoPorNombre(nombre);
}
const esBolson = punto => tipoDePunto(punto) === 'bolson';
const soloVerduras = punto => tipoDePunto(punto) !== 'todo';

function guardarPunto(p) {
  let x = renglonDePunto(p.nombre);
  if (!x) {
    x = { id: 'punto-' + encodeURIComponent(clave(p.nombre)), semana: SEMANA_FIJA };
    db.oferta.push(x);
  }
  Object.assign(x, { punto: p.nombre, producto: '', cantidad: p.orden, unidad: p.tipo, precio: '',
    lista: p.lista || '', obs: p.activo === false ? 'quitado' : '', mod: Date.now() });
}
function terminarCambioDePuntos() { save(); sincronizarPronto(); renderOferta(); }

/* Cambiar el nombre mueve también lo ya cargado, para no perder lo repartido
   ni la semana anterior que se puede copiar. */
function renombrarPunto(p, nuevo) {
  const otro = puntosConfigurados().find(x => clave(x.nombre) === clave(nuevo) && clave(x.nombre) !== clave(p.nombre));
  const usado = clave(nuevo) !== clave(p.nombre) &&
    db.oferta.some(x => x.semana !== SEMANA_FIJA && clave(x.punto) === clave(nuevo));
  if ((otro && otro.activo) || usado) { toast(`Ya hay un punto «${nuevo}»`); return false; }
  if (clave(nuevo) !== clave(p.nombre)) guardarPunto({ ...p, activo: false });
  guardarPunto({ ...p, nombre: nuevo });
  db.oferta.filter(x => x.semana !== SEMANA_FIJA && x.punto === p.nombre)
    .forEach(x => { x.punto = nuevo; x.mod = Date.now(); });
  return true;
}

function editorPuntosHTML() {
  const puntos = puntosConfigurados().filter(p => p.activo);
  const listas = elegida => '<option value="">Precios: automático</option>' + db.listas.map(l =>
    `<option value="${esc(l.clave)}" ${l.clave === elegida ? 'selected' : ''}>Precios: ${esc(l.nombre)}</option>`).join('');
  const tipos = elegido => Object.entries(TIPOS_PUNTO).map(([k, t]) =>
    `<option value="${k}" ${k === elegido ? 'selected' : ''}>${esc(t)}</option>`).join('');
  return `<h3 class="sem-titulo">Tus puntos de venta</h3>
    <p class="hint">Valen para todas las semanas y para todos los teléfonos. Quitar uno no borra lo de semanas anteriores.</p>
    ${puntos.map((p, i) => `<div class="pv-fila" data-pv="${esc(p.nombre)}">
      <input class="pv-nombre" value="${esc(p.nombre)}" aria-label="Nombre del punto de venta">
      <span class="pv-botones">
        <button type="button" class="icon-x" data-pv-mover="-1" ${i ? '' : 'disabled'} title="Subir" aria-label="Subir">↑</button>
        <button type="button" class="icon-x" data-pv-mover="1" ${i < puntos.length - 1 ? '' : 'disabled'} title="Bajar" aria-label="Bajar">↓</button>
        <button type="button" class="icon-x" data-pv-quitar title="Quitar" aria-label="Quitar ${esc(p.nombre)}">✕</button>
      </span>
      <select class="pv-tipo" aria-label="Qué se le ofrece">${tipos(p.tipo)}</select>
      <select class="pv-lista" aria-label="Lista de precios">${listas(p.lista)}</select>
    </div>`).join('')}
    <div class="pv-fila pv-nuevo">
      <input id="pv-nuevo" placeholder="Nuevo punto de venta" autocomplete="off" aria-label="Nuevo punto de venta">
      <button type="button" class="btn-mini" id="btnAgregarPunto">Agregar</button>
      <select id="pv-nuevo-tipo" aria-label="Qué se le ofrece">${tipos('todo')}</select>
      <select id="pv-nuevo-lista" aria-label="Lista de precios">${listas('')}</select>
    </div>`;
}

function conectarEditorPuntos(semana) {
  const activos = () => puntosConfigurados().filter(p => p.activo);
  $$('#oferta-contenido [data-pv]').forEach(fila => {
    const p = activos().find(x => x.nombre === fila.dataset.pv);
    const nombre = fila.querySelector('.pv-nombre');
    nombre.addEventListener('change', () => {
      const nuevo = nombre.value.trim();
      if (nuevo && nuevo !== p.nombre) renombrarPunto(p, nuevo);
      terminarCambioDePuntos();
    });
    fila.querySelector('.pv-tipo').addEventListener('change', e => {
      guardarPunto({ ...p, tipo: e.target.value }); terminarCambioDePuntos();
    });
    fila.querySelector('.pv-lista').addEventListener('change', e => {
      guardarPunto({ ...p, lista: e.target.value });
      // Si esta semana tenía una lista elegida a mano, sigue a la nueva.
      const cab = cabeceraPunto(semana, p.nombre);
      if (cab && cab.lista) { cab.lista = e.target.value; cab.mod = Date.now(); }
      terminarCambioDePuntos();
    });
    fila.querySelectorAll('[data-pv-mover]').forEach(b => b.addEventListener('click', () => {
      const l = activos(), i = l.findIndex(x => x.nombre === p.nombre), j = i + Number(b.dataset.pvMover);
      if (!l[j]) return;
      [l[i], l[j]] = [l[j], l[i]];
      l.forEach((x, n) => { if (x.orden !== (n + 1) * 10) guardarPunto({ ...x, orden: (n + 1) * 10 }); });
      terminarCambioDePuntos();
    }));
    fila.querySelector('[data-pv-quitar]').addEventListener('click', () => quitarPunto(semana, p));
  });
  $('#btnAgregarPunto').addEventListener('click', () => {
    const nombre = $('#pv-nuevo').value.trim();
    if (!nombre) { toast('Falta el nombre'); return; }
    if (activos().some(p => clave(p.nombre) === clave(nombre))) { toast(`Ya hay un punto «${nombre}»`); return; }
    guardarPunto({ nombre, tipo: $('#pv-nuevo-tipo').value, lista: $('#pv-nuevo-lista').value,
      orden: Math.max(0, ...activos().map(p => p.orden)) + 10, activo: true });
    terminarCambioDePuntos();
    toast(`«${nombre}» agregado ✓`);
  });
}

function quitarPunto(semana, p) {
  const cargado = filasOferta(semana).filter(x => x.punto === p.nombre);
  const n = cargado.filter(x => x.producto).length;
  if (!confirm(`¿Quitar «${p.nombre}» de los puntos de venta?` +
    (n ? `\nEsta semana tiene ${n} producto(s) asignados: se borran y vuelven a quedar disponibles.` : ''))) return;
  cargado.forEach(x => { sepultar(x.id); db.oferta.splice(db.oferta.indexOf(x), 1); });
  guardarPunto({ ...p, activo: false });
  terminarCambioDePuntos();
}
