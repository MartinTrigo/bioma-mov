/* ============================================================
   La comanda (22/12): lo que se baja o se manda de la Oferta. Se elige qué
   puntos de venta (uno solo: la oferta para Al Margen; todos: lo que hay que
   cosechar), de qué productores, y el formato: imagen, texto, planilla o PDF.

   El formato imita la «Planilla previa» con la que Bioma ya manda a cosechar:
   el contenido del bolsón arriba; abajo, por productor y categoría, una
   columna por punto de venta, el total, los kg y los casilleros para tildar.

   Los cuatro formatos salen del mismo modelo (modeloComanda): no pueden decir
   cosas distintas.
   ============================================================ */

let comanda = null;   // lo elegido en el panel

function abrirComanda(semana, punto) {
  const renglones = renglonesOferta(semana);
  const { porPunto } = asignado(semana);
  // Un bolsón sin cantidad de bolsones asigna 0, pero su contenido ya se puede mandar.
  const puntos = puntosDe(semana).filter(p => porPunto[p]);
  if (!puntos.length || (punto && !puntos.includes(punto))) { toast('Todavía no hay nada asignado para descargar'); return; }
  comanda = { semana, renglones, puntos, elegidos: new Set(punto ? [punto] : puntos), sinProductor: new Set(),
    tildar: !punto, previa: false, precios: false, quedan: false };
  pintarComanda();
  $('#modal-comanda').classList.remove('hidden');
}
const cerrarComanda = () => $('#modal-comanda').classList.add('hidden');
$('#modal-comanda').addEventListener('click', e => { if (e.target.id === 'modal-comanda') cerrarComanda(); });

// Los precios son los de la lista de UN punto: con varios no hay uno solo que poner.
const conPrecios = c => c.elegidos.size === 1 && !esBolson([...c.elegidos][0]);

function productoresDeComanda(c) {
  const m = new Map();
  filasOferta(c.semana).filter(x => x.producto && c.elegidos.has(x.punto))
    .forEach(x => { const p = productorDeFila(x); m.set(clave(p), p); });
  return [...m.values()].sort((a, b) => (clave(b) === clave(PROPIO)) - (clave(a) === clave(PROPIO)) || a.localeCompare(b, 'es'));
}

