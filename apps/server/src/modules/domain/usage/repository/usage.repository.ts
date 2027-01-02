/** How often something happened on a day. by is a diagram, a visitor or an AI app, so that each can be counted once. */
export interface Use {
  day: string
  what: 'connect' | 'create_ai' | 'create_blank' | 'edit_ai' | 'edit_hand' | 'open' | 'visit'
  by: string
  times: number
}

export abstract class UsageRepository {
  /** Adds to what is already counted */
  abstract add(uses: Use[]): Promise<void>
}
