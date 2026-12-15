---
name: juicio
description: "Juicio de ideas con 4 jueces en paralelo (Creyente, Escéptico, Ingeniero, Inversionista) y el director como Juez que verifica y dicta veredicto. Usar con '/juicio', 'haz un juicio', 'ponle juicio a esta idea', 'consejo', '¿esto tiene sentido?' o 'evalúa estas ideas'."
---

# Juicio de ideas

Antes de gastar horas en una idea, se la somete a 4 jueces con sesgos opuestos y el director
(Claude Opus) dicta el veredicto. Formato "consejo de 4 roles" visto en IG; aquí es un flujo
propio, sin nada copiado. Se juzga lo que ya se tiene: una idea que duplica algo existente se
dice así.

## Variante ligera

Si la idea es UNA y pequeña: solo Creyente + Escéptico + Juez (pasos 1, 2 sin Ingeniero ni
Inversionista, 4 y 5). Nada de Codex ni agy.

## Paso 1: armar el expediente

Crear `$HOME/Desktop/nc-workspace/temporales/juicio-<tema>/expediente.md` (en nube,
`~/nc-workspace/temporales/…`) con:

1. **Ideas numeradas**, cada una en 2-4 líneas y con su fuente.
2. **Lo que Nicolas YA tiene**: el índice de memoria (`MEMORY.md`, que llega cargado al iniciar
   la sesión) y las notas de nc-memoria de los proyectos que toquen las ideas. Incluir estado
   real, no supuesto.
3. **Formato de respuesta** de cada juez, por idea:
   - Veredicto de su escala + 2-4 líneas con números cuando haya; sin relleno; si duplica algo
     existente, decirlo.
   - **Criterios con puntaje:** 3-5 criterios de su propio enfoque, cada uno de 0 a 3 según cuánto
     sostiene la idea, también para el Escéptico (alto = la idea resiste): 0 = evidencia en
     contra, 1 = supuesto sin indicios, 2 = supuesto con indicios, 3 = dato verificable. Va
     marcado `dato` o `supuesto` y con una línea de porqué; solo un `dato` llega a 3.
     Así queda separado lo que se sabe de lo que se cree, y el Juez sabe qué verificar.
   - **Lo que tendría que ser verdad:** 3 cosas que tendrían que cumplirse para que la idea
     funcione. Cada una con la prueba más barata para saberlo (qué se hace y cuánto cuesta en
     tiempo o dinero, en una semana o menos) y el resultado que contaría como «sí».

El expediente lleva hechos con su fuente, sin adjetivos y sin la opinión de Nicolas: los jueces
no ven la conversación y no deben saber qué respuesta se espera.

## Paso 2: lanzar los jueces EN PARALELO (un solo mensaje)

Cada juez recibe la ruta del expediente y su escala. Ninguno edita archivos.

| Juez | Quién | Escala | Enfoque |
|---|---|---|---|
| Creyente | subagente Sonnet | FUERTE / VIABLE / NO LA DEFIENDO | La mejor versión de la idea y por qué funcionaría |
| Escéptico | subagente Opus, sin editar | MATAR / DEBILITAR / RESISTE | Dónde se rompe, qué se asumió sin probar |
| Ingeniero | Codex, solo lectura | FÁCIL / MEDIO / DIFÍCIL / NO VIABLE + horas | Costo real de construirla sobre lo existente |
| Inversionista | agy, con web | INVIERTO / TAL VEZ / NO INVIERTO | Retorno y precios; verifica hechos en la web y cita fuente específica |

Codex y agy se llaman con el delegador (no en cadena; agy y Codex tardan minutos). `$HOME` entre
comillas dobles se expande igual en Git Bash y en PowerShell, así que sirve en el PC y en el
portátil. En nube la ruta es `~/nc-workspace/propios/N-Coterminal/herramientas/delegar.cjs`:

```
node "$HOME/Desktop/nc-workspace/propios/N Coterminal/herramientas/delegar.cjs" codex "<tarea>" --de=claude
node "$HOME/Desktop/nc-workspace/propios/N Coterminal/herramientas/delegar.cjs" agy "<tarea>" --de=claude
```

La tarea incluye: ruta del expediente, el rol, la escala y "solo lectura, no edites nada".
Lanzarlos en segundo plano para que corran a la vez que los subagentes.

## Paso 3: comprobar que arrancaron

Codex y agy fallan en silencio: verificar proceso vivo (`Get-Process` o el log de la salida en
segundo plano) y reportar la evidencia. Si uno no arrancó, relanzar una vez; si falla otra vez,
seguir sin él y decirlo en el veredicto.

## Paso 4: el director es el Juez

Los jueces opinan, el Juez decide. Antes de dictar:

- Verificar las afirmaciones que deciden (permisos, precios, límites, "ya existe X") contra la
  memoria de Nicolas o la fuente primaria. Un dato sin fuente específica no cuenta.
- Corregir a los jueces cuando se equivoquen; el consenso no es evidencia.
- Recordar que Nicolas usa suscripción: cuenta la cuota, no el $/MTok.

Escribir `veredicto.md` en la misma carpeta:

1. Tabla `idea | Creyente | Escéptico | Ingeniero | Inversionista | VEREDICTO`. Cada celda de
   juez lleva su etiqueta, su puntaje y cuántos de esos puntos vienen de criterios `dato`
   (`RESISTE · 7/12 (2 de dato)`),
   y el veredicto final va en negrita:
   **ADOPTAR / PROBAR / POSTERGAR / DESCARTAR**, con una condición corta si aplica (bloqueos,
   "primero X").
2. Sección **Correcciones del juez a los jueces**: cada error detectado y qué era lo cierto.
3. Sección **Desacuerdos tal cual**: dónde no coincidieron los jueces y quién dijo qué. No se
   promedian ni se suavizan: un desacuerdo escondido es justo el riesgo que nadie vuelve a mirar.
4. Sección **La prueba de esta semana**: una sola: la más barata de las que propusieron los
   jueces para la idea en ADOPTAR o PROBAR con más riesgo sin probar (si ninguna queda en
   ADOPTAR o PROBAR, se escribe «sin prueba esta semana»), con su línea de éxito escrita antes de
   hacerla («si de 30 personas que la ven, 3 dejan anticipo, sigue»). El umbral se fija antes
   para que nadie lo mueva después y la idea pase sin merecerlo.

## Paso 5: recordar y convertir en tareas

- Proponer el veredicto en nc-memoria (en el proyecto, o como decisión general si es
  transversal) para que no se vuelva a juzgar lo mismo.
- Proponer las tareas resultantes (solo ADOPTAR y PROBAR) para `SEMANA.md`. NO escribirlas sin
  permiso de Nicolas.
- Resumen final corto: la tabla, la prueba de esta semana y las tareas propuestas.

---

Criterios marcados dato/supuesto, «lo que tendría que ser verdad», desacuerdos sin promediar y
la prueba con su línea de éxito previa: ideas adaptadas de founder-architect
(soyenriquerocha, MIT) — https://github.com/soyenriquerocha/founder-architect

© 2026 Nicolas Cardona Carrillo. Licencia CC BY 4.0:
puede usarse y adaptarse conservando este crédito.
Origen: https://github.com/NicoCardona1106/claude-skills
