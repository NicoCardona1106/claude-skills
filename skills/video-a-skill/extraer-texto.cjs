#!/usr/bin/env node
// Texto legible de una página HTML ya bajada (el <main> si lo hay), sin resumir ni recortar.
//   curl -sL -A "NcInvestigacion/1.0" <url> -o pagina.html && node extraer-texto.cjs pagina.html > pagina.txt
// WebFetch resume y corta las páginas largas; esto deja el texto literal para fichar y comprobar citas.
const fs = require('fs')
const ent = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
let h = fs.readFileSync(process.argv[2], 'utf8')
const i = h.indexOf('<main'), j = h.lastIndexOf('</main>')
if (i >= 0 && j > i) h = h.slice(i, j)
h = h.replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, '')
  .replace(/<pre[^>]*>/gi, '\n```\n').replace(/<\/pre>/gi, '\n```\n')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/?(p|div|h[1-6]|li|ul|ol|section|tr|table|blockquote|header|footer|article)[^>]*>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ent[e] ?? m))
  .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n')
process.stdout.write(h.trim() + '\n')
