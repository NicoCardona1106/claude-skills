#!/usr/bin/env node
// PostToolUse (Bash/PowerShell): tras un `git push` o un deploy de Vercel, recuerda cerrar SEMANA.md y la memoria
// del proyecto en el mismo paso. Con cualquier otro comando no hace nada.
let entrada = ''
process.stdin.on('data', (d) => { entrada += d })
process.stdin.on('end', () => {
  let cmd = ''
  try { cmd = JSON.parse(entrada).tool_input?.command || '' } catch { return }
  if (!/\bgit\s+push\b|\bvercel\b[^|;&]*\b(deploy|--prod)\b/.test(cmd)) return
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PostToolUse',
      additionalContext: 'Se publicó algo (push/deploy). En este mismo paso: chulear o actualizar la tarea en SEMANA.md, ' +
        'PROPONER el «## Estado actual (fecha)» del proyecto con el sha nuevo (node nc-memoria/herramientas/nc-memoria.cjs ' +
        'proponer --accion editar, o la skill cosecha). Nunca editar directo la carpeta memory de Claude (es nc-memoria/hechos/legado) ' +
        'ni MEMORY.md, que se genera solo (reglas estado-actual-reemplazar-no-apilar y memoria-claude-es-legado).',
    },
  }))
})
