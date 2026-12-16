#!/usr/bin/env node
// Baja las skills y agentes del repo a ~/.claude (el sentido contrario de sync.cjs). G1 de la propuesta nc-equipo.
//   node instalar.cjs                 -> plan: dice qué copiaría, no escribe (igual con --dry-run)
//   node instalar.cjs --check         -> como el plan, pero sale 1 si algo difiere (lo usa nc-equipo doctor)
//   node instalar.cjs --aplicar       -> copia, con respaldo previo de cada archivo que pisa
//   --nuevas a,b                      -> baja además estas skills del repo que aún no están en ~/.claude/skills
//   --forzar                          -> pisa también los archivos locales más nuevos que el repo (con respaldo)
// Reglas: solo toca las skills del repo que YA están instaladas (las podadas no reviven), nunca skills-archivo ni
// skills de terceros, no borra archivos locales que el repo no tenga. Si ~/.claude/skills es un enlace al repo
// (nube), no hay nada que copiar. Las skills no se quitan desde aquí: se archivan a mano en skills-archivo.
const fs = require('fs')
const path = require('path')
const { spawnSync } = require('child_process')

const AGENTES_PROPIOS = ['implementador', 'mantenedor', 'revisor', 'redactor-cliente',
  'verificador-visual', 'portador', 'disenador-landing', 'auditor-tells'] // la misma lista que sync.cjs
const basura = (f) => f === '__pycache__' || f.endsWith('.pyc')
const existe = (p) => fs.existsSync(p)
const enlace = (p) => { try { return fs.lstatSync(p).isSymbolicLink() } catch { return false } } // Node ve las junctions como enlace
const iguales = (a, b) => existe(b) && fs.readFileSync(a).equals(fs.readFileSync(b))

function archivos(dir, rel = '') {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    if (basura(e.name)) return []
    const r = path.join(rel, e.name)
    return e.isDirectory() ? archivos(dir, r) : e.isFile() ? [r] : []
  })
}

