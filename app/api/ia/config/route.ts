import { exigirSessao } from '@/lib/auth'
import {
  resolverChaveGemini,
  salvarChaveGeminiConta,
  GEMINI_MODEL_PADRAO,
  mascararChaveApi,
} from '@/lib/ia/gemini-key'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'
export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  try {
    const resolvido = await resolverChaveGemini(gate.contaId)
    return Response.json({
      ok: true,
      configurado: Boolean(resolvido.apiKey),
      fonte: resolvido.fonte,
      mascarada: resolvido.mascarada,
      temNaConta: resolvido.fonte === 'conta',
      model: resolvido.model || GEMINI_MODEL_PADRAO,
    })
  } catch (erro) {
    return respostaDeErro(erro, 'Falha ao ler configuração Gemini.', {
      configurado: false,
      fonte: null,
      mascarada: '',
      model: GEMINI_MODEL_PADRAO,
    })
  }
}

export async function PUT(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }

  const obj = (corpo && typeof corpo === 'object' ? corpo : {}) as {
    geminiApiKey?: unknown
    limpar?: unknown
    testar?: unknown
  }

  try {
    if (obj.limpar === true) {
      await salvarChaveGeminiConta(gate.contaId, null)
      const resolvido = await resolverChaveGemini(gate.contaId)
      return Response.json({
        ok: true,
        mensagem: 'Chave da conta removida. O sistema usará GEMINI_API_KEY do .env, se houver.',
        configurado: Boolean(resolvido.apiKey),
        fonte: resolvido.fonte,
        mascarada: resolvido.mascarada,
        model: resolvido.model,
      })
    }

    if (typeof obj.geminiApiKey === 'string') {
      const nova = obj.geminiApiKey.trim()
      // Campo mascarado reenviado sem alteração — não sobrescreve.
      if (nova.includes('•')) {
        return jsonErro(400, 'Informe a chave completa ou deixe em branco para limpar.')
      }
      await salvarChaveGeminiConta(gate.contaId, nova || null)
    }

    const resolvido = await resolverChaveGemini(gate.contaId)

    if (obj.testar === true) {
      if (!resolvido.apiKey) {
        return jsonErro(400, 'Nenhuma chave disponível para testar (conta ou .env).')
      }
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(resolvido.model)}:generateContent?key=${encodeURIComponent(resolvido.apiKey)}`
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Responda apenas: OK' }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 8 },
        }),
      })
      const json = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
      if (!res.ok) {
        return jsonErro(400, json?.error?.message || `Teste falhou (HTTP ${res.status}).`, {
          mascarada: resolvido.mascarada,
          fonte: resolvido.fonte,
          model: resolvido.model,
        })
      }
      return Response.json({
        ok: true,
        mensagem: 'Conexão com o Gemini OK.',
        configurado: true,
        fonte: resolvido.fonte,
        mascarada: resolvido.mascarada,
        model: resolvido.model,
      })
    }

    return Response.json({
      ok: true,
      mensagem: 'Configuração salva.',
      configurado: Boolean(resolvido.apiKey),
      fonte: resolvido.fonte,
      mascarada: resolvido.mascarada || mascararChaveApi(String(obj.geminiApiKey || '')),
      model: resolvido.model,
    })
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'Falha ao salvar a chave Gemini.'
    return jsonErro(500, mensagem)
  }
}
