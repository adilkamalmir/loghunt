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
import { StagedEmailDraftsPanel } from './components/StagedEmailDraftsPanel';
import { SummaryBar } from './components/SummaryBar';
import { WelcomePage } from './components/WelcomePage';
import { computeActivitySummary } from './domain/summary';
import type { JobSearchEntry, JobSearchEntryInput, StagedEmailDraft, WorkspaceMeta } from './domain/types';
import { deriveBackupReminderState, serializeBackup } from './export/portableBackup';
import { authClient, type AuthSessionUser } from './storage/authClient';
import { CloudApiEntryStore } from './storage/cloudApiStore';
import { EmailForwardingClient } from './storage/emailForwardingClient';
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
  const [authModalOpen, setAuthModalOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return (
      params.has('verifyEmailToken') ||
      params.has('oobCode') ||
      params.has('resetToken') ||
      params.get('mode') === 'verifyEmail' ||
      params.get('googleAuth') === 'error'
    );
  });
  const [accountDrawerOpen, setAccountDrawerOpen] = useState(false);
  const [adminViewOpen, setAdminViewOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [stagedDrafts, setStagedDrafts] = useState<StagedEmailDraft[]>([]);
  const [forwardingClient] = useState(() => new EmailForwardingClient(authClient));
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
      setAuthModalOpen(false);
      if (typeof window !== 'undefined' && window.location.search) {
        window.history.replaceState(null, '', window.location.pathname);
      }
      if (user.roles.includes('claimant')) {
        const cloudStore = new CloudApiEntryStore(authClient);
        setStore(cloudStore);
        await refreshFromStore(cloudStore);
        try {
          const drafts = await forwardingClient.listStagedDrafts();
          setStagedDrafts(drafts);
        } catch {
          setStagedDrafts([]);
        }
        setAdminViewOpen(false);
      } else {
        setEntries([]);
        setStagedDrafts([]);
        setAdminViewOpen(true);
      }
    },
    [forwardingClient, refreshFromStore],
  );

  const resetToWelcomeGate = useCallback(() => {
    setAuthUser(null);
    setAdminViewOpen(false);
    setStore(storeOverride ?? null);
    setEntries([]);
    setWorkspaceMeta(null);
    setEditingEntry(null);
  }, [storeOverride]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (storeOverride) {
          setStore(storeOverride);
          await refreshFromStore(storeOverride);
          return;
        }
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const googleAuth = params.get('googleAuth');
          const googleCode = params.get('code');
          if (googleAuth === 'success' && googleCode) {
            try {
              const user = await authClient.exchangeGoogleCode(googleCode);
              if (!active) return;
              await activateAuthenticatedUser(user);
              return;
            } catch {
              if (!active) return;
              window.history.replaceState(null, '', `${window.location.pathname}?googleAuth=error&reason=oauth_failed`);
              setAuthModalOpen(true);
              setStore(null);
              setAuthUser(null);
              return;
            }
          }
          if (googleAuth === 'error') {
            if (active) {
              setAuthModalOpen(true);
              setStore(null);
              setAuthUser(null);
            }
            return;
          }
        }
        if (authClient.isCloudModeEnabled()) {
          const restored = await authClient.refresh();
          if (!active) return;
          if (restored) {
            await activateAuthenticatedUser(restored);
            return;
          }
        }
        if (active) {
          setStore(null);
          setAuthUser(null);
        }
      } catch {
        if (active) {
          setAppError('Unable to initialize workspace session.');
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

  const handleLogout = async () => {
    await authClient.logout();
    resetToWelcomeGate();
  };

  const handleLogoutAll = async () => {
    await authClient.logoutAll();
    resetToWelcomeGate();
  };

  const handleDeleteAccount = async () => {
    await authClient.deleteAccount();
    resetToWelcomeGate();
  };

  const backupReminder = deriveBackupReminderState(entries.length, workspaceMeta);
  const summary = useMemo(() => computeActivitySummary(entries), [entries]);
  const isAuthenticated = Boolean(authUser || storeOverride);
  const showAdminConsole = Boolean(
    authUser?.roles.includes('admin') && (adminViewOpen || !authUser.roles.includes('claimant')),
  );

  return (
    <Layout
      storageMode={store?.mode ?? 'cloud-api'}
      isOffline={isOffline}
      authUser={authUser}
      isAuthenticated={isAuthenticated}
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
          Checking session...
        </div>
      ) : !isAuthenticated ? (
        <WelcomePage
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenGuide={() => setGuideOpen(true)}
        />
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
          {authUser?.roles.includes('claimant') && (
            <StagedEmailDraftsPanel
              drafts={stagedDrafts}
              client={forwardingClient}
              onDraftResolved={async () => {
                if (store) await refreshFromStore(store);
                const drafts = await forwardingClient.listStagedDrafts();
                setStagedDrafts(drafts);
              }}
            />
          )}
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
        onClose={() => setAccountDrawerOpen(false)}
        onMigrateLocalToCloud={handleMigrateLocalToCloud}
        onChangePassword={(input) => authClient.changePassword(input)}
        onLogout={handleLogout}
        onLogoutAll={handleLogoutAll}
        onDeleteAccount={handleDeleteAccount}
      />
    </Layout>
  );
}
