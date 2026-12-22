/* ============================================================
   Estado local de la app (localStorage) y su esquema.
   Todo lo que se sincroniza con la planilla vive acá.
   ============================================================ */

const STORAGE_KEY = 'bioma-data-v1';

// Conceptos iniciales, tomados de la planilla original. Una vez sincronizada
// la app, manda la hoja "conceptos" de la planilla.
const CONCEPTOS_DEFAULT = {
  ingresos: [
    'Bolsones Valen', 'Peninsula', 'Feria Puelo', 'Feria Franca',
    'Barilu', 'EPPA', 'Al Margen', 'Feria SPG', 'CSA',
    'Verdulerías', 'Restaurantes', 'Prestamos', 'Varias'
  ],
  egresos: [
    'Alquiler', 'Luz', 'Internet', 'sueldo marto', 'sueldo tomi',
    'comi valen', 'jornal', 'flete', 'tractor', 'papelería', 'semillas',
    'fertilizantes', 'riego', 'herramientas', 'infraestructura',
    'fruta fina', 'terceros', 'comida', 'dulces', 'cuota fundación',
    'gírgolas', 'tienda virtual', 'abono', 'transporte', 'publicidad',
    'varios'
  ]
};

/* Las cuatro listas de precios de Bioma. "chacra" es la base y las demás
   se calculan como un porcentaje sobre ella; cada producto puede además
   fijar un precio propio para una lista y romper el porcentaje.
   Los porcentajes se pueden cambiar desde la hoja "listas". */
const LISTAS_DEFAULT = [
  { clave: 'chacra', nombre: 'Chacra', ajuste: 0 },
  { clave: 'comarca', nombre: 'Comarca', ajuste: 30 },
  { clave: 'bariloche', nombre: 'Bariloche', ajuste: 50 },
  { clave: 'verduleria', nombre: 'Verdulerías', ajuste: -20 }
];

/* Las categorías de arranque (22/12). Cada establecimiento define las suyas en
   Ajustes; manda la hoja "categorias". El tipo dice cómo se la trata: ver
   TIPOS_CATEGORIA en categorias.js. Iguales a CATEGORIAS_DEFAULT de Code.gs. */
const CATEGORIAS_DEFAULT = [
  { nombre: 'hortaliza', tipo: 'verdura' }, { nombre: 'fruta', tipo: 'fruta' },
  { nombre: 'congelado', tipo: 'congelado' }, { nombre: 'elaborado', tipo: 'elaborado' },
  { nombre: 'bioinsumo', tipo: 'unidad' }, { nombre: 'animal', tipo: 'unidad' },
  { nombre: 'bolsón', tipo: 'bolson' }, { nombre: 'otro', tipo: 'otro' }
];

let db = load();

function estadoInicial() {
  return {
    version: 2,
    proyecto: 'bioma',
    // {id, tipo:'ingreso'|'egreso', fecha, concepto, monto, obs, mod}
    movimientos: [],
    // {id, fecha, persona, concepto, monto, direccion:'debo'|'nos_deben',
    //  estado:'pendiente'|'saldada', mod}
    deudas: [],
    // {id, nombre, unidad, presentacion, chacra, comarca, bariloche,
    //  verduleria, activo, mod, categoria, sku}
    // precios vacíos = calculados por porcentaje sobre chacra
    productos: [],
    /* Un renglón por producto vendido, igual que la hoja. "venta" agrupa los
       renglones de una misma operación. La app guarda solo los últimos
       (VENTANA_VENTAS): la planilla los conserva todos. */
    ventas: [],
    /* Oferta (19/12): cómo se reparte el stock de cada semana entre los
       puntos de venta. {id, semana, punto, producto, cantidad, unidad,
       precio, lista, obs, mod}; el renglón sin producto es el del punto
       (en un bolsón: cantidad = cuántos bolsones, precio = el del bolsón). */
    oferta: [],
    /* Lo que ofrecen otros productores cada semana: {id, semana, productor,
       producto, cantidad, unidad, peso, precio, obs, mod}. */
    productores: [],
    /* Horas de trabajo, traídas de la planilla de registro. Son solo de
       lectura: se corrigen en su planilla de origen, no acá. */
    horas: [],
    /* Horas de temporadas viejas, solo para comparar (22/12, API 18): sin
       plata, y nunca entran en las cuentas. Ver js/horas.js. */
    horasAnteriores: [],
    /* Las temporadas cerradas (22/12, API 19), de solo lectura. js/temporadas.js. */
    temporadas: [],
    /* El equipo, de Config de la planilla de horas: a quién se le puede
       pagar un sueldo. También solo de lectura. */
    trabajadores: [],
    /* Cuándo importó bioma-db las horas por última vez y hasta qué día
       llegan: { cuando, hasta }. null = el servidor todavía no lo dice. */
    horasAl: null,
    listas: structuredClone(LISTAS_DEFAULT),
    categorias: structuredClone(CATEGORIAS_DEFAULT),
    // tumbas {id, mod}: propagan las eliminaciones entre dispositivos
    borrados: [],
    conceptos: structuredClone(CONCEPTOS_DEFAULT),
    conceptosNuevos: { ingresos: [], egresos: [] }
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizar(JSON.parse(raw));
  } catch (e) {
    console.error('Error al cargar datos', e);
  }
  return estadoInicial();
}

// Completa lo que falte para que una copia vieja del estado siga sirviendo.
function normalizar(d) {
  const base = estadoInicial();
  d.movimientos = d.movimientos || [];
  d.deudas = d.deudas || [];
  d.productos = d.productos || [];
  d.ventas = d.ventas || [];
  d.oferta = d.oferta || [];
  d.productores = d.productores || [];
  d.horas = d.horas || [];
  d.horasAnteriores = d.horasAnteriores || [];
  d.temporadas = d.temporadas || [];
  d.trabajadores = d.trabajadores || [];
  d.borrados = d.borrados || [];
  d.conceptos = d.conceptos || base.conceptos;
  d.conceptosNuevos = d.conceptosNuevos || { ingresos: [], egresos: [] };
  d.listas = (d.listas && d.listas.length) ? d.listas : base.listas;
  d.categorias = (d.categorias && d.categorias.length) ? d.categorias : base.categorias;
  // "pagada" fue el nombre viejo del estado de una deuda saldada
  d.deudas.forEach(x => { if (x.estado === 'pagada') x.estado = 'saldada'; });
  return d;
}

/* Guarda en el dispositivo y deja marcado que hay cambios sin subir.
   `sincronizado` en true lo llama la sincronización cuando la planilla
   ya recibió todo. Esa marca es la que enciende el aviso de la barra:
   sin ella, cargar datos con la sincronización caída o sin configurar
   parecía haber quedado guardado en todos lados. */
function save(sincronizado) {
  db.actualizado = new Date().toISOString();
  db.pendientes = !sincronizado;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (e) {
    console.error('No se pudo guardar', e);
    toast('No se pudo guardar en el dispositivo');
  }
  if (typeof marcarPendientes === 'function') marcarPendientes();
}

// Marca un registro como eliminado para que la baja viaje a los demás
// dispositivos en la próxima sincronización.
function sepultar(id) {
  db.borrados.push({ id, mod: Date.now() });
}
