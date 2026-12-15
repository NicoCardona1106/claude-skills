#!/usr/bin/env node
// Comprueba que cada cita de una ficha exista en su fuente, cerca de su minuto.
//   node comprobar-citas.cjs <ficha.md> F1=<fuente1.txt> [F2=<fuente2.txt> ...]
//   node comprobar-citas.cjs --prueba
// Cita en la ficha: «texto», "texto" o “texto”, seguida de su etiqueta en el mismo párrafo o ítem:
// [F2 · 7:15], [F2 - 7:15], [F2 7:15], o [F2] si la fuente no tiene tiempos (p. ej. una página).
// Fuente: transcripción con tiempos ("7:15 texto" o el tiempo en su propia línea, como la copia de
// «Mostrar transcripción») o texto plano.
// Confirma que la cita EXISTE; si la regla dice lo mismo que la cita lo juzga otro (el revisor).
const fs = require('fs')

const VENTANA = 60 // shortcut: ventana fija de ±60 s; si los videos largos dan falsos NO PASA, escalarla con la duración
const MAX_PALABRAS = 25 // cita más larga ya es copia, no cita
const RACHA = 14 // 14 palabras seguidas de la fuente fuera de comillas = párrafo copiado
const SEPARADOR = ' zzcitazz ' // sobrevive a norm: no deja que se unan las palabras a ambos lados de una cita

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim()
const seg = (t) => t.split(':').reduce((a, n) => a * 60 + Number(n), 0)

