#!/usr/bin/env node
// Registra los hooks del repo en ~/.claude/settings.json de ESTE equipo (PC, portátil o nube), apuntando
// al archivo del repo: un `git pull` los actualiza sin copiar nada. Idempotente; respalda settings.json antes de escribir.
// Sin bandera o con --check muestra el plan. --aplicar lo ejecuta.
// --quitar planea retirar solo los registros del repo. Añade --aplicar para ejecutarlo.
'use strict'
const fs = require('fs')
const path = require('path')

// evento, matcher y archivo de cada hook del repo
const HOOKS = [
  { evento: 'SessionStart', matcher: 'startup', archivo: 'bienvenida.cjs', timeout: 5, statusMessage: 'Saludo y pendientes' },
  { evento: 'PreToolUse', matcher: 'Agent', archivo: 'reparto-codex.cjs', timeout: 5, statusMessage: 'Reparto: ¿va a Codex?' },
  { evento: 'SessionStart', archivo: 'memoria-desfase.cjs', timeout: 5, statusMessage: 'Revisando memoria vs. git' },
  { evento: 'PostToolUse', matcher: 'Bash|PowerShell', archivo: 'recordar-memoria.cjs', timeout: 5 },
]

function respaldar(archivo, original) {
  const base = archivo + '.antes-instalar-hooks'
  let destino = base
  if (fs.existsSync(base)) {
    for (const nombre of fs.readdirSync(path.dirname(base))) {
      const copia = path.join(path.dirname(base), nombre)
      if ((copia === base || copia.startsWith(base + '.')) && fs.readFileSync(copia).equals(original)) return copia
    }
    destino += '.' + new Date().toISOString().replace(/[:.]/g, '-')
  }
  fs.copyFileSync(archivo, destino, fs.constants.COPYFILE_EXCL)
  return destino
}

function guardar(archivo, original, texto) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true })
  const copia = original && respaldar(archivo, original)
  const tmp = archivo + '.' + process.pid + '.tmp'
  try {
    fs.writeFileSync(tmp, texto, { flag: 'wx', mode: original ? fs.statSync(archivo).mode : 0o600 })
    fs.renameSync(tmp, archivo)
    if (!fs.readFileSync(archivo).equals(Buffer.from(texto))) throw new Error('falló la verificación')
  } catch (e) {
    fs.rmSync(tmp, { force: true }) // es una copia completa de los ajustes
    throw new Error(`${archivo}: ${e.message} (${copia ? 'respaldo en ' + copia : 'sin archivo previo'})`)
  }
}

// Solo el ejecutable o el script de Node, no los argumentos de otro programa.
function rutaDelHook(command) {
  // NC_X=1 node …: las variables van delante del ejecutable
  const orden = command?.replace(/^\s*(?:[A-Za-z_]\w*=(?:"[^"]*"|'[^']*'|[^\s"']*)\s+)+/, '')
  const partes = orden?.match(/"[^"]*"|'[^']*'|[^\s]+/g) ?? []
  const limpia = (p) => p.replace(/["']/g, '').replace(/\\/g, '/')
  const ejecutable = limpia(partes.shift() ?? '')
  if (!/^node(?:\.exe)?$/i.test(path.posix.basename(ejecutable))) return ejecutable
  const i = partes.findIndex((p) => !p.startsWith('-'))
  if (i < 0) return ''
  if (/^["']/.test(partes[i])) return limpia(partes[i])
  const resto = partes.slice(i).join(' ') // sin comillas y con espacios: hasta el primer .js
  return limpia(resto.match(/^.*?\.[cm]?js(?=\s|$)/i)?.[0] ?? partes[i])
}

// Propio solo por la ruta (la de este clon, claude-skills/hooks/ o .claude/hooks/): el nombre de archivo no basta.
function esDelRepo(command, archivo) {
  const ruta = '/' + rutaDelHook(command).toLowerCase()
  return ruta === '/' + path.join(__dirname, 'hooks', archivo).replace(/\\/g, '/').toLowerCase() ||
    ['claude-skills', '.claude'].some((carpeta) => ruta.endsWith(`/${carpeta}/hooks/${archivo}`))
}

function instalarHooks({ casa = process.env.USERPROFILE || process.env.HOME, aplicar = false, quitar = false } = {}) {
  const archivo = path.join(casa, '.claude', 'settings.json')
  const original = fs.existsSync(archivo) ? fs.readFileSync(archivo) : null
  const texto = original?.toString('utf8') ?? '{}'
  const bom = texto.startsWith('\uFEFF') ? '\uFEFF' : ''
  const ajustes = JSON.parse(texto.slice(bom.length))
  ajustes.hooks ??= {}
  let cambios = 0
  for (const h of HOOKS) {
    const comando = `node "${path.join(__dirname, 'hooks', h.archivo).replace(/\\/g, '/')}"`
    const eventos = quitar ? Object.keys(ajustes.hooks) : [h.evento]
    for (const evento of eventos) {
      const grupos = ajustes.hooks[evento] ?? []
      ajustes.hooks[evento] = grupos.filter((g) => {
        if (!g.hooks?.length) return true
        const antes = g.hooks.length
        g.hooks = g.hooks.filter(({ command }) => {
          if (!command || (!quitar && command === comando)) return true
          return !esDelRepo(command, h.archivo)
        })
        if (g.hooks.length !== antes) { cambios++; console.log(`quita registro de ${h.archivo}`) }
        return g.hooks.length > 0
      })
      if (quitar && grupos.length && !ajustes.hooks[evento].length) delete ajustes.hooks[evento]
    }
    if (quitar) continue
    const grupos = ajustes.hooks[h.evento]
    if (!grupos.some((g) => g.hooks?.some((x) => x.command === comando))) {
      cambios++; console.log(`registra ${h.evento}/${h.matcher ?? '*'}: ${comando}`)
      grupos.push({ matcher: h.matcher, hooks: [{ type: 'command', command: comando, timeout: h.timeout, statusMessage: h.statusMessage }] })
    }
  }
  if (cambios && aplicar) guardar(archivo, original, bom + JSON.stringify(ajustes, null, 2) + '\n')
  console.log(`hooks: ${cambios} cambio(s)${!aplicar && cambios ? ' (solo check)' : ''}`)
}

module.exports = { instalarHooks }

if (require.main === module) {
  const argv = process.argv.slice(2)
  const aplicar = argv.includes('--aplicar'), quitar = argv.includes('--quitar')
  try {
    if (argv.some((a) => !['--aplicar', '--check', '--quitar'].includes(a)) || (aplicar && argv.includes('--check'))) {
      throw new Error('uso: node instalar-hooks.cjs [--check | --aplicar] [--quitar]')
    }
    instalarHooks({ aplicar, quitar })
  } catch (e) {
    console.error('ERROR:', e.message)
    process.exitCode = 2
  }
}
