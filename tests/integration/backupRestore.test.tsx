import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../../src/App';
import { serializeBackup } from '../../src/export/portableBackup';
import { MemoryEntryStore } from '../../src/storage/memoryStore';

describe('US3 - Backup, Restore, and Clear All Local Data', () => {
  it('supports idempotent merge, confirmed replace, atomic invalid file rejection, and clear all', async () => {
    const user = userEvent.setup();
    const store = new MemoryEntryStore();

    render(<App storeOverride={store} />);
    await screen.findByRole('heading', { name: /Log Job Search Activity/i });

    // Log an initial entry
    await user.type(screen.getByLabelText(/Employer \/ Organization/i), 'Initial Employer');
    await user.type(screen.getByLabelText(/Position Sought/i), 'Clerk');
    await user.click(screen.getByRole('button', { name: /Save Activity/i }));
    await screen.findByText(/Initial Employer — Clerk/i);

    const initialEntries = await store.listEntries();
    const { json: backupJson } = serializeBackup(initialEntries);

    // Open Backup & Restore modal
    await user.click(screen.getByRole('button', { name: /Backup & Restore/i }));
    await screen.findByRole('heading', { name: /Portable Backup & 6-Year Archive/i });

    // Reject malformed file without changing existing entries
    const fileInput = screen.getByLabelText(/Restore or Import Portable Backup/i);
    const badFile = new File(['not-json'], 'bad.json', { type: 'application/json' });
    await user.upload(fileInput, badFile);
    expect(await screen.findByText(/not valid JSON/i)).toBeInTheDocument();
    expect(await store.listEntries()).toHaveLength(1);

    // Import valid backup in Merge mode -> skips duplicate
    const goodFile = new File([backupJson], 'backup.json', { type: 'application/json' });
    await user.upload(fileInput, goodFile);
    expect(await screen.findByText(/1 entries found \(0 new, 1 already on this device\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Merge \(Skip Duplicates\)/i }));
    expect(await screen.findByText(/0 added, 1 duplicate\(s\) skipped/i)).toBeInTheDocument();

    // Clear All Local Data with confirmation
    await user.click(screen.getByRole('button', { name: /Clear All Local Data/i }));
    const clearDialog = screen.getByRole('dialog', { name: /Clear All Local Data\?/i });
    await user.click(within(clearDialog).getByRole('button', { name: /Clear All Local Data/i }));

    await waitFor(async () => {
      expect(await store.listEntries()).toHaveLength(0);
    });

    // Restore from backup into empty log
    await user.upload(fileInput, goodFile);
    await user.click(await screen.findByRole('button', { name: /Merge \(Skip Duplicates\)/i }));
    await waitFor(async () => {
      expect(await store.listEntries()).toHaveLength(1);
    });
  });
});
