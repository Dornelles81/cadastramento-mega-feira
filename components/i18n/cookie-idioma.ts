import { LOCALE_COOKIE, type Locale } from '../../i18n/config'

/** Grava a escolha de idioma por 1 ano, para o site inteiro. */
export function gravarCookieIdioma(l: Locale): void {
  const seguro = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${LOCALE_COOKIE}=${l}; Path=/; Max-Age=31536000; SameSite=Lax${seguro}`
}