function pintarComanda() {
  const c = comanda;
  const productores = productoresDeComanda(c);
  const chip = (dato, valor, texto, activo) =>
    `<button type="button" class="of-chip ${activo ? 'activo' : ''}" aria-pressed="${activo}" data-${dato}="${esc(valor)}">${esc(texto)}</button>`;
  const op = (k, texto) => `<label class="com-op"><input type="checkbox" data-op="${k}" ${c[k] ? 'checked' : ''}> ${texto}</label>`;
  const todos = c.elegidos.size === c.puntos.length;
  const m = modeloComanda(c);
  const nada = !m.secciones.length && !m.bolsones.length;
  const botones = accion => ['imagen', 'texto', 'planilla', 'pdf'].map(f =>
    `<button type="button" class="btn-mini" data-${accion}="${f}" ${nada ? 'disabled' : ''}>${f === 'pdf' ? 'PDF' : f[0].toUpperCase() + f.slice(1)}</button>`).join('');
  $('#comanda-panel').innerHTML = `
    <h2>Descargar o compartir</h2>
    <p class="com-tit">Qué puntos de venta</p>
    <div class="com-chips">${chip('todos', '1', 'Todos juntos', todos)}${c.puntos.map(p => chip('pv', p, p, c.elegidos.has(p))).join('')}</div>
    ${productores.length > 1 ? `<p class="com-tit">Lo que pone cada productor</p>
      <div class="com-chips">${productores.map(p => chip('productor', p, nombreProductor(p), !c.sinProductor.has(clave(p)))).join('')}</div>` : ''}
    <p class="com-tit">Opciones</p>
    ${op('tildar', 'Casilleros para tildar (cosechado / embolsado)')}
    ${op('quedan', 'Agregar cuánto hay y cuánto queda sin repartir')}
    ${op('previa', 'Avisar que no es la planilla final')}
    ${conPrecios(c) ? op('precios', `Con precios (lista ${esc(listaPorClave(listaDePunto(c.semana, [...c.elegidos][0])).nombre)})`) : ''}
    <p class="hint">${nada ? 'No hay nada para bajar con lo elegido.'
      : `${esc(m.titulo)}: ${m.cuantos} producto(s)${m.kg ? ` · ${kgTxt(m.kg)} kg` : ''}`}</p>
    <p class="com-tit">Descargar</p>
    <div class="com-formatos">${botones('bajar')}</div>
    <p class="com-tit">${navigator.share ? 'Compartir (WhatsApp…)' : 'Copiar para pegar en WhatsApp'}</p>
    ${navigator.share ? `<div class="com-formatos">${botones('mandar')}</div>`
      : `<button type="button" class="btn-mini" data-mandar="texto" ${nada ? 'disabled' : ''}>Copiar el texto</button>`}
    <button type="button" class="btn btn-ghost" id="btnCerrarComanda">Cerrar</button>`;

  const panel = $('#comanda-panel');
  const alTocar = (sel, fn) => panel.querySelectorAll(sel).forEach(b => b.addEventListener('click', () => { fn(b.dataset); }));
  const alternar = (set, v) => { if (set.has(v)) set.delete(v); else set.add(v); };
  alTocar('[data-todos]', () => { c.elegidos = new Set(todos ? [] : c.puntos); pintarComanda(); });
  alTocar('[data-pv]', d => {
    // Con todos puestos, tocar uno es querer ese solo.
    if (todos && c.puntos.length > 1) c.elegidos = new Set([d.pv]); else alternar(c.elegidos, d.pv);
    pintarComanda();
  });
  alTocar('[data-productor]', d => { alternar(c.sinProductor, clave(d.productor)); pintarComanda(); });
  panel.querySelectorAll('[data-op]').forEach(i => i.addEventListener('change', () => { c[i.dataset.op] = i.checked; pintarComanda(); }));
  alTocar('[data-bajar]', d => entregarComanda(d.bajar, false));
  alTocar('[data-mandar]', d => entregarComanda(d.mandar, true));
  $('#btnCerrarComanda').addEventListener('click', cerrarComanda);
}

/* ================= El modelo ================= */

/* Una cantidad en kg se dice en atados o unidades solo si da justo (o a la
   mitad: medio repollo). 10 kg en atados de 350 g serían 28,57 atados: ahí
   quedan los kg, que es lo que se cargó. */
const daJusto = (kg, peso) => { const n = kg / peso; return n >= 0.49 && Math.abs(n * 2 - Math.round(n * 2)) < 0.02; };
function formatoPara(e, cantidades) {
  if (e.unidad !== 'kg') return { nombre: e.unidad, peso: 0 };
  const p = e.producto, posibles = [...e.formatos];
  if (p && clave(p.unidad) !== 'kg' && kgPorUnidadDe(p)) posibles.push({ formato: p.unidad, peso: kgPorUnidadDe(p) });
  else if (p && num(p.publico) > 0 && num(p.publico) !== 1) posibles.push({ formato: 'unidad', peso: num(p.publico) });
  const f = posibles.find(x => cantidades.filter(Boolean).every(c => daJusto(c, x.peso)));
  return f ? { nombre: f.formato, peso: f.peso } : { nombre: 'kg', peso: 1 };
}
const mayuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
const formatoTxt = f => mayuscula(f.nombre) + (f.peso && f.nombre !== 'kg' ? ' ' + pesoTexto(f.peso) : '');
// 7 kg con atados de 350 g → 20; en kg o contado, la misma cantidad.
const enFormato = (f, c) => Math.round((f.peso ? c / f.peso : c) * 1000) / 1000;
const cantFormato = (f, c) => { const n = enFormato(f, c);
  return `${n === 0.5 ? '½ ' + f.nombre : `${kgTxt(n)} ${plural(f.nombre, n)}`}${f.peso && f.nombre !== 'kg' ? ` de ${pesoTexto(f.peso)}` : ''}`; };

