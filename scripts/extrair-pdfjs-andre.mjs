import fs from 'fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'

const path = 'C:\\Users\\luis_\\OneDrive\\Desktop\\ANDRE\\RELATORIO DESPESAS TRANSPORTES.pdf'
const data = new Uint8Array(fs.readFileSync(path))
const doc = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise
console.log('pages', doc.numPages)

let full = ''
for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i)
  const content = await page.getTextContent()
  const lines = []
  let row = []
  let lastY = null
  for (const item of content.items) {
    if (!('str' in item)) continue
    const y = Math.round(item.transform[5])
    if (lastY != null && Math.abs(y - lastY) > 3) {
      lines.push(row.join(' '))
      row = []
    }
    if (item.str) row.push(item.str)
    lastY = y
  }
  if (row.length) lines.push(row.join(' '))
  full += `\n===== PAGE ${i} =====\n` + lines.join('\n')
  console.log('page', i, 'items', content.items.length)
  console.log(lines.slice(0, 40).join('\n'))
  console.log('---')
}

fs.writeFileSync(process.env.TEMP + '\\andre-desp-pdfjs.txt', full, 'utf8')
console.log('chars', full.length, 'written')
