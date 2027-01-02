// Google Analytics, only on the first page. The address of a diagram is the key to it, so no page of a diagram may load this.

/** Where the law asks for consent first. Nothing is stored in the browser there, and Google only hears that the page was opened. */
const ASK_FIRST = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH'.split(' ')

export function countVisit(id: string) {
  const queue: unknown[] = ((window as unknown as { dataLayer: unknown[] }).dataLayer = [])
  // Google reads the arguments object itself. An array would be ignored.
  function gtag(..._: unknown[]) {
    queue.push(arguments)
  }
  const ads = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }
  gtag('consent', 'default', { ...ads, analytics_storage: 'denied', region: ASK_FIRST })
  gtag('consent', 'default', { ...ads, analytics_storage: 'granted' })
  gtag('set', 'allow_google_signals', false)
  gtag('set', 'allow_ad_personalization_signals', false)
  gtag('js', new Date())
  gtag('config', id)
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`
  document.head.append(script)
}
