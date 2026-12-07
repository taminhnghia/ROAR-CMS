import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Camera,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  CreditCard,
  EyeOff,
  FileSignature,
  GitBranch,
  Layers,
  MapPin,
  Menu,
  Mic,
  MonitorPlay,
  PhoneCall,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Target,
  Tv,
  Users,
  X,
} from 'lucide-react';
import heroWorkspaceImg from '../assets/images/kova_saas_hero_workspace_1796614117800.jpg';
import omnichannelOpsImg from '../assets/images/kova_omnichannel_operations_1796614118011.jpg';
import mobileUtilitiesImg from '../assets/images/kova_mobile_smart_utilities_1796615248467.jpg';
import { KovaSuiteLivePreview } from './KovaSuiteLivePreview';

export interface KovaProductLandingPageProps {
  isAuthenticated: boolean;
  onOpenLogin: () => void;
  onBackToApp?: () => void;
}

type SuiteKey = 'crm' | 'dms' | 'workspace' | 'posFinance';
type UtilityCategory = 'all' | 'crmDms' | 'internal' | 'smart' | 'mobile';
type PlanId = 'starter' | 'growth' | 'enterprise';
type BillingCycle = 'monthly' | 'annual';

interface SuiteModuleItem {
  name: string;
  scope: string;
  outcome: string;
}

interface SuiteConfig {
  id: SuiteKey;
  index: string;
  shortTag: string;
  label: string;
  benchmark: string;
  headline: string;
  summary: string;
  metricValue: string;
  metricLabel: string;
  highlights: string[];
  modules: SuiteModuleItem[];
}

interface PracticalUtilityItem {
  id: string;
  category: Exclude<UtilityCategory, 'all'>;
  categoryLabel: string;
  icon: React.FC<{ className?: string }>;
  title: string;
  description: string;
  benefit: string;
}

interface PricingTier {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPriceVnd: number;
  annualMonthlyPriceVnd: number;
  userLimit: string;
  branchLimit: string;
  highlighted?: boolean;
  ctaLabel: string;
  features: string[];
}

const SUITE_DATA: SuiteConfig[] = [
  {
    id: 'crm',
    index: '01',
    shortTag: 'CRM chuẩn Getfly',
    label: 'CRM & Automation Bán hàng',
    benchmark: 'Quản trị khách hàng & tự động hóa bán hàng toàn diện như Getfly',
    headline:
      'Quản lý khách hàng 360°, chia số tự động, nuôi dưỡng kịch bản và chốt đơn đa kênh trên một phễu thống nhất.',
    summary:
      'Giải quyết triệt để tình trạng thất thoát data, trùng lặp số điện thoại và bỏ quên chăm sóc khách cũ. Từ tin nhắn Facebook, Zalo OA, tổng đài VoIP đến báo giá ký số và phân tích giữ chân RFM đều tự động kết nối.',
    metricValue: '+38%',
    metricLabel: 'Tỷ lệ chuyển đổi khách tiềm năng & tái mua sau 60 ngày',
    highlights: [
      'Chấm điểm tiềm năng (Lead Scoring), chống trùng số tự động và chia khách công bằng theo đội nhóm Sales.',
      'Hộp thư hợp nhất Zalo/Facebook, tổng đài VoIP kiểm soát chất lượng cuộc gọi và chuỗi chăm sóc nhỏ giọt (Drip Automation).',
      'Báo giá ký số online, phòng giao dịch chung (Deal Room), phân tích RFM giữ chân khách sắp rời bỏ & tính hoa hồng tự động.',
    ],
    modules: [
      {
        name: 'Hồ sơ 360°, Chia số & Chống trùng',
        scope: 'Lead Scoring, phân bổ tự động theo đội, gộp trùng số điện thoại',
        outcome: 'Không sót khách, không chồng chéo giữa nhân viên',
      },
      {
        name: 'Hộp thư Đa kênh, VoIP & Livestream',
        scope: 'Zalo, Facebook Inbox, ghi âm kiểm soát cuộc gọi & chốt đơn Live',
        outcome: 'Phản hồi khách dưới 2 phút, quản lý chất lượng tư vấn',
      },
      {
        name: 'Automation Marketing & Phân tích RFM',
        scope: 'Kịch bản nuôi dưỡng nhỏ giọt, nhắc sinh nhật & radar giữ chân khách',
        outcome: 'Tăng doanh thu tái mua tự động từ tệp khách hiện có',
      },
      {
        name: 'Báo giá Ký số, Hợp đồng & Hoa hồng',
        scope: 'Ký báo giá trên điện thoại, Deal Room B2B & dự báo doanh số Sales',
        outcome: 'Rút ngắn chu kỳ chốt giao dịch xuống còn 1/3',
      },
    ],
  },
  {
    id: 'dms',
    index: '02',
    shortTag: 'DMS chuẩn Mobiwork',
    label: 'DMS & Hệ thống Phân phối',
    benchmark: 'Quản trị đội ngũ sales thị trường, tuyến bán hàng & nhà phân phối như Mobiwork',
    headline:
      'Giám sát tuyến viếng thăm GPS, chụp ảnh trưng bày kệ hàng và đặt đơn sỉ ngay tại điểm bán theo thời gian thực.',
    summary:
      'Thiết kế chuyên sâu cho doanh nghiệp phân phối hàng tiêu dùng, vật tư, mỹ phẩm và hệ thống đại lý. Quản lý chặt lộ trình đi tuyến của nhân viên thị trường, tồn kho tại điểm bán, hàng ký gửi và cổng tự đặt sỉ B2B.',
    metricValue: '94%+',
    metricLabel: 'Độ phủ tuyến viếng thăm điểm bán đúng kế hoạch hằng tuần',
    highlights: [
      'Nhân viên thị trường check-in GPS chống gian lận tọa độ, chụp ảnh trưng bày kệ hàng và quét tồn kệ ngay trên điện thoại.',
      'Thiết lập lộ trình tuyến bán hàng & tuyến giao nhận theo khu vực, theo dõi trạng thái giao hàng và thu COD từng điểm bán.',
      'Quản lý bảng giá chiết khấu đa cấp đại lý, mô phỏng biên lợi nhuận sỉ, hàng ký gửi và cổng tự đặt hàng B2B 24/7.',
    ],
    modules: [
      {
        name: 'Check-in GPS & Viếng thăm điểm bán',
        scope: 'Chấm điểm viếng thăm đúng tọa độ, nhật ký hành trình Sales thị trường',
        outcome: 'Nắm rõ năng suất thực tế từng nhân viên ngoài tuyến',
      },
      {
        name: 'Chụp trưng bày & Quét kệ bằng Camera',
        scope: 'Ảnh chụp trưng bày có đóng dấu thời gian, kiểm tồn nhanh tại điểm bán',
        outcome: 'Kiểm soát trưng bày POSM & phát hiện điểm sắp đứt hàng',
      },
      {
        name: 'Lộ trình Giao hàng & Hàng Ký gửi',
        scope: 'Phân tuyến giao vận theo khu vực, đối soát hàng ký gửi & thu hồi công nợ',
        outcome: 'Tối ưu quãng đường giao và minh bạch tồn ký gửi đại lý',
      },
      {
        name: 'Đại lý NPP, Bảng giá Sỉ & Cổng B2B',
        scope: 'Cấp cổng đặt sỉ riêng cho đại lý, chiết khấu theo hạng & hạn mức nợ',
        outcome: 'Đại lý chủ động lên đơn bất cứ lúc nào không chờ nhập tay',
      },
    ],
  },
  {
    id: 'workspace',
    index: '03',
    shortTag: 'Vận hành chuẩn Base',
    label: 'Vận hành Nội bộ & Nhân sự',
    benchmark: 'Quản trị mục tiêu OKR, dự án, phê duyệt đề xuất, SOP & nhân sự như Base',
    headline:
      'Hợp nhất cây mục tiêu OKR, quản lý dự án Wework, quy trình phê duyệt Request, chuẩn hóa SOP và bảng lương HRM.',
    summary:
      'Loại bỏ cảnh giao việc trôi trong nhóm chat và trình ký giấy tờ chậm trễ. Toàn bộ mục tiêu phòng ban, dự án liên chức năng, đề xuất tạm ứng/nghỉ phép, tài sản nội bộ và chấm công tính lương vận hành kỷ luật trên một trục.',
    metricValue: '-65%',
    metricLabel: 'Thời gian xử lý đề xuất phê duyệt, theo dõi tiến độ & chốt lương',
    highlights: [
      'Cây mục tiêu OKR / KPI gắn trực tiếp với số liệu doanh số thực tế — ban giám đốc nhìn rõ tiến độ từng phòng ban.',
      'Quản lý dự án & bảng công việc, tự tách đầu việc từ biên bản họp, kèm quy trình chuẩn hóa SOP cho từng vị trí.',
      'Hệ thống Đề xuất & Phê duyệt đa cấp (tạm ứng, chi phí, nghỉ phép, mua sắm), truyền thông nội bộ, quản lý tài sản & chấm công QR tính lương.',
    ],
    modules: [
      {
        name: 'Cây Mục tiêu OKR & KPI (như Goal)',
        scope: 'Phân bổ mục tiêu công ty → phòng ban → cá nhân, đo lường tự động',
        outcome: 'Mọi nhân sự làm đúng trọng tâm chiến lược của lãnh đạo',
      },
      {
        name: 'Dự án, Công việc & SOP (như Wework/Workflow)',
        scope: 'Bảng tiến độ dự án, tách việc từ biên bản họp & quy trình SOP chuẩn',
        outcome: 'Rõ người làm, rõ hạn chót, nhân sự mới bắt nhịp ngay',
      },
      {
        name: 'Đề xuất & Phê duyệt Nội bộ (như Request)',
        scope: 'Trình ký chi phí, tạm ứng, nghỉ phép, phê duyệt đa cấp 1 chạm',
        outcome: 'Không còn chờ ký giấy, minh bạch toàn bộ lịch sử duyệt',
      },
      {
        name: 'Truyền thông, Tài sản & HRM (như Inside/HRM)',
        scope: 'Quản lý tài sản cấp phát, chấm công QR động, phân ca & bảng lương',
        outcome: 'Chốt lương 50+ nhân sự chính xác chỉ trong vài phút',
      },
    ],
  },
  {
    id: 'posFinance',
    index: '04',
    shortTag: 'POS & Thuế ND123',
    label: 'POS Đa chi nhánh & Tài chính',
    benchmark: 'Bán lẻ tại quầy, kiểm soát kho chuỗi, dịch vụ bảo dưỡng & hóa đơn điện tử',
    headline:
      'Bán hàng tại quầy trong 15 giây, điều phối đa chi nhánh, quản trị lãi lỗ ròng P&L và xuất hóa đơn ND123.',
    summary:
      'Nối thẳng khâu bán lẻ & dịch vụ tại cửa hàng với hệ thống kho tổng và kế toán quản trị. Tích hợp quét mã vạch bằng camera, luân chuyển kho liên chi nhánh, thẻ liệu trình dịch vụ, duyệt chi chứng từ và đối soát ngân hàng VAT.',
    metricValue: '100%',
    metricLabel: 'Khớp số liệu giữa quầy thu ngân, tồn kho đa cơ sở & sổ quỹ tài chính',
    highlights: [
      'POS quét mã vạch bằng camera điện thoại, đổi trả hàng, màn hình phụ hiển thị VietQR cho khách & quản lý tồn lô hạn/seri.',
      'Bảng điều hành đa chi nhánh, lập phiếu luân chuyển hàng liên kho, quản lý thẻ gói liệu trình, điều phối kỹ thuật viên & bảo dưỡng định kỳ.',
      'Báo cáo Lãi/Lỗ P&L thực theo ngày, duyệt chi tiền mặt kèm ảnh hóa đơn, đối soát sao kê ngân hàng và xuất hóa đơn điện tử ND123.',
    ],
    modules: [
      {
        name: 'Quầy POS Camera & Màn hình phụ',
        scope: 'Quét mã vạch, đổi trả, thu cọc, VietQR tự động & chế độ ngoại tuyến',
        outcome: 'Tính tiền nhanh tại quầy, giảm 70% sai sót thu ngân',
      },
      {
        name: 'Kho Đa chi nhánh, Lô hạn & Số Seri',
        scope: 'Điều chuyển kho 2 đầu, cảnh báo cận hạn, truy vết seri & bảo hành',
        outcome: 'Cân bằng hàng bán chạy toàn chuỗi, không thất thoát kho',
      },
      {
        name: 'Dịch vụ, Thẻ liệu trình & Điều phối KTV',
        scope: 'Thẻ gói trừ buổi tự động, lịch kỹ thuật viên & nhắc bảo dưỡng định kỳ',
        outcome: 'Tối ưu công suất phòng dịch vụ và tăng khách quay lại',
      },
      {
        name: 'Tài chính P&L, Duyệt chi & HĐĐT ND123',
        scope: 'Báo cáo lãi lỗ thực, đối soát ngân hàng, công nợ 2 chiều & thuế ND123',
        outcome: 'Nắm dòng tiền thực theo giờ, tuân thủ đầy đủ pháp lý thuế',
      },
    ],
  },
];

