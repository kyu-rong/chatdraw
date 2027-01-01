#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/8f517d8c8816884fcd49a13db7ae2e518af6cb2396deb2383cc6b900ee93041a/contract';
import endContract from '../../snapshots/8f517d8c8816884fcd49a13db7ae2e518af6cb2396deb2383cc6b900ee93041a/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'diagrams',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('doc', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('expires_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('revision', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'share_links',
        columns: [
          col('access', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('diagram_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('hash', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['hash']),
          checkExpression('share_links_access_check_005ff7f6', sql`"access" IN ('view', 'edit')`),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'diagrams',
        index: 'diagrams_expires_at_idx_35365ada',
        columns: ['expires_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'share_links',
        index: 'share_links_diagram_id_idx_c145e83c',
        columns: ['diagram_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'share_links',
        foreignKey: {
          name: 'share_links_diagram_id_fkey',
          columns: ['diagram_id'],
          references: { schema: 'public', table: 'diagrams', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
