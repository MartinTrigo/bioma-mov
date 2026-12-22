/* ============================================================
   Armar archivos sin librerías (22/12): una planilla .xlsx y un PDF hecho
   de imágenes. No saben nada de la oferta: los usa js/comanda.js.
   ============================================================ */

const bytesDe = txt => new TextEncoder().encode(txt);

/* ---- ZIP sin comprimir (un .xlsx es un zip de XML) ---- */
const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(b) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i++) c = TABLA_CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function zip(archivos, mime) {
  const partes = [], indice = [];
  let pos = 0;
  const cabecera = (firma, campos) => {   // [valor, bytes]…, en little-endian
    const b = [...firma];
    campos.forEach(([v, n]) => { for (let i = 0; i < n; i++) b.push(Math.floor(v / 2 ** (8 * i)) & 255); });
    return new Uint8Array(b);
  };
  archivos.forEach(([nombre, txt]) => {
    const n = bytesDe(nombre), d = bytesDe(txt);
    // versión, nombres en UTF-8, sin comprimir, hora 0, fecha 1/1/2026
    const comun = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x5C21, 2], [crc32(d), 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    const local = cabecera([0x50, 0x4B, 3, 4], comun);
    partes.push(local, n, d);
    indice.push(cabecera([0x50, 0x4B, 1, 2], [[20, 2], ...comun, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]]), n);
    pos += local.length + n.length + d.length;
  });
  const largo = indice.reduce((a, b) => a + b.length, 0);
  const fin = cabecera([0x50, 0x4B, 5, 6], [[0, 2], [0, 2], [archivos.length, 2], [archivos.length, 2], [largo, 4], [pos, 4], [0, 2]]);
  return new Blob([...partes, ...indice, fin], { type: mime });
}

/* Una hoja. filas: listas de celdas { v, s } (v número o texto; s, un nombre
   de ESTILOS_XLSX). anchos: en caracteres. Los números van como números, así
   se pueden sumar. */
const ESTILOS_XLSX = ['', 'titulo', 'cabecera', 'seccion', 'dato', 'fuerte', 'aviso'];
function planillaXlsx(nombreHoja, filas, anchos) {
  const x = t => esc(t).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const letra = i => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26);
  const celda = (c, f, i) => {
    if (!c) return '';
    const s = Math.max(0, ESTILOS_XLSX.indexOf(c.s || '')), ref = letra(i) + (f + 1);
    if (typeof c.v === 'number') return `<c r="${ref}" s="${s}"><v>${Math.round(c.v * 1000) / 1000}</v></c>`;
    return c.v === '' || c.v == null ? `<c r="${ref}" s="${s}"/>`
      : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(c.v)}</t></is></c>`;
  };
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const P = 'http://schemas.openxmlformats.org/package/2006/';
  const T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  // Los colores de la marca en claro, sin el #.
  const C = coloresClaros(), rgb = c => 'FF' + c.replace('#', '').toUpperCase();
  const relleno = c => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb(c)}"/></patternFill></fill>`;
  const fuente = (tam, negrita, c) => `<font>${negrita ? '<b/>' : ''}<sz val="${tam}"/><color rgb="${rgb(c)}"/><name val="Calibri"/></font>`;
  const xf = (f, r, b, extra = '') => `<xf numFmtId="0" fontId="${f}" fillId="${r}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1"${extra ? ' applyAlignment="1"' : ''}>${extra}</xf>`;
  return zip([
    ['[Content_Types].xml', `${xml}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/></Types>`],
    ['_rels/.rels', `${xml}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${xml}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="${x(nombreHoja.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${xml}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${xml}<styleSheet xmlns="${M}"><fonts count="6">${fuente(11, false, C.texto)}${fuente(18, true, C.marcaOsc)}${fuente(11, true, C.sobre)}${fuente(11, true, C.marcaOsc)}${fuente(11, true, C.texto)}${fuente(11, true, C.neg)}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${relleno(C.marca)}${relleno(C.tarjeta)}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="${rgb(C.linea)}"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7">${xf(0, 0, 0)}${xf(1, 0, 0)}${xf(2, 2, 0, '<alignment vertical="center" wrapText="1"/>')}${xf(3, 3, 0)}${xf(0, 0, 1)}${xf(4, 0, 1)}${xf(5, 0, 0)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${xml}<worksheet xmlns="${M}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols>${anchos.map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join('')}</cols><sheetData>${filas.map((f, n) => `<row r="${n + 1}">${f.map((c, i) => celda(c, n, i)).join('')}</row>`).join('')}</sheetData><pageMargins left="0.4" right="0.4" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" fitToWidth="1" fitToHeight="0"/></worksheet>`]
  ], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

const blobDeLienzo = (lienzo, mime, calidad) => new Promise((ok, mal) =>
  lienzo.toBlob(b => (b ? ok(b) : mal(new Error('sin imagen'))), mime, calidad));

/* Un PDF A4 con una imagen por hoja (cada lienzo, al ancho de la hoja). */
async function pdfDeLienzos(lienzos) {
  const A4 = [595.28, 841.89];
  const partes = [], donde = [];
  let pos = 0;
  const poner = b => { const d = typeof b === 'string' ? bytesDe(b) : b; partes.push(d); pos += d.length; };
  const objeto = (n, txt, datos) => {
    donde[n] = pos;
    poner(`${n} 0 obj\n${txt}`);
    if (datos) { poner('\nstream\n'); poner(datos); poner('\nendstream'); }
    poner('\nendobj\n');
  };
  poner('%PDF-1.4\n');
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objeto(2, `<< /Type /Pages /Count ${lienzos.length} /Kids [${lienzos.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  for (let i = 0; i < lienzos.length; i++) {
    const l = lienzos[i], n = 3 + i * 3;
    const jpg = new Uint8Array(await (await blobDeLienzo(l, 'image/jpeg', 0.92)).arrayBuffer());
    const alto = A4[0] * l.height / l.width;
    const dibujo = bytesDe(`q ${A4[0]} 0 0 ${alto.toFixed(2)} 0 ${(A4[1] - alto).toFixed(2)} cm /I Do Q`);
    objeto(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.join(' ')}] /Resources << /XObject << /I ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`);
    objeto(n + 1, `<< /Type /XObject /Subtype /Image /Width ${l.width} /Height ${l.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
    objeto(n + 2, `<< /Length ${dibujo.length} >>`, dibujo);
  }
  const total = 3 + lienzos.length * 3, tabla = pos;
  poner(`xref\n0 ${total}\n0000000000 65535 f \n` +
    donde.slice(1).map(d => String(d).padStart(10, '0') + ' 00000 n \n').join('') +
    `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${tabla}\n%%EOF`);
  return new Blob(partes, { type: 'application/pdf' });
}
