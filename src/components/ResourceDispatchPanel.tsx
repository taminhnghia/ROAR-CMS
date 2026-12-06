import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { DispatchSlotStatus, ResourceDispatchSlot } from '../types';

interface ResourceDispatchPanelProps {
  actorName?: string;
}

const DEFAULT_TECHS = ['Minh Tuấn', 'Hoàng Nam', 'Thu Hà', 'Quốc Bảo'];
const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

const STATUS_META: Record<
  DispatchSlotStatus,
  { label: string; boxClass: string; textClass: string }
> = {
  scheduled: {
    label: 'Đã lên lịch',
    boxClass: 'border-blue-200 dark:border-blue-900 bg-blue-50/80 dark:bg-blue-950/40',
    textClass: 'text-blue-700 dark:text-blue-300',
  },
  in_progress: {
    label: 'Đang thực hiện',
    boxClass: 'border-amber-200 dark:border-amber-900 bg-amber-50/85 dark:bg-amber-950/40',
    textClass: 'text-amber-800 dark:text-amber-300',
  },
  completed: {
    label: 'Hoàn tất',
    boxClass: 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/80 dark:bg-emerald-950/40',
    textClass: 'text-emerald-700 dark:text-emerald-300',
  },
  cancelled: {
    label: 'Đã hủy',
    boxClass: 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 opacity-65',
    textClass: 'text-slate-500',
  },
};

