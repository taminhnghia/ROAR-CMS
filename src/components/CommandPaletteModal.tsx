import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Barcode,
  BarChart3,
  BookmarkCheck,
  Boxes,
  Briefcase,
  Building2,
  CalendarClock,
  Coins,
  Command,
  Cpu,
  FileBarChart2,
  Gamepad2,
  Gift,
  HandCoins,
  LayoutDashboard,
  LayoutGrid,
  MessageSquareText,
  MonitorCog,
  Radio,
  Rocket,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Users,
  Volume2,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type { Language, Lead, Order, ProductItem, TaskReminder, UserRole, WarrantyRecord } from '../types';
import { emitSubTabJump, type QuickJumpTarget } from '../utils/quickJump';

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
  onOpenDailyBrief?: () => void;
}

interface PaletteResult {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  keywords?: string;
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
  onOpenDailyBrief,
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

  const jumpTo = (target: QuickJumpTarget) => {
    onNavigate(target.tab);
    if (target.subTab) {
      emitSubTabJump(target);
    }
    onClose();
  };

  const results = useMemo<PaletteResult[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteResult[] = [];
    const isVi = lang === 'vi';

    const actions: PaletteResult[] = [
      {
        id: 'act_slip',
        group: isVi ? 'Thao tác nhanh' : 'Quick Actions',
        title: isVi ? 'Quét ảnh biên lai chuyển khoản tự động' : 'AI Scan Bank Payment Slip',
        subtitle: isVi ? 'Dán ảnh chuyển khoản từ Zalo để đối soát gạch nợ' : 'Paste transfer screenshot to reconcile',
        keywords: 'bill bien lai chuyen khoan gach no quet anh',
        icon: ScanLine,
        run: () => {
          onClose();
          onTriggerSlipScanner();
        },
      },
      ...(onOpenDailyBrief
        ? [
            {
              id: 'act_daily_brief',
              group: 'Thao tác nhanh',
              title: 'Bản tin Chốt ngày 1 chạm gửi Ban Giám đốc',
              subtitle: 'Sao chép báo cáo chốt ngày và tải ảnh tổng kết (.png)',
              keywords: 'ban tin chot ngay bao cao giam doc tong ket anh png',
              icon: FileBarChart2,
              run: () => {
                onClose();
                onOpenDailyBrief();
              },
            },
          ]
        : []),
      {
        id: 'sub_barcode_labels',
        group: 'Nhảy nhanh chức năng',
        title: 'In tem mã vạch & nhãn giá dán sản phẩm hàng loạt',
        subtitle: 'Kho hàng · Hỗ trợ tem cuộn 35×22, 50×30 và giấy dán A4',
        keywords: 'in tem ma vach nhan gia san pham dan tem',
        icon: Barcode,
        run: () => jumpTo({ tab: 'inventory', subTab: 'barcode_labels' }),
      },
      {
        id: 'sub_serials',
        group: 'Nhảy nhanh chức năng',
        title: 'Sổ theo dõi số sê-ri / mã định danh từng máy',
        subtitle: 'Kho hàng · Tra cứu bảo hành, trạng thái tồn kho và khách đã mua',
        keywords: 'so se ri imei ma dinh danh bao hanh may moc',
        icon: Cpu,
        run: () => jumpTo({ tab: 'inventory', subTab: 'serials' }),
      },
      {
        id: 'sub_deposits',
        group: 'Nhảy nhanh chức năng',
        title: 'Sổ đặt cọc & giữ hàng đặt trước',
        subtitle: 'Đơn hàng · Theo dõi tiền cọc nhiều đợt và ngày hẹn bàn giao',
        keywords: 'so dat coc giu hang dat truoc thu them ban giao',
        icon: BookmarkCheck,
        run: () => jumpTo({ tab: 'orders', subTab: 'deposits', orderGroup: 'commerce' }),
      },
      {
        id: 'sub_supplier_payables',
        group: 'Nhảy nhanh chức năng',
        title: 'Sổ công nợ phải trả Nhà cung cấp & Xưởng sản xuất',
        subtitle: 'Đơn hàng · Theo dõi hạn trả nợ, cảnh báo quá hạn và chi trả sổ quỹ',
        keywords: 'cong no phai tra nha cung cap xuong san xuat tra no',
        icon: Building2,
        run: () => jumpTo({ tab: 'orders', subTab: 'supplier_payables', orderGroup: 'finance' }),
      },
      // Direct deep-jump shortcuts to high-value sub-modules
      {
        id: 'sub_live',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Phiên bán hàng trực tiếp & Giữ suất kho' : 'Live Selling Session Hub',
        subtitle: isVi ? 'Đơn hàng · Chốt mã nhanh M1, M2 và giữ suất chống hụt kho' : 'Orders · Live claim timer & stock lock',
        keywords: 'live ban truc tiep giu suat chot don m1 m2',
        icon: Radio,
        run: () => jumpTo({ tab: 'orders', subTab: 'live_sessions', orderGroup: 'commerce' }),
      },
      {
        id: 'sub_bundles',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Bộ sản phẩm gộp & Định mức thành phần' : 'Product Bundles & BOM',
        subtitle: isVi ? 'Kho hàng · Tự tính giá vốn bộ và trừ kho thành phần' : 'Inventory · Bundle cost & child deduction',
        keywords: 'bo san pham gop combo dinh muc thanh phan',
        icon: Gift,
        run: () => jumpTo({ tab: 'inventory', subTab: 'bundles' }),
      },
      {
        id: 'sub_lot_expiry',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Số lô, Hạn sử dụng & Ưu tiên xuất trước' : 'Lot & Expiry Tracking',
        subtitle: isVi ? 'Kho hàng · Cảnh báo cận hạn 30/60 ngày' : 'Inventory · 30/60-day expiry warnings',
        keywords: 'so lo han su dung can han het han xuat truoc',
        icon: CalendarClock,
        run: () => jumpTo({ tab: 'inventory', subTab: 'lot_expiry' }),
      },
      {
        id: 'sub_slow_stock',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Hàng tồn lâu ngày & Giải phóng vốn' : 'Slow Stock & Capital Recovery',
        subtitle: isVi ? 'Kho hàng · Tính mức giảm xả kho an toàn không lỗ vốn' : 'Inventory · Safe clearance pricing',
        keywords: 'ton lau ngay xa kho xa von giai phong von giam gia',
        icon: Coins,
        run: () => jumpTo({ tab: 'inventory', subTab: 'slow_stock' }),
      },
      {
        id: 'sub_collaborators',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Sổ quyết toán Hoa hồng Cộng tác viên' : 'Collaborator Commissions',
        subtitle: isVi ? 'Đơn hàng · Tính hoa hồng và chi trả vào Sổ quỹ' : 'Orders · Track & settle commissions',
        keywords: 'hoa hong cong tac vien ctv nguoi gioi thieu quyet toan',
        icon: HandCoins,
        run: () => jumpTo({ tab: 'orders', subTab: 'collaborators', orderGroup: 'finance' }),
      },
      {
        id: 'sub_cashflow',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Sổ quỹ Thu chi & Báo cáo Lãi lỗ' : 'Cashflow & Profit Ledger',
        subtitle: isVi ? 'Đơn hàng · Dòng tiền thực thu, thực chi và công nợ' : 'Orders · Cashflow & P&L',
        keywords: 'so quy thu chi dong tien lai lo cong no',
        icon: Wallet,
        run: () => jumpTo({ tab: 'orders', subTab: 'cashflow', orderGroup: 'finance' }),
      },
      {
        id: 'sub_fixed_assets',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Tài sản cố định, Khấu hao & Lịch bảo trì' : 'Fixed Assets & Maintenance',
        subtitle: isVi ? 'Vận hành · Thiết bị cửa hàng, giá trị còn lại & chi phí sửa chữa' : 'Operations · Equipment & maintenance',
        keywords: 'tai san co dinh khau hao bao tri may moc thiet bi',
        icon: MonitorCog,
        run: () => jumpTo({ tab: 'operations', subTab: 'fixed_assets' }),
      },
      {
        id: 'sub_staff_advances',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Tạm ứng & Hoàn ứng nhân viên đi thị trường' : 'Staff Field Advances',
        subtitle: isVi ? 'Vận hành · Duyệt chi tạm ứng và đối chiếu chứng từ hoàn ứng' : 'Operations · Advance approvals & reconciliation',
        keywords: 'tam ung hoan ung nhan vien thi truong chung tu',
        icon: Banknote,
        run: () => jumpTo({ tab: 'operations', subTab: 'staff_advances' }),
      },
      {
        id: 'sub_payroll',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Bảng lương & Phiếu lương nhân sự' : 'Payroll & Payslips',
        subtitle: isVi ? 'Vận hành · Chấm công, thưởng doanh số và in phiếu lương' : 'Operations · Monthly payroll',
        keywords: 'bang luong phieu luong cham cong thuong',
        icon: Wallet,
        run: () => jumpTo({ tab: 'operations', subTab: 'payroll' }),
      },
      {
        id: 'sub_release',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Kiểm tra Sẵn sàng Phát hành, Sao lưu & Dọn dữ liệu mẫu' : 'Release Readiness, Snapshots & Demo Reset',
        subtitle: isVi ? 'Quản trị · Tab Hệ thống, Sao lưu & Phát hành' : 'Admin · System, Backup & Release tab',
        keywords: 'phat hanh sao luu khoi phuc don du lieu mau xoa mau so tay huong dan',
        icon: Rocket,
        run: () => jumpTo({ tab: 'settings', subTab: 'system' }),
      },
      {
        id: 'sub_admin_members',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Quản lý Tài khoản Nhân sự, Ca làm & Phân quyền' : 'Team Accounts, Shifts & RBAC',
        subtitle: isVi ? 'Quản trị · Tạo tài khoản nội bộ, đổi quyền Manager/Staff & chia ca' : 'Admin · Members, shifts & permissions',
        keywords: 'nhan su tai khoan thanh vien phan quyen admin manager staff ca lam',
        icon: ShieldCheck,
        run: () => jumpTo({ tab: 'settings', subTab: 'members' }),
      },
      {
        id: 'sub_admin_voice',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Chọn Giọng đọc AI Studio (6 giọng miễn phí) & Giao diện' : 'AI Studio Voices (6 Free Voices) & Theme',
        subtitle: isVi ? 'Cài đặt · Nghe thử Kore, Zephyr, Puck, Fenrir, Aoede, Leda & PWA' : 'Settings · Studio voice test, dark mode & PWA',
        keywords: 'giong doc studio ai tts giong noi am thanh kore zephyr giao dien sang toi',
        icon: Volume2,
        run: () => jumpTo({ tab: 'settings', subTab: 'experience' }),
      },
      {
        id: 'sub_admin_commercial',
        group: isVi ? 'Nhảy nhanh chức năng' : 'Direct Feature Jump',
        title: isVi ? 'Trung tâm Thương mại, Khách dùng thử & Mở rộng Doanh nghiệp' : 'Commercial Center, Trial Leads & Growth',
        subtitle: isVi ? 'Quản trị · Gói dịch vụ, VietQR, mẫu in & cảnh báo lãnh đạo' : 'Admin · Subscriptions, trial leads & print templates',
        keywords: 'thuong mai goi dich vu dung thu trial vietqr mau in thuong hieu',
        icon: Building2,
        run: () => jumpTo({ tab: 'settings', subTab: 'commercial' }),
      },
      // Main Navigation Views
      {
        id: 'nav_dashboard',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Tổng quan kinh doanh & Tiến độ mục tiêu' : 'Business Overview & Goals',
        subtitle: isVi ? 'Doanh thu · Đơn hàng · Danh sách khai trương cửa hàng' : 'Revenue · Orders · Launch checklist',
        keywords: 'tong quan trang chu doanh thu',
        icon: LayoutDashboard,
        run: () => jumpTo({ tab: 'dashboard' }),
      },
      {
        id: 'nav_leads',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Khách hàng, Bảng tiến độ & Hồ sơ toàn diện' : 'Customers & Pipeline',
        subtitle: `${leads.length} ${isVi ? 'khách hàng' : 'customers'}`,
        keywords: 'khach hang ho so dien thoai',
        icon: Users,
        run: () => jumpTo({ tab: 'leads' }),
      },
      {
        id: 'nav_pos',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Bán hàng tại quầy & In hóa đơn nhiệt' : 'Retail Counter & Thermal Receipt',
        subtitle: isVi ? 'Quét mã vạch · Mã QR thanh toán · Giữ đơn tạm' : 'Barcode · Payment QR · Held carts',
        keywords: 'ban tai quay thu ngan in hoa don ma vach',
        icon: ShoppingCart,
        run: () => jumpTo({ tab: 'pos' }),
      },
      {
        id: 'nav_orders',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Đơn hàng, Công nợ, Giao vận & Bảo hành' : 'Orders, Receivables & Warranty',
        subtitle: `${orders.length} ${isVi ? 'đơn hàng' : 'orders'}`,
        keywords: 'don hang cong no giao van bao hanh hoa don',
        icon: ShoppingBag,
        run: () => jumpTo({ tab: 'orders' }),
      },
      {
        id: 'nav_inventory',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Kho hàng, Nhà cung cấp, Đa kho & Kiểm kê' : 'Inventory, Suppliers & Warehouses',
        subtitle: `${products.length} ${isVi ? 'mặt hàng' : 'products'}`,
        keywords: 'kho hang ton kho nhap kho kiem ke da kho',
        icon: Boxes,
        run: () => jumpTo({ tab: 'inventory' }),
      },
      {
        id: 'nav_operations',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Vận hành, Đội ngũ bán hàng, Tài sản & Bảng lương' : 'Operations, Teams & Payroll',
        subtitle: isVi ? 'Dự án · Quy trình · Đề xuất nội bộ · Tạm ứng' : 'Projects · Procedures · Requests',
        keywords: 'van hanh doi ngu du an quy trinh de xuat',
        icon: Briefcase,
        run: () => jumpTo({ tab: 'operations' }),
      },
      {
        id: 'nav_campaigns',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Chiến dịch & Kịch bản tư vấn thông minh' : 'Campaigns & Smart Scripts',
        subtitle: isVi ? 'Kịch bản chào hàng · Xử lý từ chối khách hàng' : 'Sales scripts · Objection playbook',
        keywords: 'chien dich kich ban chao hang tu choi',
        icon: MessageSquareText,
        run: () => jumpTo({ tab: 'campaigns' }),
      },
      {
        id: 'nav_tasks',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Lịch nhắc việc & Đồng bộ lịch hẹn' : 'Tasks & Calendar',
        subtitle: `${tasks.filter((t) => !t.completed).length} ${isVi ? 'việc đang chờ' : 'pending'}`,
        keywords: 'nhac viec lich hen cong viec',
        icon: CalendarClock,
        run: () => jumpTo({ tab: 'tasks' }),
      },
      {
        id: 'nav_automation',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Tự động hóa, Chăm lại khách cũ & Tổng đài' : 'Automation & Customer Win-Back',
        subtitle: isVi ? 'Chuỗi chăm sóc tự động · Chăm lại khách ngủ quên' : 'Drip care · Win-back',
        keywords: 'tu dong hoa cham lai khach cu tong dai zalo',
        icon: Zap,
        run: () => jumpTo({ tab: 'automation' }),
      },
      {
        id: 'nav_erp',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Trung tâm ERP, Kiểm soát 360°, Dự báo What-If & 4 Lưu đồ' : 'Enterprise ERP, 360° Control & Live Flowcharts',
        subtitle: isVi ? 'Kiểm soát chéo 8 đầu mối · Phê duyệt 1–3 cấp · MRP/QC · Kế toán TT200' : '360° Control · Approvals · MRP/QC · GL',
        keywords: 'erp kiem soat 360 du bao what if luu do phe duyet mrp qc tt200',
        icon: LayoutGrid,
        run: () => jumpTo({ tab: 'erp' }),
      },
      ...(effectiveRole === 'manager'
        ? [
            {
              id: 'nav_reports',
              group: isVi ? 'Phân hệ chính' : 'Main Sections',
              title: isVi ? 'Báo cáo Lợi nhuận, Chi phí Quảng cáo & Nhật ký kiểm soát' : 'Profit Reports, Ad Spend & Audit Log',
              subtitle: isVi ? 'Giá vốn · Hiệu quả quảng cáo · Nhật ký thao tác' : 'Margins · Ad ROI · Audit Log',
              keywords: 'bao cao loi nhuan chi phi quang cao nhat ky kiem soat',
              icon: BarChart3,
              run: () => jumpTo({ tab: 'reports' }),
            },
          ]
        : []),
      {
        id: 'nav_settings',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Trung tâm Quản trị & Cài đặt Hệ thống' : 'Admin & System Control Center',
        subtitle: isVi ? 'Bảo mật 2FA · Giọng Studio · Nhân sự · Thương mại · Sao lưu' : '2FA · Studio Voice · Team · Commercial · Backup',
        keywords: 'quan tri admin cai dat bao mat hai lop ngon ngu giao dien nhan su sao luu',
        icon: Settings,
        run: () => jumpTo({ tab: 'settings' }),
      },
      {
        id: 'nav_games',
        group: isVi ? 'Phân hệ chính' : 'Main Sections',
        title: isVi ? 'Góc Giải Trí Văn phòng · 5 Mini-Games' : 'Office Arcade · 5 Mini-Games',
        subtitle: isVi ? 'Cờ Caro AI · 2048 · Rắn Săn Mồi · Lật Thẻ Trí Nhớ · Phản Xạ 30s' : 'Caro AI · 2048 · Snake · Memory · Reflex',
        keywords: 'game games giai tri caro 2048 ran san moi lat the phan xa',
        icon: Gamepad2,
        run: () => jumpTo({ tab: 'games' }),
      },
    ];

    for (const act of actions) {
      if (
        !q ||
        act.title.toLowerCase().includes(q) ||
        act.subtitle.toLowerCase().includes(q) ||
        (act.keywords && act.keywords.includes(q))
      ) {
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
            group: isVi ? 'Khách hàng' : 'Customers',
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
            group: isVi ? 'Đơn hàng' : 'Orders',
            title: `${ord.orderCode} · ${ord.customerName}`,
            subtitle: `${formatCurrency(ord.amount, ord.currency)} · ${ord.itemsSummary}`,
            icon: ShoppingBag,
            run: () => jumpTo({ tab: 'orders', subTab: 'ledger', orderGroup: 'commerce' }),
          });
        }
      }

      for (const p of products) {
        if (p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)) {
          list.push({
            id: `prd_${p.id}`,
            group: isVi ? 'Kho sản phẩm' : 'Inventory',
            title: `[${p.sku}] ${p.name}`,
            subtitle: `${formatCurrency(p.salePrice, 'VND')} · ${isVi ? 'Tồn kho' : 'Stock'}: ${p.stock} ${p.unit}`,
            icon: Boxes,
            run: () => jumpTo({ tab: 'inventory', subTab: 'stock' }),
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
            group: isVi ? 'Bảo hành điện tử' : 'Warranty',
            title: `${w.serialNumber} · ${w.productName}`,
            subtitle: `${w.customerName} (${w.customerPhone}) · ${isVi ? 'Hạn' : 'Exp'} ${w.expiryDate}`,
            icon: ShieldCheck,
            run: () => {
              if (onOpenClientHubPreview && w.customerPhone) {
                onOpenClientHubPreview(w.customerPhone);
                onClose();
              } else {
                jumpTo({ tab: 'orders', subTab: 'warranty', orderGroup: 'aftersales' });
              }
            },
          });
        }
      }

      const digitsOnly = q.replace(/[^\d]/g, '');
      if (digitsOnly.length >= 8 && onOpenClientHubPreview) {
        list.push({
          id: `hub_${digitsOnly}`,
          group: isVi ? 'Cổng khách hàng' : 'Client Portal',
          title: isVi ? `Mở Cổng tra cứu khách hàng (${digitsOnly})` : `Open Client Portal (${digitsOnly})`,
          subtitle: isVi ? 'Tra cứu Điểm thành viên, Đơn hàng, Bảo hành & Hóa đơn' : 'Loyalty, Orders & Warranty',
          icon: Smartphone,
          run: () => {
            onOpenClientHubPreview(digitsOnly);
            onClose();
          },
        });
      }
    }

    return list.slice(0, 18);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
                ? 'Gõ tên việc cần làm (bộ sản phẩm, tạm ứng, phiên trực tiếp...), khách hàng hoặc mã đơn...'
                : 'Jump to any feature, customer, order code, or product...'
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
            <span>↑↓ {lang === 'vi' ? 'di chuyển' : 'navigate'} · Enter {lang === 'vi' ? 'mở ngay' : 'open'}</span>
          </span>
          <span>Esc {lang === 'vi' ? 'đóng' : 'close'}</span>
        </div>
      </div>
    </div>
  );
};
