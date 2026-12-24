/** 화면의 요소 하나를 찾는다. index.html에 늘 있는 것에만 쓴다. */
export const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
