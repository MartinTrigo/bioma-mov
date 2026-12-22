/* ============================================================
   Semana: lo que hay para vender esta semana (Fase 4.7, etapa 1 · 31/10).

   El viernes se releva el stock y el sábado se arma la oferta. Esta pestaña
   junta lo del viernes, que viene de dos lados:
   · TICA: el stock relevado en AMA Producción (lo propio, lo que puede sobrar).
   · PROVEEDORES: lo que Nati anotó en su planilla, proveedor por proveedor.
     Es un TOPE para publicar: el miércoles se les pide solo lo vendido.

   Los dos los trae el script de bioma-db (action 'semana'), de servidor a
   servidor: el navegador no ve ni la clave de AMA ni la planilla de Nati.
   Esta app pone los PRECIOS de venta (hoja productos, lista elegida). Nada se
   guarda en la planilla: se cruza al mirar, como la Proyección.

   Las etapas siguientes (armar el bolsón, repartir por punto de venta) salen
   de esta misma lista. Ver PLAN.md, Fase 4.7.
   ============================================================ */

const SEMANA_KEY = 'bioma-semana';           // lo último que llegó, para mirarlo sin señal
const SEMANA_LISTA_KEY = 'bioma-semana-lista';
const API_SEMANA = 13;

let semanaDatos = leerSemanaGuardada();
let semanaPedida = false;
let semanaError = '';
let semanaCargando = false;

function leerSemanaGuardada() {
  try { return JSON.parse(localStorage.getItem(SEMANA_KEY) || 'null'); }
  catch (e) { return null; }
}

function entrarSemana() {
  renderSemana();
  if (!semanaPedida) traerSemana(false);
}

async function traerSemana(refrescar, semana) {
  const url = urlSync();
  if (!url || semanaCargando) return;
  semanaPedida = true;
  semanaCargando = true;
  semanaError = '';
  renderSemana();
  try {
    let texto;
    try {
      const res = await fetch(url, {
        method: 'POST',
        // sin Content-Type: evita el preflight CORS que Apps Script no soporta
        body: JSON.stringify(Acceso.cuerpo({ action: 'semana', semana: semana || '', refrescar: !!refrescar }))
      });
      texto = await res.text();
    } catch (e) {
      semanaError = 'Sin conexión: se muestra lo último que llegó.';
      return;
    }
    let r;
    try { r = JSON.parse(texto); } catch (e) {
      semanaError = 'bioma-db no devolvió el stock de la semana.';
      return;
    }
    if (!(r.api >= API_SEMANA)) {
      semanaError = 'El script de bioma-db todavía no sabe traer el stock de la semana: ' +
        'falta implementar su nueva versión.';
    } else if (r.error) {
      semanaError = r.error;
    } else {
      semanaDatos = { r, traida: new Date().toISOString() };
      try { localStorage.setItem(SEMANA_KEY, JSON.stringify(semanaDatos)); } catch (e) {}
    }
  } catch (e) {
    semanaError = 'Error al leer el stock: ' + (e && e.message || e);
  } finally {
    semanaCargando = false;
    renderSemana();
  }
}

/* ================= Cuentas ================= */

// El viernes de un día: de sábado a miércoles el anterior, el jueves el que viene
// (la misma regla que la planilla de Nati).
function viernesDe(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const f = new Date(a, m - 1, d, 12);
  f.setDate(f.getDate() + { 5: 0, 6: -1, 0: -2, 1: -3, 2: -4, 3: -5, 4: 1 }[f.getDay()]);
  return isoDe(f);
}
function isoDe(f) {
  return f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0') + '-' + String(f.getDate()).padStart(2, '0');
}
function masDias(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  return isoDe(new Date(a, m - 1, d + n, 12));
}
const diaCorto = iso => { const [, m, d] = iso.split('-'); return `${Number(d)}/${Number(m)}`; };

// Cuántos kg es UNA unidad de lo que ofrece un proveedor ("600 g" → 0,6).
function kgDeOferta(x) {
  const u = clave(x.unidad), p = num(x.presentacion) || 1;
  if (u === 'kg') return p;
  if (u === 'g') return p / 1000;
  return null;
}
const SE_CUENTA = ['u', 'unidad', 'atado', 'frasco', 'maple', 'pieza', 'sobre', 'bandeja',
  'docena', 'pack', 'botella', 'bolsa'];

/* A cuánto se vende UNA unidad de lo ofrecido, con la lista elegida. Por kg si
   los dos lados dicen su peso; si no, por unidad cuando los dos se cuentan
   (un maple es un maple). Si no hay manera honesta de compararlos, null. */
function ventaPorUnidad(x, prod, lista) {
  if (!prod) return null;
  const kg = kgDeOferta(x);
  const pk = precioPorKg(prod, lista);
  if (kg && pk.valor) return kg * pk.valor;
  if (SE_CUENTA.includes(clave(x.unidad)) && (num(x.presentacion) || 1) === 1 &&
      clave(prod.unidad) !== 'kg' && precioDe(prod, lista) > 0) return precioDe(prod, lista);
  return null;
}

function porUnidadTexto(x) {
  const p = num(x.presentacion) || 1, u = x.unidad || 'u';
  if (p === 1) return u === 'u' ? 'unidad' : u;
  return `${String(p).replace('.', ',')} ${u}`;
}

/* Tica: los registros vienen por lugar (bancal, cámara); para planificar
   sirve por cultivo. Se suma por cultivo + variedad. */
