#!/usr/bin/env node
// Baja las skills y agentes del repo a ~/.claude (el sentido contrario de sync.cjs). G1 de la propuesta nc-equipo.
//   node instalar.cjs                 -> plan: dice qué copiaría, no escribe (igual con --dry-run)
//   node instalar.cjs --check         -> como el plan, pero sale 1 si algo difiere (lo usa nc-equipo doctor)
//   node instalar.cjs --aplicar       -> copia, con respaldo previo de cada archivo que pisa
//   --nuevas a,b                      -> baja además estas skills del repo que aún no están en ~/.claude/skills
//   --primera-instalacion             -> equipo nuevo: baja todas las skills y agentes del repo (menos las archivadas)
//   --forzar                          -> pisa también los archivos con cambios propios (con respaldo)
// Compara como sync.cjs (clasificarInstalados): iguales salvo CRLF no se tocan, una versión vieja del historial se
// reemplaza y un cambio propio no se pisa. Necesita que el repo sea un clon git con su historial.
// Reglas: sin --nuevas ni --primera-instalacion solo toca las skills del repo que YA están instaladas. Podada es la que
// está en skills-archivo de ESTE equipo o en podadas.txt del repo (opcional, un nombre por línea). Nunca skills-archivo ni
// skills de terceros, no borra archivos locales que el repo no tenga. Si ~/.claude/skills es un enlace al repo
// (nube), no hay nada que copiar. No escribe a través de una unión a otra carpeta. Las skills no se quitan desde aquí: se archivan a mano en skills-archivo.
const fs = require('fs')
const path = require('path')
const { clasificarInstalados } = require('./sync.cjs')

const AGENTES_PROPIOS = ['implementador', 'mantenedor', 'revisor', 'redactor-cliente',
  'verificador-visual', 'portador', 'disenador-landing', 'auditor-tells'] // la misma lista que sync.cjs
