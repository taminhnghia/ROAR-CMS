import React from 'react';
import {
  ArrowUpRight,
  Barcode,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  GitBranch,
  MapPin,
  MessageSquare,
  QrCode,
  Sparkles,
  Target,
  Truck,
} from 'lucide-react';

export type PreviewSuiteKey = 'crm' | 'dms' | 'workspace' | 'posFinance';

interface KovaSuiteLivePreviewProps {
  suite: PreviewSuiteKey;
}

export const KovaSuiteLivePreview: React.FC<KovaSuiteLivePreviewProps> = ({ suite }) => {
  const windowTitleMap: Record<PreviewSuiteKey, string> = {
    crm: 'KOVA CRM · Phễu bán hàng, Chia số tự động & Đa kênh (chuẩn Getfly)',
    dms: 'KOVA DMS · Tuyến bán hàng GPS, Viếng thăm NPP & Kiểm kệ (chuẩn Mobiwork)',
    workspace: 'KOVA Nội bộ · OKR, Dự án, Phê duyệt Request & HRM (chuẩn Base)',
    posFinance: 'KOVA POS & Tài chính · Quầy Camera, Đa chi nhánh & HĐĐT ND123',
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
      {/* Window chrome */}
      <div className="h-10 px-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400 truncate">
          {windowTitleMap[suite]}
        </span>
        <span className="text-[11px] font-mono-num tabular-nums text-indigo-600 dark:text-indigo-400 font-semibold shrink-0">
          Đồng bộ tức thời
        </span>
      </div>

      {/* Suite-specific realistic UI preview */}
      <div className="p-5 sm:p-6">
        {suite === 'crm' && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Số mới chia tự động</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  64 khách
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Chống trùng · Chia đều 8 Sales
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Phễu báo giá ký số</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  218,5 tr
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  14 cơ hội giai đoạn chốt
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Tỷ lệ giữ chân RFM</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  41,6%
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Kịch bản chăm sóc tự động
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Luồng chăm sóc & Chốt đơn đa kênh</span>
                <span>Điểm tiềm năng · Kênh</span>
              </div>
              {[
                {
                  customer: 'Chị Phạm Thanh Huyền · Thẩm mỹ Hương Sen',
                  stage: 'Đã ký báo giá online · Tự tạo mã VietQR thanh toán',
                  value: '36.800.000đ',
                  meta: '92 điểm · Zalo OA',
                  accent: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  customer: 'Anh Đỗ Quang Hải · Công ty Minh Khôi',
                  stage: 'Ghi âm VoIP 04:12 · Đã gán kịch bản chăm sóc ngày 3',
                  value: '54.200.000đ',
                  meta: '86 điểm · Tổng đài VoIP',
                  accent: 'text-indigo-600 dark:text-indigo-400',
                },
                {
                  customer: 'Nhóm 18 khách VIP sắp đến chu kỳ tái mua (RFM)',
                  stage: 'Automation gửi ưu đãi sinh nhật & nhắc lịch gọi lại',
                  value: 'Ước tính 85 tr',
                  meta: 'Tự động hóa · Opt-in Drip',
                  accent: 'text-slate-700 dark:text-slate-300',
                },
              ].map((row) => (
                <div
                  key={row.customer}
                  className="p-3.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {row.customer}
                      </span>
                    </div>
                    <div className={`mt-1 text-xs font-medium ${row.accent}`}>{row.stage}</div>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <div className="font-mono-num tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                      {row.value}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.meta}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Tích hợp sẵn chia số theo đội, chống trùng khách, VoIP QA & dự báo hoa hồng
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </div>
          </div>
        )}

        {suite === 'dms' && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Viếng thăm GPS hôm nay</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  112 / 120
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Độ phủ tuyến đạt 93,3%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Đơn sỉ đặt tại điểm bán</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  346,8 tr
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  38 đại lý & cửa hàng tạp hóa
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Chụp trưng bày & Tồn kệ</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  98 ảnh
                </div>
                <div className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                  6 điểm báo sắp đứt hàng
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Nhật ký Sales thị trường & Tuyến giao NPP theo thời gian thực</span>
                <span>Tọa độ · Kết quả</span>
              </div>
              {[
                {
                  icon: MapPin,
                  title: 'NVKD Trần Quốc Bảo · NPP Hoàng Gia (Quận Tân Bình)',
                  detail: 'Check-in GPS 09:14 (lệch 12m) · Đã chụp 3 ảnh kệ trưng bày & kiểm tồn lô',
                  rightTop: '42.500.000đ',
                  rightSub: 'Lên đơn sỉ cấp 1',
                  rightCls: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  icon: Truck,
                  title: 'Tuyến giao hàng Miền Đông #T04 · 14 điểm đại lý',
                  detail: 'Đã giao 11/14 điểm · Đối soát hàng ký gửi & thu tiền mặt COD tại điểm bán',
                  rightTop: '78,6% lộ trình',
                  rightSub: 'Đang giao điểm #12',
                  rightCls: 'text-indigo-600 dark:text-indigo-400',
                },
                {
                  icon: CheckCircle2,
                  title: 'Cổng B2B Tự đặt hàng · Đại lý Phương Nam (Cần Thơ)',
                  detail: 'Tự đặt đơn ngoài giờ theo bảng giá chiết khấu 18% · Kiểm tra hạn mức công nợ đạt',
                  rightTop: '68.000.000đ',
                  rightSub: 'Chờ kho tổng xuất',
                  rightCls: 'text-slate-700 dark:text-slate-300',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-3.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {item.detail}
                        </div>
                      </div>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <div className="font-mono-num tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                        {item.rightTop}
                      </div>
                      <div className={`text-[11px] font-semibold ${item.rightCls}`}>{item.rightSub}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {suite === 'workspace' && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Tiến độ OKR Quý này</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  78,4%
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  4 phòng ban · 16 KR
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Đề xuất & Phê duyệt</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  5 phiếu chờ
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Duyệt trung bình 18 phút
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Chấm công QR & Nhân sự</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  46 / 48
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  2 nghỉ phép đã duyệt
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  icon: Target,
                  title: 'OKR Công ty · Mở rộng 150 điểm đại lý mới tại khu vực phía Nam',
                  detail: 'Phòng Kinh doanh & DMS · Tự cập nhật số liệu thực đạt từ đơn hàng',
                  rightTop: '82% đạt mục tiêu',
                  rightSub: 'Đúng tiến độ',
                  rightCls: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  icon: ClipboardCheck,
                  title: 'Đề xuất Phê duyệt #RQ-408 · Tạm ứng chi phí hội nghị khách hàng',
                  detail: 'Trưởng phòng Marketing gửi → Kế toán trưởng đã duyệt → Chờ Giám đốc ký',
                  rightTop: '15.000.000đ',
                  rightSub: 'Duyệt 1 chạm',
                  rightCls: 'text-amber-600 dark:text-amber-400',
                },
                {
                  icon: GitBranch,
                  title: 'Dự án Ra mắt bộ sản phẩm Q3 (Wework) & Quy trình SOP Nhập kho',
                  detail: '24/28 đầu việc hoàn thành · Tự tách 6 việc mới từ biên bản họp sáng thứ Hai',
                  rightTop: '85,7% xong',
                  rightSub: '0 việc quá hạn',
                  rightCls: 'text-indigo-600 dark:text-indigo-400',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-3.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {item.detail}
                        </div>
                      </div>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <div className="font-mono-num tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                        {item.rightTop}
                      </div>
                      <div className={`text-[11px] font-semibold ${item.rightCls}`}>{item.rightSub}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Gồm đầy đủ OKR, Dự án, Đề xuất phê duyệt, SOP, Truyền thông nội bộ, Tài sản & Bảng lương
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </div>
          </div>
        )}

        {suite === 'posFinance' && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Doanh thu toàn chuỗi</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  1,84 tỷ
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Biên lãi ròng 26,8%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Hóa đơn ND123</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  312 số
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Đã ký & gửi CQT tự động
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Tồn 5 chi nhánh</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  6.836 SP
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  3 phiếu luân chuyển kho
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Barcode className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    Quét Camera POS · #KV-8841
                  </span>
                  <span className="font-mono-num tabular-nums text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    15 giây/đơn
                  </span>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-700 dark:text-slate-200">
                    <span>Tinh chất phục hồi 50ml × 2</span>
                    <span className="font-mono-num tabular-nums font-semibold">1.780.000đ</span>
                  </div>
                  <div className="flex justify-between text-slate-700 dark:text-slate-200">
                    <span>Thẻ liệu trình 10 buổi (Trừ tự động)</span>
                    <span className="font-mono-num tabular-nums font-semibold">4.500.000đ</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between font-bold text-slate-900 dark:text-white">
                    <span>Thanh toán VietQR</span>
                    <span className="font-mono-num tabular-nums text-indigo-600 dark:text-indigo-400">
                      6.280.000đ
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <FileCheck2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    HĐĐT ND123 & Quỹ tiền mặt
                  </span>
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    Đã đối soát
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Tự động kết nối đơn bán sang hóa đơn VAT 8%/10%, đối soát sao kê ngân hàng và duyệt chi chứng từ tiền mặt trong 1 chạm.
                </div>
                <div className="pt-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">
                    Công nợ 2 chiều & Lãi lỗ P&L
                  </span>
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    Cập nhật theo phút
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