// Comillas que no cruzan una línea en blanco (una cita puede partirse en dos líneas, no en dos párrafos).
const CITA = /«((?:(?!\n\s*\n)[^»])*)»|"((?:(?!\n\s*\n)[^"])*)"|“((?:(?!\n\s*\n)[^”])*)”/g
const ETIQUETA = /\[F[^\]\n]*\]/g
const BIEN_FORMADA = /^\[F(\d+)(?:(?:\s*[·-]\s*|\s+)(\d{1,2}(?::\d{2}){1,2}))?\]$/
// Entre la cita y su etiqueta no puede empezar otro ítem, encabezado, fila de tabla o párrafo.
const CORTE = /\n\s*\n|\n\s*([-*#|]|\d+[.)])/

function leerFuente(texto) {
  const trozos = []
  let actual = { t: null, txt: '' }
  for (const linea of texto.split(/\r?\n/)) {
    const m = linea.match(/^\s*(\d{1,2}(?::\d{2}){1,2})\s*(.*)$/)
    if (m) { trozos.push(actual); actual = { t: seg(m[1]), txt: m[2] } } else actual.txt += ' ' + linea
  }
  trozos.push(actual)
  const conTxt = trozos.filter((x) => x.txt.trim())
  // Cada trozo con tiempo dura desde su inicio hasta el inicio del siguiente.
  const tiempos = conTxt.filter((x) => x.t !== null)
  tiempos.forEach((x, i) => { x.fin = i + 1 < tiempos.length ? tiempos[i + 1].t : Infinity })
  return conTxt.map((x) => ({ t: x.t, fin: x.fin, txt: norm(x.txt) }))
}

function sinCodigo(texto) {
  return texto.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ')
}

function comprobar(fichaCruda, fuentes) {
  const ficha = sinCodigo(fichaCruda)
  const etiquetas = [...ficha.matchAll(ETIQUETA)].map((m) => ({ i: m.index, txt: m[0], ok: m[0].match(BIEN_FORMADA) }))
  const resultados = []
  for (const c of ficha.matchAll(CITA)) {
    const texto = c[1] ?? c[2] ?? c[3]
    const fin = c.index + c[0].length
    const sig = etiquetas.find((e) => e.i >= fin && !CORTE.test(ficha.slice(fin, e.i)))
    const r = { ok: false, etiqueta: sig ? sig.txt : '(sin etiqueta)', cita: texto.replace(/\s+/g, ' ').trim(), motivo: '' }
    const cita = norm(texto)
    if (!sig) r.motivo = 'sin etiqueta'
    else if (!sig.ok) r.motivo = 'etiqueta mal formada'
    else if (!cita) r.motivo = 'cita vacía'
    else {
      const id = 'F' + sig.ok[1], minuto = sig.ok[2], fuente = fuentes[id]
      if (!fuente) r.motivo = `no se pasó la fuente ${id}`
      else if (cita.split(' ').length > MAX_PALABRAS) r.motivo = `más de ${MAX_PALABRAS} palabras`
      else {
        const conTiempo = minuto && fuente.some((x) => x.t !== null)
        const t = minuto ? seg(minuto) : 0
        const zona = conTiempo ? fuente.filter((x) => x.t !== null && x.t <= t + VENTANA && x.fin >= t - VENTANA) : fuente
        r.ok = zona.map((x) => x.txt).join(' ').includes(cita)
        if (!r.ok) r.motivo = conTiempo ? `no aparece a ±${VENTANA}s de ${minuto}` : 'no aparece en la fuente'
      }
    }
    resultados.push(r)
  }
  const citas = resultados.length
  // Rachas copiadas: la ficha sin sus citas no debe repetir RACHA palabras seguidas de una fuente.
  const libre = norm(ficha.replace(CITA, SEPARADOR)).split(' ')
  for (const [id, fuente] of Object.entries(fuentes)) {
    const palabras = fuente.map((x) => x.txt).join(' ').split(' ')
    const rachas = new Set()
    for (let i = 0; i + RACHA <= palabras.length; i++) rachas.add(palabras.slice(i, i + RACHA).join(' '))
    for (let i = 0; i + RACHA <= libre.length; i++) {
      const r = libre.slice(i, i + RACHA).join(' ')
      if (rachas.has(r)) { resultados.push({ ok: false, etiqueta: id, cita: r, motivo: `${RACHA} palabras copiadas sin comillas` }); break }
    }
  }
  return { citas, resultados }
}

// Devuelve el texto de error, o null si los argumentos sirven.
function validarArgs(fichaRuta, pares, existe = fs.existsSync) {
  if (!fichaRuta || !pares.length) return 'faltan la ficha o las fuentes'
  if (!existe(fichaRuta)) return `no existe la ficha: ${fichaRuta}`
  for (const p of pares) {
    if (!/^F\d+=.+/.test(p)) return `argumento mal formado: ${p} (se espera F1=ruta)`
    const ruta = p.slice(p.indexOf('=') + 1)
    if (!existe(ruta)) return `no existe la fuente: ${ruta}`
  }
  return null
}

function prueba() {
  const assert = require('assert')
  const video = leerFuente('0:05\nhola a todos\n7:10 ante una objeción de precio vuelve al problema del cliente\n9:00 cierre')
  const pagina = leerFuente('Un texto sin tiempos donde el autor recomienda empezar con dos o tres videos.')
  const oks = (ficha, f = { F1: video, F2: pagina }) => comprobar(ficha, f).resultados.map((x) => x.ok)
  const motivos = (ficha, f = { F1: video, F2: pagina }) => comprobar(ficha, f).resultados.map((x) => x.motivo)

  // Base: minuto bueno, minuto malo, cita inventada, página sin tiempos, fuente que no se pasó.
  assert.deepStrictEqual(oks([
    '- Regla: precio → problema «vuelve al problema del cliente» [F1 · 7:15]',
    '- Mal minuto «vuelve al problema del cliente» [F1 · 2:00]',
    '- Inventada «nunca des descuento» [F1 · 7:15]',
    '- De página "empezar con dos o tres videos" [F2]',
    '- Sin fuente «algo» [F3 · 1:00]',
  ].join('\n')), [true, false, false, true, false])
  // (1) Se cuentan todas: sin etiqueta, variantes aceptadas, etiqueta mal formada, cita partida en dos líneas.
  assert.deepStrictEqual(motivos('- Suelta «vuelve al problema del cliente» sin nada\n- Otra cosa [F1 · 7:15]'), ['sin etiqueta'])
  assert.deepStrictEqual(oks('- «vuelve al problema del cliente» [F1 - 7:15]\n- «vuelve al problema del cliente» [F1 7:15]'), [true, true])
  assert.deepStrictEqual(motivos('- «vuelve al problema del cliente» [F1 · 7]'), ['etiqueta mal formada'])
  assert.deepStrictEqual(oks('- Regla «vuelve al problema\n  del cliente» [F1 · 7:15]'), [true])
  assert.strictEqual(comprobar('Ficha sin ninguna cita [F1 · 7:15]', { F1: video }).citas, 0)
  // (2) Varias etiquetas en una línea: cada cita con la etiqueta que la sigue.
  assert.deepStrictEqual(oks('«hola a todos» [F1 · 0:05] y «empezar con dos o tres videos» [F2]'), [true, true])
  // (3) Ventana por trozo: el trozo empieza 6:00 y dura hasta 8:30; una cita a 7:50 cae dentro.
  const largo = leerFuente('6:00 una explicación larga que menciona el ajuste de exposición\n8:30 otra cosa')
  assert.deepStrictEqual(oks('«el ajuste de exposición» [F1 · 7:50]', { F1: largo }), [true])
  // (4) Cita vacía.
  assert.deepStrictEqual(motivos('Regla «» [F1 · 7:15]'), ['cita vacía'])
  // (5) Código en línea no cuenta como cita.
  assert.strictEqual(comprobar('Corre `node x.cjs "F1=a.txt"` y listo', { F1: video }).citas, 0)
  // (6) El separador no une palabras de ambos lados de una cita en una racha falsa.
  const fuente14 = { F1: leerFuente('uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce') }
  const r6 = comprobar('uno dos tres cuatro cinco seis siete «x» ocho nueve diez once doce trece catorce [F1]', fuente14)
  assert.ok(!r6.resultados.some((x) => /copiadas/.test(x.motivo)))
  const copia = comprobar('Resumen: un texto sin tiempos donde el autor recomienda empezar con dos o tres videos.', {
    F1: leerFuente('Un texto sin tiempos donde el autor recomienda empezar con dos o tres videos y más.') })
  assert.strictEqual(copia.resultados.length, 1); assert.match(copia.resultados[0].motivo, /copiadas/)
  // (7) Argumentos.
  const existe = (r) => r !== 'falta.txt'
  assert.strictEqual(validarArgs('ficha.md', ['F1=a.txt'], existe), null)
  assert.match(validarArgs('ficha.md', ['X=a.txt'], existe), /mal formado/)
  assert.match(validarArgs('ficha.md', ['F1=falta.txt'], existe), /no existe/)
  assert.match(validarArgs('ficha.md', [], existe), /faltan/)
  console.log('prueba OK')
}

if (process.argv.includes('--prueba')) prueba()
else {
  const [fichaRuta, ...pares] = process.argv.slice(2)
  const error = validarArgs(fichaRuta, pares)
  if (error) { console.error(`${error}\nuso: node comprobar-citas.cjs <ficha.md> F1=<fuente.txt> ...`); process.exit(2) }
  const fuentes = Object.fromEntries(pares.map((p) => [p.slice(0, p.indexOf('=')), leerFuente(fs.readFileSync(p.slice(p.indexOf('=') + 1), 'utf8'))]))
  const { citas, resultados } = comprobar(fs.readFileSync(fichaRuta, 'utf8'), fuentes)
  for (const x of resultados) console.log(`${x.ok ? 'PASA   ' : 'NO PASA'} ${x.etiqueta} «${x.cita}»${x.motivo ? ' — ' + x.motivo : ''}`)
  if (!citas) { console.log('la ficha no tiene citas etiquetadas'); process.exit(1) }
  const malas = resultados.filter((x) => !x.ok).length
  console.log(`${resultados.length - malas}/${resultados.length} pasan`)
  process.exit(malas ? 1 : 0)
}
