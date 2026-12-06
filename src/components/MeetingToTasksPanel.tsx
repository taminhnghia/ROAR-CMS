import React, { useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Loader2,
  PlusCircle,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import type { AiExtractedMeetingTask, Language, TaskCategory, TaskPriority } from '../types';
import { createTask } from '../services/crmService';

interface MeetingToTasksPanelProps {
  uid: string;
  lang: Language;
}

const SAMPLE_TRANSCRIPT = `Biên bản họp giao ban kinh doanh sáng nay:
1. Chị Lan cần gửi báo giá gói nhập sỉ mới cho Đại lý Minh Phát trước ngày mai, ưu tiên cao vì khách đang chờ chốt đơn đầu tháng.
2. Anh Hùng gọi điện chăm sóc lại nhóm khách hàng đã mua hàng quá 45 ngày chưa quay lại trong tuần này.
3. Bộ phận kho kiểm tra lại tồn kho các mã hàng bán chạy và lập phiếu đặt hàng bổ sung trước thứ Sáu.
4. Bạn Trang gửi biên bản đối chiếu công nợ tháng này cho Công ty An Khang và nhắc thanh toán đợt 2.`;

const VALID_CATEGORIES: TaskCategory[] = ['followup', 'meeting', 'call', 'upsell', 'order'];
const VALID_PRIORITIES: TaskPriority[] = ['high', 'medium', 'low'];

export const MeetingToTasksPanel: React.FC<MeetingToTasksPanelProps> = ({ uid, lang }) => {
  const isVi = lang === 'vi';
  const [expanded, setExpanded] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [extracted, setExtracted] = useState<Array<AiExtractedMeetingTask & { selected: boolean }>>([]);

  const handleExtract = async () => {
    setError('');
    setSuccessMsg('');
    if (transcript.trim().length < 10) {
      setError(
        isVi
          ? 'Vui lòng dán nội dung biên bản hoặc ghi chú cuộc họp (ít nhất 10 ký tự).'
          : 'Please paste meeting notes (at least 10 characters).'
      );
      return;
    }

    setExtracting(true);
    try {
      const res = await fetch('/api/ai/meeting-to-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || (isVi ? 'Không thể phân tích biên bản họp.' : 'Failed to extract tasks.'));
      }
      const rawTasks: AiExtractedMeetingTask[] = Array.isArray(data.tasks) ? data.tasks : [];
      if (rawTasks.length === 0) {
        setError(
          isVi
            ? 'Không tìm thấy đầu việc rõ ràng nào trong đoạn ghi chú này.'
            : 'No actionable tasks were found in this transcript.'
        );
        return;
      }
      setExtracted(
        rawTasks.map((item) => ({
          title: item.title || '',
          assignee: item.assignee || (isVi ? 'Nhóm kinh doanh' : 'Sales Team'),
          priority: VALID_PRIORITIES.includes(item.priority) ? item.priority : 'medium',
          category: VALID_CATEGORIES.includes(item.category) ? item.category : 'followup',
          dueDate: item.dueDate || new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
          notes: item.notes || '',
          selected: true,
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : isVi ? 'Có lỗi xảy ra khi phân tích.' : 'Extraction error.');
    } finally {
      setExtracting(false);
    }
  };

  const selectedCount = extracted.filter((t) => t.selected && t.title.trim()).length;

  const handleCreateAll = async () => {
    const targets = extracted.filter((t) => t.selected && t.title.trim());
    if (targets.length === 0) return;

    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      for (const item of targets) {
        const dueDateSafe = /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate)
          ? `${item.dueDate}T09:00`
          : new Date(Date.now() + 86_400_000).toISOString().slice(0, 16);
        const noteLines = [
          item.assignee ? `${isVi ? 'Phụ trách' : 'Assignee'}: ${item.assignee}` : '',
          item.notes || '',
        ]
          .filter(Boolean)
          .join(' · ');

        await createTask(uid, {
          title: item.title.trim(),
          category: item.category,
          priority: item.priority,
          dueAt: dueDateSafe,
          customerName: item.assignee || '',
          tags: [isVi ? 'biên-bản-họp' : 'meeting-notes'],
          voiceEnabled: true,
          notes: noteLines,
        });
      }
      setSuccessMsg(
        isVi
          ? `Đã thêm thành công ${targets.length} đầu việc vào danh sách nhắc việc.`
          : `Successfully added ${targets.length} task(s) to your reminder list.`
      );
      setExtracted([]);
      setTranscript('');
    } catch (err) {
      setError(err instanceof Error ? err.message : isVi ? 'Không thể lưu đầu việc.' : 'Failed to save tasks.');
    } finally {
      setSaving(false);
    }
  };

  const updateItem = (idx: number, patch: Partial<AiExtractedMeetingTask & { selected: boolean }>) => {
    setExtracted((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  return (
    <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 overflow-hidden min-w-0">
      <div className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <ClipboardList className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {isVi ? 'Tách đầu việc tự động từ Biên bản họp' : 'Meeting Notes to Tasks'}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isVi
                ? 'Dán ghi chú họp giao ban hoặc tin nhắn trao đổi để tự động rút trích việc cần làm, người phụ trách và hạn hoàn thành.'
                : 'Paste meeting notes to automatically extract actionable tasks, assignees, and due dates.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 whitespace-nowrap cursor-pointer shrink-0 self-start md:self-center"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>
            {expanded
              ? isVi
                ? 'Thu gọn'
                : 'Collapse'
              : isVi
                ? 'Dán biên bản họp'
                : 'Paste Notes'}
          </span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t border-indigo-200/60 dark:border-indigo-900/60 space-y-3 bg-white/70 dark:bg-slate-900/60">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isVi ? 'Nội dung biên bản / ghi chú cuộc họp' : 'Meeting Transcript / Notes'}
            </label>
            <button
              type="button"
              onClick={() => setTranscript(SAMPLE_TRANSCRIPT)}
              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              {isVi ? 'Điền nhanh mẫu biên bản' : 'Use sample notes'}
            </button>
          </div>

          <textarea
            rows={4}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={
              isVi
                ? 'Dán biên bản họp, nội dung trao đổi trên Zalo hoặc danh sách việc sếp giao...'
                : 'Paste meeting transcript or discussion notes...'
            }
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {isVi
                ? 'Tự động nhận diện mức độ ưu tiên, người phụ trách và hạn chót (tối đa 10 đầu việc/lần).'
                : 'Auto-detects priority, owner, and deadline (up to 10 tasks).'}
            </span>
            <button
              type="button"
              disabled={extracting || transcript.trim().length < 10}
              onClick={handleExtract}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              {extracting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                {extracting
                  ? isVi
                    ? 'Đang phân tích biên bản...'
                    : 'Analyzing notes...'
                  : isVi
                    ? 'Tách đầu việc ngay'
                    : 'Extract Tasks'}
              </span>
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
              <Check className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {extracted.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  {isVi
                    ? `Đã rút trích ${extracted.length} đầu việc — kiểm tra và xác nhận:`
                    : `Extracted ${extracted.length} tasks — review and confirm:`}
                </span>
                <button
                  type="button"
                  disabled={saving || selectedCount === 0}
                  onClick={handleCreateAll}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <PlusCircle className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isVi
                      ? `Thêm ${selectedCount} việc vào Lịch nhắc việc`
                      : `Add ${selectedCount} Tasks`}
                  </span>
                </button>
              </div>

              <div className="space-y-2">
                {extracted.map((item, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg border p-3 transition-colors ${
                      item.selected
                        ? 'border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-950'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 opacity-60'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => updateItem(idx, { selected: !item.selected })}
                        className="mt-1 text-indigo-600 dark:text-indigo-400 cursor-pointer shrink-0"
                        aria-label={isVi ? 'Chọn đầu việc' : 'Toggle task'}
                      >
                        {item.selected ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0 space-y-2">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => updateItem(idx, { title: e.target.value })}
                          className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-transparent px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-white"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={item.assignee}
                            onChange={(e) => updateItem(idx, { assignee: e.target.value })}
                            placeholder={isVi ? 'Người phụ trách' : 'Assignee'}
                            className="rounded-md border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1 text-[11px] text-slate-700 dark:text-slate-300"
                          />
                          <input
                            type="date"
                            value={item.dueDate}
                            onChange={(e) => updateItem(idx, { dueDate: e.target.value })}
                            className="rounded-md border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1 text-[11px] font-mono-num text-slate-700 dark:text-slate-300"
                          />
                          <select
                            value={item.priority}
                            onChange={(e) =>
                              updateItem(idx, { priority: e.target.value as TaskPriority })
                            }
                            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-300"
                          >
                            <option value="high">{isVi ? 'Ưu tiên: Cao' : 'Priority: High'}</option>
                            <option value="medium">
                              {isVi ? 'Ưu tiên: Trung bình' : 'Priority: Medium'}
                            </option>
                            <option value="low">{isVi ? 'Ưu tiên: Thấp' : 'Priority: Low'}</option>
                          </select>
                        </div>
                        {item.notes && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.notes}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setExtracted((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        aria-label={isVi ? 'Bỏ đầu việc' : 'Remove item'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
