import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Banknote,
  Barcode,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Gift,
  Loader2,
  Minus,
  Monitor,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  ShoppingCart,
  Tag,
  Ticket,
  Trash2,
  Wallet,
  Wifi,
  WifiOff,
  RefreshCw,
  X,
} from 'lucide-react';
import { formatCurrency } from '../i18n';
import type {
  CustomerDisplayPayload,
  Language,
  LoyaltyMemberRecord,
  PosCartItem,
  PosReceiptRecord,
  PosShiftSessionRecord,
  PrepaidWalletRecord,
  ProductItem,
  PromotionRuleRecord,
  UserRole,
} from '../types';
import { createOrder } from '../services/crmService';
import { generatePaymentQrDataUrl, loadMerchantBankConfig } from '../utils/exportUtils';
import { useStaffPermissions } from '../utils/staffPermissions';
import {
  enqueueOfflineAction,
  OFFLINE_SYNCED_EVENT,
  useOfflineSyncQueue,
} from '../utils/offlineSyncQueue';
import { PosShiftCloseModal } from './PosShiftCloseModal';
import { PosExchangeModal } from './PosExchangeModal';
import { CameraBarcodeScannerModal } from './CameraBarcodeScannerModal';

interface PosRetailViewProps {
  uid: string;
  actorName: string;
  lang: Language;
  effectiveRole?: UserRole;
  products: ProductItem[];
  onRefreshProducts: () => Promise<void>;
  onOpenCustomerDisplay?: () => void;
}

interface HeldCart {
  id: string;
  label: string;
  customerName: string;
  customerPhone: string;
  items: PosCartItem[];
  discountVnd: number;
  createdAt: string;
}

const HELD_CARTS_KEY = 'kovacrm_pos_held_carts_v1';

