#!/usr/bin/env node
// Mantiene las skills de Codex y agy IGUALES a las de Claude (la fuente principal es ~/.claude/skills):
// cada skill de Claude (salvo SOLO_CLAUDE) queda como junction en cada carpeta de otro CLI, y lo que ya no
// está en Claude (archivado o borrado) sale de ahí. Nada se borra: las copias reales se mueven a
// <carpeta>-archivo/<nombre>-<fecha>; solo se quitan junctions (no tienen contenido propio).
// Sin bandera o con --check muestra el plan. --aplicar lo ejecuta.
// --quitar planea retirar solo los enlaces a Claude y sus plugins. Añade --aplicar para ejecutarlo.
// También lo llama sync.cjs.
const fs = require('fs')
const path = require('path')

const HOME = process.env.USERPROFILE || process.env.HOME
const CLAUDE = path.join(HOME, '.claude', 'skills')
const DESTINOS = [
  path.join(HOME, '.codex', 'skills'),                 // Codex
  path.join(HOME, '.agents', 'skills'),                // estándar compartido (Codex/agy leen de aquí)
  path.join(HOME, '.gemini', 'antigravity', 'skills'), // agy (Antigravity)
  path.join(HOME, '.gemini', 'skills'),                // Gemini CLI
]
// Manejan el entorno de Claude Code (statusline, cuota, releases, SEMANA.md): no aplican a otros CLI.
const SOLO_CLAUDE = new Set(['modo-ahorro', 'statusline', 'release-ncoterminal', 'viaje', 'nueva-tarea', 'synced'])
// Plugins de Claude cuyas skills también van a los otros CLI (en Claude ya cargan por el plugin; sin copia
// suelta en ~/.claude/skills para no duplicarlas). La ruta sale de installed_plugins.json: sigue al plugin al actualizarse.
const PLUGINS_A_CLIS = ['ponytail@ponytail']

function skillsDePlugins() {
  const fuentes = new Map()
  let instalados = {}
  try { instalados = JSON.parse(fs.readFileSync(path.join(HOME, '.claude', 'plugins', 'installed_plugins.json'), 'utf8')).plugins || {} } catch {}
  for (const id of PLUGINS_A_CLIS) {
    const base = instalados[id]?.[0]?.installPath
    const dir = base && path.join(base, 'skills')
    if (!dir || !fs.existsSync(dir)) { console.log(`aviso: plugin ${id} sin skills instaladas`); continue }
    for (const s of fs.readdirSync(dir)) if (fs.existsSync(path.join(dir, s, 'SKILL.md'))) fuentes.set(s, path.join(dir, s))
  }
  return fuentes
}

const real = (p) => { try { return fs.realpathSync.native(p) } catch { return null } }

// En Windows, unlink da EPERM con junctions de carpeta. En Linux, los symlinks requieren unlink.
function quitarEnlace(p) { return process.platform === 'win32' ? fs.rmdirSync(p) : fs.unlinkSync(p) }

// Para sync.cjs, enlazar() sin --check aplica los cambios. Solo la CLI muestra el plan por defecto.
function enlazar(soloCheck = process.argv.includes('--check'), quitar = false) {
  if (!quitar && !fs.existsSync(CLAUDE)) throw new Error(`No existe la carpeta de skills: ${CLAUDE}`)
  const fecha = new Date().toISOString().slice(0, 10)
  const fuente = skillsDePlugins() // nombre -> carpeta real; las de ~/.claude/skills mandan si se repite el nombre
  // shortcut: --quitar solo reconoce la ruta actual de cada plugin. Registrar rutas anteriores si se acumulan enlaces viejos.
  const propias = new Set(fuente.values())
  for (const s of quitar ? [] : fs.readdirSync(CLAUDE)) if (!SOLO_CLAUDE.has(s) && !s.startsWith('.') && fs.existsSync(path.join(CLAUDE, s, 'SKILL.md'))) fuente.set(s, path.join(CLAUDE, s))
  const deseadas = new Set(fuente.keys())
  let cambios = 0
  const hacer = (msg, fn) => { cambios++; console.log((soloCheck ? '[check] ' : '') + msg); if (!soloCheck) fn() }
  const archivar = (dir, nombre) => {
    const arch = dir + '-archivo'
    let dest = path.join(arch, `${nombre}-${fecha}`)
    for (let n = 2; fs.existsSync(dest); n++) dest = path.join(arch, `${nombre}-${fecha}-${n}`)
    hacer(`archiva copia real ${path.join(dir, nombre)} -> ${dest}`, () => {
      fs.mkdirSync(arch, { recursive: true }); fs.renameSync(path.join(dir, nombre), dest)
    })
  }

  // carpetas de donde salen las skills: un destino que sea una de ellas (por unión) archivaría la propia fuente
  const origenes = new Set([CLAUDE, ...[...fuente.values()].map((p) => path.dirname(p))].map(real))
  let carpetas = 0

  for (const dir of DESTINOS) {
    if (!fs.existsSync(dir)) continue
    if (origenes.has(real(dir))) { console.log(`aviso: ${dir} es la misma carpeta que la fuente; no se toca`); continue }
    carpetas++
    const libres = new Set()
    for (const nombre of fs.readdirSync(dir)) {
      if (nombre.startsWith('.')) continue // .system de Codex y similares
      const p = path.join(dir, nombre)
      const st = fs.lstatSync(p)
      if (st.isSymbolicLink()) {
        const destino = fs.readlinkSync(p)
        const objetivo = path.resolve(dir, destino)
        if (quitar) {
          if (path.dirname(objetivo) === CLAUDE || propias.has(objetivo)) {
            hacer(`quita junction ${p} (-> ${destino})`, () => quitarEnlace(p))
          }
          continue
        }
        const bueno = deseadas.has(nombre) && objetivo === fuente.get(nombre) && fs.existsSync(p)
        if (bueno) continue
        libres.add(nombre)
        hacer(`quita junction ${p} (-> ${destino})`, () => quitarEnlace(p))
      } else if (!quitar && st.isDirectory()) {
        if (real(p) === real(fuente.get(nombre) ?? path.join(CLAUDE, nombre))) continue // la de Claude apunta aquí
        libres.add(nombre)
        archivar(dir, nombre) // copia real: se desactualiza sola; se guarda y se reemplaza por junction si aplica
      }
    }
    if (quitar) continue
    for (const nombre of deseadas) {
      const p = path.join(dir, nombre)
      if (libres.has(nombre) || !fs.existsSync(p)) hacer(`enlaza ${p} -> ${fuente.get(nombre)}`, () =>
        fs.symlinkSync(fuente.get(nombre), p, 'junction'))
    }
  }
  console.log(`CLIs: ${deseadas.size} skills compartidas en ${carpetas} carpetas, ${cambios} cambio(s)${soloCheck ? ' (solo check)' : ''}`)
}

module.exports = { enlazar }

if (require.main === module) {
  const argv = process.argv.slice(2)
  const aplicar = argv.includes('--aplicar'), quitar = argv.includes('--quitar')
  try {
    if (argv.some((a) => !['--aplicar', '--check', '--quitar'].includes(a)) || (aplicar && argv.includes('--check'))) {
      throw new Error('uso: node enlazar-clis.cjs [--check | --aplicar] [--quitar]')
    }
    enlazar(!aplicar, quitar)
  } catch (e) {
    console.error('ERROR:', e.message)
    process.exitCode = 2
  }
}
