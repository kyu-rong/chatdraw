interface Words {
  tagline: string
  ready: string
  running: string
  stop: string
  connect: string
  once: string
  share: string
  oldNode(version: string): string
  portUsed(port: number, command: string): string
  /** `running` is empty if it is too old to tell. */
  otherVersion(running: string, wanted: string, url: string): string
}

const languages: Record<'en' | 'ko' | 'zh', Words> = {
  en: {
    tagline: 'Diagrams, drawn with the AI you already use',
    ready: 'Ready',
    running: 'Already running',
    stop: 'Press Ctrl+C to stop',
    connect: 'To draw from Claude Code or Codex,',
    once: 'run one of these once in another terminal:',
    share: 'To share diagrams by link, use the web version:',
    oldNode: (version) => `chatdraw needs Node 24 or later, and this is Node ${version}. Get a newer one: https://nodejs.org/en/download`,
    portUsed: (port, command) => `Port ${port} is used by another program. Choose another one: ${command}`,
    otherVersion: (running, wanted, url) =>
      `${running ? `chatdraw ${running}` : 'An older chatdraw'} is still running at ${url}, so ${wanted} did not start.\nPress Ctrl+C in the terminal where it runs, then run this again. Your diagrams are saved.`,
  },
  ko: {
    tagline: '쓰던 AI 그대로, 함께 그리는 다이어그램',
    ready: '준비됐습니다',
    running: '이미 실행 중입니다',
    stop: '끝내려면 Ctrl+C를 누르세요',
    connect: 'Claude Code나 Codex에서 그리려면',
    once: '다른 터미널에서 한 번만 실행하세요.',
    share: '링크로 공유하려면 웹 버전을 쓰세요.',
    oldNode: (version) => `chatdraw를 실행하려면 Node 24 이상이 필요합니다. 지금은 Node ${version}입니다. 새 버전 받기: https://nodejs.org/ko/download`,
    portUsed: (port, command) => `다른 프로그램이 포트 ${port}번을 쓰고 있습니다. 다른 번호로 실행해 주세요: ${command}`,
    otherVersion: (running, wanted, url) =>
      `${running ? `chatdraw ${running} 버전이` : 'chatdraw 이전 버전이'} ${url} 에서 아직 실행 중이라 ${wanted} 버전을 켜지 못했습니다.\n실행 중인 터미널에서 Ctrl+C를 눌러 끈 다음 다시 실행해 주세요. 그림은 저장되어 있습니다.`,
  },
  zh: {
    tagline: '用你现有的 AI，一起画图表',
    ready: '已就绪',
    running: '已在运行',
    stop: '按 Ctrl+C 停止',
    connect: '想在 Claude Code 或 Codex 中画图？',
    once: '在另一个终端运行一次即可。',
    share: '想用链接分享图表？请使用网页版：',
    oldNode: (version) => `chatdraw 需要 Node 24 或更高版本，当前是 Node ${version}。下载新版本：https://nodejs.org/zh-cn/download`,
    portUsed: (port, command) => `端口 ${port} 已被其他程序占用。请换一个端口：${command}`,
    otherVersion: (running, wanted, url) =>
      `${running ? `chatdraw ${running}` : '旧版 chatdraw'} 仍在 ${url} 运行，因此 ${wanted} 没有启动。\n请在运行它的终端中按 Ctrl+C，然后重新执行此命令。你的图表已保存。`,
  },
}

/** In the language of the terminal */
export const words = languages[new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale).language as keyof typeof languages] ?? languages.en
