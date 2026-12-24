---
name: viaje
description: "Protocolo para trabajar en los proyectos de Nicolas desde un equipo secundario (portátil de viaje): qué llevar antes de salir, cómo poner el equipo como el PC con nc-equipo (doctor, plan, aplicar, llevar), cómo mantener RETORNO.md vivo durante el viaje y cómo cerrar al volver sin perder ni mezclar memoria. Usar cuando Nicolas diga 'me voy de viaje', 'voy a trabajar desde el portátil', '/viaje' o 'volví del viaje'."
---

# viaje — protocolo de equipo secundario

Basado en el viaje real del 2 al 5 de septiembre de 2026: se salió con
`MEMORIA-VIAJE.md` ya escrito, se alimentó `RETORNO.md` en cada cambio del
portátil (con verificación por paso), y al volver se ejecutó `RETORNO.md` en
orden marcando `[x]`. Esta skill es ese protocolo, generalizado.

## Antes de salir (PC principal)

Checklist — cada punto se marca solo si se verificó, no por darlo por hecho:

1. **Escribir `MEMORIA-VIAJE.md`** con lo que el portátil NO va a tener: la
   memoria persistente de Claude Code y los `PLAN.md`/`SEMANA.md` de cada
   repo. Resumen portable: agenda, proyectos con su estado real, reglas de
   trabajo, referencias rápidas. Verificación: releerlo y confirmar que
   alcanza para arrancar una sesión sin el PC — si hay que adivinar algo, falta.
2. **Push de todos los repos** que se vayan a tocar. Verificación:
   `git status` limpio y `git log origin/<rama> -1` = `git log -1` en cada uno.
3. **Lista de clones** a llevar (o clonar allá) y de qué skills, `agents/` y
   servidores MCP hacen falta para esos repos — no llevar lo que no se va a usar.
4. **Exportar la config de N-Coterminal**: ⚙ Ajustes → "Llevar a otro PC" →
   Exportar, y llevar también `dist-app/N-Coterminal-Setup.exe` para instalar
   el panel en el portátil sin clonar el repo. Verificación: el archivo
   exportado existe y el `Setup.exe` corre en el portátil sin pedir re-sembrar
   la config al primer arranque.
5. **`nc-equipo llevar` en el PC**: lista, con su ruta, lo que no viaja por
   git (token de Milo, `.nc-toque`, datos de N-Coterminal v0.2) y dice si
   existe, sin mostrar su contenido. Lo que se lleve va por un medio seguro,
   nunca por el chat ni por git.

## En el portátil

El equipo se pone como el PC con `nc-equipo` (nc-herramientas, `equipo/nc-equipo.cjs`): un solo comando dice qué
falta y llama al instalador de cada dueño. Nada se copia ni se enlaza a mano.

1. En la carpeta `nc-workspace` del equipo, clonar en este orden y con historial (sin `--depth`, `instalar.cjs` lo
   lee): `nc-herramientas` **como** `herramientas`, `claude-skills` dentro (`herramientas\claude-skills`) y
   N-Coterminal en `propios\N Coterminal` (dueño de los hooks y el arranque de Milo, la barra de Codex y el hook de
   NCT2). Requisitos: Node 24, Git, gh y
   Python, del kit winget del equipo. Para `milo-arranque`, construir Milo antes (`node construir.ts` en
   `milo/escritorio`); sin el `.exe`, el doctor lo marca «falta» con ese mismo comando.
2. Desde `nc-workspace`: `node herramientas\equipo\nc-equipo.cjs doctor --perfil portatil` → lista de piezas con
   ✔ / ! / ✘ y, en cada una que falta, el comando que la arregla.
   Si el workspace no está en `~/nc-workspace`, poner antes `NC_WORKSPACE` (y `NC_COTERMINAL` si el clon de
   N-Coterminal no está en `propios/N Coterminal` ni en `propios/N-Coterminal`).
