import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  Calculator,
  CalendarClock,
  Camera,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  CreditCard,
  EyeOff,
  FileSignature,
  FileText,
  Gamepad2,
  GitBranch,
  Globe,
  Layers,
  MapPin,
  Menu,
  Mic,
  MonitorPlay,
  PackageCheck,
  PhoneCall,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  Smartphone,
  Sparkles,
  Store,
  Target,
  Tv,
  Users,
  Video,
  Volume2,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import heroWorkspaceImg from '../assets/images/kova_saas_hero_workspace_1796614117800.jpg';
import omnichannelOpsImg from '../assets/images/kova_omnichannel_operations_1796614118011.jpg';
import mobileUtilitiesImg from '../assets/images/kova_mobile_smart_utilities_1796615248467.jpg';
import { KovaSuiteLivePreview } from './KovaSuiteLivePreview';

export interface KovaProductLandingPageProps {
  isAuthenticated: boolean;
  onOpenLogin: () => void;
  onOpenWiki?: () => void;
  onOpenLegal?: (tab: 'terms' | 'privacy' | 'sla') => void;
  onBackToApp?: () => void;
}

type SuiteKey =
  | 'crm'
  | 'dms'
  | 'workspace'
  | 'posSupply'
  | 'financeTax'
  | 'servicePortals'
  | 'erpEnterprise';
type UtilityCategory = 'all' | 'erpBi' | 'smart' | 'crmDms' | 'internal' | 'mobile';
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

