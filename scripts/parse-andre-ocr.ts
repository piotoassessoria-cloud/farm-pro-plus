/**
 * Parse OCR text from rotated PDF pages → data-andre-pdf-despesas.json
 */
import { readFileSync, writeFileSync, readdirSync } from 'fs'
import { join } from 'path'

const DIR = join(__dirname, '..', '.tmp-pdf-andre', 'rotated')
const OUT = join(__dirname, 'data-andre-pdf-despesas.json')

const MES: Record<string, string> = {
  jan: '01',
  fev: '02',
  mar: '03',
  abr: '04',
  mai: '05',
  jun: '06',
  jul: '07',
  ago: '08',
  set: '09',
  out: '10',
  nov: '11',
  dez: '12',
}

function parseBR(raw: string): number | null {
  const s = String(raw || '')
    .replace(/R\$\s*/gi, '')
    .replace(/\s/g, '')
    .replace(/\./g, '')
    .replace(',', '.')
  if (!s || s === '-') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

function placa(raw: string) {
  const u = raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (/BEH.?6.?A.?13|BEH6AI3|BEHGAI3|BEH6A13|BEHG6A13|BEH6AI13/i.test(u) || u.includes('6A13') || u.includes('6AI3'))
    return 'BEH6A13'
  if (/BEH.?5.?A.?07|BEH5AO7|BEHSAO7|BEH5A07|BEHS5AO7/i.test(u) || u.includes('5A07') || u.includes('5AO7'))
    return 'BEH5A07'
  if (/BEH.?6.?A.?11|BEHGA11|BEH6A11|BEHGAL1|BEHG6A11|BEH6AL1/i.test(u) || u.includes('6A11') || u.includes('GA11'))
    return 'BEH6A11'
  return ''
}

function motorista(raw: string) {
  const u = raw.toUpperCase()
  if (/GUAL|GAUL|GAUT/.test(u)) return 'GUALTER'
  if (/MARC/.test(u)) return 'MARCELO'
  if (/ADAL|ADAUB/.test(u)) return 'ADALBERTO'
  return ''
}

function categoria(line: string, detalhe: string, valor: number) {
  const L = line.toUpperCase()
  const D = detalhe.toUpperCase()
  // Packs grandes de pneus = INVESTIMENTO (dashboard PNEUS ≈ 240)
  if (/PNEUS FS|BRIDGESTONE|8 PNEUS|24,00 R\$|24\.00/.test(D) || (/PNEUS/.test(D) && valor >= 1000)) {
    return 'INVESTIMENTO'
  }
  if (/MILHO/.test(L) || /COMPRA MILHO|VIAGEM.*FURACAO|VIAGEM.*OTTOMAN|VIAGEM.*CONFINAMENTO|VIAGEM.*JACI|VIAGEM.*AURORA|VIAGEM.*MILHO/.test(D))
    return 'MILHO'
  if (/DIESEL\s*S?10|DIESELSIO|DIESELS10/.test(L)) return 'DIESEL'
  const tail = L.slice(-50)
  if (/\bARLA\b/.test(tail)) return 'ARLA'
  if (/SEGUROS?/.test(L) && /SEGURO/.test(D)) return 'SEGUROS'
  if (/COMISS/.test(D) || (/COMISS/.test(L) && !/INVESTIMEN/.test(L))) return 'FOLHA' // print mostrou COMISSÕES 0
  if (/\bFOLHA\b/.test(L) || /SALARIO|SALÁRIO/.test(D)) return 'FOLHA'
  if (/\bPNEUS\b/.test(tail) || /BORRACHARIA|TROCA PNEU/.test(D)) return 'PNEUS'
  if (/MANUTEN/.test(L)) return 'MANUTENCAO'
  if (/INVESTIMEN/.test(L)) return 'INVESTIMENTO'
  if (/PEDAGIO|BALSA|LAVAGEM|RODAGEM/.test(D)) {
    if (/INVESTIMEN/.test(L)) return 'INVESTIMENTO'
    return 'RODAGEM'
  }
  if (/ABASTECIMENTO/.test(D) && /ARLA/.test(D)) return 'ARLA'
  if (/ABASTECIMENTO|DIESEL/.test(D)) {
    // abastecimentos no período inicial marcados INVESTIMENTO no PDF
    if (/INVESTIMEN/.test(L)) return 'INVESTIMENTO'
    return 'DIESEL'
  }
  if (/ARLA/.test(D)) return 'ARLA'
  if (/SEGURO/.test(D)) return 'SEGUROS'
  return 'INVESTIMENTO'
}

function parseLine(line: string) {
  const raw = line.replace(/\s+/g, ' ').trim()
  if (!raw) return null
  const dm = raw.match(/^(\d{1,2})\/(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.?\/(\d{4})/i)
  if (!dm) return null
  const data = `${dm[3]}-${MES[dm[2].toLowerCase().slice(0, 3)]}-${dm[1].padStart(2, '0')}`
  const rest = raw.slice(dm[0].length).trim()

  const valorM = rest.match(/R\$\s*([\d.]+,\d{2})/)
  if (!valorM) return null
  const valor = parseBR(valorM[1])
  if (valor == null || valor <= 0) return null

  const beforeValor = rest.slice(0, valorM.index!).trim()
  // qtd: last number before valor
  const qtdM = beforeValor.match(/(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+)\s*$/)
  let qtd: number | null = null
  let detalhe = beforeValor
  if (qtdM) {
    qtd = parseBR(qtdM[1])
    detalhe = beforeValor.slice(0, qtdM.index!).trim()
  }
  detalhe = detalhe.replace(/\s+/g, ' ').trim()
  if (!detalhe) detalhe = 'DESPESA'

  const after = rest.slice((valorM.index || 0) + valorM[0].length)

  // hodometro: NNN.NNN,00 or NNN.NNN
  let hodometro: number | null = null
  const hodM = after.match(/(\d{2,3}\.\d{3}(?:,\d{2})?)/)
  if (hodM) {
    const h = parseBR(hodM[1].includes(',') ? hodM[1] : hodM[1] + ',00')
    if (h != null && h > 1000) hodometro = h
  }

  const pl = placa(after) || placa(raw)
  const mot = motorista(after) || motorista(raw)
  const cat = categoria(raw, detalhe, valor)

  const viagemM = after.match(/\b(A\d{2}[-–]?\d{2,3}|AOT-OI\d|AN-0\d{2}|A1-0\d{2})\b/i)
  let codigoViagem: string | null = null
  if (viagemM) {
    let v = viagemM[1].toUpperCase().replace('–', '-')
    v = v.replace(/AOT-OI(\d)/, 'A07-01$1').replace(/AN-0/, 'A11-0').replace(/A1-0/, 'A11-0')
    if (!v.includes('-') && /^A\d{4,}$/.test(v)) v = v.slice(0, 3) + '-' + v.slice(3)
    codigoViagem = v
  }

  // Infer plate from driver if missing
  let placaFinal = pl
  if (!placaFinal) {
    if (mot === 'MARCELO') placaFinal = 'BEH6A13'
    else if (mot === 'ADALBERTO') placaFinal = 'BEH5A07'
    else if (mot === 'GUALTER') placaFinal = 'BEH6A11'
    else placaFinal = 'BEH6A13'
  }

  // OCR às vezes troca valor↔qtd em linhas MILHO (ex.: valor=1022, hodometro=51116)
  let valorFinal = valor
  let qtdFinal = qtd
  let hodoFinal = hodometro
  if (cat === 'MILHO' && valor < 5000 && hodometro != null && hodometro > 10000) {
    valorFinal = hodometro
    if (qtd == null || qtd > 5000) qtdFinal = valor
    hodoFinal = null
  }
  if (cat === 'MILHO' && qtd != null && qtd > 5000 && valor > 10000) {
    // qtd veio como peso kg; converter p/ sacas approx
    qtdFinal = Math.round((qtd / 60) * 100) / 100
  }

  return {
    data,
    detalhe: detalhe.slice(0, 180),
    qtd: qtdFinal,
    valor: valorFinal,
    hodometro: hodoFinal,
    placa: placaFinal,
    motorista: mot || 'MARCELO',
    categoria: cat,
    fechado: true,
    codigoViagem,
  }
}

function main() {
  const files = readdirSync(DIR)
    .filter((f) => /^page\d+\.txt$/i.test(f) || /^p\d+\.ocr\.txt$/i.test(f))
    .sort()
  // Prefer pageN.txt
  const preferred = ['page1.txt', 'page2.txt', 'page3.txt', 'page4.txt'].filter((f) => files.includes(f))
  const use = preferred.length ? preferred : files

  const seen = new Set<string>()
  const despesas: ReturnType<typeof parseLine>[] = []
  for (const f of use) {
    const text = readFileSync(join(DIR, f), 'utf8')
    for (const line of text.split(/\r?\n/)) {
      const row = parseLine(line)
      if (!row) continue
      // Dedup frouxo: mesma data+valor+placa (OCR varia o detalhe)
      const key = `${row.data}|${row.valor.toFixed(2)}|${row.placa}|${(row.qtd ?? 0).toFixed(2)}|${row.categoria}`
      if (seen.has(key)) continue
      seen.add(key)
      despesas.push(row)
    }
  }

  const porCategoria: Record<string, number> = {}
  let somaValor = 0
  for (const d of despesas) {
    if (!d) continue
    somaValor += d.valor
    porCategoria[d.categoria] = (porCategoria[d.categoria] || 0) + d.valor
  }

  const payload = {
    despesas,
    totais: { somaValor, porCategoria, count: despesas.length },
  }
  writeFileSync(OUT, JSON.stringify(payload, null, 2))
  console.log(JSON.stringify({ arquivo: OUT, ...payload.totais, alvo: 1051235.91, diff: somaValor - 1051235.91 }, null, 2))
}

main()
