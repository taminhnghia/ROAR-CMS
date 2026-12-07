import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  FileText,
  Printer,
  ShieldCheck,
  Server,
} from 'lucide-react';

export type LegalDocTab = 'terms' | 'privacy' | 'sla';

export interface KovaLegalDocsPageProps {
  initialTab?: LegalDocTab;
  isAuthenticated: boolean;
  onOpenLanding: () => void;
  onOpenWiki: () => void;
  onOpenLogin: () => void;
  onBackToApp?: () => void;
}

interface LegalDocSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

interface LegalDocContent {
  id: LegalDocTab;
  tabLabel: string;
  title: string;
  subtitle: string;
  effectiveDate: string;
  icon: React.FC<{ className?: string }>;
  sections: LegalDocSection[];
}

const LEGAL_DOCS: Record<LegalDocTab, LegalDocContent> = {
  terms: {
    id: 'terms',
    tabLabel: 'Điều khoản sử dụng',
    title: 'Điều khoản Sử dụng Dịch vụ Phần mềm KOVA',
    subtitle:
      'Quy định quyền và nghĩa vụ giữa KOVA và Doanh nghiệp khách hàng khi sử dụng nền tảng quản trị hợp nhất CRM, DMS, POS Kho, Vận hành nội bộ và Tài chính.',
    effectiveDate: 'Cập nhật hiệu lực: Tháng 04/2026',
    icon: FileText,
    sections: [
      {
        title: '1. Phạm vi cung cấp dịch vụ & Tài khoản Doanh nghiệp',
        paragraphs: [
          'KOVA cung cấp phần mềm dưới dạng dịch vụ (SaaS) truy cập qua trình duyệt web và ứng dụng cài đặt PWA. Doanh nghiệp khách hàng toàn quyền khởi tạo tài khoản nhân sự, phân quyền 3 cấp (Quản trị viên, Quản lý, Nhân viên) và thiết lập chi nhánh theo đúng gói dịch vụ đã đăng ký.',
          'Quản trị viên của Doanh nghiệp chịu trách nhiệm bảo mật thông tin đăng nhập, phân quyền nội bộ và thu hồi tài khoản ngay khi nhân sự nghỉ việc.',
        ],
      },
      {
        title: '2. Quyền sở hữu dữ liệu tuyệt đối thuộc về Khách hàng',
        paragraphs: [
          'Toàn bộ dữ liệu khách hàng, đơn hàng, tồn kho, lịch sử chăm sóc, sổ quỹ, công nợ và tài liệu doanh nghiệp tải lên KOVA thuộc quyền sở hữu 100% của Khách hàng. KOVA không bán, không chia sẻ hoặc khai thác dữ liệu kinh doanh của khách hàng cho bên thứ ba.',
          'Khách hàng có thể chủ động sao lưu và xuất toàn bộ dữ liệu ra định dạng chuẩn (JSON / Excel CSV) bất kỳ lúc nào ngay trong phân hệ Cài đặt → Sao lưu dữ liệu.',
        ],
      },
      {
        title: '3. Chính sách dùng thử 14 ngày, Thanh toán & Hóa đơn GTGT',
        paragraphs: [
          'Mọi doanh nghiệp mới được dùng thử miễn phí 14 ngày đầy đủ tính năng để đánh giá sự phù hợp thực tế. Khi chuyển sang gói trả phí (Starter, Growth hoặc Enterprise), phí dịch vụ được niêm yết minh bạch theo chu kỳ Tháng hoặc Năm (tiết kiệm 20%).',
        ],
        bullets: [
          'Hỗ trợ thanh toán linh hoạt qua chuyển khoản ngân hàng VietQR kèm mã đối soát tự động.',
          'Xuất Hóa đơn GTGT điện tử chuẩn Nghị định 123/2020/NĐ-CP trong vòng 24 giờ làm việc sau khi xác nhận thanh toán.',
          'Cho phép nâng cấp gói hoặc bổ sung số lượng nhân sự, chi nhánh bất cứ lúc nào và chỉ bù phần chênh lệch theo thời gian còn lại.',
        ],
      },
      {
        title: '4. Chấm dứt dịch vụ & Lưu giữ dữ liệu sau hết hạn',
        paragraphs: [
          'Khi gói dịch vụ hết hạn, KOVA gửi thông báo nhắc gia hạn trước 7 ngày và lưu giữ an toàn toàn bộ dữ liệu của doanh nghiệp thêm tối thiểu 30 ngày để khách hàng kịp gia hạn hoặc xuất tải toàn bộ dữ liệu về máy chủ nội bộ.',
        ],
      },
    ],
  },
  privacy: {
    id: 'privacy',
    tabLabel: 'Chính sách bảo mật',
    title: 'Chính sách Bảo mật & Bảo vệ Dữ liệu Cá nhân',
    subtitle:
      'Tuân thủ đầy đủ quy định về bảo vệ dữ liệu cá nhân theo Nghị định 13/2023/NĐ-CP và tiêu chuẩn an toàn thông tin cho doanh nghiệp.',
    effectiveDate: 'Cập nhật hiệu lực: Tháng 04/2026',
    icon: ShieldCheck,
    sections: [
      {
        title: '1. Nguyên tắc thu thập & Cách ly dữ liệu doanh nghiệp',
        paragraphs: [
          'KOVA chỉ thu thập các thông tin cần thiết để vận hành tài khoản và nghiệp vụ mà doanh nghiệp tự khai báo (thông tin liên hệ quản trị, danh sách nhân sự, hồ sơ khách hàng, giao dịch bán hàng và chứng từ tài chính).',
          'Mỗi không gian làm việc doanh nghiệp được cách ly chặt chẽ ở tầng xác thực và cơ sở dữ liệu; nhân sự không thuộc quyền phân công sẽ không thể truy vấn số liệu của chi nhánh hoặc phòng ban khác.',
        ],
      },
      {
        title: '2. Các lớp bảo vệ kỹ thuật đang áp dụng trên KOVA',
        paragraphs: [
          'Hệ thống bảo vệ dữ liệu xuyên suốt từ thiết bị đầu cuối đến hạ tầng lưu trữ đám mây bằng nhiều lớp kiểm soát độc lập:',
        ],
        bullets: [
          'Mã hóa đường truyền toàn bộ bằng HTTPS/TLS chuẩn hiện đại; mật khẩu tài khoản thành viên được băm một chiều có muối (scrypt) ở phía máy chủ.',
          'Hỗ trợ xác thực 2 lớp (2FA TOTP qua Google Authenticator), khóa màn hình bằng mã PIN và chế độ làm mờ số liệu doanh thu khi tiếp khách.',
          'Phiên đăng nhập lưu an toàn trong bộ nhớ ứng dụng, tự động giới hạn tần suất truy vấn (Rate Limiting) nhằm chống dò mật khẩu và tấn công tự động.',
          'Nhật ký kiểm toán (Audit Log) ghi vết đầy đủ các thao tác quan trọng (sửa giá, xóa chứng từ, thay đổi phân quyền) phục vụ kiểm tra nội bộ.',
        ],
      },
      {
        title: '3. Quyền của Chủ thể dữ liệu theo Nghị định 13/2023/NĐ-CP',
        paragraphs: [
          'Doanh nghiệp và người dùng có đầy đủ quyền được biết, quyền truy cập, quyền chỉnh sửa, quyền trích xuất bản sao dữ liệu và quyền yêu cầu xóa bỏ hoàn toàn dữ liệu khi ngừng sử dụng dịch vụ thông qua Quản trị viên hệ thống hoặc kênh hỗ trợ chính thức của KOVA.',
        ],
      },
    ],
  },
  sla: {
    id: 'sla',
    tabLabel: 'Cam kết SLA 99,9%',
    title: 'Cam kết Chất lượng Dịch vụ (SLA) & Hỗ trợ Triển khai',
    subtitle:
      'Cam kết minh bạch về độ sẵn sàng hạ tầng, thời gian phản hồi kỹ thuật và quy trình sao lưu dữ liệu cho doanh nghiệp vận hành liên tục.',
    effectiveDate: 'Cập nhật hiệu lực: Tháng 04/2026',
    icon: Server,
    sections: [
      {
        title: '1. Cam kết thời gian hoạt động (Uptime SLA 99,9%)',
        paragraphs: [
          'KOVA cam kết độ sẵn sàng hệ thống đạt tối thiểu 99,9% mỗi tháng dương lịch. Mọi lịch bảo trì nâng cấp định kỳ đều được thực hiện ngoài giờ cao điểm bán hàng (từ 01:00 đến 04:00 sáng) và thông báo trước tối thiểu 48 giờ.',
          'Ngoài ra, ứng dụng PWA của KOVA tích hợp bộ nhớ đệm ngoại tuyến giúp thu ngân POS và nhân viên thị trường tiếp tục ghi nhận thao tác khi mạng cửa hàng tạm gián đoạn.',
        ],
      },
      {
        title: '2. Thời gian phản hồi hỗ trợ kỹ thuật theo mức độ ưu tiên',
        paragraphs: [
          'Đội ngũ kỹ thuật triển khai của KOVA trực hỗ trợ qua nhóm Zalo doanh nghiệp, điện thoại và hệ thống ticket với cam kết thời gian phản hồi rõ ràng:',
        ],
        bullets: [
          'Mức độ Khẩn cấp (Gián đoạn bán hàng POS / không truy cập được hệ thống): Phản hồi trong vòng 15 phút (24/7).',
          'Mức độ Cao (Lỗi xuất hóa đơn điện tử, đồng bộ đơn hàng hoặc phân quyền): Phản hồi trong vòng 60 phút trong giờ làm việc.',
          'Mức độ Tiêu chuẩn (Hướng dẫn nghiệp vụ, đào tạo nhân sự mới, cấu hình mẫu in): Phản hồi trong vòng 4 giờ làm việc.',
        ],
      },
      {
        title: '3. Cơ chế Sao lưu & Bảo toàn dữ liệu khi nâng cấp phiên bản',
        paragraphs: [
          'Mọi bản cập nhật giao diện và tính năng mới của KOVA tuân thủ nguyên tắc tương thích ngược tuyệt đối: không ghi đè, không xóa và không làm biến đổi dữ liệu sản xuất hiện hữu của doanh nghiệp.',
          'Dữ liệu đám mây được sao lưu tự động định kỳ hằng ngày kết hợp công cụ tải bản sao lưu thủ công tức thì cho Quản trị viên.',
        ],
      },
    ],
  },
};

