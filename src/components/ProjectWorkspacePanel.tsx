import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  CheckSquare,
  FolderKanban,
  GanttChart,
  List,
  Plus,
  Square,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  Language,
  Lead,
  Order,
  ProjectRecord,
  ProjectTaskItem,
  ProjectTaskStatus,
  TaskPriority,
  UserRole,
} from '../types';

interface ProjectWorkspacePanelProps {
  lang: Language;
  actorName: string;
  effectiveRole: UserRole;
  leads: Lead[];
  orders: Order[];
}

type ViewMode = 'kanban' | 'list' | 'gantt';

const COLUMNS: Array<{ id: ProjectTaskStatus; vi: string; en: string }> = [
  { id: 'todo', vi: 'Cần làm', en: 'To Do' },
  { id: 'in_progress', vi: 'Đang thực hiện', en: 'In Progress' },
  { id: 'review', vi: 'Chờ nghiệm thu', en: 'In Review' },
  { id: 'done', vi: 'Hoàn thành', en: 'Done' },
];

function diffDays(a: string, b: string): number {
  const t1 = new Date(a).getTime();
  const t2 = new Date(b).getTime();
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 0;
  return Math.round((t2 - t1) / 86400_000);
}

export const ProjectWorkspacePanel: React.FC<ProjectWorkspacePanelProps> = ({
  lang,
  actorName,
  effectiveRole,
  leads,
  orders,
}) => {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string>('');
  const [viewMode, setViewMode] = useState<ViewMode>('kanban');
  const [showNewProject, setShowNewProject] = useState(false);
  const [showNewTask, setShowNewTask] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // New project form
  const [pName, setPName] = useState('');
  const [pCustomer, setPCustomer] = useState('');
  const [pOrderCode, setPOrderCode] = useState('');
  const [pBudget, setPBudget] = useState('25000000');
  const [pStart, setPStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [pEnd, setPEnd] = useState(() => new Date(Date.now() + 21 * 86400_000).toISOString().slice(0, 10));
  const [pDesc, setPDesc] = useState('');

  // New task form
  const [tTitle, setTTitle] = useState('');
  const [tAssignee, setTAssignee] = useState(actorName);
  const [tPriority, setTPriority] = useState<TaskPriority>('medium');
  const [tStart, setTStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [tDue, setTDue] = useState(() => new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10));
  const [tSubtasksText, setTSubtasksText] = useState('');
  const [tNotes, setTNotes] = useState('');

  const loadProjects = async () => {
    try {
      const res = await fetch('/api/projects');
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.items) ? (data.items as ProjectRecord[]) : [];
      setProjects(list);
      setSelectedId((prev) => (prev && list.some((p) => p.id === prev) ? prev : list[0]?.id || ''));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedId) || projects[0] || null,
    [projects, selectedId]
  );

  const todayStr = new Date().toISOString().slice(0, 10);

  const projectStats = useMemo(() => {
    if (!activeProject) return { total: 0, done: 0, overdue: 0, pct: 0 };
    const total = activeProject.tasks.length;
    const done = activeProject.tasks.filter((t) => t.status === 'done').length;
    const overdue = activeProject.tasks.filter(
      (t) => t.status !== 'done' && t.dueDate < todayStr
    ).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, overdue, pct };
  }, [activeProject, todayStr]);

  const ganttBounds = useMemo(() => {
    if (!activeProject) {
      return { minDate: todayStr, totalDays: 14 };
    }
    const dates = [
      activeProject.startDate,
      activeProject.endDate,
      ...activeProject.tasks.flatMap((t) => [t.startDate, t.dueDate]),
    ].filter(Boolean);
    const minMs = Math.min(...dates.map((d) => new Date(d).getTime()));
    const maxMs = Math.max(...dates.map((d) => new Date(d).getTime()));
    const minDate = new Date(minMs).toISOString().slice(0, 10);
    const totalDays = Math.max(7, Math.round((maxMs - minMs) / 86400_000) + 1);
    return { minDate, totalDays };
  }, [activeProject, todayStr]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: pName.trim(),
          customerName: pCustomer.trim() || 'Nội bộ',
          orderCode: pOrderCode.trim() || undefined,
          manager: actorName,
          startDate: pStart,
          endDate: pEnd,
          budgetVnd: Number(pBudget) || 0,
          description: pDesc.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      setProjects(data.items || []);
      if (data.item?.id) setSelectedId(data.item.id);
      setPName('');
      setPCustomer('');
      setPOrderCode('');
      setPDesc('');
      setShowNewProject(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo dự án');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !tTitle.trim()) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const subtasks = tSubtasksText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/projects/${activeProject.id}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: tTitle.trim(),
          assignee: tAssignee.trim() || actorName,
          priority: tPriority,
          startDate: tStart,
          dueDate: tDue,
          subtasks,
          notes: tNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      setProjects(data.items || []);
      setTTitle('');
      setTSubtasksText('');
      setTNotes('');
      setShowNewTask(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi thêm đầu việc');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateTask = async (
    task: ProjectTaskItem,
    patch: Partial<{ status: ProjectTaskStatus; subtasks: ProjectTaskItem['subtasks'] }>
  ) => {
    if (!activeProject) return;
    const res = await fetch(`/api/projects/${activeProject.id}/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setProjects(data.items || []);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!activeProject) return;
    const res = await fetch(`/api/projects/${activeProject.id}/tasks/${taskId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      setProjects(data.items || []);
    }
  };

  const handleDeleteProject = async (id: string) => {
    const res = await fetch(`/api/projects/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      const next = (data.items || []) as ProjectRecord[];
      setProjects(next);
      setSelectedId(next[0]?.id || '');
    }
  };

  const priorityLabel = (p: TaskPriority) => {
    if (p === 'high') return lang === 'vi' ? 'Ưu tiên cao' : 'High';
    if (p === 'medium') return lang === 'vi' ? 'Trung bình' : 'Medium';
    return lang === 'vi' ? 'Thấp' : 'Low';
  };

  const priorityColor = (p: TaskPriority) => {
    if (p === 'high') return 'text-rose-600 dark:text-rose-400';
    if (p === 'medium') return 'text-amber-600 dark:text-amber-400';
    return 'text-slate-500 dark:text-slate-400';
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
        {lang === 'vi' ? 'Đang tải không gian dự án...' : 'Loading projects...'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Project Selector & Top Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Quản lý Dự án & Bảng Tiến độ (Kanban / Danh sách / Gantt)'
                : 'Project Workspace (Kanban / List / Gantt)'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Gắn dự án trực tiếp với Khách hàng & Đơn hàng, quản lý công việc con (subtasks) và theo dõi tiến độ trên biểu đồ Gantt.'
                : 'Link client delivery projects to CRM orders, manage subtasks, and monitor schedules on a live Gantt chart.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              {(
                [
                  { id: 'kanban', label: 'Kanban', icon: FolderKanban },
                  { id: 'list', label: lang === 'vi' ? 'Danh sách' : 'List', icon: List },
                  { id: 'gantt', label: 'Gantt', icon: GanttChart },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setViewMode(m.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      viewMode === m.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowNewProject((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'Tạo dự án mới' : 'New Project'}</span>
            </button>
          </div>
        </div>

        {/* Project Tabs Strip */}
        {projects.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            {projects.map((p) => {
              const active = p.id === activeProject?.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="font-mono-num mr-1.5">{p.code}</span>
                  <span>{p.name.slice(0, 38)}{p.name.length > 38 ? '…' : ''}</span>
                </button>
              );
            })}
          </div>
        )}

        {errorMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>}

        {/* Create Project Inline Form */}
        {showNewProject && (
          <form
            onSubmit={handleCreateProject}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Tên dự án triển khai *' : 'Project Name *'}
              </label>
              <input
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder={lang === 'vi' ? 'VD: Triển khai cung ứng hạt & máy pha chi nhánh Q7' : 'e.g. Branch Q7 Rollout'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Khách hàng liên kết' : 'Client'}
              </label>
              <input
                list="project-crm-leads"
                value={pCustomer}
                onChange={(e) => setPCustomer(e.target.value)}
                placeholder={lang === 'vi' ? 'Chọn hoặc nhập tên khách' : 'Client name'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <datalist id="project-crm-leads">
                {leads.slice(0, 20).map((l) => (
                  <option key={l.id} value={l.fullName} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Mã đơn hàng (tuỳ chọn)' : 'Order Code (optional)'}
              </label>
              <input
                list="project-crm-orders"
                value={pOrderCode}
                onChange={(e) => setPOrderCode(e.target.value)}
                placeholder="KV-..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
              />
              <datalist id="project-crm-orders">
                {orders.slice(0, 20).map((o) => (
                  <option key={o.id} value={o.orderCode} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Ngày bắt đầu / Kết thúc' : 'Start / End Date'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={pStart}
                  onChange={(e) => setPStart(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
                <input
                  type="date"
                  value={pEnd}
                  onChange={(e) => setPEnd(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Ngân sách / Giá trị (VND)' : 'Budget (VND)'}
              </label>
              <input
                type="number"
                min={0}
                step={500000}
                value={pBudget}
                onChange={(e) => setPBudget(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-3 flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowNewProject(false)}
                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-slate-900 dark:bg-white px-4 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {lang === 'vi' ? 'Lưu dự án' : 'Save Project'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Active Project Workspace */}
      {activeProject ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          {/* Active Project Header & Metrics */}
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                  {activeProject.code}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeProject.customerName}</span>
                {activeProject.orderCode && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      {lang === 'vi' ? 'Đơn' : 'Order'} {activeProject.orderCode}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {activeProject.startDate} → {activeProject.endDate}
                </span>
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {activeProject.name}
              </h3>
              {activeProject.description && (
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-3xl">
                  {activeProject.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowNewTask((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Thêm đầu việc' : 'Add Task'}</span>
              </button>
              {effectiveRole === 'manager' && (
                <button
                  type="button"
                  onClick={() => handleDeleteProject(activeProject.id)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 cursor-pointer"
                  title={lang === 'vi' ? 'Xóa dự án' : 'Delete project'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
            <div>
              <div className="text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Tiến độ hoàn thành' : 'Completion'}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="font-mono-num text-base font-bold text-slate-900 dark:text-white">
                  {projectStats.pct}%
                </span>
                <span className="font-mono-num text-slate-500">
                  ({projectStats.done}/{projectStats.total})
                </span>
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Giá trị / Ngân sách' : 'Budget'}
              </div>
              <div className="mt-1 font-mono-num text-base font-semibold text-slate-900 dark:text-white">
                {formatCurrency(activeProject.budgetVnd, 'VND')}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Quản trị dự án' : 'Project Lead'}
              </div>
              <div className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                {activeProject.manager}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">
                {lang === 'vi' ? 'Cảnh báo trễ hạn' : 'Overdue Tasks'}
              </div>
              <div
                className={`mt-1 font-mono-num text-base font-semibold ${
                  projectStats.overdue > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {projectStats.overdue} {lang === 'vi' ? 'đầu việc' : 'tasks'}
              </div>
            </div>
          </div>

          {/* Inline New Task Form */}
          {showNewTask && (
            <form
              onSubmit={handleCreateTask}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
            >
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Tên công việc *' : 'Task Title *'}
                </label>
                <input
                  required
                  value={tTitle}
                  onChange={(e) => setTTitle(e.target.value)}
                  placeholder={lang === 'vi' ? 'VD: Lắp đặt & hiệu chuẩn máy pha tại quầy' : 'Task title'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Người thực hiện' : 'Assignee'}
                </label>
                <input
                  value={tAssignee}
                  onChange={(e) => setTAssignee(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Mức ưu tiên' : 'Priority'}
                </label>
                <select
                  value={tPriority}
                  onChange={(e) => setTPriority(e.target.value as TaskPriority)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                >
                  <option value="high">{lang === 'vi' ? 'Cao' : 'High'}</option>
                  <option value="medium">{lang === 'vi' ? 'Trung bình' : 'Medium'}</option>
                  <option value="low">{lang === 'vi' ? 'Thấp' : 'Low'}</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Ngày bắt đầu' : 'Start Date'}
                </label>
                <input
                  type="date"
                  value={tStart}
                  onChange={(e) => setTStart(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Hạn chót' : 'Due Date'}
                </label>
                <input
                  type="date"
                  value={tDue}
                  onChange={(e) => setTDue(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {lang === 'vi' ? 'Checklist công việc con (mỗi dòng 1 mục)' : 'Subtasks (one per line)'}
                </label>
                <textarea
                  rows={2}
                  value={tSubtasksText}
                  onChange={(e) => setTSubtasksText(e.target.value)}
                  placeholder={lang === 'vi' ? 'Kiểm tra thiết bị\nKý biên bản bàn giao' : 'Check equipment\nSign handover'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="md:col-span-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewTask(false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Đóng' : 'Close'}</span>
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                >
                  {lang === 'vi' ? 'Thêm vào dự án' : 'Add Task'}
                </button>
              </div>
            </form>
          )}

          {/* VIEW MODE 1: KANBAN */}
          {viewMode === 'kanban' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {COLUMNS.map((col) => {
                const colTasks = activeProject.tasks.filter((tk) => tk.status === col.id);
                return (
                  <div
                    key={col.id}
                    className="rounded-lg bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-3 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 pb-2 border-b border-slate-200/70 dark:border-slate-800">
                      <span>{lang === 'vi' ? col.vi : col.en}</span>
                      <span className="font-mono-num text-slate-500">{colTasks.length}</span>
                    </div>

                    <div className="space-y-2.5">
                      {colTasks.length === 0 ? (
                        <div className="py-6 text-center text-[11px] text-slate-400">
                          {lang === 'vi' ? 'Chưa có đầu việc' : 'No tasks'}
                        </div>
                      ) : (
                        colTasks.map((tk) => {
                          const isOverdue = tk.status !== 'done' && tk.dueDate < todayStr;
                          const doneSub = tk.subtasks.filter((s) => s.done).length;
                          return (
                            <div
                              key={tk.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                                  {tk.title}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(tk.id)}
                                  className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                                  aria-label="Delete task"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                <span className={`font-medium ${priorityColor(tk.priority)}`}>
                                  {priorityLabel(tk.priority)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1">
                                  <User className="w-3 h-3" />
                                  {tk.assignee}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-mono-num ${
                                    isOverdue ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''
                                  }`}
                                >
                                  {isOverdue && <AlertTriangle className="w-3 h-3 inline mr-0.5" />}
                                  {tk.dueDate.slice(5)}
                                </span>
                              </div>

                              {/* Subtasks interactive checklist */}
                              {tk.subtasks.length > 0 && (
                                <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1">
                                  <div className="text-[10px] font-mono-num text-slate-400">
                                    Subtasks {doneSub}/{tk.subtasks.length} ({tk.progressPct}%)
                                  </div>
                                  {tk.subtasks.map((st) => (
                                    <button
                                      key={st.id}
                                      type="button"
                                      onClick={() => {
                                        const nextSub = tk.subtasks.map((s) =>
                                          s.id === st.id ? { ...s, done: !s.done } : s
                                        );
                                        handleUpdateTask(tk, { subtasks: nextSub });
                                      }}
                                      className="w-full flex items-start gap-1.5 text-left text-[11px] text-slate-700 dark:text-slate-300 hover:text-blue-600 cursor-pointer"
                                    >
                                      {st.done ? (
                                        <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                      ) : (
                                        <Square className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                      )}
                                      <span className={st.done ? 'line-through text-slate-400' : ''}>
                                        {st.title}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )}

                              {/* Move stage dropdown */}
                              <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
                                <select
                                  value={tk.status}
                                  onChange={(e) =>
                                    handleUpdateTask(tk, { status: e.target.value as ProjectTaskStatus })
                                  }
                                  className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer"
                                >
                                  {COLUMNS.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {lang === 'vi' ? `Chuyển: ${c.vi}` : `Move: ${c.en}`}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* VIEW MODE 2: LIST TABLE */}
          {viewMode === 'list' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                    <th className="py-2.5 pr-3">{lang === 'vi' ? 'Đầu việc' : 'Task'}</th>
                    <th className="py-2.5 px-3">{lang === 'vi' ? 'Phụ trách' : 'Assignee'}</th>
                    <th className="py-2.5 px-3">{lang === 'vi' ? 'Trạng thái' : 'Status'}</th>
                    <th className="py-2.5 px-3">{lang === 'vi' ? 'Thời gian' : 'Schedule'}</th>
                    <th className="py-2.5 px-3 text-right">{lang === 'vi' ? 'Tiến độ' : 'Progress'}</th>
                    <th className="py-2.5 pl-3 text-right">{lang === 'vi' ? 'Xóa' : 'Del'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {activeProject.tasks.map((tk) => {
                    const isOverdue = tk.status !== 'done' && tk.dueDate < todayStr;
                    return (
                      <tr key={tk.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3">
                          <div className="font-medium text-slate-900 dark:text-white">{tk.title}</div>
                          <div className="text-[11px] text-slate-500">
                            <span className={priorityColor(tk.priority)}>{priorityLabel(tk.priority)}</span>
                            {tk.subtasks.length > 0 && (
                              <span className="font-mono-num ml-2">
                                · {tk.subtasks.filter((s) => s.done).length}/{tk.subtasks.length} subtasks
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-300">{tk.assignee}</td>
                        <td className="py-3 px-3">
                          <select
                            value={tk.status}
                            onChange={(e) =>
                              handleUpdateTask(tk, { status: e.target.value as ProjectTaskStatus })
                            }
                            className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
                          >
                            {COLUMNS.map((c) => (
                              <option key={c.id} value={c.id}>
                                {lang === 'vi' ? c.vi : c.en}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-3 font-mono-num">
                          <span className={isOverdue ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-slate-600 dark:text-slate-300'}>
                            {tk.startDate.slice(5)} → {tk.dueDate.slice(5)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                          {tk.progressPct}%
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(tk.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* VIEW MODE 3: GANTT TIMELINE */}
          {viewMode === 'gantt' && (
            <div className="space-y-3 overflow-x-auto">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarRange className="w-3.5 h-3.5" />
                  {lang === 'vi' ? 'Trục thời gian Gantt:' : 'Gantt Timeline:'}{' '}
                  <strong className="font-mono-num text-slate-800 dark:text-slate-200">
                    {ganttBounds.minDate} ({ganttBounds.totalDays} {lang === 'vi' ? 'ngày' : 'days'})
                  </strong>
                </span>
                <span className="font-mono-num">
                  {lang === 'vi' ? 'Hôm nay:' : 'Today:'} {todayStr}
                </span>
              </div>

              <div className="min-w-[680px] divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                {activeProject.tasks.map((tk) => {
                  const startOffset = Math.max(0, diffDays(ganttBounds.minDate, tk.startDate));
                  const duration = Math.max(1, diffDays(tk.startDate, tk.dueDate) + 1);
                  const leftPct = Math.min(92, (startOffset / ganttBounds.totalDays) * 100);
                  const widthPct = Math.max(6, Math.min(100 - leftPct, (duration / ganttBounds.totalDays) * 100));
                  const isOverdue = tk.status !== 'done' && tk.dueDate < todayStr;
                  const barColor =
                    tk.status === 'done'
                      ? 'bg-emerald-600'
                      : isOverdue
                        ? 'bg-rose-600'
                        : tk.status === 'in_progress'
                          ? 'bg-blue-600'
                          : 'bg-slate-400 dark:bg-slate-600';

                  return (
                    <div
                      key={tk.id}
                      className="grid grid-cols-12 items-center px-3 py-2.5 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <div className="col-span-4 pr-3 min-w-0">
                        <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                          {tk.title}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-num">
                          {tk.assignee} · {tk.startDate.slice(5)} → {tk.dueDate.slice(5)}
                        </div>
                      </div>
                      <div className="col-span-8 relative h-7 rounded bg-slate-100 dark:bg-slate-950 overflow-hidden">
                        <div
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className={`absolute top-1 bottom-1 rounded ${barColor} px-2 flex items-center justify-between text-[10px] font-mono-num font-medium text-white truncate`}
                        >
                          <span className="truncate">{tk.progressPct}%</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
          {lang === 'vi'
            ? 'Chưa có dự án nào. Nhấn "Tạo dự án mới" để khởi tạo dự án đầu tiên.'
            : 'No projects yet. Click "New Project" to create one.'}
        </div>
      )}
    </div>
  );
};
