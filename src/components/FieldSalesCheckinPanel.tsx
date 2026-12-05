import React, { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Navigation,
  Camera,
  ExternalLink,
  Trash2,
  CheckCircle2,
  Route,
  Sparkles,
  Loader2,
  Compass,
  X,
} from 'lucide-react';
import { FieldVisitOutcome, FieldVisitRecord, Language, Lead, ShelfAuditResult } from '../types';
import { formatCurrency } from '../i18n';
import { enqueueOfflineAction } from '../utils/offlineSyncQueue';

const formatVnd = (n: number) => formatCurrency(n, 'VND');

function compressImageToDataUrl(file: File, maxDim = 720, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image load failed'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('No canvas'));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

interface FieldSalesCheckinPanelProps {
  lang: Language;
  leads: Lead[];
  currentUserName?: string;
}

const OUTCOME_META: Record<FieldVisitOutcome, { vi: string; en: string; cls: string }> = {
  order_closed: { vi: 'Chốt đơn tại điểm bán', en: 'Order Closed', cls: 'text-emerald-700 dark:text-emerald-400' },
  met_owner: { vi: 'Đã gặp chủ cửa hàng', en: 'Met Owner', cls: 'text-indigo-700 dark:text-indigo-400' },
  follow_up: { vi: 'Hẹn chăm sóc tiếp', en: 'Follow-up Needed', cls: 'text-amber-700 dark:text-amber-400' },
  owner_absent: { vi: 'Chủ vắng mặt', en: 'Owner Absent', cls: 'text-slate-500 dark:text-slate-400' },
};

const QUICK_GPS_PRESETS = [
  { label: 'Q.1 TP.HCM', address: 'Đường Lê Lợi, Quận 1, TP.HCM', lat: 10.7731, lng: 106.7012 },
  { label: 'Q.3 TP.HCM', address: 'Nguyễn Đình Chiểu, Quận 3, TP.HCM', lat: 10.7798, lng: 106.6892 },
  { label: 'Cầu Giấy HN', address: 'Trần Duy Hưng, Cầu Giấy, Hà Nội', lat: 21.0074, lng: 105.7982 },
  { label: 'Hải Châu ĐN', address: 'Nguyễn Văn Linh, Hải Châu, Đà Nẵng', lat: 16.0604, lng: 108.2145 },
];

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const FieldSalesCheckinPanel: React.FC<FieldSalesCheckinPanelProps> = ({
  lang,
  leads,
  currentUserName = 'Nguyễn Minh Khoa',
}) => {
  const isVi = lang === 'vi';
  const [visits, setVisits] = useState<FieldVisitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [photoPreviewModal, setPhotoPreviewModal] = useState<string | null>(null);

  // Check-in form
  const [salesRep, setSalesRep] = useState(currentUserName);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [addressLabel, setAddressLabel] = useState('Đường Lê Lợi, Quận 1, TP.HCM');
  const [lat, setLat] = useState<number>(10.7731);
  const [lng, setLng] = useState<number>(106.7012);
  const [accuracy, setAccuracy] = useState<number | undefined>(20);
  const [outcome, setOutcome] = useState<FieldVisitOutcome>('met_owner');
  const [orderValueVnd, setOrderValueVnd] = useState('');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [shelfAudit, setShelfAudit] = useState<ShelfAuditResult | null>(null);
  const [auditingShelf, setAuditingShelf] = useState(false);
  const [routeOptimized, setRouteOptimized] = useState(false);

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const loadVisits = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/field-visits');
      if (res.ok) {
        const d = await res.json();
        setVisits(Array.isArray(d.items) ? d.items : []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVisits();
  }, []);

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      flash('err', isVi ? 'Trình duyệt không hỗ trợ GPS, hãy chọn khu vực mẫu.' : 'Geolocation unsupported.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Math.round(pos.coords.latitude * 1_000_000) / 1_000_000);
        setLng(Math.round(pos.coords.longitude * 1_000_000) / 1_000_000);
        setAccuracy(Math.round(pos.coords.accuracy || 15));
        setAddressLabel(
          `GPS (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)})`
        );
        setGpsLoading(false);
        flash('ok', isVi ? 'Đã định vị tọa độ GPS hiện tại thành công!' : 'Captured live GPS location!');
      },
      () => {
        setGpsLoading(false);
        flash(
          'err',
          isVi
            ? 'Không thể lấy GPS thiết bị (trình duyệt từ chối quyền). Bạn có thể chọn nhanh tọa độ khu vực bên dưới.'
            : 'GPS permission denied. Pick a preset area below.'
        );
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const handleSelectLead = (lid: string) => {
    setSelectedLeadId(lid);
    const found = leads.find((l) => l.id === lid);
    if (found) {
      setCustomerName(found.fullName);
      setCustomerPhone(found.phone);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 720, 0.72);
      setPhotoDataUrl(compressed);
      setShelfAudit(null);
    } catch {
      flash('err', isVi ? 'Không thể nén ảnh trưng bày.' : 'Failed to compress photo.');
    }
  };

  const handleRunAiShelfAudit = async () => {
    if (!photoDataUrl) {
      flash('err', isVi ? 'Vui lòng chụp hoặc tải ảnh kệ trưng bày trước.' : 'Attach a shelf photo first.');
      return;
    }
    setAuditingShelf(true);
    try {
      const res = await fetch('/api/ai/shelf-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: photoDataUrl,
          storeName: customerName.trim() || 'Điểm bán đại lý',
          brandFocus: notes.trim() || 'Trưng bày kệ hàng & vật phẩm quảng cáo chuẩn thương hiệu',
          lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || (isVi ? 'Không thể chấm điểm ảnh trưng bày.' : 'AI shelf audit failed.'));
        return;
      }
      if (data.audit) {
        setShelfAudit(data.audit as ShelfAuditResult);
        flash(
          'ok',
          isVi
            ? `AI chấm điểm kệ trưng bày hoàn tất: ${data.audit.overallScore}/100 điểm!`
            : `AI Shelf Audit complete: ${data.audit.overallScore}/100!`
        );
      }
    } catch {
      flash('err', isVi ? 'Lỗi kết nối dịch vụ AI chấm điểm kệ trưng bày.' : 'Network error during AI Shelf Audit.');
    } finally {
      setAuditingShelf(false);
    }
  };

  const handleSubmitCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      salesRep,
      customerName,
      customerPhone,
      addressLabel,
      lat,
      lng,
      accuracyMeters: accuracy,
      outcome,
      orderValueVnd: outcome === 'order_closed' ? Number(orderValueVnd) || 0 : undefined,
      notes,
      photoDataUrl: photoDataUrl || undefined,
      shelfAudit: shelfAudit || undefined,
    };

    const queueOfflineVisit = () => {
      enqueueOfflineAction({
        kind: 'field_visit',
        endpoint: '/api/field-visits',
        payload,
        label: `Check-in ${customerName || 'Điểm bán'}`,
      });
      const localVisit: FieldVisitRecord = {
        id: `fv_off_${Date.now().toString(36)}`,
        salesRep,
        customerName,
        customerPhone,
        addressLabel,
        lat,
        lng,
        accuracyMeters: accuracy,
        outcome,
        orderValueVnd: payload.orderValueVnd,
        notes: notes ? `${notes} (Lưu ngoại tuyến)` : 'Lưu ngoại tuyến — tự đồng bộ khi có 4G/Wi-Fi',
        photoDataUrl: payload.photoDataUrl,
        shelfAudit: payload.shelfAudit,
        checkedInAt: new Date().toISOString(),
      };
      setVisits((prev) => [localVisit, ...prev]);
      setSelectedLeadId('');
      setCustomerName('');
      setCustomerPhone('');
      setOrderValueVnd('');
      setNotes('');
      setPhotoDataUrl('');
      setShelfAudit(null);
      flash(
        'ok',
        isVi
          ? 'Đang mất mạng: Đã lưu Check-in GPS vào hàng đợi PWA, sẽ tự đồng bộ khi có 4G/Wi-Fi!'
          : 'Offline mode: Field check-in queued and will auto-sync once back online!'
      );
    };

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        queueOfflineVisit();
        return;
      }
      const res = await fetch('/api/field-visits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        flash('err', data.error || 'Check-in thất bại.');
        return;
      }
      setVisits(data.items || []);
      setSelectedLeadId('');
      setCustomerName('');
      setCustomerPhone('');
      setOrderValueVnd('');
      setNotes('');
      setPhotoDataUrl('');
      setShelfAudit(null);
      flash('ok', isVi ? 'Đã ghi nhận Check-in đi tuyến GPS!' : 'Field visit logged!');
    } catch (err) {
      if (err instanceof TypeError) {
        queueOfflineVisit();
      } else {
        flash('err', isVi ? 'Lỗi máy chủ.' : 'Server error.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVisit = async (id: string) => {
    try {
      const res = await fetch(`/api/field-visits/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        const d = await res.json();
        setVisits(d.items || []);
      }
    } catch {
      // ignore
    }
  };

  const routeAnalysis = useMemo(() => {
    const chrono = [...visits].sort(
      (a, b) => new Date(a.checkedInAt).getTime() - new Date(b.checkedInAt).getTime()
    );
    const calcPathKm = (arr: FieldVisitRecord[]) => {
      let sum = 0;
      for (let i = 1; i < arr.length; i++) {
        sum += haversineKm(arr[i - 1].lat, arr[i - 1].lng, arr[i].lat, arr[i].lng);
      }
      return Math.round(sum * 10) / 10;
    };

    // Nearest-Neighbor route optimization from first stop
    const optimized: FieldVisitRecord[] = [];
    if (chrono.length > 0) {
      const pool = [...chrono];
      optimized.push(pool.shift()!);
      while (pool.length > 0) {
        const last = optimized[optimized.length - 1];
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < pool.length; i++) {
          const d = haversineKm(last.lat, last.lng, pool[i].lat, pool[i].lng);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        optimized.push(pool.splice(bestIdx, 1)[0]);
      }
    }

    const rawKm = calcPathKm(chrono);
    const optKm = calcPathKm(optimized);
    const savedKm = Math.max(0, Math.round((rawKm - optKm) * 10) / 10);
    const activeRoute = routeOptimized ? optimized : chrono;

    // Normalize lat/lng to 0..100 SVG box
    const lats = activeRoute.map((v) => v.lat);
    const lngs = activeRoute.map((v) => v.lng);
    const minLat = lats.length ? Math.min(...lats) : 0;
    const maxLat = lats.length ? Math.max(...lats) : 1;
    const minLng = lngs.length ? Math.min(...lngs) : 0;
    const maxLng = lngs.length ? Math.max(...lngs) : 1;
    const spanLat = Math.max(0.004, maxLat - minLat);
    const spanLng = Math.max(0.004, maxLng - minLng);

    const plotted = activeRoute.slice(0, 14).map((v, idx) => ({
      visit: v,
      idx: idx + 1,
      x: 12 + ((v.lng - minLng) / spanLng) * 76,
      y: 84 - ((v.lat - minLat) / spanLat) * 68,
    }));

    const closedCount = visits.filter((v) => v.outcome === 'order_closed').length;
    const totalSales = visits.reduce((s, v) => s + (v.orderValueVnd || 0), 0);
    return {
      totalKm: rawKm,
      optKm,
      savedKm,
      plotted,
      closedCount,
      totalSales,
    };
  }, [visits, routeOptimized]);

  const routeMetrics = routeAnalysis;

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Lượt viếng thăm điểm bán' : 'Total Check-ins'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {visits.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Quãng đường đi tuyến (GPS)' : 'Route Distance'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-indigo-700 dark:text-indigo-400 mt-1">
            {routeMetrics.totalKm} km
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Điểm bán chốt đơn' : 'Orders Closed'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {routeMetrics.closedCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Doanh số thị trường' : 'Field Sales Value'}
          </div>
          <div className="text-xl font-bold font-mono-num tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatVnd(routeMetrics.totalSales)}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Check-in Composer */}
        <form
          onSubmit={handleSubmitCheckin}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 h-fit"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              {isVi ? 'Chấm công Điểm bán Thị trường' : 'GPS Store Check-in'}
            </h4>
            <button
              type="button"
              disabled={gpsLoading}
              onClick={handleCaptureGps}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
            >
              <Navigation className="w-3 h-3" />
              {gpsLoading ? '...' : isVi ? 'Lấy GPS ngay' : 'Capture GPS'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-400">{isVi ? 'Khu vực nhanh:' : 'Presets:'}</span>
            {QUICK_GPS_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setLat(p.lat);
                  setLng(p.lng);
                  setAddressLabel(p.address);
                  setAccuracy(15);
                }}
                className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'Chọn khách hàng có sẵn (tuỳ chọn)' : 'Pick CRM Lead (optional)'}
              </label>
              <select
                value={selectedLeadId}
                onChange={(e) => handleSelectLead(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="">{isVi ? '-- Nhập điểm bán mới --' : '-- New storefront --'}</option>
                {leads.slice(0, 80).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.fullName} · {l.phone}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'Tên điểm bán / Đại lý *' : 'Store / Client Name *'}
              </label>
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Đại lý Minh Phát..."
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'SĐT liên hệ' : 'Phone'}
              </label>
              <input
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="090..."
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'NV Thị trường' : 'Sales Rep'}
              </label>
              <input
                value={salesRep}
                onChange={(e) => setSalesRep(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'Kết quả viếng thăm' : 'Visit Outcome'}
              </label>
              <select
                value={outcome}
                onChange={(e) => setOutcome(e.target.value as FieldVisitOutcome)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(OUTCOME_META) as FieldVisitOutcome[]).map((k) => (
                  <option key={k} value={k}>
                    {isVi ? OUTCOME_META[k].vi : OUTCOME_META[k].en}
                  </option>
                ))}
              </select>
            </div>
            {outcome === 'order_closed' && (
              <div className="col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">
                  {isVi ? 'Giá trị đơn hàng chốt tại điểm bán (VNĐ)' : 'Closed Order Value (VND)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={orderValueVnd}
                  onChange={(e) => setOrderValueVnd(e.target.value)}
                  placeholder="5000000"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono-num"
                />
              </div>
            )}
            <div className="col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'Địa chỉ & Tọa độ GPS' : 'Address & GPS Coordinates'}
              </label>
              <input
                value={addressLabel}
                onChange={(e) => setAddressLabel(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <div className="text-[11px] text-slate-400 font-mono-num mt-1">
                Lat: {lat.toFixed(5)} · Lng: {lng.toFixed(5)}
                {accuracy ? ` · ±${accuracy}m` : ''}
              </div>
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">
                {isVi ? 'Ghi chú trưng bày / tồn kho tại quầy' : 'Merchandising / Visit Notes'}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isVi ? 'Kệ trưng bày sạch, tồn còn 4 hộp, đề xuất nhập thêm...' : 'Store notes...'}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="col-span-2 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  {photoDataUrl
                    ? isVi
                      ? 'Đổi ảnh kệ trưng bày'
                      : 'Change Shelf Photo'
                    : isVi
                      ? 'Chụp / Tải ảnh kệ trưng bày'
                      : 'Attach Shelf Photo'}
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                {photoDataUrl && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={auditingShelf}
                      onClick={handleRunAiShelfAudit}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {auditingShelf ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {auditingShelf
                        ? isVi
                          ? 'AI đang chấm điểm...'
                          : 'Auditing...'
                        : isVi
                          ? 'AI Chấm điểm Trưng bày'
                          : 'AI Shelf Audit'}
                    </button>
                    <img
                      src={photoDataUrl}
                      alt="Preview"
                      className="h-9 w-12 object-cover rounded border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                )}
              </div>

              {shelfAudit && (
                <div className="rounded-lg border border-violet-200 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/30 p-3 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-violet-900 dark:text-violet-200 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      {isVi ? 'Kết quả Chấm điểm Trưng bày AI' : 'AI Shelf Audit Score'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-mono-num font-bold ${
                        shelfAudit.verdict === 'pass'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                          : shelfAudit.verdict === 'warning'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300'
                      }`}
                    >
                      {shelfAudit.overallScore}/100 ·{' '}
                      {isVi
                        ? shelfAudit.verdict === 'pass'
                          ? 'ĐẠT'
                          : shelfAudit.verdict === 'warning'
                            ? 'CẦN LƯU Ý'
                            : 'CHƯA ĐẠT'
                        : shelfAudit.verdict.toUpperCase()}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-center font-mono-num">
                    <div className="rounded bg-white/80 dark:bg-slate-900/70 p-1.5">
                      <div className="text-[10px] text-slate-500">{isVi ? 'Nhận diện' : 'Brand'}</div>
                      <div className="font-bold text-slate-900 dark:text-white">{shelfAudit.brandVisibilityScore}</div>
                    </div>
                    <div className="rounded bg-white/80 dark:bg-slate-900/70 p-1.5">
                      <div className="text-[10px] text-slate-500">{isVi ? 'Độ đầy kệ' : 'Stock'}</div>
                      <div className="font-bold text-slate-900 dark:text-white">{shelfAudit.stockAvailabilityScore}</div>
                    </div>
                    <div className="rounded bg-white/80 dark:bg-slate-900/70 p-1.5">
                      <div className="text-[10px] text-slate-500">{isVi ? 'Vật phẩm TB' : 'POSM'}</div>
                      <div className="font-bold text-slate-900 dark:text-white">{shelfAudit.posmComplianceScore}</div>
                    </div>
                  </div>
                  {shelfAudit.summary && (
                    <p className="text-slate-700 dark:text-slate-300">{shelfAudit.summary}</p>
                  )}
                  {shelfAudit.actionItems.length > 0 && (
                    <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-0.5">
                      {shelfAudit.actionItems.map((act, idx) => (
                        <li key={idx}>{act}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            {saving ? '...' : isVi ? 'Xác nhận Check-in Tuyến' : 'Submit GPS Check-in'}
          </button>
        </form>

        {/* Visit Log Timeline & Smart GPS Route Map */}
        <div className="lg:col-span-7 space-y-4">
          {routeAnalysis.plotted.length >= 2 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    {isVi ? 'Bản đồ Tuyến GPS & Tối ưu Lộ trình (DMS)' : 'GPS Route Map & Smart Optimizer'}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {isVi
                      ? `Quãng đường hiện tại: ${routeAnalysis.totalKm} km · Tối ưu: ${routeAnalysis.optKm} km${
                          routeAnalysis.savedKm > 0 ? ` (Tiết kiệm ${routeAnalysis.savedKm} km)` : ''
                        }`
                      : `Current: ${routeAnalysis.totalKm} km · Optimized: ${routeAnalysis.optKm} km`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRouteOptimized((prev) => !prev)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    routeOptimized
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                  }`}
                >
                  {routeOptimized
                    ? isVi
                      ? 'Đang bật Lộ trình ngắn nhất'
                      : 'Shortest Route Active'
                    : isVi
                      ? 'Tối ưu Thứ tự Ghé thăm'
                      : 'Optimize Stop Order'}
                </button>
              </div>

              <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-2">
                <svg viewBox="0 0 100 95" className="w-full h-44">
                  <defs>
                    <pattern id="dmsGrid" width="10" height="10" patternUnits="userSpaceOnUse">
                      <path
                        d="M 10 0 L 0 0 0 10"
                        fill="none"
                        stroke="currentColor"
                        className="text-slate-200/80 dark:text-slate-800/80"
                        strokeWidth="0.3"
                      />
                    </pattern>
                  </defs>
                  <rect x="0" y="0" width="100" height="95" fill="url(#dmsGrid)" rx="3" />
                  <polyline
                    fill="none"
                    stroke={routeOptimized ? '#059669' : '#4f46e5'}
                    strokeWidth="1.2"
                    strokeDasharray={routeOptimized ? undefined : '2.2 1.4'}
                    points={routeAnalysis.plotted.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                  {routeAnalysis.plotted.map((p) => (
                    <g key={p.visit.id}>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r="3.2"
                        fill={p.visit.outcome === 'order_closed' ? '#059669' : '#4f46e5'}
                        stroke="#ffffff"
                        strokeWidth="0.8"
                      />
                      <text
                        x={p.x}
                        y={p.y + 1.1}
                        textAnchor="middle"
                        fontSize="3"
                        fontWeight="700"
                        fill="#ffffff"
                      >
                        {p.idx}
                      </text>
                      <text
                        x={Math.min(82, p.x + 4.2)}
                        y={p.y + 1}
                        fontSize="2.8"
                        className="fill-slate-700 dark:fill-slate-300"
                      >
                        {p.visit.customerName.slice(0, 18)}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Route className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              {isVi ? 'Nhật ký đi tuyến thị trường' : 'Field Route Visit Log'}
            </div>
            <span className="text-[11px] text-slate-500 font-mono-num">
              {visits.length} {isVi ? 'điểm' : 'stops'}
            </span>
          </div>

          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">
              {isVi ? 'Đang tải nhật ký đi tuyến...' : 'Loading visits...'}
            </div>
          ) : visits.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {isVi ? 'Chưa có lượt check-in điểm bán nào.' : 'No field check-ins yet.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {visits.map((v) => {
                const meta = OUTCOME_META[v.outcome];
                const mapHref = `https://www.google.com/maps?q=${encodeURIComponent(`${v.lat},${v.lng}`)}`;
                return (
                  <div key={v.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {v.customerName}
                        </span>
                        {v.customerPhone && (
                          <span className="font-mono-num text-slate-500">{v.customerPhone}</span>
                        )}
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span className={`font-semibold ${meta.cls}`}>
                          {isVi ? meta.vi : meta.en}
                        </span>
                        {v.orderValueVnd ? (
                          <>
                            <span className="text-slate-300 dark:text-slate-700">·</span>
                            <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                              {formatVnd(v.orderValueVnd)}
                            </span>
                          </>
                        ) : null}
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{v.salesRep}</span>
                        <span>·</span>
                        <span className="font-mono-num">
                          {new Date(v.checkedInAt).toLocaleString('vi-VN', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span>·</span>
                        <a
                          href={mapHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-mono-num"
                        >
                          {v.addressLabel}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      {v.notes && (
                        <p className="text-xs text-slate-700 dark:text-slate-300">{v.notes}</p>
                      )}

                      {v.shelfAudit && (
                        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-md bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 px-2 py-1 text-[11px] text-violet-800 dark:text-violet-300">
                          <Sparkles className="w-3 h-3 shrink-0" />
                          <span className="font-mono-num font-bold">
                            AI Kệ: {v.shelfAudit.overallScore}/100 ({v.shelfAudit.verdict.toUpperCase()})
                          </span>
                          {v.shelfAudit.summary && (
                            <span className="text-slate-600 dark:text-slate-300">
                              · {v.shelfAudit.summary.slice(0, 90)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {v.photoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPhotoPreviewModal(v.photoDataUrl || null)}
                          className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 hover:opacity-90"
                        >
                          <img
                            src={v.photoDataUrl}
                            alt={v.customerName}
                            className="w-12 h-12 object-cover"
                          />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteVisit(v.id)}
                        className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </div>
      </div>

      {photoPreviewModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
          onClick={() => setPhotoPreviewModal(null)}
        >
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPhotoPreviewModal(null)}
              className="absolute -top-9 right-0 text-white hover:opacity-80 flex items-center gap-1 text-xs"
            >
              <X className="w-4 h-4" />
              {isVi ? 'Đóng' : 'Close'}
            </button>
            <img
              src={photoPreviewModal}
              alt="Field check-in"
              className="w-full max-h-[75vh] object-contain rounded-xl border border-slate-700 bg-slate-900"
            />
          </div>
        </div>
      )}
    </div>
  );
};
