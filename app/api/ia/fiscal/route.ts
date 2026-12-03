import { exigirSessao } from '@/lib/auth'
import { consultarFiscalIa, type MensagemHistorico } from '@/lib/ia/consultar-fiscal'
import { jsonErro } from '@/lib/api-resposta'
import type { ContextoTelaFiscal } from '@/lib/ia/fiscal-system'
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

  const contextoTela =
    obj.contextoTela && typeof obj.contextoTela === 'object'
      ? (obj.contextoTela as ContextoTelaFiscal)
      : null

  const modo = obj.modo === 'sugerir_nfe' ? 'sugerir_nfe' : 'chat'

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
