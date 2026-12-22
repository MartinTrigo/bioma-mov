/* ============================================================
   Horas mes a mes (22/12, pedido de Martín).

   Tres preguntas, en este orden:
     1. Cuántas horas hay que pagar del mes que terminó, y a quién.
     2. Cuántas horas pidió el campo cada mes, con cuánta gente.
     3. Cómo se compara con la temporada pasada.

   Sale de db.horas (mes + persona + área + actividad) y de los egresos de
   sueldos: no le pide nada nuevo al servidor y anda sin señal. Las
   temporadas viejas vienen aparte, en db.horasAnteriores (hoja «horas
   anteriores», API 18): son solo horas, sin plata, y NUNCA entran en las
   cuentas de los trabajadores.
   ============================================================ */

const API_HORAS_ANTERIORES = 18;
const MAX_CURVAS = 4;   // más curvas juntas no se distinguen, ni por color

// Lo que se está mirando. `gente` son lugares fijos: el color es del lugar,
// así sacar a uno no le cambia el color a los demás.
const horasVer = { temporada: '', area: '', actividad: '', gente: null, mes: '', mesPago: '' };

/* A quién no contar, para probar números («¿cuánto da sin los socios?»).
   Sigue en la lista, apagado, sin sumar en los totales. Vale para las dos
   tarjetas y NO se guarda: al volver a abrir la app cuentan todos, para que
   nadie pague mirando un total recortado. No cambia nada en Pagos ni en la
   planilla. */
const sinContar = new Set();
const tildeHTML = (k, nombre, resto = '') => `<label class="hm-tilde"><input type="checkbox" data-hm-cuenta="${esc(k)}" ${
  sinContar.has(k) ? '' : 'checked'} aria-label="Contar a ${esc(nombre)}">${resto}</label>`;
const enLista = xs => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs.join(''));
// A quién no se está contando, siempre a la vista, y cómo deshacerlo.
function sinContarHTML(gente, detalle) {
  const f = gente.filter(p => p.fuera);
  return `<div class="hm-fuera${f.length ? ' con' : ''}"><span>${f.length
    ? `<b>Sin contar a ${esc(enLista(f.map(p => p.nombre)))}</b>${detalle ? ` · ${detalle}` : ''}`
    : 'Tocá un nombre para no contarlo en los totales.'}</span>
    ${f.length ? '<button type="button" data-hm-todos>Contar a todos</button>' : ''}
    ${f.length < gente.length ? '<button type="button" data-hm-ninguno>No contar a nadie</button>' : ''}</div>`;
}

function mesAnterior(ym) {
  const [a, m] = ym.split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
}
function mesesDeTemporada(t) {
  const a = Number(t.slice(0, 4));
  return Array.from({ length: 12 }, (_, i) => {
    const m = MES_INICIO_TEMPORADA + i;
    return m <= 12 ? `${a}-${String(m).padStart(2, '0')}` : `${a + 1}-${String(m - 12).padStart(2, '0')}`;
  });
}
function temporadaAnterior(t) {
  const a = Number(t.slice(0, 4)) - 1;
  return `${a}-${String((a + 1) % 100).padStart(2, '0')}`;
}
const mesCorto = ym => nombreMes(ym).slice(0, 3);

/* ================= Lo que falta pagar de un mes =================
   Un pago no dice qué horas cubre: se toma que cubre primero las más viejas.
   Entonces lo que falta de un mes es lo devengado ese mes menos lo que
   sobró de los pagos después de cubrir los meses de antes. La suma de lo
   que falta de todos los meses es el saldo de la persona: la misma plata
   que muestra Pagos, repartida por mes.

   Las horas que faltan salen de la tarifa DE ESE MES (con un aumento en la
   temporada, un promedio general daría otra cantidad). */
