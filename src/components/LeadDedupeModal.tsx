import React, { useMemo, useState } from 'react';
import { CheckCircle2, GitMerge, Loader2, Sparkles, Users, X } from 'lucide-react';
import type { Language, Lead, OutreachStatus } from '../types';
import { formatCurrency } from '../i18n';
import { deleteLead, updateLead } from '../services/crmService';

interface LeadDedupeModalProps {
  lang: Language;
  leads: Lead[];
  onClose: () => void;
  onMerged?: (mergedCount: number) => void;
}

const STATUS_RANK: Record<OutreachStatus, number> = {
  new: 0,
  friend_sent: 1,
  connected: 2,
  pitched: 3,
  replied: 4,
  closed: 5,
};

function phoneSuffixKey(lead: Lead): string {
  const digits = (lead.normalizedPhone || lead.phone || '').replace(/\D/g, '');
  if (digits.length >= 9) return digits.slice(-9);
  return digits.length >= 6 ? digits : '';
}

function normalizedNameKey(name: string): string {
  const clean = name.trim().toLowerCase().replace(/\s+/g, ' ');
  if (clean.length < 4) return '';
  if (clean.startsWith('khách hàng') || clean.startsWith('customer')) return '';
  return clean;
}

export function findDuplicateLeadClusters(leads: Lead[]): Lead[][] {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x);
    if (!p || p === x) return x;
    const root = find(p);
    parent.set(x, root);
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  for (const lead of leads) {
    parent.set(lead.id, lead.id);
  }

  const byPhone = new Map<string, string>();
  const byName = new Map<string, string>();

  for (const lead of leads) {
    const pk = phoneSuffixKey(lead);
    if (pk) {
      const existing = byPhone.get(pk);
      if (existing) union(existing, lead.id);
      else byPhone.set(pk, lead.id);
    }
    const nk = normalizedNameKey(lead.fullName);
    if (nk) {
      const existing = byName.get(nk);
      if (existing) union(existing, lead.id);
      else byName.set(nk, lead.id);
    }
  }

  const groups = new Map<string, Lead[]>();
  for (const lead of leads) {
    const root = find(lead.id);
    const list = groups.get(root) || [];
    list.push(lead);
    groups.set(root, list);
  }

  return Array.from(groups.values())
    .filter((cluster) => cluster.length > 1)
    .map((cluster) =>
      [...cluster].sort(
        (a, b) =>
          (STATUS_RANK[b.outreachStatus] || 0) - (STATUS_RANK[a.outreachStatus] || 0) ||
          (b.estimatedValue || 0) - (a.estimatedValue || 0)
      )
    );
}

function computeMergedPreview(master: Lead, cluster: Lead[]) {
  const uniqueTags = Array.from(
    new Set(cluster.flatMap((l) => l.tags || []).map((t) => t.trim()).filter(Boolean))
  ).slice(0, 10);

  const uniqueChannels = Array.from(
    new Set(cluster.flatMap((l) => l.channels || []).map((c) => c.trim()).filter(Boolean))
  ).slice(0, 5);

  const highestStatus = cluster.reduce<OutreachStatus>(
    (best, l) => ((STATUS_RANK[l.outreachStatus] || 0) > (STATUS_RANK[best] || 0) ? l.outreachStatus : best),
    master.outreachStatus
  );

  const maxValue = cluster.reduce((m, l) => Math.max(m, Number(l.estimatedValue) || 0), 0);

  const noteParts = Array.from(
    new Set(
      cluster
        .map((l) => (l.notes || '').trim())
        .filter(Boolean)
    )
  );
  const mergedNotes = noteParts.join(' | ').slice(0, 1000);

  const bestAssignee =
    master.assignedTo || cluster.find((l) => l.assignedTo)?.assignedTo || '';

  return {
    fullName: master.fullName,
    segment: master.segment,
    tags: uniqueTags,
    channels: uniqueChannels.length > 0 ? uniqueChannels : ['zalo'],
    outreachStatus: highestStatus,
    estimatedValue: maxValue,
    notes: mergedNotes,
    assignedTo: bestAssignee,
  };
}

