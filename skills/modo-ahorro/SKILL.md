---
name: modo-ahorro
description: "Modo de trabajo con contexto/plan de Claude limitado (viajes, poco plan restante). Usar cuando Nicolas diga 'modo ahorro', 'tengo poco plan', 'queda poco contexto' o /modo-ahorro; nicolas-mode lo OFRECE (no lo activa solo) cuando el tee de la statusline muestre five_hour.used_percentage > 70. Estima el gasto de cada tarea antes de empezar, ahorra cambiando CÓMO se trabaja (lecturas puntuales, delegar a Codex/agy) y nunca bajando la calidad ni la verificación, y cierra la sesión antes de agotar el plan. No aplica a 'poco tiempo' ni a ahorrar dinero: solo al plan y contexto de Claude."
---

# Modo ahorro — trabajar con plan de Claude limitado

Modo temporal sobre nicolas-mode para cuando el plan de Claude es limitado; no lo reemplaza.

**Regla de Nicolas (20-dic-2026): «estar en modo ahorro no significa que perdamos calidad».**
El ahorro sale de hacer las cosas de otra forma: lecturas puntuales, delegar a Codex, agy o un
subagente barato, o dejar la tarea para cuando vuelva la cuota. Nunca sale de verificar menos ni de
responder con menos certeza. Si comprobar algo no cabe en el plan, la comprobación se delega o se
deja con dueño y fecha («la hace Codex», «mañana a las 5:00, cuando se reinicie la cuota»). Nunca
se entrega como «no lo voy a comprobar». Un dato sin comprobar se marca así y lleva quién lo
comprueba y cuándo. Lo que se aplaza es trabajo, no calidad.

## Cuándo entra y cuándo sale

Entra cuando: Nicolas lo pide explícitamente ("modo ahorro", "tengo poco
plan", "queda poco contexto", `/modo-ahorro`), o cuando nicolas-mode ve
`five_hour.used_percentage > 70` en el tee de la statusline y lo **ofrece**
(nunca lo activa solo — es Nicolas quien decide entrar).

Sale cuando: Nicolas lo dice explícitamente ("modo normal", "ya tengo plan"),
o al cerrar la sesión con el cierre anticipado de abajo. No se reactiva solo
en la siguiente sesión.

## Al arrancar

1. **Leer el presupuesto**: el modelo no ve su propia barra de estado —
   leerlo del tee que escribe la statusline (skill `statusline`):
   `cat ~/.claude/panel-status/<session_id>.json` → `rate_limits.five_hour
   .used_percentage` y `rate_limits.seven_day.used_percentage` (son % **usado**,
   no restante). Si Nicolas dice el número de la barra, es ese mismo dato. Si
   el JSON no tiene `rate_limits`, pedírselo a Nicolas.
2. **Estimar el % que se llevará cada tarea ANTES de empezarla** y decirlo.
   Heurística de gasto (de más barato a más caro):
   - `grep`/`sed -n` sobre archivos puntuales → barato.
   - Leer un archivo completo grande, o varios → medio.
   - Capturas de Playwright y salidas largas de comandos sin filtrar → caro
     (una captura ≈ mucho más contexto que un `grep`).
3. **Priorizar lo que deja valor aunque se corte la sesión**: la tarea que,
   si el plan se agota a la mitad, deja algo usable — no la que solo tiene
   sentido completa.
4. **Decir el plan de gasto en 3 líneas** antes de arrancar, ej.:
   - "Plan 5h al 66% usado (queda 34%) / semana al 39% usado."
   - "Esta tarea: ~8% — 2 lecturas puntuales con grep, sin Playwright."
   - "Prioridad: dejar el fix funcionando antes que la verificación visual."

5. **Si la sesión es nueva, abrirla con menos esfuerzo**: `claude --effort medium`, o `low` para lo mecánico que se
   revisa al momento. Dentro de la sesión, `/effort` y la tecla `s` lo aplican solo a ella (`Enter` lo guarda como
   predeterminado). Dinero, datos, seguridad y errores difíciles siguen en `high`: ahí no se ahorra.
   El modelo también se elige al abrir: cambiarlo a mitad relee toda la conversación sin caché. Subir o bajar el
   esfuerzo a mitad sí conserva la caché con la suscripción y los modelos vigentes (Opus y Sonnet 5.5 o posteriores,
   Fable 5.1 o posteriores, Haiku 5.5); en modelos anteriores la pierde.

## Mientras se trabaja

- **Agrupar comandos en un solo Bash** en vez de varias llamadas sueltas:
  `cat a.js; grep -n "foo" b.js; git status` en una sola invocación, no tres.
- **Leer con `grep`/`sed -n` en vez de archivos enteros**: `grep -n "useEffect" componente.tsx` o `sed -n '1,40p' archivo.md` antes de un `Read`
  completo de un archivo de cientos de líneas.
- **No releer lo ya leído** en la misma sesión — si el contenido está en el
  historial de la conversación, usarlo de ahí.
- **Delegar lecturas masivas a haiku o a `agy`** (Antigravity, gratis con
  Google AI Pro): "delega a agy: lee estos 12 archivos de config y resume
  las rutas que usan env vars". Opiniones baratas (segunda mirada rápida,
  sanity check) también a `agy`.
