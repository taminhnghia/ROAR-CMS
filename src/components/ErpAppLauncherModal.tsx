import React, { useMemo, useState } from 'react';
import {
  Award,
  Banknote,
  BarChart3,
  Blocks,
  BookOpen,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarDays,
  Car,
  Check,
  ChefHat,
  ClipboardList,
  Clock,
  Factory,
  FileSignature,
  FileSpreadsheet,
  FolderOpen,
  Gamepad2,
  Gift,
  Globe,
  GraduationCap,
  Grid2x2,
  Headphones,
  Inbox,
  Leaf,
  Mail,
  MessageSquare,
  Package,
  PhoneCall,
  QrCode,
  Receipt,
  Repeat,
  RotateCcw,
  Scale,
  Search,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Stamp,
  Store,
  TrendingUp,
  UserCheck,
  Users,
  UtensilsCrossed,
  Video,
  Volume2,
  Warehouse,
  Wrench,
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
    | 'games'
    | 'settings'
    | 'erp';
  erpSubModule?: ErpSubModuleId;
  subTab?: string;
}

interface LauncherAppItem {
  id: string;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColorClass: string;
  target: ErpLauncherTarget;
  toggleKey?: string;
}

interface LauncherCategory {
  id: string;
  title: string;
  accentClass: string;
  apps: LauncherAppItem[];
}

