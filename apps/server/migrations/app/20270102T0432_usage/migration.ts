#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/01a50adfe063f54cc7db62635ba0f91f0397f808f84e14b99cc824cdd0fb0c89/contract';
import endContract from '../../snapshots/01a50adfe063f54cc7db62635ba0f91f0397f808f84e14b99cc824cdd0fb0c89/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/10fb3fd5ea7dcc730068cef600ce0653a5ca87b9288749641142e87365b9169e/contract';
import startContract from '../../snapshots/10fb3fd5ea7dcc730068cef600ce0653a5ca87b9288749641142e87365b9169e/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'uses',
        columns: [
          col('by', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('day', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('times', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('what', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['day', 'what', 'by'])],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
