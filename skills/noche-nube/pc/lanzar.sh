#!/usr/bin/env bash
# lanzar.sh <carpeta-noche> <ventana> <archivo-prompt> — abre UNA sesión de Claude en una pestaña de Windows Terminal.
# Modo auto y las reglas .env en deny (deny-env.json de la carpeta): de noche nadie contesta un aviso de permiso.
# Rutas con forma C:/… (no /c/…): claude.exe es de Windows y con MSYS_NO_PATHCONV no se traducen (16-dic: «Settings
# file not found: C:\c\Users…» cerraba cada sesión al instante).
export PATH="$HOME/.local/bin:/c/nvm4w/nodejs:$PATH"   # la pestaña nueva no trae ~/.local/bin (claude) en el PATH
D=$1
cd "$HOME/Desktop/nc-workspace" || exit 1
echo "$(date +%H:%M) abrí $2" >> "$D/cola-pc.log"
"$HOME/.local/bin/claude" --permission-mode auto --settings "$D/deny-env.json" -n "$2" "$(cat "$3")" 2>> "$D/err-$2.log"
echo "$(date +%H:%M) cerró $2 (salida $?)" >> "$D/cola-pc.log"
exec bash
