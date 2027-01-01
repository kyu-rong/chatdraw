#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/10fb3fd5ea7dcc730068cef600ce0653a5ca87b9288749641142e87365b9169e/contract';
import endContract from '../../snapshots/10fb3fd5ea7dcc730068cef600ce0653a5ca87b9288749641142e87365b9169e/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/8413dfa1ad2b12fdeaa9dfed35dfcc44e7d955d8e7e5c24f82d8a09715d6a30c/contract';
import startContract from '../../snapshots/8413dfa1ad2b12fdeaa9dfed35dfcc44e7d955d8e7e5c24f82d8a09715d6a30c/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'icons',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('diagram_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('size', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('svg', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['diagram_id', 'id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'versions',
        columns: [
          col('at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('diagram_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('doc', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('name', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('revision', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('size', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('why', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['diagram_id', 'at']),
          checkExpression(
            'versions_why_check_39a7a4ab',
            sql`"why" IN ('pause', 'ai', 'restore', 'named')`,
          ),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'icons',
        index: 'icons_diagram_id_idx_c145e83c',
        columns: ['diagram_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'versions',
        index: 'versions_diagram_id_idx_c145e83c',
        columns: ['diagram_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'icons',
        foreignKey: {
          name: 'icons_diagram_id_fkey',
          columns: ['diagram_id'],
          references: { schema: 'public', table: 'diagrams', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'versions',
        foreignKey: {
          name: 'versions_diagram_id_fkey',
          columns: ['diagram_id'],
          references: { schema: 'public', table: 'diagrams', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
