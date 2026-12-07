import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CalendarDays,
  Car,
  Clock,
  Factory,
  Grid2x2,
  MessageSquare,
  RefreshCw,
  Scale,
  ShoppingBag,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  ErpModulesConfig,
  ErpSubModuleId,
  ErpSuiteState,
} from '../types/erpTypes';
import { memberAuthFetch } from '../utils/memberAuth';
import { ErpCoreModulesPanel } from './erp/ErpCoreModulesPanel';
import { ErpIndustryModulesPanel } from './erp/ErpIndustryModulesPanel';
import { ErpCollabModulesPanel } from './erp/ErpCollabModulesPanel';

interface ErpModuleTabDef {
  id: ErpSubModuleId;
  group: 'core' | 'industry' | 'collab';
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ERP_MODULES: ErpModuleTabDef[] = [
  {
    id: 'mrp_qc',
    group: 'core',
    label: 'Sản xuất (MRP) & QC',
    subtitle: 'Định mức BoM, lệnh sản xuất tự định khoản & kiểm định chất lượng',
    icon: Factory,
  },
  {
    id: 'accounting_gl',
    group: 'core',
    label: 'Kế toán Bút toán kép',
    subtitle: 'Hệ thống TK TT200/TT133, Sổ cái cân đối Nợ/Có & xuất Excel',
    icon: Scale,
  },
  {
    id: 'procurement_rfq',
    group: 'core',
    label: 'Mua hàng RFQ & 3 chiều',
    subtitle: 'So sánh báo giá nhiều NCC & đối khớp PO – Kho – Hóa đơn',
    icon: ShoppingBag,
  },
  {
    id: 'hrm_suite',
    group: 'core',
    label: 'Nhân sự (HRM)',
    subtitle: 'Nghỉ phép, hợp đồng lao động, tuyển dụng Kanban & đánh giá 360°',
    icon: Users,
  },
  {
    id: 'pos_restaurant',
    group: 'industry',
    label: 'POS Nhà hàng / F&B',
    subtitle: 'Sơ đồ bàn, gửi phiếu bếp, chuyển/gộp bàn & thanh toán ghi sổ',
    icon: UtensilsCrossed,
  },
  {
    id: 'rental',
    group: 'industry',
    label: 'Cho thuê (Rental)',
    subtitle: 'Đặt lịch tài sản chống trùng ngày, quản lý tiền cọc & bàn giao',
    icon: CalendarClock,
  },
  {
    id: 'fleet',
    group: 'industry',
    label: 'Đội xe (Fleet)',
    subtitle: 'Theo dõi biển số, hạn đăng kiểm/bảo hiểm & chi phí xăng dầu',
    icon: Car,
  },
  {
    id: 'timesheet_budget',
    group: 'industry',
    label: 'Timesheet & Ngân sách',
    subtitle: 'Chấm công giờ dự án Billable & cảnh báo vượt ngân sách phòng ban',
    icon: Clock,
  },
  {
    id: 'discuss',
    group: 'collab',
    label: 'Thảo luận nội bộ',
    subtitle: 'Kênh chat phòng ban, đính kèm mã chứng từ & @nhắc đồng nghiệp',
    icon: MessageSquare,
  },
  {
    id: 'knowledge_lms',
    group: 'collab',
    label: 'Kiến thức & Đào tạo',
    subtitle: 'Kho tài liệu SOP nội bộ & khóa học eLearning chấm điểm trắc nghiệm',
    icon: BookOpen,
  },
  {
    id: 'events_surveys',
    group: 'collab',
    label: 'Sự kiện & Khảo sát',
    subtitle: 'Quản lý khách mời, check-in vé QR 1 chạm & thống kê khảo sát',
    icon: CalendarDays,
  },
];

interface ErpSuiteWorkspaceViewProps {
  activeSubModule: ErpSubModuleId;
  onSelectSubModule: (sub: ErpSubModuleId) => void;
  modulesConfig: ErpModulesConfig;
  onOpenAppLauncher: () => void;
  isManager: boolean;
}

export const ErpSuiteWorkspaceView: React.FC<ErpSuiteWorkspaceViewProps> = ({
  activeSubModule,
  onSelectSubModule,
  modulesConfig,
  onOpenAppLauncher,
  isManager,
}) => {
  const [state, setState] = useState<ErpSuiteState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await memberAuthFetch('/api/erp/state');
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Không tải được dữ liệu Trung tâm ERP.');
        return;
      }
      setState(data.state);
    } catch {
      setError('Không thể kết nối máy chủ ERP.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const disabledSet = useMemo(
    () => new Set(modulesConfig.disabledModules || []),
    [modulesConfig.disabledModules]
  );

  const visibleModules = useMemo(() => {
    const filtered = ERP_MODULES.filter((m) => !disabledSet.has(m.id));
    return filtered.length > 0 ? filtered : ERP_MODULES;
  }, [disabledSet]);

  const effectiveActive: ErpSubModuleId = visibleModules.some((m) => m.id === activeSubModule)
    ? activeSubModule
    : visibleModules[0].id;

  const activeDef = ERP_MODULES.find((m) => m.id === effectiveActive) || ERP_MODULES[0];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Trung tâm ERP Doanh nghiệp KOVA ·{' '}
            {activeDef.group === 'core'
              ? 'Phân hệ Lõi doanh nghiệp'
              : activeDef.group === 'industry'
                ? 'Phân hệ Theo ngành'
                : 'Cộng tác & Chuyển đổi số'}
          </div>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {activeDef.label}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {activeDef.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadState}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={onOpenAppLauncher}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            <Grid2x2 className="h-3.5 w-3.5" />
            Danh mục Ứng dụng (8 nhóm)
          </button>
        </div>
      </div>

      {/* Horizontal Module Bar */}
      <div className="flex flex-wrap gap-1.5">
        {visibleModules.map((mod) => {
          const Icon = mod.icon;
          const active = mod.id === effectiveActive;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => onSelectSubModule(mod.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{mod.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading && !state ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Đang tải dữ liệu Trung tâm ERP...
        </div>
      ) : error ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      ) : state ? (
        <>
          {(effectiveActive === 'mrp_qc' ||
            effectiveActive === 'accounting_gl' ||
            effectiveActive === 'procurement_rfq' ||
            effectiveActive === 'hrm_suite') && (
            <ErpCoreModulesPanel
              activeSubModule={effectiveActive}
              state={state}
              onStateChange={setState}
              isManager={isManager}
            />
          )}

          {(effectiveActive === 'pos_restaurant' ||
            effectiveActive === 'rental' ||
            effectiveActive === 'fleet' ||
            effectiveActive === 'timesheet_budget') && (
            <ErpIndustryModulesPanel
              activeSubModule={effectiveActive}
              state={state}
              onStateChange={setState}
              isManager={isManager}
            />
          )}

          {(effectiveActive === 'discuss' ||
            effectiveActive === 'knowledge_lms' ||
            effectiveActive === 'events_surveys') && (
            <ErpCollabModulesPanel
              activeSubModule={effectiveActive}
              state={state}
              onStateChange={setState}
              isManager={isManager}
            />
          )}
        </>
      ) : null}
    </div>
  );
};

export default ErpSuiteWorkspaceView;
