import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccountDrawer } from './components/AccountDrawer';
import { AdminPanel } from './components/AdminPanel';
import { AuditExportModal, triggerFileDownload } from './components/AuditExportModal';
import { AuthModal } from './components/AuthModal';
import { BackupPanel } from './components/BackupPanel';
import { EntryForm } from './components/EntryForm';
import { EntryList } from './components/EntryList';
import { GuidanceDrawer } from './components/GuidanceDrawer';
import { Layout } from './components/Layout';
import { SummaryBar } from './components/SummaryBar';
import { computeActivitySummary } from './domain/summary';
import type { JobSearchEntry, JobSearchEntryInput, WorkspaceMeta } from './domain/types';
import { deriveBackupReminderState, serializeBackup } from './export/portableBackup';
import { authClient, type AuthSessionUser } from './storage/authClient';
import { CloudApiEntryStore } from './storage/cloudApiStore';
import { createEntryStore, type EntryStore } from './storage/entryStore';

interface AppProps {
  storeOverride?: EntryStore;
}

export function App({ storeOverride }: AppProps = {}) {
  const [store, setStore] = useState<EntryStore | null>(storeOverride ?? null);
  const [entries, setEntries] = useState<JobSearchEntry[]>([]);
  const [workspaceMeta, setWorkspaceMeta] = useState<WorkspaceMeta | null>(null);
  const [editingEntry, setEditingEntry] = useState<JobSearchEntry | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [accountDrawerOpen, setAccountDrawerOpen] = useState(false);
  const [adminViewOpen, setAdminViewOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [appError, setAppError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshFromStore = useCallback(async (activeStore: EntryStore) => {
    const [loadedEntries, meta] = await Promise.all([
      activeStore.listEntries(),
      activeStore.getWorkspaceMeta(),
    ]);
    setEntries(loadedEntries);
    setWorkspaceMeta(meta);
  }, []);

  const activateAuthenticatedUser = useCallback(
    async (user: AuthSessionUser) => {
      setAuthUser(user);
      if (user.roles.includes('claimant')) {
        const cloudStore = new CloudApiEntryStore(authClient);
        setStore(cloudStore);
        await refreshFromStore(cloudStore);
        setAdminViewOpen(false);
      } else {
        setEntries([]);
        setAdminViewOpen(true);
      }
    },
    [refreshFromStore],
  );

  const switchToLocalStore = useCallback(async () => {
    const localStore = storeOverride ?? (await createEntryStore());
    setStore(localStore);
    await refreshFromStore(localStore);
  }, [storeOverride, refreshFromStore]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (!storeOverride && authClient.isCloudModeEnabled()) {
          const restored = await authClient.refresh();
          if (!active) return;
          if (restored) {
            await activateAuthenticatedUser(restored);
            return;
          }
        }
        const activeStore = storeOverride ?? (await createEntryStore());
        if (!active) return;
        setStore(activeStore);
        await refreshFromStore(activeStore);
      } catch {
        if (active) {
          setAppError('Unable to initialize workspace storage.');
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [storeOverride, refreshFromStore, activateAuthenticatedUser]);

  const handleSaveEntry = async (
    input: JobSearchEntryInput,
    existing: JobSearchEntry | null,
  ) => {
    if (!store) return;
    const nowIso = new Date().toISOString();
    const record: JobSearchEntry = existing
      ? {
          ...existing,
          ...input,
          updatedAt: nowIso,
        }
      : {
          ...input,
          id: crypto.randomUUID(),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
    await store.saveEntry(record);
    await refreshFromStore(store);
    setEditingEntry(null);
  };

  const handleDeleteEntry = async (id: string) => {
    if (!store) return;
    await store.deleteEntry(id);
    if (editingEntry?.id === id) {
      setEditingEntry(null);
    }
    await refreshFromStore(store);
  };

  const handleDownloadBackup = async () => {
    if (!store) return;
    const { json, filename, exportedAt } = serializeBackup(entries);
    triggerFileDownload(new Blob([json], { type: 'application/json' }), filename);
    const updatedMeta = await store.markBackupCompleted(exportedAt);
    setWorkspaceMeta(updatedMeta);
  };

  const handleImportBackup = async (
    importedEntries: JobSearchEntry[],
    mode: 'merge' | 'replace',
  ) => {
    if (!store) {
      return { mode, addedCount: 0, skippedDuplicateCount: 0, totalCount: entries.length };
    }
    const result = await store.importEntries(importedEntries, mode);
    await refreshFromStore(store);
    return result;
  };

  const handleClearAll = async () => {
    if (!store) return;
    await store.clearAll();
    setEditingEntry(null);
    await refreshFromStore(store);
  };

  const handleMigrateLocalToCloud = async () => {
    const localStore = await createEntryStore();
    const localEntries = await localStore.listEntries();
    const cloudStore =
      store?.mode === 'cloud-api' ? store : new CloudApiEntryStore(authClient);
    const result = await cloudStore.importEntries(localEntries, 'merge');
    setStore(cloudStore);
    await refreshFromStore(cloudStore);
    return result;
  };

  const handleSwitchToLocal = async () => {
    authClient.setCloudModeEnabled(false);
    setAdminViewOpen(false);
    await switchToLocalStore();
  };

  const handleLogout = async () => {
    await authClient.logout();
    setAuthUser(null);
    setAdminViewOpen(false);
    await switchToLocalStore();
  };

  const handleLogoutAll = async () => {
    await authClient.logoutAll();
    setAuthUser(null);
    setAdminViewOpen(false);
    await switchToLocalStore();
  };

  const handleDeleteAccount = async () => {
    await authClient.deleteAccount();
    setAuthUser(null);
    setAdminViewOpen(false);
    await switchToLocalStore();
  };

  const backupReminder = deriveBackupReminderState(entries.length, workspaceMeta);
  const summary = useMemo(() => computeActivitySummary(entries), [entries]);
  const showAdminConsole = Boolean(
    authUser?.roles.includes('admin') && (adminViewOpen || !authUser.roles.includes('claimant')),
  );

  return (
    <Layout
      storageMode={store?.mode ?? 'indexeddb'}
      isOffline={isOffline}
      authUser={authUser}
      adminViewOpen={showAdminConsole}
      onOpenExport={() => setExportOpen(true)}
      onOpenBackup={() => setBackupOpen(true)}
      onOpenGuide={() => setGuideOpen(true)}
      onOpenAuth={() => setAuthModalOpen(true)}
      onOpenAccount={() => setAccountDrawerOpen(true)}
      onToggleAdmin={() => setAdminViewOpen((prev) => !prev)}
    >
      {appError && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {appError}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Loading your EI job search log...
        </div>
      ) : showAdminConsole && authUser ? (
        <AdminPanel auth={authClient} currentUserId={authUser.id} />
      ) : (
        <div className="space-y-6">
          <SummaryBar
            summary={summary}
            backupReminder={backupReminder}
            changesSinceBackup={workspaceMeta?.changesSinceBackup ?? 0}
            onDownloadBackup={handleDownloadBackup}
          />
          <EntryForm
            editingEntry={editingEntry}
            storageMode={store?.mode ?? 'indexeddb'}
            onSave={handleSaveEntry}
            onCancelEdit={() => setEditingEntry(null)}
          />
          <EntryList
            entries={entries}
            onEdit={(entry) => {
              setEditingEntry(entry);
              window.scrollTo?.({ top: 0, behavior: 'smooth' });
            }}
            onDelete={handleDeleteEntry}
          />
        </div>
      )}

      <AuditExportModal
        open={exportOpen}
        entries={entries}
        onClose={() => setExportOpen(false)}
      />
      <BackupPanel
        open={backupOpen}
        entries={entries}
        workspaceMeta={workspaceMeta}
        onDownloadBackup={handleDownloadBackup}
        onImportBackup={handleImportBackup}
        onClearAll={handleClearAll}
        onClose={() => setBackupOpen(false)}
      />
      <GuidanceDrawer open={guideOpen} onClose={() => setGuideOpen(false)} />
      <AuthModal
        open={authModalOpen}
        auth={authClient}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={activateAuthenticatedUser}
      />
      <AccountDrawer
        open={accountDrawerOpen}
        user={authUser}
        storageMode={store?.mode ?? 'indexeddb'}
        onClose={() => setAccountDrawerOpen(false)}
        onMigrateLocalToCloud={handleMigrateLocalToCloud}
        onSwitchToLocal={handleSwitchToLocal}
        onLogout={handleLogout}
        onLogoutAll={handleLogoutAll}
        onDeleteAccount={handleDeleteAccount}
      />
    </Layout>
  );
}