const basura = (f) => f === '__pycache__' || f.endsWith('.pyc')
const existe = (p) => fs.existsSync(p)
const enlace = (p) => { try { return fs.lstatSync(p).isSymbolicLink() } catch { return false } } // Node ve las junctions como enlace
const real = (p) => fs.realpathSync.native(p) // native: en Windows iguala la letra de unidad y las mayúsculas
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
  const desconocidas = argv.filter((a, i) => argv[i - 1] === '--nuevas' ? a.startsWith('--') : !['--aplicar', '--check', '--dry-run', '--forzar', '--nuevas', '--primera-instalacion'].includes(a))
  const sinValor = argv.includes('--nuevas') && !(argv[argv.indexOf('--nuevas') + 1] ?? '').trim()
  if (desconocidas.length || sinValor || (argv.includes('--aplicar') && (argv.includes('--check') || argv.includes('--dry-run')))) {
    return { codigo: 2, lineas: ['uso: node instalar.cjs [--dry-run | --check | --aplicar] [--nuevas a,b] [--primera-instalacion] [--forzar]'] }
  }
  const aplicar = argv.includes('--aplicar'), check = argv.includes('--check'), forzar = argv.includes('--forzar')
  const primera = argv.includes('--primera-instalacion')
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
  const clave = (n) => n.replace(/-\d{4}-\d{2}-\d{2}.*$/, '').toLowerCase() // «SRS-2026-11-22» es la misma que «srs»
  const recorrerArchivo = (dir, nivel) => {
    if (nivel > 3) return
    let entradas = []
    try { entradas = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of entradas) {
      if (!e.isDirectory()) continue
      const sub = path.join(dir, e.name)
      nombresArchivados.add(clave(e.name))
      try { const m = /^name:\s*["']?([^\s"']+)/m.exec(fs.readFileSync(path.join(sub, 'SKILL.md'), 'utf8')); if (m) nombresArchivados.add(clave(m[1])) } catch { /* sin SKILL.md */ }
      recorrerArchivo(sub, nivel + 1)
    }
  }
  recorrerArchivo(archivo, 1)
  // lista versionada y opcional: skills-archivo solo sabe lo podado en este equipo
  const lista = path.join(repo, 'podadas.txt')
  const listadas = new Set(existe(lista) ? fs.readFileSync(lista, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map(clave) : [])
  const archivada = (n) => nombresArchivados.has(clave(n)) || listadas.has(clave(n))
  const revividas = nuevas.filter(archivada)
  if (revividas.length) return { codigo: 2, lineas: [`--nuevas: ${revividas.join(', ')} está podada (skills-archivo o podadas.txt): quítala de ahí si de verdad vuelve`] }

  // pares [origen en el repo, destino en ~/.claude, etiqueta]
  const pares = []
  const skillsEnlazadas = enlace(destSkills), agentesEnlazados = enlace(destAgentes)
  let enlaceAjeno = false, limpio = false, sinSkills = 0, sinAgentes = 0
  if (skillsEnlazadas) {
    const destino = real(destSkills)
    if (destino === real(path.join(repo, 'skills'))) decir(`ok, enlazado: ${destSkills} apunta a ${destino} (no hay nada que copiar)`)
    else { enlaceAjeno = true; decir(`OJO enlazado a otro clon: ${destSkills} apunta a ${destino}, no a este repo (no se copia nada)`) }
  }
  else {
    const instaladas = existe(destSkills) ? fs.readdirSync(destSkills) : []
    limpio = !primera && !nuevas.length && !delRepo.some((s) => instaladas.includes(s))
    for (const s of delRepo) {
      if (!instaladas.includes(s) && !nuevas.includes(s) && (!primera || archivada(s))) {
        if (!archivada(s)) sinSkills++
        decir(`  no instalada: ${s}${archivada(s) ? (listadas.has(clave(s)) ? ' (en podadas.txt; no se revive)' : ' (archivada en la poda; no se revive)') : ' (usa --nuevas ' + s + ' para bajarla)'}`)
        continue
      }
      for (const f of archivos(path.join(repo, 'skills', s))) pares.push([path.join(repo, 'skills', s, f), path.join(destSkills, s, f), `skills/${s}/${f.split(path.sep).join('/')}`])
    }
  }
  if (agentesEnlazados) {
    if (existe(path.join(repo, 'agents')) && real(destAgentes) === real(path.join(repo, 'agents'))) decir(`ok, enlazado: ${destAgentes}`)
    else { enlaceAjeno = true; decir(`OJO enlazado a otro clon: ${destAgentes} apunta a ${real(destAgentes)}`) }
  }
  else for (const a of AGENTES_PROPIOS) {
    const o = path.join(repo, 'agents', a + '.md'), d = path.join(destAgentes, a + '.md')
    if (!existe(o)) continue
    if (existe(d) || primera) pares.push([o, d, `agents/${a}.md`])
    else { sinAgentes++; decir(`  no instalado: agents/${a}.md (usa --primera-instalacion)`) }
  }
  if (limpio) decir('OJO este equipo no tiene ninguna skill del repo. Primera instalación: node instalar.cjs --primera-instalacion (plan) y luego con --aplicar. Baja todo lo del repo salvo lo archivado aquí o listado en podadas.txt')
  if (existe(path.join(repo, 'CLAUDE.md'))) pares.push([path.join(repo, 'CLAUDE.md'), path.join(claude, 'CLAUDE.md'), 'CLAUDE.md'])

  const clases = new Map(clasificarInstalados(claude, repo).archivos.map((a) => [a.instalado, a.clase]))
  // unión o enlace entre ~/.claude y el archivo: escribir ahí caería en otra carpeta
  const unionEn = (d) => { for (let p = d; p !== claude; p = path.dirname(p)) if (enlace(p)) return p }
  const uniones = new Set()
  let copiar = 0, saltados = 0
  for (const [o, d, etiqueta] of pares) {
    // sin clasificar (p. ej. una skill instalada sin SKILL.md): si difiere, cuenta como cambio propio
    const clase = !existe(d) ? 'nueva' : iguales(o, d) ? 'igual' : clases.get(d) ?? 'propio'
    if (clase === 'igual') continue
    const union = unionEn(d)
    if (union) {
      if (!uniones.has(union)) decir(`  OJO unión a otra carpeta, no escribo a través de ella: ${union} -> ${fs.readlinkSync(union)}`)
      uniones.add(union)
      enlaceAjeno = true
      continue
    }
    if (clase === 'propio' && !forzar) {
      saltados++
      // nc-equipo reconoce «local más nueva» para proponer sync.cjs en vez de volver a bajar
      decir(`  OJO local más nueva o editada, no la piso: ${etiqueta} (súbela con node sync.cjs o usa --forzar)`)
      continue
    }
    copiar++
    decir(`  ${clase === 'nueva' ? 'nueva    ' : 'reemplaza'} ${etiqueta}`)
    if (!aplicar) continue
    const tmp = d + '.instalar-tmp'
    try {
      if (existe(d)) respaldar(d, path.join(respaldo, etiqueta), sello)
      fs.mkdirSync(path.dirname(d), { recursive: true })
      fs.copyFileSync(o, tmp)
      fs.renameSync(tmp, d)
      if (!iguales(o, d)) throw new Error(`no quedó igual al repo; respaldo en ${path.join(respaldo, etiqueta)}`)
    } catch (e) {
      decir(`ERROR: ${d}: ${e.message}`)
      decir(`${copiar - 1} archivo(s) ya copiados antes del fallo (los de arriba, menos este) · respaldo en ${respaldo}`)
      return { codigo: 2, lineas }
    } finally {
      fs.rmSync(tmp, { force: true })
    }
  }
  const modo = aplicar ? 'copiados' : 'por copiar'
  const faltan = sinSkills || sinAgentes ? ` · sin instalar: ${sinSkills} skill(s), ${sinAgentes} agente(s)` : ''
  decir(`${copiar} archivo(s) ${modo}, ${saltados} saltado(s) por tener cambios locales${faltan}${aplicar && copiar ? ` · respaldo en ${respaldo}` : ''}`)
  if (!aplicar && copiar) decir(check ? 'difiere del repo' : `plan: nada escrito. Para copiar: node instalar.cjs${primera ? ' --primera-instalacion' : ''} --aplicar`)
  if (primera) decir(existe(lista)
    ? 'podadas: se omiten las de podadas.txt y las de skills-archivo de este equipo'
    : 'OJO podadas: el repo no trae podadas.txt, así que solo se omite lo archivado en skills-archivo de ESTE equipo; lo que hayas podado en otro equipo también baja')
  const codigo = check ? (copiar || saltados || enlaceAjeno || limpio ? 1 : 0) : aplicar && saltados ? 1 : 0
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
