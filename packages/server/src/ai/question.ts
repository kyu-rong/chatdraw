import type { Question } from '@chatdraw/core'
import type { AgentTool as PiTool } from '@earendil-works/pi-agent-core'
import { z } from 'zod'

const input = z.object({
  question: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .describe("One short, plain question in the user's language. It names what differs, without an apology or an introduction, and without saying that they can type."),
  options: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(40).describe("An answer in the user's own words, 1 to 6 words. It is sent as their next message, so it must make sense by itself."),
        note: z.string().trim().max(80).optional().describe('What the picture would show, in a few words'),
      }),
    )
    .min(2)
    .max(3)
    .describe('Clearly different pictures, the likeliest first. Each one is concrete. Never add one such as "other", "something else" or "you decide", because the app already offers both.'),
})

/**
 * Lets the AI ask one question instead of drawing. It ends the request, and the answer comes as the next message, so nothing waits meanwhile.
 * Leave it out right after an answer, so that questions never follow each other.
 */
export const askUser = (ask: (question: Question) => void): PiTool => ({
  name: 'ask_user',
  label: 'ask_user',
  description: `Ask the user one question with 2 or 3 answers to click, instead of drawing. A drawing takes seconds and one undo removes it, so asking is rarely worth it. Use this only when all of these hold:
- The request fits pictures that share almost nothing, so a wrong guess means drawing everything again.
- The diagram, the conversation, the selection and the pictures do not tell which one is meant.
- No choice is clearly likelier than the others.
Example: "Draw our service" with an empty diagram, because you know nothing about the service.
Never ask about details, style, colors, size, level of detail, the kind of diagram or whether to go on. Never ask when the request names a known subject, such as a login flow, an online shop or how DNS works. Then draw, and say in the reply what you assumed.`,
  parameters: z.toJSONSchema(input, { io: 'input' }),
  async execute(_id, raw) {
    const { question, options } = input.parse(raw)
    ask({ text: question, options })
    return { content: [{ type: 'text', text: 'The user sees the question. Their answer is the next message.' }], details: undefined }
  },
})

/** The question as text, for a later request to know what was answered */
export function questionOf(content: readonly { type: string }[]) {
  const call = content.findLast((c) => c.type === 'toolCall') as { name: string; arguments: unknown } | undefined
  const { data } = input.safeParse(call?.name === 'ask_user' && call.arguments)
  return data ? `${data.question} (${data.options.map((o) => o.label).join(' / ')})` : ''
}
