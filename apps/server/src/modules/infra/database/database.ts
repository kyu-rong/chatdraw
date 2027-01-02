import postgres from '@prisma/orm-postgres/runtime'
import { contractFromJson } from '@prisma/orm-postgres/static'
import type { Contract } from '../../../../prisma/contract.d.ts'
import contractJson from '../../../../prisma/contract.json' with { type: 'json' }

export const connect = (url: string) => postgres({ contract: contractFromJson<Contract>(contractJson), url })
export type Database = ReturnType<typeof connect>
