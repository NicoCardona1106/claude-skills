// node --test instalar.test.cjs — prueba mínima de instalador-seguro sobre un HOME y un repo de prueba.
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const { instalar } = require('./instalar.cjs')

const commit = (repo) => {
  const git = (...a) => execFileSync('git', ['-c', 'user.name=p', '-c', 'user.email=p@p', '-c', 'core.autocrlf=false', ...a], { cwd: repo })
  git('init', '-q'); git('add', '.'); git('commit', '-qm', 'x')
}

function montar() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'instalar-'))
  const repo = path.join(raiz, 'repo'), casa = path.join(raiz, 'casa')
  const poner = (p, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t) }
  // v1 queda en el historial: una copia local igual a ella es «vieja» y se reemplaza
  poner(path.join(repo, 'skills/viaje/SKILL.md'), 'viaje v1')
  poner(path.join(repo, 'agents/revisor.md'), 'revisor v1')
  poner(path.join(repo, 'CLAUDE.md'), 'claude v1')
  commit(repo)
  poner(path.join(repo, 'skills/viaje/SKILL.md'), 'viaje v2')
  poner(path.join(repo, 'skills/viaje/scripts/a.cjs'), 'a v2')
  poner(path.join(repo, 'skills/viaje/__pycache__/x.pyc'), 'basura')
  poner(path.join(repo, 'skills/seo/SKILL.md'), 'seo') // podada: en el repo, no instalada, archivada
  poner(path.join(repo, 'skills/grill-me/SKILL.md'), 'grill') // nueva: en el repo, no instalada
  poner(path.join(repo, 'agents/revisor.md'), 'revisor v2')
  poner(path.join(repo, 'CLAUDE.md'), 'claude v2')
  commit(repo)
  poner(path.join(casa, '.claude/skills/viaje/SKILL.md'), 'viaje v1')
  poner(path.join(casa, '.claude/skills/viaje/solo-local.md'), 'mío')
  poner(path.join(casa, '.claude/skills/terceros/SKILL.md'), 'ajena')
  poner(path.join(casa, '.claude/skills-archivo/antes-x/seo/SKILL.md'), 'seo viejo')
  poner(path.join(casa, '.claude/agents/revisor.md'), 'revisor v1')
  poner(path.join(casa, '.claude/CLAUDE.md'), 'claude v1')
  const leer = (f) => fs.readFileSync(path.join(casa, '.claude', f), 'utf8')
  const correr = (...argv) => instalar({ repo, casa, argv })
  return { raiz, repo, casa, leer, correr }
}

const foto = (dir) => {
  const r = {}
  const ir = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) ir(p); else r[path.relative(dir, p)] = fs.readFileSync(p, 'utf8') + '|' + fs.statSync(p).mtimeMs } }
  ir(dir); return r
}

test('plan (y --dry-run) no escribe nada y sale 0', () => {
  const m = montar()
  const antes = foto(m.casa)
  for (const argv of [[], ['--dry-run']]) {
    const r = m.correr(...argv)
    assert.equal(r.codigo, 0)
    assert.match(r.lineas.join('\n'), /reemplaza skills\/viaje\/SKILL\.md/)
  }
  assert.deepEqual(foto(m.casa), antes)
})

test('--check sale 1 si difiere y 0 tras aplicar', () => {
  const m = montar()
  assert.equal(m.correr('--check').codigo, 1)
  assert.equal(m.correr('--aplicar').codigo, 0)
  assert.equal(m.correr('--check').codigo, 0)
})

