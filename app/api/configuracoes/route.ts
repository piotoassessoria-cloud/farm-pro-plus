import {
  atualizarConfiguracaoEmissor,
  avancarNumeroAposDuplicidade,
  obterConfiguracaoEmissor,
  reservarNumeroMdfeEmissor,
  reservarNumeroNfeEmissor,
  type ConfiguracaoEmissorDto,
} from '@/lib/configuracoes-emissor'
import { prisma } from '@/lib/db'

export async function GET() {
  try {
    const config = await obterConfiguracaoEmissor()
    return Response.json({ ok: true, config })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao ler configurações.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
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
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }

  const obj = (corpo && typeof corpo === 'object' ? corpo : {}) as Record<string, unknown>
  if (obj.reservarNfe === true || obj.acao === 'reservar-nfe') {
    try {
      const seriePreferida =
        obj.seriePreferida != null ? Number(obj.seriePreferida) : undefined
      const serie =
        seriePreferida != null && Number.isFinite(seriePreferida)
          ? seriePreferida
          : (await obterConfiguracaoEmissor()).serieNfe
      const numerosUsados = await numerosNfeUsadosNaSerie(serie)
      const reservado = await reservarNumeroNfeEmissor({
        seriePreferida: Number.isFinite(seriePreferida) ? seriePreferida : undefined,
        numerosUsados,
      })
      const config = await obterConfiguracaoEmissor()
      return Response.json({ ok: true, ...reservado, config })
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : 'Falha ao reservar numeração.'
      return Response.json({ ok: false, erro: mensagem }, { status: 500 })
    }
  }

  if (obj.reservarMdfe === true || obj.acao === 'reservar-mdfe') {
    try {
      const seriePreferida =
        obj.seriePreferida != null ? Number(obj.seriePreferida) : undefined
      const serie =
        seriePreferida != null && Number.isFinite(seriePreferida)
          ? seriePreferida
          : (await obterConfiguracaoEmissor()).serieMdfe
      const numerosUsados = await numerosMdfeUsadosNaSerie(serie)
      const reservado = await reservarNumeroMdfeEmissor({
        seriePreferida: Number.isFinite(seriePreferida) ? seriePreferida : undefined,
        numerosUsados,
      })
      const config = await obterConfiguracaoEmissor()
      return Response.json({ ok: true, ...reservado, config })
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : 'Falha ao reservar numeração MDF-e.'
      return Response.json({ ok: false, erro: mensagem }, { status: 500 })
    }
  }

  if (obj.avancarDuplicidade === true || obj.acao === 'avancar-duplicidade') {
    try {
      const tipo = obj.tipo === 'nfe' ? 'nfe' : 'mdfe'
      const serie = Number(obj.serie)
      const numero = Number(obj.numero)
      if (!(serie >= 1) || !(numero >= 1)) {
        return Response.json({ ok: false, erro: 'Informe série e número válidos.' }, { status: 400 })
      }
      const config = await avancarNumeroAposDuplicidade(tipo, serie, numero)
      return Response.json({
        ok: true,
        config,
        proximo: Math.max(tipo === 'nfe' ? config.ultimoNumeroNfe : config.ultimoNumeroMdfe, numero) + 1,
      })
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : 'Falha ao avançar numeração.'
      return Response.json({ ok: false, erro: mensagem }, { status: 500 })
    }
  }

  return salvarComCorpo(obj)
}

async function salvar(request: Request) {
  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  return salvarComCorpo((corpo && typeof corpo === 'object' ? corpo : {}) as Record<string, unknown>)
}

async function salvarComCorpo(obj: Record<string, unknown>) {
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

    const config: ConfiguracaoEmissorDto = await atualizarConfiguracaoEmissor(patch)
    return Response.json({ ok: true, config })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao salvar configurações.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

async function numerosNfeUsadosNaSerie(serie: number): Promise<number[]> {
  const rows = await prisma.notaFiscal.findMany({
    where: { serie, origemNota: 'EMITIDA' },
    select: { numeroNota: true },
  })
  return rows.map((r) => r.numeroNota)
}

async function numerosMdfeUsadosNaSerie(serie: number): Promise<number[]> {
  const rows = await prisma.notaFiscal.findMany({
    where: { origemNota: 'EMITIDA' },
    select: { payload: true },
  })
  const usados: number[] = []
  for (const row of rows) {
    try {
      const nota = JSON.parse(row.payload) as {
        manifesto?: { serie?: number; numero?: number; status?: string }
      }
      const m = nota.manifesto
      if (!m || m.serie !== serie) continue
      if (!(Number(m.numero) >= 1)) continue
      // Só conta números de MDF-e realmente autorizados/encerrados/cancelados na SEFAZ
      if (m.status === 'AUTORIZADO' || m.status === 'ENCERRADO' || m.status === 'CANCELADO') {
        // Ignora inconsistentes (chave antiga) — tratados como não usados localmente
        const chave = String((m as { chave?: string }).chave || '').replace(/\D/g, '')
        if (chave.length === 44) {
          const aa = 2000 + (Number(chave.slice(2, 4)) || 0)
          if (aa > 2000 && aa < new Date().getFullYear() - 1) continue
        }
        usados.push(Number(m.numero))
      }
    } catch {
      /* payload inválido */
    }
  }
  return usados
}
