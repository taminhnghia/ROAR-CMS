import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Briefcase,
  CalendarClock,
  Command,
  LayoutDashboard,
  MessageSquareText,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, Lead, Order, ProductItem, TaskReminder, UserRole, WarrantyRecord } from '../types';

interface CommandPaletteModalProps {
  open: boolean;
  lang: Language;
  effectiveRole: UserRole;
  leads: Lead[];
  orders: Order[];
  products: ProductItem[];
  tasks: TaskReminder[];
  onClose: () => void;
  onNavigate: (tab: string) => void;
  onSelectLeadSearch: (query: string) => void;
  onTriggerSlipScanner: () => void;
  onOpenClientHubPreview?: (phone: string) => void;
}

interface PaletteResult {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  lang,
  effectiveRole,
  leads,
  orders,
  products,
  tasks,
  onClose,
  onNavigate,
  onSelectLeadSearch,
  onTriggerSlipScanner,
  onOpenClientHubPreview,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [warranties, setWarranties] = useState<WarrantyRecord[]>([]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 30);
      fetch('/api/warranties')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (Array.isArray(d?.items)) setWarranties(d.items);
        })
        .catch(() => {});
    }
  }, [open]);

  const results = useMemo<PaletteResult[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteResult[] = [];

    // Quick Actions & Navigation
    const actions: PaletteResult[] = [
      {
        id: 'act_slip',
        group: lang === 'vi' ? 'Thao tác nhanh' : 'Quick Actions',
        title: lang === 'vi' ? 'AI Quét ảnh Bill chuyển khoản' : 'AI Scan Bank Payment Slip',
        subtitle: lang === 'vi' ? 'Dán ảnh bill từ Zalo để gạch nợ tự động' : 'Paste transfer screenshot to reconcile',
        icon: ScanLine,
        run: () => {
          onClose();
          onTriggerSlipScanner();
        },
      },
      {
        id: 'nav_dashboard',
        group: lang === 'vi' ? 'Điều hướng' : 'Navigation',
        title: lang === 'vi' ? 'Tổng quan & Mục tiêu OKR' : 'Dashboard & Monthly OKR',
        subtitle: 'Dashboard · Run-Rate · Funnel',
        icon: LayoutDashboard,
        run: () => {
          onNavigate('dashboard');
          onClose();
        },
      },
      {
        id: 'nav_leads',
        group: lang === 'vi' ? 'Điều hướng' : 'Navigation',
        title: lang === 'vi' ? 'Khách hàng, Kanban & Hồ sơ 360°' : 'Leads, Kanban & Customer 360°',
        subtitle: `${leads.length} leads`,
        icon: Users,
        run: () => {
          onNavigate('leads');
          onClose();
        },
      },
      {
        id: 'nav_pos',
        group: lang === 'vi' ? 'Điều hướng' : 'Navigation',
        title: lang === 'vi' ? 'POS Bán lẻ tại quầy & In bill K80' : 'Retail POS & K80 Thermal Receipt',
        subtitle: 'Barcode · VietQR · Held Carts · Offline Queue',
        icon: ShoppingCart,
        run: () => {
          onNavigate('pos');
          onClose();
        },
      },
      {
        id: 'nav_orders',
        group: lang === 'vi' ? 'Điều hướng' : 'Navigation',
        title: lang === 'vi' ? 'Đơn hàng, Công nợ, Sổ quỹ P&L & Bảo hành' : 'Orders, AR Credit, Cashflow P&L & Warranty',
        subtitle: `${orders.length} orders · VietQR · e-Invoice · Serial QR`,
        icon: ShoppingBag,
        run: () => {
          onNavigate('orders');
          onClose();
        },
      },
      {
        id: 'nav_inventory',
        group: lang === 'vi' ? 'Điều hướng' : 'Navigation',
        title: lang === 'vi' ? 'Kho hàng, PO NCC, Đa kho & Lô FEFO' : 'Inventory, PO, Multi-Warehouse & FEFO',
        subtitle: `${products.length} SKUs`,
        icon: Boxes,
        run: () => {
          onNavigate('inventory');
          onClose();
        },
      },
      {
        id: 'nav_operations',
        group: lang === 'vi' ? 'Điều hướng' : 'Navigation',
        title: lang === 'vi' ? 'Điều hành, Phân đội Sales DMS & Bảng lương' : 'Operations, Sales Squads & Payroll',
        subtitle: 'Projects · SOP · OKR · Payroll',
        icon: Briefcase,
        run: () => {
          onNavigate('operations');
          onClose();
        },
      },
      {
        id: 'nav_campaigns',
        group: lang === 'vi' ? 'Điều hướng' : 'Navigation',
        title: lang === 'vi' ? 'Chiến dịch & Kịch bản AI' : 'Campaigns & AI Scripts',
        subtitle: lang === 'vi' ? 'Kịch bản bán hàng AI · Trợ lý xử lý từ chối' : 'AI Sales Scripts · Objection Copilot',
        icon: MessageSquareText,
        run: () => {
          onNavigate('campaigns');
          onClose();
        },
      },
      {
        id: 'nav_tasks',
        group: lang === 'vi' ? 'Điều hướng' : 'Navigation',
        title: lang === 'vi' ? 'Lịch nhắc việc & Lịch Google' : 'Tasks & Google Calendar',
        subtitle: `${tasks.filter((t) => !t.completed).length} ${lang === 'vi' ? 'việc đang chờ' : 'pending'}`,
        icon: CalendarClock,
        run: () => {
          onNavigate('tasks');
          onClose();
        },
      },
      {
        id: 'nav_automation',
        group: lang === 'vi' ? 'Điều hướng' : 'Navigation',
        title: lang === 'vi' ? 'Tự động hóa, Chăm lại khách cũ & Kết nối sự kiện' : 'Automation, RFM Win-Back & Webhooks',
        subtitle: lang === 'vi' ? 'Chăm sóc định kỳ · Cam kết phản hồi · Hạng thành viên' : 'Drip · SLA · RFM · Loyalty',
        icon: Zap,
        run: () => {
          onNavigate('automation');
          onClose();
        },
      },
      ...(effectiveRole === 'manager'
        ? [
            {
              id: 'nav_reports',
              group: lang === 'vi' ? 'Điều hướng' : 'Navigation',
              title: lang === 'vi' ? 'Báo cáo Lợi nhuận, Hiệu suất & Nhật ký kiểm soát' : 'Profit Reports, KPI & Audit Log',
              subtitle: lang === 'vi' ? 'Giá vốn · Hoa hồng · Nhật ký kiểm soát' : 'COGS · Commission · Audit Log',
              icon: BarChart3,
              run: () => {
                onNavigate('reports');
                onClose();
              },
            },
          ]
        : []),
      {
        id: 'nav_settings',
        group: lang === 'vi' ? 'Điều hướng' : 'Navigation',
        title: lang === 'vi' ? 'Cài đặt hệ thống & Bảo mật 2 lớp' : 'Settings & 2FA',
        subtitle: lang === 'vi' ? 'Ngôn ngữ · Giao diện · Đồng bộ Google' : 'Language · Theme · Google Workspace',
        icon: Settings,
        run: () => {
          onNavigate('settings');
          onClose();
        },
      },
    ];

    for (const act of actions) {
      if (!q || act.title.toLowerCase().includes(q) || act.subtitle.toLowerCase().includes(q)) {
        list.push(act);
      }
    }

    if (q) {
      for (const lead of leads) {
        if (
          lead.fullName.toLowerCase().includes(q) ||
          lead.phone.toLowerCase().includes(q) ||
          lead.normalizedPhone.includes(q) ||
          lead.notes.toLowerCase().includes(q)
        ) {
          list.push({
            id: `lead_${lead.id}`,
            group: lang === 'vi' ? 'Khách hàng' : 'Leads',
            title: lead.fullName,
            subtitle: `${lead.phone} · ${lead.carrier} · ${formatCurrency(lead.estimatedValue, 'VND')}`,
            icon: Users,
            run: () => {
              onSelectLeadSearch(lead.phone);
              onClose();
            },
          });
        }
      }

      for (const ord of orders) {
        if (
          ord.orderCode.toLowerCase().includes(q) ||
          ord.customerName.toLowerCase().includes(q) ||
          ord.customerPhone.includes(q) ||
          ord.itemsSummary.toLowerCase().includes(q)
        ) {
          list.push({
            id: `ord_${ord.id}`,
            group: lang === 'vi' ? 'Đơn hàng' : 'Orders',
            title: `${ord.orderCode} · ${ord.customerName}`,
            subtitle: `${formatCurrency(ord.amount, ord.currency)} · ${ord.itemsSummary}`,
            icon: ShoppingBag,
            run: () => {
              onNavigate('orders');
              onClose();
            },
          });
        }
      }

      for (const p of products) {
        if (p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)) {
          list.push({
            id: `prd_${p.id}`,
            group: lang === 'vi' ? 'Kho sản phẩm' : 'Inventory',
            title: `[${p.sku}] ${p.name}`,
            subtitle: `${formatCurrency(p.salePrice, 'VND')} · Tồn kho: ${p.stock} ${p.unit}`,
            icon: Boxes,
            run: () => {
              onNavigate('inventory');
              onClose();
            },
          });
        }
      }

      for (const w of warranties) {
        if (
          w.serialNumber.toLowerCase().includes(q) ||
          w.warrantyCode.toLowerCase().includes(q) ||
          w.customerName.toLowerCase().includes(q) ||
          w.customerPhone.includes(q) ||
          w.productName.toLowerCase().includes(q)
        ) {
          list.push({
            id: `war_${w.id}`,
            group: lang === 'vi' ? 'Bảo hành điện tử' : 'e-Warranty',
            title: `${w.serialNumber} · ${w.productName}`,
            subtitle: `${w.customerName} (${w.customerPhone}) · HSD ${w.expiryDate}`,
            icon: ShieldCheck,
            run: () => {
              if (onOpenClientHubPreview && w.customerPhone) {
                onOpenClientHubPreview(w.customerPhone);
              } else {
                onNavigate('orders');
              }
              onClose();
            },
          });
        }
      }

      const digitsOnly = q.replace(/[^\d]/g, '');
      if (digitsOnly.length >= 8 && onOpenClientHubPreview) {
        list.push({
          id: `hub_${digitsOnly}`,
          group: lang === 'vi' ? 'Cổng khách hàng' : 'Client Hub',
          title: lang === 'vi' ? `Mở Cổng khách hàng (?hub=${digitsOnly})` : `Open Client Hub (${digitsOnly})`,
          subtitle: lang === 'vi' ? 'Tra cứu Điểm VIP, Đơn, Bảo hành, HĐĐT & Ký số' : 'Loyalty, Orders, Warranty & eContract',
          icon: Smartphone,
          run: () => {
            onOpenClientHubPreview(digitsOnly);
            onClose();
          },
        });
      }
    }

    return list.slice(0, 16);
  }, [
    query,
    lang,
    effectiveRole,
    leads,
    orders,
    products,
    tasks,
    warranties,
    onClose,
    onNavigate,
    onSelectLeadSearch,
    onTriggerSlipScanner,
    onOpenClientHubPreview,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      results[activeIndex].run();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-16 sm:pt-24 px-4">
      <div className="fixed inset-0" onClick={onClose} />
      <div
        onKeyDown={handleKeyDown}
        className="relative z-10 w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'vi'
                ? 'Tìm nhanh khách, SĐT, mã đơn, mã SKU, Serial bảo hành hoặc thao tác...'
                : 'Jump to customer, phone, order, SKU, warranty serial, or action...'
            }
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {results.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {lang === 'vi' ? 'Không tìm thấy kết quả phù hợp.' : 'No matching items found.'}
            </div>
          ) : (
            results.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.run}
                  className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-blue-50 dark:bg-blue-950/40'
                      : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        selected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.group} · {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Command className="w-3 h-3" />
            <span>↑↓ {lang === 'vi' ? 'chọn' : 'navigate'} · Enter {lang === 'vi' ? 'mở' : 'open'}</span>
          </span>
          <span>Esc {lang === 'vi' ? 'đóng' : 'close'}</span>
        </div>
      </div>
    </div>
  );
};
