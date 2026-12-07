import { mensagemErroCatch } from '@/lib/api-cliente'
import { prisma } from '@/lib/db'
import { resolverChaveGemini } from '@/lib/ia/gemini-key'
import {
  montarPromptUsuario,
  montarSystemInstructionFiscal,
  type ContextoProdutorFiscal,
  type ContextoTelaFiscal,
} from '@/lib/ia/fiscal-system'

export type MensagemHistorico = { papel: 'user' | 'model'; texto: string }

export type SugestaoNfeIa = {
  cfop?: string
  cst?: string
  observacoes?: string
  explicacao?: string
}

export type ResultadoFiscalIa = {
  ok: boolean
  texto: string
  sugestao?: SugestaoNfeIa
  erro?: string
  model?: string
}

export async function carregarContextoProdutor(contaId: string): Promise<ContextoProdutorFiscal | null> {
  const produtor = await prisma.produtor.findFirst({
    where: { contaId, ativo: true },
    orderBy: { nome: 'asc' },
    select: {
      nome: true,
      documento: true,
      uf: true,
      municipio: true,
      inscricaoEstadual: true,
    },
  })
  if (!produtor) return null
  const doc = String(produtor.documento || '').replace(/\D/g, '')
  return {
    nome: produtor.nome,
    documento: doc,
    uf: (produtor.uf || '').toUpperCase(),
    municipio: produtor.municipio || '',
    inscricaoEstadual: produtor.inscricaoEstadual || '',
    tipoDocumento: doc.length === 14 ? 'CNPJ' : doc.length === 11 ? 'CPF' : '',
  }
}

export async function consultarFiscalIa(opcoes: {
  contaId: string
  mensagem: string
  historico?: MensagemHistorico[]
  contextoTela?: ContextoTelaFiscal | null
  modo?: 'chat' | 'sugerir_nfe'
}): Promise<ResultadoFiscalIa> {
  const mensagem = String(opcoes.mensagem || '').trim()
  if (!mensagem) {
    return { ok: false, texto: '', erro: 'Informe a pergunta.' }
  }

  const { apiKey, model, fonte } = await resolverChaveGemini(opcoes.contaId)
  if (!apiKey || !fonte) {
    return {
      ok: false,
      texto: '',
      erro:
        'Chave Gemini não configurada. Cadastre em Configurações → Integrações ou defina GEMINI_API_KEY no .env.',
    }
  }

  const produtor = await carregarContextoProdutor(opcoes.contaId)
  const systemInstruction = montarSystemInstructionFiscal(produtor)
  const modo = opcoes.modo === 'sugerir_nfe' ? 'sugerir_nfe' : 'chat'

  const contents: Array<{ role: string; parts: Array<{ text: string }> }> = []
  for (const item of (opcoes.historico || []).slice(-12)) {
    const texto = String(item.texto || '').trim()
    if (!texto) continue
    contents.push({
      role: item.papel === 'model' ? 'model' : 'user',
      parts: [{ text: texto }],
    })
  }
  contents.push({
    role: 'user',
    parts: [
      {
        text: montarPromptUsuario({
          mensagem,
          contextoTela: opcoes.contextoTela,
          modo,
        }),
      },
    ],
  })

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
  const corpo: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: {
      // sugerir_nfe precisa ser estável: mesmos dados → mesma observação.
      temperature: modo === 'sugerir_nfe' ? 0 : 0.2,
      topP: modo === 'sugerir_nfe' ? 1 : 0.95,
      maxOutputTokens: 2048,
      ...(modo === 'sugerir_nfe' ? { responseMimeType: 'application/json' } : {}),
    },
  }

  let resposta: Response
  try {
    resposta = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    })
  } catch (erro) {
    return {
      ok: false,
      texto: '',
      erro: mensagemErroCatch(erro, 'Não foi possível chamar o Gemini.'),
      model,
    }
  }

  const json = (await resposta.json().catch(() => null)) as {
    error?: { message?: string }
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  } | null

  if (!resposta.ok) {
    return {
      ok: false,
      texto: '',
      erro: json?.error?.message || `Gemini HTTP ${resposta.status}`,
      model,
    }
  }

  const textoBruto =
    json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('')?.trim() || ''
  if (!textoBruto) {
    return { ok: false, texto: '', erro: 'O Gemini não retornou texto.', model }
  }

  if (modo === 'sugerir_nfe') {
    const sugestao = parseSugestaoNfe(textoBruto)
    return {
      ok: true,
      texto: sugestao.explicacao || textoBruto,
      sugestao,
      model,
    }
  }

  return { ok: true, texto: textoBruto, model }
}

function parseSugestaoNfe(texto: string): SugestaoNfeIa {
  try {
    const limpo = texto.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
    const obj = JSON.parse(limpo) as Record<string, unknown>
    return {
      cfop: obj.cfop != null ? String(obj.cfop).replace(/\D/g, '').slice(0, 4) : undefined,
      cst: obj.cst != null ? String(obj.cst).replace(/\D/g, '').slice(0, 3) : undefined,
      observacoes: obj.observacoes != null ? String(obj.observacoes).trim() : undefined,
      explicacao: obj.explicacao != null ? String(obj.explicacao).trim() : undefined,
    }
  } catch {
    return { explicacao: texto }
  }
}