const UNIFIED_COMPARISON = [
  {
    pillar: '01 · CRM & Bán hàng',
    replaces: 'Phần mềm CRM rời (như Getfly)',
    kovaDelivers:
      'Quản lý khách 360°, chia số tự động, chống trùng, VoIP, hộp thư Zalo/FB, Automation RFM, báo giá ký số & tính hoa hồng.',
    advantage: 'Dữ liệu khách liên thông thẳng sang đơn sỉ, kho & kế toán.',
  },
  {
    pillar: '02 · DMS Thị trường',
    replaces: 'Phần mềm DMS rời (như Mobiwork)',
    kovaDelivers:
      'Check-in GPS điểm bán, chụp trưng bày & quét kệ bằng camera, lộ trình tuyến giao hàng, đại lý NPP, hàng ký gửi & cổng đặt sỉ B2B.',
    advantage: 'Đơn Sales thị trường đặt xong trừ kho & xuất hóa đơn ngay.',
  },
  {
    pillar: '03 · Vận hành Nội bộ',
    replaces: 'Bộ ứng dụng nội bộ rời (như Base)',
    kovaDelivers:
      'Cây mục tiêu OKR, quản lý dự án Wework, đề xuất phê duyệt đa cấp Request, quy trình SOP, quản lý tài sản, chấm công QR & bảng lương.',
    advantage: 'OKR & lương thưởng cập nhật tự động từ kết quả kinh doanh thực.',
  },
  {
    pillar: '04 · POS & Tài chính',
    replaces: 'POS bán lẻ & Sổ sách rời rạc',
    kovaDelivers:
      'POS quét camera, màn hình phụ cho khách, đa chi nhánh & luân chuyển kho, thẻ liệu trình, P&L thực, duyệt chi chứng từ & HĐĐT ND123.',
    advantage: 'Chủ doanh nghiệp xem trọn vẹn lãi lỗ toàn công ty trên 1 màn hình.',
  },
];

