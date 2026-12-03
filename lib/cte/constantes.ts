/** cStat em que a SEFAZ não libera o XML ao certificado (ator não autorizado / sem doc / prazo). */
export const CSTAT_CTE_XML_BLOQUEADO = new Set(['137', '632', '653'])

export const MSG_CTE_XML_BLOQUEADO =
  'A SEFAZ bloqueou o XML porque o CPF/CNPJ deste produtor não consta como Remetente, Destinatário, Tomador ou Autorizado (autXML) neste CT-e. Envie o PDF do DACTE ou preencha os dados abaixo para registrar o frete.'
