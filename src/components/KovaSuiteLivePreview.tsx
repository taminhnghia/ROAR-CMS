import React from 'react';
import {
  Activity,
  ArrowUpRight,
  Barcode,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  GitBranch,
  Globe,
  MapPin,
  MessageSquare,
  QrCode,
  Receipt,
  ShieldCheck,
  Sparkles,
  Store,
  Target,
  Truck,
  Wallet,
  Workflow,
  Wrench,
} from 'lucide-react';

export type PreviewSuiteKey =
  | 'crm'
  | 'dms'
  | 'workspace'
  | 'posSupply'
  | 'financeTax'
  | 'servicePortals'
  | 'erpEnterprise';

interface KovaSuiteLivePreviewProps {
  suite: PreviewSuiteKey;
}

export const KovaSuiteLivePreview: React.FC<KovaSuiteLivePreviewProps> = ({ suite }) => {
  const windowTitleMap: Record<PreviewSuiteKey, string> = {
    crm: 'KOVA · CRM 360°, Chia số tự động, VoIP & Automation Bán hàng',
    dms: 'KOVA · DMS Tuyến thị trường GPS, Kiểm kệ & Hệ thống Đại lý B2B',
    workspace: 'KOVA · OKR, Dự án, Phê duyệt đa cấp, SOP & Bảng lương HRM',
    posSupply: 'KOVA · POS Camera, Kho Đa chi nhánh, Đóng gói & Chuỗi cung ứng',
    financeTax: 'KOVA · Báo cáo P&L, Duyệt chi chứng từ, Công nợ & HĐĐT ND123',
    servicePortals: 'KOVA · Thẻ liệu trình, Bảo hành, Điều phối KTV & 10 Cổng Công khai',
    erpEnterprise: 'KOVA · ERP Doanh nghiệp, Kiểm soát 360°, Dự báo What-If & Lưu đồ Quy trình',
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
                  Chống trùng · Chia 8 Sales
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Phễu báo giá ký số</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  218,5 tr
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  14 cơ hội đang chốt
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Tỷ lệ tái mua RFM</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  41,6%
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  ROAS quảng cáo 5,4×
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span>Luồng chăm sóc, VoIP QA & Chốt đơn đa kênh</span>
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
                  customer: '18 khách VIP sắp đến chu kỳ tái mua (Radar RFM)',
                  stage: 'Tự động gửi voucher sinh nhật, tích điểm & nhắc gọi lại',
                  value: 'Ước tính 85 tr',
                  meta: 'Nuôi dưỡng tự động',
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
                Gồm đấu trường luyện tư vấn, đo hiệu quả quảng cáo, hoa hồng CTV & tạo ảnh voucher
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
                  38 đại lý & cửa hàng
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Ảnh trưng bày & Quét kệ</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  98 ảnh
                </div>
                <div className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                  6 điểm báo sắp đứt hàng
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  icon: MapPin,
                  title: 'NVKD Trần Quốc Bảo · NPP Hoàng Gia (Quận Tân Bình)',
                  detail: 'Check-in GPS 09:14 (lệch 12m) · Chụp 3 ảnh kệ trưng bày & quét tồn lô',
                  rightTop: '42.500.000đ',
                  rightSub: 'Đơn sỉ chiết khấu cấp 1',
                  rightCls: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  icon: Truck,
                  title: 'Tuyến giao hàng Miền Đông #T04 · 14 điểm đại lý',
                  detail: 'Đã giao 11/14 điểm · Đối soát hàng ký gửi & thu hộ tiền mặt tại điểm bán',
                  rightTop: '78,6% lộ trình',
                  rightSub: 'Đang giao điểm #12',
                  rightCls: 'text-indigo-600 dark:text-indigo-400',
                },
                {
                  icon: CheckCircle2,
                  title: 'Cổng B2B Tự đặt hàng · Đại lý Phương Nam (Cần Thơ)',
                  detail: 'Đặt đơn ngoài giờ theo bảng giá sỉ riêng · Tự kiểm tra hạn mức công nợ',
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
                        <div className="text-xs text-slate-500 dark:text-slate-400">{item.detail}</div>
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
                  4 phòng ban · 16 mục tiêu
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Đề xuất chờ duyệt</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  5 phiếu
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Duyệt trung bình 18 phút
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Chấm công QR hôm nay</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  46 / 48
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  2 đơn phép đã duyệt
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  icon: Target,
                  title: 'Cây mục tiêu OKR · Mở rộng 150 điểm đại lý mới khu vực phía Nam',
                  detail: 'Tự động cập nhật tỷ lệ hoàn thành từ doanh số và đơn hàng thực tế',
                  rightTop: '82% đạt mục tiêu',
                  rightSub: 'Đúng tiến độ',
                  rightCls: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  icon: ClipboardCheck,
                  title: 'Phiếu đề xuất #DX-408 · Tạm ứng chi phí hội nghị khách hàng',
                  detail: 'Trưởng phòng gửi → Kế toán trưởng đã duyệt → Chờ Giám đốc phê duyệt',
                  rightTop: '15.000.000đ',
                  rightSub: 'Phê duyệt 1 chạm',
                  rightCls: 'text-amber-600 dark:text-amber-400',
                },
                {
                  icon: GitBranch,
                  title: 'Dự án Ra mắt bộ sản phẩm Q3 & Quy trình chuẩn hóa SOP Nhập kho',
                  detail: '24/28 đầu việc hoàn thành · Tự tách 6 đầu việc từ biên bản họp giao ban',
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
                        <div className="text-xs text-slate-500 dark:text-slate-400">{item.detail}</div>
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
                Tích hợp truyền thông nội bộ, quản lý tài sản, bảng lương, nhật ký kiểm toán & sao lưu
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </div>
          </div>
        )}

        {suite === 'posSupply' && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              {[
                { name: 'CN Quận 1 (HCM)', rev: '64,2 tr', stock: '1.284 SP' },
                { name: 'CN Cầu Giấy (HN)', rev: '51,8 tr', stock: '942 SP' },
                { name: 'Kho Tổng Bình Dương', rev: '3 phiếu chuyển', stock: '4.610 SP' },
              ].map((b) => (
                <div key={b.name}>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{b.name}</div>
                  <div className="mt-0.5 font-display font-mono-num tabular-nums text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    {b.rev}
                  </div>
                  <div className="text-[11px] font-mono-num tabular-nums text-indigo-600 dark:text-indigo-400 font-medium">
                    Tồn {b.stock}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Barcode className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    Quầy POS Camera · #KV-8841
                  </span>
                  <span className="font-mono-num tabular-nums text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    15 giây/đơn
                  </span>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-700 dark:text-slate-200">
                    <span>Combo Chăm sóc Da (Lô HSD 11/27)</span>
                    <span className="font-mono-num tabular-nums font-semibold">1.780.000đ</span>
                  </div>
                  <div className="flex justify-between text-slate-700 dark:text-slate-200">
                    <span>Máy soi da (Seri #SN924)</span>
                    <span className="font-mono-num tabular-nums font-semibold">3.450.000đ</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between font-bold text-slate-900 dark:text-white">
                    <span>Màn hình phụ VietQR</span>
                    <span className="font-mono-num tabular-nums text-indigo-600 dark:text-indigo-400">
                      5.230.000đ
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Store className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    Đóng gói & Luân chuyển kho
                  </span>
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    Khớp 100%
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Biên bản bàn giao 42 vận đơn hôm nay · Dự báo 3 mã sắp hết hàng trong 7 ngày tới & 4 mã tồn chậm cần xả combo.
                </div>
                <div className="pt-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">In tem mã vạch & Đơn nhập PO</span>
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">Tạo đơn nhập</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {suite === 'financeTax' && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Doanh thu tháng này</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  1,84 tỷ
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Đã thu thực 94,6%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Biên lợi nhuận ròng</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  26,8%
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Sau giá vốn & quảng cáo
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Hóa đơn ND123</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  312 số
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Đã ký & đối soát VAT
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  icon: FileCheck2,
                  title: 'HĐĐT #0000312 · Công ty TNHH An Thịnh',
                  meta: 'Thuế suất 8% · Xuất thẳng từ đơn bán & tự đối soát sao kê ngân hàng',
                  amount: '48.600.000đ',
                  status: 'Đã cấp mã CQT',
                  statusCls: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  icon: Wallet,
                  title: 'Duyệt chi quỹ tiền mặt · Phí vận chuyển lô Hà Nội',
                  meta: 'Quét ảnh hóa đơn bằng camera tự trích số tiền · Chờ quản lý duyệt',
                  amount: '2.350.000đ',
                  status: 'Chờ duyệt 1 chạm',
                  statusCls: 'text-amber-600 dark:text-amber-400',
                },
                {
                  icon: Receipt,
                  title: 'Báo cáo tuổi nợ 2 chiều & Hợp đồng tái gia hạn định kỳ',
                  meta: '4 đối tác đến hạn thanh toán tuần này · Tự tạo bảng sao kê công nợ',
                  amount: '96.400.000đ',
                  status: 'Đang theo dõi',
                  statusCls: 'text-indigo-600 dark:text-indigo-400',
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
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.meta}
                        </div>
                      </div>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <div className="font-mono-num tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                        {item.amount}
                      </div>
                      <div className={`text-[11px] font-semibold ${item.statusCls}`}>{item.status}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {suite === 'servicePortals' && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Thẻ gói đang hoạt động</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  164 thẻ
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tự trừ buổi khi check-in
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Cổng công khai online</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  10 cổng
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Không cần khách cài app
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Điểm hài lòng CSAT</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  4,9 / 5
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Khảo sát tự động sau mua
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  icon: CalendarClock,
                  title: 'Điều phối Phòng VIP 02 · KTV Trần Bảo Ngọc (09:30 — 11:00)',
                  detail: 'Khách: Chị Lê Phương Anh · Thẻ gói Chăm sóc chuyên sâu (Buổi 6/10)',
                  rightTop: 'Đang phục vụ',
                  rightCls: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  icon: Wrench,
                  title: 'Phiếu sửa chữa #RP-2409 & Lịch nhắc bảo dưỡng định kỳ 90 ngày',
                  detail: 'Khách quét mã tra cứu trực tiếp tiến độ sửa chữa & hạn bảo hành theo số Seri',
                  rightTop: 'Đã hoàn tất',
                  rightCls: 'text-indigo-600 dark:text-indigo-400',
                },
                {
                  icon: Globe,
                  title: 'Bộ 10 cổng công khai: Đặt lịch, Tra cứu đơn, Ký báo giá, Cổng sỉ B2B',
                  detail: 'Gửi thẳng link qua Zalo để khách tự thao tác 24/7 và đồng bộ về KOVA tức thì',
                  rightTop: 'Hoạt động 24/7',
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
                        <div className="text-xs text-slate-500 dark:text-slate-400">{item.detail}</div>
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${item.rightCls}`}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {item.rightTop}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {suite === 'erpEnterprise' && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Kiểm soát chéo 360°</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  8 / 8 khớp
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Sổ cái TT200 · Kho · Quỹ
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Dự báo 90 ngày What-If</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                  +1,42 tỷ
                </div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Dòng tiền ròng dự kiến
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Phê duyệt đa cấp</div>
                <div className="mt-0.5 font-display font-mono-num tabular-nums text-xl font-extrabold text-slate-900 dark:text-white">
                  1–3 cấp
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Vòng lặp Điều chỉnh tại chỗ
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  icon: Activity,
                  title: 'Ma trận Kiểm soát 360° & Biểu đồ BI (AR/AP, FEFO, Doanh thu — Biên lãi)',
                  detail: 'Tự động đối chiếu chéo doanh thu, giá vốn, phân bổ chi phí, quỹ tiền & xuất báo cáo Excel 1 chạm',
                  rightTop: '0 sai lệch',
                  rightCls: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  icon: Workflow,
                  title: '4 Lưu đồ Quy trình Tương tác (O2C · P2P · Phê duyệt · Khóa sổ Kế toán)',
                  detail: 'Nhấp trực tiếp từng bước trên lưu đồ để soi điểm nghẽn chứng từ, công nợ quá hạn & hàng sắp hết',
                  rightTop: '4 lưu đồ sống',
                  rightCls: 'text-indigo-600 dark:text-indigo-400',
                },
                {
                  icon: ShieldCheck,
                  title: 'Trình dựng Luồng Duyệt 1–3 cấp, MRP/BOM, QC, Landed Cost & Chặn Rủi ro',
                  detail: 'Yêu cầu Điều chỉnh trực tiếp không hủy phiếu, chặn xuất âm/vượt hạn mức nợ & khóa sổ kỳ TT200',
                  rightTop: 'Chuẩn Quản trị',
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
                        <div className="text-xs text-slate-500 dark:text-slate-400">{item.detail}</div>
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${item.rightCls}`}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {item.rightTop}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
