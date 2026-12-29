---
name: noche-nube
description: "Abre sesiones de Claude en nube (ssh + tmux, sesión `dia`) para que el trabajo siga mientras Nicolas apaga el PC o el portátil. Permiso PERMANENTE de Nicolas: no se pregunta ni se le deja a él. Usar SIEMPRE que diga 'voy a apagar el pc', 'me voy', 'avanza en nube', 'déjalo corriendo esta noche', 'sigue en la nube', '/noche-nube', o al cerrar una sesión con frentes que pueden avanzar solos."
---

# /noche-nube — el trabajo sigue en nube cuando se apaga el equipo

Nicolas ya dio permiso permanente para crear sesiones en nube. **Nunca** respondas «no tengo cómo llegar a la nube» ni le
pases la tarea a él: ListAgents sin Remote Control no ve nube, pero `ssh nube` sí llega. Solo si el ssh falla de verdad,
muestra el error y pide ayuda.

## 1 · Antes de que apague (lo urgente primero)
1. Todo lo que la nube necesite debe estar en GitHub: commit y push de las ramas de trabajo (nada a master sin su OK).
2. Resumen de sesión en `notas/sesiones/` con una sección **«Para la nube»**: por frente, qué se puede avanzar SIN el PC
   y qué NO (pruebas de Windows, celular por USB, cosas con Nicolas).
3. Para servidores que arrancaste en el PC: páralos por PID.

## 2 · Un encargo por frente
Prompt en el scratchpad (`PROMPT-<v>.txt`), uno por frente, sin cruzar archivos entre ventanas
(ver [[areas-paralelas-mismos-archivos]]). Cada uno lleva:
- Qué leer primero: el resumen de sesión y la memoria del proyecto.
- Repo, rama de partida y rama nueva. Trabajo en worktree dentro de `~/nc-workspace/temporales/<repo>-<bloque>`.
- Tareas numeradas y qué NO intentar (lo que necesita el PC o a Nicolas).
- Reglas fijas:
  - Director con `orquesta`: lo mecánico a Codex o a un implementador, revisor Opus, pruebas que fallen contra lo viejo.
  - **Codex sí, pero con freno** (16-dic): lo mecánico y de código va a Codex con contrato, en worktree y con revisión
    antes de fusionar. Claude dirige, decide y revisa. **Una sola tarea de Codex a la vez por sesión, nunca en paralelo,
    y contratos acotados** (un lote, no «toda la fase»). Antes de cada tarea mira su ventana de 5 h (`rate_limits` en la
    última sesión de `~/.codex/sessions`). Si pasa del 70 %, la siguiente la hace un implementador. Por qué: el plan es
    **Plus**. La noche del 16-dic, 6 sesiones con 6-8 tareas de Codex a la vez (`gpt-6.3-astra`, hasta 4-5 M de tokens
    por tarea) gastaron la ventana de 5 h del 6 % al 95 % en 30 minutos (01:16-01:46), dos veces en la misma noche.
    Si Codex responde sin cuota, no reintentar: la tarea pasa a un implementador.
  - **Modelo de Codex: `gpt-6.2-sol` por defecto**, para los lotes de código. Es el Sol más nuevo: no existe 6.3-sol, y
    la generación 6.3 solo trae Astra (lista del plan, 16-dic). **`gpt-6.3-astra` solo para lo complicado**, con
    `--model` explícito: revisión adversaria y diagnóstico difícil. Gasta unas 4 veces más por token. Antes de abrir la
    cola, comprueba que `~/.codex/config.toml` de nube empiece con `model = "gpt-6.2-sol"`. El 16-dic no tenía esa
    línea, Codex usó Astra por defecto en todo y eso, sumado al paralelo, vació la cuota.
  - **Memoria:** lo pesado (npm ci/test/build, Playwright, Supabase, pruebas de la pila) siempre por
    `~/nc-workspace/temporales/pesado.sh` con su carril, y como mucho UN subagente o Codex pesado a la vez por sesión.
    Nunca dejes servidores colgados (mátalos por PID).
  - Nada a master ni despliegues sin OK. Commits sin Co-Authored-By.
  - **Guarda de cuota:** si la semana baja de 8 % o la ventana de 5 h de 15 %, dejar `RETOMAR.md` y parar.
  - **Nunca quedarse quieto esperando** (pedido de Nicolas, 1-dic, tras encontrar 16 ventanas paradas): sin
    AskUserQuestion ni turnos que terminen en pregunta; lo que necesite a Nicolas va a «Para Nicolas» del informe
    (o se elige lo recomendado si es reversible) y se sigue con la siguiente tarea; permiso negado = anotar y seguir;
    el turno solo termina tras informe + marca `ENCARGO-TERMINADO`.
  - **Construir, no bocetar** (Nicolas, 1-dic): al despertar quiere avances construidos y probados, no solo
    documentos. Las decisiones van con la opción recomendada «aprobada por adelantado, revisable» y se construye
    encima en ramas con PR en borrador (sin fusionar, desplegar ni tocar servidores de producción).
