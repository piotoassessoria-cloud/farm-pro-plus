import { prisma } from '@/lib/db'

export const GEMINI_MODEL_PADRAO = 'gemini-3.5-flash-lite'

export function mascararChaveApi(chave: string | null | undefined) {
  const k = String(chave || '').trim()
  if (!k) return ''
  if (k.length <= 8) return '••••••••'
  return `${'•'.repeat(Math.min(12, k.length - 4))}${k.slice(-4)}`
}

type ContaGeminiRow = { geminiApiKey: string | null }

/** Lê a chave da Conta via SQL — não depende do Prisma Client regenerado. */
async function lerChaveConta(contaId: string): Promise<string> {
  try {
    const rows = await prisma.$queryRawUnsafe<ContaGeminiRow[]>(
      `SELECT geminiApiKey FROM Conta WHERE id = ? LIMIT 1`,
      contaId,
    )
    return String(rows[0]?.geminiApiKey || '').trim()
  } catch {
    return ''
  }
}

/** Resolve chave: Conta (UI) → GEMINI_API_KEY (.env). */
export async function resolverChaveGemini(contaId: string): Promise<{
  apiKey: string
  fonte: 'conta' | 'env' | null
  model: string
  mascarada: string
}> {
  const model = (process.env.GEMINI_MODEL || GEMINI_MODEL_PADRAO).trim() || GEMINI_MODEL_PADRAO
  const daConta = await lerChaveConta(contaId)
  if (daConta) {
    return { apiKey: daConta, fonte: 'conta', model, mascarada: mascararChaveApi(daConta) }
  }
  const doEnv = String(process.env.GEMINI_API_KEY || '').trim()
  if (doEnv) {
    return { apiKey: doEnv, fonte: 'env', model, mascarada: mascararChaveApi(doEnv) }
  }
  return { apiKey: '', fonte: null, model, mascarada: '' }
}

export async function salvarChaveGeminiConta(contaId: string, chave: string | null) {
  const valor = chave == null ? null : String(chave).trim() || null
  await prisma.$executeRawUnsafe(
    `UPDATE Conta SET geminiApiKey = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?`,
    valor,
    contaId,
  )
}
