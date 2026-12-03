/** Extrai campos típicos do DACTE (PDF) para pré-preencher o registro de frete tomado. */

export type DadosDactePdf = {
  chaveAcesso?: string
  numero?: number
  serie?: number
  emitenteNome?: string
  emitenteCnpjCpf?: string
  dataEmissao?: string
  ufInicio?: string
  ufFim?: string
  valorPrestacao?: number
  pesoKg?: number
  textoBruto?: string
}

export async function extrairTextoPdf(buffer: Buffer): Promise<string> {
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true }).promise
    let text = ''
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      text +=
        content.items.map((it) => ('str' in it ? String(it.str) : '')).join(' ') + '\n'
    }
    if (text.trim()) return text
  } catch {
    /* fallback literal abaixo */
  }

  const s = buffer.toString('latin1')
  return [...s.matchAll(/\((?:\\.|[^\\)]){2,}\)/g)]
    .map((m) =>
      m[0]
        .slice(1, -1)
        .replace(/\\([nrt()\\])/g, (_, c: string) =>
          c === 'n' ? '\n' : c === 'r' ? '' : c === 't' ? '\t' : c,
        ),
    )
    .filter((t) => /[A-Za-zÀ-ú0-9$R]/.test(t))
    .join(' ')
}

export function parseTextoDacte(texto: string, chaveHint?: string): DadosDactePdf {
  const limpo = texto.replace(/\s+/g, ' ').trim()
  const chave =
    (limpo.match(/\b(\d{44})\b/) || [])[1] ||
    (chaveHint || '').replace(/\D/g, '').slice(0, 44) ||
    undefined

  const numero =
    num(
      (limpo.match(/(?:N[ºo°.]?\s*(?:CT-?e)?|CT-?e\s*N[ºo°. ]*)\s*(\d{1,9})/i) || [])[1] ||
        (chave && chave.length === 44 ? chave.slice(25, 34) : ''),
    ) || undefined
  const serie =
    num(
      (limpo.match(/S[ée]rie[:\s]*(\d{1,3})/i) || [])[1] ||
        (chave && chave.length === 44 ? chave.slice(22, 25) : ''),
    ) || undefined

  const cnpjEmit =
    (limpo.match(/(?:CNPJ[:\s]*)(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i) || [])[1] ||
    (chave && chave.length === 44 ? chave.slice(6, 20) : '') ||
    ''
  const emitenteCnpjCpf = cnpjEmit.replace(/\D/g, '')

  const emitenteNome =
    (limpo.match(/(?:EMITENTE|TRANSPORTADORA|PRESTADOR)[:\s]*([A-ZÁÉÍÓÚÃÕÂÊÔÇ0-9][A-ZÁÉÍÓÚÃÕÂÊÔÇ0-9\s\.\&\-]{4,80})/i) ||
      [])[1]?.trim() || undefined

  const dataBr =
    (limpo.match(/(?:DATA\s*(?:DE\s*)?EMISS[AÃ]O|EMISS[AÃ]O)[:\s]*(\d{2}\/\d{2}\/\d{4})/i) || [])[1] ||
    (limpo.match(/\b(\d{2}\/\d{2}\/\d{4})\b/) || [])[1]
  const dataEmissao = dataBr ? brParaIso(dataBr) : undefined

  const percurso =
    limpo.match(/\b([A-Z]{2})\s*(?:→|->|–|-|\/|para|PARA)\s*([A-Z]{2})\b/) ||
    limpo.match(/UF\s*Ini[^\w]*([A-Z]{2}).{0,40}UF\s*Fim[^\w]*([A-Z]{2})/i) ||
    limpo.match(/In[íi]cio[^\w]*([A-Z]{2}).{0,40}Fim[^\w]*([A-Z]{2})/i)

  const valorRaw =
    (limpo.match(/(?:VALOR\s*(?:TOTAL\s*)?(?:DA\s*)?PRESTA[CÇ][AÃ]O|V\.?\s*T\.?\s*PREST|TOTAL\s*A\s*RECEBER|VALOR\s*DO\s*FRETE)[^\d]{0,20}R?\$?\s*([\d.]+,\d{2})/i) ||
      [])[1] ||
    (limpo.match(/R\$\s*([\d.]+,\d{2})/) || [])[1]
  const valorPrestacao = valorRaw ? moedaBr(valorRaw) : undefined

  const pesoRaw =
    (limpo.match(/(?:PESO|PESO\s*BRUTO|CARGA)[^\d]{0,15}([\d.]+(?:,\d+)?)\s*(?:kg|KG)?/i) || [])[1]
  const pesoKg = pesoRaw ? moedaBr(pesoRaw.includes(',') ? pesoRaw : `${pesoRaw},00`) : undefined

  return {
    chaveAcesso: chave && chave.length === 44 ? chave : undefined,
    numero,
    serie,
    emitenteNome,
    emitenteCnpjCpf: emitenteCnpjCpf.length >= 11 ? emitenteCnpjCpf : undefined,
    dataEmissao,
    ufInicio: percurso?.[1]?.toUpperCase(),
    ufFim: percurso?.[2]?.toUpperCase(),
    valorPrestacao,
    pesoKg,
    textoBruto: limpo.slice(0, 4000),
  }
}

export async function lerDactePdf(buffer: Buffer, chaveHint?: string): Promise<DadosDactePdf> {
  const texto = await extrairTextoPdf(buffer)
  return parseTextoDacte(texto, chaveHint)
}

function num(v: string | undefined): number {
  const n = Number(String(v || '').replace(/\D/g, ''))
  return Number.isFinite(n) ? n : 0
}

function moedaBr(v: string): number {
  const limpo = v.replace(/\./g, '').replace(',', '.')
  const n = Number(limpo)
  return Number.isFinite(n) ? n : 0
}

function brParaIso(br: string): string {
  const [d, m, y] = br.split('/')
  if (!d || !m || !y) return new Date().toISOString().slice(0, 10)
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
}
