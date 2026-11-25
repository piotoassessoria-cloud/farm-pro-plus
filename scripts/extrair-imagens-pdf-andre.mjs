import fs from 'fs'
import path from 'path'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'

const pdfPath = 'C:\\Users\\luis_\\OneDrive\\Desktop\\ANDRE\\RELATORIO DESPESAS TRANSPORTES.pdf'
const outDir = 'C:\\Users\\luis_\\AppData\\Local\\Temp\\andre-pdf-pages'
fs.mkdirSync(outDir, { recursive: true })

const data = new Uint8Array(fs.readFileSync(pdfPath))
const doc = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise
console.log('pages', doc.numPages)

for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i)
  const ops = await page.getOperatorList()
  const { OPS } = pdfjs
  let imgCount = 0
  for (let j = 0; j < ops.fnArray.length; j++) {
    const fn = ops.fnArray[j]
    if (fn !== OPS.paintImageXObject && fn !== OPS.paintInlineImageXObject) continue
    const name = ops.argsArray[j][0]
    try {
      const img = await page.objs.get(name)
      if (!img) continue
      const w = img.width
      const h = img.height
      const kind = img.kind
      console.log(`page ${i} img ${name} ${w}x${h} kind=${kind}`)
      // kind 1=GRAYSCALE, 2=RGB, 3=RGBA
      let channels = kind === 1 ? 1 : kind === 3 ? 4 : 3
      const raw = img.data
      // Write PPM then hope we can convert - or write raw PNG via minimal encoder
      // Use raw RGBA buffer with sharp if available; else write PPM
      const ppm = path.join(outDir, `p${i}-${imgCount}.ppm`)
      if (channels === 3) {
        const header = `P6\n${w} ${h}\n255\n`
        fs.writeFileSync(ppm, Buffer.concat([Buffer.from(header), Buffer.from(raw)]))
      } else if (channels === 1) {
        const header = `P5\n${w} ${h}\n255\n`
        fs.writeFileSync(ppm, Buffer.concat([Buffer.from(header), Buffer.from(raw)]))
      } else {
        // RGBA -> RGB
        const rgb = Buffer.alloc(w * h * 3)
        for (let p = 0, q = 0; p < raw.length; p += 4, q += 3) {
          rgb[q] = raw[p]
          rgb[q + 1] = raw[p + 1]
          rgb[q + 2] = raw[p + 2]
        }
        const header = `P6\n${w} ${h}\n255\n`
        fs.writeFileSync(ppm, Buffer.concat([Buffer.from(header), rgb]))
      }
      console.log('wrote', ppm)
      imgCount++
    } catch (e) {
      console.log('skip', name, e.message)
    }
  }
  console.log('page', i, 'images', imgCount)
}
