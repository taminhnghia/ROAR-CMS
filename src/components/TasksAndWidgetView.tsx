import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  ExternalLink,
  Plus,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { getT } from '../i18n';
import type { Language, TaskCategory, TaskPriority, TaskReminder } from '../types';
import { createTask, deleteTask, toggleTaskCompleted } from '../services/crmService';
import { speakReminder } from '../utils/voiceAndPush';
import {
  connectGoogleWorkspace,
  getWorkspaceAccessToken,
  subscribeWorkspaceToken,
} from '../firebase';
import {
  createGoogleCalendarEventFromTask,
  syncTasksToGoogleCalendar,
} from '../utils/workspaceClient';
import { ConfirmActionModal } from './ConfirmActionModal';
import { MeetingToTasksPanel } from './MeetingToTasksPanel';
import { ResourceDispatchPanel } from './ResourceDispatchPanel';

const CATEGORIES: TaskCategory[] = ['followup', 'meeting', 'call', 'upsell', 'order'];
const PRIORITIES: TaskPriority[] = ['high', 'medium', 'low'];

interface TasksViewProps {
  uid: string;
  lang: Language;
  tasks: TaskReminder[];
}

export const TasksView: React.FC<TasksViewProps> = ({ uid, lang, tasks }) => {
  const t = getT(lang);
  const [viewMode, setViewMode] = useState<'reminders' | 'dispatch'>('reminders');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TaskCategory>('all');
  const [showAdd, setShowAdd] = useState(false);

  // Google Calendar sync state
  const [workspaceConnected, setWorkspaceConnected] = useState<boolean>(() =>
    Boolean(getWorkspaceAccessToken())
  );
  const [calPendingTasks, setCalPendingTasks] = useState<TaskReminder[] | null>(null);
  const [calBusy, setCalBusy] = useState(false);
  const [calMsg, setCalMsg] = useState('');
  const [calLink, setCalLink] = useState('');
  const [calErr, setCalErr] = useState('');

  useEffect(() => {
    return subscribeWorkspaceToken((tok) => setWorkspaceConnected(Boolean(tok)));
  }, []);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TaskCategory>('followup');
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [dueAt, setDueAt] = useState(() => new Date(Date.now() + 3600_000).toISOString().slice(0, 16));
  const [customerName, setCustomerName] = useState('');
  const [tags, setTags] = useState('zalo, follow-up');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    return tasks.filter((item) =>
      categoryFilter === 'all' ? true : item.category === categoryFilter
    );
  }, [tasks, categoryFilter]);

  const pendingTasks = useMemo(
    () => tasks.filter((item) => !item.completed).slice(0, 10),
    [tasks]
  );

  const handleConnectGoogle = async () => {
    setCalErr('');
    try {
      await connectGoogleWorkspace();
      setCalMsg(
        lang === 'vi'
          ? 'Đã kết nối Google Calendar & Gmail thành công.'
          : 'Connected to Google Calendar & Gmail.'
      );
    } catch (err) {
      setCalErr(err instanceof Error ? err.message : 'Google connection failed');
    }
  };

  const handleConfirmCalendarSync = async () => {
    if (!calPendingTasks || calPendingTasks.length === 0) return;
    setCalBusy(true);
    setCalErr('');
    setCalMsg('');
    setCalLink('');
    try {
      if (calPendingTasks.length === 1) {
        const res = await createGoogleCalendarEventFromTask(calPendingTasks[0]);
        setCalMsg(
          lang === 'vi'
            ? `Đã tạo sự kiện "${calPendingTasks[0].title}" trên Google Calendar.`
            : `Created "${calPendingTasks[0].title}" on Google Calendar.`
        );
        if (res.htmlLink) setCalLink(res.htmlLink);
      } else {
        const res = await syncTasksToGoogleCalendar(calPendingTasks);
        setCalMsg(
          lang === 'vi'
            ? `Đã đồng bộ ${res.syncedCount} lịch hẹn lên Google Calendar thành công.`
            : `Synced ${res.syncedCount} reminders to Google Calendar.`
        );
        if (res.lastLink) setCalLink(res.lastLink);
      }
      setCalPendingTasks(null);
    } catch (err) {
      setCalErr(err instanceof Error ? err.message : 'Calendar sync failed');
      setCalPendingTasks(null);
    } finally {
      setCalBusy(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createTask(uid, {
      title,
      category,
      priority,
      dueAt,
      customerName,
      tags: tags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      voiceEnabled,
      notes,
    });
    setTitle('');
    setCustomerName('');
    setNotes('');
    setShowAdd(false);
  };

  const handleReadUpcoming = () => {
    const pending = tasks.filter((item) => !item.completed).slice(0, 4);
    if (pending.length === 0) {
      speakReminder(
        lang === 'vi'
          ? 'Bạn đã hoàn thành tất cả lịch nhắc hôm nay.'
          : 'You have completed all reminders for today.',
        lang
      );
      return;
    }
    const summary = pending
      .map((item, i) =>
        lang === 'vi'
          ? `Việc số ${i + 1}: ${item.title}${item.customerName ? `, khách hàng ${item.customerName}` : ''}.`
          : `Task ${i + 1}: ${item.title}${item.customerName ? `, for ${item.customerName}` : ''}.`
      )
      .join(' ');
    speakReminder(summary, lang);
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.tasks.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            {t.tasks.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!workspaceConnected && (
            <button
              onClick={handleConnectGoogle}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{lang === 'vi' ? 'Kết nối Google Calendar' : 'Connect Google Calendar'}</span>
            </button>
          )}
          <button
            disabled={pendingTasks.length === 0}
            onClick={() => setCalPendingTasks(pendingTasks)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'vi'
                ? `Đồng bộ Google Calendar (${pendingTasks.length})`
                : `Sync Google Calendar (${pendingTasks.length})`}
            </span>
          </button>
          <button
            onClick={handleReadUpcoming}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Volume2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>{t.tasks.readDueTasks}</span>
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.tasks.addTask}</span>
          </button>
        </div>
      </div>

      {calMsg && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{calMsg}</span>
          {calLink && (
            <a
              href={calLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 underline shrink-0"
            >
              <span>{lang === 'vi' ? 'Mở Google Calendar' : 'Open Calendar'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}
      {calErr && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
          {calErr}
        </div>
      )}

      {/* Sub-mode switcher: Voice Reminders vs Technician Dispatch Calendar */}
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setViewMode('reminders')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            viewMode === 'reminders'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <CalendarClock className="w-3.5 h-3.5" />
          <span>Lịch nhắc & Giọng nói ({tasks.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode('dispatch')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            viewMode === 'dispatch'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>Lịch điều phối Nhân sự</span>
        </button>
      </div>

      {viewMode === 'dispatch' ? (
        <ResourceDispatchPanel />
      ) : (
        <>
          {/* AI Meeting Transcript to Actionable Tasks */}
          <MeetingToTasksPanel uid={uid} lang={lang} />

          {/* Category Filter Tabs */}
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
        <button
          onClick={() => setCategoryFilter('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            categoryFilter === 'all'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {t.common.all} ({tasks.length})
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoryFilter(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              categoryFilter === cat
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.tasks.categories[cat]}
          </button>
        ))}
      </div>

      {/* Task List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800/80">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {t.common.noData}
          </div>
        ) : (
          filtered.map((task) => (
            <div
              key={task.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-start gap-3">
                <button
                  onClick={() => toggleTaskCompleted(task.id, !task.completed)}
                  className="mt-0.5 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 cursor-pointer"
                  aria-label="Toggle completed"
                >
                  {task.completed ? (
                    <CheckSquare className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Square className="w-5 h-5" />
                  )}
                </button>
                <div>
                  <div
                    className={`text-sm font-medium ${
                      task.completed
                        ? 'line-through text-slate-400 dark:text-slate-500'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {task.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span>{t.tasks.categories[task.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        task.priority === 'high'
                          ? 'text-red-600 dark:text-red-400 font-medium'
                          : task.priority === 'medium'
                            ? 'text-amber-700 dark:text-amber-400 font-medium'
                            : ''
                      }
                    >
                      {t.tasks.priorities[task.priority]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{task.dueAt.replace('T', ' ')}</span>
                    {task.customerName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{task.customerName}</span>
                      </>
                    )}
                    {task.tags.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{task.tags.join(' / ')}</span>
                      </>
                    )}
                  </div>
                  {task.notes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{task.notes}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                <button
                  onClick={() => setCalPendingTasks([task])}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  title={lang === 'vi' ? 'Đồng bộ lên Google Calendar' : 'Sync to Google Calendar'}
                >
                  <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span className="hidden sm:inline">Calendar</span>
                </button>
                <button
                  onClick={() =>
                    speakReminder(
                      `${task.title}. ${task.customerName ? task.customerName + '. ' : ''}${task.notes}`,
                      lang
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{t.common.speak}</span>
                </button>
                <button
                  onClick={() => deleteTask(task.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  aria-label={t.common.delete}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
        </>
      )}

      {/* Add Task Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleAdd}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {t.tasks.addTask}
              </h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={lang === 'vi' ? 'Tiêu đề công việc / cuộc họp' : 'Task or meeting title'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TaskCategory)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t.tasks.categories[c]}
                    </option>
                  ))}
                </select>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {t.tasks.priorities[p]}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="datetime-local"
                required
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={lang === 'vi' ? 'Tên khách hàng liên quan' : 'Related customer'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="Tags: zalo, upsell"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={lang === 'vi' ? 'Ghi chú nhắc nhở...' : 'Reminder notes...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={voiceEnabled}
                  onChange={(e) => setVoiceEnabled(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>{t.tasks.voiceToggle}</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Modal before writing to Google Calendar */}
      <ConfirmActionModal
        open={Boolean(calPendingTasks && calPendingTasks.length > 0)}
        lang={lang}
        title={
          lang === 'vi'
            ? 'Xác nhận đồng bộ lên Google Calendar'
            : 'Confirm Google Calendar Sync'
        }
        description={
          lang === 'vi'
            ? `KovaCRM sẽ tạo ${calPendingTasks?.length || 0} sự kiện nhắc lịch trên Google Calendar chính của bạn (kèm thông báo trước 10 phút).`
            : `KovaCRM will create ${calPendingTasks?.length || 0} calendar event(s) on your primary Google Calendar with a 10-minute reminder.`
        }
        details={(calPendingTasks || []).map(
          (item) => `${item.dueAt.replace('T', ' ')} — ${item.title}`
        )}
        confirmLabel={lang === 'vi' ? 'Xác nhận tạo sự kiện' : 'Create Calendar Event(s)'}
        busy={calBusy}
        onConfirm={handleConfirmCalendarSync}
        onCancel={() => setCalPendingTasks(null)}
      />
    </div>
  );
};

// Home-Screen Quick Tasks Widget (toggleable dock on desktop/mobile)
export const QuickTaskWidget: React.FC<{
  uid: string;
  lang: Language;
  tasks: TaskReminder[];
  open: boolean;
  onClose: () => void;
}> = ({ uid, lang, tasks, open, onClose }) => {
  const t = getT(lang);
  const [quickTitle, setQuickTitle] = useState('');

  if (!open) return null;

  const pending = tasks.filter((item) => !item.completed).slice(0, 6);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await createTask(uid, {
      title: quickTitle,
      category: 'followup',
      tags: ['quick-widget'],
      priority: 'medium',
      dueAt: new Date(Date.now() + 3600_000).toISOString().slice(0, 16),
      voiceEnabled: true,
      customerName: '',
      notes: '',
    });
    setQuickTitle('');
  };

  return (
    <aside className="fixed bottom-[calc(7.5rem+env(safe-area-inset-bottom,0px))] lg:bottom-20 right-3.5 lg:right-6 z-40 w-80 max-w-[calc(100vw-1.75rem)] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
          <CalendarClock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>
            {t.common.quickTasks} ({pending.length})
          </span>
        </div>
        <button
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
          aria-label={t.common.close}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
        {pending.length === 0 ? (
          <div className="p-4 text-xs text-slate-500 dark:text-slate-400 text-center">
            {lang === 'vi' ? 'Không còn việc tồn đọng.' : 'All quick tasks completed.'}
          </div>
        ) : (
          pending.map((task) => (
            <div key={task.id} className="px-4 py-2.5 flex items-start justify-between gap-2">
              <button
                onClick={() => toggleTaskCompleted(task.id, true)}
                className="flex items-start gap-2 text-left text-xs text-slate-800 dark:text-slate-200 hover:text-blue-600 cursor-pointer"
              >
                <Square className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" />
                <span>{task.title}</span>
              </button>
              <button
                onClick={() => speakReminder(task.title, lang)}
                className="p-1 text-slate-400 hover:text-blue-600 shrink-0 cursor-pointer"
                title={t.common.speak}
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={handleQuickAdd}
        className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
      >
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder={lang === 'vi' ? 'Thêm việc nhanh...' : 'Quick add task...'}
          className="flex-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
        />
        <button
          type="submit"
          className="rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
        >
          +
        </button>
      </form>
    </aside>
  );
};
