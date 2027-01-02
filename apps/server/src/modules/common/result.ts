/** Expected failures are values, so that whoever calls has to look at them. Only bugs and broken connections throw. */
export type Result<T, F extends string> = { ok: true; value: T } | { ok: false; reason: F }

export const ok = <T>(value: T) => ({ ok: true, value }) as const
export const fail = <F extends string>(reason: F) => ({ ok: false, reason }) as const
