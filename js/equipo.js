/* ============================================================
   Ajustes → Acceso y Equipo (21/12, API 16).

   · Cualquiera: ve quién es este teléfono y activa un código.
   · Administración: «Equipo y códigos». Quién entra y con qué permiso,
     códigos nuevos (con un enlace que trae la dirección y el código juntos),
     bajas, y cerrar la entrada sin código cuando todos activaron el suyo.
   Todo lo decide el servidor: acá solo se pide y se muestra.
   ============================================================ */

let equipoDatos = null;
let equipoCargando = false;
let codigoRecien = null;   // el último código creado: se muestra con su enlace

function pintarAcceso() {
  const est = $('#acceso-estado');
  if (!est) return;
  const cred = !!Acceso.credencial();
  const nombre = NOMBRE_PERMISO[Acceso.permiso()] || Acceso.permiso();
  if (!urlSync()) est.textContent = 'Primero conectá la sincronización (abajo).';
  else if (cred) est.textContent = `Este teléfono es de ${Acceso.persona() || '—'} · ${nombre}.`;
  else if (Acceso.entradaAbierta()) {
    est.textContent = 'Este teléfono entra sin código (la entrada sin código todavía está abierta). ' +
      'Cuando te den tu código, activalo acá.';
  } else est.textContent = Acceso.rechazado || 'Este teléfono necesita un código para ver los datos.';
  $('#acceso-canje').hidden = !urlSync() || cred;
  $('#equipo-bloque').hidden = !urlSync() || !Acceso.esAdmin();
  if (typeof pintarBotonCategorias === 'function') pintarBotonCategorias();
  if ($('#equipo-bloque').hidden) $('#equipo-panel').hidden = true;
}

$('#btnCanjear').addEventListener('click', async () => {
  const b = $('#btnCanjear');
  b.disabled = true;
  const ok = await canjearCodigo($('#acceso-codigo').value);
  b.disabled = false;
  if (ok) { $('#acceso-codigo').value = ''; pintarAcceso(); }
});
$('#aviso-acceso').addEventListener('click', () => { $('#btnExport').click(); $('#acceso-codigo').focus(); });

$('#btnEquipo').addEventListener('click', () => {
  const p = $('#equipo-panel');
  p.hidden = !p.hidden;
  if (!p.hidden) traerEquipo();
});

async function traerEquipo() {
  if (equipoCargando) return;
  equipoCargando = true;
  pintarEquipo('Cargando…');
  try {
    equipoDatos = await pedirAlServicio({ action: 'equipo', que: 'ver' });
    if (equipoDatos.acceso) Acceso.anotar(equipoDatos.acceso);
    pintarEquipo();
  } catch (e) {
    pintarEquipo(e.message);
  } finally {
    equipoCargando = false;
  }
}

async function cambiarEquipo(pedido, aviso) {
  try {
    const r = await pedirAlServicio(Object.assign({ action: 'equipo' }, pedido));
    equipoDatos = r;
    if (r.acceso) Acceso.anotar(r.acceso);
    if (r.codigo) codigoRecien = { codigo: r.codigo, nombre: r.nombre, permiso: r.permiso };
    if (aviso) toast(aviso);
    aplicarPermiso();
    pintarEquipo();
  } catch (e) {
    toast(e.message);
  }
}

// El enlace que se manda: conecta la app y activa el código de una.
function enlaceDeCodigo(codigo) {
  return location.origin + location.pathname + '#sync=' + encodeURIComponent(urlSync()) +
    '&codigo=' + encodeURIComponent(codigo);
}
async function copiarEnlace(codigo, nombre) {
  const enlace = enlaceDeCodigo(codigo);
  const texto = `${nombre ? nombre + ', este' : 'Este'} es tu acceso a AMA Economía. Abrilo en tu teléfono: ${enlace}\n` +
    `(Si te pide el código: ${codigo}. Sirve una sola vez.)`;
  try {
    await navigator.clipboard.writeText(texto);
    toast('Copiado — mandalo solo a esa persona');
  } catch (e) {
    prompt('Copiá esto y mandáselo:', texto);
  }
}