function modeloComanda(c) {
  const { semana, renglones } = c;
  const puntos = c.puntos.filter(p => c.elegidos.has(p));
  const uno = puntos.length === 1 ? puntos[0] : '';
  const vale = e => !c.sinProductor.has(clave(e.productor));
  const { porPunto, tot } = asignado(semana);
  const nombre = e => e.nombre + (e.variedades.length ? ` (${e.variedades.join(', ')})` : '');

  const bolsones = puntos.filter(esBolson).map(punto => {
    const n = bolsonesDe(semana, punto);
    // El precio, solo al bajar el bolsón solo: en la comanda (o para un productor) no va.
    return { punto, n, precio: uno ? num((cabeceraPunto(semana, punto) || {}).precio) : 0,
      items: filasOferta(semana).filter(x => x.punto === punto && x.producto).map(x => {
        const e = renglones.find(r => r.k === claveFila(x)), cada = num(x.cantidad);
        if (!e || !vale(e)) return null;
        const f = formatoPara(e, [cada]);
        return { nombre: nombre(e), corto: `${e.nombre} ${enBolsonTxt(e, cada)}`, por: cantFormato(f, cada),
          // el peso de cada uno ya está al lado
          total: n ? cantFormato(f, cada * n).replace(/ de .*$/, '') : '—', productor: nombreProductor(e.productor), orden: e.productor };
      }).filter(Boolean).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) };
  }).filter(b => b.items.length);

  const lista = uno && c.precios && conPrecios(c) ? listaDePunto(semana, uno) : '';
  let kg = 0;
  const conTotal = renglones.filter(vale).map(e => {
    const celdas = puntos.map(p => (porPunto[p] && porPunto[p].get(e.k)) || 0);
    return { ...e, celdas, total: celdas.reduce((a, b) => a + b, 0) };
  }).filter(e => e.total > 0 || (c.quedan && e.hay > 0));
  const secciones = seccionesOferta(conTotal.sort(porNombre)).map(s => ({
    titulo: s.titulo, propio: !s.productor || clave(s.productor) === clave(PROPIO),
    filas: s.items.map(e => {
      const f = formatoPara(e, e.total ? e.celdas : [e.hay]);
      const pu = lista ? precioUnitario(e, lista) : 0;
      if (e.unidad === 'kg') kg += e.total;
      return { nombre: nombre(e), productor: deQuien(e, s), formato: f, presentacion: formatoTxt(f),
        celdas: e.celdas.map(x => enFormato(f, x)), total: enFormato(f, e.total), crudo: e.total,
        kg: e.unidad === 'kg' ? Math.round(e.total * 100) / 100 : '',
        hay: cantTxt(e, e.hay), queda: cantTxt(e, Math.round((e.hay - (tot.get(e.k) || 0)) * 1000) / 1000),
        precio: pu ? Math.round(pu * (e.unidad === 'kg' ? f.peso : 1)) : '' };
    })
  }));

  /* Las columnas, una sola vez para la imagen, el PDF y la planilla.
     tipo: cómo se dibuja; ancho: en la imagen. */
  const columnas = [
    { titulo: 'Producto', ancho: 260, tipo: 'nombre', de: f => f.nombre },
    { titulo: 'Presentación', ancho: 170, tipo: 'texto', de: f => f.presentacion },
    ...(uno ? [] : puntos.map((p, i) => ({ titulo: esBolson(p) ? `Para ${p} ×${bolsonesDe(semana, p)}` : p,
      ancho: 104, tipo: 'punto', de: f => f.celdas[i] }))),
    { titulo: uno ? 'Cantidad' : 'Total', ancho: 104, tipo: 'total', de: f => f.total },
    { titulo: 'Kg totales', ancho: 110, tipo: 'kg', de: f => f.kg },
    ...(lista ? [{ titulo: 'Precio', ancho: 120, tipo: 'precio', de: f => f.precio }] : []),
    ...(c.quedan ? [{ titulo: 'Hay', ancho: 130, tipo: 'texto', de: f => f.hay },
      { titulo: 'Queda', ancho: 130, tipo: 'texto', de: f => f.queda }] : []),
    ...(c.tildar ? [{ titulo: '✓\u00a0Cosechado o\u00a0traído', ancho: 140, tipo: 'tilde', de: () => '☐' },
      { titulo: '✓\u00a0Embolsado y\u00a0etiquetado', ancho: 140, tipo: 'tilde', de: () => '☐' }] : [])
  ];
  const jueves = masDias(semana, 6);
  return {
    uno, puntos, bolsones, secciones, columnas, kg: Math.round(kg * 100) / 100, previa: c.previa, lista,
    cuantos: secciones.reduce((a, s) => a + s.filas.length, 0) || bolsones.reduce((a, b) => a + b.items.length, 0),
    titulo: uno ? (esBolson(uno) ? uno : `Oferta · ${uno}`) : 'Comanda de cosecha',
    subtitulo: `BIOMA · Entrega jueves ${diaCorto(jueves)}${lista ? ` · precios ${listaPorClave(lista).nombre}` : ''}`,
    detalle: uno ? '' : puntos.join(' · ')
  };
}
const tituloBolson = b => `Contenido de ${b.punto}` + (b.n ? ` · ${b.n} ${b.n === 1 ? 'bolsón' : 'bolsones'}` : ' · falta cuántos') +
  (b.precio ? ` · ${fmt(b.precio)} c/u` : '');

