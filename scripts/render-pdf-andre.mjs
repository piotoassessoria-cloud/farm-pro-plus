import fs from 'fs'
import path from 'path'
import { createCanvas } from '@napi-rs/canvas'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'

const pdfPath = 'C:\\Users\\luis_\\OneDrive\\Desktop\\ANDRE\\RELATORIO DESPESAS TRANSPORTES.pdf'
const outDir = 'C:\\Users\\luis_\\AppData\\Local\\Temp\\andre-pdf-pages'
fs.mkdirSync(outDir, { recursive: true })

const data = new Uint8Array(fs.readFileSync(pdfPath))
const doc = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise
console.log('pages', doc.numPages)

for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i)
  const scale = 2.5
  const viewport = page.getViewport({ scale })
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
  const ctx = canvas.getContext('2d')
  await page.render({ canvasContext: ctx, viewport }).promise
  const file = path.join(outDir, `render-${i}.png`)
  fs.writeFileSync(file, canvas.toBuffer('image/png'))
  console.log('saved', file, canvas.width, 'x', canvas.height)
}
console.log('done')
