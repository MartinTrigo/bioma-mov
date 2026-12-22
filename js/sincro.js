/* ============================================================
   Sincronización con la planilla de Google (Apps Script).
   La app manda su estado, el script lo fusiona con la planilla y
   devuelve el consolidado. Reglas de seguridad:
   · Se rechaza toda respuesta sin `api` (implementación vieja).
   · Un registro local solo se borra si el servidor confirma su tumba.
   ============================================================ */

const SYNC_URL_KEY = 'bioma-sync-url';
const API_MINIMA = 4;   // por debajo de esto la respuesta se descarta
const API_PRODUCTOS = 5; // desde acá el servidor entiende productos y listas
const API_VENTAS = 7;    // desde acá entiende la hoja de ventas
/* Desde acá el servidor escribe por cambios (agrega, corrige o borra el
   renglón, sin reescribir la hoja), así que alcanza con mandarle lo que
   cambió desde la última sincronización. Contra uno anterior se manda todo. */
const API_POR_CAMBIOS = 11;
/* Desde acá el servidor no repite las listas que la app ya tiene: la app le
   devuelve la firma de lo último que recibió y, si la lista no cambió, la
   respuesta dice "sin cambios" en vez de traerla (~450 KB menos por
   sincronización con tres temporadas cargadas). */
const API_FIRMAS = 12;
// Una vez por día se manda todo igual, por las dudas: si algo no viajó (un
// reloj del teléfono corrido, por ejemplo), la diferencia no dura más de eso.
const ENVIO_COMPLETO_CADA = 24 * 60 * 60 * 1000;
/* La app guarda solo los últimos renglones de venta: la planilla los tiene
   todos. Sin este tope, una temporada entera viajaría en cada sincronización
   y en cada carga del teléfono. */
const VENTANA_VENTAS = 300;
/* Desde acá el servidor guarda la oferta de cada semana y el stock de otros
   productores (hojas «oferta» y «productores»). Contra uno anterior se
   conservan en el dispositivo y se vuelven a mandar. */
const API_OFERTA = 14;

let sincronizando = false;

/* El botón ▦ de arriba abre bioma-db (20/12), donde están los registros más
   viejos que los que guarda la app. La dirección la manda el servidor al
   sincronizar (el repositorio es público): hasta entonces, no se muestra.
   Si se cambia la URL de sincronización, se borra: puede ser otra planilla. */
const PLANILLA_URL_KEY = 'bioma-planilla-url';
function mostrarBotonPlanilla() {
  const url = localStorage.getItem(PLANILLA_URL_KEY) || '';
  const b = $('#btnPlanilla');
  if (!b) return;
  b.hidden = Acceso.soloVentas() || !/^https:\/\/docs\.google\.com\//.test(url);
  if (!b.hidden) b.href = url;
}
function urlSync() { return localStorage.getItem(SYNC_URL_KEY) || ''; }