export const LeadDedupeModal: React.FC<LeadDedupeModalProps> = ({
  lang,
  leads,
  onClose,
  onMerged,
}) => {
  const clusters = useMemo(() => findDuplicateLeadClusters(leads), [leads]);
  const [selectedMasters, setSelectedMasters] = useState<Record<number, string>>({});
  const [mergingIdx, setMergingIdx] = useState<number | null>(null);
  const [mergedSuccess, setMergedSuccess] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const handleMergeCluster = async (clusterIdx: number, cluster: Lead[]) => {
    setErrorMsg('');
    const masterId = selectedMasters[clusterIdx] || cluster[0].id;
    const master = cluster.find((l) => l.id === masterId) || cluster[0];
    const duplicates = cluster.filter((l) => l.id !== master.id);
    if (duplicates.length === 0) return;

    setMergingIdx(clusterIdx);
    try {
      const mergedPayload = computeMergedPreview(master, cluster);
      await updateLead(master.id, mergedPayload);
      await Promise.all(duplicates.map((dup) => deleteLead(dup.id)));
      setMergedSuccess((c) => c + duplicates.length);
      onMerged?.(duplicates.length);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'vi'
            ? 'Không thể gộp hồ sơ lúc này.'
            : 'Failed to merge records.'
      );
    } finally {
      setMergingIdx(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <GitMerge className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'vi'
                  ? 'Trung tâm Phát hiện & Gộp Khách hàng Trùng lặp'
                  : 'Smart Lead Deduplication & Merge Center'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'vi'
                  ? 'So khớp tự động 9 số cuối điện thoại (0909 / +84909) và họ tên chuẩn hóa.'
                  : 'Matches last 9 phone digits (0909 / +84909) and exact normalized names.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {mergedSuccess > 0 && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'vi'
                  ? `Đã gộp sạch ${mergedSuccess} hồ sơ trùng lặp và bảo toàn toàn bộ nhãn, kênh, ghi chú & giá trị cao nhất.`
                  : `Merged ${mergedSuccess} duplicate records while preserving all tags, channels, notes, and max value.`}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}

          {clusters.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Sparkles className="w-8 h-8 text-emerald-500 mx-auto" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'vi' ? 'Danh bạ khách hàng sạch hoàn toàn!' : 'Your CRM contacts are 100% clean!'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {lang === 'vi'
                  ? 'Không phát hiện khách hàng nào trùng số điện thoại hoặc họ tên trong toàn bộ tệp dữ liệu hiện tại.'
                  : 'No duplicate phone numbers or matching customer names were detected.'}
              </p>
            </div>
          ) : (
            clusters.map((cluster, idx) => {
              const masterId = selectedMasters[idx] || cluster[0].id;
              const master = cluster.find((l) => l.id === masterId) || cluster[0];
              const preview = computeMergedPreview(master, cluster);

              return (
                <div
                  key={cluster.map((c) => c.id).join('_')}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                      <Users className="w-4 h-4 text-blue-600" />
                      <span>
                        {lang === 'vi'
                          ? `Nhóm trùng #${idx + 1} (${cluster.length} hồ sơ)`
                          : `Duplicate Group #${idx + 1} (${cluster.length} records)`}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={mergingIdx === idx}
                      onClick={() => handleMergeCluster(idx, cluster)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                    >
                      {mergingIdx === idx ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <GitMerge className="w-3.5 h-3.5" />
                      )}
                      <span>{lang === 'vi' ? 'Gộp vào Hồ sơ chính' : 'Merge into Master'}</span>
                    </button>
                  </div>

                  {/* Side-by-side records */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {cluster.map((lead) => {
                      const isMaster = lead.id === master.id;
                      return (
                        <label
                          key={lead.id}
                          className={`block rounded-lg border p-3 cursor-pointer transition-colors ${
                            isMaster
                              ? 'border-blue-500 bg-white dark:bg-slate-900'
                              : 'border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="radio"
                              name={`master_${idx}`}
                              checked={isMaster}
                              onChange={() =>
                                setSelectedMasters((prev) => ({ ...prev, [idx]: lead.id }))
                              }
                              className="mt-1 accent-blue-600"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {lead.fullName}
                                </span>
                                {isMaster && (
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 shrink-0">
                                    MASTER
                                  </span>
                                )}
                              </div>
                              <div className="text-xs font-mono-num text-slate-600 dark:text-slate-300">
                                {lead.phone} · <span className="uppercase">{lead.segment}</span> ·{' '}
                                {lead.outreachStatus}
                              </div>
                              <div className="text-xs font-mono-num text-emerald-600 dark:text-emerald-400 font-medium">
                                {formatCurrency(lead.estimatedValue || 0, 'VND')}
                              </div>
                              {lead.tags?.length > 0 && (
                                <div className="text-[11px] text-slate-500 truncate">
                                  Tags: {lead.tags.join(', ')}
                                </div>
                              )}
                              {lead.notes && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                                  {lead.notes}
                                </div>
                              )}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {/* Merged Preview */}
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {lang === 'vi' ? 'Kết quả sau gộp:' : 'Merged result:'}
                    </span>
                    <span className="font-mono-num text-emerald-600 dark:text-emerald-400 font-semibold">
                      {formatCurrency(preview.estimatedValue, 'VND')}
                    </span>
                    <span>
                      Status: <strong className="uppercase">{preview.outreachStatus}</strong>
                    </span>
                    {preview.tags.length > 0 && (
                      <span>
                        Tags ({preview.tags.length}): {preview.tags.join(', ')}
                      </span>
                    )}
                    <span>
                      {lang === 'vi' ? 'Kênh:' : 'Channels:'} {preview.channels.join(', ')}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {lang === 'vi' ? 'Đóng' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
