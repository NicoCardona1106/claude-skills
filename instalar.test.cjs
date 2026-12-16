// node --test instalar.test.cjs — prueba mínima de instalador-seguro sobre un HOME y un repo de prueba.
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { instalar } = require('./instalar.cjs')

function montar() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'instalar-'))
  const repo = path.join(raiz, 'repo'), casa = path.join(raiz, 'casa')
  const poner = (p, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t) }
  poner(path.join(repo, 'skills/viaje/SKILL.md'), 'viaje v2')
  poner(path.join(repo, 'skills/viaje/scripts/a.cjs'), 'a v2')
  poner(path.join(repo, 'skills/viaje/__pycache__/x.pyc'), 'basura')
  poner(path.join(repo, 'skills/seo/SKILL.md'), 'seo') // podada: en el repo, no instalada, archivada
  poner(path.join(repo, 'skills/grill-me/SKILL.md'), 'grill') // nueva: en el repo, no instalada
  poner(path.join(repo, 'agents/revisor.md'), 'revisor v2')
  poner(path.join(repo, 'CLAUDE.md'), 'claude v2')
  poner(path.join(casa, '.claude/skills/viaje/SKILL.md'), 'viaje v1')
  poner(path.join(casa, '.claude/skills/viaje/solo-local.md'), 'mío')
  poner(path.join(casa, '.claude/skills/terceros/SKILL.md'), 'ajena')
  poner(path.join(casa, '.claude/skills-archivo/antes-x/seo/SKILL.md'), 'seo viejo')
  poner(path.join(casa, '.claude/agents/revisor.md'), 'revisor v1')
  poner(path.join(casa, '.claude/CLAUDE.md'), 'claude v1')
  // las copias locales son más viejas que el repo
  const viejo = new Date(Date.now() - 86_400_000)
  for (const f of ['skills/viaje/SKILL.md', 'agents/revisor.md', 'CLAUDE.md']) fs.utimesSync(path.join(casa, '.claude', f), viejo, viejo)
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
  fs.writeFileSync(f, 'viaje v3 local'); fs.utimesSync(f, new Date(0), new Date(0)) // vieja: se pisa
  m.correr('--aplicar')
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

test('una copia local más nueva no se pisa sin --forzar', () => {
  const m = montar()
  const f = path.join(m.casa, '.claude/skills/viaje/SKILL.md')
  const futuro = new Date(Date.now() + 86_400_000)
  fs.utimesSync(f, futuro, futuro)
  const r = m.correr('--aplicar')
  assert.equal(r.codigo, 1)
  assert.equal(m.leer('skills/viaje/SKILL.md'), 'viaje v1')
  assert.match(r.lineas.join('\n'), /local más nueva/)
  assert.equal(m.correr('--check').codigo, 1)
  assert.equal(m.correr('--aplicar', '--forzar').codigo, 0)
  assert.equal(m.leer('skills/viaje/SKILL.md'), 'viaje v2')
})

test('skills y agents enlazados (nube): ok sin escribir', { skip: process.platform === 'win32' && 'symlink pide permiso en Windows' }, () => {
  const m = montar()
  for (const d of ['skills', 'agents']) {
    fs.rmSync(path.join(m.casa, '.claude', d), { recursive: true })
    fs.symlinkSync(path.join(m.repo, d), path.join(m.casa, '.claude', d))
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
