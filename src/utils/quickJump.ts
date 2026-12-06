export interface QuickJumpTarget {
  tab: string;
  subTab?: string;
  orderGroup?: 'commerce' | 'logistics' | 'finance' | 'aftersales';
}

export const QUICK_JUMP_EVENT = 'kova:quick-jump-subtab';

let pendingJump: QuickJumpTarget | null = null;

export function emitSubTabJump(target: QuickJumpTarget): void {
  pendingJump = target;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<QuickJumpTarget>(QUICK_JUMP_EVENT, { detail: target }));
  }
}

export function consumePendingSubTab(tab: string): QuickJumpTarget | null {
  if (pendingJump && pendingJump.tab === tab) {
    const matched = pendingJump;
    pendingJump = null;
    return matched;
  }
  return null;
}
