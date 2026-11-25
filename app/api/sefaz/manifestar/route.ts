import { exigirSessao } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { cienciaEBaixarXmlRecebida } from '@/lib/nfe/baixar-xml-recebida'
import { registrarManifestacao } from '@/lib/nfe/manifestacao'
import type { PedidoManifestacao, TipoManifestacaoDestinatario } from '@/lib/nfe/tipos'

type Corpo = PedidoManifestacao & {
  /** Quando true (padrão em ciência/confirmação), busca o XML completo na DistDFe. */
  baixarXml?: boolean
  produtorId?: string
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: Corpo
  try {
    corpo = (await request.json()) as Corpo
  } catch {
    return Response.json({ autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' }, { status: 400 })
  }

  const tipo = corpo.tipo as TipoManifestacaoDestinatario
  const deveBaixar = corpo.baixarXml !== false && (tipo === 'ciencia' || tipo === 'confirmacao')

  if (deveBaixar && tipo === 'ciencia') {
    let uf = 'PA'
    if (corpo.produtorId) {
      const produtor = await prisma.produtor.findFirst({
        where: { id: corpo.produtorId, contaId: gate.contaId },
        select: { uf: true },
      })
      if (produtor?.uf) uf = produtor.uf
    }
    const resultado = await cienciaEBaixarXmlRecebida({
      certificadoPfx: corpo.certificadoPfx,
      certificadoSenha: corpo.certificadoSenha,
      documento: corpo.documento,
      chave: corpo.chave,
      uf,
      ambiente: corpo.ambiente,
      produtorId: corpo.produtorId,
      contaId: gate.contaId,
      registrarCiencia: true,
    })
    return Response.json({
      ...resultado.manifesto,
      autorizado:
        resultado.manifesto.autorizado ||
        resultado.manifesto.cStat === '135' ||
        resultado.manifesto.cStat === '136' ||
        resultado.xmlBaixado,
      xmlBaixado: resultado.xmlBaixado,
      nfeRecebidaId: resultado.nfeRecebidaId,
    })
  }

  const retorno = await registrarManifestacao(corpo)
  const ok = retorno.cStat === '135' || retorno.cStat === '136' || retorno.autorizado
  if (!ok) return Response.json(retorno)

  if (deveBaixar && tipo === 'confirmacao') {
    let uf = 'PA'
    if (corpo.produtorId) {
      const produtor = await prisma.produtor.findFirst({
        where: { id: corpo.produtorId, contaId: gate.contaId },
        select: { uf: true },
      })
      if (produtor?.uf) uf = produtor.uf
    }
    const resultado = await cienciaEBaixarXmlRecebida({
      certificadoPfx: corpo.certificadoPfx,
      certificadoSenha: corpo.certificadoSenha,
      documento: corpo.documento,
      chave: corpo.chave,
      uf,
      ambiente: corpo.ambiente,
      produtorId: corpo.produtorId,
      contaId: gate.contaId,
      registrarCiencia: false,
    })
    return Response.json({
      ...retorno,
      autorizado: true,
      xmlBaixado: resultado.xmlBaixado,
      nfeRecebidaId: resultado.nfeRecebidaId,
    })
  }

  return Response.json({
    ...retorno,
    autorizado: true,
    xmlBaixado: false,
  })
}
