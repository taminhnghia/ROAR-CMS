import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  Clock,
  Lock,
  Plus,
  Square,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { Language, SopWorkflowInstance, UserRole } from '../types';

interface SopWorkflowPanelProps {
  lang: Language;
  actorName: string;
  effectiveRole: UserRole;
}

const TEMPLATE_LABELS: Record<SopWorkflowInstance['templateType'], { vi: string; en: string }> = {
  onboarding: { vi: 'Onboarding Khách B2B / Đại lý', en: 'B2B Client Onboarding' },
  service_delivery: { vi: 'Triển khai Dịch vụ / Dự án', en: 'Service Delivery' },
  warranty_return: { vi: 'Xử lý Bảo hành / Đổi trả', en: 'Warranty & Return' },
  hiring_handover: { vi: 'Hội nhập & Bàn giao Nhân sự mới', en: 'New Hire Onboarding' },
};

export const SopWorkflowPanel: React.FC<SopWorkflowPanelProps> = ({
  lang,
  actorName,
  effectiveRole,
}) => {
  const [items, setItems] = useState<SopWorkflowInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [templateType, setTemplateType] =
    useState<SopWorkflowInstance['templateType']>('onboarding');
  const [title, setTitle] = useState('');
  const [customerOrTarget, setCustomerOrTarget] = useState('');
  const [assignee, setAssignee] = useState(actorName);
  const [handoffDrafts, setHandoffDrafts] = useState<Record<string, { nextAssignee: string; note: string }>>({});
  const [errorMsg, setErrorMsg] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const res = await fetch('/api/sop-workflows');
      if (!res.ok) return;
      const data = await res.json();
      setItems(Array.isArray(data.items) ? (data.items as SopWorkflowInstance[]) : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setErrorMsg('');
    const res = await fetch('/api/sop-workflows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        templateType,
        title: title.trim(),
        customerOrTarget: customerOrTarget.trim() || 'Khách hàng',
        assignee: assignee.trim() || actorName,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || 'Lỗi tạo quy trình');
      return;
    }
    setItems(data.items || []);
    setTitle('');
    setCustomerOrTarget('');
    setShowNew(false);
  };

  const handleToggleChecklist = async (
    wfId: string,
    stageId: string,
    checkId: string,
    done: boolean
  ) => {
    setErrorMsg('');
    const res = await fetch(`/api/sop-workflows/${wfId}/checklist`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stageId, checkId, done }),
    });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
    }
  };

  const handleAdvance = async (wf: SopWorkflowInstance) => {
    setBusyId(wf.id);
    setErrorMsg('');
    const draft = handoffDrafts[wf.id] || { nextAssignee: wf.assignee, note: '' };
    try {
      const res = await fetch(`/api/sop-workflows/${wf.id}/advance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          movedBy: actorName,
          nextAssignee: draft.nextAssignee || wf.assignee,
          note: draft.note,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Chưa đạt điều kiện chuyển chặng.');
        return;
      }
      setItems(data.items || []);
      setHandoffDrafts((prev) => ({ ...prev, [wf.id]: { nextAssignee: '', note: '' } }));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/sop-workflows/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
        {lang === 'vi' ? 'Đang tải quy trình vận hành SOP...' : 'Loading SOP workflows...'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Quy trình Vận hành Chuẩn hóa Liên phòng ban (SOP Workflow)'
                : 'Cross-Department SOP Workflows'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'vi'
                ? 'Kiểm soát chặt từng chặng Onboarding, Triển khai dịch vụ, Bảo hành/Đổi trả với Checklist bắt buộc và SLA thời gian.'
                : 'Enforce mandatory stage checklists, SLA timers, and clean handoffs across departments.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNew((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Khởi tạo luồng SOP' : 'Start SOP Run'}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {showNew && (
          <form
            onSubmit={handleCreate}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-4 gap-3"
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Mẫu quy trình chuẩn' : 'SOP Template'}
              </label>
              <select
                value={templateType}
                onChange={(e) =>
                  setTemplateType(e.target.value as SopWorkflowInstance['templateType'])
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {Object.entries(TEMPLATE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v[lang]}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Tiêu đề hồ sơ quy trình *' : 'Workflow Title *'}
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={lang === 'vi' ? 'VD: Onboarding Đại lý mới — Cafe Mộc' : 'e.g. Onboarding Client X'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Khách hàng / Đối tượng' : 'Customer / Target'}
              </label>
              <input
                value={customerOrTarget}
                onChange={(e) => setCustomerOrTarget(e.target.value)}
                placeholder={lang === 'vi' ? 'Tên công ty / SĐT' : 'Client or staff'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                {lang === 'vi' ? 'Người phụ trách chặng 1' : 'Stage 1 Owner'}
              </label>
              <input
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-3 flex items-end justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNew(false)}
                className="px-3 py-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {lang === 'vi' ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 dark:bg-white px-4 py-2 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
              >
                {lang === 'vi' ? 'Bắt đầu chạy SOP' : 'Launch SOP'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* SOP Instances List */}
      <div className="space-y-4">
        {items.map((wf) => {
          const curStage = wf.stages[wf.currentStageIndex];
          const elapsedHours = Math.max(
            0.1,
            (Date.now() - new Date(wf.stageEnteredAt).getTime()) / 3600_000
          );
          const slaBreached =
            wf.status !== 'completed' && curStage && elapsedHours > curStage.slaHours;
          const missingReqCount = curStage
            ? curStage.checklist.filter((c) => c.required && !c.done).length
            : 0;
          const draft = handoffDrafts[wf.id] || { nextAssignee: wf.assignee, note: '' };

          return (
            <div
              key={wf.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-num font-semibold text-blue-600 dark:text-blue-400">
                      {wf.code}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{TEMPLATE_LABELS[wf.templateType][lang]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{wf.customerOrTarget}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                      <UserCheck className="w-3.5 h-3.5" />
                      {wf.assignee}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {wf.title}
                  </h3>
                </div>

                <div className="flex items-center gap-3 shrink-0 text-xs">
                  {wf.status === 'completed' ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      {lang === 'vi' ? 'Hoàn tất SOP' : 'Completed'}
                    </span>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 font-mono-num font-medium ${
                        slaBreached
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      {elapsedHours.toFixed(1)}h / SLA {curStage?.slaHours}h
                      {slaBreached && (lang === 'vi' ? ' (Quá hạn)' : ' (Breached)')}
                    </span>
                  )}
                  {effectiveRole === 'manager' && (
                    <button
                      type="button"
                      onClick={() => handleDelete(wf.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Stage Progress Stepper */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {wf.stages.map((st, idx) => {
                  const isDone = wf.status === 'completed' || idx < wf.currentStageIndex;
                  const isCurrent = wf.status !== 'completed' && idx === wf.currentStageIndex;
                  return (
                    <div
                      key={st.id}
                      className={`rounded-lg border p-3.5 space-y-2.5 ${
                        isCurrent
                          ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                          : isDone
                            ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/30 dark:bg-emerald-950/10'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {idx + 1}. {st.name}
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-500 whitespace-nowrap">
                          {st.ownerRole} · {st.slaHours}h
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {st.checklist.map((ck) => (
                          <button
                            key={ck.id}
                            type="button"
                            disabled={wf.status === 'completed' || idx > wf.currentStageIndex}
                            onClick={() => handleToggleChecklist(wf.id, st.id, ck.id, !ck.done)}
                            className="w-full flex items-start gap-2 text-left text-xs text-slate-700 dark:text-slate-300 disabled:opacity-60 cursor-pointer"
                          >
                            {ck.done ? (
                              <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <span className={ck.done ? 'line-through text-slate-400' : ''}>
                              {ck.label}
                              {ck.required && !ck.done && (
                                <span className="text-rose-500 ml-1">*</span>
                              )}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Handoff Action Bar */}
              {wf.status !== 'completed' && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <input
                      value={draft.nextAssignee}
                      onChange={(e) =>
                        setHandoffDrafts((prev) => ({
                          ...prev,
                          [wf.id]: { ...draft, nextAssignee: e.target.value },
                        }))
                      }
                      placeholder={lang === 'vi' ? 'Bàn giao cho nhân sự...' : 'Handoff to...'}
                      className="w-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      value={draft.note}
                      onChange={(e) =>
                        setHandoffDrafts((prev) => ({
                          ...prev,
                          [wf.id]: { ...draft, note: e.target.value },
                        }))
                      }
                      placeholder={lang === 'vi' ? 'Ghi chú chuyển chặng...' : 'Stage handoff note...'}
                      className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={missingReqCount > 0 || busyId === wf.id}
                    onClick={() => handleAdvance(wf)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 whitespace-nowrap cursor-pointer"
                  >
                    {missingReqCount > 0 ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'vi'
                            ? `Còn ${missingReqCount} mục bắt buộc`
                            : `${missingReqCount} required items left`}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>
                          {wf.currentStageIndex >= wf.stages.length - 1
                            ? lang === 'vi'
                              ? 'Hoàn tất quy trình'
                              : 'Complete Workflow'
                            : lang === 'vi'
                              ? 'Chuyển sang chặng tiếp theo'
                              : 'Advance to Next Stage'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Stage History */}
              {wf.history.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {wf.history.map((h, i) => (
                    <div key={i} className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono-num">
                        {new Date(h.movedAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {h.movedBy}
                      </span>
                      <span>
                        {lang === 'vi' ? 'hoàn tất' : 'completed'} "{h.stageName}"
                      </span>
                      {h.note && <span>— {h.note}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
