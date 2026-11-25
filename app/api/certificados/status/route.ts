import { exigirSessao } from '@/lib/auth'
import { avaliarCertificadosConta } from '@/lib/certificado-status'
import { listarProdutores } from '@/lib/persistencia-sqlite'

/** Status dos A1 da conta/fazenda ativa (para banners e cabeçalho). */
export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const produtores = await listarProdutores(gate.contaId)
  const status = avaliarCertificadosConta(produtores)
  return Response.json({ ok: true, contaId: gate.contaId, ...status })
}
