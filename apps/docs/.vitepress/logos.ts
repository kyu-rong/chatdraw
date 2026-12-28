import { IconLibrary } from '@chatdraw/icons'

/** Names that get their logo in the text, and where that logo is. To add one, add a line. */
const logos: Record<string, string> = {
  'Claude Code': 'claude-icon',
  Claude: 'claude-icon',
  Codex: 'codex',
  ChatGPT: 'openai-icon',
  GPT: 'openai-icon',
  Gemini: 'google-gemini-icon',
  Grok: 'grok-icon',
  OpenRouter: 'openrouter-icon',
  Anthropic: 'anthropic-icon',
  Google: 'google-icon',
  pi: 'pi-code',
  MCP: 'model-context-protocol-icon',
  GitHub: 'github-icon',
  Node: 'nodejs-icon',
  npm: 'npm-icon',
  TypeScript: 'typescript-icon',
  Windows: 'microsoft-windows-icon',
  Zod: 'zod',
}
const library = new IconLibrary('')
/** "pi" is not in "pi-ai" or "copies", but Korean and Chinese may follow a name without a space. */
const names = new RegExp(`(?<![\\w./-])(${Object.keys(logos).join('|')})(?![\\w/-]|\\.\\w)`, 'g')

const picture = (name: string) => {
  const svg = library.svg(`logos:${logos[name]!}`)
  if (!svg) throw new Error(`No logo for ${name}`)
  // A logo in only black and white is turned around on a dark page, where black cannot be seen.
  const gray = [...svg.matchAll(/#([\da-f]{3,6})\b/gi)].every(([, color]) => {
    const parts = color!.match(color!.length === 3 ? /./g : /../g)!.map((part) => parseInt(part.repeat(2 / part.length), 16))
    return Math.max(...parts) - Math.min(...parts) < 8
  })
  return `<img class="inline-logo${gray ? ' gray' : ''}" src="data:image/svg+xml,${encodeURIComponent(svg).replaceAll("'", '%27')}" alt="">`
}

/** Puts the logo before each name in a piece of HTML text. `seen` holds the logos that the paragraph already has. */
export const withLogos = (html: string, seen = new Set<string>()) =>
  html.replace(names, (name: string) => {
    if (seen.has(logos[name]!)) return name
    seen.add(logos[name]!)
    return `<span class="with-logo">${picture(name)}${name}</span>`
  })