const PRACTICAL_UTILITIES: PracticalUtilityItem[] = [
  {
    id: 'gps-dms',
    category: 'crmDms',
    categoryLabel: 'CRM & DMS Thị trường',
    icon: MapPin,
    title: 'Check-in GPS & Chụp trưng bày kệ hàng DMS',
    description:
      'Nhân viên kinh doanh thị trường điểm danh theo tọa độ đại lý, chụp ảnh trưng bày đóng dấu thời gian và dùng camera quét nhanh tồn kho trên kệ ngay tại điểm bán.',
    benefit: 'Chống báo cáo ảo, kiểm soát 100% tuyến thị trường',
  },
  {
    id: 'esign-quote',
    category: 'crmDms',
    categoryLabel: 'CRM & DMS Thị trường',
    icon: FileSignature,
    title: 'Báo giá Ký số, Hợp đồng & Cổng đặt sỉ B2B',
    description:
      'Gửi báo giá ký tay trực tuyến qua Zalo kèm mã VietQR; cấp đường dẫn riêng cho từng đại lý NPP tự lên đơn theo bảng giá chiết khấu và hạn mức công nợ.',
    benefit: 'Chốt đơn B2B & đại lý nhanh gấp 3 lần',
  },
  {
    id: 'sales-ecard',
    category: 'crmDms',
    categoryLabel: 'CRM & DMS Thị trường',
    icon: CreditCard,
    title: 'Danh thiếp số NFC/QR & Cộng tác viên',
    description:
      'Mỗi nhân viên kinh doanh có danh thiếp điện tử gắn sẵn danh mục sản phẩm; cộng tác viên có mã giới thiệu riêng tự động ghi nhận hoa hồng khi phát sinh đơn.',
    benefit: 'Mở rộng kênh bán hàng không tăng định phí',
  },
  {
    id: 'okr-request',
    category: 'internal',
    categoryLabel: 'Vận hành Nội bộ',
    icon: Target,
    title: 'Cây OKR liên kết số liệu & Duyệt đề xuất 1 chạm',
    description:
      'Phân bổ mục tiêu OKR từ ban giám đốc tới từng nhân viên, kết hợp luồng trình ký đề xuất tạm ứng, chi phí, nghỉ phép và quy trình phê duyệt đa cấp ngay trên điện thoại.',
    benefit: 'Giảm 65% thời gian chờ ký duyệt & họp báo cáo',
  },
  {
    id: 'meeting-sop',
    category: 'internal',
    categoryLabel: 'Vận hành Nội bộ',
    icon: GitBranch,
    title: 'Tách việc từ Biên bản họp & Quy trình SOP',
    description:
      'Dán ghi chú họp giao ban hoặc tin nhắn trao đổi để tự động rút trích danh sách đầu việc, người phụ trách, hạn chót và gắn với bộ quy trình SOP chuẩn của phòng ban.',
    benefit: 'Không bỏ sót việc giao sau mỗi cuộc họp',
  },
  {
    id: 'qr-payroll',
    category: 'internal',
    categoryLabel: 'Vận hành Nội bộ',
    icon: QrCode,
    title: 'Chấm công QR Đổi mã & Bảng lương Tự động',
    description:
      'Mã QR chấm công tự xoay vòng chống chấm công hộ, đồng bộ dữ liệu ca làm việc, ngày phép, tạm ứng và hoa hồng bán hàng ra bảng lương cuối tháng tự động.',
    benefit: 'Chốt bảng lương 50+ nhân sự trong vài phút',
  },
  {
    id: 'voice-crm',
    category: 'smart',
    categoryLabel: 'Giọng nói & Camera',
    icon: Mic,
    title: 'Tạo đơn & Ghi chú bằng Giọng nói tiếng Việt',
    description:
      'Đọc tự nhiên khi đang di chuyển ngoài tuyến hoặc tiếp khách — hệ thống tự bóc tách tên khách, số điện thoại, mặt hàng và tạo đơn hàng hoặc lịch nhắc tức thì.',
    benefit: 'Lên đơn trong 8 giây không cần gõ phím',
  },
  {
    id: 'camera-scan',
    category: 'smart',
    categoryLabel: 'Giọng nói & Camera',
    icon: Camera,
    title: 'Quét mã vạch POS, Danh thiếp & Phiếu chi',
    description:
      'Dùng ngay camera điện thoại để quét mã vạch tính tiền tại quầy, chụp danh thiếp nạp khách mới, quét chứng từ chi tiền mặt vào sổ quỹ và kiểm kê kho.',
    benefit: '0đ chi phí đầu tư máy quét cồng kềnh',
  },
  {
    id: 'dual-pos',
    category: 'smart',
    categoryLabel: 'Giọng nói & Camera',
    icon: MonitorPlay,
    title: 'Màn hình Phụ cho Khách tại Quầy POS',
    description:
      'Biến bất kỳ máy tính bảng nào thành màn hình quay về phía khách tại quầy thu ngân, hiển thị rõ từng sản phẩm, chiết khấu và mã VietQR thanh toán tức thì.',
    benefit: 'Tăng tính minh bạch & chuyên nghiệp tại điểm bán',
  },
  {
    id: 'client-portal',
    category: 'mobile',
    categoryLabel: 'Điều hành & Di động',
    icon: Users,
    title: 'Cổng Khách hàng Tự phục vụ & Thẻ Liệu trình',
    description:
      'Khách tự tra cứu lịch sử đơn, điểm tích lũy, tiến độ bảo hành sửa chữa, số buổi thẻ dịch vụ còn lại và tự đặt lịch hẹn 24/7 qua liên kết riêng.',
    benefit: 'Giảm 50% tin nhắn hỏi lặp lại cho đội CSKH',
  },
  {
    id: 'tv-warroom',
    category: 'mobile',
    categoryLabel: 'Điều hành & Di động',
    icon: Tv,
    title: 'TV War-Room, Bản tin Chốt ngày & Ẩn số liệu',
    description:
      'Trình chiếu bảng xếp hạng doanh số lên TV văn phòng, tự tổng hợp báo cáo chốt ngày cho lãnh đạo, kèm nút làm mờ toàn bộ doanh thu khi mở máy nơi công cộng.',
    benefit: 'Nắm trọn nhịp kinh doanh, bảo mật tối đa số liệu',
  },
  {
    id: 'offline-pwa',
    category: 'mobile',
    categoryLabel: 'Điều hành & Di động',
    icon: Smartphone,
    title: 'Cài đặt như Ứng dụng (PWA) & Chạy Ngoại tuyến',
    description:
      'Cài thẳng lên màn hình chính iPhone, Android và máy tính không cần qua kho ứng dụng. Tối ưu thao tác một tay cho sales thị trường, vẫn lưu dữ liệu khi mất Wi-Fi.',
    benefit: 'Vận hành liên tục cả tại kho hàng & tuyến tỉnh',
  },
];

const DAILY_WORKFLOW_COMPARISON = [
  {
    time: '08:00',
    milestone: 'Mở ca, Chấm công QR & Xuất tuyến DMS',
    before:
      'Chấm công bằng nhóm Zalo, quản lý phải nhắn hỏi từng nhân viên thị trường hôm nay đi tuyến nào và kiểm tra tiến độ công việc trên nhiều bảng Excel.',
    after:
      'Văn phòng & cửa hàng quét QR động vào ca; đội DMS mở sẵn lộ trình điểm bán cần viếng thăm GPS; bảng OKR & việc cần làm hiển thị gọn trên một màn hình.',
    saved: 'Tiết kiệm 40 phút',
  },
  {
    time: '10:30',
    milestone: 'Chốt đơn đa kênh CRM & Lên đơn sỉ ngoài tuyến',
    before:
      'Sales online chép số từ Facebook vào CRM rời, Sales thị trường chụp đơn giấy gửi Zalo về kho khiến kế toán gõ lại hai lần và hay nhầm bảng giá đại lý.',
    after:
      'Khách nhắn Zalo/FB được chia số tự động; Sales thị trường check-in GPS, chụp kệ & lên đơn sỉ ngay trên điện thoại; khách nhận báo giá ký số & mã VietQR tức thì.',
    saved: 'Nhanh gấp 3 lần',
  },
  {
    time: '15:00',
    milestone: 'Phê duyệt Request nội bộ & Luân chuyển kho',
    before:
      'Nhân viên đi xin chữ ký giấy cho đề nghị tạm ứng/chi phí, kho chi nhánh gọi điện hỏi kho tổng còn bao nhiêu hàng rồi ghi sổ tay phiếu điều chuyển.',
    after:
      'Tạo đề xuất Request kèm ảnh chứng từ để lãnh đạo duyệt 1 chạm trên di động; lập phiếu luân chuyển kho 2 đầu cập nhật tồn thực tế toàn chuỗi ngay lập tức.',
    saved: 'Giảm 90% sai lệch',
  },
  {
    time: '21:00',
    milestone: 'Chốt sổ, Cập nhật OKR & Xuất hóa đơn ND123',
    before:
      'Kế toán và quản lý ngồi ghép báo cáo từ phần mềm bán hàng, file chấm công, sổ công nợ đại lý và nhập lại từng hóa đơn VAT mất hàng giờ mỗi tối.',
    after:
      'Bản tin Chốt ngày tự tổng hợp doanh thu từng kênh/tuyến, lãi lỗ ròng P&L, cập nhật tiến độ OKR và phát hành hóa đơn điện tử ND123 đồng bộ trong 1 chạm.',
    saved: 'Tiết kiệm 2,5 giờ/ngày',
  },
];

const PRICING_TIERS: PricingTier[] = [
  {
    id: 'starter',
    name: 'KOVA Starter',
    tagline: 'Dành cho cửa hàng và đội kinh doanh nhỏ bắt đầu chuẩn hóa CRM, POS & công việc.',
    monthlyPriceVnd: 610000,
    annualMonthlyPriceVnd: 490000,
    userLimit: 'Tối đa 10 tài khoản',
    branchLimit: '1 chi nhánh vận hành',
    ctaLabel: 'Chọn gói Starter',
    features: [
      'CRM chuẩn Getfly: hồ sơ 360°, phễu chốt đơn, chống trùng & kịch bản tư vấn',
      'Vận hành nội bộ cơ bản: quản lý công việc, lịch nhắc & chấm công QR',
      'POS bán hàng tại quầy, quét mã vạch Camera & VietQR tự động',
      'Quản lý kho, xuất nhập tồn, công nợ cơ bản & sổ quỹ thu chi',
      'Tạo đơn bằng giọng nói, ứng dụng PWA ngoại tuyến & hỗ trợ nạp dữ liệu mẫu',
    ],
  },
  {
    id: 'growth',
    name: 'KOVA Growth',
    tagline: 'Trọn bộ 4-trong-1 (CRM + DMS + Vận hành Base + POS ND123) cho doanh nghiệp tăng trưởng.',
    monthlyPriceVnd: 1590000,
    annualMonthlyPriceVnd: 1290000,
    userLimit: 'Tối đa 35 tài khoản',
    branchLimit: 'Tối đa 5 chi nhánh / kho',
    highlighted: true,
    ctaLabel: 'Dùng thử gói Growth',
    features: [
      'Đầy đủ CRM Đa kênh (Zalo/FB, VoIP, Automation RFM, Báo giá ký số, CTV)',
      'Đầy đủ DMS Thị trường (Check-in GPS, Chụp trưng bày kệ, Tuyến giao & Đại lý)',
      'Đầy đủ Vận hành Nội bộ (OKR, Dự án Wework, Phê duyệt Request, SOP & Bảng lương)',
      'Đa chi nhánh, luân chuyển kho, lô hạn, số seri, thẻ liệu trình & bảo dưỡng',
      'Hóa đơn điện tử ND123, duyệt chi chứng từ, P&L thực & TV War-Room',
    ],
  },
  {
    id: 'enterprise',
    name: 'KOVA Enterprise',
    tagline: 'Dành cho chuỗi bán lẻ, nhà phân phối lớn cần phân quyền sâu và đồng hành 1:1.',
    monthlyPriceVnd: 3690000,
    annualMonthlyPriceVnd: 2990000,
    userLimit: 'Không giới hạn tài khoản',
    branchLimit: 'Không giới hạn chi nhánh / NPP',
    ctaLabel: 'Nhận tư vấn Enterprise',
    features: [
      'Toàn bộ 4 khối CRM + DMS + Vận hành nội bộ + POS Tài chính không giới hạn',
      'Cổng đặt hàng sỉ B2B, phòng giao dịch chung & tên miền thương hiệu riêng',
      'Kết nối API/Webhook mở rộng tới ERP, phần mềm kế toán MISA và sàn TMĐT',
      'Chuyên viên triển khai riêng đào tạo trực tiếp tại doanh nghiệp & NPP',
      'Cam kết SLA vận hành 99,9%, nhật ký kiểm toán & sao lưu tự động hằng ngày',
    ],
  },
];

