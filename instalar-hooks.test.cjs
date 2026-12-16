const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawnSync } = require('child_process')

function montar(t) {
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'g7-'))
  t.after(() => fs.rmSync(casa, { recursive: true, force: true }))
  const ruta = (p) => path.join(casa, p)
  const foto = () => fs.readdirSync(casa, { recursive: true }).sort().map((p) => {
    const f = ruta(p), st = fs.lstatSync(f)
    return [p, st.mtimeMs, st.isSymbolicLink() ? fs.readlinkSync(f) : st.isFile() && fs.readFileSync(f)]
  })
  const correr = (argv = [], codigo = 0) => {
    const args = argv[0] === '-e' ? argv : [__filename.replace('.test.cjs', '.cjs'), ...argv]
    const salida = ruta('salida.log')
    const fd = fs.openSync(salida, 'w')
    try {
      const r = spawnSync(process.execPath, args, { cwd: __dirname, stdio: ['ignore', fd, fd],
        env: { ...process.env, HOME: casa, USERPROFILE: casa } })
      if (r.error) throw r.error
      const texto = fs.readFileSync(salida, 'utf8').trim()
      assert.equal(r.status, codigo, texto)
      return texto
    } finally {
      fs.closeSync(fd)
      fs.unlinkSync(salida)
    }
  }
  return { casa, ruta, foto, correr }
}

test('banderas inválidas muestran el uso y salen 2', (t) => {
  const { correr } = montar(t)
  for (const args of [['--otra'], ['--aplicar', '--check']]) assert.match(correr(args, 2), /uso:/)
})

test('plan, BOM, respaldos únicos y retirada sin borrar registros ajenos', (t) => {
  const { ruta, foto, correr } = montar(t)
  const archivo = ruta('.claude/settings.json')
  fs.mkdirSync(ruta('.claude'))
  const ajeno = { command: 'node mi-bienvenida.cjs /datos/bienvenida.cjs' }
  const original = '\uFEFF' + JSON.stringify({ idioma: 'es', hooks: {
    SessionStart: [{ hooks: [ajeno, { command: 'node "C:\\ruta vieja\\bienvenida.cjs"' }] }]
  } })
  fs.writeFileSync(archivo, original)
  const antes = foto()
  const plan = correr()
  assert.match(plan, /hooks: 5 cambio\(s\) \(solo check\)$/)
  assert.equal(correr(['--check']), plan)
  assert.deepEqual(foto(), antes)
  assert.match(correr(['--aplicar']), /hooks: 5 cambio\(s\)$/)
  const aplicada = foto()
  const leer = (p) => fs.readFileSync(p, 'utf8')
  const instalado = leer(archivo)
  assert.ok(instalado.startsWith('\uFEFF'))
  assert.match(correr(['--aplicar']), /hooks: 0 cambio\(s\)$/)
  assert.match(correr(['--quitar']), /hooks: 4 cambio\(s\) \(solo check\)$/)
  assert.deepEqual(foto(), aplicada)
  const quitar = ['--quitar', '--aplicar']
  assert.match(correr(quitar), /hooks: 4 cambio\(s\)$/)
  assert.deepEqual(JSON.parse(leer(archivo).slice(1)), { idioma: 'es', hooks: {
    SessionStart: [{ hooks: [ajeno] }]
  } })
  const base = archivo + '.antes-instalar-hooks'
  const fechas = () => fs.readdirSync(ruta('.claude')).filter((p) => p.startsWith(path.basename(base) + '.'))
  assert.equal(leer(base), original)
  assert.equal(fechas().length, 1)
  assert.equal(leer(ruta('.claude/' + fechas()[0])), instalado)
  fs.writeFileSync(archivo, instalado)
  correr(quitar)
  assert.equal(fechas().length, 1)
  assert.equal(leer(base), original)
})

test('--quitar distingue rutas sin comillas con espacios y nombres parecidos', (t) => {
  const { ruta, correr } = montar(t)
  const archivo = ruta('.claude/settings.json')
  fs.mkdirSync(ruta('.claude'))
  const ajeno = { command: 'node C:\\ruta vieja\\mi-bienvenida.cjs' }
  const propio = { command: 'node C:\\ruta vieja\\bienvenida.cjs' }
  fs.writeFileSync(archivo, JSON.stringify({ hooks: { SessionStart: [{ hooks: [ajeno, propio] }] } }))
  correr(['--quitar', '--aplicar'])
  assert.deepEqual(JSON.parse(fs.readFileSync(archivo, 'utf8')).hooks, { SessionStart: [{ hooks: [ajeno] }] })
})

test('la API admite una casa sin settings previos', (t) => {
  const { casa, ruta } = montar(t)
  require('./instalar-hooks.cjs').instalarHooks({ casa, aplicar: true })
  assert.deepEqual(fs.readdirSync(ruta('.claude')), ['settings.json'])
})
