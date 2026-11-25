import { montarChaveAcesso, digitoChave } from '../lib/danfe-pdf.ts'

const chave = montarChaveAcesso({
  uf: 'PA',
  data: new Date('2026-11-06T15:00:00.000Z'),
  documento: '01602575142',
  serie: 1,
  numero: 1,
  codigo: '38055344',
  tpEmis: '1',
})
console.log('montar', chave)
console.log('dv ok', chave.slice(43) === String(digitoChave(chave.slice(0, 43))))

// Simulate SEFAZ composition from ide fields
function compor({ cUF, aamm, doc, serie, nNF, tpEmis, cNF }) {
  const base =
    cUF +
    aamm +
    doc.replace(/\D/g, '').padStart(14, '0').slice(-14) +
    '55' +
    String(serie).padStart(3, '0') +
    String(nNF).padStart(9, '0') +
    tpEmis +
    String(cNF).padStart(8, '0')
  return base + digitoChave(base)
}

const composed = compor({
  cUF: '15',
  aamm: '2611',
  doc: '01602575142',
  serie: 1, // as Number from XML
  nNF: 1,
  tpEmis: '1',
  cNF: '38055344',
})
console.log('composed', composed)
console.log('same', composed === chave)

// What if AAMM from local getMonth on ISO differs
const d = new Date('2026-11-06T15:00:00.000Z')
console.log('local AAMM', String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0'))
console.log(
  'belem',
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Belem', year: 'numeric', month: '2-digit' }).format(d),
)
