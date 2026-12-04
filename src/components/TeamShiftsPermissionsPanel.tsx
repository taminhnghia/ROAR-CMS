import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Loader2,
  LogIn,
  LogOut,
  Save,
  Shield,
  Trash2,
} from 'lucide-react';
import type {
  Language,
  ShiftAttendanceRecord,
  StaffPermissionConfig,
  UserRole,
} from '../types';
import { notifyStaffPermissionsChanged } from '../utils/staffPermissions';

interface TeamShiftsPermissionsPanelProps {
  lang: Language;
  effectiveRole: UserRole;
  staffName: string;
  staffEmail: string;
}

function formatMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

export const TeamShiftsPermissionsPanel: React.FC<TeamShiftsPermissionsPanelProps> = ({
  lang,
  effectiveRole,
  staffName,
  staffEmail,
}) => {
  const [perms, setPerms] = useState<StaffPermissionConfig | null>(null);
  const [shifts, setShifts] = useState<ShiftAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingPerms, setSavingPerms] = useState(false);
  const [permsSaved, setPermsSaved] = useState(false);
  const [shiftBusy, setShiftBusy] = useState(false);
  const [shiftNote, setShiftNote] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    Promise.all([
      fetch('/api/staff/permissions').then((r) => r.json()),
      fetch('/api/staff/shifts').then((r) => r.json()),
    ])
      .then(([permData, shiftData]) => {
        if (permData.config) setPerms(permData.config);
        if (Array.isArray(shiftData.items)) setShifts(shiftData.items);
      })
      .finally(() => setLoading(false));
  }, []);

  // Update live timer every 30s when a shift is open
  const activeShift = useMemo(
    () =>
      shifts.find(
        (s) =>
          !s.clockOutAt &&
          ((staffEmail && s.staffEmail === staffEmail) || s.staffName === staffName)
      ) || null,
    [shifts, staffEmail, staffName]
  );

  useEffect(() => {
    if (!activeShift) return;
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [activeShift]);

  const currentMonthHours = useMemo(() => {
    const thisMonth = new Date().toISOString().slice(0, 7);
    const totalMins = shifts
      .filter((s) => s.clockInAt.startsWith(thisMonth))
      .reduce((sum, s) => {
        if (s.durationMinutes) return sum + s.durationMinutes;
        if (!s.clockOutAt) {
          return sum + Math.max(1, Math.round((nowTick - new Date(s.clockInAt).getTime()) / 60000));
        }
        return sum;
      }, 0);
    return totalMins;
  }, [shifts, nowTick]);

  const handleClockIn = async () => {
    setShiftBusy(true);
    try {
      const res = await fetch('/api/staff/shifts/clock-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffName,
          staffEmail,
          role: effectiveRole,
          note: shiftNote.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setShifts(data.items);
        setShiftNote('');
        setNowTick(Date.now());
      }
    } finally {
      setShiftBusy(false);
    }
  };

  const handleClockOut = async () => {
    if (!activeShift) return;
    setShiftBusy(true);
    try {
      const res = await fetch('/api/staff/shifts/clock-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shiftId: activeShift.id,
          note: shiftNote.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setShifts(data.items);
        setShiftNote('');
      }
    } finally {
      setShiftBusy(false);
    }
  };

  const handleDeleteShift = async (id: string) => {
    const res = await fetch(`/api/staff/shifts/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && Array.isArray(data.items)) setShifts(data.items);
  };

  const handleSavePermissions = async () => {
    if (!perms) return;
    setSavingPerms(true);
    try {
      const res = await fetch('/api/staff/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(perms),
      });
      const data = await res.json();
      if (res.ok && data.config) {
        setPerms(data.config);
        notifyStaffPermissionsChanged(data.config);
        setPermsSaved(true);
        setTimeout(() => setPermsSaved(false), 2400);
      }
    } finally {
      setSavingPerms(false);
    }
  };

  const activeElapsedMins = activeShift
    ? Math.max(1, Math.round((nowTick - new Date(activeShift.clockInAt).getTime()) / 60000))
    : 0;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
      {/* Part A: Shift Check-in / Check-out */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'vi'
                  ? 'Chấm công Ca làm Sales & Nhật ký Hoạt động'
                  : 'Sales Shift Attendance & Activity Log'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'vi'
                  ? `Tổng giờ làm tháng này toàn đội: ${formatMinutes(currentMonthHours)} · Đang đăng nhập: ${staffName}`
                  : `Team hours logged this month: ${formatMinutes(currentMonthHours)} · Signed in: ${staffName}`}
              </p>
            </div>
          </div>

          {activeShift && (
            <div className="text-xs font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
              {lang === 'vi'
                ? `Đang trong ca: ${formatMinutes(activeElapsedMins)}`
                : `On shift: ${formatMinutes(activeElapsedMins)}`}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            type="text"
            value={shiftNote}
            onChange={(e) => setShiftNote(e.target.value)}
            placeholder={
              activeShift
                ? lang === 'vi'
                  ? 'Bàn giao nhanh cuối ca (VD: Đã chốt 3 đơn, còn 2 khách hẹn sáng mai)...'
                  : 'End-of-shift handover note...'
                : lang === 'vi'
                  ? 'Ghi chú nhận ca (VD: Ca sáng trực Zalo & Showroom)...'
                  : 'Shift start note...'
            }
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />

          {activeShift ? (
            <button
              type="button"
              disabled={shiftBusy}
              onClick={handleClockOut}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer shrink-0"
            >
              {shiftBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
              <span>{lang === 'vi' ? 'Check-out Kết ca' : 'Clock Out'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={shiftBusy}
              onClick={handleClockIn}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer shrink-0"
            >
              {shiftBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
              <span>{lang === 'vi' ? 'Check-in Vào ca' : 'Clock In'}</span>
            </button>
          )}
        </div>

        {!loading && shifts.length > 0 && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto text-xs">
            {shifts.slice(0, 12).map((s) => (
              <div key={s.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">{s.staffName}</span>
                    <span className="font-mono-num text-slate-500">
                      {new Date(s.clockInAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}
                    </span>
                    {s.clockOutAt ? (
                      <span className="font-mono-num text-emerald-600 dark:text-emerald-400 font-medium">
                        ({formatMinutes(s.durationMinutes || 1)})
                      </span>
                    ) : (
                      <span className="text-blue-600 dark:text-blue-400 font-semibold">
                        {lang === 'vi' ? '• Đang làm việc' : '• Active'}
                      </span>
                    )}
                  </div>
                  {s.note && <div className="text-slate-500 dark:text-slate-400">{s.note}</div>}
                </div>

                {effectiveRole === 'manager' && (
                  <button
                    type="button"
                    onClick={() => handleDeleteShift(s.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Part B: Granular Staff Role Permissions Matrix */}
      {perms && (
        <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-3">
              <Shield className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {lang === 'vi'
                    ? 'Ma trận Phân quyền Chi tiết cho Nhân viên (Staff Permissions)'
                    : 'Granular Staff Permissions Matrix'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'vi'
                    ? 'Kiểm soát chặt quyền xem giá vốn, xuất file dữ liệu, xóa bản ghi và trần chiết khấu của nhân viên Sales.'
                    : 'Control Staff access to COGS cost prices, Excel exports, record deletions, and maximum allowed discount.'}
                </p>
              </div>
            </div>

            {effectiveRole === 'manager' && (
              <button
                type="button"
                disabled={savingPerms}
                onClick={handleSavePermissions}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3.5 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {savingPerms ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>
                  {permsSaved
                    ? lang === 'vi'
                      ? 'Đã lưu phân quyền!'
                      : 'Saved!'
                    : lang === 'vi'
                      ? 'Lưu phân quyền'
                      : 'Save Permissions'}
                </span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {(
              [
                ['canViewCostPrice', lang === 'vi' ? 'Cho phép xem Giá vốn & Biên lãi' : 'View COGS & Margins'],
                ['canEditDiscounts', lang === 'vi' ? 'Cho phép sửa Chiết khấu đơn hàng' : 'Edit Order Discounts'],
                ['canExportExcel', lang === 'vi' ? 'Cho phép xuất danh sách Excel/PDF' : 'Export Excel / PDF'],
                ['canDeleteRecords', lang === 'vi' ? 'Cho phép xóa Khách / Đơn hàng' : 'Delete CRM Records'],
                ['canManageInventory', lang === 'vi' ? 'Cho phép điều chỉnh Tồn kho' : 'Adjust Inventory Stock'],
                [
                  'maskCustomerPhones',
                  lang === 'vi' ? 'Che SĐT khách hàng (Chống lộ Data)' : 'Mask Customer Phones (Anti-Leak)',
                ],
              ] as Array<[keyof StaffPermissionConfig, string]>
            ).map(([key, label]) => {
              const checked = Boolean(perms[key]);
              return (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 cursor-pointer"
                >
                  <span className="text-slate-700 dark:text-slate-200 font-medium">{label}</span>
                  <input
                    type="checkbox"
                    disabled={effectiveRole !== 'manager'}
                    checked={checked}
                    onChange={(e) => setPerms({ ...perms, [key]: e.target.checked })}
                    className="w-4 h-4 accent-blue-600"
                  />
                </label>
              );
            })}

            <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2.5">
              <span className="text-slate-700 dark:text-slate-200 font-medium">
                {lang === 'vi' ? 'Trần chiết khấu tối đa (%)' : 'Max Discount Cap (%)'}
              </span>
              <input
                type="number"
                min={0}
                max={80}
                disabled={effectiveRole !== 'manager'}
                value={perms.maxDiscountPct}
                onChange={(e) =>
                  setPerms({
                    ...perms,
                    maxDiscountPct: Math.min(80, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
                className="w-16 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-right font-mono-num"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
