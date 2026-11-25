import { exigirSessao } from '@/lib/auth'
import {
  atualizarOperacaoComBaixa,
  excluirOperacao,
  listarOperacoes,
  registrarOperacaoComBaixa,
  SaldoInsuficienteError,
  type InsumoOperacaoInput,
} from '@/lib/persistencia-modulos'

function parseInsumos(dado: Record<string, unknown>): InsumoOperacaoInput[] {
  if (Array.isArray(dado.insumos) && dado.insumos.length > 0) {
    return dado.insumos.map((raw) => {
      const item = raw as Record<string, unknown>
      return {
        itemEstoqueId: String(item.itemEstoqueId || ''),
        modo: item.modo === 'dose_ha' ? 'dose_ha' : 'total',
        quantidade: item.quantidade != null ? Number(item.quantidade) : undefined,
        dosePorHectare: item.dosePorHectare != null ? Number(item.dosePorHectare) : undefined,
      }
    })
  }
  if (dado.itemEstoqueId) {
    return [
      {
        itemEstoqueId: String(dado.itemEstoqueId),
        modo: dado.modo === 'dose_ha' ? 'dose_ha' : 'total',
        quantidade:
          dado.quantidadeAplicada != null
            ? Number(dado.quantidadeAplicada)
            : dado.quantidade != null
              ? Number(dado.quantidade)
              : undefined,
        dosePorHectare: dado.dosePorHectare != null ? Number(dado.dosePorHectare) : undefined,
      },
    ]
  }
  return []
}

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const safraId = url.searchParams.get('safraId') || undefined
  const talhaoId = url.searchParams.get('talhaoId') || undefined
  const tipoOperacao = url.searchParams.get('tipoOperacao') || undefined
  const operacoes = await listarOperacoes({
    contaId: gate.contaId,
    safraId,
    talhaoId,
    tipoOperacao,
  })
  return Response.json({ operacoes })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }

  for (const chave of ['safraId', 'talhaoId', 'tipoOperacao', 'dataOperacao'] as const) {
    if (dado[chave] == null || dado[chave] === '') {
      return Response.json({ ok: false, erro: `Campo obrigatório: ${chave}.` }, { status: 400 })
    }
  }

  const insumos = parseInsumos(dado)
  if (!insumos.length) {
    return Response.json({ ok: false, erro: 'Informe ao menos um insumo do estoque.' }, { status: 400 })
  }

  try {
    const resultado = await registrarOperacaoComBaixa({
      contaId: gate.contaId,
      safraId: String(dado.safraId),
      talhaoId: String(dado.talhaoId),
      tipoOperacao: String(dado.tipoOperacao),
      dataOperacao: String(dado.dataOperacao),
      observacao: dado.observacao ? String(dado.observacao) : null,
      insumos,
      permitirSaldoNegativo: Boolean(dado.permitirSaldoNegativo),
    })
    return Response.json({ ok: true, ...resultado })
  } catch (error) {
    if (error instanceof SaldoInsuficienteError) {
      return Response.json(
        {
          ok: false,
          erro: error.message,
          code: error.code,
          faltas: error.faltas,
          exigeConfirmacao: true,
        },
        { status: 409 },
      )
    }
    const mensagem = error instanceof Error ? error.message : 'Falha ao registrar operação.'
    const status = mensagem.includes('não encontr') ? 404 : 400
    return Response.json({ ok: false, erro: mensagem }, { status })
  }
}

export async function PUT(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }

  if (!dado.id) {
    return Response.json({ ok: false, erro: 'Informe o id da operação.' }, { status: 400 })
  }

  for (const chave of ['safraId', 'talhaoId', 'tipoOperacao', 'dataOperacao'] as const) {
    if (dado[chave] == null || dado[chave] === '') {
      return Response.json({ ok: false, erro: `Campo obrigatório: ${chave}.` }, { status: 400 })
    }
  }

  const insumos = parseInsumos(dado)
  if (!insumos.length) {
    return Response.json({ ok: false, erro: 'Informe ao menos um insumo do estoque.' }, { status: 400 })
  }

  try {
    const resultado = await atualizarOperacaoComBaixa({
      id: String(dado.id),
      contaId: gate.contaId,
      safraId: String(dado.safraId),
      talhaoId: String(dado.talhaoId),
      tipoOperacao: String(dado.tipoOperacao),
      dataOperacao: String(dado.dataOperacao),
      observacao: dado.observacao ? String(dado.observacao) : null,
      insumos,
      permitirSaldoNegativo: Boolean(dado.permitirSaldoNegativo),
    })
    return Response.json({ ok: true, ...resultado })
  } catch (error) {
    if (error instanceof SaldoInsuficienteError) {
      return Response.json(
        {
          ok: false,
          erro: error.message,
          code: error.code,
          faltas: error.faltas,
          exigeConfirmacao: true,
        },
        { status: 409 },
      )
    }
    const mensagem = error instanceof Error ? error.message : 'Falha ao atualizar operação.'
    return Response.json({ ok: false, erro: mensagem }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id da operação.' }, { status: 400 })

  try {
    await excluirOperacao(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    const status = mensagem.includes('não encontr') ? 404 : 500
    return Response.json({ ok: false, erro: mensagem }, { status })
  }
}
