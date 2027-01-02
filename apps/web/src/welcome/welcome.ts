import './welcome.css'
import { countVisit } from './analytics.ts'
import { windows } from './windows.ts'

const $ = <E extends HTMLElement>(selector: string) => document.querySelector<E>(selector)!
const words = JSON.parse($('#words').textContent!) as { ga?: string; asks: Record<string, string>; kinds: Record<string, string>; done: string; editing: string; copied: string; copyFailed: string }

if (words.ga) countVisit(words.ga)

// ---------- Copying ----------
const toast = $('#toast')
let hiding: ReturnType<typeof setTimeout>
function tell(text: string, good: boolean) {
  toast.textContent = text
  toast.classList.toggle('good', good)
  toast.classList.add('on')
  clearTimeout(hiding)
  hiding = setTimeout(() => toast.classList.remove('on'), good ? 1800 : 4000)
}
for (const button of document.querySelectorAll<HTMLButtonElement>('#apps button')) {
  button.hidden = false
  button.onclick = async () => {
    const code = button.previousElementSibling!
    try {
      await navigator.clipboard.writeText(code.textContent!)
      tell(words.copied, true)
    } catch {
      // Not allowed here. With the text selected, the keys for copying still work.
      getSelection()!.selectAllChildren(code)
      tell(words.copyFailed, false)
    }
  }
}
if (!/Mac|iP/.test(navigator.platform))
  for (const key of document.querySelectorAll<HTMLElement>('kbd[data-windows]')) key.textContent = key.dataset[/Win/.test(navigator.platform) ? 'windows' : 'linux']!
// The help stays open when someone looks at the next app.
const helps = [...document.querySelectorAll<HTMLDetailsElement>('#apps details')]
for (const help of helps) help.ontoggle = () => helps.forEach((other) => (other.open = help.open))

// ---------- Watching an AI draw ----------
// The editor as it is with an empty canvas, and what an AI drew in it when it was asked in this language
const files = import.meta.glob<string>('./examples/*', { query: '?url', import: 'default', eager: true })
const lang = document.documentElement.lang
const example = (name: string) => files[`./examples/${name}`]!
const stage = $('#stage')
const [TYPING, DRAWING] = [1500, 3200]
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const small = matchMedia('(max-width: 860px)')
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const chosen = (name: string) => $<HTMLInputElement>(`input[name=${name}]:checked`).value

const shot = (size: 'wide' | 'narrow', question: string) =>
  `<div class="shot ${size}"><img src="${example(`${question}-${lang}-${size}.png`)}" alt=""><div class="drawing"></div><div class="cover"></div><div class="fog"></div><p class="pill"><i></i>${words.editing}</p></div>`

const drawings = new Map<string, Promise<SVGSVGElement>>()
function drawingOf(question: string) {
  const url = example(`${question}-${lang}.svg`)
  let drawing = drawings.get(url)
  if (!drawing) {
    drawing = fetch(url)
      .then((response) => response.text())
      .then((text) => {
        const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement as unknown as SVGSVGElement
        svg.querySelector('rect')!.remove() // The paper
        svg.removeAttribute('style')
        return svg
      })
    drawing.catch(() => drawings.delete(url))
    drawings.set(url, drawing)
  }
  return drawing.then((svg) => svg.cloneNode(true) as SVGSVGElement)
}
/** Lets the boxes appear from top to bottom and then the arrows, as an AI draws. */
function inTurn(svg: SVGSVGElement) {
  const shapes = [...svg.querySelectorAll<SVGGElement>(':scope > g')].map((g) => ({
    g,
    arrow: !g.querySelector('text, image'),
    top: g.getBBox().y + (g.transform.baseVal.consolidate()?.matrix.f ?? 0),
  }))
  shapes.sort((a, b) => Number(a.arrow) - Number(b.arrow) || a.top - b.top)
  shapes.forEach(({ g }, i) => (g.style.animationDelay = `${Math.round((i / shapes.length) * (DRAWING - 400))}ms`))
}

let runs = 0
/** Shows the chosen question in the chosen app, from the first letter on. A newer one stops it. */
async function play() {
  const run = ++runs
  const old = () => run !== runs
  const question = chosen('question')
  const ask = words.asks[question]!
  // On a phone the wide editor would be too small to see anything in it.
  const wide = shot(small.matches ? 'narrow' : 'wide', question)
  stage.dataset['at'] = calm.matches ? 'done' : 'typing'
  stage.setAttribute('aria-label', ask)
  stage.innerHTML = windows[chosen('app')]!({ title: words.kinds[question]!, done: words.done, wide, narrow: shot('narrow', question) })
  const drawing = drawingOf(question).then(
    (svg) => !old() && stage.querySelector('.drawing')!.append(svg),
    () => {}, // Without a connection the rest still shows.
  )
  const typed = stage.querySelector('[data-typed]')!
  // What is not typed yet takes its place already, so that nothing moves.
  const rest = Object.assign(document.createElement('span'), { className: 'rest', textContent: ask })
  typed.append('', rest)
  if (calm.matches) return void (typed.textContent = ask)
  const letters = [...ask]
  const start = performance.now()
  await wait(350)
  for (let n = 0; n < letters.length;) {
    await new Promise(requestAnimationFrame)
    if (old()) return
    n = Math.min(letters.length, Math.ceil(((performance.now() - start - 350) / TYPING) * letters.length))
    typed.firstChild!.textContent = letters.slice(0, n).join('')
    rest.textContent = letters.slice(n).join('')
  }
  await Promise.all([drawing, wait(450)])
  if (old()) return
  const svg = stage.querySelector<SVGSVGElement>('.drawing svg')
  if (svg) inTurn(svg)
  stage.dataset['at'] = 'drawing'
  await wait(DRAWING + 300)
  if (!old()) stage.dataset['at'] = 'done'
}

stage.hidden = $('#questions').hidden = false
// Also when the same one is chosen again, to see it once more
for (const input of document.querySelectorAll<HTMLInputElement>('input[name]'))
  input.onclick = () => {
    void play()
    if (small.matches && input.name === 'question') stage.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' })
  }
small.onchange = () => void play()
// On a phone it is further down, and nobody should miss the start.
new IntersectionObserver(
  ([seen], observer) => {
    if (!seen!.isIntersecting) return
    observer.disconnect()
    if (!runs) void play()
  },
  { threshold: 0.2 },
).observe(stage)
