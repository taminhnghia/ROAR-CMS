import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  Banknote,
  BarChart3,
  Bell,
  Blocks,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Car,
  Check,
  ChefHat,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Command,
  Crown,
  Factory,
  FileSignature,
  FileSpreadsheet,
  Grid2x2,
  MapPin,
  MessageSquare,
  Plus,
  QrCode,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Stamp,
  UserCheck,
  Users,
  UtensilsCrossed,
  Warehouse,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ErpModulesConfig,
  ErpSubModuleId,
  ErpSuiteState,
} from '../types/erpTypes';
import { memberAuthFetch } from '../utils/memberAuth';
import { safeReadApiJson } from '../utils/safeApiJson';
import { fetchErpCloudSnapshot, saveErpCloudSnapshot } from '../services/erpCloudSync';
import { MobileModulePicker, type MobilePickerGroup } from './ui/CompactTabBar';
import { ErpCoreModulesPanel } from './erp/ErpCoreModulesPanel';
import { ErpIndustryModulesPanel } from './erp/ErpIndustryModulesPanel';
import { ErpCollabModulesPanel } from './erp/ErpCollabModulesPanel';
import { ErpGovernanceModulesPanel } from './erp/ErpGovernanceModulesPanel';
import { ErpOpsExtendedPanel } from './erp/ErpOpsExtendedPanel';
import { ErpDigitalModulesPanel } from './erp/ErpDigitalModulesPanel';
import { ErpSalesFmcgPanel } from './erp/ErpSalesFmcgPanel';
import { ErpWarehouseWmsPanel } from './erp/ErpWarehouseWmsPanel';
import { ErpCashTreasuryPanel } from './erp/ErpCashTreasuryPanel';
import { ErpChainOpsPanel } from './erp/ErpChainOpsPanel';
import { ErpRetailLoyaltyPanel } from './erp/ErpRetailLoyaltyPanel';
import { ErpChainFinancePanel } from './erp/ErpChainFinancePanel';
import { ErpStoreOpsPanel } from './erp/ErpStoreOpsPanel';
import { ErpOmnichannelTaxPanel } from './erp/ErpOmnichannelTaxPanel';
import { ErpDmsFranchisePanel } from './erp/ErpDmsFranchisePanel';
import { ErpPowerGovernancePanel } from './erp/ErpPowerGovernancePanel';
import { ErpEnterpriseSuitePanel } from './erp/ErpEnterpriseSuitePanel';
import { ERP_QUICK_CREATE_LABEL, ErpQuickCreateModal } from './erp/ErpQuickCreateModal';
import { ErpCommandPalette } from './erp/ErpCommandPalette';
import { ErpRecordDetailDrawer, type ErpDetailTarget } from './erp/ErpRecordDetailDrawer';

type ErpGroupKey = 'governance' | 'core' | 'industry' | 'collab';

