import type { Metadata } from 'next'
import DadosEstruturados from '../../components/institucional/DadosEstruturados'
import { WHATSAPP_CLUBES, WhatsAppFixo, WhatsAppTopo } from '../../components/institucional/WhatsApp'
import '../institucional.css'
import './clubes.css'

/**
 * PÁGINA DE CLUBES — /clubes, em português.
 *
 * Server component estático, como a home: sem estado, sem API, sem imagem.
 * Reaproveita o estilo da institucional (app/institucional.css) e acrescenta só
 * o que é desta página (app/clubes/clubes.css).
 *
 * ── Regra do conteúdo: prometer SÓ o que o sistema faz hoje ─────────────────
 * - O terminal facial NÃO envia as entradas ao sistema. O relatório de acessos
 *   é ENTREGUE pela equipe depois do jogo, coletado dos terminais por fora do
 *   painel. Não escrever que ele aparece no painel nem em tempo real.
 * - Relatório ao vivo, controle por setor e integração com cadastro de sócios
 *   e bilheteria NÃO existem: ficam no "projeto sob medida".
 * - Excel: o relatório de stands traz os cadastrados ATIVOS com a situação da
 *   aprovação; nenhuma planilha traz os retirados como lista. Não prometer.
 * - "Suspenso" = rejeitar no painel, que tira a pessoa dos terminais pelo
 *   agente local. A biometria só é apagada quando o cadastro é retirado ou
 *   excluído.
 * - Sem preço, pacote, fornecedor ou modelo de equipamento, número de
 *   funcionários, nomes de clientes ou de clubes, e sem foto de pessoa.
 */

export const metadata: Metadata = {
  title: 'Credenciamento facial para clubes e estádios | sócio sem carteirinha',
  description:
    'Credenciamento facial para clubes: o sócio sem carteirinha entra com o rosto, e o clube organiza o controle de acesso em estádio com cadastro pelo celular, aprovação no painel e relatório de acessos.',
  alternates: { canonical: '/clubes' },
}

const CENAS = [
  {
    titulo: 'Sócio sem carteirinha',
    texto:
      'O sócio cadastra o rosto uma vez, pelo celular, e entra com o rosto. Acaba a carteirinha esquecida em casa ou emprestada para outra pessoa. Quando um sócio está suspenso, o clube retira o acesso dele pelo painel.',
  },
  {
    titulo: 'Dia de jogo organizado',
    texto:
      'Funcionários, imprensa, fornecedores e equipe de apoio são cadastrados com foto antes do jogo. O clube tem a lista de quem está autorizado a entrar.',
  },
  {
    titulo: 'Cadastro e aprovação descentralizados',
    texto:
      'Cada departamento ou fornecedor recebe um link e cadastra a própria equipe. O clube confere e aprova quem pode entrar.',
  },
  {
    titulo: 'Relatório para a diretoria',
    texto:
      'Depois de cada jogo, nossa equipe entrega o relatório de acessos: quem entrou, quantas vezes e em que horários. No painel, o clube acompanha a lista de cadastrados, aprovados e retirados, e exporta para Excel os cadastrados com a situação da aprovação. Serve para segurança, quadro social e prestação de contas.',
  },
  {
    titulo: 'Projeto sob medida',
    texto:
      'Relatório de acessos ao vivo no painel, controle por setor e integração com o cadastro de sócios e a bilheteria do clube são desenvolvidos junto com cada clube.',
    sobMedida: true,
  },
]

const PERGUNTAS = [
  {
    p: 'Precisa trocar as catracas?',
    r: 'A implantação é planejada com a estrutura do clube.',
  },
  {
    p: 'E quem não tem celular?',
    r: 'O cadastro é feito com ajuda na secretaria do clube.',
  },
  {
    p: 'Vocês levam equipe?',
    r: 'Sim. A implantação e a operação são assistidas pela nossa equipe no início; depois, o clube opera com o nosso suporte.',
  },
  {
    p: 'E a LGPD?',
    r: 'O consentimento é registrado no cadastro, a biometria é usada só para o controle de acesso e é apagada quando o cadastro é retirado ou excluído.',
  },
  {
    p: 'Quanto custa?',
    r: 'A proposta é feita sob medida para cada clube. Fale com a gente pelo WhatsApp.',
  },
]

// Espelham o que está visível: as perguntas e respostas saem da mesma lista que
// desenha a página, e a trilha é a do topo do hero.
const DADOS = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'FAQPage',
      '@id': 'https://megacredenciamento.com.br/clubes#perguntas',
      inLanguage: 'pt-BR',
      mainEntity: PERGUNTAS.map((q) => ({
        '@type': 'Question',
        name: q.p,
        acceptedAnswer: { '@type': 'Answer', text: q.r },
      })),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Início',
          item: 'https://megacredenciamento.com.br/',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Clubes e estádios',
          item: 'https://megacredenciamento.com.br/clubes',
        },
      ],
    },
  ],
}