function ticaPorCultivo(tica, jueves) {
  const grupos = {};
  (tica && tica.vigente || []).forEach(o => {
    const k = clave(o.cultivo) + '|' + clave(o.variedad);
    const g = grupos[k] || (grupos[k] = { cultivo: o.cultivo, variedad: o.variedad || '', kg: 0,
      unidades: {}, lugares: 0, disponible: o.disponible || o.fecha, sinKg: false, tipo: o.tipo || '',
      detalle: {} });
    g.lugares++;
    /* Cómo se relevó, tal cual (28/11): "40 atados de 350 g", no solo los kg.
       Se suma por formato y peso por unidad: dos bancales con atados del mismo
       peso dan una sola línea; con pesos distintos, una cada uno. */
    const sinCantidad = !(num(o.cantidad) > 0) && num(o.kg) > 0;   // solo los kg: una línea en kg
    if (num(o.cantidad) > 0 || sinCantidad) {
      const f = sinCantidad ? 'kg' : (o.formato || 'unidad'), peso = sinCantidad ? 0 : num(o.peso_unidad) || 0;
      const d = g.detalle[clave(f) + '|' + peso] || (g.detalle[clave(f) + '|' + peso] = { formato: f, peso, cantidad: 0 });
      d.cantidad += sinCantidad ? num(o.kg) : num(o.cantidad);
    }
    if (num(o.kg) > 0) g.kg += num(o.kg);
    else if (num(o.cantidad) > 0) {
      g.sinKg = true;
      g.unidades[o.formato || 'u'] = (g.unidades[o.formato || 'u'] || 0) + num(o.cantidad);
    }
    if ((o.disponible || '') < g.disponible) g.disponible = o.disponible;
  });
  return Object.values(grupos).map(g => ({ ...g, ahora: !jueves || g.disponible <= jueves }));
}

// "atado" → "atados", "unidad" → "unidades"; uno solo queda en singular.
function plural(palabra, n) {
  if (n === 1 || !palabra || /s$/i.test(palabra) || clave(palabra) === 'kg') return palabra;
  return /[aeiouáéíóú]$/i.test(palabra) ? palabra + 's' : palabra + 'es';
}
// 0,35 → "350 g"; 1,5 → "1,5 kg".
function pesoTexto(kg) {
  return kg < 1 ? `${Math.round(kg * 1000)} g`
    : `${kg.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg`;
}
// Las líneas de "Hay" de un cultivo: cómo se relevó y, si se sabe, los kg.
function hayTexto(g) {
  const cant = n => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
  const detalle = Object.values(g.detalle).sort((a, b) => b.cantidad - a.cantidad);
  const lineas = detalle.map(d => clave(d.formato) === 'kg' ? `${cant(d.cantidad)} kg`
    : `${cant(d.cantidad)} ${esc(plural(d.formato, d.cantidad))}${d.peso ? ` <small class="en-linea">de ${pesoTexto(d.peso)}</small>` : ''}`);
  const kgTotal = g.kg.toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' kg';
  // El total en kg, si hay algo contado (atados, unidades) que se pueda pasar a kg.
  if (g.kg && detalle.some(d => clave(d.formato) !== 'kg')) lineas.push(`<small>= ${kgTotal}</small>`);
  if (!lineas.length && g.kg) lineas.push(kgTotal);
  return lineas.join('<br>');
}

// Lo mismo que hayTexto, sin HTML: para el texto, la imagen y la planilla.
function hayPlano(g) {
  const cant = n => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
  const partes = Object.values(g.detalle).sort((a, b) => b.cantidad - a.cantidad)
    .map(d => clave(d.formato) === 'kg' ? `${cant(d.cantidad)} kg`
      : `${cant(d.cantidad)} ${plural(d.formato, d.cantidad)}${d.peso ? ` de ${pesoTexto(d.peso)}` : ''}`);
  const kgTotal = g.kg.toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' kg';
  if (!partes.length) return g.kg ? kgTotal : '';
  const contado = Object.values(g.detalle).some(d => clave(d.formato) !== 'kg');
  return partes.join(' + ') + (g.kg && contado ? ` (${kgTotal})` : '');
}

/* Los grupos en que se muestra lo de Tica (28/11), en este orden. Manda el
   tipo que se eligió al relevar en AMA Producción (Fruta, Elaborado,
   Plantines); si es "En campo", "Cosechado" u "Otro", la categoría del
   catálogo de acá; y si el producto no está en el catálogo, Verduras. */
const GRUPOS_SEMANA = ['Verduras', 'Frutas', 'Almacén', 'Plantines', 'Otros'];
const GRUPO_DE_TIPO = { fruta: 'Frutas', elaborado: 'Almacén', plantines: 'Plantines' };
const GRUPO_DE_CATEGORIA = { hortaliza: 'Verduras', fruta: 'Frutas', congelado: 'Almacén',
  elaborado: 'Almacén', animal: 'Almacén', bioinsumo: 'Almacén', 'bolsón': 'Otros', otro: 'Otros' };

function grupoDeStock(g) {
  if (GRUPO_DE_TIPO[clave(g.tipo)]) return GRUPO_DE_TIPO[clave(g.tipo)];
  if (/^plant[ií]n/i.test(g.cultivo || '')) return 'Plantines';
  if (g.producto) return GRUPO_DE_CATEGORIA[categoriaDe(g.producto)] || 'Otros';
  return 'Verduras';
}

/* ================= Dibujo ================= */

// La semana que se está mirando: la del relevamiento traído, o la de hoy.
function semanaDeStock() {
  const prov = semanaDatos && semanaDatos.r && semanaDatos.r.proveedores;
  return (prov && prov.semana) || viernesDe(hoy());
}

