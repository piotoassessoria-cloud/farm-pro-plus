import {
  carregarConfiguracoes,
  configuracaoEmCache,
  salvarConfiguracoes,
} from '@/lib/configuracoes-client'

export type Ambiente = 'homologacao' | 'producao'

export function ambienteDe(valor: unknown): Ambiente {
  if (valor === 'producao' || valor === 1 || valor === '1') return 'producao'
  if (valor === 'homologacao' || valor === 2 || valor === '2') return 'homologacao'
  return 'homologacao'
}

export function ambienteDeSefaz(codigo: number): Ambiente {
  return codigo === 1 ? 'producao' : 'homologacao'
}

export function tpAmbDe(ambiente: Ambiente): '1' | '2' {
  return ambiente === 'producao' ? '1' : '2'
}

export function nomeAmbiente(ambiente: Ambiente): string {
  return ambiente === 'producao' ? 'produção' : 'homologação'
}

/** Leitura síncrona do cache (hidrate com `carregarAmbiente()` / `carregarConfiguracoes()`). */
export function lerAmbiente(): Ambiente {
  return ambienteDeSefaz(configuracaoEmCache().ambienteSefaz)
}

export async function carregarAmbiente(): Promise<Ambiente> {
  const config = await carregarConfiguracoes()
  return ambienteDeSefaz(config.ambienteSefaz)
}

export async function gravarAmbiente(ambiente: Ambiente): Promise<void> {
  await salvarConfiguracoes({ ambienteSefaz: ambiente === 'producao' ? 1 : 2 })
}

export function ambienteDaEmissao(nota: { status?: string; protocolo?: string; ambiente?: string }): Ambiente {
  if (nota.status === 'AUTORIZADA' && nota.protocolo) return ambienteDe(nota.ambiente)
  return lerAmbiente()
}

export function ambienteDoXml(xml: string): Ambiente {
  return xml.match(/<tpAmb>\s*1\s*<\/tpAmb>/) ? 'producao' : 'homologacao'
}

export function urlsSefaz(ambiente: Ambiente) {
  if (ambiente === 'producao') {
    return {
      nfeAutorizacao: 'https://nfe.svrs.rs.gov.br/ws/NFeAutorizacao/NFeAutorizacao4.asmx',
      nfeAutorizacaoSvcAn: 'https://www.svc.fazenda.gov.br/NFeAutorizacao4/NFeAutorizacao4.asmx',
      nfeEvento: 'https://nfe.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx',
      nfeEventoAn: 'https://www.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx',
      nfeInutilizacao: 'https://nfe.svrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx',
      nfeConsulta: 'https://nfe.svrs.rs.gov.br/ws/NfeConsulta/NFeConsulta4.asmx',
      mdfeRecepcao: 'https://mdfe.svrs.rs.gov.br/ws/MDFeRecepcaoSinc/MDFeRecepcaoSinc.asmx',
      mdfeEvento: 'https://mdfe.svrs.rs.gov.br/ws/MDFeRecepcaoEvento/MDFeRecepcaoEvento.asmx',
    }
  }
  return {
    nfeAutorizacao: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NFeAutorizacao/NFeAutorizacao4.asmx',
    nfeAutorizacaoSvcAn: 'https://hom.svc.fazenda.gov.br/NFeAutorizacao4/NFeAutorizacao4.asmx',
    nfeEvento: 'https://nfe-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx',
    nfeEventoAn: 'https://hom.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx',
    nfeInutilizacao: 'https://nfe-homologacao.svrs.rs.gov.br/ws/nfeinutilizacao/nfeinutilizacao4.asmx',
    nfeConsulta: 'https://nfe-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NFeConsulta4.asmx',
    mdfeRecepcao: 'https://mdfe-homologacao.svrs.rs.gov.br/ws/MDFeRecepcaoSinc/MDFeRecepcaoSinc.asmx',
    mdfeEvento: 'https://mdfe-homologacao.svrs.rs.gov.br/ws/MDFeRecepcaoEvento/MDFeRecepcaoEvento.asmx',
  }
}
