import { getLocale } from 'next-intl/server'
import { criarFormatadorData, type FormatadorData } from './datas'

/** Formatador de datas no idioma da requisição (Server Components). */
export async function getFormatadorData(): Promise<FormatadorData> {
  return criarFormatadorData(await getLocale())
}
