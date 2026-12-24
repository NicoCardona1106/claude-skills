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
    SessionStart: [{ hooks: [ajeno, { command: 'node "C:\\ruta vieja\\claude-skills\\hooks\\bienvenida.cjs"' }] }]
  } })
  fs.writeFileSync(archivo, original)
  const antes = foto()
  const plan = correr()
  assert.match(plan, /hooks: 4 cambio\(s\) \(solo check\)$/)
  assert.equal(correr(['--check']), plan)
  assert.deepEqual(foto(), antes)
  assert.match(correr(['--aplicar']), /hooks: 4 cambio\(s\)$/)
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
  const propio = { command: 'node C:\\ruta vieja\\claude-skills\\hooks\\bienvenida.cjs' }
  fs.writeFileSync(archivo, JSON.stringify({ hooks: { SessionStart: [{ hooks: [ajeno, propio] }] } }))
  correr(['--quitar', '--aplicar'])
  assert.deepEqual(JSON.parse(fs.readFileSync(archivo, 'utf8')).hooks, { SessionStart: [{ hooks: [ajeno] }] })
})

test('la API admite una casa sin settings previos', (t) => {
  const { casa, ruta } = montar(t)
  require('./instalar-hooks.cjs').instalarHooks({ casa, aplicar: true })
  assert.deepEqual(fs.readdirSync(ruta('.claude')), ['settings.json'])
})

test('el mismo nombre en otra carpeta es ajeno: ni --aplicar ni --quitar lo tocan', (t) => {
  const { ruta, correr } = montar(t)
  const archivo = ruta('.claude/settings.json')
  fs.mkdirSync(ruta('.claude'))
  const ajenos = [
    'node "D:/otro proyecto/recordar-memoria.cjs"',
    'node D:/otro-claude-skills/hooks/recordar-memoria.cjs',
    'node C:/otro proyecto/aviso.cjs C:/x/.claude/hooks/recordar-memoria.cjs',
  ].map((command) => ({ command }))
  const propios = [
    'node "C:/u/.claude/hooks/recordar-memoria.cjs"',
    'node ~/.claude/hooks/recordar-memoria.cjs',
    'node C:\\José Pérez\\claude-skills\\hooks\\recordar-memoria.cjs',
  ].map((command) => ({ command }))
  const poner = () => fs.writeFileSync(archivo, JSON.stringify({ hooks: { Stop: [{ hooks: [...ajenos, ...propios] }] } }))
  const stop = () => JSON.parse(fs.readFileSync(archivo, 'utf8')).hooks.Stop
  poner(); correr(['--quitar', '--aplicar'])
  assert.deepEqual(stop(), [{ hooks: ajenos }])
  poner(); correr(['--aplicar'])
  assert.deepEqual(stop(), [{ hooks: [...ajenos, ...propios] }]) // Stop no es evento del repo
  fs.writeFileSync(archivo, JSON.stringify({ hooks: { PostToolUse: [{ hooks: ajenos }] } }))
  correr(['--aplicar'])
  assert.deepEqual(JSON.parse(fs.readFileSync(archivo, 'utf8')).hooks.PostToolUse[0], { hooks: ajenos })
})

test('reconoce el hook con variables delante: no lo duplica y --quitar lo retira', (t) => {
  const { ruta, correr } = montar(t)
  const archivo = ruta('.claude/settings.json')
  fs.mkdirSync(ruta('.claude'))
  const grupo = { hooks: [{ command: 'NC_X=1 B="dos palabras" node C:/v/claude-skills/hooks/bienvenida.cjs' }] }
  fs.writeFileSync(archivo, JSON.stringify({ hooks: { SessionStart: [grupo] } }))
  assert.match(correr(['--aplicar']), /pone SessionStart\/\*: NC_X=1/)
  assert.equal(fs.readFileSync(archivo, 'utf8').match(/bienvenida\.cjs/g).length, 1)
  fs.writeFileSync(archivo, JSON.stringify({ hooks: { SessionStart: [grupo] } }))
  correr(['--quitar', '--aplicar'])
  assert.deepEqual(JSON.parse(fs.readFileSync(archivo, 'utf8')).hooks, {})
})

