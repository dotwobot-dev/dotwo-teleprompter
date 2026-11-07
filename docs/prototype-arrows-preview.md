# Prototipo local — flechas y preview · 05e6f8a2

**Propuesta para revisión, no contrato adoptado ni release.** Producto existente:
JS/HTML/CSS Electron, npm/lockfile conservados; guía DESARROLLO v2 perfil escritorio.
Sin nuevas dependencias. Responsable técnico Forge; Bender/Do deciden aceptación.

Base `54b02bb7ad8c34d762a87008c432c845d38c146d`, rama
`prototype/arrows-preview-05e6f8a2`. Worktree independiente de `61e3611a-secciones`:
NO incorpora su commit `4ddf3862606afe42b09979c4c42ec4d29eb9a252`.
No modifica parser, destinos de secciones, Talento, main/preload ni instalación.
Una integración posterior requerirá encargo y resolver coincidencia en control.js/html.

## Propuesta de teclado

| Foco | Antes | Prototipo |
|---|---|---|
| Fuera de edición (fondo, botón, resumen Talento) | ← anterior / → siguiente párrafo; ↑ +0.1 / ↓ −0.1 | ↑ anterior / ↓ siguiente párrafo; ← −0.1 / → +0.1 |
| Shift + velocidad fuera de edición | ↑/↓ ±0.5 | ←/→ ±0.5 |
| Shift + párrafo fuera de edición | ←/→ párrafo | ↑/↓ párrafo |
| Editor, seguimiento lectura desactivado | Navegación/selección nativa | Igual |
| Editor, seguimiento lectura activado | Flechas interceptadas por control | Navegación/selección nativa, sin cambiar velocidad ni enviar órdenes |
| Búsqueda, otros inputs, selects, rango, contenteditable, diálogo | Protección desigual | Flechas nativas, sin orden global de transporte |

La guarda nueva se limita a flechas; no redefine los demás atajos de edición.
Espacio, ⌘/Ctrl+Enter, B, Home/End, +/− y búsqueda conservan su código previo.
Velocidad: **0.5–4.5 palabras/s, paso 0.1**, límites/presets/unidades sin cambios.
El rango nativo conserva sus flechas: puede ajustar su valor propio, sin doble acción global.
Leyenda visible actualizada; Shift sigue siendo el acelerador de paso ya existente.

## Anchura propuesta, no rediseño

Solo desde **1100px de ancho de ventana**: columna `clamp(360px, 28vw, 400px)`.
Por debajo se conserva el layout estrecho existente; panel compacto sin cambios.
Mínimo de **360px de columna** para obtener al menos **324px de viewport** en el
régimen responsive de 1180px (36px de padding) y 320px en régimen desktop (40px).
No es un mínimo universal de legibilidad: propone un aumento medible moderado.

| Ventana CSS | Columna antes → propuesta | Preview antes → propuesta | Editor antes → propuesta |
|---|---|---|---|
| 1440×900 | 340 → 400 | 300×168.75 → 360×202.5 | 1100 → 1040 de ancho; textarea ~498 de alto intacto |
| 1180×820 | 320 → 360 | 284×159.75 → 324×182.25 | 860 → 820 de ancho; textarea 385 de alto intacto |

La escala lineal de copia mejora ~20% / ~14%; no se cambia fuente ni contenido
Talento ni resolución de captura nativa. Sigue siendo miniatura, no monitor de lectura.
Coste: el editor pierde 60/40px y ajustes visibles pierden 34/22.5px de alto; los
17 ajustes permanecen accesibles mediante su scroll interno existente. No se ocultan
controles nuevos ni se introduce overflow horizontal en los dos tamaños comprobados.
Los badges informativos sección/duración que la base ya oculta ≤1180 no se cambian.
No se rediseña ni se certifica el mínimo nativo 820×560 de la aplicación.

## Reproducción sin instalar / compilar

Desde este worktree, con dependencias y Playwright YA existentes en el host:

```sh
NODE_PATH=/Users/dotwo/Repos/apps/DoTwo_Teleprompter/node_modules npm test
npm run check
PLAYWRIGHT_MODULE=/Users/dotwo/.openclaw/workspace-forge/references/playwright-dashboard-lab/node_modules/playwright node tests/prototype-arrows-preview.cjs . /ruta/nueva/evidencia
```

Baseline: mismo harness, primer argumento `/Users/dotwo/Repos/apps/DoTwo_Teleprompter`
y flag `--baseline`. No ejecutar npm start ni instalación/build para revisar esto.
Harness abre dos renderizadores Chromium, bloquea HTTP, simula IPC y usa un frame
congelado del Talento Chromium en capturePreview. Cierra navegador y drena cola propia.
NO ejecuta main/preload/IPC/capturePage nativos ni certifica macOS 10.13 Intel.
No usa perfiles personales, stores de la app instalada, ni modifica el guion fuente.

## Entrega y siguiente paso

Evidencia externa (no binarios en Git):
`/Users/dotwo/.openclaw/workspace-forge/handoffs/2026-11-07-05e6f8a2-evidence/`.
`comparison.html` es autocontenida, con imágenes completas, métricas y matriz de foco;
`REPORT.md`, `candidate.patch`, `acceptance-before/`, `acceptance-after/`, recibos y SHA256SUMS
permiten revisar procedencia. Son 61 filas de ensayo de teclado en candidato y dos
layouts, no 61 E2E Electron. Electron nativo/preview real/High Sierra pendientes;
aceptación Do pendiente. No cierra la ficha humana 529975a3 ni autoriza integración,
build, firma, push, instalación o publicación. Rollback: no adoptar el prototipo;
la app actual no se ha tocado. Worktree vivo conservado conforme al perfil privado,
sin snapshots administrativos ni cambio de cobertura.
