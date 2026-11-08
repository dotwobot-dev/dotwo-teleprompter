# Integración local Teleprompter · e493d391

## Autoridad y perfil

Ready de Do1568775783407689729 adopta los dos candidatos y su integración LOCAL.
Producto escritorio existente, guía DESARROLLO v2: conservar JS/HTML/CSS,
Electron, npm y lockfile; sin dependencias nuevas ni migración. Forge integra;
Bender revisa. Esto no autoriza build, instalación, firma, publicación ni piloto.
Las notas `navigation-sections.md` y `prototype-arrows-preview.md` se conservan
íntegras como antecedentes de sus candidatos; sus frases «no integrado»/«no adoptado»
describen aquellos cortes, no esta entrega. Esta página define el estado combinado.

Base común: `54b02bb7ad8c34d762a87008c432c845d38c146d`.
Secciones: `4ddf3862606afe42b09979c4c42ec4d29eb9a252`.
Flechas/preview: `2acf398ddb5ecba2659a795153c413b708fbba28`.
Rama propia: `integrate/e493d391-local`, worktree
`/Users/dotwo/.openclaw/workspace-forge/projects/worktrees/dotwo-teleprompter/e493d391-integracion-local`.
Se parte del commit secciones y se aplica el commit flechas/preview sin conflictos.
No se cambian funcionalmente las piezas adoptadas para integrarlas.

## Adopción y convivencia

- Secciones: parser compartido y ordinal/coordenada fuente Control/Talento;
  encabezados separados de párrafos, guardas de destinos, CRLF/BOM, CAM/resalte.
- Flechas fuera de controles editables: ↑/↓ párrafo; ←/→ velocidad 0.1,
  Shift 0.5. Editor/controles nativos: no se interceptan flechas globalmente.
  Rango 0.5–4.5 palabras/s y demás atajos intactos.
- Preview: columna clamp(360px,28vw,400px) solo desde 1100px. A 1440/1180,
  preview 360/324px; editor cede 60/40px frente a base. Ajustes conservan scroll.
- Seguimiento de lectura y seguimiento de escritura son modos distintos.
  `currentWordHighlight` conserva su lógica previa: textarea de solo lectura,
  sigue/selecciona la línea y
  puede recuperar foco/selección tras scroll o runtime. «Flechas nativas» acredita
  default no interceptado, no persistencia indefinida de una selección manual
  mientras ese seguimiento está activo. Un probe contra el prototipo original
  también observa reposición de selección. No se atribuye a velocidad ni se
  cambia silenciosamente este diseño. El ensayo de flechas globales abandona
  explícitamente el editor antes de CADA tecla cuando ese modo está activo.
- `followCursor` (Seguir escritura) mantiene bloqueados saltos sección/marca.
  El ensayo comprueba guardas y flecha nativa sin orden global accidental.

## Validación reproducible sin instalar ni build

```sh
NODE_PATH=/Users/dotwo/Repos/apps/DoTwo_Teleprompter/node_modules npm test
npm run check
node --check src/script-navigation.js
PLAYWRIGHT_MODULE=/Users/dotwo/.openclaw/workspace-forge/references/playwright-dashboard-lab/node_modules/playwright node tests/navigation-renderer.cjs . /ruta/nueva/sections
PLAYWRIGHT_MODULE=/Users/dotwo/.openclaw/workspace-forge/references/playwright-dashboard-lab/node_modules/playwright node tests/prototype-arrows-preview.cjs . /ruta/nueva/arrows
PLAYWRIGHT_MODULE=/Users/dotwo/.openclaw/workspace-forge/references/playwright-dashboard-lab/node_modules/playwright node tests/navigation-renderer.cjs . /ruta/nueva/combined --integration
```

El flag integración añade al ensayo existente secuencias sección→foco de editor→
selección nativa→select→flechas globales→volver a edición→editar encabezado, con modos de lectura
on/off, LF/CRLF, CAM/resalte y dos viewports. Cuenta grupos, no E2E nativos.
Renderizadores reales en Chromium, IPC simulado serial. El frame de preview se
congela desde el Talento de ensayo; NO es capturePage/preview Electron nativa.
HTTP bloqueado; navegador/contextos efímeros propios cerrados en finally.

## Matriz por entorno/capa y responsables

| Entorno/capa | Estado de esta entrega | Responsable / condición siguiente |
|---|---|---|
| macOS arm64 + Chromium147, Control/Talento JS/DOM/CSS | Ensayo soportado, fixtures sintéticos y dos ventanas 1440×900/1180×820 | Forge evidencia; Bender revisión |
| IPC entre renderizadores | Simulado serial, no main/preload | Forge: ensayo nativo solo bajo autorización posterior |
| Preview | Frame congelado Chromium; layout real, no captura nativa | Forge: comprobar capturePage y refresco nativos posteriormente |
| Electron/main/preload, primera apertura y Control inicial | No ejecutados; falta runtime descargado, no instalar | Bender coordina encargo y disponibilidad; Forge valida cuando autorizado |
| Intel/macOS10.13, iMac dedicado | No disponible/certificado aquí; feedback humano existente aceptado | Do decide ventana futura; Forge prepara candidato compatible solo si autorizado |
| Portátil M1, visor/salida y Cmd+Esc | No probados; host arm64 no acredita portátil M1 | Bender/Do coordinan validación posterior; Forge registra runtime/binario reales |
| Aviso updater y descarga compatible completa | No probados; no HTTP externo en este ensayo | Forge en encargo posterior. Consulta GitHub humana ya confirmada, no repetir |
| Binario/asset instalado exacto | No inspeccionado, no inferido desde fuentes | Registrar versión/hash/arquitectura al inspeccionarlo bajo autorización |

## Secuencia nativa futura (NO ejecutar ahora)

1. Bender revisa SHA/evidencia local; Do autoriza por separado preparación/entorno
   nativo y cualquier publicación. No sustituir app del plató.
2. En candidato aislado registrar binario/asset/hash, arquitectura, macOS y
   Electron reales; primer abrir de Control/Talento, main/preload e IPC reales.
3. Un fixture corto multilínea/consecutivas con CAM/resalte y una sesión CRLF:
   saltos Control/Talento, preview real y foco después de saltos. Distinguir
   lectura, escritura y edición. No pedir otra vez equipo/última entrega humana.
4. Solo si sigue siendo necesario aislar velocidad: una línea sintética,
   reproducción pausada, anotar foco y modos; comparar una pulsación ←/→ fuera
   del editor con un ajuste de barra al mismo valor. Registrar palabras/s,
   lectura efectiva y runtime; no inventar causa ni ampliar límites. No repetir
   batería humana general ni interpretar ausencia de reproducción como solución.
5. Comprobar por separado visor/Cmd+Esc/aviso/descarga compatible en cada destino
   autorizado; lo no ejecutado permanece pendiente. No promover RC/estable.

## Recuperación y cobertura

Original y los dos worktrees/commits fuente se conservan intactos. Integración
solo en ruta propia cubierta por la zona de worktrees del perfil privado vigente;
no se modifica perfil ni se afirma un backup nuevo. No SQLite ni sidecars propios
necesarios. Patch completo respecto a base y hashes en el handoff permiten revisión.
Rollback operativo actual: no adoptar este candidato; la app en uso no cambió.
No reset, limpieza destructiva, movimiento de worktrees o rollback productivo.
Siguiente paso: Bender revisa en su próxima pasada, sin activar nuevas Ready.
