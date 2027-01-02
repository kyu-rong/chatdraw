import { createHash, randomBytes } from 'node:crypto'

export type Access = 'view' | 'edit'

/** The secret part of a link. Nobody can guess it, and the database only knows its hash, so a leaked database opens no diagram. */
export const newKey = () => randomBytes(24).toString('base64url')
export const hashOf = (key: string) => createHash('sha256').update(key).digest('hex')