/* ================= Los cuatro formatos ================= */

async function entregarComanda(formato, compartir) {
  const m = modeloComanda(comanda);
  const nombre = ext => `${clave(m.titulo).replace(/[^a-z0-9]+/g, '_')}_${comanda.semana.replace(/-/g, '')}.${ext}`;
  try {
    if (formato === 'texto') {
      if (compartir) return await compartirTextoOferta(textoComanda(m));
      return descargar(nombre('txt'), '\ufeff' + textoComanda(m).replace(/[*_]/g, '').replace(/\n/g, '\r\n'), 'text/plain;charset=utf-8');
    }
    const [ext, blob] = formato === 'imagen' ? ['png', await blobDeLienzo((await dibujarComanda(m))[0], 'image/png')]
      : formato === 'pdf' ? ['pdf', await pdfDeLienzos(await dibujarComanda(m, true))]
      : ['xlsx', xlsxComanda(m)];
    if (compartir) await compartirArchivo(nombre(ext), blob);
    else descargar(nombre(ext), blob, blob.type);
  } catch (e) {
    console.error(e);
    toast('No se pudo armar el archivo');
  }
}

async function compartirTextoOferta(texto) {
  try {
    if (navigator.share) { await navigator.share({ text: texto }); return; }
  } catch (e) {
    if (e && e.name === 'AbortError') return;      // se arrepintió: no es un error
  }
  try {
    await navigator.clipboard.writeText(texto);
    toast('Copiado: pegalo donde quieras ✓');
  } catch (e) {
    descargar('oferta.txt', '\ufeff' + texto.replace(/\n/g, '\r\n'), 'text/plain;charset=utf-8');
  }
}

