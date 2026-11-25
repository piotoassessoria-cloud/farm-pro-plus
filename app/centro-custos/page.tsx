import { redirect } from 'next/navigation'

/** Rota legada — painel unificado fica em Plantio. */
export default function CentroCustosRedirectPage() {
  redirect('/plantio/custos')
}
