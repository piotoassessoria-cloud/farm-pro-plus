import { exigirSessao } from '@/lib/auth'
import { consultarFiscalIa, type MensagemHistorico } from '@/lib/ia/consultar-fiscal'
import { jsonErro } from '@/lib/api-resposta'
import type { ContextoTelaFiscal } from '@/lib/ia/fiscal-system'
import {
  obterObsComplementarCacheada,
  type DadosObsComplementar,
} from '@/lib/ia/obs-complementar-padrao'

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }

  const obj = (corpo && typeof corpo === 'object' ? corpo : {}) as {
    mensagem?: unknown
    historico?: unknown
    contextoTela?: unknown
    modo?: unknown
  }

  const contextoTela =
    obj.contextoTela && typeof obj.contextoTela === 'object'
      ? (obj.contextoTela as ContextoTelaFiscal)
      : null

  const modoBruto = String(obj.modo || 'chat')

  // Frase padrão das Inf. Complementares: template rígido + cache (sem LLM / sem variação).
  if (modoBruto === 'sugerir_obs_complementar') {
    const dados: DadosObsComplementar = {
      tipoNota: contextoTela?.tipoNota != null ? String(contextoTela.tipoNota) : null,
      cfop:
        contextoTela?.naturezaOperacao != null
          ? String(contextoTela.naturezaOperacao)
          : contextoTela?.cfop != null
            ? String(contextoTela.cfop)
            : null,
      cst: contextoTela?.cst != null ? String(contextoTela.cst) : null,
      ufOrigem: contextoTela?.ufOrigem != null ? String(contextoTela.ufOrigem) : null,
      ufDestino: contextoTela?.ufDestino != null ? String(contextoTela.ufDestino) : null,
      totalNota:
        contextoTela?.valorTotal != null ? Number(contextoTela.valorTotal) || 0 : 0,
      frete: contextoTela?.frete != null ? String(contextoTela.frete) : null,
      placa: contextoTela?.placa != null ? String(contextoTela.placa) : null,
      ufPlaca: contextoTela?.ufPlaca != null ? String(contextoTela.ufPlaca) : null,
      volumes: contextoTela?.volumes != null ? String(contextoTela.volumes) : null,
      especie: contextoTela?.especie != null ? String(contextoTela.especie) : null,
      pesoBruto: contextoTela?.pesoBruto != null ? String(contextoTela.pesoBruto) : null,
      pesoLiquido: contextoTela?.pesoLiquido != null ? String(contextoTela.pesoLiquido) : null,
      // Funrural fica no botão próprio do modal — evita texto duplicado.
      incluirFunrural: false,
    }
    const observacoes = obterObsComplementarCacheada(dados)
    return Response.json({
      ok: true,
      texto: observacoes,
      sugestao: {
        observacoes,
        explicacao: 'Frase padrão determinística conforme os dados da NF-e.',
      },
      model: 'template-obs-complementar',
    })
  }

  const mensagem = String(obj.mensagem || '').trim()
  if (!mensagem) {
    return jsonErro(400, 'Informe a mensagem.')
  }

  const historico: MensagemHistorico[] = []
  if (Array.isArray(obj.historico)) {
    for (const item of obj.historico) {
      if (!item || typeof item !== 'object') continue
      const h = item as { papel?: unknown; role?: unknown; texto?: unknown; content?: unknown }
      const papelBruto = String(h.papel || h.role || 'user')
      const papel: 'user' | 'model' =
        papelBruto === 'model' || papelBruto === 'assistant' ? 'model' : 'user'
      const texto = String(h.texto || h.content || '').trim()
      if (texto) historico.push({ papel, texto })
    }
  }

  const modo = modoBruto === 'sugerir_nfe' ? 'sugerir_nfe' : 'chat'

  const resultado = await consultarFiscalIa({
    contaId: gate.contaId,
    mensagem,
    historico,
    contextoTela,
    modo,
  })

  if (!resultado.ok) {
    return jsonErro(400, resultado.erro || 'Falha na consulta fiscal.', { model: resultado.model })
  }

  return Response.json({
    ok: true,
    texto: resultado.texto,
    sugestao: resultado.sugestao || null,
    model: resultado.model,
  })
}