function faltaPagar(mes, fuera = new Set()) {
  const r = { mes, gente: [], horas: 0, plata: 0, trabajadas: 0, devengado: 0,
              antesHoras: 0, antesPlata: 0, sinTarifa: [], sinCuenta: 0,
              fueraHoras: 0, fueraPlata: 0 };
  cuentasTrabajadores().forEach(c => {
    // Un pago a un nombre que no está en las horas ni en el equipo no
    // descuenta de nadie: hay que decirlo, porque infla lo que falta.
    if (!c.conocido) { r.sinCuenta += c.pagado; return; }
    let resto = c.pagado;
    const p = { k: c.k, nombre: c.nombre, fuera: fuera.has(c.k), trabajadas: 0, devengado: 0, horas: 0, plata: 0,
                antesHoras: 0, antesPlata: 0 };
    Object.keys(c.meses).sort().forEach(ym => {
      const m = c.meses[ym];
      const cubre = Math.min(Math.max(resto, 0), m.devengado);
      resto -= cubre;
      let plata = m.devengado - cubre;
      if (plata < 0.5) plata = 0;
      const horas = m.devengado ? m.horas * plata / m.devengado : 0;
      if (ym === mes) {
        Object.assign(p, { trabajadas: m.horas, devengado: m.devengado, horas, plata });
        if (m.horas && !m.devengado && !p.fuera) r.sinTarifa.push(c.nombre);
      } else if (ym < mes) {
        p.antesHoras += horas; p.antesPlata += plata;
      }
    });
    if (!p.trabajadas && !p.antesPlata) return;
    r.gente.push(p);
    if (p.fuera) { r.fueraHoras += p.horas; r.fueraPlata += p.plata; return; }
    ['horas', 'plata', 'trabajadas', 'devengado', 'antesHoras', 'antesPlata'].forEach(k => { r[k] += p[k]; });
  });
  r.gente.sort((a, b) => b.plata - a.plata || b.trabajadas - a.trabajadas || a.nombre.localeCompare(b.nombre, 'es'));
  return r;
}

const h1 = n => `${Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 1 })} h`;
const plata0 = n => fmt(Math.round(n));

function faltaPagarHTML(r) {
  const nombre = nombreMes(r.mes);
  const delMes = r.gente.filter(p => p.trabajadas);
  const cuentan = delMes.filter(p => !p.fuera).length;
  if (!r.gente.length) return `<p class="empty">No hay horas cargadas en ${esc(nombre)}.</p>`;
  const enCurso = r.mes === hoy().slice(0, 7);
  const deAntes = r.gente.filter(p => p.antesPlata);
  return `
    <p class="hm-numero"><strong>${h1(r.horas)}</strong> <span>${plata0(r.plata)}</span></p>
    <p class="hm-nota">${r.horas ? 'Es lo que falta pagar' : cuentan || !delMes.length ? 'No falta pagar nada' : 'No se está contando a nadie'} de ${esc(nombre)}${enCurso ? ', hasta ahora' : ''}.
      Se trabajaron <b>${h1(r.trabajadas)}</b> entre ${cuentan} ${cuentan === 1 ? 'persona' : 'personas'}
      (${plata0(r.devengado)})${r.trabajadas - r.horas > 0.05 ? ` y ya se pagaron ${h1(r.trabajadas - r.horas)}` : ''}.</p>
    ${sinContarHTML(r.gente, r.fueraPlata ? `son ${h1(r.fueraHoras)}, ${plata0(r.fueraPlata)} menos` : '')}
    ${delMes.length ? `<ul class="mov-list hm-gente">${delMes.map(p => `
      <li class="${p.fuera ? 'fuera' : ''}">${tildeHTML(p.k, p.nombre, `
        <div class="mov-info"><div class="mov-concepto">${esc(p.nombre)}</div>
          <div class="mov-detalle">trabajó ${h1(p.trabajadas)}${p.trabajadas - p.horas > 0.05 && p.plata
            ? ` · pagadas ${h1(p.trabajadas - p.horas)}` : ''}</div></div>
        ${p.plata ? `<span class="hm-falta"><b>${h1(p.horas)}</b><small>${plata0(p.plata)}</small></span>`
          : p.devengado ? '<span class="hm-falta pagado">✓ pagado</span>' : '<span class="hm-falta">sin tarifa</span>'}`)}
        <button type="button" class="hm-ir" data-ir-cuenta="${esc(p.k)}" title="Ver su cuenta y pagarle" aria-label="Ver la cuenta de ${esc(p.nombre)}">›</button>
      </li>`).join('')}</ul>` : ''}
    ${deAntes.length ? `<details class="hm-antes"><summary>Además, de meses anteriores: <b>${h1(r.antesHoras)}</b> · ${plata0(r.antesPlata)}</summary>
      ${deAntes.sort((a, b) => b.antesPlata - a.antesPlata)
        .map(p => `<div class="hm-antes-fila${p.fuera ? ' fuera' : ''}">${tildeHTML(p.k, p.nombre,
          `<span>${esc(p.nombre)}</span> <b>${h1(p.antesHoras)}</b> ${plata0(p.antesPlata)}`)}</div>`).join('')}</details>` : ''}
    ${r.sinTarifa.length ? `<p class="hint"><span class="alerta">⚠ Sin tarifa: ${r.sinTarifa.map(esc).join(', ')}.</span>
      Sus horas no suman en lo que hay que pagar.</p>` : ''}
    ${r.sinCuenta ? `<p class="hint"><span class="alerta">⚠ Hay ${plata0(r.sinCuenta)} en sueldos a un nombre que no está en el equipo.</span>
      No se descontaron de nadie: mirá Pagos.</p>` : ''}
    <p class="hint hm-regla">Cada pago cubre primero las horas más viejas. Con la flecha › se abre su cuenta, para pagarle.</p>
    ${horasAlHTML()}`;
}

