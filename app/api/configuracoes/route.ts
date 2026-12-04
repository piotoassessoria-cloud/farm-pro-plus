import { exigirSessao } from '@/lib/auth'
import {
  atualizarConfiguracaoEmissor,
  avancarNumeroAposDuplicidade,
  obterConfiguracaoEmissor,
  reservarNumeroMdfeEmissor,
  reservarNumeroNfeEmissor,
  type ConfiguracaoEmissorDto,
} from '@/lib/configuracoes-emissor'
import { prisma } from '@/lib/db'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  try {
    const config = await obterConfiguracaoEmissor(gate.contaId)
    return Response.json({ ok: true, config })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao ler configurações.')
  }
}

export async function PUT(request: Request) {
  return salvar(request)
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }

  const obj = (corpo && typeof corpo === 'object' ? corpo : {}) as Record<string, unknown>

  if (obj.reservarNfe === true || obj.acao === 'reservar-nfe') {
    try {
      const seriePreferida =
        obj.seriePreferida != null ? Number(obj.seriePreferida) : undefined
      const serie =
        seriePreferida != null && Number.isFinite(seriePreferida)
          ? seriePreferida
          : (await obterConfiguracaoEmissor(gate.contaId)).serieNfe
      const numerosUsados = await numerosNfeUsadosNaSerie(serie, gate.contaId)
      const reservado = await reservarNumeroNfeEmissor({
        contaId: gate.contaId,
        seriePreferida: Number.isFinite(seriePreferida) ? seriePreferida : undefined,
        numerosUsados,
      })
      const config = await obterConfiguracaoEmissor(gate.contaId)
      return Response.json({ ok: true, ...reservado, config })
    } catch (error) {
      return respostaDeErro(error, 'Falha ao reservar numeração da NF-e.')
    }
  }

  if (obj.reservarMdfe === true || obj.acao === 'reservar-mdfe') {
    try {
      const seriePreferida =
        obj.seriePreferida != null ? Number(obj.seriePreferida) : undefined
      const reservado = await reservarNumeroMdfeEmissor({
        contaId: gate.contaId,
        seriePreferida: Number.isFinite(seriePreferida) ? seriePreferida : undefined,
      })
      const config = await obterConfiguracaoEmissor(gate.contaId)
      return Response.json({ ok: true, ...reservado, config })
    } catch (error) {
      return respostaDeErro(error, 'Falha ao reservar numeração do MDF-e.')
    }
  }

  if (obj.avancarDuplicidade === true || obj.acao === 'avancar-duplicidade') {
    try {
      const tipo = String(obj.tipo || '').toLowerCase() === 'mdfe' ? 'mdfe' : 'nfe'
      const serie = Number(obj.serie)
      const numero = Number(obj.numero)
      if (!(serie >= 1) || !(numero >= 1)) {
        return jsonErro(400, 'Informe série e número válidos para avançar após duplicidade.')
      }
      const config = await avancarNumeroAposDuplicidade(tipo, serie, numero, gate.contaId)
      const proximo =
        tipo === 'mdfe'
          ? Math.max(config.ultimoNumeroMdfe, numero) + 1
          : Math.max(config.ultimoNumeroNfe, numero) + 1
      return Response.json({ ok: true, config, proximo })
    } catch (error) {
      return respostaDeErro(error, 'Falha ao avançar numeração após duplicidade.')
    }
  }

  return salvarComCorpo(obj, gate.contaId)
}

async function salvar(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  return salvarComCorpo(
    (corpo && typeof corpo === 'object' ? corpo : {}) as Record<string, unknown>,
    gate.contaId,
  )
}

async function salvarComCorpo(obj: Record<string, unknown>, contaId: string) {
  try {
    const patch: Parameters<typeof atualizarConfiguracaoEmissor>[0] = {}
    if ('serieAtual' in obj) patch.serieAtual = Number(obj.serieAtual)
    if ('serieNfe' in obj) patch.serieNfe = Number(obj.serieNfe)
    if ('ultimoNumeroNfe' in obj) patch.ultimoNumeroNfe = Number(obj.ultimoNumeroNfe)
    if ('serieMdfe' in obj) patch.serieMdfe = Number(obj.serieMdfe)
    if ('ultimoNumeroMdfe' in obj) patch.ultimoNumeroMdfe = Number(obj.ultimoNumeroMdfe)
    if ('ambienteSefaz' in obj) patch.ambienteSefaz = Number(obj.ambienteSefaz)
    if ('aliquotaFunrural' in obj) patch.aliquotaFunrural = Number(obj.aliquotaFunrural)
    if ('contadorNome' in obj) patch.contadorNome = String(obj.contadorNome ?? '')
    if ('contadorCnpj' in obj) patch.contadorCnpj = String(obj.contadorCnpj ?? '')
    if ('contadorEmail' in obj) patch.contadorEmail = String(obj.contadorEmail ?? '')

    const config: ConfiguracaoEmissorDto = await atualizarConfiguracaoEmissor(patch, contaId)
    return Response.json({ ok: true, config })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao salvar configurações.')
  }
}

async function numerosNfeUsadosNaSerie(serie: number, contaId: string): Promise<number[]> {
  const rows = await prisma.notaFiscal.findMany({
    where: { serie, origemNota: 'EMITIDA', contaId },
    select: { numeroNota: true },
  })
  return rows.map((r) => r.numeroNota)
}
