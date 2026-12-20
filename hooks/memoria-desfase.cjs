#!/usr/bin/env node
// SessionStart: avisa qué memorias de proyecto tienen commits posteriores a la fecha de su «Estado actual».
// Solo lectura, sin IA. Si todo está al día no imprime nada. Regla: memoria estado-actual-reemplazar-no-apilar.
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')

// Vive en <nc-workspace>/herramientas/claude-skills/hooks en los 3 equipos; la memoria es nc-memoria/hechos/legado.
const WS = path.resolve(__dirname, '..', '..', '..')
const MEM = path.join(WS, 'nc-memoria', 'hechos', 'legado')
// memoria → repos que la alimentan. ponytail: mapa a mano; agregar aquí cada proyecto nuevo con repo.
const MAPA = {
  'hub-crm-privado.md': ['propios/hub-crm'],
  'nivalpulse-app.md': ['propios/npersonal'],
  'panel-agentico.md': ['propios/N Coterminal'],
  'agentkit-core-propio.md': ['ideas/whatsapp-agentkit'],
  'co-axis-parking-maxxcontrol.md': ['sociedad/co-axis/coaxis-parking/panel-agentes', 'sociedad/co-axis/coaxis-parking/parking-agent-builder'],
  'reflexcam-sociedad.md': ['sociedad/reflexcam/codigo'],
  'octpei-sitio-wix.md': ['sociedad/oct/codigo'],
  'claude-skills-sync.md': ['herramientas/claude-skills'],
}

const avisos = []
for (const [archivo, repos] of Object.entries(MAPA)) {
  let texto
  try { texto = fs.readFileSync(path.join(MEM, archivo), 'utf8') } catch { continue }
  const m = texto.match(/## Estado actual \((\d{4}-\d{2}-\d{2})/)
  if (!m) { avisos.push(`${archivo}: sin «## Estado actual (AAAA-MM-DD)»`); continue }
  for (const repo of repos) {
    const dir = path.join(WS, repo)
    if (!fs.existsSync(path.join(dir, '.git'))) continue
    try {
      const log = execFileSync('git', ['-C', dir, 'log', '--all', `--since=${m[1]} 23:59:59`, '--format=%h %s'],
        { encoding: 'utf8', timeout: 3000 }).trim()
      if (log) {
        const n = log.split('\n').length
        avisos.push(`${archivo} (estado del ${m[1]}): ${repo} tiene ${n} commit(s) después — el último: ${log.split('\n')[0].slice(0, 90)}`)
      }
    } catch { /* repo inaccesible: no bloquear el arranque */ }
  }
}

// Nicolas 2026-10-30: «que siempre mire si está al día». Repos con cambios sin commit o commits sin subir
// (sin fetch: compara con la última referencia conocida de origin, para no frenar el arranque).
const EXTRA = ['propios/documentos-nicolas', 'propios/nconvertir', 'sociedad/reflexcam/documentos', 'nc-memoria',
  'herramientas/nc-contexto', 'sociedad/co-axis/coaxis-parking/landing']
const sinSubir = []
const sinFetch = []
const hora = 60 * 60 * 1000
const ahora = Date.now()
for (const repo of new Set([...Object.values(MAPA).flat(), ...EXTRA])) {
  const dir = path.join(WS, repo)
  const metadata = path.join(dir, '.git')
  if (!fs.existsSync(metadata)) continue
  try {
    const fetchHead = fs.statSync(metadata).isDirectory() ? path.join(metadata, 'FETCH_HEAD')
      : execFileSync('git', ['-C', dir, 'rev-parse', '--path-format=absolute', '--git-path', 'FETCH_HEAD'],
        { encoding: 'utf8', timeout: 3000 }).trim()
    const fecha = fs.statSync(fetchHead, { throwIfNoEntry: false })
    const horas = fecha ? (ahora - fecha.mtimeMs) / hora : Infinity
    if (horas > 24) {
      const antiguedad = fecha ? `hace ${Math.floor(horas)} h` : 'registrado (falta FETCH_HEAD)'
      sinFetch.push(`${repo}: referencias de origin sin fetch ${antiguedad}: hacer git fetch antes de afirmar su estado`)
    }
  } catch { /* metadatos inaccesibles: no bloquear el arranque */ }
  try {
    const st = execFileSync('git', ['--no-optional-locks', '-C', dir, 'status', '--porcelain', '-b'],
      { encoding: 'utf8', timeout: 3000 }).split('\n')
    const adelante = (st[0].match(/ahead (\d+)/) || [])[1]
    const cambios = st.slice(1).filter(Boolean).length
    if (adelante || cambios) sinSubir.push(`${repo}: ${cambios} archivo(s) sin commit${adelante ? `, ${adelante} commit(s) sin push` : ''}`)
  } catch { /* no bloquear el arranque */ }
}
if (sinFetch.length) console.log('REFERENCIAS DE ORIGIN DESACTUALIZADAS\n- ' + sinFetch.join('\n- '))

try {
  // dentro del try: si el hook corre desde una copia sin sync.cjs al lado, avisa y no tumba el arranque
  const { archivos } = require('../sync.cjs').clasificarInstalados()
  const viejos = archivos.filter(({ clase }) => clase === 'viejo').length
  if (viejos) {
    console.log(`SKILLS DESACTUALIZADAS: ${viejos} archivos de ~/.claude son versiones viejas del repo claude-skills; correr \`node sync.cjs --actualizar-instalado\``)
  }
} catch (error) {
  console.log(`No se pudo revisar la versión de las skills instaladas: ${error.message}`)
}

if (sinSubir.length) {
  console.log('REPOS SIN SUBIR (proponer commit y push a Nicolas antes de seguir; worktrees de temporales/ no cuentan):\n- ' + sinSubir.join('\n- '))
}

if (avisos.length) {
  console.log('MEMORIA DESACTUALIZADA (revisar contra git y PROPONER el «Estado actual» nuevo con nc-memoria.cjs proponer, nunca editarlo directo, antes de proponer trabajo):\n- ' + avisos.join('\n- '))
}