// El mismo número, en una línea, arriba de la lista de Pagos.
function faltaPagarLineaHTML() {
  const r = faltaPagar(mesAnterior(hoy().slice(0, 7)));
  if (!r.trabajadas) return '';
  return `<button type="button" class="hm-linea" data-ver-mes>
    <span>De ${esc(nombreMes(r.mes).split(' ')[0])} falta pagar</span>
    <strong>${h1(r.horas)} · ${plata0(r.plata)}</strong></button>`;
}

/* ================= Los meses ================= */

/* Las horas de ahora más las de temporadas viejas. Si una temporada tiene
   horas de verdad, lo que diga de ella la hoja «horas anteriores» no cuenta:
   sumarlas duplicaría. */
function horasDeSiempre() {
  const vivas = new Set((db.horas || []).map(h => temporadaDe(h.mes)));
  return (db.horas || []).concat((db.horasAnteriores || []).filter(h => !vivas.has(temporadaDe(h.mes))));
}
const temporadasConHoras = () =>
  [...new Set(horasDeSiempre().map(h => temporadaDe(h.mes)).concat(temporadaDe(hoy().slice(0, 7))))].sort().reverse();

function horasPorMes(temporada, area, actividad, fuera = new Set()) {
  const r = { meses: mesesDeTemporada(temporada).map(mes => ({ mes, horas: 0, personas: 0 })), gente: [], total: 0 };
  const idx = Object.fromEntries(r.meses.map((m, i) => [m.mes, i]));
  const gente = {};
  horasDeSiempre().forEach(h => {
    const i = idx[h.mes];
    if (i === undefined || !h.trabajador || !num(h.horas)) return;
    if (area && clave(h.area) !== clave(area)) return;
    if (actividad && clave(h.actividad) !== clave(actividad)) return;
    const k = clave(h.trabajador);
    const p = gente[k] || (gente[k] = { k, nombre: h.trabajador, fuera: fuera.has(k), meses: Array(12).fill(0), total: 0 });
    p.meses[i] += num(h.horas); p.total += num(h.horas);
    if (p.fuera) return;
    r.meses[i].horas += num(h.horas); r.total += num(h.horas);
  });
  r.gente = Object.values(gente).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
  r.meses.forEach((m, i) => { m.personas = r.gente.filter(p => p.meses[i] && !p.fuera).length; });
  return r;
}

