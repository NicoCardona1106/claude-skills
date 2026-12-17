#!/usr/bin/env bash
# cola-pc.sh <carpeta-noche C:/…> <AAAA-MM-DD> "<frente1> <frente2> …" — sesiones de noche en el PC Windows (sin tmux).
# Abre una pestaña de Windows Terminal (ventana «noche») por frente con PROMPT-n-<frente>.txt de la carpeta; cuando una
# ronda deja ENCARGO-TERMINADO-<ventana>-<fecha> en temporales\, abre el relevo (n-<frente>r2…) que sigue desde el
# «Siguiente» de su informe. Sin relevos desde CORTE; termina en HASTA. La carpeta lleva REGLAS-PC.txt y deny-env.json.
# Arrancarla en su propia pestaña para que sobreviva a la sesión que la lanza:
#   MSYS_NO_PATHCONV=1 wt.exe -w noche new-tab --title cola-pc 'C:\Program Files\Git\bin\bash.exe' -l <ruta>/cola-pc.sh <carpeta> <fecha> "<frentes>"
# ponytail: no detecta ventanas que mueren sin marca ni empuja las quietas (no hay tmux); se ve en el informe de la mañana.
export MSYS_NO_PATHCONV=1
D=$1; F=$2; FRENTES=$3
[ -n "$D" ] && [ -n "$F" ] && [ -n "$FRENTES" ] || { echo 'uso: cola-pc.sh <carpeta-noche C:/…> <AAAA-MM-DD> "<frentes>"'; exit 2; }
T=C:/Users/NICO-C/Desktop/nc-workspace/temporales
AQUI=$(cd "$(dirname "$0")" && pwd -W)
RONDAS=${RONDAS:-4}; CORTE=$((10#${CORTE:-0830})); HASTA=$((10#${HASTA:-1000}))
BASH_EXE='C:\Program Files\Git\bin\bash.exe'
log(){ echo "$(date +%H:%M) $*" >> "$D/cola-pc.log"; }
abrir(){ wt.exe -w noche new-tab --title "$1" "$BASH_EXE" -l "$AQUI/lanzar.sh" "$D" "$1" "$2"; log "pedí abrir $1"; sleep 60; }
nombre(){ [ "$2" -eq 1 ] && echo "n-$1" || echo "n-$1r$2"; }
ronda(){ local k=1; while [ -e "$T/ENCARGO-TERMINADO-$(nombre "$1" $k)-$F" ]; do k=$((k+1)); done; echo $k; }

log "cola-pc arrancó: $FRENTES"
for fr in $FRENTES; do grep -q " abrí n-$fr\$" "$D/cola-pc.log" || abrir "n-$fr" "$D/PROMPT-n-$fr.txt"; done
while :; do
  ahora=$((10#$(date +%H%M)))
  [ $ahora -ge $HASTA ] && [ $ahora -lt $((HASTA + 200)) ] && { log "hora de fin: termino"; exit 0; }
  for fr in $FRENTES; do
    k=$(ronda "$fr"); w=$(nombre "$fr" $k)
    [ $k -eq 1 ] && continue                                   # la ronda 1 sigue viva
    grep -q " pedí abrir $w\$" "$D/cola-pc.log" && continue     # el relevo ya está abierto
    [ $k -gt $RONDAS ] && continue
    [ $ahora -ge $CORTE ] && [ $ahora -lt $HASTA ] && continue
    ant=$(nombre "$fr" $((k-1)))
    { echo "RELEVO $k del frente $fr en el PC (Windows). Lee tu encargo original $D/PROMPT-n-$fr.txt (objetivo y reglas valen igual) y el informe de la ventana anterior $T/INFORME-$ant-$F.md: sigue con su sección «Siguiente», lo construible de mayor valor primero. Tu ventana se llama $w: tu informe es $T/INFORME-$w-$F.md y tu marca $T/ENCARGO-TERMINADO-$w-$F."
      cat "$D/REGLAS-PC.txt"; } > "$D/PROMPT-$w.txt"
    abrir "$w" "$D/PROMPT-$w.txt"
  done
  sleep 300
done