interface PublicPortalItem {
  code: string;
  icon: React.FC<{ className?: string }>;
  name: string;
  audience: string;
  description: string;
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
    shortTag: 'CRM & Bán hàng',
    label: 'CRM & Tự động hóa Đa kênh',
    benchmark: 'Quản trị khách hàng 360°, nuôi dưỡng tự động & tăng trưởng doanh số',
    headline:
      'Tập trung toàn bộ khách tiềm năng, hội thoại đa kênh, tổng đài VoIP và kịch bản chăm sóc về một phễu thống nhất.',
    summary:
      'Chấm dứt thất thoát dữ liệu khách hàng, trùng số điện thoại và bỏ quên lịch chăm sóc. KOVA kết nối chặt chẽ từ khâu đo hiệu quả quảng cáo, chia số tự động, luyện kịch bản bán hàng đến báo giá ký số và giữ chân khách hàng trung thành.',
    metricValue: '+38%',
    metricLabel: 'Tỷ lệ chuyển đổi khách tiềm năng & tái mua sau 60 ngày',
    highlights: [
      'Chấm điểm tiềm năng (Lead Scoring), gộp trùng số điện thoại tự động và chia khách công bằng theo từng đội kinh doanh.',
      'Hộp thư hợp nhất Facebook/Zalo OA, tổng đài VoIP kiểm soát chất lượng cuộc gọi, chốt đơn Livestream và đấu trường nhập vai luyện kỹ năng tư vấn.',
      'Kịch bản nuôi dưỡng nhỏ giọt (Drip), radar sinh nhật, phân tích RFM giữ chân khách sắp rời bỏ, bán chéo theo tệp, thẻ tích điểm, ví voucher, hoa hồng CTV và đo ROAS quảng cáo.',
    ],
    modules: [
      {
        name: 'Hồ sơ 360°, Chia số & Chống trùng',
        scope: 'Lead Scoring, phân tuyến theo đội Sales, lọc trùng số & nhật ký tương tác',
        outcome: 'Không thất thoát khách, không chồng chéo giữa nhân viên',
      },
      {
        name: 'Hộp thư Đa kênh, VoIP QA & Livestream',
        scope: 'Zalo OA, Facebook Inbox, ghi âm cuộc gọi, chốt đơn phiên phát trực tiếp',
        outcome: 'Phản hồi khách dưới 2 phút, chuẩn hóa chất lượng tư vấn',
      },
      {
        name: 'Automation RFM, Voucher & Tích điểm',
        scope: 'Nuôi dưỡng nhỏ giọt, radar khách sắp rời bỏ, sinh nhật & bán chéo tệp',
        outcome: 'Khai thác đều đặn nguồn doanh thu tái mua từ khách cũ',
      },
      {
        name: 'Luyện Sales, Hoa hồng CTV & Đo ROAS',
        scope: 'Kịch bản xử lý từ chối, dự báo doanh số, hoa hồng giới thiệu & ROI quảng cáo',
        outcome: 'Biết chính xác kênh nào ra đơn lãi cao để tập trung ngân sách',
      },
    ],
  },
  {
    id: 'dms',
    index: '02',
    shortTag: 'DMS Thị trường',
    label: 'DMS & Phân phối Đại lý B2B',
    benchmark: 'Quản trị đội ngũ kinh doanh thị trường, tuyến bán hàng & nhà phân phối',
    headline:
      'Giám sát tuyến viếng thăm GPS, chụp ảnh trưng bày kệ hàng và đặt đơn sỉ ngay tại điểm bán theo thời gian thực.',
    summary:
      'Thiết kế chuyên sâu cho doanh nghiệp phân phối hàng tiêu dùng, vật tư, mỹ phẩm và hệ thống đại lý nhiều cấp. Theo dõi chặt hành trình ngoài tuyến của nhân viên thị trường, tồn kho điểm bán, hàng ký gửi và công nợ đại lý.',
    metricValue: '94%+',
    metricLabel: 'Độ phủ tuyến viếng thăm điểm bán đúng kế hoạch hằng tuần',
    highlights: [
      'Nhân viên thị trường check-in GPS chống gian lận tọa độ, chụp ảnh trưng bày đóng dấu thời gian và quét kiểm kê kệ hàng bằng camera.',
      'Hoạch định lộ trình tuyến bán hàng và tuyến giao nhận theo khu vực, theo dõi tiến độ giao hàng và thu hộ COD từng điểm bán.',
      'Bảng giá chiết khấu đa cấp đại lý, công cụ mô phỏng biên lợi nhuận phân phối, quản lý hàng ký gửi và cổng tự đặt sỉ B2B hoạt động 24/7.',
    ],
    modules: [
      {
        name: 'Check-in GPS & Viếng thăm điểm bán',
        scope: 'Điểm danh đúng tọa độ đại lý, nhật ký hành trình & độ phủ tuyến',
        outcome: 'Nắm chính xác năng suất thực tế từng nhân sự ngoài tuyến',
      },
      {
        name: 'Chụp trưng bày & Camera Quét kệ hàng',
        scope: 'Ảnh chụp trưng bày POSM có giờ chụp, kiểm tồn nhanh tại điểm bán',
        outcome: 'Kiểm soát trưng bày chuẩn và phát hiện sớm điểm sắp đứt hàng',
      },
      {
        name: 'Tuyến Giao hàng & Quản lý Hàng Ký gửi',
        scope: 'Lộ trình giao vận theo khu vực, đối soát hàng ký gửi & thu hồi công nợ',
        outcome: 'Tối ưu quãng đường vận chuyển và minh bạch tồn ký gửi',
      },
      {
        name: 'Đại lý NPP, Mô phỏng Lãi Sỉ & Cổng B2B',
        scope: 'Chiết khấu theo hạng đại lý, hạn mức công nợ & cổng đại lý tự đặt hàng',
        outcome: 'Đại lý chủ động lên đơn bất cứ lúc nào, không chờ nhập tay',
      },
    ],
  },
  {
    id: 'workspace',
    index: '03',
    shortTag: 'Nội bộ & HRM',
    label: 'Vận hành Nội bộ, OKR & Nhân sự',
    benchmark: 'Quản trị mục tiêu, dự án, phê duyệt đa cấp, SOP & bảng lương tự động',
    headline:
      'Hợp nhất cây mục tiêu OKR, quản lý dự án, luồng phê duyệt đề xuất nội bộ, quy trình SOP và bảng lương HRM.',
    summary:
      'Xây dựng kỷ luật thực thi rõ ràng giữa các phòng ban thay cho việc giao việc trôi tin nhắn và trình ký giấy tờ chậm trễ. Mọi mục tiêu, dự án, tài sản cấp phát, ca làm việc và nhật ký kiểm toán bảo mật đều vận hành trên một trục thống nhất.',
    metricValue: '-65%',
    metricLabel: 'Thời gian chờ ký duyệt nội bộ, tổng hợp báo cáo & chốt bảng lương',
    highlights: [
      'Cây mục tiêu OKR / KPI gắn trực tiếp với số liệu kinh doanh thực tế, kết hợp bảng chạy nước rút doanh số hằng ngày (Daily Sprint).',
      'Quản lý dự án và đầu việc liên phòng ban, tự tách việc từ biên bản họp giao ban và ban hành quy trình vận hành chuẩn SOP cho từng vị trí.',
      'Hệ thống đề xuất và phê duyệt đa cấp (chi phí, tạm ứng, nghỉ phép, mua sắm), bản tin truyền thông nội bộ, quản lý tài sản cố định, chấm công QR động, bảng lương tự động, nhật ký kiểm toán & sao lưu dữ liệu.',
    ],
    modules: [
      {
        name: 'Cây Mục tiêu OKR, KPI & Daily Sprint',
        scope: 'Phân bổ mục tiêu công ty → phòng ban → cá nhân, đo lường theo dữ liệu thật',
        outcome: 'Toàn công ty nhìn chung một hướng, minh bạch hiệu suất',
      },
      {
        name: 'Dự án, Tách việc Biên bản họp & SOP',
        scope: 'Tiến độ dự án, tự rút trích đầu việc từ ghi chú họp & thư viện SOP chuẩn',
        outcome: 'Rõ người chịu trách nhiệm, nhân sự mới bắt nhịp ngay',
      },
      {
        name: 'Đề xuất & Phê duyệt Đa cấp Nội bộ',
        scope: 'Trình ký tạm ứng, chi phí, mua sắm, nghỉ phép 1 chạm trên di động',
        outcome: 'Loại bỏ giấy tờ chờ ký, lưu vết đầy đủ lịch sử phê duyệt',
      },
      {
        name: 'Truyền thông, Tài sản, Chấm công QR & Lương',
        scope: 'Cấp phát tài sản, phân ca, chấm công QR đổi mã, tính lương & kiểm toán',
        outcome: 'Chốt lương chính xác trong vài phút, kiểm soát an toàn dữ liệu',
      },
    ],
  },
  {
    id: 'posSupply',
    index: '04',
    shortTag: 'POS & Chuỗi Kho',
    label: 'POS Bán lẻ & Chuỗi Cung ứng',
    benchmark: 'Quầy thu ngân tốc độ cao, quản lý đa chi nhánh, đóng gói & dự báo tồn kho',
    headline:
      'Tính tiền tại quầy trong 15 giây, điều phối đa kho chi nhánh, quản lý lô hạn — seri và tối ưu vòng quay tồn kho.',
    summary:
      'Nối liền quầy thu ngân với kho tổng, bộ phận đóng gói vận đơn và nhà cung cấp. Kiểm soát chặt từ tem mã vạch, đổi trả, đặt cọc, combo sản phẩm đến dự báo hết hàng và kế hoạch xả hàng tồn chậm giải phóng vốn.',
    metricValue: '15 giây',
    metricLabel: 'Hoàn tất một đơn tại quầy kèm trừ kho, in bill & hiển thị VietQR',
    highlights: [
      'POS quét mã vạch bằng camera, đổi trả hàng tại quầy, thu cọc, kết ca minh bạch, in tem mã vạch — vận đơn và màn hình phụ hiển thị VietQR cho khách.',
      'Quản lý đa chi nhánh & đa kho, lập phiếu luân chuyển hàng liên kho hai đầu, kiểm kê theo đợt, quản lý combo sản phẩm, lô hạn sử dụng và số seri/IMEI.',
      'Phiên đóng gói kiểm đếm kèm biên bản bàn giao đơn vị vận chuyển, đồng bộ vận chuyển sàn TMĐT, quản lý nhà cung cấp/đơn mua PO, dự báo hết hàng và kế hoạch xả tồn chậm.',
    ],
    modules: [
      {
        name: 'Quầy POS Camera, Đổi trả & Màn hình phụ',
        scope: 'Quét mã vạch, đặt cọc, đổi hàng, kết ca & hiển thị VietQR quay ra khách',
        outcome: 'Giảm 70% sai sót thu ngân, thanh toán nhanh không chờ đợi',
      },
      {
        name: 'Đa chi nhánh, Đa kho & Luân chuyển Kho',
        scope: 'So sánh doanh thu từng cơ sở, điều chuyển hàng 2 đầu & kiểm kê theo đợt',
        outcome: 'Cân bằng hàng bán chạy toàn chuỗi, không đọng hàng cục bộ',
      },
      {
        name: 'Lô hạn, Số Seri, Combo & Xả tồn chậm',
        scope: 'Cảnh báo cận hạn, truy vết seri, tạo gói combo & giải phóng vốn tồn lâu',
        outcome: 'Giảm hao hụt hết hạn và tăng tốc độ xoay vòng vốn lưu động',
      },
      {
        name: 'Đóng gói, Bàn giao Vận đơn & Nhà cung cấp',
        scope: 'Kiểm đếm đóng hàng, biên bản giao bưu tá, vận đơn sàn TMĐT & đơn mua PO',
        outcome: 'Không nhầm đơn giao, chủ động đặt hàng trước khi đứt kho',
      },
    ],
  },
  {
    id: 'financeTax',
    index: '05',
    shortTag: 'Tài chính & Thuế',
    label: 'Tài chính Quản trị & Pháp lý ND123',
    benchmark: 'Báo cáo lãi lỗ P&L thực, đối soát ngân hàng, công nợ 2 chiều & hóa đơn điện tử',
    headline:
      'Nhìn rõ dòng tiền thực, biên lợi nhuận ròng theo ngày và phát hành hóa đơn điện tử Nghị định 123 đồng bộ.',
    summary:
      'Chấm dứt cảnh bán chạy nhưng cuối tháng không rõ lãi thật bao nhiêu. KOVA tự động ghép doanh thu, giá vốn, chi phí quảng cáo, duyệt chi tiền mặt, công nợ hai chiều và hóa đơn VAT thành bức tranh tài chính minh bạch theo từng giờ.',
    metricValue: '100%',
    metricLabel: 'Khớp số liệu giữa sổ quỹ, sao kê ngân hàng, công nợ & hóa đơn thuế',
    highlights: [
      'Báo cáo Lãi/Lỗ (P&L) & Dòng tiền thu chi tự động theo từng ngày, từng kênh bán hàng và từng chi nhánh.',
      'Phát hành hóa đơn điện tử chuẩn Nghị định 123/2020/NĐ-CP và quản trị tuân thủ thuế trực tiếp từ đơn bán lẻ lẫn đơn sỉ.',
      'Quét hóa đơn giấy & phiếu chuyển khoản bằng camera tự hạch toán, duyệt chi quỹ tiền mặt kèm ảnh chứng từ, theo dõi tạm ứng nhân viên, đối soát ngân hàng — VAT, tuổi nợ 2 chiều & hợp đồng tái gia hạn định kỳ.',
    ],
    modules: [
      {
        name: 'Báo cáo Lãi/Lỗ P&L & Dòng tiền Thực',
        scope: 'Tổng hợp doanh thu, giá vốn, chi phí vận hành & chi phí quảng cáo theo ngày',
        outcome: 'Lãnh đạo nắm lợi nhuận thực tức thì, không phải đợi cuối tháng',
      },
      {
        name: 'Hóa đơn Điện tử ND123 & Tuân thủ Thuế',
        scope: 'Lập hóa đơn VAT 8%/10% từ đơn hàng, quản lý mã số thuế & tờ khai',
        outcome: 'Giảm sai sót kế toán và tuân thủ trọn vẹn quy định pháp luật',
      },
      {
        name: 'Camera Quét chứng từ & Duyệt chi Tiền mặt',
        scope: 'Chụp ảnh hóa đơn giấy/ủy nhiệm chi, đề nghị chi quỹ & quản lý tạm ứng',
        outcome: 'Kiểm soát minh bạch từng khoản chi nhỏ tại mọi chi nhánh',
      },
      {
        name: 'Tuổi nợ 2 chiều, Đối soát VAT & Hợp đồng Định kỳ',
        scope: 'Sao kê công nợ khách, công nợ nhà cung cấp, đối soát ngân hàng & gia hạn',
        outcome: 'Thu hồi công nợ đúng hạn, không bỏ quên kỳ thu phí định kỳ',
      },
    ],
  },
  {
    id: 'servicePortals',
    index: '06',
    shortTag: 'Dịch vụ & 10 Cổng',
    label: 'Dịch vụ Hậu mãi & Cổng Trực tuyến',
    benchmark: 'Vận hành spa/kỹ thuật bảo hành & hệ sinh thái 10 cổng tự phục vụ cho khách',
    headline:
      'Quản trị trọn vòng đời dịch vụ sau bán và trao cho khách hàng, đại lý 10 cổng thao tác trực tuyến không cần cài app.',
    summary:
      'Mảnh ghép tạo nên sự khác biệt dài hạn cho doanh nghiệp dịch vụ, kỹ thuật và bán lẻ hiện đại: vừa vận hành mượt thẻ liệu trình, điều phối kỹ thuật viên, bảo hành — vừa để khách tự đặt lịch, ký báo giá, tra cứu đơn và đánh giá chất lượng 24/7.',
    metricValue: '10 cổng',
    metricLabel: 'Cổng giao dịch trực tuyến sẵn dùng cho khách lẻ, đại lý & kỹ thuật viên',
    highlights: [
      'Thẻ gói dịch vụ/liệu trình tự động khấu trừ buổi, lịch điều phối kỹ thuật viên và phòng máy theo khung giờ tránh trùng lịch.',
      'Phiếu tiếp nhận sửa chữa — bảo hành theo số Seri, chu kỳ nhắc bảo dưỡng định kỳ (30–90–180 ngày), quản lý phiếu hỗ trợ (Tickets) và khảo sát hài lòng sau bán (CSAT).',
      'Bộ 10 cổng công khai gửi link qua Zalo/QR: đặt hàng nhanh, tra cứu đơn & điểm thưởng, ký báo giá/hợp đồng, đặt lịch hẹn, tra cứu tiến độ sửa chữa, đặt sỉ B2B, phòng giao dịch, tài liệu theo dõi lượt xem & danh thiếp số.',
    ],
    modules: [
      {
        name: 'Thẻ Gói Liệu trình & Điều phối KTV',
        scope: 'Khấu trừ buổi tự động, phân bổ kỹ thuật viên & phòng dịch vụ theo giờ',
        outcome: 'Tối ưu công suất phục vụ và giữ chân khách hàng dịch vụ',
      },
      {
        name: 'Bảo hành Seri, Sửa chữa & Bảo dưỡng Định kỳ',
        scope: 'Phiếu nhận máy sửa, lịch nhắc bảo trì định kỳ & mã tra cứu tiến độ online',
        outcome: 'Tạo nguồn doanh thu hậu mãi ổn định, tăng uy tín thương hiệu',
      },
      {
        name: 'Tiếp nhận Hỗ trợ (Tickets) & Khảo sát CSAT',
        scope: 'Quản lý khiếu nại theo cam kết thời gian, tự gửi link chấm điểm sau mua',
        outcome: 'Phát hiện sớm điểm chưa hài lòng để giữ chân khách hàng',
      },
      {
        name: 'Hệ sinh thái 10 Cổng Trực tuyến Công khai',
        scope: 'Đặt lịch, tự đặt đơn, ký số, cổng khách VIP, cổng sỉ B2B & Deal Room',
        outcome: 'Giảm 50% thao tác thủ công cho đội ngũ bán hàng & CSKH',
      },
    ],
  },
  {
    id: 'erpEnterprise',
    index: '07',
    shortTag: 'ERP & Kiểm soát',
    label: 'ERP Doanh nghiệp, Kiểm soát 360° & Lưu đồ',
    benchmark: 'Quản trị điều hành cấp cao: Kiểm soát chéo 360°, Dự báo What-If, Phê duyệt tùy biến & MRP/TT200',
    headline:
      'Kiểm soát chéo toàn doanh nghiệp 360°, mô phỏng dự báo 90 ngày, 4 lưu đồ sống và quy trình phê duyệt 1–3 cấp có điều chỉnh tại chỗ.',
    summary:
      'Nâng tầm KOVA thành hệ thống ERP doanh nghiệp thực thụ: tự động đối chiếu chéo doanh thu — giá vốn — kho FEFO — sổ quỹ — công nợ AR/AP, xây dựng luồng duyệt linh hoạt theo hạn mức kèm vòng lặp điều chỉnh không cần hủy phiếu, cùng bộ phân hệ sản xuất MRP/BOM, QC, Landed Cost, khóa sổ kỳ TT200 và chặn rủi ro tự động.',
    metricValue: '360°',
    metricLabel: 'Kiểm soát chéo 8 đầu mối · 4 Lưu đồ sống · Dự báo dòng tiền 90 ngày',
    highlights: [
      'Trung tâm Kiểm soát 360° & Biểu đồ BI đa chiều: ma trận đối chiếu chéo 8 chỉ tiêu quan trọng (xuất báo cáo Excel 1 chạm), mô phỏng kịch bản What-If tăng trưởng — chi phí — biên lãi 90 ngày, tuổi nợ AR/AP và vòng đời tồn lô FEFO.',
      '4 Lưu đồ Quy trình Tương tác (O2C Bán hàng — Thu tiền, P2P Mua hàng — Thanh toán, Luồng Phê duyệt Đa cấp, Khóa sổ Kế toán): bấm trực tiếp từng bước để soi chứng từ tồn đọng và điểm nghẽn theo phòng ban.',
      'Trình dựng Quy trình Phê duyệt 1–3 cấp tùy biến kèm Vòng lặp Điều chỉnh tại chỗ, sản xuất MRP/BOM, kiểm định QC, phân bổ chi phí nhập hàng (Landed Cost), chiết khấu doanh số Rebate, khóa sổ kế toán TT200 và chốt chặn rủi ro Guardrails.',
    ],
    modules: [
      {
        name: 'Kiểm soát 360°, Biểu đồ BI & Dự báo What-If',
        scope: 'Đối chiếu chéo 8 đầu mối, mô phỏng 90 ngày, AR/AP Aging, FEFO & xuất Excel',
        outcome: 'Phát hiện lệch số tức thì và chủ động kịch bản dòng tiền quý tới',
      },
      {
        name: '4 Lưu đồ Quy trình Liên thông Tương tác',
        scope: 'Lưu đồ O2C, P2P, Phê duyệt & Khóa sổ gắn số liệu thực tế từng công đoạn',
        outcome: 'Nhìn rõ điểm tắc nghẽn toàn doanh nghiệp chỉ trong 10 giây',
      },
      {
        name: 'Phê duyệt Đa cấp 1–3 cấp & Vòng lặp Điều chỉnh',
        scope: 'Tự cấu hình bậc duyệt theo hạn mức tiền, yêu cầu sửa ngay không hủy phiếu',
        outcome: 'Kiểm soát chi chặt chẽ mà vẫn linh hoạt xử lý ngoại lệ thực tế',
      },
      {
        name: 'MRP/BOM, QC, Landed Cost, TT200 & Guardrails',
        scope: 'Định mức nguyên vật liệu, kiểm chất lượng, khóa sổ kỳ & chặn xuất âm/vượt nợ',
        outcome: 'Vận hành chuẩn mực doanh nghiệp lớn, giảm thiểu sai sót và rủi ro',
      },
    ],
  },
];

