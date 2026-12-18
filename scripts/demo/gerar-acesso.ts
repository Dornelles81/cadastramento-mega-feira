/**
 * Conta de administrador e links do stand para a apresentação, gravados em
 * DEMO-ACESSO.txt (fora do Git). NADA disso aparece na tela.
 *
 *   DEMO_ADMIN_EMAIL=<e-mail> node scripts/demo.js script scripts/demo/gerar-acesso.ts
 *
 * Cada execução TROCA a senha e os links: os anteriores deixam de valer.
 * A conta é administradora só do evento da apresentação (EVENT_ADMIN): não
 * vê os eventos de teste nem as telas do painel que seguem em português.
 */
import './_guarda'
import { execFileSync } from 'child_process'
import { randomInt } from 'crypto'
import { writeFileSync } from 'fs'
import path from 'path'
import bcrypt from 'bcryptjs'
import { prisma } from '../../lib/prisma'
import { generateStandAccessToken } from '../../lib/stand-access/tokens'

const SITE = 'https://demo.megacredenciamento.com.br'
const RAIZ = path.resolve(__dirname, '..', '..')
const ARQUIVO = path.join(RAIZ, 'DEMO-ACESSO.txt')

// Sem caracteres que se confundem (0/O, 1/l/I), para digitar no celular.
const LETRAS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const novaSenha = () =>
  Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => LETRAS[randomInt(LETRAS.length)]).join('')).join('-')

async function main() {
  const email = (process.env.DEMO_ADMIN_EMAIL || '').trim().toLowerCase()
  if (!email.includes('@')) throw new Error('Informe DEMO_ADMIN_EMAIL.')
  // Antes de gerar qualquer coisa: o arquivo TEM que estar ignorado pelo Git.
  try {
    execFileSync('git', ['check-ignore', '-q', 'DEMO-ACESSO.txt'], { cwd: RAIZ })
  } catch {
    throw new Error('DEMO-ACESSO.txt não está ignorado pelo Git. Inclua em .git/info/exclude.')
  }

  const senha = novaSenha()
  const dados = {
    name: 'Administrador Demo', password: await bcrypt.hash(senha, 12), role: 'EVENT_ADMIN',
    isActive: true, loginAttempts: 0, lockedUntil: null
  }
  const admin = await prisma.eventAdmin.upsert({ where: { email }, update: dados, create: { ...dados, email } })
  // Só o evento com stands: a apresentação é pelo link do stand. O feria-demo
  // (página pública) fica fora do painel de quem apresenta.
  const eventos = await prisma.event.findMany({ where: { slug: 'feria-demo-stand' } })
  if (eventos.length !== 1) throw new Error('Rode antes o preparar-apresentacao.ts.')
  const tudo = {
    canView: true, canEdit: true, canApprove: true, canDelete: true, canExport: true,
    canManageStands: true, canManageAdmins: false, canRegisterAtDesk: true, isActive: true
  }
  for (const ev of eventos) {
    await prisma.eventAdminAccess.upsert({
      where: { adminId_eventId: { adminId: admin.id, eventId: ev.id } },
      update: tudo, create: { ...tudo, adminId: admin.id, eventId: ev.id }
    })
  }

  const stand = await prisma.stand.findFirstOrThrow({ where: { code: 'A-01', event: { slug: 'feria-demo-stand' } } })
  const ator = { adminId: admin.id, adminEmail: admin.email }
  const gestao = await generateStandAccessToken(stand.id, ator, 'manage')
  const cadastro = await generateStandAccessToken(stand.id, ator, 'register')

  writeFileSync(ARQUIVO, [
    'ACESSOS DA DEMO - arquivo local, fora do Git. Não enviar a ninguém.',
    `Gerado em ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`,
    '',
    'PAINEL (administrador)',
    `  Endereço: ${SITE}/admin/login`,
    `  E-mail:   ${email}`,
    `  Senha:    ${senha}`,
    '',
    'CADASTRO PÚBLICO (pode divulgar ao cliente)',
    `  ${SITE}/eventos/feria-demo`,
    '',
    `STAND ${stand.code} - ${stand.name}`,
    '  Link de GESTÃO (só o responsável: mostra fotos e documentos da equipe):',
    `  ${SITE}/stand/${gestao.token}`,
    '  Link de CADASTRO (para a equipe do stand):',
    `  ${SITE}/stand/${cadastro.token}`,
    '',
    `Os links do stand valem até ${gestao.expiresAt?.toLocaleDateString('pt-BR') ?? 'serem trocados'}.`,
    'O endereço só abre depois que a demo for publicada.', ''
  ].join('\r\n'), 'utf8')
  console.log('ok  conta e links gravados em DEMO-ACESSO.txt (não exibidos)')
}

main()
  .catch((e) => { console.error('ERRO:', e.message); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
