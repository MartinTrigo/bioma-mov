# Plan de desarrollo

Una fase por vez, verificada antes de pasar a la siguiente. El orden pondera
tres cosas: **riesgo de romper lo que ya funciona**, **valor para la temporada**
y **qué depende de qué**.

---

# Lo próximo · al 20/12/2026 (tarde)

## Rentabilidad por punto de venta (28/12, bioma-v66) — HECHO

Detalle en `CLAUDE.md`. **No necesita Nueva versión del script.** Falta:

- Asignar los egresos de venta de la temporada (Puntos → «De qué punto es cada
  egreso»).
- Horas de venta por punto: hoy no dicen para cuál fueron. Habría que
  preguntarlo en AMA Producción al cargar Comercialización.
- Margen por producto: necesita ventas cargadas con sus productos reales.

## Temporadas, aportes y reparto de pagos (22/12) — en curso

Pedido de Martín: que cada establecimiento vea cómo le fue en la temporada
anterior, y que se sepa qué se debe y qué porcentaje aportó cada uno.

1. **Planilla «Bioma · Temporadas, aportes y préstamos»** en AMA — Datos: HECHA
   el 22/12, copiada y ordenada desde los registros de Tica 2025-26. Tiene una
   hoja **Dudas**: se resuelven con Martín **antes de publicar nada en la app**.
2. **Pestaña Temporadas: HECHA** (bioma-v65). **Pendiente de Martín:** pegar
   `apps-script/Code.gs` en bioma-db → Nueva versión (API 19; incluye lo de las
   API 18). Sin eso no se ven las temporadas cerradas. Resultado de cada temporada, deuda de
   horas que quedó, ranking de horas y de aportes con su %.
3. **Repartir un pago, en Pagos: HECHO.** Un casillero para la cifra y cuánto le toca a
   cada uno. Nunca más de lo que se le debe; lo que sobra va a los demás.
4. **Que lo vean todos:** informe descargable o enlace. **No va a Cuentas de AMA
   Producción por ahora.**

Decisiones de Martín (22/12), no volver a discutirlas:

- **Los pagos de una temporada se reparten con el % de horas (o el capital
  invertido) de ESA temporada.** Los totales de todas las temporadas son solo
  informativos, para el largo plazo.
- La deuda de la temporada pasada es la fila final «falta cobrar» de los
  registros de Tica. Va aparte, sin mezclarse con el % de esta temporada.
- Los bienes que ya había son **aporte al proyecto común, no deuda**: se
  registra quién puso qué y qué porcentaje es.
- Lo que un socio puso y ya se le devolvió se muestra como devuelto.
- Bioma 2025-26 es otra contabilidad y está saldada.
- Los gastos de esta temporada se financiaron con **préstamos que hay que
  devolver**. Desde el 22/12 están también en Deudas (se cargaron en bioma-db);
  lo que falta confirmar con Luna está en la hoja Dudas.

## Horas mes a mes y solapas al ancho (22/12, bioma-v63 y v64)

Publicado; detalle en `CLAUDE.md`. La Nueva versión
(API 19, ver arriba) solo hace falta para comparar con la temporada pasada, que ya está
cargada en la hoja «horas anteriores»; lo demás anda sin eso.

- **Al empezar la temporada 2027-28** (julio): antes de cambiar la planilla de
  registro de horas, pasar la 2026-27 a «horas anteriores».

## Categorías de productos propias (22/12, bioma-v62) — HECHO

Hoja `categorias` y editor en Ajustes; Martín ya hizo la Nueva versión en
bioma-db. Implementar también el `Code.gs` de AMA Producción **antes de
renombrar** una categoría.

## Oferta: puntos de venta, productores y descargas (22/12, bioma-v60) — HECHO

Pedido de Martín. **No necesita Nueva versión del script.** Feria sumada; puntos
de venta editables (✎ Editar); bolsón y Cocina Viva solo con verduras; todo
separado por productor y categoría; descarga en imagen, texto, planilla y PDF,
por punto de venta o todo junto. Detalle en `CLAUDE.md`, «Oferta».

