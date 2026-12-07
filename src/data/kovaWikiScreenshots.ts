export type WikiScreenVariant =
  | 'auth-roles'
  | 'shortcuts-pwa'
  | 'crm-360'
  | 'crm-inbox-voip'
  | 'crm-quote-rfm'
  | 'dms-gps'
  | 'dms-b2b-route'
  | 'pos-checkout'
  | 'inventory-branches'
  | 'packing-po'
  | 'internal-okr'
  | 'internal-approvals'
  | 'hrm-qr-payroll'
  | 'finance-pnl'
  | 'finance-nd123'
  | 'service-warranty'
  | 'public-portals'
  | 'utilities-voice';

export interface WikiHotspotAnnotation {
  number: number;
  label: string;
  detail: string;
}

export interface WikiScreenshotFigure {
  variant: WikiScreenVariant;
  activeNavId:
    | 'dashboard'
    | 'leads'
    | 'inbox'
    | 'pos'
    | 'orders'
    | 'campaigns'
    | 'automation'
    | 'inventory'
    | 'tasks'
    | 'operations'
    | 'reports'
    | 'settings';
  workspaceModeLabel: 'Tất cả' | 'Bán hàng' | 'Kho' | 'Kế toán';
  windowTitle: string;
  routeBadge: string;
  caption: string;
  hotspots: WikiHotspotAnnotation[];
}

