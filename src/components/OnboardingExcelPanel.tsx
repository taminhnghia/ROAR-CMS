import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Circle,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { Language } from '../types';
import { memberAuthFetch } from '../utils/memberAuth';

type ImportEntity = 'products' | 'customers' | 'b2b_partners';

interface OnboardingState {
  completedSteps: Record<string, boolean>;
  lastImportSummary?: {
    entity: ImportEntity;
    imported: number;
    updated: number;
    skipped: number;
    at: string;
  };
  updatedAt: string;
}

interface OnboardingResponse {
  state: OnboardingState;
  autoSignals: {
    companyConfigured: boolean;
    dataImported: boolean;
    teamInvited: boolean;
    printCustomized: boolean;
    alertsConfigured: boolean;
  };
  counts: {
    activeMembers: number;
    inventoryCount: number;
    partnerCount: number;
  };
}

interface OnboardingExcelPanelProps {
  lang: Language;
  onJumpTab?: (tab: 'print' | 'alerts' | 'tenants') => void;
}

const ENTITY_META: Record<
  ImportEntity,
  {
    label: string;
    fileName: string;
    sheetName: string;
    columns: { key: string; header: string }[];
    sampleRows: Record<string, string | number>[];
  }
> = {
  products: {
    label: 'Sản phẩm & Tồn kho',
    fileName: 'KOVA_Mau_Nhap_San_Pham.xlsx',
    sheetName: 'SanPham',
    columns: [
      { key: 'sku', header: 'Ma_SKU' },
      { key: 'name', header: 'Ten_San_Pham' },
      { key: 'category', header: 'Danh_Muc' },
      { key: 'unit', header: 'Don_Vi' },
      { key: 'costPrice', header: 'Gia_Von' },
      { key: 'salePrice', header: 'Gia_Ban' },
      { key: 'stock', header: 'Ton_Kho' },
      { key: 'lowStockThreshold', header: 'Nguong_Canh_Bao' },
    ],
    sampleRows: [
      {
        Ma_SKU: 'KV-SP001',
        Ten_San_Pham: 'Sữa rửa mặt dịu nhẹ 150ml',
        Danh_Muc: 'Chăm sóc da',
        Don_Vi: 'Tuýp',
        Gia_Von: 145000,
        Gia_Ban: 245000,
        Ton_Kho: 48,
        Nguong_Canh_Bao: 10,
      },
      {
        Ma_SKU: 'KV-SP002',
        Ten_San_Pham: 'Serum dưỡng ẩm phục hồi 30ml',
        Danh_Muc: 'Chăm sóc da',
        Don_Vi: 'Chai',
        Gia_Von: 290000,
        Gia_Ban: 490000,
        Ton_Kho: 25,
        Nguong_Canh_Bao: 5,
      },
    ],
  },
  customers: {
    label: 'Khách hàng thân thiết',
    fileName: 'KOVA_Mau_Nhap_Khach_Hang.xlsx',
    sheetName: 'KhachHang',
    columns: [
      { key: 'fullName', header: 'Ho_Va_Ten' },
      { key: 'phone', header: 'So_Dien_Thoai' },
      { key: 'tier', header: 'Hang_Thanh_Vien' },
      { key: 'points', header: 'Diem_Tich_Luy' },
      { key: 'totalSpentVnd', header: 'Tong_Chi_Tieu' },
    ],
    sampleRows: [
      {
        Ho_Va_Ten: 'Nguyễn Minh Anh',
        So_Dien_Thoai: '0909123456',
        Hang_Thanh_Vien: 'gold',
        Diem_Tich_Luy: 2450,
        Tong_Chi_Tieu: 24500000,
      },
      {
        Ho_Va_Ten: 'Trần Quốc Bảo',
        So_Dien_Thoai: '0918654321',
        Hang_Thanh_Vien: 'silver',
        Diem_Tich_Luy: 820,
        Tong_Chi_Tieu: 8200000,
      },
    ],
  },
  b2b_partners: {
    label: 'Đại lý / Đối tác B2B',
    fileName: 'KOVA_Mau_Nhap_Dai_Ly_B2B.xlsx',
    sheetName: 'DaiLyB2B',
    columns: [
      { key: 'code', header: 'Ma_Dai_Ly' },
      { key: 'companyName', header: 'Ten_Cong_Ty' },
      { key: 'contactName', header: 'Nguoi_Lien_He' },
      { key: 'phone', header: 'So_Dien_Thoai' },
      { key: 'email', header: 'Email' },
      { key: 'taxCode', header: 'Ma_So_Thue' },
      { key: 'address', header: 'Dia_Chi' },
      { key: 'tier', header: 'Hang_Dai_Ly' },
      { key: 'discountPct', header: 'Chiet_Khau_PT' },
      { key: 'creditLimitVnd', header: 'Han_Muc_Cong_No' },
    ],
    sampleRows: [
      {
        Ma_Dai_Ly: 'DL-SG01',
        Ten_Cong_Ty: 'Công ty TNHH Phân phối Minh Phát',
        Nguoi_Lien_He: 'Lê Hoàng Nam',
        So_Dien_Thoai: '0903888999',
        Email: 'nam.le@minhphat.vn',
        Ma_So_Thue: '0314567890',
        Dia_Chi: '45 Điện Biên Phủ, Quận 3, TP.HCM',
        Hang_Dai_Ly: 'platinum',
        Chiet_Khau_PT: 18,
        Han_Muc_Cong_No: 200000000,
      },
    ],
  },
};

