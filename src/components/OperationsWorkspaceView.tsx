import React, { useState } from 'react';
import {
  ClipboardCheck,
  FolderKanban,
  GitBranch,
  Megaphone,
  Target,
} from 'lucide-react';
import type { Language, Lead, Order, UserRole } from '../types';
import { ProjectWorkspacePanel } from './ProjectWorkspacePanel';
import { SopWorkflowPanel } from './SopWorkflowPanel';
import { InternalRequestsPanel } from './InternalRequestsPanel';
import { OkrGoalTreePanel } from './OkrGoalTreePanel';
import { InsideAssetPanel } from './InsideAssetPanel';

interface OperationsWorkspaceViewProps {
  lang: Language;
  actorName: string;
  effectiveRole: UserRole;
  leads: Lead[];
  orders: Order[];
}

type OpsSubTab = 'projects' | 'sop' | 'requests' | 'okr' | 'inside_assets';

export const OperationsWorkspaceView: React.FC<OperationsWorkspaceViewProps> = ({
  lang,
  actorName,
  effectiveRole,
  leads,
  orders,
}) => {
  const [subTab, setSubTab] = useState<OpsSubTab>('projects');

  const tabs: Array<{
    id: OpsSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'projects',
      label: lang === 'vi' ? 'Dự án & Gantt' : 'Projects & Gantt',
      icon: FolderKanban,
    },
    {
      id: 'sop',
      label: lang === 'vi' ? 'Quy trình SOP' : 'SOP Workflows',
      icon: GitBranch,
    },
    {
      id: 'requests',
      label: lang === 'vi' ? 'Đề xuất Nội bộ' : 'Internal Requests',
      icon: ClipboardCheck,
    },
    {
      id: 'okr',
      label: lang === 'vi' ? 'Mục tiêu OKR & KPI' : 'OKR & KPI Tree',
      icon: Target,
    },
    {
      id: 'inside_assets',
      label: lang === 'vi' ? 'Bảng tin & Tài sản' : 'Newsfeed & Assets',
      icon: Megaphone,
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
              ? 'Quản lý dự án Kanban/Gantt, quy trình chuẩn hóa liên phòng ban SOP, cổng đề xuất nội bộ 2 cấp, mục tiêu OKR đồng bộ CRM, bảng tin công ty và sổ tài sản cấp phát.'
              : 'Manage Kanban/Gantt delivery projects, SOP workflows, multi-level internal e-forms, CRM-synced OKRs, internal newsfeed, and company assets.'}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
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
    </div>
  );
};