const LAUNCHER_CATEGORIES: LauncherCategory[] = [
  {
    id: 'finance',
    title: 'Tài chính & Ký số',
    accentClass: 'text-teal-700 dark:text-teal-400',
    apps: [
      {
        id: 'cash_treasury',
        label: 'Két tiền mặt & Nộp tiền',
        subtitle: 'Thu chi két cửa hàng, chốt ca kiểm đếm & nộp tiền về Tổng Cty',
        icon: Banknote,
        iconColorClass: 'text-emerald-600 dark:text-emerald-400',
        target: { tab: 'erp', erpSubModule: 'cash_treasury' },
        toggleKey: 'cash_treasury',
      },
      {
        id: 'chain_finance',
        label: 'P&L Chuỗi, TSCĐ & Đối soát',
        subtitle: 'Lãi/Lỗ từng chi nhánh, Min/Max tái đặt hàng, Khấu hao 211/214 & Tự động hóa',
        icon: BarChart3,
        iconColorClass: 'text-indigo-600 dark:text-indigo-400',
        target: { tab: 'erp', erpSubModule: 'chain_finance' },
        toggleKey: 'chain_finance',
      },
      {
        id: 'enterprise_suite',
        label: 'Kiểm soát 360°, Dự báo & Enterprise',
        subtitle: 'Kiểm soát chéo 8 đầu mối, Dự báo What-If 90 ngày, 4 Lưu đồ sống, Hợp nhất P&L & RBAC',
        icon: Sparkles,
        iconColorClass: 'text-indigo-600 dark:text-indigo-400',
        target: { tab: 'erp', erpSubModule: 'enterprise_suite' },
        toggleKey: 'enterprise_suite',
      },
      {
        id: 'power_governance',
        label: 'Nhập Excel, POS Offline & Khóa sổ',
        subtitle: 'Import Excel hàng loạt, Hàng đợi POS Ngoại tuyến, Phân quyền Chi nhánh & Khóa kỳ',
        icon: ShieldCheck,
        iconColorClass: 'text-slate-700 dark:text-slate-300',
        target: { tab: 'erp', erpSubModule: 'power_governance' },
        toggleKey: 'power_governance',
      },
      {
        id: 'gl_accounting',
        label: 'Kế toán Tổng hợp',
        subtitle: 'Sổ cái bút toán kép TT200/TT133',
        icon: Scale,
        iconColorClass: 'text-teal-600 dark:text-teal-400',
        target: { tab: 'erp', erpSubModule: 'accounting_gl' },
        toggleKey: 'accounting_gl',
      },
      {
        id: 'invoices',
        label: 'Hóa đơn & Thu chi',
        subtitle: 'Tạo hóa đơn & đối soát thanh toán',
        icon: Receipt,
        iconColorClass: 'text-emerald-600 dark:text-emerald-400',
        target: { tab: 'orders' },
      },
      {
        id: 'approvals',
        label: 'Phê duyệt Đa cấp & Điều chỉnh',
        subtitle: 'Trình dựng luồng duyệt 1–3 cấp tùy biến & vòng lặp Yêu cầu Điều chỉnh tại chỗ',
        icon: Stamp,
        iconColorClass: 'text-amber-600 dark:text-amber-400',
        target: { tab: 'erp', erpSubModule: 'approvals' },
        toggleKey: 'approvals',
      },
      {
        id: 'esign',
        label: 'Ký tên điện tử',
        subtitle: 'Ký tay cảm ứng & xác thực SHA-256',
        icon: FileSignature,
        iconColorClass: 'text-sky-600 dark:text-sky-400',
        target: { tab: 'erp', erpSubModule: 'esign' },
        toggleKey: 'esign',
      },
      {
        id: 'spreadsheet',
        label: 'Bảng tính tương tác',
        subtitle: 'Dự toán số liệu trực tiếp & xuất Excel',
        icon: FileSpreadsheet,
        iconColorClass: 'text-emerald-700 dark:text-emerald-400',
        target: { tab: 'erp', erpSubModule: 'docs_sheets_esg' },
        toggleKey: 'docs_sheets_esg',
      },
      {
        id: 'esg',
        label: 'Phát triển bền vững ESG',
        subtitle: 'Theo dõi chỉ số Môi trường – Xã hội – Quản trị',
        icon: Leaf,
        iconColorClass: 'text-green-600 dark:text-green-400',
        target: { tab: 'erp', erpSubModule: 'docs_sheets_esg' },
        toggleKey: 'docs_sheets_esg',
      },
    ],
  },
  {
    id: 'sales',
    title: 'Bán hàng & POS',
    accentClass: 'text-rose-600 dark:text-rose-400',
    apps: [
      {
        id: 'crm_leads',
        label: 'CRM Khách hàng',
        subtitle: 'Theo dõi cơ hội & chăm sóc đại lý',
        icon: TrendingUp,
        iconColorClass: 'text-rose-600 dark:text-rose-400',
        target: { tab: 'leads' },
      },
      {
        id: 'sales_fmcg_so',
        label: 'Bán hàng FMCG & Đơn SO',
        subtitle: 'Đơn sỉ GT/MT/F&B, tự tạo Công nợ 131 & Phiếu xuất kho',
        icon: ShoppingCart,
        iconColorClass: 'text-orange-600 dark:text-orange-400',
        target: { tab: 'erp', erpSubModule: 'sales_fmcg' },
        toggleKey: 'sales_fmcg',
      },
      {
        id: 'sales_orders',
        label: 'Đơn hàng CRM & Giao vận',
        subtitle: 'Quản lý đơn hàng bán lẻ & giao hàng',
        icon: Receipt,
        iconColorClass: 'text-rose-500 dark:text-rose-400',
        target: { tab: 'orders' },
      },
      {
        id: 'pos_retail',
        label: 'POS Cửa hàng',
        subtitle: 'Bán lẻ tại quầy, in hóa đơn & VietQR',
        icon: Store,
        iconColorClass: 'text-pink-600 dark:text-pink-400',
        target: { tab: 'pos' },
      },
      {
        id: 'retail_loyalty',
        label: 'POS Mã vạch, Loyalty & KM',
        subtitle: 'Quét mã vạch, Đổi/Trả hàng, Tích điểm, Gift Card 3387 & Happy Hour',
        icon: Award,
        iconColorClass: 'text-amber-600 dark:text-amber-400',
        target: { tab: 'erp', erpSubModule: 'retail_loyalty' },
        toggleKey: 'retail_loyalty',
      },
      {
        id: 'chain_ops',
        label: 'Bếp KDS, Food Cost & Điều chuyển',
        subtitle: 'Màn hình Bếp/Bar tách bill, Định lượng BoM, Điều chuyển Kho & Hủy hàng',
        icon: ChefHat,
        iconColorClass: 'text-orange-600 dark:text-orange-400',
        target: { tab: 'erp', erpSubModule: 'chain_ops' },
        toggleKey: 'chain_ops',
      },
      {
        id: 'omnichannel_tax',
        label: 'QR Đặt món, Sàn Giao hàng & VAT',
        subtitle: 'Menu QR tại bàn đẩy KDS, Gom đơn Grab/Shopee/Be & Hóa đơn Điện tử VAT',
        icon: QrCode,
        iconColorClass: 'text-emerald-600 dark:text-emerald-400',
        target: { tab: 'erp', erpSubModule: 'omnichannel_tax' },
        toggleKey: 'omnichannel_tax',
      },
      {
        id: 'store_ops',
        label: 'Kiểm kê Kho, Tem Mã vạch & SOP',
        subtitle: 'Kiểm kê cân bằng 1381/3381, In tem mã vạch/cận date/tem ly & Checklist ATTP',
        icon: ClipboardList,
        iconColorClass: 'text-teal-600 dark:text-teal-400',
        target: { tab: 'erp', erpSubModule: 'store_ops' },
        toggleKey: 'store_ops',
      },
      {
        id: 'dms_franchise',
        label: 'Tuyến Sales DMS & Nhượng quyền',
        subtitle: 'Tuyến thị trường T2–T7 lên đơn SO, Khóa hạn mức nợ, Royalty & Thưởng Rebate',
        icon: Building2,
        iconColorClass: 'text-sky-600 dark:text-sky-400',
        target: { tab: 'erp', erpSubModule: 'dms_franchise' },
        toggleKey: 'dms_franchise',
      },
      {
        id: 'pos_restaurant',
        label: 'POS Nhà hàng / F&B',
        subtitle: 'Sơ đồ bàn, phiếu bếp & tách/gộp bàn',
        icon: UtensilsCrossed,
        iconColorClass: 'text-amber-600 dark:text-amber-400',
        target: { tab: 'erp', erpSubModule: 'pos_restaurant' },
        toggleKey: 'pos_restaurant',
      },
      {
        id: 'subscriptions',
        label: 'Đăng ký định kỳ',
        subtitle: 'Quản lý hợp đồng & gia hạn định kỳ',
        icon: Repeat,
        iconColorClass: 'text-violet-600 dark:text-violet-400',
        target: { tab: 'operations' },
      },
      {
        id: 'rental',
        label: 'Cho thuê tài sản',
        subtitle: 'Lịch thuê chống trùng ngày & tiền cọc',
        icon: CalendarClock,
        iconColorClass: 'text-indigo-600 dark:text-indigo-400',
        target: { tab: 'erp', erpSubModule: 'rental' },
        toggleKey: 'rental',
      },
    ],
  },
  {
    id: 'supply_chain',
    title: 'Chuỗi cung ứng & Sản xuất',
    accentClass: 'text-indigo-700 dark:text-indigo-400',
    apps: [
      {
        id: 'warehouse_wms',
        label: 'Kho vận WMS, HSD & XNT',
        subtitle: 'Thông báo Nhập PO/Xuất SO, FEFO, cận date & Xuất-Nhập-Tồn',
        icon: Warehouse,
        iconColorClass: 'text-indigo-600 dark:text-indigo-400',
        target: { tab: 'erp', erpSubModule: 'warehouse_wms' },
        toggleKey: 'warehouse_wms',
      },
      {
        id: 'inventory',
        label: 'Danh mục Hàng & Mã vạch',
        subtitle: 'Quản lý sản phẩm, giá niêm yết & quét mã vạch',
        icon: Package,
        iconColorClass: 'text-slate-600 dark:text-slate-400',
        target: { tab: 'inventory' },
      },
      {
        id: 'mrp',
        label: 'Sản xuất (MRP / BoM)',
        subtitle: 'Định mức vật tư & lệnh sản xuất',
        icon: Factory,
        iconColorClass: 'text-blue-600 dark:text-blue-400',
        target: { tab: 'erp', erpSubModule: 'mrp_qc' },
        toggleKey: 'mrp_qc',
      },
      {
        id: 'procurement',
        label: 'Mua hàng & RFQ',
        subtitle: 'So sánh báo giá & đối khớp 3 chiều',
        icon: ShoppingBag,
        iconColorClass: 'text-cyan-600 dark:text-cyan-400',
        target: { tab: 'erp', erpSubModule: 'procurement_rfq' },
        toggleKey: 'procurement_rfq',
      },
      {
        id: 'maintenance',
        label: 'Bảo dưỡng Thiết bị',
        subtitle: 'Theo dõi máy móc & bảo trì định kỳ',
        icon: Wrench,
        iconColorClass: 'text-amber-600 dark:text-amber-400',
        target: { tab: 'erp', erpSubModule: 'maintenance' },
        toggleKey: 'maintenance',
      },
      {
        id: 'qc',
        label: 'Kiểm soát Chất lượng',
        subtitle: 'Phiếu QC đầu vào & thành phẩm',
        icon: ShieldCheck,
        iconColorClass: 'text-emerald-600 dark:text-emerald-400',
        target: { tab: 'erp', erpSubModule: 'mrp_qc' },
        toggleKey: 'mrp_qc',
      },
      {
        id: 'iot_barcode',
        label: 'Quét mã vạch / QR',
        subtitle: 'Nhập xuất kho & kiểm kê nhanh',
        icon: QrCode,
        iconColorClass: 'text-slate-600 dark:text-slate-400',
        target: { tab: 'inventory' },
      },
    ],
  },
  {
    id: 'hr',
    title: 'Nhân sự & Đội ngũ',
    accentClass: 'text-slate-700 dark:text-slate-300',
    apps: [
      {
        id: 'employees',
        label: 'Nhân viên & Hợp đồng',
        subtitle: 'Hồ sơ nhân sự, hợp đồng & đánh giá 360°',
        icon: Users,
        iconColorClass: 'text-sky-600 dark:text-sky-400',
        target: { tab: 'erp', erpSubModule: 'hrm_suite' },
        toggleKey: 'hrm_suite',
      },
      {
        id: 'payroll',
        label: 'Bảng lương & Hoa hồng',
        subtitle: 'Tính lương, thưởng KPI & chiết khấu',
        icon: Briefcase,
        iconColorClass: 'text-emerald-600 dark:text-emerald-400',
        target: { tab: 'operations' },
      },
      {
        id: 'planning',
        label: 'Kế hoạch Ca làm việc',
        subtitle: 'Xếp ca chống trùng & xuất bản lịch',
        icon: UserCheck,
        iconColorClass: 'text-indigo-600 dark:text-indigo-400',
        target: { tab: 'erp', erpSubModule: 'planning_referrals' },
        toggleKey: 'planning_referrals',
      },
      {
        id: 'referrals',
        label: 'Giới thiệu Tuyển dụng',
        subtitle: 'Cộng điểm thưởng khi giới thiệu ứng viên',
        icon: Gift,
        iconColorClass: 'text-rose-600 dark:text-rose-400',
        target: { tab: 'erp', erpSubModule: 'planning_referrals' },
        toggleKey: 'planning_referrals',
      },
      {
        id: 'fleet',
        label: 'Quản lý Đội xe',
        subtitle: 'Biển số, đăng kiểm, bảo hiểm & xăng dầu',
        icon: Car,
        iconColorClass: 'text-slate-600 dark:text-slate-400',
        target: { tab: 'erp', erpSubModule: 'fleet' },
        toggleKey: 'fleet',
      },
      {
        id: 'elearning',
        label: 'Đào tạo Trực tuyến (LMS)',
        subtitle: 'Khóa học nội bộ & chấm điểm trắc nghiệm',
        icon: GraduationCap,
        iconColorClass: 'text-violet-600 dark:text-violet-400',
        target: { tab: 'erp', erpSubModule: 'knowledge_lms' },
        toggleKey: 'knowledge_lms',
      },
    ],
  },
  {
    id: 'collab_productivity',
    title: 'Cộng tác, Họp Video & Studio',
    accentClass: 'text-purple-700 dark:text-purple-400',
    apps: [
      {
        id: 'discuss_meet',
        label: 'Thảo luận & Họp Video',
        subtitle: 'Chat phòng ban, gọi thoại & họp Video nhóm',
        icon: Video,
        iconColorClass: 'text-emerald-600 dark:text-emerald-400',
        target: { tab: 'erp', erpSubModule: 'discuss' },
        toggleKey: 'discuss',
      },
      {
        id: 'studio',
        label: 'KOVA Studio',
        subtitle: 'Tự thiết kế ứng dụng & biểu mẫu không cần code',
        icon: Blocks,
        iconColorClass: 'text-purple-600 dark:text-purple-400',
        target: { tab: 'erp', erpSubModule: 'studio' },
        toggleKey: 'studio',
      },
      {
        id: 'workspace_docs',
        label: 'Kho Tài liệu Không gian số',
        subtitle: 'Lưu trữ tập trung theo thư mục phòng ban',
        icon: FolderOpen,
        iconColorClass: 'text-amber-600 dark:text-amber-400',
        target: { tab: 'erp', erpSubModule: 'docs_sheets_esg' },
        toggleKey: 'docs_sheets_esg',
      },
      {
        id: 'knowledge',
        label: 'Kho Kiến thức (Wiki)',
        subtitle: 'Quy trình SOP & hướng dẫn vận hành',
        icon: BookOpen,
        iconColorClass: 'text-blue-600 dark:text-blue-400',
        target: { tab: 'erp', erpSubModule: 'knowledge_lms' },
        toggleKey: 'knowledge_lms',
      },
      {
        id: 'timesheets',
        label: 'Timesheet & Ngân sách',
        subtitle: 'Chấm công giờ dự án & kiểm soát ngân sách',
        icon: Clock,
        iconColorClass: 'text-cyan-600 dark:text-cyan-400',
        target: { tab: 'erp', erpSubModule: 'timesheet_budget' },
        toggleKey: 'timesheet_budget',
      },
      {
        id: 'projects',
        label: 'Dự án & Công việc',
        subtitle: 'Quản lý đầu việc, lịch hẹn & tiến độ',
        icon: ClipboardList,
        iconColorClass: 'text-slate-600 dark:text-slate-400',
        target: { tab: 'tasks' },
      },
    ],
  },
  {
    id: 'marketing_web',
    title: 'Marketing, Đa kênh & Sự kiện',
    accentClass: 'text-orange-600 dark:text-orange-400',
    apps: [
      {
        id: 'omnichannel',
        label: 'Hộp thư Đa kênh',
        subtitle: 'Zalo, Facebook, SMS & khách hàng tập trung',
        icon: Inbox,
        iconColorClass: 'text-sky-600 dark:text-sky-400',
        target: { tab: 'inbox' },
      },
      {
        id: 'mkt_auto',
        label: 'Tự động hóa Marketing',
        subtitle: 'Kịch bản chăm sóc, email & chiến dịch MXH',
        icon: Mail,
        iconColorClass: 'text-orange-600 dark:text-orange-400',
        target: { tab: 'automation' },
      },
      {
        id: 'events',
        label: 'Sự kiện & Check-in QR',
        subtitle: 'Đăng ký khách mời & quét vé 1 chạm',
        icon: CalendarDays,
        iconColorClass: 'text-rose-600 dark:text-rose-400',
        target: { tab: 'erp', erpSubModule: 'events_surveys' },
        toggleKey: 'events_surveys',
      },
      {
        id: 'surveys',
        label: 'Khảo sát Khách hàng',
        subtitle: 'Thu thập ý kiến đại lý & thống kê tỷ lệ',
        icon: MessageSquare,
        iconColorClass: 'text-teal-600 dark:text-teal-400',
        target: { tab: 'erp', erpSubModule: 'events_surveys' },
        toggleKey: 'events_surveys',
      },
      {
        id: 'b2b_portal',
        label: 'Cổng B2B & POSM',
        subtitle: 'Catalogue, Spec Sheet & cổng đặt sỉ đại lý',
        icon: Globe,
        iconColorClass: 'text-indigo-600 dark:text-indigo-400',
        target: { tab: 'operations' },
      },
      {
        id: 'helpdesk',
        label: 'Hỗ trợ & Báo cáo Lãi lỗ',
        subtitle: 'Bảo hành, phân tích doanh thu & AI báo cáo',
        icon: BarChart3,
        iconColorClass: 'text-violet-600 dark:text-violet-400',
        target: { tab: 'reports' },
      },
    ],
  },
  {
    id: 'admin_utilities',
    title: 'Quản trị Hệ thống & Tiện ích',
    accentClass: 'text-slate-700 dark:text-slate-300',
    apps: [
      {
        id: 'admin_center',
        label: 'Quản trị Hệ thống & Phân quyền',
        subtitle: 'Nhân sự, bảo mật 2FA, thương mại, sao lưu & phát hành',
        icon: ShieldCheck,
        iconColorClass: 'text-slate-700 dark:text-slate-300',
        target: { tab: 'settings', subTab: 'members' },
      },
      {
        id: 'studio_voice_settings',
        label: 'Giọng đọc AI Studio (6 giọng)',
        subtitle: 'Chọn và nghe thử 6 giọng Studio miễn phí chuẩn Production',
        icon: Volume2,
        iconColorClass: 'text-indigo-600 dark:text-indigo-400',
        target: { tab: 'settings', subTab: 'experience' },
      },
      {
        id: 'arcade_games',
        label: 'Góc Giải Trí · 5 Mini-Games',
        subtitle: 'Cờ Caro AI, 2048, Rắn Săn Mồi, Lật Thẻ Trí Nhớ & Phản Xạ 30s',
        icon: Gamepad2,
        iconColorClass: 'text-pink-600 dark:text-pink-400',
        target: { tab: 'games' },
      },
    ],
  },
];