- **A mirar:** lo que ya estaba repartido esta semana de un producto que tienen
  Tica y otro productor quedó todo a nombre de Tica: corregirlo a mano.
- **Todos los teléfonos con la versión nueva:** uno viejo sigue sumando juntos a
  los productores y puede mostrar mal lo asignado hasta que se actualice.
- **Falta para igualar la planilla previa de Jota:** los pedidos de la tienda por
  núcleo (Km 8, Km 20). Hoy se pueden cargar a mano como puntos de venta.

## Economía como Producción (21/12) — plan acordado, en ese orden

Pedido de Martín: que AMA Economía sea una app independiente pero del
ecosistema AMA, y que funcione como AMA Producción.

1. **Mudanza de bioma-db: HECHA el 21/12.** Es de Martín y está en Mi unidad →
   **AMA — Datos** (antes «MonAgric — Datos»), con las demás planillas del
   sistema. Copias nuevas en «respaldos bioma-db» al lado; las 30 viejas
   quedaron en la carpeta de Bioma (de huertabioma). Activador de huertabioma
   borrado; `instalarRespaldoDiario` y Nueva versión hechos por Martín
   («Ejecutar como: Yo»). Probado: copia del 21/12 a su nombre e
   `importarHoras` con las 3 h de Martín del 21/12 en `horas` y `cuentas`.
   **Quedó pendiente:** (a) al salir de la carpeta de Bioma perdieron acceso
   en Drive Luna, chacratika, huertabioma, Belu y otros (la app no se afecta:
   sincroniza por el servidor; el botón ▦ sí les pide acceso). Hoy la ven
   solo juademicheli (editor) y ce.gestioncreativa (lector). (b) No se sabe
   de quién son los proyectos aparte de Cuentas.gs y Economia.gs: siguen
   andando, pero si son de huertabioma dependen de que esa cuenta pueda leer
   bioma-db… y ya no puede. Mirar con huertabioma en script.google.com.
2. **Códigos por persona: HECHO el 21/12 (API 16, bioma-v58).** Permisos
   Administración (todo) y Comercialización (Productos, Stock, Oferta; el
   servidor no le manda ni le acepta lo demás). «Solo mirar» quedó afuera:
   para que valga, la app tendría que dejar de permitir cargar. Pendiente de
   Martín: pegar Code.gs + Nueva versión; en Ajustes → Equipo crear los
   códigos de Martín, Luna y Jota; activarlos; y recién ahí **cerrar la
   entrada sin código**. Detalle en CLAUDE.md, «Acceso».
3. **Colores: HECHO el 21/12 (bioma-v57)**, paleta **Trigo**, elegida por
   Martín entre Miel, Dorado y Trigo. Egresos en terracota; Contabilidad en
   ámbar.

## Mejoras del 20/12 — necesitan la Nueva versión del script (API 15, esquema v17)

**Todo esto y lo de abajo (Oferta, botón de la planilla) sale con una sola
actualización:** pegar el `Code.gs` nuevo en bioma-db → Implementar →
Administrar implementaciones → ✏ → Nueva versión. Pruebas del servidor: 86 en verde.

- **Marca o proveedor** de cada producto: columna nueva `proveedor` al final
  de la hoja productos («marca / proveedor»). La migración v17 la llena con la
  columna "prov" de PRECIOS (solo donde está vacía). Se ve en chico debajo del
  nombre, se edita en el producto y se puede buscar por ella. Contra un script
  anterior el campo queda deshabilitado (`API_PROVEEDOR`).
- **Frambuesa fresca y Membrillos pasan a fruta** (la misma migración): en
  PRECIOS estaban bajo "fruta congelada".
- **En la computadora** Productos, Stock y Oferta usan el ancho (hasta 1500 px):
  la tabla de productos en dos columnas (verduras y frutas | el resto; la
  Planilla desde 1280 px), y el stock un grupo al lado del otro.
- **Oferta → Resumen** agrupado como Stock (Verduras, Frutas, Almacén,
  Plantines, Otros) y por nombre; también la planilla bajada y lo que sobra.