function offsetIsoDate(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

export const ResourceDispatchPanel: React.FC<ResourceDispatchPanelProps> = () => {
  const [slots, setSlots] = useState<ResourceDispatchSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(() => offsetIsoDate(0));
  const [showForm, setShowForm] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Form fields
  const [technicianName, setTechnicianName] = useState(DEFAULT_TECHS[0]);
  const [startHour, setStartHour] = useState(9);
  const [durationHours, setDurationHours] = useState(2);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [serviceTitle, setServiceTitle] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [locationNote, setLocationNote] = useState('');

  const loadSlots = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dispatch-slots');
      const data = await res.json();
      if (Array.isArray(data?.items)) setSlots(data.items as ResourceDispatchSlot[]);
    } catch {
      setErrorMsg('Không thể tải lịch điều phối nhân sự.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSlots();
  }, []);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const daySlots = useMemo(
    () =>
      slots
        .filter((s) => s.date === selectedDate)
        .sort((a, b) => a.startHour - b.startHour),
    [slots, selectedDate]
  );

  const technicians = useMemo(() => {
    const set = new Set<string>(DEFAULT_TECHS);
    for (const s of daySlots) {
      if (s.technicianName) set.add(s.technicianName);
    }
    return Array.from(set);
  }, [daySlots]);

  const stats = useMemo(() => {
    const active = daySlots.filter((s) => s.status !== 'cancelled');
    return {
      total: active.length,
      inProgress: active.filter((s) => s.status === 'in_progress').length,
      completed: active.filter((s) => s.status === 'completed').length,
      totalHours: active.reduce((sum, s) => sum + s.durationHours, 0),
    };
  }, [daySlots]);

  const handlePrefillCell = (tech: string, hour: number) => {
    setTechnicianName(tech);
    setStartHour(hour);
    setDurationHours(1);
    setErrorMsg('');
    setShowForm(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!technicianName.trim() || !customerName.trim() || !serviceTitle.trim()) return;
    setBusyId('create');
    setErrorMsg('');
    try {
      const res = await fetch('/api/dispatch-slots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: selectedDate,
          startHour,
          durationHours,
          technicianName: technicianName.trim(),
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          serviceTitle: serviceTitle.trim(),
          referenceCode: referenceCode.trim(),
          locationNote: locationNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Không thể xếp lịch điều phối.');
        return;
      }
      if (Array.isArray(data.items)) setSlots(data.items as ResourceDispatchSlot[]);
      setCustomerName('');
      setCustomerPhone('');
      setServiceTitle('');
      setReferenceCode('');
      setLocationNote('');
      setShowForm(false);
      flash(`Đã xếp lịch cho ${technicianName} khung ${startHour}:00–${startHour + durationHours}:00.`);
    } catch {
      setErrorMsg('Lỗi kết nối máy chủ khi tạo lịch điều phối.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateStatus = async (slot: ResourceDispatchSlot, status: DispatchSlotStatus) => {
    setBusyId(slot.id);
    try {
      const res = await fetch(`/api/dispatch-slots/${slot.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (Array.isArray(data.items)) setSlots(data.items as ResourceDispatchSlot[]);
      flash(`Đã cập nhật trạng thái lịch hẹn sang "${STATUS_META[status].label}".`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/dispatch-slots/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (Array.isArray(data.items)) setSlots(data.items as ResourceDispatchSlot[]);
      flash('Đã xóa khung giờ điều phối.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>Lịch Điều phối Kỹ thuật viên & Nhân sự theo Khung giờ</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Phân bổ lịch lắp đặt, bảo hành, tư vấn theo từng nhân sự (08:00 – 20:00). Hệ thống tự động chặn trùng giờ của cùng một nhân sự.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(offsetIsoDate(0))}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              selectedDate === offsetIsoDate(0)
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(offsetIsoDate(1))}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              selectedDate === offsetIsoDate(1)
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            Ngày mai
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={() => void loadSlots()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setShowForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showForm ? 'Đóng form' : 'Xếp lịch mới'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng ca điều phối ({selectedDate})</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {stats.total} lịch
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Đang triển khai</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
            {stats.inProgress} ca
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Đã hoàn tất</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {stats.completed} ca
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng giờ công phân bổ</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-indigo-600 dark:text-indigo-400">
            {stats.totalHours} giờ
          </div>
        </div>
      </div>

      {/* Create Dispatch Slot Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Phân công lịch làm việc ngày <span className="font-mono-num">{selectedDate}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Nhân sự / Kỹ thuật viên *</span>
              <input
                type="text"
                list="kova-tech-roster"
                required
                value={technicianName}
                onChange={(e) => setTechnicianName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
              <datalist id="kova-tech-roster">
                {technicians.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Giờ bắt đầu</span>
              <select
                value={startHour}
                onChange={(e) => setStartHour(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              >
                {HOURS.map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Thời lượng</span>
              <select
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              >
                <option value={1}>1 giờ</option>
                <option value={2}>2 giờ</option>
                <option value={3}>3 giờ</option>
                <option value={4}>4 giờ</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Mã phiếu / Đơn (nếu có)</span>
              <input
                type="text"
                value={referenceCode}
                onChange={(e) => setReferenceCode(e.target.value)}
                placeholder="VD: RP-240801"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Tên khách hàng *</span>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="VD: Anh Minh Quân"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-slate-400">Số điện thoại</span>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="0909..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-slate-600 dark:text-slate-400">Nội dung công việc / Dịch vụ *</span>
              <input
                type="text"
                required
                value={serviceTitle}
                onChange={(e) => setServiceTitle(e.target.value)}
                placeholder="VD: Lắp đặt máy pha & hướng dẫn vận hành"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
          </div>
          <input
            type="text"
            value={locationNote}
            onChange={(e) => setLocationNote(e.target.value)}
            placeholder="Địa chỉ triển khai hoặc ghi chú phòng/khu vực (VD: Showroom Q.1 hoặc 45 Lê Lợi)..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              Xác nhận xếp lịch
            </button>
          </div>
        </form>
      )}

      {/* Desktop Schedule Matrix (>= md) */}
      <div className="hidden md:block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full border-collapse text-xs min-w-[720px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
              <th className="py-3 px-3 text-left font-semibold text-slate-500 w-24">Khung giờ</th>
              {technicians.map((tech) => (
                <th key={tech} className="py-3 px-3 text-left font-semibold text-slate-800 dark:text-slate-200 border-l border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>{tech}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {HOURS.map((hour) => (
              <tr key={hour}>
                <td className="py-2.5 px-3 font-mono-num font-semibold text-slate-500 dark:text-slate-400 align-top">
                  {String(hour).padStart(2, '0')}:00
                </td>
                {technicians.map((tech) => {
                  const startingSlot = daySlots.find(
                    (s) =>
                      s.technicianName.toLowerCase() === tech.toLowerCase() &&
                      s.startHour === hour &&
                      s.status !== 'cancelled'
                  );
                  const coveredSlot = daySlots.find(
                    (s) =>
                      s.technicianName.toLowerCase() === tech.toLowerCase() &&
                      s.startHour < hour &&
                      s.startHour + s.durationHours > hour &&
                      s.status !== 'cancelled'
                  );

                  if (coveredSlot) {
                    return (
                      <td
                        key={tech}
                        className="p-1.5 border-l border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/30"
                      >
                        <div className="text-[11px] text-slate-400 italic px-2 py-1 truncate">
                          ↳ Tiếp tục: {coveredSlot.customerName}
                        </div>
                      </td>
                    );
                  }

                  if (startingSlot) {
                    const meta = STATUS_META[startingSlot.status];
                    return (
                      <td key={tech} className="p-1.5 border-l border-slate-100 dark:border-slate-800/80 align-top">
                        <div className={`rounded-lg border p-2.5 space-y-1.5 ${meta.boxClass}`}>
                          <div className="flex items-center justify-between gap-1">
                            <span className={`text-[11px] font-bold ${meta.textClass}`}>
                              {meta.label} · {startingSlot.startHour}:00–{startingSlot.startHour + startingSlot.durationHours}:00
                            </span>
                            {startingSlot.referenceCode && (
                              <span className="font-mono-num text-[10px] text-slate-500">
                                {startingSlot.referenceCode}
                              </span>
                            )}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white leading-snug">
                            {startingSlot.serviceTitle}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            {startingSlot.customerName}
                            {startingSlot.customerPhone ? ` · ${startingSlot.customerPhone}` : ''}
                          </div>
                          {startingSlot.locationNote && (
                            <div className="text-[11px] text-slate-500 flex items-center gap-1">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate">{startingSlot.locationNote}</span>
                            </div>
                          )}
                          <div className="pt-1 flex flex-wrap items-center gap-1">
                            {startingSlot.status === 'scheduled' && (
                              <button
                                type="button"
                                disabled={busyId === startingSlot.id}
                                onClick={() => void handleUpdateStatus(startingSlot, 'in_progress')}
                                className="inline-flex items-center gap-1 rounded bg-amber-600 hover:bg-amber-700 text-white px-2 py-1 text-[10px] font-semibold cursor-pointer"
                              >
                                <Play className="w-2.5 h-2.5" />
                                Bắt đầu
                              </button>
                            )}
                            {startingSlot.status !== 'completed' && (
                              <button
                                type="button"
                                disabled={busyId === startingSlot.id}
                                onClick={() => void handleUpdateStatus(startingSlot, 'completed')}
                                className="inline-flex items-center gap-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 text-[10px] font-semibold cursor-pointer"
                              >
                                <CheckCircle2 className="w-2.5 h-2.5" />
                                Hoàn tất
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyId === startingSlot.id}
                              onClick={() => void handleDelete(startingSlot.id)}
                              className="ml-auto p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Xóa lịch"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </td>
                    );
                  }

                  return (
                    <td key={tech} className="p-1.5 border-l border-slate-100 dark:border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => handlePrefillCell(tech, hour)}
                        className="w-full min-h-[38px] rounded-lg border border-dashed border-transparent hover:border-indigo-300 dark:hover:border-indigo-800 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 text-[11px] text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                      >
                        + Xếp lịch
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Dispatch List (< md) */}
      <div className="md:hidden space-y-3">
        {daySlots.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
            Chưa có lịch điều phối nào trong ngày {selectedDate}. Bấm &quot;Xếp lịch mới&quot; để phân công nhân sự.
          </div>
        ) : (
          daySlots.map((slot) => {
            const meta = STATUS_META[slot.status];
            return (
              <div key={slot.id} className={`rounded-xl border p-4 space-y-2 ${meta.boxClass}`}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={`font-bold flex items-center gap-1 ${meta.textClass}`}>
                    <Clock className="w-3.5 h-3.5" />
                    <span className="font-mono-num">
                      {slot.startHour}:00 – {slot.startHour + slot.durationHours}:00
                    </span>
                    <span>· {meta.label}</span>
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {slot.technicianName}
                  </span>
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {slot.serviceTitle}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  Khách: {slot.customerName}
                  {slot.customerPhone ? ` · ${slot.customerPhone}` : ''}
                </div>
                {slot.locationNote && (
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{slot.locationNote}</span>
                  </div>
                )}
                <div className="pt-2 flex flex-wrap items-center gap-2">
                  {slot.status === 'scheduled' && (
                    <button
                      type="button"
                      onClick={() => void handleUpdateStatus(slot, 'in_progress')}
                      className="rounded-lg bg-amber-600 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Bắt đầu làm
                    </button>
                  )}
                  {slot.status !== 'completed' && slot.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => void handleUpdateStatus(slot, 'completed')}
                      className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Hoàn tất
                    </button>
                  )}
                  {slot.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => void handleUpdateStatus(slot, 'cancelled')}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Hủy
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
