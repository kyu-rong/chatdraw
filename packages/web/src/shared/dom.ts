/** Finds one element of the page. Only for those always present in index.html. */
export const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
