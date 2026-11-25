import fs from 'fs'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const path =
  'C:\\Users\\luis_\\OneDrive\\Desktop\\JULIO\\recibo-folha-GERALDO-periodo.pdf'

async function main() {
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const data = new Uint8Array(fs.readFileSync(path))
    const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise
    let text = ''
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      text +=
        content.items
          .map((it) => ('str' in it ? String(it.str) : ''))
          .join(' ') + '\n---PAGE---\n'
    }
    console.log(text)
    return
  } catch (e) {
    console.error('pdfjs fail', e)
  }

  // Fallback: dump literal strings from PDF content
  const raw = fs.readFileSync(path)
  const s = raw.toString('latin1')
  const matches = [...s.matchAll(/\((?:\\.|[^\\)]){2,}\)/g)].map((m) =>
    m[0]
      .slice(1, -1)
      .replace(/\\([nrt()\\])/g, (_, c) =>
        c === 'n' ? '\n' : c === 'r' ? '' : c === 't' ? '\t' : c,
      ),
  )
  console.log(matches.filter((t) => /[A-Za-zÀ-ú0-9$R]/.test(t)).join('\n'))
}

main().catch(console.error)
