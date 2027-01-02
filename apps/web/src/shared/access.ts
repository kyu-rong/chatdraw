/** What the link allows. The hosted server writes it into the page. It is missing on someone's own computer, where nothing is limited. */
const access = document.documentElement.dataset['access'] as 'edit' | 'view' | undefined

/** This page comes from the hosted server: no AI in the chat, no list of diagrams. Icons and versions belong to the diagram. */
export const hosted = access !== undefined
/** The view link: every control is there, but only the ones for looking work. The server takes no changes either. */
export const locked = access === 'view'
