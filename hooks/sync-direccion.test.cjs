'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync, spawnSync } = require('node:child_process')
const { test } = require('node:test')

const raiz = path.join(__dirname, '..')
const archivo = 'skills/ejemplo/SKILL.md'
const v1 = 'versión 1\n'
const v2 = 'versión 2\n'

function escribir(base, ruta, texto) {
  const destino = path.join(base, ruta)
  fs.mkdirSync(path.dirname(destino), { recursive: true })
  fs.writeFileSync(destino, texto)
}

function preparar(t, contenido) {
  const temporal = fs.mkdtempSync(path.join(raiz, '.prueba-sync-'))
  t.after(() => fs.rmSync(temporal, { recursive: true, force: true }))
  const repo = path.join(temporal, 'herramientas', 'claude-skills')
  const home = path.join(temporal, 'home')
  const instalado = path.join(home, '.claude')
  const env = { ...process.env, HOME: home, USERPROFILE: home }
  fs.mkdirSync(repo, { recursive: true })
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { env, stdio: 'pipe' })
  git('init', '-q')
  git('config', 'core.autocrlf', 'false')
  git('config', 'user.name', 'Pruebas')
  git('config', 'user.email', 'pruebas@example.invalid')
  for (const [i, version] of [v1, v2].entries()) {
    escribir(repo, archivo, version)
    git('add', '--', archivo)
    git('commit', '-qm', `Versión ${i + 1}`)
  }
  for (const script of ['sync.cjs', 'enlazar-clis.cjs', 'hooks/memoria-desfase.cjs']) {
    escribir(repo, script, fs.readFileSync(path.join(raiz, script)))
  }
  escribir(repo, 'CLAUDE.md', 'configuración\n')
  escribir(instalado, 'CLAUDE.md', 'configuración\n')
  escribir(instalado, archivo, contenido)
  const correr = (script, ...args) => {
    const r = spawnSync(process.execPath, [path.join(repo, script), ...args], { cwd: repo, env, encoding: 'utf8' })
    assert.ifError(r.error)
    return r
  }
  return { repo, instalado, sync: (...args) => correr('sync.cjs', ...args), hook: () => correr('hooks/memoria-desfase.cjs') }
}

test('una versión histórica se marca como vieja y jamás pisa el repo', (t) => {
  const { repo, sync } = preparar(t, v1.replaceAll('\n', '\r\n'))
  const revision = sync('--check')
  assert.equal(revision.status, 0, revision.stderr)
  const ejecucion = sync()
  assert.equal(fs.readFileSync(path.join(repo, archivo), 'utf8'), v2)
  assert.notEqual(ejecucion.status, 0)
  assert.match(ejecucion.stdout + ejecucion.stderr, /node sync\.cjs --actualizar-instalado/)
  assert.match(revision.stdout, /^viejo skills[\\/]ejemplo[\\/]SKILL\.md$/m)
})

test('un cambio nuevo se marca como propio y se copia al repo', (t) => {
  const nuevo = 'cambio local\n'
  const { repo, sync } = preparar(t, nuevo)
  const revision = sync('--check')
  assert.equal(revision.status, 0, revision.stderr)
  const ejecucion = sync()
  assert.equal(ejecucion.status, 0, ejecucion.stderr)
  assert.equal(fs.readFileSync(path.join(repo, archivo), 'utf8'), nuevo)
  assert.match(revision.stdout, /^propio skills[\\/]ejemplo[\\/]SKILL\.md$/m)
})

test('una diferencia exclusiva de CRLF se marca como igual', (t) => {
  const { sync } = preparar(t, v2.replaceAll('\n', '\r\n'))
  const r = sync('--check')
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /0 archivo\(s\) distintos/)
  // --check solo lista lo distinto: un archivo que difiere solo en CRLF no aparece
  assert.doesNotMatch(r.stdout, /skills[\\/]ejemplo[\\/]SKILL\.md/)
})

test('ignora los archivos dentro de una carpeta .git', (t) => {
  const { repo, instalado, sync } = preparar(t, v2)
  const ruta = 'skills/ejemplo/.git/config'
  escribir(instalado, ruta, 'metadatos\n')
  const revision = sync('--check')
  assert.equal(revision.status, 0, revision.stderr)
  const ejecucion = sync()
  assert.equal(ejecucion.status, 0, ejecucion.stderr)
  assert.equal(fs.existsSync(path.join(repo, ruta)), false)
  assert.doesNotMatch(revision.stdout, /ejemplo[\\/]\.git/)
})

test('--actualizar-instalado restaura solo los archivos viejos', (t) => {
  const { repo, instalado, sync } = preparar(t, v1)
  const otro = 'skills/ejemplo/notas.txt'
  escribir(repo, otro, 'referencia\n')
  escribir(instalado, otro, 'edición local\n')
  const r = sync('--actualizar-instalado')
  assert.equal(r.status, 0, r.stderr)
  assert.equal(fs.readFileSync(path.join(instalado, archivo), 'utf8'), v2)
  assert.equal(fs.readFileSync(path.join(repo, archivo), 'utf8'), v2)
  assert.equal(fs.readFileSync(path.join(instalado, otro), 'utf8'), 'edición local\n')
  assert.equal(fs.readFileSync(path.join(repo, otro), 'utf8'), 'referencia\n')
})

test('el hook avisa de FETCH_HEAD viejo o ausente y calla si es reciente', (t) => {
  const { repo, hook } = preparar(t, v2)
  const fetchHead = path.join(repo, '.git', 'FETCH_HEAD')
  const aviso = /^REFERENCIAS DE ORIGIN SIN FETCH \(haz git fetch .*\): .*herramientas\/claude-skills \(/m
  // En nube la carpeta de N-Coterminal no lleva espacio.
  fs.mkdirSync(path.join(repo, '..', '..', 'propios', 'N-Coterminal', '.git'), { recursive: true })
  const ausente = hook()
  assert.equal(ausente.status, 0, ausente.stderr)
  escribir(repo, '.git/FETCH_HEAD', '')
  const fecha = new Date(Date.now() - 30 * 60 * 60 * 1000)
  fs.utimesSync(fetchHead, fecha, fecha)
  const r = hook()
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /^REFERENCIAS DE ORIGIN SIN FETCH .*herramientas\/claude-skills \(1 d\)$/m)
  assert.match(ausente.stdout, aviso)
  assert.match(ausente.stdout, /propios\/N-Coterminal \(nunca\)/)
  const ahora = new Date()
  fs.utimesSync(fetchHead, ahora, ahora)
  const reciente = hook()
  assert.equal(reciente.status, 0, reciente.stderr)
  assert.doesNotMatch(reciente.stdout, aviso)
})

test('el hook cuenta archivos viejos sin modificar la instalación', (t) => {
  const { instalado, hook } = preparar(t, v1)
  const r = hook()
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /SKILLS DESACTUALIZADAS: 1 archivos de ~\/\.claude son versiones viejas del repo claude-skills; correr `node sync\.cjs --actualizar-instalado`/)
  assert.equal(fs.readFileSync(path.join(instalado, archivo), 'utf8'), v1)
})
