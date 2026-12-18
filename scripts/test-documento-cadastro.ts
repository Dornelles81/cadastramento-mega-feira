/**
 * "Pedir documento no cadastro": a regra, sem banco e sem rede.
 *
 *   npx tsx scripts/test-documento-cadastro.ts
 *
 * O caminho completo (APIs, tela e banco) está em scripts/demo/test-documento-evento.ts.
 */
import { aplicarOpcaoDocumento, camposDoFormulario, cobraObrigatorio, documentosDoFormulario } from '../lib/event/documentos-cadastro'
import pt from '../messages/pt.json'
import es from '../messages/es.json'

let falhas = 0
const ok = (cond: boolean, nome: string, extra: unknown = '') => {
  if (!cond) falhas++
  console.log(`${cond ? 'OK  ' : 'FALHOU'} ${nome}${!cond && extra !== '' ? '  → ' + JSON.stringify(extra) : ''}`)
}
const img = { imageData: 'data:image/jpeg;base64,AAAA', fileName: 'doc.jpg' }
const campos = [
  { fieldName: 'rg_foto', label: 'Foto do RG', required: true, validation: { enableOCR: true } },
  { fieldName: 'comprovante', label: 'Comprovante', required: true, validation: null },
  { fieldName: 'extra', label: 'Extra', required: false }
]
const documentos = [{ documentType: 'cnh', label: 'CNH', required: true }, { documentType: 'outro', label: 'Outro', required: false }]
const lista = [{ type: 'text', n: 1 }, { type: 'file', n: 2 }, { type: 'select', n: 3 }]
const completo = { cargo: 'x', comprovante: 'c.pdf', documents: { rg_foto: img, cnh: img } }

console.log('── não definida (null/undefined): exatamente como antes')
for (const op of [null, undefined]) {
  ok(camposDoFormulario(lista, op) === lista && documentosDoFormulario(documentos, op) === documentos, `${op}: formulário recebe tudo`)
  ok(!cobraObrigatorio(op), `${op}: a tela não cobra o obrigatório dos documentos`)
  const r = aplicarOpcaoDocumento(op, { cargo: 'x' }, campos, documentos)
  ok(r.ok && JSON.stringify(r.customData) === '{"cargo":"x"}', `${op}: sem documento nenhum, o servidor aceita`, r)
  const r2 = aplicarOpcaoDocumento(op, completo, campos, documentos)
  ok(r2.ok && JSON.stringify(r2.customData) === JSON.stringify(completo), `${op}: o que veio, fica igual`)
}
ok(aplicarOpcaoDocumento(null, undefined, [], []).ok, 'sem customData: aceita')

console.log('\n── ligada (true): pede e cobra')
ok(camposDoFormulario(lista, true).length === 3 && documentosDoFormulario(documentos, true).length === 2 && cobraObrigatorio(true), 'formulário recebe tudo e cobra')
ok(aplicarOpcaoDocumento(true, completo, campos, documentos).ok, 'tudo entregue: aceita')
const falta = (dados: any, label: string) => {
  const r = aplicarOpcaoDocumento(true, dados, campos, documentos)
  ok(!r.ok && r.codigo === 'documentoObrigatorio' && r.label === label, `falta "${label}": recusa`, r)
}
falta({ ...completo, documents: { cnh: img } }, 'Foto do RG')
falta({ ...completo, comprovante: '' }, 'Comprovante')
falta({ ...completo, documents: { rg_foto: img } }, 'CNH')
falta({ ...completo, documents: { rg_foto: { fileName: 'sem-imagem.jpg' }, cnh: img } }, 'Foto do RG')
falta({}, 'Foto do RG')
ok(aplicarOpcaoDocumento(true, {}, [], [{ documentType: 'x', label: 'X', required: false }]).ok, 'nada obrigatório: aceita vazio')

console.log('\n── desligada (false): não pede e descarta')
ok(JSON.stringify(camposDoFormulario(lista, false).map((c) => c.n)) === '[1,3]' && documentosDoFormulario(documentos, false).length === 0, 'formulário sem campo de arquivo e sem documentos')
ok(!cobraObrigatorio(false), 'nada a cobrar')
const r = aplicarOpcaoDocumento(false, { ...completo, extra: 'e.png' }, campos, documentos)
ok(r.ok && JSON.stringify(r.customData) === '{"cargo":"x"}', 'servidor descarta documentos e arquivos, mantém o resto', r)
ok(aplicarOpcaoDocumento(false, {}, campos, documentos).ok, 'sem nada: aceita mesmo com "obrigatório" configurado')

console.log('\n── textos')
ok(pt.ErrosApi.documentoObrigatorio.includes('{label}') && es.ErrosApi.documentoObrigatorio.includes('{label}'), 'erro do servidor traduzido em pt e es')

console.log(falhas === 0 ? '\nTODOS PASSARAM' : `\n${falhas} FALHA(S)`)
process.exit(falhas === 0 ? 0 : 1)
