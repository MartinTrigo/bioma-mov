# Bioma · Gestión económica — contexto del proyecto

Este archivo se lee solo al abrir el proyecto. Es la memoria: qué es esto,
cómo está hecho, qué se decidió y qué errores ya cometimos.
Antes de proponer cambios, leer también `PLAN.md` (fases) y
`DECISIONES.md` (por qué las cosas son como son + registro de errores).

## Qué es

App de gestión económica del **Proyecto Bioma**, emprendimiento agroecológico
que produce en **Chacra Tica** (Comarca Andina del Paralelo 42).

- **Socios:** Luna, Tomi, Belu, Nati, Luis y Martín.
- **Sincronización por cambios (01/10):** la app manda solo lo tocado desde
  la última sincronización (`subidoHasta` en `sincro.js`) y una vez por día
  todo. Todo lo que modifique un registro **tiene que poner `mod: Date.now()`**:
  si no, no viaja. Importar un respaldo pone `subidoHasta` en 0.
- **Y la respuesta trae solo lo que cambió (API 12):** cada lista viaja con
  su firma y vuelve "sin cambios" si la app ya la tiene (DECISIONES 16). Si se
  suma un campo a una hoja, va en `COLUMNAS` y con eso entra en la firma.
- **La usan Martín y Luna (Administración) y Jota (Comercialización)**, cada
  uno con su código desde el 21/12 (ver «Acceso»). Los demás socios están en
  AMA Producción, no acá.
- **App publicada:** <https://martintrigo.github.io/bioma-mov/>
- **Planilla:** `bioma-db` en Drive, carpeta del proyecto.
- **Repositorio: PÚBLICO.** Nunca subir la URL del Web App ni datos reales.

## La temporada

Bioma no se maneja por año calendario sino **por temporada, que arranca en
julio**. Saberlo cambia cómo se lee cualquier número: comparar enero con
febrero no dice nada si uno es plena cosecha y el otro también, pero comparar
julio con noviembre es comparar dos mundos.

| mes | qué pasa |
|---|---|
| **julio** | planificación de la temporada que empieza |
| **agosto** | primeras siembras |
| set–oct | trasplantes |
| **noviembre** | primeras cosechas |
| nov–**mayo** | cosecha y venta, el grueso del movimiento |
| **junio** | receso de invierno |

Así que "2026-27" va del 1/7/2026 al 30/6/2027. Está en
`MES_INICIO_TEMPORADA` dentro de `Economia.gs`, y es lo único que hay que
cambiar si el corte se corre algún año.

Consecuencias prácticas: los ingresos se concentran en el verano y los
egresos de horas arrancan mucho antes, así que **un balance negativo entre
agosto y octubre es lo normal**, no una alarma. Al mostrar un mes suelto
conviene decir en qué etapa cae.

## El ecosistema

Desde el 23/10/2026 todo el sistema vive en `C:\MARTO\INFORMATICA\AMA\` (el
mapa está en `AMA\CLAUDE.md`) y en GitHub de MartinTrigo:

| Proyecto | Carpeta | Qué hace | Relación con esta app |
|---|---|---|---|
| **AMA Producción** | `AMA\produccion` (repo `MonAgric`) | Chacras, bancales, siembras, cosechas, objetivos, horas | Carga las horas; muestra las cuentas y el resumen económico que sirve esta app |
| **AMA Economía** | `AMA\economia` (repo `bioma-mov`) | Esta app: economía y comercialización | — |
| **Planilla de horas** | `AMA\_archivo\horas-bioma` (repo `bioma-horas`) | Horas de trabajo de los socios (su Web App está archivado) | Los sueldos aparecen como egresos acá |
| **Cocina Viva** | `INFORMATICA\Cocina Viva` | Ventas, stock y consignación de fermentos | **Modelo a imitar**: más madura, misma arquitectura |
| **BioSalud** | `INFORMATICA\AppBio` | Base de la futura AMA Salud | Podría aportar datos algún día |

**AMA = Aplicaciones para el Manejo Agroecológico** (28/9/2026), con tres
versiones: **AMA Producción**, **AMA Economía** (esta) y **AMA Salud** (a
futuro). Los repositorios conservan sus nombres viejos: renombrarlos rompería
los enlaces y las instalaciones. Lo mejor es abrir la conversación en la
carpeta `AMA`: así se ven las dos apps sin pedir acceso.

Cuando haya que resolver algo que Cocina Viva ya resolvió (ventas con detalle,
remitos, consignación, control de acceso), **mirar cómo lo hizo ahí antes de
inventar**: `C:\MARTO\INFORMATICA\Cocina Viva\docs\js\`.

## Arquitectura

PWA en HTML + CSS + JavaScript puro. **Sin frameworks, sin dependencias, sin
compilación.** Se edita un archivo y se recarga.

```
index.html          las pantallas
styles.css          estilo (paleta verde/tierra del logo)
js/util.js          helpers: $, fmt, fechas, esc, toast
js/db.js            estado local (localStorage) y su esquema
js/acceso.js        la credencial de este teléfono y el permiso (21/12)
js/sincro.js        sincronización con la planilla
js/movimientos.js   egresos (los ingresos se cargan desde Ventas)
js/deudas.js        deudas
js/categorias.js    las categorías de productos y su editor en Ajustes (22/12)
js/productos.js     catálogo y precios
js/ventas.js        ventas por producto y punto de venta
js/ventas-importar.js  importar la descarga de la tienda virtual
js/resumen.js       resumen mensual
js/proyeccion.js    lo planificado en AMA Producción × los precios de acá
js/semana.js        el stock del viernes: Tica (AMA Producción), con precios
                    de venta (Fase 4.7). El bloque de proveedores no tiene
                    fuente: la planilla de Nati se descartó el 10/11
js/puntos.js        los puntos de venta de la Oferta y su editor (22/12)
js/archivos.js      armar un .xlsx y un PDF sin librerías (22/12)
js/comanda.js       bajar o mandar la Oferta: imagen, texto, planilla, PDF
js/oferta.js        pestaña Oferta (19/12): repartir el stock de la semana
                    entre el bolsón y los puntos de venta
js/pagos.js         pestaña Pagos: la cuenta de cada trabajador y registrar
                    sus pagos (se guardan como egresos de sueldos)
