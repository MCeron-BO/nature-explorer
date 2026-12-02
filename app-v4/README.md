# Nature Explorer (versión 4 · diseño del prototipo)

Versión basada en el diseño de `prototype/prototype.jpg`, con **todas las funciones** de la v3 (sonidos, avatar, radar, íconos de plantas, XP, niveles, rareza, logros, captura con validación, descargas y ficha de especie). Las versiones 1, 2 y 3 no cambian.

## Ejecutar

```bash
python -m http.server 5176 --directory app-v4
```

Abre http://localhost:5176

## Pantallas según el prototipo

| Pantalla del prototipo | Cómo quedó en la v4 |
|---|---|
| 1 · Selección de reino | Logo de hojas centrado, «¿Qué quieres explorar hoy?», paisaje de montañas de fondo, tres tarjetas horizontales (foto, ícono, nombre, descripción y flecha) y la frase «Un mundo por descubrir». Fauna y Hongos siguen como *Próximamente*. |
| 2 · Mapa (Flora) | Cabecera blanca con logo «Nature Explorer · Flora» y engranaje de ajustes; tarjeta «Radio de búsqueda» con botones segmentados; pines tipo gota con la foto de cada especie; botones redondos de ubicación y capas; botones grandes **Capturar** y **Nuevo Registro**; escala del mapa; panel con «N especies de plantas en un radio de X km · registros», un resumen de una línea (nativas · endémicas · amenazadas) y al final de esa línea el enlace **Ir al detalle**, que abre el listado completo ordenado por cercanía. |
| 3 · Listado de especies | «Flora del entorno» con volver y lupa; buscador con botón de filtros; filas con foto, nombre, nombre científico, distancia, registros y flecha; botón pequeño **Descargar lista** arriba, junto al orden, que despliega Excel, CSV, PDF, KML y KMZ (abajo queda el banner de publicidad). |
| 4 · Registrar | Arriba dos pestañas: **Nuevo Registro** y **Mis Registros**. **Nuevo Registro**, de arriba hacia abajo: 1) **fotos** en miniatura (sin foto grande; la principal va con borde verde, cada una con su ✕ para eliminarla) y «Agregar fotos» (**Cámara** o **Galería**); 2) **Identificar especie** / **Identificar después**; 3) el buscador «Nombre científico o alias» (también encuentra nombres comunes); 4) **Registradas hace poco** para elegir rápido (al elegir una especie, el buscador y las recientes se reemplazan por la **especie seleccionada** con su botón **Editar**, que vuelve a mostrar el buscador; «Cancelar · mantener…» deja la que estaba); 5) **Ubicación**; 6) **Fecha y hora**; 7) **Notas de campo**; 8) **Descartar y empezar de nuevo**; 9) **Guardar observación**. Al elegir la especie ya no aparece el recuadro con el resultado de la validación («Observación validada», «Posible ampliación de distribución», etc.); la validación se sigue haciendo y su resultado queda guardado en el registro. Al tocar cualquier **Editar** (especie, ubicación, fecha, notas) la pantalla **no se mueve**: queda en esa opción y con el foco en el campo que se abrió. Bajo las notas, el enlace **Completar Formulario** abre el **formulario A-40** (planilla de terreno *XPE_A-40_Planilla_Terreno_BNP_Operativa*, hoja «Individuos»): ID (se propone PRCH-###, POCH-### o ECC-### correlativo según la especie), fecha, parche y su condición (Bosque, Dudoso o No bosque; la app recuerda la de cada parche y FOOTPRINT es «No bosque»), especie, Este y Norte (UTM 19S, tomados de la ubicación del registro), altura, diámetro y tipo, copa norte-sur y este-oeste, evidencia reproductiva, puntajes fitosanitarios (con la tarjeta de los Cuadros 7 y 8 a mano), condición crítica, foto, alerta y observaciones. Los combos tienen las mismas opciones que la planilla, los números se revisan con sus rangos y los obligatorios vacíos se marcan en rojo; en parches «No bosque» sólo se piden ID, fecha, parche, especie y coordenadas. Abajo se calculan en vivo, con las fórmulas de la planilla, **En bosque**, **Radio de copa**, **Maduro**, **Estado fitosanitario** y **Completo**. Las preguntas son **dinámicas**: el botón **Preguntas** (arriba a la derecha) activa el modo edición, donde cada pregunta tiene una papelera para quitarla (el ID no se puede quitar) y al final aparece **Agregar pregunta**: se vuelven a agregar las preguntas quitadas o las creadas antes con un toque, o se crea una nueva con su texto, tipo de respuesta (texto corto, texto largo, número con mínimo y máximo opcionales, lista de opciones, Sí / No o fecha), sección, ayuda y si es obligatoria. **Restablecer preguntas originales** vuelve a las de la planilla. Los cambios se aplican al formulario de ese registro y quedan como base para los próximos; los cálculos sólo se muestran si están sus preguntas y «Completo» cuenta sólo las obligatorias que tiene el formulario. El enlace muestra si el formulario está completo o cuántos campos faltan; se guarda con el registro y también se puede completar o corregir desde la ficha del registro guardado. En Mis Registros y Mi Herbario, **Exportar › Planilla A-40 (Excel)** genera `A40_AAAAMMDD.xlsx` con las hojas «Individuos» (las preguntas agregadas van como columnas extra, con su texto como encabezado; las quitadas quedan vacías) y «Parches». Con la cámara cada foto toma tu **ubicación actual**; desde la galería, la **ubicación guardada en la foto** (EXIF) y su fecha, o tu ubicación actual si no la trae. No hay confirmación aparte. El **mapa** de «Ubicación» parte **oculto**: **Mostrar mapa** lo abre y **Editar** lo abre grande para ajustar la ubicación; tocas el mapa o arrastras el pin, «Reducir» lo achica y el botón de mira vuelve a tu ubicación. **Cada foto tiene su propia ubicación**: eliges la foto arriba (o su número en el mapa) y la ajustas; el registro usa la de la foto elegida. Se muestra el lugar (comuna, región). Sobre el mapa aparecen las **coordenadas UTM** (WGS84) de la ubicación elegida, con zona y banda (por ejemplo «UTM 19H 346584 E · 6298959 N»), y se actualizan al mover el pin. **Ocultar mapa** lo vuelve a esconder; la app recuerda si lo dejaste visible u oculto. En la miniatura de la foto principal, el pequeño botón redondo de descarga (abajo a la izquierda, **Guardar en galería**; pasa a ✓ verde cuando ya se guardó) guarda la foto original en el teléfono (útil para las tomadas con la cámara, que el navegador no guarda solo): en Android y computador se descarga a *Descargas*, que la galería muestra; en iPhone abre «Compartir», donde se elige **Guardar imagen** para dejarla en Fotos. Identificación: **Identificar especie** (busca en el catálogo, con especies recientes y alias; el buscador dice «Buscar especie: ingresa un alias») o **Identificar después**, que guarda el registro «Sin identificar». **Mis Registros:** lista compacta (foto pequeña; nombre y estado en una línea, nombre científico, y fecha · lugar en otra) para ver más registros a la vez. Los filtros (Todas · Identificadas · Sin identificar, y **Recientes · Más antiguos · Por fecha**, igual que en Mi Herbario: «Por fecha» muestra un selector de día y accesos a los días con registros) se **minimizan o maximizan** con la barra «Filtros»: plegada muestra en una línea el filtro y orden activos, los seleccionados y el total, y la app recuerda si la dejaste abierta o cerrada. Bajo los filtros se elige la vista **Lista** o **Galería** (cuadros con la foto de cada registro y su nombre abajo, como la galería del teléfono; la app recuerda la elegida) y la selección: **Seleccionar** muestra las casillas para marcar registros uno a uno y **Seleccionar todas** los marca todos (pasa a **Deseleccionar todas**); **Cancelar** termina la selección. En la galería también se selecciona **manteniendo presionada una foto**, que queda con un ✓ y un borde verde; después cada toque marca o desmarca otra, y al desmarcar la última termina la selección. Mientras hay selección aparecen **Eliminar** y **Exportar** (CSV, KML o planilla A-40) con los seleccionados. Fuera de la selección, tocar una foto de la galería o la flecha **›** de cada registro abre su **detalle** (la misma ficha que desde Mi Herbario: fotos, nombre, alias, ubicación, fecha, notas, formulario A-40 y subir a iNaturalist); al volver se regresa a Mis Registros con los filtros que tenías. Los registros sin identificar los **identifica la IA de iNaturalist automáticamente** (requiere el token en Ajustes); queda «✓ IA 87 %». |

## Guía de uso interactiva

- En la pantalla de inicio, dentro de la tarjeta **Flora**, el enlace **«¿Primera vez? Recorre la app»** (con la etiqueta *Nuevo* mientras no se haya visto) abre un recorrido de 15 pasos antes de entrar. También está en **Más › Guía de uso**.
- El recorrido usa la app real: abre cada pantalla (inicio, mapa, especies, nuevo registro, mis registros, herbario), ilumina el elemento que explica y oscurece el resto. Lo iluminado se puede tocar para probarlo (por ejemplo, cambiar el radio o escribir en el buscador).
- Cada paso muestra su número, una barra de avance, la explicación y a veces un consejo «Pruébalo». Se avanza con **Siguiente / Anterior** (o las flechas del teclado), se sale con la X o «Ahora no», y el último paso lleva al mapa con **Empezar a explorar**.

## Cambios de navegación

- Barra inferior: **Mapa · Especies · Registrar · Mi Herbario · Más** (se personaliza en Más › Personalizar la barra inferior).
- **Más** abre: perfil, avatar y logros; ajustes; créditos del mapa; volver a elegir reino.
- **Avatar con tu foto:** en *Tu perfil › Elige tu avatar* puedes usar **Tomar selfie** (cámara frontal) o **Galería**. Se abre un recorte circular: arrastras la foto para centrar tu cara y el deslizador (o la rueda del mouse) acerca o aleja. «Usar foto» la guarda reducida a 256 × 256 px (unos 10–30 KB) solo en este teléfono (`nx4.avatarPhoto`): no se envía a iNaturalist ni se incluye al exportar. Tu cara aparece en el pin del mapa (con una insignia con tu nivel), la barra de nivel, el perfil, Inicio, Colección y el mapa de Nuevo Registro. La casilla «Tu foto» queda junto a los emojis para volver a ella; **Quitar** la borra y vuelve al emoji.
- El nivel y el XP se ven en la pantalla de inicio, en Mis Observaciones y en Más.
- El botón de capas alterna entre mapa **satelital** y **topográfico**.

## Alias de especies

- En la ficha de cada especie, **+ Agregar alias** guarda un apodo tuyo (por ejemplo «bambú AS»). Sugiere abreviaturas con un toque: primera palabra + iniciales («Aguja DP»), solo iniciales («ADP») o el científico abreviado («E. cicutarium»). Una especie puede tener varios alias; si repites uno en dos especies, la búsqueda muestra ambas.
- El buscador del mapa, el de Especies y «Buscar en catálogo» de Nuevo registro revisan tus alias **primero**, sin importar mayúsculas, tildes ni espacios («bambu as», «BambúAS»). Los resultados con alias llevan la etiqueta ★. Además reconocen las iniciales del nombre común aunque no tengas alias («adp» → Aguja del pastor).
- Los alias se crean, editan y eliminan desde la ficha de cada especie (la lista «Mis alias» ya no está en el menú Más).
- Se guardan solo en este teléfono (`nx4.aliases`), por especie (id de iNaturalist o nombre científico), y funcionan sin conexión.

## Mi Herbario

Álbum de lo que has capturado e identificado (capturas y nuevos registros con especie), que se llena solo a medida que descubres plantas:

1. **Familias:** tarjetas con el nombre de la familia, «N especies descubiertas», su nombre común y la foto de una de sus especies.
2. **Géneros** de la familia: tarjetas con foto y cuántas especies llevas en cada uno.
3. **Especies** del género: foto tuya (o de iNaturalist), nombre, cuántos **registros** (nuevos registros) y cuántas **capturas** (desde el mapa) llevas de ella. Tiene buscador (también por alias).
4. **Detalle de la especie** (al tocar una especie o su flecha): pestañas **Mis registros** y **Mis capturas**, cada una con su cantidad, con la misma lista de Mis Registros (foto, estado, fecha · lugar, menú ⋮; con la misma vista **Lista** o **Galería** y la misma selección que Mis Registros: **Seleccionar**, **Seleccionar todas** o mantener presionada una foto, y luego **Eliminar** o **Exportar** los seleccionados). La lista es compacta para ver más registros: filas más bajas y letra más pequeña, sin repetir el nombre científico (ya está arriba), y una barra **Eliminar · Exportar** de una línea con la cantidad seleccionada en un círculo; todo se desplaza con la pantalla, sin barras de desplazamiento propias. Sobre la lista hay tres filtros: **Recientes** (lo más nuevo primero, el que viene marcado), **Más antiguos** (lo más viejo primero) y **Por fecha**, que muestra solo los de un día: se elige en el calendario o tocando uno de los días que tienen registros (parte en el más reciente). El botón **Ver ficha** abre la ficha de la especie. Junto a los ⋮ de cada fila está el botón **›** que abre la **ficha del registro o captura** («En tu colección»): foto con guardar en galería, eliminar y cambiar; miniaturas y **Agregar fotos**; nombre común y científico; **+ Agregar alias** (el alias es de la especie y sirve en todos los buscadores); familia y orden (de iNaturalist); **Ubicación** con el mapa oculto por defecto (**Mostrar mapa** y luego **Cambiar** para agrandarlo y mover el punto, con UTM); **Fecha y hora** con Editar; **Notas de campo** bloqueadas: se escriben tras tocar **Editar** (y **Listo** las vuelve a bloquear). **Guardar observación** actualiza ese mismo registro (no crea otro) y vuelve al herbario; volver sale sin aplicar cambios. La plantilla de Nuevo Registro no cambia.
   - **Subir a iNaturalist** (necesita el token de Ajustes y conexión): muestra un resumen (especie, fecha y hora, ubicación, foto, notas), guarda los cambios de la ficha y crea la observación en tu cuenta con la foto principal. Queda marcado «En iNaturalist» con el enlace y el n.º de observación, para no subirlo dos veces. Si el token venció lo avisa.

En los tres primeros niveles se ordena por **Más completados**, **Recientes** o **Por fecha** (primer descubrimiento). Con **Por fecha** aparecen **Desde / Hasta** para ver solo los registros de un rango de fechas (la X lo quita). **Exportar** descarga en CSV o KML los registros de lo que estás viendo (todo el herbario, una familia o un género), con el orden, el rango de fechas y la búsqueda aplicados; antes muestra un resumen de los filtros. El CSV incluye familia, género, tipo (captura o nuevo registro), quién la identificó, fecha, coordenadas, lugar y notas. La familia y el género salen de la taxonomía de iNaturalist y se guardan en el teléfono (`nx4.taxa`), así que el herbario funciona sin conexión.

## Tus fotos en el mapa

- El mapa principal marca con un círculo con la foto cada lugar donde tomaste fotos: capturas (borde ámbar) y nuevos registros (borde azul, uno por foto). Al tocarlo muestra la especie, la fecha y el lugar.
- **Mantener presionado** un punto del mapa (o clic derecho en el computador) lleva el avatar ahí y recarga las especies alrededor, manteniendo el zoom que tenías (el mapa solo se centra en el punto nuevo, y desde ahí puedes seguir acercándote). Si estabas con GPS real, pasa a ubicación de prueba; para volver: **Ajustes › GPS real**.

## Modo DEMO y publicidad

- **DEMO** (botón pequeño bajo los botones del mapa): pone 6 especies reales de la zona alrededor de tu avatar, 4 dentro de la distancia de captura y 2 un poco más lejos para probar el radar. Se marcan con la etiqueta «DEMO». Al capturarlas, la cámara ofrece **Simular foto y validación**: usa la foto de la especie, simula la IA y valida con los registros reales de la zona. Lo guardado queda marcado «DEMO» en la colección. Si se toma una foto real, la validación es la normal.
- **Banner de publicidad**: franja de 30 px sobre la barra inferior con Banco de Chile y CORFO desplazándose; aparece en todas las pantallas (en el inicio y la captura, al pie) y se puede cerrar con la X: vuelve a aparecer a los 10 segundos. Los avisos están en `ADS` en `app.js`; para usar los logos oficiales, agrega el archivo y pon su ruta en `img`.

## Cámara dentro de la app

- **Tomar foto** / **Cámara** (Nuevo Registro) y el disparador al validar una captura abren la **cámara dentro de la app**, sin salir a la app de cámara del teléfono. Así el navegador no se cierra por falta de memoria mientras se toma la foto (que era lo que hacía que la foto no llegara). Con el botón blanco se toma la foto en la resolución completa de la cámara cuando el navegador lo permite; la **X** cierra sin foto.
- La primera vez el navegador pide **permiso de cámara**. Si no se puede abrir (permiso negado o navegador sin soporte), se avisa y queda el botón **Cámara del teléfono**, que usa la cámara de siempre. **Galería** no cambia.
- Al elegir o tomar una foto aparece «Cargando la foto…» mientras se reduce y se ubica. La imagen original se libera de la memoria apenas se reduce.

## Actualizaciones en el teléfono

- La app busca versiones nuevas al abrirse, **cada vez que vuelves a ella** y cada 30 minutos (con conexión). Cuando hay una, se **recarga sola** con los cambios.
- Si estás a mitad de algo (un registro con fotos sin guardar, la ficha de un registro, la cámara, una captura, un aviso abierto o descargando una zona), no se recarga: aparece arriba **«Hay una versión nueva de la app · Actualizar»** para hacerlo cuando quieras.
- La versión instalada se ve en la pantalla de inicio.

## Uso sin conexión (cerros y montañas sin señal)

1. **Antes de salir, con conexión:** en el mapa elige el radio y toca el botón de la nube (o **Más › Mapa sin conexión**) y luego **Guardar esta zona**. Se descargan:
   - el mapa del radio (satelital o topográfico, según la capa activa) desde zoom 10 hasta el máximo que quepa en ~2.600 partes;
   - las especies, sus registros y coordenadas, y sus familias;
   - las fotos que lo permiten (las de licencia abierta de iNaturalist).
2. **En terreno, sin señal:** la app abre igual (queda guardada en el teléfono). El GPS no necesita datos móviles, así que tu posición, las capturas y los nuevos registros se ubican sobre el mapa guardado. La validación usa los registros de la zona y queda marcada **por verificar**; el catálogo busca entre las especies de la zona.
3. **Al volver la conexión:** la app verifica sola con iNaturalist y GBIF las observaciones hechas sin señal y recarga los datos en vivo.

Lo que necesita conexión sí o sí: la identificación con IA (token de iNaturalist), el gráfico de observaciones por mes y las fichas de especies que no hayas abierto antes.

Técnicamente: `sw.js` es un *service worker* (app y librerías guardadas; APIs con red primero y respaldo guardado; mapa y fotos con lo guardado primero). Al publicar cambios, sube `VERSION` en `sw.js`.

## Datos guardados

En `localStorage` con claves propias (`nx4.settings`, `nx4.collection`, `nx4.game`, `nx4.aliases`, `nx4.taxa`), separadas de las otras versiones.

**Fotos de los registros en IndexedDB** (base `nx4-photos`): las fotos de capturas y nuevos registros se guardan como imagen en IndexedDB, que tiene mucho más espacio que `localStorage` (unos 5 MB). En `nx4.collection` cada registro guarda solo la referencia a su foto (`ph`), así que 200 registros con foto ocupan unos 40 KB en vez de varios MB.

- **Migración automática:** al abrir esta versión, las fotos que estaban dentro de los registros se copian a IndexedDB y, solo cuando quedaron guardadas, se quitan de `localStorage`. Si algo falla a mitad, no se pierde nada: se reintenta la próxima vez.
- **Limpieza:** las fotos de registros eliminados (o reemplazadas) se borran solas de IndexedDB unos segundos después.
- **Almacenamiento persistente:** al guardar la primera foto la app pide al navegador (`navigator.storage.persist()`) que no borre estos datos si el teléfono se queda sin espacio.
- **Aviso sin espacio:** si un registro no se puede guardar, aparece el aviso «Sin espacio en este teléfono…» en vez de perderse sin avisar.
- Sin IndexedDB (navegadores muy antiguos), la foto queda dentro del registro, como en versiones anteriores.
- Sigue siendo almacenamiento del teléfono: borrar los datos del navegador o cambiar de teléfono elimina las fotos.
