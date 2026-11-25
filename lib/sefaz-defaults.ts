export type ModeloCartaCorrecao = {
  id: string
  rotulo: string
  texto: string
}

export const MODELOS_CARTA_CORRECAO: ModeloCartaCorrecao[] = [
  {
    id: 'transportador-placa',
    rotulo: 'Transportador/Placa',
    texto: 'Onde se le a placa do veiculo transportador, leia-se a placa correta do veiculo.',
  },
  {
    id: 'observacoes',
    rotulo: 'Observações complementares',
    texto: 'Onde se le as observacoes complementares da nota, leia-se o texto complementar correto.',
  },
  {
    id: 'descricao-produto',
    rotulo: 'Descrição de produto',
    texto: 'Onde se le a descricao do produto, leia-se a descricao correta informada nesta carta.',
  },
  {
    id: 'cfop',
    rotulo: 'CFOP (sem alteração tributária)',
    texto: 'Onde se le o CFOP da operacao, leia-se o CFOP correto, sem alteracao de tributo.',
  },
  {
    id: 'grafia-destinatario',
    rotulo: 'Grafia do destinatário',
    texto: 'Onde se le a grafia do nome do destinatario, leia-se a grafia correta do nome.',
  },
]