js/horas.js         Resumen: falta pagar del mes y horas mes a mes (22/12)
js/temporadas.js    pestaña Temporadas: cierres, deuda vieja, aportes (22/12)
js/reparto.js       Pagos: «Repartir un pago» (22/12)
js/rentabilidad.js  pestaña Puntos: el dibujo y el control por egresos (28/12)
js/canales.js       pestaña Puntos: la guía de costos de cada canal (28/12)
js/acomodar.js      reparte las tarjetas de Resumen en columnas (22/12)
js/respaldo.js      exportar / importar
js/equipo.js        Ajustes → Acceso y la pantalla Equipo (21/12)
app.js              arranque y pestañas (se carga ÚLTIMO)
apps-script/Code.gs  el "servidor": vive en la planilla
apps-script/Cuentas.gs  endpoint SOLO LECTURA de cuentas de trabajadores,
                        proyecto de Apps Script APARTE (ver CUENTAS.md)
apps-script/Economia.gs endpoint SOLO LECTURA del resumen económico,
                        otro proyecto APARTE (ver ECONOMIA.md)
apps-script/stock-proveedores/  DESCARTADO (10/11): la planilla de Nati para
                        proveedores no se hace. Código sin usar
```

Los scripts se cargan en ese orden con `<script>` clásicos; no son módulos ES.
Al agregar un archivo nuevo hay que sumarlo a `index.html` **y** a `sw.js`.

**Publicación:** GitHub Pages sirve desde la raíz de `main`. Cada `git push`
publica. Al cambiar archivos hay que subir `CACHE` en `sw.js` (`bioma-vN`).

## Estilo (10/10)

Letra **Figtree** (en `fuentes/`, licencia OFL; la misma que AMA Producción)
y paleta **Trigo** (21/12; antes vino): encabezado amarillo trigo con letra
oscura (`--cab`, `--cab-tx`; sus botones, `--cab-boton`) y la marca en ámbar,
con modo claro y oscuro. El oscuro sigue al teléfono salvo
que se elija en **Ajustes** (`bioma_tema` → `data-tema` en
`<html>`, aplicado en el `<head>` antes de dibujar). **Arriba hay tres
botones** (19/12, el primero desde el 20/12): ▦ la planilla (`#btnPlanilla`, abre
bioma-db; la dirección la manda el servidor al sincronizar y se guarda en
`bioma-planilla-url`, nunca en el código), ↻ sincronizar (queda a la vista
porque la app no se sincroniza sola al abrirse) y la ruedita ⚙ (`#btnExport`,
abre Ajustes: apariencia, sincronización y respaldo). **Debajo, un botón desplegable
con las dos áreas de trabajo (19/12)**, cada una con su ícono y su color
(`--area-conta` ámbar, el de la marca, y `--area-ventas` verde; la barra de abajo toma el del
área elegida vía `data-area` en `<html>`): **Contabilidad** (Ingresos —la pestaña de ventas—, Egresos,
Pagos, Deudas, Proyección, Resumen, Puntos, Temporadas) **y Ventas** (Productos, Stock, Oferta).
La barra de abajo muestra solo las pestañas del área elegida (`data-area` en
cada botón, `elegirArea` en `app.js`); cada área recuerda su última pestaña
(`bioma-area-tab-…`) y el área queda guardada (`bioma-area`). Una pestaña
nueva necesita su `data-area`. **Todo color va por las
variables de `:root` en `styles.css`**, que se redefinen para el oscuro. La
marca (`--marca*`, ámbar) no se mezcla con el código de los montos: `--pos`
verde (ingresos, a favor, pagado), `--tierra` terracota (egresos; era ocre y
con la marca ámbar se confundía), `--neg` rojo con su "−" (negativos,
deudas). Sobre el trigo la letra blanca no se lee: va oscura. Letra sobre un fondo de color:
`--sobre-color` (blanca en claro, oscura en oscuro).

## Acceso: un código por persona (21/12, API 16)

Como AMA Producción (de donde salen las reglas) y Cocina Viva:

- Cada persona canjea **una vez** un código (`BIOMA-XXXX`) y su teléfono guarda
  una credencial larga (`bioma_credencial`); la planilla guarda solo su
  **huella SHA-256**. Cada pedido viaja con ella (`Acceso.cuerpo`).
- Tres hojas **ocultas** en bioma-db: `equipo` (nombre, permiso, activo),
  `invitaciones` y `dispositivos`. Se manejan desde **Ajustes → Equipo y
  códigos** (solo Administración): código nuevo, permiso, baja, anular.
- **El permiso es de la persona**, no del teléfono, y **el nombre lo pone quien
  crea el código** (lecciones de Producción). Un código sirve solo si dice
  exactamente «Libre» (de Cocina Viva). La baja apaga todos sus teléfonos y
  sus códigos sin usar en el acto. Nadie puede darse de baja ni cambiarse el
  permiso a sí mismo.
- **Comercialización** escribe y recibe solo productos, oferta y productores
  (`recortarEntrada_`, `recortarSalida_`): movimientos, deudas y ventas vuelven
  como «sin cambios» y la app los vacía (`vaciarLoAjeno`); no recibe horas,
  conceptos ni la dirección de la planilla. Sus tumbas no pueden borrar
  nada ajeno. En pantalla tiene solo el área Ventas. **El recorte lo hace el
  servidor**: esconder pestañas no es la seguridad.
- **Transición**: mientras la entrada sin código esté abierta (propiedad del
  documento `entradaSinCodigo` vacía), un pedido sin credencial pasa con todos
  los permisos, como antes. Se cierra desde Equipo, y **solo desde un teléfono
  con código de Administración activado** (si no, te dejarías afuera).
  Cerrada, `doGet` tampoco devuelve nada.
- El acceso se recuerda 2 minutos (CacheService); la baja lo olvida en el acto.
- El enlace de un código trae la dirección y el código juntos
  (`#sync=…&codigo=…`): abre, conecta y activa.
- Pruebas: la sección «Acceso» de `apps-script/pruebas-servidor.html`.

## Reglas duras (romperlas ya causó problemas reales)

1. **La planilla manda.** La hoja `conceptos` es la única fuente de verdad de
   los conceptos. La app **jamás** sube su lista completa: solo los creados con
   "+ agregar nuevo…". El servidor ignora conceptos de clientes que no envíen
   `cliente: 2`.