- Ventanas nuevas con prefijo `n-<frente>` (no reutilizar nombres de ventanas viejas).
  - Al terminar, informe `~/nc-workspace/temporales/INFORME-<X>-<fecha>.md` y marca
    `~/nc-workspace/temporales/ENCARGO-TERMINADO-<X>-<fecha>`.

## 3 · Subir y abrir SIEMPRE por la cola (desde Git Bash del PC/portátil)
**Nunca abras ventanas con `tmux new-window` a mano, ni un frente por ventana a la vez.** El 1-dic y otra vez el 16-dic
(01:47), 5-6 sesiones sin tope agotaron los 11 GB de nube. El OOM mató tmux, el demonio de nc-memoria, NCT2 y los
runners, y la noche se perdió sin que nadie lo notara ([[nube-oom-sesiones-paralelas]]). `cola-noche.sh` (en esta
carpeta) hace esto:
- abre como mucho **3** sesiones `n-*` a la vez, y solo si hay ≥ 2500 MB disponibles;
- pone cada Claude en un scope con **tope de 2,5 GB**: si se pasa, muere solo esa sesión;
- deja los demás frentes en cola, en el orden dado, y abre relevo (`n-<frente>r2`…) o retome si una ventana murió sin
  marca;
- vuelve a crear tmux `dia` y el vigía si mueren;
- corre **fuera de tmux** (`systemd-run`).
```bash
S=/c/Windows/System32/OpenSSH/ssh.exe   # en el portátil: el ssh de Git Bash no habla con el agente de Windows
for f in PROMPT-n-*.txt; do $S nube "cat > ~/nc-workspace/temporales/$f" < "$f"; done   # un PROMPT-n-<frente>.txt por frente
for s in cola-noche.sh vigia-noche.sh; do $S nube "tr -d '\r' > ~/nc-workspace/temporales/$s && chmod +x ~/nc-workspace/temporales/$s" < ~/.claude/skills/noche-nube/$s; done
$S nube 'systemd-run --user --unit=cola-noche-<AAAA-MM-DD> -p MemoryMax=200M bash ~/nc-workspace/temporales/cola-noche.sh <AAAA-MM-DD> "<frente1> <frente2> …"'
```
- Antes, mira `systemctl --user is-active cola-noche-<fecha>`: si ya hay una cola esa noche, **no abras otra**.
  Para sumar un frente, sube su PROMPT y abre otra cola solo con él; el tope de 3 lo comparten.
- Mira también `tmux list-windows -t dia` y no dupliques agentes sobre un mismo worktree ([[sesion-caida-buscar-tmux]]).
- Ajustes por entorno: `MAX=3 MIN_MB=2500 TOPE=2500M RONDAS=6 CORTE=0830` (sin relevos nuevos) `HASTA=1000` (fin).
  Subir `MAX` solo si `free -m` lo aguanta, nunca por encima de 4.