function textoComanda(m) {
  const partes = [[m.previa ? '*NO ES LA PLANILLA FINAL*' : '', `*${m.titulo}*`, m.subtitulo].filter(Boolean).join('\n')];
  m.bolsones.forEach(b => partes.push([`*${tituloBolson(b)}*`, ...b.items.map(i => `• ${i.corto}`)].join('\n')));
  // De un bolsón solo alcanza con lo que lleva, salvo que se sepa cuántos: ahí va también el total.
  if (!(m.uno && m.bolsones.length && !m.bolsones[0].n)) {
    m.secciones.forEach(s => partes.push([`*${s.titulo.toUpperCase()}*`, ...s.filas.map(f => {
      const reparto = m.uno ? '' : m.puntos.map((p, i) => (f.celdas[i] ? `${p} ${kgTxt(f.celdas[i])}` : '')).filter(Boolean).join(', ');
      return `• ${f.nombre}${f.productor ? ` (${f.productor})` : ''}: ${f.crudo ? cantFormato(f.formato, f.crudo) : 'nada asignado'}` +
        (f.kg && f.formato.nombre !== 'kg' ? ` = ${kgTxt(f.kg)} kg` : '') +
        (f.precio ? ` — ${fmt(f.precio)} ${f.formato.nombre === 'kg' ? 'el kg' : 'c/u'}` : '') + (reparto ? ` → ${reparto}` : '') +
        (comanda.quedan ? ` · hay ${f.hay}, queda ${f.queda}` : '');
    })].join('\n')));
  }
  if (m.kg) partes.push(`Total: ${kgTxt(m.kg)} kg`);
  return partes.join('\n\n');
}

function xlsxComanda(m) {
  const n = m.columnas.length, filas = [];
  const llena = (celdas, s) => Array.from({ length: Math.max(n, celdas.length) }, (_, i) => ({ v: celdas[i] == null ? '' : celdas[i], s }));
  if (m.previa) filas.push([{ v: 'NO ES LA PLANILLA FINAL', s: 'aviso' }]);
  filas.push([{ v: m.titulo, s: 'titulo' }], [{ v: [m.subtitulo, m.detalle].filter(Boolean).join(' · ') }], []);
  m.bolsones.forEach(b => {
    filas.push(llena([tituloBolson(b)], 'seccion'), llena(['Variedad', 'Por bolsón', 'Total a preparar', 'Productor'], 'cabecera'));
    b.items.forEach(i => filas.push([i.nombre, i.por, i.total, i.productor].map(v => ({ v, s: 'dato' }))));
    filas.push([]);
  });
  if (m.secciones.length) filas.push(llena(m.columnas.map(c => c.titulo), 'cabecera'));
  m.secciones.forEach(s => {
    filas.push(llena([s.titulo], 'seccion'));
    s.filas.forEach(f => filas.push(m.columnas.map(c => ({
      v: c.tipo === 'nombre' && f.productor ? `${f.nombre} · ${f.productor}` : (c.tipo === 'punto' && !c.de(f) ? '' : c.de(f)),
      s: c.tipo === 'total' || c.tipo === 'kg' ? 'fuerte' : 'dato' }))));
  });
  return planillaXlsx(m.titulo, filas, m.columnas.map(c => ({ nombre: 32, texto: 19 }[c.tipo] || 15)));
}

/* La imagen y el PDF: la misma tabla. La imagen es una sola hoja del alto que
   haga falta; el PDF se corta en hojas A4, entre renglones, repitiendo la
   cabecera. Siempre en los colores del modo claro. */
