import { z } from 'zod';
import {
  APP_IDENTIFIER,
  BACKUP_LIMITS,
  SCHEMA_VERSION,
  storedEntrySchema,
  type JobSearchEntry,
} from './domain';

export interface PortableBackupEnvelope {
  app: typeof APP_IDENTIFIER;
  schemaVersion: typeof SCHEMA_VERSION;
  exportedAt: string;
  entries: JobSearchEntry[];
}

export const portableBackupSchema: z.ZodType<PortableBackupEnvelope> = z
  .object({
    app: z.literal(APP_IDENTIFIER),
    schemaVersion: z.literal(SCHEMA_VERSION),
    exportedAt: z.string().datetime({ offset: true }),
    entries: z
      .array(storedEntrySchema)
      .max(BACKUP_LIMITS.maxEntries, `Backup cannot exceed ${BACKUP_LIMITS.maxEntries} entries.`),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < data.entries.length; i += 1) {
      const id = data.entries[i].id;
      if (seen.has(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['entries', i, 'id'],
          message: 'Backup contains duplicate entry identifiers.',
        });
      }
      seen.add(id);
    }
  });

export const cloudBackupImportRequestSchema = z
  .object({
    mode: z.enum(['merge', 'replace']),
    backup: portableBackupSchema,
  })
  .strict();

export type CloudBackupImportRequest = z.infer<typeof cloudBackupImportRequestSchema>;
