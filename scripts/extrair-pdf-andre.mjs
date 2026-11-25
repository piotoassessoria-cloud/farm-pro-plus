import fs from 'fs'
import pdf from 'pdf-parse'

const path = 'C:\\Users\\luis_\\OneDrive\\Desktop\\ANDRE\\RELATORIO DESPESAS TRANSPORTES.pdf'
const data = await pdf(fs.readFileSync(path))
const out = process.env.TEMP + '\\andre-desp.txt'
fs.writeFileSync(out, data.text, 'utf8')
console.log('pages', data.numpages, 'chars', data.text.length, 'out', out)
console.log(data.text.slice(0, 8000))
