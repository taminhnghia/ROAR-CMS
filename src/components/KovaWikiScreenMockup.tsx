import React from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  Briefcase,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  EyeOff,
  FileBarChart2,
  FileCheck2,
  Inbox,
  LayoutDashboard,
  Lock,
  MapPin,
  MessageSquareText,
  Mic,
  PhoneCall,
  Printer,
  QrCode,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Target,
  Truck,
  Tv,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import type { WikiScreenshotFigure } from '../data/kovaWikiScreenshots';

interface KovaWikiScreenMockupProps {
  figure: WikiScreenshotFigure;
  showHotspots: boolean;
  activeHotspotNum: number;
  onSelectHotspot: (num: number) => void;
  expanded?: boolean;
}

const SIDEBAR_ITEMS: Array<{
  id: WikiScreenshotFigure['activeNavId'];
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'leads', label: 'Khách hàng', icon: Users },
  { id: 'inbox', label: 'Hộp thư Đa kênh', icon: Inbox },
  { id: 'tasks', label: 'Lịch nhắc', icon: CalendarClock },
  { id: 'pos', label: 'Quầy POS & Mã vạch', icon: ShoppingCart },
  { id: 'orders', label: 'Đơn hàng & HĐĐT', icon: ShoppingBag },
  { id: 'campaigns', label: 'Chiến dịch', icon: MessageSquareText },
  { id: 'automation', label: 'Zalo · VoIP · Auto', icon: Zap },
  { id: 'inventory', label: 'Kho & Chi nhánh', icon: Boxes },
  { id: 'operations', label: 'Đội ngũ & Vận hành', icon: Briefcase },
  { id: 'reports', label: 'Báo cáo P&L', icon: BarChart3 },
  { id: 'settings', label: 'Cài đặt', icon: Settings },
];

interface SpotWrapperProps {
  num: number;
  showHotspots: boolean;
  activeHotspotNum: number;
  onSelectHotspot: (num: number) => void;
  className?: string;
  badgePosition?: 'top-right' | 'top-left';
  children: React.ReactNode;
}

