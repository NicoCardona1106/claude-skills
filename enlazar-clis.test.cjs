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

test('sin skills de Claude sale 2', (t) => {
  assert.match(montar(t).correr([], 2), /No existe.*skills/)
})

test('--quitar sin skills de Claude retira enlaces rotos y conserva los ajenos', (t) => {
  const { ruta, correr } = montar(t)
  const dir = ruta('.codex/skills')
  fs.mkdirSync(dir, { recursive: true })
  fs.mkdirSync(ruta('otra'))
  fs.symlinkSync(ruta('.claude/skills/uno'), path.join(dir, 'uno'), 'junction')
  fs.symlinkSync(ruta('otra'), path.join(dir, 'ajena'), 'junction')
  correr(['--quitar', '--aplicar'])
  assert.deepEqual(fs.readdirSync(dir), ['ajena'])
  assert.equal(fs.readlinkSync(path.join(dir, 'ajena')), ruta('otra'))
})

test('plan, API de sync, aplicación repetida y retirada selectiva', (t) => {
  const { ruta, foto, correr } = montar(t)
  const dir = ruta('.codex/skills')
  for (const d of ['.claude/skills/uno', 'plugin/skills/dos', '.codex/skills/uno', 'otra']) {
    fs.mkdirSync(ruta(d), { recursive: true })
    fs.writeFileSync(ruta(d + '/SKILL.md'), d)
  }
  fs.mkdirSync(ruta('.claude/plugins'))
  fs.writeFileSync(ruta('.claude/plugins/installed_plugins.json'), JSON.stringify({
    plugins: { 'ponytail@ponytail': [{ installPath: ruta('plugin') }] }
  }))
  const antes = foto()
  const plan = correr()
  assert.match(plan, /CLIs: 2 skills compartidas en 1 carpetas, 3 cambio\(s\) \(solo check\)$/)
  assert.equal(correr(['--check']), plan)
  assert.equal(correr(['-e', "require('./enlazar-clis.cjs').enlazar(true)"]), plan)
  assert.deepEqual(foto(), antes)
  assert.match(correr(['--aplicar']), /3 cambio\(s\)$/)
  for (const nombre of ['uno', 'dos']) assert.ok(fs.lstatSync(path.join(dir, nombre)).isSymbolicLink())
  const aplicada = foto()
  assert.match(correr(['-e', "require('./enlazar-clis.cjs').enlazar(false)"]), /0 cambio\(s\)$/)
  assert.match(correr(['--aplicar']), /0 cambio\(s\)$/)
  assert.deepEqual(foto(), aplicada)
  fs.symlinkSync(ruta('otra'), path.join(dir, 'ajena'), 'junction')
  fs.mkdirSync(path.join(dir, 'real'))
  const conAjenas = foto()
  assert.match(correr(['--quitar']), /2 cambio\(s\) \(solo check\)$/)
  assert.deepEqual(foto(), conAjenas)
  assert.match(correr(['--quitar', '--aplicar']), /2 cambio\(s\)$/)
  assert.deepEqual(fs.readdirSync(dir).sort(), ['ajena', 'real'])
  assert.deepEqual(foto().filter(([p]) => p.includes('skills-archivo')), aplicada.filter(([p]) => p.includes('skills-archivo')))
})

const skill = (dir) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'SKILL.md'), 'x') }

test('un destino que es la propia fuente (unión) no se archiva ni se enlaza a sí mismo', (t) => {
  const { ruta, foto, correr } = montar(t)
  skill(ruta('.claude/skills/uno'))
  fs.mkdirSync(ruta('.agents'))
  fs.symlinkSync(ruta('.claude/skills'), ruta('.agents/skills'), 'junction')
  const antes = foto()
  assert.match(correr(['--aplicar']), /misma carpeta que la fuente[\s\S]*0 carpetas, 0 cambio/)
  assert.match(correr(['--quitar', '--aplicar']), /0 cambio/)
  assert.deepEqual(foto(), antes)
})

test('una skill de Claude que apunta a la carpeta real de otro CLI no se archiva', (t) => {
  const { ruta, foto, correr } = montar(t)
  for (const nombre of ['uno', 'viaje']) {
    skill(ruta('.codex/skills/' + nombre))
    fs.mkdirSync(ruta('.claude/skills'), { recursive: true })
    fs.symlinkSync(ruta('.codex/skills/' + nombre), ruta('.claude/skills/' + nombre), 'junction')
  }
  const antes = foto()
  assert.match(correr(['--aplicar']), /0 cambio/)
  assert.deepEqual(foto(), antes)
})

test('archivar dos veces el mismo día no falla ni pisa la primera copia', (t) => {
  const { ruta, correr } = montar(t)
  const dir = ruta('.codex/skills/uno')
  skill(ruta('.claude/skills/uno'))
  for (const texto of ['primera', 'segunda', 'tercera']) {
    fs.rmSync(dir, { recursive: true, force: true })
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'SKILL.md'), texto)
    correr(['--aplicar'])
  }
  const arch = ruta('.codex/skills-archivo')
  assert.deepEqual(fs.readdirSync(arch).sort().map((n) => fs.readFileSync(path.join(arch, n, 'SKILL.md'), 'utf8')), ['primera', 'segunda', 'tercera'])
  assert.equal(fs.readFileSync(ruta('.claude/skills/uno/SKILL.md'), 'utf8'), 'x')
})
