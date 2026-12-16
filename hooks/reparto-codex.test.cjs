// Prueba de reparto-codex.cjs: node hooks/reparto-codex.test.cjs
// Alimenta el hook como lo hace Claude Code (JSON por stdin) y mira la salida real del proceso.
'use strict'
const assert = require('assert')
const path = require('path')
const { spawnSync } = require('child_process')

const hook = path.join(__dirname, 'reparto-codex.cjs')
const correr = (tool_input) => {
  const r = spawnSync(process.execPath, [hook], { input: JSON.stringify({ tool_name: 'Agent', tool_input }), encoding: 'utf8' })
  assert.strictEqual(r.status, 0, 'el hook nunca debe salir con error')
  return r.stdout.trim() ? JSON.parse(r.stdout) : null
}

// Agent sin SIN-CODEX: NO bloquea (ni decide permisos) y SÍ avisa.
const aviso = correr({ subagent_type: 'implementador', prompt: 'Construye el módulo X' })
assert.ok(aviso, 'debe avisar')
const o = aviso.hookSpecificOutput
assert.strictEqual(o.hookEventName, 'PreToolUse')
assert.strictEqual(o.permissionDecision, undefined, 'no debe tomar decisión de permiso')
assert.match(o.additionalContext, /REPARTO/)
assert.match(o.additionalContext, /SIN-CODEX/)
assert.strictEqual(aviso.decision, undefined)

// Sin subagent_type cuenta como general-purpose.
assert.ok(correr({ prompt: 'haz algo' }))

// Con SIN-CODEX: <motivo>, calla.
assert.strictEqual(correr({ subagent_type: 'implementador', prompt: 'SIN-CODEX: texto de cliente\nRedacta' }), null)
// «SIN-CODEX:» sin motivo no cuenta.
assert.ok(correr({ subagent_type: 'implementador', prompt: 'SIN-CODEX:   ' }))
// Tipos libres calla.
assert.strictEqual(correr({ subagent_type: 'Explore', prompt: 'lee' }), null)
// Entrada rota: calla y no falla.
const rota = spawnSync(process.execPath, [hook], { input: 'no es json', encoding: 'utf8' })
assert.strictEqual(rota.status, 0)
assert.strictEqual(rota.stdout.trim(), '')

console.log('reparto-codex: ok')
