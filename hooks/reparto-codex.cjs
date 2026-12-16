#!/usr/bin/env node
// PreToolUse/Agent: un subagente de Claude que CONSTRUYE recibe el recordatorio de la tabla de reparto salvo que el
// encargo diga por qué no va a Codex. AVISA, no bloquea: la llamada sigue su curso (sin permissionDecision, así que
// los permisos normales no cambian) y el recordatorio llega como contexto adicional junto al resultado de la tool.
// Nicolas 24-sep y 7-nov: «nunca usas Codex»; 22-nov: «endurecer la regla»; 23-nov: «dividir para optimizar, no todo
// a Codex; sin cuota o con varias cosas, abres tú; prioriza la calidad sin errores». 2026-12: pasó de bloquear a avisar
// (informe de la bóveda: una delegación forzada es el patrón 6 de Anthropic, +55 % de costo en su benchmark).
// Silenciarlo: escribir «SIN-CODEX: <motivo>» en el prompt.
const AVISO =
  'REPARTO (Nicolas, 23-nov: dividir para optimizar, la calidad primero): ¿esto es mecánico con contrato y Codex ' +
  'tiene cuota? Entonces va a Codex (`codex exec -s workspace-write -C <worktree en temporales/>`); la investigación ' +
  'web va a agy. Si va a un subagente de Claude, escribe «SIN-CODEX: <motivo>» en el prompt: criterio, ' +
  'dinero/seguridad, texto de cliente, Flutter en Windows, skills, Codex sin cuota o caído, o piezas en paralelo ' +
  '(la otra parte ya va a Codex).'
// Lecturas, revisiones e investigación son de Claude/agy por diseño; Codex ya es Codex; fork es el propio director.
const LIBRES = ['Explore', 'revisor', 'auditor-tells', 'verificador-visual', 'web-fetch', 'claude-code-guide', 'Plan', 'fork', 'codex:codex-rescue']

// Devuelve el JSON de salida del hook, o null si no hay nada que decir.
function decidir(entrada) {
  let tipo = ''
  let prompt = ''
  try {
    const ti = JSON.parse(entrada).tool_input || {}
    tipo = ti.subagent_type || 'general-purpose'
    prompt = ti.prompt || ''
  } catch { return null }
  if (LIBRES.includes(tipo)) return null
  if (/SIN-CODEX:\s*\S/.test(prompt)) return null
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: AVISO } }
}

module.exports = { decidir }

if (require.main === module) {
  let entrada = ''
  process.stdin.on('data', (d) => (entrada += d)).on('end', () => {
    const salida = decidir(entrada)
    if (salida) console.log(JSON.stringify(salida))
  })
}
