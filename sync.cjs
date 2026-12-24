#!/usr/bin/env node
// Sincroniza las skills y agentes PROPIOS de ~/.claude al clon claude-skills y
// muestra el estado de git. No hace commit: Nicolas autoriza.
//   node sync.cjs          -> copia + git status
//   node sync.cjs --check  -> solo muestra diferencias, no copia
//   node sync.cjs --actualizar-instalado -> restaura solo versiones históricas
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')

const HOME = process.env.USERPROFILE || process.env.HOME
const SRC = path.join(HOME, '.claude')
const DST = __dirname
const CREDITO = 'Nicolas Cardona Carrillo. Licencia CC BY 4.0'

// agentes propios (los de agency-agents y otros terceros NO van al repo)
const AGENTES_PROPIOS = ['implementador', 'mantenedor', 'revisor', 'redactor-cliente',
  'verificador-visual', 'portador', 'disenador-landing', 'auditor-tells']

// latin1 conserva los bytes de adjuntos binarios durante la comparación.
const normalizar = (bytes) => bytes.toString('latin1').replace(/\r\n/g, '\n')

function clasificarInstalados(src = SRC, dst = DST) {
  const carpetaSkills = path.join(src, 'skills')
  // Las skills de terceros nuevas se incorporan a mano, con su crédito.
  const skills = (fs.existsSync(carpetaSkills) ? fs.readdirSync(carpetaSkills) : []).filter((s) => {
    if (s.toLowerCase() === '.git') return false
    const p = path.join(carpetaSkills, s, 'SKILL.md')
    if (!fs.existsSync(p)) return false
    return fs.readFileSync(p, 'utf8').includes(CREDITO) || fs.existsSync(path.join(dst, 'skills', s, 'SKILL.md'))
  })
  const agentes = AGENTES_PROPIOS.map((a) => a + '.md').filter((a) => fs.existsSync(path.join(src, 'agents', a)))
  const archivos = []
  const git = (...args) => execFileSync('git', args, {
    cwd: dst, env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0' },
    timeout: 3000, maxBuffer: 64 * 1024 * 1024,
  })

  function clasificar(ruta) {
    const instalado = path.join(src, ruta)
    const repo = path.join(dst, ruta)
    const contenido = normalizar(fs.readFileSync(instalado))
    let clase = 'igual'
    if (!fs.existsSync(repo) || contenido !== normalizar(fs.readFileSync(repo))) {
      // Lee solo los blobs únicos de esta ruta, incluidos los cambios de merges.
      const historial = git('--literal-pathspecs', 'log', '--full-history', '-m', '--raw',
        '--no-abbrev', '--no-renames', '--format=', '--', ruta.split(path.sep).join('/')).toString()
      const blobs = new Set()
      for (const [, modoAntes, modoDespues, antes, despues] of historial.matchAll(/^:(\d+) (\d+) ([a-f0-9]+) ([a-f0-9]+) /gm)) {
        if (modoAntes.startsWith('100')) blobs.add(antes)
        if (modoDespues.startsWith('100')) blobs.add(despues)
      }
      clase = 'propio'
      for (const blob of blobs) {
        if (contenido !== normalizar(git('cat-file', 'blob', blob))) continue
        clase = 'viejo'
        break
      }
    }
    archivos.push({ ruta, instalado, repo, clase })
  }

  function recorrer(ruta) {
    for (const f of fs.readdirSync(path.join(src, ruta))) {
      if (f.toLowerCase() === '.git' || f === '__pycache__' || f.endsWith('.pyc')) continue
      const hijo = path.join(ruta, f)
      if (fs.statSync(path.join(src, hijo)).isDirectory()) recorrer(hijo)
      else clasificar(hijo)
    }
  }

  for (const s of skills) recorrer(path.join('skills', s))
  for (const a of agentes) clasificar(path.join('agents', a))
  if (fs.existsSync(path.join(src, 'CLAUDE.md'))) clasificar('CLAUDE.md')
  return { skills, agentes, archivos }
}

function sincronizar() {
  const soloCheck = process.argv.includes('--check')
  const actualizar = process.argv.includes('--actualizar-instalado')
  const { skills, agentes, archivos } = clasificarInstalados()
  let cambios = 0
  let viejos = 0
  for (const { ruta, instalado, repo, clase } of archivos) {
    if (clase === 'viejo') viejos++
    if (soloCheck) {
      if (clase !== 'igual') { console.log(`${clase} ${ruta}`); cambios++ }
    } else if (actualizar && clase === 'viejo') {
      if (!fs.existsSync(repo)) {
        console.error(`No se puede actualizar ${ruta}: el archivo ya no existe en el repo.`)
        process.exitCode = 1
        continue
      }
      fs.copyFileSync(repo, instalado)
      console.log(`actualizado ${ruta}`)
      cambios++
    } else if (!actualizar && clase === 'propio') {
      fs.mkdirSync(path.dirname(repo), { recursive: true })
      fs.copyFileSync(instalado, repo)
      console.log(`copiado ${ruta}`)
      cambios++
    }
  }

  const resultado = soloCheck ? 'distintos' : actualizar ? 'actualizados' : 'copiados'
  console.log(`${skills.length} skills (propias + terceros ya en el repo), ${agentes.length} agentes, ${cambios} archivo(s) ${resultado}`)
  if (!soloCheck && !actualizar && viejos) {
    console.error(`Se omitieron ${viejos} archivo(s) instalados con versiones viejas. Ejecuta node sync.cjs --actualizar-instalado para actualizarlos.`)
    process.exitCode = 1
  }
  // Codex y agy: mismas skills que Claude por junction (ver enlazar-clis.cjs).
  if ((!actualizar || soloCheck) && fs.existsSync(path.join(SRC, 'skills'))) {
    require('./enlazar-clis.cjs').enlazar(soloCheck)
  }
  console.log(execFileSync('git', ['--no-optional-locks', 'status', '--short'], { cwd: DST, encoding: 'utf8' }) || '(git limpio)')
}

module.exports = { clasificarInstalados }
if (require.main === module) sincronizar()
