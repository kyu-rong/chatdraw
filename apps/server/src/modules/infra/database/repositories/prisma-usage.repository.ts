import { UsageRepository, type Use } from '../../../domain/usage/repository/usage.repository.ts'
import type { Database } from '../database.ts'

export class PrismaUsageRepository extends UsageRepository {
  private readonly db: Database
  constructor(db: Database) {
    super()
    this.db = db
  }

  async add(uses: Use[]) {
    await this.db.transaction(async (tx) => {
      // Two servers run for a moment when a new version starts, so the database adds the numbers up.
      for (const { day, what, by, times } of uses)
        await tx.execute(
          tx.raw.sql`INSERT INTO uses (day, what, by, times) VALUES (${day}, ${what}, ${by}, ${times}) ON CONFLICT (day, what, by) DO UPDATE SET times = uses.times + excluded.times`
            .affectedCount()
            .build(),
        )
    })
  }
}
