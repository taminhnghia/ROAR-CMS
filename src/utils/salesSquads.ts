import type { SalesSquadRecord } from '../types';
import { saveSalesTeam } from './automationEngine';

const ACTIVE_SQUAD_KEY = 'kovacrm_active_squad_scope';
const CACHED_SQUADS_KEY = 'kovacrm_sales_squads_cache';
export const SQUAD_CHANGE_EVENT = 'kovacrm:squad-scope-changed';

export function getActiveSquadScope(): string {
  try {
    return localStorage.getItem(ACTIVE_SQUAD_KEY) || 'all';
  } catch {
    return 'all';
  }
}

export function setActiveSquadScope(squadId: string) {
  try {
    localStorage.setItem(ACTIVE_SQUAD_KEY, squadId || 'all');
    window.dispatchEvent(new CustomEvent(SQUAD_CHANGE_EVENT, { detail: { squadId: squadId || 'all' } }));
  } catch {
    // ignore
  }
}

export function getCachedSalesSquads(): SalesSquadRecord[] {
  try {
    const raw = localStorage.getItem(CACHED_SQUADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function syncSquadsToLocal(squads: SalesSquadRecord[]) {
  try {
    localStorage.setItem(CACHED_SQUADS_KEY, JSON.stringify(squads));
    const activeNames = Array.from(
      new Set(
        squads
          .flatMap((sq) => sq.members.filter((m) => m.active).map((m) => m.name.trim()))
          .filter(Boolean)
      )
    );
    if (activeNames.length > 0) {
      saveSalesTeam(activeNames);
    }
    window.dispatchEvent(new CustomEvent(SQUAD_CHANGE_EVENT, { detail: { squads } }));
  } catch {
    // ignore
  }
}

export async function fetchSalesSquads(): Promise<SalesSquadRecord[]> {
  try {
    const res = await fetch('/api/sales-squads');
    if (!res.ok) return getCachedSalesSquads();
    const data = await res.json();
    const items = Array.isArray(data.items) ? (data.items as SalesSquadRecord[]) : [];
    syncSquadsToLocal(items);
    return items;
  } catch {
    return getCachedSalesSquads();
  }
}

export function getSquadMemberNames(squad: SalesSquadRecord | undefined): string[] {
  if (!squad) return [];
  const names = squad.members.filter((m) => m.active).map((m) => m.name.trim().toLowerCase());
  if (squad.supervisorName.trim()) names.push(squad.supervisorName.trim().toLowerCase());
  return Array.from(new Set(names));
}

export function findSquadForRep(
  squads: SalesSquadRecord[],
  repName?: string
): SalesSquadRecord | undefined {
  const needle = (repName || '').trim().toLowerCase();
  if (!needle) return undefined;
  return squads.find(
    (sq) =>
      sq.supervisorName.trim().toLowerCase() === needle ||
      sq.members.some((m) => m.name.trim().toLowerCase() === needle)
  );
}

export function matchesSquadScope(
  assignedTo: string | undefined,
  activeSquadId: string,
  squads: SalesSquadRecord[]
): boolean {
  if (!activeSquadId || activeSquadId === 'all') return true;
  if (activeSquadId === 'unassigned') {
    return !(assignedTo || '').trim();
  }
  const squad = squads.find((s) => s.id === activeSquadId);
  if (!squad) return true;
  const rep = (assignedTo || '').trim().toLowerCase();
  if (!rep) return false;
  return getSquadMemberNames(squad).includes(rep);
}
