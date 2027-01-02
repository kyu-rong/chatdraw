/** Where people reach this server, without a slash at the end */
export const PUBLIC_URL = Symbol('PUBLIC_URL')

export const setting = (name: string) => {
  const value = process.env[name]
  if (!value) throw new Error(`Set ${name}. It is an environment variable.`)
  return value
}