- **Deudas: «Saldar…» / «Cobrar…»** abre fecha, medio y concepto, y al
  confirmar registra el egreso (o el ingreso) solo. «Saldada ✓» la reabre y
  borra ese movimiento. No necesita el script nuevo.

## Botón de la planilla (20/12) — necesita la misma Nueva versión del script

Arriba, al lado de ↻ y ⚙, un botón ▦ abre bioma-db en Drive, para mirar lo
que la app no guarda (las ventas más viejas que las últimas 300). La dirección
la manda el servidor al sincronizar (`planilla` en la respuesta) y se guarda en
`bioma-planilla-url`: no puede ir en el código porque el repositorio es
público. **Aparece recién después de pegar el `Code.gs` nuevo, hacer Nueva
versión y sincronizar una vez.** Si se cambia la URL de sincronización se
borra hasta la próxima sincronización.

## Oferta y otros productores (19/12) — falta implementar el script

La pestaña **Oferta** (repartir el stock entre el bolsón y los puntos de venta,
reemplaza DISTRIBUCION VENTAS) y **Stock → Otros productores** ya están en la
app. Para que lo cargado se comparta entre teléfonos falta que Martín pegue el
`Code.gs` nuevo en el editor de bioma-db y haga **Implementar → Administrar
implementaciones → ✏ → Nueva versión** (API 14, esquema v16: crea las hojas
«oferta» y «productores»). Hasta entonces lo cargado queda en el teléfono y
se sube solo después. Pruebas del servidor: 78 en verde.

Para después, si hace falta: que cada productor cargue su stock con un enlace
propio (Martín eligió por ahora cargarlo nosotros); compartir la oferta como
imagen; abrir el bolsón vendido en sus componentes con lo que dice la Oferta.

## Respaldo diario: «Acceso denegado: DriveApp» (19/12)

Las horas ya se importan (código nuevo implementado el 19/12: la copia y las
horas van por separado). Lo que sigue fallando es **la copia del respaldo**,
desde el 15/12, con `Acceso denegado: DriveApp` (DECISIONES 17). Probar en
este orden, con la cuenta **huertabioma** (dueña de bioma-db):
1. Abrir el editor en una ventana de incógnito con **solo** esa cuenta y
   correr `crearRespaldoDiario` (con varias cuentas abiertas a la vez el
   editor puede correr con la equivocada y dar este error).
2. Si sigue: myaccount.google.com → Seguridad → Conexiones con terceros →
   quitarle el acceso al script de bioma-db, y volver a correrlo aceptando
   los permisos.
3. Activadores: la tarea tiene que ser de huertabioma. Si es de otra
   cuenta, borrarla y correr `instalarRespaldoDiario` con huertabioma.
Las cargas del 29/11 de 24 h en un día (Diana, Toni, Juli) están bien: las
hizo Tomi juntando varios días, porque ellas todavía no tenían la app.

## Catálogo desde PRECIOS y vista Planilla (18/12) — hecho, falta mirar

El catálogo de bioma-db se rehízo desde la hoja PRECIOS (108 productos + 3
bolsones; ~200 borrados con tumba) y la pestaña Productos abre en la vista
«Planilla», para que Luna y Jota actualicen los precios en la app y no en
PRECIOS. Detalle en `CLAUDE.md`, «Productos: el catálogo sale de PRECIOS».

Queda a mano:
- **Jota necesita la app con la URL de sincronización** en su teléfono (hasta
  hoy la usaban solo Martín y Luna). Pasársela por un canal privado.
- **Avisar que PRECIOS deja de mandar** (ponerle una nota arriba a la hoja),
  o los precios se van a cargar en dos lugares.
- Mirar en la app que los teléfonos hayan perdido los productos borrados
  después de sincronizar.
- **Importador de la tienda:** los productos borrados tenían los SKU de
  Whataform. Esas filas van a quedar pendientes hasta que se aprendan las
  equivalencias, o hasta cargar el SKU en los productos nuevos.