interface ErpModuleTabDef {
  id: ErpSubModuleId;
  group: ErpGroupKey;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ERP_GROUPS: Array<{ key: ErpGroupKey; label: string; shortLabel: string }> = [
  { key: 'governance', label: 'Quản trị & Phê duyệt', shortLabel: 'Quản trị' },
  { key: 'core', label: 'Bán hàng, Kho WMS & Tài chính', shortLabel: 'Lõi FMCG' },
  { key: 'industry', label: 'Vận hành & Ngành', shortLabel: 'Vận hành' },
  { key: 'collab', label: 'Cộng tác & Chuyển đổi số', shortLabel: 'Cộng tác' },
];

type ToolbarAccentKey = 'indigo' | 'blue' | 'emerald' | 'amber' | 'teal' | 'violet' | 'orange' | 'rose' | 'sky';

const TOOLBAR_ACCENT_STYLES: Record<
  ToolbarAccentKey,
  {
    topStripe: string;
    switcherBtn: string;
    iconText: string;
    siblingActive: string;
    siblingHover: string;
    groupText: string;
    dropdownActive: string;
  }
> = {
  indigo: {
    topStripe: 'border-t-2 border-t-indigo-500 dark:border-t-indigo-400',
    switcherBtn:
      'border-indigo-200/90 bg-indigo-50/90 text-indigo-900 hover:bg-indigo-100/80 dark:border-indigo-800/80 dark:bg-indigo-950/60 dark:text-indigo-100 dark:hover:bg-indigo-950',
    iconText: 'text-indigo-600 dark:text-indigo-400',
    siblingActive:
      'bg-indigo-600 text-white shadow-xs dark:bg-indigo-500 dark:text-white',
    siblingHover:
      'text-slate-600 hover:bg-indigo-50/80 hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300',
    groupText: 'text-indigo-700 dark:text-indigo-300',
    dropdownActive: 'bg-indigo-600 text-white dark:bg-indigo-500 dark:text-white',
  },
  blue: {
    topStripe: 'border-t-2 border-t-blue-500 dark:border-t-blue-400',
    switcherBtn:
      'border-blue-200/90 bg-blue-50/90 text-blue-900 hover:bg-blue-100/80 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-100 dark:hover:bg-blue-950',
    iconText: 'text-blue-600 dark:text-blue-400',
    siblingActive:
      'bg-blue-600 text-white shadow-xs dark:bg-blue-500 dark:text-white',
    siblingHover:
      'text-slate-600 hover:bg-blue-50/80 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-blue-950/40 dark:hover:text-blue-300',
    groupText: 'text-blue-700 dark:text-blue-300',
    dropdownActive: 'bg-blue-600 text-white dark:bg-blue-500 dark:text-white',
  },
  emerald: {
    topStripe: 'border-t-2 border-t-emerald-500 dark:border-t-emerald-400',
    switcherBtn:
      'border-emerald-200/90 bg-emerald-50/90 text-emerald-900 hover:bg-emerald-100/80 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-100 dark:hover:bg-emerald-950',
    iconText: 'text-emerald-600 dark:text-emerald-400',
    siblingActive:
      'bg-emerald-600 text-white shadow-xs dark:bg-emerald-500 dark:text-white',
    siblingHover:
      'text-slate-600 hover:bg-emerald-50/80 hover:text-emerald-700 dark:text-slate-300 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300',
    groupText: 'text-emerald-700 dark:text-emerald-300',
    dropdownActive: 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-white',
  },
  amber: {
    topStripe: 'border-t-2 border-t-amber-500 dark:border-t-amber-400',
    switcherBtn:
      'border-amber-200/90 bg-amber-50/90 text-amber-900 hover:bg-amber-100/80 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-100 dark:hover:bg-amber-950',
    iconText: 'text-amber-600 dark:text-amber-400',
    siblingActive:
      'bg-amber-600 text-white shadow-xs dark:bg-amber-500 dark:text-slate-950',
    siblingHover:
      'text-slate-600 hover:bg-amber-50/80 hover:text-amber-800 dark:text-slate-300 dark:hover:bg-amber-950/40 dark:hover:text-amber-300',
    groupText: 'text-amber-700 dark:text-amber-300',
    dropdownActive: 'bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950',
  },
  teal: {
    topStripe: 'border-t-2 border-t-teal-500 dark:border-t-teal-400',
    switcherBtn:
      'border-teal-200/90 bg-teal-50/90 text-teal-900 hover:bg-teal-100/80 dark:border-teal-800/80 dark:bg-teal-950/60 dark:text-teal-100 dark:hover:bg-teal-950',
    iconText: 'text-teal-600 dark:text-teal-400',
    siblingActive:
      'bg-teal-600 text-white shadow-xs dark:bg-teal-500 dark:text-white',
    siblingHover:
      'text-slate-600 hover:bg-teal-50/80 hover:text-teal-700 dark:text-slate-300 dark:hover:bg-teal-950/40 dark:hover:text-teal-300',
    groupText: 'text-teal-700 dark:text-teal-300',
    dropdownActive: 'bg-teal-600 text-white dark:bg-teal-500 dark:text-white',
  },
  violet: {
    topStripe: 'border-t-2 border-t-violet-500 dark:border-t-violet-400',
    switcherBtn:
      'border-violet-200/90 bg-violet-50/90 text-violet-900 hover:bg-violet-100/80 dark:border-violet-800/80 dark:bg-violet-950/60 dark:text-violet-100 dark:hover:bg-violet-950',
    iconText: 'text-violet-600 dark:text-violet-400',
    siblingActive:
      'bg-violet-600 text-white shadow-xs dark:bg-violet-500 dark:text-white',
    siblingHover:
      'text-slate-600 hover:bg-violet-50/80 hover:text-violet-700 dark:text-slate-300 dark:hover:bg-violet-950/40 dark:hover:text-violet-300',
    groupText: 'text-violet-700 dark:text-violet-300',
    dropdownActive: 'bg-violet-600 text-white dark:bg-violet-500 dark:text-white',
  },
  orange: {
    topStripe: 'border-t-2 border-t-orange-500 dark:border-t-orange-400',
    switcherBtn:
      'border-orange-200/90 bg-orange-50/90 text-orange-900 hover:bg-orange-100/80 dark:border-orange-800/80 dark:bg-orange-950/60 dark:text-orange-100 dark:hover:bg-orange-950',
    iconText: 'text-orange-600 dark:text-orange-400',
    siblingActive:
      'bg-orange-600 text-white shadow-xs dark:bg-orange-500 dark:text-white',
    siblingHover:
      'text-slate-600 hover:bg-orange-50/80 hover:text-orange-700 dark:text-slate-300 dark:hover:bg-orange-950/40 dark:hover:text-orange-300',
    groupText: 'text-orange-700 dark:text-orange-300',
    dropdownActive: 'bg-orange-600 text-white dark:bg-orange-500 dark:text-white',
  },
  rose: {
    topStripe: 'border-t-2 border-t-rose-500 dark:border-t-rose-400',
    switcherBtn:
      'border-rose-200/90 bg-rose-50/90 text-rose-900 hover:bg-rose-100/80 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-100 dark:hover:bg-rose-950',
    iconText: 'text-rose-600 dark:text-rose-400',
    siblingActive:
      'bg-rose-600 text-white shadow-xs dark:bg-rose-500 dark:text-white',
    siblingHover:
      'text-slate-600 hover:bg-rose-50/80 hover:text-rose-700 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-300',
    groupText: 'text-rose-700 dark:text-rose-300',
    dropdownActive: 'bg-rose-600 text-white dark:bg-rose-500 dark:text-white',
  },
  sky: {
    topStripe: 'border-t-2 border-t-sky-500 dark:border-t-sky-400',
    switcherBtn:
      'border-sky-200/90 bg-sky-50/90 text-sky-900 hover:bg-sky-100/80 dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-100 dark:hover:bg-sky-950',
    iconText: 'text-sky-600 dark:text-sky-400',
    siblingActive:
      'bg-sky-600 text-white shadow-xs dark:bg-sky-500 dark:text-white',
    siblingHover:
      'text-slate-600 hover:bg-sky-50/80 hover:text-sky-700 dark:text-slate-300 dark:hover:bg-sky-950/40 dark:hover:text-sky-300',
    groupText: 'text-sky-700 dark:text-sky-300',
    dropdownActive: 'bg-sky-600 text-white dark:bg-sky-500 dark:text-white',
  },
};

const ERP_GROUP_ACCENT: Record<ErpGroupKey, ToolbarAccentKey> = {
  governance: 'indigo',
  core: 'blue',
  industry: 'orange',
  collab: 'sky',
};

const ERP_MODULE_ACCENT: Record<ErpSubModuleId, ToolbarAccentKey> = {
  enterprise_suite: 'indigo',
  approvals: 'amber',
  esign: 'sky',
  planning_referrals: 'teal',
  studio: 'violet',
  power_governance: 'indigo',
  sales_fmcg: 'blue',
  warehouse_wms: 'amber',
  cash_treasury: 'emerald',
  chain_ops: 'orange',
  retail_loyalty: 'rose',
  chain_finance: 'indigo',
  store_ops: 'teal',
  omnichannel_tax: 'sky',
  dms_franchise: 'blue',
  accounting_gl: 'emerald',
  procurement_rfq: 'violet',
  mrp_qc: 'orange',
  hrm_suite: 'rose',
  maintenance: 'amber',
  pos_restaurant: 'orange',
  rental: 'teal',
  fleet: 'sky',
  timesheet_budget: 'indigo',
  discuss: 'emerald',
  docs_sheets_esg: 'blue',
  knowledge_lms: 'violet',
  events_surveys: 'rose',
};

const ERP_MODULES: ErpModuleTabDef[] = [
  {
    id: 'enterprise_suite',
    group: 'governance',
    label: 'Kiểm soát 360°, Dự báo & Enterprise',
    shortLabel: 'Kiểm soát 360°',
    subtitle: 'Kiểm soát chéo 8 đầu mối, Dự báo What-If 90 ngày, 4 Lưu đồ sống, Hợp nhất P&L, Rebate & RBAC',
    icon: Crown,
  },
  {
    id: 'approvals',
    group: 'governance',
    label: 'Phê duyệt Đa cấp & Điều chỉnh',
    shortLabel: 'Phê duyệt',
    subtitle: 'Trình dựng luồng duyệt 1–3 cấp theo hạn mức, vòng lặp Yêu cầu Điều chỉnh tại chỗ & lịch sử ký',
    icon: Stamp,
  },
  {
    id: 'power_governance',
    group: 'governance',
    label: 'Nhập Excel, POS Offline & Khóa sổ Kỳ',
    shortLabel: 'Khóa sổ & Excel',
    subtitle: 'Nhập Excel hàng loạt có kiểm tra lỗi, Hàng đợi POS Ngoại tuyến, Phân quyền Chi nhánh & Khóa kỳ kế toán',
    icon: ShieldCheck,
  },
  {
    id: 'esign',
    group: 'governance',
    label: 'Ký tên điện tử',
    shortLabel: 'Ký điện tử',
    subtitle: 'Ký tay trên màn hình cảm ứng/chuột & cấp mã kiểm chứng toàn vẹn SHA-256',
    icon: FileSignature,
  },
  {
    id: 'planning_referrals',
    group: 'governance',
    label: 'Ca làm & Giới thiệu',
    shortLabel: 'Ca làm',
    subtitle: 'Xếp ca chống trùng lịch, xuất bản ca & điểm thưởng giới thiệu ứng viên',
    icon: UserCheck,
  },
  {
    id: 'studio',
    group: 'governance',
    label: 'KOVA Studio',
    shortLabel: 'Studio',
    subtitle: 'Tự thiết kế biểu mẫu & ứng dụng quản lý không cần lập trình cho đội ngũ',
    icon: Blocks,
  },
  {
    id: 'sales_fmcg',
    group: 'core',
    label: 'Bán hàng FMCG & Đơn SO',
    shortLabel: 'Bán hàng SO',
    subtitle: 'Báo giá, Bảng giá đa tầng, Đơn SO, Giao từng phần/Backorder, Trả hàng Credit Note & Hoa hồng',
    icon: ShoppingCart,
  },
  {
    id: 'warehouse_wms',
    group: 'core',
    label: 'Kho vận WMS, HSD & XNT',
    shortLabel: 'Kho WMS',
    subtitle: 'Nhập PO / Xuất SO FEFO, Kệ Bin/Zone, Đa ĐVT Xé lẻ, Reserve/Wave Picking, Truy vết 2 chiều & Tuổi tồn',
    icon: Warehouse,
  },
  {
    id: 'cash_treasury',
    group: 'core',
    label: 'Két tiền mặt, Thu chi & Nộp tiền',
    shortLabel: 'Két & Quỹ',
    subtitle: 'Két tiền mặt chuỗi bán lẻ/F&B, Phiếu Thu/Chi công nợ 131/331, Kiểm đếm chốt ca & Nộp tiền về Tổng Cty',
    icon: Banknote,
  },
  {
    id: 'chain_ops',
    group: 'core',
    label: 'Bếp KDS, Định lượng & Điều chuyển',
    shortLabel: 'Chuỗi F&B',
    subtitle: 'Màn hình Bếp KDS & tách bill, Định lượng BoM Food Cost %, Điều chuyển Kho tổng ↔ Chi nhánh & Hủy hàng',
    icon: ChefHat,
  },
  {
    id: 'retail_loyalty',
    group: 'core',
    label: 'POS Bán lẻ, Loyalty & Khuyến mãi',
    shortLabel: 'Bán lẻ POS',
    subtitle: 'Quầy POS quét mã vạch, Đổi/Trả hàng, Thành viên tích điểm, Thẻ quà tặng 3387 & Happy Hour',
    icon: Award,
  },
  {
    id: 'chain_finance',
    group: 'core',
    label: 'P&L Chuỗi, TSCĐ, Min/Max & Đối soát',
    shortLabel: 'P&L Chuỗi',
    subtitle: 'Lãi/Lỗ P&L từng chi nhánh, Tái đặt hàng Min/Max, Khấu hao TSCĐ 211/214, Đối soát sàn & Tự động hóa',
    icon: BarChart3,
  },
  {
    id: 'store_ops',
    group: 'core',
    label: 'Kiểm kê Kho, Tem Mã vạch & SOP Ca',
    shortLabel: 'Kiểm kê & SOP',
    subtitle: 'Kiểm kê kho cân bằng TK 1381/3381, In tem mã vạch/cận date/tem ly F&B & Checklist ATTP',
    icon: ClipboardCheck,
  },
  {
    id: 'omnichannel_tax',
    group: 'core',
    label: 'QR Đặt món, Sàn Giao hàng & HĐĐT VAT',
    shortLabel: 'Đa kênh & VAT',
    subtitle: 'Đặt món QR tại bàn đẩy KDS, Gom đơn Grab/Shopee/Be & Hóa đơn Điện tử VAT (TK 1331/3331)',
    icon: QrCode,
  },
  {
    id: 'dms_franchise',
    group: 'core',
    label: 'Tuyến Sales FMCG (DMS) & Nhượng quyền',
    shortLabel: 'DMS & Đại lý',
    subtitle: 'Tuyến bán hàng T2–T7 check-in lên đơn SO, Khóa hạn mức nợ đại lý, Phí Royalty & Thưởng Rebate',
    icon: MapPin,
  },
  {
    id: 'accounting_gl',
    group: 'core',
    label: 'Kế toán & Công nợ 131/331',
    shortLabel: 'Kế toán',
    subtitle: 'Sổ cái TT200/TT133, Tuổi nợ & Bù trừ 131↔331, Lệnh chi loạt, Phân bổ 242, Tạm ứng 141 & Kết chuyển 911',
    icon: Scale,
  },
  {
    id: 'procurement_rfq',
    group: 'core',
    label: 'Mua hàng RFQ & PO',
    shortLabel: 'Mua hàng',
    subtitle: 'Đề xuất PR & Gom đơn, Giá HĐ NCC, RFQ/PO 3-Way Match, Trả hàng NCC, Landed Cost & Scorecard OTIF',
    icon: ShoppingBag,
  },
  {
    id: 'mrp_qc',
    group: 'core',
    label: 'Sản xuất (MRP) & QC',
    shortLabel: 'Sản xuất',
    subtitle: 'Định mức BoM, lệnh sản xuất tự định khoản & kiểm định chất lượng',
    icon: Factory,
  },
  {
    id: 'hrm_suite',
    group: 'core',
    label: 'Nhân sự (HRM)',
    shortLabel: 'Nhân sự',
    subtitle: 'Nghỉ phép, hợp đồng lao động, tuyển dụng Kanban & đánh giá 360°',
    icon: Users,
  },
  {
    id: 'maintenance',
    group: 'industry',
    label: 'Bảo dưỡng Thiết bị',
    shortLabel: 'Bảo dưỡng',
    subtitle: 'Danh mục máy móc, phiếu sự cố/định kỳ Kanban & đồng bộ trạng thái tài sản',
    icon: Wrench,
  },
  {
    id: 'pos_restaurant',
    group: 'industry',
    label: 'POS Nhà hàng / F&B',
    shortLabel: 'POS F&B',
    subtitle: 'Sơ đồ bàn, gửi phiếu bếp, chuyển/gộp bàn & thanh toán ghi sổ',
    icon: UtensilsCrossed,
  },
  {
    id: 'rental',
    group: 'industry',
    label: 'Cho thuê (Rental)',
    shortLabel: 'Cho thuê',
    subtitle: 'Đặt lịch tài sản chống trùng ngày, quản lý tiền cọc & bàn giao',
    icon: CalendarClock,
  },
  {
    id: 'fleet',
    group: 'industry',
    label: 'Đội xe (Fleet)',
    shortLabel: 'Đội xe',
    subtitle: 'Theo dõi biển số, hạn đăng kiểm/bảo hiểm & chi phí xăng dầu',
    icon: Car,
  },
  {
    id: 'timesheet_budget',
    group: 'industry',
    label: 'Timesheet & Ngân sách',
    shortLabel: 'Ngân sách',
    subtitle: 'Chấm công giờ dự án Billable & cảnh báo vượt ngân sách phòng ban',
    icon: Clock,
  },
  {
    id: 'discuss',
    group: 'collab',
    label: 'Thảo luận & Họp Video',
    shortLabel: 'Thảo luận',
    subtitle: 'Kênh chat phòng ban, gọi thoại & họp Video trực tuyến chia sẻ màn hình',
    icon: MessageSquare,
  },
  {
    id: 'docs_sheets_esg',
    group: 'collab',
    label: 'Tài liệu, Bảng tính & ESG',
    shortLabel: 'Tài liệu',
    subtitle: 'Thư mục tài liệu, bảng tính trực tuyến xuất Excel & theo dõi chỉ số ESG',
    icon: FileSpreadsheet,
  },
  {
    id: 'knowledge_lms',
    group: 'collab',
    label: 'Kiến thức & Đào tạo',
    shortLabel: 'Kiến thức',
    subtitle: 'Kho tài liệu SOP nội bộ & khóa học eLearning chấm điểm trắc nghiệm',
    icon: BookOpen,
  },
  {
    id: 'events_surveys',
    group: 'collab',
    label: 'Sự kiện & Khảo sát',
    shortLabel: 'Sự kiện',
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
  currentUserName?: string;
  autoJoinMeetRoomId?: string | null;
  onClearAutoJoinMeet?: () => void;
}

export const ErpSuiteWorkspaceView: React.FC<ErpSuiteWorkspaceViewProps> = ({
  activeSubModule,
  onSelectSubModule,
  modulesConfig,
  onOpenAppLauncher,
  isManager,
  currentUserName = 'Thành viên KOVA',
  autoJoinMeetRoomId,
  onClearAutoJoinMeet,
}) => {
  const [state, setState] = useState<ErpSuiteState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [globalQuery, setGlobalQuery] = useState('');
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [showActivityLog, setShowActivityLog] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [alertsBusy, setAlertsBusy] = useState(false);
  const [alertsNotice, setAlertsNotice] = useState<string | null>(null);
  const [desktopMenuOpen, setDesktopMenuOpen] = useState(false);
  const [menuQuery, setMenuQuery] = useState('');
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<ErpDetailTarget | null>(null);
  const desktopMenuRef = useRef<HTMLDivElement | null>(null);
  const cloudHydratedRef = useRef(false);
  const cloudSaveTimerRef = useRef<number | null>(null);

  const scheduleCloudBackup = useCallback(
    (snapshot: ErpSuiteState) => {
      if (cloudSaveTimerRef.current) {
        window.clearTimeout(cloudSaveTimerRef.current);
      }
      cloudSaveTimerRef.current = window.setTimeout(() => {
        saveErpCloudSnapshot(snapshot, currentUserName).catch(() => {
          // Silent background persistence; never blocks UI
        });
      }, 1800);
    },
    [currentUserName]
  );

  const mergeErpState = useCallback(
    (next: ErpSuiteState) => {
      setState((prev) => {
        const merged = prev ? { ...prev, ...next } : next;
        scheduleCloudBackup(merged);
        return merged;
      });
    },
    [scheduleCloudBackup]
  );

  const hydrateFromCloudIfAvailable = useCallback(async () => {
    if (cloudHydratedRef.current) return;
    cloudHydratedRef.current = true;
    try {
      const cloudSnapshot = await fetchErpCloudSnapshot();
      if (!cloudSnapshot || Object.keys(cloudSnapshot).length === 0) return;
      const hydrateRes = await memberAuthFetch('/api/erp/state/hydrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshot: cloudSnapshot }),
      });
      const parsed = await safeReadApiJson<{ state?: ErpSuiteState }>(hydrateRes);
      if (!parsed.errorText && hydrateRes.ok && parsed.data?.state) {
        setState((prev) => (prev ? { ...prev, ...parsed.data!.state } : parsed.data!.state!));
      }
    } catch {
      // Cloud hydration is optional for unauthenticated or fresh sessions
    }
  }, []);

  const loadState = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await memberAuthFetch('/api/erp/extended/state');
        const { data, errorText } = await safeReadApiJson<{ state?: ErpSuiteState; error?: string }>(res);
        if (!errorText && res.ok && data?.state) {
          setState((prev) => (prev ? { ...prev, ...data.state } : data.state!));
          void hydrateFromCloudIfAvailable();
          return;
        }

        // Graceful fallback to core ERP state if extended route returned a transient server error
        if (res.status >= 500 || res.status === 404) {
          try {
            const fallbackRes = await memberAuthFetch('/api/erp/state');
            const fb = await safeReadApiJson<{ state?: ErpSuiteState; error?: string }>(fallbackRes);
            if (!fb.errorText && fallbackRes.ok && fb.data?.state) {
              setState((prev) => (prev ? { ...prev, ...fb.data!.state } : fb.data!.state!));
              void hydrateFromCloudIfAvailable();
              return;
            }
          } catch {
            // Ignore secondary fallback failure and display primary error below
          }
        }

        if (!silent) {
          setError(errorText || 'Không tải được dữ liệu Trung tâm ERP.');
        }
      } catch {
        if (!silent) {
          setError('Không thể kết nối máy chủ ERP. Vui lòng kiểm tra kết nối mạng và thử lại.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [hydrateFromCloudIfAvailable]
  );

  useEffect(() => {
    loadState(false);
  }, [loadState]);

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', onGlobalKeyDown);
      if (cloudSaveTimerRef.current) {
        window.clearTimeout(cloudSaveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!desktopMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (desktopMenuRef.current && !desktopMenuRef.current.contains(e.target as Node)) {
        setDesktopMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDesktopMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [desktopMenuOpen]);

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
  const ActiveIcon = activeDef.icon;

  const activeGroupDef =
    ERP_GROUPS.find((g) => g.key === activeDef.group) || ERP_GROUPS[0];

  const siblingModules = useMemo(
    () => visibleModules.filter((m) => m.group === activeDef.group),
    [visibleModules, activeDef.group]
  );

  // Live pending counts per module
  const pendingCounts = useMemo<Partial<Record<ErpSubModuleId, number>>>(() => {
    if (!state) return {};
    const nowMid = new Date();
    nowMid.setHours(0, 0, 0, 0);
    const pendingTransfers = (state.warehouseTransfers || []).filter(
      (t) => t.status === 'pending'
    ).length;
    const expiryAlerts = (state.stockLots || []).filter((l) => {
      if (l.qtyOnHand <= 0 || !l.expiryDate) return false;
      const diffDays = Math.round(
        (new Date(l.expiryDate + 'T00:00:00').getTime() - nowMid.getTime()) / 86400_000
      );
      return diffDays <= 45;
    }).length;
    const openDebts = (state.debtEntries || []).filter((d) => d.status !== 'paid').length;
    const pendingSos = (state.salesOrders || []).filter(
      (s) => s.status === 'confirmed' || s.status === 'draft'
    ).length;
    const pendingRemittances = (state.storeRemittances || []).filter(
      (r) => r.status === 'pending_confirm'
    ).length;
    const activeKdsAndTransfers =
      (state.kdsTickets || []).filter((k) => k.status !== 'served').length +
      (state.branchTransfers || []).filter((t) => t.status === 'requested' || t.status === 'in_transit').length;
    const unmatchedRecons = (state.bankReconciliations || []).filter(
      (r) => r.status === 'unmatched'
    ).length;
    const openStocktakes = (state.stocktakes || []).filter((s) => s.status === 'counting').length;
    const activeDeliveries = (state.deliveryOrders || []).filter(
      (d) => d.status === 'new' || d.status === 'preparing' || d.status === 'driver_pickup'
    ).length;
    const pendingDmsVisits = (state.dmsRoutes || [])
      .flatMap((r) => r.visits)
      .filter((v) => v.status === 'planned').length;

    return {
      sales_fmcg: pendingSos,
      warehouse_wms: pendingTransfers + expiryAlerts,
      cash_treasury: pendingRemittances,
      chain_ops: activeKdsAndTransfers,
      chain_finance: unmatchedRecons,
      store_ops: openStocktakes,
      omnichannel_tax: activeDeliveries,
      dms_franchise: pendingDmsVisits,
      accounting_gl: openDebts,
      approvals: (state.approvals || []).filter(
        (a) =>
          a.status === 'pending_l1' ||
          a.status === 'pending_l2' ||
          a.status === 'pending_l3' ||
          a.status === 'needs_revision'
      ).length,
      esign: (state.esignDocs || []).filter((d) => d.status === 'pending').length,
      mrp_qc: (state.manufacturingOrders || []).filter((m) => m.status !== 'done').length,
      maintenance: (state.maintenanceRequests || []).filter((r) => r.stage !== 'done').length,
      hrm_suite: (state.leaveRequests || []).filter((l) => l.status === 'pending').length,
      planning_referrals: (state.shiftPlans || []).filter((s) => !s.published).length,
    };
  }, [state]);

  // Smart Automated Alerts Center (AR overdue, Expired/Near-Expiry Lots, Low-Stock SKUs, Overdue POs, 3-Way Mismatch)
  const smartAlerts = useMemo(() => {
    if (!state) return [];
    const todayIso = new Date().toISOString().slice(0, 10);
    const nowMid = new Date(`${todayIso}T00:00:00`).getTime();
    const list: Array<{
      id: string;
      severity: 'critical' | 'warning';
      category: string;
      title: string;
      detail: string;
      moduleId: ErpSubModuleId;
      target?: ErpDetailTarget;
    }> = [];

    // 1. Overdue & Due-Soon AR 131
    for (const d of state.debtEntries || []) {
      if (d.type !== 'receivable' || d.status === 'paid' || d.remainingAmountVnd <= 0) continue;
      const diffDays = Math.floor((nowMid - new Date(`${d.dueDate}T00:00:00`).getTime()) / 86400_000);
      if (diffDays > 0) {
        list.push({
          id: `ar_od_${d.id}`,
          severity: diffDays > 30 ? 'critical' : 'warning',
          category: 'Công nợ AR 131',
          title: `${d.partnerName} quá hạn ${diffDays} ngày (${d.code})`,
          detail: `Còn phải thu ${Math.round(d.remainingAmountVnd).toLocaleString('vi-VN')} đ · Hạn ${d.dueDate}`,
          moduleId: 'accounting_gl',
        });
      } else if (diffDays >= -3) {
        list.push({
          id: `ar_soon_${d.id}`,
          severity: 'warning',
          category: 'Công nợ sắp hạn',
          title: `${d.partnerName} đến hạn thanh toán (${d.dueDate})`,
          detail: `Dư nợ ${Math.round(d.remainingAmountVnd).toLocaleString('vi-VN')} đ · Chứng từ ${d.sourceDocCode}`,
          moduleId: 'accounting_gl',
        });
      }
    }

    // 2. Expired or Near-Expiry Stock Lots (<= 30 days)
    for (const lot of state.stockLots || []) {
      if (lot.qtyOnHand <= 0 || !lot.expiryDate) continue;
      const daysLeft = Math.floor((new Date(`${lot.expiryDate}T00:00:00`).getTime() - nowMid) / 86400_000);
      if (daysLeft <= 30) {
        list.push({
          id: `lot_exp_${lot.id}`,
          severity: daysLeft < 0 ? 'critical' : 'warning',
          category: 'Cảnh báo HSD',
          title:
            daysLeft < 0
              ? `Lô ${lot.lotNumber} (${lot.sku}) ĐÃ HẾT HẠN ${Math.abs(daysLeft)} ngày`
              : `Lô ${lot.lotNumber} (${lot.sku}) còn ${daysLeft} ngày HSD`,
          detail: `Tồn ${lot.qtyOnHand} ${lot.unit} tại ${lot.warehouseName} · HSD ${lot.expiryDate}`,
          moduleId: 'warehouse_wms',
        });
      }
    }

    // 3. Low-Stock SKUs below minStockQty
    const stockBySku = new Map<string, number>();
    for (const lot of state.stockLots || []) {
      if (lot.qtyOnHand > 0 && (!lot.expiryDate || lot.expiryDate >= todayIso)) {
        stockBySku.set(lot.sku, (stockBySku.get(lot.sku) || 0) + lot.qtyOnHand);
      }
    }
    for (const prod of state.productCatalog || []) {
      if (!prod.active || prod.productType === 'service' || prod.minStockQty <= 0) continue;
      const cur = stockBySku.get(prod.sku) || 0;
      if (cur < prod.minStockQty) {
        list.push({
          id: `low_${prod.id}`,
          severity: cur === 0 ? 'critical' : 'warning',
          category: 'Tồn tối thiểu',
          title: `${prod.sku} — ${prod.name} dưới định mức`,
          detail: `Khả dụng ${cur} / Định mức ${prod.minStockQty} ${prod.unit} · NCC: ${prod.defaultVendor || 'Chưa gán'}`,
          moduleId: 'procurement_rfq',
        });
      }
    }

    // 4. Overdue POs & 3-Way Mismatch
    for (const po of state.rfqs || []) {
      if (po.threeWayStatus === 'discrepancy') {
        list.push({
          id: `po_3w_${po.id}`,
          severity: 'critical',
          category: 'Đối chiếu 3 chiều',
          title: `Đơn mua ${po.code} lệch 3 chiều (PO ≠ Nhập kho ≠ Hóa đơn)`,
          detail: `NCC ${po.vendorName || '—'} · Giá trị ${Math.round(po.totalVnd || 0).toLocaleString('vi-VN')} đ`,
          moduleId: 'procurement_rfq',
          target: { type: 'rfq', id: po.id },
        });
      } else if (po.status === 'po_issued' && po.expectedDate && po.expectedDate < todayIso) {
        list.push({
          id: `po_late_${po.id}`,
          severity: 'warning',
          category: 'PO trễ giao',
          title: `Đơn mua ${po.code} quá hạn giao dự kiến (${po.expectedDate})`,
          detail: `NCC ${po.vendorName || '—'} · ${po.itemName}`,
          moduleId: 'procurement_rfq',
          target: { type: 'rfq', id: po.id },
        });
      }
    }

    return list.sort((a, b) => (a.severity === 'critical' ? -1 : 1) - (b.severity === 'critical' ? -1 : 1));
  }, [state]);

  const handleAutoScheduleAlerts = async () => {
    setAlertsBusy(true);
    setAlertsNotice(null);
    try {
      const res = await memberAuthFetch('/api/erp/alerts/auto-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const { data, errorText } = await safeReadApiJson<{
        state?: ErpSuiteState;
        createdCount?: number;
        error?: string;
      }>(res);
      if (errorText || !res.ok) {
        setAlertsNotice(errorText || 'Không thể tự động tạo lịch nhắc việc.');
      } else {
        if (data?.state) mergeErpState(data.state);
        setAlertsNotice(
          data?.createdCount && data.createdCount > 0
            ? `Đã tự động tạo ${data.createdCount} lịch nhắc việc mới cho các cảnh báo quá hạn / sắp hết HSD / thiếu tồn.`
            : 'Tất cả cảnh báo hiện tại đều đã có lịch nhắc việc theo dõi.'
        );
      }
    } catch {
      setAlertsNotice('Lỗi kết nối khi tạo lịch nhắc việc tự động.');
    } finally {
      setAlertsBusy(false);
    }
  };

  // Live Cross-Module Action Queue summary
  const actionQueue = useMemo(() => {
    if (!state) return [];
    const items: Array<{
      id: ErpSubModuleId;
      label: string;
      count: number;
      tone: string;
    }> = [
      {
        id: 'warehouse_wms',
        label: 'Kho PO/SO & HSD',
        count: pendingCounts.warehouse_wms || 0,
        tone: 'text-rose-600 dark:text-rose-400',
      },
      {
        id: 'cash_treasury',
        label: 'Nộp tiền CH',
        count: pendingCounts.cash_treasury || 0,
        tone: 'text-emerald-700 dark:text-emerald-400',
      },
      {
        id: 'chain_ops',
        label: 'KDS & Điều chuyển',
        count: pendingCounts.chain_ops || 0,
        tone: 'text-orange-600 dark:text-orange-400',
      },
      {
        id: 'chain_finance',
        label: 'Đối soát Sàn/NH',
        count: pendingCounts.chain_finance || 0,
        tone: 'text-indigo-600 dark:text-indigo-400',
      },
      {
        id: 'store_ops',
        label: 'Kiểm kê kho',
        count: pendingCounts.store_ops || 0,
        tone: 'text-teal-600 dark:text-teal-400',
      },
      {
        id: 'omnichannel_tax',
        label: 'Đơn Giao hàng',
        count: pendingCounts.omnichannel_tax || 0,
        tone: 'text-emerald-600 dark:text-emerald-400',
      },
      {
        id: 'accounting_gl',
        label: 'Công nợ 131/331',
        count: pendingCounts.accounting_gl || 0,
        tone: 'text-amber-600 dark:text-amber-400',
      },
      {
        id: 'sales_fmcg',
        label: 'SO chờ xuất',
        count: pendingCounts.sales_fmcg || 0,
        tone: 'text-sky-600 dark:text-sky-400',
      },
      {
        id: 'approvals',
        label: 'Chờ duyệt',
        count: pendingCounts.approvals || 0,
        tone: 'text-amber-600 dark:text-amber-400',
      },
      {
        id: 'esign',
        label: 'Chờ ký số',
        count: pendingCounts.esign || 0,
        tone: 'text-sky-600 dark:text-sky-400',
      },
      {
        id: 'mrp_qc',
        label: 'Lệnh SX',
        count: pendingCounts.mrp_qc || 0,
        tone: 'text-indigo-600 dark:text-indigo-400',
      },
    ];
    return items.filter((item) => !disabledSet.has(item.id));
  }, [disabledSet, pendingCounts, state]);

  // Grouped directory for Desktop Popover & Mobile Bottom Sheet
  const pickerGroups = useMemo<Array<MobilePickerGroup<ErpSubModuleId>>>(() => {
    return ERP_GROUPS.map((g) => ({
      key: g.key,
      label: g.label,
      items: visibleModules
        .filter((m) => m.group === g.key)
        .map((m) => ({
          id: m.id,
          label: m.label,
          subtitle: m.subtitle,
          badgeCount: pendingCounts[m.id] || 0,
          icon: m.icon,
        })),
    })).filter((g) => g.items.length > 0);
  }, [visibleModules, pendingCounts]);

  const filteredDesktopGroups = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    if (!q) return pickerGroups;
    return pickerGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            (item.subtitle || '').toLowerCase().includes(q) ||
            g.label.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [pickerGroups, menuQuery]);

  const commandModules = useMemo(() => {
    const groupMap = new Map(ERP_GROUPS.map((g) => [g.key, g.label]));
    return visibleModules.map((m) => ({
      id: m.id,
      label: m.label,
      subtitle: m.subtitle,
      groupLabel: groupMap.get(m.group) || 'ERP KOVA',
    }));
  }, [visibleModules]);

  // Global cross-module ERP search
  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q || !state) return [];
    const hits: Array<{
      key: string;
      code: string;
      title: string;
      moduleId: ErpSubModuleId;
      moduleLabel: string;
      detail?: ErpDetailTarget;
    }> = [];

    for (const a of state.approvals || []) {
      if (a.code.toLowerCase().includes(q) || a.title.toLowerCase().includes(q)) {
        hits.push({
          key: a.id,
          code: a.code,
          title: a.title,
          moduleId: 'approvals',
          moduleLabel: 'Phê duyệt',
          detail: { type: 'approval', id: a.id },
        });
      }
    }
    for (const d of state.esignDocs || []) {
      if (d.code.toLowerCase().includes(q) || d.title.toLowerCase().includes(q)) {
        hits.push({
          key: d.id,
          code: d.code,
          title: d.title,
          moduleId: 'esign',
          moduleLabel: 'Ký tên điện tử',
          detail: { type: 'esign', id: d.id },
        });
      }
    }
    for (const m of state.manufacturingOrders || []) {
      if (m.code.toLowerCase().includes(q) || m.productName.toLowerCase().includes(q)) {
        hits.push({
          key: m.id,
          code: m.code,
          title: m.productName,
          moduleId: 'mrp_qc',
          moduleLabel: 'Sản xuất MRP',
          detail: { type: 'mo', id: m.id },
        });
      }
    }
    for (const j of state.journalEntries || []) {
      if (j.code.toLowerCase().includes(q) || j.description.toLowerCase().includes(q)) {
        hits.push({
          key: j.id,
          code: j.code,
          title: j.description,
          moduleId: 'accounting_gl',
          moduleLabel: 'Kế toán Sổ cái',
        });
      }
    }
    for (const so of state.salesOrders || []) {
      if (so.code.toLowerCase().includes(q) || so.customerName.toLowerCase().includes(q)) {
        hits.push({
          key: so.id,
          code: so.code,
          title: `${so.customerName} (${so.lines.length} SKU)`,
          moduleId: 'sales_fmcg',
          moduleLabel: 'Bán hàng FMCG',
          detail: { type: 'so', id: so.id },
        });
      }
    }
    for (const tr of state.warehouseTransfers || []) {
      if (
        tr.code.toLowerCase().includes(q) ||
        tr.sourceDocCode.toLowerCase().includes(q) ||
        tr.partnerName.toLowerCase().includes(q)
      ) {
        hits.push({
          key: tr.id,
          code: tr.code,
          title: `${tr.partnerName} · ${tr.sourceDocCode}`,
          moduleId: 'warehouse_wms',
          moduleLabel: 'Kho WMS',
          detail: { type: 'transfer', id: tr.id },
        });
      }
    }
    for (const dbEntry of state.debtEntries || []) {
      if (
        dbEntry.code.toLowerCase().includes(q) ||
        dbEntry.partnerName.toLowerCase().includes(q) ||
        dbEntry.sourceDocCode.toLowerCase().includes(q)
      ) {
        hits.push({
          key: dbEntry.id,
          code: dbEntry.code,
          title: `${dbEntry.type === 'receivable' ? 'Phải thu 131' : 'Phải trả 331'} — ${dbEntry.partnerName}`,
          moduleId: 'accounting_gl',
          moduleLabel: 'Công nợ Kế toán',
        });
      }
    }
    for (const rem of state.storeRemittances || []) {
      if (
        rem.code.toLowerCase().includes(q) ||
        rem.fromVaultName.toLowerCase().includes(q) ||
        rem.submittedBy.toLowerCase().includes(q)
      ) {
        hits.push({
          key: rem.id,
          code: rem.code,
          title: `Nộp tiền: ${rem.fromVaultName} → ${rem.toVaultName}`,
          moduleId: 'cash_treasury',
          moduleLabel: 'Két & Nộp tiền',
        });
      }
    }
    for (const tx of state.cashTransactions || []) {
      if (
        tx.code.toLowerCase().includes(q) ||
        tx.counterpartyName.toLowerCase().includes(q) ||
        tx.description.toLowerCase().includes(q)
      ) {
        hits.push({
          key: tx.id,
          code: tx.code,
          title: `${tx.direction === 'in' ? 'Phiếu Thu' : 'Phiếu Chi'} — ${tx.counterpartyName}`,
          moduleId: 'cash_treasury',
          moduleLabel: 'Két & Sổ quỹ',
        });
      }
    }
    for (const r of state.rfqs || []) {
      if (r.code.toLowerCase().includes(q) || r.itemName.toLowerCase().includes(q)) {
        hits.push({
          key: r.id,
          code: r.code,
          title: r.itemName,
          moduleId: 'procurement_rfq',
          moduleLabel: 'Mua hàng RFQ',
          detail: { type: 'rfq', id: r.id },
        });
      }
    }
    for (const mr of state.maintenanceRequests || []) {
      if (mr.code.toLowerCase().includes(q) || mr.equipmentName.toLowerCase().includes(q)) {
        hits.push({
          key: mr.id,
          code: mr.code,
          title: `${mr.equipmentName} — ${mr.issueSummary}`,
          moduleId: 'maintenance',
          moduleLabel: 'Bảo dưỡng',
          detail: { type: 'maintenance', id: mr.id },
        });
      }
    }
    for (const doc of state.workspaceDocs || []) {
      if (doc.title.toLowerCase().includes(q)) {
        hits.push({
          key: doc.id,
          code: doc.fileType.toUpperCase(),
          title: doc.title,
          moduleId: 'docs_sheets_esg',
          moduleLabel: 'Tài liệu',
        });
      }
    }
    return hits.slice(0, 8);
  }, [globalQuery, state]);