test('si no se puede reemplazar settings.json, no queda el .tmp', (t) => {
  const { casa, ruta } = montar(t)
  fs.mkdirSync(ruta('.claude'))
  fs.writeFileSync(ruta('.claude/settings.json'), '{}')
  t.mock.method(fs, 'renameSync', () => { throw new Error('EPERM simulado') })
  assert.throws(() => require('./instalar-hooks.cjs').instalarHooks({ casa, aplicar: true }), /EPERM simulado/)
  assert.deepEqual(fs.readdirSync(ruta('.claude')).sort(), ['settings.json', 'settings.json.antes-instalar-hooks'])
})

const propia = (archivo) => `"${path.join(__dirname, 'hooks', archivo).replace(/\\/g, '/')}"`

test('--aplicar no toca un hook que ya apunta a este clon, con sus variables, argumentos y timeout', (t) => {
  const { ruta, correr } = montar(t)
  const archivo = ruta('.claude/settings.json')
  fs.mkdirSync(ruta('.claude'))
  const mio = { type: 'command', command: `NC_X=1 node ${propia('bienvenida.cjs')} --corto`, timeout: 99 }
  fs.writeFileSync(archivo, JSON.stringify({ hooks: { SessionStart: [{ matcher: 'startup', hooks: [mio] }] } }))
  assert.match(correr(['--aplicar']), /hooks: 3 cambio\(s\)$/)
  assert.deepEqual(JSON.parse(fs.readFileSync(archivo, 'utf8')).hooks.SessionStart[0], { matcher: 'startup', hooks: [mio] })
})

test('--aplicar cambia solo la ruta vieja y el plan muestra el comando que quita y el que pone', (t) => {
  const { ruta, correr } = montar(t)
  const archivo = ruta('.claude/settings.json')
  fs.mkdirSync(ruta('.claude'))
  for (const [antes, despues] of [
    ['NC_X="a b" node "C:/viejo/claude-skills/hooks/bienvenida.cjs" --corto 2', `NC_X="a b" node ${propia('bienvenida.cjs')} --corto 2`],
    ['node --no-warnings C:\\ruta  vieja\\claude-skills\\hooks\\bienvenida.cjs --x', `node --no-warnings ${propia('bienvenida.cjs')} --x`],
  ]) {
    const grupo = { matcher: 'startup', hooks: [{ type: 'command', command: antes, timeout: 99 }] }
    fs.writeFileSync(archivo, JSON.stringify({ hooks: { SessionStart: [grupo] } }))
    const plan = correr()
    assert.ok(plan.includes(`quita SessionStart/startup: ${antes}\npone SessionStart/startup: ${despues}\n`), plan)
    correr(['--aplicar'])
    const [primero] = JSON.parse(fs.readFileSync(archivo, 'utf8')).hooks.SessionStart
    assert.deepEqual(primero, { matcher: 'startup', hooks: [{ type: 'command', command: despues, timeout: 99 }] })
    assert.match(correr(['--aplicar']), /hooks: 0 cambio/)
  }
})

test('--aplicar retira el registro viejo si el mismo matcher ya corre desde este clon', (t) => {
  const { ruta, correr } = montar(t)
  const archivo = ruta('.claude/settings.json')
  fs.mkdirSync(ruta('.claude'))
  const aqui = { command: `node ${propia('bienvenida.cjs')}` }, viejo = { command: 'node C:/v/claude-skills/hooks/bienvenida.cjs' }
  fs.writeFileSync(archivo, JSON.stringify({ hooks: { SessionStart: [{ matcher: 'startup', hooks: [viejo, aqui] }] } }))
  assert.ok(correr(['--aplicar']).includes(`quita SessionStart/startup: ${viejo.command}`))
  assert.deepEqual(JSON.parse(fs.readFileSync(archivo, 'utf8')).hooks.SessionStart[0].hooks, [aqui])
})