test('aplicar copia solo lo instalado, respalda, no revive podadas ni toca ajenas', () => {
  const m = montar()
  const r = m.correr('--aplicar')
  assert.equal(r.codigo, 0)
  assert.equal(m.leer('skills/viaje/SKILL.md'), 'viaje v2')
  assert.equal(m.leer('skills/viaje/scripts/a.cjs'), 'a v2')
  assert.equal(m.leer('agents/revisor.md'), 'revisor v2')
  assert.equal(m.leer('CLAUDE.md'), 'claude v2')
  assert.equal(m.leer('skills/viaje/solo-local.md'), 'mío')
  assert.equal(m.leer('skills/terceros/SKILL.md'), 'ajena')
  assert.ok(!fs.existsSync(path.join(m.casa, '.claude/skills/seo')), 'la podada no revive')
  assert.ok(!fs.existsSync(path.join(m.casa, '.claude/skills/grill-me')), 'la nueva no baja sin --nuevas')
  assert.ok(!fs.existsSync(path.join(m.casa, '.claude/skills/viaje/__pycache__')))
  assert.equal(m.leer('respaldo-instalar/skills/viaje/SKILL.md'), 'viaje v1')
  assert.match(r.lineas.join('\n'), /seo \(archivada/)
})

test('repetir no cambia nada ni crea respaldos nuevos', () => {
  const m = montar()
  m.correr('--aplicar')
  const antes = foto(m.casa)
  const r = m.correr('--aplicar')
  assert.equal(r.codigo, 0)
  assert.match(r.lineas.join('\n'), /^0 archivo/m)
  assert.deepEqual(foto(m.casa), antes)
})

test('el primer respaldo es sagrado: un cambio posterior va a otra copia con fecha', () => {
  const m = montar()
  m.correr('--aplicar')
  const f = path.join(m.casa, '.claude/skills/viaje/SKILL.md')
  fs.writeFileSync(f, 'viaje v3 local')
  m.correr('--aplicar', '--forzar')
  const dir = path.join(m.casa, '.claude/respaldo-instalar/skills/viaje')
  assert.equal(fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8'), 'viaje v1')
  const otras = fs.readdirSync(dir).filter((x) => x.startsWith('SKILL.md.'))
  assert.equal(otras.length, 1)
  assert.equal(fs.readFileSync(path.join(dir, otras[0]), 'utf8'), 'viaje v3 local')
})

test('--nuevas baja una del repo; rechaza las archivadas y las que no existen', () => {
  const m = montar()
  assert.equal(m.correr('--aplicar', '--nuevas', 'grill-me').codigo, 0)
  assert.equal(m.leer('skills/grill-me/SKILL.md'), 'grill')
  assert.equal(m.correr('--aplicar', '--nuevas', 'seo').codigo, 2)
  assert.ok(!fs.existsSync(path.join(m.casa, '.claude/skills/seo')))
  assert.equal(m.correr('--nuevas', 'no-existe').codigo, 2)
})

test('una edición propia no se pisa sin --forzar, aunque su fecha sea vieja', () => {
  const m = montar()
  const f = path.join(m.casa, '.claude/skills/viaje/SKILL.md')
  fs.writeFileSync(f, 'viaje v1\nmi edición sin subir')
  fs.utimesSync(f, new Date(0), new Date(0))
  const r = m.correr('--aplicar')
  assert.equal(r.codigo, 1)
  assert.equal(m.leer('skills/viaje/SKILL.md'), 'viaje v1\nmi edición sin subir')
  assert.match(r.lineas.join('\n'), /local más nueva/)
  assert.equal(m.correr('--check').codigo, 1)
  assert.equal(m.correr('--aplicar', '--forzar').codigo, 0)
  assert.equal(m.leer('skills/viaje/SKILL.md'), 'viaje v2')
})

test('skills y agents enlazados (nube, junction en Windows): ok sin escribir', () => {
  const m = montar()
  for (const d of ['skills', 'agents']) {
    fs.rmSync(path.join(m.casa, '.claude', d), { recursive: true })
    fs.symlinkSync(path.join(m.repo, d), path.join(m.casa, '.claude', d), 'junction') // en Linux el tipo se ignora
  }
  fs.writeFileSync(path.join(m.casa, '.claude/CLAUDE.md'), 'claude v2')
  const r = m.correr('--check')
  assert.equal(r.codigo, 0)
  assert.match(r.lineas.join('\n'), /ok, enlazado/)
})

test('banderas inválidas salen 2', () => {
  const m = montar()
  assert.equal(m.correr('--quitar').codigo, 2)
  assert.equal(m.correr('--aplicar', '--check').codigo, 2)
})

test('enlace a otro clon: aviso y --check sale 1', () => {
  const m = montar()
  const otro = path.join(m.raiz, 'otro-clon-skills')
  fs.mkdirSync(otro)
  fs.rmSync(path.join(m.casa, '.claude/skills'), { recursive: true })
  fs.symlinkSync(otro, path.join(m.casa, '.claude/skills'), 'junction')
  const r = m.correr('--check')
  assert.equal(r.codigo, 1)
  assert.match(r.lineas.join('\n'), /otro clon/)
})

test('archivadas con fecha, anidadas o por name: del frontmatter no reviven', () => {
  for (const ruta of ['seo-2026-11-22', 'respaldos/antes-x/seo', 'respaldos/viejo']) {
    const m = montar()
    fs.rmSync(path.join(m.casa, '.claude/skills-archivo'), { recursive: true })
    const f = path.join(m.casa, '.claude/skills-archivo', ruta, 'SKILL.md')
    fs.mkdirSync(path.dirname(f), { recursive: true })
    fs.writeFileSync(f, '---\nname: seo\n---\n')
    assert.equal(m.correr('--aplicar', '--nuevas', 'seo').codigo, 2, ruta)
    assert.ok(!fs.existsSync(path.join(m.casa, '.claude/skills/seo')), ruta)
  }
})

test('--nuevas sin valor y argumentos sueltos salen 2', () => {
  const m = montar()
  assert.equal(m.correr('--nuevas').codigo, 2)
  assert.equal(m.correr('--nuevas', '--aplicar').codigo, 2)
  assert.equal(m.correr('aplicar').codigo, 2)
})

test('el respaldo con fecha no se duplica si el contenido ya está respaldado', () => {
  const m = montar()
  m.correr('--aplicar')
  const f = path.join(m.casa, '.claude/skills/viaje/SKILL.md')
  for (let i = 0; i < 2; i++) { fs.writeFileSync(f, 'v3'); m.correr('--aplicar', '--forzar') }
  const dir = path.join(m.casa, '.claude/respaldo-instalar/skills/viaje')
  assert.equal(fs.readdirSync(dir).filter((x) => x.startsWith('SKILL.md.')).length, 1)
})

test('CRLF contra LF es igual: no copia ni salta, y --check sale 0', () => {
  const m = montar()
  fs.writeFileSync(path.join(m.repo, 'skills/viaje/SKILL.md'), 'uno\r\ndos\r\n') // clon con autocrlf
  const f = path.join(m.casa, '.claude/skills/viaje/SKILL.md')
  m.correr('--aplicar')
  fs.writeFileSync(f, 'uno\ndos\n')
  const r = m.correr('--check')
  assert.equal(r.codigo, 0, r.lineas.join('\n'))
  assert.match(r.lineas.join('\n'), /^0 archivo\(s\) por copiar, 0 saltado/m)
})

test('una versión vieja del historial se reemplaza aunque su fecha sea nueva', () => {
  const m = montar() // las copias v1 se acaban de escribir: son más nuevas que el último commit
  const futuro = new Date(Date.now() + 86_400_000)
  fs.utimesSync(path.join(m.casa, '.claude/skills/viaje/SKILL.md'), futuro, futuro)
  assert.equal(m.correr('--aplicar').codigo, 0)
  assert.equal(m.leer('skills/viaje/SKILL.md'), 'viaje v2')
})

test('equipo limpio: avisa, --check sale 1 y --primera-instalacion baja todo menos las archivadas', () => {
  const m = montar()
  fs.rmSync(path.join(m.casa, '.claude/skills'), { recursive: true })
  fs.rmSync(path.join(m.casa, '.claude/agents'), { recursive: true })
  fs.writeFileSync(path.join(m.casa, '.claude/CLAUDE.md'), 'claude v2')
  const r = m.correr('--check')
  assert.equal(r.codigo, 1)
  assert.match(r.lineas.join('\n'), /--primera-instalacion/)
  assert.match(r.lineas.join('\n'), /no instalado: agents\/revisor\.md/)
  assert.match(r.lineas.join('\n'), /sin instalar: 2 skill\(s\), 1 agente/)
  assert.equal(m.correr('--primera-instalacion', '--aplicar').codigo, 0)
  assert.equal(m.leer('skills/viaje/SKILL.md'), 'viaje v2')
  assert.equal(m.leer('skills/grill-me/SKILL.md'), 'grill')
  assert.equal(m.leer('agents/revisor.md'), 'revisor v2')
  assert.ok(!fs.existsSync(path.join(m.casa, '.claude/skills/seo')), 'la podada no revive')
  assert.equal(m.correr('--check').codigo, 0)
})

test('si falla una copia: no queda el .instalar-tmp y se informa lo ya copiado', (t) => {
  const m = montar()
  const renombrar = fs.renameSync
  t.mock.method(fs, 'renameSync', (de, a) => {
    if (a.endsWith('revisor.md')) throw new Error('EPERM simulado')
    renombrar(de, a)
  })
  const r = m.correr('--aplicar')
  assert.equal(r.codigo, 2)
  assert.match(r.lineas.join('\n'), /reemplaza skills\/viaje\/SKILL\.md/)
  assert.match(r.lineas.join('\n'), /ERROR: .*revisor\.md: EPERM simulado\n2 archivo\(s\) ya copiados/)
  assert.ok(!fs.existsSync(path.join(m.casa, '.claude/agents/revisor.md.instalar-tmp')))
  assert.equal(m.leer('agents/revisor.md'), 'revisor v1')
})

test('una skill que es unión a otra carpeta se avisa y no se escribe', () => {
  const m = montar()
  const fuera = path.join(m.raiz, 'fuera'), skill = path.join(m.casa, '.claude/skills/viaje')
  fs.renameSync(skill, fuera)
  fs.symlinkSync(fuera, skill, 'junction')
  const r = m.correr('--aplicar')
  assert.match(r.lineas.join('\n'), /unión a otra carpeta/)
  assert.equal(fs.readFileSync(path.join(fuera, 'SKILL.md'), 'utf8'), 'viaje v1')
  assert.ok(!fs.existsSync(path.join(fuera, 'scripts')))
  assert.equal(m.correr('--check').codigo, 1)
})

test('Windows: la letra de unidad en minúscula no parece otro clon', { skip: process.platform !== 'win32' }, () => {
  const m = montar()
  fs.rmSync(path.join(m.casa, '.claude/skills'), { recursive: true })
  fs.symlinkSync(path.join(m.repo, 'skills'), path.join(m.casa, '.claude/skills'), 'junction')
  const repo = m.repo[0].toLowerCase() + m.repo.slice(1)
  assert.match(instalar({ repo, casa: m.casa, argv: ['--check'] }).lineas.join('\n'), /ok, enlazado/)
})

test('primera instalación sin podadas.txt: el plan y la salida avisan que lo podado en otro equipo baja', () => {
  const m = montar()
  for (const argv of [['--primera-instalacion'], ['--primera-instalacion', '--aplicar']]) {
    assert.match(m.correr(...argv).lineas.join('\n'), /no trae podadas\.txt.*otro equipo también baja/)
  }
})

test('podadas.txt: lo listado no baja en la primera instalación ni con --nuevas', () => {
  const m = montar()
  fs.writeFileSync(path.join(m.repo, 'podadas.txt'), '\uFEFF# podadas en el PC\r\n\r\nGrill-Me\r\n')
  const r = m.correr('--primera-instalacion', '--aplicar')
  assert.equal(r.codigo, 0)
  assert.ok(!fs.existsSync(path.join(m.casa, '.claude/skills/grill-me')))
  assert.match(r.lineas.join('\n'), /grill-me \(en podadas\.txt/)
  assert.doesNotMatch(r.lineas.join('\n'), /no trae podadas/)
  assert.equal(m.correr('--nuevas', 'grill-me').codigo, 2)
  assert.equal(m.correr('--check').codigo, 0)
})

test('una archivada con sufijo de fecha o en otras mayúsculas no revive', () => {
  for (const nombre of ['grill-me-2026-11-22', 'grill-me-2026-11-22-2', 'Grill-Me']) {
    const m = montar()
    fs.mkdirSync(path.join(m.casa, '.claude/skills-archivo', nombre), { recursive: true })
    assert.equal(m.correr('--primera-instalacion', '--aplicar').codigo, 0, nombre)
    assert.ok(!fs.existsSync(path.join(m.casa, '.claude/skills/grill-me')), nombre)
    assert.equal(m.correr('--nuevas', 'grill-me').codigo, 2, nombre)
  }
})