async function dibujarComanda(m, enHojas) {
  const C = coloresClaros();
  await Promise.all([400, 600, 700, 800].map(w => document.fonts.load(`${w} 20px Figtree`).catch(() => null)));
  const M = 40;
  const pedido = m.columnas.reduce((a, c) => a + c.ancho, 0);
  const interior = Math.max(1000, pedido), ancho = interior + M * 2;
  // Lo que sobra del ancho mínimo se lo lleva el nombre.
  const cols = m.columnas.map((c, i) => ({ ...c, ancho: c.ancho + (i ? 0 : interior - pedido) }));
  cols.reduce((x, c) => { c.x = x; return x + c.ancho; }, M);

  let ctx = document.createElement('canvas').getContext('2d');
  const letra = (peso, tam) => { ctx.font = `${peso} ${tam}px Figtree, system-ui, sans-serif`; };
  const partir = (texto, max) => {
    const lineas = []; let l = '';
    String(texto).split(' ').forEach(p => {
      const prueba = l ? `${l} ${p}` : p;
      if (ctx.measureText(prueba).width > max && l) { lineas.push(l); l = p; } else l = prueba;
    });
    return l ? [...lineas, l] : lineas;
  };
  const caja = (x, y, w, h, r, color) => { ctx.fillStyle = color; ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); ctx.fill(); };
  const linea = (y, color = C.linea, grueso = 1.5) => { ctx.fillStyle = color; ctx.fillRect(M, y, interior, grueso); };
  const texto = (t, x, y, color, al = 'left') => { ctx.fillStyle = color; ctx.textAlign = al; ctx.fillText(t, x, y); ctx.textAlign = 'left'; };

  // Cada pieza sabe su alto y dibujarse en un y.
  const piezas = [];
  const pieza = (alto, dibujar, extra) => piezas.push({ alto, dibujar, ...extra });

  if (m.previa) pieza(48, y => {
    letra(800, 19); const t = 'NO ES LA PLANILLA FINAL';
    caja(M, y, ctx.measureText(t).width + 28, 36, 7, C.neg); texto(t, M + 14, y + 25, C.sobre);
  });
  pieza(58, y => { letra(800, 48); texto(m.titulo.toUpperCase(), M, y + 44, C.marcaOsc); });
  letra(400, 23);
  const sub = [m.subtitulo, ...partir(m.detalle, interior)];
  pieza(sub.length * 30 + 22, y => { letra(400, 23); sub.forEach((t, i) => texto(t, M, y + 24 + i * 30, C.tenue)); });

  // El contenido de cada bolsón, sobre un fondo propio.
  const bx = [M + 20, M + interior * 0.32, M + interior * 0.68, M + interior * 0.72];
  m.bolsones.forEach(b => {
    const fondo = (y, h) => { ctx.fillStyle = C.blanco; ctx.fillRect(M, y, interior, h);
      ctx.fillStyle = C.marca; ctx.fillRect(M, y, 5, h); };
    pieza(88, y => {
      fondo(y, 88);
      letra(800, 24); texto(tituloBolson(b).toUpperCase(), bx[0], y + 34, C.marcaOsc);
      letra(700, 16); texto('VARIEDAD', bx[0], y + 72, C.tenue); texto('POR BOLSÓN', bx[1], y + 72, C.tenue);
      texto('TOTAL A PREPARAR', bx[2], y + 72, C.tenue, 'right'); texto('PRODUCTOR', bx[3], y + 72, C.tenue);
      ctx.fillStyle = C.marca; ctx.fillRect(bx[0], y + 84, interior - 40, 2);
    }, { sigue: true });
    b.items.forEach(i => {
      letra(600, 22);
      const nom = partir(i.nombre, bx[1] - bx[0] - 12), alto = 14 + nom.length * 26;
      pieza(alto, y => {
        fondo(y, alto);
        letra(600, 22); nom.forEach((t, k) => texto(t, bx[0], y + 27 + k * 26, C.texto));
        letra(400, 22); texto(i.por, bx[1], y + 27, C.texto);
        texto(i.total, bx[2], y + 27, C.texto, 'right'); texto(i.productor, bx[3], y + 27, C.texto);
        ctx.fillStyle = C.linea; ctx.fillRect(bx[0], y + alto - 1.5, interior - 40, 1.5);
      });
    });
    pieza(28, y => { fondo(y, 8); });
  });

  // La tabla.
  letra(700, 16);
  const titulos = cols.map(c => partir(c.titulo.toUpperCase(), c.ancho - 12));
  const altoCab = 14 + Math.max(...titulos.map(t => t.length)) * 20;
  const izquierda = c => c.tipo === 'nombre' || c.tipo === 'texto';
  const cabecera = { alto: altoCab, sigue: true, dibujar: y => {
    letra(700, 16);
    cols.forEach((c, i) => titulos[i].forEach((t, k) => {
      const yy = y + altoCab - 12 - (titulos[i].length - 1 - k) * 20;
      if (izquierda(c)) texto(t, c.x + 8, yy, C.tenue);
      else if (c.tipo === 'tilde') texto(t, c.x + c.ancho / 2, yy, C.tenue, 'center');
      else texto(t, c.x + c.ancho - 8, yy, C.tenue, 'right');
    }));
    linea(y + altoCab - 3, C.marca, 3);
  } };
  if (m.secciones.length) piezas.push(cabecera);
  m.secciones.forEach(s => {
    pieza(38, y => {
      caja(M, y, interior, 38, 0, s.propio ? C.tarjeta : C.otro);
      letra(800, 19); texto(s.titulo.toUpperCase(), M + 8, y + 26, s.propio ? C.marcaOsc : C.otroTx);
    }, { sigue: true, tabla: true });
    s.filas.forEach(f => {
      letra(600, 22);
      const nom = partir(f.nombre, cols[0].ancho - 16);
      const alto = 16 + nom.length * 26 + (f.productor ? 20 : 0);
      pieza(alto, y => {
        cols.forEach(c => {
          const v = c.de(f), der = c.x + c.ancho - 8, base = y + 29;
          if (c.tipo === 'nombre') {
            letra(600, 22); nom.forEach((t, k) => texto(t, c.x + 8, base + k * 26, C.texto));
            if (f.productor) { letra(400, 16); texto(f.productor, c.x + 8, base + nom.length * 26 - 5, C.tenue); }
          } else if (c.tipo === 'texto') { letra(400, 19); texto(v, c.x + 8, base, C.tenue); }
          else if (c.tipo === 'punto') { letra(400, 22); texto(v ? kgTxt(v) : '·', der, base, v ? C.texto : C.tenue, 'right'); }
          else if (c.tipo === 'tilde') {
            ctx.strokeStyle = C.marcaOsc; ctx.lineWidth = 2; ctx.strokeRect(c.x + c.ancho / 2 - 12, y + 9, 24, 24);
          } else if (c.tipo === 'total') { letra(800, 24); texto(kgTxt(v), der, base, C.marcaOsc, 'right'); }
          else if (c.tipo === 'kg') { letra(700, 21); texto(v === '' ? '—' : v ? `${kgTxt(v)} kg` : '·', der, base, C.marcaOsc, 'right'); }
          else { letra(700, 21); texto(v ? fmt(v) : '—', der, base, C.pos, 'right'); }
        });
        linea(y + alto - 1.5);
      }, { tabla: true });
    });
  });
  pieza(52, y => {
    letra(700, 20); if (m.kg) texto(`Total ${kgTxt(m.kg)} kg`, M + 8, y + 36, C.marcaOsc);
    letra(400, 18); texto('Proyecto Bioma · El Hoyo, Chubut', M + interior, y + 36, C.tenue, 'right');
  });

  // Repartir en hojas. `sigue`: un título no queda solo al pie de la hoja.
  const altoHoja = enHojas ? Math.floor(ancho * 841.89 / 595.28) : Infinity;
  const hojas = [[]];
  let y = M;
  piezas.forEach((p, i) => {
    let junto = p.alto;
    for (let j = i; piezas[j].sigue && piezas[j + 1]; j++) junto += piezas[j + 1].alto;
    if (y + junto > altoHoja - M && hojas[hojas.length - 1].length) {
      hojas.push([]); y = M;
      if (p.tabla) { hojas[hojas.length - 1].push({ p: cabecera, y }); y += cabecera.alto; }
    }
    hojas[hojas.length - 1].push({ p, y });
    y += p.alto;
  });
  return hojas.map(hoja => {
    const alto = enHojas ? altoHoja : y + M;
    // Un teléfono no puede con cualquier tamaño de imagen: tope de 16 Mpx.
    const escala = Math.min(2, Math.sqrt(16e6 / (ancho * alto)));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.floor(ancho * escala); lienzo.height = Math.floor(alto * escala);
    ctx = lienzo.getContext('2d');
    ctx.scale(escala, escala);
    ctx.fillStyle = C.fondo; ctx.fillRect(0, 0, ancho, alto);
    hoja.forEach(({ p, y: yy }) => p.dibujar(yy));
    return lienzo;
  });
}