function normalizeRowForEntity(
  entity: ImportEntity,
  raw: Record<string, unknown>
): Record<string, unknown> {
  const lowerMap: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    lowerMap[k.trim().toLowerCase()] = v;
  }
  const pick = (...keys: string[]): unknown => {
    for (const k of keys) {
      const val = lowerMap[k.toLowerCase()];
      if (val !== undefined && val !== null && String(val).trim() !== '') return val;
    }
    return '';
  };

  if (entity === 'products') {
    return {
      sku: pick('ma_sku', 'sku', 'mã sku', 'ma hang', 'mã hàng'),
      name: pick('ten_san_pham', 'name', 'tên sản phẩm', 'ten hang', 'tên hàng'),
      category: pick('danh_muc', 'category', 'danh mục', 'nhóm hàng') || 'Hàng hóa chung',
      unit: pick('don_vi', 'unit', 'đơn vị', 'dvt') || 'Cái',
      costPrice: Number(pick('gia_von', 'costprice', 'giá vốn')) || 0,
      salePrice: Number(pick('gia_ban', 'saleprice', 'giá bán')) || 0,
      stock: Number(pick('ton_kho', 'stock', 'tồn kho')) || 0,
      lowStockThreshold: Number(pick('nguong_canh_bao', 'lowstockthreshold', 'ngưỡng cảnh báo')) || 5,
    };
  }

  if (entity === 'customers') {
    return {
      fullName: pick('ho_va_ten', 'fullname', 'họ và tên', 'ten khach hang', 'tên khách hàng'),
      phone: String(pick('so_dien_thoai', 'phone', 'số điện thoại', 'sdt') || ''),
      tier: String(pick('hang_thanh_vien', 'tier', 'hạng thành viên') || 'bronze'),
      points: Number(pick('diem_tich_luy', 'points', 'điểm tích lũy')) || 0,
      totalSpentVnd: Number(pick('tong_chi_tieu', 'totalspentvnd', 'tổng chi tiêu')) || 0,
    };
  }

  return {
    code: pick('ma_dai_ly', 'code', 'mã đại lý'),
    companyName: pick('ten_cong_ty', 'companyname', 'tên công ty', 'ten dai ly'),
    contactName: pick('nguoi_lien_he', 'contactname', 'người liên hệ'),
    phone: String(pick('so_dien_thoai', 'phone', 'số điện thoại', 'sdt') || ''),
    email: pick('email'),
    taxCode: String(pick('ma_so_thue', 'taxcode', 'mã số thuế', 'mst') || ''),
    address: pick('dia_chi', 'address', 'địa chỉ'),
    tier: String(pick('hang_dai_ly', 'tier', 'hạng đại lý') || 'gold'),
    discountPct: Number(pick('chiet_khau_pt', 'discountpct', 'chiết khấu')) || 12,
    creditLimitVnd: Number(pick('han_muc_cong_no', 'creditlimitvnd', 'hạn mức công nợ')) || 50000000,
  };
}

