import { createHash, randomBytes } from 'node:crypto'

export type Access = 'view' | 'edit'

/** The secret part of a link. Nobody can guess it, and the database only knows its hash, so a leaked database opens no diagram. */
export const newKey = () => randomBytes(24).toString('base64url')
export const hashOf = (key: string) => createHash('sha256').update(key).digest('hex')

/** The view link that belongs to an edit link, so that whoever may edit can always hand it out. Nobody can go back from it to the edit link. */
export const viewKeyOf = (edit: string) => createHash('sha256').update(`view:${edit}`).digest().subarray(0, 24).toString('base64url')

/** Where each link starts. What a link may do is decided by its key alone, so changing the letter gives nobody more. */
export const PATHS: Record<Access, string> = { view: 'd', edit: 'e' }
/** The key in a link, or in a key on its own. Undefined if it cannot be one, so that nobody has to look for it. */
export const keyIn = (link: string) => /^(?:https?:\/\/[^/\s]+\/[de]\/)?([\w-]{32})\/?$/.exec(link.trim())?.[1]