export const PosRetailView: React.FC<PosRetailViewProps> = ({
  uid,
  actorName,
  lang,
  effectiveRole = 'manager',
  products,
  onRefreshProducts,
  onOpenCustomerDisplay,
}) => {
  const perms = useStaffPermissions(effectiveRole);
  const maxAllowedDiscount = perms.canEditDiscounts ? perms.maxDiscountPct : 0;
  const [search, setSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountPct, setDiscountPct] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'vietqr' | 'momo' | 'card'>('cash');
  const [receivedVnd, setReceivedVnd] = useState<number>(0);
  const [note, setNote] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);
  const [mobilePosTab, setMobilePosTab] = useState<'catalog' | 'cart'>('catalog');

  const [heldCarts, setHeldCarts] = useState<HeldCart[]>(() => {
    try {
      const raw = localStorage.getItem(HELD_CARTS_KEY);
      return raw ? (JSON.parse(raw) as HeldCart[]) : [];
    } catch {
      return [];
    }
  });
  const [receipts, setReceipts] = useState<PosReceiptRecord[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<PosReceiptRecord | null>(null);
  const [qrUrl, setQrUrl] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Price Tier & Automatic Promotions state
  type PosPriceTier = 'retail' | 'vip' | 'agent_2' | 'agent_1';
  const [priceTier, setPriceTier] = useState<PosPriceTier>('retail');
  const [tierConfig, setTierConfig] = useState<{
    tierDiscounts: Record<PosPriceTier, number>;
    skuOverrides: Record<string, Partial<Record<PosPriceTier, number>>>;
  }>({
    tierDiscounts: { retail: 0, vip: 8, agent_2: 15, agent_1: 25 },
    skuOverrides: {},
  });
  const [promotions, setPromotions] = useState<PromotionRuleRecord[]>([]);

  // Cash Register Shift, Gift Voucher & Customer Prepaid Wallet state
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [activeShift, setActiveShift] = useState<PosShiftSessionRecord | null>(null);
  const [voucherInput, setVoucherInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<{
    code: string;
    name: string;
    discountVnd: number;
  } | null>(null);
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [voucherError, setVoucherError] = useState('');
  const [wallets, setWallets] = useState<PrepaidWalletRecord[]>([]);
  const [usePrepaidWallet, setUsePrepaidWallet] = useState(false);
  const [loyaltyMembers, setLoyaltyMembers] = useState<LoyaltyMemberRecord[]>([]);
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);
  const [exchangeModalOpen, setExchangeModalOpen] = useState(false);
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const [displayLinkCopied, setDisplayLinkCopied] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [forceOfflineMode, setForceOfflineMode] = useState(false);
  const [showOfflineQueue, setShowOfflineQueue] = useState(false);
  const offlineQueue = useOfflineSyncQueue();
  const paidDisplayHoldRef = useRef<number>(0);

  const barcodeRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onSynced = () => {
      fetch('/api/pos/receipts')
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d?.items)) setReceipts(d.items as PosReceiptRecord[]);
        })
        .catch(() => {});
      void onRefreshProducts();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener(OFFLINE_SYNCED_EVENT, onSynced);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener(OFFLINE_SYNCED_EVENT, onSynced);
    };
  }, [onRefreshProducts]);

  const loadWallets = () => {
    fetch('/api/prepaid-wallets')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setWallets(d.items as PrepaidWalletRecord[]);
      })
      .catch(() => {});
  };

  const loadLoyaltyMembers = () => {
    fetch('/api/loyalty/members')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setLoyaltyMembers(d.items as LoyaltyMemberRecord[]);
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetch('/api/pos/receipts')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setReceipts(d.items as PosReceiptRecord[]);
      })
      .catch(() => {});

    fetch('/api/pos/shifts')
      .then((r) => r.json())
      .then((d) => {
        setActiveShift((d?.activeShift as PosShiftSessionRecord | null) || null);
      })
      .catch(() => {});

    loadWallets();
    loadLoyaltyMembers();

    fetch('/api/pricelists')
      .then((r) => r.json())
      .then((d) => {
        if (d?.config?.tierDiscounts) {
          setTierConfig({
            tierDiscounts: d.config.tierDiscounts,
            skuOverrides: d.config.skuOverrides || {},
          });
        }
      })
      .catch(() => {});

    fetch('/api/promotions')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.items)) setPromotions(d.items as PromotionRuleRecord[]);
      })
      .catch(() => {});
  }, []);

  const getTierUnitPrice = (prod: ProductItem, tier: PosPriceTier): number => {
    const override = tierConfig.skuOverrides?.[prod.id]?.[tier] ?? tierConfig.skuOverrides?.[prod.sku]?.[tier];
    if (override && override > 0) return override;
    const pct = tierConfig.tierDiscounts?.[tier] ?? 0;
    return Math.round((prod.salePrice * (1 - pct / 100)) / 1000) * 1000;
  };

  useEffect(() => {
    try {
      localStorage.setItem(HELD_CARTS_KEY, JSON.stringify(heldCarts));
    } catch {
      // ignore storage quota
    }
  }, [heldCarts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, search]);

  const subtotalVnd = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
    [cart]
  );

  // Automatic Promotion Evaluation (picks best active promo savings across cart)
  const autoPromoResult = useMemo(() => {
    const activePromos = promotions.filter((p) => p.active);
    const totalUnits = cart.reduce((s, it) => s + it.qty, 0);
    const applied: Array<{ code: string; name: string; savingsVnd: number }> = [];

    for (const rule of activePromos) {
      let savings = 0;
      if (rule.type === 'order_threshold_pct' && subtotalVnd >= (rule.minOrderVnd || 0)) {
        savings = Math.round((subtotalVnd * (rule.discountPct || 0)) / 100);
      } else if (rule.type === 'buy_x_get_y') {
        const buyX = Math.max(1, rule.buyQty || 5);
        const freeY = Math.max(1, rule.freeQty || 1);
        for (const item of cart) {
          if (rule.targetSku && item.sku.toUpperCase() !== rule.targetSku.toUpperCase()) continue;
          const sets = Math.floor(item.qty / buyX);
          if (sets > 0) {
            savings += sets * freeY * item.unitPrice;
          }
        }
      } else if (rule.type === 'bundle_fixed_vnd') {
        if (totalUnits >= (rule.buyQty || 3)) {
          savings = rule.fixedDiscountVnd || 0;
        }
      }
      if (savings > 0) {
        applied.push({ code: rule.code, name: rule.name, savingsVnd: savings });
      }
    }

    applied.sort((a, b) => b.savingsVnd - a.savingsVnd);
    const best = applied[0] || null;
    return {
      best,
      savingsVnd: best ? Math.min(subtotalVnd, best.savingsVnd) : 0,
    };
  }, [promotions, cart, subtotalVnd]);

  const matchedWallet = useMemo(() => {
    const cleanPhone = customerPhone.replace(/[^\d+]/g, '').replace(/^\+?84/, '0');
    if (cleanPhone.length < 8) return null;
    return wallets.find((w) => w.customerPhone === cleanPhone) || null;
  }, [customerPhone, wallets]);

  const matchedLoyalty = useMemo(() => {
    const cleanPhone = customerPhone.replace(/[^\d+]/g, '').replace(/^\+?84/, '0');
    if (cleanPhone.length < 8) return null;
    return loyaltyMembers.find((m) => m.customerPhone === cleanPhone) || null;
  }, [customerPhone, loyaltyMembers]);

  useEffect(() => {
    if (!matchedWallet || matchedWallet.balanceVnd <= 0) {
      setUsePrepaidWallet(false);
    }
  }, [matchedWallet]);

  useEffect(() => {
    if (!matchedLoyalty || matchedLoyalty.pointsBalance <= 0) {
      setUseLoyaltyPoints(false);
    }
  }, [matchedLoyalty]);

  const manualDiscountVnd = Math.round((subtotalVnd * Math.max(0, Math.min(80, discountPct))) / 100);
  const afterBaseDiscounts = Math.max(0, subtotalVnd - manualDiscountVnd - autoPromoResult.savingsVnd);
  const voucherDiscountVnd = appliedVoucher ? Math.min(afterBaseDiscounts, appliedVoucher.discountVnd) : 0;
  const afterVoucherVnd = Math.max(0, afterBaseDiscounts - voucherDiscountVnd);
  const loyaltyPointsToRedeem =
    useLoyaltyPoints && matchedLoyalty
      ? Math.min(matchedLoyalty.pointsBalance, Math.floor(afterVoucherVnd / 1000))
      : 0;
  const loyaltyDiscountVnd = loyaltyPointsToRedeem * 1000;
  const discountVnd = Math.min(
    subtotalVnd,
    manualDiscountVnd + autoPromoResult.savingsVnd + voucherDiscountVnd + loyaltyDiscountVnd
  );
  const totalVnd = Math.max(0, subtotalVnd - discountVnd);
  const walletDeductionVnd =
    usePrepaidWallet && matchedWallet ? Math.min(matchedWallet.balanceVnd, totalVnd) : 0;
  const payableAfterWalletVnd = Math.max(0, totalVnd - walletDeductionVnd);
  const changeVnd = paymentMethod === 'cash' ? Math.max(0, receivedVnd - payableAfterWalletVnd) : 0;

  const handleApplyVoucher = async () => {
    const code = voucherInput.trim().toUpperCase();
    setVoucherError('');
    if (!code) return;
    if (subtotalVnd <= 0) {
      setVoucherError(
        lang === 'vi' ? 'Vui lòng thêm sản phẩm vào giỏ trước khi áp mã.' : 'Add products to cart first.'
      );
      return;
    }
    setVoucherBusy(true);
    try {
      const res = await fetch('/api/vouchers/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          orderAmountVnd: afterBaseDiscounts,
          commit: false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAppliedVoucher(null);
        setVoucherError(data.error || (lang === 'vi' ? 'Mã ưu đãi không hợp lệ.' : 'Invalid voucher.'));
        return;
      }
      setAppliedVoucher({
        code: data.voucher?.code || code,
        name: data.voucher?.name || code,
        discountVnd: Math.max(0, Number(data.discountVnd) || 0),
      });
    } catch {
      setVoucherError(lang === 'vi' ? 'Không thể kiểm tra mã ưu đãi lúc này.' : 'Voucher validation failed.');
    } finally {
      setVoucherBusy(false);
    }
  };

  useEffect(() => {
    if (paymentMethod === 'vietqr' && payableAfterWalletVnd > 0) {
      const bank = loadMerchantBankConfig();
      generatePaymentQrDataUrl(
        {
          id: 'pos-preview',
          ownerId: uid,
          orderCode: `POS${Date.now().toString().slice(-6)}`,
          customerName: customerName || 'KHACH LE',
          customerPhone: customerPhone || '0000000000',
          itemsSummary: cart.map((c) => `${c.name} x${c.qty}`).join(', '),
          amount: payableAfterWalletVnd,
          currency: 'VND',
          paymentMethod: 'vietqr',
          paymentStatus: 'unpaid',
          orderStatus: 'pending',
          bankCode: bank.bankCode,
        },
        bank
      )
        .then((res) => setQrUrl(res.dataUrl))
        .catch(() => setQrUrl(''));
    } else {
      setQrUrl('');
    }
  }, [paymentMethod, payableAfterWalletVnd, customerName, customerPhone, cart, uid]);

  // Sync live POS cart & VietQR to Customer Counter Display (BroadcastChannel + API)
  const broadcastCustomerDisplay = (payload: CustomerDisplayPayload) => {
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel('kova_pos_customer_display');
        ch.postMessage(payload);
        ch.close();
      } catch {
        // ignore
      }
    }
    fetch('/api/pos/customer-display', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  };

  useEffect(() => {
    if (cart.length === 0 && Date.now() < paidDisplayHoldRef.current) {
      return;
    }
    const timer = window.setTimeout(() => {
      const bank = loadMerchantBankConfig();
      const mappedMethod: 'cash' | 'vietqr' | 'card' =
        paymentMethod === 'vietqr' || paymentMethod === 'momo'
          ? 'vietqr'
          : paymentMethod === 'card'
          ? 'card'
          : 'cash';
      const displayPayload: CustomerDisplayPayload = {
        storeName: bank.accountName ? `Cửa hàng ${bank.accountName}` : 'Cửa hàng Kova',
        cashierName: actorName,
        status: cart.length > 0 ? 'checkout' : 'idle',
        items: cart.map((c) => ({
          name: c.name,
          qty: c.qty,
          unitPrice: c.unitPrice,
          lineTotal: c.unitPrice * c.qty,
        })),
        subtotalVnd,
        discountVnd,
        grandTotalVnd: payableAfterWalletVnd,
        paymentMethod: mappedMethod,
        qrImageUrl: paymentMethod === 'vietqr' ? qrUrl : '',
        bankInfo:
          paymentMethod === 'vietqr' && bank.accountNumber
            ? `${bank.bankCode} · ${bank.accountNumber} · ${bank.accountName}`
            : '',
        receiptCode: '',
        updatedAt: new Date().toISOString(),
      };
      broadcastCustomerDisplay(displayPayload);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [cart, subtotalVnd, discountVnd, payableAfterWalletVnd, paymentMethod, qrUrl, actorName]);

  const handleCopyDisplayLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}?display=customer`;
    try {
      await navigator.clipboard.writeText(url);
      setDisplayLinkCopied(true);
      window.setTimeout(() => setDisplayLinkCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const addProductToCart = (prod: ProductItem) => {
    setErrorMsg(null);
    const unitPrice = getTierUnitPrice(prod, priceTier);
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.productId === prod.id);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, qty: c.qty + 1, unitPrice } : c));
      }
      return [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          qty: 1,
          unitPrice,
          costPrice: prod.costPrice,
        },
      ];
    });
  };

  const handleChangePriceTier = (nextTier: PosPriceTier) => {
    setPriceTier(nextTier);
    setCart((prev) =>
      prev.map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        return prod ? { ...item, unitPrice: getTierUnitPrice(prod, nextTier) } : item;
      })
    );
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim().toLowerCase();
    if (!code) return;
    const found = products.find(
      (p) => p.sku.toLowerCase() === code || p.name.toLowerCase().includes(code)
    );
    if (!found) {
      setErrorMsg(
        lang === 'vi'
          ? `Không tìm thấy SKU / mã vạch "${barcodeInput.trim()}" trong kho.`
          : `SKU "${barcodeInput.trim()}" not found.`
      );
      return;
    }
    addProductToCart(found);
    setBarcodeInput('');
    setNotice(lang === 'vi' ? `Đã thêm ${found.name} (${found.sku})` : `Added ${found.name}`);
    setTimeout(() => setNotice(null), 2000);
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const handleHoldCart = () => {
    if (cart.length === 0) return;
    const next: HeldCart = {
      id: `hold_${Date.now().toString(36)}`,
      label: customerName.trim() || `Giỏ chờ #${heldCarts.length + 1}`,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      items: cart,
      discountVnd,
      createdAt: new Date().toISOString(),
    };
    setHeldCarts((prev) => [next, ...prev].slice(0, 8));
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscountPct(0);
    setReceivedVnd(0);
    setNotice(lang === 'vi' ? `Đã giữ giỏ hàng "${next.label}".` : `Held cart "${next.label}".`);
    setTimeout(() => setNotice(null), 3000);
  };

  const handleResumeHeldCart = (held: HeldCart) => {
    setCart(held.items);
    setCustomerName(held.customerName);
    setCustomerPhone(held.customerPhone);
    setHeldCarts((prev) => prev.filter((h) => h.id !== held.id));
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setCheckingOut(true);
    setErrorMsg(null);
    const effectiveDiscountPct = Math.min(maxAllowedDiscount, Math.max(0, discountPct));
    const manualFinalDiscountVnd = Math.round((subtotalVnd * effectiveDiscountPct) / 100);
    const baseRemaining = Math.max(0, subtotalVnd - manualFinalDiscountVnd - autoPromoResult.savingsVnd);
    const finalVoucherDiscountVnd = appliedVoucher ? Math.min(baseRemaining, appliedVoucher.discountVnd) : 0;
    const afterVoucherRem = Math.max(0, baseRemaining - finalVoucherDiscountVnd);
    const finalLoyaltyPoints =
      useLoyaltyPoints && matchedLoyalty
        ? Math.min(matchedLoyalty.pointsBalance, Math.floor(afterVoucherRem / 1000))
        : 0;
    const finalLoyaltyDiscountVnd = finalLoyaltyPoints * 1000;
    const finalDiscountVnd = Math.min(
      subtotalVnd,
      manualFinalDiscountVnd + autoPromoResult.savingsVnd + finalVoucherDiscountVnd + finalLoyaltyDiscountVnd
    );
    const finalTotalVnd = Math.max(0, subtotalVnd - finalDiscountVnd);
    const finalWalletDeductVnd =
      usePrepaidWallet && matchedWallet ? Math.min(matchedWallet.balanceVnd, finalTotalVnd) : 0;
    const finalPayableVnd = Math.max(0, finalTotalVnd - finalWalletDeductVnd);

    const noteParts = [
      autoPromoResult.best ? `[Khuyến mãi ${autoPromoResult.best.code}]` : '',
      appliedVoucher ? `[Mã ưu đãi ${appliedVoucher.code} -${formatCurrency(finalVoucherDiscountVnd, 'VND')}]` : '',
      finalLoyaltyPoints > 0
        ? `[Đổi ${finalLoyaltyPoints} điểm thưởng -${formatCurrency(finalLoyaltyDiscountVnd, 'VND')}]`
        : '',
      finalWalletDeductVnd > 0
        ? `[Trừ Ví trả trước ${formatCurrency(finalWalletDeductVnd, 'VND')}]`
        : '',
      note.trim(),
    ].filter(Boolean);

    const payload = {
      items: cart,
      customerName:
        customerName.trim() ||
        matchedWallet?.customerName ||
        matchedLoyalty?.customerName ||
        'Khách lẻ tại quầy',
      customerPhone: customerPhone.trim(),
      cashierName: actorName,
      discountVnd: finalDiscountVnd,
      paymentMethod,
      receivedVnd:
        paymentMethod === 'cash' ? Math.max(finalPayableVnd, receivedVnd) : finalPayableVnd,
      note: noteParts.join(' '),
    };

    const saveOfflineReceipt = () => {
      const now = new Date().toISOString();
      const offlineCode = `POS-OFF-${now.slice(11, 19).replace(/:/g, '')}`;
      enqueueOfflineAction({
        kind: 'pos_checkout',
        endpoint: '/api/pos/checkout',
        payload,
        label: `Bán hàng ${offlineCode} · ${formatCurrency(finalTotalVnd, 'VND')}`,
      });
      const localReceipt: PosReceiptRecord = {
        id: `pos_off_${Date.now().toString(36)}`,
        receiptCode: offlineCode,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        cashierName: payload.cashierName,
        items: cart,
        subtotalVnd,
        discountVnd: finalDiscountVnd,
        totalVnd: finalTotalVnd,
        totalCostVnd: cart.reduce((s, i) => s + i.costPrice * i.qty, 0),
        paymentMethod,
        receivedVnd: payload.receivedVnd,
        changeVnd: paymentMethod === 'cash' ? Math.max(0, payload.receivedVnd - finalPayableVnd) : 0,
        note: payload.note ? `${payload.note} (Lưu ngoại tuyến)` : 'Lưu ngoại tuyến — sẽ tự đồng bộ khi có mạng',
        createdAt: now,
      };
      setReceipts((prev) => [localReceipt, ...prev]);
      setActiveReceipt(localReceipt);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountPct(0);
      setVoucherInput('');
      setAppliedVoucher(null);
      setVoucherError('');
      setUsePrepaidWallet(false);
      setReceivedVnd(0);
      setNote('');
      setNotice(
        lang === 'vi'
          ? `Đang ngoại tuyến: Đã lưu hóa đơn ${offlineCode} vào hàng đợi và sẵn sàng in nhiệt K80. Hệ thống sẽ tự đồng bộ trừ kho khi có mạng!`
          : `Offline mode: Queued ${offlineCode} for automatic sync once online. K80 receipt ready to print!`
      );
    };

    try {
      if (forceOfflineMode || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        saveOfflineReceipt();
        return;
      }

      const res = await fetch('/api/pos/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Thanh toán tại quầy thất bại.');
      const receipt = data.item as PosReceiptRecord;

      // Commit gift voucher usage if applied
      if (appliedVoucher) {
        fetch('/api/vouchers/redeem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: appliedVoucher.code,
            orderAmountVnd: baseRemaining,
            commit: true,
          }),
        }).catch(() => {});
      }

      // Deduct prepaid wallet balance if enabled
      if (finalWalletDeductVnd > 0 && matchedWallet) {
        await fetch('/api/prepaid-wallets/deduct', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerPhone: matchedWallet.customerPhone,
            amountVnd: finalWalletDeductVnd,
            referenceCode: receipt.receiptCode,
            actorName,
          }),
        }).catch(() => {});
        loadWallets();
      }

      // Redeem loyalty points if enabled, then earn new points if customer phone provided
      const cleanCustomerPhone = receipt.customerPhone.replace(/[^\d+]/g, '').replace(/^\+?84/, '0');
      if (finalLoyaltyPoints > 0 && matchedLoyalty) {
        await fetch('/api/loyalty/redeem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerPhone: matchedLoyalty.customerPhone,
            points: finalLoyaltyPoints,
            referenceCode: receipt.receiptCode,
            actorName,
          }),
        }).catch(() => {});
      }
      if (cleanCustomerPhone.length >= 8 && receipt.totalVnd >= 100_000) {
        await fetch('/api/loyalty/earn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerPhone: cleanCustomerPhone,
            customerName: receipt.customerName,
            spendVnd: receipt.totalVnd,
            referenceCode: receipt.receiptCode,
            actorName,
          }),
        }).catch(() => {});
        loadLoyaltyMembers();
      } else if (finalLoyaltyPoints > 0) {
        loadLoyaltyMembers();
      }

      // Sync order into CRM ledger
      const itemsSummary = cart.map((i) => `${i.name} × ${i.qty}`).join(', ');
      await createOrder(uid, {
        customerName: receipt.customerName,
        customerPhone: receipt.customerPhone || '0000000000',
        itemsSummary: `[Quầy ${receipt.receiptCode}] ${itemsSummary}`,
        amount: receipt.totalVnd,
        currency: 'VND',
        paymentMethod: paymentMethod === 'momo' ? 'momo' : paymentMethod === 'card' ? 'visa_mc' : 'vietqr',
        bankCode: 'POS',
        assignedTo: actorName,
      });

      await onRefreshProducts();
      paidDisplayHoldRef.current = Date.now() + 8000;
      broadcastCustomerDisplay({
        storeName: loadMerchantBankConfig().accountName
          ? `Cửa hàng ${loadMerchantBankConfig().accountName}`
          : 'Cửa hàng Kova',
        cashierName: actorName,
        status: 'paid',
        items: receipt.items.map((c) => ({
          name: c.name,
          qty: c.qty,
          unitPrice: c.unitPrice,
          lineTotal: c.unitPrice * c.qty,
        })),
        subtotalVnd: receipt.subtotalVnd,
        discountVnd: receipt.discountVnd,
        grandTotalVnd: receipt.totalVnd,
        paymentMethod:
          paymentMethod === 'vietqr' || paymentMethod === 'momo'
            ? 'vietqr'
            : paymentMethod === 'card'
            ? 'card'
            : 'cash',
        receiptCode: receipt.receiptCode,
        updatedAt: new Date().toISOString(),
      });
      setReceipts((prev) => [receipt, ...prev]);
      setActiveReceipt(receipt);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setDiscountPct(0);
      setVoucherInput('');
      setAppliedVoucher(null);
      setVoucherError('');
      setUsePrepaidWallet(false);
      setUseLoyaltyPoints(false);
      setReceivedVnd(0);
      setNote('');
      setNotice(
        lang === 'vi'
          ? `Thanh toán thành công ${receipt.receiptCode} · Đã tự trừ kho & ghi sổ quỹ Thu${finalWalletDeductVnd > 0 ? ` (trừ ví ${formatCurrency(finalWalletDeductVnd, 'VND')})` : ''}${cleanCustomerPhone.length >= 8 && receipt.totalVnd >= 100_000 ? ' · Đã tích điểm thành viên' : ''}!`
          : `Completed ${receipt.receiptCode} · Stock deducted & Cashflow recorded!`
      );
    } catch (err) {
      if (err instanceof TypeError) {
        saveOfflineReceipt();
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi thanh toán tại quầy.');
      }
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Header */}
      <div className="flex flex-col 2xl:flex-row 2xl:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <ShoppingCart className="w-6 h-6 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>{lang === 'vi' ? 'Bán hàng tại Quầy & Quét mã vạch' : 'Retail POS & Barcode Checkout'}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'vi'
              ? 'Quét mã hàng siêu tốc, giữ giỏ chờ, áp mã ưu đãi & ví trả trước, tự hiện VietQR, chốt ca két tiền và in hóa đơn nhiệt K80.'
              : 'Fast SKU barcode checkout, held carts, vouchers & prepaid wallets, live VietQR, cash drawer shift close, and K80 thermal receipt print.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Offline POS Queue Toggle */}
          <button
            type="button"
            onClick={() => setForceOfflineMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              forceOfflineMode || !isOnline
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            title="Bật chế độ lưu đơn tạm khi Wi-Fi cửa hàng yếu hoặc mất mạng"
          >
            {forceOfflineMode || !isOnline ? (
              <WifiOff className="w-3.5 h-3.5" />
            ) : (
              <Wifi className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span>
              {!isOnline
                ? 'Đang mất mạng (Offline)'
                : forceOfflineMode
                  ? 'POS Ngoại tuyến: BẬT'
                  : 'POS Ngoại tuyến'}
            </span>
          </button>

          {offlineQueue.pendingCount > 0 && (
            <button
              type="button"
              onClick={() => setShowOfflineQueue((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${offlineQueue.syncing ? 'animate-spin' : ''}`} />
              <span>Chờ đồng bộ ({offlineQueue.pendingCount})</span>
            </button>
          )}

          {/* Quick In-Counter Exchange Button */}
          <button
            type="button"
            onClick={() => setExchangeModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Đổi hàng nhanh</span>
          </button>

          {/* Customer Secondary Counter Display Controls */}
          {onOpenCustomerDisplay && (
            <button
              type="button"
              onClick={onOpenCustomerDisplay}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 px-3 py-1.5 text-xs font-semibold text-sky-800 dark:text-sky-300 hover:bg-sky-100 cursor-pointer transition-colors"
              title="Xem màn hình phụ hướng về phía khách hàng"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Màn hình khách</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyDisplayLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
            title="Sao chép đường dẫn mở màn hình phụ trên máy tính bảng tại quầy"
          >
            {displayLinkCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700 dark:text-emerald-400">Đã chép link quầy</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                <span>Chép link màn hình phụ</span>
              </>
            )}
          </button>

          {/* Cash Register Shift Button */}
          <button
            type="button"
            onClick={() => setShiftModalOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              activeShift
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                : 'border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100'
            }`}
          >
            <Banknote className="w-3.5 h-3.5" />
            <span>
              {activeShift
                ? lang === 'vi'
                  ? `Chốt ca ${activeShift.shiftCode}`
                  : `Close ${activeShift.shiftCode}`
                : lang === 'vi'
                  ? 'Mở ca Thu ngân'
                  : 'Open Cash Shift'}
            </span>
          </button>

          {/* Held Carts Bar */}
          {heldCarts.length > 0 &&
            heldCarts.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => handleResumeHeldCart(h)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>
                  {h.label} ({h.items.length})
                </span>
              </button>
            ))}
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}
      {offlineQueue.lastSyncMsg && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{offlineQueue.lastSyncMsg}</span>
        </div>
      )}
      {(showOfflineQueue || (offlineQueue.pendingCount > 0 && (!isOnline || forceOfflineMode))) &&
        offlineQueue.pendingCount > 0 && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <WifiOff className="w-4 h-4 shrink-0" />
                <span>
                  Hàng đợi đơn POS ngoại tuyến ({offlineQueue.pendingCount} hóa đơn chờ đẩy lên máy chủ & trừ kho)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={offlineQueue.syncing || !isOnline}
                  onClick={() => void offlineQueue.syncNow()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${offlineQueue.syncing ? 'animate-spin' : ''}`} />
                  {offlineQueue.syncing ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowOfflineQueue(false)}
                  className="p-1.5 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="divide-y divide-amber-200/70 dark:divide-amber-900/60 rounded-lg border border-amber-200/70 dark:border-amber-900/60 bg-white dark:bg-slate-900">
              {offlineQueue.queue.map((item) => (
                <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono-num">
                      Lưu lúc {new Date(item.createdAt).toLocaleTimeString('vi-VN')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => offlineQueue.removeItem(item.id)}
                    className="p-1.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    title="Xóa khỏi hàng đợi"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Mobile POS Quick Switcher (Products vs Cart) */}
      <div className="lg:hidden grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setMobilePosTab('catalog')}
          className={`min-h-[40px] rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            mobilePosTab === 'catalog'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {lang === 'vi' ? `Sản phẩm (${filteredProducts.length})` : `Products (${filteredProducts.length})`}
        </button>
        <button
          type="button"
          onClick={() => setMobilePosTab('cart')}
          className={`min-h-[40px] rounded-lg px-3 py-2 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
            mobilePosTab === 'cart'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <span>
            {lang === 'vi'
              ? `Giỏ hàng (${cart.reduce((s, i) => s + i.qty, 0)})`
              : `Cart (${cart.reduce((s, i) => s + i.qty, 0)})`}
          </span>
          {totalVnd > 0 && (
            <span className="font-mono-num text-[11px] opacity-90">
              · {formatCurrency(totalVnd, 'VND')}
            </span>
          )}
        </button>
      </div>

      {/* Main 2-Column POS Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Barcode Scanner + Product Grid */}
        <div
          className={`lg:col-span-7 space-y-4 ${
            mobilePosTab === 'cart' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-col sm:flex-row gap-2.5">
            <form onSubmit={handleBarcodeSubmit} className="flex-1 flex gap-2">
              <div className="relative flex-1">
                <Barcode className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={barcodeRef}
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder={
                    lang === 'vi'
                      ? 'Quét mã vạch / nhập SKU rồi nhấn Enter...'
                      : 'Scan barcode / enter SKU + Enter...'
                  }
                  className="w-full rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-2 text-xs font-semibold text-white cursor-pointer shrink-0"
              >
                {lang === 'vi' ? 'Thêm' : 'Add'}
              </button>
              <button
                type="button"
                onClick={() => setCameraScannerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer shrink-0 whitespace-nowrap"
                title="Mở Camera quét mã vạch & mã QR"
              >
                <Camera className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Quét Camera</span>
              </button>
            </form>
            <div className="relative sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'vi' ? 'Lọc sản phẩm...' : 'Filter products...'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[540px] overflow-y-auto pr-0.5">
            {filteredProducts.map((prod) => {
              const outOfStock = prod.stock <= 0;
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => addProductToCart(prod)}
                  className={`text-left rounded-xl border p-3 transition-all active:scale-[0.98] cursor-pointer ${
                    outOfStock
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 opacity-65'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono-num text-[10px] font-bold text-indigo-600 dark:text-indigo-400 truncate">
                      {prod.sku}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-mono-num font-semibold ${
                        prod.stock <= prod.lowStockThreshold
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {lang === 'vi' ? 'Tồn' : 'Qty'}: {prod.stock}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 min-h-[2rem]">
                    {prod.name}
                  </div>
                  <div className="mt-2 font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(prod.salePrice, 'VND')}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Recent POS Receipts */}
          {receipts.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-slate-500" />
                  {lang === 'vi' ? 'Hóa đơn POS gần đây' : 'Recent POS Receipts'}
                </span>
                <span className="text-[11px] text-slate-400">{receipts.length}</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                {receipts.slice(0, 10).map((r) => (
                  <div
                    key={r.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {r.receiptCode}{' '}
                        <span className="font-sans font-normal text-slate-500">· {r.customerName}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.items.length} SP · {r.paymentMethod.toUpperCase()} ·{' '}
                        {new Date(r.createdAt).toLocaleTimeString('vi-VN')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(r.totalVnd, 'VND')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveReceipt(r)}
                        className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Active Cart & Checkout */}
        <div
          className={`lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col justify-between space-y-4 ${
            mobilePosTab === 'catalog' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'vi' ? `Giỏ hàng (${cart.reduce((s, i) => s + i.qty, 0)} SP)` : `Cart (${cart.length})`}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleHoldCart}
                  disabled={cart.length === 0}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 disabled:opacity-40 cursor-pointer"
                >
                  <PauseCircle className="w-3.5 h-3.5" />
                  {lang === 'vi' ? 'Giữ giỏ' : 'Hold'}
                </button>
                <button
                  type="button"
                  onClick={() => setCart([])}
                  disabled={cart.length === 0}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] text-slate-500 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={lang === 'vi' ? 'Tên khách (mặc định: Khách lẻ)' : 'Customer name'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder={lang === 'vi' ? 'SĐT tích điểm' : 'Phone (loyalty)'}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:text-white"
              />
            </div>

            {/* Live Price Tier Selector */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 shrink-0">
                <Tag className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                {lang === 'vi' ? 'Bảng giá:' : 'Price Tier:'}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 flex-1">
                {(
                  [
                    { id: 'retail', vi: 'Khách lẻ', en: 'Retail' },
                    { id: 'vip', vi: 'Thân thiết', en: 'VIP' },
                    { id: 'agent_2', vi: 'Đại lý C2', en: 'Agent 2' },
                    { id: 'agent_1', vi: 'Đại lý C1', en: 'Agent 1' },
                  ] as const
                ).map((tItem) => (
                  <button
                    key={tItem.id}
                    type="button"
                    onClick={() => handleChangePriceTier(tItem.id)}
                    className={`rounded-md py-1.5 sm:py-1 text-[11px] sm:text-[10px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      priceTier === tItem.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {lang === 'vi' ? tItem.vi : tItem.en}
                  </button>
                ))}
              </div>
            </div>

            {autoPromoResult.best && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5 min-w-0">
                  <Gift className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {lang === 'vi' ? 'Tự áp dụng KM:' : 'Auto Promo:'} {autoPromoResult.best.name}
                  </span>
                </span>
                <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                  -{formatCurrency(autoPromoResult.savingsVnd, 'VND')}
                </span>
              </div>
            )}

            {/* Cart Lines */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-100 dark:border-slate-800 max-h-60 overflow-y-auto">
              {cart.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  {lang === 'vi'
                    ? 'Chạm sản phẩm bên trái hoặc quét mã SKU để bắt đầu bán.'
                    : 'Tap products on the left or scan a SKU barcode.'}
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.productId} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500">
                        {formatCurrency(item.unitPrice, 'VND')} × {item.qty}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQty(item.productId, -1)}
                        className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center font-mono-num text-xs font-bold">{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.productId, 1)}
                        className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <div className="w-20 text-right font-mono-num text-xs font-bold text-slate-900 dark:text-white">
                        {formatCurrency(item.unitPrice * item.qty, 'VND')}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Payment Summary */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 items-center">
              <label className="text-xs text-slate-600 dark:text-slate-400">
                {lang === 'vi'
                  ? `Chiết khấu (%) · Tối đa ${maxAllowedDiscount}%`
                  : `Discount (%) · Max ${maxAllowedDiscount}%`}
              </label>
              <input
                type="number"
                min={0}
                max={maxAllowedDiscount}
                disabled={!perms.canEditDiscounts}
                value={Math.min(discountPct, maxAllowedDiscount)}
                onChange={(e) =>
                  setDiscountPct(Math.max(0, Math.min(maxAllowedDiscount, Number(e.target.value) || 0)))
                }
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-right text-xs font-mono-num text-slate-900 dark:text-white disabled:opacity-50"
              />
            </div>

            {/* Gift Voucher / Coupon Input */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Ticket className="w-3.5 h-3.5 text-indigo-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={voucherInput}
                    onChange={(e) => {
                      setVoucherInput(e.target.value.toUpperCase());
                      if (voucherError) setVoucherError('');
                    }}
                    placeholder={lang === 'vi' ? 'Nhập mã ưu đãi / phiếu quà tặng...' : 'Enter voucher code...'}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-2.5 py-1.5 text-xs font-mono-num uppercase text-slate-900 dark:text-white"
                  />
                </div>
                {appliedVoucher ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedVoucher(null);
                      setVoucherInput('');
                    }}
                    className="rounded-lg border border-rose-200 dark:border-rose-800 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 cursor-pointer shrink-0"
                  >
                    {lang === 'vi' ? 'Gỡ mã' : 'Remove'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={voucherBusy || !voucherInput.trim()}
                    onClick={handleApplyVoucher}
                    className="rounded-lg bg-slate-900 dark:bg-indigo-600 hover:opacity-90 disabled:opacity-40 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer shrink-0"
                  >
                    {voucherBusy ? '...' : lang === 'vi' ? 'Áp mã' : 'Apply'}
                  </button>
                )}
              </div>
              {appliedVoucher && (
                <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 flex items-center justify-between bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-lg px-2.5 py-1">
                  <span>
                    {lang === 'vi' ? `Đã áp mã ${appliedVoucher.code}` : `Applied ${appliedVoucher.code}`}
                  </span>
                  <span className="font-mono-num font-bold">
                    -{formatCurrency(voucherDiscountVnd, 'VND')}
                  </span>
                </div>
              )}
              {voucherError && (
                <div className="text-[11px] text-rose-600 dark:text-rose-400">{voucherError}</div>
              )}
            </div>

            {/* Matched Prepaid Customer Wallet */}
            {matchedWallet && matchedWallet.balanceVnd > 0 && (
              <label className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 px-3 py-2 text-xs cursor-pointer">
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={usePrepaidWallet}
                    onChange={(e) => setUsePrepaidWallet(e.target.checked)}
                    className="rounded border-indigo-400"
                  />
                  <Wallet className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-indigo-900 dark:text-indigo-200 truncate">
                      {lang === 'vi'
                        ? `Trừ Ví trả trước (${matchedWallet.customerName})`
                        : `Use Prepaid Wallet (${matchedWallet.customerName})`}
                    </div>
                    <div className="text-[10px] text-indigo-700 dark:text-indigo-300 font-mono-num">
                      {lang === 'vi' ? 'Số dư khả dụng:' : 'Available:'}{' '}
                      {formatCurrency(matchedWallet.balanceVnd, 'VND')}
                    </div>
                  </div>
                </div>
                {walletDeductionVnd > 0 && (
                  <span className="font-mono-num font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                    -{formatCurrency(walletDeductionVnd, 'VND')}
                  </span>
                )}
              </label>
            )}

            {/* Matched Loyalty Member Points Redemption */}
            {matchedLoyalty && matchedLoyalty.pointsBalance > 0 && (
              <label className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/30 px-3 py-2 text-xs cursor-pointer">
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={useLoyaltyPoints}
                    onChange={(e) => setUseLoyaltyPoints(e.target.checked)}
                    className="rounded border-amber-400"
                  />
                  <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-amber-900 dark:text-amber-200 truncate">
                      {lang === 'vi'
                        ? `Đổi điểm Thành viên (${matchedLoyalty.customerName})`
                        : `Redeem Points (${matchedLoyalty.customerName})`}
                    </div>
                    <div className="text-[10px] text-amber-700 dark:text-amber-300 font-mono-num">
                      {lang === 'vi' ? 'Đang có:' : 'Balance:'}{' '}
                      {matchedLoyalty.pointsBalance.toLocaleString('vi-VN')}{' '}
                      {lang === 'vi' ? 'điểm' : 'pts'} (≈{' '}
                      {formatCurrency(matchedLoyalty.pointsBalance * 1000, 'VND')})
                    </div>
                  </div>
                </div>
                {loyaltyDiscountVnd > 0 && (
                  <span className="font-mono-num font-bold text-amber-700 dark:text-amber-300 shrink-0">
                    -{formatCurrency(loyaltyDiscountVnd, 'VND')}
                  </span>
                )}
              </label>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'cash', label: lang === 'vi' ? 'Tiền mặt' : 'Cash' },
                  { id: 'vietqr', label: 'VietQR' },
                  { id: 'momo', label: 'MoMo' },
                  { id: 'card', label: lang === 'vi' ? 'Thẻ' : 'Card' },
                ] as const
              ).map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setPaymentMethod(pm.id)}
                  className={`rounded-lg border py-2 sm:py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    paymentMethod === pm.id
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {pm.label}
                </button>
              ))}
            </div>

            {paymentMethod === 'cash' && payableAfterWalletVnd > 0 && (
              <div className="grid grid-cols-2 gap-2.5 items-center">
                <label className="text-xs text-slate-600 dark:text-slate-400">
                  {lang === 'vi' ? 'Tiền khách đưa' : 'Cash Received'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={receivedVnd || ''}
                  onChange={(e) => setReceivedVnd(Math.max(0, Number(e.target.value) || 0))}
                  placeholder={String(payableAfterWalletVnd)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-right text-xs font-mono-num text-slate-900 dark:text-white"
                />
              </div>
            )}

            {paymentMethod === 'vietqr' && qrUrl && (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-3 flex items-center gap-3">
                <img src={qrUrl} alt="VietQR POS" className="w-20 h-20 rounded-lg bg-white p-1" />
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-indigo-800 dark:text-indigo-300 flex items-center gap-1">
                    <QrCode className="w-3.5 h-3.5" />
                    VietQR Tự động
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    Khách quét mã thanh toán đúng{' '}
                    <strong>{formatCurrency(payableAfterWalletVnd, 'VND')}</strong>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>{lang === 'vi' ? 'Tạm tính:' : 'Subtotal:'}</span>
                <span className="font-mono-num">{formatCurrency(subtotalVnd, 'VND')}</span>
              </div>
              {discountVnd > 0 && (
                <div className="flex justify-between text-rose-600 dark:text-rose-400">
                  <span>{lang === 'vi' ? 'Giảm giá & ưu đãi:' : 'Discount:'}</span>
                  <span className="font-mono-num">-{formatCurrency(discountVnd, 'VND')}</span>
                </div>
              )}
              {walletDeductionVnd > 0 && (
                <div className="flex justify-between text-indigo-600 dark:text-indigo-400">
                  <span>{lang === 'vi' ? 'Trừ Ví trả trước:' : 'Prepaid Wallet:'}</span>
                  <span className="font-mono-num">-{formatCurrency(walletDeductionVnd, 'VND')}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-1 border-t border-slate-200 dark:border-slate-800">
                <span>{lang === 'vi' ? 'Cần thu thêm:' : 'Total Due:'}</span>
                <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(payableAfterWalletVnd, 'VND')}
                </span>
              </div>
              {paymentMethod === 'cash' && changeVnd > 0 && (
                <div className="flex justify-between text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                  <span>{lang === 'vi' ? 'Tiền thừa trả khách:' : 'Change:'}</span>
                  <span className="font-mono-num">{formatCurrency(changeVnd, 'VND')}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleCheckout}
              disabled={checkingOut || cart.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {checkingOut ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CreditCard className="w-4 h-4" />
              )}
              <span>
                {lang === 'vi'
                  ? `Thu tiền & In hóa đơn K80 (${formatCurrency(payableAfterWalletVnd, 'VND')})`
                  : `Charge & Print K80 (${formatCurrency(payableAfterWalletVnd, 'VND')})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Thermal K80 Receipt Modal */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white text-slate-900 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between print:hidden">
              <span className="text-xs font-bold">Hóa đơn nhiệt K80 · {activeReceipt.receiptCode}</span>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 font-mono text-xs space-y-3">
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                <div className="text-sm font-bold">KOVACRM STORE</div>
                <div className="text-[11px] text-slate-500">PHIẾU THANH TOÁN BÁN LẺ</div>
                <div className="text-[11px] mt-1">
                  Số: {activeReceipt.receiptCode} · {new Date(activeReceipt.createdAt).toLocaleString('vi-VN')}
                </div>
                <div className="text-[11px]">
                  KH: {activeReceipt.customerName} {activeReceipt.customerPhone ? `(${activeReceipt.customerPhone})` : ''}
                </div>
              </div>
              <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3">
                {activeReceipt.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <div className="truncate">
                      {it.name} (x{it.qty})
                    </div>
                    <div className="shrink-0 font-bold">
                      {formatCurrency(it.unitPrice * it.qty, 'VND')}
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Tạm tính:</span>
                  <span>{formatCurrency(activeReceipt.subtotalVnd, 'VND')}</span>
                </div>
                {activeReceipt.discountVnd > 0 && (
                  <div className="flex justify-between">
                    <span>Giảm giá:</span>
                    <span>-{formatCurrency(activeReceipt.discountVnd, 'VND')}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-1 border-t border-slate-200">
                  <span>TỔNG CỘNG:</span>
                  <span>{formatCurrency(activeReceipt.totalVnd, 'VND')}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Thanh toán ({activeReceipt.paymentMethod.toUpperCase()}):</span>
                  <span>{formatCurrency(activeReceipt.receivedVnd, 'VND')}</span>
                </div>
                {activeReceipt.changeVnd > 0 && (
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>Tiền thừa:</span>
                    <span>{formatCurrency(activeReceipt.changeVnd, 'VND')}</span>
                  </div>
                )}
              </div>
              <div className="text-center text-[10px] text-slate-500 pt-2 border-t border-dashed border-slate-300">
                Thu ngân: {activeReceipt.cashierName} · Cảm ơn Quý khách!
              </div>
            </div>
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
              >
                {lang === 'vi' ? 'Đóng' : 'Close'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                {lang === 'vi' ? 'In Bill K80' : 'Print Receipt'}
              </button>
            </div>
          </div>
        </div>
      )}
      <PosShiftCloseModal
        open={shiftModalOpen}
        onClose={() => setShiftModalOpen(false)}
        lang={lang}
        cashierName={actorName}
        onShiftUpdated={(shift) => setActiveShift(shift)}
      />
      <PosExchangeModal
        isOpen={exchangeModalOpen}
        onClose={() => setExchangeModalOpen(false)}
        products={products}
        actorName={actorName}
        onRefreshProducts={() => {
          void onRefreshProducts();
        }}
      />
      <CameraBarcodeScannerModal
        open={cameraScannerOpen}
        onClose={() => setCameraScannerOpen(false)}
        products={products}
        title="Quét mã vạch Camera thêm nhanh vào giỏ POS"
        subtitle="Hướng camera vào mã vạch sản phẩm hoặc mã QR SKU để thêm trực tiếp vào đơn bán hàng."
        onDetected={(code, matched) => {
          if (matched) {
            addProductToCart(matched);
            setNotice(`Đã quét camera & thêm ${matched.name} (${matched.sku}) vào giỏ`);
            setTimeout(() => setNotice(null), 2500);
          } else {
            setBarcodeInput(code);
            setErrorMsg(`Đã quét mã "${code}" nhưng chưa khớp SKU nào trong kho.`);
          }
        }}
      />
    </div>
  );
};