const COMPARISON_ROWS: Array<{
  feature: string;
  starter: string;
  growth: string;
  enterprise: string;
}> = [
  {
    feature: 'Số lượng tài khoản nhân sự',
    starter: 'Tối đa 10 người',
    growth: 'Tối đa 35 người',
    enterprise: 'Không giới hạn',
  },
  {
    feature: 'Số lượng chi nhánh / kho / khu vực NPP',
    starter: '1 chi nhánh',
    growth: 'Tối đa 5 chi nhánh',
    enterprise: 'Không giới hạn',
  },
  {
    feature: 'CRM & Automation bán hàng (chuẩn Getfly)',
    starter: 'CRM & Phễu chuẩn',
    growth: 'Đầy đủ đa kênh, VoIP & RFM',
    enterprise: 'Đầy đủ + Webhook riêng',
  },
  {
    feature: 'DMS thị trường, GPS & Đại lý (chuẩn Mobiwork)',
    starter: 'Đơn sỉ cơ bản',
    growth: 'Đầy đủ GPS, Kệ hàng & Tuyến',
    enterprise: 'Toàn chuỗi NPP + Cổng B2B',
  },
  {
    feature: 'Vận hành nội bộ: OKR, Dự án, Request, SOP, HRM (chuẩn Base)',
    starter: 'Công việc & Chấm công QR',
    growth: 'Đầy đủ 5 phân hệ nội bộ',
    enterprise: 'Đầy đủ + Tùy biến quy trình',
  },
  {
    feature: 'POS Camera, Màn hình phụ, P&L & Hóa đơn ND123',
    starter: 'POS & Sổ quỹ cơ bản',
    growth: 'Đầy đủ + HĐĐT ND123',
    enterprise: 'Đầy đủ + Đa pháp nhân',
  },
  {
    feature: 'Triển khai & Hỗ trợ kỹ thuật',
    starter: 'Giờ hành chính',
    growth: 'Ưu tiên 7 ngày/tuần',
    enterprise: 'Chuyên viên đồng hành 1:1',
  },
];

const CASE_STUDIES = [
  {
    metric: 'Tiết kiệm 22 tr/tháng',
    metricNote: 'Khi gộp 3 phần mềm CRM + DMS + Nội bộ về KOVA',
    segment: 'PHÂN PHỐI HÀNG TIÊU DÙNG & NPP · TP. HỒ CHÍ MINH',
    summary:
      'Trước đây công ty dùng riêng 1 phần mềm DMS cho 18 sales thị trường, 1 phần mềm CRM cho đội telesale và 1 nền tảng phê duyệt nội bộ nên cuối tháng kế toán mất 4 ngày ghép số. Chuyển sang KOVA, từ check-in GPS đại lý, đặt đơn sỉ đến duyệt chi và OKR đều nằm chung một hệ thống.',
    person: 'Lê Hoàng Tuấn',
    role: 'Giám đốc Vận hành · Công ty Phân phối Nam Việt',
  },
  {
    metric: '+42% doanh thu tái mua',
    metricNote: 'Và tăng 94% độ phủ tuyến bán lẻ sau 90 ngày',
    segment: 'MỸ PHẨM, PHỤ KIỆN & ĐA KÊNH · HÀ NỘI',
    summary:
      'Đội ngũ 26 người áp dụng đồng thời hộp thư Zalo/Facebook, kịch bản chăm sóc RFM và cổng khách hàng tự phục vụ. Tỷ lệ sót khách giảm về 0, nhân sự phê duyệt đề xuất tạm ứng và xem tiến độ OKR ngay trên điện thoại không còn trôi tin nhắn trong nhóm chat.',
    person: 'Nguyễn Minh Khang',
    role: 'Giám đốc Kinh doanh · Hệ thống An Phát Group',
  },
  {
    metric: '-65% thời gian kiểm kê',
    metricNote: 'Đồng bộ 4 chi nhánh POS, thẻ liệu trình & ND123',
    segment: 'CHUỖI SPA & BÁN LẺ CHĂM SÓC SỨC KHỎE · ĐÀ NẴNG',
    summary:
      'Chuỗi vừa bán sản phẩm theo lô hạn vừa điều phối kỹ thuật viên và thẻ gói 10 buổi. KOVA giúp thu ngân quét camera tính tiền trong 15 giây, tự trừ buổi liệu trình, luân chuyển kho giữa các cơ sở và phát hành hóa đơn điện tử ND123 khớp 100% cuối ngày.',
    person: 'Trần Thu Hà',
    role: 'Chủ sáng lập · Chuỗi Mỹ phẩm & Spa Thảo Mộc',
  },
];

const FAQ_ITEMS = [
  {
    q: 'KOVA có thực sự thay thế được đồng thời CRM (Getfly), DMS (Mobiwork) và Vận hành nội bộ (Base) không?',
    a: 'Có. KOVA được xây dựng trên kiến trúc dữ liệu thống nhất cho doanh nghiệp Việt Nam: đầy đủ phễu CRM, chia số & Automation marketing; đầy đủ DMS check-in GPS điểm bán, chụp trưng bày, tuyến giao & đại lý B2B; đầy đủ OKR, dự án, phê duyệt Request, SOP, chấm công QR & bảng lương — giúp bạn không phải trả nhiều hóa đơn phần mềm và không mất công đồng bộ thủ công.',
  },
  {
    q: 'Doanh nghiệp tôi chỉ cần dùng CRM + Vận hành nội bộ trước, sau này mới bật thêm DMS hoặc POS có được không?',
    a: 'Hoàn toàn được. Bạn có thể bật gọn đúng các phân hệ phù hợp với phòng ban hiện tại theo chế độ vai trò (Bán hàng, Kho, Kế toán, Quản lý) để nhân viên thao tác đơn giản ngay từ ngày đầu, và mở rộng thêm DMS hoặc đa chi nhánh bất cứ khi nào quy mô tăng trưởng.',
  },
  {
    q: 'Thời gian triển khai và chuyển dữ liệu từ Excel hoặc phần mềm cũ mất bao lâu?',
    a: 'Với doanh nghiệp dưới 20 nhân sự, thời gian đưa vào chạy thực tế là 3 đến 5 ngày. Với doanh nghiệp có hệ thống đại lý NPP, nhiều chi nhánh và nhiều phòng ban nội bộ, đội ngũ KOVA hỗ trợ nhập dữ liệu khách hàng, sản phẩm, tồn kho, cơ cấu tổ chức và đào tạo hoàn chỉnh trong 14 ngày.',
  },
  {
    q: 'Sales đi thị trường ở tỉnh sóng yếu hoặc mất mạng có check-in GPS và lên đơn được không?',
    a: 'Có. KOVA hỗ trợ cài đặt như ứng dụng di động (PWA) với cơ chế lưu đệm ngoại tuyến. Nhân viên thị trường và thu ngân tại cửa hàng vẫn ghi nhận thông tin bình thường khi mạng chập chờn và hệ thống tự động đồng bộ lên máy chủ ngay khi có kết nối trở lại.',
  },
  {
    q: 'Các tiện ích như tạo đơn giọng nói, quét camera, báo giá ký số và hóa đơn ND123 có tính phụ phí không?',
    a: 'Không phát sinh phụ phí phần mềm. Toàn bộ tiện ích thực chiến nằm sẵn trong gói dịch vụ bạn chọn — không giới hạn lượt quét mã vạch, không thu thêm theo số lượng phiếu phê duyệt nội bộ hay số lần tạo mã VietQR.',
  },
  {
    q: 'Phân quyền dữ liệu giữa các phòng ban, tuyến thị trường và chi nhánh được kiểm soát thế nào?',
    a: 'KOVA phân quyền sâu theo 3 cấp Quản trị viên / Quản lý / Nhân viên, tách bạch theo từng chi nhánh và tuyến phụ trách. Nhân viên kinh doanh chỉ xem khách và điểm bán thuộc tuyến của mình; quản trị có thể ẩn giá vốn và kiểm tra toàn bộ lịch sử thao tác qua Nhật ký kiểm toán (Audit Log).',
  },
];

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

