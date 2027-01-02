import mark from '../../logo.svg'

/** What a window shows: [data-typed] gets typed, [data-then] appears when the AI starts to draw, [data-done] when it is done. */
export interface Scene {
  title: string
  done: string
  /** The editor on a page as wide as a browser, and as narrow as a tab beside a chat */
  wide: string
  narrow: string
}

const LINK = 'chatdraw.app/e/gcQLL-w6eUSyzu7S…'
const line = (d: string) => `<svg class="line" viewBox="0 0 24 24"><path d="${d}"/></svg>`
const icons = {
  files: line('M8 3h7l5 5v9H8zM8 7H4v14h11v-4'),
  find: line('M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 21 21'),
  git: line('M6 8v8M6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 10c0 4-6 3-12 6'),
  more: line('M4 10h10v10H4zM9 10v10M4 15h10M15 3h6v6h-6z'),
  chat: line('M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z'),
  side: line('M4 5h16v14H4zM9.5 5v14'),
  back: line('M19 12H5M11 6l-6 6 6 6'),
  forward: line('M5 12h14M13 6l6 6-6 6'),
  reload: line('M20 11a8 8 0 1 0-2 6M20 5v6h-6'),
  book: line('M5 4h5v16H5zM10 4h4v16h-4M15 5l4-1 2 15-4 1z'),
  clock: line('M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 8v4l3 2'),
  plug: line('M12 8a4 4 0 1 0 0 8 4 4 0 0 0 4-4v-1M16 8v5a2 2 0 0 0 4 0v-1a8 8 0 1 0-3 6'),
  plus: line('M12 5v14M5 12h14'),
}
const dots = '<span class="dots"><i></i><i></i><i></i></span>'
const logo = `<img src="${mark}" alt="">`
const typed = '<span data-typed></span>'

const browser = ({ wide }: Scene) => `<div class="window second" data-then>
  <div class="tabs">${dots}<span class="tab">${logo}chatdraw</span></div>
  <div class="address">${icons.back}${icons.forward}${icons.reload}<span>${LINK}</span></div>
  <div class="paper">${wide}</div>
</div>`
/** A line of a terminal keeps its spaces, so these have none between the tags that are not meant. */
const terminal = (kind: string, name: string, lines: string) => (scene: Scene) =>
  `<div class="window first terminal ${kind}"><div class="name">${dots}${name}</div><pre>${lines.replace('{done}', scene.done)}</pre></div>${browser(scene)}`
const talk =
  (kind: string, side: string, tool: string, bar = '') =>
  (scene: Scene) =>
    `<div class="window first ${kind}">${bar}<div class="talk">
  <div class="side">${side}<b class="on">${scene.title}</b></div>
  <div class="chat"><p class="asked">${typed}</p><p class="tool" data-then>${logo}${tool}</p><p data-done>${scene.done} <a>${LINK}</a></p></div>
</div></div>${browser(scene)}`
const editor =
  (kind: string, left: string, heading: (scene: Scene) => string, tool: string, prompt: string, below = '') =>
  (scene: Scene) =>
    `<div class="window editor ${kind}">
  <div class="name">${dots}<span>my-shop</span></div>
  <div class="panes">${left}
    <div class="file" data-then><div class="files"><b>${logo}chatdraw</b></div><div class="path">https://${LINK}</div><div class="paper">${scene.narrow}</div></div>
    <div class="panel"><h3>${heading(scene)}</h3><p class="asked">${typed}</p><p data-then>${tool}</p><p data-done>${scene.done}<br><a>${LINK}</a></p><div class="prompt">${prompt}</div></div>
  </div>${below}
</div>`

