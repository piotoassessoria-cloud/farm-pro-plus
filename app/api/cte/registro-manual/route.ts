import { exigirSessao } from '@/lib/auth'
import { registrarCteSemXml } from '@/lib/cte/registro-manual'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'
import { prisma } from '@/lib/db'
import { parseChavesNfe } from '@/lib/cte/ui'
export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let dado: {
    chaveAcesso?: string
    emitenteNome?: string
    emitenteCnpjCpf?: string
    dataEmissao?: string
    valorPrestacao?: number
    ufInicio?: string
    ufFim?: string
    numero?: number
    serie?: number
    pesoKg?: number
    centroCustoFazendaId?: string | null
    safraId?: string | null
    observacao?: string
  }
  try {
    dado = (await request.json()) as typeof dado
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }

  if (!dado.chaveAcesso || !dado.emitenteNome || !dado.dataEmissao || !(Number(dado.valorPrestacao) > 0)) {
    return jsonErro(400, 'Informe chave, transportadora, data de emissão e valor do frete.')
  }

  try {
    const { id, novo } = await registrarCteSemXml(
      {
        chaveAcesso: dado.chaveAcesso,
        emitenteNome: dado.emitenteNome,
        emitenteCnpjCpf: dado.emitenteCnpjCpf,
        dataEmissao: dado.dataEmissao,
        valorPrestacao: Number(dado.valorPrestacao),
        ufInicio: dado.ufInicio,
        ufFim: dado.ufFim,
        numero: dado.numero,
        serie: dado.serie,
        pesoKg: dado.pesoKg,
        centroCustoFazendaId: dado.centroCustoFazendaId,
        safraId: dado.safraId,
        observacao: dado.observacao,
      },
      gate.contaId,
    )
    const item = await prisma.cteDocumento.findUnique({ where: { id } })
    return Response.json({
      ok: true,
      novo,
      mensagem: novo
        ? 'CT-e registrado sem XML (frete tomado).'
        : 'CT-e atualizado (já existia nesta conta).',
      item: item
        ? {
            ...item,
            dataEmissao: item.dataEmissao.toISOString(),
            chavesNfeVinculadas: parseChavesNfe(item.chavesNfeVinculadas),
          }
        : null,
    })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao registrar CT-e.')
  }
}