function hace(iso) {
  if (!iso) return 'nunca';
  const d = new Date(iso);
  const dias = Math.floor((Date.now() - d.getTime()) / 864e5);
  return dias <= 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`;
}

function pintarEquipo(mensaje) {
  const p = $('#equipo-panel');
  if (!p) return;
  if (mensaje) { p.innerHTML = `<p class="hint">${esc(mensaje)}</p>`; return; }
  const d = equipoDatos;
  if (!d) { p.innerHTML = ''; return; }
  const permisos = d.permisos || NOMBRE_PERMISO;
  const opciones = sel => Object.keys(permisos).map(k =>
    `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(permisos[k])}</option>`).join('');
  const yo = (d.acceso && d.acceso.persona) || '';
  const abierta = !d.acceso || d.acceso.abierta;

  const recien = codigoRecien ? `
    <div class="eq-recien">
      <b>Código para ${esc(codigoRecien.nombre)}: ${esc(codigoRecien.codigo)}</b>
      <span class="hint">${esc(permisos[codigoRecien.permiso] || '')} · sirve una sola vez</span>
      <button class="btn" data-copiar="${esc(codigoRecien.codigo)}" data-nombre="${esc(codigoRecien.nombre)}">Copiar enlace para mandar</button>
    </div>` : '';

  const personas = (d.equipo || []).map(m => {
    const soyYo = m.nombre === yo;
    return `<div class="eq-persona${m.activo ? '' : ' baja'}">
      <div class="eq-nombre"><b>${esc(m.nombre)}</b>${soyYo ? ' <span class="hint">(vos)</span>' : ''}
        <span class="hint">${m.activo
          ? `${m.telefonos} teléfono${m.telefonos === 1 ? '' : 's'} · ${hace(m.ultima)}`
          : 'dado de baja'}</span></div>
      ${m.activo ? `
        <select data-permiso="${esc(m.nombre)}"${soyYo ? ' disabled' : ''}>${opciones(m.permiso)}</select>
        <div class="eq-acciones">
          <button class="btn-chico" data-codigo="${esc(m.nombre)}">Código nuevo</button>
          ${soyYo ? '' : `<button class="btn-chico peligro" data-baja="${esc(m.nombre)}">Dar de baja</button>`}
        </div>` : `
        <div class="eq-acciones"><button class="btn-chico" data-reactivar="${esc(m.nombre)}">Reactivar</button></div>`}
    </div>`;
  }).join('') || '<p class="hint">Todavía no hay nadie. Empezá por vos: creá tu código de Administración.</p>';

  const libres = (d.invitaciones || []).map(i => `
    <div class="eq-codigo"><span><b>${esc(i.codigo)}</b> · ${esc(i.para)}</span>
      <span><button class="btn-chico" data-copiar="${esc(i.codigo)}" data-nombre="${esc(i.para)}">Enlace</button>
      <button class="btn-chico peligro" data-anular="${esc(i.codigo)}">Anular</button></span></div>`).join('');

  p.innerHTML = `
    ${recien}
    <h3 class="eq-tit">Equipo</h3>
    ${personas}
    <h3 class="eq-tit">Código para alguien nuevo</h3>
    <div class="eq-nuevo">
      <input type="text" id="eq-nombre" placeholder="Nombre (como figura en las horas)" autocomplete="off">
      <select id="eq-permiso">${opciones('comercializacion')}</select>
      <button class="btn" id="btnEqInvitar">Crear código</button>
    </div>
    <p class="hint">Administración ve y carga todo. Comercialización ve solo Productos, Stock y Oferta:
      no recibe ingresos, egresos, sueldos, pagos ni deudas.</p>
    ${libres ? `<h3 class="eq-tit">Códigos sin usar</h3>${libres}` : ''}
    <h3 class="eq-tit">Entrada sin código</h3>
    <p class="hint">${abierta
      ? 'Abierta: un teléfono con la dirección y sin código todavía ve todo, como antes. Cerrala cuando todos hayan activado el suyo.'
      : 'Cerrada: sin código no se ve nada.'}</p>
    <button class="btn ${abierta ? '' : 'btn-sec'}" id="btnEqEntrada">${abierta ? 'Cerrar la entrada sin código' : 'Volver a abrirla'}</button>
    ${abierta && !Acceso.credencial()
      ? '<p class="hint">Para cerrarla, primero activá en este teléfono tu propio código de Administración.</p>' : ''}`;

  p.querySelectorAll('[data-copiar]').forEach(b => b.onclick = () => copiarEnlace(b.dataset.copiar, b.dataset.nombre));
  p.querySelectorAll('[data-codigo]').forEach(b => b.onclick = () =>
    cambiarEquipo({ que: 'invitar', nombre: b.dataset.codigo }, 'Código creado'));
  p.querySelectorAll('[data-permiso]').forEach(s => s.onchange = () =>
    cambiarEquipo({ que: 'permiso', nombre: s.dataset.permiso, permiso: s.value }, 'Permiso cambiado'));
  p.querySelectorAll('[data-baja]').forEach(b => b.onclick = () => {
    if (!confirm(`¿Dar de baja a ${b.dataset.baja}? Sus teléfonos dejan de entrar en el acto y sus códigos sin usar se anulan.`)) return;
    cambiarEquipo({ que: 'baja', nombre: b.dataset.baja }, 'Dado de baja');
  });
  p.querySelectorAll('[data-reactivar]').forEach(b => b.onclick = () =>
    cambiarEquipo({ que: 'reactivar', nombre: b.dataset.reactivar }, 'Reactivado: ahora necesita un código nuevo'));
  p.querySelectorAll('[data-anular]').forEach(b => b.onclick = () =>
    cambiarEquipo({ que: 'anular', codigo: b.dataset.anular }, 'Código anulado'));
  $('#btnEqInvitar').onclick = () => {
    const nombre = $('#eq-nombre').value.trim();
    if (!nombre) { toast('Escribí el nombre'); return; }
    cambiarEquipo({ que: 'invitar', nombre, permiso: $('#eq-permiso').value }, 'Código creado');
  };
  $('#btnEqEntrada').onclick = () => {
    if (abierta && !confirm('¿Cerrar la entrada sin código? Desde ahora, un teléfono sin código activado no ve nada.')) return;
    cambiarEquipo({ que: 'entrada', cerrar: abierta }, abierta ? 'Entrada sin código cerrada' : 'Entrada sin código abierta');
  };
}

aplicarPermiso();
