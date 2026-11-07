# Navegación de secciones (candidato local 61e3611a)

Control y Talento cargan `src/script-navigation.js`: capítulos de 1–3 `#`,
0–3 espacios/tabs de sangría y título no vacío, siempre en su propia línea.
Cada capítulo tiene un ordinal y coordenadas UTF-16 del texto fuente. Talento
separa los capítulos aunque estén dentro de un párrafo multilínea; el resto de
párrafos mantiene sus saltos simples. No se insertan saltos ni se cambia el guion.
Los offsets de Control se adaptan al valor real del textarea si una sesión CRLF
se representa como LF. Un selector vacío o capítulo inexistente no salta a cero.
Los títulos repetidos conservan destinos distintos. CAM/resalte siguen el cursor
existente; no se cambia el protocolo IPC, velocidad, teclas ni CSS.

## Verificación reproducible sin build

- `NODE_PATH=/ruta/a/dependencias-existentes npm test`
- `npm run check` y `node --check src/script-navigation.js`
- `PLAYWRIGHT_MODULE=/ruta/a/playwright node tests/navigation-renderer.cjs . /ruta/evidencia`
- Para reproducir los dos defectos en la fuente anterior sin modificarla:
  ejecutar el mismo harness con su ruta como primer argumento y `--baseline`.
  En ese modo se espera el defecto; un PASS no significa producto corregido.

El harness usa dos páginas reales, contexto temporal, red HTTP bloqueada e IPC
simulado/serializado. Verifica editor y salida por separado, destinos geométricos,
texto intacto, CRLF/BOM por edición y estado de sesión, marcas consecutivas,
CAM/resalte y ausencia de destinos. No acredita main/preload ni Electron nativo.
Playwright es una herramienta externa existente de laboratorio, no una dependencia
nueva de producto. El gate Node normal incluye solo `*.test.js`.

## Validación pendiente en destino (requiere encargo independiente)

Sin cambiar la instalación actual: revisar primero el commit y preparar, solo
bajo autorización posterior, un candidato nativo aislado para Intel/macOS 10.13.
En ese candidato, abrir el guion sintético de la regresión, comprobar el primer
abrir de Talento y cada selector Control/Talento en multilínea y secciones
consecutivas; repetir con una sesión CRLF, CAM y resalte, y comprobar foco/lectura.
Registrar versión/arquitectura/runtime reales y resultado de IPC nativo.
No sustituir la app del plató, publicar, promover RC/estable ni atribuir el
fallo del equipo humano a este diagnóstico de renderizadores por inferencia.