function renderSemana() {
  const cont = $('#semana-contenido');
  if (!cont) return;
  renderProductores();
  if (typeof alCambiarStock === 'function') alCambiarStock();
  const selLista = $('#semana-lista');
  if (!selLista.options.length) {
    selLista.innerHTML = db.listas.map(l => `<option value="${esc(l.clave)}">${esc(l.nombre)}</option>`).join('');
    let guardada = '';
    try { guardada = localStorage.getItem(SEMANA_LISTA_KEY) || ''; } catch (e) {}
    const bari = db.listas.find(l => /bari/i.test(l.clave + l.nombre));
    selLista.value = db.listas.some(l => l.clave === guardada) ? guardada : (bari ? bari.clave : 'chacra');
  }
  const lista = selLista.value || 'chacra';

  const r = semanaDatos && semanaDatos.r;
  const prov = r && r.proveedores;
  const semana = (prov && prov.semana) || viernesDe(hoy());
  const jueves = masDias(semana, 6);

  // Selector de semana: las que tienen algo cargado.
  const selSem = $('#semana-semana');
  const semanas = (prov && prov.semanas && prov.semanas.length) ? prov.semanas : [semana];
  selSem.innerHTML = semanas.map(s => `<option value="${s}">viernes ${diaCorto(s)}</option>`).join('');
  selSem.value = semana;

  const estado = $('#semana-estado');
  estado.textContent = semanaCargando ? 'Pidiendo el stock de la semana…'
    : semanaError ? semanaError
    : r ? `Para la tienda del lunes ${diaCorto(masDias(semana, 3))} · entrega el jueves ${diaCorto(jueves)} · traído el ` +
          new Date(semanaDatos.traida).toLocaleString('es-AR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
    : (urlSync() ? '' : 'Configurá la sincronización para traer el stock.');
  estado.classList.toggle('alerta', !!semanaError);

  if (!r) {
    cont.innerHTML = semanaCargando ? '' : '<p class="empty">Todavía no llegó el stock de la semana.</p>';
    return;
  }

  const kg = n => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 1 });
  const cant = n => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });

  /* ---- Tica ---- */
  let ticaHtml, ticaVenta = 0, ticaKg = 0;
  stockCompartible = null;
  if (r.ticaError) {
    ticaHtml = `<p class="hint alerta">${esc(r.ticaError)}</p>`;
  } else {
    const filas = ticaPorCultivo(r.tica, jueves).map(g => {
      const p = productoParaCultivo(g.cultivo);
      const pk = precioPorKg(p, lista);
      /* Línea por línea de lo relevado: lo que tiene kg, por su precio por kg;
         lo contado sin kg (o sin precio por kg), por unidad si el producto se
         vende así. Antes, una lechuga relevada en unidades con peso quedaba
         sin precio cuando el catálogo la vende por unidad sin decir su peso. */
      let venta = 0;
      Object.values(g.detalle).forEach(d => {
        const kgLinea = clave(d.formato) === 'kg' ? d.cantidad : d.peso * d.cantidad;
        if (kgLinea && pk.valor) venta += kgLinea * pk.valor;
        else if (clave(d.formato) !== 'kg' && p && clave(p.unidad) !== 'kg') venta += d.cantidad * precioDe(p, lista);
      });
      const fila = { ...g, producto: p, venta: Math.round(venta), motivo: p ? '' : 'no está en Productos' };
      fila.grupo = grupoDeStock(fila);
      return fila;
    }).sort((a, b) => (b.venta - a.venta) || (b.kg - a.kg) || String(a.cultivo).localeCompare(b.cultivo, 'es'));
    const ahora = filas.filter(f => f.ahora), despues = filas.filter(f => !f.ahora);
    ticaVenta = ahora.reduce((a, f) => a + f.venta, 0);
    ticaKg = ahora.reduce((a, f) => a + f.kg, 0);
    // Lo que se comparte (texto, imagen, planilla): lo listo para el jueves, como en pantalla.
    stockCompartible = {
      semana, jueves, lista: listaPorClave(lista).nombre, venta: ticaVenta, kg: ticaKg,
      grupos: GRUPOS_SEMANA.map(nombre => {
        const del = ahora.filter(f => f.grupo === nombre);
        return {
          nombre, kg: del.reduce((a, f) => a + f.kg, 0), venta: del.reduce((a, f) => a + f.venta, 0),
          items: del.map(f => ({ cultivo: f.cultivo, variedad: f.variedad, hay: hayPlano(f), kg: f.kg,
            venta: f.venta, desde: f.disponible > semana ? f.disponible : '' }))
        };
      }).filter(g => g.items.length)
    };
    const renglon = f => `<tr class="${f.venta ? '' : 'sin-precio'}">
        <td><b>${esc(f.cultivo)}</b>${f.variedad ? ` <small class="en-linea">${esc(f.variedad)}</small>` : ''}
          <small>${f.lugares} ${f.lugares === 1 ? 'lugar' : 'lugares'}${f.disponible > semana ? ` · desde el ${diaCorto(f.disponible)}` : ''}</small>
          ${f.motivo ? `<small class="motivo">${esc(f.motivo)}</small>` : ''}</td>
        <td class="n">${hayTexto(f)}</td>
        <td class="n"><b>${f.venta ? fmt(f.venta) : '—'}</b></td>
      </tr>`;
    /* Un bloque por grupo (Verduras, Frutas, Almacén…), con su subtotal. Cada
       grupo es su propia tabla (20/12): en la computadora van uno al lado del
       otro (.sem-grupos); en el celular, uno debajo del otro, como antes. */
    const cabTica = '<thead><tr><th>Cultivo</th><th class="n">Hay</th><th class="n">Venta posible</th></tr></thead>';
    const porGrupo = lista => GRUPOS_SEMANA.map(nombre => {
      const del = lista.filter(f => f.grupo === nombre);
      if (!del.length) return '';
      const kgG = del.reduce((a, f) => a + f.kg, 0), ventaG = del.reduce((a, f) => a + f.venta, 0);
      return `<div class="proy-scroll"><table class="proy-tabla">${cabTica}<tbody><tr class="sem-grupo"><td><b>${nombre}</b> <small class="en-linea">${del.length}</small></td>
          <td class="n">${kgG ? kg(kgG) + ' kg' : ''}</td><td class="n"><b>${ventaG ? fmt(ventaG) : ''}</b></td></tr>
        ${del.map(renglon).join('')}</tbody></table></div>`;
    }).join('');
    ticaHtml = filas.length ? `
      <div class="sem-grupos">${porGrupo(ahora) || '<p class="empty">Nada listo para esta semana.</p>'}</div>
      ${despues.length ? `<details class="sem-despues"><summary>${despues.length} cultivo(s) todavía no están para el jueves ${diaCorto(jueves)}</summary>
        <div class="sem-grupos">${porGrupo(despues)}</div></details>` : ''}`
      : '<p class="empty">AMA Producción no tiene stock relevado de Tica.</p>';
  }

  /* ---- Proveedores ---- */
  let provHtml, provVenta = 0, provCosto = 0, ofrecidos = 0, consultados = 0, total = 0, faltan = [];
  if (r.proveedoresError) {
    provHtml = `<p class="hint alerta">${esc(r.proveedoresError)}</p>`;
  } else {
    total = prov.proveedores.length;
    consultados = prov.proveedores.filter(p => p.estado || p.productos.length).length;
    faltan = prov.sinConsultar || [];
    const bloques = prov.proveedores.filter(p => p.estado || p.productos.length).map(p => {
      const filas = p.productos.map(x => {
        const prod = productoParaCultivo(x.producto);
        const vu = ventaPorUnidad(x, prod, lista);
        const costo = num(x.precio) * x.cantidad;
        const venta = vu ? Math.round(vu * x.cantidad) : 0;
        ofrecidos++;
        provCosto += costo;
        if (venta) provVenta += venta;
        const margen = venta && num(x.precio) ? Math.round(100 * (vu - num(x.precio)) / vu) : null;
        const motivo = !prod ? 'no está en Productos'
          : !vu ? 'no se puede pasar a la presentación del catálogo' : '';
        return `<tr class="${venta ? '' : 'sin-precio'}">
          <td><b>${esc(x.producto)}</b><small>${cant(x.cantidad)} × ${esc(porUnidadTexto(x))}${
            x.precio !== '' ? ` · le pagamos ${fmt(x.precio)}` : ''}</small>
            ${motivo ? `<small class="motivo">${esc(motivo)}</small>` : ''}</td>
          <td class="n">${vu ? fmt(Math.round(vu)) : '—'}</td>
          <td class="n ${margen != null && margen < 20 ? 'sem-bajo' : ''}">${margen != null ? margen + '%' : '—'}</td>
          <td class="n"><b>${venta ? fmt(venta) : '—'}</b></td>
        </tr>`;
      }).join('');
      const chip = p.estado === 'no ofrece' ? '<span class="sem-chip nada">no ofrece</span>'
        : '<span class="sem-chip listo">ofrece</span>';
      return `<tbody class="sem-prov">
        <tr class="sem-prov-cab"><td colspan="4"><b>${esc(p.nombre)}</b> ${chip}
          ${p.nota ? `<small class="sem-nota">«${esc(p.nota)}»</small>` : ''}</td></tr>
        ${filas}</tbody>`;
    }).join('');
    provHtml = `
      ${faltan.length ? `<p class="hint alerta">Falta consultar: ${faltan.map(esc).join(', ')}.</p>` : ''}
      ${bloques ? `<div class="proy-scroll"><table class="proy-tabla sem-tabla">
        <thead><tr><th>Producto</th><th class="n">Venta c/u</th><th class="n">Margen</th><th class="n">Venta posible</th></tr></thead>
        ${bloques}</table></div>` : '<p class="empty">Nati todavía no cargó ningún proveedor esta semana.</p>'}`;
  }

  /* Sin planilla de proveedores conectada (se descartó el 10/11) el bloque no
     dice nada útil y su aviso en rojo parecía una falla: se oculta. Cualquier
     otro error de proveedores sí se muestra. */
  const sinProveedores = /^Falta conectar la planilla de proveedores/.test(r.proveedoresError || '');
  const nombreLista = listaPorClave(lista).nombre;
  cont.innerHTML = `
    <div class="kpis">
      <div class="kpi kpi-in"><span class="kpi-label">Venta posible (${esc(nombreLista)})</span>
        <span class="kpi-val">${fmt(ticaVenta + provVenta)}</span></div>
      <div class="kpi kpi-bal"><span class="kpi-label">Tica, listo para el jueves</span>
        <span class="kpi-val">${kg(ticaKg)} kg</span></div>
      ${sinProveedores ? '' : `<div class="kpi ${faltan.length ? 'kpi-debt' : ''}"><span class="kpi-label">Proveedores consultados</span>
        <span class="kpi-val">${consultados} de ${total}</span></div>
      <div class="kpi kpi-out"><span class="kpi-label">Si se vende todo, a proveedores</span>
        <span class="kpi-val">${fmt(provCosto)}</span></div>`}
    </div>
    ${stockCompartible && stockCompartible.grupos.length ? `<div class="stock-compartir">
      <span class="hint">Compartir el stock</span>
      <div class="stock-botones">
        <button type="button" class="btn-mini" data-stock-compartir="texto">Texto</button>
        <button type="button" class="btn-mini" data-stock-compartir="imagen">Imagen</button>
        <button type="button" class="btn-mini" data-stock-compartir="planilla">Planilla</button>
      </div>
      <p class="hint">Abre el menú del teléfono para mandarlo por WhatsApp o lo que quieras.
        <a href="#" data-stock-descargar="texto">Bajar el texto (.txt)</a></p>
    </div>` : ''}
    <h3 class="sem-titulo">Tica · lo propio</h3>
    <p class="hint">Lo que puede sobrar: el bolsón arranca por acá.</p>
    ${ticaHtml}
    ${sinProveedores ? '' : `<h3 class="sem-titulo">Proveedores · ${ofrecidos} producto(s)</h3>
    <p class="hint">Es un tope para publicar: el miércoles se les pide solo lo vendido.</p>
    ${provHtml}`}
    <p class="hint proy-nota">
      Precios de venta de la lista <b>${esc(nombreLista)}</b> (Productos), pasados a la presentación
      que ofrece cada uno. Lo que no está en Productos o no se puede comparar queda sin precio y lo dice.
      El margen sale en ocre si es menor al 20 %.
    </p>`;
  cont.querySelectorAll('[data-stock-compartir]').forEach(b =>
    b.addEventListener('click', () => compartirStock(b.dataset.stockCompartir)));
  cont.querySelectorAll('[data-stock-descargar]').forEach(a =>
    a.addEventListener('click', e => { e.preventDefault(); descargarTextoStock(); }));
}