export const KovaLegalDocsPage: React.FC<KovaLegalDocsPageProps> = ({
  initialTab = 'terms',
  isAuthenticated,
  onOpenLanding,
  onOpenWiki,
  onOpenLogin,
  onBackToApp,
}) => {
  const [activeTab, setActiveTab] = useState<LegalDocTab>(initialTab);
  const [copiedLink, setCopiedLink] = useState(false);

  const doc = LEGAL_DOCS[activeTab];
  const DocIcon = doc.icon;

  const handleSelectTab = (tab: LegalDocTab) => {
    setActiveTab(tab);
    setCopiedLink(false);
    window.history.replaceState({}, '', `/?legal=${tab}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyUrl = () => {
    const url = `${window.location.origin}/?legal=${activeTab}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2400);
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFBFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased">
      {/* STRICT 3-ZONE TOP BAR */}
      <header className="sticky top-0 z-50 h-16 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 print:hidden">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={onOpenLanding}
            className="flex items-center gap-2.5 shrink-0 whitespace-nowrap cursor-pointer focus:outline-none"
          >
            <img
              src="/kova-logo.png"
              alt="Logo KOVA"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              KOVA
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => handleSelectTab('terms')}
              className={`whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'terms'
                  ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                  : 'hover:text-indigo-600 dark:hover:text-indigo-400'
              }`}
            >
              Điều khoản sử dụng
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('privacy')}
              className={`whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'privacy'
                  ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                  : 'hover:text-indigo-600 dark:hover:text-indigo-400'
              }`}
            >
              Chính sách bảo mật
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('sla')}
              className={`whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'sla'
                  ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                  : 'hover:text-indigo-600 dark:hover:text-indigo-400'
              }`}
            >
              Cam kết SLA 99,9%
            </button>
            <button
              type="button"
              onClick={onOpenWiki}
              className="whitespace-nowrap hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
            >
              Hướng dẫn (Wiki)
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {isAuthenticated && onBackToApp ? (
              <button
                type="button"
                onClick={onBackToApp}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                Vào hệ thống
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                Đăng nhập
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <button
            type="button"
            onClick={onOpenLanding}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại Trang giới thiệu KOVA</span>
          </button>

          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-600">Đã chép liên kết</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Chép đường dẫn</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In văn bản</span>
            </button>
          </div>
        </div>

        {/* Mobile Tab Selector */}
        <div className="md:hidden mt-5 grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 print:hidden">
          {(['terms', 'privacy', 'sla'] as LegalDocTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => handleSelectTab(tab)}
              className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === tab
                  ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {LEGAL_DOCS[tab].tabLabel}
            </button>
          ))}
        </div>

        <article className="mt-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-10 space-y-8">
          <header className="pb-6 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <DocIcon className="w-4 h-4" />
              <span>Trung tâm Pháp lý & Tuân thủ Doanh nghiệp KOVA</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              {doc.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {doc.subtitle}
            </p>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {doc.effectiveDate} · Áp dụng cho toàn bộ gói dịch vụ KOVA Starter, Growth &amp; Enterprise
            </div>
          </header>

          <div className="space-y-8">
            {doc.sections.map((section) => (
              <section key={section.title} className="space-y-3">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {section.title}
                </h2>
                {section.paragraphs.map((p) => (
                  <p
                    key={p}
                    className="text-sm sm:text-[15px] leading-relaxed text-slate-700 dark:text-slate-300"
                  >
                    {p}
                  </p>
                ))}
                {section.bullets && (
                  <ul className="space-y-2 pt-1">
                    {section.bullets.map((b) => (
                      <li
                        key={b}
                        className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
                      >
                        <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </article>
      </main>
    </div>
  );
};

export default KovaLegalDocsPage;
