import { styleText } from 'node:util'
import chatdraw from '../package.json' with { type: 'json' }
import { words } from './words.ts'

const bold = (text: string) => styleText('bold', text)
const dim = (text: string) => styleText('dim', text)
const blue = (text: string) => styleText('blueBright', text)

/** What the terminal shows once chatdraw can be used. styleText leaves the colors out in a file or with NO_COLOR. */
export const welcome = (origin: string, running = false) => `
  ╭─────────╮
  │  ■━━━${blue('●')}  │   ${bold('chatdraw')} ${dim(chatdraw.version)}
  ╰─╮ ╭─────╯   ${words.tagline}
    │╱

  ${blue('➜')}  ${bold(running ? words.running : words.ready)}  ${blue(styleText('underline', origin))}
${running ? '' : `     ${dim(words.stop)}\n`}
  ${words.connect} ${dim(words.once)}
     claude mcp add --transport http chatdraw ${origin}/mcp
     codex mcp add chatdraw --url ${origin}/mcp

  ${words.share} ${blue(styleText('underline', 'https://chatdraw.app'))}
`
