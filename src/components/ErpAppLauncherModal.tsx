import React, { useMemo, useState } from 'react';
import {
  Check,
  Grid2x2,
  RotateCcw,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import type {
  ErpIndustryPreset,
  ErpModulesConfig,
  ErpSubModuleId,
} from '../types/erpTypes';
import { memberAuthFetch } from '../utils/memberAuth';

export interface ErpLauncherTarget {
  tab:
    | 'dashboard'
    | 'leads'
    | 'inbox'
    | 'pos'
    | 'orders'
    | 'inventory'
    | 'tasks'
    | 'operations'
    | 'automation'
    | 'reports'
    | 'settings'
    | 'erp';
  erpSubModule?: ErpSubModuleId;
}

interface LauncherAppItem {
  id: string;
  label: string;
  target: ErpLauncherTarget;
  /** Optional toggle key matching ErpSubModuleId or module ID */
  toggleKey?: string;
}

interface LauncherCategory {
  id: string;
  title: string;
  accentClass: string;
  borderClass: string;
  apps: LauncherAppItem[];
}

const LAUNCHER_CATEGORIES: LauncherCategory[] = [
  {
    id: 'finance',
    title: 'TÀI CHÍNH',
    accentClass: 'text-teal-700 dark:text-teal-400',
    borderClass: 'border-teal-500/40',
    apps: [
      { id: 'gl_accounting', label: 'Kế toán', target: { tab: 'erp', erpSubModule: 'accounting_gl' }, toggleKey: 'accounting_gl' },
      { id: 'invoices', label: 'Hóa đơn', target: { tab: 'orders' } },
      { id: 'expenses_budget', label: 'Chi phí & Ngân sách', target: { tab: 'erp', erpSubModule: 'timesheet_budget' }, toggleKey: 'timesheet_budget' },
      { id: 'esign', label: 'Ký tên điện tử', target: { tab: 'operations' } },
      { id: 'pnl_sheet', label: 'Bảng tính & Lãi lỗ', target: { tab: 'reports' } },
      { id: 'esg_audit', label: 'Kiểm soát & Audit', target: { tab: 'settings' } },
    ],
  },
  {
    id: 'sales',
    title: 'BÁN HÀNG',
    accentClass: 'text-rose-600 dark:text-rose-400',
    borderClass: 'border-rose-500/40',
    apps: [
      { id: 'crm_leads', label: 'CRM', target: { tab: 'leads' } },
      { id: 'sales_orders', label: 'Bán hàng & Báo giá', target: { tab: 'orders' } },
      { id: 'subscriptions', label: 'Đăng ký định kỳ', target: { tab: 'operations' } },
      { id: 'pos_retail', label: 'POS Cửa hàng', target: { tab: 'pos' } },
      { id: 'pos_restaurant', label: 'POS Nhà hàng', target: { tab: 'erp', erpSubModule: 'pos_restaurant' }, toggleKey: 'pos_restaurant' },
      { id: 'rental', label: 'Cho thuê', target: { tab: 'erp', erpSubModule: 'rental' }, toggleKey: 'rental' },
    ],
  },
  {
    id: 'web',
    title: 'TRANG WEB',
    accentClass: 'text-sky-700 dark:text-sky-400',
    borderClass: 'border-sky-500/40',
    apps: [
      { id: 'web_builder', label: 'Cổng B2B & Deal Room', target: { tab: 'operations' } },
      { id: 'ecommerce', label: 'Thương mại điện tử', target: { tab: 'orders' } },
      { id: 'events', label: 'Sự kiện', target: { tab: 'erp', erpSubModule: 'events_surveys' }, toggleKey: 'events_surveys' },
      { id: 'sales_docs', label: 'Tài liệu & Catalogue', target: { tab: 'operations' } },
      { id: 'elearning', label: 'Học trực tuyến (LMS)', target: { tab: 'erp', erpSubModule: 'knowledge_lms' }, toggleKey: 'knowledge_lms' },
      { id: 'community_discuss', label: 'Diễn đàn nội bộ', target: { tab: 'erp', erpSubModule: 'discuss' }, toggleKey: 'discuss' },
    ],
  },
  {
    id: 'supply_chain',
    title: 'CHUỖI CUNG ỨNG',
    accentClass: 'text-indigo-700 dark:text-indigo-400',
    borderClass: 'border-indigo-500/40',
    apps: [
      { id: 'inventory', label: 'Tồn kho & Đa kho', target: { tab: 'inventory' } },
      { id: 'mrp', label: 'Sản xuất (MRP / BoM)', target: { tab: 'erp', erpSubModule: 'mrp_qc' }, toggleKey: 'mrp_qc' },
      { id: 'maintenance', label: 'Bảo dưỡng thiết bị', target: { tab: 'erp', erpSubModule: 'fleet' }, toggleKey: 'fleet' },
      { id: 'plm', label: 'Định mức & PLM', target: { tab: 'erp', erpSubModule: 'mrp_qc' }, toggleKey: 'mrp_qc' },
      { id: 'qc', label: 'Chất lượng (QC)', target: { tab: 'erp', erpSubModule: 'mrp_qc' }, toggleKey: 'mrp_qc' },
      { id: 'procurement', label: 'Mua hàng & RFQ', target: { tab: 'erp', erpSubModule: 'procurement_rfq' }, toggleKey: 'procurement_rfq' },
    ],
  },
  {
    id: 'hr',
    title: 'NHÂN SỰ',
    accentClass: 'text-slate-700 dark:text-slate-300',
    borderClass: 'border-slate-500/40',
    apps: [
      { id: 'employees', label: 'Nhân viên & Hợp đồng', target: { tab: 'erp', erpSubModule: 'hrm_suite' }, toggleKey: 'hrm_suite' },
      { id: 'payroll', label: 'Bảng lương & Hoa hồng', target: { tab: 'operations' } },
      { id: 'recruitment', label: 'Tuyển dụng', target: { tab: 'erp', erpSubModule: 'hrm_suite' }, toggleKey: 'hrm_suite' },
      { id: 'time_off', label: 'Ngày nghỉ phép', target: { tab: 'erp', erpSubModule: 'hrm_suite' }, toggleKey: 'hrm_suite' },
      { id: 'appraisal', label: 'Đánh giá 360°', target: { tab: 'erp', erpSubModule: 'hrm_suite' }, toggleKey: 'hrm_suite' },
      { id: 'fleet', label: 'Đội xe (Fleet)', target: { tab: 'erp', erpSubModule: 'fleet' }, toggleKey: 'fleet' },
    ],
  },
  {
    id: 'marketing',
    title: 'MARKETING',
    accentClass: 'text-orange-600 dark:text-orange-400',
    borderClass: 'border-orange-500/40',
    apps: [
      { id: 'social_mkt', label: 'Marketing trên MXH', target: { tab: 'automation' } },
      { id: 'email_mkt', label: 'Marketing qua Email', target: { tab: 'automation' } },
      { id: 'sms_zns', label: 'Zalo OA / SMS', target: { tab: 'inbox' } },
      { id: 'mkt_auto', label: 'Tự động hóa Marketing', target: { tab: 'automation' } },
      { id: 'omnichannel', label: 'Hộp thư Đa kênh', target: { tab: 'inbox' } },
      { id: 'surveys', label: 'Khảo sát', target: { tab: 'erp', erpSubModule: 'events_surveys' }, toggleKey: 'events_surveys' },
    ],
  },
  {
    id: 'services',
    title: 'DỊCH VỤ',
    accentClass: 'text-amber-700 dark:text-amber-400',
    borderClass: 'border-amber-500/40',
    apps: [
      { id: 'projects', label: 'Dự án & Công việc', target: { tab: 'tasks' } },
      { id: 'timesheets', label: 'Bảng chấm công dự án', target: { tab: 'erp', erpSubModule: 'timesheet_budget' }, toggleKey: 'timesheet_budget' },
      { id: 'planning', label: 'Kế hoạch & Mục tiêu', target: { tab: 'dashboard' } },
      { id: 'appointments', label: 'Lịch hẹn & Nhắc việc', target: { tab: 'tasks' } },
      { id: 'live_chat', label: 'Trò chuyện trực tiếp', target: { tab: 'inbox' } },
      { id: 'helpdesk', label: 'Hỗ trợ & Bảo hành', target: { tab: 'operations' } },
    ],
  },
  {
    id: 'productivity',
    title: 'NĂNG SUẤT',
    accentClass: 'text-purple-700 dark:text-purple-400',
    borderClass: 'border-purple-500/40',
    apps: [
      { id: 'ai_copilot', label: 'Trợ lý Phân tích AI', target: { tab: 'reports' } },
      { id: 'discuss', label: 'Thảo luận nội bộ', target: { tab: 'erp', erpSubModule: 'discuss' }, toggleKey: 'discuss' },
      { id: 'call_center', label: 'Tổng đài & SĐT khách', target: { tab: 'leads' } },
      { id: 'iot_barcode', label: 'Quét mã vạch / QR', target: { tab: 'inventory' } },
      { id: 'documents', label: 'Tài liệu bán hàng', target: { tab: 'operations' } },
      { id: 'knowledge', label: 'Kiến thức (Wiki)', target: { tab: 'erp', erpSubModule: 'knowledge_lms' }, toggleKey: 'knowledge_lms' },
    ],
  },
];

const PRESET_DEFINITIONS: Array<{
  id: ErpIndustryPreset;
  label: string;
  desc: string;
  disabledModules: ErpSubModuleId[];
}> = [
  {
    id: 'all',
    label: 'Toàn diện (Đầy đủ 11 phân hệ)',
    desc: 'Bật toàn bộ phân hệ quản trị ERP Doanh nghiệp.',
    disabledModules: [],
  },
  {
    id: 'retail_pos',
    label: 'Bán lẻ & Đại lý',
    desc: 'Tập trung Kế toán, Mua hàng, Nhân sự, Thảo luận, Wiki & Khảo sát.',
    disabledModules: ['mrp_qc', 'pos_restaurant', 'rental', 'timesheet_budget'],
  },
  {
    id: 'manufacturing',
    label: 'Sản xuất & Phân phối',
    desc: 'Ưu tiên MRP/BoM/QC, Kế toán kép, Mua hàng RFQ, Đội xe & Nhân sự.',
    disabledModules: ['pos_restaurant', 'rental'],
  },
  {
    id: 'fnb_restaurant',
    label: 'Nhà hàng / Quán Café (F&B)',
    desc: 'Tối ưu POS Nhà hàng, Mua hàng nguyên liệu, Kế toán, Nhân sự & Đào tạo.',
    disabledModules: ['rental', 'fleet', 'timesheet_budget'],
  },
  {
    id: 'service_agency',
    label: 'Dịch vụ & Dự án',
    desc: 'Tập trung Timesheet & Ngân sách, Cho thuê, Kế toán, Sự kiện & Wiki.',
    disabledModules: ['mrp_qc', 'pos_restaurant'],
  },
];

const ERP_MODULE_LABELS: Record<ErpSubModuleId, string> = {
  mrp_qc: 'Sản xuất (MRP / BoM) & Chất lượng (QC)',
  accounting_gl: 'Kế toán Tổng hợp Bút toán kép',
  procurement_rfq: 'Mua hàng Nâng cao (RFQ & Đối khớp 3 chiều)',
  hrm_suite: 'Nhân sự Toàn diện (HRM)',
  pos_restaurant: 'POS Nhà hàng / F&B',
  rental: 'Quản lý Cho thuê (Rental)',
  fleet: 'Quản lý Đội xe (Fleet)',
  timesheet_budget: 'Timesheet Dự án & Ngân sách',
  discuss: 'Thảo luận nội bộ (Discuss)',
  knowledge_lms: 'Kho Kiến thức (Wiki) & Đào tạo (LMS)',
  events_surveys: 'Sự kiện (Events) & Khảo sát',
};

interface ErpAppLauncherModalProps {
  open: boolean;
  onClose: () => void;
  onSelectTarget: (target: ErpLauncherTarget) => void;
  config: ErpModulesConfig;
  onConfigUpdated: (next: ErpModulesConfig) => void;
  canConfigure: boolean;
}

export const ErpAppLauncherModal: React.FC<ErpAppLauncherModalProps> = ({
  open,
  onClose,
  onSelectTarget,
  config,
  onConfigUpdated,
  canConfigure,
}) => {
  const [search, setSearch] = useState('');
  const [manageMode, setManageMode] = useState(false);
  const [draftPreset, setDraftPreset] = useState<ErpIndustryPreset>(config.preset);
  const [draftDisabled, setDraftDisabled] = useState<string[]>(config.disabledModules);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const disabledSet = useMemo(
    () => new Set(manageMode ? draftDisabled : config.disabledModules),
    [manageMode, draftDisabled, config.disabledModules]
  );

  if (!open) return null;

  const q = search.trim().toLowerCase();

  const handleToggleModule = (modId: string) => {
    setDraftDisabled((prev) =>
      prev.includes(modId) ? prev.filter((x) => x !== modId) : [...prev, modId]
    );
  };

  const handleApplyPreset = (presetId: ErpIndustryPreset) => {
    const def = PRESET_DEFINITIONS.find((p) => p.id === presetId);
    setDraftPreset(presetId);
    setDraftDisabled(def ? [...def.disabledModules] : []);
  };

  const handleSaveConfig = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await memberAuthFetch('/api/erp/modules-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preset: draftPreset,
          disabledModules: draftDisabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || 'Không thể lưu cấu hình phân hệ.');
        return;
      }
      onConfigUpdated(data.config);
      setManageMode(false);
      setFeedback('Đã lưu cấu hình gói phân hệ ERP.');
    } catch {
      setFeedback('Lỗi kết nối khi lưu cấu hình phân hệ.');
    } finally {
      setSaving(false);
    }
  };

  const openManageMode = () => {
    setDraftPreset(config.preset);
    setDraftDisabled([...config.disabledModules]);
    setFeedback(null);
    setManageMode(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Danh mục Ứng dụng ERP KOVA"
    >
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
              <Grid2x2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Hệ sinh thái Ứng dụng KOVA ERP
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                8 nhóm nghiệp vụ · 48 điểm truy cập · Chọn ứng dụng để mở trực tiếp
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!manageMode && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm nhanh ứng dụng..."
                  className="h-8.5 w-52 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            {canConfigure && (
              <button
                type="button"
                onClick={() => (manageMode ? setManageMode(false) : openManageMode())}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Settings2 className="h-3.5 w-3.5" />
                {manageMode ? 'Quay lại Danh mục' : 'Bật/Tắt Phân hệ'}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              aria-label="Đóng danh mục ứng dụng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {feedback && (
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            {feedback}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {manageMode ? (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Chọn nhanh cấu hình theo mô hình doanh nghiệp
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Các phân hệ bị tắt sẽ tạm ẩn khỏi thanh ERP để đội ngũ tập trung đúng nghiệp vụ (dữ liệu vẫn được giữ nguyên).
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                  {PRESET_DEFINITIONS.map((preset) => {
                    const active = draftPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPreset(preset.id)}
                        className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                            : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="text-xs font-semibold">{preset.label}</span>
                        <span
                          className={`mt-1 text-[11px] leading-relaxed ${
                            active
                              ? 'text-slate-300 dark:text-slate-600'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {preset.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Tùy chỉnh chi tiết 11 phân hệ ERP mở rộng
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleApplyPreset('all')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Bật lại tất cả
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {(Object.keys(ERP_MODULE_LABELS) as ErpSubModuleId[]).map((modId) => {
                    const enabled = !draftDisabled.includes(modId);
                    return (
                      <button
                        key={modId}
                        type="button"
                        onClick={() => handleToggleModule(modId)}
                        className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                          enabled
                            ? 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
                            : 'border-slate-200 bg-slate-50 opacity-65 dark:border-slate-800 dark:bg-slate-950'
                        }`}
                      >
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                          {ERP_MODULE_LABELS[modId]}
                        </span>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                            enabled
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white text-transparent dark:border-slate-700 dark:bg-slate-900'
                          }`}
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setManageMode(false)}
                  className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveConfig}
                  className="h-9 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  {saving ? 'Đang lưu...' : 'Lưu cấu hình phân hệ'}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {LAUNCHER_CATEGORIES.map((cat) => {
                const visibleApps = cat.apps.filter((app) => {
                  if (q && !app.label.toLowerCase().includes(q) && !cat.title.toLowerCase().includes(q)) {
                    return false;
                  }
                  return true;
                });

                return (
                  <div key={cat.id} className="min-w-0">
                    <div className={`border-b pb-2 ${cat.borderClass}`}>
                      <h3 className={`text-xs font-bold tracking-wider uppercase ${cat.accentClass}`}>
                        {cat.title}
                      </h3>
                    </div>
                    <ul className="mt-2.5 space-y-1">
                      {visibleApps.length === 0 ? (
                        <li className="py-1.5 text-xs text-slate-400">Không khớp từ khóa</li>
                      ) : (
                        visibleApps.map((app) => {
                          const isDisabled = Boolean(app.toggleKey && disabledSet.has(app.toggleKey));
                          return (
                            <li key={app.id}>
                              <button
                                type="button"
                                disabled={isDisabled}
                                onClick={() => {
                                  onSelectTarget(app.target);
                                  onClose();
                                }}
                                className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm transition-colors ${
                                  isDisabled
                                    ? 'cursor-not-allowed text-slate-400 line-through dark:text-slate-600'
                                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                                }`}
                              >
                                <span className="truncate">{app.label}</span>
                                {isDisabled && (
                                  <span className="ml-2 shrink-0 text-[10px] font-medium text-slate-400 no-underline">
                                    Đang ẩn
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })
                      )}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
