import type { Metadata } from 'next'
import { Suspense, type ReactNode } from 'react'
import { getLocale, getTranslations } from 'next-intl/server'
import RedirecionamentosLegados from '../components/institucional/RedirecionamentosLegados'
import './institucional.css'

/**
 * PÁGINA INSTITUCIONAL — raiz "/" de megacredenciamento.com.br.
 *
 * Textos em messages/<idioma>.json (chave "Inicio").
 *
 * SERVER COMPONENT, pré-renderizado estático com o i18n desligado
 * (produção). Sem estado e sem chamada de API.
 * Os dois redirecionamentos de compatibilidade (?event= e ?update=) vivem em
 * components/institucional/RedirecionamentosLegados — links antigos com esses
 * parâmetros continuam circulando, mas o hook que os lê não pode ficar nesta
 * árvore, senão o HTML servido sai vazio.
 *
 * ── O que NÃO mudou nesta troca ───────────────────────────────────────────
 * Nada de autenticação, NextAuth, middleware, papéis, EventAdmin, links de
 * token (/stand, /editar), rotas de /admin, APIs ou manifest do PWA. A mudança
 * é de aparência, e só na raiz.
 *
 * ⚠️ O manifest (public/manifest.json) segue com `start_url: "/"`. Quem instalou
 * o PWA no celular passa a abrir ESTA página em vez do cadastro. Não alterei
 * porque está fora do escopo pedido, mas é a consequência a decidir: ou o
 * start_url aponta para onde o cadastro passar a morar, ou o app instalado abre
 * a institucional.
 */

// Fica aqui e não no layout raiz: lá seria herdado por todas as rotas, que
// passariam a se declarar cópias da home.
export const metadata: Metadata = {
  alternates: { canonical: '/' },
}

const negrito = { b: (c: ReactNode) => <b>{c}</b> }

// Em pt o link segue sem mensagem, como sempre foi. Em es a mensagem pronta avisa
// a equipe comercial de que o contato veio da versão em espanhol.
const WHATSAPP = 'https://wa.me/5551992456196'
const MENSAGEM_ES = 'Hola, vengo del sitio en español y quiero conocer Megacredenciamento.'

