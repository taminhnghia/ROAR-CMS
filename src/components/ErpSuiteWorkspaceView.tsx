import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  Banknote,
  BarChart3,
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

const ERP_MODULES: ErpModuleTabDef[] = [
  {
    id: 'approvals',
    group: 'governance',
    label: 'Phê duyệt',
    shortLabel: 'Phê duyệt',
    subtitle: 'Trình duyệt chi phí, mua sắm, công tác & hợp đồng theo luồng 1–2 cấp',
    icon: Stamp,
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
    id: 'power_governance',
    group: 'governance',
    label: 'Nhập Excel, POS Offline & Khóa sổ Kỳ',
    shortLabel: 'Tiện ích & Khóa sổ',
    subtitle: 'Nhập Excel hàng loạt có kiểm tra lỗi, Hàng đợi POS Ngoại tuyến, Phân quyền Chi nhánh & Khóa kỳ kế toán',
    icon: ShieldCheck,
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
        (a) => a.status === 'pending_l1' || a.status === 'pending_l2'
      ).length,
      esign: (state.esignDocs || []).filter((d) => d.status === 'pending').length,
      mrp_qc: (state.manufacturingOrders || []).filter((m) => m.status !== 'done').length,
      maintenance: (state.maintenanceRequests || []).filter((r) => r.stage !== 'done').length,
      hrm_suite: (state.leaveRequests || []).filter((l) => l.status === 'pending').length,
      planning_referrals: (state.shiftPlans || []).filter((s) => !s.published).length,
    };
  }, [state]);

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

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* ===================================================================== */}
      {/* DESKTOP APP-CENTRIC ERP TOP BAR (1 clean row, zero 17-button wall)    */}
      {/* ===================================================================== */}
      <div className="hidden md:block rounded-xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Row 1: App Switcher + Active App + Sibling Dept Links + Utilities */}
        <div className="flex items-center justify-between gap-3 px-3 py-2 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2 min-w-0">
            {/* Iconic App Launcher Grid Trigger */}
            <button
              type="button"
              onClick={onOpenAppLauncher}
              title="Mở Kho Ứng dụng ERP (Tất cả phân hệ)"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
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
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 text-sm font-semibold text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-white dark:hover:bg-slate-800"
              >
                <ActiveIcon className="h-4 w-4 text-slate-700 dark:text-slate-200 shrink-0" />
                <span>{activeDef.label}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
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
                        className="h-8.5 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopMenuOpen(false);
                        onOpenAppLauncher();
                      }}
                      className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Grid2x2 className="h-3.5 w-3.5" />
                      Kho ứng dụng đầy đủ
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto">
                    {filteredDesktopGroups.map((group) => (
                      <div key={group.key} className="space-y-1">
                        <div className="px-2 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                          {group.label}
                        </div>
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const isCurrent = item.id === effectiveActive;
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
                                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {Icon && <Icon className="h-3.5 w-3.5 shrink-0 opacity-85" />}
                                <span className="font-medium truncate">{item.label}</span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                                  <span
                                    className={`font-mono-num text-[11px] font-semibold tabular-nums ${
                                      isCurrent
                                        ? 'text-amber-300 dark:text-amber-700'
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
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Sibling Department Quick Links (clean unboxed text navigation, 1 line) */}
            <div className="hidden xl:flex items-center gap-1 pl-2 ml-1 border-l border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
              {siblingModules.map((mod) => {
                const active = mod.id === effectiveActive;
                const count = pendingCounts[mod.id] || 0;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onSelectSubModule(mod.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span>{mod.shortLabel}</span>
                    {count > 0 && (
                      <span className="font-mono-num text-[11px] tabular-nums text-amber-600 dark:text-amber-400">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Utilities: Quick Create + Search + Chatter + Refresh */}
          <div className="flex items-center gap-1.5 shrink-0">
            {state && (
              <button
                type="button"
                onClick={() => setQuickCreateOpen(true)}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{ERP_QUICK_CREATE_LABEL[effectiveActive]}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              title="Bảng lệnh nhanh toàn hệ thống (Ctrl+K)"
              className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Command className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Lệnh nhanh</span>
              <kbd className="rounded border border-slate-200 bg-white px-1 py-0.5 font-mono-num text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-950">
                Ctrl+K
              </kbd>
            </button>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Tìm mã chứng từ..."
                className="h-8.5 w-40 lg:w-48 rounded-lg border border-slate-200 bg-slate-50/70 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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

            <button
              type="button"
              onClick={() => setShowActivityLog((v) => !v)}
              title="Nhật ký hoạt động liên phân hệ"
              className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                showActivityLog
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Nhật ký</span>
              <span className="font-mono-num text-[11px] tabular-nums opacity-80">
                {activityLogs.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => loadState(false)}
              disabled={loading}
              title="Làm mới dữ liệu ERP"
              aria-label="Làm mới dữ liệu ERP"
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Row 2: Compact Contextual Subtitle + Slim Inline Pending Queue Strip */}
        <div className="flex items-center justify-between gap-4 px-3.5 py-2 bg-slate-50/50 dark:bg-slate-950/30 rounded-b-xl">
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate min-w-0">
            <span className="font-medium text-slate-700 dark:text-slate-300">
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
                        ? 'font-semibold text-slate-900 dark:text-white underline decoration-slate-400 underline-offset-4'
                        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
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
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-semibold text-slate-800 active:scale-[0.98] transition-transform dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          >
            <Grid2x2 className="h-4 w-4" />
            <span>Kho ERP</span>
          </button>

          <div className="flex items-center gap-1.5">
            {state && (
              <button
                type="button"
                onClick={() => setQuickCreateOpen(true)}
                className="inline-flex h-10 items-center gap-1 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white active:scale-[0.98] transition-transform dark:bg-slate-100 dark:text-slate-900"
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
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                  : 'border-slate-200/90 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowActivityLog((v) => !v)}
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
            />
          )}

          {effectiveActive === 'warehouse_wms' && (
            <ErpWarehouseWmsPanel
              state={state}
              onStateChange={mergeErpState}
              onNavigateModule={onSelectSubModule}
              isManager={isManager}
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

          {(effectiveActive === 'mrp_qc' ||
            effectiveActive === 'accounting_gl' ||
            effectiveActive === 'procurement_rfq' ||
            effectiveActive === 'hrm_suite') && (
            <ErpCoreModulesPanel
              activeSubModule={effectiveActive}
              state={state}
              onStateChange={mergeErpState}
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
