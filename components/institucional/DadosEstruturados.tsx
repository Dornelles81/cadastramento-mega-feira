/**
 * Dados estruturados (schema.org) em JSON-LD, no HTML servido.
 * Só descrever o que está visível na página: é regra do Google e é a regra do
 * site. O `<` escapado impede que um texto feche a tag script.
 */
export default function DadosEstruturados({ dados }: { dados: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(dados).replace(/</g, '\\u003c') }}
    />
  )
}