3. `nc-equipo.cjs plan --perfil portatil` → corre el plan de cada dueño sin escribir nada. Leerlo.
4. En un equipo sin skills del repo, bajarlas primero (nc-equipo aún no pasa esta bandera, y el `instalar.cjs --aplicar`
   que propone el doctor no las trae): `node herramientas\claude-skills\instalar.cjs --primera-instalacion` muestra el
   plan y con `--aplicar` copia todas las skills y agentes del repo, menos lo archivado en `skills-archivo` de ese
   equipo y lo listado en `claude-skills/podadas.txt`. **Leer el aviso de podadas antes de aplicar**: sin
   `podadas.txt`, en un equipo nuevo también bajan las que se podaron en el PC; anotarlas ahí antes de aplicar, o
   moverlas después a `~/.claude/skills-archivo`.
   Luego `nc-equipo.cjs aplicar --perfil portatil --solo skills,skills-clis,hooks-skills,…` → aplica solo lo elegido, en
   orden, y vuelve a revisar cada pieza. Aquí `claude-skills/instalar.cjs` solo pone al día las skills ya instaladas;
   `sync.cjs` va al revés (de `~/.claude` al repo) y no hace falta. Si «Skills» avisa «local más nueva o editada», son
   cambios propios del equipo y nc-equipo se detiene ahí: revisarlos con
   `node herramientas\claude-skills\sync.cjs --check` o aplicar el resto con `--solo` sin `skills`.
   Siempre con `--perfil portatil` hasta que exista `nc-memoria/.nc-equipo`: sin él, nc-equipo toma «pc» en Windows y
   registraría el portátil en nc-memoria como el PC.
5. `nc-equipo.cjs llevar` → lo que no viaja por git (token de Milo, `.nc-toque`, datos de N-Coterminal v0.2). Cada
   cosa que se traiga a mano va a `RETORNO.md`. La llave SSH no se lleva: se crea una nueva en el portátil.
6. Lo que nc-equipo aún no cubre:
   - `AGENTS.md` (Codex) y `GEMINI.md` (Antigravity) del proyecto, copiados del resumen de `nicolas-mode` (< 3 KB;
     `GEMINI.md` tiene tope de 12.000 caracteres).

- **`RETORNO.md` es un documento vivo**: se crea al salir y cada cambio que se
  hace en el portátil deja ahí su propia línea, con cómo verificar que quedó
  bien — no se escribe de memoria al final, se alimenta en el momento.
- La memoria es **nc-memoria**, que viaja por git entre equipos (los resúmenes
  de sesión incluidos): no hay un palacio aparte que fusionar al volver.
  `/cosecha` al cerrar cada sesión sigue siendo la forma de no perder
  decisiones y lecciones.

## Durante

- Con poco plan disponible: aplicar la skill `modo-ahorro` (viaja en el
  clon de `claude-skills` con las demás).
- Al cerrar cada día: `/cosecha` para que las decisiones y lecciones del día
  lleguen a nc-memoria.

## Al volver (PC principal)

1. `git pull` en **todos** los clones tocados. Verificar con `git log
   --oneline -3` que aparecen los commits del viaje. En `claude-skills`, tras
   el pull: `node instalar.cjs --aplicar` (repo → `~/.claude`) para que el PC
   reciba lo del viaje; lo que salte por cambios propios del PC se revisa con
   `node sync.cjs --check`.
2. Ejecutar `RETORNO.md` **en orden**, marcando cada punto `[x]` solo tras
   verificarlo en disco (no basta con que "debería estar").
3. `/cosecha` de las sesiones del portátil que no se cosecharon en el
   momento (sus resúmenes ya llegaron por nc-memoria).
4. Borrar credenciales sueltas que hayan quedado en el clon del portátil
   (ej. un `.env.download` con claves) **antes** de darlo por cerrado — nunca
   se suben a git, y tampoco deben quedar vivas sin necesidad.

## Plantillas

### `MEMORIA-VIAJE.md` (esqueleto mínimo)

```markdown
# Memoria de viaje — estado de todo (<fecha de salida>)

Resumen portable para trabajar sin el PC principal (<rango de fechas>).

## Agenda inmediata
- Viaje: <fecha inicio> → <fecha fin>.
- Al volver (en orden acordado): 1) git pull + /cosecha, 2) ...

## Proyectos — estado y pendientes
### <repo> — <una línea de qué es>
- Estado actual, qué se puede tocar desde el portátil, qué NO tocar.

## Reglas de trabajo
- Las que Claude debe seguir sin el CLAUDE.md largo del PC.

## Referencias rápidas
| Qué | Dónde |
|---|---|
```

### `RETORNO.md` (esqueleto mínimo)

```markdown
# RETORNO.md — poner el PC principal al día

> Documento vivo. Se alimenta durante el viaje y se ejecuta al volver, en orden.
> Regla: nada a ciegas; cada paso dice cómo verificar que quedó.

## 0. Antes de tocar nada
- [ ] git pull en todos los clones. Verificar: `git log --oneline -3`.

## 1. <tema, ej. Skills>
- [ ] <cambio hecho en el portátil>. Verificar: <comando o archivo a mirar>.

## N. Repos: qué se subió y qué falta
- [ ] <repo> rama <rama>: commit `<hash>`, subido el <fecha>.
```

© 2026 Nicolas Cardona Carrillo. Licencia CC BY 4.0:
puede usarse y adaptarse conservando este crédito.
Origen: https://github.com/NicoCardona1106/claude-skills