2. **Nunca borrar por ausencia.** Un registro local solo se elimina si el
   servidor confirma su tumba (`borrados`). Una respuesta vacía o incompleta
   jamás debe vaciar el dispositivo. **Y el servidor nunca vacía una hoja**
   (01/10, API 11): escribe por cambios, renglón por renglón
   (`guardarCambios_`). Reescribir la hoja entera dejaba una ventana en la que,
   si el script se cortaba, las ventas viejas se perdían (DECISIONES 14).
   **Y nunca pisar lo que se tocó mientras el pedido viajaba** (28/09): la
   sincronización tarda varios segundos, y reemplazar la lista local por la
   respuesta borraba en silencio los cambios hechos en ese rato (precios que
   "volvían" al valor viejo). `sincronizar()` anota cuándo salió el pedido,
   conserva lo modificado o borrado después y vuelve a sincronizar.
3. **Protocolo versionado.** El servidor responde `api: N` y la app descarta
   toda respuesta sin ese campo. Así una implementación vieja del Apps Script
   no puede corromper los datos.
4. **Al actualizar el Apps Script**: Implementar → **Administrar
   implementaciones** → ✏ → Nueva versión. Nunca "Nueva implementación": crea
   otra URL y quedan dos versiones peleando.
5. **Nada de secretos en el repo.** Es público. Hasta el 21/12 la URL del Web
   App era la contraseña de los datos; con la entrada sin código cerrada,
   sola ya no abre nada (ver «Acceso»), pero igual no va al repo.
6. **Verificar en el navegador antes de publicar.** Levantar
   `python -m http.server 8642` y ejercitar el cambio de verdad, no solo leer
   el código. Los peores errores de este proyecto pasaron por no hacerlo.

## Cómo trabajar acá

```bash
# probar local
python -m http.server 8642      # y abrir http://localhost:8642

# probar el servidor (Code.gs) contra una planilla simulada, sin tocar bioma-db:
#   http://localhost:8642/apps-script/pruebas-servidor.html
# Correrla antes de implementar cualquier cambio en Code.gs: tiene que dar
# todo en verde. Para comparar con la versión anterior, copiar el Code.gs
# viejo a apps-script/_Code.antes.gs (está en .gitignore).

# ver el estado real de la planilla (sin tocar nada)
curl -sL "<URL del Web App>" | python -m json.tool
```

La URL del Web App **no está en el repo**. Pedírsela al usuario, o sacarla de
la app: botón ⭳ → campo "URL de sincronización".

## Decisiones ya tomadas sobre lo que viene

No volver a discutirlas salvo que el usuario las reabra (detalle en `PLAN.md`):

- **Ventas**: una hoja `ventas` por temporada, un renglón por producto vendido.
  No una hoja por cliente. La app no se baja todas las ventas: manda las nuevas
  y se trae resúmenes.
- **Carga**: a mano en el celular para feria y verdulerías; importando el
  archivo de **Whataform** (la tienda virtual) para los núcleos.
- **Nombres**: Whataform entrega nombres publicados que cambian cada semana
  (181 variantes vistas). Hace falta una hoja `equivalencias` que la app va
  aprendiendo; nunca inventar una equivalencia.
- **Bolsones**: se registran como unidad vendida **y** abiertos en sus
  componentes, marcados para no sumar dos veces.