const SpotRegion: React.FC<SpotWrapperProps> = ({
  num,
  showHotspots,
  activeHotspotNum,
  onSelectHotspot,
  className = '',
  badgePosition = 'top-right',
  children,
}) => {
  const isActive = showHotspots && activeHotspotNum === num;
  return (
    <div
      onMouseEnter={() => showHotspots && onSelectHotspot(num)}
      onClick={(e) => {
        if (!showHotspots) return;
        e.stopPropagation();
        onSelectHotspot(num);
      }}
      className={`relative rounded-xl transition-all ${
        isActive
          ? 'ring-2 ring-indigo-600 dark:ring-indigo-400 ring-offset-2 ring-offset-slate-50 dark:ring-offset-slate-950'
          : showHotspots
            ? 'hover:ring-1 hover:ring-indigo-400/70'
            : ''
      } ${className}`}
    >
      {children}
      {showHotspots && (
        <button
          type="button"
          aria-label={`Điểm chú thích số ${num}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelectHotspot(num);
          }}
          className={`absolute ${
            badgePosition === 'top-left' ? '-top-2.5 -left-2.5' : '-top-2.5 -right-2.5'
          } w-6 h-6 rounded-full font-mono-num tabular-nums text-[11px] font-bold flex items-center justify-center border-2 border-white dark:border-slate-900 shadow-sm transition-transform cursor-pointer z-20 print:hidden ${
            isActive
              ? 'bg-indigo-600 text-white scale-110'
              : 'bg-slate-900 text-white hover:bg-indigo-600'
          }`}
        >
          {num}
        </button>
      )}
    </div>
  );
};

export const KovaWikiScreenMockup: React.FC<KovaWikiScreenMockupProps> = ({
  figure,
  showHotspots,
  activeHotspotNum,
  onSelectHotspot,
  expanded = false,
}) => {
  const spotProps = { showHotspots, activeHotspotNum, onSelectHotspot };
  const roles: Array<WikiScreenshotFigure['workspaceModeLabel']> = [
    'Tất cả',
    'Bán hàng',
    'Kho',
    'Kế toán',
  ];

  const renderMainContent = () => {
    switch (figure.variant) {
      case 'auth-roles':
        return (
          <div className="space-y-3">
            <SpotRegion
              num={3}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Tài khoản Thành viên & Phân quyền 3 cấp
                </span>
                <span className="px-2 py-1 rounded-md bg-blue-600 text-white text-[10px] font-semibold">
                  + Cấp tài khoản mới
                </span>
              </div>
              <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                {[
                  { name: 'Nguyễn Minh Quân', role: 'Quản trị viên (Admin)', branch: 'Toàn hệ thống', status: 'Đang hoạt động' },
                  { name: 'Lê Thị Thu Hà', role: 'Quản lý (Manager)', branch: 'Chi nhánh Quận 1', status: 'Đang hoạt động' },
                  { name: 'Phạm Hoàng Nam', role: 'Nhân viên (Staff)', branch: 'Tuyến DMS HCM', status: 'Ẩn giá vốn' },
                ].map((acc) => (
                  <div key={acc.name} className="py-1.5 grid grid-cols-12 items-center gap-2">
                    <span className="col-span-4 font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {acc.name}
                    </span>
                    <span className="col-span-3 text-indigo-600 dark:text-indigo-400 font-medium truncate">
                      {acc.role}
                    </span>
                    <span className="col-span-3 text-slate-500 dark:text-slate-400 truncate">
                      {acc.branch}
                    </span>
                    <span className="col-span-2 text-right text-emerald-600 dark:text-emerald-400 font-medium truncate">
                      {acc.status}
                    </span>
                  </div>
                ))}
              </div>
            </SpotRegion>

            <SpotRegion
              num={4}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 grid grid-cols-3 gap-2.5 text-[11px]"
            >
              <div>
                <div className="text-[10px] text-slate-500">Tên doanh nghiệp</div>
                <div className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                  Công ty TNHH Thương mại KOVA
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Mã số thuế (ND123)</div>
                <div className="font-mono-num tabular-nums font-semibold text-slate-900 dark:text-white mt-0.5">
                  0316894210
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Tài khoản nhận VietQR</div>
                <div className="font-mono-num tabular-nums font-semibold text-blue-600 dark:text-blue-400 mt-0.5">
                  VCB · 1029384756
                </div>
              </div>
            </SpotRegion>
          </div>
        );

      case 'shortcuts-pwa':
        return (
          <div className="space-y-3">
            <SpotRegion
              num={2}
              {...spotProps}
              className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 p-3 shadow-xs"
            >
              <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                <Search className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="text-slate-700 dark:text-slate-200 flex-1 truncate">
                  Tạo đơn nhanh · Quầy POS · Chị Minh Anh...
                </span>
                <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500">
                  Ctrl + K
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  'Mở Quầy POS bán nhanh 15 giây',
                  'Tạo khách tiềm năng mới (CRM)',
                  'Xem Báo cáo Lãi/Lỗ P&L tháng này',
                  'Mở Báo cáo Chốt ngày cuối ca',
                ].map((cmd, idx) => (
                  <div
                    key={cmd}
                    className={`px-2.5 py-1.5 rounded-lg truncate ${
                      idx === 0
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cmd}
                  </div>
                ))}
              </div>
            </SpotRegion>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                    Chế độ Ẩn số liệu
                  </span>
                  <span className="text-[10px] text-amber-600 font-semibold">Đang bật</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Doanh thu tháng</span>
                  <span className="font-mono-num tracking-widest text-slate-400">••••••••đ</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Lãi ròng P&L</span>
                  <span className="font-mono-num tracking-widest text-slate-400">••••••••đ</span>
                </div>
              </SpotRegion>

              <SpotRegion
                num={4}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                    Ứng dụng PWA Ngoại tuyến
                  </span>
                  <span className="text-[10px] text-emerald-600 font-semibold">Đã sẵn sàng</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Ghim ra màn hình chính iOS/Android. Tự lưu 03 đơn tạo lúc mất sóng và đẩy lên máy chủ ngay khi có Wi-Fi/4G.
                </p>
              </SpotRegion>
            </div>
          </div>
        );

      case 'crm-360':
        return (
          <div className="space-y-3">
            <SpotRegion
              num={1}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
            >
              <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                <span>Tổng 186 khách hàng</span>
                <span className="text-slate-300">·</span>
                <span className="text-emerald-600">Đã lọc 4 số trùng</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200">
                  Gộp trùng SĐT
                </span>
                <span className="px-2 py-1 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700 font-semibold">
                  Chia số tự động
                </span>
                <span className="px-2 py-1 rounded-md bg-blue-600 text-white font-semibold">
                  + Thêm khách
                </span>
              </div>
            </SpotRegion>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-7 grid grid-cols-2 gap-2">
                <SpotRegion
                  num={2}
                  {...spotProps}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    <span>Đang báo giá</span>
                    <span className="font-mono-num text-indigo-600">12</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2 border border-slate-200/70 dark:border-slate-800 space-y-1">
                    <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                      Chị Minh Anh · Spa Ngọc Lan
                    </div>
                    <div className="font-mono-num tabular-nums text-xs font-extrabold text-indigo-600">
                      42.500.000đ
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span>Điểm: 94/100</span>
                      <span>Zalo OA</span>
                    </div>
                  </div>
                </SpotRegion>

                <SpotRegion
                  num={3}
                  {...spotProps}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    <span>Chốt thành công</span>
                    <span className="font-mono-num text-emerald-600">28</span>
                  </div>
                  <div className="rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 p-2 border border-emerald-200/70 dark:border-emerald-900/50 space-y-1">
                    <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                      Anh Quốc Bảo · Nội thất An Gia
                    </div>
                    <div className="font-mono-num tabular-nums text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                      68.000.000đ
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span>Sales: Thu Hà</span>
                      <span>Đã VietQR</span>
                    </div>
                  </div>
                </SpotRegion>
              </div>

              <SpotRegion
                num={4}
                {...spotProps}
                className="sm:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2"
              >
                <div className="text-[11px] font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-1.5">
                  Hồ sơ 360° · Chị Minh Anh
                </div>
                <div className="text-[10.5px] text-slate-600 dark:text-slate-300 space-y-1">
                  <div>SĐT: <span className="font-mono-num font-semibold">0909 234 891</span></div>
                  <div>Lịch sử: 03 đơn · Tổng chi <span className="font-mono-num font-semibold">118,4 tr</span></div>
                </div>
                <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-500">
                  <div>• 09:15 — Gọi VoIP (03:40) tư vấn combo Q2</div>
                  <div>• 10:02 — Đã gửi link báo giá ký số QT-2604</div>
                </div>
              </SpotRegion>
            </div>
          </div>
        );

      case 'crm-inbox-voip':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <SpotRegion
              num={1}
              {...spotProps}
              className="sm:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2"
            >
              <div className="text-[11px] font-bold text-slate-900 dark:text-white">
                Hội thoại chưa trả lời (6)
              </div>
              {[
                { name: 'Chị Thảo Vy', ch: 'Zalo OA', msg: 'Báo giá giúp chị 5 thùng...' },
                { name: 'Anh Minh Đức', ch: 'Facebook', msg: 'Đặt 2 máy giao Q.3 hôm nay' },
                { name: 'Live phiên 20h', ch: 'Livestream', msg: 'Chốt combo 0988xxx122' },
              ].map((c, i) => (
                <div
                  key={c.name}
                  className={`p-2 rounded-lg text-[10.5px] ${
                    i === 0
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800'
                      : 'bg-slate-50 dark:bg-slate-950'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                    <span>{c.name}</span>
                    <span className="text-[9.5px] text-indigo-600">{c.ch}</span>
                  </div>
                  <div className="text-slate-500 truncate mt-0.5">{c.msg}</div>
                </div>
              ))}
            </SpotRegion>

            <div className="sm:col-span-5 space-y-2">
              <SpotRegion
                num={2}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2 text-[11px]"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
                  <span className="font-bold text-slate-900 dark:text-white">Chị Thảo Vy · Zalo OA</span>
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 font-semibold">
                    <PhoneCall className="w-3 h-3" /> VoIP QA 94đ
                  </span>
                </div>
                <div className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 text-slate-700 dark:text-slate-200 max-w-[90%]">
                  Bên em có giao nhanh trong chiều nay và xuất hóa đơn VAT không?
                </div>
                <div className="rounded-lg bg-indigo-600 text-white px-2.5 py-1.5 ml-auto max-w-[90%]">
                  Dạ có ạ! KOVA giao 2h nội thành và xuất HĐĐT chuẩn ND123 ngay khi chốt đơn.
                </div>
              </SpotRegion>

              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-[10.5px] flex items-center justify-between gap-2"
              >
                <span className="text-slate-600 dark:text-slate-300 truncate">
                  Mẫu nhanh: <strong>/gia-si</strong> · <strong>/bao-hanh</strong> · <strong>/ship-2h</strong>
                </span>
                <span className="text-indigo-600 font-semibold shrink-0">Chèn kịch bản</span>
              </SpotRegion>
            </div>

            <SpotRegion
              num={4}
              {...spotProps}
              className="sm:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2 text-[10.5px]"
            >
              <div className="font-bold text-slate-900 dark:text-white">Tạo đơn tức thì</div>
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 space-y-1">
                <div className="text-slate-500">5x Combo Dưỡng Chuyên Sâu</div>
                <div className="font-mono-num font-extrabold text-indigo-600 text-xs">6.450.000đ</div>
              </div>
              <div className="flex flex-col items-center p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                <QrCode className="w-8 h-8 text-slate-800 dark:text-slate-100" />
                <span className="text-[9.5px] text-slate-500 mt-1">Gửi VietQR vào chat</span>
              </div>
            </SpotRegion>
          </div>
        );

      case 'crm-quote-rfm':
        return (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <SpotRegion
                num={1}
                {...spotProps}
                className="sm:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Báo giá Ký số điện tử
                </div>
                {[
                  { code: 'QT-260412', cust: 'Công ty Minh Khôi', amt: '54.200.000đ', st: 'Đã ký · Tạo đơn' },
                  { code: 'QT-260415', cust: 'Spa Hương Sen', amt: '36.800.000đ', st: 'Khách đã xem 2 lần' },
                ].map((q) => (
                  <div
                    key={q.code}
                    className="flex items-center justify-between gap-2 py-1.5 border-t border-slate-100 dark:border-slate-800 text-[11px]"
                  >
                    <div className="min-w-0">
                      <span className="font-mono-num font-bold text-indigo-600">{q.code}</span>{' '}
                      <span className="text-slate-800 dark:text-slate-100">{q.cust}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num font-bold text-slate-900 dark:text-white">{q.amt}</div>
                      <div className="text-[10px] text-emerald-600">{q.st}</div>
                    </div>
                  </div>
                ))}
              </SpotRegion>

              <SpotRegion
                num={2}
                {...spotProps}
                className="sm:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 text-[11px]"
              >
                <div className="font-bold text-slate-900 dark:text-white">Chia sẻ Báo giá Online</div>
                <div className="px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono-num text-[10px] text-slate-600 dark:text-slate-300 truncate border border-slate-200 dark:border-slate-800">
                  kova.app/?quote=QT-260415
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-[10.5px] font-semibold">
                  <Copy className="w-3 h-3" /> Chép liên kết gửi Zalo
                </div>
              </SpotRegion>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] space-y-1"
              >
                <div className="font-bold text-slate-900 dark:text-white">Radar RFM & Nuôi dưỡng tự động</div>
                <div className="text-slate-600 dark:text-slate-400">
                  18 khách VIP sắp đến kỳ tái mua · Tự gửi voucher giảm 10% kèm nhắc gọi lại.
                </div>
              </SpotRegion>
              <SpotRegion
                num={4}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] space-y-1"
              >
                <div className="font-bold text-slate-900 dark:text-white">Hoa hồng Cộng tác viên (CTV)</div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span>Mã REF-THAO01 · 14 đơn</span>
                  <span className="font-mono-num font-bold text-emerald-600">+4.850.000đ</span>
                </div>
              </SpotRegion>
            </div>
          </div>
        );

      case 'dms-gps':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <SpotRegion
              num={1}
              {...spotProps}
              className="sm:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-900 dark:text-white mb-2">
                <span>Bản đồ tuyến Thứ Ba · HCM</span>
                <span className="font-mono-num text-indigo-600">3/4 điểm</span>
              </div>
              <svg viewBox="0 0 220 145" className="w-full h-36 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                <path d="M0 35 H220 M0 85 H220 M65 0 V145 M155 0 V145" stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeWidth="1" />
                <path d="M40 112 L95 42 L152 68 L182 115" fill="none" stroke="#4F46E5" strokeWidth="2.5" strokeDasharray="4 3" />
                {[
                  { x: 40, y: 112, n: '1', done: true },
                  { x: 95, y: 42, n: '2', done: true },
                  { x: 152, y: 68, n: '3', done: true },
                  { x: 182, y: 115, n: '4', done: false },
                ].map((pt) => (
                  <g key={pt.n}>
                    <circle cx={pt.x} cy={pt.y} r="10" fill={pt.done ? '#10B981' : '#4F46E5'} />
                    <text x={pt.x} y={pt.y + 3.5} textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="700">
                      {pt.n}
                    </text>
                  </g>
                ))}
              </svg>
              <div className="mt-1.5 text-[10px] text-slate-500">
                1. Q.1 → 2. Q.3 → 3. Phú Nhuận (Đang đứng) → 4. Bình Thạnh
              </div>
            </SpotRegion>

            <div className="sm:col-span-7 space-y-2.5">
              <SpotRegion
                num={2}
                {...spotProps}
                className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-2.5 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white truncate">
                      Điểm #3 · Siêu thị Mini Minh Phát
                    </div>
                    <div className="font-mono-num text-[10px] text-emerald-700 dark:text-emerald-400">
                      Đã xác thực GPS (sai số 12m) · Check-in lúc 09:42
                    </div>
                  </div>
                </div>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              </SpotRegion>

              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] space-y-1.5"
              >
                <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-indigo-600" />
                    Ảnh trưng bày POSM & Kiểm kê kệ
                  </span>
                  <span className="text-[10px] text-indigo-600">Đạt chuẩn 95%</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-950">Sữa rửa mặt: <strong>14/20</strong></div>
                  <div className="p-1.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">Serum C: <strong>2/15 (Thiếu)</strong></div>
                  <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-950">Kem chống nắng: <strong>18/20</strong></div>
                </div>
              </SpotRegion>

              <SpotRegion
                num={4}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex items-center justify-between gap-2 text-[11px]"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">Đơn sỉ bổ sung tại chỗ</div>
                  <div className="font-mono-num text-indigo-600 font-bold">28.400.000đ · Chiết khấu Cấp 1 (-18%)</div>
                </div>
                <span className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold shrink-0">
                  Gửi kho & Check-out
                </span>
              </SpotRegion>
            </div>
          </div>
        );

      case 'dms-b2b-route':
        return (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <SpotRegion
                num={1}
                {...spotProps}
                className="sm:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Hệ thống Đại lý & Nhà phân phối B2B
                </div>
                {[
                  { name: 'NPP Minh Phát Miền Đông', tier: 'Cấp 1 (-20%)', debt: '45,0 / 150 tr' },
                  { name: 'Đại lý Mỹ phẩm Thanh Bình', tier: 'Cấp 2 (-14%)', debt: '18,2 / 60 tr' },
                ].map((d) => (
                  <div key={d.name} className="flex items-center justify-between py-1.5 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">{d.name}</span>
                    <div className="text-right shrink-0">
                      <span className="text-indigo-600 font-semibold mr-2">{d.tier}</span>
                      <span className="font-mono-num text-slate-500">Nợ: {d.debt}</span>
                    </div>
                  </div>
                ))}
              </SpotRegion>

              <SpotRegion
                num={2}
                {...spotProps}
                className="sm:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 text-[11px]"
              >
                <div className="font-bold text-slate-900 dark:text-white">Cổng Đặt sỉ B2B 24/7</div>
                <div className="px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-950 font-mono-num text-[10px] border border-slate-200 dark:border-slate-800 truncate">
                  kova.app/?b2b=NPP-MINHPHAT
                </div>
                <div className="text-[10.5px] text-emerald-600 font-medium">
                  Đại lý tự thấy đúng bảng giá chiết khấu & hạn mức công nợ
                </div>
              </SpotRegion>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] space-y-1"
              >
                <div className="font-bold text-slate-900 dark:text-white">Đối soát Hàng Ký gửi</div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Đã gửi: 120 sp · Đã bán: 74 sp</span>
                  <span className="font-mono-num font-bold text-indigo-600">Còn 46 sp</span>
                </div>
              </SpotRegion>
              <SpotRegion
                num={4}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] space-y-1"
              >
                <div className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-indigo-600" /> Tuyến giao hàng & Thu hộ COD
                </div>
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>Xe tải Q.7–Nhà Bè · 9 điểm giao</span>
                  <span className="font-mono-num font-bold text-emerald-600">COD 34,2 tr</span>
                </div>
              </SpotRegion>
            </div>
          </div>
        );

      case 'pos-checkout':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-7 space-y-2.5">
              <SpotRegion
                num={1}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="flex items-center gap-2 text-slate-500 min-w-0">
                  <Camera className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="truncate">Quét mã vạch Camera / Nhập mã SKU...</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                  Chi nhánh Q.1
                </span>
              </SpotRegion>

              <SpotRegion
                num={2}
                {...spotProps}
                className="grid grid-cols-2 gap-2"
              >
                {[
                  { name: 'Serum Vitamin C 30ml', sku: 'KV-SR01', stock: 'Tồn Q.1: 42', price: '490.000đ' },
                  { name: 'Kem Chống Nắng SPF50', sku: 'KV-CN02', stock: 'Tồn Q.1: 68', price: '380.000đ' },
                  { name: 'Bộ Chăm Sóc Chuyên Sâu', sku: 'KV-CB05', stock: 'Tồn Q.1: 15', price: '1.290.000đ' },
                  { name: 'Sữa Rửa Mặt Dịu Nhẹ', sku: 'KV-RM08', stock: 'Tồn Q.1: 54', price: '290.000đ' },
                ].map((item) => (
                  <div
                    key={item.sku}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-1"
                  >
                    <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">{item.name}</div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="font-mono-num">{item.sku}</span>
                      <span>{item.stock}</span>
                    </div>
                    <div className="font-mono-num tabular-nums text-xs font-extrabold text-indigo-600">
                      {item.price}
                    </div>
                  </div>
                ))}
              </SpotRegion>
            </div>

            <div className="sm:col-span-5 space-y-2.5">
              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-1.5 text-[11px]"
              >
                <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-1">
                  <span>Giỏ hàng tại quầy</span>
                  <span className="text-[10px] text-indigo-600">Khách: Chị Lan (Vàng)</span>
                </div>
                <div className="flex justify-between"><span>2× Serum Vitamin C</span><span className="font-mono-num">980.000đ</span></div>
                <div className="flex justify-between"><span>1× Kem Chống Nắng</span><span className="font-mono-num">380.000đ</span></div>
                <div className="flex justify-between text-emerald-600"><span>Trừ điểm tích lũy</span><span className="font-mono-num">-60.000đ</span></div>
                <div className="flex justify-between font-extrabold text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span>Khách cần trả</span>
                  <span className="font-mono-num text-indigo-600">1.300.000đ</span>
                </div>
              </SpotRegion>

              <SpotRegion
                num={4}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <QrCode className="w-9 h-9 text-slate-900 dark:text-white shrink-0" />
                  <div className="text-[10px]">
                    <div className="font-bold text-slate-900 dark:text-white">VietQR tự khớp số tiền</div>
                    <div className="text-slate-500">Đồng bộ Màn hình phụ</div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-[10.5px] font-semibold shrink-0">
                  <Printer className="w-3 h-3" /> In K80
                </span>
              </SpotRegion>
            </div>
          </div>
        );

      case 'inventory-branches':
        return (
          <div className="space-y-2.5">
            <SpotRegion
              num={1}
              {...spotProps}
              className="grid grid-cols-3 gap-2"
            >
              {[
                { name: 'Kho Tổng TP.HCM', qty: '4.280 sp', val: '1,42 tỷ' },
                { name: 'Chi nhánh Quận 1', qty: '860 sp', val: '312 tr' },
                { name: 'Chi nhánh Hà Nội', qty: '1.140 sp', val: '405 tr' },
              ].map((b) => (
                <div key={b.name} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
                  <div className="text-[10.5px] font-semibold text-slate-500 truncate">{b.name}</div>
                  <div className="font-mono-num tabular-nums text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {b.qty}
                  </div>
                  <div className="font-mono-num text-[10px] text-indigo-600">{b.val}</div>
                </div>
              ))}
            </SpotRegion>

            <SpotRegion
              num={2}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px]"
            >
              <div className="grid grid-cols-12 font-semibold text-[10px] uppercase text-slate-400 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="col-span-4">Sản phẩm / SKU</span>
                <span className="col-span-3">Lô & Hạn dùng</span>
                <span className="col-span-3">Tồn 3 chi nhánh</span>
                <span className="col-span-2 text-right">Cảnh báo</span>
              </div>
              {[
                { name: 'Serum C · KV-SR01', lot: 'Lô L2604 · HSD 10/2026', stock: '240 · 42 · 55', warn: 'Cận hạn 45 ngày', red: true },
                { name: 'Máy đo da · KV-TB09', lot: 'Seri #SN8821–8845', stock: '18 · 4 · 3', warn: 'Bình thường', red: false },
              ].map((row) => (
                <div key={row.name} className="grid grid-cols-12 items-center py-1.5 border-t border-slate-100 dark:border-slate-800">
                  <span className="col-span-4 font-semibold text-slate-900 dark:text-white truncate">{row.name}</span>
                  <span className="col-span-3 font-mono-num text-[10px] text-slate-600 dark:text-slate-300 truncate">{row.lot}</span>
                  <span className="col-span-3 font-mono-num text-[10px] text-slate-700 dark:text-slate-200">{row.stock}</span>
                  <span className={`col-span-2 text-right text-[10px] font-semibold ${row.red ? 'text-amber-600' : 'text-emerald-600'}`}>
                    {row.warn}
                  </span>
                </div>
              ))}
            </SpotRegion>

            <div className="grid grid-cols-2 gap-2.5">
              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">Phiếu chuyển kho #CK-084</div>
                  <div className="text-[10px] text-indigo-600">Kho Tổng → CN Hà Nội · Đang vận chuyển</div>
                </div>
                <span className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-semibold">Xác nhận nhập</span>
              </SpotRegion>

              <SpotRegion
                num={4}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px]"
              >
                <div className="font-bold text-slate-900 dark:text-white">Cảnh báo Hàng bán chậm</div>
                <div className="text-[10px] text-slate-500 mt-0.5">05 mã tồn &gt;60 ngày · Gợi ý tạo combo xả kho</div>
              </SpotRegion>
            </div>
          </div>
        );

      case 'packing-po':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <SpotRegion
              num={1}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white">Phiên Đóng gói #DG-412</div>
              <div className="p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 font-medium">
                Đã quét đủ 3/3 sản phẩm · Sẵn sàng dán nhãn vận đơn
              </div>
              <div className="text-[10px] text-slate-500 font-mono-num">Mã vận đơn GHN: GY892341VN</div>
            </SpotRegion>

            <SpotRegion
              num={2}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white">Biên bản Bàn giao Hãng vận chuyển</div>
              <div className="flex justify-between"><span>Ca sáng · Giao Hàng Nhanh</span><span className="font-mono-num font-bold">24 kiện</span></div>
              <div className="flex justify-between"><span>Tổng thu hộ COD</span><span className="font-mono-num font-bold text-indigo-600">41.800.000đ</span></div>
            </SpotRegion>

            <SpotRegion
              num={3}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white">Đơn đặt mua Nhà cung cấp (PO)</div>
              <div className="flex justify-between"><span>PO-2604 · Công ty Dược An Khang</span><span className="text-emerald-600 font-semibold">Đã nhập đủ</span></div>
              <div className="font-mono-num text-slate-500">Tổng nhập: 125.000.000đ · Tự tính giá vốn mới</div>
            </SpotRegion>

            <SpotRegion
              num={4}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white">Công nợ phải trả NCC</div>
              <div className="flex justify-between"><span>Đến hạn trong 7 ngày</span><span className="font-mono-num font-bold text-amber-600">48.500.000đ</span></div>
              <div className="text-[10px] text-slate-500">Tự động liên kết phiếu chi khi thanh toán</div>
            </SpotRegion>
          </div>
        );

      case 'internal-okr':
        return (
          <div className="space-y-2.5">
            <SpotRegion
              num={1}
              {...spotProps}
              className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/50 dark:bg-indigo-950/30 p-3 flex items-center justify-between gap-3 text-[11px]"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-white">
                  Tách đầu việc tự động từ Biên bản họp
                </div>
                <div className="text-slate-600 dark:text-slate-300 truncate">
                  Dán ghi chú họp giao ban → tự rút trích đầu việc, người phụ trách và hạn hoàn thành.
                </div>
              </div>
              <span className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold shrink-0">
                Tách việc ngay
              </span>
            </SpotRegion>

            <SpotRegion
              num={2}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-indigo-600" /> Cây mục tiêu OKR Quý 2
              </div>
              {[
                { kr: 'KR1: Doanh thu hợp nhất đạt 2,5 tỷ VNĐ', pct: 78, owner: 'Phòng Kinh doanh' },
                { kr: 'KR2: Độ phủ tuyến DMS đại lý đạt 95%', pct: 91, owner: 'Đội Thị trường' },
              ].map((item) => (
                <div key={item.kr} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-800 dark:text-slate-100">{item.kr}</span>
                    <span className="font-mono-num font-bold text-indigo-600">{item.pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${item.pct}%` }} />
                  </div>
                </div>
              ))}
            </SpotRegion>

            <div className="grid grid-cols-2 gap-2.5">
              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px]"
              >
                <div className="font-bold text-slate-900 dark:text-white">Lịch nhắc & Giọng nói</div>
                <div className="text-[10px] text-slate-500 mt-1">14:00 · Gọi chốt hợp đồng ĐL Minh Phát · Đồng bộ Google Calendar</div>
              </SpotRegion>
              <SpotRegion
                num={4}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px]"
              >
                <div className="font-bold text-slate-900 dark:text-white">Quy trình SOP chuẩn hóa</div>
                <div className="text-[10px] text-slate-500 mt-1">08 quy trình mẫu · Checklist hội nhập nhân sự mới (6 bước)</div>
              </SpotRegion>
            </div>
          </div>
        );

      case 'internal-approvals':
        return (
          <div className="space-y-2.5">
            <SpotRegion
              num={1}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 flex items-center justify-between text-[11px]"
            >
              <span className="font-bold text-slate-900 dark:text-white">Đề xuất Phê duyệt đa cấp (4 chờ duyệt)</span>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-semibold">+ Tạo đề xuất mới</span>
            </SpotRegion>

            <SpotRegion
              num={2}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 divide-y divide-slate-100 dark:divide-slate-800 text-[11px]"
            >
              {[
                { title: 'Tạm ứng công tác tuyến Miền Tây', by: 'Phạm Hoàng Nam', amt: '4.500.000đ', st: 'Chờ duyệt' },
                { title: 'Mua 02 máy in hóa đơn nhiệt K80', by: 'Lê Thị Thu Hà', amt: '3.200.000đ', st: 'Đã duyệt' },
                { title: 'Xin nghỉ phép năm (2 ngày)', by: 'Trần Gia Huy', amt: '12–13/05', st: 'Đã duyệt' },
              ].map((req) => (
                <div key={req.title} className="py-1.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{req.title}</div>
                    <div className="text-[10px] text-slate-500">{req.by}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num font-bold text-slate-800 dark:text-slate-100">{req.amt}</div>
                    <div className={`text-[10px] font-semibold ${req.st === 'Chờ duyệt' ? 'text-amber-600' : 'text-emerald-600'}`}>
                      {req.st}
                    </div>
                  </div>
                </div>
              ))}
            </SpotRegion>

            <div className="grid grid-cols-2 gap-2.5">
              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px]"
              >
                <div className="font-bold text-slate-900 dark:text-white">Truyền thông Nội bộ</div>
                <div className="text-[10px] text-slate-500 mt-0.5">Ghim: Chính sách thưởng vượt KPI Quý 2 · 28/28 đã xem</div>
              </SpotRegion>
              <SpotRegion
                num={4}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px]"
              >
                <div className="font-bold text-slate-900 dark:text-white">Tài sản cố định</div>
                <div className="text-[10px] text-slate-500 mt-0.5">16 thiết bị đang cấp phát · 01 máy POS sắp đến hạn bảo trì</div>
              </SpotRegion>
            </div>
          </div>
        );

      case 'hrm-qr-payroll':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <SpotRegion
              num={1}
              {...spotProps}
              className="sm:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-col items-center justify-center text-center space-y-1.5"
            >
              <div className="text-[11px] font-bold text-slate-900 dark:text-white">QR Chấm công Quầy Q.1</div>
              <QrCode className="w-16 h-16 text-slate-900 dark:text-white" />
              <div className="font-mono-num text-[10px] text-indigo-600 font-semibold">
                Tự đổi mã sau 24 giây
              </div>
            </SpotRegion>

            <div className="sm:col-span-8 space-y-2.5">
              <SpotRegion
                num={2}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] space-y-1"
              >
                <div className="font-bold text-slate-900 dark:text-white">Nhật ký Chấm công hôm nay</div>
                <div className="flex justify-between"><span>Lê Thu Hà · Ca sáng</span><span className="font-mono-num text-emerald-600 font-semibold">07:54 · Đúng giờ</span></div>
                <div className="flex justify-between"><span>Trần Gia Huy · Kho tổng</span><span className="font-mono-num text-emerald-600 font-semibold">07:58 · Đúng giờ</span></div>
              </SpotRegion>

              <div className="grid grid-cols-2 gap-2.5">
                <SpotRegion
                  num={3}
                  {...spotProps}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px]"
                >
                  <div className="font-bold text-slate-900 dark:text-white">Phân ca tuần</div>
                  <div className="text-[10px] text-slate-500 mt-1">Ca Sáng (08h–14h) · Ca Chiều (14h–21h) · Đủ 100% nhân sự</div>
                </SpotRegion>
                <SpotRegion
                  num={4}
                  {...spotProps}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px]"
                >
                  <div className="font-bold text-slate-900 dark:text-white">Bảng lương & Hoa hồng</div>
                  <div className="font-mono-num font-bold text-indigo-600 mt-1">Tổng quỹ kỳ này: 246,5 tr</div>
                </SpotRegion>
              </div>
            </div>
          </div>
        );

      case 'finance-pnl':
        return (
          <div className="space-y-2.5">
            <SpotRegion
              num={1}
              {...spotProps}
              className="grid grid-cols-2 sm:grid-cols-4 gap-2"
            >
              {[
                { k: 'Doanh thu thuần', v: '684,2 tr', sub: '+18,4%' },
                { k: 'Giá vốn (COGS)', v: '372,0 tr', sub: '54,3% DT' },
                { k: 'Chi phí vận hành', v: '149,4 tr', sub: 'Đã duyệt chi' },
                { k: 'Lãi ròng P&L', v: '162,8 tr', sub: 'Biên 23,8%' },
              ].map((m, i) => (
                <div key={m.k} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
                  <div className="text-[10px] text-slate-500 truncate">{m.k}</div>
                  <div className={`font-mono-num tabular-nums text-sm font-extrabold mt-0.5 ${i === 3 ? 'text-emerald-600' : 'text-slate-900 dark:text-white'}`}>
                    {m.v}
                  </div>
                  <div className="text-[10px] text-indigo-600 font-medium">{m.sub}</div>
                </div>
              ))}
            </SpotRegion>

            <SpotRegion
              num={2}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-900 dark:text-white mb-2">
                <span>Biểu đồ Dòng tiền Thu – Chi (6 tháng)</span>
                <span className="text-[10px] font-normal text-slate-500">Xanh tím: Thu · Xanh lá: Lãi ròng</span>
              </div>
              <div className="grid grid-cols-6 gap-2 items-end h-20 pt-2">
                {[
                  { m: 'T1', rev: 56, prof: 26 },
                  { m: 'T2', rev: 64, prof: 31 },
                  { m: 'T3', rev: 72, prof: 36 },
                  { m: 'T4', rev: 68, prof: 33 },
                  { m: 'T5', rev: 85, prof: 44 },
                  { m: 'T6', rev: 96, prof: 52 },
                ].map((bar) => (
                  <div key={bar.m} className="flex flex-col items-center gap-1 h-full justify-end">
                    <div className="w-full flex items-end justify-center gap-1 h-full">
                      <div className="w-3 rounded-t bg-indigo-600" style={{ height: `${bar.rev}%` }} />
                      <div className="w-3 rounded-t bg-emerald-500" style={{ height: `${bar.prof}%` }} />
                    </div>
                    <span className="font-mono-num text-[9.5px] text-slate-500">{bar.m}</span>
                  </div>
                ))}
              </div>
            </SpotRegion>

            <div className="grid grid-cols-2 gap-2.5">
              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] flex items-center gap-2"
              >
                <Camera className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">Quét hóa đơn giấy</div>
                  <div className="text-[10px] text-slate-500">Chụp phiếu chi tự trích xuất số tiền</div>
                </div>
              </SpotRegion>
              <SpotRegion
                num={4}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px]"
              >
                <div className="font-bold text-slate-900 dark:text-white">Duyệt chi → Trừ Sổ quỹ</div>
                <div className="text-[10px] text-emerald-600 font-medium">Phiếu #PC-104 (Tiền điện 4,2 tr) · Đã hạch toán</div>
              </SpotRegion>
            </div>
          </div>
        );

      case 'finance-nd123':
        return (
          <div className="space-y-2.5">
            <SpotRegion
              num={1}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 flex items-center justify-between text-[11px]"
            >
              <span className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <FileCheck2 className="w-3.5 h-3.5 text-indigo-600" />
                Hóa đơn điện tử chuẩn Nghị định 123 (Ký hiệu 1C26TYY)
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-semibold">
                Phát hành HĐĐT
              </span>
            </SpotRegion>

            <SpotRegion
              num={2}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] divide-y divide-slate-100 dark:divide-slate-800"
            >
              {[
                { no: '0000142', buyer: 'Công ty TNHH Gia Hưng', mst: '0314521890', total: '48.600.000đ', st: 'Đã cấp mã CQT' },
                { no: '0000143', buyer: 'NPP Minh Phát Miền Đông', mst: '0316772341', total: '28.400.000đ', st: 'Đã gửi PDF/XML' },
              ].map((inv) => (
                <div key={inv.no} className="py-1.5 grid grid-cols-12 items-center gap-1.5">
                  <span className="col-span-2 font-mono-num font-bold text-indigo-600">{inv.no}</span>
                  <span className="col-span-4 font-semibold text-slate-800 dark:text-slate-100 truncate">{inv.buyer}</span>
                  <span className="col-span-2 font-mono-num text-[10px] text-slate-500">{inv.mst}</span>
                  <span className="col-span-2 font-mono-num font-bold text-right">{inv.total}</span>
                  <span className="col-span-2 text-right text-[10px] text-emerald-600 font-semibold truncate">{inv.st}</span>
                </div>
              ))}
            </SpotRegion>

            <div className="grid grid-cols-2 gap-2.5">
              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px]"
              >
                <div className="font-bold text-slate-900 dark:text-white">Tuổi nợ Phải thu</div>
                <div className="mt-1 flex justify-between text-[10.5px]">
                  <span>Trong hạn: <strong className="font-mono-num">78,5 tr</strong></span>
                  <span className="text-rose-600">Quá hạn: <strong className="font-mono-num">16,0 tr</strong></span>
                </div>
              </SpotRegion>
              <SpotRegion
                num={4}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-[11px]"
              >
                <div className="font-bold text-slate-900 dark:text-white">Đối soát Ngân hàng VietQR</div>
                <div className="mt-1 text-[10.5px] text-emerald-600 font-medium">
                  Đã khớp tự động 32/32 giao dịch chuyển khoản hôm nay
                </div>
              </SpotRegion>
            </div>
          </div>
        );

      case 'service-warranty':
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <SpotRegion
              num={1}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white">Thẻ gói Liệu trình</div>
              <div className="text-slate-700 dark:text-slate-200">Chị Ngọc Mai · Gói Chăm sóc 10 buổi</div>
              <div className="flex items-center justify-between">
                <span className="font-mono-num text-indigo-600 font-bold">Còn 6/10 buổi</span>
                <span className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-semibold">Trừ 1 buổi</span>
              </div>
            </SpotRegion>

            <SpotRegion
              num={2}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white">Điều phối Kỹ thuật viên</div>
              <div className="flex justify-between"><span>10:00 · KTV Thanh Tú</span><span className="text-emerald-600 font-semibold">Đang phục vụ</span></div>
              <div className="flex justify-between"><span>11:30 · KTV Minh Khang</span><span className="text-indigo-600 font-semibold">Sẵn sàng</span></div>
            </SpotRegion>

            <SpotRegion
              num={3}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-indigo-600" /> Phiếu Bảo hành #BH-882
              </div>
              <div className="grid grid-cols-4 gap-1 text-[9.5px] text-center">
                <span className="py-1 rounded bg-emerald-600 text-white font-semibold">Tiếp nhận</span>
                <span className="py-1 rounded bg-emerald-600 text-white font-semibold">Kiểm tra</span>
                <span className="py-1 rounded bg-indigo-600 text-white font-semibold">Đang sửa</span>
                <span className="py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-400">Trả máy</span>
              </div>
            </SpotRegion>

            <SpotRegion
              num={4}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white">Nhắc Bảo dưỡng định kỳ</div>
              <div className="text-slate-600 dark:text-slate-300">
                12 thiết bị đến kỳ bảo dưỡng 90 ngày trong tuần này · Đã tạo lịch gọi tự động.
              </div>
            </SpotRegion>
          </div>
        );

      case 'public-portals':
        return (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <SpotRegion
                num={1}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-1.5 text-[11px]"
              >
                <div className="font-bold text-indigo-600">Bán hàng & Đặt lịch</div>
                <div className="font-mono-num text-[10px] text-slate-600 dark:text-slate-300">?public=order · Đặt hàng nhanh</div>
                <div className="font-mono-num text-[10px] text-slate-600 dark:text-slate-300">?book=1 · Đặt lịch hẹn</div>
                <div className="font-mono-num text-[10px] text-slate-600 dark:text-slate-300">?b2b=... · Đặt sỉ Đại lý</div>
              </SpotRegion>

              <SpotRegion
                num={2}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-1.5 text-[11px]"
              >
                <div className="font-bold text-indigo-600">Ký số & Tài liệu</div>
                <div className="font-mono-num text-[10px] text-slate-600 dark:text-slate-300">?quote=... · Báo giá ký số</div>
                <div className="font-mono-num text-[10px] text-slate-600 dark:text-slate-300">?econtract=... · Hợp đồng số</div>
                <div className="font-mono-num text-[10px] text-slate-600 dark:text-slate-300">?doc=... · Tài liệu bán hàng</div>
              </SpotRegion>

              <SpotRegion
                num={3}
                {...spotProps}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-1.5 text-[11px]"
              >
                <div className="font-bold text-indigo-600">Hậu mãi & Khách quen</div>
                <div className="font-mono-num text-[10px] text-slate-600 dark:text-slate-300">?portal=... · Thẻ tích điểm</div>
                <div className="font-mono-num text-[10px] text-slate-600 dark:text-slate-300">?repair=... · Tra bảo hành</div>
                <div className="font-mono-num text-[10px] text-slate-600 dark:text-slate-300">?rate=... · Đánh giá CSAT</div>
              </SpotRegion>
            </div>

            <SpotRegion
              num={4}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-white">Gắn mã Cộng tác viên & Danh thiếp e-Card (?card=...)</div>
                <div className="font-mono-num text-[10px] text-slate-500 truncate">
                  kova.app/?public=order&amp;src=zalo&amp;ref=CTV-NAM01
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold shrink-0">
                <Copy className="w-3 h-3" /> Chép link + QR
              </span>
            </SpotRegion>
          </div>
        );

      case 'utilities-voice':
      default:
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <SpotRegion
              num={1}
              {...spotProps}
              className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/50 dark:bg-indigo-950/30 p-3 space-y-1.5 text-[11px]"
            >
              <div className="font-bold text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5" /> Tạo đơn bằng Giọng nói tiếng Việt
              </div>
              <div className="italic text-slate-700 dark:text-slate-200">
                &ldquo;Tạo đơn chị Hạnh 0912345678, 3 hộp serum dưỡng ẩm, giao chiều nay&rdquo;
              </div>
              <div className="text-[10px] text-emerald-600 font-semibold">
                Đã tự điền: Khách hàng · SĐT · 3× Serum · 1.470.000đ
              </div>
            </SpotRegion>

            <SpotRegion
              num={2}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <FileBarChart2 className="w-3.5 h-3.5 text-emerald-600" /> Chốt ngày cuối ca
              </div>
              <div className="flex justify-between"><span>Doanh thu hôm nay</span><span className="font-mono-num font-bold text-emerald-600">42.650.000đ</span></div>
              <div className="flex justify-between"><span>Số đơn đã chốt</span><span className="font-mono-num font-bold">19 đơn</span></div>
            </SpotRegion>

            <SpotRegion
              num={3}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Tv className="w-3.5 h-3.5 text-indigo-600" /> Màn hình TV War-Room
              </div>
              <div className="flex justify-between"><span>#1 Lê Thu Hà</span><span className="font-mono-num font-bold text-indigo-600">214,5 tr</span></div>
              <div className="flex justify-between"><span>#2 Phạm Hoàng Nam</span><span className="font-mono-num font-bold">189,0 tr</span></div>
            </SpotRegion>

            <SpotRegion
              num={4}
              {...spotProps}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5 text-[11px]"
            >
              <div className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200" /> Sao lưu & Nhật ký Kiểm toán
              </div>
              <div className="text-[10.5px] text-slate-600 dark:text-slate-300">
                Bản sao lưu gần nhất: Hôm nay 08:00 · Đầy đủ lịch sử chỉnh sửa theo từng tài khoản.
              </div>
            </SpotRegion>
          </div>
        );
    }
  };

  return (
    <div
      className={`bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex select-none ${
        expanded ? 'min-h-[430px]' : 'min-h-[340px]'
      }`}
    >
      {/* Authentic KOVA Left Sidebar */}
      <aside className="hidden md:flex md:flex-col w-48 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 gap-2">
        {/* Real KOVA Brand Lockup */}
        <div className="flex items-center gap-2 px-1.5 py-1 border-b border-slate-100 dark:border-slate-800 pb-2">
          <img
            src="/kova-logo.png"
            alt="Logo KOVA"
            referrerPolicy="no-referrer"
            className="w-6 h-6 rounded-md object-contain shrink-0"
          />
          <span className="font-display text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
            KOVA
          </span>
        </div>

        {/* Authentic 4-Mode Role Switcher (Spot #1 for auth-roles) */}
        {figure.variant === 'auth-roles' ? (
          <SpotRegion num={1} {...spotProps} badgePosition="top-right">
            <div className="grid grid-cols-4 gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[9px] font-bold">
              {roles.map((r) => (
                <span
                  key={r}
                  className={`py-1 text-center rounded truncate ${
                    figure.workspaceModeLabel === r
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  {r}
                </span>
              ))}
            </div>
          </SpotRegion>
        ) : (
          <div className="grid grid-cols-4 gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[9px] font-bold">
            {roles.map((r) => (
              <span
                key={r}
                className={`py-1 text-center rounded truncate ${
                  figure.workspaceModeLabel === r
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                {r}
              </span>
            ))}
          </div>
        )}

        {/* Authentic KOVA Sidebar Navigation */}
        {figure.variant === 'auth-roles' ? (
          <SpotRegion num={2} {...spotProps} className="space-y-0.5 flex-1">
            {SIDEBAR_ITEMS.slice(0, 9).map((item) => {
              const Icon = item.icon;
              const active = item.id === figure.activeNavId;
              return (
                <div
                  key={item.id}
                  className={`flex items-center gap-2 px-2 py-1 rounded-md text-[10.5px] font-medium ${
                    active
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-blue-600 dark:text-blue-400' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </div>
              );
            })}
          </SpotRegion>
        ) : (
          <div className="space-y-0.5 flex-1">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.id === figure.activeNavId;
              return (
                <div
                  key={item.id}
                  className={`flex items-center gap-2 px-2 py-1 rounded-md text-[10.5px] font-medium ${
                    active
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-blue-600 dark:text-blue-400' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </aside>

      {/* Authentic KOVA Main Workspace Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Authentic KOVA Top Header Bar */}
        {figure.variant === 'shortcuts-pwa' ? (
          <SpotRegion
            num={1}
            {...spotProps}
            className="h-11 px-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 rounded-none"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {SIDEBAR_ITEMS.find((i) => i.id === figure.activeNavId)?.label ?? 'Tổng quan'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300 shrink-0">
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700">
                <Search className="w-3 h-3" /> Ctrl+K
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-300 bg-amber-50 text-amber-700 font-semibold">
                <EyeOff className="w-3 h-3" /> Ẩn số liệu
              </span>
              <span className="p-1 rounded-md border border-slate-200 dark:border-slate-700">
                <Lock className="w-3 h-3" />
              </span>
              <span className="p-1 rounded-md border border-slate-200 dark:border-slate-700">
                <Bell className="w-3 h-3" />
              </span>
            </div>
          </SpotRegion>
        ) : (
          <div className="h-11 px-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/kova-logo.png"
                alt="Logo KOVA"
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded md:hidden object-contain shrink-0"
              />
              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {SIDEBAR_ITEMS.find((i) => i.id === figure.activeNavId)?.label ?? 'Tổng quan'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                <Search className="w-3 h-3" /> Tìm nhanh (Ctrl+K)
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700">
                <Mic className="w-3 h-3 text-indigo-600" />
                <span className="hidden sm:inline">Giọng nói</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                <ClipboardCheck className="w-3 h-3" /> Chốt ngày
              </span>
            </div>
          </div>
        )}

        {/* Active KOVA Module Screen Body */}
        <div className="p-3.5 sm:p-4 flex-1">{renderMainContent()}</div>
      </div>
    </div>
  );
};

export default KovaWikiScreenMockup;