- Cambiaron de unidad (atado → kg, con F 0,5): Acelga, Nabo Hakurei, Nabo
  Daikon, Ajo de verdeo. Una venta nueva de acelga se carga en kg.
- En PRECIOS tienen precio 0 (y quedaron sin precio): Albahaca, Nabo
  colinabo, Nabo Daikon, Cilantro, Aceite esencial, Arroz con hongos, MML,
  Biorepelente. Las listas sin dato en PRECIOS (verdulerías para congelados
  y elaborados, comarca de Propóleo y de dos vinagres) salen del porcentaje.

## Hoja productos por categoría (28/11) — instalada

Martín confirmó el 14/12 que bioma-db tiene el `Code.gs` nuevo. Queda
mirar en la planilla que la hoja `productos` esté ordenada y pintada por
categoría (los colores no se pudieron ver en la simulación) y que aparezca
el menú **AMA**.

## Comercialización semanal (Fase 4.7) — etapa 1 hecha el 31/10

**10/11: la planilla de proveedores NO se hace.** Nati dejó de ocuparse de
los proveedores. La pestaña Semana queda con el stock de Tica (AMA
Producción, `?stockcomercial=1`, implementado y verificado el 10/11). La
parte de proveedores (`apps-script/stock-proveedores/`, `stockProveedores_`
en `Code.gs`, el bloque de proveedores de `js/semana.js`) sigue en el código
sin usar: sin `STOCK_PROVEEDORES_ID` la pestaña muestra «Falta conectar la
planilla de proveedores». Sacarla o reemplazarla cuando se decida quién
releva a los proveedores y cómo.

**Decisión (Martín, 31/10):** la planificación semanal de la venta va
**dentro de AMA Economía**, no en una app nueva. Necesita el catálogo, las
listas de precios, los puntos de venta y las ventas importadas, que ya viven
acá; y la receta del bolsón es lo que la Fase 4 necesita para abrirlo en sus
componentes. Reabrir solo si la comercialización pasa a ser compartida entre
chacras o si planifica alguien que no debe ver la economía de Bioma.

Reemplaza a la planilla «Comecialización bioma26-27» (hojas Stock y
DISTRIBUCION VENTAS) y a «Gestión de Proveedores Bioma», ambas en la carpeta
de comercialización de Drive. Las dos son de la temporada pasada: tienen días
y logística que ya no van.

### La semana, desde la temporada 2026-27

| día | qué pasa |
|---|---|
| **viernes** | se releva el stock: Tica en el campo; proveedores, a definir quién |
| **sábado** | se arma la oferta (bolsón, extras, puntos de venta) y se actualiza la tienda |
| lunes | abre la tienda (Whataform) |
| martes noche | cierra la tienda |
| **miércoles** | se cosecha, se pasa el pedido a los proveedores, se preparan pedidos |
| jueves mañana | se termina de preparar |
| jueves mediodía | sale el flete a Bariloche; a la tarde, entregas |

Consecuencias para el diseño:
- **El pedido a proveedores sale de lo vendido, no de lo planificado**: la
  tienda cierra el martes y el miércoles se pide exactamente lo que se vendió.
  El stock que ofrece un proveedor es un **tope** para publicar, no algo que
  haya que colocar.
- **Lo que puede sobrar es lo propio** (cosecha de Tica): el armado tiene que
  empezar por ahí, y el bolsón es lo que lo absorbe.
- El stock de proveedores **no** sale de AMA Producción aunque varios la usen:
  no ofrecen todo lo que tienen. Quién lo releva y cómo, sin definir (la
  planilla de Nati se descartó el 10/11).

### Por etapas
1. **Stock de la semana** · **hecho (31/10)** — pestaña «Semana»
   (`js/semana.js`, action `semana`, API 13): Tica desde AMA Producción
   (`?stockcomercial=1`, misma clave que la proyección) agrupado por cultivo,
   separando lo que no llega al jueves. Falta implementar el `Code.gs` de
   bioma-db si todavía no tiene la action `semana`. El lado de proveedores
   quedó sin fuente (ver arriba).