// Hasta qué mes hay algo para mostrar: en la temporada en curso, el de hoy.
function ultimoMes(r) {
  const con = r.meses.reduce((u, m, i) => (r.gente.some(p => p.meses[i]) ? i : u), -1);
  return Math.max(con, r.meses.findIndex(m => m.mes === hoy().slice(0, 7)));
}

/* ================= El gráfico =================
   Dos dibujos con los mismos meses, uno arriba del otro. No van en uno solo:
   con 500 horas de total, la curva de alguien que hizo 60 quedaba aplastada
   contra el piso. Arriba, el total (barras) y la temporada pasada (línea);
   abajo, una curva por persona elegida, con su propia escala. */
const GH = { ancho: 360, izq: 27, paso: 27.5, sup: 16, total: 124, gente: 96 };
const ghX = i => GH.izq + GH.paso * i + GH.paso / 2;

function pasoDeEscala(techo) {
  const crudo = techo / 3;
  const base = Math.pow(10, Math.floor(Math.log10(Math.max(crudo, 1))));
  return [1, 2, 5, 10].map(n => n * base).find(n => n >= crudo) || base;
}
function reglas(techo, y) {
  const paso = pasoDeEscala(techo);
  let out = '';
  for (let v = 0; v <= techo; v += paso) {
    out += `<line class="gh-regla${v ? '' : ' cero'}" x1="${GH.izq}" x2="${GH.ancho - 3}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>
      ${v ? `<text class="gh-esc" x="${GH.izq - 4}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end">${v.toLocaleString('es-AR')}</text>` : ''}`;
  }
  return out;
}
const lineaDe = (pares, clase) => `<polyline class="gh-linea ${clase}" points="${
  pares.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}"/>${
  pares.map(([x, y]) => `<circle class="gh-punto ${clase}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>`).join('')}`;
// Lo que se toca: la columna entera del mes, no la barrita.
const columnas = alto => Array.from({ length: 12 }, (_, i) =>
  `<rect class="gh-col" data-gh-mes="${i}" x="${GH.izq + GH.paso * i}" y="0" width="${GH.paso}" height="${alto}"/>`).join('');

function graficoTotal(r, previa) {
  const techo = Math.max(...r.meses.map(m => m.horas), ...(previa ? previa.meses.map(m => m.horas) : [0]), 1);
  const piso = GH.sup + GH.total;
  const y = v => piso - v / techo * GH.total;
  const enCurso = hoy().slice(0, 7);
  const barras = r.meses.map((m, i) => (m.horas ? `<rect class="gh-barra${m.mes === enCurso ? ' en-curso' : ''}"
      x="${(ghX(i) - 9).toFixed(1)}" y="${y(m.horas).toFixed(1)}" width="18" height="${(piso - y(m.horas)).toFixed(1)}" rx="3"/>` : '')).join('');
  const numeros = r.meses.map((m, i) => (m.horas ? `<text class="gh-num" x="${ghX(i).toFixed(1)}" y="${(y(m.horas) - 5).toFixed(1)}"
      text-anchor="middle">${Math.round(m.horas).toLocaleString('es-AR')}</text>` : '')).join('');
  const antes = previa ? previa.meses.map((m, i) => [m.horas, ghX(i), y(m.horas)]) : [];
  // La línea va del primer al último mes con horas: antes y después no es
  // que se trabajó cero, es que no se anotaba.
  const a = antes.findIndex(p => p[0]), b = antes.reduce((u, p, i) => (p[0] ? i : u), -1);
  const alto = piso + 34;
  return `<svg viewBox="0 0 ${GH.ancho} ${alto}" role="img" aria-label="Horas totales de cada mes">
    ${reglas(techo, y)}${barras}
    ${b >= 0 ? lineaDe(antes.slice(a, b + 1).map(p => [p[1], p[2]]), 'previa') : ''}
    ${numeros}
    ${r.meses.map((m, i) => `<text class="gh-mes" data-gh-lbl="${i}" x="${ghX(i).toFixed(1)}" y="${piso + 14}" text-anchor="middle">${mesCorto(m.mes)}</text>
      ${m.personas ? `<text class="gh-pers" x="${ghX(i).toFixed(1)}" y="${piso + 28}" text-anchor="middle">${m.personas}</text>` : ''}`).join('')}
    <text class="gh-pers" x="0" y="${piso + 28}">pers.</text>
    ${columnas(alto)}</svg>`;
}

