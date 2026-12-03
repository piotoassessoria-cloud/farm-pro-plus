import type { NotaFiscalEmitida } from '@/components/nota-fiscal/types'
import { valoresComerciais } from '@/lib/nfe/valores-comerciais'
import { lerDadosXmlNfe } from '@/lib/nfe/xml-nfe-leitura'

function quaseIgual(a: number, b: number) {
  return Math.round(a * 100) === Math.round(b * 100)
}

/**
 * Totais fiscais da nota: prioriza vNF/vProd do XML autorizado (DANFE);
 * senão recalcula com a regra SEFAZ 629 (qCom×vUnCom em 4 casas).
 */
export function corrigirTotaisFiscaisNota(nota: NotaFiscalEmitida): NotaFiscalEmitida {
  const xml = nota.xmlAutorizado?.trim()
  if (xml) {
    const dados = lerDadosXmlNfe(xml)
    if (dados && dados.totalNota > 0) {
      const produtos = nota.produtos.map((item, index) => {
        const xmlItem = dados.produtos[index]
        if (!xmlItem) {
          const comercial = valoresComerciais(item.quantidade, item.valorUnitario)
          return {
            ...item,
            quantidade: comercial.quantidade || item.quantidade,
            valorUnitario: comercial.valorUnitario || item.valorUnitario,
          }
        }
        return {
          ...item,
          quantidade: xmlItem.quantidade,
          valorUnitario: xmlItem.valorUnitario,
          ncm: xmlItem.ncm || item.ncm,
          cfop: xmlItem.cfop || item.cfop,
          unidade: xmlItem.unidade || item.unidade,
        }
      })
      return {
        ...nota,
        produtos,
        subtotal: dados.totalProdutos,
        desconto: dados.desconto,
        total: dados.totalNota,
      }
    }
  }

  const comerciais = nota.produtos.map((item) => valoresComerciais(item.quantidade, item.valorUnitario))
  const subtotalCentavos = comerciais.reduce((acc, item) => acc + item.totalCentavos, 0)
  const subtotal = subtotalCentavos / 100
  const descontoCentavos = Math.min(Math.round((nota.desconto || 0) * 100), subtotalCentavos)
  const desconto = descontoCentavos / 100
  return {
    ...nota,
    produtos: nota.produtos.map((item, index) => {
      const comercial = comerciais[index]!
      if (!(comercial.quantidade > 0) || !(comercial.valorUnitario > 0)) return item
      return {
        ...item,
        quantidade: comercial.quantidade,
        valorUnitario: comercial.valorUnitario,
      }
    }),
    subtotal,
    desconto,
    total: (subtotalCentavos - descontoCentavos) / 100,
  }
}

export function totaisFiscaisDiferem(antes: NotaFiscalEmitida, depois: NotaFiscalEmitida) {
  if (!quaseIgual(antes.total, depois.total) || !quaseIgual(antes.subtotal, depois.subtotal)) return true
  if (!quaseIgual(antes.desconto || 0, depois.desconto || 0)) return true
  if (antes.produtos.length !== depois.produtos.length) return true
  return antes.produtos.some((item, index) => {
    const outro = depois.produtos[index]
    if (!outro) return true
    return !quaseIgual(item.quantidade, outro.quantidade) || !quaseIgual(item.valorUnitario, outro.valorUnitario)
  })
}
