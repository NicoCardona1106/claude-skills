---
name: auditoria-prompts
description: Audita las instrucciones que Claude carga (CLAUDE.md, skills, agentes, hooks que inyectan texto) contra los nueve patrones que hacen trabajar peor a los modelos actuales, apoyándose en /doctor prompt-audit, /skill-doctor y /status. Propone una tabla seguro / modelo viejo / dudoso y solo aplica lo que Nicolas apruebe, en una rama. Usar cuando Nicolas diga 'audita los prompts', 'limpia las skills', 'auditoría de prompts', '/auditoria-prompts', o cuando el error de autocompactación culpe al CLAUDE.md.
---

# Auditoría de prompts

La estructura que ayudaba a un modelo viejo puede frenar al de hoy: cada regla compite con las demás por
atención y se paga en cada turno. La meta es que lo que queda en CLAUDE.md, skills y agentes diga la meta, el
porqué y cuándo aplica, sin perder ninguna aprobación ni ningún paso cuyo orden importe.

## 1. Rama y diagnóstico (solo lectura)

- Trabajar en un worktree de `temporales/` con rama propia (`skills/auditoria-<tema>`); la rama base es la copia
  de «antes de auditar».
- Comandos incluidos en Claude Code que dan el diagnóstico; Nicolas los escribe si no se pueden invocar desde aquí:
  - `/status`: archivos de agentes, skills y hooks rotos, permisos ignorados, matchers que nunca coinciden.
  - `/doctor` (alias `/checkup`): skills, plugins y MCP sin usar con su costo en contexto, hooks lentos.
  - `/skill-doctor`: cuánto contexto gasta cada skill y cuánto se usa.
  - `/doctor prompt-audit [ruta]`: reglas para modelos viejos, rutas o comandos que ya no existen y archivos
    que se contradicen. No edita nada. Corre a través de la skill incluida `claude-api`: si está apagada en
    `skillOverrides` o `disableBundledSkills`, no responde.
- Cero usos en el último mes no quiere decir que sobre: una skill trimestral (despliegues, cierres de año) puede
  valer igual. Ante la duda se apaga, no se borra.

## 2. Revisar contra los nueve patrones

| Patrón | Señal en el texto | Reescritura |
|---|---|---|
| 1. Ritual de verificación | «vuelve a abrir y confirma», «revisa dos veces» | criterio de terminado: «listo cuando `npm test` sale en verde y `git status` queda limpio» |
| 2. Revisión en cada paso | revisor después de cada llamada o etapa | una revisión de la obra terminada contra criterios claros |
| 3. Andamio de razonamiento | «piensa paso a paso en `<brainstorm>`» | quitarlo; si sale superficial, subir `/effort` |
| 4. Proceso fijo | pasos para todos los casos sin que el orden importe | la meta y el criterio; «iguala el estilo del código que lo rodea» |
| 5. Herramienta estrecha | «usa solo X con estos campos» para coordinar | herramientas generales (terminal, git, una tabla) y qué debe quedar coordinado |
| 6. Delegación obligatoria | «siempre delega a…» | el especialista se ofrece: «`revisor` sirve para diffs grandes o que tocan seguridad; llámalo si el cambio lo amerita» |
| 7. Presupuesto de tokens chico | «tienes N tokens, sé breve» con N de más corto | el límite real, y qué paradas evitar |
| 8. Sin noción del tiempo | «hazlo rápido» | el tiempo disponible: «queda una hora antes de que Nicolas se desconecte; el informe debe estar escrito diez minutos antes» |
| 9. Refuerzos | IMPORTANTE, NUNCA, MAYÚSCULAS | la consecuencia que justifica la regla: «pregunta antes de un `DROP` en la base de un cliente: ese dato no se recupera» |

Además, lo propio de este repo: fechas o historia dentro de una regla (va en el commit, no en la regla), rutas de
otro equipo, reglas repetidas en dos skills que se desincronizan, y texto que Claude podría deducir del código.

## 3. Lo que se queda aunque parezca patrón

- Las aprobaciones de Nicolas: commit, push, merge, borrar, publicar, pagar, revocar credenciales.
- Los pasos con orden: despliegues, migraciones, instaladores, cuarentena de paquetes.
- Las herramientas restringidas a propósito (agentes de solo lectura como `revisor` o `auditor-tells`) y los topes
  duros que sirven de red (cuota, tiempo de los vigías).
- Privacidad y seguridad (correo fuera de las peticiones, secretos fuera del chat).
- Si Claude se detiene antes de tiempo, se nombran las paradas a evitar; no se quitan aprobaciones.

## 4. Proponer y esperar

Una tabla agrupada; no se edita nada antes del sí de Nicolas:

| Grupo | Qué entra | Cómo se aplica |
|---|---|---|
| Seguro | rutas o comandos que no existen, duplicados, contradicciones | antes y después en bloque, con un sí |
| Modelo viejo | patrones 1-9 | una por una, con su sí |
| Dudoso | cualquier cosa que roce la sección 3 | solo se explica |

Por hallazgo: archivo y línea, patrón, cita corta, reescritura propuesta y el porqué en una línea. Una skill que
otra rama está editando se anota y se deja para después de esa fusión.

## 5. Aplicar y medir

- Un commit por skill o archivo, mensaje en español; las skills de terceros no se editan en su lugar.
- Los porcentajes de ahorro publicados vienen de benchmarks con patrones plantados: no son los nuestros. Si el
  cambio es grande, medir: 3 tareas repetibles con su criterio de «bien hecho», corridas en sesiones nuevas antes
  y después, anotando si quedó bien, cuántas vueltas tomó y el uso gastado.
- Volver a correr esta auditoría al cambiar de modelo por defecto o cuando el aviso de autocompactación nombre los
  archivos de instrucciones.

## Entrega

Tabla de hallazgos, lo aplicado con sus commits (sha de `git log`), lo que quedó pendiente de otra rama y, si se
midió, la tabla antes/después.

---

Patrones del post «Unhobbling agent harnesses» (blog de Claude) y de la guía de /doctor prompt-audit de Enrique
Rocha (@soyenriquerocha), adaptados al flujo de Nicolas.

© 2026 Nicolas Cardona Carrillo. Licencia CC BY 4.0:
puede usarse y adaptarse conservando este crédito.
Origen: https://github.com/NicoCardona1106/claude-skills
