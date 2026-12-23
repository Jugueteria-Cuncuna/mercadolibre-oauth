# Conexión de Mercado Libre Chile

[Iniciar vinculación](https://jugueteria-cuncuna.github.io/mercadolibre-oauth/) · [Abrir el flujo de vendedor](https://github.com/Jugueteria-Cuncuna/mercadolibre-oauth/actions/workflows/seller.yml)

## Primera conexión

1. En DevCenter usa la aplicación `345824660990592`, los permisos de autorización y renovación, y la dirección exacta `https://jugueteria-cuncuna.github.io/mercadolibre-oauth/`. La clave de esta aplicación se guarda exclusivamente como secreto de Actions `MELI_CLIENT_SECRET`.
2. Selecciona **Iniciar vinculación** en la página de conexión. Copia el identificador público de 64 caracteres que genera esa pestaña.
3. En **Mercado Libre seller connection** elige **Run workflow** en **main**. En **Pairing ID** pega únicamente ese identificador. El repositorio es público. Nunca ingreses códigos de autorización, enlaces de retorno, claves ni tokens en ese campo. Marca PKCE cuando esté habilitado en DevCenter. Deja la opción de reemplazo desactivada para la primera conexión.
4. Vuelve a la pestaña original. Autoriza con la cuenta administradora esperada durante los diez minutos siguientes al inicio del trabajo. Espera la confirmación de la página y el resultado de Actions.

## Verificación y recuperación

[Seller renewal timer](https://github.com/Jugueteria-Cuncuna/mercadolibre-oauth/actions/workflows/seller-clock.yml) consulta cada cinco minutos la fecha de renovación. El objetivo es cinco horas después de la emisión de cada token de seis horas. Para registros antiguos se infiere la emisión a partir del vencimiento. El proceso utiliza la duración devuelta por Mercado Libre si cambia. La cola de GitHub puede retrasar el inicio.

El temporizador consulta solo metadatos. Cuando corresponde, solicita **Five-hour seller check** en main. El trabajador relee el registro cifrado, decide si corresponde renovar y valida el perfil MLC. Una ejecución cancelada antes del intercambio puede recuperarse en otro control. Se espacian los intentos repetidos. Cada cambio de credenciales usa la versión de la fila y un identificador único de operación. El flujo de despliegue comprueba la sesión sin renovar.

| Resultado | Significado |
| --- | --- |
| pending | Falta autorizar la cuenta. |
| connected | Se validó la primera autorización. |
| verified | Se comprobó el acceso vigente. La fecha de renovación se conserva. |
| renewed | Se guardó y releyó el nuevo par y se verificó el vendedor. |
| recovered | Se recuperó una lectura tras confirmar la caducidad. |
| blocked | El resultado del intercambio es incierto o el proveedor rechazó la credencial. Se impide el reintento. |

Antes del único POST de renovación se guarda la marca cifrada EXCHANGE_STARTED. Si falta la confirmación del almacenamiento se comprueba la revisión y se reintenta únicamente la misma escritura. Si se perdió la respuesta del proveedor, nunca repitas el POST. Revisa la causa y, si es necesario, vuelve a vincular con consentimiento nuevo y la opción de reemplazo. Un 401 de permisos o un 403 requiere diagnóstico. Una caducidad confirmada permite reiniciar la lectura una sola vez. Nunca se repite una operación de escritura de productos.

**Connection watchdog** revisa el resultado del vendedor al finalizar y cada diez minutos. Supabase comprueba el vencimiento cada cinco minutos mediante `mlc-renewal-watch-v1`. Registra una solicitud de recuperación si pasan cinco minutos desde el objetivo sin una rotación confirmada. Los niveles de aviso, crítico y emergencia corresponden a 15, 30 y 45 minutos de atraso para una vigencia de seis horas. El temporizador de respaldo debe ejecutar únicamente `seller-clock.yml` en main. Nunca debe ejecutar un lote ni reenviar tokens. Si GitHub desactiva los horarios tras 60 días de inactividad pública, revisa los permisos del temporizador.

El esquema de referencia está en `.github/renewal/monitor.sql`. La función independiente `mlc-renewal-health` verifica la identidad OIDC de cada flujo en main. Los lectores solo reciben fechas y estado. Las actualizaciones requieren la identidad de seller.yml y la revisión vigente. No hay tokens en el historial de monitoreo.

Para verificar el proceso sin credenciales ejecuta `bash .github/renewal/test.sh`. En un entorno de pruebas con PostgreSQL disponible, `bash .github/renewal/database-test.sh` comprueba los plazos en una base temporal aislada.

## Almacenamiento

El flujo usa Node.js, sin dependencias adicionales. Solo un trabajo de la rama principal que presente la identidad OIDC esperada puede leer o modificar el registro de la conexión. El navegador conserva una prueba aleatoria en la pestaña y entrega un código cifrado a la clave efímera del trabajo. El identificador visible es el hash de esa prueba.

La función `mlc-standalone` usa un esquema independiente en el proyecto Supabase de la aplicación. Los datos del vendedor se cifran en el trabajador con una clave derivada del secreto de la aplicación. Cambiar ese secreto requiere volver a autorizar la cuenta. Restringe quién puede cambiar los flujos y ejecutar código en la rama principal.

La función se despliega por separado con verificación OIDC propia. La migración de referencia requiere el identificador esperado del vendedor como parámetro privado. No publiques ese valor en el repositorio.

## Exportar publicaciones

En el [flujo del vendedor](https://github.com/Jugueteria-Cuncuna/mercadolibre-oauth/actions/workflows/seller.yml) elige **Run workflow** en **main** y marca solo **Export listings** (`export_catalog`). Deja vacío el identificador de vinculación y desactiva el reemplazo. Esta opción es manual y está desactivada por defecto.

**El repositorio es público.** Cualquier persona con acceso de lectura y sesión en GitHub puede descargar el archivo durante su retención de un día. El artefacto `products-<ejecución>-<intento>` contiene `products.csv` para editar en una planilla y `products.jsonl` en texto plano con una línea por publicación, incluidos precios, cantidades, ventas y variaciones. No incluye el perfil del vendedor ni las credenciales.

El proceso consulta el perfil y las publicaciones con GET, sin filtrar por estado. Comprueba la cuenta MLC, los identificadores únicos, la titularidad, la cantidad total y la versión de la conexión. Si se confirma el vencimiento, el coordinador recupera el acceso y reinicia una vez la lectura completa. Si la consulta quedó incompleta, repite la exportación. El archivo representa las publicaciones observadas durante el recorrido. Las cantidades pueden cambiar mientras se ejecuta.

Para ejecutar las pruebas locales sin credenciales, usa `node --test .github/export/catalog.test.mjs`.

## Importar y actualizar mediante CSV

En **Run workflow** usa la rama **main**, deja desactivados la exportación y el reemplazo y no ingreses datos de vinculación. Elige una operación y mantén **dry_run** activado. Deja **confirmation** en blanco.

| Operación | Plantilla | Datos |
| --- | --- | --- |
| `import` | [Productos nuevos](products/templates/import.csv) | Nombre de familia, categoría MLC, precio CLP entero, cantidad y URL HTTPS de imagen. Nunca incluyas un ID de publicación existente. |
| `inventory` | [Stock](products/templates/inventory.csv) | `id` y `new_quantity` como cantidad absoluta. Cero puede pausar la publicación. |
| `prices` | [Precios](products/templates/prices.csv) | `id` y `new_price` en pesos chilenos enteros positivos, sin símbolos ni separadores. |
| `update` | [Publicaciones](products/templates/update.csv) | `id` y `new_status` (active o paused) o `new_family_name`. Para editar una descripción existente, usa solo `id` y `new_description` en otro lote. |
| `pictures` | [Foto principal](products/templates/pictures.csv) | Una publicación no catalogada, sin variaciones: `id`, `sku`, `expected_primary_id` y `new_primary_picture_url`. Conserva los IDs y el orden de las demás fotos. |

Guarda en UTF-8 con coma o punto y coma. En Excel importa desde **Datos → Desde texto/CSV** y define `sku` y `gtin` como texto para conservar los ceros iniciales. En el catálogo exportado llena solo las columnas `new_*`. Las celdas vacías se omiten. El proceso solo considera las columnas de la operación elegida. Los precios y cantidades de referencia deben coincidir con la API si están en el CSV.

Para importaciones se usan por defecto CLP, buy_it_now, new y gold_special. Las columnas opcionales incluyen marca, SKU y GTIN. En `attributes_json` puedes incluir una lista de atributos adicionales como `[{"id":"COLOR","value_name":"Azul"}]`. La simulación revisa el formato y la categoría mediante GET. No garantiza aceptación, comisiones ni disponibilidad de cada atributo. Verifica que los productos sean nuevos antes de una importación real.

### Enviar un lote

Para una prueba pequeña pega en **product_csv** el encabezado y las filas, separados por los caracteres literales `\n`. Por ejemplo, `id;new_price\nMLC123456789;15990` usa un ID ficticio. Para archivos locales usa GitHub CLI desde la raíz del repositorio. El primer comando extrae solo los cambios de stock de la planilla.

```sh
python3 .github/products/csv_tool.py prepare inventory products.csv cambios.csv
gh workflow run seller.yml --ref main -f product_operation=inventory -f dry_run=true -F product_csv=@cambios.csv
```

GitHub limita el tamaño total de las entradas. Para lotes grandes divide el CSV o usa la ruta `batches/nombre.csv` de un archivo ya guardado en main. El repositorio y sus registros son públicos. No incluyas claves, tokens ni datos privados en archivos o entradas. Las operaciones de productos nunca renuevan la conexión.

### Revisar el resultado

En **Verify hosted connection**, revisa el resumen `DRY RUN`, el número de cambios y las primeras 20 operaciones. Las publicaciones activas o pausadas se verifican contra la cuenta. Se rechazan el stock compartido repetido, el stock Full, las variantes que requieren edición específica y los precios automatizados. En cuentas con depósitos, la cantidad nueva corresponde al depósito elegido. La cantidad de referencia de la planilla es el total publicado. Si hay un solo depósito de vendedor se selecciona automáticamente. Si hay varios, completa `store_id` en la fila para importar o actualizar stock. El proceso conserva los otros depósitos y comprueba la versión de stock antes de aplicar. Los cambios de stock o de nombre de familia pueden afectar publicaciones vinculadas.

**Solo para aplicar cambios reales**, vuelve a ejecutar el mismo lote, desmarca **dry_run** y escribe `APPLY`, un espacio y el código de 64 caracteres de `Batch fingerprint` en **confirmation**. Los cambios de datos relevantes invalidan la confirmación. Revisa primero los resultados y permisos de venta. No se reintentan escrituras. Si falla un lote, comprueba la última fila y las anteriores antes de preparar otro. Repetir una importación puede duplicar publicaciones.

Pruebas sin conexión ni credenciales mediante `node --test .github/products/batch.test.mjs .github/products/photo-request.test.mjs`.

Para fotos, usa un JPG cuadrado público y versionado de Sirv o del CDN ImageKit configurado. La vista previa comprueba la propiedad del SKU, la foto anterior, la unicidad del User Product y el archivo; el hash de confirmación incluye los IDs de la galería y los bytes de la nueva foto. El PUT contiene únicamente `pictures`. Las publicaciones de catálogo, variantes o User Products compartidos quedan excluidos. Verifica el resultado antes de reintentar.

Cuando no sea posible usar la interfaz de ejecución manual, se permite una sola solicitud de foto por commit dedicado en `batches/picture-request.json` de main. Primero guarda un archivo JSON con `mode: "preview"`, `id`, `sku`, `expected_primary_id` y `new_primary_picture_url`. Tras revisar la vista previa, cambia únicamente `mode` a `"apply"` y agrega `confirmation: "APPLY <huella>"` en un commit separado. No se ejecuta una solicitud en pushes de otros archivos, commits mezclados, ramas distintas, reintentos o si la galería difiere. Solo datos de publicaciones y fotos públicas; no guardar credenciales, precios, stock, datos de clientes ni información privada en el manifiesto.

## Revisar la calidad sin cambiar publicaciones

En [Mercado Libre seller connection](https://github.com/Jugueteria-Cuncuna/mercadolibre-oauth/actions/workflows/seller.yml) usa **Run workflow** en **main**. Marca **Audit listings with GET** (`quality_audit`) y deja las demás opciones en sus valores predeterminados. Es una operación manual. El informe se prepara a partir de una lectura nueva del catálogo, con la misma recuperación de lectura que la exportación. Puedes seleccionar además la exportación para descargar el catálogo de la misma consulta.

El artefacto público `quality-…` se conserva un día y contiene cuatro archivos.

- **summary.md** muestra el alcance y los totales. Los indicadores pueden solaparse.
- **quality.csv** contiene una fila por publicación. Filtra por prioridad y revisa primero las activas con campos requeridos o alertas. Los faltantes se contrastan con los [atributos de la categoría](https://developers.mercadolibre.cl/atributos). Un atributo condicional requiere comprobación manual. No se envía la publicación a validar por POST.
- **review.html** abre una vista local con filtros y búsqueda. Descarga y extrae el archivo antes de abrirlo en el navegador. Para guardar una selección, revisa o edita el nombre, pulsa **Aprobar para CSV** y descarga las filas aprobadas antes de cerrar la página. El CSV descargado usa las columnas de **update** y no ejecuta cambios por sí mismo.
- **review.csv** contiene propuestas de nombre de familia para revisar. Se añade la marca existente solo a nombres breves de publicaciones activas, fuera de catálogo y sin otros avisos vinculados. Verifica que la marca, el nombre y la variante coincidan con el producto y que la marca no se repita en el título generado. La columna aprobado sirve solo para tu revisión. Nada se aplica automáticamente.

Para ensayar una corrección aprobada, copia únicamente su `id` y el nombre verificado a `new_family_name` en la [plantilla de actualización](products/templates/update.csv). Usa **update** con **dry_run** activado en una ejecución separada. Revisa fotos y atributos en Mercado Libre. Si falta el GTIN, consulta el empaque o fabricante y verifica si procede indicar una razón de ausencia. Nunca inventes identificadores ni edades.

El [puntaje de Mercado Libre](https://developers.mercadolibre.cl/calidad-de-publicaciones) corresponde al producto cuando hay un User Product. Los avisos vinculados pueden compartirlo. Las acciones de una oferta específica solo aparecen en su fila. Una sola foto y un nombre breve son señales editoriales, no necesariamente infracciones. Las recomendaciones de financiación y envío pueden tener costos. Las descripciones se comprueban sin guardar su texto. Un 404, una consulta sin permiso o un dato fuera del tiempo de consulta no cuentan como un campo obligatorio vacío. Consulta la cobertura antes de interpretar los resultados.

En **Todos los hallazgos → Edades por verificar**, revisa primero las edades mínimas superiores a las máximas, los rangos sin superposición y las unidades inesperadas. El informe compara meses y años sin corregirlos automáticamente. Contrasta las indicaciones con el empaque y la documentación del fabricante. **Valores de relleno** permite ubicar casos como “Foto” en el color o un punto en el personaje. Las propuestas de nombre excluyen fichas con alertas de edad.