  const activityLogs = state?.activityLogs || [];

  const activeAccent = TOOLBAR_ACCENT_STYLES[ERP_MODULE_ACCENT[effectiveActive] || 'blue'];
  const activeGroupAccent = TOOLBAR_ACCENT_STYLES[ERP_GROUP_ACCENT[activeDef.group]];

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* ===================================================================== */}
      {/* DESKTOP APP-CENTRIC ERP TOP BAR (Color-coded by domain & utility)     */}
      {/* ===================================================================== */}
      <div
        className={`hidden md:block rounded-xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900 ${activeAccent.topStripe}`}
      >
        {/* Row 1: App Switcher + Active App + Sibling Dept Links + Utilities */}
        <div className="flex items-center justify-between gap-3 px-3 py-2 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2 min-w-0">
            {/* Iconic App Launcher Grid Trigger */}
            <button
              type="button"
              onClick={onOpenAppLauncher}
              title="Mở Kho Ứng dụng ERP (Tất cả phân hệ)"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              <Grid2x2 className="h-4 w-4" />
            </button>

            {/* Current App Dropdown Quick-Switcher */}
            <div className="relative" ref={desktopMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setDesktopMenuOpen((v) => !v);
                  setMenuQuery('');
                }}
                className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeAccent.switcherBtn}`}
              >
                <ActiveIcon className={`h-4 w-4 shrink-0 ${activeAccent.iconText}`} />
                <span>{activeDef.label}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 opacity-70 transition-transform ${
                    desktopMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {desktopMenuOpen && (
                <div className="absolute left-0 top-11 z-40 w-[680px] max-w-[calc(100vw-3rem)] rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        autoFocus
                        value={menuQuery}
                        onChange={(e) => setMenuQuery(e.target.value)}
                        placeholder="Chuyển nhanh phân hệ ERP..."
                        className="h-8.5 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopMenuOpen(false);
                        onOpenAppLauncher();
                      }}
                      className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/80 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 whitespace-nowrap shrink-0 cursor-pointer dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-950"
                    >
                      <Grid2x2 className="h-3.5 w-3.5" />
                      Kho ứng dụng đầy đủ
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto">
                    {filteredDesktopGroups.map((group) => {
                      const grpStyle =
                        TOOLBAR_ACCENT_STYLES[
                          ERP_GROUP_ACCENT[(group.key as ErpGroupKey) || 'core'] || 'blue'
                        ];
                      return (
                        <div key={group.key} className="space-y-1">
                          <div className={`px-2 py-1 text-[11px] font-bold ${grpStyle.groupText}`}>
                            {group.label}
                          </div>
                          {group.items.map((item) => {
                            const Icon = item.icon;
                            const isCurrent = item.id === effectiveActive;
                            const modAccent =
                              TOOLBAR_ACCENT_STYLES[ERP_MODULE_ACCENT[item.id] || 'blue'];
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  onSelectSubModule(item.id);
                                  setDesktopMenuOpen(false);
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                                  isCurrent
                                    ? modAccent.dropdownActive
                                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {Icon && (
                                    <Icon
                                      className={`h-3.5 w-3.5 shrink-0 ${
                                        isCurrent ? 'text-current' : modAccent.iconText
                                      }`}
                                    />
                                  )}
                                  <span className="font-medium truncate">{item.label}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                                    <span
                                      className={`font-mono-num text-[11px] font-semibold tabular-nums ${
                                        isCurrent
                                          ? 'text-amber-200'
                                          : 'text-amber-600 dark:text-amber-400'
                                      }`}
                                    >
                                      {item.badgeCount}
                                    </span>
                                  )}
                                  {isCurrent && <Check className="h-3.5 w-3.5" />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Sibling Department Quick Links (color-coded icons & active state) */}
            <div className="hidden xl:flex items-center gap-1 pl-2 ml-1 border-l border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
              {siblingModules.map((mod) => {
                const active = mod.id === effectiveActive;
                const count = pendingCounts[mod.id] || 0;
                const ModIcon = mod.icon;
                const modStyle = TOOLBAR_ACCENT_STYLES[ERP_MODULE_ACCENT[mod.id] || 'blue'];
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onSelectSubModule(mod.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active ? modStyle.siblingActive : modStyle.siblingHover
                    }`}
                  >
                    <ModIcon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        active ? 'text-current' : modStyle.iconText
                      }`}
                    />
                    <span>{mod.shortLabel}</span>
                    {count > 0 && (
                      <span
                        className={`font-mono-num text-[11px] font-semibold tabular-nums ${
                          active ? 'opacity-90' : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Utilities: Color-differentiated Quick Create + Command + Search + Alerts + Log + Refresh */}
          <div className="flex items-center gap-1.5 shrink-0">
            {state && (
              <button
                type="button"
                onClick={() => setQuickCreateOpen(true)}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0 transition-colors cursor-pointer dark:bg-blue-500 dark:hover:bg-blue-400"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{ERP_QUICK_CREATE_LABEL[effectiveActive]}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              title="Bảng lệnh nhanh toàn hệ thống (Ctrl+K)"
              className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/75 px-2.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100/80 whitespace-nowrap shrink-0 cursor-pointer dark:border-indigo-800/80 dark:bg-indigo-950/45 dark:text-indigo-300 dark:hover:bg-indigo-950"
            >
              <Command className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Lệnh nhanh</span>
              <kbd className="rounded border border-indigo-200/80 bg-white/90 px-1 py-0.5 font-mono-num text-[10px] text-indigo-600 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                Ctrl+K
              </kbd>
            </button>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Tìm mã chứng từ..."
                className="h-8.5 w-40 lg:w-48 rounded-lg border border-sky-200/80 bg-sky-50/40 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none dark:border-sky-900/70 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-sky-500"
              />
              {globalQuery && (
                <button
                  type="button"
                  onClick={() => setGlobalQuery('')}
                  className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              {searchResults.length > 0 && (
                <div className="absolute right-0 top-10 z-40 w-80 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {searchResults.map((hit) => (
                    <button
                      key={hit.key}
                      type="button"
                      onClick={() => {
                        onSelectSubModule(hit.moduleId);
                        if (hit.detail) setDetailTarget(hit.detail);
                        setGlobalQuery('');
                      }}
                      className="flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-mono-num text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                          {hit.code} · {hit.moduleLabel}
                        </div>
                        <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {hit.title}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAlerts((v) => !v);
                setShowActivityLog(false);
              }}
              title="Trung tâm Cảnh báo Thông minh (Công nợ, HSD, Tồn tối thiểu, Đối soát)"
              className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showAlerts
                  ? 'border-rose-600 bg-rose-600 text-white dark:border-rose-500 dark:bg-rose-500'
                  : smartAlerts.some((a) => a.severity === 'critical')
                    ? 'border-rose-200 bg-rose-50/85 text-rose-700 hover:bg-rose-100/80 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
                    : 'border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100/80 dark:border-amber-900/80 dark:bg-amber-950/45 dark:text-amber-300'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Cảnh báo</span>
              <span className="font-mono-num text-[11px] font-bold tabular-nums">
                {smartAlerts.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowActivityLog((v) => !v);
                setShowAlerts(false);
              }}
              title="Nhật ký hoạt động liên phân hệ"
              className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showActivityLog
                  ? 'border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500'
                  : 'border-teal-200 bg-teal-50/75 text-teal-700 hover:bg-teal-100/80 dark:border-teal-800/80 dark:bg-teal-950/45 dark:text-teal-300 dark:hover:bg-teal-950'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Nhật ký</span>
              <span className="font-mono-num text-[11px] tabular-nums opacity-85">
                {activityLogs.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => loadState(false)}
              disabled={loading}
              title="Làm mới dữ liệu ERP"
              aria-label="Làm mới dữ liệu ERP"
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 cursor-pointer dark:border-emerald-800/80 dark:bg-emerald-950/45 dark:text-emerald-300 dark:hover:bg-emerald-950"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Row 2: Compact Contextual Subtitle + Slim Inline Pending Queue Strip */}
        <div className="flex items-center justify-between gap-4 px-3.5 py-2 bg-slate-50/70 dark:bg-slate-950/40 rounded-b-xl">
          <div className="text-xs text-slate-600 dark:text-slate-400 truncate min-w-0">
            <span className={`font-semibold ${activeGroupAccent.groupText}`}>
              {activeGroupDef.label}
            </span>
            <span className="mx-1.5 text-slate-300 dark:text-slate-700">/</span>
            <span>{activeDef.subtitle}</span>
          </div>

          {state && actionQueue.length > 0 && (
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar shrink-0">
              {actionQueue.map((item) => {
                const isCurrent = effectiveActive === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectSubModule(item.id)}
                    className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isCurrent
                        ? 'font-semibold text-blue-700 dark:text-blue-300 underline decoration-blue-400 underline-offset-4'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className={`font-mono-num font-semibold tabular-nums ${item.tone}`}>
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MOBILE REFINED NATIVE APP BAR + BOTTOM SHEET PICKER                   */}
      {/* ===================================================================== */}
      <div className="md:hidden space-y-2.5">
        {/* Mobile Top Utility Bar */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenAppLauncher}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/90 px-3 text-xs font-semibold text-indigo-700 active:scale-[0.98] transition-transform dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            <Grid2x2 className="h-4 w-4" />
            <span>Kho ERP</span>
          </button>

          <div className="flex items-center gap-1.5">
            {state && (
              <button
                type="button"
                onClick={() => setQuickCreateOpen(true)}
                className="inline-flex h-10 items-center gap-1 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white active:scale-[0.98] transition-transform dark:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
                <span>Tạo mới</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowMobileSearch((v) => !v)}
              aria-label="Tìm chứng từ ERP"
              className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                showMobileSearch
                  ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500'
                  : 'border-sky-200/90 bg-sky-50/75 text-sky-700 dark:border-sky-900 dark:bg-sky-950/45 dark:text-sky-300'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAlerts((v) => !v);
                setShowActivityLog(false);
              }}
              aria-label="Trung tâm Cảnh báo"
              className={`inline-flex h-10 items-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
                showAlerts
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                  : smartAlerts.some((a) => a.severity === 'critical')
                    ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300'
                    : 'border-slate-200/90 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <Bell className="h-4 w-4" />
              <span className="font-mono-num text-[11px] font-semibold tabular-nums">
                {smartAlerts.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowActivityLog((v) => !v);
                setShowAlerts(false);
              }}
              aria-label="Nhật ký hoạt động"
              className={`inline-flex h-10 items-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
                showActivityLog
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                  : 'border-slate-200/90 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <Activity className="h-4 w-4" />
              <span className="font-mono-num text-[11px] tabular-nums">{activityLogs.length}</span>
            </button>
            <button
              type="button"
              onClick={() => loadState(false)}
              disabled={loading}
              aria-label="Làm mới dữ liệu"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Expandable Mobile Global Search */}
        {showMobileSearch && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              autoFocus
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Tìm mã phiếu duyệt, lệnh SX, bút toán..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            {globalQuery && (
              <button
                type="button"
                onClick={() => setGlobalQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            {searchResults.length > 0 && (
              <div className="mt-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {searchResults.map((hit) => (
                  <button
                    key={hit.key}
                    type="button"
                    onClick={() => {
                      onSelectSubModule(hit.moduleId);
                      if (hit.detail) setDetailTarget(hit.detail);
                      setGlobalQuery('');
                      setShowMobileSearch(false);
                    }}
                    className="flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <div className="min-w-0">
                      <div className="font-mono-num text-[11px] font-semibold text-slate-500">
                        {hit.code} · {hit.moduleLabel}
                      </div>
                      <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {hit.title}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Single-Row Native Mobile Module Selector (Opens Bottom Sheet) */}
        <MobileModulePicker
          activeId={effectiveActive}
          activeLabel={activeDef.label}
          activeGroupLabel={`ERP KOVA · ${activeGroupDef.shortLabel}`}
          activeIcon={ActiveIcon}
          groups={pickerGroups}
          onSelect={onSelectSubModule}
          title="Chuyển phân hệ ERP KOVA"
          triggerHint="Phân hệ"
        />

        {/* Single-Line Horizontal Pending Queue Strip (replaces 6 stacked KPI boxes) */}
        {state && actionQueue.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {actionQueue.map((item) => {
              const isCurrent = effectiveActive === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSubModule(item.id)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs whitespace-nowrap shrink-0 transition-colors ${
                    isCurrent
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                      : 'border-slate-200/80 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`font-mono-num font-bold tabular-nums ${
                      isCurrent ? 'text-amber-300 dark:text-amber-700' : item.tone
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Collapsible Smart Automated Alerts Center */}
      {showAlerts && state && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span>Trung tâm Cảnh báo Thông minh ({smartAlerts.length} mục cần xử lý)</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={alertsBusy || smartAlerts.length === 0}
                onClick={handleAutoScheduleAlerts}
                className="inline-flex h-7.5 items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-45 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                {alertsBusy ? 'Đang tạo lịch...' : 'Tạo lịch nhắc việc tự động'}
              </button>
              <button
                type="button"
                onClick={() => setShowAlerts(false)}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
              >
                Thu gọn
              </button>
            </div>
          </div>

          {alertsNotice && (
            <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              {alertsNotice}
            </div>
          )}

          <div className="mt-2.5 max-h-64 divide-y divide-slate-200 overflow-y-auto text-xs dark:divide-slate-800">
            {smartAlerts.length === 0 ? (
              <div className="py-5 text-center text-slate-400">
                Toàn bộ công nợ AR 131, hạn sử dụng lô hàng, tồn kho tối thiểu và đơn mua đều đang an toàn.
              </div>
            ) : (
              smartAlerts.slice(0, 25).map((al) => (
                <div
                  key={al.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[11px] font-semibold ${
                          al.severity === 'critical'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        [{al.category}]
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {al.title}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{al.detail}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSubModule(al.moduleId);
                      if (al.target) setDetailTarget(al.target);
                      setShowAlerts(false);
                    }}
                    className="inline-flex h-7 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    Kiểm tra →
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Collapsible Cross-Module Activity Chatter */}
      {showActivityLog && state && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Nhật ký Hoạt động Liên phân hệ ERP (Mới nhất)
            </div>
            <button
              type="button"
              onClick={() => setShowActivityLog(false)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
            >
              Thu gọn
            </button>
          </div>
          <div className="mt-2.5 max-h-52 divide-y divide-slate-200 overflow-y-auto text-xs dark:divide-slate-800">
            {activityLogs.length === 0 ? (
              <div className="py-4 text-center text-slate-400">Chưa có hoạt động nào.</div>
            ) : (
              activityLogs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelectSubModule(log.module)}
                      className="font-mono-num font-semibold text-slate-800 underline decoration-slate-300 hover:text-slate-950 dark:text-slate-200 cursor-pointer"
                    >
                      {log.recordCode}
                    </button>
                    <span className="ml-1.5 font-medium text-slate-700 dark:text-slate-300">
                      {log.actorName}:
                    </span>{' '}
                    <span className="text-slate-600 dark:text-slate-400">{log.summary}</span>
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-400">
                    {new Date(log.createdAt).toLocaleString('vi-VN')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Active ERP Module Workspace */}
      {loading && !state ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Đang tải dữ liệu Trung tâm ERP...
        </div>
      ) : error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadState(false)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-700 px-3 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer dark:bg-rose-600 dark:hover:bg-rose-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Thử kết nối lại
          </button>
        </div>
      ) : state ? (
        <>
          {effectiveActive === 'sales_fmcg' && (
            <ErpSalesFmcgPanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
              isManager={isManager}
              onOpenDetail={setDetailTarget}
            />
          )}

          {effectiveActive === 'warehouse_wms' && (
            <ErpWarehouseWmsPanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
              isManager={isManager}
              onOpenDetail={setDetailTarget}
            />
          )}

          {effectiveActive === 'cash_treasury' && (
            <ErpCashTreasuryPanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
              isManager={isManager}
              currentUserName={currentUserName}
            />
          )}

          {effectiveActive === 'chain_ops' && (
            <ErpChainOpsPanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
              isManager={isManager}
              currentUserName={currentUserName}
            />
          )}

          {effectiveActive === 'retail_loyalty' && (
            <ErpRetailLoyaltyPanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
              isManager={isManager}
              currentUserName={currentUserName}
            />
          )}

          {effectiveActive === 'chain_finance' && (
            <ErpChainFinancePanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
              isManager={isManager}
              currentUserName={currentUserName}
            />
          )}

          {effectiveActive === 'store_ops' && (
            <ErpStoreOpsPanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
            />
          )}

          {effectiveActive === 'omnichannel_tax' && (
            <ErpOmnichannelTaxPanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
            />
          )}

          {effectiveActive === 'dms_franchise' && (
            <ErpDmsFranchisePanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
            />
          )}

          {effectiveActive === 'power_governance' && (
            <ErpPowerGovernancePanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
            />
          )}

          {effectiveActive === 'enterprise_suite' && (
            <ErpEnterpriseSuitePanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
              onOpenDetail={setDetailTarget}
            />
          )}

          {(effectiveActive === 'mrp_qc' ||
            effectiveActive === 'accounting_gl' ||
            effectiveActive === 'procurement_rfq' ||
            effectiveActive === 'hrm_suite') && (
            <ErpCoreModulesPanel
              activeSubModule={effectiveActive}
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
              isManager={isManager}
              onOpenDetail={setDetailTarget}
            />
          )}

          {(effectiveActive === 'pos_restaurant' ||
            effectiveActive === 'rental' ||
            effectiveActive === 'fleet' ||
            effectiveActive === 'timesheet_budget') && (
            <ErpIndustryModulesPanel
              activeSubModule={effectiveActive}
              state={state}
              onStateChange={mergeErpState}
              isManager={isManager}
            />
          )}

          {(effectiveActive === 'discuss' ||
            effectiveActive === 'knowledge_lms' ||
            effectiveActive === 'events_surveys') && (
            <ErpCollabModulesPanel
              activeSubModule={effectiveActive}
              state={state}
              onStateChange={mergeErpState}
              onRefreshState={() => loadState(true)}
              isManager={isManager}
              currentUserName={currentUserName}
              autoJoinMeetRoomId={autoJoinMeetRoomId}
              onClearAutoJoinMeet={onClearAutoJoinMeet}
            />
          )}

          {(effectiveActive === 'approvals' || effectiveActive === 'esign') && (
            <ErpGovernanceModulesPanel
              activeSubModule={effectiveActive}
              state={state}
              onStateChange={mergeErpState}
              isManager={isManager}
              currentUserName={currentUserName}
              onOpenDetail={setDetailTarget}
            />
          )}

          {(effectiveActive === 'maintenance' || effectiveActive === 'planning_referrals') && (
            <ErpOpsExtendedPanel
              activeSubModule={effectiveActive}
              state={state}
              onStateChange={mergeErpState}
              isManager={isManager}
              onOpenDetail={setDetailTarget}
            />
          )}

          {(effectiveActive === 'docs_sheets_esg' || effectiveActive === 'studio') && (
            <ErpDigitalModulesPanel
              activeSubModule={effectiveActive}
              state={state}
              onStateChange={mergeErpState}
              isManager={isManager}
            />
          )}

          <ErpQuickCreateModal
            open={quickCreateOpen}
            onClose={() => setQuickCreateOpen(false)}
            activeSubModule={effectiveActive}
            state={state}
            onStateChange={mergeErpState}
            isManager={isManager}
            currentUserName={currentUserName}
          />

          <ErpRecordDetailDrawer
            target={detailTarget}
            onClose={() => setDetailTarget(null)}
            onSelectTarget={setDetailTarget}
            state={state}
            onStateChange={mergeErpState}
            onNavigateModule={(sub) => {
              onSelectSubModule(sub);
              setDetailTarget(null);
            }}
            isManager={isManager}
            currentUserName={currentUserName}
          />
        </>
      ) : null}

      <ErpCommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        modules={commandModules}
        state={state}
        onSelectModule={onSelectSubModule}
        onOpenQuickCreate={(sub) => {
          onSelectSubModule(sub);
          setQuickCreateOpen(true);
        }}
        onOpenRecordDetail={(sub, target) => {
          onSelectSubModule(sub);
          setDetailTarget(target);
        }}
      />
    </div>
  );
};

export default ErpSuiteWorkspaceView;