- **Nombre de la app**: "AMA Economía" es lo que se ve (antes "Bioma ·
  Gestión Económica"). La dirección sigue siendo `bioma-mov` a propósito:
  cambiarla obliga a reinstalar la app en cada teléfono.

## Productos: el catálogo sale de PRECIOS (18/12)

- **El 18/12 el catálogo se rehízo desde la hoja PRECIOS** de la planilla
  «Comecialización bioma 26-27», que era la que mandaba en productos y
  precios. Quedaron 108 productos + los 3 bolsones; los ~200 que sobraban
  (casi todos copiados de la tienda virtual, a $0) se borraron **con tumba**
  en `borrados`, así desaparecen también de los teléfonos. Las ventas viejas
  no se tocan: guardan el nombre.
- **Desde ahora los precios se actualizan en la app, no en PRECIOS.** Luna y
  Jota tienen que dejar de usar esa hoja.
- Porcentajes de `listas` = los de hortalizas en PRECIOS: comarca **+35**,
  Bariloche **+60**, verdulerías **−10** (19/12, decisión de Martín; en
  PRECIOS era −30). Cebolla verdeo quedó fijada a propósito en $3.938. Lo que en PRECIOS no seguía esa
  regla quedó **fijado**: comarca de la fruta (+30), y comarca y Bariloche de
  elaborados (sobre el precio del proveedor). **Congelados** (26/12, decisión
  de Martín): comarca **+35**, automática (celda vacía), y Bariloche **+50**,
  fijada a mano porque la lista general es +60: si cambia el precio de chacra
  de un congelado, hay que recalcular su Bariloche.
- El precio de chacra puede tener decimales (5312,5): PRECIOS lo deriva del
  de Bariloche, y redondearlo haría que el porcentaje no diera exacto.
- **Vista «Planilla»** (la que se abre por defecto): todas las listas lado a
  lado, agrupadas por categoría, como PRECIOS. Se edita en la tabla: el
  activo (✓), la F (kg al público) y cada precio. En una lista derivada,
  vacío = porcentaje; un valor distinto lo fija; uno igual al porcentaje no
  se fija. Los precios se leen con punto de miles («6.000» = 6000:
  `leerPrecio`, porque `num()` lo leería como 6).

## Productos: marca o proveedor (20/12, API 15)

- Campo `proveedor` (encabezado «marca / proveedor», última columna de la hoja
  productos). Lo sembró la migración v17 desde la columna "prov" de PRECIOS.
  Se muestra en chico debajo del nombre en todas las vistas. Solo se edita
  contra un script ≥ 15 (`API_PROVEEDOR`), como `publico`.
- **En la computadora** la tabla va en dos columnas: verduras y frutas a la
  izquierda, el resto a la derecha (`partirCategorias`). Productos y Stock
  ensanchan `main` hasta 1500 px (`main:has(#tab-….active)`); las demás, ver
  «Cada solapa a su ancho».

## Productos: presentación al público

Elegida una lista (Comarca, Bariloche…), la pestaña muestra **esa lista
sola** con cuatro columnas: producto, precio por kg, presentación y precio,
**agrupada por categoría con un título por grupo** (19/12), como la Planilla.
Es la que se comparte y se descarga.

- La presentación es el campo **`publico`**: cuántos kg lleva la unidad que se
  ofrece (0,5 · 1 · 2,5). Se edita en la tabla misma porque cambia en la
  temporada. Vacío = el peso de su presentación (atado 100 g) o 1 kg.
- **No es `presentacion`**, y no hay que unirlos: `presentacion` identifica al
  producto ("Miel 500 g" y "Miel 1 kg" son dos) y de ella las ventas sacan los
  kilos. Una oferta no puede cambiar eso.
- Precio = precio por kg de la lista × `publico`. Lo que no tiene equivalencia
  en kg (un frasco de 10 ml) va "por frasco", con su precio por unidad.
- Se descarga (CSV) y se comparte como texto para WhatsApp, con la lista y
  los filtros que haya en pantalla.
- `publico` necesita el script en API 10: contra uno anterior el campo no se
  deja editar, porque la sincronización lo borraría.
- **La hoja `productos` va agrupada por categoría** (esquema v15, 28/11): en
  el orden de la hoja `categorias` y por nombre dentro de cada una, con un color por
  categoría (formato condicional, `formatoCategorias_`) y los inactivos en
  gris. Sin filas de título: el script las leería como productos. Las
  columnas no se mueven nunca (se leen por posición). Se reordena cuando la
  app cambia un producto, o a mano con el menú **AMA → Ordenar productos por
  categoría** de la planilla. A la app el orden no le importa.

## Categorías de productos: las define cada establecimiento (22/12, API 17)

Pedido de Martín: las ocho venían de la planilla de Bioma y otro proyecto
tendría otras.

- Viven en la hoja **`categorias`** de bioma-db (nombre · qué es), en el orden
  en que se muestran. Se editan en **Ajustes → Categorías de productos** (solo
  Administración). Las de siempre quedaron de arranque (`CATEGORIAS_DEFAULT`,
  igual en `db.js` y `Code.gs`).
- **El nombre es libre; el código mira el tipo** (`tipoDeCategoria`,
  `TIPOS_CATEGORIA`): verdura, fruta, congelado, elaborado, plantin, unidad,
  bolson, otro. De ahí sale si se pesa, el grupo en Stock y Oferta, la columna
  y si es bolsón. **Nunca comparar con el nombre** ('hortaliza', 'bolsón').
- Se guarda con la acción `categorias`, aparte de la sincronización: manda
  cómo estaban (`antes`; si otro las cambió, se rechaza) y `pasar` (a cuál van
  los productos de una renombrada o sacada). Una con productos no se saca sin
  destino. El `mod` del producto sube **de a uno**, para no pisar un precio
  cambiado sin señal en otro teléfono.
- Un producto con una categoría que no está en la lista se ve igual, al final;
  el editor ofrece pasarlo o agregarla.
- **AMA Producción lee la misma hoja** (`productosParaStock`) para saber qué es
  Elaborado, Fruta o Plantines en su Stock. Se define una vez, acá.

## El esquema de la planilla

`asegurarEsquema_` aplica cada paso **una sola vez**, comparando el número de
versión (`n < 13`). Hasta el 28/09 comparaba de a pares ("ni v11 ni v12") y,
con la planilla en v12, casi todos los pasos viejos corrían en **cada**
sincronización: migrarV2_, rearmar la hoja resumen y sus gráficos,
reestilizar productos y ventas. Al sumar un paso: `if (n < N+1) {…}` y subir
la versión guardada.

## Proyección

La pestaña cruza lo que **AMA Producción planificó** (cultivo, m², rinde, kg,
del plan de su Configuración) con los **precios de Productos**.

- El plan lo pide `Code.gs` con `UrlFetchApp` (`action: 'proyeccion'`, antes
  del candado porque no toca hojas), nunca el navegador. Propiedades del
  script: `AMA_URL`, `AMA_PROYECCION_TOKEN`, `AMA_CHACRA` (opcional, "tica").
  La primera vez hay que correr `probarProyeccion` a mano.
- **Aprobar el permiso en el editor no alcanza para la app** (28/09): después
  de correr `probarProyeccion`, el editor ya traía el plan pero la app recibía
  una página de Google ("No se puede abrir el archivo en estos momentos"). Se
  arregló con otra **Nueva versión** del script. Al sumar un permiso nuevo
  (llamar afuera, Drive…): aprobarlo **y** volver a implementar.
- Los tropiezos de la instalación: `AMA_URL` es la dirección completa
  (…/macros/s/<id>/exec), no solo el id; `AMA_PROYECCION_TOKEN` es la clave
  sola, sin llaves (las llaves van del lado de AMA, en `PROYECCION_TOKENS`).
- **No se guarda en la planilla**: se cruza al mirar. Cambia un precio o el
  plan y la proyección cambia sola.
- Los nombres se cruzan sin tildes, sin letras dobles y en singular
  ("Brocoli" = "Broccoli", "Choclos" = "Choclo"), y si no por la primera
  palabra cuando el producto es de una sola ("Repollo bco" → "Repollos").
  **Lo que no se encuentra queda sin precio y lo dice**; nunca se adivina.
- El precio se pasa a kg con el peso de la presentación (`pesoUnitarioKg`).
  Un atado sin peso no suma: no hay manera honesta de pasarlo a kg.
- Lo último que llegó se guarda en `bioma-proyeccion` del navegador, aparte de
  `db`: guardarlo con `save()` encendería el aviso de cambios sin subir.

## Semana (31/10) — en pantalla se llama «Stock» (19/12)

La pestaña para armar la oferta. Desde el 19/12 el botón y el título dicen
**Stock** (el código sigue llamándola `semana`). **Se comparte como texto,
imagen (PNG) o planilla (CSV)**, como el stock de AMA Producción: lo de Tica
listo para el jueves, por grupo, con la venta posible en la lista elegida
(`textoStock`, `imagenStock`, `compartirStock` en `semana.js`; los tres salen
de `stockCompartible`, así no pueden decir cosas distintas). La semana se nombra por su **viernes**
(relevamiento) y el ciclo es: viernes stock · sábado tienda · lunes abre ·
martes cierra · miércoles cosecha y pedido a proveedores · jueves flete y
entrega (tabla en `PLAN.md`, Fase 4.7).

- **10/11: la planilla de proveedores de Nati se descartó** (dejó de ocuparse
  de proveedores). Lo de proveedores de abajo queda en el código sin fuente.
- Lo trae `Code.gs` (action `semana`, antes del candado): **proveedores** de la
  planilla de Nati por `openById` y **Tica** de AMA Producción por
  `UrlFetchApp` (`?stockcomercial=1`, la clave de la proyección). Cada lado
  trae su error aparte (`proveedoresError`, `ticaError`): uno roto no tapa al
  otro. No se guarda en bioma-db; lo último que llegó, en `bioma-semana`.
- Los precios de venta se cruzan acá con `productoParaCultivo` (el de la
  Proyección) y se pasan a la presentación que ofrece cada uno: por kg si los
  dos lados dicen su peso, por unidad si los dos se cuentan. Si no, «—» y el
  motivo. **Nunca se adivina.**
- El stock de un proveedor es un **tope**, no algo a colocar: el miércoles se
  le pide solo lo vendido. Lo que puede sobrar es lo de Tica.
- **Tica se muestra por grupos (28/11):** Verduras · Frutas · Almacén ·
  Plantines · Otros (`grupoDeStock`). Manda el tipo elegido al relevar en AMA
  Producción (Fruta, Elaborado, Plantines); con "En campo"/"Cosechado"/"Otro",
  la categoría del catálogo; sin producto en el catálogo, Verduras. Sin
  `STOCK_PROVEEDORES_ID` el bloque de proveedores se oculta (su aviso en
  rojo parecía una falla).

## Oferta (19/12) y otros productores

Reemplaza la hoja DISTRIBUCION VENTAS de «Comecialización bioma 26-27» (más
de 60 columnas con fórmulas rotas, imposible en el celular) y el «Registro
contenido bolsones» de Jota. **El objetivo es que no sobre nada.**

- **Stock = lo de Tica listo para el jueves + lo de otros productores, cada uno
  por separado (22/12).** Un renglón por producto, unidad **y productor**
  (`claveStock`): la lechuga de Tica y la de Rizoma ya no suman juntas, porque
  a cada uno se le pide lo suyo. Lo que tiene kg (o kg por unidad) va en kg;
  lo contado sin peso, en su unidad. El productor de lo asignado se anota en
  `obs` como «productor: Tierra Linda» (`productorDeFila`): esa columna no se
  usaba, y así no hizo falta otra versión del script. Lo cargado antes del
  22/12 no lo dice y se toma como de Tica si Tica lo tiene.
- **Solapas** (`seccionesOferta`): verduras por productor (BIOMA primero) y lo
  demás por categoría; solo aparece lo que tiene algo cargado.
- **Puntos de venta editables (22/12, `js/puntos.js`)**, con «✎ Editar» en la
  misma pestaña: nombre, orden, lista de precios y **qué se le ofrece**: todo,
  solo verduras (Cocina Viva: se le ofrecen para elaborar) o bolsón (solo
  verduras). `esBolson` mira ese tipo, no el nombre. Vienen puestos los de
  `PUNTOS_BASE`; lo editado va en `db.oferta` con la semana inventada
  `9999-12-31` (`SEMANA_FIJA`), que el servidor guarda y devuelve siempre.
  **Quitar un punto no usa tumba** (obs «quitado»): el id sale del nombre y con
  tumba no se podría volver a agregar. Todo lo que recorra `db.oferta` tiene
  que filtrar por semana.
- Un **bolsón**: cuántos bolsones, precio,
  y la cantidad es la de **un** bolsón (al stock se le descuenta × bolsones).
  Muestra variedades, kg y el valor a precio de lista contra el del bolsón.
- Cada producto dice cuánto **queda**: verde si nada, ocre si sobra, rojo si
  se repartió de más. «todo» le da a un punto todo lo que queda; «÷» lo
  reparte entre los bolsones (para abajo, a 50 g o a la unidad).
- **Resumen**: la tabla de DISTRIBUCION VENTAS (hay · cada punto · queda), con
  la plata a lista por punto.
- **Descargar o compartir (22/12, `js/comanda.js`)**: se elige qué puntos (uno o
  todos), qué productores, casilleros, precios (solo con un punto), y sale en
  imagen, texto, planilla (.xlsx de verdad) o PDF. Los cuatro salen de
  `modeloComanda`. Imita la «Planilla previa» de Bioma. Las cantidades se dicen
  en atados solo si dan justo (`formatoPara`); si no, en kg. El .xlsx y el PDF
  se arman a mano en `js/archivos.js`, sin librerías.
- Se guarda en `db.oferta` → hoja **«oferta»** (API 14): un renglón por
  semana + punto + producto; el renglón del punto sin producto guarda
  bolsones (cantidad), precio y lista. Se escribe mientras se tipea y se
  sincroniza 4 s después del último cambio (`sincronizarPronto`).
- **Otros productores** (Stock, abajo): los cargamos nosotros (decisión de
  Martín del 19/12), en `db.productores` → hoja **«productores»**: productor,
  producto, cantidad, unidad, kg por unidad, precio proveedor (viene puesto el
  de la lista Chacra, `precioChacraPara`, y se corrige en el momento
  o después, con ✎: cantidad y precio). «Copiar lo
  de la semana anterior» si la semana está vacía.
- Las dos hojas: semana como **texto** (formato puesto antes de escribir) y
  solo las últimas 8 semanas viajan a la app (`VENTANA_SEMANAS`,
  `semanasDesde`). Contra un script anterior a API 14 lo cargado queda en el
  teléfono y se reenvía (`faltan`).

## Estado actual

Hechas las fases 0 a 4 (carga): movimientos, deudas, catálogo de ~100
productos con categorías y 4 listas de precio, **ventas por producto y punto
de venta** con importador de la tienda virtual, resumen con tablas mes a mes,
sincronización blindada y respaldos diarios.

Hechas también las **cuentas de trabajadores y el resumen económico**: dos
endpoints de solo lectura que AMA consulta y dibuja (Fase 4.8).

**Lo que sigue está al principio de `PLAN.md`, en "Lo próximo"** — leerlo
antes de proponer nada, porque hay tareas que dependen de que Martín haga algo
a mano primero. Después: los SKU en Whataform (hace confiable el importador),
los bolsones abiertos en componentes, y la planificación semanal (Fase 4.7).

## Ventas: lo que hay que saber

- **No existe pantalla de Ingresos.** Se eliminó: tener las dos obligaba a
  cargar la misma venta dos veces. Ventas es ahora la única entrada de plata.
- **Cada operación guardada escribe en dos hojas**, atadas por el mismo id:
  `ingresos` (un renglón con el total, de donde salen el resumen y las tablas
  mes a mes) y `ventas` (un renglón por producto, cuando hay detalle).
  Editar o borrar toca las dos a la vez: no pueden divergir.
- **No toda la plata que entra es venta de mercadería**: préstamos, talleres y
  rendimiento financiero no tienen productos. Si no se carga ningún producto,
  el monto se escribe a mano en el mismo formulario. No romper esto.
- Una hoja `ventas`, **un renglón por producto vendido**. `venta` agrupa los
  renglones de una misma operación; `origen` dice si vino a mano, de una
  planilla, o de abrir un bolsón (esos no se suman al facturado).
- La app guarda y manda solo los **últimos 300 renglones**; la planilla los
  conserva todos. No romper ese tope sin pensar.
- La venta guarda el **nombre** del producto, no su id: sobrevive a que el
  producto se renombre o se borre del catálogo.
- En el renglón se **elige por nombre** ("Acelga", "Miel"), nunca
  "Acelga · 1 kg". La presentación aparece en un selector aparte y **solo
  cuando el producto tiene más de una**. Al lado de la cantidad se muestra la
  unidad que corresponde según la hoja `productos` (kg, frascos, atados) y,
  si la presentación dice peso, el equivalente en kg.
- La columna **`kg` se guarda calculada** (cantidad × peso de la
  presentación), no se deduce al analizar: es la métrica que se quiere mirar y
  no debe cambiar si mañana cambia la presentación del producto. Queda vacía
  cuando no hay peso (10 ml, maple x30).
- El importador reconoce por **SKU → nombre → equivalencia aprendida**, y lo
  que no reconoce lo deja pendiente. **Nunca inventar una equivalencia**: un
  error acá ensucia el análisis de toda la temporada.

## Deudas: saldar registra el pago (20/12)

- «Saldar…» (le debemos) o «Cobrar…» (nos debe) abre debajo de la deuda
  fecha, medio y concepto; al confirmar la deuda queda `saldada` **y** se
  guarda el egreso (o el ingreso) con id `deuda-<id>-<cuándo>`. Así se lo
  encuentra al tocar «Saldada ✓» para reabrirla, que lo borra con tumba.
- El «cuándo» en el id no es decorativo: un id sepultado no vuelve a entrar
  nunca (el servidor descarta lo que tiene tumba), y reabrir y volver a
  saldar necesita un id nuevo.
- Se puede saldar sin registrar el movimiento (casilla), para lo que ya se
  cargó a mano.

## Horas de trabajo

- **Se cargan en MonAgric**, no acá y no por un formulario de Google.
  MonAgric las envía con su propio Apps Script a la planilla de horas
  (id en `ID_PLANILLA_HORAS` dentro de `Code.gs`), de donde esta app las
  lee. Son **el grueso del costo de la temporada**.
- **Las validaciones de carga van en MonAgric**, que es donde se escriben:
  qué actividades se ofrecen, qué campos son obligatorios. Acá solo se
  leen. No intentar corregir el origen desde este lado.
- El script las lee, las normaliza y las deja en la hoja `horas` de
  bioma-db. Esa hoja **se reescribe entera**: corregir en la planilla de
  origen, nunca acá.
- Las fechas vienen en **tres formatos** (`d/m/aaaa`, `d/m/aa` y
  `d/m/aaaa 12:00:00`) según se carguen por formulario o a mano. Sin
  normalizarlas los meses salen mal. Lo que no se entiende **se descarta y
  se avisa**; no se adivina.
- La tarifa de hoy sale de **Config** (planilla de horas); las hojas
  "Cuenta individual" ya no existen. **Cada hora se paga con la tarifa del
  día trabajado** (07/10): los aumentos se anotan en la hoja «Cambios de
  tarifa» (desde · tarifa anterior). Cambiar Config sin anotarlo recalcula
  la temporada entera con la nueva. Ver O5 en PLAN.md.
- La hoja de origen se busca por nombre («Respuestas de formulario…»), no
  por posición.
- **No corre en cada sincronización** (leer otra planilla es lento): va con
  el respaldo diario, o a mano con `importarHoras`. **Desde el 18/12 la copia
  y las horas van cada una por su lado** (`crearRespaldoDiario` →
  `copiarRespaldo_` y `importarHoras`): si una falla, la otra corre igual, y
  al final se lanza el error para que figure en «Ejecuciones». Cada
  importación buena anota `horasImportadas` ({cuando, hasta}) en las
  propiedades del documento; viaja a la app como `horasAl` y **Pagos dice
  hasta cuándo están las horas**, en rojo si pasaron más de 30 horas
  (DECISIONES 17).
- A la app viajan **agregadas por mes + persona + área**, no los ~400
  registros sueltos.
- **Fecha y mes van como TEXTO, con el formato puesto ANTES de escribir**
  (07/10). Al revés, la planilla convertía "2026-10" en fecha en las filas
  nuevas: `Economia.gs` las descartaba (8 h de Tomi faltaban en el resumen,
  572 en Cuentas contra 564 en Economía) y la cuenta mostraba un mes
  "Thu Oct 01 2026…". Los tres scripts leen el mes con `mesTexto_` / `mes_`,
  que aguanta las dos formas.
- En Resumen → Horas → «Por área», cada área lleva debajo sus actividades:
  las 100 h de Planificación de julio están cargadas en Hortícola y antes
  solo se veían eligiendo «Por actividad».
- **Lo devengado no es un egreso hasta que se paga.** Mientras tanto es
  plata que el proyecto debe. Por eso se muestra aparte del balance y no
  se suma al flujo de fondos.
- **Liquidar = un egreso con concepto `sueldos`** y la persona en la
  columna `persona` de la hoja `egresos`. El saldo de cada trabajador es
  devengado − pagado. Sin la persona no se puede saber a quién se le debe,
  así que la app no deja guardar un egreso de sueldos sin ella.
- Los conceptos `jornal` y `hs jornal` (duplicados entre sí) se unificaron
  en `sueldos`.
- **`sueldos` ≠ `honorarios`.** `sueldos` liquida horas registradas y arma la
  cuenta de una persona: la app **no deja guardarlo sin nombre**.
  `honorarios` es plata para alguien de afuera que no registra horas —un
  tallerista, un gasista—: pide el nombre pero **no obliga**, y no arma
  ninguna cuenta. `Cuentas.gs` mira únicamente los egresos de `sueldos`, así
  que la separación no depende de acordarse: es estructural. **No sumar
  `honorarios` a `CONCEPTOS_SUELDO`**, ensuciaría las liquidaciones con pagos
  a gente que nunca trabajó una hora.
- Al pagar honorarios **no se sugiere la lista de trabajadores**: los nombres
  salen de las horas registradas y ofrecerlos ahí empuja al error.
- **Pagos de sueldos: una sola contabilidad, fácil de leer (07/10, objetivo 1
  del plan de pagos).** Se guardan SOLO en `egresos` (concepto `sueldos` +
  persona), ahora también con `medio` (efectivo / transferencia / otro) y
  `periodo` (hasta qué día cubre las horas), al final de la hoja. Para leer,
  el script arma dos hojas de **solo lectura** que rehace cuando cambia un
  egreso o se importan horas: **`pagos`** (cada pago por fecha) y
  **`cuentas`** (por trabajador: horas, devengado, pagado, saldo, horas
  adeudadas, último pago). Nunca se cargan pagos en esas hojas: se pisan.
  Los registran solo Martín y Luna.
- **Pestaña Pagos (07/10, objetivo 2):** la cuenta de cada trabajador
  (horas, devengado, pagado, saldo, pagos, horas por mes) y «Registrar
  pago» con el nombre y el concepto puestos. Guarda exactamente lo mismo que
  Egresos con «sueldos», que **se mantiene** como otra forma de cargarlos.
  Se arma con `db.horas` + egresos de sueldos, así anda sin señal. Un pago a
  un nombre sin horas («Lucas» por «Luqui») queda en su propia cuenta,
  marcado «⚠ sin horas». Lo que sigue está en `PLAN.md`, "Pagos a
  trabajadores".

## Horas mes a mes y «Falta pagar» (22/12, `js/horas.js`)

Pedido de Martín: saber de un vistazo cuántas horas hay que pagar al empezar
el mes, y cómo se mueven las horas en la temporada. Está en Resumen.

- **Falta pagar de…** abre en el mes anterior. **Cada pago cubre primero las
  horas más viejas de esa persona** (`faltaPagar`): los pagos no dicen qué mes
  cubren. Lo de meses anteriores va aparte. Control: el mes en curso más lo
  anterior tiene que dar el saldo de Pagos.
- **Horas mes a mes**: total por mes, hasta 4 personas en curvas (en un
  gráfico aparte, con su escala), tabla, filtro por área y actividad.
- **No contar a alguien** (tocando su nombre, `sinContar`): para ver cuánto da
  «sin los socios». Sigue en la lista, apagado, sin sumar. Vale para las dos
  tarjetas, dice a quién no se cuenta y **no se guarda a propósito**: al
  reabrir la app cuentan todos. Pagos y los saldos no lo miran nunca.
- **Temporadas pasadas**: hoja opcional **«horas anteriores»** de bioma-db (mes
  como TEXTO, trabajador, horas, [área], [actividad]), API 18. Solo sirve para
  comparar: **no entra en ninguna cuenta de plata**. Tiene cargada la 2025-26
  completa (socios y, desde el 23/12, también los trabajadores),
  sin área ni actividad, así que con un filtro puesto no se compara.
- ⚠️ **Al abrir la planilla de registro de una temporada nueva**, `horas` se
  reescribe entera y la temporada que termina se pierde de bioma-db. **Antes,
  pasarla a «horas anteriores»** (mes, trabajador, área, actividad, sumada).

## Temporadas y «Repartir un pago» (22/12, API 19)

- **Temporadas** (`js/temporadas.js`): cómo fue cada temporada cerrada, qué
  quedó sin cobrar, horas y aportes de cada uno, préstamos por devolver. Lo de
  las cerradas sale de la hoja **«temporadas»** de bioma-db: temporada · tipo ·
  persona · concepto · monto · nota (tipos: resultado, horas, deuda, plata,
  bienes, devuelto). Se carga a mano; es el resumen de la planilla «Bioma ·
  Temporadas, aportes y préstamos»: **si allá cambia un número, cambiarlo acá**.
- **Los % de todas las temporadas son solo informativos.** Un pago se reparte
  con las horas (o el capital) de **una** temporada. Decisión de Martín.
- **Repartir un pago** (`js/reparto.js`, arriba en Pagos): se escribe la cifra y
  dice cuánto le toca a cada uno. Nadie recibe más de lo que se le debe
  (`repartirMonto` reparte el resto). No registra nada sola: lo de esta
  temporada se paga en la cuenta de la persona, con el monto puesto.
- **Lo que quedó de una temporada cerrada se paga con el concepto `horas
  temporada anterior`**, nunca con `sueldos`: lo descontaría de las horas de
  esta. La temporada va en `obs`, y de ahí se descuenta (`deudaDeTemporada`).
- Los bienes que ya tenían los socios son aporte, no deuda. Los préstamos salen
  de Deudas (concepto que empieza con «préstamo»).
- No va a Cuentas de AMA Producción por ahora.

## Rentabilidad por punto de venta (28/12, `js/canales.js` y `js/rentabilidad.js`)

Pestaña **Puntos** (Contabilidad). Sin cambios en el script.

- **La guía por canal es lo principal** (idea de Martín, reemplaza a clasificar
  egreso por egreso, que era mucho trabajo): `queda = vendido − mercadería a
  precio chacra − comisión − costos de la salida`. La mercadería sale de lo
  vendido ÷ (1 + recargo de la lista), propia o de otros productores. Cero o
  más = el canal devolvió el precio chacra completo. No usa el detalle de
  `ventas`, que casi siempre es «1 bolsón» por el total.
- **Un canal junta los puntos que comparten el viaje** (el flete a Bariloche es
  uno para todos los nodos). Una **salida** es una fecha con ventas. Los costos
  van por salida o por mes (se reparte entre las salidas del mes).
- Se guarda en `db.oferta`, semana inventada `9999-12-30` (`SEMANA_CANALES`),
  una fila por canal, el detalle en `obs`. Quitar uno es `unidad: quitado`, sin
  tumba. **Los montos nunca van en el código** (repo público).
- **Recargo real** (v68, columna `precio` de la fila): el de la lista es el de la
  verdura; elaborados y huevos suman menos. Vacío = el de la lista. Se saca de
  una planilla de cosecha: lo vendido a precio de lista ÷ lo mismo a precio chacra.
- **¿Alcanza para la chacra?** es otra pregunta: los egresos y las horas de
  toda la temporada. El costo de la chacra no se reparte entre los puntos.
- **Control** (plegado, opcional): margen según los egresos marcados. La marca
  va en las observaciones del egreso, `[pv: A + B]` o `[pv: chacra]`; leer y
  escribir con `puntosDeEgreso`, `obsSinMarca`, `obsConMarca`. La app sugiere
  por el nombre y nunca asigna sola.
- Lo que no es venta (`NO_ES_VENTA`, saldo inicial) y lo que no es costo
  (`NO_ES_COSTO`: devolver un préstamo) queda afuera.

## Cada solapa a su ancho (22/12)

En el teléfono, una columna. Desde 900 px, formulario a la izquierda y lista a
la derecha (Ingresos, Egresos, Deudas); cuentas en grilla (Pagos); números al
lado de la tabla (Proyección); Resumen en 2 o 3 columnas (`js/acomodar.js`).
**Los topes de ancho son a propósito**: un renglón de 1900 px no se puede
seguir con la vista. Oferta parte cada sección en tandas (`OF_TANDA`) para ir
en 2 o 3 columnas. Una solapa nueva tiene que decidir su acomodo en
`styles.css`, sección «Cada solapa a su ancho».

## Cuentas de los trabajadores

El camino de los datos tiene tres saltos, y conviene no olvidarlo:

```
MonAgric  →  planilla de horas  →  bioma-db  →  MonAgric
 (carga)      (recibe)              (calcula)    (muestra)
```

- **bioma-db calcula, MonAgric muestra.** La deuda solo se puede calcular
  acá, que es el único lugar con los dos lados: devengado (horas) y pagado
  (egresos `sueldos`). Llevarla también en la planilla de horas daría dos
  verdades sobre la misma plata. Por eso la hoja "Registro de pagos
  realizados" de esa planilla se jubila.
- **Los pagos se cargan solo en esta app.** MonAgric no registra pagos ni
  recalcula saldos: los pide y los dibuja.
- La consulta va por un **proyecto de Apps Script aparte**
  (`Cuentas.gs`), de solo lectura. Un proyecto tiene un solo `doGet`, así
  que no puede convivir con `Code.gs`; y la URL de `Code.gs` permite
  escribir toda la economía, de modo que **no puede ir dentro de MonAgric**.
  La de `Cuentas.gs` sí: lo peor que se puede hacer con ella es mirar
  cuentas de sueldos.
- **Quién ve qué lo decide AMA, no este lado.** Acá viaja todo en una sola
  respuesta porque el endpoint no puede saber quién pregunta; AMA sí, porque
  cada teléfono tiene una credencial asociada a una persona. Los socios ven
  las cuentas del equipo y cada trabajador la suya (hoy Juanfra y Luqui).
  Está implementado en AMA con dos propiedades de script: `CUENTAS_URLS` y
  `CUENTAS_VEN_TODO`.
- **La regla dura que sostiene todo eso:** la consulta la hace el **servidor**
  de AMA con `UrlFetchApp`, nunca el navegador. Si el teléfono pidiera la URL
  directo, cualquiera vería las cuentas de todos y el filtro no serviría de
  nada. Lo mismo vale para `Economia.gs`.
- El contrato completo (qué devuelve, qué no hace, cómo se instala) está en
  `apps-script/CUENTAS.md`. Es el papel que se pasa a la conversación de AMA.

### Los endpoints de consulta

Son **tres proyectos de Apps Script distintos**, no tres archivos de uno:
cada proyecto tiene un solo `doGet`.

| script | qué devuelve | contrato | puede ir en MonAgric |
|---|---|---|---|
| `Code.gs` | todo, y **escribe** | — | **NO. Nunca.** |
| `Cuentas.gs` | cuentas de trabajadores | `CUENTAS.md` | sí |
| `Economia.gs` | resumen económico agregado | `ECONOMIA.md` | sí |

Los dos de consulta comparten forma: solo lectura, `api: 1`, responden
`{"api":1,"error":"..."}` en vez de romper, y **repiten** sus herramientas
(`leerHoja_`, `texto_`, `numero_`…) a propósito: son proyectos separados y
una biblioteca común los ataría entre sí.

⚠️ **Los encabezados de la planilla NO son los nombres internos.** Hay dos
listas en `Code.gs`: `COLUMNAS` (internos) y `ENCABEZADOS` (lo que se ve).
La columna `concepto` de `ingresos` se titula **"punto de venta"**, y `obs`
se titula **"observaciones"**. Los endpoints leen por encabezado, así que
traducen en `CANONICO`; al renombrar una columna hay que agregarla ahí.
Los datos de prueba **deben copiar los encabezados reales**: usar los
idealizados ya dejó pasar un error con 42 pruebas en verde (error 12 de
`DECISIONES.md`).

- `Economia.gs` **no manda movimientos sueltos ni nombres**: solo agregados
  por mes y por concepto, con los porcentajes ya calculados. Si MonAgric
  hiciera las cuentas, en algún momento diferirían de las de acá.
- `Economia.gs` también manda **las horas por área y actividad** (sin
  nombres): es el logro de haber registrado las horas y se comparte con todo
  el equipo. Las actividades van anidadas dentro del área a propósito: saber
  que hubo 40 horas de "Siembras" sirve poco; importa de qué área fueron.
- El **gráfico de flujo ingresos–egresos** sale de `meses`, que ya trae
  ingresos, egresos y balance de cada uno. No hace falta un campo aparte.
- **La temporada empieza en julio** (`MES_INICIO_TEMPORADA`). Ver la sección
  "La temporada" más arriba. bioma-db no registra temporadas en ninguna parte:
  es una convención de `Economia.gs`.
- Al implementar, **"Quién tiene acceso" va en "Cualquier usuario"**. Si
  queda en "cualquier usuario con una cuenta de Google", el endpoint
  devuelve la pantalla de login en vez del JSON.
