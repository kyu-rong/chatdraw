interface Words {
  oldNode(version: string): string
  portUsed(port: number, command: string): string
}

const languages: Record<'en' | 'ko' | 'zh', Words> = {
  en: {
    oldNode: (version) => `chatdraw needs Node 24 or later, and this is Node ${version}. Get a newer one: https://nodejs.org/en/download`,
    portUsed: (port, command) => `Port ${port} is used by another program. Choose another one: ${command}`,
  },
  ko: {
    oldNode: (version) => `chatdraw를 실행하려면 Node 24 이상이 필요합니다. 지금은 Node ${version}입니다. 새 버전 받기: https://nodejs.org/ko/download`,
    portUsed: (port, command) => `다른 프로그램이 포트 ${port}번을 쓰고 있습니다. 다른 번호로 실행해 주세요: ${command}`,
  },
  zh: {
    oldNode: (version) => `chatdraw 需要 Node 24 或更高版本，当前是 Node ${version}。下载新版本：https://nodejs.org/zh-cn/download`,
    portUsed: (port, command) => `端口 ${port} 已被其他程序占用。请换一个端口：${command}`,
  },
}

/** In the language of the terminal */
export const words = languages[new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale).language as keyof typeof languages] ?? languages.en
