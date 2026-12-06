import { useCallback, useEffect, useState } from 'react';

export type OfflineActionKind = 'pos_checkout' | 'field_visit';

export interface OfflineQueuedAction {
  id: string;
  kind: OfflineActionKind;
  endpoint: string;
  payload: Record<string, unknown>;
  label: string;
  createdAt: string;
}

const STORAGE_KEY = 'kovacrm_offline_sync_queue_v1';
const QUEUE_EVENT = 'kovacrm_offline_queue_changed';

export function getOfflineQueue(): OfflineQueuedAction[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(items: OfflineQueuedAction[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(QUEUE_EVENT, { detail: items.length }));
}

export function enqueueOfflineAction(input: {
  kind: OfflineActionKind;
  endpoint: string;
  payload: Record<string, unknown>;
  label: string;
}): OfflineQueuedAction {
  const entry: OfflineQueuedAction = {
    id: `off_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: input.kind,
    endpoint: input.endpoint,
    payload: input.payload,
    label: input.label,
    createdAt: new Date().toISOString(),
  };
  const current = getOfflineQueue();
  saveOfflineQueue([...current, entry]);
  return entry;
}

export const OFFLINE_SYNCED_EVENT = 'kovacrm_offline_synced';

export function removeOfflineAction(id: string): OfflineQueuedAction[] {
  const next = getOfflineQueue().filter((item) => item.id !== id);
  saveOfflineQueue(next);
  return next;
}

export async function flushOfflineQueue(): Promise<{ synced: number; failed: number }> {
  const queue = getOfflineQueue();
  if (queue.length === 0) return { synced: 0, failed: 0 };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, failed: queue.length };
  }

  const remaining: OfflineQueuedAction[] = [];
  let synced = 0;

  for (const item of queue) {
    try {
      const res = await fetch(item.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item.payload),
      });
      if (res.ok) {
        synced += 1;
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  saveOfflineQueue(remaining);
  if (synced > 0 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_SYNCED_EVENT, { detail: { synced, failed: remaining.length } }));
  }
  return { synced, failed: remaining.length };
}

export function useOfflineSyncQueue() {
  const [queue, setQueue] = useState<OfflineQueuedAction[]>(() => getOfflineQueue());
  const [syncing, setSyncing] = useState(false);
  const [lastSyncMsg, setLastSyncMsg] = useState<string>('');

  const refresh = useCallback(() => {
    setQueue(getOfflineQueue());
  }, []);

  const removeItem = useCallback(
    (id: string) => {
      removeOfflineAction(id);
      refresh();
    },
    [refresh]
  );

  const syncNow = useCallback(async () => {
    if (getOfflineQueue().length === 0) return;
    setSyncing(true);
    try {
      const { synced, failed } = await flushOfflineQueue();
      refresh();
      if (synced > 0) {
        setLastSyncMsg(
          failed > 0
            ? `Đã đồng bộ ${synced} mục (còn ${failed} mục chờ mạng)`
            : `Đã đồng bộ thành công ${synced} giao dịch ngoại tuyến!`
        );
        window.setTimeout(() => setLastSyncMsg(''), 4500);
      }
    } finally {
      setSyncing(false);
    }
  }, [refresh]);

  useEffect(() => {
    const onQueueChange = () => refresh();
    const onOnline = () => {
      void syncNow();
    };
    window.addEventListener(QUEUE_EVENT, onQueueChange);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener(QUEUE_EVENT, onQueueChange);
      window.removeEventListener('online', onOnline);
    };
  }, [refresh, syncNow]);

  return {
    queue,
    pendingCount: queue.length,
    syncing,
    lastSyncMsg,
    syncNow,
    removeItem,
  };
}
