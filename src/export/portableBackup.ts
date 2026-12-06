import { APP_IDENTIFIER, BACKUP_LIMITS, SCHEMA_VERSION } from '../domain/constants';
import type {
  BackupReminderState,
  JobSearchEntry,
  PortableBackupEnvelope,
  WorkspaceMeta,
} from '../domain/types';
import { getTodayLocalDate, portableBackupSchema } from '../domain/validation';

export interface ParsedBackupResult {
  ok: true;
  envelope: PortableBackupEnvelope;
  newCount: number;
  duplicateCount: number;
}

export interface ParsedBackupError {
  ok: false;
  error: string;
}

export function createBackupEnvelope(
  entries: JobSearchEntry[],
  exportedAtIso: string = new Date().toISOString(),
): PortableBackupEnvelope {
  return {
    app: APP_IDENTIFIER,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: exportedAtIso,
    entries: [...entries].sort((a, b) => a.activityDate.localeCompare(b.activityDate)),
  };
}

export function serializeBackup(
  entries: JobSearchEntry[],
  exportedAtIso: string = new Date().toISOString(),
): { json: string; filename: string; exportedAt: string } {
  const envelope = createBackupEnvelope(entries, exportedAtIso);
  const json = JSON.stringify(envelope, null, 2);
  const datePart = getTodayLocalDate(new Date(exportedAtIso));
  return {
    json,
    filename: `loghunt-backup-${datePart}.json`,
    exportedAt: exportedAtIso,
  };
}

export function parseAndValidateBackup(
  rawText: string,
  byteSize: number,
  existingEntries: JobSearchEntry[],
): ParsedBackupResult | ParsedBackupError {
  if (byteSize > BACKUP_LIMITS.maxFileBytes) {
    return {
      ok: false,
      error: 'Backup file exceeds the 5 MB maximum upload limit. Existing records were not changed.',
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'The selected file is not valid JSON. Existing records were not changed.',
    };
  }

  const validated = portableBackupSchema.safeParse(parsedJson);
  if (!validated.success) {
    const firstIssue = validated.error.issues[0];
    const detail = firstIssue ? ` (${firstIssue.message})` : '';
    return {
      ok: false,
      error: `Backup file failed validation or uses an unsupported schema version${detail}. Existing records were not changed.`,
    };
  }

  const existingIds = new Set(existingEntries.map((e) => e.id));
  let duplicateCount = 0;
  let newCount = 0;
  for (const entry of validated.data.entries) {
    if (existingIds.has(entry.id)) {
      duplicateCount += 1;
    } else {
      newCount += 1;
    }
  }

  return {
    ok: true,
    envelope: validated.data,
    newCount,
    duplicateCount,
  };
}

export function deriveBackupReminderState(
  entryCount: number,
  meta: WorkspaceMeta | null,
): BackupReminderState {
  if (entryCount === 0) {
    return 'clean';
  }
  if (!meta || meta.lastBackupAt === null) {
    return 'unbacked-up';
  }
  if (meta.changesSinceBackup > 0) {
    return 'stale-backup';
  }
  return 'up-to-date';
}