const PUBLIC_PORTALS_SHOWCASE: PublicPortalItem[] = [
  {
    code: '01',
    icon: ShoppingBag,
    name: 'Trang Đặt hàng Nhanh & VietQR',
    audience: 'Khách mua lẻ',
    description: 'Gửi link sản phẩm qua Zalo/Facebook để khách tự chọn số lượng, lên đơn và quét mã chuyển khoản chuẩn số tiền.',
  },
  {
    code: '02',
    icon: Users,
    name: 'Cổng Khách hàng Tự phục vụ',
    audience: 'Khách thành viên',
    description: 'Tra cứu toàn bộ lịch sử mua, điểm thưởng, hạn mức ưu đãi, số buổi thẻ liệu trình còn lại và công nợ cá nhân.',
  },
  {
    code: '03',
    icon: FileSignature,
    name: 'Trang Ký Báo giá & Hợp đồng Điện tử',
    audience: 'Khách B2B & Dự án',
    description: 'Khách xem chi tiết báo giá, ký tay xác nhận trực tuyến trên điện thoại và chuyển thẳng sang đơn hàng có hiệu lực.',
  },
  {
    code: '04',
    icon: CalendarClock,
    name: 'Trang Đặt lịch hẹn Trực tuyến',
    audience: 'Spa · Tư vấn · Showroom',
    description: 'Khách tự chọn khung giờ trống, dịch vụ và chi nhánh mong muốn — lịch tự đẩy vào bảng điều phối của cửa hàng.',
  },
  {
    code: '05',
    icon: Wrench,
    name: 'Cổng Tra cứu Tiến độ Sửa chữa & Bảo hành',
    audience: 'Khách bảo hành',
    description: 'Nhập mã phiếu hoặc quét QR để xem máy đang ở bước kiểm tra, chờ linh kiện hay đã sẵn sàng bàn giao.',
  },
  {
    code: '06',
    icon: Store,
    name: 'Cổng Đặt hàng Sỉ Đại lý B2B',
    audience: 'Đại lý & Nhà phân phối',
    description: 'Đại lý đăng nhập theo mã riêng, xem đúng bảng giá chiết khấu của mình và tự đặt đơn bổ sung 24/7.',
  },
  {
    code: '07',
    icon: FileText,
    name: 'Phòng Giao dịch (Deal Room) & Tài liệu Số',
    audience: 'Khách doanh nghiệp',
    description: 'Chia sẻ hồ sơ năng lực, bảng giá, tiến độ giao hàng và nhận thông báo tức thì khi khách mở xem tài liệu.',
  },
  {
    code: '08',
    icon: CreditCard,
    name: 'Danh thiếp Điện tử NFC/QR (Sales e-Card)',
    audience: 'Đội ngũ Kinh doanh',
    description: 'Thay danh thiếp giấy bằng trang hồ sơ số gắn sẵn danh mục sản phẩm, nút gọi nhanh và mã ghi nhận hoa hồng.',
  },
  {
    code: '09',
    icon: Globe,
    name: 'Biểu mẫu Thu thập Khách hàng (Opt-in Form)',
    audience: 'Website & Quảng cáo',
    description: 'Tạo form đăng ký tư vấn, nhận tài liệu hoặc ưu đãi — dữ liệu khách đổ thẳng vào phễu CRM và chia số tự động.',
  },
  {
    code: '10',
    icon: Sparkles,
    name: 'Trang Khảo sát Hài lòng Sau mua (CSAT)',
    audience: 'Chăm sóc hậu mãi',
    description: 'Tự động gửi liên kết đánh giá ngay khi hoàn tất đơn hàng hoặc buổi dịch vụ để đo lường chất lượng từng nhân viên.',
  },
];

const UNIFIED_COMPARISON = [
  {
    pillar: '01 · CRM & Tự động hóa',
    replaces: 'Phần mềm CRM & Chăm sóc khách rời',
    kovaDelivers:
      'Hồ sơ 360°, chia số, chống trùng, VoIP QA, hộp thư Zalo/FB, Automation RFM, luyện Sales, hoa hồng CTV & đo ROAS.',
    advantage: 'Dữ liệu khách liên thông thẳng sang đơn hàng, kho & kế toán.',
  },
  {
    pillar: '02 · DMS Thị trường',
    replaces: 'Phần mềm Quản lý tuyến thị trường rời',
    kovaDelivers:
      'Check-in GPS điểm bán, chụp trưng bày & quét kệ bằng camera, lộ trình giao hàng, hàng ký gửi & cổng đặt sỉ B2B.',
    advantage: 'Đơn nhân viên thị trường đặt xong trừ kho & xuất hóa đơn ngay.',
  },
  {
    pillar: '03 · Nội bộ & Nhân sự',
    replaces: 'Bộ công cụ OKR, Dự án, Duyệt đơn & Chấm công rời',
    kovaDelivers:
      'Cây mục tiêu OKR, dự án, tách việc biên bản họp, phê duyệt đa cấp, quy trình SOP, tài sản, chấm công QR & bảng lương.',
    advantage: 'OKR và hoa hồng tự động cập nhật từ kết quả bán hàng thực tế.',
  },
  {
    pillar: '04 · POS & Chuỗi Kho',
    replaces: 'Phần mềm POS bán lẻ & Quản lý kho rời',
    kovaDelivers:
      'POS Camera, màn hình phụ VietQR, đa chi nhánh, luân chuyển kho, lô hạn, số seri, đóng gói vận đơn & dự báo hết hàng.',
    advantage: 'Cân bằng tồn kho toàn chuỗi, không lo lệch số giữa quầy và kho.',
  },
  {
    pillar: '05 · Tài chính & ND123',
    replaces: 'Bảng tính thu chi & Công cụ hóa đơn rời',
    kovaDelivers:
      'Báo cáo P&L theo ngày, camera quét chứng từ, duyệt chi tiền mặt, đối soát ngân hàng VAT, tuổi nợ 2 chiều & HĐĐT ND123.',
    advantage: 'Chủ doanh nghiệp nhìn rõ lợi nhuận thực theo giờ không chờ cuối tháng.',
  },
  {
    pillar: '06 · Dịch vụ & 10 Cổng',
    replaces: 'Phần mềm đặt lịch, bảo hành & web đặt hàng rời',
    kovaDelivers:
      'Thẻ gói liệu trình, điều phối kỹ thuật viên, phiếu sửa chữa bảo hành, nhắc bảo dưỡng, CSAT & 10 cổng trực tuyến công khai.',
    advantage: 'Nâng tầm trải nghiệm khách hàng 24/7 không tốn chi phí làm web riêng.',
  },
  {
    pillar: '07 · ERP & Kiểm soát 360°',
    replaces: 'Công cụ BI, phần mềm MRP/QC & bảng kiểm soát Excel rời',
    kovaDelivers:
      'Ma trận kiểm soát chéo 8 đầu mối, dự báo What-If 90 ngày, 4 lưu đồ sống, trình dựng phê duyệt 1–3 cấp có điều chỉnh, MRP/BOM, Landed Cost & khóa sổ TT200.',
    advantage: 'Lãnh đạo kiểm soát rủi ro và mô phỏng dòng tiền trên dữ liệu gốc tức thì.',
  },
];

