import type { MemberSessionUser } from '../types';

// Session tokens are held strictly in JavaScript memory (never in localStorage/sessionStorage).
let memberToken: string | null = null;
let bridgeManagerToken: string | null = null;
let currentMemberUser: MemberSessionUser | null = null;

const workspaceRefreshListeners = new Set<() => void>();

export function getMemberToken(): string | null {
  return memberToken || bridgeManagerToken;
}

export function isMemberOnlyMode(): boolean {
  return Boolean(memberToken);
}

export function getActiveMemberUser(): MemberSessionUser | null {
  return currentMemberUser;
}

export function setMemberSession(token: string, member: MemberSessionUser): void {
  memberToken = token;
  bridgeManagerToken = null;
  currentMemberUser = member;
}

export function updateActiveMemberUser(partial: Partial<MemberSessionUser>): void {
  if (!currentMemberUser) return;
  currentMemberUser = { ...currentMemberUser, ...partial };
}

export function setBridgeManagerToken(token: string | null): void {
  bridgeManagerToken = token;
}

export async function bridgeFirebaseManagerToken(idToken: string): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/firebase-bridge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) {
      bridgeManagerToken = null;
      return false;
    }
    const data = (await res.json()) as { token?: string };
    if (data.token) {
      bridgeManagerToken = data.token;
      return true;
    }
    return false;
  } catch {
    bridgeManagerToken = null;
    return false;
  }
}

export async function clearMemberSession(): Promise<void> {
  const tokenToRevoke = memberToken || bridgeManagerToken;
  memberToken = null;
  bridgeManagerToken = null;
  currentMemberUser = null;
  if (tokenToRevoke) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenToRevoke}` },
      });
    } catch {
      // ignore network errors on logout
    }
  }
}

export async function memberAuthFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = getMemberToken();
  const headers = new Headers(init.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export function notifyWorkspaceCrmChanged(): void {
  workspaceRefreshListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeWorkspaceCrmRefresh(listener: () => void): () => void {
  workspaceRefreshListeners.add(listener);
  return () => {
    workspaceRefreshListeners.delete(listener);
  };
}
