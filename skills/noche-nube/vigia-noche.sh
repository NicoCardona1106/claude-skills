#!/usr/bin/env bash
# Vigía nocturno: empuja las ventanas n-* de tmux `dia` que se quedan quietas sin haber terminado su encargo.
# Fin = marca ~/nc-workspace/temporales/ENCARGO-TERMINADO-<FRENTE>-<fecha> (no se adivina por la pantalla).
# Quieta = la pantalla no cambió en dos rondas seguidas y no muestra «esc to interrupt».
# ponytail: sondeo cada 20 min con hash de pantalla; si hace falta, pasar a un hook Stop de Claude.
set -u
FECHA=${1:?uso: vigia-noche.sh <fecha AAAA-MM-DD>}
T=$HOME/nc-workspace/temporales
LOG=$T/vigia-noche-$FECHA.log
declare -A antes quietas
while :; do
  vivas=0
  for w in $(tmux list-windows -t dia -F '#W' | grep '^n-' | grep -v '^n-vigia$'); do
    f=${w#n-}; F=${f^^}
    # 2-dic (Nicolas: que no se queden quietas para siempre): con la marca y la pantalla sin trabajo, se cierra la ventana
    if [ -e "$T/ENCARGO-TERMINADO-$F-$FECHA" ] || [ -e "$T/ENCARGO-TERMINADO-$w-$FECHA" ]; then
      tmux capture-pane -p -t "dia:$w" | grep -q "esc to interrupt" || { tmux kill-window -t "dia:$w"; echo "$(date '+%F %T') cerré $w (encargo terminado)" >> "$LOG"; }
      continue
    fi
    vivas=$((vivas+1))
    pant=$(tmux capture-pane -p -t "dia:$w" | grep -v '^\s*$' | tail -25)
    # 9-dic: en un aviso de permiso, el Enter del empujón elegiría «Yes» y aprobaría lo que una regla ask manda preguntar.
    if grep -qE 'Do you want to (proceed|make this edit|create)' <<< "$pant"; then
      echo "$(date '+%F %T') $w está en un aviso de permiso: no la empujo (lo resuelve el director)" >> "$LOG"
      continue
    fi
    h=$(printf '%s' "$pant" | md5sum | cut -d' ' -f1)
    if grep -q 'esc to interrupt' <<< "$pant" || [ "${antes[$w]:-}" != "$h" ]; then
      quietas[$w]=0
    else
      quietas[$w]=$(( ${quietas[$w]:-0} + 1 ))
    fi
    antes[$w]=$h
    if [ "${quietas[$w]}" -ge 2 ]; then
      msg="Vigía: estás quieto y tu encargo no tiene la marca ENCARGO-TERMINADO-$F-$FECHA. Nadie va a contestar hasta mañana: no esperes respuesta. Elige lo recomendado si es reversible o anótalo en «Para Nicolas», sigue con la siguiente tarea, y al acabar escribe el informe y crea la marca."
      tmux send-keys -t "dia:$w" -l "$msg"; sleep 2; tmux send-keys -t "dia:$w" Enter
      echo "$(date '+%F %T') empujé $w" >> "$LOG"
      quietas[$w]=0
    fi
  done
  [ "$vivas" = 0 ] && { echo "$(date '+%F %T') todas terminaron; salgo" >> "$LOG"; tmux kill-window -t dia:n-vigia 2>/dev/null; exit 0; }
  sleep 1200
done