const PRACTICAL_UTILITIES: PracticalUtilityItem[] = [
  {
    id: 'erp-control-whatif',
    category: 'erpBi',
    categoryLabel: 'ERP & Kiểm soát BI',
    icon: Activity,
    title: 'Kiểm soát chéo 360°, Dự báo What-If & 4 Lưu đồ sống',
    description:
      'Đối chiếu tự động 8 đầu mối dữ liệu (Doanh thu — Giá vốn — Kho FEFO — Quỹ — AR/AP), kéo thanh mô phỏng kịch bản doanh thu/chi phí 90 ngày và bấm trực tiếp lên 4 lưu đồ O2C/P2P/Phê duyệt/Khóa sổ.',
    benefit: 'Phát hiện sai lệch ngay tức thì & xuất Excel kiểm toán 1 chạm',
  },
  {
    id: 'approval-revision-builder',
    category: 'erpBi',
    categoryLabel: 'ERP & Kiểm soát BI',
    icon: Sliders,
    title: 'Trình dựng Phê duyệt 1–3 cấp & Vòng lặp Điều chỉnh',
    description:
      'Chủ doanh nghiệp tự thiết lập quy trình duyệt theo hạn mức tiền và từng loại chứng từ. Khi cần bổ sung, cấp duyệt bấm "Yêu cầu Điều chỉnh" để người lập sửa trực tiếp mà không phải hủy phiếu.',
    benefit: 'Minh bạch 100% lịch sử duyệt & xử lý ngoại lệ nhanh gấp đôi',
  },
  {
    id: 'quick-utilities-dock',
    category: 'erpBi',
    categoryLabel: 'ERP & Kiểm soát BI',
    icon: Calculator,
    title: 'Thanh Tiện ích Nhanh 7-trong-1 (Quick Utilities Dock)',
    description:
      'Bộ công cụ tính toán đặt gọn bên cạnh màn hình: tính biên lãi & điểm hòa vốn, chia kỳ trả góp, trọng lượng quy đổi vận chuyển, kiểm đếm tiền kết ca theo mệnh giá, đọc số thành chữ & in tem mã vạch.',
    benefit: 'Thao tác tức thì ngay trong lúc báo giá, chốt ca & đối soát',
  },
  {
    id: 'studio-voice-tts',
    category: 'smart',
    categoryLabel: 'Giọng nói & Camera',
    icon: Volume2,
    title: 'Giọng đọc AI Studio 6 chất giọng miễn phí (Production)',
    description:
      'Hỗ trợ 6 giọng đọc Studio tự nhiên (Kore, Zephyr, Puck, Fenrir, Aoede, Leda) phát thông báo đơn hàng, nhắc lịch hẹn và bản tin chốt ngày mượt mà trên cả máy tính, Safari iOS và Android.',
    benefit: 'Chất giọng Studio sắc nét · Tự lưu đệm phát nhanh không độ trễ',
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
    title: 'Quét mã vạch POS, Danh thiếp & Chứng từ Chi',
    description:
      'Dùng ngay camera điện thoại để quét mã vạch tính tiền tại quầy, chụp danh thiếp nạp khách mới, quét hóa đơn giấy/phiếu chuyển khoản vào sổ quỹ và kiểm kê kho.',
    benefit: '0đ chi phí đầu tư đầu đọc chuyên dụng',
  },
  {
    id: 'voucher-roleplay',
    category: 'smart',
    categoryLabel: 'Giọng nói & Camera',
    icon: Sparkles,
    title: 'Studio Tạo ảnh Voucher & Đấu trường Luyện Sales',
    description:
      'Tự thiết kế nhanh thiệp ưu đãi khuyến mãi mang thương hiệu riêng để gửi khách, đồng thời cho nhân sự mới thực hành xử lý tình huống từ chối ngay trên hệ thống.',
    benefit: 'Đội kinh doanh mới chốt đơn tự tin từ tuần đầu',
  },
  {
    id: 'gps-dms',
    category: 'crmDms',
    categoryLabel: 'CRM & DMS Thị trường',
    icon: MapPin,
    title: 'Check-in GPS & Camera Quét kệ Trưng bày DMS',
    description:
      'Nhân viên thị trường điểm danh theo tọa độ đại lý, chụp ảnh trưng bày đóng dấu thời gian và quét kiểm kê kệ hàng ngay tại điểm bán để lên đơn bổ sung.',
    benefit: 'Chống báo cáo ảo, kiểm soát 100% tuyến thị trường',
  },
  {
    id: 'esign-quote',
    category: 'crmDms',
    categoryLabel: 'CRM & DMS Thị trường',
    icon: FileSignature,
    title: 'Báo giá Ký số, Hợp đồng & Cổng đặt sỉ B2B',
    description:
      'Gửi báo giá ký tay trực tuyến qua Zalo kèm mã VietQR; cấp cổng đặt sỉ riêng cho đại lý tự lên đơn theo bảng giá chiết khấu và hạn mức tín dụng.',
    benefit: 'Rút ngắn thời gian chốt đơn B2B xuống 1 phút',
  },
  {
    id: 'packing-slowstock',
    category: 'crmDms',
    categoryLabel: 'CRM & DMS Thị trường',
    icon: PackageCheck,
    title: 'Đóng gói Vận đơn & Kế hoạch Xả hàng Tồn chậm',
    description:
      'Kiểm đếm đóng gói theo mã vận đơn kèm biên bản bàn giao bưu tá có chữ ký, đồng thời tự lọc mặt hàng tồn kho lâu ngày để tạo combo thu hồi dòng tiền.',
    benefit: 'Không giao nhầm hàng, giải phóng vốn đọng trong kho',
  },
  {
    id: 'okr-request',
    category: 'internal',
    categoryLabel: 'Vận hành Nội bộ',
    icon: Target,
    title: 'Cây OKR tự cập nhật & Phê duyệt Đề xuất 1 chạm',
    description:
      'Phân bổ mục tiêu OKR từ lãnh đạo tới từng phòng ban gắn liền doanh số thực, kết hợp luồng duyệt tạm ứng, chi phí, mua sắm và nghỉ phép đa cấp ngay trên di động.',
    benefit: 'Giảm 65% thời gian chờ ký duyệt & họp báo cáo',
  },
  {
    id: 'meeting-sop',
    category: 'internal',
    categoryLabel: 'Vận hành Nội bộ',
    icon: GitBranch,
    title: 'Tách việc từ Biên bản họp & Thư viện SOP',
    description:
      'Dán ghi chú họp giao ban để tự động rút trích danh sách đầu việc, người phụ trách, hạn chót kèm phát giọng nói nhắc việc và quy trình chuẩn SOP cho từng vị trí.',
    benefit: 'Không trôi việc sau họp, chuẩn hóa cách làm toàn đội',
  },
  {
    id: 'qr-payroll',
    category: 'internal',
    categoryLabel: 'Vận hành Nội bộ',
    icon: QrCode,
    title: 'Chấm công QR Đổi mã & Bảng lương Tự động',
    description:
      'Mã QR chấm công tự xoay vòng chống chấm công hộ, đồng bộ dữ liệu ca làm việc, ngày phép, tạm ứng và hoa hồng bán hàng ra phiếu lương cuối tháng tự động.',
    benefit: 'Chốt bảng lương 50+ nhân sự chính xác trong vài phút',
  },
  {
    id: 'dual-pos',
    category: 'mobile',
    categoryLabel: 'Điều hành & Di động',
    icon: MonitorPlay,
    title: 'Màn hình Phụ cho Khách tại Quầy POS',
    description:
      'Biến bất kỳ máy tính bảng nào thành màn hình quay về phía khách tại quầy thu ngân, hiển thị rõ từng món hàng, chiết khấu và mã VietQR thanh toán tức thì.',
    benefit: 'Tăng tính minh bạch & chuyên nghiệp tại điểm bán',
  },
  {
    id: 'tv-warroom',
    category: 'mobile',
    categoryLabel: 'Điều hành & Di động',
    icon: Tv,
    title: 'TV War-Room, Bản tin Chốt ngày & Ẩn số liệu',
    description:
      'Trình chiếu bảng xếp hạng doanh số lên TV văn phòng, tự tổng hợp báo cáo chốt ngày cho lãnh đạo, kèm nút làm mờ toàn bộ con số doanh thu khi mở máy nơi công cộng.',
    benefit: 'Truyền lửa cho đội ngũ & bảo mật số liệu nhạy cảm',
  },
  {
    id: 'webrtc-esign',
    category: 'internal',
    categoryLabel: 'Vận hành Nội bộ',
    icon: Video,
    title: 'Họp Video Nội bộ (WebRTC) & Ký số SHA-256',
    description:
      'Mở phòng họp video giao ban trực tiếp ngay trên hệ thống không cần cài phần mềm bên thứ ba, kết hợp ký duyệt chứng từ và hợp đồng điện tử gắn dấu vết mã băm SHA-256 chống sửa đổi.',
    benefit: 'Họp nhanh tại chỗ · Hồ sơ chứng từ an toàn pháp lý',
  },
  {
    id: 'offline-pwa',
    category: 'mobile',
    categoryLabel: 'Điều hành & Di động',
    icon: Smartphone,
    title: 'Cài đặt như Ứng dụng (PWA) & Chạy Ngoại tuyến',
    description:
      'Cài thẳng lên màn hình chính iPhone, Android và máy tính không qua kho ứng dụng. Tối ưu thao tác một tay cho sales ngoài tuyến, vẫn ghi nhận dữ liệu khi mất Wi-Fi.',
    benefit: 'Vận hành thông suốt cả tại kho hàng & tuyến tỉnh',
  },
  {
    id: 'arcade-5-games',
    category: 'mobile',
    categoryLabel: 'Giải trí Nội bộ',
    icon: Gamepad2,
    title: 'Góc Giải Trí Văn phòng · 5 Mini-Games Tích hợp',
    description:
      'Thư giãn giờ nghỉ trưa với 5 trò chơi gọn nhẹ (Cờ Caro AI 3 độ khó, 2048 Xếp Số, Rắn Săn Mồi Neon, Lật Thẻ Trí Nhớ và Phản Xạ 30s) kèm hiệu ứng âm thanh bật/tắt linh hoạt và lưu kỷ lục cá nhân.',
    benefit: 'Tái tạo năng lượng cho đội ngũ ngay trong giờ nghỉ',
  },
];

