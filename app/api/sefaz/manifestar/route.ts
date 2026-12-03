import { exigirSessao } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { consultarDistribuicao } from '@/lib/nfe/distribuicao'
import { registrarManifestacao } from '@/lib/nfe/manifestacao'
import { upsertNfeRecebidaDeDocumento } from '@/lib/nfe-recebida'
import type { PedidoManifestacao, TipoManifestacaoDestinatario } from '@/lib/nfe/tipos'
import { jsonErro } from '@/lib/api-resposta'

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
    return jsonErro(400, 'Pedido inválido.', { autorizado: false, cStat: '', xMotivo: 'Pedido inválido.' })
  }

  const retorno = await registrarManifestacao(corpo)
  const ok = retorno.cStat === '135' || retorno.cStat === '136' || retorno.autorizado
  if (!ok) return Response.json(retorno)

  const tipo = corpo.tipo as TipoManifestacaoDestinatario
  const deveBaixar = corpo.baixarXml !== false && (tipo === 'ciencia' || tipo === 'confirmacao')
  let xmlBaixado = false
  let nfeRecebidaId: string | undefined

  if (deveBaixar) {
    try {
      const chave = String(corpo.chave || '').replace(/\D/g, '')
      const dist = await consultarDistribuicao({
        certificadoPfx: corpo.certificadoPfx,
        certificadoSenha: corpo.certificadoSenha,
        documento: corpo.documento,
        uf: 'PA',
        chave,
        ambiente: corpo.ambiente === 'homologacao' ? 'homologacao' : 'producao',
      })

      let produtorId = corpo.produtorId || null
      if (!produtorId) {
        const doc = String(corpo.documento || '').replace(/\D/g, '')
        const produtor = await prisma.produtor.findFirst({
          where: {
            contaId: gate.contaId,
            documento: { contains: doc.slice(-11) },
          },
        })
        produtorId = produtor?.id || null
      }

      for (const documento of dist.documentos) {
        if (documento.tipo !== 'nota') continue
        const row = await upsertNfeRecebidaDeDocumento({
          produtorId,
          contaId: gate.contaId,
          documento,
        })
        if (row?.payloadXml) {
          xmlBaixado = true
          nfeRecebidaId = row.id
          if (row.resumo === false && row.statusProcessamento === 'PENDENTE') {
            await prisma.nfeRecebida.update({
              where: { id: row.id },
              data: { statusProcessamento: 'EM_REVISAO' },
            })
          }
          break
        }
      }
    } catch {
      /* a manifestação já foi registrada; o XML pode ser baixado depois */
    }
  }

  return Response.json({
    ...retorno,
    autorizado: true,
    xmlBaixado,
    nfeRecebidaId,
  })
}
