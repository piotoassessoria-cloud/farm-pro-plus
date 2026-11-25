import {
  carregarConfiguracoes,
  configuracaoEmCache,
  salvarConfiguracoes,
} from '@/lib/configuracoes-client'
import { gravarItem, lerItem } from '@/lib/sessao'

export type Contador = {
  nome: string
  cnpj: string
  email: string
  host: string
  porta: string
  usuario: string
  senha: string
  remetente: string
}

/** SMTP permanece local (credenciais); nome/CNPJ/e-mail vão para ConfiguracaoEmissor. */
const CHAVE_SMTP = 'contador_smtp'

const VAZIO: Contador = {
  nome: '',
  cnpj: '',
  email: '',
  host: '',
  porta: '587',
  usuario: '',
  senha: '',
  remetente: '',
}

type SmtpLocal = Pick<Contador, 'host' | 'porta' | 'usuario' | 'senha' | 'remetente'>

function lerSmtpLocal(): SmtpLocal {
  try {
    const bruto = lerItem(CHAVE_SMTP) || lerItem('contador')
    if (!bruto) return { host: '', porta: '587', usuario: '', senha: '', remetente: '' }
    const dado = JSON.parse(bruto) as Partial<Contador>
    return {
      host: texto(dado.host),
      porta: texto(dado.porta) || '587',
      usuario: texto(dado.usuario),
      senha: texto(dado.senha),
      remetente: texto(dado.remetente),
    }
  } catch {
    return { host: '', porta: '587', usuario: '', senha: '', remetente: '' }
  }
}

function gravarSmtpLocal(smtp: SmtpLocal) {
  gravarItem(CHAVE_SMTP, JSON.stringify(smtp))
}

export function lerContador(): Contador {
  const cfg = configuracaoEmCache()
  const smtp = lerSmtpLocal()
  return {
    nome: cfg.contadorNome || '',
    cnpj: cfg.contadorCnpj || '',
    email: cfg.contadorEmail || '',
    ...smtp,
  }
}

export async function carregarContador(): Promise<Contador> {
  const cfg = await carregarConfiguracoes()
  const smtp = lerSmtpLocal()
  return {
    nome: cfg.contadorNome || '',
    cnpj: cfg.contadorCnpj || '',
    email: cfg.contadorEmail || '',
    ...smtp,
  }
}

export async function gravarContador(contador: Contador): Promise<void> {
  await salvarConfiguracoes({
    contadorNome: contador.nome.trim(),
    contadorCnpj: contador.cnpj.replace(/\D/g, ''),
    contadorEmail: contador.email.trim(),
  })
  gravarSmtpLocal({
    host: contador.host,
    porta: contador.porta,
    usuario: contador.usuario,
    senha: contador.senha,
    remetente: contador.remetente,
  })
}

export function smtpPronto(contador: Contador): boolean {
  return Boolean(contador.host.trim() && contador.usuario.trim() && contador.senha)
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : ''
}

export { VAZIO as CONTADOR_VAZIO }
