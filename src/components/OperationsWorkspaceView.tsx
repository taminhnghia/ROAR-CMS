import React, { useEffect, useState } from 'react';
import {
  Banknote,
  ClipboardCheck,
  FolderKanban,
  GitBranch,
  Megaphone,
  MonitorCog,
  QrCode,
  Receipt,
  Target,
  Users,
  Wallet,
} from 'lucide-react';
import type { Language, Lead, MonthlyTargetConfig, Order, UserRole } from '../types';
import {
  consumePendingSubTab,
  QUICK_JUMP_EVENT,
  type QuickJumpTarget,
} from '../utils/quickJump';
import { ProjectWorkspacePanel } from './ProjectWorkspacePanel';
import { SopWorkflowPanel } from './SopWorkflowPanel';
import { InternalRequestsPanel } from './InternalRequestsPanel';
import { OkrGoalTreePanel } from './OkrGoalTreePanel';
import { InsideAssetPanel } from './InsideAssetPanel';
import { PayrollEnginePanel } from './PayrollEnginePanel';
import { SalesSquadsPanel } from './SalesSquadsPanel';
import { FixedAssetsPanel } from './FixedAssetsPanel';
import { StaffAdvancesPanel } from './StaffAdvancesPanel';
import { QrAttendancePanel } from './QrAttendancePanel';
import { PettyCashApprovalPanel } from './PettyCashApprovalPanel';
import { CompactTabBar, MobileModulePicker, type MobilePickerGroup } from './ui/CompactTabBar';

interface OperationsWorkspaceViewProps {
  lang: Language;
  actorName: string;
  effectiveRole: UserRole;
  leads: Lead[];
  orders: Order[];
  targetConfig?: MonthlyTargetConfig;
  onOpenCheckinPreview?: (token: string) => void;
}

type OpsSubTab =
  | 'projects'
  | 'squads'
  | 'sop'
  | 'requests'
  | 'okr'
  | 'inside_assets'
  | 'fixed_assets'
  | 'staff_advances'
  | 'expense_claims'
  | 'qr_attendance'
  | 'payroll';

