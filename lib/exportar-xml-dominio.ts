import { lerNotasCache, dadosLocaisProntos } from '@/lib/dados-locais'
import { lerItem } from '@/lib/sessao'
import { baixarBlob, montarZipStore, type ArquivoZip } from '@/lib/zip-store'

export type NotaXmlExportavel = {
  numero: string | number
  chave?: string
  xml?: string | null
  origem?: string
}

export function notasAutorizadasParaDominio(): NotaXmlExportavel[] {
  if (typeof window === 'undefined') return []
  try {
    const notas = dadosLocaisProntos()
      ? lerNotasCache()
      : (() => {
          const bruto = lerItem('notas_fiscais')
          if (!bruto) return []
          const parsed = JSON.parse(bruto) as Array<{
            numeroNota?: number
            chaveAcesso?: string
            status?: string
            xmlAutorizado?: string
          }>
          return Array.isArray(parsed) ? parsed : []
        })()
    return notas
      .filter((item) => item.status === 'AUTORIZADA' && item.xmlAutorizado)
      .map((item) => ({
        numero: item.numeroNota ?? '',
        chave: item.chaveAcesso,
        xml: item.xmlAutorizado,
      }))
  } catch {
    return []
  }
}

export function arquivosXmlDominio(notas: NotaXmlExportavel[]): ArquivoZip[] {
  const arquivos: ArquivoZip[] = []
  const usados = new Set<string>()
  for (const nota of notas) {
    const xml = (nota.xml || '').trim()
    if (!xml) continue
    const chave = (nota.chave || '').replace(/\D/g, '')
    const base = chave.length === 44 ? `NFe-${nota.numero}-${chave}` : `NFe-${nota.numero}`
    let nome = `${base}.xml`
    let n = 2
    while (usados.has(nome)) {
      nome = `${base}-${n}.xml`
      n += 1
    }
    usados.add(nome)
    arquivos.push({ nome, conteudo: xml })
  }
  return arquivos
}

export function exportarXmlDominio(notas: NotaXmlExportavel[]): { ok: true; quantidade: number } | { ok: false; erro: string } {
  const arquivos = arquivosXmlDominio(notas)
  if (arquivos.length === 0) {
    return { ok: false, erro: 'Nenhuma nota autorizada com XML selecionada.' }
  }
  const data = new Date()
  const carimbo = `${data.getFullYear()}${String(data.getMonth() + 1).padStart(2, '0')}${String(data.getDate()).padStart(2, '0')}`
  baixarBlob(montarZipStore(arquivos), `dominio-nfe-${carimbo}.zip`)
  return { ok: true, quantidade: arquivos.length }
}