$('#semana-lista').addEventListener('change', () => {
  try { localStorage.setItem(SEMANA_LISTA_KEY, $('#semana-lista').value); } catch (e) {}
  renderSemana();
});
$('#semana-semana').addEventListener('change', () => traerSemana(false, $('#semana-semana').value));
// Actualizar: mirando la última semana, pide "la última" (puede haber empezado
// otra); mirando una vieja, esa misma.
$('#btnSemana').addEventListener('click', () => {
  const p = semanaDatos && semanaDatos.r && semanaDatos.r.proveedores;
  traerSemana(true, p && p.semanas && p.semana !== p.semanas[0] ? p.semana : '');
});

/* ================= Compartir el stock (19/12) =================
   Texto, imagen o planilla, como en AMA Producción: por el menú del teléfono
   (WhatsApp o lo que se elija). Donde no hay menú (la computadora), el texto
   se copia y los archivos se bajan. Va lo que se ve: lo de Tica listo para el
   jueves, por grupo, con la venta posible en la lista elegida. */
let stockCompartible = null;

function textoStock(conFormato = true) {
  const s = stockCompartible;
  if (!s || !s.grupos.length) return '';
  const negrita = t => (conFormato ? `*${t}*` : t);
  const kg = n => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 1 });
  const bloques = s.grupos.map(g => ['', negrita(`${g.nombre.toUpperCase()} (${g.items.length})`),
    ...g.items.map(it => `• ${it.cultivo}${it.variedad ? ` (${it.variedad})` : ''}: ${it.hay || '—'}` +
      (it.desde ? ` — desde el ${diaCorto(it.desde)}` : '') +
      (it.venta ? ` — ${fmt(it.venta)}` : ''))].join('\n'));
  return [negrita(`Stock de Tica · viernes ${diaCorto(s.semana)}`),
    `Para entregar el jueves ${diaCorto(s.jueves)} · precios lista ${s.lista}`,
    ...bloques, '',
    `Total: ${kg(s.kg)} kg · venta posible ${fmt(s.venta)}`].join('\n');
}