export const OperationsWorkspaceView: React.FC<OperationsWorkspaceViewProps> = ({
  lang,
  actorName,
  effectiveRole,
  leads,
  orders,
  targetConfig,
  onOpenCheckinPreview,
}) => {
  const [subTab, setSubTab] = useState<OpsSubTab>('projects');

  useEffect(() => {
    const applySub = (sub?: string) => {
      if (!sub) return;
      const valid = new Set([
        'projects',
        'squads',
        'sop',
        'requests',
        'okr',
        'inside_assets',
        'fixed_assets',
        'staff_advances',
        'expense_claims',
        'qr_attendance',
        'payroll',
      ]);
      if (valid.has(sub)) {
        setSubTab(sub as OpsSubTab);
      }
    };
    const pending = consumePendingSubTab('operations');
    if (pending?.subTab) applySub(pending.subTab);
    const onJump = (e: Event) => {
      const detail = (e as CustomEvent<QuickJumpTarget>).detail;
      if (detail?.tab === 'operations' && detail.subTab) {
        applySub(detail.subTab);
      }
    };
    window.addEventListener(QUICK_JUMP_EVENT, onJump);
    return () => window.removeEventListener(QUICK_JUMP_EVENT, onJump);
  }, []);

  const tabs: Array<{
    id: OpsSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'projects',
      label: lang === 'vi' ? 'Dự án & Tiến độ' : 'Projects & Gantt',
      icon: FolderKanban,
    },
    {
      id: 'squads',
      label: lang === 'vi' ? 'Phân đội kinh doanh' : 'Sales Squads',
      icon: Users,
    },
    {
      id: 'sop',
      label: lang === 'vi' ? 'Quy trình chuẩn' : 'SOP Workflows',
      icon: GitBranch,
    },
    {
      id: 'requests',
      label: lang === 'vi' ? 'Đề xuất Nội bộ' : 'Internal Requests',
      icon: ClipboardCheck,
    },
    {
      id: 'okr',
      label: lang === 'vi' ? 'Mục tiêu & Chỉ số' : 'OKR & KPI Tree',
      icon: Target,
    },
    {
      id: 'inside_assets',
      label: lang === 'vi' ? 'Bảng tin & Tài sản' : 'Newsfeed & Assets',
      icon: Megaphone,
    },
    {
      id: 'fixed_assets',
      label: lang === 'vi' ? 'Tài sản cố định & Bảo trì' : 'Fixed Assets & Maintenance',
      icon: MonitorCog,
    },
    {
      id: 'staff_advances',
      label: lang === 'vi' ? 'Tạm ứng & Hoàn ứng' : 'Staff Advances',
      icon: Banknote,
    },
    {
      id: 'expense_claims',
      label: 'Duyệt chi & Chứng từ',
      icon: Receipt,
    },
    {
      id: 'qr_attendance',
      label: lang === 'vi' ? 'Chấm công QR động' : 'QR Attendance',
      icon: QrCode,
    },
    {
      id: 'payroll',
      label: lang === 'vi' ? 'Bảng lương & Phiếu lương' : 'Payroll & Payslips',
      icon: Wallet,
    },
  ];

  const activeTabDef = tabs.find((t) => t.id === subTab) || tabs[0];

  const opsGroups: Array<{
    key: 'delivery' | 'assets' | 'finance_hr';
    label: string;
    ids: OpsSubTab[];
  }> = [
    {
      key: 'delivery',
      label: lang === 'vi' ? 'Dự án & Kinh doanh' : 'Projects & Sales',
      ids: ['projects', 'squads', 'okr', 'sop'],
    },
    {
      key: 'assets',
      label: lang === 'vi' ? 'Đề xuất & Tài sản' : 'Requests & Assets',
      ids: ['requests', 'inside_assets', 'fixed_assets'],
    },
    {
      key: 'finance_hr',
      label: lang === 'vi' ? 'Tài chính & Nhân sự' : 'Finance & HR',
      ids: ['staff_advances', 'expense_claims', 'qr_attendance', 'payroll'],
    },
  ];

  const activeOpsGroup =
    opsGroups.find((g) => g.ids.includes(subTab)) || opsGroups[0];
  const visibleGroupTabs = tabs.filter((t) => activeOpsGroup.ids.includes(t.id));

  const mobilePickerGroups: Array<MobilePickerGroup<OpsSubTab>> = opsGroups.map((g) => ({
    key: g.key,
    label: g.label,
    items: tabs
      .filter((t) => g.ids.includes(t.id))
      .map((t) => ({ id: t.id, label: t.label, icon: t.icon })),
  }));

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="space-y-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Trung tâm Vận hành & Quản trị Nội bộ'
              : 'Enterprise Operations & Internal Hub'}
          </h1>
          <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-3xl">
            {lang === 'vi'
              ? 'Quản lý dự án Kanban/Gantt, quy trình chuẩn hóa liên phòng ban SOP, cổng đề xuất nội bộ 2 cấp, mục tiêu OKR đồng bộ CRM, bảng tin, tài sản và bảng lương tổng hợp.'
              : 'Manage Kanban/Gantt delivery projects, SOP workflows, multi-level internal e-forms, CRM-synced OKRs, internal newsfeed, company assets, and monthly payroll.'}
          </p>
        </div>

        {/* Mobile: Sleek single-row module picker with Native Bottom Sheet */}
        <MobileModulePicker
          activeId={subTab}
          activeLabel={activeTabDef.label}
          activeGroupLabel={activeOpsGroup.label}
          activeIcon={activeTabDef.icon}
          groups={mobilePickerGroups}
          onSelect={setSubTab}
          title={lang === 'vi' ? 'Chọn phân hệ Vận hành' : 'Switch Operations Module'}
          triggerHint={lang === 'vi' ? 'Phân hệ' : 'Switch'}
        />

        {/* Desktop: Clean 2-zone compact bar (3 department segments + 3-4 underline tabs, zero overflow clutter) */}
        <div className="hidden md:block space-y-2">
          <div className="inline-flex items-center gap-0.5 rounded-xl bg-slate-100/90 p-1 border border-slate-200/80 dark:border-slate-800 dark:bg-slate-900">
            {opsGroups.map((g) => {
              const active = g.key === activeOpsGroup.key;
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => {
                    if (!g.ids.includes(subTab)) {
                      setSubTab(g.ids[0]);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>

          <CompactTabBar
            variant="underline"
            activeId={subTab}
            onChange={setSubTab}
            items={visibleGroupTabs.map((t) => ({
              id: t.id,
              label: t.label,
              icon: t.icon,
            }))}
          />
        </div>
      </div>

      {subTab === 'projects' && (
        <ProjectWorkspacePanel
          lang={lang}
          actorName={actorName}
          effectiveRole={effectiveRole}
          leads={leads}
          orders={orders}
        />
      )}

      {subTab === 'squads' && (
        <SalesSquadsPanel
          lang={lang}
          effectiveRole={effectiveRole}
          leads={leads}
          orders={orders}
        />
      )}

      {subTab === 'sop' && (
        <SopWorkflowPanel lang={lang} actorName={actorName} effectiveRole={effectiveRole} />
      )}

      {subTab === 'requests' && (
        <InternalRequestsPanel lang={lang} actorName={actorName} effectiveRole={effectiveRole} />
      )}

      {subTab === 'okr' && (
        <OkrGoalTreePanel
          lang={lang}
          actorName={actorName}
          effectiveRole={effectiveRole}
          leads={leads}
          orders={orders}
        />
      )}

      {subTab === 'inside_assets' && (
        <InsideAssetPanel lang={lang} actorName={actorName} effectiveRole={effectiveRole} />
      )}

      {subTab === 'fixed_assets' && (
        <FixedAssetsPanel lang={lang} actorName={actorName} />
      )}

      {subTab === 'staff_advances' && (
        <StaffAdvancesPanel lang={lang} actorName={actorName} />
      )}

      {subTab === 'expense_claims' && (
        <PettyCashApprovalPanel actorName={actorName} effectiveRole={effectiveRole} />
      )}

      {subTab === 'qr_attendance' && (
        <QrAttendancePanel
          lang={lang}
          actorName={actorName}
          onJumpToPayroll={() => setSubTab('payroll')}
          onOpenCheckinPreview={onOpenCheckinPreview}
        />
      )}

      {subTab === 'payroll' && (
        <PayrollEnginePanel
          lang={lang}
          orders={orders}
          targetConfig={targetConfig}
          currentUserName={actorName}
        />
      )}
    </div>
  );
};
