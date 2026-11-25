import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'

const pdfPath = process.argv[2]
if (!pdfPath) {
  console.error('Uso: node tmp-extrair-pdf.mjs <arquivo.pdf>')
  process.exit(1)
}

const outDir = path.join(process.cwd(), 'scripts', '.tmp-pdf')
fs.mkdirSync(outDir, { recursive: true })

try {
  execSync('npm pack pdf-parse@1.1.1', { cwd: outDir, stdio: 'pipe' })
  const tgz = fs.readdirSync(outDir).find((f) => f.startsWith('pdf-parse-'))
  execSync(`tar -xzf ${tgz}`, { cwd: outDir, stdio: 'pipe' })
} catch {
  // already packed
}

const require = createRequire(import.meta.url)
const pdfParse = require(path.join(outDir, 'package', 'index.js'))
const data = await pdfParse(fs.readFileSync(pdfPath))
const textPath = path.join(outDir, 'lancamentos.txt')
fs.writeFileSync(textPath, data.text, 'utf8')
console.log(JSON.stringify({ pages: data.numpages, chars: data.text.length, textPath }, null, 2))
console.log('---TEXT---')
console.log(data.text.slice(0, 15000))