function graficoGente(r, elegidos) {
  const fin = ultimoMes(r);
  const techo = Math.max(...elegidos.flatMap(e => e.p.meses), 1);
  const piso = GH.sup + GH.gente;
  const y = v => piso - v / techo * GH.gente;
  const alto = piso + 18;
  /* El nombre al final de cada curva, si a la derecha hay lugar (con la
     temporada completa no lo hay: quedan los botones de colores). Si dos
     terminan juntas, se separan. */
  let nombres = '';
  if (fin <= 9) {
    const fila = elegidos.map(e => ({ e, y: y(e.p.meses[fin]) })).sort((p, q) => p.y - q.y);
    fila.forEach((f, i) => { if (i) f.y = Math.max(f.y, fila[i - 1].y + 11); });
    const pasado = fila.length ? fila[fila.length - 1].y - piso : 0;
    if (pasado > 0) fila.forEach(f => { f.y -= pasado; });
    nombres = fila.map(f => `<text class="gh-nombre" x="${(ghX(fin) + 7).toFixed(1)}" y="${(f.y + 3.5).toFixed(1)}">${esc(f.e.p.nombre)}</text>`).join('');
  }
  return `<svg viewBox="0 0 ${GH.ancho} ${alto}" role="img" aria-label="Horas de cada mes de las personas elegidas">
    ${reglas(techo, y)}
    ${elegidos.map(e => lineaDe(e.p.meses.slice(0, fin + 1).map((v, i) => [ghX(i), y(v)]), 's' + (e.lugar + 1))).join('')}
    ${nombres}
    ${r.meses.map((m, i) => `<text class="gh-mes" data-gh-lbl="${i}" x="${ghX(i).toFixed(1)}" y="${piso + 14}" text-anchor="middle">${mesCorto(m.mes)}</text>`).join('')}
    ${columnas(alto)}</svg>`;
}

// Lo que dice el mes tocado, en palabras. Es el globito, pero fijo: en el
// teléfono no hay dónde apoyar el dedo sin tapar el gráfico.
function lecturaDelMes(r, previa, elegidos, i) {
  const m = r.meses[i];
  if (!m) return '';
  const antes = previa ? previa.meses[i].horas : 0;
  const partes = [m.horas ? `<b>${h1(m.horas)}</b> · ${m.personas} ${m.personas === 1 ? 'persona' : 'personas'} · ${h1(m.horas / m.personas)} cada una en promedio`
    : 'sin horas cargadas'];
  if (previa && antes) partes.push(`la temporada anterior, ${h1(antes)}`);
  const suyas = elegidos.filter(e => e.p.meses[i]).map(e => `${esc(e.p.nombre)} ${h1(e.p.meses[i])}`);
  return `<b class="hm-lee-mes">${esc(nombreMes(m.mes))}${m.mes === hoy().slice(0, 7) ? ' (sin terminar)' : ''}</b> ${partes.join(' · ')}${
    suyas.length ? `<br>${suyas.join(' · ')}` : ''}`;
}