// Keep unused icons cleanly referenced if needed by extra shortcuts
const _extraIcons = { Building2, Headphones, PhoneCall, Sparkles };
void _extraIcons;

const PRESET_DEFINITIONS: Array<{
  id: ErpIndustryPreset;
  label: string;
  desc: string;
  disabledModules: ErpSubModuleId[];
}> = [
  {
    id: 'all',
    label: 'Toàn diện (Đầy đủ 28 phân hệ)',
    desc: 'Bật toàn bộ hệ sinh thái ERP FMCG, Kiểm soát 360°, Chuỗi bán lẻ/F&B, KDS, Loyalty, P&L Chi nhánh & Studio.',
    disabledModules: [],
  },
  {
    id: 'retail_pos',
    label: 'Bán lẻ & Chuỗi FMCG',
    desc: 'Ưu tiên Bán hàng SO, POS Bán lẻ/Loyalty, Kho WMS/HSD, Két tiền, P&L Chuỗi & Kế toán 131/331.',
    disabledModules: ['mrp_qc', 'pos_restaurant', 'rental', 'timesheet_budget', 'maintenance'],
  },
  {
    id: 'manufacturing',
    label: 'Sản xuất & Phân phối',
    desc: 'Ưu tiên MRP/QC, Kho WMS FEFO, Bán hàng SO, Kế toán kép, Mua hàng PO & Đội xe.',
    disabledModules: ['pos_restaurant', 'rental'],
  },
  {
    id: 'fnb_restaurant',
    label: 'Chuỗi Nhà hàng / Café (F&B)',
    desc: 'Tối ưu Bếp KDS/Food Cost, POS F&B, Loyalty/Voucher, Điều chuyển Kho, Két tiền & P&L Chuỗi.',
    disabledModules: ['rental', 'fleet', 'timesheet_budget'],
  },
  {
    id: 'service_agency',
    label: 'Dịch vụ & Dự án',
    desc: 'Tập trung Timesheet, Phê duyệt, Ký số, Studio, Sự kiện & Thảo luận Video.',
    disabledModules: ['mrp_qc', 'pos_restaurant', 'maintenance', 'warehouse_wms', 'chain_ops'],
  },
];

