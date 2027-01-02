#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/8413dfa1ad2b12fdeaa9dfed35dfcc44e7d955d8e7e5c24f82d8a09715d6a30c/contract';
import endContract from '../../snapshots/8413dfa1ad2b12fdeaa9dfed35dfcc44e7d955d8e7e5c24f82d8a09715d6a30c/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/8f517d8c8816884fcd49a13db7ae2e518af6cb2396deb2383cc6b900ee93041a/contract';
import startContract from '../../snapshots/8f517d8c8816884fcd49a13db7ae2e518af6cb2396deb2383cc6b900ee93041a/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'conversations',
        columns: [
          col('diagram_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('said', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
        ],
        constraints: [primaryKey(['diagram_id'])],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'conversations',
        foreignKey: {
          name: 'conversations_diagram_id_fkey',
          columns: ['diagram_id'],
          references: { schema: 'public', table: 'diagrams', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
