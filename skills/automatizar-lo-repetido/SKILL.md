---
name: automatizar-lo-repetido
description: Encuentra las tareas que se repiten en un proyecto o en las sesiones de Nicolas y convierte las mecánicas en herramientas que corren en su PC (scripts en el lenguaje que ya usa el repo). Primero inventario y preguntas, luego Nicolas elige, después se construye con su prueba. Usar cuando Nicolas diga 'automatiza lo repetido', 'deja de hacer a mano', 'qué podemos volver script', '/automatizar-lo-repetido', o al notar que la misma secuencia de comandos se hizo varias veces en la sesión.
---

# Automatizar lo repetido

Idea tomada de un prompt de Enrique Rocha (@soyenriquerocha), adaptada al flujo de Nicolas. Objetivo: que lo
mecánico deje de hacerse a mano, sin convertir en script lo que necesita criterio.

## Paso 1 · Mirar antes de proponer (solo lectura)
- Lee el `CLAUDE.md`, `README`, `SEMANA.md` y las carpetas de scripts que ya existan (`herramientas/`, `scripts/`,
  `bin/`). Reusa lo que haya antes de proponer algo nuevo.
- Fíjate en qué tipo de archivos hay (hojas, PDF, imágenes, texto, código) y en qué lenguaje ya está el repo
  (Node/TypeScript, Python, PowerShell, bash). La herramienta nueva va en ese mismo lenguaje.
- Busca repeticiones en: resúmenes de sesión (`nc-memoria/hechos/sesiones/`), SEMANA, el historial de la sesión
  actual y los comandos que Nicolas pega en Termius.

## Paso 2 · Inventario (y esperar)
Enseña una tabla y para ahí:

| Tarea | Cada cuánto pasa | Parte mecánica | Parte que necesita criterio | ¿Conviene herramienta? |
|---|---|---|---|---|

- Marca «sí» solo cuando los pasos son siempre los mismos y el resultado se puede comprobar.
- Si algo necesita juicio (decidir, redactar para un cliente, aprobar), déjalo con Nicolas y dilo.
- Haz hasta tres preguntas sobre su forma de trabajar si te falta contexto.
- **Espera a que Nicolas elija cuáles construir.** No construyas nada antes.

## Paso 3 · Construir lo elegido
- Una herramienta por tarea, con nombre claro y uso en la primera línea (`# Uso: ...`).
- Modo seco (`-n` o `--seco`) si toca archivos, red o servidores; nada destructivo sin confirmación. El original nunca se
  sobrescribe: la salida va a un archivo o carpeta nueva.
- Imprime un resumen corto (qué hizo, cuántos elementos, qué falló), no los datos: lo que imprime es lo que Claude vuelve a
  leer y pagar, así que una herramienta que suelta mil filas pierde el ahorro.
- Sin secretos en el código ni en la salida. Rutas que sirvan en Windows y en Linux si la tarea corre en los dos.
- Deja una prueba ejecutable que falle si la herramienta se rompe (regla `pruebas-que-no-prueban`).
- Lo mecánico y largo se delega a Codex con contrato (skill `orquesta`); el director revisa antes de fusionar.

## Paso 4 · Dejarlo usable
- Anota en el `README` o la `GUIA` del repo cómo se usa, y en SEMANA qué tarea dejó de hacerse a mano.
- Deja una línea en el `CLAUDE.md` del repo: «para X, corre `herramientas/...`; no hace falta leer su código». Sin esa línea
  la sesión siguiente no sabe que existe y vuelve a hacerlo a mano.
- Si la herramienta reemplaza un paso de una skill o guía, actualiza esa skill o guía en el mismo cambio.

---
© 2026 Nicolas Cardona Carrillo. Licencia CC BY 4.0:
puede usarse y adaptarse conservando este crédito.
Origen: https://github.com/NicoCardona1106/claude-skills
