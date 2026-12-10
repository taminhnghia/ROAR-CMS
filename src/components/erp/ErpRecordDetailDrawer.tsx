import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Factory,
  FileSignature,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Printer,
  Scale,
  Send,
  ShieldCheck,
  ShoppingBag,
  Stamp,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ErpScheduledActivity,
  ErpSubModuleId,
  ErpSuiteState,
} from '../../types/erpTypes';
import { memberAuthFetch } from '../../utils/memberAuth';
import { safeReadApiJson } from '../../utils/safeApiJson';
import {
  printApprovalDocument,
  printESignDocument,
  printManufacturingOrderDocument,
  printPurchaseOrderDocument,
} from '../../utils/erpPrintDocuments';
import { ErpStagePipeline } from '../ui/CompactTabBar';

export type ErpDetailTarget =
  | { type: 'approval'; id: string }
  | { type: 'esign'; id: string }
  | { type: 'mo'; id: string }
  | { type: 'rfq'; id: string }
  | { type: 'maintenance'; id: string };

interface ErpRecordDetailDrawerProps {
  target: ErpDetailTarget | null;
  onClose: () => void;
  state: ErpSuiteState;
  onStateChange: (next: ErpSuiteState) => void;
  onNavigateModule: (sub: ErpSubModuleId) => void;
  isManager: boolean;
  currentUserName?: string;
}

const fmtVnd = (n: number) => `${Math.round(n || 0).toLocaleString('vi-VN')} đ`;

const ACTIVITY_TYPE_META: Record<
  ErpScheduledActivity['activityType'],
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  call: { label: 'Gọi điện', icon: Phone },
  email: { label: 'Gửi email', icon: Mail },
  meeting: { label: 'Cuộc họp', icon: Users },
  todo: { label: 'Việc cần làm', icon: ClipboardCheck },
};

function getDueTone(dueDate: string, status: 'open' | 'done'): { label: string; cls: string } {
  if (status === 'done') {
    return { label: 'Đã hoàn thành', cls: 'text-emerald-700 dark:text-emerald-400' };
  }
  const today = new Date().toISOString().slice(0, 10);
  if (dueDate < today) {
    return { label: 'Quá hạn', cls: 'text-rose-600 dark:text-rose-400 font-semibold' };
  }
  if (dueDate === today) {
    return { label: 'Hôm nay', cls: 'text-amber-600 dark:text-amber-400 font-semibold' };
  }
  return { label: `Hạn ${dueDate}`, cls: 'text-emerald-700 dark:text-emerald-400' };
}