export const OnboardingExcelPanel: React.FC<OnboardingExcelPanelProps> = ({
  lang,
  onJumpTab,
}) => {
  const [data, setData] = useState<OnboardingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingStep, setSavingStep] = useState<string | null>(null);

  const [entity, setEntity] = useState<ImportEntity>('products');
  const [parsedRows, setParsedRows] = useState<Record<string, unknown>[]>([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadOnboarding = useCallback(async () => {
    setLoading(true);
    try {
      const res = await memberAuthFetch('/api/enterprise/onboarding');
      if (res.ok) {
        const json = (await res.json()) as OnboardingResponse;
        setData(json);
      }
    } catch {
      setErrorMsg('Không thể tải trạng thái khởi tạo từ máy chủ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOnboarding();
  }, [loadOnboarding]);

  const toggleStep = async (stepKey: string, nextValue: boolean) => {
    setSavingStep(stepKey);
    setErrorMsg('');
    try {
      const res = await memberAuthFetch('/api/enterprise/onboarding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completedSteps: { [stepKey]: nextValue } }),
      });
      if (res.ok) {
        const json = await res.json();
        setData((prev) => (prev ? { ...prev, state: json.state } : prev));
      }
    } catch {
      setErrorMsg('Không lưu được trạng thái bước khởi tạo.');
    } finally {
      setSavingStep(null);
    }
  };

  const handleDownloadTemplate = () => {
    const meta = ENTITY_META[entity];
    const ws = XLSX.utils.json_to_sheet(meta.sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, meta.sheetName);
    XLSX.writeFile(wb, meta.fileName);
    setStatusMsg(`Đã tải file mẫu ${meta.fileName}. Điền dữ liệu và tải lên ngay bên cạnh.`);
    setErrorMsg('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setStatusMsg('');
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        setErrorMsg('File Excel không có trang tính (sheet) nào.');
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[firstSheet],
        { defval: '' }
      );
      const normalized = rawRows.slice(0, 500).map((row) => normalizeRowForEntity(entity, row));
      if (normalized.length === 0) {
        setErrorMsg('Không tìm thấy dòng dữ liệu nào trong file Excel.');
        setParsedRows([]);
        return;
      }
      setParsedRows(normalized);
      setStatusMsg(
        `Đã đọc ${normalized.length} dòng từ "${file.name}". Kiểm tra bản xem trước bên dưới rồi bấm Nhập vào hệ thống.`
      );
    } catch {
      setErrorMsg('Không thể đọc file Excel. Vui lòng dùng đúng định dạng .xlsx hoặc .csv.');
      setParsedRows([]);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRunImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await memberAuthFetch('/api/enterprise/import-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity, rows: parsedRows }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Nhập dữ liệu Excel thất bại.');
        return;
      }
      const s = json.summary;
      setStatusMsg(
        `Hoàn tất nhập ${ENTITY_META[entity].label}: thêm mới ${s.imported} dòng, cập nhật ${s.updated} dòng, bỏ qua ${s.skipped} dòng thiếu thông tin.`
      );
      setParsedRows([]);
      setFileName('');
      await loadOnboarding();
    } catch {
      setErrorMsg('Lỗi kết nối khi đẩy dữ liệu Excel lên máy chủ.');
    } finally {
      setImporting(false);
    }
  };

  const steps = [
    {
      key: 'company',
      title: '1. Hồ sơ doanh nghiệp & thông tin xuất VAT',
      desc: 'Điền tên công ty, mã số thuế và email nhận hóa đơn tại mục Thương mại & Gói dịch vụ.',
      done: Boolean(data?.state.completedSteps.company || data?.autoSignals.companyConfigured),
    },
    {
      key: 'import',
      title: '2. Nhập danh mục hàng hóa, khách hàng & đại lý từ Excel',
      desc: `Hiện có ${data?.counts.inventoryCount ?? 0} sản phẩm và ${data?.counts.partnerCount ?? 0} đối tác B2B trên hệ thống.`,
      done: Boolean(data?.state.completedSteps.import || data?.autoSignals.dataImported),
    },
    {
      key: 'team',
      title: '3. Tạo tài khoản nhân viên & phân quyền chi nhánh',
      desc: `Đang hoạt động ${data?.counts.activeMembers ?? 1} tài khoản thành viên nội bộ.`,
      done: Boolean(data?.state.completedSteps.team || data?.autoSignals.teamInvited),
    },
    {
      key: 'print',
      title: '4. Thiết kế mẫu hóa đơn K80, phiếu giao A5 & tem mã vạch',
      desc: 'Gắn logo thương hiệu, hotline, QR chuyển khoản và câu chúc chân trang.',
      done: Boolean(data?.state.completedSteps.print || data?.autoSignals.printCustomized),
      jumpTab: 'print' as const,
    },
    {
      key: 'alerts',
      title: '5. Bật cảnh báo chủ doanh nghiệp (Zalo / Telegram / Webhook)',
      desc: 'Nhận tin tức thì khi hủy đơn, chiết khấu vượt trần hoặc tồn kho dưới ngưỡng.',
      done: Boolean(data?.state.completedSteps.alerts || data?.autoSignals.alertsConfigured),
      jumpTab: 'alerts' as const,
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const progressPct = Math.round((completedCount / steps.length) * 100);
  const currentMeta = ENTITY_META[entity];

  return (
    <div className="space-y-6">
      {/* 5-step Go-Live Progress */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'vi'
                ? 'Lộ trình triển khai nhanh 5 bước (Go-Live trong 15 phút)'
                : '5-Step Rapid Go-Live Checklist'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Hoàn thành các mốc chuẩn để đội ngũ bán hàng, kho vận và kế toán vận hành đồng bộ ngay.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono-num tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-300">
              {completedCount}/{steps.length} bước ({progressPct}%)
            </span>
            <button
              type="button"
              onClick={loadOnboarding}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        <div className="h-2 w-full rounded-sm bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {steps.map((step) => (
            <div
              key={step.key}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3"
            >
              <button
                type="button"
                disabled={savingStep === step.key}
                onClick={() => toggleStep(step.key, !step.done)}
                className="flex items-start gap-3 text-left cursor-pointer"
              >
                {step.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                )}
                <div>
                  <div
                    className={`text-xs font-semibold ${
                      step.done
                        ? 'text-slate-500 dark:text-slate-400 line-through'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {step.title}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{step.desc}</p>
                </div>
              </button>

              {step.jumpTab && onJumpTab && (
                <button
                  type="button"
                  onClick={() => onJumpTab(step.jumpTab!)}
                  className="self-start sm:self-center shrink-0 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
                >
                  Cấu hình ngay
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Excel Batch Importer */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Nhập dữ liệu hàng loạt từ Excel (.xlsx / .csv)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Cơ chế đồng bộ an toàn (upsert): cập nhật theo mã SKU / SĐT / Mã đại lý, không xóa dữ liệu hiện có.
              </p>
            </div>
          </div>
          {data?.state.lastImportSummary && (
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num tabular-nums">
              Lần nhập gần nhất: +{data.state.lastImportSummary.imported} mới,{' '}
              {data.state.lastImportSummary.updated} cập nhật
            </div>
          )}
        </div>

        {/* Entity selector */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(Object.keys(ENTITY_META) as ImportEntity[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setEntity(key);
                setParsedRows([]);
                setFileName('');
                setStatusMsg('');
                setErrorMsg('');
              }}
              className={`rounded-lg border px-3 py-2 text-xs font-medium text-left cursor-pointer transition-colors ${
                entity === key
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {ENTITY_META[key].label}
            </button>
          ))}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải file mẫu ({currentMeta.fileName})</span>
          </button>

          <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-700 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Chọn file Excel để tải lên</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {parsedRows.length > 0 && (
            <button
              type="button"
              disabled={importing}
              onClick={handleRunImport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {importing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>Nhập {parsedRows.length} dòng vào hệ thống</span>
            </button>
          )}
        </div>

        {statusMsg && (
          <div className="rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {/* Preview table (first 5 rows) */}
        {parsedRows.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Xem trước 5 dòng đầu từ <span className="font-semibold">{fileName}</span> (tối đa 500 dòng/lượt):
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    {currentMeta.columns.slice(0, 6).map((col) => (
                      <th key={col.key} className="px-3 py-2 font-medium whitespace-nowrap">
                        {col.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {parsedRows.slice(0, 5).map((row, idx) => (
                    <tr key={idx} className="text-slate-700 dark:text-slate-200">
                      {currentMeta.columns.slice(0, 6).map((col) => (
                        <td
                          key={col.key}
                          className="px-3 py-2 whitespace-nowrap font-mono-num tabular-nums"
                        >
                          {String(row[col.key] ?? '—')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
