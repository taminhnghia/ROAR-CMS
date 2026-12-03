import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
} from 'lucide-react';
import type { BookingConfig, BookingRecord } from '../types';

interface PublicBookingPageProps {
  onExit?: () => void;
}

function generateTimeSlots(startHour: number, endHour: number, stepMin: number): string[] {
  const slots: string[] = [];
  const startTotal = startHour * 60;
  const endTotal = endHour * 60;
  const safeStep = Math.max(15, stepMin || 60);
  for (let m = startTotal; m < endTotal; m += safeStep) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    slots.push(`${hh}:${mm}`);
  }
  return slots;
}

export const PublicBookingPage: React.FC<PublicBookingPageProps> = ({ onExit }) => {
  const [config, setConfig] = useState<BookingConfig | null>(null);
  const [storeName, setStoreName] = useState('Kova Store');
  const [takenSlots, setTakenSlots] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const [selectedService, setSelectedService] = useState('');
  const [selectedDate, setSelectedDate] = useState(
    () => new Date(Date.now() + 86400_000).toISOString().slice(0, 10)
  );
  const [selectedSlot, setSelectedSlot] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmed, setConfirmed] = useState<BookingRecord | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/public/booking-info')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data.storeName) setStoreName(data.storeName);
        if (data.config) {
          const cfg = data.config as BookingConfig;
          setConfig(cfg);
          setSelectedService(cfg.services[0] || '');
        }
        if (Array.isArray(data.takenSlots)) {
          setTakenSlots(new Set(data.takenSlots));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const allSlots = useMemo(() => {
    if (!config) return [];
    return generateTimeSlots(
      config.workStartHour,
      config.workEndHour,
      config.slotDurationMinutes
    );
  }, [config]);

  const minDate = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!selectedDate || !selectedSlot) {
      setErrorMsg('Vui lòng chọn ngày và khung giờ hẹn phù hợp.');
      return;
    }
    if (!customerName.trim() || customerPhone.replace(/\D/g, '').length < 8) {
      setErrorMsg('Vui lòng nhập đầy đủ họ tên và số điện thoại liên hệ.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          service: selectedService,
          date: selectedDate,
          timeSlot: selectedSlot,
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Đặt lịch thất bại.');
      setConfirmed(data.booking);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại KovaCRM</span>
          </button>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="bg-slate-900 text-white px-6 py-6 sm:px-8 space-y-1.5">
            <div className="text-xs uppercase tracking-widest text-blue-300 font-medium">
              {storeName}
            </div>
            <h1 className="font-display text-2xl font-bold">
              {config?.title || 'Đặt lịch Tư vấn & Thử mẫu Online'}
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              {config?.subtitle}
            </p>
            {config?.location && (
              <div className="inline-flex items-center gap-1.5 text-xs text-blue-200 pt-1">
                <MapPin className="w-3.5 h-3.5" />
                <span>{config.location}</span>
              </div>
            )}
          </div>

          <div className="p-6 sm:p-8">
            {loading ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                Đang tải lịch trống...
              </div>
            ) : confirmed ? (
              <div className="py-6 text-center space-y-4">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <div className="space-y-1">
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Đặt lịch thành công!
                  </h2>
                  <p className="text-xs text-slate-500">
                    Mã lịch hẹn của bạn:{' '}
                    <strong className="font-mono-num text-blue-600">{confirmed.bookingCode}</strong>
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs space-y-1.5 max-w-md mx-auto">
                  <div>
                    <span className="text-slate-500">Khách hàng:</span>{' '}
                    <strong className="text-slate-900">{confirmed.customerName}</strong> ({confirmed.customerPhone})
                  </div>
                  <div>
                    <span className="text-slate-500">Dịch vụ:</span>{' '}
                    <strong className="text-slate-900">{confirmed.service}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Thời gian:</span>{' '}
                    <strong className="font-mono-num text-blue-600">
                      {confirmed.timeSlot} · ngày {confirmed.date}
                    </strong>
                  </div>
                </div>

                <p className="text-xs text-slate-500">
                  Chuyên viên của {storeName} sẽ nhắn Zalo xác nhận trước giờ hẹn 30 phút.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Step 1: Service */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    1. Chọn nội dung buổi hẹn
                  </label>
                  <div className="space-y-2">
                    {(config?.services || []).map((svc) => (
                      <label
                        key={svc}
                        className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs cursor-pointer transition-colors ${
                          selectedService === svc
                            ? 'border-blue-600 bg-blue-50 text-blue-800 font-medium'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name="booking_service"
                          checked={selectedService === svc}
                          onChange={() => setSelectedService(svc)}
                          className="accent-blue-600"
                        />
                        <span>{svc}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Step 2: Date & Slot */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      <Calendar className="w-3.5 h-3.5 inline mr-1" />
                      2. Chọn ngày hẹn
                    </label>
                    <input
                      type="date"
                      min={minDate}
                      value={selectedDate}
                      onChange={(e) => {
                        setSelectedDate(e.target.value);
                        setSelectedSlot('');
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num"
                    />
                  </div>
                  <div className="sm:col-span-7">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      <Clock className="w-3.5 h-3.5 inline mr-1" />
                      3. Chọn khung giờ trống ({config?.slotDurationMinutes || 60} phút)
                    </label>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {allSlots.map((slot) => {
                        const taken = takenSlots.has(`${selectedDate} ${slot}`);
                        const active = selectedSlot === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={taken}
                            onClick={() => setSelectedSlot(slot)}
                            className={`rounded-lg border px-2 py-2 text-xs font-mono-num transition-colors ${
                              taken
                                ? 'border-slate-200 bg-slate-100 text-slate-400 line-through cursor-not-allowed'
                                : active
                                  ? 'border-blue-600 bg-blue-600 text-white font-semibold cursor-pointer'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400 cursor-pointer'
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Step 3: Contact Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Họ và tên *
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="VD: Trần Minh Tuấn"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Số điện thoại Zalo *
                    </label>
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="0909..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-num"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nhu cầu cần chuẩn bị trước (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="VD: Muốn thử mẫu cà phê pha máy cho quán mới..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                {errorMsg && <p className="text-xs text-rose-600">{errorMsg}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Xác nhận Đặt lịch Hẹn</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
