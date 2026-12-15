#!/usr/bin/env node
// Comprueba que cada cita de una ficha exista en su fuente, cerca de su minuto.
//   node comprobar-citas.cjs <ficha.md> F1=<fuente1.txt> [F2=<fuente2.txt> ...]
//   node comprobar-citas.cjs --prueba
// Cita en la ficha: «texto» o "texto" en la misma línea que su etiqueta [F2 · 7:15] (o [F2] si
// la fuente no tiene tiempos, p. ej. una página). Fuente: transcripción con tiempos ("7:15 texto"
// o el tiempo en su propia línea, como la copia de «Mostrar transcripción») o texto plano.
// Confirma que la cita EXISTE; si la regla dice lo mismo que la cita lo juzga otro (el revisor).
const fs = require('fs')

const VENTANA = 60 // shortcut: ventana fija de ±60 s; si los videos largos dan falsos NO PASA, escalarla con la duración
const MAX_PALABRAS = 25 // cita más larga ya es copia, no cita
const RACHA = 14 // 14 palabras seguidas de la fuente fuera de comillas = párrafo copiado

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim()
const seg = (t) => t.split(':').reduce((a, n) => a * 60 + Number(n), 0)

function leerFuente(texto) {
  const trozos = []
  let actual = { t: null, txt: '' }
  for (const linea of texto.split(/\r?\n/)) {
    const m = linea.match(/^\s*(\d{1,2}(?::\d{2}){1,2})\s*(.*)$/)
    if (m) { trozos.push(actual); actual = { t: seg(m[1]), txt: m[2] } } else actual.txt += ' ' + linea
  }
  trozos.push(actual)
  return trozos.filter((x) => x.txt.trim()).map((x) => ({ t: x.t, txt: norm(x.txt) }))
}

function comprobar(ficha, fuentes) {
  const resultados = []
  for (const linea of ficha.split(/\r?\n/)) {
    const tag = linea.match(/\[F(\d+)(?:\s*·\s*(\d{1,2}(?::\d{2}){1,2}))?\]/)
    if (!tag) continue
    for (const c of linea.matchAll(/[«"“]([^»"”]+)[»"”]/g)) {
      const cita = norm(c[1]), id = 'F' + tag[1], fuente = fuentes[id]
      let ok = false, motivo = ''
      if (!fuente) motivo = `no se pasó la fuente ${id}`
      else if (cita.split(' ').length > MAX_PALABRAS) motivo = `más de ${MAX_PALABRAS} palabras`
      else {
        const conTiempo = tag[2] && fuente.some((x) => x.t !== null)
        const t = tag[2] ? seg(tag[2]) : 0
        const zona = conTiempo ? fuente.filter((x) => x.t !== null && Math.abs(x.t - t) <= VENTANA) : fuente
        ok = zona.map((x) => x.txt).join(' ').includes(cita)
        if (!ok) motivo = conTiempo ? `no aparece a ±${VENTANA}s de ${tag[2]}` : 'no aparece en la fuente'
      }
      resultados.push({ ok, etiqueta: tag[0], cita: c[1], motivo })
    }
  }
  // Rachas copiadas: la ficha sin sus citas no debe repetir RACHA palabras seguidas de una fuente.
  const libre = norm(ficha.replace(/[«"“][^»"”]+[»"”]/g, ' | ')).split(' ')
  for (const [id, fuente] of Object.entries(fuentes)) {
    const palabras = fuente.map((x) => x.txt).join(' ').split(' ')
    const rachas = new Set()
    for (let i = 0; i + RACHA <= palabras.length; i++) rachas.add(palabras.slice(i, i + RACHA).join(' '))
    for (let i = 0; i + RACHA <= libre.length; i++) {
      const r = libre.slice(i, i + RACHA).join(' ')
      if (rachas.has(r)) { resultados.push({ ok: false, etiqueta: id, cita: r, motivo: `${RACHA} palabras copiadas sin comillas` }); break }
    }
  }
  return resultados
}

function prueba() {
  const assert = require('assert')
  const video = leerFuente('0:05\nhola a todos\n7:10 ante una objeción de precio vuelve al problema del cliente\n9:00 cierre')
  const pagina = leerFuente('Un texto sin tiempos donde el autor recomienda empezar con dos o tres videos.')
  const r = comprobar([
    '- Regla: precio → problema «vuelve al problema del cliente» [F1 · 7:15]',
    '- Mal minuto «vuelve al problema del cliente» [F1 · 2:00]',
    '- Inventada «nunca des descuento» [F1 · 7:15]',
    '- De página "empezar con dos o tres videos" [F2]',
    '- Sin fuente «algo» [F3 · 1:00]',
  ].join('\n'), { F1: video, F2: pagina })
  assert.deepStrictEqual(r.map((x) => x.ok), [true, false, false, true, false])
  const copia = comprobar('Resumen: un texto sin tiempos donde el autor recomienda empezar con dos o tres videos.', {
    F1: leerFuente('Un texto sin tiempos donde el autor recomienda empezar con dos o tres videos y más.') })
  assert.strictEqual(copia.length, 1); assert.match(copia[0].motivo, /copiadas/)
  console.log('prueba OK')
}

if (process.argv.includes('--prueba')) prueba()
else {
  const [fichaRuta, ...pares] = process.argv.slice(2)
  if (!fichaRuta || !pares.length) { console.error('uso: node comprobar-citas.cjs <ficha.md> F1=<fuente.txt> ...'); process.exit(2) }
  const fuentes = Object.fromEntries(pares.map((p) => { const [k, ...v] = p.split('='); return [k, leerFuente(fs.readFileSync(v.join('='), 'utf8'))] }))
  const r = comprobar(fs.readFileSync(fichaRuta, 'utf8'), fuentes)
  for (const x of r) console.log(`${x.ok ? 'PASA   ' : 'NO PASA'} ${x.etiqueta} «${x.cita}»${x.motivo ? ' — ' + x.motivo : ''}`)
  const malas = r.filter((x) => !x.ok).length
  console.log(`${r.length - malas}/${r.length} pasan`)
  process.exit(malas ? 1 : 0)
}