function tablaMeses(r, previa) {
  const fin = ultimoMes(r);
  const desde = Math.max(0, r.meses.findIndex((m, i) => r.gente.some(p => p.meses[i])));
  const ms = r.meses.slice(desde, fin + 1);
  const n = v => (v ? v.toLocaleString('es-AR', { maximumFractionDigits: 1 }) : '·');
  const fila = (t, vals, total, clase) => `<tr${clase ? ` class="${clase}"` : ''}><th scope="row">${t}</th>${
    vals.map(v => `<td>${n(v)}</td>`).join('')}<td class="tot">${total === null ? '' : n(total)}</td></tr>`;
  const cuentan = r.gente.filter(p => !p.fuera).length;
  const prev = previa ? previa.meses.slice(desde, fin + 1).map(m => m.horas) : [];
  return `<div class="hm-tabla-caja"><table class="hm-tabla">
    <thead><tr><th scope="col">horas</th>${ms.map(m => `<th scope="col">${mesCorto(m.mes)}${m.mes === hoy().slice(0, 7) ? '*' : ''}</th>`).join('')}<th scope="col">total</th></tr></thead>
    <tbody>${r.gente.map(p => fila(tildeHTML(p.k, p.nombre, `<span>${esc(p.nombre)}</span>`),
      p.meses.slice(desde, fin + 1), p.total, p.fuera ? 'fuera' : '')).join('')}</tbody>
    <tfoot>${fila('Total', ms.map(m => m.horas), r.total, 'suma')}
      ${fila('Personas', ms.map(m => m.personas), null)}
      ${fila('Promedio', ms.map(m => (m.personas ? m.horas / m.personas : 0)), cuentan ? r.total / cuentan : null)}
      ${previa ? fila('Temp. anterior', prev, prev.reduce((s, v) => s + v, 0), 'previa') : ''}</tfoot></table></div>
    <p class="hint">Promedio: horas por persona que trabajó ese mes.${ms.some(m => m.mes === hoy().slice(0, 7)) ? ' * Mes sin terminar.' : ''}${
      previa ? ' El total de la temporada anterior suma los mismos meses.' : ''}</p>`;
}

/* ================= Dibujar ================= */

// Cambia las opciones solo si son otras: rehacer un desplegable abierto lo cierra.
function opciones(sel, lista, valor) {
  const html = lista.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
  if (sel._html !== html) { sel.innerHTML = html; sel._html = html; }
  sel.value = valor;
}

