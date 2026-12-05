import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileSpreadsheet,
  MessageCircle,
  Printer,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, Order, SalesReturnRecord } from '../types';
import { getSocialLookupUrls } from '../utils/phoneUtils';
import { numberToVietnameseMoneyWords } from '../utils/vietnameseMoneyWords';

interface DebtStatementPanelProps {
  lang: Language;
  orders: Order[];
}

export const DebtStatementPanel: React.FC<DebtStatementPanelProps> = ({ lang, orders }) => {
  const isVi = lang === 'vi';
  const [returnsList, setReturnsList] = useState<SalesReturnRecord[]>([]);
  const [selectedCustomerKey, setSelectedCustomerKey] = useState('');
  const [statementMonth, setStatementMonth] = useState(new Date().toISOString().slice(0, 7));
  const [reminderTone, setReminderTone] = useState<'7d' | '15d' | '30d'>('7d');
  const [copiedMsg, setCopiedMsg] = useState(false);

  useEffect(() => {
    fetch('/api/returns')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setReturnsList(d.items as SalesReturnRecord[]);
      })
      .catch(() => {});
  }, []);

  // Build unique customer directory from Orders
  const customers = useMemo(() => {
    const map = new Map<string, { key: string; name: string; phone: string; unpaidVnd: number }>();
    for (const o of orders) {
      if (o.orderStatus === 'cancelled') continue;
      const phoneKey = (o.customerPhone || o.customerName).replace(/\s+/g, '');
      const prev = map.get(phoneKey) || {
        key: phoneKey,
        name: o.customerName,
        phone: o.customerPhone,
        unpaidVnd: 0,
      };
      if (o.paymentStatus === 'unpaid' && o.currency === 'VND') {
        prev.unpaidVnd += o.amount;
      }
      map.set(phoneKey, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.unpaidVnd - a.unpaidVnd);
  }, [orders]);

  useEffect(() => {
    if (!selectedCustomerKey && customers.length > 0) {
      setSelectedCustomerKey(customers[0].key);
    }
  }, [customers, selectedCustomerKey]);

  const activeCustomer = customers.find((c) => c.key === selectedCustomerKey) || null;

  const statementData = useMemo(() => {
    if (!activeCustomer) {
      return {
        entries: [] as Array<{
          date: string;
          code: string;
          desc: string;
          debitVnd: number;
          creditVnd: number;
        }>,
        totalBuyVnd: 0,
        totalPaidVnd: 0,
        totalReturnedVnd: 0,
        closingDebtVnd: 0,
      };
    }

    const entries: Array<{
      date: string;
      code: string;
      desc: string;
      debitVnd: number;
      creditVnd: number;
    }> = [];

    let totalBuyVnd = 0;
    let totalPaidVnd = 0;
    let totalReturnedVnd = 0;

    for (const o of orders) {
      if (o.orderStatus === 'cancelled' || o.currency !== 'VND') continue;
      const key = (o.customerPhone || o.customerName).replace(/\s+/g, '');
      if (key !== activeCustomer.key) continue;
      const dateStr = o.createdAt?.toDate
        ? o.createdAt.toDate().toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      totalBuyVnd += o.amount;
      entries.push({
        date: dateStr,
        code: o.orderCode,
        desc: `Mua hàng: ${o.itemsSummary}`,
        debitVnd: o.amount,
        creditVnd: 0,
      });
      if (o.paymentStatus === 'paid') {
        totalPaidVnd += o.amount;
        entries.push({
          date: dateStr,
          code: `TT-${o.orderCode}`,
          desc: `Đã thanh toán đơn ${o.orderCode}`,
          debitVnd: 0,
          creditVnd: o.amount,
        });
      }
    }

    for (const ret of returnsList) {
      const key = (ret.customerPhone || ret.customerName).replace(/\s+/g, '');
      if (key !== activeCustomer.key) continue;
      totalReturnedVnd += ret.refundAmountVnd;
      entries.push({
        date: ret.createdAt.slice(0, 10),
        code: ret.returnCode,
        desc: `Trả hàng đối trừ công nợ (${ret.sourceCode})`,
        debitVnd: 0,
        creditVnd: ret.refundAmountVnd,
      });
    }

    entries.sort((a, b) => a.date.localeCompare(b.date));
    const closingDebtVnd = Math.max(0, totalBuyVnd - totalPaidVnd - totalReturnedVnd);
    return { entries, totalBuyVnd, totalPaidVnd, totalReturnedVnd, closingDebtVnd };
  }, [activeCustomer, orders, returnsList]);

  const reminderMessage = useMemo(() => {
    if (!activeCustomer) return '';
    const debtText = formatCurrency(statementData.closingDebtVnd, 'VND');
    if (reminderTone === '7d') {
      return `Chào ${activeCustomer.name}, bên em xin gửi Bảng đối chiếu công nợ kỳ ${statementMonth}. Số dư công nợ hiện tại là ${debtText} (${numberToVietnameseMoneyWords(statementData.closingDebtVnd)}). Anh/chị kiểm tra giúp em và sắp xếp thanh toán thuận tiện nhé. Em cảm ơn nhiều ạ!`;
    }
    if (reminderTone === '15d') {
      return `Chào ${activeCustomer.name}, em xin phép nhắc lại khoản công nợ ${debtText} kỳ ${statementMonth} đã quá hạn 15 ngày. Anh/chị vui lòng đối chiếu và hỗ trợ chuyển khoản trong tuần này để bên em tiếp tục ưu tiên giao đợt hàng mới kịp tiến độ nhé ạ.`;
    }
    return `Kính gửi ${activeCustomer.name}, căn cứ Biên bản đối chiếu công nợ kỳ ${statementMonth}, số tiền còn phải thanh toán là ${debtText} đã quá hạn 30 ngày. Rất mong anh/chị xác nhận lịch thanh toán cụ thể trong hôm nay để kế toán hai bên chốt sổ cuối kỳ. Xin cảm ơn!`;
  }, [activeCustomer, statementData.closingDebtVnd, statementMonth, reminderTone]);

  const handleCopyReminder = async () => {
    if (!reminderMessage) return;
    await navigator.clipboard?.writeText(reminderMessage).catch(() => {});
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 1800);
  };

  const handleSendZalo = async () => {
    if (!activeCustomer) return;
    await handleCopyReminder();
    const { zalo } = getSocialLookupUrls(activeCustomer.phone, activeCustomer.name);
    const a = document.createElement('a');
    a.href = zalo;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-end justify-between gap-3 text-xs print:hidden">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              {isVi ? 'Chọn Khách hàng / Đại lý cần đối chiếu' : 'Select Customer / Partner'}
            </label>
            <select
              value={selectedCustomerKey}
              onChange={(e) => setSelectedCustomerKey(e.target.value)}
              className="min-w-[260px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
            >
              {customers.length === 0 ? (
                <option value="">{isVi ? '-- Chưa có dữ liệu đơn hàng --' : '-- No orders --'}</option>
              ) : (
                customers.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name} ({c.phone}) · Nợ: {formatCurrency(c.unpaidVnd, 'VND')}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">{isVi ? 'Kỳ đối chiếu' : 'Period'}</label>
            <input
              type="month"
              value={statementMonth}
              onChange={(e) => setStatementMonth(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono-num"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          disabled={!activeCustomer}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white px-4 py-2 font-bold disabled:opacity-50 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          {isVi ? 'In Biên bản Đối chiếu Công nợ' : 'Print Statement'}
        </button>
      </div>

      {/* Printable Official Statement */}
      {activeCustomer && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <div className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-indigo-600 dark:text-indigo-400 print:hidden" />
                {isVi ? 'BIÊN BẢN ĐỐI CHIẾU CÔNG NỢ ĐỊNH KỲ' : 'PERIODIC RECEIVABLES STATEMENT'}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {isVi ? 'Đối tác:' : 'Partner:'}{' '}
                <strong className="text-slate-900 dark:text-white">{activeCustomer.name}</strong> · SĐT:{' '}
                <span className="font-mono-num">{activeCustomer.phone}</span> · {isVi ? 'Kỳ:' : 'Period:'}{' '}
                <span className="font-mono-num">{statementMonth}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-500">{isVi ? 'Công nợ cuối kỳ còn phải thu' : 'Closing Balance'}</div>
              <div className="font-mono-num text-2xl font-extrabold text-rose-600 dark:text-rose-400">
                {formatCurrency(statementData.closingDebtVnd, 'VND')}
              </div>
              <div className="text-[11px] italic text-slate-500 max-w-xs">
                {numberToVietnameseMoneyWords(statementData.closingDebtVnd)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3 border border-slate-100 dark:border-slate-800">
              <div className="text-slate-500">{isVi ? 'Tổng phát sinh mua hàng' : 'Total Purchased'}</div>
              <div className="mt-1 font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                {formatCurrency(statementData.totalBuyVnd, 'VND')}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3 border border-slate-100 dark:border-slate-800">
              <div className="text-slate-500">{isVi ? 'Đã thanh toán' : 'Total Paid'}</div>
              <div className="mt-1 font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(statementData.totalPaidVnd, 'VND')}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3 border border-slate-100 dark:border-slate-800">
              <div className="text-slate-500">{isVi ? 'Đổi trả đối trừ' : 'Returns Credited'}</div>
              <div className="mt-1 font-mono-num text-sm font-bold text-amber-600 dark:text-amber-400">
                {formatCurrency(statementData.totalReturnedVnd, 'VND')}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-y border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                <tr>
                  <th className="py-2 px-3">{isVi ? 'Ngày' : 'Date'}</th>
                  <th className="py-2 px-3">{isVi ? 'Chứng từ' : 'Ref'}</th>
                  <th className="py-2 px-3">{isVi ? 'Diễn giải' : 'Description'}</th>
                  <th className="py-2 px-3 text-right">{isVi ? 'Phát sinh Nợ' : 'Debit'}</th>
                  <th className="py-2 px-3 text-right">{isVi ? 'Đã trả / Giảm trừ' : 'Credit'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {statementData.entries.map((e, idx) => (
                  <tr key={`${e.code}-${idx}`}>
                    <td className="py-2 px-3 font-mono-num text-slate-500">{e.date}</td>
                    <td className="py-2 px-3 font-mono-num font-semibold text-slate-900 dark:text-white">
                      {e.code}
                    </td>
                    <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{e.desc}</td>
                    <td className="py-2 px-3 text-right font-mono-num font-semibold text-slate-900 dark:text-white">
                      {e.debitVnd > 0 ? formatCurrency(e.debitVnd, 'VND') : '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                      {e.creditVnd > 0 ? formatCurrency(e.creditVnd, 'VND') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Polite Debt Reminder Composer */}
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/30 p-4 space-y-3 text-xs print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-indigo-900 dark:text-indigo-200">
                {isVi ? 'Mẫu tin nhắn nhắc nợ tinh tế theo mốc quá hạn' : 'Polite Payment Reminder Templates'}
              </span>
              <div className="inline-flex rounded-lg bg-white dark:bg-slate-900 p-0.5 border border-indigo-200 dark:border-indigo-800">
                {(
                  [
                    { id: '7d', label: isVi ? 'Nhẹ nhàng (7 ngày)' : 'Gentle (7d)' },
                    { id: '15d', label: isVi ? 'Nhắc lại (15 ngày)' : 'Firm (15d)' },
                    { id: '30d', label: isVi ? 'Chốt sổ (30 ngày)' : 'Final (30d)' },
                  ] as const
                ).map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => setReminderTone(tone.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      reminderTone === tone.id
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tone.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed bg-white dark:bg-slate-900 rounded-lg p-3 border border-slate-200 dark:border-slate-800">
              {reminderMessage}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyReminder}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-semibold cursor-pointer"
              >
                {copiedMsg ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedMsg ? (isVi ? 'Đã sao chép!' : 'Copied!') : isVi ? 'Sao chép lời nhắc' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleSendZalo}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 font-bold cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                {isVi ? 'Sao chép & Mở Zalo gửi khách' : 'Copy & Open Zalo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