export const WIKI_SCREENSHOTS_BY_SLUG: Record<string, WikiScreenshotFigure> = {
  // 01. BẮT ĐẦU NHANH
  'khoi-tao-he-thong': {
    variant: 'auth-roles',
    activeNavId: 'settings',
    workspaceModeLabel: 'Tất cả',
    windowTitle: 'KOVA · Cài đặt → Tài khoản Thành viên & Phân quyền 3 cấp',
    routeBadge: 'Cài đặt → Tài khoản Thành viên & Phân quyền',
    caption:
      'Màn hình cấu hình tài khoản nội bộ trong KOVA: chọn nhanh chế độ hiển thị theo vai trò trên thanh bên trái, cấp tài khoản theo chi nhánh và quản lý quyền 3 cấp Quản trị viên / Quản lý / Nhân viên.',
    hotspots: [
      {
        number: 1,
        label: 'Bộ lọc giao diện 4 chế độ trên thanh bên',
        detail: 'Chuyển nhanh giữa Tất cả, Bán hàng, Kho và Kế toán để mỗi bộ phận chỉ thấy đúng phân hệ cần dùng.',
      },
      {
        number: 2,
        label: 'Thanh điều hướng 5 nhóm phân hệ KOVA',
        detail: 'Tự động ẩn phân hệ Báo cáo và giá vốn nhập đối với tài khoản Nhân viên.',
      },
      {
        number: 3,
        label: 'Danh sách Tài khoản Thành viên & Chi nhánh',
        detail: 'Quản trị viên tạo mới, khóa tạm thời, đổi vai trò hoặc gán nhân sự về từng chi nhánh cụ thể.',
      },
      {
        number: 4,
        label: 'Cấu hình VietQR & Thông tin Doanh nghiệp',
        detail: 'Nhập mã số thuế, số tài khoản ngân hàng một lần để tự động đồng bộ sang POS, Báo giá và HĐĐT.',
      },
    ],
  },
  'phim-tat-va-pwa': {
    variant: 'shortcuts-pwa',
    activeNavId: 'dashboard',
    workspaceModeLabel: 'Tất cả',
    windowTitle: 'KOVA · Phím tắt Ctrl+K, Ẩn số liệu & Cài đặt Ứng dụng PWA',
    routeBadge: 'Thanh công cụ trên cùng · Ctrl+K · PWA Ngoại tuyến',
    caption:
      'Bảng lệnh nhanh Ctrl+K kết hợp thanh công cụ bảo mật trên cùng (Ẩn số liệu, Khóa màn hình, Chốt ngày) giúp thao tác trên KOVA nhanh gấp đôi ngay cả khi mất mạng Wi-Fi.',
    hotspots: [
      {
        number: 1,
        label: 'Thanh công cụ nhanh trên cùng',
        detail: 'Chứa các nút Ẩn số liệu (làm mờ doanh thu khi tiếp khách), Khóa màn hình và Cài ứng dụng PWA.',
      },
      {
        number: 2,
        label: 'Hộp tìm kiếm & Bảng lệnh Ctrl+K',
        detail: 'Gõ tên khách, mã đơn hoặc tên phân hệ từ bất kỳ màn hình nào để mở tức thì bằng bàn phím.',
      },
      {
        number: 3,
        label: 'Chế độ Làm mờ số liệu & Khóa PIN',
        detail: 'Bật 1 chạm để che toàn bộ con số doanh thu, lợi nhuận khi chia sẻ màn hình hoặc rời khỏi bàn.',
      },
      {
        number: 4,
        label: 'Trạng thái đồng bộ Ngoại tuyến (PWA)',
        detail: 'Tự lưu tạm ghi chú và đơn hàng trên thiết bị khi mất sóng, đồng bộ tự động ngay khi có mạng.',
      },
    ],
  },

  // 02. CRM & BÁN HÀNG ĐA KÊNH
  'khach-hang-360-va-chia-so': {
    variant: 'crm-360',
    activeNavId: 'leads',
    workspaceModeLabel: 'Bán hàng',
    windowTitle: 'KOVA · Khách hàng → Phễu 360°, Lead Scoring & Chia số tự động',
    routeBadge: 'I. Bán hàng & Chăm sóc → Khách hàng',
    caption:
      'Giao diện quản trị khách hàng 360° thực tế trên KOVA: phễu cơ hội theo chặng, điểm tiềm năng (Lead Scoring), bộ công cụ gộp trùng số điện thoại và chia số tự động cho đội Sales.',
    hotspots: [
      {
        number: 1,
        label: 'Thanh công cụ Gộp trùng & Chia số tự động',
        detail: 'Phát hiện ngay số điện thoại trùng lặp và phân bổ khách mới xoay vòng công bằng cho từng nhân viên.',
      },
      {
        number: 2,
        label: 'Phễu trạng thái & Chấm điểm tiềm năng',
        detail: 'Hiển thị rõ số lượng cơ hội theo từng chặng và mức điểm 0–100 để ưu tiên gọi nhóm khách nóng trước.',
      },
      {
        number: 3,
        label: 'Thẻ khách hàng & Giá trị dự kiến (VNĐ)',
        detail: 'Nắm nhanh nguồn khách (Zalo OA, Facebook, CTV), nhân sự phụ trách và lịch chăm sóc kế tiếp.',
      },
      {
        number: 4,
        label: 'Ngăn Hồ sơ 360° & Lịch sử tương tác',
        detail: 'Tập hợp đủ lịch sử cuộc gọi, đơn đã mua, ghi chú tư vấn và nút tạo báo giá/đơn hàng trong 1 chạm.',
      },
    ],
  },
  'hop-thu-da-kenh-va-voip': {
    variant: 'crm-inbox-voip',
    activeNavId: 'inbox',
    workspaceModeLabel: 'Bán hàng',
    windowTitle: 'KOVA · Hộp thư Đa kênh Zalo/Facebook, Livestream & Tổng đài VoIP QA',
    routeBadge: 'I. Bán hàng & Chăm sóc → Hộp thư Đa kênh',
    caption:
      'Màn hình xử lý hội thoại hợp nhất của KOVA: lọc tin nhắn chưa trả lời từ Zalo OA và Facebook bên trái, trả lời kèm kịch bản mẫu ở giữa và chốt đơn + gửi mã VietQR ngay bên phải.',
    hotspots: [
      {
        number: 1,
        label: 'Bộ lọc kênh Zalo OA · Facebook · Livestream',
        detail: 'Ưu tiên hiển thị các hội thoại chưa phản hồi để rút ngắn thời gian trả lời xuống dưới 2 phút.',
      },
      {
        number: 2,
        label: 'Khung trò chuyện & Nhật ký cuộc gọi VoIP',
        detail: 'Xem liền mạch tin nhắn chat và băng ghi âm tổng đài VoIP QA ngay trong cùng một luồng khách hàng.',
      },
      {
        number: 3,
        label: 'Thư viện Kịch bản xử lý từ chối',
        detail: 'Chèn nhanh câu trả lời mẫu về giá, bảo hành hoặc chính sách đổi trả mà không phải gõ lại.',
      },
      {
        number: 4,
        label: 'Tạo đơn & Gửi mã VietQR ngay cạnh chat',
        detail: 'Lên đơn tức thì và xuất mã chuyển khoản khớp đúng số tiền gửi thẳng vào khung chat khách.',
      },
    ],
  },
  'bao-gia-ky-so-va-rfm': {
    variant: 'crm-quote-rfm',
    activeNavId: 'automation',
    workspaceModeLabel: 'Bán hàng',
    windowTitle: 'KOVA · Báo giá Ký số, Radar RFM & Hoa hồng Cộng tác viên',
    routeBadge: 'III. Tăng trưởng & Tổng đài → Tự động hóa',
    caption:
      'Tự động hóa trọn vòng đời bán hàng trên KOVA: phát hành liên kết báo giá ký số điện tử, theo dõi tệp khách RFM sắp đến kỳ tái mua và tính hoa hồng cộng tác viên minh bạch.',
    hotspots: [
      {
        number: 1,
        label: 'Danh sách Báo giá & Trạng thái Ký số',
        detail: 'Biết chính xác báo giá nào đã gửi, khách đã xem hay đã ký xác nhận để tự động chuyển thành đơn hàng.',
      },
      {
        number: 2,
        label: 'Chép liên kết gửi khách (?quote=...)',
        detail: 'Gửi link qua Zalo/Email để khách xem báo giá đẹp trên điện thoại và ký tay điện tử trực tiếp.',
      },
      {
        number: 3,
        label: 'Radar phân tích RFM & Kịch bản nhỏ giọt',
        detail: 'Tự lọc nhóm khách VIP lâu chưa quay lại, khách sắp sinh nhật để gửi voucher ưu đãi tái mua.',
      },
      {
        number: 4,
        label: 'Đối soát mã giới thiệu & Hoa hồng CTV',
        detail: 'Ghi nhận tự động doanh thu theo mã ref cộng tác viên và tổng hợp hoa hồng cuối tháng.',
      },
    ],
  },

  // 03. DMS THỊ TRƯỜNG & ĐẠI LÝ B2B
  'dms-check-in-gps': {
    variant: 'dms-gps',
    activeNavId: 'operations',
    workspaceModeLabel: 'Bán hàng',
    windowTitle: 'KOVA · Đội ngũ Bán hàng & Vận hành → DMS Check-in GPS & Kiểm kệ',
    routeBadge: 'IV. Kho vận & Điều hành → Vận hành (DMS Thị trường)',
    caption:
      'Màn hình DMS Thị trường trong KOVA: theo dõi lộ trình viếng thăm điểm bán theo tọa độ GPS thực tế, chụp ảnh trưng bày POSM có đóng dấu thời gian và lên đơn sỉ ngay tại cửa hàng.',
    hotspots: [
      {
        number: 1,
        label: 'Bản đồ lộ trình tuyến điểm bán hôm nay',
        detail: 'Hiển thị thứ tự các đại lý/cửa hàng đã ghé, đang check-in và chưa ghé trên tuyến phụ trách.',
      },
      {
        number: 2,
        label: 'Xác thực tọa độ GPS & Thời gian viếng thăm',
        detail: 'Đối chiếu sai số vị trí thực tế (mét) với tọa độ gốc của điểm bán nhằm chống chấm điểm ảo.',
      },
      {
        number: 3,
        label: 'Chụp ảnh trưng bày POSM & Quét kiểm kệ',
        detail: 'Lưu ảnh quầy kệ tại điểm bán kèm số lượng tồn thực tế từng mã hàng để phát hiện điểm sắp đứt hàng.',
      },
      {
        number: 4,
        label: 'Nút Lên đơn sỉ & Check-out điểm bán',
        detail: 'Đẩy thẳng đơn bổ sung hàng về kho tổng xử lý ngay trong lúc nhân viên đang đứng tại đại lý.',
      },
    ],
  },
  'tuyen-giao-va-dai-ly-b2b': {
    variant: 'dms-b2b-route',
    activeNavId: 'operations',
    workspaceModeLabel: 'Kho',
    windowTitle: 'KOVA · Tuyến Giao hàng, Hàng Ký gửi & Cổng Đặt sỉ Đại lý B2B',
    routeBadge: 'IV. Kho vận & Điều hành → Đại lý B2B & Tuyến giao',
    caption:
      'Quản trị đồng bộ bảng giá chiết khấu đại lý theo cấp, theo dõi hàng ký gửi đang gửi tại điểm bán và điều phối tuyến giao nhận thu hộ COD trên cùng màn hình KOVA.',
    hotspots: [
      {
        number: 1,
        label: 'Danh sách Đại lý B2B & Hạng chiết khấu',
        detail: 'Phân rõ Đại lý Cấp 1 / Cấp 2 / NPP kèm hạn mức công nợ tối đa và tỷ lệ chiết khấu tự động.',
      },
      {
        number: 2,
        label: 'Liên kết Cổng tự đặt sỉ 24/7 (?b2b=...)',
        detail: 'Gửi link riêng cho từng đại lý để chủ đại lý tự xem giá sỉ và lên đơn bất kỳ lúc nào.',
      },
      {
        number: 3,
        label: 'Bảng đối soát Hàng Ký gửi tại điểm bán',
        detail: 'Theo dõi lượng hàng đã giao ký gửi, lượng đã bán và tồn còn lại để chốt công nợ cuối kỳ.',
      },
      {
        number: 4,
        label: 'Phân tuyến giao vận & Thu hộ COD',
        detail: 'Gom đơn cùng khu vực cho tài xế giao trong ngày và đối soát tiền mặt thu hộ ngay trên hệ thống.',
      },
    ],
  },

  // 04. POS BÁN LẺ & CHUỖI KHO
  'pos-camera-va-man-hinh-phu': {
    variant: 'pos-checkout',
    activeNavId: 'pos',
    workspaceModeLabel: 'Bán hàng',
    windowTitle: 'KOVA · Bán hàng tại Quầy POS, Quét Camera & Màn hình Phụ VietQR',
    routeBadge: 'II. Bán lẻ, Đơn & Tài chính → Quầy POS',
    caption:
      'Giao diện Quầy POS 15 giây của KOVA: chọn sản phẩm hoặc quét mã vạch bằng camera điện thoại/máy tính bên trái, áp dụng tích điểm và hiển thị mã VietQR động đúng số tiền bên phải.',
    hotspots: [
      {
        number: 1,
        label: 'Ô Quét mã vạch Camera & Chọn chi nhánh xuất',
        detail: 'Quét trực tiếp bằng webcam/camera điện thoại hoặc đầu đọc mã vạch USB mà không cần cài thêm phần mềm.',
      },
      {
        number: 2,
        label: 'Lưới sản phẩm & Tồn thực tế tại quầy',
        detail: 'Hiển thị giá bán lẻ, mã SKU và số tồn còn lại tại chi nhánh đang chọn để bấm thêm giỏ trong 1 giây.',
      },
      {
        number: 3,
        label: 'Giỏ hàng, Khách thành viên & Ưu đãi',
        detail: 'Gắn số điện thoại khách để tự tính điểm thưởng, trừ ví voucher hoặc đổi trả hàng ngay tại quầy.',
      },
      {
        number: 4,
        label: 'VietQR động, Màn hình phụ & In K80',
        detail: 'Tự tạo mã chuyển khoản khớp số tiền đồng bộ sang Màn hình phụ (?display=1) và in hóa đơn nhiệt.',
      },
    ],
  },
  'da-chi-nhanh-va-luan-chuyen-kho': {
    variant: 'inventory-branches',
    activeNavId: 'inventory',
    workspaceModeLabel: 'Kho',
    windowTitle: 'KOVA · Kho & Đa chi nhánh → Luân chuyển kho, Lô hạn & Số Seri',
    routeBadge: 'IV. Kho vận & Điều hành → Kho & Đa chi nhánh',
    caption:
      'Theo dõi tồn kho tức thời trên toàn chuỗi chi nhánh trong KOVA, cảnh báo lô sắp hết hạn (FEFO), quản lý số Seri/IMEI và lập phiếu luân chuyển 2 bước giữa các kho.',
    hotspots: [
      {
        number: 1,
        label: 'Thẻ tổng hợp Tồn kho từng Chi nhánh',
        detail: 'Nhìn ngay tổng giá trị tồn và số mã sắp cạn hàng tại Kho Tổng, Chi nhánh Quận 1 và Hà Nội.',
      },
      {
        number: 2,
        label: 'Bảng tồn SKU kèm Lô hạn & Số Seri',
        detail: 'Hiển thị rõ tồn từng chi nhánh, ngày hết hạn lô gần nhất và cảnh báo đỏ những mã cận date.',
      },
      {
        number: 3,
        label: 'Tạo Phiếu luân chuyển kho 2 chiều',
        detail: 'Kho xuất tạo phiếu (Đang vận chuyển) → Kho nhận kiểm đủ hàng bấm Xác nhận nhập mới cộng tồn.',
      },
      {
        number: 4,
        label: 'Bộ lọc Kiểm kê & Hàng bán chậm',
        detail: 'Lọc nhanh mã hàng tồn lâu không luân chuyển để lên kế hoạch xả kho hoặc gom combo khuyến mãi.',
      },
    ],
  },
  'dong-goi-van-don-va-nha-cung-cap': {
    variant: 'packing-po',
    activeNavId: 'orders',
    workspaceModeLabel: 'Kho',
    windowTitle: 'KOVA · Đóng gói Vận đơn, Biên bản Bàn giao & Đơn mua NCC (PO)',
    routeBadge: 'II. Đơn hàng & IV. Kho hàng → Đóng gói & Nhà cung cấp',
    caption:
      'Chuẩn hóa quy trình xuất–nhập kho trên KOVA: kiểm đếm đóng gói đơn hàng theo mã vận đơn, in biên bản bàn giao hãng vận chuyển và quản lý đơn đặt mua Nhà cung cấp (PO).',
    hotspots: [
      {
        number: 1,
        label: 'Phiên Đóng gói & Quét xác nhận đủ kiện',
        detail: 'Nhân viên kho quét từng sản phẩm trong đơn để khóa sai sót giao thiếu hoặc nhầm mẫu.',
      },
      {
        number: 2,
        label: 'Biên bản Bàn giao hãng vận chuyển',
        detail: 'Gom toàn bộ vận đơn đã đóng trong ca thành 1 biên bản ký nhận với bưu tá GHN/GHTK/ViettelPost.',
      },
      {
        number: 3,
        label: 'Đơn đặt mua Nhà cung cấp (PO)',
        detail: 'Tạo đơn nhập hàng theo định mức tối thiểu, đối chiếu thực nhập và tự cập nhật giá vốn bình quân.',
      },
      {
        number: 4,
        label: 'Đối soát Công nợ Nhà cung cấp',
        detail: 'Theo dõi số tiền đã thanh toán và số còn nợ từng nhà cung cấp theo hạn thanh toán hợp đồng.',
      },
    ],
  },

  // 05. VẬN HÀNH NỘI BỘ & NHÂN SỰ
  'okr-du-an-va-sop': {
    variant: 'internal-okr',
    activeNavId: 'tasks',
    workspaceModeLabel: 'Tất cả',
    windowTitle: 'KOVA · Cây mục tiêu OKR, Tách việc Biên bản họp & Quy trình SOP',
    routeBadge: 'I. Lịch nhắc & IV. Vận hành → OKR, Dự án & SOP',
    caption:
      'Điều hành mục tiêu và tiến độ công việc tập trung trên KOVA: cây OKR liên kết từ công ty xuống phòng ban, công cụ tách đầu việc tự động từ biên bản họp và bộ quy trình SOP mẫu.',
    hotspots: [
      {
        number: 1,
        label: 'Khung Tách đầu việc từ Biên bản họp',
        detail: 'Dán ghi chú họp giao ban hoặc tin nhắn nhóm để KOVA tự rút trích đầu việc, người làm và hạn chót.',
      },
      {
        number: 2,
        label: 'Cây mục tiêu OKR & Thanh tiến độ thực tế',
        detail: 'Cập nhật phần trăm hoàn thành từng Kết quả then chốt (KR) gắn trực tiếp với người phụ trách.',
      },
      {
        number: 3,
        label: 'Danh sách Công việc & Lịch nhắc giọng nói',
        detail: 'Bật chế độ đọc nhắc việc bằng giọng nói tiếng Việt và đồng bộ hai chiều với Google Calendar.',
      },
      {
        number: 4,
        label: 'Thư viện Quy trình SOP lặp lại',
        detail: 'Khởi tạo ngay danh sách kiểm tra chuẩn cho nhân sự mới hoặc quy trình bàn giao dự án.',
      },
    ],
  },
  'phe-duyet-noi-bo-va-tai-san': {
    variant: 'internal-approvals',
    activeNavId: 'operations',
    workspaceModeLabel: 'Tất cả',
    windowTitle: 'KOVA · Đề xuất Phê duyệt đa cấp, Truyền thông Nội bộ & Tài sản',
    routeBadge: 'IV. Kho vận & Điều hành → Phê duyệt & Tài sản cố định',
    caption:
      'Loại bỏ đơn từ giấy trong doanh nghiệp: gửi và duyệt 1 chạm các đề nghị tạm ứng, mua sắm, nghỉ phép ngay trên KOVA kèm quản lý bàn giao và bảo trì tài sản cố định.',
    hotspots: [
      {
        number: 1,
        label: 'Nút Tạo đề xuất theo biểu mẫu chuẩn',
        detail: 'Chọn sẵn mẫu Xin nghỉ phép, Đề nghị tạm ứng, Mua sắm thiết bị hoặc Thanh toán công tác phí.',
      },
      {
        number: 2,
        label: 'Bảng Đề xuất & Duyệt 1 chạm cho Quản lý',
        detail: 'Quản lý xem chứng từ đính kèm, bấm Duyệt hoặc Từ chối (kèm lý do) ngay trên điện thoại.',
      },
      {
        number: 3,
        label: 'Bảng tin Truyền thông Nội bộ',
        detail: 'Ghim thông báo chính sách mới, lịch nghỉ lễ hoặc vinh danh cá nhân xuất sắc tới toàn công ty.',
      },
      {
        number: 4,
        label: 'Sổ Tài sản cố định & Lịch bảo trì',
        detail: 'Theo dõi máy tính, máy in POS, xe giao hàng đang bàn giao cho ai và thời hạn bảo hành.',
      },
    ],
  },
  'cham-cong-qr-va-bang-luong': {
    variant: 'hrm-qr-payroll',
    activeNavId: 'operations',
    workspaceModeLabel: 'Tất cả',
    windowTitle: 'KOVA · Chấm công mã QR động, Phân ca & Động cơ Tính lương HRM',
    routeBadge: 'IV. Kho vận & Điều hành → Chấm công QR & Bảng lương',
    caption:
      'Kiểm soát giờ công minh bạch bằng mã QR đổi mới liên tục tại cửa hàng/văn phòng, kết nối thẳng vào bảng phân ca và động cơ tính lương gồm lương cứng + phụ cấp + hoa hồng doanh số.',
    hotspots: [
      {
        number: 1,
        label: 'Mã QR Chấm công động chống quét hộ',
        detail: 'Mã QR tự làm mới định kỳ (liên kết ?checkin=...) ngăn việc chụp ảnh mã gửi cho người ở ngoài quét.',
      },
      {
        number: 2,
        label: 'Nhật ký Vào ca / Ra ca thời gian thực',
        detail: 'Ghi nhận tức thời nhân sự đúng giờ, đi muộn hay đang nghỉ phép đã duyệt theo từng chi nhánh.',
      },
      {
        number: 3,
        label: 'Lịch Phân ca làm việc theo tuần',
        detail: 'Xếp ca Sáng / Chiều / Hành chính cho thu ngân và nhân viên kho tránh chồng ca hoặc thiếu người.',
      },
      {
        number: 4,
        label: 'Tổng hợp Bảng lương & Hoa hồng tự động',
        detail: 'Tự cộng ngày công chuẩn, làm thêm giờ, hoa hồng chốt đơn và trừ tạm ứng ra phiếu lương chi tiết.',
      },
    ],
  },

  // 06. TÀI CHÍNH & THUẾ ND123
  'pnl-duyet-chi-va-quet-chung-tu': {
    variant: 'finance-pnl',
    activeNavId: 'reports',
    workspaceModeLabel: 'Kế toán',
    windowTitle: 'KOVA · Báo cáo Lãi/Lỗ P&L, Quét chứng từ Camera & Duyệt chi Quỹ',
    routeBadge: 'V. Báo cáo & Hệ thống → Báo cáo Lãi/Lỗ P&L',
    caption:
      'Trung tâm tài chính quản trị của KOVA: xem ngay Doanh thu thuần, Giá vốn, Chi phí vận hành và Lãi ròng thực tế theo tháng kèm luồng chụp hóa đơn giấy gửi duyệt chi tự động trừ sổ quỹ.',
    hotspots: [
      {
        number: 1,
        label: '4 chỉ số Tài chính P&L tức thời (VNĐ)',
        detail: 'Tự động tính Doanh thu thuần, Giá vốn hàng bán, Tổng chi phí vận hành và Lợi nhuận ròng từng kỳ.',
      },
      {
        number: 2,
        label: 'Biểu đồ Dòng tiền Thu – Chi 6 tháng',
        detail: 'So sánh trực quan tiền thực thu và thực chi qua từng tháng để chủ động cân đối ngân sách.',
      },
      {
        number: 3,
        label: 'Nút Quét chứng từ bằng Camera',
        detail: 'Chụp hóa đơn điện nước, phí ship hoặc tiếp khách để KOVA đọc tự động số tiền và ngày chứng từ.',
      },
      {
        number: 4,
        label: 'Luồng Duyệt chi & Tự động ghi Sổ quỹ',
        detail: 'Khoản chi sau khi Quản lý bấm duyệt sẽ tự động hạch toán vào Sổ quỹ tiền mặt/ngân hàng và P&L.',
      },
    ],
  },
  'hoa-don-nd123-va-cong-no': {
    variant: 'finance-nd123',
    activeNavId: 'orders',
    workspaceModeLabel: 'Kế toán',
    windowTitle: 'KOVA · Hóa đơn điện tử ND123, Đối soát VAT & Tuổi nợ 2 chiều',
    routeBadge: 'II. Đơn hàng, Giao thu & HĐĐT → Hóa đơn ND123 & Công nợ',
    caption:
      'Quản lý tập trung phát hành Hóa đơn điện tử chuẩn Nghị định 123 (ký hiệu 1C26TYY), kiểm tra trạng thái cấp mã Cơ quan Thuế và phân nhóm tuổi nợ khách hàng / đại lý.',
    hotspots: [
      {
        number: 1,
        label: 'Bộ lọc phát hành Hóa đơn điện tử ND123',
        detail: 'Chọn đơn hàng đã chốt, kiểm tra mã số thuế & tên pháp nhân và phát hành hóa đơn VAT 8% / 10%.',
      },
      {
        number: 2,
        label: 'Sổ Hóa đơn & Trạng thái cấp mã CQT',
        detail: 'Theo dõi ký hiệu mẫu số, số hóa đơn, giá trị thuế GTGT và tải bản thể hiện PDF/XML gửi khách.',
      },
      {
        number: 3,
        label: 'Phân tích Tuổi nợ quá hạn (0–30 / 31–60 / >60 ngày)',
        detail: 'Cảnh báo đỏ các đại lý hoặc khách hàng doanh nghiệp vượt hạn mức công nợ để nhắc thu hồi sớm.',
      },
      {
        number: 4,
        label: 'Đối soát biến động số dư VietQR / Ngân hàng',
        detail: 'Tự động khớp giao dịch chuyển khoản vào đúng đơn hàng và gạch nợ tức thời.',
      },
    ],
  },

  // 07. DỊCH VỤ & 10 CỔNG CÔNG KHAI
  'the-lieu-trinh-va-bao-duong': {
    variant: 'service-warranty',
    activeNavId: 'operations',
    workspaceModeLabel: 'Bán hàng',
    windowTitle: 'KOVA · Thẻ gói Liệu trình, Điều phối KTV, Bảo hành & Bảo dưỡng',
    routeBadge: 'IV. Vận hành → Dịch vụ Hậu mãi & Bảo hành',
    caption:
      'Màn hình vận hành hậu mãi trên KOVA: trừ số buổi thẻ gói liệu trình cho khách, điều phối khung giờ Kỹ thuật viên, cập nhật tiến độ phiếu bảo hành và nhắc lịch bảo dưỡng định kỳ.',
    hotspots: [
      {
        number: 1,
        label: 'Quản lý Thẻ gói Liệu trình & Số buổi còn lại',
        detail: 'Ghi nhận số buổi đã dùng, chữ ký xác nhận của khách và tự động nhắc gia hạn khi còn 1–2 buổi.',
      },
      {
        number: 2,
        label: 'Bảng Điều phối Kỹ thuật viên theo khung giờ',
        detail: 'Phân bổ lịch hẹn cho từng KTV không bị trùng giờ và theo dõi hiệu suất phục vụ trong ngày.',
      },
      {
        number: 3,
        label: 'Phiếu Bảo hành / Sửa chữa 4 chặng',
        detail: 'Cập nhật Tiếp nhận → Kiểm tra → Đang sửa → Sẵn sàng trả máy đồng bộ thẳng ra cổng tra cứu khách.',
      },
      {
        number: 4,
        label: 'Lịch nhắc Bảo dưỡng định kỳ tự động',
        detail: 'Tự tạo lịch nhắc gọi khách sau 30 / 90 / 180 ngày mua thiết bị hoặc sử dụng dịch vụ.',
      },
    ],
  },
  'muoi-cong-cong-khai': {
    variant: 'public-portals',
    activeNavId: 'campaigns',
    workspaceModeLabel: 'Bán hàng',
    windowTitle: 'KOVA · Trung tâm Chia sẻ 10 Cổng Trực tuyến Công khai',
    routeBadge: 'Liên kết công khai (?public, ?book, ?quote, ?portal, ?b2b, ?repair...)',
    caption:
      'Toàn bộ 10 cổng tương tác công khai của KOVA dùng chung 1 cơ sở dữ liệu: sao chép liên kết gửi qua Zalo/Facebook hoặc in mã QR tại quầy để khách hàng và đại lý tự thao tác 24/7.',
    hotspots: [
      {
        number: 1,
        label: 'Nhóm Cổng Bán hàng & Đặt lịch (?public, ?book, ?b2b)',
        detail: 'Khách lẻ đặt hàng nhanh, đặt lịch hẹn trực tuyến và Đại lý B2B tự lên đơn sỉ theo bảng giá riêng.',
      },
      {
        number: 2,
        label: 'Nhóm Cổng Ký số & Tài liệu (?quote, ?econtract, ?doc)',
        detail: 'Gửi báo giá ký tay điện tử, hợp đồng số và hồ sơ bán hàng theo dõi được lượt mở xem.',
      },
      {
        number: 3,
        label: 'Nhóm Cổng Hậu mãi & Chăm sóc (?portal, ?repair, ?rate)',
        detail: 'Khách tự tra điểm thưởng, tiến độ bảo hành và gửi đánh giá CSAT sau khi nhận hàng.',
      },
      {
        number: 4,
        label: 'Gắn mã Cộng tác viên (?ref=...) & Sao chép 1 chạm',
        detail: 'Bấm sao chép liên kết hoặc tạo mã QR in ngay tại quầy thu ngân và danh thiếp điện tử e-Card.',
      },
    ],
  },

  // 08. TIỆN ÍCH THỰC CHIẾN & BẢO MẬT
  'giong-noi-war-room-va-sao-luu': {
    variant: 'utilities-voice',
    activeNavId: 'dashboard',
    workspaceModeLabel: 'Tất cả',
    windowTitle: 'KOVA · Tạo đơn Giọng nói, Chốt ngày, TV War-Room & Sao lưu',
    routeBadge: 'Thanh tiện ích nhanh · Giọng nói · War-Room · Sao lưu',
    caption:
      'Bộ tiện ích tăng tốc vận hành hằng ngày trên KOVA: đọc giọng nói tiếng Việt để tạo đơn/lịch nhắc tự động, xem báo cáo Chốt ngày cuối ca, bật bảng xếp hạng TV War-Room và sao lưu dữ liệu an toàn.',
    hotspots: [
      {
        number: 1,
        label: 'Tạo đơn & Ghi chú bằng Giọng nói tiếng Việt',
        detail: 'Đọc tự nhiên tên khách, số điện thoại và mặt hàng — KOVA tự tách trường điền sẵn vào phiếu đơn.',
      },
      {
        number: 2,
        label: 'Bản tóm tắt Chốt ngày cuối ca',
        detail: 'Tổng hợp nhanh doanh thu trong ngày, số đơn mới, tỷ lệ hoàn thành công việc và tồn quỹ tiền mặt.',
      },
      {
        number: 3,
        label: 'Chế độ trình chiếu TV War-Room',
        detail: 'Hiển thị bảng xếp hạng doanh số đội Sales và KPI tiến độ tháng toàn màn hình cho văn phòng.',
      },
      {
        number: 4,
        label: 'Sao lưu dữ liệu & Nhật ký Kiểm toán',
        detail: 'Xuất file sao lưu dữ liệu định kỳ và tra cứu lịch sử thao tác theo từng tài khoản nhân sự.',
      },
    ],
  },
};
