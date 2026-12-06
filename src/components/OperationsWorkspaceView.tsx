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

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {lang === 'vi'
              ? 'Trung tâm Vận hành & Quản trị Nội bộ'
              : 'Enterprise Operations & Internal Hub'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            {lang === 'vi'
              ? 'Quản lý dự án Kanban/Gantt, quy trình chuẩn hóa liên phòng ban SOP, cổng đề xuất nội bộ 2 cấp, mục tiêu OKR đồng bộ CRM, bảng tin, tài sản và bảng lương tổng hợp.'
              : 'Manage Kanban/Gantt delivery projects, SOP workflows, multi-level internal e-forms, CRM-synced OKRs, internal newsfeed, company assets, and monthly payroll.'}
          </p>
        </div>

        <div className="flex sm:inline-flex items-center gap-1 p-1 rounded-xl sm:rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar w-full sm:w-auto max-w-full">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  subTab === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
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