async function sincronizar(silencioso) {
  const url = urlSync();
  if (!url || sincronizando) return;
  sincronizando = true;
  setSyncEstado('⟳');

  // Solo se suben los conceptos agregados desde la app ("+ agregar nuevo…").
  // La hoja "conceptos" manda: renombrar, borrar u ordenar ahí se refleja acá.
  const conceptosEnviados = {
    ingresos: [...db.conceptosNuevos.ingresos],
    egresos: [...db.conceptosNuevos.egresos]
  };

  // Cuándo salió el pedido. Lo que se toque mientras viaja no va en él, y la
  // respuesta no lo trae: ver `tocadoEnVuelo` más abajo.
  const enviadoEn = Date.now();
  let quedaAlgoSinSubir = false;

  /* Qué se manda. Antes, todo en cada sincronización: los movimientos y las
     deudas de la temporada, el catálogo y las últimas 300 ventas, cada vez
     más grande. Ahora, si el servidor escribe por cambios, solo lo tocado
     desde la última sincronización que salió bien (`subidoHasta`), más lo
     que la planilla no devolvió la vez pasada (`reenviar`, ver abajo). Las
     tumbas pendientes viajan siempre: son pocas y se van cuando el servidor
     las confirma. */
  const completo = !(db.apiServidor >= API_POR_CAMBIOS) || !db.subidoHasta
    || db.subidoHasta > enviadoEn                        // el reloj volvió atrás
    || enviadoEn - (db.envioCompletoEn || 0) > ENVIO_COMPLETO_CADA;
  const reenviar = new Set(db.reenviar || []);
  const elegir = lista => completo ? lista
    : lista.filter(x => (x.mod || 0) >= db.subidoHasta || reenviar.has(x.id));

  try {
    const res = await fetch(url, {
      method: 'POST',
      // sin Content-Type: evita el preflight CORS que Apps Script no soporta
      // Acceso.cuerpo suma la credencial de este teléfono (21/12, API 16).
      body: JSON.stringify(Acceso.cuerpo({
        action: 'sync',
        // Identifica a esta versión de la app. El servidor solo acepta
        // conceptos de clientes >= 2: los anteriores mandaban su lista
        // entera y reponían lo que se borraba a mano en la planilla.
        cliente: 2,
        movimientos: elegir(db.movimientos),
        deudas: elegir(db.deudas),
        productos: elegir(db.productos),
        ventas: elegir(db.ventas),
        oferta: elegir(db.oferta),
        productores: elegir(db.productores),
        borrados: db.borrados,
        conceptos: conceptosEnviados,
        // Las firmas de lo que ya está en el dispositivo. El envío completo de
        // una vez por día va sin ellas: así también se pide todo de vuelta.
        firmas: !completo && db.apiServidor >= API_FIRMAS ? (db.firmas || {}) : {}
      }))
    });
    const remoto = await res.json();
    /* Sin permiso: se olvida la credencial, nunca lo cargado. Lo que no
       subió sigue en el teléfono y viaja cuando se active un código. */
    if (remoto.sin_permiso) {
      Acceso.olvidar(remoto.error);
      aplicarPermiso();
      setSyncEstado('!');
      if (!silencioso) toast(remoto.error || 'Este teléfono necesita un código');
      return;
    }
    if (remoto.error) throw new Error(remoto.error);

    if (!(remoto.api >= API_MINIMA)) {
      setSyncEstado('!');
      toast('El script de la planilla está desactualizado — datos a salvo');
      return;
    }

    // Lo que el servidor no repitió porque no cambió (ver API_FIRMAS): se
    // queda como está en el dispositivo.
    const igual = new Set(remoto.sinCambios || []);
    const tumbas = new Set((remoto.borrados || []).map(b => b.id));
    const idsRemotos = new Set([
      ...(remoto.movimientos || []).map(x => x.id),
      ...(remoto.deudas || []).map(x => x.id),
      ...(remoto.productos || []).map(x => x.id),
      ...(remoto.ventas || []).map(x => x.id),
      ...(remoto.oferta || []).map(x => x.id),
      ...(remoto.productores || []).map(x => x.id)
    ]);
    const conservar = x => !idsRemotos.has(x.id) && !tumbas.has(x.id);
    /* Lo que el dispositivo tiene y la planilla no devolvió (y no tiene
       tumba): alguien lo borró a mano en la planilla, o nunca llegó. Se
       conserva —nunca se borra por ausencia— y se vuelve a mandar en la
       próxima, que es lo que pasaba antes al mandar todo. Las ventas viejas
       no cuentan: la respuesta trae solo las últimas, y que una más vieja no
       venga no quiere decir que falte. */
    const faltan = [];
    const fechaVentasDesde = (remoto.ventas || []).reduce(
      (m, v) => (!m || String(v.fecha) < m ? String(v.fecha) : m), '');
    const ventaFalta = v => (remoto.ventasTotal || 0) <= VENTANA_VENTAS || String(v.fecha) > fechaVentasDesde;

    /* Lo que se cambió o se borró en el dispositivo MIENTRAS el pedido
       viajaba. La respuesta no lo trae, y reemplazar la lista por la de la
       planilla lo pisaba en silencio: pasó con precios editados de a varios
       (28/09), donde unos quedaban y otros volvían al valor viejo según si se
       habían tocado antes o durante la sincronización. Esos quedan como están
       en el dispositivo y viajan en la sincronización siguiente. */
    const borradosEnVuelo = new Set(db.borrados.filter(b => (b.mod || 0) >= enviadoEn).map(b => b.id));
    const tocadoEnVuelo = lista => new Map(lista.filter(x => (x.mod || 0) >= enviadoEn).map(x => [x.id, x]));
    const unir = (remotos, locales, falta = () => true) => {
      const enVuelo = tocadoEnVuelo(locales);
      if (enVuelo.size || borradosEnVuelo.size) quedaAlgoSinSubir = true;
      const conservados = locales.filter(conservar);
      conservados.filter(falta).forEach(x => faltan.push(x.id));
      return [
        ...remotos.filter(x => !borradosEnVuelo.has(x.id)).map(x => enVuelo.get(x.id) || x),
        ...conservados
      ];
    };

    if (!igual.has('movimientos')) db.movimientos = unir(remoto.movimientos, db.movimientos);
    if (!igual.has('deudas')) db.deudas = unir(remoto.deudas, db.deudas);
    db.deudas.forEach(x => { if (x.estado === 'pagada') x.estado = 'saldada'; });

    // Productos y listas solo si el servidor ya los entiende: contra una
    // versión anterior del script se conserva lo que haya en el dispositivo.
    if (remoto.api >= API_PRODUCTOS) {
      if (!igual.has('productos')) db.productos = unir(remoto.productos || [], db.productos);
      if (remoto.listas && remoto.listas.length) db.listas = remoto.listas;
      if (remoto.categorias && remoto.categorias.length) db.categorias = remoto.categorias;
    }
    if (remoto.api >= API_VENTAS && !igual.has('ventas')) {
      /* La respuesta trae solo las últimas ventas, no todas: lo que falta no
         está borrado, está más atrás en la planilla. Por eso acá no se
         conserva "lo que no vino" salvo que sea más nuevo que la ventana, y
         se recorta al final para que el dispositivo no crezca sin límite. */
      const ventas = unir(remoto.ventas || [], db.ventas, ventaFalta);
      ventas.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) ||
        (a.mod || 0) - (b.mod || 0));
      db.ventas = ventas.slice(-VENTANA_VENTAS);
      db.ventasTotal = remoto.ventasTotal || db.ventas.length;
    }
    /* Oferta y productores: la respuesta trae solo las últimas semanas
       (semanasDesde). Lo más viejo no se reclama ni se guarda acá. */
    if (remoto.api >= API_OFERTA) {
      const desde = String(remoto.semanasDesde || '');
      const reciente = x => String(x.semana || '') >= desde;
      if (!igual.has('oferta')) db.oferta = unir(remoto.oferta || [], db.oferta, reciente).filter(reciente);
      if (!igual.has('productores')) db.productores = unir(remoto.productores || [], db.productores, reciente).filter(reciente);
    } else {
      // El script todavía no las guarda: que sigan esperando para subir.
      [...db.oferta, ...db.productores].forEach(x => faltan.push(x.id));
    }
    /* Las horas son de solo lectura: se cargan en su propia planilla y la
       app solo las muestra. Por eso se reemplazan enteras, sin fusionar. */
    if (Array.isArray(remoto.horas)) db.horas = remoto.horas;
    if (Array.isArray(remoto.horasAnteriores)) db.horasAnteriores = remoto.horasAnteriores;
    if (Array.isArray(remoto.temporadas)) db.temporadas = remoto.temporadas;
    if (remoto.horasAl && remoto.horasAl.cuando) db.horasAl = remoto.horasAl;
    // El equipo de Config (para elegir a quién se le paga). Vacía no pisa:
    // un servidor viejo no la manda y uno nuevo sin importar todavía, tampoco.
    if (Array.isArray(remoto.trabajadores) && remoto.trabajadores.length) {
      db.trabajadores = remoto.trabajadores;
    }

    /* Lo tocado mientras viajaba el pedido, en cualquier lista. Se mira acá
       y no solo al juntar las listas: las que volvieron "sin cambios" no se
       juntan, y sin esto una edición hecha en vuelo quedaba marcada como
       subida (encontrado el 01/10 en las pruebas). */
    if (borradosEnVuelo.size ||
        [db.movimientos, db.deudas, db.productos, db.ventas, db.oferta, db.productores].some(l => l.some(x => (x.mod || 0) >= enviadoEn))) {
      quedaAlgoSinSubir = true;
    }

    adoptarConceptos(remoto, conceptosEnviados);

    db.borrados = db.borrados.filter(b => !tumbas.has(b.id));
    // Si las tumbas volvieron "sin cambios", las que viajaron en este pedido
    // ya están aplicadas: no hace falta volver a mandarlas. Las de después de
    // que salió el pedido siguen esperando.
    if (igual.has('borrados')) db.borrados = db.borrados.filter(b => (b.mod || 0) >= enviadoEn);
    // Qué versión del script respondió: hay campos que solo se pueden editar
    // si la planilla los guarda (ver API_PUBLICO en productos.js).
    db.apiServidor = remoto.api;
    // Quién es este teléfono y qué puede ver: lo dice el servidor cada vez.
    if (remoto.acceso) {
      Acceso.anotar(remoto.acceso);
      Acceso.rechazado = '';
      vaciarLoAjeno();
      aplicarPermiso();
    }
    if (remoto.planilla && !Acceso.soloVentas()) { localStorage.setItem(PLANILLA_URL_KEY, remoto.planilla); mostrarBotonPlanilla(); }
    db.ultimaSync = new Date().toISOString();
    // Hasta acá llegó todo. Lo tocado mientras viajaba el pedido tiene un mod
    // posterior y entra en la próxima.
    if (remoto.api >= API_POR_CAMBIOS) {
      db.subidoHasta = enviadoEn;
      if (completo) db.envioCompletoEn = enviadoEn;
      // (Una lista que volvió "sin cambios" no tenía nada para reenviar: si
      // lo hubiera tenido, el servidor lo habría agregado y la lista habría
      // cambiado.)
      db.reenviar = faltan;
      db.firmas = Object.assign({}, db.firmas, remoto.firmas || {});
    } else {
      db.subidoHasta = 0;
      db.reenviar = [];
      db.firmas = {};
    }
    // Si algo se tocó mientras viajaba el pedido, todavía no está en la
    // planilla: queda marcado y sale otra sincronización enseguida.
    save(!quedaAlgoSinSubir);
    initAll();
    setSyncEstado('✓');
    if (!silencioso) toast('Sincronizado con Drive ✓');
  } catch (e) {
    console.warn('Sync falló:', e);
    setSyncEstado('!');
    if (!silencioso) toast('Sin conexión — los datos quedan guardados en el dispositivo');
  } finally {
    sincronizando = false;
    if (quedaAlgoSinSubir) setTimeout(() => sincronizar(true), 300);
  }
}