function renderHorasMes() {
  const card = $('#card-horas-mes');
  if (!card) return;
  const hay = horasDeSiempre().length > 0;
  card.classList.toggle('hidden', !hay);
  $('#card-pagar-mes').classList.toggle('hidden', !(db.horas || []).length);
  if (!hay) return;

  // --- Lo que falta pagar ---
  const pasado = mesAnterior(hoy().slice(0, 7));
  const mesesPago = [...new Set((db.horas || []).map(h => h.mes).concat(pasado))].sort().reverse();
  if (!mesesPago.includes(horasVer.mesPago)) horasVer.mesPago = pasado;
  opciones($('#hm-mes-pago'), mesesPago.map(m => [m, nombreMes(m)]), horasVer.mesPago);
  $('#hm-pagar').innerHTML = faltaPagarHTML(faltaPagar(horasVer.mesPago, sinContar));

  // --- Filtros ---
  const temporadas = temporadasConHoras();
  if (!temporadas.includes(horasVer.temporada)) horasVer.temporada = temporadaDe(hoy().slice(0, 7));
  const suyas = horasDeSiempre().filter(h => temporadaDe(h.mes) === horasVer.temporada);
  const unicos = (lista) => [...new Map(lista.filter(Boolean).map(x => [clave(x), x])).values()]
    .sort((a, b) => a.localeCompare(b, 'es'));
  const areas = unicos(suyas.map(h => h.area));
  if (!areas.includes(horasVer.area)) horasVer.area = '';
  const acts = unicos(suyas.filter(h => !horasVer.area || clave(h.area) === clave(horasVer.area)).map(h => h.actividad));
  if (!acts.includes(horasVer.actividad)) horasVer.actividad = '';
  opciones($('#hm-temporada'), temporadas.map(t => [t, 'Temporada ' + t]), horasVer.temporada);
  opciones($('#hm-area'), [['', 'Todas las áreas'], ...areas.map(a => [a, a])], horasVer.area);
  opciones($('#hm-actividad'), [['', 'Todas las actividades'], ...acts.map(a => [a, a])], horasVer.actividad);

  const r = horasPorMes(horasVer.temporada, horasVer.area, horasVer.actividad, sinContar);
  /* La temporada anterior se compara con el mismo filtro. Si de aquella no
     se anotaba en qué se trabajaba, no se dibuja y se dice: una línea en
     cero parecería que no hubo trasplantes. */
  const tPrev = temporadaAnterior(horasVer.temporada);
  const dePrev = horasDeSiempre().filter(h => temporadaDe(h.mes) === tPrev);
  const filtrando = horasVer.area || horasVer.actividad;
  const prevSinDetalle = filtrando && dePrev.length && !dePrev.some(h => (horasVer.actividad ? h.actividad : h.area));
  const previa = dePrev.length && !prevSinDetalle ? horasPorMes(tPrev, horasVer.area, horasVer.actividad, sinContar) : null;

  // --- Las personas elegidas: de entrada, las tres con más horas ---
  if (!horasVer.gente) {
    horasVer.gente = Array(MAX_CURVAS).fill('');
    r.gente.slice(0, 3).forEach((p, i) => { horasVer.gente[i] = p.k; });
  }
  const elegidos = horasVer.gente.map((k, lugar) => ({ lugar, p: r.gente.find(p => p.k === k) })).filter(e => e.p);

  const avisos = [];
  if (prevSinDetalle) avisos.push(`De la temporada ${tPrev} no hay áreas ni actividades anotadas: con un filtro puesto no se puede comparar.`);
  if (!dePrev.length && horasVer.temporada === temporadaDe(hoy().slice(0, 7)) && urlSync()
      && !((db.apiServidor || 0) >= API_HORAS_ANTERIORES)) {
    avisos.push('Para comparar con la temporada pasada falta la «Nueva versión» del script de bioma-db.');
  }
  if (!r.gente.length) {
    $('#hm-cuerpo').innerHTML = `<p class="empty">Sin horas con ese filtro en la temporada ${esc(horasVer.temporada)}.</p>`;
    return;
  }

  const conHoras = r.meses.map((m, i) => (m.horas ? i : -1)).filter(i => i >= 0);
  let i = r.meses.findIndex(m => m.mes === horasVer.mes);
  if (i < 0) i = conHoras.includes(r.meses.findIndex(m => m.mes === pasado))
    ? r.meses.findIndex(m => m.mes === pasado) : conHoras[conHoras.length - 1];

  $('#hm-cuerpo').innerHTML = `
    ${r.gente.some(p => p.fuera) ? sinContarHTML(r.gente) : ''}
    <div class="fg-leyenda hm-leyenda">
      <span><i class="m-total"></i> total del mes</span>
      ${r.meses.some(m => m.horas && m.mes === hoy().slice(0, 7)) ? '<span><i class="m-total en-curso"></i> sin terminar</span>' : ''}
      ${previa ? `<span><i class="m-previa"></i> temporada ${esc(tPrev)}</span>` : ''}
    </div>
    <div class="gh">${graficoTotal(r, previa)}</div>
    <p class="hm-lee" aria-live="polite"></p>
    <h4>Por persona</h4>
    <div class="hm-chips">${r.gente.map(p => {
      const lugar = horasVer.gente.indexOf(p.k);
      return `<button type="button" data-hm-quien="${esc(p.k)}" aria-pressed="${lugar >= 0}"${
        lugar >= 0 ? ` class="s${lugar + 1}"` : ''}><i></i>${esc(p.nombre)}</button>`;
    }).join('')}</div>
    ${elegidos.length ? `<div class="gh">${graficoGente(r, elegidos)}</div>`
      : '<p class="empty">Tocá un nombre para ver su curva.</p>'}
    ${avisos.map(a => `<p class="hint">${esc(a)}</p>`).join('')}
    ${tablaMeses(r, previa)}`;

  const marcar = (j) => {
    if (!r.meses[j]) return;
    horasVer.mes = r.meses[j].mes;
    $('#hm-cuerpo .hm-lee').innerHTML = lecturaDelMes(r, previa, elegidos, j);
    $$('#hm-cuerpo [data-gh-mes]').forEach(c => c.classList.toggle('sel', Number(c.dataset.ghMes) === j));
    $$('#hm-cuerpo [data-gh-lbl]').forEach(c => c.classList.toggle('sel', Number(c.dataset.ghLbl) === j));
  };
  marcar(i);
  $$('#hm-cuerpo [data-gh-mes]').forEach(c => {
    c.addEventListener('click', () => marcar(Number(c.dataset.ghMes)));
    c.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') marcar(Number(c.dataset.ghMes)); });
  });
  $$('#hm-cuerpo [data-hm-quien]').forEach(b => b.addEventListener('click', () => elegirPersona(b.dataset.hmQuien)));
}