const DAILY_WORKFLOW_COMPARISON = [
  {
    time: '08:00',
    milestone: 'Mở ca, Chấm công QR & Xuất tuyến DMS',
    before:
      'Điểm danh bằng nhóm chat, quản lý phải nhắn hỏi từng nhân viên thị trường hôm nay đi tuyến nào và kiểm tra tiến độ công việc trên nhiều tệp Excel rời.',
    after:
      'Văn phòng & cửa hàng quét QR động vào ca; đội thị trường mở sẵn lộ trình điểm bán GPS; bảng OKR, lịch hẹn và cảnh báo tồn kho hiển thị gọn trên một màn hình.',
    saved: 'Tiết kiệm 40 phút',
  },
  {
    time: '10:30',
    milestone: 'Chốt đơn đa kênh CRM & Lên đơn sỉ ngoài tuyến',
    before:
      'Sales online chép số từ Facebook sang sổ riêng, nhân sự thị trường chụp đơn giấy gửi về kho khiến kế toán gõ lại hai lần và hay nhầm bảng giá đại lý.',
    after:
      'Tin nhắn Zalo/FB được chia số tự động; nhân sự đi tuyến check-in GPS, chụp kệ & lên đơn sỉ ngay trên điện thoại; khách tự ký báo giá online & quét VietQR tức thì.',
    saved: 'Nhanh gấp 3 lần',
  },
  {
    time: '15:00',
    milestone: 'Phê duyệt Đề xuất nội bộ, Kho & Dịch vụ',
    before:
      'Nhân viên đi xin chữ ký giấy cho đề nghị tạm ứng/chi phí, các chi nhánh gọi điện hỏi tồn kho lẫn nhau và ghi sổ tay số buổi liệu trình hay phiếu bảo hành.',
    after:
      'Duyệt đề xuất chi phí kèm ảnh hóa đơn trong 1 chạm; luân chuyển kho 2 đầu khớp tồn toàn chuỗi; thẻ liệu trình tự trừ buổi và khách tự tra cứu tiến độ sửa chữa online.',
    saved: 'Giảm 90% sai lệch',
  },
  {
    time: '21:00',
    milestone: 'Chốt sổ, Cập nhật OKR & Xuất hóa đơn ND123',
    before:
      'Kế toán và quản lý ngồi ghép báo cáo từ nhiều công cụ khác nhau, cộng tay bảng công, công nợ đại lý và nhập lại từng hóa đơn VAT mất hàng giờ mỗi tối.',
    after:
      'Bản tin Chốt ngày tự tổng hợp doanh thu từng kênh/tuyến, lãi lỗ ròng P&L, tự cập nhật tiến độ OKR và phát hành hóa đơn điện tử ND123 đồng bộ trong 1 chạm.',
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
      'CRM 360°: hồ sơ khách hàng, phễu chốt đơn, chống trùng & kịch bản tư vấn',
      'POS bán hàng tại quầy, quét mã vạch Camera, VietQR & màn hình phụ',
      'Quản lý kho, xuất nhập tồn, công nợ cơ bản & sổ quỹ thu chi',
      'Thanh Tiện ích Nhanh 7-trong-1, chấm công QR, giọng đọc Studio & 5 Mini-Games',
      '4 cổng trực tuyến cơ bản: đặt hàng nhanh, đặt lịch, e-Card & biểu mẫu thu khách',
    ],
  },
  {
    id: 'growth',
    name: 'KOVA Growth',
    tagline: 'Trọn bộ 7 trụ cột hợp nhất cho doanh nghiệp tăng trưởng đa kênh, đi tuyến, kiểm soát ERP & đa chi nhánh.',
    monthlyPriceVnd: 1590000,
    annualMonthlyPriceVnd: 1290000,
    userLimit: 'Tối đa 35 tài khoản',
    branchLimit: 'Tối đa 5 chi nhánh / kho',
    highlighted: true,
    ctaLabel: 'Dùng thử gói Growth',
    features: [
      'Đầy đủ CRM Đa kênh (Zalo/FB, VoIP QA, Automation RFM, Báo giá ký số, CTV, ROAS)',
      'Đầy đủ DMS Thị trường (Check-in GPS, Quét kệ trưng bày, Tuyến giao & Đại lý)',
      'Đầy đủ Nội bộ & HRM (OKR, Dự án, Trình dựng Phê duyệt 1–3 cấp, SOP, Họp Video & Lương)',
      'ERP Kiểm soát 360°, Dự báo What-If 90 ngày, 4 Lưu đồ sống, Lô FEFO & Đa chi nhánh',
      'Báo cáo P&L, HĐĐT ND123, Giọng đọc AI Studio 6 giọng, TV War-Room & đủ 10 cổng công khai',
    ],
  },
  {
    id: 'enterprise',
    name: 'KOVA Enterprise',
    tagline: 'Dành cho chuỗi bán lẻ, nhà phân phối và doanh nghiệp sản xuất cần ERP toàn diện & đồng hành 1:1.',
    monthlyPriceVnd: 3690000,
    annualMonthlyPriceVnd: 2990000,
    userLimit: 'Không giới hạn tài khoản',
    branchLimit: 'Không giới hạn chi nhánh / NPP',
    ctaLabel: 'Nhận tư vấn Enterprise',
    features: [
      'Toàn bộ 7 trụ cột, 38+ phân hệ ERP/CRM/DMS, 18 tiện ích & 10 cổng trực tuyến không giới hạn',
      'Sản xuất MRP/BOM, QC kiểm định, Landed Cost, Rebate đại lý, Khóa sổ TT200 & Chặn rủi ro Guardrails',
      'Cấu hình tên miền riêng, kết nối API/Webhook mở rộng tới kế toán, vận chuyển và sàn TMĐT',
      'Chuyên viên triển khai riêng đào tạo trực tiếp tại doanh nghiệp & hệ thống đại lý',
      'Cam kết SLA vận hành 99,9%, nhật ký kiểm toán chuyên sâu & sao lưu mỗi ngày',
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
    feature: 'Trụ cột 01: CRM, VoIP QA, Đa kênh & Automation RFM',
    starter: 'CRM & Phễu chuẩn',
    growth: 'Đầy đủ đa kênh & RFM',
    enterprise: 'Đầy đủ + Webhook riêng',
  },
  {
    feature: 'Trụ cột 02: DMS GPS, Quét kệ, Tuyến giao & Đại lý B2B',
    starter: 'Đơn sỉ cơ bản',
    growth: 'Đầy đủ GPS, Kệ & Tuyến',
    enterprise: 'Toàn chuỗi NPP + Cổng B2B',
  },
  {
    feature: 'Trụ cột 03: OKR, Dự án, Phê duyệt đa cấp, SOP & Bảng lương',
    starter: 'Công việc & Chấm công QR',
    growth: 'Đầy đủ 5 phân hệ nội bộ',
    enterprise: 'Đầy đủ + Tùy biến luồng',
  },
  {
    feature: 'Trụ cột 04 & 05: POS Camera, Chuỗi kho, P&L & HĐĐT ND123',
    starter: 'POS & Sổ quỹ cơ bản',
    growth: 'Đầy đủ + HĐĐT ND123',
    enterprise: 'Đầy đủ + Đa pháp nhân',
  },
  {
    feature: 'Trụ cột 06: Dịch vụ, Bảo hành & 10 Cổng trực tuyến công khai',
    starter: '4 cổng cơ bản',
    growth: 'Đầy đủ 10 cổng + Dịch vụ',
    enterprise: 'Đầy đủ + Tên miền riêng',
  },
  {
    feature: 'Trụ cột 07: ERP Kiểm soát 360°, Dự báo What-If, 4 Lưu đồ, MRP/QC & TT200',
    starter: 'Kiểm soát cơ bản',
    growth: 'Kiểm soát 360° + What-If + Phê duyệt',
    enterprise: 'Toàn bộ ERP + MRP/QC + Guardrails',
  },
  {
    feature: 'Bộ 18 Tiện ích (Giọng Studio 6 giọng, Dock 7-in-1, Họp Video, 5 Games)',
    starter: 'Tiện ích chuẩn + 5 Games',
    growth: 'Đầy đủ 18 tiện ích',
    enterprise: 'Đầy đủ + Tùy chỉnh riêng',
  },
];

