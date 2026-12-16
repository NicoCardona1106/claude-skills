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
  const desconocidas = argv.filter((a, i) => a.startsWith('--') && !['--aplicar', '--check', '--dry-run', '--forzar', '--nuevas'].includes(a) && argv[i - 1] !== '--nuevas')
  if (desconocidas.length || (argv.includes('--aplicar') && (argv.includes('--check') || argv.includes('--dry-run')))) {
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
  // archivada = está en skills-archivo, directa o dentro de una carpeta de respaldo (antes-founder-…/<n>)
  const archivada = (n) => existe(path.join(archivo, n)) ||
    (existe(archivo) && fs.readdirSync(archivo).some((d) => existe(path.join(archivo, d, n, 'SKILL.md'))))
  const revividas = nuevas.filter(archivada)
  if (revividas.length) return { codigo: 2, lineas: [`--nuevas: ${revividas.join(', ')} está archivada en skills-archivo (poda): restáurala a mano si de verdad vuelve`] }

  // pares [origen en el repo, destino en ~/.claude, etiqueta]
  const pares = []
  const skillsEnlazadas = enlace(destSkills), agentesEnlazados = enlace(destAgentes)
  if (skillsEnlazadas) decir(`ok, enlazado: ${destSkills} apunta a ${fs.realpathSync(destSkills)} (no hay nada que copiar)`)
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
  if (agentesEnlazados) decir(`ok, enlazado: ${destAgentes}`)
  else for (const a of AGENTES_PROPIOS) {
    const o = path.join(repo, 'agents', a + '.md'), d = path.join(destAgentes, a + '.md')
    if (existe(o) && existe(d)) pares.push([o, d, `agents/${a}.md`])
  }
  if (existe(path.join(repo, 'CLAUDE.md')) && !enlace(path.join(claude, 'CLAUDE.md'))) pares.push([path.join(repo, 'CLAUDE.md'), path.join(claude, 'CLAUDE.md'), 'CLAUDE.md'])

  let copiar = 0, saltados = 0
  for (const [o, d, etiqueta] of pares) {
    if (iguales(o, d)) continue
    const localMasNueva = existe(d) && fs.statSync(d).mtimeMs > fs.statSync(o).mtimeMs
    // shortcut: «más nueva» se mide por fecha de archivo; si da falsos avisos, comparar contra el blob de git del repo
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
  const codigo = check ? (copiar || saltados ? 1 : 0) : aplicar && saltados ? 1 : 0
  return { codigo, lineas }
}

/** Regla 4 de instalador-seguro: la primera copia es sagrada (EXCL); si el archivo cambió desde entonces, otra con fecha. */
function respaldar(actual, destino, sello) {
  fs.mkdirSync(path.dirname(destino), { recursive: true })
  if (!existe(destino)) return fs.copyFileSync(actual, destino, fs.constants.COPYFILE_EXCL)
  if (fs.readFileSync(actual).equals(fs.readFileSync(destino))) return
  fs.copyFileSync(actual, `${destino}.${sello}`, fs.constants.COPYFILE_EXCL)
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