export const windows: Record<string, (scene: Scene) => string> = {
  'claude-code': terminal(
    '',
    'claude',
    `<span class="mark"><span class="art orange"> ▐▛███▜▌\n▝▜█████▛▘\n  ▘▘ ▝▝</span><span><b>Claude Code</b>\n<span class="dim">~/my-shop</span></span></span>\n<span class="asked"><span class="dim">❯</span> ${typed}</span>\n<span data-then><span class="green">⏺</span> <b>chatdraw - create_diagram</b> (MCP)</span>\n\n<span data-done>⏺ {done}\n  <a>https://${LINK}</a></span>`,
  ),
  codex: terminal(
    'codex',
    'codex',
    `<span class="blue">>_</span> <b>OpenAI Codex</b>\n   <span class="dim">~/my-shop</span>\n\n<span class="asked"><b>›</b> ${typed}</span>\n<span data-then><span class="green">•</span> <b>Called</b> <span class="blue">chatdraw</span>.<span class="blue">create_diagram</span></span>\n\n<span data-done><span class="dim">•</span> {done}\n  <a>https://${LINK}</a></span>`,
  ),
  grok: terminal(
    '',
    'grok',
    `<span class="mark"><span class="art">⠀⠀⠀⠀⢀⣠⣴⣦⣄⡀\n⠀⣀⣤⣶⣿⣿⣿⣿⣿⣿⣶⣤⣀\n⠀⣿⣶⣤⣀⠀⠀⠀⠀⠀⠀⢠⣿\n⠀⣿⣿⣿⣿⣷⣦⠀⠀⠀⣰⣿⣿\n⠀⣿⣿⣿⣿⣿⣿⠀⠀⣰⣿⣿⣿\n⠀⠉⠛⠿⣿⣿⣿⠀⣼⣿⠿⠛⠉\n⠀⠀⠀⠀⠈⠙⠻⠞⠋⠁</span><span><b>Grok Build</b>\n<span class="dim">~/my-shop</span></span></span>\n<span class="asked"><span class="dim">❯</span> ${typed}</span>\n<span data-then><span class="dim">◆</span> chatdraw create_diagram</span>\n<span data-done>{done} <a>https://${LINK}</a></span>`,
  ),
  chatgpt: talk(
    'chatgpt',
    `<strong>ChatGPT</strong><span>${icons.chat}New chat</span><span>${icons.book}Library</span><span>${icons.clock}Scheduled</span><span>${icons.plug}Plugins</span><small>Recents</small>`,
    'chatdraw',
    `<div class="tabs">${dots}<span class="tab"><img src="/live/i/chatgpt.svg" alt="">ChatGPT</span></div>`,
  ),
  claude: talk(
    'claude',
    `<strong>Claude</strong><span>${icons.plus}New chat</span><span>${icons.chat}Chats</span><span>${icons.files}Projects</span><small>Recents</small>`,
    'Create diagram',
    `<div class="name">${dots}</div>`,
  ),
  antigravity: (scene) => `<div class="window first antigravity"><div class="name">${dots}${icons.side}${icons.back}${icons.forward}${icons.find}<span>my-shop / <b>${scene.title}</b></span></div>
  <div class="chat"><p class="asked">${typed}</p><p class="dim" data-then>Worked ›</p><div class="card" data-done><b>chatdraw</b><br>${scene.done} <a>${LINK}</a></div><div class="prompt">Ask anything, @ to mention, / for actions</div></div></div>${browser(scene)}`,
  vscode: editor(
    'vscode',
    `<div class="bar">${icons.files}${icons.find}${icons.git}${icons.more}</div>`,
    () => 'CHAT',
    '✓ Ran <b>create_diagram</b><br><span class="dim">chatdraw (MCP Server)</span>',
    'Describe what to build<small><span>Agent ⌄</span><span>➤</span></small>',
    '<div class="status"><span>⎇ main &nbsp; ⓧ 0 ⚠ 0</span><span>Copilot</span></div>',
  ),
  cursor: editor('cursor', '', (scene) => scene.title, '<span class="dim">Ran Create Diagram in chatdraw</span>', 'Add a follow-up<small><span>∞ Agent ⌄</span><span>↑</span></small>'),
}
