import {
  connectGoogleWorkspace,
  getWorkspaceAccessToken,
  setWorkspaceAccessToken,
} from '../firebase';
import type { TaskReminder } from '../types';

async function ensureToken(): Promise<string> {
  const existing = getWorkspaceAccessToken();
  if (existing) return existing;
  return connectGoogleWorkspace();
}

/**
 * Encodes UTF-8 string to base64url for Gmail RFC 2822 raw message payloads.
 */
function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Encodes a UTF-8 email subject header per RFC 2047 so Vietnamese characters display accurately.
 */
function encodeMimeHeader(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

/**
 * Creates a Google Calendar event from a CRM TaskReminder using the user's primary calendar.
 */
export async function createGoogleCalendarEventFromTask(task: TaskReminder): Promise<{
  id: string;
  htmlLink?: string;
}> {
  const token = await ensureToken();
  const startDate = new Date(task.dueAt);
  const validStart = Number.isNaN(startDate.getTime())
    ? new Date(Date.now() + 3600_000)
    : startDate;
  const endDate = new Date(validStart.getTime() + 30 * 60_000);

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
  const payload = {
    summary: `[KovaCRM] ${task.title}`,
    description: [
      task.customerName ? `Khách hàng: ${task.customerName}` : '',
      task.notes ? `Ghi chú: ${task.notes}` : '',
      task.tags.length > 0 ? `Tags: ${task.tags.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    start: { dateTime: validStart.toISOString(), timeZone },
    end: { dateTime: endDate.toISOString(), timeZone },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 10 },
        { method: 'popup', minutes: 0 },
      ],
    },
  };

  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  if (res.status === 401) {
    setWorkspaceAccessToken(null);
    throw new Error('Phiên Google Calendar đã hết hạn. Vui lòng kết nối lại Google.');
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || 'Không thể đồng bộ sự kiện lên Google Calendar.');
  }
  return { id: String(data.id || ''), htmlLink: data.htmlLink };
}

/**
 * Syncs multiple pending tasks to Google Calendar sequentially.
 */
export async function syncTasksToGoogleCalendar(
  tasks: TaskReminder[]
): Promise<{ syncedCount: number; lastLink?: string }> {
  let syncedCount = 0;
  let lastLink: string | undefined;
  for (const task of tasks) {
    const res = await createGoogleCalendarEventFromTask(task);
    syncedCount += 1;
    if (res.htmlLink) lastLink = res.htmlLink;
  }
  return { syncedCount, lastLink };
}

/**
 * Sends a plain-text UTF-8 email directly through the user's Gmail account.
 */
export async function sendGmailMessage(params: {
  to: string;
  subject: string;
  body: string;
}): Promise<{ id: string }> {
  const cleanTo = params.to.replace(/[\r\n]/g, '').trim();
  if (!cleanTo || !cleanTo.includes('@')) {
    throw new Error('Địa chỉ email người nhận không hợp lệ.');
  }

  const token = await ensureToken();
  const cleanSubject = params.subject.replace(/[\r\n]/g, ' ').trim();
  const mimeMessage = [
    `To: ${cleanTo}`,
    `Subject: ${encodeMimeHeader(cleanSubject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    params.body,
  ].join('\r\n');

  const raw = toBase64Url(mimeMessage);

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (res.status === 401) {
    setWorkspaceAccessToken(null);
    throw new Error('Phiên Gmail đã hết hạn. Vui lòng kết nối lại Google.');
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || 'Không thể gửi email qua Gmail.');
  }
  return { id: String(data.id || '') };
}