const CASE_STUDIES = [
  {
    metric: 'Tiết kiệm 22 tr/tháng',
    metricNote: 'Khi hợp nhất CRM, DMS, Nội bộ và Kế toán về KOVA',
    segment: 'PHÂN PHỐI HÀNG TIÊU DÙNG & ĐẠI LÝ · TP. HỒ CHÍ MINH',
    summary:
      'Trước đây công ty dùng 3 phần mềm tách biệt cho 18 sales thị trường, đội tư vấn online và văn phòng nên cuối tháng kế toán mất 4 ngày ghép số. Chuyển sang KOVA, từ check-in GPS đại lý, cổng tự đặt sỉ đến duyệt chi, OKR và hóa đơn ND123 đều tự động khớp nhau.',
    person: 'Lê Hoàng Tuấn',
    role: 'Giám đốc Vận hành · Công ty Phân phối Nam Việt',
  },
  {
    metric: '+42% doanh thu tái mua',
    metricNote: 'Và tăng 94% độ phủ tuyến bán lẻ sau 90 ngày',
    segment: 'MỸ PHẨM, PHỤ KIỆN & ĐA KÊNH · HÀ NỘI',
    summary:
      'Đội ngũ 26 người sử dụng đồng thời hộp thư Zalo/Facebook, kịch bản giữ chân RFM và cổng khách hàng tự phục vụ. Tỷ lệ sót khách giảm về 0, lãnh đạo duyệt đề xuất tạm ứng và theo dõi tiến độ OKR ngay trên điện thoại không còn trôi tin nhắn.',
    person: 'Nguyễn Minh Khang',
    role: 'Giám đốc Kinh doanh · Hệ thống An Phát Group',
  },
  {
    metric: '-65% thời gian kiểm kê',
    metricNote: 'Đồng bộ 4 chi nhánh POS, thẻ liệu trình & bảo dưỡng',
    segment: 'CHUỖI SPA & BÁN LẺ CHĂM SÓC SỨC KHỎE · ĐÀ NẴNG',
    summary:
      'Chuỗi vừa bán sản phẩm theo lô hạn vừa điều phối kỹ thuật viên và thẻ gói 10 buổi. KOVA giúp thu ngân quét camera tính tiền trong 15 giây, tự trừ buổi liệu trình, luân chuyển kho giữa các cơ sở và để khách tự đặt lịch hẹn 24/7 qua cổng công khai.',
    person: 'Trần Thu Hà',
    role: 'Chủ sáng lập · Chuỗi Mỹ phẩm & Spa Thảo Mộc',
  },
];

const FAQ_ITEMS = [
  {
    q: 'KOVA có nhiều phân hệ như vậy thì nhân viên mới sử dụng có bị rối không?',
    a: 'Không. KOVA có chế độ hiển thị theo đúng vai trò công việc (Bán hàng, Kho, Kế toán, Quản lý). Nhân viên chỉ nhìn thấy đúng phân hệ liên quan đến công việc hằng ngày của mình, giúp làm quen chỉ sau 30 phút hướng dẫn.',
  },
  {
    q: 'Doanh nghiệp tôi chỉ cần dùng CRM và POS trước, sau này mở rộng thêm DMS hoặc quản trị nội bộ có được không?',
    a: 'Hoàn toàn được. Bạn có thể bắt đầu gọn nhẹ với những phân hệ cần thiết nhất ở thời điểm hiện tại và bật thêm DMS đi tuyến, cây mục tiêu OKR, phê duyệt nội bộ hay 10 cổng công khai bất cứ khi nào doanh nghiệp mở rộng quy mô — toàn bộ dữ liệu vẫn nằm trên cùng một hệ thống.',
  },
  {
    q: 'Thời gian triển khai và chuyển đổi dữ liệu từ Excel hoặc hệ thống cũ mất bao lâu?',
    a: 'Với cửa hàng và đội ngũ dưới 20 nhân sự, hệ thống có thể đưa vào vận hành trong 3 đến 5 ngày. Với doanh nghiệp có hệ thống đại lý, nhiều chi nhánh và nhiều phòng ban, đội ngũ KOVA hỗ trợ nhập dữ liệu khách hàng, sản phẩm, tồn kho, cơ cấu tổ chức và đào tạo hoàn chỉnh trong 14 ngày.',
  },
  {
    q: 'Sales đi thị trường ở tỉnh sóng yếu hoặc mất mạng có check-in GPS và lên đơn được không?',
    a: 'Có. KOVA hỗ trợ cài đặt như ứng dụng di động (PWA) với cơ chế lưu đệm ngoại tuyến. Nhân viên thị trường và thu ngân tại cửa hàng vẫn ghi nhận đơn hàng bình thường khi mạng chập chờn và hệ thống tự đồng bộ lên máy chủ ngay khi có kết nối trở lại.',
  },
  {
    q: 'Bộ 10 cổng trực tuyến công khai và các tiện ích giọng nói, camera quét mã có tính phụ phí không?',
    a: 'Không thu phụ phí phát sinh. Toàn bộ tiện ích thực chiến và cổng trực tuyến đi kèm sẵn trong gói dịch vụ bạn chọn — không giới hạn lượt quét mã vạch, không thu thêm theo số lượng phiếu phê duyệt hay số lần tạo mã VietQR.',
  },
  {
    q: 'Phân quyền dữ liệu giữa các phòng ban, tuyến thị trường và chi nhánh được kiểm soát thế nào?',
    a: 'KOVA phân quyền sâu theo 3 cấp Quản trị viên / Quản lý / Nhân viên, tách bạch theo từng chi nhánh và tuyến phụ trách. Nhân viên kinh doanh chỉ xem khách thuộc tuyến của mình; quản trị có thể ẩn giá vốn và kiểm tra toàn bộ lịch sử thao tác qua Nhật ký kiểm toán.',
  },
];

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