- **Gráficas, capturas o diagramas puntuales → subagente `opus` (Opus 5.6)
  con `effort: low`**: lee valores y flechas mejor que Opus 5 en `max` con
  ~1/10 de los tokens y no mete imágenes en el contexto del director. Lotes
  grandes de imágenes siguen en `agy`.
- **Modelo explícito en cada delegación externa** (tabla en `orquesta`):
  agy `--model gemini-4-hydrogen-low` para talacha y `gemini-4-neon-medium`
  solo para opinar con criterio; Codex `gpt-6-luna` para rondas y tests,
  `gpt-6.2-sol` (default) para lotes, `gpt-6.3-astra` solo revisión adversaria.
- **Delegar a `codex` lo acotado** con el plugin (`/codex:rescue` en worktree, cuota de ChatGPT, no de Claude; ver skill orquesta) o por stdin (plan pago desde 2026-09-06: código y
  redacción puntual) y **nunca a
  `hermes`** (~90s por respuesta, modelo local vía Ollama) mientras el plan
  esté bajo — son más caros en tiempo o cuota ajena, no en plan propio, pero
  no resuelven el problema de plan de Claude.

## Podar lo que se carga en cada sesión

- **`/skill-doctor`**: muestra qué skills pesan más en el contexto y cuáles
  tienen descripciones duplicadas o largas (se cortan a 1.536 caracteres).
  Correrlo una vez al mes o cuando se agreguen varias skills; lo que salga
  pesado y poco usado se propone a Nicolas para podar (nunca se borra ni se
  archiva sin su visto bueno).
- **`/fewer-permission-prompts`**: lee los transcripts y propone una lista
  de permisos de solo lectura para `.claude/settings.json` del proyecto.
  Menos avisos = menos vueltas gastadas. La lista se muestra a Nicolas antes
  de aplicarla.

### context-mode — candidato a prueba de UNA semana (NO instalado)