function elegirPersona(k) {
  const esta = horasVer.gente.indexOf(k);
  if (esta >= 0) horasVer.gente[esta] = '';
  else {
    // Un lugar ocupado por alguien que no figura con este filtro está libre.
    const visibles = new Set($$('#hm-cuerpo [data-hm-quien]').map(b => b.dataset.hmQuien));
    const libre = horasVer.gente.findIndex(q => !visibles.has(q));
    if (libre < 0) { toast(`Hasta ${MAX_CURVAS} curvas a la vez: sacá una primero`); return; }
    horasVer.gente[libre] = k;
  }
  renderHorasMes();
  const b = $$('#hm-cuerpo [data-hm-quien]').find(x => x.dataset.hmQuien === k);
  if (b) b.focus({ preventScroll: true });
}

[['#hm-mes-pago', 'mesPago'], ['#hm-area', 'area'], ['#hm-actividad', 'actividad'], ['#hm-temporada', 'temporada']]
  .forEach(([sel, campo]) => $(sel).addEventListener('change', e => {
    horasVer[campo] = e.target.value;
    // Otra temporada es otra gente.
    if (campo === 'temporada') { horasVer.gente = null; horasVer.mes = ''; }
    renderHorasMes();
  }));

// De una persona a su cuenta en Pagos, donde se registra el pago.
function irACuenta(k) {
  cuentaAbierta = k;
  $('.tabbar button[data-tab="pagos"]').click();
  window.scrollTo(0, 0);
}
/* Contar o no a alguien. Se redibuja todo, así que se conserva lo que estaba
   abierto, la tabla corrida y dónde estaba el foco. */
function recontar(cambio, tarjeta, k) {
  const abierto = !!$('#hm-pagar .hm-antes[open]');
  const lugar = $$(`${tarjeta} [data-hm-cuenta]`).indexOf(document.activeElement);
  const corrida = $('#hm-cuerpo .hm-tabla-caja') ? $('#hm-cuerpo .hm-tabla-caja').scrollLeft : 0;
  cambio();
  renderHorasMes();
  if (abierto && $('#hm-pagar .hm-antes')) $('#hm-pagar .hm-antes').open = true;
  if ($('#hm-cuerpo .hm-tabla-caja')) $('#hm-cuerpo .hm-tabla-caja').scrollLeft = corrida;
  const b = $$(`${tarjeta} [data-hm-cuenta]`)[lugar];
  if (b && b.dataset.hmCuenta === k) b.focus({ preventScroll: true });
}
['#hm-pagar', '#hm-cuerpo'].forEach(tarjeta => {
  $(tarjeta).addEventListener('change', e => {
    const k = e.target.dataset.hmCuenta;
    if (k === undefined) return;
    recontar(() => (e.target.checked ? sinContar.delete(k) : sinContar.add(k)), tarjeta, k);
  });
  $(tarjeta).addEventListener('click', e => {
    if (e.target.closest('[data-hm-todos]')) recontar(() => sinContar.clear(), tarjeta);
    if (e.target.closest('[data-hm-ninguno]')) {
      recontar(() => $$(`${tarjeta} [data-hm-cuenta]`).forEach(x => sinContar.add(x.dataset.hmCuenta)), tarjeta);
    }
  });
});
$('#hm-pagar').addEventListener('click', e => {
  const li = e.target.closest('[data-ir-cuenta]');
  if (li) irACuenta(li.dataset.irCuenta);
});
$('#pagos-contenido').addEventListener('click', e => {
  if (!e.target.closest('[data-ver-mes]')) return;
  horasVer.mesPago = '';
  $('.tabbar button[data-tab="resumen"]').click();
  $('#card-pagar-mes').scrollIntoView({ block: 'start' });
});
