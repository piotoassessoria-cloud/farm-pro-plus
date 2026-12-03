import {
  atualizarConfiguracaoEmissor,
  obterConfiguracaoEmissor,
  reservarNumeroNfeEmissor,
  type ConfiguracaoEmissorDto,
} from '@/lib/configuracoes-emissor'
import { prisma } from '@/lib/db'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  try {
    const config = await obterConfiguracaoEmissor()
    return Response.json({ ok: true, config })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao ler configurações.'
    return jsonErro(500, mensagem)
  }
}

export async function PUT(request: Request) {
  return salvar(request)
}

export async function POST(request: Request) {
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
      const numerosUsados = await numerosNfeUsadosNaSerie(
        seriePreferida != null && Number.isFinite(seriePreferida)
          ? seriePreferida
          : (await obterConfiguracaoEmissor()).serieAtual,
      )
      const reservado = await reservarNumeroNfeEmissor({
        seriePreferida: Number.isFinite(seriePreferida) ? seriePreferida : undefined,
        numerosUsados,
      })
      const config = await obterConfiguracaoEmissor()
      return Response.json({ ok: true, ...reservado, config })
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : 'Falha ao reservar numeração.'
      return jsonErro(500, mensagem)
    }
  }

  return salvarComCorpo(obj)
}

async function salvar(request: Request) {
  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  return salvarComCorpo((corpo && typeof corpo === 'object' ? corpo : {}) as Record<string, unknown>)
}

async function salvarComCorpo(obj: Record<string, unknown>) {
  try {
    const patch: Parameters<typeof atualizarConfiguracaoEmissor>[0] = {}
    if ('serieAtual' in obj) patch.serieAtual = Number(obj.serieAtual)
    if ('ultimoNumeroNfe' in obj) patch.ultimoNumeroNfe = Number(obj.ultimoNumeroNfe)
    if ('ambienteSefaz' in obj) patch.ambienteSefaz = Number(obj.ambienteSefaz)
    if ('aliquotaFunrural' in obj) patch.aliquotaFunrural = Number(obj.aliquotaFunrural)
    if ('contadorNome' in obj) patch.contadorNome = String(obj.contadorNome ?? '')
    if ('contadorCnpj' in obj) patch.contadorCnpj = String(obj.contadorCnpj ?? '')
    if ('contadorEmail' in obj) patch.contadorEmail = String(obj.contadorEmail ?? '')

    const config: ConfiguracaoEmissorDto = await atualizarConfiguracaoEmissor(patch)
    return Response.json({ ok: true, config })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao salvar configurações.'
    return jsonErro(500, mensagem)
  }
}

async function numerosNfeUsadosNaSerie(serie: number): Promise<number[]> {
  const rows = await prisma.notaFiscal.findMany({
    where: { serie, origemNota: 'EMITIDA' },
    select: { numeroNota: true },
  })
  return rows.map((r) => r.numeroNota)
}