function nombreArchivoStock(ext) {
  return `stock_tica_${(stockCompartible ? stockCompartible.semana : hoy()).replace(/-/g, '')}.${ext}`;
}

function descargarTextoStock() {
  const texto = textoStock(false);
  if (!texto) { toast('No hay stock para compartir'); return; }
  descargar(nombreArchivoStock('txt'), '\ufeff' + texto.replace(/\n/g, '\r\n'), 'text/plain;charset=utf-8');
}

async function compartirStock(cual) {
  const s = stockCompartible;
  if (!s || !s.grupos.length) { toast('No hay stock para compartir'); return; }
  if (cual === 'texto') {
    const texto = textoStock();
    try {
      if (navigator.share) { await navigator.share({ text: texto }); return; }
    } catch (e) {
      if (e && e.name === 'AbortError') return;      // se arrepintió: no es un error
    }
    try {
      await navigator.clipboard.writeText(texto);
      toast('Copiado: pegalo donde quieras ✓');
    } catch (e) {
      descargarTextoStock();
    }
    return;
  }
  if (cual === 'planilla') {
    const filas = [['Grupo', 'Cultivo', 'Variedad', 'Hay', 'Kg', 'Disponible desde', `Venta posible (${s.lista})`]];
    s.grupos.forEach(g => g.items.forEach(it => filas.push([g.nombre, it.cultivo, it.variedad, it.hay,
      it.kg ? Math.round(it.kg * 10) / 10 : '', it.desde, it.venta || ''])));
    const csv = '\ufeff' + filas.map(f => f.map(csvCell).join(',')).join('\r\n');
    return compartirArchivo(nombreArchivoStock('csv'), new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  }
  if (cual === 'imagen') {
    try {
      return compartirArchivo(nombreArchivoStock('png'), await imagenStock(s));
    } catch (e) {
      toast('No se pudo armar la imagen');
    }
  }
}

async function compartirArchivo(nombre, blob) {
  const archivo = new File([blob], nombre, { type: blob.type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      await navigator.share({ files: [archivo] });
      return;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* La imagen: un PNG para WhatsApp. Siempre en los colores del modo claro,
   aunque el teléfono esté en oscuro (se lee mejor en el chat). Los colores
   salen de las variables de styles.css, no de una paleta escrita acá. */
function coloresClaros() {
  const html = document.documentElement;
  const antes = html.getAttribute('data-tema');
  html.setAttribute('data-tema', 'claro');
  const cs = getComputedStyle(html);
  const v = n => cs.getPropertyValue(n).trim();
  const c = { fondo: v('--crema'), tarjeta: v('--marca-suave'), texto: v('--tinta'), tenue: v('--gris'),
    marca: v('--marca'), marcaOsc: v('--marca-oscuro'), sobre: v('--sobre-color'), pos: v('--pos'),
    blanco: v('--blanco'), linea: v('--linea'), neg: v('--neg'), otro: v('--aviso-bg'), otroTx: v('--aviso-tx') };
  if (antes === null) html.removeAttribute('data-tema'); else html.setAttribute('data-tema', antes);
  return c;
}

async function imagenStock(s) {
  const C = coloresClaros();
  const fuente = 'Figtree, system-ui, sans-serif';
  await Promise.all([400, 600, 800].map(w => document.fonts.load(`${w} 20px Figtree`).catch(() => null)));
  const ancho = 1080, margen = 56, interior = ancho - margen * 2;
  const lienzo = document.createElement('canvas');
  const ctx = lienzo.getContext('2d');
  const letra = (peso, tam) => { ctx.font = `${peso} ${tam}px ${fuente}`; };
  const kg = n => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 1 });
  const partir = (texto, max) => {
    const lineas = []; let l = '';
    String(texto).split(' ').forEach(p => {
      const prueba = l ? `${l} ${p}` : p;
      if (ctx.measureText(prueba).width > max && l) { lineas.push(l); l = p; } else l = prueba;
    });
    if (l) lineas.push(l);
    return lineas;
  };

  // Se mide todo primero y se dibuja después, en un lienzo del alto justo.
  const piezas = [];
  let y = margen;
  piezas.push({ tipo: 'cabecera', y }); y += 210;
  s.grupos.forEach(g => {
    y += 28;
    piezas.push({ tipo: 'grupo', g, y }); y += 76;
    g.items.forEach((it, i) => {
      letra(400, 28);
      const precio = it.venta ? fmt(it.venta) : '';
      const anchoPrecio = precio ? ctx.measureText(precio).width + 24 : 0;
      const linHay = partir([it.hay, it.desde ? `desde el ${diaCorto(it.desde)}` : ''].filter(Boolean).join(' · '),
        interior - 56 - anchoPrecio);
      const alto = 24 + 40 + linHay.length * 36 + 20;
      piezas.push({ tipo: 'item', it, precio, linHay, y, alto, par: i % 2 });
      y += alto;
    });
  });
  y += 40;
  piezas.push({ tipo: 'pie', y }); y += 50 + margen;

  const escala = 2;
  lienzo.width = ancho * escala;
  lienzo.height = y * escala;
  ctx.scale(escala, escala);
  ctx.fillStyle = C.fondo;
  ctx.fillRect(0, 0, ancho, y);
  const caja = (x, yy, w, h, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, yy, w, h, r) : ctx.rect(x, yy, w, h);
    ctx.fill();
  };
  const derecha = (t, yy) => ctx.fillText(t, margen + interior - 28 - ctx.measureText(t).width, yy);

  piezas.forEach(p => {
    if (p.tipo === 'cabecera') {
      caja(margen, p.y, interior, 180, 28, C.marca);
      ctx.fillStyle = C.sobre;
      letra(600, 30); ctx.fillText('STOCK', margen + 40, p.y + 58);
      letra(800, 62); ctx.fillText('Chacra Tica', margen + 40, p.y + 124);
      letra(400, 28);
      ctx.fillText(`Viernes ${diaCorto(s.semana)} · entrega el jueves ${diaCorto(s.jueves)} · lista ${s.lista}`,
        margen + 40, p.y + 162);
    } else if (p.tipo === 'grupo') {
      caja(margen, p.y, interior, 64, 18, C.marcaOsc);
      ctx.fillStyle = C.sobre;
      letra(800, 32); ctx.fillText(p.g.nombre.toUpperCase(), margen + 28, p.y + 43);
      letra(600, 28); derecha([p.g.kg ? `${kg(p.g.kg)} kg` : '', p.g.venta ? fmt(p.g.venta) : '']
        .filter(Boolean).join(' · '), p.y + 43);
    } else if (p.tipo === 'item') {
      if (p.par) caja(margen, p.y + 6, interior, p.alto - 6, 14, C.tarjeta);
      let yy = p.y + 24 + 34;
      letra(700, 34); ctx.fillStyle = C.texto;
      ctx.fillText(p.it.cultivo + (p.it.variedad ? ` (${p.it.variedad})` : ''), margen + 28, yy);
      if (p.precio) { letra(700, 30); ctx.fillStyle = C.pos; derecha(p.precio, yy); }
      letra(400, 28); ctx.fillStyle = C.tenue;
      p.linHay.forEach(l => { yy += 36; ctx.fillText(l, margen + 28, yy); });
    } else if (p.tipo === 'pie') {
      letra(700, 30); ctx.fillStyle = C.marcaOsc;
      ctx.fillText(`Total ${kg(s.kg)} kg`, margen + 28, p.y + 30);
      derecha(`Venta posible ${fmt(s.venta)}`, p.y + 30);
    }
  });
  return new Promise((ok, mal) => lienzo.toBlob(b => (b ? ok(b) : mal(new Error('sin imagen'))), 'image/png'));
}

/* ================= Otros productores (19/12) =================
   Lo que nos cuentan que tienen Tierra Linda, Foco Verde, Rizoma, La
   Milpa…: se carga acá, se guarda en bioma-db (hoja «productores») y se suma
   al stock de la Oferta, para el bolsón o para vender como extra. */
const PRODUCTORES_CONOCIDOS = ['Tierra Linda', 'Foco Verde', 'La Milpa', 'Los Tekis', 'Rizoma'];
const UNIDADES_PRODUCTOR = ['kg', 'atado', 'unidad', 'frasco', 'bandeja', 'maple', 'bolsa', 'litro'];

function productoresDe(semana) {
  return db.productores.filter(x => x.semana === semana);
}

function cantidadProductorTexto(x) {
  const c = num(x.cantidad).toLocaleString('es-AR', { maximumFractionDigits: 2 });
  if (clave(x.unidad) === 'kg') return `${c} kg`;
  return `${c} ${plural(x.unidad || 'unidad', num(x.cantidad))}${num(x.peso) ? ` de ${pesoTexto(num(x.peso))}` : ''}`;
}

/* El precio Chacra de UNA unidad de lo que ofrece un productor: por kg, por
   su peso, o el de la unidad si el catálogo lo vende igual. 0 si no hay
   manera honesta de pasarlo. */
function precioChacraPara(p, unidad, peso) {
  if (!p) return 0;
  const porKg = precioPorKg(p, 'chacra').valor || 0;
  if (clave(unidad) === 'kg') return Math.round(porKg * 100) / 100;
  if (peso > 0 && porKg) return Math.round(porKg * peso);
  return clave(p.unidad) === clave(unidad) ? precioDe(p, 'chacra') : 0;
}

let productorEnEdicion = '';   // el id del renglón abierto para corregir

function renderProductores() {
  const cont = $('#semana-productores');
  if (!cont) return;
  const semana = semanaDeStock();
  const lista = productoresDe(semana);
  const nombres = [...new Set([...PRODUCTORES_CONOCIDOS, ...db.productores.map(x => x.productor)].filter(Boolean))];
  const porProductor = {};
  lista.forEach(x => (porProductor[x.productor] = porProductor[x.productor] || []).push(x));
  // La semana anterior que tenga algo, para copiarla.
  const anterior = [...new Set(db.productores.map(x => x.semana))].filter(s => s < semana).sort().pop();
  const viejo = db.apiServidor && db.apiServidor < API_OFERTA;

  cont.innerHTML = `
    <h3 class="sem-titulo">Otros productores · ${lista.length} producto(s)</h3>
    <p class="hint">Lo que nos ofrecen otros colectivos esta semana. Se suma al stock de la Oferta.</p>
    ${viejo ? '<p class="hint alerta">El script de bioma-db todavía no guarda esto: queda en este teléfono hasta que se implemente la nueva versión.</p>' : ''}
    ${Object.keys(porProductor).sort((a, b) => a.localeCompare(b, 'es')).map(nombre => `
      <div class="prod-bloque">
        <div class="prod-cab"><b>${esc(nombre)}</b></div>
        ${porProductor[nombre].map(x => `<div class="prod-fila">
          <span><b>${esc(x.producto)}</b> <small>${esc(cantidadProductorTexto(x))}${
            num(x.precio) ? ` · precio proveedor ${fmt(x.precio)}${clave(x.unidad) === 'kg' ? '/kg' : ' c/u'}` : ''}${
            x.obs ? ` · ${esc(x.obs)}` : ''}</small></span>
          <span class="prod-botones">
            <button type="button" class="icon-x" data-editar-prod="${esc(x.id)}" title="Corregir cantidad o precio" aria-label="Corregir ${esc(x.producto)}">✎</button>
            <button type="button" class="icon-x" data-borrar-prod="${esc(x.id)}" title="Quitar" aria-label="Quitar ${esc(x.producto)}">✕</button>
          </span>
        </div>${x.id === productorEnEdicion ? `<form class="prod-editar" id="prod-editar">
          <label>Cantidad (${esc(plural(x.unidad || 'unidad', 2))}) <input id="prod-ed-cantidad" inputmode="decimal" autocomplete="off" value="${String(num(x.cantidad)).replace('.', ',')}"></label>
          <label>Precio proveedor / ${esc(x.unidad || 'unidad')} <input id="prod-ed-precio" inputmode="decimal" autocomplete="off" placeholder="$" value="${textoPrecio(num(x.precio))}"></label>
          <button type="submit" class="btn-mini">Guardar</button>
          <button type="button" class="btn-chico" id="prod-ed-cancelar">Cancelar</button>
        </form>` : ''}`).join('')}
      </div>`).join('') || '<p class="empty">Todavía no cargaste nada de otros productores esta semana.</p>'}
    ${!lista.length && anterior ? `<button type="button" class="btn-mini" id="btnCopiarProductores">
      Copiar lo de la semana del ${diaCorto(anterior)}</button>` : ''}
    <details class="prod-alta" ${lista.length ? '' : 'open'}>
      <summary>＋ Agregar lo que ofrece un productor</summary>
      <div class="row">
        <label>Productor <input id="prod-productor" list="dl-productores" autocomplete="off"></label>
        <label>Producto <input id="prod-producto" list="dl-prod-catalogo" autocomplete="off"></label>
      </div>
      <div class="row">
        <label>Cantidad <input id="prod-cantidad" inputmode="decimal" autocomplete="off"></label>
        <label>Unidad <select id="prod-unidad">${UNIDADES_PRODUCTOR.map(u => `<option>${u}</option>`).join('')}</select></label>
      </div>
      <div class="row">
        <label>Kg por unidad <small>(si se sabe)</small> <input id="prod-peso" inputmode="decimal" autocomplete="off"></label>
        <label><span id="prod-precio-t">Precio proveedor / kg</span> <input id="prod-precio" inputmode="decimal" autocomplete="off" placeholder="$"></label>
      </div>
      <p class="hint" id="prod-precio-de"></p>
      <label>Nota <input id="prod-obs" autocomplete="off" placeholder="hasta el miércoles, variedad…"></label>
      <button type="button" class="btn" id="btnAgregarProductor">Agregar</button>
      <datalist id="dl-productores">${nombres.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <datalist id="dl-prod-catalogo">${db.productos.filter(p => p.activo !== false && categoriaDe(p) !== 'bolsón')
        .map(p => `<option value="${esc(p.nombre)}">`).join('')}</datalist>
    </details>`;

  // Corregir la cantidad o el precio de algo ya cargado (22/12).
  cont.querySelectorAll('[data-editar-prod]').forEach(b => b.addEventListener('click', () => {
    productorEnEdicion = productorEnEdicion === b.dataset.editarProd ? '' : b.dataset.editarProd;
    renderProductores();
    if ($('#prod-ed-cantidad')) $('#prod-ed-cantidad').select();
  }));
  if ($('#prod-editar')) {
    $('#prod-ed-cancelar').addEventListener('click', () => { productorEnEdicion = ''; renderProductores(); });
    $('#prod-editar').addEventListener('submit', e => {
      e.preventDefault();
      // Se busca de nuevo: una sincronización pudo reemplazar la lista mientras se escribía.
      const x = db.productores.find(y => y.id === productorEnEdicion);
      const cantidad = num($('#prod-ed-cantidad').value);
      if (!(cantidad > 0)) { toast('Falta la cantidad (para sacarlo, usá la ✕)'); return; }
      productorEnEdicion = '';
      if (!x) { toast('Ese renglón ya no está'); renderProductores(); return; }
      Object.assign(x, { cantidad, precio: leerPrecio($('#prod-ed-precio').value) || '', mod: Date.now() });
      guardarProductores();
      toast('Corregido ✓');
    });
  }
  cont.querySelectorAll('[data-borrar-prod]').forEach(b => b.addEventListener('click', () => {
    const i = db.productores.findIndex(x => x.id === b.dataset.borrarProd);
    if (i < 0) return;
    sepultar(db.productores[i].id);
    db.productores.splice(i, 1);
    guardarProductores();
  }));
  const copiar = $('#btnCopiarProductores');
  if (copiar) copiar.addEventListener('click', () => {
    db.productores.filter(x => x.semana === anterior).forEach(x =>
      db.productores.push({ ...x, id: uid(), semana, mod: Date.now() }));
    guardarProductores();
    toast('Copiado: corregí las cantidades de esta semana');
  });
  /* El precio viene puesto con el de la lista Chacra (22/12, pedido de Martín)
     y sigue al producto, la unidad y el peso hasta que se lo corrige a mano.
     Borrarlo vuelve al de la lista. */
  let corregido = false;
  const ponerPrecio = () => {
    const unidad = $('#prod-unidad').value;
    $('#prod-precio-t').textContent = `Precio proveedor / ${unidad}`;
    const nombre = $('#prod-producto').value.trim();
    const p = nombre ? productoParaCultivo(nombre) : null;
    const lista = precioChacraPara(p, unidad, num($('#prod-peso').value));
    if (!corregido) $('#prod-precio').value = textoPrecio(lista);
    $('#prod-precio-de').textContent = !nombre ? ''
      : !p ? 'No está en Productos: poné el precio a mano.'
      : lista ? `Lista Chacra de ${p.nombre}: ${fmt(lista)} / ${unidad}.${corregido ? ' Corregido a mano.' : ' Si es otro, corregilo.'}`
      : num(p.chacra) ? `${p.nombre} no se puede pasar a ${unidad}: poné los kg por unidad o el precio a mano.`
      : `${p.nombre} no tiene precio Chacra cargado: poné el precio a mano.`;
  };
  ['#prod-producto', '#prod-peso', '#prod-unidad'].forEach(s => $(s).addEventListener('input', ponerPrecio));
  $('#prod-precio').addEventListener('input', () => { corregido = true; });
  $('#prod-precio').addEventListener('change', () => { corregido = !!$('#prod-precio').value.trim(); ponerPrecio(); });
  $('#btnAgregarProductor').addEventListener('click', () => {
    const productor = $('#prod-productor').value.trim();
    const producto = $('#prod-producto').value.trim();
    const cantidad = num($('#prod-cantidad').value);
    if (!productor || !producto) { toast('Falta el productor o el producto'); return; }
    if (!(cantidad > 0)) { toast('Falta la cantidad'); return; }
    db.productores.push({ id: uid(), semana, productor, producto, cantidad,
      unidad: $('#prod-unidad').value, peso: num($('#prod-peso').value) || '',
      precio: leerPrecio($('#prod-precio').value) || '', obs: $('#prod-obs').value.trim(), mod: Date.now() });
    guardarProductores();
    // Queda abierto y con el productor puesto: suele cargar varios seguidos.
    setTimeout(() => {
      const d = $('#semana-productores details'); if (d) d.open = true;
      $('#prod-productor').value = productor;
      $('#prod-producto').focus();
    }, 0);
  });
}

function guardarProductores() {
  save();
  renderProductores();
  if (typeof alCambiarStock === 'function') alCambiarStock();
  sincronizarPronto();
}

/* Sincronizar unos segundos después del último cambio: al repartir la
   oferta se tocan muchas cantidades seguidas, y una sincronización por cada
   una haría esperar. */
let sincroPronto = null;
function sincronizarPronto() {
  clearTimeout(sincroPronto);
  sincroPronto = setTimeout(() => sincronizar(true), 4000);
}
