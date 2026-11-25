import { NextResponse } from 'next/server'
import { exigirAdmin, listarContasParaAdmin } from '@/lib/auth'

/** Lista fazendas/contas para o seletor do ADMIN. */
export async function GET() {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate.response
  const contas = await listarContasParaAdmin()
  return NextResponse.json({
    ok: true,
    contas,
    contaId: gate.contaId,
    contaHomeId: gate.contaHomeId,
  })
}
