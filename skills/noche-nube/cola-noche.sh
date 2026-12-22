#!/bin/bash
# cola-noche.sh <AAAA-MM-DD> "<frente1> <frente2> ..."  — ÚNICA forma de abrir ventanas de noche en nube.
# Por qué existe: el 1-dic y otra vez el 16-dic (01:47) abrir 5-6 sesiones a la vez sin tope agotó los 11 GB de nube:
# el OOM mató tmux, el demonio de nc-memoria, NCT2 y los runners, y la noche se perdió sin que nadie lo notara.
# Qué hace: máx MAX sesiones n-* a la vez, cada Claude en un scope con MemoryMax, y abre otra solo con MemAvailable >=
# MIN_MB; el resto espera en cola, en el orden dado. Ronda 1 de un frente = su PROMPT-n-<frente>.txt (ya subido);
# después relevo (si la anterior dejó marca) o retome (si murió sin marca). Recrea tmux «dia» y el vigía si mueren.
# Correr FUERA de tmux para que sobreviva:  systemd-run --user --unit=cola-noche-<fecha> bash cola-noche.sh <fecha> "<frentes>"
# Ajustes por entorno: MAX=3 MIN_MB=2500 TOPE=2500M RONDAS=6 CORTE=0830 (sin relevos nuevos) HASTA=1000 (fin).
F=$1; FRENTES=$2
[ -n "$F" ] && [ -n "$FRENTES" ] || { echo "uso: cola-noche.sh <AAAA-MM-DD> \"<frentes>\""; exit 2; }
MAX=${MAX:-3}; MIN_MB=${MIN_MB:-2500}; TOPE=${TOPE:-2500M}; RONDAS=${RONDAS:-6}
CORTE=$((10#${CORTE:-0830})); HASTA=$((10#${HASTA:-1000}))
T=$HOME/nc-workspace/temporales; LOG=$T/cola-$F.log
cd "$HOME/nc-workspace" || exit 1
log(){ echo "$(date +%H:%M) $*" >> "$LOG"; }
vivas(){ tmux list-windows -t dia -F "#W" 2>/dev/null | grep "^n-" | grep -v "^n-vigia" | while read -r v; do [ -e "$T/ENCARGO-TERMINADO-$v-$F" ] || echo "$v"; done; }  # las que ya dejaron marca no ocupan puesto (16-dic: una ventana terminada y quieta bloqueó la cola)
viva(){ vivas | grep -qx "$1"; }
marca(){ [ -e "$T/ENCARGO-TERMINADO-$1-$F" ]; }
abierta(){ grep -q " abrí $1\$" "$LOG" 2>/dev/null; }
nombre(){ [ "$2" -eq 1 ] && echo "n-$1" || echo "n-$1r$2"; }
log "cola arrancó (MAX=$MAX, MIN_MB=$MIN_MB, TOPE=$TOPE): $FRENTES"
while :; do
  ahora=$((10#$(date +%H%M)))
  [ $ahora -ge $HASTA ] && [ $ahora -lt $((HASTA + 200)) ] && { log "hora de fin: termino"; exit 0; }
  # tmux en su propio scope: creado aquí dentro, systemd lo mata con todas las sesiones cuando esta cola termina (22-dic, 15:00).
  tmux has-session -t dia 2>/dev/null || { systemd-run --user --scope -q tmux new-session -d -s dia -n base -c "$HOME/nc-workspace"; log "tmux dia no existía: lo creé"; }
  tmux list-windows -t dia -F '#W' | grep -q '^n-vigia' || { tmux new-window -d -t dia -n n-vigia -c "$HOME/nc-workspace" "bash $T/vigia-noche.sh $F; exit"; log "abrí el vigía"; }
  # primero los que no han empezado; los relevos, con lo que sobre (22-dic: dos relevos dejaron 4 frentes esperando)
  nuevos=$(for fr in $FRENTES; do abierta "n-$fr" || echo "$fr"; done)
  for fr in $nuevos $FRENTES; do
    [ "$(vivas | wc -l)" -ge $MAX ] && break
    disp=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)
    [ "$disp" -lt $MIN_MB ] && { log "solo $disp MB disponibles: espero"; break; }
    [ -e "$T/FRENTE-AGOTADO-$fr-$F" ] && continue
    k=1; w=$(nombre $fr 1)
    while marca $w || { abierta $w && ! viva $w; }; do k=$((k+1)); w=$(nombre $fr $k); done
    viva $w && continue
    [ $k -gt $RONDAS ] && continue
    if [ $k -eq 1 ]; then
      [ -s "$T/PROMPT-$w.txt" ] || { log "falta PROMPT-$w.txt: salto $fr"; continue; }
    else
      [ $ahora -ge $CORTE ] && [ $ahora -lt $HASTA ] && continue
      ant=$(nombre $fr $((k-1)))
      if marca $ant; then
        QUE="RELEVO del frente $fr. Lee el informe de la ventana anterior ~/nc-workspace/temporales/INFORME-$ant-$F.md y sigue con su sección «Siguiente», lo construible de mayor valor primero."
      else
        QUE="RETOME del frente $fr: la ventana $ant murió sin marca (memoria, cuota o caída); sus subagentes y su Codex también murieron, no los esperes. Lee el RETOMAR-*.md y el INFORME-*-$F.md más recientes del frente en temporales/ si existen, y revisa su worktree (git status, git log, ramas y PRs): lo que quedó sin commit va a un commit WIP con push en su rama (sin carpetas de pruebas con llaves) y sigues desde ahí."
      fi
      cat > "$T/PROMPT-$w.txt" <<P
Eres la ventana $w en nube: $QUE
Tu encargo original es ~/nc-workspace/temporales/PROMPT-n-$fr.txt: su objetivo y sus reglas valen igual; léelo primero.
MEMORIA: corren hasta $MAX sesiones a la vez y la tuya tiene tope de $TOPE. Lo pesado (npm ci/test/build, Playwright, Supabase, pruebas de la pila) siempre por ~/nc-workspace/temporales/pesado.sh con su carril; como mucho UN subagente o Codex pesado a la vez; nunca dejes servidores colgados (mátalos por PID).
Si de verdad no queda nada construible sin Nicolas: revisa a fondo lo hecho (revisor Opus), arregla, escribe «FRENTE AGOTADO» en el informe y crea ~/nc-workspace/temporales/FRENTE-AGOTADO-$fr-$F.
Al terminar: informe ~/nc-workspace/temporales/INFORME-$w-$F.md (hecho, PRs, «Siguiente», «Para Nicolas») y marca ~/nc-workspace/temporales/ENCARGO-TERMINADO-$w-$F.
P
    fi
    tmux new-window -d -t dia -n "$w" -c "$HOME/nc-workspace" \
      "systemd-run --user --scope -q -p MemoryHigh=$(( ${TOPE%M} * 8 / 10 ))M -p MemoryMax=$TOPE -- bash -lic 'claude \"\$(cat temporales/PROMPT-$w.txt)\"'; exit" \
      && log "abrí $w"
    sleep 120   # que arranque antes de volver a medir la memoria
  done
  sleep 300
done