/* La hoja "conceptos" manda siempre: lo que diga la planilla es lo que
   ve la app, con su orden y su forma de escribir.

   Antes, si la planilla volvía sin conceptos, la app reponía su lista
   local. Esa "reparación" terminó siendo el problema: reinyectaba la
   lista por defecto del código y devolvía a la vida los conceptos que
   se habían borrado a mano. Ahora la app nunca sube una lista completa;
   solo los conceptos creados con "+ agregar nuevo…". */
function adoptarConceptos(remoto, enviados) {
  const hay = remoto.conceptos &&
    (remoto.conceptos.ingresos.length || remoto.conceptos.egresos.length);
  if (!hay) return; // planilla sin conceptos: se deja como está, no se repone

  db.conceptos = remoto.conceptos;
  db.conceptosNuevos.ingresos = db.conceptosNuevos.ingresos.filter(c => !enviados.ingresos.includes(c));
  db.conceptosNuevos.egresos = db.conceptosNuevos.egresos.filter(c => !enviados.egresos.includes(c));
}

function setSyncEstado(simbolo) {
  const b = $('#btnSync');
  if (!b) return;
  b.dataset.estado = simbolo;
  b.textContent = simbolo === '⟳' ? '⟳' : '↻';
  b.classList.toggle('sync-error', simbolo === '!');
  marcarPendientes();
}