2. **Armado del bolsón** — n.º de bolsones, tocar cultivos, stock final que se
   pone en rojo si no alcanza, precio del bolsón, ingreso posible; extras.
   Sale la lista para cargar en Whataform.
3. **Puntos de venta** — cada uno con su lista de precios y frecuencia
   (necesita la Fase 5, clientes). Sin el bloque «Bari» duplicado.
4. **Miércoles y cierre** — importar las ventas de la tienda, armar el pedido
   de cada proveedor (texto para WhatsApp) y comparar lo planificado con lo
   vendido. Los bolsones se abren en sus componentes (decisión B3).

## Pagos a trabajadores — sistematizar registro y seguimiento

Acordado con Martín el 07/10. Los pagos los registran solo Martín y Luna;
los trabajadores no confirman recibo; las tarifas no cambiaron en la
temporada ($10.000 socios, $7.500 operadores).

### O1. Una sola verdad, fácil de leer · **hecho (07/10)**
Los pagos siguen guardándose SOLO en `egresos` (concepto `sueldos` +
persona), con dos columnas nuevas al final: medio de pago y "horas hasta".
El script arma dos hojas de solo lectura: `pagos` (cada pago por fecha) y
`cuentas` (por trabajador: horas, devengado, pagado, saldo, horas adeudadas,
último pago). Esquema v14. En la app, el formulario de egresos pide medio y
"cubre las horas hasta" al elegir sueldos.

### O2. Pestaña «Pagos» en AMA Economía · **hecho (07/10)**
Lista de trabajadores con su saldo (el que más se le debe arriba); la cuenta
de cada uno (horas por mes, pagos, saldo), igual que en AMA Producción; y
«Registrar pago» desde la cuenta: persona puesta, monto sugerido = saldo,
medio y período; avisa si el pago supera lo adeudado. Guarda el egreso de
sueldos sin poder errar concepto ni nombre. Egresos sigue sirviendo para
cargarlos (pedido de Martín). `js/pagos.js`.

### O3. Lo que ven los trabajadores en AMA Producción · **hecho (07/10)**
`Cuentas.gs` devuelve `medio` y `periodo` en cada pago (contrato en
`CUENTAS.md`) y AMA los muestra: "05/10/26 · Transferencia · cubre hasta el
30/09/26". Los pagos viejos los traen vacíos y se ven como antes. Sin
confirmación de recibo (decidido).