export const ErpRecordDetailDrawer: React.FC<ErpRecordDetailDrawerProps> = ({
  target,
  onClose,
  state,
  onStateChange,
  onNavigateModule,
  isManager,
  currentUserName = 'Thành viên KOVA',
}) => {
  const [chatterTab, setChatterTab] = useState<'notes' | 'activities'>('notes');
  const [noteBody, setNoteBody] = useState('');
  const [isInternal, setIsInternal] = useState(true);
  const [actType, setActType] = useState<ErpScheduledActivity['activityType']>('todo');
  const [actSummary, setActSummary] = useState('');
  const [actDue, setActDue] = useState(
    new Date(Date.now() + 86400_000).toISOString().slice(0, 10)
  );
  const [actAssignee, setActAssignee] = useState(currentUserName);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!target) return;
    setNotice(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  if (!target) return null;

  const approval =
    target.type === 'approval'
      ? (state.approvals || []).find((a) => a.id === target.id)
      : undefined;
  const esignDoc =
    target.type === 'esign'
      ? (state.esignDocs || []).find((d) => d.id === target.id)
      : undefined;
  const mo =
    target.type === 'mo'
      ? (state.manufacturingOrders || []).find((m) => m.id === target.id)
      : undefined;
  const rfq =
    target.type === 'rfq' ? (state.rfqs || []).find((r) => r.id === target.id) : undefined;
  const maint =
    target.type === 'maintenance'
      ? (state.maintenanceRequests || []).find((m) => m.id === target.id)
      : undefined;

  if (!approval && !esignDoc && !mo && !rfq && !maint) return null;

  const moduleId: ErpSubModuleId =
    target.type === 'approval'
      ? 'approvals'
      : target.type === 'esign'
        ? 'esign'
        : target.type === 'mo'
          ? 'mrp_qc'
          : target.type === 'rfq'
            ? 'procurement_rfq'
            : 'maintenance';

  const recordId = target.id;
  const recordCode =
    approval?.code || esignDoc?.code || mo?.code || rfq?.code || maint?.code || recordId;
  const recordTitle =
    approval?.title ||
    esignDoc?.title ||
    (mo ? `${mo.productName} (${mo.productSku})` : '') ||
    (rfq ? `${rfq.itemName} (${rfq.requestedQty} ${rfq.unit})` : '') ||
    (maint ? `${maint.equipmentName} — ${maint.issueSummary}` : '');

  const linkedNotes = (state.recordNotes || []).filter(
    (n) => n.recordId === recordId || n.recordCode === recordCode
  );
  const linkedActivities = (state.scheduledActivities || []).filter(
    (a) => a.recordId === recordId || a.recordCode === recordCode
  );
  const openActivitiesCount = linkedActivities.filter((a) => a.status === 'open').length;

  const runAction = async (
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>,
    okMsg: string
  ): Promise<boolean> => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await memberAuthFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const { data, errorText } = await safeReadApiJson<{ state?: ErpSuiteState; error?: string }>(res);
      if (errorText || !res.ok) {
        setNotice({ type: 'err', text: errorText || 'Không thể thực hiện thao tác.' });
        return false;
      }
      if (data?.state) onStateChange(data.state);
      setNotice({ type: 'ok', text: okMsg });
      return true;
    } catch {
      setNotice({ type: 'err', text: 'Không thể kết nối máy chủ ERP.' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Smart Buttons (Cross-module counters + 1-click jump)
  const smartButtons: Array<{
    key: string;
    label: string;
    value: string | number;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }> = [];

  if (approval) {
    smartButtons.push({
      key: 'gl',
      label: 'Sổ cái Kế toán',
      value: approval.journalPosted ? approval.journalCode || '1' : '0',
      icon: Scale,
      onClick: () => {
        onClose();
        onNavigateModule('accounting_gl');
      },
    });
  }
  if (esignDoc) {
    const relatedAprCount = (state.approvals || []).filter((a) =>
      a.description.includes(esignDoc.code) || a.title.includes(esignDoc.title)
    ).length;
    smartButtons.push({
      key: 'apr',
      label: 'Phiếu Phê duyệt',
      value: relatedAprCount,
      icon: Stamp,
      onClick: () => {
        onClose();
        onNavigateModule('approvals');
      },
    });
  }
  if (mo) {
    const qcCount = (state.qcChecks || []).filter((q) => q.referenceCode === mo.code).length;
    smartButtons.push(
      {
        key: 'bom',
        label: 'Định mức BoM',
        value: 1,
        icon: Factory,
        onClick: () => {
          onClose();
          onNavigateModule('mrp_qc');
        },
      },
      {
        key: 'qc',
        label: 'Phiếu QC',
        value: qcCount,
        icon: ClipboardCheck,
        onClick: () => {
          onClose();
          onNavigateModule('mrp_qc');
        },
      },
      {
        key: 'gl',
        label: 'Bút toán Kế toán',
        value: mo.journalPosted ? 1 : 0,
        icon: Scale,
        onClick: () => {
          onClose();
          onNavigateModule('accounting_gl');
        },
      }
    );
  }
  if (rfq) {
    smartButtons.push(
      {
        key: 'quotes',
        label: 'Báo giá NCC',
        value: rfq.quotes.length,
        icon: ShoppingBag,
        onClick: () => {},
      },
      {
        key: 'apr',
        label: 'Phiếu duyệt PO',
        value: rfq.approvalCode || 0,
        icon: Stamp,
        onClick: () => {
          onClose();
          onNavigateModule('approvals');
        },
      },
      {
        key: 'gl',
        label: 'Bút toán Công nợ',
        value: rfq.journalCode || 0,
        icon: Scale,
        onClick: () => {
          onClose();
          onNavigateModule('accounting_gl');
        },
      }
    );
  }
  if (maint) {
    smartButtons.push(
      {
        key: 'apr',
        label: 'Phiếu duyệt chi',
        value: maint.approvalCode || 0,
        icon: Stamp,
        onClick: () => {
          onClose();
          onNavigateModule('approvals');
        },
      },
      {
        key: 'gl',
        label: 'Bút toán Chi phí',
        value: maint.journalCode || 0,
        icon: Scale,
        onClick: () => {
          onClose();
          onNavigateModule('accounting_gl');
        },
      }
    );
  }

  smartButtons.push({
    key: 'act',
    label: 'Lịch nhắc mở',
    value: openActivitiesCount,
    icon: CalendarClock,
    onClick: () => setChatterTab('activities'),
  });

  const handlePrint = () => {
    if (approval) printApprovalDocument(approval);
    else if (esignDoc) printESignDocument(esignDoc);
    else if (rfq) printPurchaseOrderDocument(rfq);
    else if (mo) {
      const bom = (state.boms || []).find((b) => b.id === mo.bomId);
      printManufacturingOrderDocument(mo, bom);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                {recordCode}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-slate-500">Hồ sơ chứng từ chi tiết</span>
            </div>
            <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-white leading-snug">
              {recordTitle}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {target.type !== 'maintenance' && (
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">In / PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng chi tiết chứng từ"
              className="flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {notice && (
            <div
              className={`rounded-lg border px-3.5 py-2 text-xs ${
                notice.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
              }`}
            >
              {notice.text}
            </div>
          )}

          {/* Smart Buttons Row */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {smartButtons.map((btn) => {
              const Icon = btn.icon;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={btn.onClick}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-left hover:border-slate-300 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-800 dark:bg-slate-950/60 dark:hover:bg-slate-800"
                >
                  <Icon className="h-4 w-4 text-slate-600 dark:text-slate-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-mono-num text-xs font-bold text-slate-900 dark:text-white truncate">
                      {btn.value}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{btn.label}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Stage Pipeline + Contextual Quick Actions */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950/40">
            {approval && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ErpStagePipeline
                    currentKey={approval.status}
                    steps={[
                      { key: 'pending_l1', label: 'Chờ Cấp 1' },
                      ...(approval.approverLevel2
                        ? [{ key: 'pending_l2', label: 'Chờ Cấp 2' }]
                        : []),
                      {
                        key: approval.status === 'rejected' ? 'rejected' : 'approved',
                        label: approval.status === 'rejected' ? 'Từ chối' : 'Đã duyệt',
                      },
                    ]}
                  />
                  {isManager &&
                    (approval.status === 'pending_l1' || approval.status === 'pending_l2') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            `/api/erp/approvals/${approval.id}`,
                            'PATCH',
                            { decision: 'approved', note: 'Phê duyệt từ màn hình chi tiết.' },
                            `Đã phê duyệt phiếu ${approval.code}.`
                          )
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Phê duyệt ngay
                      </button>
                    )}
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-slate-500">Người đề xuất:</span>{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {approval.requesterName}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Phòng ban:</span>{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {approval.department}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Giá trị:</span>{' '}
                    <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                      {fmtVnd(approval.amountVnd)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Hạn cần:</span>{' '}
                    <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                      {approval.neededByDate}
                    </span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {approval.description}
                </p>
              </>
            )}

            {esignDoc && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                      esignDoc.status === 'signed'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {esignDoc.status === 'signed' ? (
                      <>
                        <ShieldCheck className="h-4 w-4" />
                        Đã ký xác thực SHA-256
                      </>
                    ) : (
                      <>
                        <FileSignature className="h-4 w-4" />
                        Đang chờ ký điện tử
                      </>
                    )}
                  </span>
                  {esignDoc.status !== 'signed' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          `/api/erp/esign/${esignDoc.id}/send-approval`,
                          'POST',
                          {},
                          `Đã chuyển văn bản ${esignDoc.code} sang luồng Phê duyệt.`
                        )
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Trình Phê duyệt
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-slate-500">Đối tác:</span>{' '}
                    <span className="font-semibold">{esignDoc.counterpartyName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Người phát hành:</span>{' '}
                    <span className="font-semibold">{esignDoc.createdBy}</span>
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-slate-50 p-3 text-xs whitespace-pre-line text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  {esignDoc.content}
                </div>
                {esignDoc.verificationHash && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 font-mono-num text-[11px] text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300 break-all">
                    SHA-256: {esignDoc.verificationHash}
                  </div>
                )}
              </>
            )}

            {mo && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ErpStagePipeline
                    currentKey={mo.status}
                    steps={[
                      { key: 'draft', label: 'Nháp' },
                      { key: 'in_progress', label: 'Đang SX' },
                      { key: 'qc_pending', label: 'Chờ QC' },
                      { key: 'done', label: 'Hoàn thành' },
                    ]}
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          `/api/erp/manufacturing-orders/${mo.id}/duplicate`,
                          'POST',
                          {},
                          `Đã nhân bản lệnh ${mo.code} thành bản nháp mới.`
                        )
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Nhân bản
                    </button>
                    {mo.status !== 'done' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const next =
                            mo.status === 'draft'
                              ? 'in_progress'
                              : mo.status === 'in_progress'
                                ? 'qc_pending'
                                : 'done';
                          runAction(
                            `/api/erp/manufacturing-orders/${mo.id}`,
                            'PATCH',
                            {
                              status: next,
                              producedQty: next === 'done' ? mo.plannedQty : mo.producedQty,
                            },
                            `Đã chuyển lệnh ${mo.code} sang bước tiếp theo.`
                          );
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
                      >
                        Chuyển bước
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-slate-500">SL Kế hoạch / Đạt:</span>{' '}
                    <span className="font-mono-num font-bold">
                      {mo.plannedQty.toLocaleString('vi-VN')} / {mo.producedQty.toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Tổng giá thành:</span>{' '}
                    <span className="font-mono-num font-bold">{fmtVnd(mo.totalCostVnd)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Phụ trách:</span>{' '}
                    <span className="font-semibold">{mo.assignee}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Hạn hoàn thành:</span>{' '}
                    <span className="font-mono-num font-semibold">{mo.dueDate}</span>
                  </div>
                </div>
              </>
            )}

            {rfq && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ErpStagePipeline
                    currentKey={rfq.status}
                    steps={[
                      { key: 'comparing', label: 'So sánh' },
                      { key: 'po_issued', label: 'Đã lập PO' },
                      { key: 'received', label: 'Nhập kho' },
                      { key: 'matched_paid', label: 'Đã khớp' },
                    ]}
                  />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {fmtVnd(rfq.poQty * rfq.poUnitPriceVnd)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-slate-500">SKU / SL đặt:</span>{' '}
                    <span className="font-mono-num font-semibold">
                      {rfq.sku} · {rfq.poQty} {rfq.unit}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Đối khớp 3 chiều:</span>{' '}
                    <span className="font-semibold">
                      {rfq.threeWayStatus === 'matched'
                        ? 'Khớp 100%'
                        : rfq.threeWayStatus === 'discrepancy'
                          ? 'Chênh lệch'
                          : 'Chờ nhập & hóa đơn'}
                    </span>
                  </div>
                </div>
              </>
            )}

            {maint && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ErpStagePipeline
                    currentKey={maint.stage}
                    steps={[
                      { key: 'new', label: 'Mới tiếp nhận' },
                      { key: 'in_progress', label: 'Đang sửa chữa' },
                      { key: 'done', label: 'Hoàn tất' },
                    ]}
                  />
                  {maint.stage !== 'done' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          `/api/erp/maintenance/requests/${maint.id}`,
                          'PATCH',
                          { stage: maint.stage === 'new' ? 'in_progress' : 'done' },
                          `Đã cập nhật phiếu ${maint.code}.`
                        )
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      {maint.stage === 'new' ? 'Bắt đầu xử lý' : 'Hoàn tất & Ghi sổ'}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-slate-500">Kỹ thuật viên:</span>{' '}
                    <span className="font-semibold">{maint.technician}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Chi phí dự kiến:</span>{' '}
                    <span className="font-mono-num font-bold">{fmtVnd(maint.estimatedCostVnd)}</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Dedicated Record Chatter (Notes & Scheduled Activities) */}
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/40 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setChatterTab('notes')}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                    chatterTab === 'notes'
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Bình luận & Ghi chú ({linkedNotes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setChatterTab('activities')}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                    chatterTab === 'activities'
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Lịch nhắc việc ({openActivitiesCount})
                </button>
              </div>
            </div>

            {chatterTab === 'notes' ? (
              <div className="p-4 space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setIsInternal(true)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium cursor-pointer ${
                        isInternal
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Lock className="h-3 w-3" />
                      Ghi chú nội bộ
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsInternal(false)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium cursor-pointer ${
                        !isInternal
                          ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                          : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <MessageSquare className="h-3 w-3" />
                      Bình luận trao đổi
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder={
                      isInternal
                        ? 'Viết ghi chú nội bộ cho đồng nghiệp (VD: @Kế toán kiểm tra hóa đơn)...'
                        : 'Nhập bình luận cập nhật tiến độ chứng từ...'
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy || !noteBody.trim()}
                      onClick={async () => {
                        const ok = await runAction(
                          '/api/erp/chatter/notes',
                          'POST',
                          {
                            module: moduleId,
                            recordId,
                            recordCode,
                            body: noteBody.trim(),
                            isInternal,
                          },
                          'Đã lưu ghi chú vào lịch sử chứng từ.'
                        );
                        if (ok) setNoteBody('');
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
                    >
                      <Send className="h-3 w-3" />
                      Gửi ghi chú
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                  {linkedNotes.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-400">
                      Chưa có bình luận hoặc ghi chú nào trên chứng từ này.
                    </div>
                  ) : (
                    linkedNotes.map((n) => (
                      <div key={n.id} className="py-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {n.authorName}
                            </span>
                            {n.isInternal && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                Nội bộ
                              </span>
                            )}
                          </div>
                          <span className="font-mono-num text-[11px] text-slate-400">
                            {new Date(n.createdAt).toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-line text-slate-700 dark:text-slate-300">
                          {n.body}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                  <select
                    value={actType}
                    onChange={(e) =>
                      setActType(e.target.value as ErpScheduledActivity['activityType'])
                    }
                    className="h-8.5 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="todo">Việc cần làm</option>
                    <option value="call">Gọi điện trao đổi</option>
                    <option value="email">Gửi email</option>
                    <option value="meeting">Cuộc họp</option>
                  </select>
                  <input
                    type="date"
                    value={actDue}
                    onChange={(e) => setActDue(e.target.value)}
                    className="h-8.5 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    value={actAssignee}
                    onChange={(e) => setActAssignee(e.target.value)}
                    placeholder="Người phụ trách"
                    className="h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={actSummary}
                    onChange={(e) => setActSummary(e.target.value)}
                    placeholder="Nội dung nhắc việc (VD: Gọi đối tác xác nhận lịch ký)..."
                    className="h-8.5 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    disabled={busy || !actSummary.trim()}
                    onClick={async () => {
                      const ok = await runAction(
                        '/api/erp/chatter/activities',
                        'POST',
                        {
                          module: moduleId,
                          recordId,
                          recordCode,
                          activityType: actType,
                          summary: actSummary.trim(),
                          dueDate: actDue,
                          assigneeName: actAssignee.trim(),
                        },
                        'Đã đặt lịch nhắc việc trên chứng từ.'
                      );
                      if (ok) setActSummary('');
                    }}
                    className="inline-flex h-8.5 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
                  >
                    Đặt lịch
                  </button>
                </div>

                <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                  {linkedActivities.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-400">
                      Chưa có lịch nhắc việc nào được gắn vào chứng từ này.
                    </div>
                  ) : (
                    linkedActivities.map((act) => {
                      const meta = ACTIVITY_TYPE_META[act.activityType];
                      const Icon = meta.icon;
                      const due = getDueTone(act.dueDate, act.status);
                      return (
                        <div
                          key={act.id}
                          className="flex items-center justify-between gap-3 py-2.5 text-xs"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <Icon className="mt-0.5 h-3.5 w-3.5 text-slate-500 shrink-0" />
                            <div className="min-w-0">
                              <div
                                className={`font-medium ${
                                  act.status === 'done'
                                    ? 'line-through text-slate-400'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {act.summary}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                <span>{meta.label}</span>
                                <span>·</span>
                                <span>{act.assigneeName}</span>
                                <span>·</span>
                                <span className={due.cls}>{due.label}</span>
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                `/api/erp/chatter/activities/${act.id}`,
                                'PATCH',
                                { status: act.status === 'done' ? 'open' : 'done' },
                                act.status === 'done'
                                  ? 'Đã mở lại lịch nhắc việc.'
                                  : 'Đã đánh dấu hoàn tất lịch nhắc việc.'
                              )
                            }
                            className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer ${
                              act.status === 'done'
                                ? 'border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700'
                                : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {act.status === 'done' ? 'Mở lại' : 'Xong'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