/* Punto naranja sobre el botón ↻ mientras haya cambios que la planilla
   todavía no recibió. Es el aviso que faltaba: un catálogo importado sin
   sincronización configurada parecía guardado y vivía en un solo equipo. */
function marcarPendientes() {
  const b = $('#btnSync');
  if (!b) return;
  const hay = !!db.pendientes && !!urlSync();
  b.classList.toggle('pendiente', hay);
  b.title = hay
    ? 'Hay cambios sin subir a la planilla — tocá para sincronizar'
    : 'Sincronizar con Drive';
}

function actualizarSyncInfo() {
  $('#sync-url').value = urlSync();
  const pend = db.pendientes ? ' · ⚠ hay cambios sin subir' : '';
  $('#sync-status').textContent = urlSync()
    ? (db.ultimaSync
      ? 'Última sincronización: ' + new Date(db.ultimaSync).toLocaleString('es-AR') + pend
      : 'Configurada, aún sin sincronizar')
    : 'Sin configurar — los datos solo viven en este dispositivo';
  marcarPendientes();
  // Sin URL la app parece vacía aunque los datos estén a salvo en la
  // planilla: el aviso evita que se confunda con una pérdida de datos.
  $('#aviso-sync').classList.toggle('hidden', !!urlSync());
  if (typeof pintarAcceso === 'function') pintarAcceso();
}

