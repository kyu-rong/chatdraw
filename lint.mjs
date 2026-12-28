/** Rules of our own, for promises that are easy to break without noticing. They run with `pnpm lint`. */

const SHOWN = new Set(['textContent', 'innerText', 'title', 'ariaLabel', 'placeholder', 'alt'])
const nameOf = (key) => key.name ?? key.value

/** The words written in place, without the parts filled in from elsewhere. A name of the product is the same in every language. */
const wordsIn = (node) => {
  if (!node) return ''
  if (node.type === 'Literal') return typeof node.value === 'string' ? node.value : ''
  if (node.type === 'TemplateLiteral') return node.quasis.map((q) => q.value.cooked).join(' ')
  if (node.type === 'ConditionalExpression') return `${wordsIn(node.consequent)} ${wordsIn(node.alternate)}`
  if (node.type === 'LogicalExpression' || node.type === 'BinaryExpression') return ['||', '??', '&&', '+'].includes(node.operator) ? `${wordsIn(node.left)} ${wordsIn(node.right)}` : ''
  if (node.type === 'AssignmentExpression') return wordsIn(node.right)
  return ''
}
const isText = (node) => /\p{L}{2,}/u.test(wordsIn(node).replaceAll('chatdraw', ''))

/** Text put on screen comes from i18n.ts, where the type check asks for every language. */
const translated = {
  create(context) {
    const check = (node, value) => isText(value) && context.report({ node: value, message: 'Text on screen comes from i18n.ts, in every language.' })
    return {
      AssignmentExpression(node) {
        if (node.left.type === 'MemberExpression' && SHOWN.has(nameOf(node.left.property))) check(node, node.right)
      },
      // make('button', { title: '…' }) and Object.assign(button, { title: '…' })
      CallExpression(node) {
        const callee = node.callee.type === 'MemberExpression' ? node.callee.property : node.callee
        if (callee.name === 'setAttribute' && ['aria-label', 'title', 'placeholder', 'alt'].includes(node.arguments[0]?.value)) check(node, node.arguments[1])
        if (['append', 'prepend', 'replaceChildren', 'createTextNode'].includes(callee.name)) for (const argument of node.arguments) check(node, argument)
        if (callee.name !== 'make' && callee.name !== 'assign') return
        for (const argument of node.arguments)
          if (argument.type === 'ObjectExpression') for (const p of argument.properties) if (p.type === 'Property' && SHOWN.has(nameOf(p.key))) check(node, p.value)
      },
    }
  },
}

const LANGS = ['en', 'ko', 'zh']
/** A caption in one language is a caption in all of them. */
const everyLanguage = {
  create(context) {
    return {
      ObjectExpression(node) {
        const keys = node.properties.map((p) => (p.type === 'Property' ? nameOf(p.key) : undefined))
        const missing = LANGS.filter((lang) => !keys.includes(lang))
        if (missing.length && missing.length < LANGS.length) context.report({ node, message: `Also write it in ${missing.join(' and ')}.` })
      },
    }
  },
}

export default { meta: { name: 'chatdraw' }, rules: { translated, 'every-language': everyLanguage } }