export const KovaProductLandingPage: React.FC<KovaProductLandingPageProps> = ({
  isAuthenticated,
  onOpenLogin,
  onBackToApp,
}) => {
  const [activeSuite, setActiveSuite] = useState<SuiteKey>('crm');
  const [utilityFilter, setUtilityFilter] = useState<UtilityCategory>('all');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');
  const [teamSize, setTeamSize] = useState<number>(22);
  const [openFaqIndex, setOpenFaqIndex] = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Registration form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [industry, setIndustry] = useState('Phân phối Sỉ, Đại lý & DMS Thị trường');
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('growth');
  const [needs, setNeeds] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    code: string;
    fullName: string;
    planId: PlanId;
    billingCycle: BillingCycle;
  } | null>(null);

  const currentSuite = useMemo(
    () => SUITE_DATA.find((s) => s.id === activeSuite) ?? SUITE_DATA[0],
    [activeSuite]
  );

  const visibleUtilities = useMemo(() => {
    if (utilityFilter === 'all') return PRACTICAL_UTILITIES;
    return PRACTICAL_UTILITIES.filter((item) => item.category === utilityFilter);
  }, [utilityFilter]);

  const estimator = useMemo(() => {
    const recommendedPlan: PlanId =
      teamSize <= 10 ? 'starter' : teamSize <= 35 ? 'growth' : 'enterprise';
    const tier = PRICING_TIERS.find((t) => t.id === recommendedPlan) ?? PRICING_TIERS[1];
    const monthlyTotal =
      billingCycle === 'annual' ? tier.annualMonthlyPriceVnd : tier.monthlyPriceVnd;
    const perUserPerMonth = Math.round(monthlyTotal / Math.max(1, teamSize));
    // Typical cost when paying separately for CRM + DMS + Internal Workspace + POS in Vietnam
    const fragmentedEstimate = Math.max(2400000, teamSize * 195000);
    const monthlySavings = Math.max(800000, fragmentedEstimate - monthlyTotal);
    return {
      recommendedPlan,
      tierName: tier.name,
      monthlyTotal,
      perUserPerMonth,
      monthlySavings,
    };
  }, [teamSize, billingCycle]);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectPlan = (planId: PlanId) => {
    setSelectedPlan(planId);
    scrollToSection('dang-ky');
  };

  const handleCopyLandingLink = () => {
    const shareUrl = `${window.location.origin}/`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2600);
      });
    }
  };

  const handleSubmitTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (fullName.trim().length < 2) {
      setSubmitError('Vui lòng nhập họ và tên người liên hệ.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 8) {
      setSubmitError('Vui lòng nhập số điện thoại hợp lệ (tối thiểu 8 chữ số).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/trial-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          companyName: companyName.trim(),
          industry,
          teamSize,
          planId: selectedPlan,
          billingCycle,
          needs: needs.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'Không thể gửi đăng ký lúc này, vui lòng thử lại.');
        return;
      }
      setSubmittedReceipt({
        code: data.request?.code || 'KV-DEMO-1001',
        fullName: fullName.trim(),
        planId: selectedPlan,
        billingCycle,
      });
    } catch {
      setSubmitError('Kết nối máy chủ bị gián đoạn. Vui lòng thử lại sau giây lát.');
    } finally {
      setSubmitting(false);
    }
  };

  const planNameLabel = (id: PlanId) =>
    id === 'starter' ? 'KOVA Starter' : id === 'enterprise' ? 'KOVA Enterprise' : 'KOVA Growth';

  return (
    <div
      id="top"
      className="min-h-screen bg-[#FAFBFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased selection:bg-indigo-600 selection:text-white"
    >
      {/* STRICT 3-ZONE TOP BAR */}
      <header className="sticky top-0 z-50 h-16 bg-white/92 dark:bg-slate-950/92 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Zone 1: Brand mark + single-line wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('top');
            }}
            className="flex items-center gap-2.5 shrink-0 whitespace-nowrap focus:outline-none"
          >
            <img
              src="/kova-logo.png"
              alt="Logo KOVA"
              className="w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              KOVA
            </span>
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => scrollToSection('he-sinh-thai')}
              className="whitespace-nowrap hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            >
              CRM · DMS · Nội bộ
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('tien-ich')}
              className="whitespace-nowrap hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            >
              Tiện ích thực chiến
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('giai-phap')}
              className="whitespace-nowrap hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            >
              Giải pháp ngành
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('bang-gia')}
              className="whitespace-nowrap hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            >
              Bảng giá
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('hoi-dap')}
              className="whitespace-nowrap hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            >
              Hỏi đáp
            </button>
          </nav>

          {/* Zone 3: Auth text button + 1 Primary CTA */}
          <div className="flex items-center gap-3 shrink-0">
            {isAuthenticated && onBackToApp ? (
              <button
                type="button"
                onClick={onBackToApp}
                className="text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap px-2 py-1.5 cursor-pointer"
              >
                Vào hệ thống
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap px-2 py-1.5 cursor-pointer"
              >
                Đăng nhập
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollToSection('dang-ky')}
              className="hidden sm:inline-flex items-center justify-center h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              Dùng thử 14 ngày
            </button>
            <button
              type="button"
              aria-label="Mở trình đơn điều hướng"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 space-y-2">
            {[
              ['CRM · DMS · Nội bộ', 'he-sinh-thai'],
              ['Tiện ích thực chiến', 'tien-ich'],
              ['Giải pháp ngành', 'giai-phap'],
              ['Bảng giá', 'bang-gia'],
              ['Hỏi đáp', 'hoi-dap'],
            ].map(([label, target]) => (
              <button
                key={target}
                type="button"
                onClick={() => scrollToSection(target)}
                className="block w-full text-left py-2 px-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-indigo-600 cursor-pointer"
              >
                {label}
              </button>
            ))}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => scrollToSection('dang-ky')}
                className="w-full h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                Đăng ký dùng thử 14 ngày
              </button>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* HERO SPLIT SECTION */}
        <section className="relative pt-12 pb-16 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-24 border-b border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-950 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_75%_55%_at_50%_-15%,rgba(79,70,229,0.11),transparent)] dark:bg-[radial-gradient(ellipse_75%_55%_at_50%_-15%,rgba(99,102,241,0.18),transparent)]"
          />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              {/* Left editorial column */}
              <div className="lg:col-span-6 flex flex-col justify-between py-1">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                    Hợp nhất 4-trong-1 · CRM · DMS Thị trường · Vận hành Nội bộ · POS ND123
                  </p>
                  <h1 className="mt-4 font-display text-[clamp(2.1rem,3.9vw,3.3rem)] font-extrabold leading-[1.08] tracking-[-0.03em] text-slate-900 dark:text-white [text-wrap:balance]">
                    Một nền tảng KOVA thay thế trọn bộ CRM, DMS thị trường, Vận hành nội bộ và POS Tài chính.
                  </h1>
                  <p className="mt-5 text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300 max-w-xl">
                    Thay vì tốn chi phí thuê rời phần mềm CRM như Getfly, phần mềm DMS đi tuyến như Mobiwork và bộ công cụ nội bộ như Base rồi ghép tay từng file Excel — KOVA kết nối xuyên suốt từ khách hàng, đội thị trường, phòng ban nội bộ đến kho chi nhánh và hóa đơn điện tử Nghị định 123.
                  </p>

                  {/* 4 flagship pillars anchor grid */}
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-5 border-t border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-start gap-2.5">
                      <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          CRM & Automation (chuẩn Getfly)
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Chia số, phễu, VoIP, Zalo/FB & RFM
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          DMS Thị trường (chuẩn Mobiwork)
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Check-in GPS, chụp kệ, tuyến & NPP
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <ClipboardCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Vận hành Nội bộ (chuẩn Base)
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          OKR, dự án, phê duyệt Request, SOP & HRM
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          POS Chuỗi & Tài chính ND123
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          POS Camera, đa kho, P&L & hóa đơn điện tử
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => scrollToSection('dang-ky')}
                      className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm sm:text-base font-semibold transition-colors cursor-pointer"
                    >
                      Đăng ký dùng thử 14 ngày
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToSection('he-sinh-thai')}
                      className="inline-flex items-center gap-1.5 h-12 px-4 text-sm sm:text-base font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                    >
                      Xem chi tiết 4 trụ cột hợp nhất
                    </button>
                  </div>

                  <p className="mt-5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    0đ phí khởi tạo · Không cần thẻ thanh toán · Tiết kiệm tới 60% so với thuê 4 phần mềm lẻ
                  </p>
                </div>

                {isAuthenticated && (
                  <div className="mt-7 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Bạn đang đăng nhập · Bấm Vào hệ thống để mở không gian làm việc
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyLandingLink}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedLink ? 'Đã chép liên kết trang bán hàng' : 'Chép liên kết gửi khách hàng'}
                    </button>
                  </div>
                )}
              </div>

              {/* Right visual showcase column */}
              <div className="lg:col-span-6 flex flex-col">
                <div className="relative flex-1 min-h-[300px] sm:min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                  <img
                    src={heroWorkspaceImg}
                    alt="Không gian điều hành doanh nghiệp hợp nhất CRM, DMS, vận hành nội bộ và POS trên KOVA"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-left"
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Vận hành đồng bộ cho Văn phòng, Đội thị trường DMS và Chuỗi cửa hàng</span>
                  <span className="font-mono-num tabular-nums text-slate-700 dark:text-slate-300 font-medium">
                    Web · GPS Mobile · Tablet POS
                  </span>
                </div>
              </div>
            </div>

            {/* Proof metric strip */}
            <div className="mt-14 pt-10 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-8">
              {[
                ['4-trong-1', 'Gộp CRM (Getfly), DMS (Mobiwork), Nội bộ (Base) & POS ND123'],
                ['30+ phân hệ', 'Từ chia số, check-in GPS, OKR, Request, SOP đến bảng lương'],
                ['14 ngày', 'Triển khai trọn gói, nạp dữ liệu đầu kỳ và đào tạo từng phòng ban'],
                ['-60%', 'Chi phí bản quyền phần mềm so với mua rời 3–4 hệ thống khác nhau'],
              ].map(([value, label]) => (
                <div key={value}>
                  <div className="font-display font-mono-num tabular-nums text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    {value}
                  </div>
                  <p className="mt-1.5 text-sm leading-snug text-slate-600 dark:text-slate-400">
                    {label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 2: HỆ SINH THÁI 4 TRỤ CỘT KOVA SUITE + KHUNG XEM TRƯỚC TRỰC QUAN */}
        <section
          id="he-sinh-thai"
          className="py-16 sm:py-24 border-b border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                Hệ sinh thái 4 trụ cột KOVA
              </p>
              <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                CRM như Getfly · DMS như Mobiwork · Nội bộ như Base · POS & Thuế ND123 — tất cả trên một cơ sở dữ liệu.
              </h2>
              <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Chọn từng trụ cột bên dưới để xem trực tiếp giao diện vận hành và danh sách phân hệ thực tế có sẵn trong KOVA.
              </p>
            </div>

            {/* Interactive Suite Segmented Switcher */}
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              {SUITE_DATA.map((suite) => {
                const isActive = suite.id === activeSuite;
                return (
                  <button
                    key={suite.id}
                    type="button"
                    onClick={() => setActiveSuite(suite.id)}
                    className={`flex flex-col items-start gap-0.5 px-4 py-3 rounded-lg text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs border border-slate-200/80 dark:border-slate-700'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <span className="font-mono-num tabular-nums text-[11px] font-semibold uppercase tracking-wider opacity-80">
                      {suite.index} · {suite.shortTag}
                    </span>
                    <span className="text-sm font-bold truncate w-full">{suite.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Top Interactive Showcase: Left narrative + Right Live Workspace Preview */}
            <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 bg-white dark:bg-slate-900/70 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-indigo-600 dark:text-indigo-400">
                  {currentSuite.benchmark}
                </p>
                <div className="mt-4 flex items-baseline justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-display font-mono-num tabular-nums text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
                      {currentSuite.metricValue}
                    </div>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                      {currentSuite.metricLabel}
                    </p>
                  </div>
                  <Layers className="w-6 h-6 text-slate-400 shrink-0" />
                </div>

                <h3 className="mt-5 font-display text-xl font-bold leading-snug text-slate-900 dark:text-white">
                  {currentSuite.headline}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {currentSuite.summary}
                </p>

                <ol className="mt-5 space-y-3">
                  {currentSuite.highlights.map((item, idx) => (
                    <li
                      key={item}
                      className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-200"
                    >
                      <span className="font-mono-num tabular-nums text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0">
                        0{idx + 1}
                      </span>
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="lg:col-span-7 space-y-4">
                <KovaSuiteLivePreview suite={activeSuite} />
                <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>Giao diện mô phỏng trực tiếp từ phân hệ đang hoạt động trong KOVA</span>
                  <button
                    type="button"
                    onClick={() => scrollToSection('dang-ky')}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Đặt lịch demo trực tiếp phân hệ này
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Structured 4-Column Module Breakdown for Active Suite */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {currentSuite.modules.map((mod, idx) => (
                <div
                  key={mod.name}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 flex flex-col justify-between"
                >
                  <div>
                    <span className="font-mono-num tabular-nums text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      Phân hệ {currentSuite.index}.{idx + 1}
                    </span>
                    <h4 className="mt-2 font-display text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {mod.name}
                    </h4>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {mod.scope}
                    </p>
                  </div>
                  <p className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {mod.outcome}
                  </p>
                </div>
              ))}
            </div>

            {/* 4-in-1 Unified Replacement Matrix */}
            <div className="mt-14 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                    Vì sao doanh nghiệp chọn hợp nhất trên KOVA thay vì ghép 4 phần mềm lẻ?
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Một tài khoản đăng nhập duy nhất — không đứt gãy dữ liệu giữa Kinh doanh, Thị trường, Văn phòng và Kế toán.
                  </p>
                </div>
                <span className="font-mono-num tabular-nums text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                  1 Hệ thống · 4 Trụ cột
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                      <th className="py-3.5 px-6 font-semibold">Trụ cột trên KOVA</th>
                      <th className="py-3.5 px-5 font-semibold">Thay thế cho</th>
                      <th className="py-3.5 px-5 font-semibold">Năng lực tích hợp sẵn</th>
                      <th className="py-3.5 px-6 font-semibold">Lợi thế khi hợp nhất</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {UNIFIED_COMPARISON.map((row) => (
                      <tr key={row.pillar} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-4 px-6 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {row.pillar}
                        </td>
                        <td className="py-4 px-5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {row.replaces}
                        </td>
                        <td className="py-4 px-5 text-slate-700 dark:text-slate-200 leading-relaxed">
                          {row.kovaDelivers}
                        </td>
                        <td className="py-4 px-6 font-medium text-indigo-700 dark:text-indigo-300 leading-relaxed">
                          {row.advantage}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: 12 TIỆN ÍCH THỰC CHIẾN KHÁC BIỆT (HIGH-CONTRAST DARK EDITORIAL BAND) */}
        <section
          id="tien-ich"
          className="py-16 sm:py-24 bg-slate-950 text-white border-b border-slate-800"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-400">
                  12 Tiện ích thực chiến tích hợp sẵn
                </p>
                <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
                  Từ Sales đi tuyến, nhân sự văn phòng đến thu ngân tại quầy đều có công cụ rút ngắn thao tác.
                </h2>
                <p className="mt-4 text-base leading-relaxed text-slate-300">
                  Mọi tiện ích thiết thực nhất — từ check-in GPS DMS, phê duyệt Request 1 chạm, tách việc từ biên bản họp đến tạo đơn giọng nói và quét mã bằng camera — đều tích hợp sẵn không thu phụ phí.
                </p>

                {/* Interactive Category Filter */}
                <div className="mt-7 flex flex-wrap gap-2">
                  {(
                    [
                      ['all', 'Tất cả (12)'],
                      ['crmDms', 'CRM & DMS Thị trường'],
                      ['internal', 'Vận hành Nội bộ (Base)'],
                      ['smart', 'Giọng nói & Camera'],
                      ['mobile', 'Điều hành & Di động'],
                    ] as const
                  ).map(([key, label]) => {
                    const active = utilityFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setUtilityFilter(key)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 aspect-[16/10]">
                  <img
                    src={mobileUtilitiesImg}
                    alt="Quản lý và nhân viên sử dụng ứng dụng KOVA quét mã vạch, kiểm kê trưng bày trên điện thoại"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>Check-in GPS, quét kệ trưng bày, duyệt đề xuất và tạo đơn ngay trên di động</span>
                  <span className="font-mono-num tabular-nums text-indigo-400 font-medium">
                    0đ phụ phí tiện ích
                  </span>
                </div>
              </div>
            </div>

            {/* 12 Utilities Grid */}
            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleUtilities.map((util) => {
                const Icon = util.icon;
                return (
                  <div
                    key={util.id}
                    className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-6 flex flex-col justify-between hover:border-indigo-500/50 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400 shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
                          {util.categoryLabel}
                        </span>
                      </div>
                      <h3 className="mt-4 font-display text-lg font-bold text-white leading-snug">
                        {util.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                        {util.description}
                      </p>
                    </div>
                    <div className="mt-5 pt-4 border-t border-slate-800 flex items-center gap-2 text-xs font-semibold text-emerald-400">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{util.benefit}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 4: MỘT NGÀY VẬN HÀNH THỰC TẾ — TRƯỚC ĐÂY VS TRÊN KOVA */}
        <section
          id="quy-trinh"
          className="py-16 sm:py-24 bg-[#FAFBFC] dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-3xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                  Hiệu quả vận hành từng khung giờ
                </p>
                <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                  Một ngày vận hành toàn công ty thay đổi ra sao trên KOVA?
                </h2>
              </div>
              <div className="text-left lg:text-right">
                <div className="font-display font-mono-num tabular-nums text-2xl sm:text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  Tiết kiệm 3,5 giờ / ngày
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Cho quản lý tuyến, văn phòng & bộ phận kế toán
                </p>
              </div>
            </div>

            <div className="mt-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
              {DAILY_WORKFLOW_COMPARISON.map((row) => (
                <div
                  key={row.time}
                  className="p-6 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
                >
                  <div className="lg:col-span-3">
                    <div className="font-display font-mono-num tabular-nums text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
                      {row.time}
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
                      {row.milestone}
                    </h3>
                    <p className="mt-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {row.saved}
                    </p>
                  </div>

                  <div className="lg:col-span-4">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      Khi dùng nhiều phần mềm rời rạc
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                      {row.before}
                    </p>
                  </div>

                  <div className="lg:col-span-5">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-indigo-600 dark:text-indigo-400">
                      Quy trình hợp nhất trên KOVA
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed font-medium text-slate-900 dark:text-slate-100">
                      {row.after}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 5: GIẢI PHÁP THEO MÔ HÌNH KINH DOANH (BENTO GRID) */}
        <section
          id="giai-phap"
          className="py-16 sm:py-24 bg-white dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                Giải pháp theo mô hình kinh doanh
              </p>
              <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                Đáp ứng chuẩn quy trình cho doanh nghiệp Phân phối, Bán lẻ, Dịch vụ và Văn phòng đa phòng ban.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Bento 1: Featured Retail & Multi-branch with visual */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAFBFC] dark:bg-slate-900/60 overflow-hidden flex flex-col">
                <div className="h-56 sm:h-64 w-full overflow-hidden border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                  <img
                    src={omnichannelOpsImg}
                    alt="Vận hành chuỗi cửa hàng bán lẻ và quản lý tồn kho đa chi nhánh bằng KOVA"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      Chuỗi Bán lẻ & Showroom · Đa chi nhánh
                    </p>
                    <h3 className="mt-2.5 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                      Chuỗi Cửa hàng Bán lẻ & Điểm trưng bày
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      Đồng bộ bảng giá, khuyến mãi, tồn kho và luân chuyển hàng giữa các chi nhánh theo thời gian thực. Thu ngân quét mã vạch bằng camera, hiển thị VietQR trên màn hình phụ và quản lý theo dõi doanh thu — lãi lỗ từng điểm bán theo giờ.
                    </p>
                  </div>
                  <p className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
                    POS Camera · Màn hình phụ cho khách · Luân chuyển liên kho · Tích điểm thành viên
                  </p>
                </div>
              </div>

              {/* Bento 2: B2B Distribution & DMS */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAFBFC] dark:bg-slate-900/60 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                    DMS Thị trường · Nhà Phân phối Sỉ B2B
                  </p>
                  <h3 className="mt-2.5 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    Doanh nghiệp Phân phối, Đại lý & Đội ngũ Sales đi tuyến
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Quản trị trọn vẹn đội ngũ thị trường chuẩn Mobiwork: chấm công viếng thăm điểm bán bằng GPS, chụp ảnh trưng bày kệ hàng, lên đơn sỉ theo bảng giá đại lý và đối soát công nợ — hàng ký gửi tức thời.
                  </p>
                  <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <span>Giám sát tuyến đi bán hàng & tuyến giao nhận theo bản đồ khu vực</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <span>Cổng tự đặt sỉ B2B cho đại lý, chiết khấu đa cấp & hạn mức công nợ</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <span>Xuất hóa đơn điện tử ND123 & truy vết số seri bảo hành</span>
                    </li>
                  </ul>
                </div>
                <p className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Check-in GPS · Chụp kệ trưng bày · Cổng đặt sỉ B2B · Hóa đơn ND123
                </p>
              </div>

              {/* Bento 3: Internal Operations / SME Multi-Department */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAFBFC] dark:bg-slate-900/60 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                    Vận hành Nội bộ · Doanh nghiệp SME 20–200 nhân sự
                  </p>
                  <h3 className="mt-2.5 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    Doanh nghiệp Cần chuẩn hóa OKR, Dự án & Phê duyệt (chuẩn Base)
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Xây dựng kỷ luật vận hành giữa các phòng ban: triển khai cây mục tiêu OKR, quản lý dự án Wework, quy trình trình ký đề xuất Request đa cấp, bộ SOP chuẩn hóa, quản lý tài sản và tự động tổng hợp bảng lương từ mã chấm công QR động.
                  </p>
                </div>
                <p className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
                  OKR Goal · Dự án Wework · Phê duyệt Request · SOP & Bảng lương HRM
                </p>
              </div>

              {/* Bento 4: Omnichannel CRM & Services */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAFBFC] dark:bg-slate-900/60 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                    CRM Đa kênh · Spa · Dịch vụ & Kỹ thuật Bảo hành
                  </p>
                  <h3 className="mt-2.5 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    Đội Kinh doanh Online, Livestream & Chuỗi Dịch vụ — Bảo dưỡng
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Hợp nhất hộp thư Zalo/Facebook, tổng đài VoIP và chia số tự động chuẩn Getfly; đồng thời tích hợp thẻ gói liệu trình khấu trừ buổi, điều phối phòng máy — kỹ thuật viên theo khung giờ và chu kỳ nhắc bảo dưỡng định kỳ giúp duy trì nguồn doanh thu lặp lại ổn định.
                  </p>
                </div>
                <p className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Chia số CRM & VoIP · Thẻ gói liệu trình · Điều phối KTV · Hoa hồng CTV
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 6: BẢNG GIÁ MINH BẠCH & MÁY TÍNH CHI PHÍ */}
        <section
          id="bang-gia"
          className="py-16 sm:py-24 border-b border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                  Bảng giá minh bạch
                </p>
                <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                  Một mức giá trọn gói cho cả CRM, DMS, Vận hành nội bộ và POS.
                </h2>
                <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
                  Bao gồm lưu trữ đám mây, sao lưu tự động, ứng dụng di động PWA và đào tạo triển khai.
                </p>
              </div>

              {/* Billing Cycle Toggle */}
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                    billingCycle === 'monthly'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Thanh toán tháng
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                    billingCycle === 'annual'
                      ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Thanh toán năm · Tiết kiệm 20%
                </button>
              </div>
            </div>

            {/* Interactive Team-Size Cost Calculator */}
            <div className="mt-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-6 sm:p-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="kova-team-size"
                      className="text-sm font-semibold text-slate-900 dark:text-white"
                    >
                      Ước tính chi phí theo quy mô nhân sự
                    </label>
                    <span className="font-display font-mono-num tabular-nums text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                      {teamSize} nhân sự
                    </span>
                  </div>
                  <input
                    id="kova-team-size"
                    type="range"
                    min={5}
                    max={100}
                    step={1}
                    value={teamSize}
                    onChange={(e) => setTeamSize(Number(e.target.value))}
                    className="mt-4 w-full accent-indigo-600 cursor-pointer"
                  />
                  <div className="mt-1.5 flex justify-between text-xs font-mono-num tabular-nums text-slate-500 dark:text-slate-400">
                    <span>5 người</span>
                    <span>25 người</span>
                    <span>50 người</span>
                    <span>100+ người</span>
                  </div>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-6 lg:border-l lg:border-slate-200 dark:lg:border-slate-800 lg:pl-8">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Gói phù hợp nhất</div>
                    <div className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
                      {estimator.tierName}
                    </div>
                    <div className="mt-0.5 font-mono-num tabular-nums text-xs text-slate-600 dark:text-slate-400">
                      {formatVnd(estimator.monthlyTotal)} / tháng
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Bình quân mỗi nhân sự</div>
                    <div className="mt-1 font-display font-mono-num tabular-nums text-lg font-bold text-slate-900 dark:text-white">
                      {formatVnd(estimator.perUserPerMonth)}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                      Mỗi tài khoản / tháng
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Ước tính tiết kiệm</div>
                    <div className="mt-1 font-display font-mono-num tabular-nums text-lg font-bold text-emerald-600 dark:text-emerald-400">
                      {formatVnd(estimator.monthlySavings)}/tháng
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                      So với thuê riêng CRM + DMS + Nội bộ
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 3 Pricing Tiers */}
            <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              {PRICING_TIERS.map((tier) => {
                const displayPrice =
                  billingCycle === 'annual' ? tier.annualMonthlyPriceVnd : tier.monthlyPriceVnd;
                const isRecommended = tier.id === estimator.recommendedPlan;
                return (
                  <div
                    key={tier.id}
                    className={`rounded-2xl p-6 sm:p-8 flex flex-col justify-between bg-white dark:bg-slate-900/80 border transition-colors ${
                      tier.highlighted
                        ? 'border-indigo-600 dark:border-indigo-500 ring-1 ring-indigo-600/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                          {tier.name}
                        </h3>
                        {(tier.highlighted || isRecommended) && (
                          <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                            {isRecommended ? 'Khớp quy mô bạn chọn' : 'Phổ biến nhất'}
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 min-h-[42px]">
                        {tier.tagline}
                      </p>

                      <div className="mt-6 pb-6 border-b border-slate-200 dark:border-slate-800">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-display font-mono-num tabular-nums text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
                            {formatVnd(displayPrice)}
                          </span>
                          <span className="text-sm text-slate-500 dark:text-slate-400">/ tháng</span>
                        </div>
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                          {tier.userLimit} · {tier.branchLimit}
                        </p>
                      </div>

                      <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-200">
                        {tier.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                            <span className="leading-relaxed">{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectPlan(tier.id)}
                      className={`mt-8 w-full h-11 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                        tier.highlighted
                          ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                          : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white'
                      }`}
                    >
                      {tier.ctaLabel}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Compact Feature Comparison Table */}
            <div className="mt-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                      <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                        So sánh chi tiết theo gói
                      </th>
                      <th className="py-3.5 px-5 text-sm font-bold text-slate-900 dark:text-white">
                        Starter
                      </th>
                      <th className="py-3.5 px-5 text-sm font-bold text-indigo-600 dark:text-indigo-400">
                        Growth
                      </th>
                      <th className="py-3.5 px-5 text-sm font-bold text-slate-900 dark:text-white">
                        Enterprise
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.feature} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-3.5 px-5 font-medium text-slate-800 dark:text-slate-200">
                          {row.feature}
                        </td>
                        <td className="py-3.5 px-5 text-slate-600 dark:text-slate-400">
                          {row.starter}
                        </td>
                        <td className="py-3.5 px-5 font-medium text-slate-900 dark:text-white">
                          {row.growth}
                        </td>
                        <td className="py-3.5 px-5 text-slate-700 dark:text-slate-300">
                          {row.enterprise}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 7: HIỆU QUẢ TRIỂN KHAI THỰC TẾ */}
        <section
          id="khach-hang"
          className="py-16 sm:py-24 bg-white dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                Hiệu quả triển khai thực tế
              </p>
              <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                Kết quả đo lường được từ các doanh nghiệp đã chuyển từ phần mềm rời sang KOVA.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {CASE_STUDIES.map((cs) => (
                <article
                  key={cs.person}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAFBFC] dark:bg-slate-900/60 p-6 sm:p-8 flex flex-col justify-between"
                >
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      {cs.segment}
                    </p>
                    <div className="mt-4 font-display font-mono-num tabular-nums text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">
                      {cs.metric}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {cs.metricNote}
                    </p>
                    <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {cs.summary}
                    </p>
                  </div>

                  <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {cs.person}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {cs.role}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 8: CÂU HỎI THƯỜNG GẶP */}
        <section
          id="hoi-dap"
          className="py-16 sm:py-24 border-b border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-left sm:text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                Câu hỏi thường gặp
              </p>
              <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Những điều chủ doanh nghiệp thường hỏi trước khi triển khai.
              </h2>
            </div>

            <div className="mt-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <span className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-indigo-600' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 9: ĐĂNG KÝ DÙNG THỬ & TƯ VẤN TRIỂN KHAI */}
        <section id="dang-ky" className="py-16 sm:py-24 bg-white dark:bg-slate-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              {/* Left onboarding commitment */}
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                  Bắt đầu dùng thử miễn phí
                </p>
                <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                  Nhận tài khoản dùng thử 14 ngày và lịch demo 1:1 theo đúng mô hình của bạn.
                </h2>
                <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  Chuyên viên giải pháp KOVA sẽ liên hệ trong vòng 30 phút làm việc để cấu hình sẵn phân hệ CRM, DMS, Vận hành nội bộ hoặc POS phù hợp nhất.
                </p>

                <ol className="mt-8 space-y-5 border-t border-slate-200 dark:border-slate-800 pt-8">
                  {[
                    [
                      '01',
                      'Khảo sát quy trình 30 phút',
                      'Rà soát quy trình bán hàng, tuyến DMS thị trường, phê duyệt nội bộ và tồn kho hiện tại.',
                    ],
                    [
                      '02',
                      'Khởi tạo hệ thống & nhập dữ liệu mẫu',
                      'Hỗ trợ nạp danh sách khách hàng, đại lý, sản phẩm, cơ cấu phòng ban & phân quyền miễn phí.',
                    ],
                    [
                      '03',
                      'Đào tạo đội ngũ & vận hành thực tế',
                      'Đồng hành cùng bộ phận Sales, đi tuyến DMS, văn phòng và kế toán tới khi chạy ổn định.',
                    ],
                  ].map(([step, title, desc]) => (
                    <li key={step} className="flex items-start gap-4">
                      <span className="font-mono-num tabular-nums text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                        {step}
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                          {desc}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>

                <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2.5">
                    <PhoneCall className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>Tổng đài tư vấn giải pháp: 1900 6886 (08:00 — 21:00)</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <EyeOff className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>Bảo mật dữ liệu doanh nghiệp, phân quyền chặt chẽ từng chi nhánh & tuyến</span>
                  </div>
                </div>
              </div>

              {/* Right real consultation & trial form */}
              <div className="lg:col-span-7">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAFBFC] dark:bg-slate-900/70 p-6 sm:p-8">
                  {submittedReceipt ? (
                    <div className="py-6 space-y-6">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-400">
                          Đăng ký thành công
                        </p>
                        <h3 className="mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                          Cảm ơn {submittedReceipt.fullName}, yêu cầu dùng thử KOVA đã được ghi nhận.
                        </h3>
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          Chuyên viên tư vấn sẽ liên hệ theo số điện thoại bạn cung cấp trong giờ làm việc để kích hoạt không gian dùng thử 14 ngày và hướng dẫn thiết lập ban đầu.
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Mã hồ sơ</div>
                          <div className="mt-1 font-mono-num tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                            {submittedReceipt.code}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Gói quan tâm</div>
                          <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                            {planNameLabel(submittedReceipt.planId)}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">Chu kỳ</div>
                          <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                            {submittedReceipt.billingCycle === 'annual'
                              ? 'Thanh toán năm (-20%)'
                              : 'Thanh toán tháng'}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={isAuthenticated && onBackToApp ? onBackToApp : onOpenLogin}
                          className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
                        >
                          {isAuthenticated ? 'Quay lại Hệ thống KOVA' : 'Đăng nhập tài khoản KOVA'}
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSubmittedReceipt(null);
                            setNeeds('');
                          }}
                          className="h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Gửi thêm yêu cầu khác
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitTrial} className="space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                        <div>
                          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                            Thông tin đăng ký dùng thử & tư vấn
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Dữ liệu đăng ký được chuyển trực tiếp tới bộ phận triển khai KOVA
                          </p>
                        </div>
                        <Building2 className="w-5 h-5 text-slate-400 shrink-0" />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Họ và tên *
                          </label>
                          <input
                            type="text"
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Nguyễn Văn Minh"
                            className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Số điện thoại (Zalo) *
                          </label>
                          <input
                            type="tel"
                            required
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="0912 345 678"
                            className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Tên doanh nghiệp / Cửa hàng
                          </label>
                          <input
                            type="text"
                            value={companyName}
                            onChange={(e) => setCompanyName(e.target.value)}
                            placeholder="Công ty TNHH Thương mại..."
                            className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Email công việc
                          </label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="banhang@doanhnghiep.vn"
                            className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Mô hình ưu tiên
                          </label>
                          <select
                            value={industry}
                            onChange={(e) => setIndustry(e.target.value)}
                            className="w-full h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="Phân phối Sỉ, Đại lý & DMS Thị trường">
                              Phân phối & DMS Thị trường
                            </option>
                            <option value="Chuỗi bán lẻ & Showroom">Chuỗi bán lẻ & Showroom</option>
                            <option value="Doanh nghiệp SME (CRM + Vận hành nội bộ)">
                              CRM + Vận hành nội bộ SME
                            </option>
                            <option value="Dịch vụ, Spa & Bảo hành">Dịch vụ, Spa & Bảo hành</option>
                            <option value="Bán hàng Đa kênh & Livestream">
                              Bán hàng Đa kênh & Livestream
                            </option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Gói giải pháp
                          </label>
                          <select
                            value={selectedPlan}
                            onChange={(e) => setSelectedPlan(e.target.value as PlanId)}
                            className="w-full h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="starter">KOVA Starter</option>
                            <option value="growth">KOVA Growth</option>
                            <option value="enterprise">KOVA Enterprise</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Quy mô nhân sự
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={5000}
                            value={teamSize}
                            onChange={(e) =>
                              setTeamSize(Math.max(1, Math.min(5000, Number(e.target.value) || 1)))
                            }
                            className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-num tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Nhu cầu ưu tiên cần tư vấn (tùy chọn)
                        </label>
                        <textarea
                          rows={3}
                          value={needs}
                          onChange={(e) => setNeeds(e.target.value)}
                          placeholder="Ví dụ: Cần triển khai DMS GPS cho 15 sales thị trường, CRM chia số Zalo/FB, phê duyệt Request nội bộ và xuất hóa đơn ND123..."
                          className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                        />
                      </div>

                      {submitError && (
                        <p className="text-sm font-medium text-rose-600 dark:text-rose-400">
                          {submitError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm sm:text-base font-semibold transition-colors cursor-pointer"
                      >
                        {submitting
                          ? 'Đang gửi thông tin đăng ký...'
                          : 'Nhận tài khoản dùng thử 14 ngày miễn phí'}
                      </button>

                      <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                        Bằng việc đăng ký, bạn đồng ý để KOVA liên hệ tư vấn triển khai. Không gửi thư rác.
                      </p>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* QUIET EDITORIAL FOOTER */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-[#FAFBFC] dark:bg-slate-950 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src="/kova-logo.png"
              alt="Logo KOVA"
              className="w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <div>
              <div className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                KOVA
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nền tảng hợp nhất CRM · DMS Thị trường · Vận hành Nội bộ · POS & Tài chính ND123.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => scrollToSection('he-sinh-thai')}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              CRM · DMS · Nội bộ
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('tien-ich')}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              Tiện ích thực chiến
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('bang-gia')}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              Bảng giá
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('hoi-dap')}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              Hỏi đáp
            </button>
            <button
              type="button"
              onClick={isAuthenticated && onBackToApp ? onBackToApp : onOpenLogin}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              {isAuthenticated ? 'Vào hệ thống' : 'Đăng nhập'}
            </button>
            <span className="text-slate-400 dark:text-slate-500">© 2026 KOVA</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default KovaProductLandingPage;