$('#btnSync').addEventListener('click', () => {
  if (!urlSync()) {
    $('#btnExport').click();
    toast('Configurá primero la URL de sincronización');
    return;
  }
  sincronizar(false);
});

$('#btnSyncSave').addEventListener('click', () => {
  const url = $('#sync-url').value.trim();
  if (url && !url.startsWith('https://script.google.com/')) {
    alert('La URL debe ser la del Web App de Google Apps Script\n(empieza con https://script.google.com/…)');
    return;
  }
  if (url !== urlSync()) { localStorage.removeItem(PLANILLA_URL_KEY); mostrarBotonPlanilla(); }
  if (url) localStorage.setItem(SYNC_URL_KEY, url);
  else localStorage.removeItem(SYNC_URL_KEY);
  actualizarSyncInfo();
  if (url) sincronizar(false);
  else toast('Sincronización desactivada');
});

$('#aviso-sync').addEventListener('click', () => $('#btnExport').click());

/* Arma el enlace de alta para otro teléfono o computadora. Lleva la URL del
   Web App: mientras la entrada sin código esté abierta, alcanza para ver
   todo. Para una persona nueva, mejor el enlace con su código (Ajustes →
   Equipo), que trae las dos cosas. */
$('#btnEnlaceDispositivo').addEventListener('click', async () => {
  const url = urlSync();
  if (!url) { toast('Primero configurá la sincronización acá'); return; }
  const enlace = location.origin + location.pathname + '#sync=' + encodeURIComponent(url);
  try {
    await navigator.clipboard.writeText(enlace);
    toast('Enlace copiado — mandalo solo a quien use la app');
  } catch (e) {
    prompt('Copiá este enlace y abrilo en el otro dispositivo:', enlace);
  }
});

/* Configuración por enlace: abrir la app con
     …/bioma-mov/#sync=<URL del Web App>
   deja la sincronización lista sin tener que tipear la URL larga en el
   teléfono. Sirve para dar de alta un dispositivo nuevo mandando el
   enlace por WhatsApp. El hash no viaja al servidor y se borra apenas
   se usa, para que no quede en la barra de direcciones. */
function configurarDesdeEnlace() {
  const h = location.hash || '';
  /* El enlace de un código (Ajustes → Equipo) trae también «codigo=…»: la
     app se conecta y activa el código de una. Solo «#codigo=…» sirve en un
     teléfono que ya está conectado. */
  let datos;
  try { datos = new URLSearchParams(h.slice(1)); } catch (e) { datos = new URLSearchParams(); }
  const codigo = (datos.get('codigo') || '').trim();
  const limpiarHash = () =>
    history.replaceState(null, '', location.pathname + location.search);
  const i = h.indexOf('sync=');
  if (i < 0) {
    if (codigo && urlSync()) { limpiarHash(); canjearCodigo(codigo); }
    return;
  }

  let url = datos.get('sync') || '';

  if (!url.startsWith('https://script.google.com/')) {
    limpiarHash();
    toast('El enlace no trae una dirección válida');
    return;
  }
  if (url === urlSync()) { limpiarHash(); if (codigo) canjearCodigo(codigo); return; } // ya estaba configurada

  const yaHabia = !!urlSync();
  const msg = yaHabia
    ? 'Este enlace apunta a otra planilla.\n¿Cambiar la sincronización de esta app?'
    : '¿Conectar esta app con la planilla de Bioma?';
  if (confirm(msg)) {
    localStorage.removeItem(PLANILLA_URL_KEY);
    mostrarBotonPlanilla();
    localStorage.setItem(SYNC_URL_KEY, url);
    limpiarHash();
    actualizarSyncInfo();
    if (codigo) canjearCodigo(codigo);
    else sincronizar(false);
  } else {
    limpiarHash();
  }
}

mostrarBotonPlanilla();

/* Pedirle al navegador que no descarte el almacenamiento local: sin esto
   Android puede vaciar la app y perder lo que aún no se sincronizó. */
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then(ok => { if (!ok) navigator.storage.persist(); });
}