export default function ClubesPage() {
  return (
    <div className="institucional clubes">
      <DadosEstruturados dados={DADOS} />
      <header className="topo">
        <div className="env topo-in">
          <a className="marca" href="/">
            <b>
              <i>mega</i>credenciamento
            </b>
            <span>controle de acesso</span>
          </a>
          <nav className="nav">
            <a href="#cenas">Para o clube</a>
            <a href="#como">Como funciona</a>
            <a href="#perguntas">Perguntas</a>
          </nav>
          <div className="topo-acoes">
            <a className="btn btn-chave" href="/admin/login">
              <svg viewBox="0 0 16 16" aria-hidden="true" width="13" height="13">
                <path d="M4 7V4.6a4 4 0 0 1 8 0V7" fill="none" stroke="currentColor" strokeWidth="1.7" />
                <rect x="2.4" y="7" width="11.2" height="7.2" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
              </svg>
              Área do cliente
            </a>
            <a className="btn btn-cheio" href={WHATSAPP_CLUBES}>
              Falar com a gente
            </a>
            <WhatsAppTopo href={WHATSAPP_CLUBES} />
          </div>
        </div>
      </header>

      <main>
        <div className="hero">
          <div className="env clubes-hero">
            <nav className="clubes-sobre" aria-label="Você está em">
              <a href="/">Início</a> <span aria-hidden="true">›</span> Clubes e estádios
            </nav>
            <h1>Credenciamento facial para clubes e estádios</h1>
            <p className="lede">O sócio entra sem carteirinha. O clube sabe quem entrou.</p>
            <div className="hero-botoes">
              <a className="btn btn-cheio" href={WHATSAPP_CLUBES}>
                Falar pelo WhatsApp
              </a>
              <a className="btn btn-linha" href="#como">
                Como funciona
              </a>
            </div>
          </div>
        </div>

        <section id="cenas">
          <div className="env">
            <h2>O que muda no clube</h2>
            <p className="intro">Do sócio na arquibancada à equipe que trabalha no dia de jogo.</p>
            <ol className="cenas">
              {CENAS.map((c) => (
                <li key={c.titulo} className={c.sobMedida ? 'cena cena-sob-medida' : 'cena'}>
                  {c.sobMedida && <p className="selo-aqui">Sob medida</p>}
                  <h2>{c.titulo}</h2>
                  <p>{c.texto}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="servicos" id="como">
          <div className="env">
            <h2>Como funciona</h2>
            <p className="intro">Três passos. A implantação é assistida pela nossa equipe.</p>
            <div className="passos clubes-passos">
              <div className="passo">
                <h3>Cadastro pelo celular</h3>
                <p>
                  A pessoa recebe um link, preenche os dados e tira a foto no próprio celular, sem
                  instalar aplicativo.
                </p>
              </div>
              <div className="passo">
                <h3>Entrada com o rosto em segundos</h3>
                <p>
                  Depois de aprovado, o rosto vai para os terminais de acesso. Na entrada, basta olhar
                  para o terminal.
                </p>
              </div>
              <div className="passo">
                <h3>Painel e relatórios para o clube</h3>
                <p>
                  O clube acompanha no painel quem está cadastrado, aprovado e retirado, e recebe da
                  nossa equipe o relatório de acessos depois de cada jogo.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="perguntas">
          <div className="env">
            <h2>Perguntas frequentes</h2>
            <div className="perguntas">
              {PERGUNTAS.map((q) => (
                <details key={q.p} className="pergunta">
                  <summary>
                    <h2>{q.p}</h2>
                  </summary>
                  <p>{q.r}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <div className="cta" id="contato">
          <div className="env cta-in" style={{ padding: '4rem 0' }}>
            <div>
              <h2>Vamos conversar sobre o seu clube?</h2>
              <p>
                Conte como funciona o acesso hoje. A proposta é feita sob medida para a estrutura do
                clube.
              </p>
            </div>
            <div className="cta-acoes">
              <a className="btn btn-cheio" href={WHATSAPP_CLUBES}>
                Chamar no WhatsApp
              </a>
              <a className="btn btn-linha" href="mailto:megafeira@megafeira.com">
                Mandar um e-mail
              </a>
            </div>
          </div>
        </div>
      </main>

      <footer>
        <div className="env rodape-in">
          <div>
            <a href="/">
              <b>megacredenciamento.com.br</b>
            </a>
            <br />
            <a href="/">Credenciamento facial para feiras e eventos</a>
            <br />
            megafeira@megafeira.com
          </div>
          <div className="razao">
            Plataforma operada por Mega Feira Tecnologia para Acessos Ltda
            <br />
            CNPJ 32.311.191/0001-07 — São Leopoldo, RS
          </div>
        </div>
      </footer>

      <WhatsAppFixo href={WHATSAPP_CLUBES} />
    </div>
  )
}