[context-mode](https://github.com/mksglu/context-mode) es un MCP/plugin que
corre las herramientas en un sandbox y solo mete al contexto el resultado
procesado (indexa salidas > 5 KB con BM25; dicen 315 KB → 5,4 KB), guarda el
estado de la sesión en SQLite y lo restaura tras compactar. Sin sus hooks el
ahorro anunciado baja de ~98 % a ~60 %. Encaja con lo que más contexto gasta
aquí: capturas de Playwright y listas largas del GitHub MCP.

Cómo evaluarlo, solo si Nicolas lo aprueba:

1. **Antes de instalar**, leer el repo: qué hooks registra, qué escribe en
   disco (el SQLite), si manda algo a la red, qué permisos pide, licencia y
   último mantenimiento. Comprobar que no choca con los hooks propios
   (`cuota-guardia.cjs`, `modelo-director.cjs`).
2. **Línea base (3 días sin él)**: anotar por sesión el % de `five_hour`
   usado al cerrar, cuántas compactaciones hubo y cuántas tareas se cerraron.
3. **Semana con él**, en un solo proyecto (no en todo nc-workspace): las
   mismas medidas + `ctx stats` al cierre de cada sesión.
4. **Qué medir**: % de plan por tarea cerrada (antes vs. después),
   compactaciones por sesión, si tras compactar retoma sin releer, errores o
   respuestas peores por resultados resumidos de más, y tiempo extra por
   llamada.
5. **Decisión al día 7**: se queda solo si baja el gasto por tarea de forma
   clara sin perder calidad; si no, se desinstala y se anota por qué en
   `notas/`. Mientras dura la prueba, `ctx doctor` si algo se comporta raro.

## Lo que NO se recorta

- **Validación en fronteras** (inputs de usuario, datos externos, parseo) y
  **seguridad** — el modo ahorro recorta contexto leído, nunca robustez del
  código entregado.
- **La tabla DoD honesta**: si algo no se verificó, se anota como ❌ con el
  motivo — nunca se oculta ni se marca ✅ por optimismo. Ejemplo de fila:

  | Criterio | Estado |
  |----------|--------|
  | Verificación visual en navegador | ⏳ pendiente: la hace el subagente `verificador-visual` / la sesión de mañana (5:00) — no se da por entregado hasta que pase |

  Esta es la misma lección de nicolas-mode ("Documentación obligatoria"): los
  ❌ se muestran, nunca se ocultan. La tabla DoD **se entrega siempre**, aunque
  toda la verificación se haya saltado por modo ahorro.
- **Memoria del proyecto**: si hubo una decisión o corrección real, se
  actualiza igual — es barato (unas líneas) y evita repetir el error la
  próxima sesión, con o sin plan.

## Puente a Codex y agy (guardia de cuota, 2026-09-09)

El hook `~/.claude/hooks/cuota-guardia.cjs` (UserPromptSubmit, registrado en settings.json)
lee el tee de la statusline en cada mensaje de Nicolas y, según lo que QUEDA del plan:

| Queda | Qué inyecta | Qué hace Claude |
|---|---|---|
| ≤ 20 % (5 h o semana) | aviso | Ofrecer modo ahorro y delegar lo mecánico a Codex (`/codex:rescue` en worktree) o lecturas a agy. Nicolas decide. |
| ≤ 20 % de Fable (semana) | director alterno | Dirigir desde una sesión `/model opus` (Opus 5.6) y no usar Fable como subagente hasta que se reinicie su cuota; lo que exige criterio sigue en Claude, no pasa a Codex. Mantener un PENDIENTES.md con lo abierto. |
| ≤ 6 % | puente | NO arrancar trabajo nuevo. Resumir estado en 3 líneas, dejar memoria y commit preparados, y proponer: `/codex:transfer` (seguir esta misma sesión en Codex CLI) o `/codex:rescue --background` con contrato para la tarea concreta, o agy para lecturas. Si Nicolas acepta, ejecutar el traspaso y detenerse. |

Umbrales editables al inicio del hook (`PUENTE`, `AVISO`). El hook nunca bloquea el prompt: solo añade contexto. Sin datos de cuota, calla.

## Cierre anticipado

Cerrar ANTES de agotar el plan, en este orden:

1. Proponer en nc-memoria lo decidido o corregido en la sesión.
2. Ofrecer `/cosecha` si hubo correcciones, decisiones o errores resueltos
   (regla de cierre de sesión de nicolas-mode).
3. Dejar el commit preparado (resumen + archivos) y pedir autorización —
   nunca pushear sin que Nicolas lo confirme, ni siquiera con poco plan.

## Umbrales y avisos

| Umbral (plan 5h usado) | Qué se recorta | Qué se avisa |
|---|---|---|
| `used_percentage` > 70% | Capturas de Playwright solo si son imprescindibles (no para chequeos rutinarios); lecturas completas se cambian por `grep`/`sed -n`. | "Plan 5h al [X]% usado, ya en modo ahorro: recortando capturas y lecturas completas." |
| `used_percentage` > 80% | Se prioriza dejar UNA cosa terminada y verificada sobre avanzar varias a medias. La verificación visual se delega (subagente `verificador-visual` o Codex) o queda ⏳ con dueño y fecha; la tarea no se da por terminada sin ella. | "Plan 5h al [X]% usado: voy a cerrar [tarea] y dejar memoria + commit listos antes de seguir." |
| `used_percentage` > 90% | Solo cierre: memoria, `/cosecha` si aplica, commit preparado. No se arrancan tareas nuevas. | "Plan 5h al [X]% usado: cerrando sesión — memoria actualizada, commit preparado, pendiente tu autorización." |

© 2026 Nicolas Cardona Carrillo. Licencia CC BY 4.0:
puede usarse y adaptarse conservando este crédito.
Origen: https://github.com/NicoCardona1106/claude-skills
