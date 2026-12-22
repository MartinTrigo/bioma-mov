/* ============================================================
   Acceso: un código por persona (21/12, API 16).

   Hasta acá la dirección del servicio era la contraseña de toda la
   economía. Ahora, como en AMA Producción: cada persona canjea UNA VEZ un
   código y su teléfono guarda una credencial larga al azar. Cada pedido
   viaja con ella; la planilla guarda solo su huella.

   El permiso es de la persona y lo dice el servidor en cada respuesta
   (`acceso`): Administración ve todo; Comercialización, solo el área Ventas
   (Productos, Stock y Oferta). El servidor ya recorta lo que manda: esconder
   las pestañas acá es para que la pantalla no quede vacía, no la seguridad.

   Mientras la entrada sin código siga abierta, un teléfono sin credencial
   anda como antes (con todo). Se cierra desde Ajustes → Equipo.
   ============================================================ */

const Acceso = (() => {
  const LS = {
    dispositivo: 'bioma_dispositivo',
    credencial: 'bioma_credencial',
    persona: 'bioma_persona',
    permiso: 'bioma_permiso',
    abierta: 'bioma_entrada_abierta'
  };
  const leer = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const escribir = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} };

  // Identificador de este teléfono: se crea una vez y no cambia.
  function dispositivo() {
    let id = leer(LS.dispositivo);
    if (!id) {
      id = 'd-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
      escribir(LS.dispositivo, id);
    }
    return id;
  }
  const credencial = () => leer(LS.credencial);
  const persona = () => leer(LS.persona);
  // Sin dato (un teléfono de antes, con la entrada abierta) es Administración.
  const permiso = () => leer(LS.permiso) || 'administracion';
  const soloVentas = () => permiso() === 'comercializacion';
  const esAdmin = () => permiso() === 'administracion';
  const entradaAbierta = () => leer(LS.abierta) !== 'no';

  // Lo que hay que agregar a cada pedido al servidor.
  const cuerpo = obj => Object.assign({}, obj, { credencial: credencial(), dispositivo: dispositivo() });

  // Lo que dice el servidor de quién es este teléfono (viaja en cada sincronización).
  function anotar(a) {
    if (!a) return;
    escribir(LS.permiso, a.permiso || '');
    if (a.persona) escribir(LS.persona, a.persona);
    escribir(LS.abierta, a.abierta === false ? 'no' : '');
  }
  function guardarCanje(r) {
    escribir(LS.credencial, r.credencial);
    escribir(LS.persona, r.persona || '');
    escribir(LS.permiso, r.permiso || '');
    if (r.abierta === false) escribir(LS.abierta, 'no');
  }
  /* El servidor dijo que este teléfono no tiene permiso: se olvida la
     credencial y el permiso, NUNCA los datos cargados. */
  function olvidar(motivo) {
    escribir(LS.credencial, '');
    escribir(LS.permiso, '');
    escribir(LS.abierta, 'no');
    Acceso.rechazado = motivo || 'Este teléfono necesita un código.';
  }

  return { dispositivo, credencial, persona, permiso, soloVentas, esAdmin, entradaAbierta,
           cuerpo, anotar, guardarCanje, olvidar, rechazado: '' };
})();

const NOMBRE_PERMISO = { administracion: 'Administración', comercializacion: 'Comercialización' };

/* Un pedido al servicio que no es la sincronización (equipo, canje). Devuelve
   la respuesta leída o tira un error con algo que se pueda mostrar. */
async function pedirAlServicio(obj) {
  const url = urlSync();
  if (!url) throw new Error('Primero configurá la sincronización.');
  let texto;
  try {
    const res = await fetch(url, { method: 'POST', body: JSON.stringify(Acceso.cuerpo(obj)) });
    texto = await res.text();
  } catch (e) { throw new Error('Sin conexión.'); }
  let r;
  try { r = JSON.parse(texto); } catch (e) { throw new Error('bioma-db no respondió como se esperaba.'); }
  if (!(r.api >= API_ACCESO)) throw new Error('Falta implementar la nueva versión del script de bioma-db.');
  if (r.sin_permiso) { Acceso.olvidar(r.error); aplicarPermiso(); }
  if (!r.ok && r.error) throw new Error(r.error);
  return r;
}
const API_ACCESO = 16;

/* Canjear un código: queda la credencial y se sincroniza todo de nuevo (con
   otro permiso puede cambiar qué listas le tocan). */
async function canjearCodigo(codigo) {
  codigo = String(codigo || '').trim().toUpperCase();
  if (!codigo) { toast('Escribí el código'); return false; }
  try {
    const r = await pedirAlServicio({ action: 'canjear', codigo });
    Acceso.guardarCanje(r);
    Acceso.rechazado = '';
    db.firmas = {};
    db.subidoHasta = 0;
    save(true);
    aplicarPermiso();
    toast(`Listo, ${r.persona}: este teléfono quedó activado (${NOMBRE_PERMISO[r.permiso] || r.permiso})`);
    sincronizar(true);
    return true;
  } catch (e) {
    toast(e.message);
    return false;
  }
}

/* Lo que se ve según el permiso. Comercialización tiene solo el área
   Ventas: Contabilidad desaparece del menú y el botón de la planilla
   también (no tiene acceso a bioma-db en Drive). */
function aplicarPermiso() {
  const soloVentas = Acceso.soloVentas();
  document.documentElement.dataset.permiso = Acceso.permiso();
  const opConta = document.querySelector('.area-op[data-area="contabilidad"]');
  if (opConta) opConta.hidden = soloVentas;
  if (soloVentas && document.documentElement.dataset.area !== 'ventas' && typeof elegirArea === 'function') {
    elegirArea('ventas');
  }
  const bp = $('#btnPlanilla');
  if (bp && soloVentas) bp.hidden = true;
  // El aviso de arriba: falta el código (o se cayó).
  const av = $('#aviso-acceso');
  if (av) {
    const falta = !!urlSync() && !Acceso.credencial() && !Acceso.entradaAbierta();
    av.classList.toggle('hidden', !falta);
    av.textContent = '🔑 ' + (Acceso.rechazado || 'Este teléfono necesita un código') + ' — tocá acá para activarlo';
  }
  if (typeof pintarAcceso === 'function') pintarAcceso();
}

/* Comercialización no tiene por qué guardar movimientos, sueldos ni deudas
   en su teléfono (por ejemplo, si antes entraba con la dirección sola). */
function vaciarLoAjeno() {
  if (!Acceso.soloVentas()) return;
  db.movimientos = [];
  db.deudas = [];
  db.ventas = [];
  db.horas = [];
  db.horasAnteriores = [];
  db.temporadas = [];
  db.trabajadores = [];
  db.horasAl = null;
}