export default async function HomePage() {
  const t = await getTranslations('Inicio')
  const whatsapp = (await getLocale()) === 'es' ? `${WHATSAPP}?text=${encodeURIComponent(MENSAGEM_ES)}` : WHATSAPP

  return (
    <div className="institucional">
      {/* Só os redirecionamentos legados dependem do cliente. Eles vivem num
          componente à parte que não desenha nada: `useSearchParams` dentro da
          árvore da página faria o Next.js servir HTML VAZIO
          (BAILOUT_TO_CLIENT_SIDE_RENDERING), e numa página institucional isso
          significa buscador vendo página em branco. */}
      <Suspense fallback={null}>
        <RedirecionamentosLegados />
      </Suspense>

      <header className="topo">
        <div className="env topo-in">
          <a className="marca" href="#">
            <b>
              <i>mega</i>credenciamento
            </b>
            <span>{t('marcaLema')}</span>
          </a>
          <nav className="nav">
            <a href="#onde">{t('nav.clientes')}</a>
            <a href="#solucoes">{t('nav.grupo')}</a>
            <a href="#como">{t('nav.comoFunciona')}</a>
            <a href="#tecnica">{t('nav.ficha')}</a>
          </nav>
          <div className="topo-acoes">
            <a className="btn btn-chave" href="/admin/login">
              <svg viewBox="0 0 16 16" aria-hidden="true" width="13" height="13">
                <path d="M4 7V4.6a4 4 0 0 1 8 0V7" fill="none" stroke="currentColor" strokeWidth="1.7" />
                <rect x="2.4" y="7" width="11.2" height="7.2" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
              </svg>
              {t('topo.areaCliente')}
            </a>
            <a className="btn btn-cheio" href="#contato">
              {t('topo.falar')}
            </a>
          </div>
        </div>
      </header>

      <div className="hero">
        <div className="env hero-in">
          <div>
            <h1>{t('hero.titulo')}</h1>
            <p className="lede">
              {t('hero.texto')}
            </p>
            <div className="hero-botoes">
              <a className="btn btn-cheio" href="#contato">
                {t('hero.proposta')}
              </a>
              <a className="btn btn-linha" href="#tecnica">
                {t('hero.verFicha')}
              </a>
            </div>
            <p className="hero-rodape">
              {t('hero.rodape')}
            </p>
          </div>

          <div className="terminal" aria-label={t('terminal.rotulo')}>
            <div className="terminal-topo">
              <span className="ponto">
                <i className="led"></i> {t('terminal.ponto')}
              </span>
              <span>{t('terminal.portao')}</span>
            </div>
            <div className="quadro">
              <div className="oval"></div>
              <div className="rosto">
                <svg viewBox="0 0 96 130" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <path
                    d="M48 14c16 0 27 12 27 30 0 13-4 24-11 31-5 5-10 8-16 8s-11-3-16-8c-7-7-11-18-11-31 0-18 11-30 27-30z"
                    fill="none"
                    stroke="#DDE6EC"
                    strokeWidth="2"
                  />
                  <path
                    d="M6 130c3-24 20-36 42-36s39 12 42 36"
                    fill="none"
                    stroke="#DDE6EC"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div className="scan"></div>
              <div className="selo">
                <b>{t('terminal.liberado')}</b>
                <span>0,8 s</span>
              </div>
            </div>
            <dl style={{ margin: 0 }}>
              <div className="linha-dado">
                <dt>{t('terminal.credenciado')}</dt>
                <dd>{t('terminal.pessoa')}</dd>
              </div>
              <div className="linha-dado">
                <dt>{t('terminal.acesso')}</dt>
                <dd>{t('terminal.areas')}</dd>
              </div>
              <div className="linha-dado">
                <dt>{t('terminal.validade')}</dt>
                <dd>{t('terminal.todosOsDias')}</dd>
              </div>
            </dl>
            <div className="rele">
              <span>{t('terminal.rele')}</span>
              <span className="rele-barra">
                <i></i>
              </span>
              <span>{t('terminal.aberto')}</span>
            </div>
          </div>
        </div>
      </div>

      <section id="onde">
        <div className="env">
          <h2>{t('clientes.titulo')}</h2>
          <p className="intro">
            {t('clientes.intro')}
          </p>

          <div className="grade-marcas">
            {/* Logos extraídos do base64 do HTML original para public/logos/ —
                tirou ~54 KB do documento e deixa o navegador cachear cada um. */}
            <div className="marca-item">
              <div className="placa">
                <img src="/logos/expodireto-cotrijal.jpg" alt="Expodireto Cotrijal" />
              </div>
              <p className="cidade">{t('clientes.expodireto.lugar')}</p>
              <p className="meta">{t('clientes.expodireto.servico')}</p>
            </div>

            <div className="marca-item">
              <div className="placa">
                <img className="tile" src="/logos/fenasoja.jpg" alt="Fenasoja" />
              </div>
              <p className="cidade">{t('clientes.fenasoja.lugar')}</p>
              <p className="meta">{t('clientes.fenasoja.servico')}</p>
            </div>

            <div className="marca-item">
              <div className="placa">
                <img src="/logos/expofest.png" alt="Expofest" />
              </div>
              <p className="cidade">{t('clientes.expofest.lugar')}</p>
              <p className="meta">{t('clientes.expofest.servico')}</p>
            </div>

            <div className="marca-item">
              <div className="placa">
                <img src="/logos/feicap.jpg" alt="FEICAP" />
              </div>
              <p className="cidade">{t('clientes.feicap.lugar')}</p>
              <p className="meta">{t('clientes.feicap.servico')}</p>
            </div>

            <div className="marca-item">
              <div className="placa">
                <img src="/logos/feaagri.jpg" alt="FEAAGRI" />
              </div>
              <p className="cidade">{t('clientes.feaagri.lugar')}</p>
              <p className="meta">{t('clientes.feaagri.servico')}</p>
            </div>

            <div className="marca-item">
              <div className="placa">
                <img className="tile" src="/logos/construsul.jpg" alt="Construsul" />
              </div>
              <p className="cidade">{t('clientes.construsul.lugar')}</p>
              <p className="meta">{t('clientes.construsul.servico')}</p>
            </div>

            <div className="marca-item">
              <div className="placa">
                <img src="/logos/expoagas.jpg" alt="Expoagas" />
              </div>
              <p className="cidade">{t('clientes.expoagas.lugar')}</p>
              <p className="meta">{t('clientes.expoagas.servico')}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="servicos" id="solucoes">
        <div className="env">
          <h2>{t('frentes.titulo')}</h2>
          <p className="intro">
            {t('frentes.intro')}
          </p>
          <div className="grupo">
            <div className="frente frente-aqui">
              <p className="selo-aqui">{t('frentes.estaPlataforma')}</p>
              <h3>
                <i>mega</i>credenciamento
              </h3>
              <p className="papel">{t('frentes.credenciamento.papel')}</p>
              <p className="desc">
                {t('frentes.credenciamento.texto')}
              </p>
            </div>

            <div className="frente">
              <h3>
                <i>mega</i>entrada
              </h3>
              <p className="papel">{t('frentes.entrada.papel')}</p>
              <p className="desc">
                {t('frentes.entrada.texto')}
              </p>
            </div>

            <div className="frente">
              <h3>
                <i>mega</i>estacionamento
              </h3>
              <p className="papel">{t('frentes.estacionamento.papel')}</p>
              <p className="desc">
                {t('frentes.estacionamento.texto')}
              </p>
            </div>

            <div className="frente">
              <h3>
                <i>mega</i>feira
              </h3>
              <p className="papel">{t('frentes.feira.papel')}</p>
              <p className="desc">
                {t('frentes.feira.texto')}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="como">
        <div className="env">
          <h2>{t('como.titulo')}</h2>
          <p className="intro">{t('como.intro')}</p>
          <div className="passos">
            <div className="passo">
              <h3>{t('como.cadastro.titulo')}</h3>
              <p>
                {t('como.cadastro.texto')}
              </p>
            </div>
            <div className="passo">
              <h3>{t('como.aprovacao.titulo')}</h3>
              <p>
                {t('como.aprovacao.texto')}
              </p>
            </div>
            <div className="passo">
              <h3>{t('como.envio.titulo')}</h3>
              <p>
                {t('como.envio.texto')}
              </p>
            </div>
            <div className="passo">
              <h3>{t('como.aberto.titulo')}</h3>
              <p>
                {t('como.aberto.texto')}
              </p>
            </div>
          </div>

          <h2 id="tecnica" style={{ marginTop: '4rem' }}>
            {t('ficha.titulo')}
          </h2>
          <p className="intro">
            {t('ficha.intro')}
          </p>
          <dl className="ficha">
            <div className="ficha-linha">
              <dt>{t('ficha.terminais.titulo')}</dt>
              <dd>
                {t.rich('ficha.terminais.texto', negrito)}
              </dd>
            </div>
            <div className="ficha-linha">
              <dt>{t('ficha.capacidade.titulo')}</dt>
              <dd>
                {t.rich('ficha.capacidade.texto', negrito)}
              </dd>
            </div>
            <div className="ficha-linha">
              <dt>{t('ficha.tempo.titulo')}</dt>
              <dd>
                {t('ficha.tempo.texto')}
              </dd>
            </div>
            <div className="ficha-linha">
              <dt>{t('ficha.queda.titulo')}</dt>
              <dd>
                {t('ficha.queda.texto')}
              </dd>
            </div>
            <div className="ficha-linha">
              <dt>{t('ficha.sincronizacao.titulo')}</dt>
              <dd>
                {t('ficha.sincronizacao.texto')}
              </dd>
            </div>
            <div className="ficha-linha">
              <dt>{t('ficha.captura.titulo')}</dt>
              <dd>
                {t.rich('ficha.captura.texto', negrito)}
              </dd>
            </div>
            <div className="ficha-linha">
              <dt>{t('ficha.integracao.titulo')}</dt>
              <dd>
                {t('ficha.integracao.texto')}
              </dd>
            </div>
            <div className="ficha-linha">
              <dt>{t('ficha.auditoria.titulo')}</dt>
              <dd>
                {t('ficha.auditoria.texto')}
              </dd>
            </div>
            <div className="ficha-linha">
              <dt>{t('ficha.privacidade.titulo')}</dt>
              <dd>
                {t('ficha.privacidade.texto')}
              </dd>
            </div>
            <div className="ficha-linha">
              <dt>{t('ficha.acesso.titulo')}</dt>
              <dd>
                {t('ficha.acesso.texto')}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="servicos claro" id="painel">
        <div className="env painel-in">
          <div>
            <h2>{t('painel.titulo')}</h2>
            <p className="intro" style={{ marginBottom: '1.4rem' }}>
              {t('painel.intro')}
            </p>
            <a className="btn btn-cheio" href="/admin/login">
              {t('painel.entrar')}
            </a>
          </div>
          <div className="perfis">
            <div className="perfil">
              <h3>{t('painel.organizacao.titulo')}</h3>
              <p>
                {t('painel.organizacao.texto')}
              </p>
            </div>
            <div className="perfil">
              <h3>{t('painel.responsavel.titulo')}</h3>
              <p>
                {t('painel.responsavel.texto')}
              </p>
            </div>
            <div className="perfil">
              <h3>{t('painel.portaria.titulo')}</h3>
              <p>
                {t('painel.portaria.texto')}
              </p>
            </div>
            <div className="perfil">
              <h3>{t('painel.concedido.titulo')}</h3>
              <p>
                {t('painel.concedido.texto')}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="cta" id="contato">
        <div className="env cta-in" style={{ padding: '4rem 0' }}>
          <div>
            <h2>{t('contato.titulo')}</h2>
            <p>
              {t('contato.texto')}
            </p>
          </div>
          <div className="cta-acoes">
            <a className="btn btn-cheio" href={whatsapp}>
              {t('contato.whatsapp')}
            </a>
            <a className="btn btn-linha" href="mailto:megafeira@megafeira.com">
              {t('contato.email')}
            </a>
          </div>
        </div>
      </div>

      <footer>
        <div className="env rodape-in">
          <div>
            <b>megacredenciamento.com.br</b>
            <br />
            megafeira@megafeira.com
          </div>
          <div className="razao">
            {t('rodape.operada')}
            <br />
            {t('rodape.registro')}
          </div>
        </div>
      </footer>
    </div>
  )
}