/** Devuelve { codigo, lineas }. No imprime ni sale: lo hace el CLI de abajo (y las pruebas lo llaman directo). */
function instalar({ repo = __dirname, casa = process.env.USERPROFILE || process.env.HOME, argv = [], ahora = new Date() } = {}) {
  const lineas = [], decir = (s) => lineas.push(s)
  const desconocidas = argv.filter((a, i) => argv[i - 1] === '--nuevas' ? a.startsWith('--') : !['--aplicar', '--check', '--dry-run', '--forzar', '--nuevas'].includes(a))
  const sinValor = argv.includes('--nuevas') && !(argv[argv.indexOf('--nuevas') + 1] ?? '').trim()
  if (desconocidas.length || sinValor || (argv.includes('--aplicar') && (argv.includes('--check') || argv.includes('--dry-run')))) {
    return { codigo: 2, lineas: ['uso: node instalar.cjs [--dry-run | --check | --aplicar] [--nuevas a,b] [--forzar]'] }
  }
  const aplicar = argv.includes('--aplicar'), check = argv.includes('--check'), forzar = argv.includes('--forzar')
  const iNuevas = argv.indexOf('--nuevas')
  const nuevas = iNuevas >= 0 ? String(argv[iNuevas + 1] ?? '').split(',').map((s) => s.trim()).filter(Boolean) : []
  const claude = path.join(casa, '.claude')
  const destSkills = path.join(claude, 'skills'), destAgentes = path.join(claude, 'agents')
  const archivo = path.join(claude, 'skills-archivo')
  const respaldo = path.join(claude, 'respaldo-instalar')
  const sello = ahora.toISOString().replace(/[:.]/g, '-')

  const delRepo = fs.readdirSync(path.join(repo, 'skills')).filter((s) => existe(path.join(repo, 'skills', s, 'SKILL.md')))
  const malas = nuevas.filter((n) => !delRepo.includes(n))
  if (malas.length) return { codigo: 2, lineas: [`--nuevas: no están en el repo: ${malas.join(', ')}`] }
  // archivada = en skills-archivo hay, hasta 3 niveles abajo, una carpeta con ese nombre o un SKILL.md con `name: <n>`
  // (la poda y enlazar-clis archivan también como `<n>-<fecha>` o dentro de carpetas de respaldo)
  const nombresArchivados = new Set()
  const recorrerArchivo = (dir, nivel) => {
    if (nivel > 3) return
    let entradas = []
    try { entradas = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of entradas) {
      if (!e.isDirectory()) continue
      const sub = path.join(dir, e.name)
      nombresArchivados.add(e.name)
      try { const m = /^name:\s*["']?([^\s"']+)/m.exec(fs.readFileSync(path.join(sub, 'SKILL.md'), 'utf8')); if (m) nombresArchivados.add(m[1]) } catch { /* sin SKILL.md */ }
      recorrerArchivo(sub, nivel + 1)
    }
  }
  recorrerArchivo(archivo, 1)
  const archivada = (n) => nombresArchivados.has(n)
  const revividas = nuevas.filter(archivada)
  if (revividas.length) return { codigo: 2, lineas: [`--nuevas: ${revividas.join(', ')} está archivada en skills-archivo (poda): restáurala a mano si de verdad vuelve`] }

  // pares [origen en el repo, destino en ~/.claude, etiqueta]
  const pares = []
  const skillsEnlazadas = enlace(destSkills), agentesEnlazados = enlace(destAgentes)
  let enlaceAjeno = false
  if (skillsEnlazadas) {
    const real = fs.realpathSync(destSkills)
    if (real === fs.realpathSync(path.join(repo, 'skills'))) decir(`ok, enlazado: ${destSkills} apunta a ${real} (no hay nada que copiar)`)
    else { enlaceAjeno = true; decir(`OJO enlazado a otro clon: ${destSkills} apunta a ${real}, no a este repo (no se copia nada)`) }
  }
  else {
    const instaladas = existe(destSkills) ? fs.readdirSync(destSkills) : []
    for (const s of delRepo) {
      if (!instaladas.includes(s) && !nuevas.includes(s)) {
        decir(`  no instalada: ${s}${archivada(s) ? ' (archivada en la poda; no se revive)' : ' (usa --nuevas ' + s + ' para bajarla)'}`)
        continue
      }
      for (const f of archivos(path.join(repo, 'skills', s))) pares.push([path.join(repo, 'skills', s, f), path.join(destSkills, s, f), `skills/${s}/${f.split(path.sep).join('/')}`])
    }
  }
  if (agentesEnlazados) {
    if (existe(path.join(repo, 'agents')) && fs.realpathSync(destAgentes) === fs.realpathSync(path.join(repo, 'agents'))) decir(`ok, enlazado: ${destAgentes}`)
    else { enlaceAjeno = true; decir(`OJO enlazado a otro clon: ${destAgentes} apunta a ${fs.realpathSync(destAgentes)}`) }
  }
  else for (const a of AGENTES_PROPIOS) {
    const o = path.join(repo, 'agents', a + '.md'), d = path.join(destAgentes, a + '.md')
    if (existe(o) && existe(d)) pares.push([o, d, `agents/${a}.md`])
  }
  if (existe(path.join(repo, 'CLAUDE.md')) && !enlace(path.join(claude, 'CLAUDE.md'))) pares.push([path.join(repo, 'CLAUDE.md'), path.join(claude, 'CLAUDE.md'), 'CLAUDE.md'])

  const fechas = fechasGit(repo)
  let copiar = 0, saltados = 0
  for (const [o, d, etiqueta] of pares) {
    if (iguales(o, d)) continue
    // «más nueva» = la copia local cambió después del último commit que tocó ese archivo en el repo (fecha de archivo
    // del repo si no es git). La fecha de archivo del repo sola miente tras un clon nuevo o un pull.
    const refRepo = fechas.get(path.relative(repo, o).split(path.sep).join('/')) ?? fs.statSync(o).mtimeMs
    const localMasNueva = existe(d) && fs.statSync(d).mtimeMs > refRepo
    if (localMasNueva && !forzar) {
      saltados++
      decir(`  OJO local más nueva, no la piso: ${etiqueta} (súbela con node sync.cjs o usa --forzar)`)
      continue
    }
    copiar++
    decir(`  ${existe(d) ? 'reemplaza' : 'nueva    '} ${etiqueta}`)
    if (!aplicar) continue
    if (existe(d)) respaldar(d, path.join(respaldo, etiqueta), sello)
    fs.mkdirSync(path.dirname(d), { recursive: true })
    const tmp = d + '.instalar-tmp'
    fs.copyFileSync(o, tmp)
    fs.renameSync(tmp, d)
    if (!iguales(o, d)) return { codigo: 2, lineas: [...lineas, `ERROR: ${d} no quedó igual al repo; respaldo en ${path.join(respaldo, etiqueta)}`] }
  }
  const modo = aplicar ? 'copiados' : 'por copiar'
  decir(`${copiar} archivo(s) ${modo}, ${saltados} saltado(s) por ser más nuevos en local${aplicar && copiar ? ` · respaldo en ${respaldo}` : ''}`)
  if (!aplicar && copiar) decir(check ? 'difiere del repo' : 'plan: nada escrito. Para copiar: node instalar.cjs --aplicar')
  const codigo = check ? (copiar || saltados || enlaceAjeno ? 1 : 0) : aplicar && saltados ? 1 : 0
  return { codigo, lineas }
}

/** Regla 4 de instalador-seguro: la primera copia es sagrada (EXCL); si el archivo cambió desde entonces, otra con fecha. */
function respaldar(actual, destino, sello) {
  fs.mkdirSync(path.dirname(destino), { recursive: true })
  if (!existe(destino)) return fs.copyFileSync(actual, destino, fs.constants.COPYFILE_EXCL)
  const bytes = fs.readFileSync(actual), base = path.basename(destino)
  // ya respaldado igual (la primera o una con fecha): no se repite
  if (fs.readdirSync(path.dirname(destino)).some((f) => (f === base || f.startsWith(base + '.')) && bytes.equals(fs.readFileSync(path.join(path.dirname(destino), f))))) return
  fs.copyFileSync(actual, `${destino}.${sello}`, fs.constants.COPYFILE_EXCL)
}

/** Fecha (ms) del último commit de la rama actual que tocó cada archivo; vacío si el repo no es git o git falla. */
function fechasGit(repo) {
  const r = spawnSync('git', ['log', '--first-parent', '--format=@%ct', '--name-only', '--', 'skills', 'agents', 'CLAUDE.md'], { cwd: repo, encoding: 'utf8', timeout: 30_000, maxBuffer: 64 * 1024 * 1024, windowsHide: true })
  const fechas = new Map()
  if (r.status !== 0) return fechas
  let t = 0
  for (const l of r.stdout.split(/\r?\n/)) {
    if (l.startsWith('@')) t = Number(l.slice(1)) * 1000
    else if (l && !fechas.has(l)) fechas.set(l, t)
  }
  return fechas
}

module.exports = { instalar }

if (require.main === module) {
  try {
    const r = instalar({ argv: process.argv.slice(2) })
    console.log(r.lineas.join('\n'))
    process.exitCode = r.codigo
  } catch (e) {
    console.error('ERROR:', e.message)
    process.exitCode = 2
  }
}