- Registro en `temporales/cola-<fecha>.log` («abrí …», «solo N MB disponibles: espero»).

El **vigía** lo abre la cola. Cada 20 min empuja con un mensaje a toda ventana `n-*` sin su marca que lleve dos rondas
con la pantalla igual y sin «esc to interrupt», y cierra las que ya tienen marca. Registro en
`temporales/vigia-noche-<fecha>.log`.

## 3b · Sesiones en el PC (Windows) cuando Nicolas lo deja prendido
Primer uso: 16→17-dic. Va en el PC lo que necesita Windows (Milo, Señalar, la Isla, medir en el equipo real) o cuando
nube no tiene memoria libre. Es menos aislado que nube: las sesiones corren con el usuario de Nicolas (sus archivos, su
`gh`). Díselo antes de abrirlas y nunca más de 4.
1. Carpeta de la noche `temporales/noche-pc-<fecha>/` con: `PROMPT-n-<frente>.txt` por frente, `REGLAS-PC.txt` (las
   reglas fijas de la sección 2 adaptadas: rutas `C:/…` absolutas, worktrees en `temporales\`, núcleo/apps de prueba
   aparte y cierre por PID, sin tocar el NCT2/Milo que Nicolas usa) y `deny-env.json` con las reglas `.env` del
   `settings.json` del PC pasadas a deny:
   `node -e 'const d=require(process.env.USERPROFILE+"/.claude/settings.json");require("fs").writeFileSync("deny-env.json",JSON.stringify({permissions:{deny:(d.permissions.ask||[]).filter(r=>r.includes(".env"))}}))'`
2. Arrancar la cola en su pestaña (abre una pestaña por frente, de a una por minuto, y los relevos con marca):
   `MSYS_NO_PATHCONV=1 wt.exe -w noche new-tab --title cola-pc 'C:\Program Files\Git\bin\bash.exe' -l <skill>/pc/cola-pc.sh <carpeta C:/…> <fecha> "<frentes>"`
3. Verificar a los ~60 s: `cola-pc.log` dice «abrí n-…» sin «cerró» enseguida, `err-n-*.log` vacíos y aparece el
   worktree de cada frente. Si una sesión «cerró (salida 0)» al instante, mira su `err-*.log`.
4. Las pestañas que quedan solo con la línea de comandos son intentos que fallaron: se cierran con la X; nunca cierres
   una pestaña sin saber cuál es (mata la sesión viva).

## 4 · Verificar y avisar
- A los ~40 s (en segundo plano, nunca `sleep` encadenado), `ssh nube "tmux capture-pane -p -t dia:<v> | tail -8"`.
  La ventana debe mostrar «esc to interrupt» o un worktree nuevo en la statusline. Comprueba además el scope con
  `systemctl --user list-units --type=scope | grep run-`, y que `free -m` deje ≥ 2 GB disponibles.
- Si al revisar nube no hay servidor de tmux, o los servicios reiniciaron, busca primero el OOM:
  `journalctl --since <hora> -p warning | grep -i oom`. Después mira que `nct2`, `nc-memoria-demonio` y los runners
  estén `active`.
- Para mandarle un mensaje a una ventana viva: `tmux send-keys -t dia:<v> -l "texto"`, `sleep 2` y después
  `tmux send-keys -t dia:<v> Enter`. Con un solo send-keys, el Enter se pierde.
- En el bloque final, dile a Nicolas:
  - qué ventanas quedaron y qué hace cada una;
  - cómo mirarlas: `ssh nube`, luego `tmux attach -t dia`, luego Ctrl+b y el número de ventana;
  - dónde quedan los informes;
  - qué hacer al volver: leer los `INFORME-*`, correr las suites de Windows y fusionar con su OK.

---
© 2026 Nicolas Cardona Carrillo. Licencia CC BY 4.0:
puede usarse y adaptarse conservando este crédito.
Origen: https://github.com/NicoCardona1106/claude-skills