const ERP_MODULE_LABELS: Record<ErpSubModuleId, string> = {
  cash_treasury: 'Két tiền mặt, Quỹ Thu Chi, Chốt ca & Nộp tiền Chuỗi',
  chain_ops: 'Vận hành Chuỗi F&B: Bếp KDS, Food Cost %, Điều chuyển & Hủy hàng',
  retail_loyalty: 'POS Bán lẻ Mã vạch, Đổi/Trả hàng, Loyalty & Khuyến mãi',
  chain_finance: 'P&L theo Chi nhánh, Tái đặt hàng Min/Max, TSCĐ 211/214 & Đối soát',
  store_ops: 'Kiểm kê Kho thực tế (Cycle Count), In Tem Mã vạch/Ly & Checklist SOP ATTP',
  omnichannel_tax: 'Đặt món QR tại bàn, Trung tâm Đơn Giao hàng & Hóa đơn Điện tử VAT (1331/3331)',
  dms_franchise: 'Tuyến Bán hàng FMCG (DMS), Nhượng quyền, Khóa Hạn mức Nợ & Royalty/Rebate',
  power_governance: 'Nhập Excel Hàng loạt, POS Ngoại tuyến, Phân quyền Chi nhánh & Khóa sổ Kỳ',
  enterprise_suite: 'Điều hành Cao cấp Enterprise: Dự báo 13 tuần, Hợp nhất P&L, Rebate, Truy xuất Lô & RBAC',
  sales_fmcg: 'Bán hàng FMCG & Đơn SO (Tự đẩy Công nợ 131 & Kho)',
  warehouse_wms: 'Kho vận WMS đa chi nhánh, Lô/HSD FEFO & Báo cáo XNT',
  accounting_gl: 'Kế toán Bút toán kép & Công nợ 131 / 331',
  procurement_rfq: 'Mua hàng RFQ & PO (Tự báo Kho nhập & Công nợ 331)',
  approvals: 'Phê duyệt đa cấp (Chi phí, Mua sắm, Hợp đồng)',
  esign: 'Ký tên điện tử (Chữ ký tay & SHA-256)',
  discuss: 'Thảo luận nội bộ & Họp Video trực tuyến',
  mrp_qc: 'Sản xuất (MRP / BoM) & Chất lượng (QC)',
  hrm_suite: 'Nhân sự Toàn diện (HRM)',
  maintenance: 'Bảo dưỡng Thiết bị & Máy móc',
  planning_referrals: 'Kế hoạch Ca làm & Giới thiệu Tuyển dụng',
  docs_sheets_esg: 'Tài liệu, Bảng tính Tương tác & ESG',
  studio: 'KOVA Studio (Tự thiết kế Biểu mẫu)',
  pos_restaurant: 'POS Nhà hàng / F&B (Tự trừ kho nguyên liệu FEFO)',
  rental: 'Quản lý Cho thuê (Rental)',
  fleet: 'Quản lý Đội xe (Fleet)',
  timesheet_budget: 'Timesheet Dự án & Ngân sách',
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Kho Ứng dụng KOVA ERP"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] sm:max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border-t sm:border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 pb-safe sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Top bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 border-b border-slate-200 px-4 sm:px-5 py-3 sm:py-4 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
                <Grid2x2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Kho Ứng dụng KOVA ERP
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                  {LAUNCHER_CATEGORIES.length} nhóm nghiệp vụ ·{' '}
                  {LAUNCHER_CATEGORIES.reduce((sum, c) => sum + c.apps.length, 0)} ứng dụng đồng bộ
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="sm:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400"
              aria-label="Đóng kho ứng dụng"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {!manageMode && (
              <div className="relative flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute left-3 sm:left-2.5 top-1/2 -translate-y-1/2 h-4 sm:h-3.5 w-4 sm:w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm nhanh ứng dụng..."
                  className="h-10 sm:h-8.5 w-full sm:w-52 rounded-xl sm:rounded-lg border border-slate-200 bg-slate-50 pl-9 sm:pl-8 pr-3 text-sm sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            {canConfigure && (
              <button
                type="button"
                onClick={() => (manageMode ? setManageMode(false) : openManageMode())}
                className="inline-flex h-10 sm:h-8.5 items-center gap-1.5 rounded-xl sm:rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span>{manageMode ? 'Kho ứng dụng' : 'Bật/Tắt'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="hidden sm:inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              aria-label="Đóng kho ứng dụng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {feedback && (
          <div className="border-b border-slate-200 bg-slate-50 px-4 sm:px-5 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            {feedback}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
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
                    Tùy chỉnh chi tiết {Object.keys(ERP_MODULE_LABELS).length} phân hệ ERP mở rộng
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
            <div className="space-y-6">
              {LAUNCHER_CATEGORIES.map((cat) => {
                const visibleApps = cat.apps.filter((app) => {
                  if (!q) return true;
                  return (
                    app.label.toLowerCase().includes(q) ||
                    app.subtitle.toLowerCase().includes(q) ||
                    cat.title.toLowerCase().includes(q)
                  );
                });
                if (visibleApps.length === 0) return null;

                return (
                  <section key={cat.id}>
                    <h3
                      className={`mb-2.5 text-xs font-semibold tracking-tight ${cat.accentClass}`}
                    >
                      {cat.title}
                    </h3>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-2 sm:gap-2.5 lg:grid-cols-3">
                      {visibleApps.map((app) => {
                        const Icon = app.icon;
                        const isDisabled = Boolean(app.toggleKey && disabledSet.has(app.toggleKey));
                        return (
                          <button
                            key={app.id}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              onSelectTarget(app.target);
                              onClose();
                            }}
                            className={`flex flex-col sm:flex-row items-center sm:items-start gap-2 sm:gap-3 rounded-2xl sm:rounded-xl border p-2.5 sm:p-3 text-center sm:text-left transition-all active:scale-[0.98] cursor-pointer ${
                              isDisabled
                                ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-50 dark:border-slate-800 dark:bg-slate-900/40'
                                : 'border-slate-200/80 bg-white hover:border-slate-400 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <div className="flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl sm:rounded-lg border border-slate-200/80 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
                              <Icon className={`h-5 w-5 sm:h-4.5 sm:w-4.5 ${app.iconColorClass}`} />
                            </div>
                            <div className="min-w-0 w-full sm:flex-1">
                              <div className="flex items-center justify-center sm:justify-between gap-1.5">
                                <span className="line-clamp-2 sm:truncate text-[11px] sm:text-xs font-semibold leading-tight text-slate-900 dark:text-slate-100">
                                  {app.label}
                                </span>
                                {isDisabled && (
                                  <span className="hidden sm:inline shrink-0 text-[10px] text-slate-400">
                                    Đang ẩn
                                  </span>
                                )}
                              </div>
                              <p className="hidden sm:block mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                                {app.subtitle}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
