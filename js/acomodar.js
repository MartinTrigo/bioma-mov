/* ============================================================
   Tarjetas en columnas, según el ancho de la ventana (22/12, pedido de
   Martín: que no quede una tira larga con los costados vacíos).

   En el teléfono no hace nada: una debajo de la otra. Con lugar, las reparte
   en dos o tres columnas sin huecos entre tarjetas de distinto alto (una
   grilla común los deja). Cada tarjeta va a la columna más corta, en el
   orden en que está en la página.

   Una vez repartidas se quedan en su columna aunque cambien de alto: tocar un
   nombre en el gráfico no puede mandar otra tarjeta para el otro lado. Se
   vuelve a repartir si cambia la cantidad de columnas, si aparece o se va una
   tarjeta, o si quedaron muy desparejas.
   ============================================================ */

const SEPARACION = 14;   // la misma que el margen de .card

function acomodar(sel) {
  const caja = $(sel);
  if (!caja || !window.ResizeObserver) return;
  let reparto = null, llave = '';

  const repartir = (altos, n) => {
    const cols = Array(n).fill(0);
    return altos.map(a => {
      const c = cols.indexOf(Math.min(...cols));
      cols[c] += a + SEPARACION;
      return c;
    });
  };
  const largo = (altos, donde, n) => {
    const cols = Array(n).fill(0);
    altos.forEach((a, i) => { cols[donde[i]] += a + SEPARACION; });
    return Math.max(...cols);
  };

  const poner = () => {
    const ancho = caja.clientWidth;
    if (!ancho) return;   // la solapa no está a la vista
    const tarjetas = [...caja.children];
    const n = ancho >= 1380 ? 3 : ancho >= 860 ? 2 : 1;
    caja.classList.toggle('en-columnas', n > 1);
    caja.style.gridTemplateColumns = n > 1 ? `repeat(${n}, minmax(0, 1fr))` : '';
    if (n === 1) {
      tarjetas.forEach(t => { t.style.gridColumn = t.style.gridRow = ''; });
      reparto = null; llave = '';
      return;
    }
    const vistas = tarjetas.filter(t => t.offsetParent !== null || t.offsetHeight);
    const altos = vistas.map(t => Math.ceil(t.getBoundingClientRect().height));
    const nueva = n + '|' + vistas.map(t => tarjetas.indexOf(t)).join();
    const propuesta = repartir(altos, n);
    if (nueva !== llave || largo(altos, propuesta, n) < largo(altos, reparto, n) * 0.75) {
      llave = nueva; reparto = propuesta;
    }
    const fila = Array(n).fill(1);
    vistas.forEach((t, i) => {
      const c = reparto[i], alto = altos[i] + SEPARACION;
      t.style.gridColumn = String(c + 1);
      t.style.gridRow = `${fila[c]} / span ${alto}`;
      fila[c] += alto;
    });
  };

  const mirar = new ResizeObserver(() => requestAnimationFrame(poner));
  mirar.observe(caja);
  [...caja.children].forEach(t => mirar.observe(t));
}

acomodar('#tab-resumen');