export const KovaProductLandingPage: React.FC<KovaProductLandingPageProps> = ({
  isAuthenticated,
  onOpenLogin,
  onOpenWiki,
  onOpenLegal,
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
    const fragmentedEstimate = Math.max(2600000, teamSize * 210000);
    const monthlySavings = Math.max(900000, fragmentedEstimate - monthlyTotal);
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
              7 Trụ cột
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('moi-cap-nhat')}
              className="whitespace-nowrap hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            >
              Mới cập nhật
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('cong-truc-tuyen')}
              className="whitespace-nowrap hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            >
              10 Cổng trực tuyến
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('tien-ich')}
              className="whitespace-nowrap hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            >
              18 Tiện ích
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('bang-gia')}
              className="whitespace-nowrap hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            >
              Bảng giá
            </button>
          </nav>

          {/* Zone 3: Auth text button + 1 Primary CTA */}
          <div className="flex items-center gap-3 shrink-0">
            {onOpenWiki && (
              <button
                type="button"
                onClick={onOpenWiki}
                className="hidden xl:inline-flex text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap px-2 py-1.5 cursor-pointer"
              >
                Wiki
              </button>
            )}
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
              ['7 Trụ cột KOVA', 'he-sinh-thai'],
              ['Phân hệ & Tiện ích mới', 'moi-cap-nhat'],
              ['10 Cổng trực tuyến', 'cong-truc-tuyen'],
              ['18 Tiện ích thực chiến', 'tien-ich'],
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
            {onOpenWiki && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenWiki();
                }}
                className="block w-full text-left py-2 px-2 text-sm font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer"
              >
                Hướng dẫn sử dụng (Wiki)
              </button>
            )}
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
                    Nền tảng quản trị doanh nghiệp hợp nhất · 7 Trụ cột · 38+ Phân hệ · 18 Tiện ích
                  </p>
                  <h1 className="mt-4 font-display text-[clamp(2.1rem,3.9vw,3.3rem)] font-extrabold leading-[1.08] tracking-[-0.03em] text-slate-900 dark:text-white [text-wrap:balance]">
                    Một nền tảng KOVA vận hành trọn vẹn CRM, DMS thị trường, Nội bộ HRM, POS Kho, Tài chính ND123 và ERP Kiểm soát 360°.
                  </h1>
                  <p className="mt-5 text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300 max-w-xl">
                    Chấm dứt cảnh chắp vá nhiều phần mềm rời rạc và ghép tay hàng chục tệp Excel. Mọi dữ liệu từ khách hàng, đội kinh doanh đi tuyến, văn phòng, kho chi nhánh đến kiểm soát chéo 360°, dự báo dòng tiền 90 ngày, phê duyệt đa cấp và 10 cổng giao dịch cho khách đều chảy xuyên suốt theo thời gian thực.
                  </p>

                  {/* 7 pillars compact scannable grid */}
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-5 border-t border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-start gap-2.5">
                      <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          CRM & Automation Đa kênh
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Chia số, VoIP, Zalo/FB, RFM & ROAS
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          DMS Thị trường & Đại lý B2B
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Check-in GPS, quét kệ, tuyến & ký gửi
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <ClipboardCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Vận hành Nội bộ & HRM
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          OKR, dự án, họp video, SOP & bảng lương
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Store className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          POS Camera & Chuỗi Kho
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Đa chi nhánh, lô FEFO, seri & đóng gói
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Tài chính P&L & Thuế ND123
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Lãi lỗ thực, duyệt chi, công nợ & HĐĐT
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Dịch vụ Hậu mãi & 10 Cổng Online
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Thẻ liệu trình, bảo hành & cổng tự phục vụ
                        </div>
                      </div>
                    </div>
                    <div className="sm:col-span-2 flex items-start gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <Workflow className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          ERP Kiểm soát 360°, Dự báo What-If, Phê duyệt 1–3 cấp & 4 Lưu đồ Tương tác
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Đối chiếu chéo 8 đầu mối, vòng lặp điều chỉnh tại chỗ, MRP/QC, khóa sổ TT200, giọng đọc Studio & 5 Mini-Games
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
                      onClick={() => scrollToSection('moi-cap-nhat')}
                      className="inline-flex items-center gap-1.5 h-12 px-4 text-sm sm:text-base font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                    >
                      Xem tính năng & phân hệ mới
                    </button>
                  </div>

                  <p className="mt-5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    0đ phí khởi tạo · Không cần thẻ thanh toán · Tiết kiệm tới 60% chi phí phần mềm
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
                <div className="relative flex-1 min-h-[300px] sm:min-h-[430px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                  <img
                    src={heroWorkspaceImg}
                    alt="Không gian điều hành doanh nghiệp hợp nhất trên nền tảng KOVA"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-left"
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Vận hành đồng bộ cho Văn phòng, Đội thị trường DMS, Chuỗi cửa hàng & Ban lãnh đạo ERP</span>
                  <span className="font-mono-num tabular-nums text-slate-700 dark:text-slate-300 font-medium">
                    Web · GPS Mobile · Tablet POS
                  </span>
                </div>
              </div>
            </div>

            {/* Proof metric strip */}
            <div className="mt-14 pt-10 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-8">
              {[
                ['7 Trụ cột', 'CRM · DMS · Nội bộ HRM · POS Kho · Tài chính ND123 · Dịch vụ · ERP 360°'],
                ['38+ Phân hệ', 'Cùng 10 cổng trực tuyến cho khách, 18 tiện ích thực chiến & 5 Mini-Games'],
                ['14 ngày', 'Triển khai trọn gói, nạp dữ liệu đầu kỳ và đào tạo từng phòng ban'],
                ['-60%', 'Tổng chi phí phần mềm so với đầu tư nhiều công cụ rời rạc'],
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

        {/* SECTION 2: HỆ SINH THÁI 7 TRỤ CỘT KOVA + KHUNG XEM TRƯỚC TRỰC QUAN */}
        <section
          id="he-sinh-thai"
          className="py-16 sm:py-24 border-b border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                Hệ sinh thái 7 trụ cột toàn diện
              </p>
              <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                Đầy đủ mọi phân hệ từ tiền tuyến bán hàng đến hậu phương vận hành, tài chính và ERP kiểm soát 360°.
              </h2>
              <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Chọn từng trụ cột bên dưới để xem giao diện mô phỏng trực quan và 28 nhóm tính năng chuyên sâu đã tích hợp sẵn trong KOVA.
              </p>
            </div>

            {/* Interactive 7-Suite Switcher */}
            <div className="mt-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              {SUITE_DATA.map((suite) => {
                const isActive = suite.id === activeSuite;
                return (
                  <button
                    key={suite.id}
                    type="button"
                    onClick={() => setActiveSuite(suite.id)}
                    className={`flex flex-col items-start gap-0.5 px-3 py-3 rounded-lg text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs border border-slate-200/80 dark:border-slate-700'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-transparent'
                    }`}
                  >
                    <span className="font-mono-num tabular-nums text-[11px] font-semibold uppercase tracking-wider opacity-80">
                      Trụ cột {suite.index}
                    </span>
                    <span className="text-xs sm:text-[13px] font-bold truncate w-full">
                      {suite.shortTag}
                    </span>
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
                    Đặt lịch demo trực tiếp trụ cột này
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

            {/* 7-in-1 Unified Value Matrix */}
            <div className="mt-14 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                    Lợi thế vượt trội khi hợp nhất 7 trụ cột trên cùng một nền tảng KOVA
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Một tài khoản đăng nhập duy nhất — dữ liệu chảy liền mạch giữa Kinh doanh, Thị trường, Văn phòng, Kho, Kế toán, Khách hàng và Ban kiểm soát ERP.
                  </p>
                </div>
                <span className="font-mono-num tabular-nums text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                  1 Cơ sở dữ liệu · 7 Trụ cột
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                      <th className="py-3.5 px-6 font-semibold">Trụ cột trên KOVA</th>
                      <th className="py-3.5 px-5 font-semibold">Thay thế cho</th>
                      <th className="py-3.5 px-5 font-semibold">Năng lực tích hợp sẵn</th>
                      <th className="py-3.5 px-6 font-semibold">Giá trị khi liên thông</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {UNIFIED_COMPARISON.map((row) => (
                      <tr key={row.pillar} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-4 px-6 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {row.pillar}
                        </td>
                        <td className="py-4 px-5 text-slate-600 dark:text-slate-400">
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

        {/* SECTION 2B: MỚI CẬP NHẬT — PHÂN HỆ ERP CẤP CAO & TIỆN ÍCH NỔI BẬT (ASYMMETRIC BENTO) */}
        <section
          id="moi-cap-nhat"
          className="py-16 sm:py-24 bg-[#FAFBFC] dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-3xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                  Mới cập nhật trên nền tảng KOVA
                </p>
                <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                  Nâng cấp phân hệ ERP Kiểm soát 360°, Phê duyệt linh hoạt và bộ tiện ích vận hành thế hệ mới.
                </h2>
                <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  Không dừng ở quản lý bán hàng và kho cơ bản — bản nâng cấp mới bổ sung trọn bộ công cụ kiểm soát chéo, mô phỏng dự báo, lưu đồ quy trình sống, giọng đọc AI Studio miễn phí và góc giải trí văn phòng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveSuite('erpEnterprise');
                  scrollToSection('he-sinh-thai');
                }}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors self-start lg:self-auto shrink-0 cursor-pointer"
              >
                <span>Xem mô phỏng Trụ cột 07</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Asymmetric Bento Grid */}
            <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Bento Card 1 (Featured 7 cols): 360 Control, What-If Forecast & 4 Live Flowcharts */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-indigo-600 dark:text-indigo-400">
                      Báo cáo kiểm soát & BI điều hành
                    </span>
                    <span className="font-mono-num tabular-nums text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      8 đầu mối · 4 lưu đồ sống
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    Trung tâm Kiểm soát 360°, Dự báo What-If 90 ngày & 4 Lưu đồ Liên thông
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Tự động đối chiếu chéo Doanh thu bán hàng, Nhập kho, Phân bổ chi phí tính lãi lỗ thực, Quỹ tiền mặt, Tồn lô FEFO và Tuổi nợ AR/AP. Kéo thanh mô phỏng kịch bản tăng trưởng 90 ngày và bấm trực tiếp từng bước trên lưu đồ O2C, P2P, Phê duyệt & Khóa sổ để soi điểm nghẽn tức thì.
                  </p>

                  {/* Structured mini flowchart strip */}
                  <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      ['O2C', 'Báo giá → Đơn → Xuất → Thu'],
                      ['P2P', 'Đặt mua → Nhập → Landed Cost'],
                      ['Phê duyệt', 'Lập phiếu → Điều chỉnh → Ký'],
                      ['Khóa sổ', 'Kiểm 8 đầu mối → Chốt TT200'],
                    ].map(([code, flow]) => (
                      <div
                        key={code}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3"
                      >
                        <div className="font-mono-num text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          {code}
                        </div>
                        <div className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                          {flow}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span>Xuất Excel kiểm toán 1 chạm · Biểu đồ AR/AP · FEFO · Định biên</span>
                  <span className="font-mono-num tabular-nums text-indigo-600 dark:text-indigo-400">
                    Thời gian thực
                  </span>
                </div>
              </div>

              {/* Bento Card 2 (5 cols): Multi-level Approval Builder & In-place Revision Loop */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-600 dark:text-amber-400">
                      Quản trị rủi ro & Phân quyền
                    </span>
                    <Sliders className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  </div>
                  <h3 className="mt-3 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    Phê duyệt Đa cấp 1–3 cấp tùy biến & Vòng lặp Điều chỉnh tại chỗ
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Tự cấu hình bậc duyệt theo từng hạn mức tiền và vai trò (Trưởng nhóm → Kế toán trưởng → Giám đốc). Điểm đột phá là nút <strong className="text-slate-900 dark:text-white">Yêu cầu Điều chỉnh</strong>: trả phiếu về kèm ghi chú để sửa lại số tiền/chứng từ và gửi duyệt tiếp mà không đứt lịch sử.
                  </p>

                  <div className="mt-5 space-y-2">
                    {[
                      ['01', 'Tự động định tuyến theo hạn mức ngân sách & phòng ban'],
                      ['02', 'Vòng lặp Điều chỉnh tại chỗ — không cần hủy lập phiếu mới'],
                      ['03', 'Kết nối chốt chặn Guardrails: chặn vượt nợ, xuất âm, chi vượt định mức'],
                    ].map(([step, text]) => (
                      <div key={step} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200">
                        <span className="font-mono-num tabular-nums font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                          {step}
                        </span>
                        <span>{text}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <p className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Kèm MRP/BOM · Kiểm định QC · Landed Cost · Khóa sổ kỳ TT200
                </p>
              </div>

              {/* Bento Card 3 (4 cols): Production Free-Tier Studio Voice */}
              <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-6 flex flex-col justify-between">
                <div>
                  <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800/70 flex items-center justify-center text-sky-600 dark:text-sky-400">
                    <Volume2 className="w-5 h-5" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
                    Giọng đọc AI Studio 6 giọng miễn phí trên Production
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    6 chất giọng tiếng Việt tự nhiên (Kore, Zephyr, Puck, Fenrir, Aoede, Leda) phát mượt trên Chrome, Safari iOS và Android, tự lưu đệm âm thanh giúp thông báo đơn hàng & lịch nhắc rõ ràng như phát thanh viên.
                  </p>
                </div>
                <p className="mt-5 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs font-semibold text-sky-700 dark:text-sky-400">
                  Nghe thử & đổi giọng ngay trong Cài đặt
                </p>
              </div>

              {/* Bento Card 4 (4 cols): Quick Utilities Dock 7-in-1 + WebRTC Video */}
              <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-6 flex flex-col justify-between">
                <div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <Calculator className="w-5 h-5" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
                    Thanh Tiện ích Nhanh 7-trong-1 & Họp Video Nội bộ
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Tính biên lãi — điểm hòa vốn, chia kỳ trả góp, kiểm đếm tiền kết ca, đổi tiền sang chữ, trọng lượng quy đổi & in tem mã vạch luôn mở 1 chạm; kèm phòng họp Video WebRTC và ký số SHA-256 tích hợp.
                  </p>
                </div>
                <p className="mt-5 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Tối ưu thao tác cho Sales, Thu ngân & Kế toán
                </p>
              </div>

              {/* Bento Card 5 (4 cols): 5 Mini-Games Arcade Hub */}
              <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-6 flex flex-col justify-between">
                <div>
                  <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200/80 dark:border-rose-800/70 flex items-center justify-center text-rose-600 dark:text-rose-400">
                    <Gamepad2 className="w-5 h-5" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
                    Góc Giải Trí Văn phòng · 5 Mini-Games Tích hợp
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Giúp đội ngũ xả stress nhanh giờ nghỉ trưa với 5 trò chơi sắc nét: Cờ Caro AI 3 độ khó, 2048 Xếp Số, Rắn Săn Mồi Neon, Lật Thẻ Trí Nhớ và Phản Xạ 30s — có âm thanh bật/tắt & bảng kỷ lục cá nhân.
                  </p>
                </div>
                <p className="mt-5 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs font-semibold text-rose-700 dark:text-rose-400">
                  Hỗ trợ cả bàn phím máy tính lẫn cảm ứng di động
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: HỆ SINH THÁI 10 CỔNG TRỰC TUYẾN TỰ PHỤC VỤ CHO KHÁCH & ĐỐI TÁC */}
        <section
          id="cong-truc-tuyen"
          className="py-16 sm:py-24 bg-white dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-3xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
                  Mảnh ghép mở rộng bên ngoài nội bộ · Không cần làm website riêng
                </p>
                <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                  Tích hợp sẵn 10 cổng trực tuyến cho khách hàng và đại lý tương tác 24/7.
                </h2>
                <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                  Không chỉ quản trị nội bộ, KOVA cung cấp sẵn 10 đường dẫn giao dịch công khai gắn nhận diện doanh nghiệp của bạn. Chỉ cần gửi link qua Zalo hoặc in mã QR tại quầy — khách tự thao tác và dữ liệu chảy thẳng về hệ thống.
                </p>
              </div>
              <div className="text-left lg:text-right shrink-0">
                <div className="font-display font-mono-num tabular-nums text-2xl sm:text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  10 Cổng sẵn dùng
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Khách không cần cài app hay nhớ mật khẩu
                </p>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {PUBLIC_PORTALS_SHOWCASE.map((portal) => {
                const Icon = portal.icon;
                return (
                  <div
                    key={portal.code}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAFBFC] dark:bg-slate-900/60 p-5 flex flex-col justify-between hover:border-indigo-400/60 dark:hover:border-indigo-500/60 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/70 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="font-mono-num tabular-nums text-xs font-bold text-slate-400">
                          {portal.code}
                        </span>
                      </div>
                      <h3 className="mt-3.5 font-display text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {portal.name}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {portal.description}
                      </p>
                    </div>
                    <p className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-[0.08em] text-indigo-600 dark:text-indigo-400">
                      {portal.audience}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 4: 18 TIỆN ÍCH THỰC CHIẾN KHÁC BIỆT (HIGH-CONTRAST DARK EDITORIAL BAND) */}
        <section
          id="tien-ich"
          className="py-16 sm:py-24 bg-slate-950 text-white border-b border-slate-800"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-400">
                  18 Tiện ích thực chiến tích hợp sẵn
                </p>
                <h2 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
                  Từ ban lãnh đạo ERP, đội thị trường, văn phòng đến thu ngân đều có công cụ rút ngắn thao tác hằng ngày.
                </h2>
                <p className="mt-4 text-base leading-relaxed text-slate-300">
                  Mọi tiện ích thiết thực nhất — từ kiểm soát 360°, dự báo What-If, giọng đọc AI Studio 6 giọng miễn phí, thanh công cụ tính nhanh 7-trong-1, quét camera, họp video nội bộ đến 5 mini-games giải trí — đều đi kèm sẵn không thu phụ phí.
                </p>

                {/* Interactive Category Filter */}
                <div className="mt-7 flex flex-wrap gap-2">
                  {(
                    [
                      ['all', `Tất cả (${PRACTICAL_UTILITIES.length})`],
                      ['erpBi', 'ERP & Kiểm soát BI'],
                      ['smart', 'Giọng nói & Camera'],
                      ['crmDms', 'CRM & DMS Thị trường'],
                      ['internal', 'Vận hành Nội bộ'],
                      ['mobile', 'Di động & Giải trí'],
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

        {/* SECTION 5: MỘT NGÀY VẬN HÀNH THỰC TẾ — RỜI RẠC VS HỢP NHẤT TRÊN KOVA */}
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
                  Một ngày vận hành toàn doanh nghiệp thay đổi ra sao trên KOVA?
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

        {/* SECTION 6: GIẢI PHÁP THEO MÔ HÌNH KINH DOANH (BENTO GRID) */}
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
                      Đồng bộ bảng giá, khuyến mãi, tồn kho và luân chuyển hàng giữa các chi nhánh theo thời gian thực. Thu ngân quét mã vạch bằng camera, hiển thị VietQR trên màn hình phụ, kiểm kê theo lô hạn và xem lãi lỗ từng cơ sở theo giờ.
                    </p>
                  </div>
                  <p className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
                    POS Camera · Màn hình phụ · Luân chuyển liên kho · Xả tồn chậm · Tích điểm VIP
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
                    Doanh nghiệp Phân phối, Đại lý & Đội ngũ Đi tuyến
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Quản trị chặt đội ngũ thị trường từ đầu đến cuối: chấm công viếng thăm điểm bán bằng GPS, chụp ảnh trưng bày kệ hàng, lên đơn sỉ theo bảng giá đại lý và đối soát công nợ — hàng ký gửi tức thời.
                  </p>
                  <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <span>Giám sát tuyến đi bán hàng & tuyến giao nhận theo khu vực</span>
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
                  Check-in GPS · Quét kệ trưng bày · Cổng đặt sỉ B2B · Hóa đơn ND123
                </p>
              </div>

              {/* Bento 3: Internal Operations / SME Multi-Department */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAFBFC] dark:bg-slate-900/60 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                    Vận hành Nội bộ · Doanh nghiệp 20–200 nhân sự
                  </p>
                  <h3 className="mt-2.5 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    Doanh nghiệp Chuẩn hóa OKR, Dự án, Phê duyệt & HRM
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Thiết lập kỷ luật vận hành giữa các phòng ban: triển khai cây mục tiêu OKR, quản lý dự án, luồng trình ký phê duyệt đa cấp, bộ SOP chuẩn hóa, quản lý tài sản nội bộ và tự tổng hợp bảng lương từ mã chấm công QR động.
                  </p>
                </div>
                <p className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
                  OKR & KPI · Quản lý Dự án · Phê duyệt đa cấp · SOP & Bảng lương
                </p>
              </div>

              {/* Bento 4: Omnichannel CRM & Services */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAFBFC] dark:bg-slate-900/60 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                    CRM Đa kênh · Spa · Dịch vụ & Bảo hành Kỹ thuật
                  </p>
                  <h3 className="mt-2.5 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    Đội Kinh doanh Online, Livestream & Chuỗi Dịch vụ — Hậu mãi
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Hợp nhất hộp thư Zalo/Facebook, tổng đài VoIP QA và chia số tự động; tích hợp thẻ gói liệu trình khấu trừ buổi, điều phối phòng máy — kỹ thuật viên theo khung giờ, lịch nhắc bảo dưỡng định kỳ và cổng cho khách tự đặt lịch — tra cứu bảo hành 24/7.
                  </p>
                </div>
                <p className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Chia số CRM & VoIP · Thẻ liệu trình · Điều phối KTV · Đặt lịch & Bảo hành online
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 7: BẢNG GIÁ MINH BẠCH & MÁY TÍNH CHI PHÍ */}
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
                  Một mức giá trọn gói cho cả 7 trụ cột, 18 tiện ích và 10 cổng trực tuyến.
                </h2>
                <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
                  Bao gồm lưu trữ đám mây, sao lưu tự động, giọng đọc Studio, ứng dụng di động PWA và đào tạo triển khai.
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
                      So với thuê riêng nhiều phần mềm lẻ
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
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                      <th className="py-3.5 px-5 text-xs font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                        So sánh chi tiết theo 7 trụ cột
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

        {/* SECTION 8: HIỆU QUẢ TRIỂN KHAI THỰC TẾ */}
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
                Kết quả đo lường được từ các doanh nghiệp đã hợp nhất vận hành trên KOVA.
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

        {/* SECTION 9: CÂU HỎI THƯỜNG GẶP */}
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

        {/* SECTION 10: ĐĂNG KÝ DÙNG THỬ & TƯ VẤN TRIỂN KHAI */}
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
                  Chuyên viên giải pháp KOVA sẽ liên hệ trong vòng 30 phút làm việc để cấu hình đúng phân hệ theo ngành nghề kinh doanh của bạn.
                </p>

                <ol className="mt-8 space-y-5 border-t border-slate-200 dark:border-slate-800 pt-8">
                  {[
                    [
                      '01',
                      'Khảo sát quy trình 30 phút',
                      'Rà soát quy trình bán hàng, tuyến DMS thị trường, phê duyệt nội bộ, tồn kho và hậu mãi hiện tại.',
                    ],
                    [
                      '02',
                      'Khởi tạo hệ thống & nhập dữ liệu mẫu',
                      'Hỗ trợ nạp danh sách khách hàng, đại lý, sản phẩm, cơ cấu phòng ban & phân quyền miễn phí.',
                    ],
                    [
                      '03',
                      'Đào tạo đội ngũ & vận hành thực tế',
                      'Đồng hành cùng bộ phận Sales, đi tuyến DMS, văn phòng, thu ngân và kế toán tới khi chạy ổn định.',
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
                            <option value="Doanh nghiệp đa phòng ban (CRM + Nội bộ)">
                              CRM + Vận hành nội bộ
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
                          placeholder="Ví dụ: Cần triển khai DMS GPS cho 15 sales thị trường, CRM chia số Zalo/FB, phê duyệt đề xuất nội bộ, thẻ liệu trình và xuất hóa đơn ND123..."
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
                        Bằng việc đăng ký, bạn đồng ý với{' '}
                        {onOpenLegal ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenLegal('terms')}
                              className="underline hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                            >
                              Điều khoản sử dụng
                            </button>{' '}
                            và{' '}
                            <button
                              type="button"
                              onClick={() => onOpenLegal('privacy')}
                              className="underline hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                            >
                              Chính sách bảo mật
                            </button>
                          </>
                        ) : (
                          'Điều khoản sử dụng và Chính sách bảo mật'
                        )}{' '}
                        của KOVA. Không gửi thư rác.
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
                Nền tảng hợp nhất CRM · DMS · Nội bộ HRM · POS Kho · Tài chính ND123 · Dịch vụ & ERP Kiểm soát 360°.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => scrollToSection('he-sinh-thai')}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              7 Trụ cột
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('moi-cap-nhat')}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              Mới cập nhật
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('cong-truc-tuyen')}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              10 Cổng trực tuyến
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('tien-ich')}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              18 Tiện ích
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('bang-gia')}
              className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              Bảng giá
            </button>
            {onOpenWiki && (
              <button
                type="button"
                onClick={onOpenWiki}
                className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
              >
                Hướng dẫn (Wiki)
              </button>
            )}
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
            {onOpenLegal && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                >
                  Điều khoản
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                >
                  Bảo mật
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('sla')}
                  className="hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                >
                  SLA 99,9%
                </button>
              </>
            )}
            <span className="text-slate-400 dark:text-slate-500">© 2026 KOVA</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default KovaProductLandingPage;