### O4. Limpiar lo viejo de la planilla de horas · **hecho (07/10)**
Martín borró Pagado / Saldo y renombró la hoja a «Resumen General de Horas»
(sin #N/A, verificado). O3 implementado y verificado en vivo: el pago de
Luqui llega con medio y período.
«Registro de pagos realizados» ya se había borrado el 23/09. Quedan cuatro
hojas: «Respuestas de formulario 1» (el buzón, oculta), «Registro Horas»
(espejo por fórmula, la única visible), «Resumen General» y «Config»
(ocultas).
- Hecho: `importarHoras` busca la hoja «Respuestas de formulario» por
  nombre (`hojaDeRespuestas_`). Antes tomaba la primera hoja: mover una
  pestaña importaba otra cosa sin aviso.
- Falta, a mano (Martín): en «Resumen General» borrar las columnas E
  (Pagado: `SUMAR.SI` sobre una hoja «Pagos» que ya no existe → #N/A) y F
  (Saldo = D − E); título → "Resumen general de horas" con la nota "Pagos y
  saldos: AMA → Cuentas, o bioma-db → cuentas". Volver a ocultarla.
- Ojo: su tabla de áreas es una lista fija y no tiene «Comunicación»
  (área propia de Tica, 2 h el 07/10): suma 575 h contra 577. Agregar la
  fila o aceptar que esa tabla es aproximada; la cuenta buena está en AMA
  Economía.
- Su columna B (tarifa) es `=Config!B…`: la tarifa sigue teniendo una sola
  fuente. `tarifasPorTrabajador_` lee la primera tabla trabajador/tarifa que
  encuentra, que hoy es esta copia; da lo mismo mientras sea fórmula.

### O5. Tarifas con fecha de vigencia · **hecho (07/10)**
Antes `importarHoras` valuaba TODAS las horas con la tarifa actual: un
aumento reescribía el devengado del pasado. Ahora cada hora se paga con la
tarifa vigente el día que se trabajó (`tarifaDelDia_`):
- **Config** sigue diciendo la tarifa de HOY; ahí se cambia, como siempre.
- La hoja **«Cambios de tarifa»** (planilla de horas) anota cada aumento:
  trabajador · desde · tarifa anterior · tarifa nueva · nota. La crea
  `prepararCambiosDeTarifa()`, a mano, una vez.
- Lo anterior al primer cambio va con su "tarifa anterior"; entre dos
  cambios, con la anterior del siguiente; después del último, con Config.
- La importación avisa (⚠ CAMBIOS DE TARIFA) si una fila está incompleta
  (no se usa), si el nombre no está en Config o si la "nueva" no coincide
  con lo que rige después.
- Si se cambia Config sin anotar el cambio, pasa lo de antes: se recalcula
  la temporada entera con la nueva.
- `tarifasPorTrabajador_` mira primero Config y saltea «Cambios de tarifa».
- La hoja `cuentas` pasa pesos a horas con la tarifa real (devengado ÷
  horas), como Cuentas.gs. En Pagos, con dos tarifas en la temporada se lee
  "~$8.250/h promedio".

### O6. Nombres seguros · **hecho (07/10, lista de Config el 10/10)**
En Egresos → sueldos el nombre se ELIGE de una lista, nunca se escribe
(`trabajadoresParaPagar`): el equipo de **Config de la planilla de horas**
(nombre con tarifa, sin las filas genéricas «Operador 10/11/12») más quien
tenga horas y ya no esté en Config (se le puede deber). La lista la guarda
`importarHoras` en las propiedades del documento (`trabajadores_()`) y viaja
en cada sincronización; vacía no pisa la que tiene el teléfono. Alguien
nuevo: se suma a Config y aparece al día siguiente (o al correr
`importarHoras`). Honorarios sigue con texto libre (gente de afuera). En
Pagos, una cuenta que no tiene horas ni está en Config («⚠ no está en el
equipo») no ofrece registrar más pagos. Es un parche hasta migrar a
identificadores por persona (pendiente en todo AMA).

## Datos, revisados el 07/10
- Planificación en Hortícola: 100 h de julio y agosto. Martín lo confirmó.
- El 91,4 % de los ingresos de la temporada son préstamos: coherente con la
  etapa (todavía no hay cosecha).

## Y lo que sigue después, por valor
Fase 4.5 (análisis de ventas) y los SKU en Whataform. Ver más abajo.

---

# Hecho

## Fase 0 — Cimientos · **hecha**
El archivo único se repartió en `js/` por tema. Sin cambios visibles, pero cada
tema se toca por separado. Se mantuvo la publicación desde la raíz para no
romper la app ya instalada en los teléfonos.

## Fase 1 — Productos y precios · **hecha**
Catálogo con nombre, unidad, presentación y **un** precio de chacra. Comarca,
Bariloche y Verdulerías salen de un porcentaje configurable. Buscador, aumento
general por porcentaje, importación y exportación en CSV.

## Blindaje de la sincronización · **hecho**
Protocolo versionado (`api`), fusión que nunca borra por ausencia, rechazo de
implementaciones viejas, aviso de cambios sin subir, alta de dispositivos por
enlace. Los detalles y el motivo de cada uno, en `DECISIONES.md`.

## Respaldos diarios · **hecho**
Copia completa de la planilla por día en `respaldos bioma-db`, 30 días.
Se activa ejecutando `instalarRespaldoDiario` una vez.

## Fase 2 — Conceptos nuevos y tablas mes a mes · **hecha**
- Conceptos agregados: `pago deuda`, `impuestos`, `comisión billetera`
  (egresos) y `rendimiento financiero` (ingresos).
- En la hoja `resumen`, tres tablas nuevas: **ingresos por punto de venta mes a
  mes**, **egresos por concepto mes a mes** y **flujo de fondos mensual**
  (ingresos − egresos, con acumulado).

---

# Lo que sigue

## Fase 3 — Catálogo completo · **hecha**
El catálogo pasó de 65 a **118 productos**, con un campo **categoría** que lo
hace navegable: hortaliza (65), elaborado (28), congelado (12), fruta (6),
bioinsumo (3), bolsón (3) y animal (1). Filtro por categoría en la pantalla y
etiqueta de rubro en cada producto.

Un producto se identifica por **nombre + presentación**, no solo por el nombre:
"Miel 500 g" y "Miel 1 kg" son productos distintos. Antes el importador los
pisaba entre sí.

Varios elaborados (chucrut, kimchi, pickles) son **de Cocina Viva**: Bioma los
revende. Es el primer punto de contacto real entre las dos apps del ecosistema.

## Fase 4 — Ventas por producto y punto de venta · **carga hecha**
Permite responder *"¿cuántos kg de acelga vendió Península en enero?"*.

**Hecho:**
- Hoja `ventas` (esquema v8, API 7): un renglón por producto vendido, con
  `venta` agrupando los de una misma operación y `origen` diciendo de dónde
  salió (manual, planilla o el bolsón que lo contiene).
- Pantalla **Ventas**: fecha, punto de venta, lista de precios y renglones con
  buscador de producto (datalist nativo, anda igual en el teléfono).
  El precio sale solo de la lista elegida. Total en vivo.
  Últimas 10 ventas con lápiz y tacho. Compartir remito por WhatsApp.
- **Ventana de 300 renglones**: la app solo guarda y manda los últimos; la
  planilla los conserva todos. Sin esto, una temporada entera viajaría en cada
  sincronización.
- **Importador de la tienda virtual** listo, con tres niveles de
  reconocimiento: **SKU** (exacto, aguanta cualquier cambio de nombre), nombre
  del catálogo, y equivalencia aprendida. Lo que no reconoce queda pendiente y
  lo resuelve la persona; lo resuelto se recuerda. La app nunca inventa una
  equivalencia.
- Campo **SKU** en los productos, y columna SKU en la hoja.

**Falta:**
- **Cargar los SKU en Whataform** y en el catálogo. Es lo que convierte el
  importador en algo confiable: mientras no existan, cada nombre nuevo hay que
  resolverlo a mano.
- Los archivos de Whataform vienen en `.xlsx`; hay que guardarlos como CSV
  antes de importar. Leer `.xlsx` directo exigiría una librería externa y
  rompería la regla de no tener dependencias.
- **Las equivalencias aprendidas viven solo en el dispositivo**, no en la
  planilla. Con dos teléfonos, cada uno aprende por su lado. Pasarlas a una
  hoja `equivalencias` cuando el importador entre en uso real.
- **Bolsones**: falta la hoja `bolsones` con la receta de cada semana y la
  lógica que abre el bolsón en sus componentes (decisión B3). Depende de la
  Fase 4.7, que es de donde sale la composición.
- Al sincronizar se reescribe la hoja `ventas` entera. Con miles de renglones
  se va a poner lento; habrá que pasar a escritura incremental.

## Fase 4.5 — Análisis de ventas · **falta**
Tablas dinámicas armadas en la planilla (kg por producto y mes, por punto de
venta, por rubro) y una pantalla de resumen de ventas en la app alimentada por
agregados, no por la tabla completa.

Pensado para **escritorio** (gráficos, tablas, catálogo) manteniendo el celular
para cargar y consultar rápido.

## Fase 4.7 — Planificación semanal y distribución · **falta** · el pedido más ambicioso
Es la tarea más difícil de la gestión comercial, hoy resuelta a mano en la
planilla de comercialización (hojas `stock` y `distribución ventas`):

1. **Censo de campo**: se anotan unidades y formato de lo que hay, y sale el
   total de kg disponibles por variedad.
2. **Armado del bolsón de la semana** según esa disponibilidad, con su precio.
3. **Asignación a cada punto de venta**: bolsones núcleos, Barilu, Feria Puelo,
   Al Margen… y la columna `sckf` (stock final) mostrando cuánto queda. **Si se
   pone en rojo o negativo, no alcanza la verdura.**
4. Al cierre, **comparar lo planificado con lo que realmente se vendió** y
   ajustar la próxima semana.

Automatizar esto —o al menos hacerlo visible— es lo que más trabajo ahorraría.
Además deja al sistema sabiendo de antemano **qué lleva el bolsón de la semana
y qué se asignó a cada punto de venta**, que es justo lo que la Fase 4 necesita
para explotar los bolsones sin cargar la receta a mano.

Depende de las fases 4 y 6 (stock). Es la culminación natural del proyecto.

## Fase 4.8 — Cuentas de los trabajadores · **paso 1 y 2 hechos**
Que cada trabajador pueda seguir su cuenta desde MonAgric, en vez de un link a
una planilla que después no encuentra.

1. **La cuenta vive en bioma-db** · hecho. Es el único lugar con los dos lados:
   devengado (horas) y pagado (egresos `sueldos` con persona). El detalle de
   pagos ya estaba: fecha, monto y observación en la hoja `egresos`.
2. **Endpoint de consulta** · hecho e implementado. `apps-script/Cuentas.gs`,
   proyecto de Apps Script **aparte** y de solo lectura. Verificado contra
   bioma-db: 404 h, $3.990.000, ocho trabajadores.
2bis. **Endpoint del resumen económico** · hecho e implementado.
   `apps-script/Economia.gs`, un tercer proyecto aparte. Balance, mes a mes,
   agregado por concepto y horas por área y actividad, todo pre-calculado.
   Contrato en `ECONOMIA.md`. Verificado contra bioma-db, y los números
   coinciden con los de `Cuentas.gs`: 404 h y $3.990.000 por las dos puertas.
3. **Pantalla "Cuentas" en MonAgric** · falta, va en la otra conversación.
   Lista de integrantes → cuenta de cada uno: horas por mes desglosadas por
   área, horas y pesos pagados, adeudados, y la lista de pagos. Contrato en
   `apps-script/CUENTAS.md`.
4. **Jubilar la hoja "Registro de pagos realizados"** de la planilla de horas,
   para que haya una sola contabilidad. Recién cuando el punto 3 funcione.

La planilla de horas **no se elimina**: sigue siendo el buzón donde MonAgric
escribe y de donde lee la lista de trabajadores. Deja de llevar cuentas, nada
más.

## Fase 5 — Clientes y puntos de venta · **falta** · prioridad media
Hoja `clientes`: nombre, tipo (feria, verdulería, núcleo, restaurante), lista
de precios que le corresponde, día de entrega habitual. Hoy los puntos de venta
son texto suelto en `conceptos`; al pasar a entidad, cada venta sabe qué lista
de precios aplicar sola.

## Fase 6 — Stock · **falta** · prioridad media
Qué hay disponible para ofrecer. Entra por cosecha, sale por venta o merma.
Depende de las fases 3 y 4: sin catálogo completo y sin ventas con detalle, el
stock no tiene de dónde descontar.

## Fase 7 — Enlace con MonAgric · **falta** · prioridad baja por ahora
Importar cosechas y objetivos de MonAgric para contrastar
**objetivo vs cosechado vs vendido**. Es el paso que cierra el círculo entre
producción y comercialización. Conviene hacerlo cuando las fases 4 y 6 estén
asentadas.

## Fase 8 — Costos y márgenes · **falta** · cuando haya datos
Requiere costos por cultivo, que todavía no existen. Mientras tanto hay un
atajo útil: MonAgric ya guarda superficie y rinde, así que se puede calcular
**ingreso por m²** de cada cultivo sin costear nada.

---

# Ideas registradas, sin fecha

- Reventa de productos de terceros con su margen (Humus, huevos, Foco Verde).
  Está modelado en la planilla vieja y es plata significativa.
- Calendario semanal de entregas por punto de venta.
- Comparación de precios contra la competencia.
- Control de acceso, si algún día la usa más gente que Martín y Luna.
