# 0.2.1-beta.2 · preparación local

Esta versión prepara el empaquetado de la fuente aceptada
`1a8e52560fcef1294789936bba1b99223f4ebed7`. No cambia código funcional,
dependencias, scripts de firma ni recursos. No es beta publicada, RC ni estable.
SHA final solo tras commit autorizado bajo sección del Git común; consultar el
recibo de la ficha6dc3b346. No inventar un SHA a partir del árbol sin commit.

## Validación y procedencia
Los cuatro casos nativos previos y Cmd+Esc OS están aceptados por Bender; no se
repiten. Cmd+Esc tuvo recepción Escape/meta/isTrusted en Talento y cierre con
retorno a Control en el Mac local (28/11), mediante cooperación puntual Bender.
No certifica Intel10.13, portátil M1, updater, sincronización de guion ni arreglo
de velocidad. Los ensayos aceptados no se convierten en pruebas del instalador.

Apple preflight PASS28/11 acreditado por Bender en meta.notaryPreflightRecheck
y nota posterior de la ficha: Application/Installer disponibles y perfil
notarytool autenticado, sin cambios de credenciales. Supera el403 del handoff
original; no requiere repetir autenticación ni aceptación legal aquí.
PASS de preflight no significa que los paquetes de esta versión estén firmados,
notarizados o disponibles. Bender coordina comprobación vigente al publicar.

Pruebas permitidas aquí: `npm test`, `npm run check` y sintaxis de
`src/script-navigation.js`, sin abrir Electron. Los tests de firma/actualización
usan fixtures y comandos simulados; no equivalen a autenticación o subida Apple.

## Plan de paquetes · NO ejecutar en esta hija
Workflow existente: `npm run release:mac:signed -- --all`, solo en una fase
posterior autorizada y con SHA exacto aceptado. No usar `release:mac` histórico
(que limpia ZIPs anteriores), ni generar/copiar `.app` suelta.

- `modern-arm64`: arm64, macOS12+, Electron43.7.7.
- `modern-x64`: x64, macOS12+, Electron43.7.7.
- `legacy-x64`: x64, macOS10.13+, Electron26.6.10; excepción EOL existente,
  no recomendada para equipos modernos. Firma no elimina el riesgo EOL.

Cada variante genera ZIP/DMG/PKG en salida nueva
`release/signed/0.2.1-beta.2-<fechaUTC>/<variante>/` con `manifest.json`.
Nombre: `DoTwo-Teleprompter-0.2.1-beta.2-<variante>.<zip|dmg|pkg>`.
Application firma app/DMG; Installer firma PKG para `/Applications`.
El workflow exige hardened runtime, timestamp, notarización aceptada de app y
solicitudes individuales de DMG/PKG, tickets y verificación codesign/spctl/stapler;
ZIP se extrae para verificar su app. SHA256 por artefacto y estado `verified`
solo al terminar; aquí no se inventan hashes de archivos aún inexistentes.

Persistir submission IDs antes de esperar. Si queda pendiente/resultado incierto,
conservar `incomplete` y reanudar únicamente el candidato exacto mediante
`npm run release:mac:signed -- --resume /ruta/absoluta/candidato/variante`;
no subir ni compilar duplicados. No editar una app ya enviada. Conservar
candidatos/versiones anteriores. Publicación/tag/release es otro paso aprobado.

## Recuperación
Antes de producir paquetes se puede descartar la adopción del candidato,
conservando los cambios/commits propios para revisión. No reset/limpieza ajena,
no retirar el enlace node_modules autorizado, no tocar app de uso ni versiones
publicadas. No hay instalación, firma o activación que revertir en esta hija.
