#!/usr/bin/env node
// Texto legible de una página HTML ya bajada (el <main> si lo hay), sin resumir ni recortar.
//   curl -sL -A "NcInvestigacion/1.0" <url> -o pagina.html && node extraer-texto.cjs pagina.html > pagina.txt
// WebFetch resume y corta las páginas largas; esto deja el texto literal para fichar y comprobar citas.
const fs = require('fs')

const ruta = process.argv[2]
if (!ruta || !fs.existsSync(ruta)) { console.error('uso: node extraer-texto.cjs <pagina.html>'); process.exit(2) }

const ent = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
  ntilde: 'ñ', Ntilde: 'Ñ', uuml: 'ü', Uuml: 'Ü', iquest: '¿', iexcl: '¡',
  laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', hellip: '…', mdash: '—', ndash: '–', middot: '·',
}
const numerica = (m, e) => {
  try { return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) } catch { return m }
}

let h = fs.readFileSync(ruta, 'utf8')
const i = h.search(/<main[\s>]/i), j = h.toLowerCase().lastIndexOf('</main>')
if (i >= 0 && j > i) h = h.slice(i, j)
h = h.replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, '')
  .replace(/<pre[^>]*>/gi, '\n```\n').replace(/<\/pre>/gi, '\n```\n')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/?(p|div|h[1-6]|li|ul|ol|section|tr|table|blockquote|header|footer|article)[^>]*>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? numerica(m, e) : (ent[e] ?? m))
  .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n')
process.stdout.write(h.trim() + '\n')
