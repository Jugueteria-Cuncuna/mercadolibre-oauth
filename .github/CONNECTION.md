# Conexión de Mercado Libre Chile

[Iniciar vinculación](https://jugueteria-cuncuna.github.io/mercadolibre-oauth/) · [Abrir el flujo de vendedor](https://github.com/Jugueteria-Cuncuna/mercadolibre-oauth/actions/workflows/seller.yml)

## Primera conexión

1. En DevCenter usa la aplicación `345824660990592`, los permisos de autorización y renovación, y la dirección exacta `https://jugueteria-cuncuna.github.io/mercadolibre-oauth/`. La clave de esta aplicación se guarda exclusivamente como secreto de Actions `MELI_CLIENT_SECRET`.
2. Selecciona **Iniciar vinculación** en la página de conexión. Copia el identificador público de 64 caracteres que genera esa pestaña.
3. En **Mercado Libre seller connection** elige **Run workflow** en **main**. En **Pairing ID** pega únicamente ese identificador. El repositorio es público. Nunca ingreses códigos de autorización, enlaces de retorno, claves ni tokens en ese campo. Marca PKCE cuando esté habilitado en DevCenter. Deja la opción de reemplazo desactivada para la primera conexión.
4. Vuelve a la pestaña original. Autoriza con la cuenta administradora esperada durante los diez minutos siguientes al inicio del trabajo. Espera la confirmación de la página y el resultado de Actions.

## Verificación y recuperación

El control horario se programa al minuto 23 UTC y puede retrasarse. Se puede ejecutar manualmente sin identificador. La prueba simulada no acredita una conexión real. Revisa el paso **Verify hosted connection**.

| Resultado | Significado |
| --- | --- |
| pending | Todavía falta autorizar la cuenta. |
| connected | Se validaron el vendedor y el sitio MLC. Se guardó y releyó la conexión cifrada. |
| verified | Se comprobó el acceso vigente con una lectura del perfil del vendedor. |
| renewed | Se renovaron las credenciales, se confirmó la escritura y se validó el acceso renovado. |

La renovación se ejecuta cuando quedan dos horas o menos. No canceles una renovación en curso. Si se perdió la respuesta durante la rotación, se revocó el permiso o cambió el secreto, inicia una vinculación nueva y marca la opción de reemplazo. No repitas una autorización anterior. El diagnóstico de credenciales de aplicación es independiente de la vinculación del vendedor. Un aviso de `unsupported_grant_type` indica que el proveedor no admite el flujo `client_credentials`. Usa el resultado de `seller.yml` para comprobar la conexión.

## Almacenamiento

El flujo usa Node.js, sin dependencias adicionales. Solo un trabajo de la rama principal que presente la identidad OIDC esperada puede leer o modificar el registro de la conexión. El navegador conserva una prueba aleatoria en la pestaña y entrega un código cifrado a la clave efímera del trabajo. El identificador visible es el hash de esa prueba.

La función `mlc-standalone` usa un esquema independiente en el proyecto Supabase de la aplicación. Los datos del vendedor se cifran en el trabajador con una clave derivada del secreto de la aplicación. Cambiar ese secreto requiere volver a autorizar la cuenta. Restringe quién puede cambiar los flujos y ejecutar código en la rama principal.

La función se despliega por separado con verificación OIDC propia. La migración de referencia requiere el identificador esperado del vendedor como parámetro privado. No publiques ese valor en el repositorio.

## Exportar publicaciones sin renovar la conexión

En el [flujo del vendedor](https://github.com/Jugueteria-Cuncuna/mercadolibre-oauth/actions/workflows/seller.yml) elige **Run workflow** en **main** y marca solo **Export all listings without renewal** (`export_catalog`). Deja vacío el identificador de vinculación y desactiva el reemplazo. Esta opción es manual y está desactivada por defecto.

**El repositorio es público.** Cualquier persona con acceso de lectura y sesión en GitHub puede descargar el archivo durante su retención de un día. El artefacto `products-<ejecución>-<intento>` contiene `products.jsonl` en texto plano con una línea por publicación, incluidos precios, cantidades, ventas y variaciones. No incluye el perfil del vendedor ni las credenciales.

El proceso consulta el perfil y las publicaciones con GET, sin filtrar por estado. Comprueba la cuenta MLC, los identificadores únicos, la titularidad, la cantidad total y la versión de la conexión. No solicita ni guarda tokens nuevos. Si el acceso venció, espera al próximo control horario. Si la consulta quedó incompleta, repite la exportación. El archivo representa las publicaciones observadas durante el recorrido. Las cantidades pueden cambiar mientras se ejecuta.

Para ejecutar las pruebas locales sin credenciales, usa `node --test .github/export/catalog.test.mjs`.
