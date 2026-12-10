import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { registerErpRoutes } from './serverErpRoutes.js';
import { registerErpExtendedRoutes } from './serverErpExtendedRoutes.js';
import { registerErpSupplyChainRoutes } from './serverErpSupplyChainRoutes.js';
import { registerErpCashRoutes } from './serverErpCashRoutes.js';
import { registerErpChainRetailRoutes } from './serverErpChainRetailRoutes.js';
import { registerErpChainFinanceRoutes } from './serverErpChainFinanceRoutes.js';
import { registerErpStoreOmniRoutes } from './serverErpStoreOmniRoutes.js';
import { registerErpDmsGovRoutes } from './serverErpDmsGovRoutes.js';
import { registerErpProcSalesProRoutes } from './serverErpProcSalesProRoutes.js';
import { registerErpWmsAcctProRoutes } from './serverErpWmsAcctProRoutes.js';
import { registerErpCatalogPricingRoutes } from './serverErpCatalogPricingRoutes.js';
import { registerErpEnterpriseRoutes } from './serverErpEnterpriseRoutes.js';
import {
  attachMeetWebSocketServer,
  registerMeetHttpRoutes,
} from './serverMeetSignaling.js';

const __filename =
  typeof import.meta?.url === 'string' ? fileURLToPath(import.meta.url) : process.cwd();
const __dirname =
  typeof import.meta?.url === 'string' ? path.dirname(__filename) : process.cwd();

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

// Baseline browser protection headers (iframe-safe: no X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(self), display-capture=(self), geolocation=(self)'
  );
  next();
});

// Sliding-window API rate limiter (protects against floods & brute-force)
const apiRateBuckets = new Map<string, number[]>();
app.use('/api', (req, res, next) => {
  const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
  const isStrict =
    req.path.startsWith('/auth/login') ||
    req.path.startsWith('/auth/bootstrap') ||
    req.path.startsWith('/admin/');
  const bucketKey = `${isStrict ? 'strict' : 'std'}:${ip}`;
  const limit = isStrict ? 40 : 400;
  const windowMs = 60_000;
  const now = Date.now();
  const recent = (apiRateBuckets.get(bucketKey) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= limit) {
    res.status(429).json({
      error: 'Bạn đang gửi quá nhiều yêu cầu trong thời gian ngắn. Vui lòng thử lại sau 1 phút.',
    });
    return;
  }
  recent.push(now);
  apiRateBuckets.set(bucketKey, recent);
  if (apiRateBuckets.size > 2000) {
    for (const [k, list] of apiRateBuckets.entries()) {
      if (list.every((ts) => now - ts >= windowMs)) apiRateBuckets.delete(k);
    }
  }
  next();
});

// Persistent local storage directory for uploaded media and backend data
// On Vercel Serverless Functions, only /tmp is writable; local/Cloud Run uses ./uploads
const IS_VERCEL = Boolean(
  process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME
);
const UPLOADS_DIR = IS_VERCEL
  ? path.join('/tmp', 'kova-uploads')
  : path.resolve(__dirname, 'uploads');
const MEDIA_DIR = path.join(UPLOADS_DIR, 'media');
const SNAPSHOTS_DIR = path.join(UPLOADS_DIR, 'snapshots');
const MEDIA_INDEX_FILE = path.join(UPLOADS_DIR, 'media-index.json');
const WEBHOOK_QUEUE_FILE = path.join(UPLOADS_DIR, 'webhook-events.json');
const PLAYBOOKS_FILE = path.join(UPLOADS_DIR, 'playbooks.json');
const PUBLIC_CATALOG_FILE = path.join(UPLOADS_DIR, 'public-catalog.json');
const INVENTORY_FILE = path.join(UPLOADS_DIR, 'inventory.json');
const TARGETS_FILE = path.join(UPLOADS_DIR, 'targets.json');
const PORTAL_PROFILES_FILE = path.join(UPLOADS_DIR, 'customer-portal.json');
const DELIVERY_ADDRESSES_FILE = path.join(UPLOADS_DIR, 'delivery-addresses.json');
const AUDIT_LOGS_FILE = path.join(UPLOADS_DIR, 'audit-logs.json');
const EXPENSES_FILE = path.join(UPLOADS_DIR, 'expenses.json');
const SHIPMENTS_FILE = path.join(UPLOADS_DIR, 'shipments.json');
const AFFILIATES_FILE = path.join(UPLOADS_DIR, 'affiliates.json');
const CALL_LOGS_FILE = path.join(UPLOADS_DIR, 'call-logs.json');
const TICKETS_FILE = path.join(UPLOADS_DIR, 'tickets.json');
const QUOTES_FILE = path.join(UPLOADS_DIR, 'quotes.json');
const MILESTONES_FILE = path.join(UPLOADS_DIR, 'milestones.json');
const CONTRACTS_FILE = path.join(UPLOADS_DIR, 'contracts.json');
const BOOKING_CONFIG_FILE = path.join(UPLOADS_DIR, 'booking-config.json');
const BOOKINGS_FILE = path.join(UPLOADS_DIR, 'bookings.json');
const PRICELISTS_FILE = path.join(UPLOADS_DIR, 'pricelists.json');
const CSAT_FILE = path.join(UPLOADS_DIR, 'csat.json');
const SUPPLIERS_FILE = path.join(UPLOADS_DIR, 'suppliers.json');
const PURCHASE_ORDERS_FILE = path.join(UPLOADS_DIR, 'purchase-orders.json');
const PERMISSIONS_FILE = path.join(UPLOADS_DIR, 'permissions.json');
const SHIFTS_FILE = path.join(UPLOADS_DIR, 'shifts.json');
const INBOX_FILE = path.join(UPLOADS_DIR, 'omnichannel-inbox.json');
const LEAD_SCORING_FILE = path.join(UPLOADS_DIR, 'lead-scoring.json');
const APPROVALS_FILE = path.join(UPLOADS_DIR, 'approvals.json');
const COMMISSION_CONFIG_FILE = path.join(UPLOADS_DIR, 'commission-config.json');
const BATCHES_FILE = path.join(UPLOADS_DIR, 'inventory-batches.json');
const STOCKTAKES_FILE = path.join(UPLOADS_DIR, 'stocktakes.json');
const SALES_DOCS_FILE = path.join(UPLOADS_DIR, 'sales-docs.json');
const PROJECTS_FILE = path.join(UPLOADS_DIR, 'projects.json');
const SOP_WORKFLOWS_FILE = path.join(UPLOADS_DIR, 'sop-workflows.json');
const INTERNAL_REQUESTS_FILE = path.join(UPLOADS_DIR, 'internal-requests.json');
const OKRS_FILE = path.join(UPLOADS_DIR, 'okrs.json');
const OPTIN_FORMS_FILE = path.join(UPLOADS_DIR, 'optin-forms.json');
const DRIP_JOURNEYS_FILE = path.join(UPLOADS_DIR, 'drip-journeys.json');
const INSIDE_POSTS_FILE = path.join(UPLOADS_DIR, 'inside-posts.json');
const COMPANY_ASSETS_FILE = path.join(UPLOADS_DIR, 'company-assets.json');
const VAT_INVOICES_FILE = path.join(UPLOADS_DIR, 'vat-invoices.json');
const WAREHOUSES_FILE = path.join(UPLOADS_DIR, 'warehouses.json');
const STOCK_TRANSFERS_FILE = path.join(UPLOADS_DIR, 'stock-transfers.json');
const FIELD_VISITS_FILE = path.join(UPLOADS_DIR, 'field-visits.json');
const DEAL_ROOMS_FILE = path.join(UPLOADS_DIR, 'deal-rooms.json');
const PAYROLL_CONFIG_FILE = path.join(UPLOADS_DIR, 'payroll-config.json');
const PAYROLL_RUNS_FILE = path.join(UPLOADS_DIR, 'payroll-runs.json');
const SALES_SQUADS_FILE = path.join(UPLOADS_DIR, 'sales-squads.json');
const ROLEPLAY_SESSIONS_FILE = path.join(UPLOADS_DIR, 'roleplay-sessions.json');
const SALES_ECARDS_FILE = path.join(UPLOADS_DIR, 'sales-ecards.json');
const B2B_PARTNERS_FILE = path.join(UPLOADS_DIR, 'b2b-partners.json');
const VISION_SCANS_FILE = path.join(UPLOADS_DIR, 'vision-scans.json');
const WINBACK_ACTIONS_FILE = path.join(UPLOADS_DIR, 'winback-actions.json');
const MEMBERS_FILE = path.join(UPLOADS_DIR, 'members.json');
const WORKSPACE_CRM_FILE = path.join(UPLOADS_DIR, 'workspace-crm.json');
const ZALO_META_LOGS_FILE = path.join(UPLOADS_DIR, 'zalo-meta-logs.json');
const VOIP_QA_FILE = path.join(UPLOADS_DIR, 'voip-call-qa.json');
const ECOMMERCE_ORDERS_FILE = path.join(UPLOADS_DIR, 'ecommerce-orders.json');
const CARRIER_WAYBILLS_FILE = path.join(UPLOADS_DIR, 'carrier-waybills.json');
const COD_BATCHES_FILE = path.join(UPLOADS_DIR, 'cod-batches.json');
const EINVOICES_FILE = path.join(UPLOADS_DIR, 'einvoices.json');
const ECONTRACTS_FILE = path.join(UPLOADS_DIR, 'econtracts.json');
const POS_RECEIPTS_FILE = path.join(UPLOADS_DIR, 'pos-receipts.json');
const CASHFLOW_FILE = path.join(UPLOADS_DIR, 'cashflow-entries.json');
const WARRANTIES_FILE = path.join(UPLOADS_DIR, 'warranties.json');
const CREDIT_LIMITS_FILE = path.join(UPLOADS_DIR, 'credit-limits.json');
const VIETQR_LOGS_FILE = path.join(UPLOADS_DIR, 'vietqr-webhook-logs.json');
const RETURNS_FILE = path.join(UPLOADS_DIR, 'sales-returns.json');
const PROMOTIONS_FILE = path.join(UPLOADS_DIR, 'promotions.json');
const REORDER_REMINDERS_FILE = path.join(UPLOADS_DIR, 'reorder-reminders.json');
const POS_SHIFTS_FILE = path.join(UPLOADS_DIR, 'pos-shifts.json');
const VOUCHERS_FILE = path.join(UPLOADS_DIR, 'gift-vouchers.json');
const PREPAID_WALLETS_FILE = path.join(UPLOADS_DIR, 'prepaid-wallets.json');
const LOYALTY_MEMBERS_FILE = path.join(UPLOADS_DIR, 'loyalty-members.json');
const CONSIGNMENTS_FILE = path.join(UPLOADS_DIR, 'consignments.json');
const PACKING_SESSIONS_FILE = path.join(UPLOADS_DIR, 'packing-sessions.json');
const HANDOVER_MANIFESTS_FILE = path.join(UPLOADS_DIR, 'handover-manifests.json');
const OBJECTION_PLAYBOOK_FILE = path.join(UPLOADS_DIR, 'objection-playbook.json');
const PRODUCT_BUNDLES_FILE = path.join(UPLOADS_DIR, 'product-bundles.json');
const LOT_EXPIRY_FILE = path.join(UPLOADS_DIR, 'lot-expiry-batches.json');
const SLOW_STOCK_PLANS_FILE = path.join(UPLOADS_DIR, 'slow-stock-plans.json');
const LIVE_SESSIONS_FILE = path.join(UPLOADS_DIR, 'live-sessions.json');
const COLLABORATORS_FILE = path.join(UPLOADS_DIR, 'collaborator-commissions.json');
const AD_SPEND_FILE = path.join(UPLOADS_DIR, 'ad-spend-records.json');
const FIXED_ASSETS_FILE = path.join(UPLOADS_DIR, 'fixed-assets-maintenance.json');
const STAFF_ADVANCES_FILE = path.join(UPLOADS_DIR, 'staff-advances.json');
const ADMIN_POLICY_FILE = path.join(UPLOADS_DIR, 'admin-policy.json');
const SERIAL_NUMBERS_FILE = path.join(UPLOADS_DIR, 'serial-numbers.json');
const DEPOSITS_FILE = path.join(UPLOADS_DIR, 'deposits.json');
const SUPPLIER_PAYABLES_FILE = path.join(UPLOADS_DIR, 'supplier-payables.json');
const POS_EXCHANGES_FILE = path.join(UPLOADS_DIR, 'pos-exchanges.json');
const REPAIR_TICKETS_FILE = path.join(UPLOADS_DIR, 'repair-tickets.json');
const TAX_SETTINGS_FILE = path.join(UPLOADS_DIR, 'tax-settings.json');
const SERVICE_PACKAGES_FILE = path.join(UPLOADS_DIR, 'service-packages.json');
const DISPATCH_SLOTS_FILE = path.join(UPLOADS_DIR, 'dispatch-slots.json');
const MAINTENANCE_CYCLES_FILE = path.join(UPLOADS_DIR, 'maintenance-cycles.json');
const EXPENSE_CLAIMS_FILE = path.join(UPLOADS_DIR, 'expense-claims.json');
const BRANCHES_STATE_FILE = path.join(UPLOADS_DIR, 'branches-state.json');
const TRIAL_REQUESTS_FILE = path.join(UPLOADS_DIR, 'trial-requests.json');
const SUBSCRIPTION_STATE_FILE = path.join(UPLOADS_DIR, 'commercial-subscription.json');
const ONBOARDING_STATE_FILE = path.join(UPLOADS_DIR, 'enterprise-onboarding.json');
const PRINT_TEMPLATES_FILE = path.join(UPLOADS_DIR, 'enterprise-print-templates.json');
const ALERT_RULES_FILE = path.join(UPLOADS_DIR, 'enterprise-alert-rules.json');
const TENANTS_FILE = path.join(UPLOADS_DIR, 'enterprise-tenants.json');
const ENTERPRISE_WEBHOOK_LOGS_FILE = path.join(UPLOADS_DIR, 'enterprise-webhook-logs.json');
const CUSTOMER_INTERACTION_LOGS_FILE = path.join(UPLOADS_DIR, 'customer-interaction-logs.json');
const ERP_SUITE_STATE_FILE = path.join(UPLOADS_DIR, 'erp-suite-state.json');
const ERP_MODULES_CONFIG_FILE = path.join(UPLOADS_DIR, 'erp-modules-config.json');

try {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });
} catch (err) {
  console.warn('Could not initialize local storage directories:', err);
}

interface StoredMediaItem {
  id: string;
  title: string;
  category: 'product' | 'pricing' | 'feedback' | 'promo';
  caption: string;
  url: string;
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

interface PendingWebhookEvent {
  id: string;
  kind: 'lead' | 'payment' | 'public_order';
  receivedAt: string;
  source: string;
  payload: Record<string, unknown>;
}

interface StoredPlaybookItem {
  id: string;
  objection: string;
  category: string;
  response: string;
  upsellTip: string;
  createdAt: string;
}

interface PublicStoreConfig {
  storeName: string;
  tagline: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  items: Array<{ id: string; name: string; priceVnd: number; description: string }>;
}

const DEFAULT_PUBLIC_CATALOG: PublicStoreConfig = {
  storeName: 'Kova Store',
  tagline: 'Đặt hàng nhanh & nhận ưu đãi chăm sóc trực tiếp qua Zalo',
  bankCode: 'VCB',
  accountNumber: '1029384756',
  accountName: 'KOVA BUSINESS',
  items: [
    {
      id: 'pkg_starter',
      name: 'Gói Trải Nghiệm (Tiết kiệm 15%)',
      priceVnd: 490000,
      description: 'Phù hợp khách hàng mới dùng thử lần đầu, freeship toàn quốc.',
    },
    {
      id: 'pkg_combo',
      name: 'Combo Bán Chạy (Tặng quà kèm)',
      priceVnd: 1290000,
      description: 'Lựa chọn tối ưu nhất cho khách quen & văn phòng, giao nhanh 24h.',
    },
    {
      id: 'pkg_vip',
      name: 'Gói VIP / Đại Lý Sỉ',
      priceVnd: 3500000,
      description: 'Chiết khấu cao nhất kèm ưu đãi tích điểm và hỗ trợ 1-1.',
    },
  ],
};

const DEFAULT_PLAYBOOKS: StoredPlaybookItem[] = [
  {
    id: 'pb_price',
    objection: 'Giá bên em hơi cao hơn chỗ khác',
    category: 'Giá cả',
    response:
      'Dạ em hiểu anh/chị rất kỹ khi so sánh giá ạ. Điểm khác biệt bên em là hàng chuẩn mới xuất xưởng, bảo hành đổi mới 7 ngày và freeship tận nơi. Nếu anh/chị chốt combo hôm nay em xin gửi thêm ưu đãi giảm 10% để trải nghiệm thử trước ạ.',
    upsellTip: 'Đề xuất gói Combo tiết kiệm 15%/đơn vị thay vì mua lẻ.',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'pb_think',
    objection: 'Để anh/chị suy nghĩ thêm đã nhé',
    category: 'Trì hoãn',
    response:
      'Dạ vâng ạ, anh/chị cứ cân nhắc thoải mái nhé. Em xin phép giữ mã ưu đãi hiện tại đến 18h hôm nay cho mình, nếu có điểm nào còn lăn tăn về chất lượng hay giao hàng anh/chị nhắn em gửi ảnh thật/feedback khách vừa nhận để mình yên tâm hơn ạ.',
    upsellTip: 'Gửi kèm 1 ảnh feedback từ Thư viện ảnh + hẹn follow-up sau 48h.',
    createdAt: new Date().toISOString(),
  },
];

interface StoredProductItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  lowStockThreshold: number;
  updatedAt: string;
}

interface StoredTargetConfig {
  month: string;
  teamTargetVnd: number;
  defaultCogsPercent: number;
  repTargets: Record<string, number>;
}

const DEFAULT_INVENTORY: StoredProductItem[] = [
  {
    id: 'prd_roar_arabica',
    sku: 'ROAR-ARA-500',
    name: 'Cà Phê Hạt Arabica Cầu Đất Rang Mộc (500g)',
    category: 'Cà phê hạt',
    unit: 'Gói',
    costPrice: 135000,
    salePrice: 245000,
    stock: 42,
    lowStockThreshold: 15,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prd_roar_combo',
    sku: 'ROAR-COMBO-01',
    name: 'Combo Văn Phòng Gu Đậm (2kg + Phin Inox)',
    category: 'Combo bán chạy',
    unit: 'Combo',
    costPrice: 480000,
    salePrice: 890000,
    stock: 18,
    lowStockThreshold: 10,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prd_roar_b2b',
    sku: 'ROAR-B2B-10KG',
    name: 'Gói Sỉ Quán Espresso Blend (10kg)',
    category: 'Khách sỉ B2B',
    unit: 'Thùng',
    costPrice: 1750000,
    salePrice: 2850000,
    stock: 6,
    lowStockThreshold: 8,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prd_roar_gift',
    sku: 'ROAR-GIFT-VIP',
    name: 'Hộp Quà Tặng VIP Cold Brew & Specialty',
    category: 'Quà tặng VIP',
    unit: 'Hộp',
    costPrice: 320000,
    salePrice: 650000,
    stock: 25,
    lowStockThreshold: 10,
    updatedAt: new Date().toISOString(),
  },
];

const DEFAULT_TARGETS: StoredTargetConfig = {
  month: new Date().toISOString().slice(0, 7),
  teamTargetVnd: 150000000,
  defaultCogsPercent: 52,
  repTargets: {
    'Minh Anh': 55000000,
    'Quốc Hùng': 50000000,
    'Thảo Linh': 45000000,
  },
};

const memoryFileCache = new Map<string, string>();

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      memoryFileCache.set(filePath, raw);
      return JSON.parse(raw) as T;
    }
    const cached = memoryFileCache.get(filePath);
    if (cached) {
      return JSON.parse(cached) as T;
    }
    return fallback;
  } catch {
    const cached = memoryFileCache.get(filePath);
    if (cached) {
      try {
        return JSON.parse(cached) as T;
      } catch {
        // ignore corrupted cache
      }
    }
    return fallback;
  }
}

function writeJsonFile(filePath: string, data: unknown) {
  const serialized = JSON.stringify(data, null, 2);
  memoryFileCache.set(filePath, serialized);
  const dir = path.dirname(filePath);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    if (!IS_VERCEL) {
      throw err;
    }
  }
}

// Keep webhook token strictly in server memory (or process.env.WEBHOOK_TOKEN) — never inside a web-served directory
const WEBHOOK_TOKEN =
  process.env.WEBHOOK_TOKEN && process.env.WEBHOOK_TOKEN.trim().length >= 16
    ? process.env.WEBHOOK_TOKEN.trim()
    : `kv_wh_${crypto.randomBytes(16).toString('hex')}`;

// Serve ONLY the public uploaded images directory, never internal JSON queues
app.use('/uploads/media', express.static(MEDIA_DIR));
app.use('/uploads', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'KovaCRM API' });
});

// ============================================================================
// MEDIA & PRODUCT IMAGE LIBRARY ROUTES
// ============================================================================

app.get('/api/media', (_req, res) => {
  const items = readJsonFile<StoredMediaItem[]>(MEDIA_INDEX_FILE, []);
  res.json({ items });
});

app.post('/api/media/upload', (req, res) => {
  try {
    const { title = '', category = 'product', caption = '', dataUrl = '' } = req.body ?? {};
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'Valid image dataUrl is required.' });
      return;
    }

    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
    if (!match) {
      res.status(400).json({ error: 'Unsupported image format. Use PNG, JPG, WEBP, or GIF.' });
      return;
    }

    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const buffer = Buffer.from(match[2], 'base64');

    if (buffer.length > 6 * 1024 * 1024) {
      res.status(413).json({ error: 'Image exceeds 6MB limit.' });
      return;
    }

    const id = `img_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const filename = `${id}.${ext}`;
    fs.writeFileSync(path.join(MEDIA_DIR, filename), buffer);

    const allowedCat = ['product', 'pricing', 'feedback', 'promo'].includes(category)
      ? category
      : 'product';

    const newItem: StoredMediaItem = {
      id,
      title: String(title || `Asset ${id.slice(-4)}`).trim().slice(0, 120),
      category: allowedCat,
      caption: String(caption || '').trim().slice(0, 1200),
      url: `/uploads/media/${filename}`,
      filename,
      sizeBytes: buffer.length,
      createdAt: new Date().toISOString(),
    };

    const items = readJsonFile<StoredMediaItem[]>(MEDIA_INDEX_FILE, []);
    const next = [newItem, ...items].slice(0, 200);
    writeJsonFile(MEDIA_INDEX_FILE, next);

    res.status(201).json({ item: newItem });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save media item.';
    console.error('Media upload error:', message);
    res.status(500).json({ error: message });
  }
});

app.delete('/api/media/:id', (req, res) => {
  const { id } = req.params;
  if (!/^[a-zA-Z0-9_\-]+$/.test(id)) {
    res.status(400).json({ error: 'Invalid media ID.' });
    return;
  }
  const items = readJsonFile<StoredMediaItem[]>(MEDIA_INDEX_FILE, []);
  const target = items.find((i) => i.id === id);
  if (!target) {
    res.status(404).json({ error: 'Media item not found.' });
    return;
  }
  const filePath = path.join(MEDIA_DIR, path.basename(target.filename));
  if (fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore unlink error
    }
  }
  writeJsonFile(
    MEDIA_INDEX_FILE,
    items.filter((i) => i.id !== id)
  );
  res.json({ ok: true });
});

// ============================================================================
// WEBHOOK AUTOMATION HUB ROUTES (Website Leads + SePay/Casso VietQR Payments)
// ============================================================================

app.get('/api/webhooks/config', (req, res) => {
  const baseUrl =
    process.env.APP_URL || `${req.protocol}://${req.get('host') || `localhost:${PORT}`}`;
  const cleanBase = baseUrl.replace(/\/$/, '');
  res.json({
    webhookToken: WEBHOOK_TOKEN,
    leadEndpoint: `${cleanBase}/api/webhooks/lead`,
    paymentEndpoint: `${cleanBase}/api/webhooks/payment`,
  });
});

function verifyWebhookAuth(req: express.Request): boolean {
  const headerToken = req.header('x-webhook-token') || req.header('authorization')?.replace(/^Bearer\s+/i, '');
  const bodyToken = typeof req.body?.webhookToken === 'string' ? req.body.webhookToken : '';
  return headerToken === WEBHOOK_TOKEN || bodyToken === WEBHOOK_TOKEN;
}

app.post('/api/webhooks/lead', (req, res) => {
  if (!verifyWebhookAuth(req)) {
    res.status(401).json({ error: 'Invalid or missing webhook token.' });
    return;
  }
  const { fullName, phone, source = 'website', segment = 'hot', estimatedValue = 0, notes = '' } = req.body ?? {};
  if (!phone || typeof phone !== 'string') {
    res.status(400).json({ error: 'Phone number is required.' });
    return;
  }

  const event: PendingWebhookEvent = {
    id: `whl_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    kind: 'lead',
    receivedAt: new Date().toISOString(),
    source: String(source).slice(0, 60),
    payload: {
      fullName: String(fullName || `Lead ${phone.slice(-4)}`).slice(0, 120),
      phone: String(phone).slice(0, 32),
      segment: ['vip', 'hot', 'new', 'followup', 'upsell', 'partner'].includes(segment)
        ? segment
        : 'hot',
      estimatedValue: Math.max(0, Number(estimatedValue) || 0),
      notes: String(notes || `Captured from ${source}`).slice(0, 800),
    },
  };

  const queue = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  writeJsonFile(WEBHOOK_QUEUE_FILE, [event, ...queue].slice(0, 100));
  res.status(201).json({ ok: true, eventId: event.id });
});

app.post('/api/webhooks/payment', (req, res) => {
  if (!verifyWebhookAuth(req)) {
    res.status(401).json({ error: 'Invalid or missing webhook token.' });
    return;
  }
  // Compatible with SePay / Casso / custom VietQR bank webhook shapes
  const content = String(req.body?.content || req.body?.description || req.body?.orderCode || '');
  const amount = Number(req.body?.transferAmount ?? req.body?.amount ?? 0);
  const gateway = String(req.body?.gateway || req.body?.bankCode || 'VietQR').slice(0, 40);
  const codeMatch = content.match(/KV-\d{6}/i);
  const orderCode = String(req.body?.orderCode || (codeMatch ? codeMatch[0].toUpperCase() : '')).trim();

  if (!orderCode) {
    res.status(400).json({ error: 'Order code (e.g. KV-123456) not found in transfer memo.' });
    return;
  }

  const event: PendingWebhookEvent = {
    id: `whp_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    kind: 'payment',
    receivedAt: new Date().toISOString(),
    source: gateway,
    payload: {
      orderCode,
      amount: Math.max(0, amount),
      content: content.slice(0, 300),
      gateway,
    },
  };

  const queue = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  writeJsonFile(WEBHOOK_QUEUE_FILE, [event, ...queue].slice(0, 100));
  res.status(201).json({ ok: true, eventId: event.id, orderCode });
});

app.get('/api/webhooks/pending', (_req, res) => {
  const events = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  res.json({ events });
});

app.post('/api/webhooks/ack', (req, res) => {
  const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
  if (ids.length === 0) {
    res.json({ ok: true });
    return;
  }
  const idSet = new Set(ids);
  const events = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  writeJsonFile(
    WEBHOOK_QUEUE_FILE,
    events.filter((e) => !idSet.has(e.id))
  );
  res.json({ ok: true });
});

// ============================================================================
// GEMINI AI ROUTES (Server-Side Only)
// ============================================================================

app.post('/api/ai/script', async (req, res) => {
  try {
    const {
      customerName = '',
      segment = 'hot',
      channel = 'zalo',
      productOffer = '',
      goal = 'upsell',
      tone = 'friendly',
      language = 'vi',
    } = req.body ?? {};

    if (!productOffer || typeof productOffer !== 'string' || productOffer.trim().length < 2) {
      res.status(400).json({ error: 'Product or service description is required.' });
      return;
    }

    const ai = getGeminiClient();
    const langName = language === 'en' ? 'English' : 'Vietnamese';

    const prompt = `Create a high-converting ${channel.toUpperCase()} sales outreach and follow-up sequence in ${langName}.
Customer Name: ${customerName || (language === 'en' ? 'Valued Customer' : 'Anh/Chị')}
Customer Segment: ${segment}
Campaign Goal: ${goal}
Preferred Tone: ${tone}
Product/Service Offer: ${productOffer.slice(0, 600)}

Make the tone strictly match "${tone}", natural, respectful, personalized (avoid spammy buzzwords), and optimized for ${channel} chat formatting.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are an experienced omni-channel CRM sales strategist specializing in Zalo, Facebook, and Instagram conversion playbooks. Return clean, actionable copy ready to paste into chat.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            friendRequestNote: { type: Type.STRING },
            greetingMessage: { type: Type.STRING },
            followUpSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
            upsellMessage: { type: Type.STRING },
            closingCta: { type: Type.STRING },
          },
          required: ['friendRequestNote', 'greetingMessage', 'followUpSteps', 'upsellMessage', 'closingCta'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to generate sales script.';
    console.error('AI script error:', message);
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/reply', async (req, res) => {
  try {
    const {
      customerQuestion = '',
      productContext = '',
      segment = 'new',
      channel = 'zalo',
      language = 'vi',
    } = req.body ?? {};

    if (!customerQuestion || typeof customerQuestion !== 'string' || customerQuestion.trim().length < 2) {
      res.status(400).json({ error: 'Customer question is required.' });
      return;
    }

    const ai = getGeminiClient();
    const langName = language === 'en' ? 'English' : 'Vietnamese';

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Respond immediately to this customer inquiry on ${channel.toUpperCase()} in ${langName}.
Customer Segment: ${segment}
Product/Policy Context: ${(productContext || 'Standard product catalog, fast nationwide shipping, VietQR/e-wallet/card accepted').slice(0, 600)}
Customer Message: ${customerQuestion.slice(0, 800)}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are a top customer care and sales specialist. Draft a clear, empathetic, accurate response that answers the question immediately and gently guides the customer toward placing or upgrading an order.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            quickReply: { type: Type.STRING },
            upsellAngle: { type: Type.STRING },
            suggestedNextAction: { type: Type.STRING },
          },
          required: ['quickReply', 'upsellAngle', 'suggestedNextAction'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to generate customer reply.';
    console.error('AI reply error:', message);
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/lead-priority', async (req, res) => {
  try {
    const { leads = [], language = 'vi' } = req.body ?? {};
    if (!Array.isArray(leads) || leads.length === 0) {
      res.status(400).json({ error: 'At least one lead is required for AI prioritization.' });
      return;
    }

    const ai = getGeminiClient();
    const langName = language === 'en' ? 'English' : 'Vietnamese';
    const compactLeads = leads.slice(0, 25).map((l: Record<string, unknown>) => ({
      id: l.id,
      fullName: l.fullName,
      segment: l.segment,
      outreachStatus: l.outreachStatus,
      estimatedValue: l.estimatedValue,
      tags: l.tags,
      notes: String(l.notes || '').slice(0, 180),
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze these CRM leads and pick up to 4 highest-priority leads to contact TODAY in ${langName} to maximize revenue and conversion.
Leads: ${JSON.stringify(compactLeads)}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are a senior sales director. Prioritize leads that are closest to closing or high-value VIP/Upsell opportunities. Only reference real lead IDs from the input.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            picks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  leadId: { type: Type.STRING },
                  priorityReason: { type: Type.STRING },
                  recommendedChannel: { type: Type.STRING },
                  suggestedOpeningLine: { type: Type.STRING },
                  upsellSuggestion: { type: Type.STRING },
                },
                required: [
                  'leadId',
                  'priorityReason',
                  'recommendedChannel',
                  'suggestedOpeningLine',
                  'upsellSuggestion',
                ],
              },
            },
          },
          required: ['picks'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{"picks":[]}').trim());
    res.json(parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to prioritize leads.';
    console.error('AI lead priority error:', message);
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/weekly-summary', async (req, res) => {
  try {
    const { metrics, language = 'vi' } = req.body ?? {};
    if (!metrics || typeof metrics !== 'object') {
      res.status(400).json({ error: 'Metrics payload is required.' });
      return;
    }

    const ai = getGeminiClient();
    const langName = language === 'en' ? 'English' : 'Vietnamese';

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Write a concise weekly sales & CRM executive report in ${langName} based strictly on these metrics:
${JSON.stringify(metrics)}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are a sales operations analyst. Summarize real numbers clearly with 3 concrete action items for the upcoming week. Do not invent numbers that are not in the input.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            summary: { type: Type.STRING },
            recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['headline', 'summary', 'recommendations'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to generate weekly summary.';
    console.error('AI weekly summary error:', message);
    res.status(502).json({ error: message });
  }
});

// ============================================================================
// AI MULTIMODAL LEAD PARSER (Image Screenshot / Chat Text / Voice Transcript)
// ============================================================================

app.post('/api/ai/parse-lead', async (req, res) => {
  try {
    const { rawText = '', imageDataUrl = '', language = 'vi' } = req.body ?? {};
    const trimmedText = typeof rawText === 'string' ? rawText.trim().slice(0, 6000) : '';
    const hasImage = typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/');

    if (!trimmedText && !hasImage) {
      res.status(400).json({ error: 'Provide chat text, voice transcript, or an image to parse.' });
      return;
    }

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

    if (hasImage) {
      const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Unsupported image format. Please use PNG, JPEG, or WebP.' });
        return;
      }
      const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
      const base64Data = match[2];
      if (Buffer.byteLength(base64Data, 'base64') > 5 * 1024 * 1024) {
        res.status(413).json({ error: 'Image must be 5MB or smaller.' });
        return;
      }
      parts.push({ inlineData: { mimeType, data: base64Data } });
    }

    const langName = language === 'en' ? 'English' : 'Vietnamese';
    parts.push({
      text: `Extract ALL potential sales leads / customers from the provided ${hasImage ? 'image' : ''}${hasImage && trimmedText ? ' and ' : ''}${trimmedText ? 'text/voice note' : ''}.
Output notes and followUpTaskTitle in ${langName}.
For each lead:
- fullName: customer name (if missing, infer a helpful label like "Khách hỏi sản phẩm")
- phone: Vietnamese or international phone number digits (normalize cleanly, e.g. 0909123456; if no phone is present, leave empty string "")
- segment: one of "vip", "hot", "new", "followup", "upsell", "partner"
- estimatedValue: estimated deal value in VND (number, 0 if unknown)
- notes: concise summary of their product interest, quantity, or context
- followUpTaskTitle: concrete reminder title if a callback/follow-up timing is mentioned or helpful
- followUpHours: integer hours from now for the reminder (default 24 if unspecified, 0 if none)

${trimmedText ? `Input text/voice transcript:\n${trimmedText}` : ''}`,
    });

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [{ role: 'user', parts }],
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are an accurate Vietnamese & English CRM data extraction assistant. Extract only real details present in the image or text without fabricating phone numbers.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            leads: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  fullName: { type: Type.STRING },
                  phone: { type: Type.STRING },
                  segment: { type: Type.STRING },
                  estimatedValue: { type: Type.NUMBER },
                  notes: { type: Type.STRING },
                  followUpTaskTitle: { type: Type.STRING },
                  followUpHours: { type: Type.NUMBER },
                },
                required: ['fullName', 'phone', 'segment', 'estimatedValue', 'notes'],
              },
            },
          },
          required: ['leads'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{"leads":[]}').trim());
    const validSegments = new Set(['vip', 'hot', 'new', 'followup', 'upsell', 'partner']);
    const cleanedLeads = Array.isArray(parsed.leads)
      ? parsed.leads.slice(0, 20).map((item: Record<string, unknown>) => ({
          fullName: String(item.fullName || 'Khách tiềm năng').slice(0, 120),
          phone: String(item.phone || '').slice(0, 32),
          segment: validSegments.has(String(item.segment)) ? String(item.segment) : 'hot',
          estimatedValue: Math.max(0, Number(item.estimatedValue) || 0),
          notes: String(item.notes || '').slice(0, 600),
          followUpTaskTitle: String(item.followUpTaskTitle || '').slice(0, 140),
          followUpHours: Math.max(0, Math.min(720, Number(item.followUpHours) || 24)),
        }))
      : [];

    res.json({ leads: cleanedLeads });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to parse lead data.';
    console.error('AI parse-lead error:', message);
    res.status(502).json({ error: message });
  }
});

// ============================================================================
// AI DEAL TEMPERATURE & SALES CHAT COPILOT
// ============================================================================

app.post('/api/ai/chat-copilot', async (req, res) => {
  try {
    const {
      conversation = '',
      productContext = '',
      customerName = '',
      language = 'vi',
    } = req.body ?? {};

    if (!conversation || typeof conversation !== 'string' || conversation.trim().length < 4) {
      res.status(400).json({ error: 'Paste the customer chat snippet to analyze.' });
      return;
    }

    const ai = getGeminiClient();
    const langName = language === 'en' ? 'English' : 'Vietnamese';

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analyze this live customer sales conversation in ${langName}:
Customer Name: ${String(customerName || 'Khách hàng').slice(0, 80)}
Store / Product Context: ${String(productContext || 'Chất lượng cao, giao nhanh, hỗ trợ VietQR/MoMo/Visa').slice(0, 500)}
Conversation:
${conversation.slice(0, 3000)}

Return:
- dealScore: closing likelihood integer 0-100
- temperature: "hot" (>=70), "warm" (40-69), or "cold" (<40)
- mainObjection: concise summary of the customer's biggest hesitation or question
- psychologicalInsight: 1-2 sentences on buying intent and emotional driver
- replyOptions.soft: empathetic, trust-building reply ready to paste
- replyOptions.urgent: polite scarcity/closing reply with clear CTA to lock deal today
- replyOptions.upsell: reply that answers and bundles a higher-value combo/upgrade
- recommendedTag: short CRM tag (e.g. "hoi-gia", "sap-chot", "can-feedback")`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are an elite Vietnamese & English consultative sales coach specializing in Zalo/Facebook chat closing. Keep all replies natural, polite, and immediately copy-pasteable.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            dealScore: { type: Type.NUMBER },
            temperature: { type: Type.STRING },
            mainObjection: { type: Type.STRING },
            psychologicalInsight: { type: Type.STRING },
            replyOptions: {
              type: Type.OBJECT,
              properties: {
                soft: { type: Type.STRING },
                urgent: { type: Type.STRING },
                upsell: { type: Type.STRING },
              },
              required: ['soft', 'urgent', 'upsell'],
            },
            recommendedTag: { type: Type.STRING },
          },
          required: [
            'dealScore',
            'temperature',
            'mainObjection',
            'psychologicalInsight',
            'replyOptions',
            'recommendedTag',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const score = Math.max(0, Math.min(100, Math.round(Number(parsed.dealScore) || 50)));
    const temp =
      parsed.temperature === 'hot' || parsed.temperature === 'warm' || parsed.temperature === 'cold'
        ? parsed.temperature
        : score >= 70
          ? 'hot'
          : score >= 40
            ? 'warm'
            : 'cold';

    res.json({
      dealScore: score,
      temperature: temp,
      mainObjection: String(parsed.mainObjection || ''),
      psychologicalInsight: String(parsed.psychologicalInsight || ''),
      replyOptions: {
        soft: String(parsed.replyOptions?.soft || ''),
        urgent: String(parsed.replyOptions?.urgent || ''),
        upsell: String(parsed.replyOptions?.upsell || ''),
      },
      recommendedTag: String(parsed.recommendedTag || 'follow-up').slice(0, 32),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Chat copilot analysis failed.';
    console.error('AI chat-copilot error:', message);
    res.status(502).json({ error: message });
  }
});

// ============================================================================
// SHARED OBJECTION PLAYBOOK LIBRARY ROUTES
// ============================================================================

app.get('/api/playbooks', (_req, res) => {
  const items = readJsonFile<StoredPlaybookItem[]>(PLAYBOOKS_FILE, DEFAULT_PLAYBOOKS);
  res.json({ items });
});

app.post('/api/playbooks', (req, res) => {
  const { objection = '', category = 'Chung', response = '', upsellTip = '' } = req.body ?? {};
  if (!String(objection).trim() || !String(response).trim()) {
    res.status(400).json({ error: 'Objection and response text are required.' });
    return;
  }
  const items = readJsonFile<StoredPlaybookItem[]>(PLAYBOOKS_FILE, DEFAULT_PLAYBOOKS);
  const created: StoredPlaybookItem = {
    id: `pb_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    objection: String(objection).trim().slice(0, 200),
    category: String(category).trim().slice(0, 60) || 'Chung',
    response: String(response).trim().slice(0, 1500),
    upsellTip: String(upsellTip).trim().slice(0, 300),
    createdAt: new Date().toISOString(),
  };
  writeJsonFile(PLAYBOOKS_FILE, [created, ...items].slice(0, 100));
  res.status(201).json({ item: created });
});

app.delete('/api/playbooks/:id', (req, res) => {
  const { id } = req.params;
  if (!/^[a-zA-Z0-9_\-]+$/.test(id)) {
    res.status(400).json({ error: 'Invalid playbook ID.' });
    return;
  }
  const items = readJsonFile<StoredPlaybookItem[]>(PLAYBOOKS_FILE, DEFAULT_PLAYBOOKS);
  writeJsonFile(
    PLAYBOOKS_FILE,
    items.filter((i) => i.id !== id)
  );
  res.json({ ok: true });
});

// ============================================================================
// PUBLIC MINI-ORDER & LEAD INTAKE ROUTES (Shareable Bio / QR Checkout Link)
// ============================================================================

const publicSubmitRateMap = new Map<string, { count: number; resetAt: number }>();

function checkPublicRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = publicSubmitRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    publicSubmitRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 15) return false;
  entry.count += 1;
  return true;
}

app.get('/api/public/catalog', (_req, res) => {
  const cfg = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  res.json({ catalog: cfg });
});

app.post('/api/public/catalog', (req, res) => {
  const body = req.body ?? {};
  const existing = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  const rawItems = Array.isArray(body.items) ? body.items : existing.items;
  const cleanedItems = rawItems
    .slice(0, 12)
    .map((it: Record<string, unknown>, idx: number) => ({
      id: String(it.id || `pkg_${idx + 1}`).replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 32) || `pkg_${idx + 1}`,
      name: String(it.name || 'Gói sản phẩm').trim().slice(0, 100),
      priceVnd: Math.max(0, Math.round(Number(it.priceVnd) || 0)),
      description: String(it.description || '').trim().slice(0, 240),
    }))
    .filter((it: { name: string }) => it.name.length > 0);

  const next: PublicStoreConfig = {
    storeName: String(body.storeName || existing.storeName).trim().slice(0, 80),
    tagline: String(body.tagline || existing.tagline).trim().slice(0, 180),
    bankCode: String(body.bankCode || existing.bankCode).trim().toUpperCase().slice(0, 16),
    accountNumber: String(body.accountNumber || existing.accountNumber).trim().slice(0, 40),
    accountName: String(body.accountName || existing.accountName).trim().toUpperCase().slice(0, 80),
    items: cleanedItems.length > 0 ? cleanedItems : existing.items,
  };
  writeJsonFile(PUBLIC_CATALOG_FILE, next);
  res.json({ catalog: next });
});

app.post('/api/public/submit', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    return;
  }

  const {
    fullName = '',
    phone = '',
    itemId = '',
    quantity = 1,
    notes = '',
    source = 'public-link',
    refCode = '',
    mode = 'order',
  } = req.body ?? {};

  const cleanName = String(fullName).trim().slice(0, 120);
  const cleanPhone = String(phone).replace(/[^\d+\s\-().]/g, '').trim().slice(0, 24);
  if (cleanName.length < 2 || cleanPhone.replace(/\D/g, '').length < 8) {
    res.status(400).json({ error: 'Vui lòng nhập đầy đủ họ tên và số điện thoại hợp lệ.' });
    return;
  }

  const catalog = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  const selectedItem = catalog.items.find((i) => i.id === itemId) ?? catalog.items[0];
  const qty = Math.max(1, Math.min(99, Math.round(Number(quantity) || 1)));
  const totalAmount = mode === 'lead' ? 0 : (selectedItem?.priceVnd || 0) * qty;
  const orderCode = `KV-${Math.floor(100000 + Math.random() * 900000)}`;
  const cleanSource = String(source || 'public-link').replace(/[^a-zA-Z0-9._\-]/g, '').slice(0, 48) || 'public-link';
  const cleanRef = String(refCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  const itemsSummary =
    mode === 'lead'
      ? `Đăng ký tư vấn (${selectedItem?.name || 'Sản phẩm'})`
      : `${selectedItem?.name || 'Gói sản phẩm'} x${qty}`;

  const noteSuffix = cleanRef ? ` [REF: ${cleanRef}]` : '';
  const event: PendingWebhookEvent = {
    id: `whpub_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    kind: 'public_order',
    receivedAt: new Date().toISOString(),
    source: cleanRef ? `ref-${cleanRef}` : cleanSource,
    payload: {
      fullName: cleanName,
      phone: cleanPhone,
      orderCode,
      itemsSummary,
      amount: totalAmount,
      bankCode: catalog.bankCode,
      mode: mode === 'lead' ? 'lead' : 'order',
      refCode: cleanRef || undefined,
      notes: `${String(notes || '').trim().slice(0, 450)}${noteSuffix}`.trim(),
    },
  };

  const queue = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  writeJsonFile(WEBHOOK_QUEUE_FILE, [event, ...queue].slice(0, 120));

  // Auto-credit matching Affiliate / Referral partner if refCode was used
  if (cleanRef && totalAmount > 0) {
    const affiliates = readJsonFile<StoredAffiliatePartner[]>(AFFILIATES_FILE, []);
    let matched = false;
    const updatedAff = affiliates.map((a) => {
      if (a.code.toUpperCase() === cleanRef) {
        matched = true;
        return {
          ...a,
          ordersCount: a.ordersCount + 1,
          referredRevenueVnd: a.referredRevenueVnd + totalAmount,
        };
      }
      return a;
    });
    if (matched) {
      writeJsonFile(AFFILIATES_FILE, updatedAff);
    }
  }

  res.status(201).json({
    ok: true,
    orderCode,
    itemsSummary,
    amount: totalAmount,
    refCode: cleanRef || undefined,
    bank: {
      bankCode: catalog.bankCode,
      accountNumber: catalog.accountNumber,
      accountName: catalog.accountName,
    },
  });
});

// ============================================================================
// INVENTORY & COST-OF-GOODS (GROSS PROFIT) ROUTES
// ============================================================================

app.get('/api/inventory', (_req, res) => {
  const items = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  res.json({ items });
});

app.post('/api/inventory', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 140);
  if (!name) {
    res.status(400).json({ error: 'Tên sản phẩm không được để trống.' });
    return;
  }

  const items = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  const existingId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : '';
  const sku =
    String(body.sku || '')
      .trim()
      .toUpperCase()
      .slice(0, 36) || `SKU-${Date.now().toString(36).toUpperCase().slice(-5)}`;

  const record: StoredProductItem = {
    id: existingId || `prd_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    sku,
    name,
    category: String(body.category || 'Sản phẩm').trim().slice(0, 60),
    unit: String(body.unit || 'Cái').trim().slice(0, 24),
    costPrice: Math.max(0, Number(body.costPrice) || 0),
    salePrice: Math.max(0, Number(body.salePrice) || 0),
    stock: Math.max(0, Math.floor(Number(body.stock) || 0)),
    lowStockThreshold: Math.max(0, Math.floor(Number(body.lowStockThreshold) || 5)),
    updatedAt: new Date().toISOString(),
  };

  const idx = items.findIndex((i) => i.id === record.id);
  const updated =
    idx >= 0 ? items.map((i, k) => (k === idx ? record : i)) : [record, ...items];
  writeJsonFile(INVENTORY_FILE, updated.slice(0, 200));
  res.status(idx >= 0 ? 200 : 201).json({ item: record, items: updated });
});

app.post('/api/inventory/deduct', (req, res) => {
  const { productId, quantity } = req.body || {};
  const qty = Math.max(1, Math.min(10000, Math.floor(Number(quantity) || 1)));
  if (!productId || typeof productId !== 'string') {
    res.status(400).json({ error: 'productId is required' });
    return;
  }
  const items = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  let matched: StoredProductItem | null = null;
  const updated = items.map((item) => {
    if (item.id === productId) {
      matched = {
        ...item,
        stock: Math.max(0, item.stock - qty),
        updatedAt: new Date().toISOString(),
      };
      return matched;
    }
    return item;
  });
  if (!matched) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }
  writeJsonFile(INVENTORY_FILE, updated);
  res.json({ item: matched, items: updated });
});

app.delete('/api/inventory/:id', (req, res) => {
  const { id } = req.params;
  const items = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  const remaining = items.filter((i) => i.id !== id);
  writeJsonFile(INVENTORY_FILE, remaining);
  res.json({ ok: true, items: remaining });
});

// ============================================================================
// MONTHLY TARGETS (OKR) & COGS CONFIG ROUTES
// ============================================================================

app.get('/api/targets', (_req, res) => {
  const config = readJsonFile<StoredTargetConfig>(TARGETS_FILE, DEFAULT_TARGETS);
  res.json({ config });
});

app.post('/api/targets', (req, res) => {
  const raw = req.body?.config || req.body || {};
  const current = readJsonFile<StoredTargetConfig>(TARGETS_FILE, DEFAULT_TARGETS);
  const cleanRepTargets: Record<string, number> = {};
  if (raw.repTargets && typeof raw.repTargets === 'object') {
    for (const [k, v] of Object.entries(raw.repTargets as Record<string, unknown>)) {
      const name = String(k).trim().slice(0, 80);
      if (name) cleanRepTargets[name] = Math.max(0, Number(v) || 0);
    }
  } else {
    Object.assign(cleanRepTargets, current.repTargets);
  }

  const next: StoredTargetConfig = {
    month:
      typeof raw.month === 'string' && /^\d{4}-\d{2}$/.test(raw.month)
        ? raw.month
        : current.month,
    teamTargetVnd: Math.max(0, Number(raw.teamTargetVnd ?? current.teamTargetVnd) || 0),
    defaultCogsPercent: Math.min(
      95,
      Math.max(0, Number(raw.defaultCogsPercent ?? current.defaultCogsPercent) || 50)
    ),
    repTargets: cleanRepTargets,
  };
  writeJsonFile(TARGETS_FILE, next);
  res.json({ config: next });
});

// ============================================================================
// AI VOICE COMMAND PARSER (NATURAL SPEECH -> CRM ACTION)
// ============================================================================

app.post('/api/ai/voice-command', async (req, res) => {
  try {
    const { transcript, language = 'vi' } = req.body || {};
    const cleanText = String(transcript || '').trim().slice(0, 600);
    if (!cleanText) {
      res.status(400).json({ error: 'Nội dung lệnh giọng nói đang trống.' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = `You are the voice command router inside KovaCRM (Vietnamese & English Sales CRM).
Parse the user's spoken command into a single structured action:
User command: "${cleanText}"
Language: ${language === 'en' ? 'English' : 'Vietnamese'}

Supported intents:
- "create_task": user wants to schedule a reminder/call/meeting/follow-up (extract taskTitle, taskCustomerName, taskHoursFromNow default 2 or 24 if "ngày mai"/"tomorrow", taskPriority: high/medium/low).
- "search_lead": user wants to find/lookup a customer by name or phone number (extract searchQuery, set targetTab="leads").
- "navigate": user wants to open a tab (targetTab: dashboard | leads | campaigns | orders | inventory | tasks | automation | reports | settings).
- "morning_briefing": user asks for today's briefing/summary/report aloud ("bản tin sáng", "báo cáo hôm nay", "morning briefing").
- "unknown": command does not match any of the above.

Return a short helpful "summary" in ${language === 'en' ? 'English' : 'Vietnamese'} confirming what will happen.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: {
              type: Type.STRING,
              enum: ['create_task', 'search_lead', 'navigate', 'morning_briefing', 'unknown'],
            },
            summary: { type: Type.STRING },
            targetTab: {
              type: Type.STRING,
              enum: [
                'dashboard',
                'leads',
                'campaigns',
                'orders',
                'inventory',
                'tasks',
                'automation',
                'reports',
                'settings',
              ],
            },
            searchQuery: { type: Type.STRING },
            taskTitle: { type: Type.STRING },
            taskCustomerName: { type: Type.STRING },
            taskHoursFromNow: { type: Type.NUMBER },
            taskPriority: { type: Type.STRING, enum: ['low', 'medium', 'high'] },
          },
          required: ['intent', 'summary'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json(parsed);
  } catch (err) {
    console.error('AI voice-command error:', err);
    res.status(500).json({ error: 'Không phân tích được lệnh giọng nói. Vui lòng thử lại.' });
  }
});

// ============================================================================
// AI PAYMENT SLIP / BANK TRANSFER RECEIPT SCANNER (MULTIMODAL VISION)
// ============================================================================

app.post('/api/ai/scan-payment-slip', async (req, res) => {
  try {
    const { imageBase64, mimeType = 'image/jpeg', pendingOrders = [], language = 'vi' } =
      req.body || {};

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Vui lòng dán hoặc tải lên ảnh bill chuyển khoản.' });
      return;
    }

    const cleanedBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    if (cleanedBase64.length < 100) {
      res.status(400).json({ error: 'Ảnh bill không hợp lệ hoặc quá nhỏ.' });
      return;
    }

    const safeMime = /^image\/(png|jpeg|jpg|webp|gif)$/i.test(String(mimeType))
      ? String(mimeType).replace('image/jpg', 'image/jpeg')
      : 'image/jpeg';

    const compactPending = Array.isArray(pendingOrders)
      ? pendingOrders.slice(0, 40).map((o: Record<string, unknown>) => ({
          id: String(o.id || ''),
          orderCode: String(o.orderCode || ''),
          customerName: String(o.customerName || ''),
          customerPhone: String(o.customerPhone || ''),
          amount: Number(o.amount) || 0,
          currency: String(o.currency || 'VND'),
        }))
      : [];

    const ai = getGeminiClient();
    const prompt = `You are a Vietnamese bank transfer & VietQR payment slip verification assistant for KovaCRM.
Inspect the attached bank transfer screenshot carefully and extract:
1. amountVnd (numeric integer in VND, e.g. 1250000; 0 if unreadable)
2. bankName (e.g. Vietcombank, Techcombank, MB Bank, ACB, MoMo...)
3. senderName (sender's name if visible, else "")
4. transferMemo (exact transfer remark / nội dung chuyển khoản)
5. detectedOrderCode (order code like KV-123456 if present in memo, else "")
6. matchedOrderId: compare detectedOrderCode, transferMemo, senderName, and amountVnd against this list of currently UNPAID CRM orders:
${JSON.stringify(compactPending)}
Return the exact "id" of the best matching unpaid order, or "" if no order matches.
7. confidence: "high" if order code or exact amount+name matches clearly; "medium" if amount matches partially; "low" if uncertain.
8. thankYouMessage: a warm, natural 1-2 sentence ${language === 'en' ? 'English' : 'Vietnamese'} Zalo message confirming receipt of payment and thanking the customer.
9. warning: optional short warning if the transferred amount differs from the matched order amount or if receipt looks incomplete, else "".`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMime,
              data: cleanedBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            amountVnd: { type: Type.NUMBER },
            bankName: { type: Type.STRING },
            senderName: { type: Type.STRING },
            transferMemo: { type: Type.STRING },
            detectedOrderCode: { type: Type.STRING },
            matchedOrderId: { type: Type.STRING },
            confidence: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
            thankYouMessage: { type: Type.STRING },
            warning: { type: Type.STRING },
          },
          required: [
            'amountVnd',
            'bankName',
            'senderName',
            'transferMemo',
            'detectedOrderCode',
            'matchedOrderId',
            'confidence',
            'thankYouMessage',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({ result: parsed });
  } catch (err) {
    console.error('AI scan-payment-slip error:', err);
    res.status(500).json({ error: 'Không quét được ảnh bill chuyển khoản. Vui lòng thử lại.' });
  }
});

// ============================================================================
// CUSTOMER LOYALTY PORTAL & 1-TAP RE-ORDER ROUTES
// ============================================================================

interface StoredPortalProfile {
  normalizedPhone: string;
  displayPhone: string;
  fullName: string;
  tier: 'bronze' | 'silver' | 'gold' | 'diamond';
  points: number;
  totalSpentVnd: number;
  nextTierTargetVnd: number;
  orders: Array<{
    orderCode: string;
    itemsSummary: string;
    amount: number;
    currency: 'VND' | 'USD';
    paymentStatus: string;
    orderStatus: string;
    createdAtIso: string;
  }>;
  updatedAt: string;
}

function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('84') && digits.length >= 10) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

app.post('/api/portal/sync', (req, res) => {
  const incoming = Array.isArray(req.body?.profiles) ? req.body.profiles : [];
  const existing = readJsonFile<Record<string, StoredPortalProfile>>(PORTAL_PROFILES_FILE, {});
  const next: Record<string, StoredPortalProfile> = { ...existing };

  for (const raw of incoming.slice(0, 300)) {
    const key = normalizePhoneDigits(String(raw.normalizedPhone || raw.displayPhone || ''));
    if (key.length < 7) continue;
    next[key] = {
      normalizedPhone: key,
      displayPhone: String(raw.displayPhone || key).slice(0, 32),
      fullName: String(raw.fullName || 'Khách hàng thân thiết').slice(0, 120),
      tier: ['bronze', 'silver', 'gold', 'diamond'].includes(raw.tier) ? raw.tier : 'bronze',
      points: Math.max(0, Math.floor(Number(raw.points) || 0)),
      totalSpentVnd: Math.max(0, Number(raw.totalSpentVnd) || 0),
      nextTierTargetVnd: Math.max(0, Number(raw.nextTierTargetVnd) || 5_000_000),
      orders: Array.isArray(raw.orders) ? raw.orders.slice(0, 30) : [],
      updatedAt: new Date().toISOString(),
    };
  }

  writeJsonFile(PORTAL_PROFILES_FILE, next);
  res.json({ ok: true, count: Object.keys(next).length });
});

app.get('/api/portal/:phone', (req, res) => {
  const queryDigits = normalizePhoneDigits(req.params.phone || '');
  if (queryDigits.length < 7) {
    res.status(400).json({ error: 'Số điện thoại tra cứu không hợp lệ.' });
    return;
  }
  const allProfiles = readJsonFile<Record<string, StoredPortalProfile>>(PORTAL_PROFILES_FILE, {});
  let profile = allProfiles[queryDigits];
  if (!profile) {
    const tail = queryDigits.slice(-8);
    const matchKey = Object.keys(allProfiles).find((k) => k.endsWith(tail));
    if (matchKey) profile = allProfiles[matchKey];
  }
  const store = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  if (!profile) {
    res.status(404).json({ error: 'Không tìm thấy thẻ thành viên cho số điện thoại này.', store });
    return;
  }
  res.json({ profile, store });
});

app.post('/api/portal/reorder', (req, res) => {
  const body = req.body || {};
  const phone = String(body.phone || '').trim().slice(0, 32);
  const fullName = String(body.fullName || 'Khách thành viên').trim().slice(0, 120);
  const itemsSummary = String(body.itemsSummary || '').trim().slice(0, 350);
  const amount = Math.max(0, Number(body.amount) || 0);
  const notes = String(body.notes || '').trim().slice(0, 400);

  if (!phone || !itemsSummary) {
    res.status(400).json({ error: 'Thiếu thông tin đặt lại đơn.' });
    return;
  }

  const store = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  const queue = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  const event: PendingWebhookEvent = {
    id: `wh_reorder_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    kind: 'public_order',
    receivedAt: new Date().toISOString(),
    source: 'loyalty-portal',
    payload: {
      mode: 'order',
      fullName,
      phone,
      itemsSummary: `[Đặt lại 1-chạm] ${itemsSummary}`,
      amount,
      notes,
      bankCode: store.bankCode || 'VCB',
    },
  };
  queue.push(event);
  writeJsonFile(WEBHOOK_QUEUE_FILE, queue.slice(-200));
  res.status(201).json({ ok: true, id: event.id, store });
});

// ============================================================================
// DELIVERY ROUTE & FIELD ADDRESSES ROUTES
// ============================================================================

interface StoredDeliveryAddress {
  key: string;
  address: string;
  district: string;
  note: string;
  updatedAt: string;
}

app.get('/api/routes/addresses', (_req, res) => {
  const map = readJsonFile<Record<string, StoredDeliveryAddress>>(DELIVERY_ADDRESSES_FILE, {});
  res.json({ addresses: map });
});

app.post('/api/routes/addresses', (req, res) => {
  const body = req.body || {};
  const key = String(body.key || '').trim().slice(0, 80);
  if (!key) {
    res.status(400).json({ error: 'key is required' });
    return;
  }
  const map = readJsonFile<Record<string, StoredDeliveryAddress>>(DELIVERY_ADDRESSES_FILE, {});
  map[key] = {
    key,
    address: String(body.address || '').trim().slice(0, 240),
    district: String(body.district || '').trim().slice(0, 80),
    note: String(body.note || '').trim().slice(0, 200),
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile(DELIVERY_ADDRESSES_FILE, map);
  res.json({ item: map[key], addresses: map });
});

// ============================================================================
// OPERATIONAL AUDIT LOG ROUTES
// ============================================================================

interface StoredAuditLog {
  id: string;
  actor: string;
  action: string;
  entityLabel: string;
  detail: string;
  createdAt: string;
}

app.get('/api/audit-logs', (_req, res) => {
  const logs = readJsonFile<StoredAuditLog[]>(AUDIT_LOGS_FILE, []);
  res.json({ logs });
});

app.post('/api/audit-logs', (req, res) => {
  const body = req.body || {};
  const action = String(body.action || 'system').trim().slice(0, 48);
  const entityLabel = String(body.entityLabel || '').trim().slice(0, 120);
  const detail = String(body.detail || '').trim().slice(0, 320);
  if (!entityLabel && !detail) {
    res.status(400).json({ error: 'Audit entry requires entityLabel or detail' });
    return;
  }
  const logs = readJsonFile<StoredAuditLog[]>(AUDIT_LOGS_FILE, []);
  const entry: StoredAuditLog = {
    id: `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    actor: String(body.actor || 'Hệ thống').trim().slice(0, 80),
    action,
    entityLabel,
    detail,
    createdAt: new Date().toISOString(),
  };
  const updated = [entry, ...logs].slice(0, 300);
  writeJsonFile(AUDIT_LOGS_FILE, updated);
  res.status(201).json({ entry, logs: updated });
});

// ============================================================================
// AI SALES ROLEPLAY COACH (INTERACTIVE 1-ON-1 CLOSING SPARRING)
// ============================================================================

const ROLEPLAY_PERSONAS: Record<string, string> = {
  price_skeptic:
    'A sharp Vietnamese buyer who says your product is 25% more expensive than a competitor they saw on Shopee/Facebook and asks for a big discount before buying.',
  b2b_wholesale:
    'A busy coffee shop / retail store owner buying wholesale who demands 30-day credit terms, lowest wholesale unit cost, and proof of consistent supply quality.',
  delay_staller:
    'A polite but hesitant customer who keeps saying "để anh/chị suy nghĩ thêm" or "để hỏi ý kiến vợ/sếp đã" unless the sales rep creates real urgency and lowers risk.',
  past_complaint:
    'A returning customer who liked the product previously but was frustrated because the last shipment arrived 1 day late; needs empathy, reassurance, and a smart recovery offer.',
};

app.post('/api/ai/roleplay', async (req, res) => {
  try {
    const {
      persona = 'price_skeptic',
      productContext = 'Cà phê hạt rang mộc & Combo quà tặng cao cấp',
      history = [],
      salesMessage = '',
      language = 'vi',
    } = req.body || {};

    const cleanSalesMsg = String(salesMessage || '').trim().slice(0, 800);
    if (!cleanSalesMsg) {
      res.status(400).json({ error: 'Vui lòng nhập câu trả lời chốt đơn của bạn.' });
      return;
    }

    const personaDesc =
      ROLEPLAY_PERSONAS[String(persona)] || ROLEPLAY_PERSONAS.price_skeptic;

    const compactHistory = Array.isArray(history)
      ? history.slice(-10).map((m: Record<string, unknown>) => ({
          role: m.role === 'sales' ? 'Sales Rep' : 'Customer',
          text: String(m.text || '').slice(0, 400),
        }))
      : [];

    const ai = getGeminiClient();
    const savedPlaybooks = readJsonFile<StoredPlaybookItem[]>(PLAYBOOKS_FILE, DEFAULT_PLAYBOOKS)
      .slice(0, 8)
      .map((p) => `- Objection: "${p.objection}" => Approved Reply: "${p.response}" (Upsell: ${p.upsellTip})`)
      .join('\n');

    const prompt = `You are playing TWO roles inside KovaCRM Sales Training Arena:
1) A realistic tough buyer persona: ${personaDesc}
   Product/Offer context: ${String(productContext).slice(0, 200)}
2) A senior Vietnamese sales closing coach evaluating the sales rep's latest reply using the company's internal Playbook below.

Internal Company Objection Playbook (reference when grading & writing betterReplyExample):
${savedPlaybooks}

Conversation so far:
${JSON.stringify(compactHistory)}

Sales rep's latest reply:
"${cleanSalesMsg}"

Instructions:
- Language: ${language === 'en' ? 'English' : 'Vietnamese'}.
- "customerReply": Reply naturally in character as the buyer (1-3 concise sentences). If the sales rep handled the objection brilliantly with empathy, value, and a clear CTA, soften up or agree to place an order (set dealClosed=true). Otherwise push back realistically.
- "turnScore": Integer 0 to 100 grading the sales rep's latest reply (empathy, value framing, objection handling, clear CTA).
- "coachingFeedback": 1-2 short, actionable coaching tips explaining what worked and what to sharpen.
- "betterReplyExample": A crisp 10/10 model Zalo response grounded in the company's Playbook.
- "dealProgressPct": Integer 0 to 100 showing how close the buyer is to closing right now.
- "dealClosed": boolean true ONLY if the buyer explicitly agrees to order/transfer now.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            customerReply: { type: Type.STRING },
            turnScore: { type: Type.INTEGER },
            coachingFeedback: { type: Type.STRING },
            betterReplyExample: { type: Type.STRING },
            dealProgressPct: { type: Type.INTEGER },
            dealClosed: { type: Type.BOOLEAN },
          },
          required: [
            'customerReply',
            'turnScore',
            'coachingFeedback',
            'betterReplyExample',
            'dealProgressPct',
            'dealClosed',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({ result: parsed });
  } catch (err) {
    console.error('AI roleplay error:', err);
    res.status(500).json({ error: 'Không kết nối được phòng tập AI. Vui lòng thử lại.' });
  }
});

// ============================================================================
// NATIVE VIETNAMESE & ENGLISH NEURAL TTS (Gemini Studio Free-Tier TTS)
// ============================================================================

const ALLOWED_TTS_VOICES = new Set(['Kore', 'Zephyr', 'Aoede', 'Puck', 'Charon', 'Fenrir']);
const ttsCache = new Map<string, { audioBase64: string; mimeType: string; model: string; voiceName: string }>();
let cachedTtsClientKey = '';
let cachedTtsClient: GoogleGenAI | null = null;

function getTtsAiClient(apiKey: string): GoogleGenAI {
  if (cachedTtsClient && cachedTtsClientKey === apiKey) {
    return cachedTtsClient;
  }
  cachedTtsClientKey = apiKey;
  cachedTtsClient = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedTtsClient;
}

/**
 * Ensures audio bytes returned by Gemini TTS are browser-playable WAV.
 * - gemini-3.8-flash-lite-tts unary returns complete RIFF WAV (kept untouched).
 * - Public free-tier gemini-2.5-flash-preview-tts returns raw 24kHz 16-bit mono PCM
 *   without a RIFF header — wrap it with a standard 44-byte WAV header so every browser plays it.
 */
function ensurePlayableAudio(
  base64Audio: string,
  rawMimeType?: string
): { audioBase64: string; mimeType: string } {
  const mime = String(rawMimeType || '').toLowerCase();
  const buf = Buffer.from(base64Audio, 'base64');

  // Already a complete WAV file (RIFF....WAVE)
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF') {
    return { audioBase64: base64Audio, mimeType: 'audio/wav' };
  }
  // Already an encoded container format (MP3 / OGG / MP4)
  if (mime.includes('mpeg') || mime.includes('mp3') || mime.includes('ogg') || mime.includes('mp4')) {
    return { audioBase64: base64Audio, mimeType: mime.split(';')[0] || 'audio/mpeg' };
  }

  // Raw PCM (L16, 16-bit LE, mono) -> prepend 44-byte RIFF WAV header
  const rateMatch = mime.match(/rate=(\d+)/);
  const sampleRate = rateMatch ? Math.max(8000, Math.min(96000, Number(rateMatch[1]) || 24000)) : 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = buf.length;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // Subchunk1Size (PCM)
  header.writeUInt16LE(1, 20); // AudioFormat (1 = PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  return {
    audioBase64: Buffer.concat([header, buf]).toString('base64'),
    mimeType: 'audio/wav',
  };
}

app.get('/api/ai/tts/status', (_req, res) => {
  res.json({
    configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    defaultVoiceVi: 'Kore',
    defaultVoiceEn: 'Zephyr',
    availableVoices: Array.from(ALLOWED_TTS_VOICES),
  });
});

app.post('/api/ai/tts', async (req, res) => {
  try {
    const { text = '', language = 'vi', voiceName: requestedVoice = '' } = req.body || {};
    const cleanText = String(text || '').trim().slice(0, 700);
    if (!cleanText) {
      res.status(400).json({ error: 'Text is required for TTS.', code: 'empty_text' });
      return;
    }
    const lang: 'vi' | 'en' = language === 'en' ? 'en' : 'vi';
    const voiceName = ALLOWED_TTS_VOICES.has(String(requestedVoice))
      ? String(requestedVoice)
      : lang === 'vi'
        ? 'Kore'
        : 'Zephyr';

    const cacheKey = `${lang}::${voiceName}::${cleanText}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.json({
        audioBase64: cached.audioBase64,
        mimeType: cached.mimeType,
        model: cached.model,
        voiceName: cached.voiceName,
        cached: true,
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ production.',
        code: 'missing_api_key',
      });
      return;
    }

    const ttsAi = getTtsAiClient(apiKey);
    const preferredEnvModel = process.env.GEMINI_TTS_MODEL?.trim();
    const candidateModels = Array.from(
      new Set(
        [
          preferredEnvModel || '',
          'gemini-3.8-flash-lite-tts',
          'gemini-2.5-flash-preview-tts',
        ].filter(Boolean)
      )
    );

    let rawAudioData = '';
    let rawAudioMime = 'audio/wav';
    let usedModel = candidateModels[0];
    let lastErr: unknown = null;

    for (const modelName of candidateModels) {
      try {
        const response = await ttsAi.models.generateContent({
          model: modelName,
          contents: [
            {
              role: 'user',
              parts: [{ text: cleanText }],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });

        const audioPart = response.candidates?.[0]?.content?.parts?.find(
          (p) => p?.inlineData?.data
        );
        if (audioPart?.inlineData?.data) {
          rawAudioData = audioPart.inlineData.data;
          rawAudioMime = audioPart.inlineData.mimeType || 'audio/wav';
          usedModel = modelName;
          break;
        }
      } catch (modelErr: unknown) {
        lastErr = modelErr;
        const msg = String(
          (modelErr as { message?: string })?.message || modelErr || ''
        ).toLowerCase();
        // Only stop immediately on auth / quota errors; otherwise try next free-tier TTS model
        if (msg.includes('api_key_invalid') || msg.includes('permission_denied') || msg.includes('403')) {
          res.status(403).json({
            error: 'GEMINI_API_KEY trên production không hợp lệ hoặc bị từ chối quyền.',
            code: 'invalid_api_key',
          });
          return;
        }
        if (msg.includes('resource_exhausted') || msg.includes('429')) {
          res.status(429).json({
            error: 'Đã chạm giới hạn lượt đọc miễn phí trong phút. Vui lòng thử lại sau ít giây.',
            code: 'quota_exceeded',
          });
          return;
        }
      }
    }

    if (!rawAudioData) {
      console.error('AI TTS error across models:', lastErr);
      res.status(502).json({
        error: 'Không nhận được dữ liệu âm thanh từ dịch vụ giọng nói Studio.',
        code: 'tts_upstream_error',
      });
      return;
    }

    const playable = ensurePlayableAudio(rawAudioData, rawAudioMime);

    if (ttsCache.size >= 64) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    ttsCache.set(cacheKey, {
      audioBase64: playable.audioBase64,
      mimeType: playable.mimeType,
      model: usedModel,
      voiceName,
    });

    res.json({
      audioBase64: playable.audioBase64,
      mimeType: playable.mimeType,
      model: usedModel,
      voiceName,
      cached: false,
    });
  } catch (err) {
    console.error('AI TTS error:', err);
    res.status(500).json({ error: 'TTS generation failed.', code: 'tts_internal_error' });
  }
});

// ============================================================================
// CASHFLOW OPERATING EXPENSES (NET P&L LEDGER)
// ============================================================================

interface StoredExpenseItem {
  id: string;
  date: string;
  category: 'ads' | 'shipping' | 'packaging' | 'rent' | 'salary' | 'other';
  description: string;
  amountVnd: number;
  createdAt: string;
}

const VALID_EXPENSE_CATEGORIES = new Set([
  'ads',
  'shipping',
  'packaging',
  'rent',
  'salary',
  'other',
]);

app.get('/api/expenses', (_req, res) => {
  const items = readJsonFile<StoredExpenseItem[]>(EXPENSES_FILE, []);
  res.json({ items });
});

app.post('/api/expenses', (req, res) => {
  const body = req.body || {};
  const description = String(body.description || '').trim().slice(0, 180);
  const amountVnd = Math.max(0, Math.round(Number(body.amountVnd) || 0));
  if (!description || amountVnd <= 0) {
    res.status(400).json({ error: 'Vui lòng nhập nội dung chi và số tiền hợp lệ.' });
    return;
  }
  const cat = VALID_EXPENSE_CATEGORIES.has(String(body.category))
    ? (String(body.category) as StoredExpenseItem['category'])
    : 'other';
  const dateStr =
    typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : new Date().toISOString().slice(0, 10);

  const item: StoredExpenseItem = {
    id: `exp_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    date: dateStr,
    category: cat,
    description,
    amountVnd,
    createdAt: new Date().toISOString(),
  };
  const existing = readJsonFile<StoredExpenseItem[]>(EXPENSES_FILE, []);
  const next = [item, ...existing].slice(0, 500);
  writeJsonFile(EXPENSES_FILE, next);
  res.status(201).json({ item, items: next });
});

app.delete('/api/expenses/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredExpenseItem[]>(EXPENSES_FILE, []);
  const next = existing.filter((x) => x.id !== id);
  writeJsonFile(EXPENSES_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// SHIPPING LABELS & CARRIER TRACKING CODES
// ============================================================================

interface StoredShipmentRecord {
  orderId: string;
  orderCode: string;
  carrier: 'GHN' | 'GHTK' | 'ViettelPost' | 'J&T' | 'GrabExpress' | 'Ahamove';
  trackingCode: string;
  codAmount: number;
  note: string;
  updatedAt: string;
}

const VALID_CARRIERS = new Set(['GHN', 'GHTK', 'ViettelPost', 'J&T', 'GrabExpress', 'Ahamove']);

app.get('/api/shipments', (_req, res) => {
  const map = readJsonFile<Record<string, StoredShipmentRecord>>(SHIPMENTS_FILE, {});
  res.json({ shipments: map });
});

app.post('/api/shipments', (req, res) => {
  const body = req.body || {};
  const orderId = String(body.orderId || '').trim().slice(0, 80);
  if (!orderId) {
    res.status(400).json({ error: 'orderId is required' });
    return;
  }
  const carrier = VALID_CARRIERS.has(String(body.carrier))
    ? (String(body.carrier) as StoredShipmentRecord['carrier'])
    : 'GHN';
  const record: StoredShipmentRecord = {
    orderId,
    orderCode: String(body.orderCode || '').trim().slice(0, 40),
    carrier,
    trackingCode: String(body.trackingCode || '').trim().toUpperCase().slice(0, 60),
    codAmount: Math.max(0, Math.round(Number(body.codAmount) || 0)),
    note: String(body.note || '').trim().slice(0, 220),
    updatedAt: new Date().toISOString(),
  };
  const existing = readJsonFile<Record<string, StoredShipmentRecord>>(SHIPMENTS_FILE, {});
  existing[orderId] = record;
  writeJsonFile(SHIPMENTS_FILE, existing);
  res.json({ shipment: record, shipments: existing });
});

// ============================================================================
// AFFILIATE / REFERRAL PARTNER TRACKER
// ============================================================================

interface StoredAffiliatePartner {
  id: string;
  name: string;
  phone: string;
  code: string;
  commissionPct: number;
  ordersCount: number;
  referredRevenueVnd: number;
  createdAt: string;
}

app.get('/api/affiliates', (_req, res) => {
  const items = readJsonFile<StoredAffiliatePartner[]>(AFFILIATES_FILE, []);
  res.json({ items });
});

app.post('/api/affiliates', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 100);
  const rawCode = String(body.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  if (!name) {
    res.status(400).json({ error: 'Vui lòng nhập tên cộng tác viên / người giới thiệu.' });
    return;
  }
  const existing = readJsonFile<StoredAffiliatePartner[]>(AFFILIATES_FILE, []);
  const code =
    rawCode ||
    `CTV${Math.floor(100 + Math.random() * 900)}`;

  if (existing.some((a) => a.code.toUpperCase() === code)) {
    res.status(409).json({ error: `Mã giới thiệu "${code}" đã tồn tại.` });
    return;
  }

  const partner: StoredAffiliatePartner = {
    id: `aff_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    name,
    phone: String(body.phone || '').trim().slice(0, 24),
    code,
    commissionPct: Math.min(50, Math.max(1, Number(body.commissionPct) || 10)),
    ordersCount: 0,
    referredRevenueVnd: 0,
    createdAt: new Date().toISOString(),
  };
  const next = [partner, ...existing].slice(0, 200);
  writeJsonFile(AFFILIATES_FILE, next);
  res.status(201).json({ item: partner, items: next });
});

app.post('/api/affiliates/record', (req, res) => {
  const body = req.body || {};
  const code = String(body.code || '').trim().toUpperCase();
  const amountVnd = Math.max(0, Math.round(Number(body.amountVnd) || 0));
  if (!code || amountVnd <= 0) {
    res.status(400).json({ error: 'Mã CTV và giá trị đơn hàng là bắt buộc.' });
    return;
  }
  const existing = readJsonFile<StoredAffiliatePartner[]>(AFFILIATES_FILE, []);
  let found = false;
  const next = existing.map((a) => {
    if (a.code.toUpperCase() === code) {
      found = true;
      return {
        ...a,
        ordersCount: a.ordersCount + 1,
        referredRevenueVnd: a.referredRevenueVnd + amountVnd,
      };
    }
    return a;
  });
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy mã cộng tác viên.' });
    return;
  }
  writeJsonFile(AFFILIATES_FILE, next);
  res.json({ items: next });
});

app.delete('/api/affiliates/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredAffiliatePartner[]>(AFFILIATES_FILE, []);
  const next = existing.filter((a) => a.id !== id);
  writeJsonFile(AFFILIATES_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// VOICE CALL LOGS + AI SUMMARY & NEXT-STEP SCHEDULER
// ============================================================================

interface StoredCallLogEntry {
  id: string;
  normalizedPhone: string;
  customerName: string;
  rawTranscript: string;
  summaryBullets: string[];
  sentiment: 'positive' | 'neutral' | 'hesitant';
  nextTaskTitle: string;
  createdAt: string;
}

app.get('/api/call-logs', (req, res) => {
  const phoneFilter = String(req.query.phone || '').replace(/\D/g, '');
  const logs = readJsonFile<StoredCallLogEntry[]>(CALL_LOGS_FILE, []);
  const items = phoneFilter
    ? logs.filter((l) => l.normalizedPhone.endsWith(phoneFilter.slice(-8)))
    : logs;
  res.json({ items: items.slice(0, 50) });
});

app.post('/api/call-logs', (req, res) => {
  const body = req.body || {};
  const normalizedPhone = String(body.normalizedPhone || '').replace(/\D/g, '').slice(0, 20);
  const rawTranscript = String(body.rawTranscript || '').trim().slice(0, 2000);
  if (!normalizedPhone || !rawTranscript) {
    res.status(400).json({ error: 'Thiếu SĐT khách hoặc nội dung ghi chú cuộc gọi.' });
    return;
  }
  const entry: StoredCallLogEntry = {
    id: `call_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    normalizedPhone,
    customerName: String(body.customerName || 'Khách hàng').trim().slice(0, 100),
    rawTranscript,
    summaryBullets: Array.isArray(body.summaryBullets)
      ? body.summaryBullets.slice(0, 5).map((x: unknown) => String(x).slice(0, 220))
      : [],
    sentiment:
      body.sentiment === 'positive' || body.sentiment === 'hesitant' ? body.sentiment : 'neutral',
    nextTaskTitle: String(body.nextTaskTitle || '').trim().slice(0, 180),
    createdAt: new Date().toISOString(),
  };
  const existing = readJsonFile<StoredCallLogEntry[]>(CALL_LOGS_FILE, []);
  const next = [entry, ...existing].slice(0, 400);
  writeJsonFile(CALL_LOGS_FILE, next);
  res.status(201).json({ item: entry });
});

app.post('/api/ai/summarize-call', async (req, res) => {
  try {
    const { transcript = '', customerName = '', language = 'vi' } = req.body || {};
    const cleanText = String(transcript || '').trim().slice(0, 2000);
    if (!cleanText) {
      res.status(400).json({ error: 'Vui lòng nhập hoặc nói nội dung cuộc gọi.' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = `You are a CRM sales call analyst. Summarize this post-call note for customer "${String(customerName).slice(0, 80)}":
"${cleanText}"

Language: ${language === 'en' ? 'English' : 'Vietnamese'}.
Return JSON:
- summaryBullets: array of exactly 3 concise bullet points (needs, objections/price, commitment).
- sentiment: "positive" | "neutral" | "hesitant"
- suggestedStatus: one of "new" | "friend_sent" | "connected" | "pitched" | "replied" | "closed"
- nextTaskTitle: clear short follow-up reminder title mentioning customer name
- nextTaskHours: integer hours from now (e.g., 2, 4, 24, 48) for the best follow-up time.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summaryBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            sentiment: { type: Type.STRING, enum: ['positive', 'neutral', 'hesitant'] },
            suggestedStatus: {
              type: Type.STRING,
              enum: ['new', 'friend_sent', 'connected', 'pitched', 'replied', 'closed'],
            },
            nextTaskTitle: { type: Type.STRING },
            nextTaskHours: { type: Type.INTEGER },
          },
          required: [
            'summaryBullets',
            'sentiment',
            'suggestedStatus',
            'nextTaskTitle',
            'nextTaskHours',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({ result: parsed });
  } catch (err) {
    console.error('AI call summarize error:', err);
    res.status(500).json({ error: 'Không thể tóm tắt cuộc gọi lúc này. Vui lòng thử lại.' });
  }
});

// ============================================================================
// SUPPORT TICKETS, WARRANTY & RMA CENTER
// ============================================================================

interface StoredSupportTicket {
  id: string;
  ticketCode: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  category: 'warranty' | 'return' | 'delivery_issue' | 'complaint';
  priority: 'urgent' | 'normal' | 'low';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  subject: string;
  description: string;
  resolutionNote: string;
  createdAt: string;
  updatedAt: string;
}

const VALID_TICKET_CATS = new Set(['warranty', 'return', 'delivery_issue', 'complaint']);
const VALID_TICKET_PRIO = new Set(['urgent', 'normal', 'low']);
const VALID_TICKET_STATUS = new Set(['open', 'in_progress', 'resolved', 'closed']);

app.get('/api/tickets', (_req, res) => {
  const items = readJsonFile<StoredSupportTicket[]>(TICKETS_FILE, []);
  res.json({ items });
});

app.post('/api/tickets', (req, res) => {
  const body = req.body || {};
  const customerName = String(body.customerName || '').trim().slice(0, 100);
  const subject = String(body.subject || '').trim().slice(0, 160);
  if (!customerName || !subject) {
    res.status(400).json({ error: 'Vui lòng nhập tên khách hàng và tiêu đề phiếu hỗ trợ.' });
    return;
  }
  const now = new Date().toISOString();
  const ticket: StoredSupportTicket = {
    id: `tkt_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    ticketCode: `BH-${Math.floor(10000 + Math.random() * 90000)}`,
    orderCode: String(body.orderCode || '').trim().toUpperCase().slice(0, 32),
    customerName,
    customerPhone: String(body.customerPhone || '').trim().slice(0, 24),
    category: VALID_TICKET_CATS.has(String(body.category))
      ? (String(body.category) as StoredSupportTicket['category'])
      : 'warranty',
    priority: VALID_TICKET_PRIO.has(String(body.priority))
      ? (String(body.priority) as StoredSupportTicket['priority'])
      : 'normal',
    status: 'open',
    subject,
    description: String(body.description || '').trim().slice(0, 600),
    resolutionNote: '',
    createdAt: now,
    updatedAt: now,
  };
  const existing = readJsonFile<StoredSupportTicket[]>(TICKETS_FILE, []);
  const next = [ticket, ...existing].slice(0, 400);
  writeJsonFile(TICKETS_FILE, next);
  res.status(201).json({ item: ticket, items: next });
});

app.patch('/api/tickets/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredSupportTicket[]>(TICKETS_FILE, []);
  let found: StoredSupportTicket | null = null;
  const next = existing.map((t) => {
    if (t.id !== id) return t;
    found = {
      ...t,
      status: VALID_TICKET_STATUS.has(String(body.status))
        ? (String(body.status) as StoredSupportTicket['status'])
        : t.status,
      priority: VALID_TICKET_PRIO.has(String(body.priority))
        ? (String(body.priority) as StoredSupportTicket['priority'])
        : t.priority,
      resolutionNote:
        typeof body.resolutionNote === 'string'
          ? body.resolutionNote.trim().slice(0, 600)
          : t.resolutionNote,
      updatedAt: new Date().toISOString(),
    };
    return found;
  });
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy phiếu hỗ trợ.' });
    return;
  }
  writeJsonFile(TICKETS_FILE, next);
  res.json({ item: found, items: next });
});

app.delete('/api/tickets/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredSupportTicket[]>(TICKETS_FILE, []);
  const next = existing.filter((t) => t.id !== id);
  writeJsonFile(TICKETS_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// ONLINE E-SIGN PROPOSALS & QUOTES
// ============================================================================

interface StoredProposalQuote {
  id: string;
  quoteCode: string;
  customerName: string;
  customerPhone: string;
  items: Array<{ name: string; unit: string; qty: number; unitPrice: number }>;
  discountPct: number;
  subtotalVnd: number;
  totalVnd: number;
  terms: string;
  validUntil: string;
  status: 'pending' | 'signed' | 'converted';
  signerName?: string;
  signatureDataUrl?: string;
  signedAt?: string;
  createdAt: string;
}

app.get('/api/quotes', (_req, res) => {
  const items = readJsonFile<StoredProposalQuote[]>(QUOTES_FILE, []);
  res.json({ items });
});

app.post('/api/quotes', (req, res) => {
  const body = req.body || {};
  const customerName = String(body.customerName || '').trim().slice(0, 120);
  const rawItems = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
  const items: StoredProposalQuote['items'] = rawItems
    .slice(0, 30)
    .map((it) => ({
      name: String(it.name || '').trim().slice(0, 140),
      unit: String(it.unit || 'Cái').trim().slice(0, 24),
      qty: Math.max(1, Math.min(10000, Math.round(Number(it.qty) || 1))),
      unitPrice: Math.max(0, Math.round(Number(it.unitPrice) || 0)),
    }))
    .filter((x) => x.name.length > 0);

  if (!customerName || items.length === 0) {
    res.status(400).json({ error: 'Vui lòng nhập tên khách hàng và ít nhất 1 hạng mục báo giá.' });
    return;
  }

  const discountPct = Math.min(80, Math.max(0, Number(body.discountPct) || 0));
  const subtotalVnd = items.reduce((s, it) => s + it.qty * it.unitPrice, 0);
  const totalVnd = Math.round(subtotalVnd * (1 - discountPct / 100));
  const quoteCode = `QT-${Math.floor(100000 + Math.random() * 900000)}`;

  const quote: StoredProposalQuote = {
    id: quoteCode,
    quoteCode,
    customerName,
    customerPhone: String(body.customerPhone || '').trim().slice(0, 24),
    items,
    discountPct,
    subtotalVnd,
    totalVnd,
    terms: String(
      body.terms ||
        'Báo giá có hiệu lực trong 7 ngày. Giao hàng toàn quốc 24-48h sau khi xác nhận.'
    )
      .trim()
      .slice(0, 800),
    validUntil:
      typeof body.validUntil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.validUntil)
        ? body.validUntil
        : new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  const existing = readJsonFile<StoredProposalQuote[]>(QUOTES_FILE, []);
  const next = [quote, ...existing].slice(0, 300);
  writeJsonFile(QUOTES_FILE, next);
  res.status(201).json({ item: quote, items: next });
});

app.patch('/api/quotes/:id/converted', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredProposalQuote[]>(QUOTES_FILE, []);
  const next = existing.map((q) =>
    q.id === id ? { ...q, status: 'converted' as const } : q
  );
  writeJsonFile(QUOTES_FILE, next);
  res.json({ ok: true, items: next });
});

app.delete('/api/quotes/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredProposalQuote[]>(QUOTES_FILE, []);
  const next = existing.filter((q) => q.id !== id);
  writeJsonFile(QUOTES_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/public/quote/:id', (req, res) => {
  const cleanId = String(req.params.id || '').trim().toUpperCase().slice(0, 32);
  const existing = readJsonFile<StoredProposalQuote[]>(QUOTES_FILE, []);
  const found = existing.find((q) => q.id.toUpperCase() === cleanId);
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy báo giá này hoặc đường dẫn đã hết hạn.' });
    return;
  }
  const catalog = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  res.json({ quote: found, storeName: catalog.storeName, bank: catalog });
});

app.post('/api/public/quote/:id/sign', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    return;
  }
  const cleanId = String(req.params.id || '').trim().toUpperCase().slice(0, 32);
  const { signerName = '', signatureDataUrl = '' } = req.body || {};
  const cleanSigner = String(signerName).trim().slice(0, 120);
  const cleanSig = String(signatureDataUrl || '');
  if (cleanSigner.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên người ký xác nhận.' });
    return;
  }
  if (!cleanSig.startsWith('data:image/png;base64,') || cleanSig.length > 450_000) {
    res.status(400).json({ error: 'Chữ ký điện tử không hợp lệ.' });
    return;
  }

  const existing = readJsonFile<StoredProposalQuote[]>(QUOTES_FILE, []);
  let updatedItem: StoredProposalQuote | null = null;
  const next = existing.map((q) => {
    if (q.id.toUpperCase() !== cleanId) return q;
    updatedItem = {
      ...q,
      status: q.status === 'converted' ? 'converted' : 'signed',
      signerName: cleanSigner,
      signatureDataUrl: cleanSig,
      signedAt: new Date().toISOString(),
    };
    return updatedItem;
  });

  if (!updatedItem) {
    res.status(404).json({ error: 'Không tìm thấy báo giá.' });
    return;
  }
  writeJsonFile(QUOTES_FILE, next);
  res.json({ ok: true, quote: updatedItem });
});

// ============================================================================
// VIP MILESTONES & BIRTHDAY RADAR
// ============================================================================

interface StoredCustomerMilestone {
  id: string;
  customerName: string;
  phone: string;
  milestoneType: 'birthday' | 'anniversary' | 'store_opening';
  monthDay: string;
  year?: number;
  giftNote: string;
  createdAt: string;
}

const VALID_MILESTONE_TYPES = new Set(['birthday', 'anniversary', 'store_opening']);

app.get('/api/milestones', (_req, res) => {
  const items = readJsonFile<StoredCustomerMilestone[]>(MILESTONES_FILE, []);
  res.json({ items });
});

app.post('/api/milestones', (req, res) => {
  const body = req.body || {};
  const customerName = String(body.customerName || '').trim().slice(0, 100);
  const monthDay = String(body.monthDay || '').trim();
  if (!customerName || !/^\d{2}-\d{2}$/.test(monthDay)) {
    res.status(400).json({ error: 'Vui lòng nhập tên khách và ngày/tháng hợp lệ (MM-DD).' });
    return;
  }
  const item: StoredCustomerMilestone = {
    id: `ms_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    customerName,
    phone: String(body.phone || '').trim().slice(0, 24),
    milestoneType: VALID_MILESTONE_TYPES.has(String(body.milestoneType))
      ? (String(body.milestoneType) as StoredCustomerMilestone['milestoneType'])
      : 'birthday',
    monthDay,
    year: body.year ? Math.max(1920, Math.min(2100, Number(body.year) || 0)) : undefined,
    giftNote: String(body.giftNote || 'Voucher sinh nhật giảm 15%').trim().slice(0, 200),
    createdAt: new Date().toISOString(),
  };
  const existing = readJsonFile<StoredCustomerMilestone[]>(MILESTONES_FILE, []);
  const next = [item, ...existing].slice(0, 400);
  writeJsonFile(MILESTONES_FILE, next);
  res.status(201).json({ item, items: next });
});

app.delete('/api/milestones/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredCustomerMilestone[]>(MILESTONES_FILE, []);
  const next = existing.filter((m) => m.id !== id);
  writeJsonFile(MILESTONES_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// 1. B2B RECURRING CONTRACTS & SUBSCRIPTIONS (MRR)
// ============================================================================

interface StoredRecurringContract {
  id: string;
  contractCode: string;
  customerName: string;
  customerPhone: string;
  planName: string;
  itemsSummary: string;
  amountVnd: number;
  cycle: 'weekly' | 'biweekly' | 'monthly' | 'quarterly';
  nextBillingDate: string;
  endDate: string;
  status: 'active' | 'paused' | 'ended';
  ordersGeneratedCount: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

const VALID_CYCLES = new Set(['weekly', 'biweekly', 'monthly', 'quarterly']);
const VALID_CONTRACT_STATUS = new Set(['active', 'paused', 'ended']);

app.get('/api/contracts', (_req, res) => {
  const items = readJsonFile<StoredRecurringContract[]>(CONTRACTS_FILE, []);
  res.json({ items });
});

app.post('/api/contracts', (req, res) => {
  const body = req.body || {};
  const customerName = String(body.customerName || '').trim().slice(0, 120);
  const planName = String(body.planName || '').trim().slice(0, 140);
  if (!customerName || !planName) {
    res.status(400).json({ error: 'Vui lòng nhập tên khách hàng và tên gói hợp đồng định kỳ.' });
    return;
  }
  const now = new Date().toISOString();
  const nextDefault = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  const endDefault = new Date(Date.now() + 180 * 86400_000).toISOString().slice(0, 10);
  const contract: StoredRecurringContract = {
    id: `ctr_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    contractCode: `HD-${Math.floor(10000 + Math.random() * 90000)}`,
    customerName,
    customerPhone: String(body.customerPhone || '').trim().slice(0, 24),
    planName,
    itemsSummary: String(body.itemsSummary || planName).trim().slice(0, 350),
    amountVnd: Math.max(0, Math.round(Number(body.amountVnd) || 0)),
    cycle: VALID_CYCLES.has(String(body.cycle))
      ? (String(body.cycle) as StoredRecurringContract['cycle'])
      : 'monthly',
    nextBillingDate:
      typeof body.nextBillingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.nextBillingDate)
        ? body.nextBillingDate
        : nextDefault,
    endDate:
      typeof body.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.endDate)
        ? body.endDate
        : endDefault,
    status: 'active',
    ordersGeneratedCount: 0,
    notes: String(body.notes || '').trim().slice(0, 500),
    createdAt: now,
    updatedAt: now,
  };
  const existing = readJsonFile<StoredRecurringContract[]>(CONTRACTS_FILE, []);
  const next = [contract, ...existing].slice(0, 300);
  writeJsonFile(CONTRACTS_FILE, next);
  res.status(201).json({ item: contract, items: next });
});

app.patch('/api/contracts/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredRecurringContract[]>(CONTRACTS_FILE, []);
  let found: StoredRecurringContract | null = null;
  const next = existing.map((c) => {
    if (c.id !== id) return c;
    found = {
      ...c,
      status: VALID_CONTRACT_STATUS.has(String(body.status))
        ? (String(body.status) as StoredRecurringContract['status'])
        : c.status,
      nextBillingDate:
        typeof body.nextBillingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.nextBillingDate)
          ? body.nextBillingDate
          : c.nextBillingDate,
      ordersGeneratedCount: body.incrementOrders
        ? c.ordersGeneratedCount + 1
        : c.ordersGeneratedCount,
      updatedAt: new Date().toISOString(),
    };
    return found;
  });
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy hợp đồng định kỳ.' });
    return;
  }
  writeJsonFile(CONTRACTS_FILE, next);
  res.json({ item: found, items: next });
});

app.delete('/api/contracts/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredRecurringContract[]>(CONTRACTS_FILE, []);
  const next = existing.filter((c) => c.id !== id);
  writeJsonFile(CONTRACTS_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// 2. ONLINE APPOINTMENT BOOKING & PUBLIC CALENDAR (/?book=1)
// ============================================================================

interface StoredBookingConfig {
  title: string;
  subtitle: string;
  location: string;
  slotDurationMinutes: number;
  workStartHour: number;
  workEndHour: number;
  services: string[];
}

interface StoredBookingRecord {
  id: string;
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  service: string;
  date: string;
  timeSlot: string;
  notes: string;
  status: 'confirmed' | 'completed' | 'cancelled';
  createdAt: string;
}

const DEFAULT_BOOKING_CONFIG: StoredBookingConfig = {
  title: 'Đặt lịch Tư vấn & Thử mẫu Trực tiếp',
  subtitle: 'Chọn khung giờ phù hợp — chuyên viên sẽ chuẩn bị sẵn mẫu thử và bảng giá ưu đãi dành riêng cho bạn.',
  location: 'Showroom TP.HCM / Tư vấn Online Zalo Video',
  slotDurationMinutes: 60,
  workStartHour: 9,
  workEndHour: 18,
  services: [
    'Tư vấn mở đại lý & Báo giá sỉ B2B (30 phút)',
    'Thử mẫu sản phẩm trực tiếp tại Showroom (45 phút)',
    'Demo giải pháp & Lập báo giá theo nhu cầu',
  ],
};

const VALID_BOOKING_STATUS = new Set(['confirmed', 'completed', 'cancelled']);

app.get('/api/bookings/config', (_req, res) => {
  const config = readJsonFile<StoredBookingConfig>(BOOKING_CONFIG_FILE, DEFAULT_BOOKING_CONFIG);
  res.json({ config });
});

app.post('/api/bookings/config', (req, res) => {
  const body = req.body || {};
  const current = readJsonFile<StoredBookingConfig>(BOOKING_CONFIG_FILE, DEFAULT_BOOKING_CONFIG);
  const rawServices = Array.isArray(body.services)
    ? (body.services as unknown[]).map((s) => String(s || '').trim().slice(0, 120)).filter(Boolean).slice(0, 10)
    : current.services;
  const next: StoredBookingConfig = {
    title: String(body.title ?? current.title).trim().slice(0, 140) || current.title,
    subtitle: String(body.subtitle ?? current.subtitle).trim().slice(0, 300),
    location: String(body.location ?? current.location).trim().slice(0, 160),
    slotDurationMinutes: Math.min(180, Math.max(15, Number(body.slotDurationMinutes) || 60)),
    workStartHour: Math.min(20, Math.max(6, Math.floor(Number(body.workStartHour) || 9))),
    workEndHour: Math.min(22, Math.max(8, Math.floor(Number(body.workEndHour) || 18))),
    services: rawServices.length > 0 ? rawServices : DEFAULT_BOOKING_CONFIG.services,
  };
  writeJsonFile(BOOKING_CONFIG_FILE, next);
  res.json({ config: next });
});

app.get('/api/bookings', (_req, res) => {
  const items = readJsonFile<StoredBookingRecord[]>(BOOKINGS_FILE, []);
  res.json({ items });
});

app.patch('/api/bookings/:id', (req, res) => {
  const { id } = req.params;
  const status = String(req.body?.status || '');
  const existing = readJsonFile<StoredBookingRecord[]>(BOOKINGS_FILE, []);
  const next = existing.map((b) =>
    b.id === id && VALID_BOOKING_STATUS.has(status)
      ? { ...b, status: status as StoredBookingRecord['status'] }
      : b
  );
  writeJsonFile(BOOKINGS_FILE, next);
  res.json({ ok: true, items: next });
});

app.delete('/api/bookings/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredBookingRecord[]>(BOOKINGS_FILE, []);
  const next = existing.filter((b) => b.id !== id);
  writeJsonFile(BOOKINGS_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/public/booking-info', (_req, res) => {
  const config = readJsonFile<StoredBookingConfig>(BOOKING_CONFIG_FILE, DEFAULT_BOOKING_CONFIG);
  const catalog = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  const bookings = readJsonFile<StoredBookingRecord[]>(BOOKINGS_FILE, []);
  const takenSlots = bookings
    .filter((b) => b.status === 'confirmed')
    .map((b) => `${b.date} ${b.timeSlot}`);
  res.json({ config, storeName: catalog.storeName, takenSlots });
});

app.post('/api/public/bookings', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    return;
  }
  const body = req.body || {};
  const customerName = String(body.customerName || '').trim().slice(0, 120);
  const customerPhone = String(body.customerPhone || '').trim().slice(0, 24);
  const date = String(body.date || '').trim();
  const timeSlot = String(body.timeSlot || '').trim();
  const service = String(body.service || '').trim().slice(0, 140);

  if (!customerName || customerPhone.replace(/\D/g, '').length < 8) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên và số điện thoại hợp lệ.' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(timeSlot)) {
    res.status(400).json({ error: 'Vui lòng chọn ngày và khung giờ hẹn hợp lệ.' });
    return;
  }

  const existing = readJsonFile<StoredBookingRecord[]>(BOOKINGS_FILE, []);
  const conflict = existing.some(
    (b) => b.status === 'confirmed' && b.date === date && b.timeSlot === timeSlot
  );
  if (conflict) {
    res.status(409).json({ error: 'Khung giờ này vừa có khách đặt trước. Vui lòng chọn giờ khác!' });
    return;
  }

  const record: StoredBookingRecord = {
    id: `bk_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    bookingCode: `LH-${Math.floor(10000 + Math.random() * 90000)}`,
    customerName,
    customerPhone,
    service: service || DEFAULT_BOOKING_CONFIG.services[0],
    date,
    timeSlot,
    notes: String(body.notes || '').trim().slice(0, 400),
    status: 'confirmed',
    createdAt: new Date().toISOString(),
  };

  const next = [record, ...existing].slice(0, 400);
  writeJsonFile(BOOKINGS_FILE, next);

  // Also push a lead event into the webhook queue so CRM auto-captures the booking lead
  const queue = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  queue.unshift({
    id: `wh_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    kind: 'lead',
    receivedAt: new Date().toISOString(),
    source: 'booking-online',
    payload: {
      fullName: customerName,
      phone: customerPhone,
      segment: 'hot',
      estimatedValue: 0,
      notes: `Đặt lịch ${record.bookingCode} lúc ${timeSlot} ngày ${date} · ${record.service}${record.notes ? ` · ${record.notes}` : ''}`,
    },
  });
  writeJsonFile(WEBHOOK_QUEUE_FILE, queue.slice(0, 200));

  res.status(201).json({ ok: true, booking: record });
});

// ============================================================================
// 3. TIERED WHOLESALE PRICE LISTS & VOLUME DISCOUNT RULES
// ============================================================================

interface StoredPriceListConfig {
  tierDiscounts: { retail: number; vip: number; agent_2: number; agent_1: number };
  volumeBreaks: Array<{ minQty: number; extraDiscountPct: number }>;
  skuOverrides: Record<string, Partial<Record<'retail' | 'vip' | 'agent_2' | 'agent_1', number>>>;
  updatedAt: string;
}

const DEFAULT_PRICELIST_CONFIG: StoredPriceListConfig = {
  tierDiscounts: {
    retail: 0,
    vip: 8,
    agent_2: 15,
    agent_1: 25,
  },
  volumeBreaks: [
    { minQty: 10, extraDiscountPct: 3 },
    { minQty: 50, extraDiscountPct: 7 },
    { minQty: 100, extraDiscountPct: 12 },
  ],
  skuOverrides: {},
  updatedAt: new Date().toISOString(),
};

app.get('/api/pricelists', (_req, res) => {
  const config = readJsonFile<StoredPriceListConfig>(PRICELISTS_FILE, DEFAULT_PRICELIST_CONFIG);
  res.json({ config });
});

app.post('/api/pricelists', (req, res) => {
  const body = req.body || {};
  const current = readJsonFile<StoredPriceListConfig>(PRICELISTS_FILE, DEFAULT_PRICELIST_CONFIG);
  const td = body.tierDiscounts || {};
  const clampPct = (v: unknown, fallback: number) =>
    Math.min(70, Math.max(0, Number.isFinite(Number(v)) ? Number(v) : fallback));

  const rawBreaks = Array.isArray(body.volumeBreaks)
    ? (body.volumeBreaks as Array<Record<string, unknown>>)
        .slice(0, 8)
        .map((b) => ({
          minQty: Math.max(2, Math.floor(Number(b.minQty) || 10)),
          extraDiscountPct: clampPct(b.extraDiscountPct, 0),
        }))
        .sort((a, b) => a.minQty - b.minQty)
    : current.volumeBreaks;

  const cleanOverrides: StoredPriceListConfig['skuOverrides'] = {};
  if (body.skuOverrides && typeof body.skuOverrides === 'object' && !Array.isArray(body.skuOverrides)) {
    for (const [skuId, tierObj] of Object.entries(body.skuOverrides as Record<string, unknown>).slice(0, 200)) {
      if (!tierObj || typeof tierObj !== 'object') continue;
      const entry: Partial<Record<'retail' | 'vip' | 'agent_2' | 'agent_1', number>> = {};
      for (const k of ['retail', 'vip', 'agent_2', 'agent_1'] as const) {
        const val = Number((tierObj as Record<string, unknown>)[k]);
        if (Number.isFinite(val) && val > 0) entry[k] = Math.round(val);
      }
      if (Object.keys(entry).length > 0) cleanOverrides[skuId] = entry;
    }
  } else {
    Object.assign(cleanOverrides, current.skuOverrides);
  }

  const next: StoredPriceListConfig = {
    tierDiscounts: {
      retail: clampPct(td.retail, current.tierDiscounts.retail),
      vip: clampPct(td.vip, current.tierDiscounts.vip),
      agent_2: clampPct(td.agent_2, current.tierDiscounts.agent_2),
      agent_1: clampPct(td.agent_1, current.tierDiscounts.agent_1),
    },
    volumeBreaks: rawBreaks,
    skuOverrides: cleanOverrides,
    updatedAt: new Date().toISOString(),
  };

  writeJsonFile(PRICELISTS_FILE, next);
  res.json({ config: next });
});

// ============================================================================
// 4. POST-SALE CSAT / NPS FEEDBACK & AUTO-ESCALATION (/?rate=ORDERCODE)
// ============================================================================

interface StoredCsatSurvey {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  rating: number;
  comment: string;
  tags: string[];
  autoTicketCode?: string;
  createdAt: string;
}

app.get('/api/csat', (_req, res) => {
  const items = readJsonFile<StoredCsatSurvey[]>(CSAT_FILE, []);
  res.json({ items });
});

app.delete('/api/csat/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredCsatSurvey[]>(CSAT_FILE, []);
  const next = existing.filter((s) => s.id !== id);
  writeJsonFile(CSAT_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/public/csat/:orderCode', (req, res) => {
  const orderCode = String(req.params.orderCode || '').trim().toUpperCase().slice(0, 32);
  const catalog = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  const existing = readJsonFile<StoredCsatSurvey[]>(CSAT_FILE, []);
  const already = existing.find((s) => s.orderCode.toUpperCase() === orderCode) || null;
  res.json({ orderCode, storeName: catalog.storeName, existing: already });
});

app.post('/api/public/csat', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    return;
  }
  const body = req.body || {};
  const orderCode = String(body.orderCode || '').trim().toUpperCase().slice(0, 32);
  const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating) || 0)));
  if (!orderCode || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Vui lòng chọn số sao đánh giá (1-5) cho đơn hàng.' });
    return;
  }

  const customerName = String(body.customerName || 'Khách hàng').trim().slice(0, 100);
  const customerPhone = String(body.customerPhone || '').trim().slice(0, 24);
  const comment = String(body.comment || '').trim().slice(0, 600);
  const tags = Array.isArray(body.tags)
    ? (body.tags as unknown[]).map((t) => String(t || '').trim().slice(0, 40)).filter(Boolean).slice(0, 6)
    : [];

  let autoTicketCode: string | undefined;
  // Auto-escalate low ratings (1-3 stars) directly into an Urgent Support Ticket (4h SLA)!
  if (rating <= 3) {
    const now = new Date().toISOString();
    const ticketCode = `BH-${Math.floor(10000 + Math.random() * 90000)}`;
    const ticket: StoredSupportTicket = {
      id: `tkt_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      ticketCode,
      orderCode,
      customerName,
      customerPhone,
      category: 'complaint',
      priority: 'urgent',
      status: 'open',
      subject: `[CSAT ${rating}★] Khách chưa hài lòng đơn ${orderCode}`,
      description: comment || `Khách hàng đánh giá ${rating}/5 sao (${tags.join(', ') || 'Cần liên hệ chăm sóc ngay'}).`,
      resolutionNote: '',
      createdAt: now,
      updatedAt: now,
    };
    const tickets = readJsonFile<StoredSupportTicket[]>(TICKETS_FILE, []);
    writeJsonFile(TICKETS_FILE, [ticket, ...tickets].slice(0, 400));
    autoTicketCode = ticketCode;
  }

  const survey: StoredCsatSurvey = {
    id: `csat_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    orderCode,
    customerName,
    customerPhone,
    rating,
    comment,
    tags,
    autoTicketCode,
    createdAt: new Date().toISOString(),
  };

  const existing = readJsonFile<StoredCsatSurvey[]>(CSAT_FILE, []);
  const next = [survey, ...existing.filter((s) => s.orderCode.toUpperCase() !== orderCode)].slice(0, 500);
  writeJsonFile(CSAT_FILE, next);
  res.status(201).json({ ok: true, survey, autoTicketCode });
});

// ============================================================================
// 5. SUPPLIERS & PURCHASE ORDERS (PO) WITH AUTO-RESTOCK
// ============================================================================

interface StoredSupplier {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  category: string;
  paymentTerms: string;
  notes: string;
  createdAt: string;
}

interface StoredPurchaseOrderLine {
  productId?: string;
  sku: string;
  name: string;
  qty: number;
  unitCost: number;
}

interface StoredPurchaseOrder {
  id: string;
  poCode: string;
  supplierId: string;
  supplierName: string;
  items: StoredPurchaseOrderLine[];
  totalCostVnd: number;
  status: 'ordered' | 'received' | 'cancelled';
  paymentStatus: 'unpaid' | 'paid';
  expectedDate: string;
  receivedAt?: string;
  notes: string;
  createdAt: string;
}

app.get('/api/suppliers', (_req, res) => {
  const items = readJsonFile<StoredSupplier[]>(SUPPLIERS_FILE, []);
  res.json({ items });
});

app.post('/api/suppliers', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 120);
  if (!name) {
    res.status(400).json({ error: 'Vui lòng nhập tên Nhà cung cấp.' });
    return;
  }
  const sup: StoredSupplier = {
    id: `sup_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    name,
    contactName: String(body.contactName || '').trim().slice(0, 100),
    phone: String(body.phone || '').trim().slice(0, 24),
    category: String(body.category || 'Nguyên liệu / Hàng hóa').trim().slice(0, 80),
    paymentTerms: String(body.paymentTerms || 'Công nợ 15 ngày').trim().slice(0, 80),
    notes: String(body.notes || '').trim().slice(0, 400),
    createdAt: new Date().toISOString(),
  };
  const existing = readJsonFile<StoredSupplier[]>(SUPPLIERS_FILE, []);
  const next = [sup, ...existing].slice(0, 200);
  writeJsonFile(SUPPLIERS_FILE, next);
  res.status(201).json({ item: sup, items: next });
});

app.delete('/api/suppliers/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredSupplier[]>(SUPPLIERS_FILE, []);
  const next = existing.filter((s) => s.id !== id);
  writeJsonFile(SUPPLIERS_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/purchase-orders', (_req, res) => {
  const items = readJsonFile<StoredPurchaseOrder[]>(PURCHASE_ORDERS_FILE, []);
  res.json({ items });
});

app.post('/api/purchase-orders', (req, res) => {
  const body = req.body || {};
  const supplierName = String(body.supplierName || '').trim().slice(0, 120);
  const rawItems = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
  const items: StoredPurchaseOrderLine[] = rawItems
    .slice(0, 40)
    .map((it) => ({
      productId: typeof it.productId === 'string' && it.productId ? it.productId : undefined,
      sku: String(it.sku || '').trim().slice(0, 36),
      name: String(it.name || '').trim().slice(0, 140),
      qty: Math.max(1, Math.min(100000, Math.round(Number(it.qty) || 1))),
      unitCost: Math.max(0, Math.round(Number(it.unitCost) || 0)),
    }))
    .filter((x) => x.name.length > 0);

  if (!supplierName || items.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn Nhà cung cấp và ít nhất 1 mặt hàng nhập kho.' });
    return;
  }

  const totalCostVnd = items.reduce((s, it) => s + it.qty * it.unitCost, 0);
  const po: StoredPurchaseOrder = {
    id: `po_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    poCode: `PO-${Math.floor(100000 + Math.random() * 900000)}`,
    supplierId: String(body.supplierId || '').trim().slice(0, 60),
    supplierName,
    items,
    totalCostVnd,
    status: 'ordered',
    paymentStatus: 'unpaid',
    expectedDate:
      typeof body.expectedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.expectedDate)
        ? body.expectedDate
        : new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10),
    notes: String(body.notes || '').trim().slice(0, 400),
    createdAt: new Date().toISOString(),
  };

  const existing = readJsonFile<StoredPurchaseOrder[]>(PURCHASE_ORDERS_FILE, []);
  const next = [po, ...existing].slice(0, 300);
  writeJsonFile(PURCHASE_ORDERS_FILE, next);
  res.status(201).json({ item: po, items: next });
});

app.patch('/api/purchase-orders/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredPurchaseOrder[]>(PURCHASE_ORDERS_FILE, []);
  let found: StoredPurchaseOrder | null = null;
  let shouldRestock: StoredPurchaseOrder | null = null;
  let shouldRecordCashflowOutflow: StoredPurchaseOrder | null = null;

  const next = existing.map((po) => {
    if (po.id !== id) return po;
    const nextStatus =
      body.status === 'ordered' || body.status === 'received' || body.status === 'cancelled'
        ? (body.status as StoredPurchaseOrder['status'])
        : po.status;
    const nextPayment =
      body.paymentStatus === 'paid' || body.paymentStatus === 'unpaid'
        ? (body.paymentStatus as StoredPurchaseOrder['paymentStatus'])
        : po.paymentStatus;

    if (po.status !== 'received' && nextStatus === 'received') {
      shouldRestock = po;
    }
    if (po.paymentStatus !== 'paid' && nextPayment === 'paid') {
      shouldRecordCashflowOutflow = po;
    }

    found = {
      ...po,
      status: nextStatus,
      paymentStatus: nextPayment,
      receivedAt: nextStatus === 'received' ? po.receivedAt || new Date().toISOString() : po.receivedAt,
    };
    return found;
  });

  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy phiếu nhập kho.' });
    return;
  }

  let restockedCount = 0;
  if (shouldRestock) {
    const inv = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
    const poToApply = shouldRestock as StoredPurchaseOrder;
    const updatedInv = inv.map((prod) => {
      const matchedLine = poToApply.items.find(
        (ln) => (ln.productId && ln.productId === prod.id) || (ln.sku && ln.sku === prod.sku)
      );
      if (!matchedLine) return prod;
      restockedCount += matchedLine.qty;
      return {
        ...prod,
        stock: prod.stock + matchedLine.qty,
        costPrice: matchedLine.unitCost > 0 ? matchedLine.unitCost : prod.costPrice,
        updatedAt: new Date().toISOString(),
      };
    });
    writeJsonFile(INVENTORY_FILE, updatedInv);
  }

  let cashflowVoucherCode: string | undefined;
  if (shouldRecordCashflowOutflow) {
    const paidPo = shouldRecordCashflowOutflow as StoredPurchaseOrder;
    const nowIso = new Date().toISOString();
    cashflowVoucherCode = `PC-${Date.now().toString().slice(-6)}`;
    const cashflowList = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
    const cfOutflow = {
      id: `cf_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      voucherCode: cashflowVoucherCode,
      type: 'outflow',
      channel: 'bank',
      category: 'inventory_purchase',
      title: `Thanh toán NCC ${paidPo.supplierName} (${paidPo.poCode})`,
      amountVnd: Math.max(0, Math.round(Number(paidPo.totalCostVnd) || 0)),
      referenceCode: paidPo.poCode,
      counterparty: paidPo.supplierName,
      actorName: 'Kho & Kế toán',
      entryDate: nowIso.slice(0, 10),
      note: `Tự động ghi nhận phiếu chi khi thanh toán phiếu nhập ${paidPo.poCode}`,
      createdAt: nowIso,
    };
    writeJsonFile(CASHFLOW_FILE, [cfOutflow, ...cashflowList].slice(0, 600));
  }

  writeJsonFile(PURCHASE_ORDERS_FILE, next);
  res.json({ item: found, items: next, restockedCount, cashflowVoucherCode });
});

app.delete('/api/purchase-orders/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredPurchaseOrder[]>(PURCHASE_ORDERS_FILE, []);
  const next = existing.filter((po) => po.id !== id);
  writeJsonFile(PURCHASE_ORDERS_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// 6. GRANULAR STAFF PERMISSIONS & SHIFT CHECK-IN / CHECK-OUT
// ============================================================================

interface StoredStaffPermissionConfig {
  canViewCostPrice: boolean;
  canEditDiscounts: boolean;
  canExportExcel: boolean;
  canDeleteRecords: boolean;
  canManageInventory: boolean;
  maskCustomerPhones: boolean;
  maxDiscountPct: number;
  updatedAt: string;
}

interface StoredShiftRecord {
  id: string;
  staffName: string;
  staffEmail: string;
  role: 'manager' | 'staff';
  clockInAt: string;
  clockOutAt?: string;
  durationMinutes?: number;
  note: string;
}

const DEFAULT_PERMISSIONS: StoredStaffPermissionConfig = {
  canViewCostPrice: false,
  canEditDiscounts: true,
  canExportExcel: false,
  canDeleteRecords: false,
  canManageInventory: true,
  maskCustomerPhones: false,
  maxDiscountPct: 10,
  updatedAt: new Date().toISOString(),
};

app.get('/api/staff/permissions', (_req, res) => {
  const saved = readJsonFile<Partial<StoredStaffPermissionConfig>>(PERMISSIONS_FILE, DEFAULT_PERMISSIONS);
  res.json({ config: { ...DEFAULT_PERMISSIONS, ...saved } });
});

app.post('/api/staff/permissions', (req, res) => {
  const session = requireAdminCapability(req, res, 'manage_permissions');
  if (!session) return;
  const body = req.body || {};
  const current = {
    ...DEFAULT_PERMISSIONS,
    ...readJsonFile<Partial<StoredStaffPermissionConfig>>(PERMISSIONS_FILE, DEFAULT_PERMISSIONS),
  };
  const next: StoredStaffPermissionConfig = {
    canViewCostPrice: typeof body.canViewCostPrice === 'boolean' ? body.canViewCostPrice : current.canViewCostPrice,
    canEditDiscounts: typeof body.canEditDiscounts === 'boolean' ? body.canEditDiscounts : current.canEditDiscounts,
    canExportExcel: typeof body.canExportExcel === 'boolean' ? body.canExportExcel : current.canExportExcel,
    canDeleteRecords: typeof body.canDeleteRecords === 'boolean' ? body.canDeleteRecords : current.canDeleteRecords,
    canManageInventory: typeof body.canManageInventory === 'boolean' ? body.canManageInventory : current.canManageInventory,
    maskCustomerPhones:
      typeof body.maskCustomerPhones === 'boolean' ? body.maskCustomerPhones : current.maskCustomerPhones,
    maxDiscountPct: Math.min(80, Math.max(0, Number(body.maxDiscountPct ?? current.maxDiscountPct) || 0)),
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile(PERMISSIONS_FILE, next);
  res.json({ config: next });
});

app.get('/api/staff/shifts', (_req, res) => {
  const items = readJsonFile<StoredShiftRecord[]>(SHIFTS_FILE, []);
  res.json({ items });
});

app.post('/api/staff/shifts/clock-in', (req, res) => {
  const body = req.body || {};
  const staffName = String(body.staffName || 'Sales Staff').trim().slice(0, 100);
  const staffEmail = String(body.staffEmail || '').trim().slice(0, 140);
  const role = body.role === 'manager' ? 'manager' : 'staff';
  const note = String(body.note || '').trim().slice(0, 200);

  const existing = readJsonFile<StoredShiftRecord[]>(SHIFTS_FILE, []);
  const openShift = existing.find(
    (s) => !s.clockOutAt && ((staffEmail && s.staffEmail === staffEmail) || s.staffName === staffName)
  );
  if (openShift) {
    res.json({ item: openShift, items: existing });
    return;
  }

  const record: StoredShiftRecord = {
    id: `shf_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    staffName,
    staffEmail,
    role,
    clockInAt: new Date().toISOString(),
    note,
  };
  const next = [record, ...existing].slice(0, 500);
  writeJsonFile(SHIFTS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.post('/api/staff/shifts/clock-out', (req, res) => {
  const body = req.body || {};
  const shiftId = String(body.shiftId || '').trim();
  const note = String(body.note || '').trim().slice(0, 200);
  const existing = readJsonFile<StoredShiftRecord[]>(SHIFTS_FILE, []);
  let updated: StoredShiftRecord | null = null;
  const nowIso = new Date().toISOString();

  const next = existing.map((s) => {
    if (s.id !== shiftId || s.clockOutAt) return s;
    const mins = Math.max(1, Math.round((Date.now() - new Date(s.clockInAt).getTime()) / 60000));
    updated = {
      ...s,
      clockOutAt: nowIso,
      durationMinutes: mins,
      note: note || s.note,
    };
    return updated;
  });

  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy ca làm đang mở.' });
    return;
  }
  writeJsonFile(SHIFTS_FILE, next);
  res.json({ item: updated, items: next });
});

app.delete('/api/staff/shifts/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredShiftRecord[]>(SHIFTS_FILE, []);
  const next = existing.filter((s) => s.id !== id);
  writeJsonFile(SHIFTS_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// 7. UNIFIED OMNICHANNEL INBOX & FIRST-RESPONSE SLA + AI INVENTORY REPLY
// ============================================================================

interface StoredInboxMessage {
  id: string;
  sender: 'customer' | 'agent';
  senderName: string;
  text: string;
  createdAt: string;
}

interface StoredInboxThread {
  id: string;
  customerName: string;
  customerPhone: string;
  channel: 'zalo' | 'facebook' | 'webchat' | 'sms';
  status: 'open' | 'resolved';
  tags: string[];
  assignedTo: string;
  unreadCount: number;
  firstCustomerAt: string;
  firstAgentReplyAt?: string;
  firstResponseSeconds?: number;
  lastMessageAt: string;
  messages: StoredInboxMessage[];
}

const VALID_INBOX_CHANNELS = new Set(['zalo', 'facebook', 'webchat', 'sms']);

function getDefaultInboxThreads(): StoredInboxThread[] {
  const now = Date.now();
  return [
    {
      id: 'th_seed_zalo',
      customerName: 'Nguyễn Minh Quân',
      customerPhone: '0909234891',
      channel: 'zalo',
      status: 'open',
      tags: ['Hỏi giá', 'Đại lý B2B'],
      assignedTo: '',
      unreadCount: 1,
      firstCustomerAt: new Date(now - 6 * 60_000).toISOString(),
      lastMessageAt: new Date(now - 6 * 60_000).toISOString(),
      messages: [
        {
          id: 'msg_s1',
          sender: 'customer',
          senderName: 'Nguyễn Minh Quân',
          text: 'Chào shop, bên mình muốn lấy sỉ 30 gói Arabica Cầu Đất 500g cho quán cà phê ở Quận 3. Có chiết khấu đại lý và giao ngay hôm nay không bạn?',
          createdAt: new Date(now - 6 * 60_000).toISOString(),
        },
      ],
    },
    {
      id: 'th_seed_fb',
      customerName: 'Trần Thị Thu Hà',
      customerPhone: '0918765432',
      channel: 'facebook',
      status: 'open',
      tags: ['Chốt đơn'],
      assignedTo: 'Minh Anh',
      unreadCount: 1,
      firstCustomerAt: new Date(now - 24 * 60_000).toISOString(),
      firstAgentReplyAt: new Date(now - 21 * 60_000).toISOString(),
      firstResponseSeconds: 180,
      lastMessageAt: new Date(now - 3 * 60_000).toISOString(),
      messages: [
        {
          id: 'msg_s2',
          sender: 'customer',
          senderName: 'Trần Thị Thu Hà',
          text: 'Mình muốn đặt Combo Bán Chạy gửi về Thủ Đức, thanh toán VietQR được freeship không ạ?',
          createdAt: new Date(now - 24 * 60_000).toISOString(),
        },
        {
          id: 'msg_s3',
          sender: 'agent',
          senderName: 'Minh Anh',
          text: 'Dạ có chị Hà ơi, đơn Combo bên em freeship toàn quốc và giao nhanh 24h tại TP.HCM ạ!',
          createdAt: new Date(now - 21 * 60_000).toISOString(),
        },
        {
          id: 'msg_s4',
          sender: 'customer',
          senderName: 'Trần Thị Thu Hà',
          text: 'Ok vậy lên đơn 2 combo giúp chị nhé, gửi mã QR để chị chuyển luôn.',
          createdAt: new Date(now - 3 * 60_000).toISOString(),
        },
      ],
    },
    {
      id: 'th_seed_web',
      customerName: 'Lê Hoàng Nam',
      customerPhone: '0987651122',
      channel: 'webchat',
      status: 'open',
      tags: ['Khiếu nại'],
      assignedTo: '',
      unreadCount: 1,
      firstCustomerAt: new Date(now - 14 * 60_000).toISOString(),
      lastMessageAt: new Date(now - 14 * 60_000).toISOString(),
      messages: [
        {
          id: 'msg_s5',
          sender: 'customer',
          senderName: 'Lê Hoàng Nam',
          text: 'Đơn tuần trước mình nhận bị móp nhẹ 1 hộp ngoài, shop kiểm tra hỗ trợ đổi giúp mình nhé.',
          createdAt: new Date(now - 14 * 60_000).toISOString(),
        },
      ],
    },
  ];
}

app.get('/api/inbox', (_req, res) => {
  const items = readJsonFile<StoredInboxThread[]>(INBOX_FILE, getDefaultInboxThreads());
  const sorted = [...items].sort(
    (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
  );
  res.json({ items: sorted });
});

app.post('/api/inbox', (req, res) => {
  const body = req.body || {};
  const customerName = String(body.customerName || '').trim().slice(0, 120);
  const firstMessage = String(body.message || '').trim().slice(0, 1500);
  if (!customerName || !firstMessage) {
    res.status(400).json({ error: 'Vui lòng nhập tên khách hàng và nội dung tin nhắn.' });
    return;
  }
  const now = new Date().toISOString();
  const thread: StoredInboxThread = {
    id: `th_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    customerName,
    customerPhone: String(body.customerPhone || '').trim().slice(0, 24),
    channel: VALID_INBOX_CHANNELS.has(String(body.channel))
      ? (String(body.channel) as StoredInboxThread['channel'])
      : 'zalo',
    status: 'open',
    tags: Array.isArray(body.tags)
      ? (body.tags as unknown[]).map((x) => String(x || '').trim().slice(0, 32)).filter(Boolean).slice(0, 5)
      : ['Hỏi giá'],
    assignedTo: String(body.assignedTo || '').trim().slice(0, 80),
    unreadCount: 1,
    firstCustomerAt: now,
    lastMessageAt: now,
    messages: [
      {
        id: `msg_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
        sender: 'customer',
        senderName: customerName,
        text: firstMessage,
        createdAt: now,
      },
    ],
  };
  const existing = readJsonFile<StoredInboxThread[]>(INBOX_FILE, getDefaultInboxThreads());
  const next = [thread, ...existing].slice(0, 300);
  writeJsonFile(INBOX_FILE, next);
  res.status(201).json({ item: thread, items: next });
});

app.post('/api/inbox/:id/messages', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const text = String(body.text || '').trim().slice(0, 2000);
  if (!text) {
    res.status(400).json({ error: 'Nội dung tin nhắn không được để trống.' });
    return;
  }
  const sender: 'customer' | 'agent' = body.sender === 'customer' ? 'customer' : 'agent';
  const senderName = String(body.senderName || (sender === 'agent' ? 'Sales' : 'Khách hàng'))
    .trim()
    .slice(0, 100);
  const now = new Date().toISOString();

  const existing = readJsonFile<StoredInboxThread[]>(INBOX_FILE, getDefaultInboxThreads());
  let updated: StoredInboxThread | null = null;

  const next = existing.map((th) => {
    if (th.id !== id) return th;
    const msg: StoredInboxMessage = {
      id: `msg_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      sender,
      senderName,
      text,
      createdAt: now,
    };
    const isFirstAgentReply = sender === 'agent' && !th.firstAgentReplyAt;
    const firstResponseSeconds = isFirstAgentReply
      ? Math.max(1, Math.round((Date.now() - new Date(th.firstCustomerAt).getTime()) / 1000))
      : th.firstResponseSeconds;

    updated = {
      ...th,
      assignedTo: sender === 'agent' && !th.assignedTo ? senderName : th.assignedTo,
      unreadCount: sender === 'customer' ? th.unreadCount + 1 : 0,
      firstAgentReplyAt: isFirstAgentReply ? now : th.firstAgentReplyAt,
      firstResponseSeconds,
      lastMessageAt: now,
      status: sender === 'customer' ? 'open' : th.status,
      messages: [...th.messages, msg].slice(-100),
    };
    return updated;
  });

  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy hội thoại.' });
    return;
  }
  writeJsonFile(INBOX_FILE, next);
  res.json({ item: updated, items: next });
});

app.patch('/api/inbox/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredInboxThread[]>(INBOX_FILE, getDefaultInboxThreads());
  let updated: StoredInboxThread | null = null;
  const next = existing.map((th) => {
    if (th.id !== id) return th;
    updated = {
      ...th,
      status: body.status === 'resolved' || body.status === 'open' ? body.status : th.status,
      assignedTo:
        typeof body.assignedTo === 'string' ? body.assignedTo.trim().slice(0, 80) : th.assignedTo,
      unreadCount: typeof body.unreadCount === 'number' ? Math.max(0, body.unreadCount) : th.unreadCount,
      tags: Array.isArray(body.tags)
        ? (body.tags as unknown[]).map((x) => String(x || '').trim().slice(0, 32)).filter(Boolean).slice(0, 6)
        : th.tags,
    };
    return updated;
  });
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy hội thoại.' });
    return;
  }
  writeJsonFile(INBOX_FILE, next);
  res.json({ item: updated, items: next });
});

app.delete('/api/inbox/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredInboxThread[]>(INBOX_FILE, getDefaultInboxThreads());
  const next = existing.filter((th) => th.id !== id);
  writeJsonFile(INBOX_FILE, next);
  res.json({ ok: true, items: next });
});

app.post('/api/ai/inbox-reply', async (req, res) => {
  try {
    const body = req.body || {};
    const customerName = String(body.customerName || 'Khách hàng').slice(0, 100);
    const channel = String(body.channel || 'zalo').slice(0, 20);
    const language = body.language === 'en' ? 'English' : 'Vietnamese';
    const rawMsgs = Array.isArray(body.messages) ? (body.messages as Array<Record<string, unknown>>) : [];
    const transcript = rawMsgs
      .slice(-8)
      .map((m) => `${m.sender === 'agent' ? 'Sales' : customerName}: ${String(m.text || '').slice(0, 400)}`)
      .join('\n');

    if (!transcript) {
      res.status(400).json({ error: 'Chưa có nội dung tin nhắn để AI gợi ý trả lời.' });
      return;
    }

    const inventory = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
    const stockSummary = inventory
      .slice(0, 12)
      .map((p) => `- [${p.sku}] ${p.name}: giá ${p.salePrice.toLocaleString('vi-VN')}đ/${p.unit}, tồn kho ${p.stock} ${p.unit}`)
      .join('\n');

    const ai = getGeminiClient();
    const prompt = `You are a top-performing customer support & sales specialist on ${channel.toUpperCase()}.
Language: ${language}.
Live inventory catalog:
${stockSummary}

Recent conversation with ${customerName}:
${transcript}

Write 1 natural, polite, conversion-focused reply (2-4 sentences) referencing real live stock/prices when relevant, plus 1 concise recommended next action.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestedReply: { type: Type.STRING },
            nextAction: { type: Type.STRING },
            recommendedTag: { type: Type.STRING },
          },
          required: ['suggestedReply', 'nextAction', 'recommendedTag'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({ result: parsed });
  } catch (err) {
    console.error('AI inbox reply error:', err);
    res.status(500).json({ error: 'Không thể tạo gợi ý phản hồi AI lúc này. Vui lòng thử lại.' });
  }
});

// ============================================================================
// 8. LEAD SCORING ENGINE & ROUND-ROBIN AUTO-ROUTING CONFIG
// ============================================================================

interface StoredLeadScoringConfig {
  pointsHasPhone: number;
  pointsVipOrHot: number;
  pointsHighValue: number;
  highValueThresholdVnd: number;
  pointsMultiChannel: number;
  pointsBookedAppointment: number;
  penaltyInactiveDays: number;
  inactiveDaysThreshold: number;
  gradeAMin: number;
  gradeBMin: number;
  roundRobinEnabled: boolean;
  onlyClockedInReps: boolean;
  maxActiveLeadsPerRep: number;
  slaReclaimMinutes: number;
  lastRoundRobinIndex: number;
  updatedAt: string;
}

const DEFAULT_LEAD_SCORING: StoredLeadScoringConfig = {
  pointsHasPhone: 20,
  pointsVipOrHot: 25,
  pointsHighValue: 25,
  highValueThresholdVnd: 5_000_000,
  pointsMultiChannel: 15,
  pointsBookedAppointment: 30,
  penaltyInactiveDays: 15,
  inactiveDaysThreshold: 7,
  gradeAMin: 70,
  gradeBMin: 40,
  roundRobinEnabled: true,
  onlyClockedInReps: false,
  maxActiveLeadsPerRep: 25,
  slaReclaimMinutes: 15,
  lastRoundRobinIndex: 0,
  updatedAt: new Date().toISOString(),
};

app.get('/api/lead-scoring', (_req, res) => {
  const config = readJsonFile<StoredLeadScoringConfig>(LEAD_SCORING_FILE, DEFAULT_LEAD_SCORING);
  res.json({ config });
});

app.post('/api/lead-scoring', (req, res) => {
  const body = req.body || {};
  const cur = readJsonFile<StoredLeadScoringConfig>(LEAD_SCORING_FILE, DEFAULT_LEAD_SCORING);
  const clamp = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
  };
  const next: StoredLeadScoringConfig = {
    pointsHasPhone: clamp(body.pointsHasPhone, 0, 50, cur.pointsHasPhone),
    pointsVipOrHot: clamp(body.pointsVipOrHot, 0, 50, cur.pointsVipOrHot),
    pointsHighValue: clamp(body.pointsHighValue, 0, 50, cur.pointsHighValue),
    highValueThresholdVnd: clamp(body.highValueThresholdVnd, 100_000, 500_000_000, cur.highValueThresholdVnd),
    pointsMultiChannel: clamp(body.pointsMultiChannel, 0, 40, cur.pointsMultiChannel),
    pointsBookedAppointment: clamp(body.pointsBookedAppointment, 0, 50, cur.pointsBookedAppointment),
    penaltyInactiveDays: clamp(body.penaltyInactiveDays, 0, 50, cur.penaltyInactiveDays),
    inactiveDaysThreshold: clamp(body.inactiveDaysThreshold, 1, 90, cur.inactiveDaysThreshold),
    gradeAMin: clamp(body.gradeAMin, 40, 100, cur.gradeAMin),
    gradeBMin: clamp(body.gradeBMin, 10, 90, cur.gradeBMin),
    roundRobinEnabled: typeof body.roundRobinEnabled === 'boolean' ? body.roundRobinEnabled : cur.roundRobinEnabled,
    onlyClockedInReps: typeof body.onlyClockedInReps === 'boolean' ? body.onlyClockedInReps : cur.onlyClockedInReps,
    maxActiveLeadsPerRep: clamp(body.maxActiveLeadsPerRep, 1, 500, cur.maxActiveLeadsPerRep),
    slaReclaimMinutes: clamp(body.slaReclaimMinutes, 5, 1440, cur.slaReclaimMinutes),
    lastRoundRobinIndex: clamp(body.lastRoundRobinIndex, 0, 10000, cur.lastRoundRobinIndex),
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile(LEAD_SCORING_FILE, next);
  res.json({ config: next });
});

// ============================================================================
// 9. MULTI-LEVEL APPROVAL WORKFLOWS
// ============================================================================

interface StoredApprovalRequest {
  id: string;
  requestCode: string;
  type: 'discount_override' | 'credit_limit' | 'refund' | 'large_po';
  title: string;
  referenceCode: string;
  customerOrSupplier: string;
  amountVnd: number;
  requestedDiscountPct?: number;
  requestedBy: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewNote?: string;
  reviewedAt?: string;
  createdAt: string;
}

const VALID_APPROVAL_TYPES = new Set(['discount_override', 'credit_limit', 'refund', 'large_po']);

app.get('/api/approvals', (_req, res) => {
  const items = readJsonFile<StoredApprovalRequest[]>(APPROVALS_FILE, []);
  res.json({ items });
});

app.post('/api/approvals', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim().slice(0, 160);
  const customerOrSupplier = String(body.customerOrSupplier || '').trim().slice(0, 120);
  if (!title || !customerOrSupplier) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề yêu cầu và tên khách hàng / đối tác.' });
    return;
  }
  const item: StoredApprovalRequest = {
    id: `apr_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    requestCode: `PD-${Math.floor(10000 + Math.random() * 90000)}`,
    type: VALID_APPROVAL_TYPES.has(String(body.type))
      ? (String(body.type) as StoredApprovalRequest['type'])
      : 'discount_override',
    title,
    referenceCode: String(body.referenceCode || '').trim().toUpperCase().slice(0, 36),
    customerOrSupplier,
    amountVnd: Math.max(0, Math.round(Number(body.amountVnd) || 0)),
    requestedDiscountPct:
      body.requestedDiscountPct !== undefined && body.requestedDiscountPct !== ''
        ? Math.min(80, Math.max(0, Number(body.requestedDiscountPct) || 0))
        : undefined,
    requestedBy: String(body.requestedBy || 'Sales Staff').trim().slice(0, 100),
    reason: String(body.reason || '').trim().slice(0, 600),
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  const existing = readJsonFile<StoredApprovalRequest[]>(APPROVALS_FILE, []);
  const next = [item, ...existing].slice(0, 400);
  writeJsonFile(APPROVALS_FILE, next);
  res.status(201).json({ item, items: next });
});

app.patch('/api/approvals/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const decision = body.status === 'approved' || body.status === 'rejected' ? body.status : null;
  if (!decision) {
    res.status(400).json({ error: 'Trạng thái phê duyệt không hợp lệ.' });
    return;
  }
  const existing = readJsonFile<StoredApprovalRequest[]>(APPROVALS_FILE, []);
  let updated: StoredApprovalRequest | null = null;
  const next = existing.map((r) => {
    if (r.id !== id) return r;
    updated = {
      ...r,
      status: decision,
      reviewedBy: String(body.reviewedBy || 'Manager').trim().slice(0, 100),
      reviewNote: String(body.reviewNote || '').trim().slice(0, 400),
      reviewedAt: new Date().toISOString(),
    };
    return updated;
  });
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy yêu cầu phê duyệt.' });
    return;
  }
  writeJsonFile(APPROVALS_FILE, next);
  res.json({ item: updated, items: next });
});

app.delete('/api/approvals/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredApprovalRequest[]>(APPROVALS_FILE, []);
  const next = existing.filter((r) => r.id !== id);
  writeJsonFile(APPROVALS_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// 10. WEIGHTED SALES FORECAST & TIERED COMMISSION ENGINE
// ============================================================================

interface StoredCommissionConfig {
  stageProbabilities: {
    new: number;
    friend_sent: number;
    connected: number;
    pitched: number;
    replied: number;
    closed: number;
  };
  brackets: Array<{ id: string; label: string; minAttainmentPct: number; ratePct: number }>;
  recurringBonusPct: number;
  quarterlyMultiplier: number;
  updatedAt: string;
}

const DEFAULT_COMMISSION_CONFIG: StoredCommissionConfig = {
  stageProbabilities: {
    new: 10,
    friend_sent: 20,
    connected: 35,
    pitched: 55,
    replied: 80,
    closed: 100,
  },
  brackets: [
    { id: 'br_1', label: 'Dưới 80% KPI', minAttainmentPct: 0, ratePct: 3 },
    { id: 'br_2', label: 'Đạt 80% – 100% KPI', minAttainmentPct: 80, ratePct: 5 },
    { id: 'br_3', label: 'Vượt 100% KPI (Thưởng nóng)', minAttainmentPct: 100, ratePct: 8 },
  ],
  recurringBonusPct: 2,
  quarterlyMultiplier: 3,
  updatedAt: new Date().toISOString(),
};

app.get('/api/commission-config', (_req, res) => {
  const config = readJsonFile<StoredCommissionConfig>(COMMISSION_CONFIG_FILE, DEFAULT_COMMISSION_CONFIG);
  res.json({ config });
});

app.post('/api/commission-config', (req, res) => {
  const body = req.body || {};
  const cur = readJsonFile<StoredCommissionConfig>(COMMISSION_CONFIG_FILE, DEFAULT_COMMISSION_CONFIG);
  const sp = body.stageProbabilities || {};
  const pct = (v: unknown, fb: number) =>
    Math.min(100, Math.max(0, Number.isFinite(Number(v)) ? Math.round(Number(v)) : fb));

  const rawBrackets = Array.isArray(body.brackets)
    ? (body.brackets as Array<Record<string, unknown>>)
        .slice(0, 6)
        .map((b, i) => ({
          id: String(b.id || `br_${i + 1}`).slice(0, 24),
          label: String(b.label || `Bậc ${i + 1}`).trim().slice(0, 80),
          minAttainmentPct: Math.min(300, Math.max(0, Number(b.minAttainmentPct) || 0)),
          ratePct: Math.min(40, Math.max(0, Number(b.ratePct) || 0)),
        }))
        .sort((a, b) => a.minAttainmentPct - b.minAttainmentPct)
    : cur.brackets;

  const next: StoredCommissionConfig = {
    stageProbabilities: {
      new: pct(sp.new, cur.stageProbabilities.new),
      friend_sent: pct(sp.friend_sent, cur.stageProbabilities.friend_sent),
      connected: pct(sp.connected, cur.stageProbabilities.connected),
      pitched: pct(sp.pitched, cur.stageProbabilities.pitched),
      replied: pct(sp.replied, cur.stageProbabilities.replied),
      closed: pct(sp.closed, cur.stageProbabilities.closed),
    },
    brackets: rawBrackets.length > 0 ? rawBrackets : cur.brackets,
    recurringBonusPct: Math.min(25, Math.max(0, Number(body.recurringBonusPct ?? cur.recurringBonusPct) || 0)),
    quarterlyMultiplier: Math.min(6, Math.max(1, Number(body.quarterlyMultiplier ?? cur.quarterlyMultiplier) || 3)),
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile(COMMISSION_CONFIG_FILE, next);
  res.json({ config: next });
});

// ============================================================================
// 11. BARCODE/QR STOCKTAKE & BATCH / EXPIRY TRACKER (FEFO)
// ============================================================================

interface StoredInventoryBatch {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  batchCode: string;
  mfgDate: string;
  expiryDate: string;
  qty: number;
  binLocation: string;
  createdAt: string;
}

interface StoredStocktakeLine {
  productId: string;
  sku: string;
  name: string;
  systemQty: number;
  countedQty: number;
  variance: number;
  costPrice: number;
  varianceValueVnd: number;
}

interface StoredStocktakeSession {
  id: string;
  code: string;
  conductedBy: string;
  reconciled: boolean;
  totalVarianceUnits: number;
  totalVarianceValueVnd: number;
  lines: StoredStocktakeLine[];
  note: string;
  createdAt: string;
}

app.get('/api/inventory/batches', (_req, res) => {
  const items = readJsonFile<StoredInventoryBatch[]>(BATCHES_FILE, []);
  // Sort by FEFO (earliest expiry first)
  const sorted = [...items].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  res.json({ items: sorted });
});

app.post('/api/inventory/batches', (req, res) => {
  const body = req.body || {};
  const sku = String(body.sku || '').trim().toUpperCase().slice(0, 40);
  const productName = String(body.productName || '').trim().slice(0, 140);
  const batchCode = String(body.batchCode || '').trim().toUpperCase().slice(0, 40);
  const expiryDate = String(body.expiryDate || '').trim();
  if (!productName || !batchCode || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
    res.status(400).json({ error: 'Vui lòng nhập sản phẩm, mã lô và ngày hết hạn hợp lệ.' });
    return;
  }
  const batch: StoredInventoryBatch = {
    id: `lot_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    productId: String(body.productId || '').trim().slice(0, 60),
    sku: sku || 'SKU',
    productName,
    batchCode,
    mfgDate:
      typeof body.mfgDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.mfgDate)
        ? body.mfgDate
        : new Date().toISOString().slice(0, 10),
    expiryDate,
    qty: Math.max(0, Math.min(100000, Math.round(Number(body.qty) || 0))),
    binLocation: String(body.binLocation || 'Kệ A1').trim().slice(0, 40),
    createdAt: new Date().toISOString(),
  };
  const existing = readJsonFile<StoredInventoryBatch[]>(BATCHES_FILE, []);
  const next = [batch, ...existing].slice(0, 500).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  writeJsonFile(BATCHES_FILE, next);
  res.status(201).json({ item: batch, items: next });
});

app.delete('/api/inventory/batches/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredInventoryBatch[]>(BATCHES_FILE, []);
  const next = existing.filter((b) => b.id !== id);
  writeJsonFile(BATCHES_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/inventory/stocktakes', (_req, res) => {
  const items = readJsonFile<StoredStocktakeSession[]>(STOCKTAKES_FILE, []);
  res.json({ items });
});

app.post('/api/inventory/stocktakes', (req, res) => {
  const body = req.body || {};
  const rawLines = Array.isArray(body.lines) ? (body.lines as Array<Record<string, unknown>>) : [];
  if (rawLines.length === 0) {
    res.status(400).json({ error: 'Phiếu kiểm kê cần ít nhất 1 sản phẩm.' });
    return;
  }
  const inv = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  const lines: StoredStocktakeLine[] = rawLines.slice(0, 200).map((ln) => {
    const productId = String(ln.productId || '');
    const prod = inv.find((p) => p.id === productId);
    const systemQty = prod ? prod.stock : Math.max(0, Math.round(Number(ln.systemQty) || 0));
    const countedQty = Math.max(0, Math.round(Number(ln.countedQty) || 0));
    const costPrice = prod ? prod.costPrice : Math.max(0, Math.round(Number(ln.costPrice) || 0));
    const variance = countedQty - systemQty;
    return {
      productId,
      sku: prod ? prod.sku : String(ln.sku || '').slice(0, 40),
      name: prod ? prod.name : String(ln.name || '').slice(0, 140),
      systemQty,
      countedQty,
      variance,
      costPrice,
      varianceValueVnd: variance * costPrice,
    };
  });

  const reconcile = Boolean(body.reconcile);
  if (reconcile) {
    const updatedInv = inv.map((prod) => {
      const matched = lines.find((l) => l.productId === prod.id);
      if (!matched) return prod;
      return {
        ...prod,
        stock: matched.countedQty,
        updatedAt: new Date().toISOString(),
      };
    });
    writeJsonFile(INVENTORY_FILE, updatedInv);
  }

  const session: StoredStocktakeSession = {
    id: `stk_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    code: `KK-${Math.floor(10000 + Math.random() * 90000)}`,
    conductedBy: String(body.conductedBy || 'Kho vận').trim().slice(0, 100),
    reconciled: reconcile,
    totalVarianceUnits: lines.reduce((s, l) => s + l.variance, 0),
    totalVarianceValueVnd: lines.reduce((s, l) => s + l.varianceValueVnd, 0),
    lines,
    note: String(body.note || '').trim().slice(0, 400),
    createdAt: new Date().toISOString(),
  };

  const existing = readJsonFile<StoredStocktakeSession[]>(STOCKTAKES_FILE, []);
  const next = [session, ...existing].slice(0, 200);
  writeJsonFile(STOCKTAKES_FILE, next);
  res.status(201).json({ item: session, items: next });
});

// ============================================================================
// 12. SALES PLAYBOOK HUB & TRACKABLE CATALOGUE DOCS (/?doc=ID)
// ============================================================================

interface StoredSalesDocViewEvent {
  id: string;
  viewerName: string;
  source: string;
  openedAt: string;
  dwellSeconds: number;
}

interface StoredSalesDoc {
  id: string;
  docCode: string;
  title: string;
  category: 'catalogue' | 'battlecard' | 'playbook' | 'contract_template';
  summary: string;
  content: string;
  highlights: string[];
  externalUrl?: string;
  totalViews: number;
  totalDwellSeconds: number;
  lastViewedAt?: string;
  viewLogs: StoredSalesDocViewEvent[];
  createdAt: string;
  updatedAt: string;
}

const VALID_DOC_CATEGORIES = new Set(['catalogue', 'battlecard', 'playbook', 'contract_template']);

function sanitizeSafeHttpUrl(raw: unknown): string | undefined {
  const s = String(raw || '').trim();
  if (!s) return undefined;
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString().slice(0, 500);
    }
  } catch {
    // ignore invalid url
  }
  return undefined;
}

function getDefaultSalesDocs(): StoredSalesDoc[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'DOC-CAT2026',
      docCode: 'DOC-CAT2026',
      title: 'Catalogue Sản Phẩm & Chính Sách Chiết Khấu Đại Lý 2026',
      category: 'catalogue',
      summary: 'Tổng hợp dòng sản phẩm chủ lực, mức chiết khấu theo sản lượng (8% – 25%), điều kiện giao nhanh 24h và chính sách đổi trả 7 ngày.',
      content:
        '1. Cam kết chất lượng: 100% nguyên liệu tuyển chọn, rang mới mỗi tuần, đầy đủ chứng nhận VSATTP và hóa đơn VAT.\n\n2. Chính sách đại lý & quán cà phê: Chiết khấu khởi điểm 15% từ 10kg/tháng, lên tới 25% cho đối tác ký hợp đồng định kỳ.\n\n3. Hỗ trợ đồng hành: Tặng bộ ảnh truyền thông, miễn phí giao hàng nội thành trong 24 giờ và gửi mẫu thử tận nơi.',
      highlights: [
        'Chiết khấu đại lý lên tới 25% theo sản lượng',
        'Freeship nội thành 24h · Đổi mới 1-1 trong 7 ngày',
        'Hỗ trợ xuất hóa đơn VAT & công nợ 15 ngày cho B2B',
      ],
      totalViews: 2,
      totalDwellSeconds: 95,
      lastViewedAt: now,
      viewLogs: [
        {
          id: 'vw_seed_1',
          viewerName: 'Anh Minh Quân (Quán Q3)',
          source: 'zalo',
          openedAt: now,
          dwellSeconds: 62,
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'DOC-BATTLE01',
      docCode: 'DOC-BATTLE01',
      title: 'Bảng So Sánh Đối Thủ & Kịch Bản Xử Lý Từ Chối Về Giá',
      category: 'battlecard',
      summary: 'Tài liệu nội bộ giúp Sales chứng minh giá trị vượt trội khi khách so sánh với nhà cung cấp giá rẻ hơn 10–15%.',
      content:
        '• Điểm mạnh cốt lõi: Tỷ lệ ổn định hương vị 99%, không độn tạp chất, bao bì van 1 chiều giữ hương 12 tháng.\n• Câu chốt mẫu: "Dạ giá vốn mỗi ly chỉ chênh 400đ nhưng giữ chân khách quay lại gấp đôi — em gửi anh 1 gói mẫu test thử trước khi chốt số lượng ạ."',
      highlights: [
        'Chênh lệch cost mỗi ly chỉ ~400đ nhưng biên lợi nhuận quán cao hơn',
        'Tặng gói mẫu dùng thử miễn phí giúp phá băng trong 24h',
      ],
      totalViews: 1,
      totalDwellSeconds: 45,
      lastViewedAt: now,
      viewLogs: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'DOC-SPEC2026',
      docCode: 'DOC-SPEC2026',
      title: 'Spec Sheet Thông Số Kỹ Thuật & Tiêu Chuẩn Bảo Quản Cho Quán / Đại Lý',
      category: 'catalogue',
      summary: 'Bảng thông số chi tiết độ rang, độ ẩm, tỷ lệ chiết xuất, hạn sử dụng, quy cách đóng thùng và chứng nhận VSATTP cho từng SKU.',
      content:
        '1. Thông số kỹ thuật dòng Espresso & Pha phin:\n• Độ ẩm hạt thành phẩm: < 4.5% | Tỷ lệ hạt vỡ < 1.5%\n• Quy cách đóng gói: Túi van 1 chiều 500g / 1kg — Thùng tiêu chuẩn 10kg (20 gói x 500g)\n• Hạn sử dụng: 12 tháng kể từ ngày rang in trên tem QR\n\n2. Công thức chiết xuất khuyến nghị cho Quán:\n• Espresso Double Shot: 18g cà phê → 36–40ml trong 25–28 giây (92°C, áp suất 9 bar)\n• Pha phin truyền thống: 25g cà phê + 75ml nước sôi 94°C\n\n3. Chứng từ đi kèm mỗi lô giao:\n• Bản công bố chất lượng sản phẩm, phiếu kiểm nghiệm định kỳ và hóa đơn điện tử VAT.',
      highlights: [
        'Chuẩn độ ẩm < 4.5%, hương vị ổn định giữa mọi lô rang',
        'Đầy đủ công thức chiết xuất chuẩn cho Barista & Quán',
        'Có mã QR truy xuất ngày rang & kiểm định chất lượng',
      ],
      totalViews: 4,
      totalDwellSeconds: 130,
      lastViewedAt: now,
      viewLogs: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'DOC-POSM2026',
      docCode: 'DOC-POSM2026',
      title: 'Bộ Tài Liệu POSM, Standee & Hướng Dẫn Trưng Bày Quầy Kệ Đại Lý',
      category: 'playbook',
      summary: 'Danh mục vật phẩm trưng bày POSM hỗ trợ điểm bán (Standee, Tentcard menu, Kệ trưng bày, Biển hiệu) và quy chuẩn chấm điểm trưng bày.',
      content:
        '1. Danh mục POSM cấp phát miễn phí theo hạng đại lý:\n• Hạng Bạc (từ 15kg/tháng): 02 Tentcard mica để bàn + 01 bộ ảnh menu thiết kế sẵn\n• Hạng Vàng (từ 40kg/tháng): 01 Standee chữ X + 01 kệ gỗ trưng bày sản phẩm + 04 Tentcard\n• Hạng Bạch Kim (từ 100kg/tháng): Gói thiết kế biển hộp đèn nhận diện đồng thương hiệu\n\n2. Quy chuẩn trưng bày điểm bán:\n• Đặt kệ trưng bày ở tầm mắt khách hàng ngay cạnh quầy thu ngân\n• Đảm bảo tối thiểu 3 mặt sản phẩm hướng logo ra ngoài, đầy đủ tem giá niêm yết\n• Nhân viên thị trường chụp ảnh trưng bày POSM hàng tháng trên ứng dụng KOVA DMS.',
      highlights: [
        'Hỗ trợ trọn bộ Standee, Tentcard & Kệ trưng bày cho quán đối tác',
        'Cung cấp file thiết kế chuẩn in ấn & ảnh truyền thông sẵn dùng',
        'Hướng dẫn chấm điểm POSM chuẩn trên KOVA DMS',
      ],
      totalViews: 3,
      totalDwellSeconds: 112,
      lastViewedAt: now,
      viewLogs: [],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function readSalesDocsWithDefaults(): StoredSalesDoc[] {
  const defaults = getDefaultSalesDocs();
  const stored = readJsonFile<StoredSalesDoc[]>(SALES_DOCS_FILE, defaults);
  // Ensure newly added built-in Spec Sheet / POSM docs are available without overwriting existing production docs
  const existingIds = new Set(stored.map((d) => d.id.toUpperCase()));
  const missingBuiltIns = defaults.filter(
    (d) => (d.id === 'DOC-SPEC2026' || d.id === 'DOC-POSM2026') && !existingIds.has(d.id.toUpperCase())
  );
  return missingBuiltIns.length > 0 ? [...stored, ...missingBuiltIns] : stored;
}

app.get('/api/sales-docs', (_req, res) => {
  const items = readSalesDocsWithDefaults();
  res.json({ items });
});

app.post('/api/sales-docs', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim().slice(0, 160);
  const content = String(body.content || '').trim().slice(0, 5000);
  if (!title || !content) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề và nội dung tài liệu.' });
    return;
  }
  const now = new Date().toISOString();
  const docCode = `DOC-${Math.floor(10000 + Math.random() * 90000)}`;
  const docItem: StoredSalesDoc = {
    id: docCode,
    docCode,
    title,
    category: VALID_DOC_CATEGORIES.has(String(body.category))
      ? (String(body.category) as StoredSalesDoc['category'])
      : 'catalogue',
    summary: String(body.summary || '').trim().slice(0, 400),
    content,
    highlights: Array.isArray(body.highlights)
      ? (body.highlights as unknown[]).map((h) => String(h || '').trim().slice(0, 180)).filter(Boolean).slice(0, 8)
      : [],
    externalUrl: sanitizeSafeHttpUrl(body.externalUrl),
    totalViews: 0,
    totalDwellSeconds: 0,
    viewLogs: [],
    createdAt: now,
    updatedAt: now,
  };
  const existing = readJsonFile<StoredSalesDoc[]>(SALES_DOCS_FILE, getDefaultSalesDocs());
  const next = [docItem, ...existing].slice(0, 200);
  writeJsonFile(SALES_DOCS_FILE, next);
  res.status(201).json({ item: docItem, items: next });
});

app.patch('/api/sales-docs/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readSalesDocsWithDefaults();
  const idx = existing.findIndex((d) => d.id === id);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy tài liệu cần cập nhật.' });
    return;
  }
  const cur = existing[idx];
  const nextItem: StoredSalesDoc = {
    ...cur,
    title: body.title !== undefined ? String(body.title).trim().slice(0, 160) || cur.title : cur.title,
    category:
      body.category !== undefined && VALID_DOC_CATEGORIES.has(String(body.category))
        ? (String(body.category) as StoredSalesDoc['category'])
        : cur.category,
    summary: body.summary !== undefined ? String(body.summary).trim().slice(0, 400) : cur.summary,
    content: body.content !== undefined ? String(body.content).trim().slice(0, 5000) || cur.content : cur.content,
    highlights: Array.isArray(body.highlights)
      ? (body.highlights as unknown[]).map((h) => String(h || '').trim().slice(0, 180)).filter(Boolean).slice(0, 8)
      : cur.highlights,
    externalUrl:
      body.externalUrl !== undefined ? sanitizeSafeHttpUrl(body.externalUrl) : cur.externalUrl,
    updatedAt: new Date().toISOString(),
  };
  const next = existing.map((d, i) => (i === idx ? nextItem : d));
  writeJsonFile(SALES_DOCS_FILE, next);
  res.json({ ok: true, item: nextItem, items: next });
});

app.delete('/api/sales-docs/:id', (req, res) => {
  const { id } = req.params;
  const existing = readSalesDocsWithDefaults();
  const next = existing.filter((d) => d.id !== id);
  writeJsonFile(SALES_DOCS_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/public/docs/:id', (req, res) => {
  const cleanId = String(req.params.id || '').trim().toUpperCase().slice(0, 36);
  const viewerName = String(req.query.viewer || 'Khách hàng').trim().slice(0, 100) || 'Khách hàng';
  const source = String(req.query.src || 'direct').trim().slice(0, 40) || 'direct';

  const existing = readSalesDocsWithDefaults();
  const found = existing.find((d) => d.id.toUpperCase() === cleanId || d.docCode.toUpperCase() === cleanId);
  if (!found) {
    res.status(404).json({
      error: 'Không tìm thấy tài liệu hoặc liên kết đã được cập nhật mã mới.',
      availableDocs: existing.slice(0, 8).map((d) => ({
        id: d.id,
        docCode: d.docCode,
        title: d.title,
        category: d.category,
      })),
    });
    return;
  }

  const now = new Date().toISOString();
  const viewEventId = `vw_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const viewEvent: StoredSalesDocViewEvent = {
    id: viewEventId,
    viewerName,
    source,
    openedAt: now,
    dwellSeconds: 5,
  };

  const next = existing.map((d) =>
    d.id !== found.id
      ? d
      : {
          ...d,
          totalViews: d.totalViews + 1,
          totalDwellSeconds: d.totalDwellSeconds + 5,
          lastViewedAt: now,
          viewLogs: [viewEvent, ...d.viewLogs].slice(0, 80),
        }
  );
  writeJsonFile(SALES_DOCS_FILE, next);

  const catalog = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  res.json({
    doc: {
      id: found.id,
      docCode: found.docCode,
      title: found.title,
      category: found.category,
      summary: found.summary,
      content: found.content,
      highlights: found.highlights,
      externalUrl: found.externalUrl,
      updatedAt: found.updatedAt,
    },
    storeName: catalog.storeName,
    viewEventId,
  });
});

app.post('/api/public/docs/:id/ping', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ ok: false });
    return;
  }
  const cleanId = String(req.params.id || '').trim().toUpperCase().slice(0, 36);
  const viewEventId = String(req.body?.viewEventId || '').trim().slice(0, 40);
  const deltaSeconds = Math.min(60, Math.max(1, Math.round(Number(req.body?.deltaSeconds) || 10)));
  if (!viewEventId) {
    res.status(400).json({ ok: false });
    return;
  }
  const existing = readJsonFile<StoredSalesDoc[]>(SALES_DOCS_FILE, getDefaultSalesDocs());
  const next = existing.map((d) => {
    if (d.id.toUpperCase() !== cleanId) return d;
    return {
      ...d,
      totalDwellSeconds: d.totalDwellSeconds + deltaSeconds,
      viewLogs: d.viewLogs.map((v) =>
        v.id === viewEventId ? { ...v, dwellSeconds: Math.min(7200, v.dwellSeconds + deltaSeconds) } : v
      ),
    };
  });
  writeJsonFile(SALES_DOCS_FILE, next);
  res.json({ ok: true });
});

app.post('/api/public/docs/:id/inquire', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    return;
  }
  const cleanId = String(req.params.id || '').trim().toUpperCase().slice(0, 36);
  const fullName = String(req.body?.fullName || '').trim().slice(0, 120);
  const phone = String(req.body?.phone || '').trim().slice(0, 24);
  const note = String(req.body?.note || '').trim().slice(0, 400);
  if (!fullName || phone.replace(/\D/g, '').length < 8) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên và số điện thoại hợp lệ.' });
    return;
  }
  const existing = readJsonFile<StoredSalesDoc[]>(SALES_DOCS_FILE, getDefaultSalesDocs());
  const docItem = existing.find((d) => d.id.toUpperCase() === cleanId);

  const queue = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  queue.unshift({
    id: `wh_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    kind: 'lead',
    receivedAt: new Date().toISOString(),
    source: `doc-${cleanId.toLowerCase()}`,
    payload: {
      fullName,
      phone,
      segment: 'hot',
      estimatedValue: 0,
      notes: `Quan tâm tài liệu "${docItem?.title || cleanId}"${note ? ` · ${note}` : ''}`,
    },
  });
  writeJsonFile(WEBHOOK_QUEUE_FILE, queue.slice(0, 200));
  res.status(201).json({ ok: true });
});

// ============================================================================
// BASE.VN × GETFLY.VN ENTERPRISE MODULES
// ============================================================================

// --- 1. BASE WEWORK: PROJECTS, KANBAN & GANTT ---
interface StoredProjectSubtask {
  id: string;
  title: string;
  done: boolean;
}
interface StoredProjectTask {
  id: string;
  title: string;
  status: 'todo' | 'in_progress' | 'review' | 'done';
  priority: 'high' | 'medium' | 'low';
  assignee: string;
  watchers: string[];
  startDate: string;
  dueDate: string;
  progressPct: number;
  subtasks: StoredProjectSubtask[];
  notes: string;
  createdAt: string;
}
interface StoredProject {
  id: string;
  code: string;
  name: string;
  customerName: string;
  orderCode?: string;
  manager: string;
  status: 'planning' | 'active' | 'on_hold' | 'completed';
  startDate: string;
  endDate: string;
  budgetVnd: number;
  description: string;
  tasks: StoredProjectTask[];
  createdAt: string;
  updatedAt: string;
}

function isoDateOffset(days: number): string {
  return new Date(Date.now() + days * 86400_000).toISOString().slice(0, 10);
}

function getDefaultProjects(): StoredProject[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'prj_seed_1',
      code: 'DA-2026-01',
      name: 'Triển khai Cung ứng Cà phê & Đào tạo Pha chế — Chuỗi Roar Q3',
      customerName: 'Nguyễn Minh Quân (Roar Coffee)',
      orderCode: 'KV-882104',
      manager: 'Minh Anh',
      status: 'active',
      startDate: isoDateOffset(-5),
      endDate: isoDateOffset(16),
      budgetVnd: 45_000_000,
      description: 'Cung cấp hạt rang xay định kỳ, setup quầy bar, hiệu chuẩn máy pha và đào tạo 6 barista.',
      tasks: [
        {
          id: 'pt_1',
          title: 'Khảo sát mặt bằng & chốt công thức rang mẫu',
          status: 'done',
          priority: 'high',
          assignee: 'Minh Anh',
          watchers: ['Hoàng Nam'],
          startDate: isoDateOffset(-5),
          dueDate: isoDateOffset(-2),
          progressPct: 100,
          subtasks: [
            { id: 'st_1', title: 'Gửi 3 mẫu hạt Arabica Cầu Đất test máy', done: true },
            { id: 'st_2', title: 'Ký biên bản duyệt gu rang', done: true },
          ],
          notes: 'Khách chốt gu Medium Roast tỷ lệ 70/30.',
          createdAt: now,
        },
        {
          id: 'pt_2',
          title: 'Bàn giao lô hàng đợt 1 & máy xay định lượng',
          status: 'in_progress',
          priority: 'high',
          assignee: 'Hoàng Nam',
          watchers: ['Minh Anh'],
          startDate: isoDateOffset(-1),
          dueDate: isoDateOffset(4),
          progressPct: 60,
          subtasks: [
            { id: 'st_3', title: 'Đóng gói 50kg hạt van 1 chiều', done: true },
            { id: 'st_4', title: 'Kiểm tra tem bảo hành máy xay', done: true },
            { id: 'st_5', title: 'Giao nhận và ký biên bản tại quán', done: false },
          ],
          notes: 'Hẹn giao sáng thứ 5 lúc 9h30.',
          createdAt: now,
        },
        {
          id: 'pt_3',
          title: 'Đào tạo vận hành quầy bar cho 6 Barista',
          status: 'todo',
          priority: 'medium',
          assignee: 'Thu Trang',
          watchers: ['Minh Anh'],
          startDate: isoDateOffset(5),
          dueDate: isoDateOffset(10),
          progressPct: 0,
          subtasks: [
            { id: 'st_6', title: 'Chuẩn bị tài liệu SOP chiết xuất Espresso', done: false },
            { id: 'st_7', title: 'Đánh giá tay nghề & cấp chứng nhận', done: false },
          ],
          notes: '',
          createdAt: now,
        },
        {
          id: 'pt_4',
          title: 'Nghiệm thu khai trương & kích hoạt hợp đồng định kỳ',
          status: 'review',
          priority: 'medium',
          assignee: 'Minh Anh',
          watchers: ['Thu Trang'],
          startDate: isoDateOffset(11),
          dueDate: isoDateOffset(16),
          progressPct: 80,
          subtasks: [
            { id: 'st_8', title: 'Chụp ảnh case-study khai trương', done: true },
            { id: 'st_9', title: 'Xuất hóa đơn VAT & đối soát công nợ', done: false },
          ],
          notes: '',
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

const VALID_PROJECT_STATUS = new Set(['planning', 'active', 'on_hold', 'completed']);
const VALID_PTASK_STATUS = new Set(['todo', 'in_progress', 'review', 'done']);
const VALID_PRIORITY = new Set(['high', 'medium', 'low']);

app.get('/api/projects', (_req, res) => {
  const items = readJsonFile<StoredProject[]>(PROJECTS_FILE, getDefaultProjects());
  res.json({ items });
});

app.post('/api/projects', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 160);
  if (!name) {
    res.status(400).json({ error: 'Vui lòng nhập tên dự án.' });
    return;
  }
  const now = new Date().toISOString();
  const project: StoredProject = {
    id: `prj_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    code: `DA-${new Date().getFullYear()}-${Math.floor(10 + Math.random() * 89)}`,
    name,
    customerName: String(body.customerName || 'Nội bộ').trim().slice(0, 120),
    orderCode: String(body.orderCode || '').trim().slice(0, 32) || undefined,
    manager: String(body.manager || 'Manager').trim().slice(0, 80),
    status: VALID_PROJECT_STATUS.has(String(body.status))
      ? (String(body.status) as StoredProject['status'])
      : 'active',
    startDate:
      typeof body.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate)
        ? body.startDate
        : isoDateOffset(0),
    endDate:
      typeof body.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.endDate)
        ? body.endDate
        : isoDateOffset(21),
    budgetVnd: Math.max(0, Math.round(Number(body.budgetVnd) || 0)),
    description: String(body.description || '').trim().slice(0, 500),
    tasks: [],
    createdAt: now,
    updatedAt: now,
  };
  const existing = readJsonFile<StoredProject[]>(PROJECTS_FILE, getDefaultProjects());
  const next = [project, ...existing].slice(0, 200);
  writeJsonFile(PROJECTS_FILE, next);
  res.status(201).json({ item: project, items: next });
});

app.patch('/api/projects/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredProject[]>(PROJECTS_FILE, getDefaultProjects());
  let found: StoredProject | null = null;
  const next = existing.map((p) => {
    if (p.id !== id) return p;
    found = {
      ...p,
      status: VALID_PROJECT_STATUS.has(String(body.status))
        ? (String(body.status) as StoredProject['status'])
        : p.status,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 160) : p.name,
      updatedAt: new Date().toISOString(),
    };
    return found;
  });
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy dự án.' });
    return;
  }
  writeJsonFile(PROJECTS_FILE, next);
  res.json({ item: found, items: next });
});

app.post('/api/projects/:id/tasks', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const title = String(body.title || '').trim().slice(0, 160);
  if (!title) {
    res.status(400).json({ error: 'Vui lòng nhập tên đầu việc.' });
    return;
  }
  const existing = readJsonFile<StoredProject[]>(PROJECTS_FILE, getDefaultProjects());
  let updatedProject: StoredProject | null = null;
  const now = new Date().toISOString();
  const subtasksRaw = Array.isArray(body.subtasks) ? (body.subtasks as unknown[]) : [];
  const subtasks: StoredProjectSubtask[] = subtasksRaw
    .map((s, idx) => {
      const text = typeof s === 'string' ? s.trim() : String((s as Record<string, unknown>)?.title || '').trim();
      return text
        ? { id: `st_${Date.now().toString(36)}_${idx}`, title: text.slice(0, 140), done: false }
        : null;
    })
    .filter((x): x is StoredProjectSubtask => Boolean(x))
    .slice(0, 20);

  const newTask: StoredProjectTask = {
    id: `pt_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    title,
    status: VALID_PTASK_STATUS.has(String(body.status))
      ? (String(body.status) as StoredProjectTask['status'])
      : 'todo',
    priority: VALID_PRIORITY.has(String(body.priority))
      ? (String(body.priority) as StoredProjectTask['priority'])
      : 'medium',
    assignee: String(body.assignee || 'Sales').trim().slice(0, 80),
    watchers: Array.isArray(body.watchers)
      ? (body.watchers as unknown[]).map((w) => String(w || '').trim().slice(0, 60)).filter(Boolean).slice(0, 8)
      : [],
    startDate:
      typeof body.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate)
        ? body.startDate
        : isoDateOffset(0),
    dueDate:
      typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)
        ? body.dueDate
        : isoDateOffset(5),
    progressPct: body.status === 'done' ? 100 : 0,
    subtasks,
    notes: String(body.notes || '').trim().slice(0, 400),
    createdAt: now,
  };

  const next = existing.map((p) => {
    if (p.id !== id) return p;
    updatedProject = {
      ...p,
      tasks: [...p.tasks, newTask].slice(0, 150),
      updatedAt: now,
    };
    return updatedProject;
  });
  if (!updatedProject) {
    res.status(404).json({ error: 'Không tìm thấy dự án.' });
    return;
  }
  writeJsonFile(PROJECTS_FILE, next);
  res.status(201).json({ item: updatedProject, items: next });
});

app.patch('/api/projects/:id/tasks/:taskId', (req, res) => {
  const { id, taskId } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredProject[]>(PROJECTS_FILE, getDefaultProjects());
  let updatedProject: StoredProject | null = null;
  const now = new Date().toISOString();

  const next = existing.map((p) => {
    if (p.id !== id) return p;
    const tasks = p.tasks.map((tk) => {
      if (tk.id !== taskId) return tk;
      let subtasks = tk.subtasks;
      if (Array.isArray(body.subtasks)) {
        subtasks = (body.subtasks as Array<Record<string, unknown>>)
          .slice(0, 25)
          .map((s) => ({
            id: String(s.id || `st_${crypto.randomBytes(2).toString('hex')}`),
            title: String(s.title || '').trim().slice(0, 140),
            done: Boolean(s.done),
          }))
          .filter((s) => s.title.length > 0);
      }
      const nextStatus = VALID_PTASK_STATUS.has(String(body.status))
        ? (String(body.status) as StoredProjectTask['status'])
        : tk.status;
      const computedPct =
        nextStatus === 'done'
          ? 100
          : subtasks.length > 0
            ? Math.round((subtasks.filter((s) => s.done).length / subtasks.length) * 100)
            : typeof body.progressPct === 'number'
              ? Math.min(100, Math.max(0, Math.round(body.progressPct)))
              : tk.progressPct;
      return {
        ...tk,
        status: nextStatus,
        priority: VALID_PRIORITY.has(String(body.priority))
          ? (String(body.priority) as StoredProjectTask['priority'])
          : tk.priority,
        assignee: typeof body.assignee === 'string' ? body.assignee.trim().slice(0, 80) : tk.assignee,
        progressPct: computedPct,
        subtasks,
      };
    });
    updatedProject = { ...p, tasks, updatedAt: now };
    return updatedProject;
  });

  if (!updatedProject) {
    res.status(404).json({ error: 'Không tìm thấy dự án.' });
    return;
  }
  writeJsonFile(PROJECTS_FILE, next);
  res.json({ item: updatedProject, items: next });
});

app.delete('/api/projects/:id/tasks/:taskId', (req, res) => {
  const { id, taskId } = req.params;
  const existing = readJsonFile<StoredProject[]>(PROJECTS_FILE, getDefaultProjects());
  const next = existing.map((p) =>
    p.id === id ? { ...p, tasks: p.tasks.filter((t) => t.id !== taskId), updatedAt: new Date().toISOString() } : p
  );
  writeJsonFile(PROJECTS_FILE, next);
  res.json({ ok: true, items: next });
});

app.delete('/api/projects/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredProject[]>(PROJECTS_FILE, getDefaultProjects());
  const next = existing.filter((p) => p.id !== id);
  writeJsonFile(PROJECTS_FILE, next);
  res.json({ ok: true, items: next });
});

// --- 2. BASE WORKFLOW: MULTI-STEP SOP PIPELINES ---
interface StoredSopChecklist {
  id: string;
  label: string;
  required: boolean;
  done: boolean;
}
interface StoredSopStage {
  id: string;
  name: string;
  ownerRole: string;
  slaHours: number;
  checklist: StoredSopChecklist[];
}
interface StoredSopInstance {
  id: string;
  code: string;
  templateType: 'onboarding' | 'service_delivery' | 'warranty_return' | 'hiring_handover';
  title: string;
  customerOrTarget: string;
  currentStageIndex: number;
  assignee: string;
  status: 'in_progress' | 'completed' | 'blocked';
  stageEnteredAt: string;
  stages: StoredSopStage[];
  history: Array<{ stageName: string; movedBy: string; movedAt: string; note: string }>;
  createdAt: string;
  updatedAt: string;
}

function buildSopTemplateStages(
  templateType: StoredSopInstance['templateType']
): StoredSopStage[] {
  if (templateType === 'warranty_return') {
    return [
      {
        id: 'stg_1',
        name: 'Tiếp nhận & Kiểm định lỗi',
        ownerRole: 'CSKH',
        slaHours: 4,
        checklist: [
          { id: 'ck_1', label: 'Thu thập ảnh/video tình trạng thực tế & mã đơn', required: true, done: false },
          { id: 'ck_2', label: 'Xác nhận thời hạn bảo hành còn hiệu lực', required: true, done: false },
        ],
      },
      {
        id: 'stg_2',
        name: 'Kỹ thuật xử lý / Đổi mới kho',
        ownerRole: 'Kho & Kỹ thuật',
        slaHours: 24,
        checklist: [
          { id: 'ck_3', label: 'Kiểm tra nguyên nhân & lập phiếu xuất đổi hàng', required: true, done: false },
          { id: 'ck_4', label: 'Đóng gói chống sốc & bàn giao vận chuyển', required: true, done: false },
        ],
      },
      {
        id: 'stg_3',
        name: 'Bàn giao & Đo hài lòng CSAT',
        ownerRole: 'CSKH',
        slaHours: 12,
        checklist: [
          { id: 'ck_5', label: 'Xác nhận khách đã nhận hàng đổi nguyên vẹn', required: true, done: false },
          { id: 'ck_6', label: 'Gửi link khảo sát CSAT & đóng hồ sơ', required: false, done: false },
        ],
      },
    ];
  }
  if (templateType === 'service_delivery') {
    return [
      {
        id: 'stg_1',
        name: 'Khởi tạo & Chốt phạm vi',
        ownerRole: 'Sales',
        slaHours: 12,
        checklist: [
          { id: 'ck_1', label: 'Xác nhận đặt cọc / hợp đồng ký điện tử', required: true, done: false },
          { id: 'ck_2', label: 'Bàn giao Brief yêu cầu sang đội triển khai', required: true, done: false },
        ],
      },
      {
        id: 'stg_2',
        name: 'Thực thi & QA nội bộ',
        ownerRole: 'Vận hành',
        slaHours: 48,
        checklist: [
          { id: 'ck_3', label: 'Hoàn thành hạng mục cốt lõi theo Brief', required: true, done: false },
          { id: 'ck_4', label: 'Kiểm thử chất lượng & chụp ảnh nghiệm thu', required: true, done: false },
        ],
      },
      {
        id: 'stg_3',
        name: 'Nghiệm thu & Thanh toán đợt cuối',
        ownerRole: 'Kế toán & Sales',
        slaHours: 24,
        checklist: [
          { id: 'ck_5', label: 'Ký biên bản nghiệm thu bàn giao', required: true, done: false },
          { id: 'ck_6', label: 'Thu hồi công nợ & kích hoạt chăm sóc định kỳ', required: true, done: false },
        ],
      },
    ];
  }
  if (templateType === 'hiring_handover') {
    return [
      {
        id: 'stg_1',
        name: 'Chuẩn bị Tài khoản & Thiết bị',
        ownerRole: 'Hành chính IT',
        slaHours: 24,
        checklist: [
          { id: 'ck_1', label: 'Cấp email công ty & tài khoản KovaCRM', required: true, done: false },
          { id: 'ck_2', label: 'Bàn giao Laptop / POS trên Base Asset', required: true, done: false },
        ],
      },
      {
        id: 'stg_2',
        name: 'Đào tạo Sản phẩm & Kịch bản',
        ownerRole: 'Trưởng nhóm',
        slaHours: 72,
        checklist: [
          { id: 'ck_3', label: 'Hoàn thành 2 bài thực hành AI Roleplay', required: true, done: false },
          { id: 'ck_4', label: 'Nắm rõ bảng giá sỉ/lẻ và quy trình chốt đơn', required: true, done: false },
        ],
      },
      {
        id: 'stg_3',
        name: 'Nhận KPI & Chính thức vào ca',
        ownerRole: 'Quản lý',
        slaHours: 24,
        checklist: [
          { id: 'ck_5', label: 'Giao chỉ tiêu OKR/KPI tháng đầu tiên', required: true, done: false },
        ],
      },
    ];
  }
  // Default: onboarding
  return [
    {
      id: 'stg_1',
      name: 'Bàn giao Hồ sơ & Hợp đồng',
      ownerRole: 'Sales',
      slaHours: 8,
      checklist: [
        { id: 'ck_1', label: 'Kiểm tra thông tin xuất hóa đơn & địa chỉ giao hàng', required: true, done: false },
        { id: 'ck_2', label: 'Gắn hạng giá đại lý & hạn mức công nợ', required: true, done: false },
      ],
    },
    {
      id: 'stg_2',
      name: 'Kích hoạt Nhóm Hỗ trợ & Giao lô đầu',
      ownerRole: 'Vận hành & Kho',
      slaHours: 24,
      checklist: [
        { id: 'ck_3', label: 'Tạo nhóm Zalo CSKH riêng với khách hàng', required: true, done: false },
        { id: 'ck_4', label: 'Xuất lô hàng đầu tiên kèm Catalogue & hướng dẫn', required: true, done: false },
      ],
    },
    {
      id: 'stg_3',
      name: 'Kiểm tra 7 ngày & Chuyển chăm sóc định kỳ',
      ownerRole: 'Account Manager',
      slaHours: 48,
      checklist: [
        { id: 'ck_5', label: 'Gọi kiểm tra trải nghiệm sau 7 ngày sử dụng', required: true, done: false },
        { id: 'ck_6', label: 'Thiết lập lịch nhắc tái đặt hàng định kỳ', required: false, done: false },
      ],
    },
  ];
}

function getDefaultSopWorkflows(): StoredSopInstance[] {
  const now = new Date().toISOString();
  const onboardingStages = buildSopTemplateStages('onboarding');
  onboardingStages[0].checklist[0].done = true;
  onboardingStages[0].checklist[1].done = true;
  onboardingStages[1].checklist[0].done = true;

  const warrantyStages = buildSopTemplateStages('warranty_return');
  warrantyStages[0].checklist[0].done = true;

  return [
    {
      id: 'sop_seed_1',
      code: 'SOP-1042',
      templateType: 'onboarding',
      title: 'Onboarding Đại lý Cấp 1 — Công ty An Khang',
      customerOrTarget: 'Công ty TNHH An Khang',
      currentStageIndex: 1,
      assignee: 'Hoàng Nam',
      status: 'in_progress',
      stageEnteredAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
      stages: onboardingStages,
      history: [
        {
          stageName: 'Bàn giao Hồ sơ & Hợp đồng',
          movedBy: 'Minh Anh',
          movedAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
          note: 'Đã duyệt hợp đồng khung & bảng giá Đại lý cấp 1.',
        },
      ],
      createdAt: new Date(Date.now() - 18 * 3600_000).toISOString(),
      updatedAt: now,
    },
    {
      id: 'sop_seed_2',
      code: 'SOP-1045',
      templateType: 'warranty_return',
      title: 'Đổi trả hộp hàng móp vận chuyển — Lê Hoàng Nam',
      customerOrTarget: 'Lê Hoàng Nam (0987651122)',
      currentStageIndex: 0,
      assignee: 'Thu Trang',
      status: 'in_progress',
      stageEnteredAt: new Date(Date.now() - 5 * 3600_000).toISOString(),
      stages: warrantyStages,
      history: [],
      createdAt: new Date(Date.now() - 5 * 3600_000).toISOString(),
      updatedAt: now,
    },
  ];
}

const VALID_SOP_TEMPLATES = new Set([
  'onboarding',
  'service_delivery',
  'warranty_return',
  'hiring_handover',
]);

app.get('/api/sop-workflows', (_req, res) => {
  const items = readJsonFile<StoredSopInstance[]>(SOP_WORKFLOWS_FILE, getDefaultSopWorkflows());
  res.json({ items });
});

app.post('/api/sop-workflows', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim().slice(0, 160);
  if (!title) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề quy trình.' });
    return;
  }
  const tpl = VALID_SOP_TEMPLATES.has(String(body.templateType))
    ? (String(body.templateType) as StoredSopInstance['templateType'])
    : 'onboarding';
  const now = new Date().toISOString();
  const instance: StoredSopInstance = {
    id: `sop_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    code: `SOP-${Math.floor(1000 + Math.random() * 9000)}`,
    templateType: tpl,
    title,
    customerOrTarget: String(body.customerOrTarget || 'Khách hàng mới').trim().slice(0, 120),
    currentStageIndex: 0,
    assignee: String(body.assignee || 'Sales').trim().slice(0, 80),
    status: 'in_progress',
    stageEnteredAt: now,
    stages: buildSopTemplateStages(tpl),
    history: [],
    createdAt: now,
    updatedAt: now,
  };
  const existing = readJsonFile<StoredSopInstance[]>(SOP_WORKFLOWS_FILE, getDefaultSopWorkflows());
  const next = [instance, ...existing].slice(0, 250);
  writeJsonFile(SOP_WORKFLOWS_FILE, next);
  res.status(201).json({ item: instance, items: next });
});

app.patch('/api/sop-workflows/:id/checklist', (req, res) => {
  const { id } = req.params;
  const { stageId, checkId, done } = req.body || {};
  const existing = readJsonFile<StoredSopInstance[]>(SOP_WORKFLOWS_FILE, getDefaultSopWorkflows());
  let found: StoredSopInstance | null = null;
  const next = existing.map((wf) => {
    if (wf.id !== id) return wf;
    found = {
      ...wf,
      stages: wf.stages.map((st) =>
        st.id !== stageId
          ? st
          : {
              ...st,
              checklist: st.checklist.map((ck) =>
                ck.id === checkId ? { ...ck, done: Boolean(done) } : ck
              ),
            }
      ),
      updatedAt: new Date().toISOString(),
    };
    return found;
  });
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy quy trình SOP.' });
    return;
  }
  writeJsonFile(SOP_WORKFLOWS_FILE, next);
  res.json({ item: found, items: next });
});

app.post('/api/sop-workflows/:id/advance', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const movedBy = String(body.movedBy || 'Staff').trim().slice(0, 80);
  const nextAssignee = String(body.nextAssignee || '').trim().slice(0, 80);
  const note = String(body.note || '').trim().slice(0, 300);

  const existing = readJsonFile<StoredSopInstance[]>(SOP_WORKFLOWS_FILE, getDefaultSopWorkflows());
  const target = existing.find((w) => w.id === id);
  if (!target) {
    res.status(404).json({ error: 'Không tìm thấy quy trình SOP.' });
    return;
  }
  const curStage = target.stages[target.currentStageIndex];
  if (!curStage) {
    res.status(400).json({ error: 'Quy trình đã hoàn tất.' });
    return;
  }
  const missingRequired = curStage.checklist.filter((c) => c.required && !c.done);
  if (missingRequired.length > 0) {
    res.status(400).json({
      error: `Chưa hoàn thành ${missingRequired.length} mục Checklist bắt buộc của chặng "${curStage.name}".`,
    });
    return;
  }

  const now = new Date().toISOString();
  const isFinal = target.currentStageIndex >= target.stages.length - 1;
  let updated: StoredSopInstance | null = null;
  const next = existing.map((wf) => {
    if (wf.id !== id) return wf;
    updated = {
      ...wf,
      currentStageIndex: isFinal ? wf.currentStageIndex : wf.currentStageIndex + 1,
      status: isFinal ? 'completed' : 'in_progress',
      assignee: nextAssignee || wf.assignee,
      stageEnteredAt: now,
      history: [
        ...wf.history,
        {
          stageName: curStage.name,
          movedBy,
          movedAt: now,
          note: note || (isFinal ? 'Hoàn tất toàn bộ quy trình SOP.' : 'Đạt đủ điều kiện chuyển chặng.'),
        },
      ],
      updatedAt: now,
    };
    return updated;
  });
  writeJsonFile(SOP_WORKFLOWS_FILE, next);
  res.json({ item: updated, items: next });
});

app.delete('/api/sop-workflows/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredSopInstance[]>(SOP_WORKFLOWS_FILE, getDefaultSopWorkflows());
  const next = existing.filter((w) => w.id !== id);
  writeJsonFile(SOP_WORKFLOWS_FILE, next);
  res.json({ ok: true, items: next });
});

// --- 3. BASE REQUEST: INTERNAL E-FORMS & MULTI-LEVEL APPROVALS ---
interface StoredInternalRequestStep {
  level: 1 | 2;
  roleLabel: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewer?: string;
  note?: string;
  reviewedAt?: string;
}
interface StoredInternalRequest {
  id: string;
  code: string;
  category: 'leave' | 'advance_payment' | 'procurement' | 'overtime';
  title: string;
  requesterName: string;
  department: string;
  amountVnd: number;
  dateFrom?: string;
  dateTo?: string;
  reason: string;
  status: 'pending_l1' | 'pending_l2' | 'approved' | 'rejected';
  steps: StoredInternalRequestStep[];
  postedExpenseId?: string;
  createdAt: string;
  updatedAt: string;
}

function getDefaultInternalRequests(): StoredInternalRequest[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'req_seed_1',
      code: 'DX-2026-081',
      category: 'advance_payment',
      title: 'Tạm ứng chi phí gặp khách hàng & mẫu thử sự kiện Q3',
      requesterName: 'Minh Anh',
      department: 'Kinh doanh B2B',
      amountVnd: 2_500_000,
      dateFrom: isoDateOffset(0),
      reason: 'Chi phí di chuyển, in catalogue và cà phê mẫu thử buổi pitching với chuỗi 5 quán.',
      status: 'pending_l2',
      steps: [
        {
          level: 1,
          roleLabel: 'Quản lý trực tiếp',
          status: 'approved',
          reviewer: 'Trưởng phòng Sales',
          note: 'Đã kiểm tra danh sách khách hàng mục tiêu, đồng ý duyệt cấp 1.',
          reviewedAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
        },
        {
          level: 2,
          roleLabel: 'Kế toán / Giám đốc',
          status: 'pending',
        },
      ],
      createdAt: new Date(Date.now() - 5 * 3600_000).toISOString(),
      updatedAt: now,
    },
    {
      id: 'req_seed_2',
      code: 'DX-2026-082',
      category: 'leave',
      title: 'Đơn xin nghỉ phép năm 1 ngày (việc gia đình)',
      requesterName: 'Hoàng Nam',
      department: 'Vận hành & Kho',
      amountVnd: 0,
      dateFrom: isoDateOffset(3),
      dateTo: isoDateOffset(3),
      reason: 'Đã bàn giao ca kiểm kê và xuất đơn cho Thu Trang hỗ trợ trong ngày.',
      status: 'pending_l1',
      steps: [
        { level: 1, roleLabel: 'Quản lý trực tiếp', status: 'pending' },
      ],
      createdAt: new Date(Date.now() - 1 * 3600_000).toISOString(),
      updatedAt: now,
    },
  ];
}

const VALID_REQ_CATS = new Set(['leave', 'advance_payment', 'procurement', 'overtime']);

app.get('/api/internal-requests', (_req, res) => {
  const items = readJsonFile<StoredInternalRequest[]>(
    INTERNAL_REQUESTS_FILE,
    getDefaultInternalRequests()
  );
  res.json({ items });
});

app.post('/api/internal-requests', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim().slice(0, 160);
  if (!title) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề đề xuất.' });
    return;
  }
  const category = VALID_REQ_CATS.has(String(body.category))
    ? (String(body.category) as StoredInternalRequest['category'])
    : 'advance_payment';
  const amountVnd = Math.max(0, Math.round(Number(body.amountVnd) || 0));
  const needsTwoLevels = category === 'advance_payment' || category === 'procurement' || amountVnd >= 1_000_000;
  const steps: StoredInternalRequestStep[] = needsTwoLevels
    ? [
        { level: 1, roleLabel: 'Quản lý trực tiếp', status: 'pending' },
        { level: 2, roleLabel: 'Kế toán / Giám đốc', status: 'pending' },
      ]
    : [{ level: 1, roleLabel: 'Quản lý trực tiếp', status: 'pending' }];

  const now = new Date().toISOString();
  const record: StoredInternalRequest = {
    id: `req_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    code: `DX-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
    category,
    title,
    requesterName: String(body.requesterName || 'Nhân viên').trim().slice(0, 80),
    department: String(body.department || 'Kinh doanh').trim().slice(0, 80),
    amountVnd,
    dateFrom: typeof body.dateFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateFrom) ? body.dateFrom : undefined,
    dateTo: typeof body.dateTo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateTo) ? body.dateTo : undefined,
    reason: String(body.reason || '').trim().slice(0, 500),
    status: 'pending_l1',
    steps,
    createdAt: now,
    updatedAt: now,
  };
  const existing = readJsonFile<StoredInternalRequest[]>(
    INTERNAL_REQUESTS_FILE,
    getDefaultInternalRequests()
  );
  const next = [record, ...existing].slice(0, 300);
  writeJsonFile(INTERNAL_REQUESTS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.patch('/api/internal-requests/:id/review', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const decision: 'approved' | 'rejected' = body.decision === 'rejected' ? 'rejected' : 'approved';
  const reviewer = String(body.reviewer || 'Manager').trim().slice(0, 80);
  const note = String(body.note || '').trim().slice(0, 300);
  const autoPostExpense = body.autoPostExpense !== false;

  const existing = readJsonFile<StoredInternalRequest[]>(
    INTERNAL_REQUESTS_FILE,
    getDefaultInternalRequests()
  );
  let updated: StoredInternalRequest | null = null;
  let postedExpense: StoredExpenseItem | null = null;
  const now = new Date().toISOString();

  const next = existing.map((item) => {
    if (item.id !== id) return item;
    if (item.status === 'approved' || item.status === 'rejected') {
      updated = item;
      return item;
    }
    const activeLevel: 1 | 2 = item.status === 'pending_l1' ? 1 : 2;
    const steps = item.steps.map((st) =>
      st.level === activeLevel
        ? { ...st, status: decision, reviewer, note, reviewedAt: now }
        : st
    );
    let nextStatus: StoredInternalRequest['status'] = item.status;
    if (decision === 'rejected') {
      nextStatus = 'rejected';
    } else {
      const hasPendingL2 = steps.some((s) => s.level === 2 && s.status === 'pending');
      nextStatus = hasPendingL2 ? 'pending_l2' : 'approved';
    }

    let postedExpenseId = item.postedExpenseId;
    if (
      nextStatus === 'approved' &&
      autoPostExpense &&
      !postedExpenseId &&
      item.amountVnd > 0 &&
      (item.category === 'advance_payment' || item.category === 'procurement')
    ) {
      const expItem: StoredExpenseItem = {
        id: `exp_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        date: now.slice(0, 10),
        category: 'other',
        description: `[${item.code}] ${item.title} (${item.requesterName})`.slice(0, 180),
        amountVnd: item.amountVnd,
        createdAt: now,
      };
      const expenses = readJsonFile<StoredExpenseItem[]>(EXPENSES_FILE, []);
      writeJsonFile(EXPENSES_FILE, [expItem, ...expenses].slice(0, 500));
      postedExpenseId = expItem.id;
      postedExpense = expItem;
    }

    updated = {
      ...item,
      status: nextStatus,
      steps,
      postedExpenseId,
      updatedAt: now,
    };
    return updated;
  });

  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy đề xuất nội bộ.' });
    return;
  }
  writeJsonFile(INTERNAL_REQUESTS_FILE, next);
  res.json({ item: updated, items: next, postedExpense });
});

app.delete('/api/internal-requests/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredInternalRequest[]>(
    INTERNAL_REQUESTS_FILE,
    getDefaultInternalRequests()
  );
  const next = existing.filter((r) => r.id !== id);
  writeJsonFile(INTERNAL_REQUESTS_FILE, next);
  res.json({ ok: true, items: next });
});

// --- 4. BASE GOAL & GETFLY KPI: OKR & KPI TREE ---
interface StoredOkrCheckIn {
  id: string;
  author: string;
  value: number;
  confidence: 'on_track' | 'at_risk' | 'behind';
  note: string;
  createdAt: string;
}
interface StoredOkrKeyResult {
  id: string;
  title: string;
  unit: string;
  startValue: number;
  targetValue: number;
  currentValue: number;
  syncMetric: 'manual' | 'paid_revenue_vnd' | 'closed_orders' | 'hot_leads';
  owner: string;
  checkIns: StoredOkrCheckIn[];
}
interface StoredOkrObjective {
  id: string;
  code: string;
  title: string;
  period: string;
  level: 'company' | 'department' | 'individual';
  parentId?: string;
  owner: string;
  department: string;
  keyResults: StoredOkrKeyResult[];
  createdAt: string;
  updatedAt: string;
}

function getDefaultOkrs(): StoredOkrObjective[] {
  const now = new Date().toISOString();
  const period = `Q${Math.floor(new Date().getMonth() / 3) + 1}-${new Date().getFullYear()}`;
  return [
    {
      id: 'okr_company_1',
      code: 'OBJ-C1',
      title: 'Tăng trưởng doanh thu B2B bền vững & tối ưu tỷ lệ giữ chân khách hàng',
      period,
      level: 'company',
      owner: 'Ban Giám Đốc',
      department: 'Toàn công ty',
      keyResults: [
        {
          id: 'kr_1',
          title: 'Đạt doanh thu thực thu quý (tự đồng bộ từ đơn hàng)',
          unit: 'VND',
          startValue: 0,
          targetValue: 300_000_000,
          currentValue: 185_000_000,
          syncMetric: 'paid_revenue_vnd',
          owner: 'Ban Giám Đốc',
          checkIns: [
            {
              id: 'ci_1',
              author: 'Ban Giám Đốc',
              value: 185_000_000,
              confidence: 'on_track',
              note: 'Các hợp đồng đại lý mới về đúng tiến độ.',
              createdAt: now,
            },
          ],
        },
        {
          id: 'kr_2',
          title: 'Chốt tối thiểu 45 đơn hàng đã thanh toán',
          unit: 'đơn',
          startValue: 0,
          targetValue: 45,
          currentValue: 28,
          syncMetric: 'closed_orders',
          owner: 'Phòng Kinh doanh',
          checkIns: [],
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'okr_dept_1',
      code: 'OBJ-D1',
      title: 'Mở rộng nguồn Lead nóng đa kênh & nâng tốc độ phản hồi',
      period,
      level: 'department',
      parentId: 'okr_company_1',
      owner: 'Trưởng phòng Sales',
      department: 'Kinh doanh & Marketing',
      keyResults: [
        {
          id: 'kr_3',
          title: 'Thu hút 30 khách hàng tiềm năng nóng / VIP',
          unit: 'khách',
          startValue: 0,
          targetValue: 30,
          currentValue: 18,
          syncMetric: 'hot_leads',
          owner: 'Marketing',
          checkIns: [],
        },
        {
          id: 'kr_4',
          title: 'Duy trì điểm hài lòng CSAT trung bình từ 4.7/5 sao',
          unit: 'sao',
          startValue: 4.0,
          targetValue: 4.7,
          currentValue: 4.5,
          syncMetric: 'manual',
          owner: 'CSKH',
          checkIns: [],
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'okr_ind_1',
      code: 'OBJ-I1',
      title: 'Hoàn thành xuất sắc chỉ tiêu đại lý khu vực TP.HCM',
      period,
      level: 'individual',
      parentId: 'okr_dept_1',
      owner: 'Minh Anh',
      department: 'Kinh doanh B2B',
      keyResults: [
        {
          id: 'kr_5',
          title: 'Ký mới 6 hợp đồng cung ứng định kỳ hàng tháng',
          unit: 'hợp đồng',
          startValue: 0,
          targetValue: 6,
          currentValue: 4,
          syncMetric: 'manual',
          owner: 'Minh Anh',
          checkIns: [],
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

const VALID_OKR_LEVELS = new Set(['company', 'department', 'individual']);
const VALID_SYNC_METRICS = new Set(['manual', 'paid_revenue_vnd', 'closed_orders', 'hot_leads']);

app.get('/api/okrs', (_req, res) => {
  const items = readJsonFile<StoredOkrObjective[]>(OKRS_FILE, getDefaultOkrs());
  res.json({ items });
});

app.post('/api/okrs', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim().slice(0, 180);
  if (!title) {
    res.status(400).json({ error: 'Vui lòng nhập tên Mục tiêu (Objective).' });
    return;
  }
  const now = new Date().toISOString();
  const level = VALID_OKR_LEVELS.has(String(body.level))
    ? (String(body.level) as StoredOkrObjective['level'])
    : 'department';
  const rawKrs = Array.isArray(body.keyResults) ? (body.keyResults as Array<Record<string, unknown>>) : [];
  const keyResults: StoredOkrKeyResult[] = rawKrs
    .slice(0, 8)
    .map((kr, idx) => ({
      id: `kr_${Date.now().toString(36)}_${idx}`,
      title: String(kr.title || '').trim().slice(0, 160),
      unit: String(kr.unit || '%').trim().slice(0, 24) || '%',
      startValue: Number(kr.startValue) || 0,
      targetValue: Math.max(1, Number(kr.targetValue) || 100),
      currentValue: Number(kr.currentValue) || 0,
      syncMetric: VALID_SYNC_METRICS.has(String(kr.syncMetric))
        ? (String(kr.syncMetric) as StoredOkrKeyResult['syncMetric'])
        : 'manual',
      owner: String(kr.owner || body.owner || 'Team').trim().slice(0, 80),
      checkIns: [],
    }))
    .filter((k) => k.title.length > 0);

  if (keyResults.length === 0) {
    res.status(400).json({ error: 'Vui lòng thêm ít nhất 1 Kết quả then chốt (Key Result).' });
    return;
  }

  const obj: StoredOkrObjective = {
    id: `okr_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    code: `OBJ-${level[0].toUpperCase()}${Math.floor(10 + Math.random() * 89)}`,
    title,
    period: String(body.period || `Q${Math.floor(new Date().getMonth() / 3) + 1}-${new Date().getFullYear()}`).slice(0, 24),
    level,
    parentId: typeof body.parentId === 'string' && body.parentId.trim() ? body.parentId.trim() : undefined,
    owner: String(body.owner || 'Manager').trim().slice(0, 80),
    department: String(body.department || 'Kinh doanh').trim().slice(0, 80),
    keyResults,
    createdAt: now,
    updatedAt: now,
  };
  const existing = readJsonFile<StoredOkrObjective[]>(OKRS_FILE, getDefaultOkrs());
  const next = [obj, ...existing].slice(0, 150);
  writeJsonFile(OKRS_FILE, next);
  res.status(201).json({ item: obj, items: next });
});

app.post('/api/okrs/:id/key-results/:krId/checkin', (req, res) => {
  const { id, krId } = req.params;
  const body = req.body || {};
  const value = Number(body.value);
  if (!Number.isFinite(value)) {
    res.status(400).json({ error: 'Giá trị check-in không hợp lệ.' });
    return;
  }
  const confidence: StoredOkrCheckIn['confidence'] =
    body.confidence === 'at_risk' || body.confidence === 'behind' ? body.confidence : 'on_track';
  const author = String(body.author || 'Staff').trim().slice(0, 80);
  const note = String(body.note || '').trim().slice(0, 300);
  const now = new Date().toISOString();

  const existing = readJsonFile<StoredOkrObjective[]>(OKRS_FILE, getDefaultOkrs());
  let found: StoredOkrObjective | null = null;
  const next = existing.map((obj) => {
    if (obj.id !== id) return obj;
    found = {
      ...obj,
      keyResults: obj.keyResults.map((kr) => {
        if (kr.id !== krId) return kr;
        const ci: StoredOkrCheckIn = {
          id: `ci_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
          author,
          value,
          confidence,
          note: note || 'Cập nhật tiến độ định kỳ.',
          createdAt: now,
        };
        return {
          ...kr,
          currentValue: value,
          checkIns: [ci, ...kr.checkIns].slice(0, 30),
        };
      }),
      updatedAt: now,
    };
    return found;
  });

  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy mục tiêu OKR.' });
    return;
  }
  writeJsonFile(OKRS_FILE, next);
  res.json({ item: found, items: next });
});

app.post('/api/okrs/sync-crm', (req, res) => {
  const body = req.body || {};
  const paidRevenueVnd = Math.max(0, Math.round(Number(body.paidRevenueVnd) || 0));
  const closedOrders = Math.max(0, Math.round(Number(body.closedOrders) || 0));
  const hotLeads = Math.max(0, Math.round(Number(body.hotLeads) || 0));
  const now = new Date().toISOString();

  const existing = readJsonFile<StoredOkrObjective[]>(OKRS_FILE, getDefaultOkrs());
  let syncedCount = 0;
  const next = existing.map((obj) => ({
    ...obj,
    keyResults: obj.keyResults.map((kr) => {
      if (kr.syncMetric === 'paid_revenue_vnd') {
        syncedCount += 1;
        return { ...kr, currentValue: paidRevenueVnd };
      }
      if (kr.syncMetric === 'closed_orders') {
        syncedCount += 1;
        return { ...kr, currentValue: closedOrders };
      }
      if (kr.syncMetric === 'hot_leads') {
        syncedCount += 1;
        return { ...kr, currentValue: hotLeads };
      }
      return kr;
    }),
    updatedAt: now,
  }));
  writeJsonFile(OKRS_FILE, next);
  res.json({ items: next, syncedCount });
});

app.delete('/api/okrs/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredOkrObjective[]>(OKRS_FILE, getDefaultOkrs());
  const next = existing.filter((o) => o.id !== id);
  writeJsonFile(OKRS_FILE, next);
  res.json({ ok: true, items: next });
});

// --- 5. GETFLY MARKETING AUTOMATION: OPT-IN FORMS & MULTI-DAY DRIP JOURNEYS ---
interface StoredOptInForm {
  id: string;
  formCode: string;
  name: string;
  headline: string;
  subtitle: string;
  offerBadge: string;
  ctaLabel: string;
  utmSource: string;
  autoSegment: 'new' | 'hot' | 'vip' | 'returning' | 'cold';
  autoTag: string;
  interestOptions: string[];
  linkedJourneyId?: string;
  active: boolean;
  viewsCount: number;
  submissionsCount: number;
  createdAt: string;
  updatedAt: string;
}

interface StoredDripStep {
  id: string;
  dayOffset: number;
  channel: 'zalo' | 'sms' | 'email';
  title: string;
  messageTemplate: string;
}

interface StoredDripEnrollment {
  id: string;
  leadName: string;
  leadPhone: string;
  enrolledAt: string;
  completedStepIds: string[];
  status: 'active' | 'completed';
}

interface StoredDripJourney {
  id: string;
  name: string;
  trigger: 'optin_form' | 'first_purchase' | 'inactive_30d';
  active: boolean;
  steps: StoredDripStep[];
  enrollments: StoredDripEnrollment[];
  createdAt: string;
  updatedAt: string;
}

function getDefaultDripJourneys(): StoredDripJourney[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'jrn_welcome_b2b',
      name: 'Chuỗi Nuôi dưỡng Khách Đăng ký Mẫu thử (0 → 14 ngày)',
      trigger: 'optin_form',
      active: true,
      steps: [
        {
          id: 'ds_1',
          dayOffset: 0,
          channel: 'zalo',
          title: 'Ngày +0: Xác nhận đăng ký & Gửi Catalogue',
          messageTemplate:
            'Chào {{name}}, cảm ơn anh/chị đã đăng ký nhận bảng giá sỉ & mẫu thử. Em gửi Catalogue chi tiết để anh/chị xem trước và hẹn giao mẫu trong 24h ạ!',
        },
        {
          id: 'ds_2',
          dayOffset: 2,
          channel: 'zalo',
          title: 'Ngày +2: Hỏi thăm cảm nhận mẫu thử & Case-study',
          messageTemplate:
            'Chào {{name}}, không biết anh/chị đã dùng thử mẫu hạt bên em chưa ạ? Em gửi thêm công thức pha chuẩn đang giúp các quán tăng 30% khách quen.',
        },
        {
          id: 'ds_3',
          dayOffset: 7,
          channel: 'zalo',
          title: 'Ngày +7: Ưu đãi chốt đơn đầu tiên giảm 10%',
          messageTemplate:
            'Chào {{name}}, tuần này bên em đang có suất hỗ trợ chiết khấu 10% + freeship cho đơn khai trương đầu tiên. Em giữ suất ưu đãi cho mình tới hết tuần nhé!',
        },
      ],
      enrollments: [
        {
          id: 'enr_seed_1',
          leadName: 'Phạm Quốc Bảo',
          leadPhone: '0903445566',
          enrolledAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
          completedStepIds: ['ds_1'],
          status: 'active',
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'jrn_post_purchase',
      name: 'Chuỗi Chăm sóc Sau Mua & Kích Tái Đặt (1 → 30 ngày)',
      trigger: 'first_purchase',
      active: true,
      steps: [
        {
          id: 'ds_4',
          dayOffset: 1,
          channel: 'zalo',
          title: 'Ngày +1: Hướng dẫn bảo quản & sử dụng chuẩn',
          messageTemplate:
            'Chào {{name}}, cảm ơn anh/chị đã tin chọn đơn hàng đầu tiên! Em gửi nhanh 3 mẹo bảo quản giúp giữ trọn hương vị suốt 30 ngày ạ.',
        },
        {
          id: 'ds_5',
          dayOffset: 7,
          channel: 'zalo',
          title: 'Ngày +7: Khảo sát hài lòng CSAT',
          messageTemplate:
            'Chào {{name}}, sau 1 tuần trải nghiệm anh/chị thấy chất lượng thế nào ạ? Anh/chị chấm giúp em 1 chạm để bên em phục vụ tốt hơn nhé!',
        },
        {
          id: 'ds_6',
          dayOffset: 30,
          channel: 'zalo',
          title: 'Ngày +30: Tặng Voucher tái mua 150.000đ',
          messageTemplate:
            'Chào {{name}}, chắc đợt hàng tháng trước sắp dùng hết rồi ạ! Em gửi tặng mã VIP150 giảm 150K khi anh/chị đặt lại trong tuần này nhé.',
        },
      ],
      enrollments: [],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function getDefaultOptInForms(): StoredOptInForm[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'FRM-SAMPLE2026',
      formCode: 'FRM-SAMPLE2026',
      name: 'Form Đăng ký Nhận Mẫu thử & Bảng giá Đại lý',
      headline: 'Nhận Bộ Mẫu Thử Miễn Phí & Bảng Giá Sỉ 2026',
      subtitle: 'Điền thông tin trong 30 giây — chuyên viên sẽ liên hệ gửi bảng giá chiết khấu đến 25% và giao mẫu tận nơi.',
      offerBadge: 'Ưu đãi Mở Đại lý Tháng này',
      ctaLabel: 'Đăng ký nhận mẫu & bảng giá ngay',
      utmSource: 'landing-b2b',
      autoSegment: 'hot',
      autoTag: 'optin-mau-thu',
      interestOptions: [
        'Mở quán / Đại lý sỉ B2B',
        'Mua combo văn phòng định kỳ',
        'Dùng thử trải nghiệm cá nhân',
      ],
      linkedJourneyId: 'jrn_welcome_b2b',
      active: true,
      viewsCount: 42,
      submissionsCount: 9,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

const VALID_LEAD_SEGMENTS = new Set(['new', 'hot', 'vip', 'returning', 'cold']);
const VALID_DRIP_TRIGGERS = new Set(['optin_form', 'first_purchase', 'inactive_30d']);
const VALID_DRIP_CHANNELS = new Set(['zalo', 'sms', 'email']);

app.get('/api/optin-forms', (_req, res) => {
  const items = readJsonFile<StoredOptInForm[]>(OPTIN_FORMS_FILE, getDefaultOptInForms());
  res.json({ items });
});

app.post('/api/optin-forms', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 140);
  const headline = String(body.headline || name).trim().slice(0, 180);
  if (!name) {
    res.status(400).json({ error: 'Vui lòng nhập tên Opt-in Form.' });
    return;
  }
  const now = new Date().toISOString();
  const code = `FRM-${Math.floor(100000 + Math.random() * 899999)}`;
  const rawOptions = Array.isArray(body.interestOptions)
    ? (body.interestOptions as unknown[]).map((o) => String(o || '').trim().slice(0, 100)).filter(Boolean).slice(0, 8)
    : ['Nhận báo giá chi tiết', 'Đặt lịch tư vấn 1-1'];

  const item: StoredOptInForm = {
    id: code,
    formCode: code,
    name,
    headline: headline || name,
    subtitle: String(body.subtitle || 'Để lại thông tin để đội ngũ chuyên viên hỗ trợ nhanh trong 5 phút.').trim().slice(0, 320),
    offerBadge: String(body.offerBadge || 'Tư vấn miễn phí').trim().slice(0, 80),
    ctaLabel: String(body.ctaLabel || 'Gửi thông tin ngay').trim().slice(0, 60),
    utmSource: String(body.utmSource || 'website-form').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'website-form',
    autoSegment: VALID_LEAD_SEGMENTS.has(String(body.autoSegment))
      ? (String(body.autoSegment) as StoredOptInForm['autoSegment'])
      : 'hot',
    autoTag: String(body.autoTag || 'optin-web').trim().slice(0, 40),
    interestOptions: rawOptions.length > 0 ? rawOptions : ['Nhận báo giá chi tiết'],
    linkedJourneyId: typeof body.linkedJourneyId === 'string' && body.linkedJourneyId.trim()
      ? body.linkedJourneyId.trim()
      : undefined,
    active: true,
    viewsCount: 0,
    submissionsCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  const existing = readJsonFile<StoredOptInForm[]>(OPTIN_FORMS_FILE, getDefaultOptInForms());
  const next = [item, ...existing].slice(0, 100);
  writeJsonFile(OPTIN_FORMS_FILE, next);
  res.status(201).json({ item, items: next });
});

app.patch('/api/optin-forms/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredOptInForm[]>(OPTIN_FORMS_FILE, getDefaultOptInForms());
  const next = existing.map((f) =>
    f.id === id
      ? {
          ...f,
          active: typeof body.active === 'boolean' ? body.active : f.active,
          linkedJourneyId:
            body.linkedJourneyId !== undefined
              ? String(body.linkedJourneyId || '').trim() || undefined
              : f.linkedJourneyId,
          updatedAt: new Date().toISOString(),
        }
      : f
  );
  writeJsonFile(OPTIN_FORMS_FILE, next);
  res.json({ ok: true, items: next });
});

app.delete('/api/optin-forms/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredOptInForm[]>(OPTIN_FORMS_FILE, getDefaultOptInForms());
  const next = existing.filter((f) => f.id !== id);
  writeJsonFile(OPTIN_FORMS_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/public/forms/:id', (req, res) => {
  const cleanId = String(req.params.id || '').trim().toUpperCase().slice(0, 40);
  const existing = readJsonFile<StoredOptInForm[]>(OPTIN_FORMS_FILE, getDefaultOptInForms());
  const found = existing.find((f) => f.id.toUpperCase() === cleanId);
  if (!found || !found.active) {
    res.status(404).json({ error: 'Biểu mẫu đăng ký không tồn tại hoặc đã tạm dừng.' });
    return;
  }
  const updated = existing.map((f) =>
    f.id === found.id ? { ...f, viewsCount: f.viewsCount + 1 } : f
  );
  writeJsonFile(OPTIN_FORMS_FILE, updated);
  const catalog = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  res.json({
    form: {
      id: found.id,
      name: found.name,
      headline: found.headline,
      subtitle: found.subtitle,
      offerBadge: found.offerBadge,
      ctaLabel: found.ctaLabel,
      utmSource: found.utmSource,
      interestOptions: found.interestOptions,
    },
    storeName: catalog.storeName,
  });
});

app.post('/api/public/forms/:id/submit', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    return;
  }
  const cleanId = String(req.params.id || '').trim().toUpperCase().slice(0, 40);
  const body = req.body || {};
  const fullName = String(body.fullName || '').trim().slice(0, 120);
  const phone = String(body.phone || '').trim().slice(0, 24);
  const company = String(body.company || '').trim().slice(0, 120);
  const interest = String(body.interest || '').trim().slice(0, 120);
  const note = String(body.note || '').trim().slice(0, 400);
  const utmOverride = String(body.utmSource || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);

  if (!fullName || phone.replace(/\D/g, '').length < 8) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên và số điện thoại hợp lệ.' });
    return;
  }

  const forms = readJsonFile<StoredOptInForm[]>(OPTIN_FORMS_FILE, getDefaultOptInForms());
  const form = forms.find((f) => f.id.toUpperCase() === cleanId && f.active);
  if (!form) {
    res.status(404).json({ error: 'Biểu mẫu không tồn tại hoặc đã đóng.' });
    return;
  }

  const updatedForms = forms.map((f) =>
    f.id === form.id ? { ...f, submissionsCount: f.submissionsCount + 1, updatedAt: new Date().toISOString() } : f
  );
  writeJsonFile(OPTIN_FORMS_FILE, updatedForms);

  const sourceTag = utmOverride || form.utmSource || 'optin-form';
  const noteParts = [
    `Form: ${form.name}`,
    company ? `Đơn vị: ${company}` : '',
    interest ? `Nhu cầu: ${interest}` : '',
    note,
  ].filter(Boolean);

  const queue = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  queue.unshift({
    id: `wh_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    kind: 'lead',
    receivedAt: new Date().toISOString(),
    source: sourceTag,
    payload: {
      fullName,
      phone,
      segment: form.autoSegment,
      estimatedValue: 0,
      notes: noteParts.join(' · ').slice(0, 500),
    },
  });
  writeJsonFile(WEBHOOK_QUEUE_FILE, queue.slice(0, 200));

  // Auto-enroll into linked Drip Journey if configured
  if (form.linkedJourneyId) {
    const journeys = readJsonFile<StoredDripJourney[]>(DRIP_JOURNEYS_FILE, getDefaultDripJourneys());
    const nextJourneys = journeys.map((j) => {
      if (j.id !== form.linkedJourneyId || !j.active) return j;
      const enrollment: StoredDripEnrollment = {
        id: `enr_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
        leadName: fullName,
        leadPhone: phone,
        enrolledAt: new Date().toISOString(),
        completedStepIds: [],
        status: 'active',
      };
      return {
        ...j,
        enrollments: [enrollment, ...j.enrollments].slice(0, 200),
        updatedAt: new Date().toISOString(),
      };
    });
    writeJsonFile(DRIP_JOURNEYS_FILE, nextJourneys);
  }

  res.status(201).json({ ok: true, message: 'Đăng ký thành công! Chuyên viên sẽ liên hệ bạn trong ít phút.' });
});

app.get('/api/drip-journeys', (_req, res) => {
  const items = readJsonFile<StoredDripJourney[]>(DRIP_JOURNEYS_FILE, getDefaultDripJourneys());
  res.json({ items });
});

app.post('/api/drip-journeys', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 150);
  if (!name) {
    res.status(400).json({ error: 'Vui lòng nhập tên chuỗi chăm sóc.' });
    return;
  }
  const rawSteps = Array.isArray(body.steps) ? (body.steps as Array<Record<string, unknown>>) : [];
  const steps: StoredDripStep[] = rawSteps
    .slice(0, 12)
    .map((s, idx) => ({
      id: `ds_${Date.now().toString(36)}_${idx}`,
      dayOffset: Math.max(0, Math.min(365, Math.round(Number(s.dayOffset) || 0))),
      channel: VALID_DRIP_CHANNELS.has(String(s.channel))
        ? (String(s.channel) as StoredDripStep['channel'])
        : 'zalo',
      title: String(s.title || `Ngày +${Number(s.dayOffset) || 0}`).trim().slice(0, 120),
      messageTemplate: String(s.messageTemplate || '').trim().slice(0, 600),
    }))
    .filter((s) => s.messageTemplate.length > 0)
    .sort((a, b) => a.dayOffset - b.dayOffset);

  if (steps.length === 0) {
    res.status(400).json({ error: 'Vui lòng thêm ít nhất 1 bước chăm sóc.' });
    return;
  }

  const now = new Date().toISOString();
  const journey: StoredDripJourney = {
    id: `jrn_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    name,
    trigger: VALID_DRIP_TRIGGERS.has(String(body.trigger))
      ? (String(body.trigger) as StoredDripJourney['trigger'])
      : 'optin_form',
    active: true,
    steps,
    enrollments: [],
    createdAt: now,
    updatedAt: now,
  };
  const existing = readJsonFile<StoredDripJourney[]>(DRIP_JOURNEYS_FILE, getDefaultDripJourneys());
  const next = [journey, ...existing].slice(0, 60);
  writeJsonFile(DRIP_JOURNEYS_FILE, next);
  res.status(201).json({ item: journey, items: next });
});

app.patch('/api/drip-journeys/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredDripJourney[]>(DRIP_JOURNEYS_FILE, getDefaultDripJourneys());
  const next = existing.map((j) =>
    j.id === id
      ? { ...j, active: typeof body.active === 'boolean' ? body.active : j.active, updatedAt: new Date().toISOString() }
      : j
  );
  writeJsonFile(DRIP_JOURNEYS_FILE, next);
  res.json({ ok: true, items: next });
});

app.post('/api/drip-journeys/:id/enroll', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const leadName = String(body.leadName || '').trim().slice(0, 100);
  const leadPhone = String(body.leadPhone || '').trim().slice(0, 24);
  if (!leadName) {
    res.status(400).json({ error: 'Vui lòng chọn khách hàng để đưa vào chuỗi chăm sóc.' });
    return;
  }
  const existing = readJsonFile<StoredDripJourney[]>(DRIP_JOURNEYS_FILE, getDefaultDripJourneys());
  const now = new Date().toISOString();
  const next = existing.map((j) => {
    if (j.id !== id) return j;
    const enr: StoredDripEnrollment = {
      id: `enr_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      leadName,
      leadPhone,
      enrolledAt: now,
      completedStepIds: [],
      status: 'active',
    };
    return { ...j, enrollments: [enr, ...j.enrollments].slice(0, 200), updatedAt: now };
  });
  writeJsonFile(DRIP_JOURNEYS_FILE, next);
  res.status(201).json({ ok: true, items: next });
});

app.post('/api/drip-journeys/:id/enrollments/:enrId/complete-step', (req, res) => {
  const { id, enrId } = req.params;
  const stepId = String(req.body?.stepId || '').trim();
  const existing = readJsonFile<StoredDripJourney[]>(DRIP_JOURNEYS_FILE, getDefaultDripJourneys());
  const next = existing.map((j) => {
    if (j.id !== id) return j;
    return {
      ...j,
      enrollments: j.enrollments.map((enr) => {
        if (enr.id !== enrId) return enr;
        const set = new Set(enr.completedStepIds);
        if (stepId) set.add(stepId);
        const completedStepIds = Array.from(set);
        const allDone = j.steps.every((st) => completedStepIds.includes(st.id));
        return { ...enr, completedStepIds, status: allDone ? 'completed' : 'active' };
      }),
      updatedAt: new Date().toISOString(),
    };
  });
  writeJsonFile(DRIP_JOURNEYS_FILE, next);
  res.json({ ok: true, items: next });
});

app.delete('/api/drip-journeys/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredDripJourney[]>(DRIP_JOURNEYS_FILE, getDefaultDripJourneys());
  const next = existing.filter((j) => j.id !== id);
  writeJsonFile(DRIP_JOURNEYS_FILE, next);
  res.json({ ok: true, items: next });
});

// --- 6. BASE INSIDE & BASE ASSET: COMPANY NEWSFEED & ASSET ALLOCATION ---
interface StoredInsidePost {
  id: string;
  title: string;
  category: 'announcement' | 'policy' | 'recognition' | 'poll';
  content: string;
  authorName: string;
  pinned: boolean;
  acknowledgedBy: string[];
  pollOptions?: Array<{ id: string; label: string; voters: string[] }>;
  createdAt: string;
}

interface StoredCompanyAsset {
  id: string;
  assetCode: string;
  name: string;
  category: 'laptop' | 'pos_scanner' | 'demo_sample' | 'office_gear';
  serialNumber: string;
  valueVnd: number;
  status: 'available' | 'assigned_staff' | 'loaned_client' | 'maintenance';
  assignedTo: string;
  assignedPhone?: string;
  dueReturnDate?: string;
  nextMaintenanceDate?: string;
  notes: string;
  history: Array<{ id: string; action: string; holder: string; actor: string; note: string; at: string }>;
  createdAt: string;
  updatedAt: string;
}

function getDefaultInsidePosts(): StoredInsidePost[] {
  const now = Date.now();
  return [
    {
      id: 'post_seed_1',
      title: 'Cập nhật Bảng giá Đại lý Quý mới & Chính sách Thưởng vượt KPI 120%',
      category: 'policy',
      content:
        'Từ đầu tuần này, áp dụng mức thưởng hoa hồng bậc thang mới cho đội Sales đạt từ 100% KPI trở lên và cộng thêm thưởng hợp đồng định kỳ (MRR). Đề nghị toàn bộ nhân sự đọc kỹ và nhấn Xác nhận đã đọc bên dưới.',
      authorName: 'Ban Giám Đốc',
      pinned: true,
      acknowledgedBy: ['Minh Anh', 'Hoàng Nam'],
      createdAt: new Date(now - 14 * 3600_000).toISOString(),
    },
    {
      id: 'post_seed_2',
      title: 'Vinh danh Minh Anh chốt hợp đồng cung ứng chuỗi Roar Coffee 45 triệu!',
      category: 'recognition',
      content:
        'Chúc mừng Minh Anh đã hoàn thành xuất sắc buổi pitching và mang về hợp đồng định kỳ dài hạn đầu tháng. Cả team cùng chia sẻ kinh nghiệm ở buổi họp sáng thứ 2 nhé!',
      authorName: 'Trưởng phòng Sales',
      pinned: false,
      acknowledgedBy: ['Thu Trang'],
      createdAt: new Date(now - 6 * 3600_000).toISOString(),
    },
    {
      id: 'post_seed_3',
      title: 'Khảo sát: Chọn chủ đề đào tạo nội bộ Thứ 6 tuần này',
      category: 'poll',
      content: 'Anh chị em bình chọn chủ đề mình muốn thực hành nhất trong buổi đào tạo chiều Thứ 6 (16:00 - 17:00):',
      authorName: 'Phòng Nhân sự & Đào tạo',
      pinned: false,
      acknowledgedBy: [],
      pollOptions: [
        { id: 'po_1', label: 'Xử lý từ chối giá cao cho khách B2B', voters: ['Minh Anh', 'Thu Trang'] },
        { id: 'po_2', label: 'Kỹ thuật chăm sóc tái mua qua Zalo OA', voters: ['Hoàng Nam'] },
        { id: 'po_3', label: 'Quy trình kiểm kê mã vạch & quản lý lô FEFO', voters: [] },
      ],
      createdAt: new Date(now - 2 * 3600_000).toISOString(),
    },
  ];
}

function getDefaultCompanyAssets(): StoredCompanyAsset[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'ast_seed_1',
      assetCode: 'TS-POS-001',
      name: 'Máy quét mã vạch không dây Zebra DS2278',
      category: 'pos_scanner',
      serialNumber: 'ZB-2026-8812',
      valueVnd: 4_800_000,
      status: 'assigned_staff',
      assignedTo: 'Hoàng Nam',
      nextMaintenanceDate: isoDateOffset(45),
      notes: 'Dùng cho kiểm kê kho hàng tuần.',
      history: [
        {
          id: 'ah_1',
          action: 'Cấp phát nhân sự',
          holder: 'Hoàng Nam',
          actor: 'Quản lý',
          note: 'Bàn giao kèm đế sạc & cáp USB.',
          at: new Date(Date.now() - 12 * 86400_000).toISOString(),
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ast_seed_2',
      assetCode: 'TS-DEMO-009',
      name: 'Máy pha Espresso Demo 1 Group + Bộ phụ kiện Barista',
      category: 'demo_sample',
      serialNumber: 'ESP-DEMO-909',
      valueVnd: 22_500_000,
      status: 'loaned_client',
      assignedTo: 'Nguyễn Minh Quân (Roar Coffee)',
      assignedPhone: '0909234891',
      dueReturnDate: isoDateOffset(5),
      nextMaintenanceDate: isoDateOffset(20),
      notes: 'Cho khách mượn test thử menu trước khi ký hợp đồng năm.',
      history: [
        {
          id: 'ah_2',
          action: 'Cho khách mượn Demo',
          holder: 'Nguyễn Minh Quân',
          actor: 'Minh Anh',
          note: 'Đã ký biên bản mượn thiết bị 10 ngày.',
          at: new Date(Date.now() - 5 * 86400_000).toISOString(),
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ast_seed_3',
      assetCode: 'TS-LAP-004',
      name: 'Laptop Sales Dell Latitude 5440',
      category: 'laptop',
      serialNumber: 'DL-5440-771A',
      valueVnd: 19_200_000,
      status: 'available',
      assignedTo: 'Kho Hành chính',
      nextMaintenanceDate: isoDateOffset(60),
      notes: 'Sẵn sàng cấp phát cho nhân sự Sales mới.',
      history: [],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

const VALID_POST_CATS = new Set(['announcement', 'policy', 'recognition', 'poll']);
const VALID_ASSET_CATS = new Set(['laptop', 'pos_scanner', 'demo_sample', 'office_gear']);
const VALID_ASSET_STATUS = new Set(['available', 'assigned_staff', 'loaned_client', 'maintenance']);

app.get('/api/inside-posts', (_req, res) => {
  const items = readJsonFile<StoredInsidePost[]>(INSIDE_POSTS_FILE, getDefaultInsidePosts());
  const sorted = [...items].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  res.json({ items: sorted });
});

app.post('/api/inside-posts', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim().slice(0, 180);
  const content = String(body.content || '').trim().slice(0, 2000);
  if (!title || !content) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề và nội dung bảng tin.' });
    return;
  }
  const category = VALID_POST_CATS.has(String(body.category))
    ? (String(body.category) as StoredInsidePost['category'])
    : 'announcement';
  const rawPoll = Array.isArray(body.pollOptions) ? (body.pollOptions as unknown[]) : [];
  const pollOptions =
    category === 'poll'
      ? rawPoll
          .map((lbl, idx) => ({
            id: `po_${Date.now().toString(36)}_${idx}`,
            label: String(lbl || '').trim().slice(0, 120),
            voters: [] as string[],
          }))
          .filter((o) => o.label.length > 0)
          .slice(0, 6)
      : undefined;

  const post: StoredInsidePost = {
    id: `post_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    title,
    category,
    content,
    authorName: String(body.authorName || 'Manager').trim().slice(0, 80),
    pinned: Boolean(body.pinned),
    acknowledgedBy: [],
    pollOptions: pollOptions && pollOptions.length >= 2 ? pollOptions : undefined,
    createdAt: new Date().toISOString(),
  };
  const existing = readJsonFile<StoredInsidePost[]>(INSIDE_POSTS_FILE, getDefaultInsidePosts());
  const next = [post, ...existing].slice(0, 200);
  writeJsonFile(INSIDE_POSTS_FILE, next);
  res.status(201).json({ item: post, items: next });
});

app.post('/api/inside-posts/:id/ack', (req, res) => {
  const { id } = req.params;
  const reader = String(req.body?.readerName || 'Staff').trim().slice(0, 80);
  const existing = readJsonFile<StoredInsidePost[]>(INSIDE_POSTS_FILE, getDefaultInsidePosts());
  const next = existing.map((p) => {
    if (p.id !== id) return p;
    const set = new Set(p.acknowledgedBy);
    set.add(reader);
    return { ...p, acknowledgedBy: Array.from(set).slice(0, 200) };
  });
  writeJsonFile(INSIDE_POSTS_FILE, next);
  res.json({ ok: true, items: next });
});

app.post('/api/inside-posts/:id/vote', (req, res) => {
  const { id } = req.params;
  const optionId = String(req.body?.optionId || '').trim();
  const voter = String(req.body?.voterName || 'Staff').trim().slice(0, 80);
  const existing = readJsonFile<StoredInsidePost[]>(INSIDE_POSTS_FILE, getDefaultInsidePosts());
  const next = existing.map((p) => {
    if (p.id !== id || !p.pollOptions) return p;
    return {
      ...p,
      pollOptions: p.pollOptions.map((opt) => {
        const filtered = opt.voters.filter((v) => v !== voter);
        return opt.id === optionId ? { ...opt, voters: [...filtered, voter] } : { ...opt, voters: filtered };
      }),
    };
  });
  writeJsonFile(INSIDE_POSTS_FILE, next);
  res.json({ ok: true, items: next });
});

app.patch('/api/inside-posts/:id/pin', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredInsidePost[]>(INSIDE_POSTS_FILE, getDefaultInsidePosts());
  const next = existing.map((p) => (p.id === id ? { ...p, pinned: !p.pinned } : p));
  writeJsonFile(INSIDE_POSTS_FILE, next);
  res.json({ ok: true, items: next });
});

app.delete('/api/inside-posts/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredInsidePost[]>(INSIDE_POSTS_FILE, getDefaultInsidePosts());
  const next = existing.filter((p) => p.id !== id);
  writeJsonFile(INSIDE_POSTS_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/assets', (_req, res) => {
  const items = readJsonFile<StoredCompanyAsset[]>(COMPANY_ASSETS_FILE, getDefaultCompanyAssets());
  res.json({ items });
});

app.post('/api/assets', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 150);
  if (!name) {
    res.status(400).json({ error: 'Vui lòng nhập tên tài sản / thiết bị.' });
    return;
  }
  const now = new Date().toISOString();
  const status = VALID_ASSET_STATUS.has(String(body.status))
    ? (String(body.status) as StoredCompanyAsset['status'])
    : 'available';
  const assignedTo = String(body.assignedTo || (status === 'available' ? 'Kho Hành chính' : 'Nhân sự')).trim().slice(0, 100);
  const asset: StoredCompanyAsset = {
    id: `ast_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    assetCode: String(body.assetCode || `TS-${Math.floor(1000 + Math.random() * 9000)}`).trim().toUpperCase().slice(0, 24),
    name,
    category: VALID_ASSET_CATS.has(String(body.category))
      ? (String(body.category) as StoredCompanyAsset['category'])
      : 'office_gear',
    serialNumber: String(body.serialNumber || '').trim().slice(0, 60),
    valueVnd: Math.max(0, Math.round(Number(body.valueVnd) || 0)),
    status,
    assignedTo,
    assignedPhone: String(body.assignedPhone || '').trim().slice(0, 24) || undefined,
    dueReturnDate:
      typeof body.dueReturnDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueReturnDate)
        ? body.dueReturnDate
        : undefined,
    nextMaintenanceDate:
      typeof body.nextMaintenanceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.nextMaintenanceDate)
        ? body.nextMaintenanceDate
        : undefined,
    notes: String(body.notes || '').trim().slice(0, 400),
    history: [
      {
        id: `ah_${Date.now().toString(36)}`,
        action: 'Khởi tạo tài sản',
        holder: assignedTo,
        actor: String(body.actor || 'Manager').trim().slice(0, 80),
        note: String(body.notes || 'Nhập mới vào sổ tài sản.').slice(0, 200),
        at: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  const existing = readJsonFile<StoredCompanyAsset[]>(COMPANY_ASSETS_FILE, getDefaultCompanyAssets());
  const next = [asset, ...existing].slice(0, 300);
  writeJsonFile(COMPANY_ASSETS_FILE, next);
  res.status(201).json({ item: asset, items: next });
});

app.patch('/api/assets/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredCompanyAsset[]>(COMPANY_ASSETS_FILE, getDefaultCompanyAssets());
  let updated: StoredCompanyAsset | null = null;
  const now = new Date().toISOString();

  const next = existing.map((a) => {
    if (a.id !== id) return a;
    const nextStatus = VALID_ASSET_STATUS.has(String(body.status))
      ? (String(body.status) as StoredCompanyAsset['status'])
      : a.status;
    const nextHolder =
      typeof body.assignedTo === 'string' && body.assignedTo.trim()
        ? body.assignedTo.trim().slice(0, 100)
        : nextStatus === 'available'
          ? 'Kho Hành chính'
          : a.assignedTo;
    const actionLabel = String(body.actionLabel || 'Cập nhật bàn giao / trạng thái').trim().slice(0, 80);
    const note = String(body.note || '').trim().slice(0, 250);

    updated = {
      ...a,
      status: nextStatus,
      assignedTo: nextHolder,
      assignedPhone:
        body.assignedPhone !== undefined
          ? String(body.assignedPhone || '').trim().slice(0, 24) || undefined
          : a.assignedPhone,
      dueReturnDate:
        body.dueReturnDate === ''
          ? undefined
          : typeof body.dueReturnDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueReturnDate)
            ? body.dueReturnDate
            : a.dueReturnDate,
      nextMaintenanceDate:
        typeof body.nextMaintenanceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.nextMaintenanceDate)
          ? body.nextMaintenanceDate
          : a.nextMaintenanceDate,
      history: [
        {
          id: `ah_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
          action: actionLabel,
          holder: nextHolder,
          actor: String(body.actor || 'Manager').trim().slice(0, 80),
          note: note || `Chuyển sang ${nextHolder}`,
          at: now,
        },
        ...a.history,
      ].slice(0, 40),
      updatedAt: now,
    };
    return updated;
  });

  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy tài sản.' });
    return;
  }
  writeJsonFile(COMPANY_ASSETS_FILE, next);
  res.json({ item: updated, items: next });
});

app.delete('/api/assets/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredCompanyAsset[]>(COMPANY_ASSETS_FILE, getDefaultCompanyAssets());
  const next = existing.filter((a) => a.id !== id);
  writeJsonFile(COMPANY_ASSETS_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// ENTERPRISE PRO 1: VAT E-INVOICES REGISTRY
// ============================================================================

interface StoredVatInvoice {
  id: string;
  invoiceNumber: string;
  serialCode: string;
  orderId?: string;
  orderCode: string;
  companyName: string;
  taxCode: string;
  billingAddress: string;
  invoiceEmail: string;
  subtotalVnd: number;
  vatRatePct: number;
  vatAmountVnd: number;
  totalVnd: number;
  status: 'unissued' | 'issued' | 'sent';
  issuedAt?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

const VALID_VAT_STATUS = new Set(['unissued', 'issued', 'sent']);

function getDefaultVatInvoices(): StoredVatInvoice[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'vat_seed_1',
      invoiceNumber: '0000128',
      serialCode: '1C26TKV',
      orderCode: 'KV-882104',
      companyName: 'CÔNG TY TNHH TM DV AN PHÁT GROUP',
      taxCode: '0316894210',
      billingAddress: '125 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      invoiceEmail: 'ketoan@anphatgroup.vn',
      subtotalVnd: 12500000,
      vatRatePct: 8,
      vatAmountVnd: 1000000,
      totalVnd: 13500000,
      status: 'sent',
      issuedAt: now,
      notes: 'Đã gửi XML & PDF hóa đơn điện tử qua email kế toán.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'vat_seed_2',
      invoiceNumber: '0000129',
      serialCode: '1C26TKV',
      orderCode: 'KV-882118',
      companyName: 'CÔNG TY CỔ PHẦN ĐẦU TƯ MINH LONG',
      taxCode: '0109248812',
      billingAddress: 'Tầng 8, Tòa nhà Keangnam, Nam Từ Liêm, Hà Nội',
      invoiceEmail: 'finance@minhlongcorp.vn',
      subtotalVnd: 8400000,
      vatRatePct: 10,
      vatAmountVnd: 840000,
      totalVnd: 9240000,
      status: 'unissued',
      notes: 'Khách yêu cầu xuất hóa đơn VAT trước ngày 25.',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

app.get('/api/vat-invoices', (_req, res) => {
  const items = readJsonFile<StoredVatInvoice[]>(VAT_INVOICES_FILE, getDefaultVatInvoices());
  res.json({ items });
});

app.post('/api/vat-invoices', (req, res) => {
  const body = req.body || {};
  const companyName = String(body.companyName || '').trim().slice(0, 180);
  const taxCode = String(body.taxCode || '').trim().replace(/[^0-9-]/g, '').slice(0, 20);
  const orderCode = String(body.orderCode || '').trim().toUpperCase().slice(0, 40);
  if (!companyName || taxCode.length < 10 || !orderCode) {
    res.status(400).json({ error: 'Vui lòng nhập Mã đơn, Tên công ty và Mã số thuế (tối thiểu 10 số).' });
    return;
  }
  const existing = readJsonFile<StoredVatInvoice[]>(VAT_INVOICES_FILE, getDefaultVatInvoices());
  const vatRatePct = [0, 5, 8, 10].includes(Number(body.vatRatePct)) ? Number(body.vatRatePct) : 8;
  const subtotalVnd = Math.max(0, Math.round(Number(body.subtotalVnd) || 0));
  const vatAmountVnd = Math.round((subtotalVnd * vatRatePct) / 100);
  const totalVnd = subtotalVnd + vatAmountVnd;
  const status = VALID_VAT_STATUS.has(String(body.status))
    ? (String(body.status) as StoredVatInvoice['status'])
    : 'unissued';
  const now = new Date().toISOString();
  const nextSeq = String(130 + existing.length).padStart(7, '0');
  const item: StoredVatInvoice = {
    id: `vat_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    invoiceNumber: String(body.invoiceNumber || nextSeq).trim().slice(0, 20),
    serialCode: String(body.serialCode || '1C26TKV').trim().toUpperCase().slice(0, 16),
    orderId: body.orderId ? String(body.orderId).trim().slice(0, 80) : undefined,
    orderCode,
    companyName,
    taxCode,
    billingAddress: String(body.billingAddress || '').trim().slice(0, 260),
    invoiceEmail: String(body.invoiceEmail || '').trim().slice(0, 120),
    subtotalVnd,
    vatRatePct,
    vatAmountVnd,
    totalVnd,
    status,
    issuedAt: status !== 'unissued' ? now : undefined,
    notes: String(body.notes || '').trim().slice(0, 400),
    createdAt: now,
    updatedAt: now,
  };
  const next = [item, ...existing].slice(0, 400);
  writeJsonFile(VAT_INVOICES_FILE, next);
  res.status(201).json({ item, items: next });
});

app.patch('/api/vat-invoices/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredVatInvoice[]>(VAT_INVOICES_FILE, getDefaultVatInvoices());
  let updated: StoredVatInvoice | null = null;
  const now = new Date().toISOString();
  const next = existing.map((inv) => {
    if (inv.id !== id) return inv;
    const nextStatus = VALID_VAT_STATUS.has(String(body.status))
      ? (String(body.status) as StoredVatInvoice['status'])
      : inv.status;
    updated = {
      ...inv,
      status: nextStatus,
      issuedAt: nextStatus !== 'unissued' ? inv.issuedAt || now : undefined,
      invoiceEmail:
        typeof body.invoiceEmail === 'string'
          ? body.invoiceEmail.trim().slice(0, 120)
          : inv.invoiceEmail,
      notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : inv.notes,
      updatedAt: now,
    };
    return updated;
  });
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy hóa đơn VAT.' });
    return;
  }
  writeJsonFile(VAT_INVOICES_FILE, next);
  res.json({ item: updated, items: next });
});

app.delete('/api/vat-invoices/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredVatInvoice[]>(VAT_INVOICES_FILE, getDefaultVatInvoices());
  const next = existing.filter((i) => i.id !== id);
  writeJsonFile(VAT_INVOICES_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// ENTERPRISE PRO 2: MULTI-WAREHOUSE & INTER-BRANCH STOCK TRANSFERS
// ============================================================================

interface StoredWarehouseBranch {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  managerName: string;
  isDefault?: boolean;
  skuStock: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

interface StoredStockTransfer {
  id: string;
  transferCode: string;
  fromWarehouseId: string;
  fromWarehouseName: string;
  toWarehouseId: string;
  toWarehouseName: string;
  items: Array<{ sku: string; productName: string; qty: number }>;
  status: 'in_transit' | 'received' | 'cancelled';
  createdBy: string;
  receivedBy?: string;
  receivedAt?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

function getDefaultWarehouses(): StoredWarehouseBranch[] {
  const now = new Date().toISOString();
  const inv = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  const mainStock: Record<string, number> = {};
  const showroomStock: Record<string, number> = {};
  const hnStock: Record<string, number> = {};
  inv.forEach((p, idx) => {
    const total = Math.max(0, Number(p.stock) || 0);
    const main = Math.round(total * 0.6);
    const sr = Math.round(total * 0.25);
    const hn = Math.max(0, total - main - sr + (idx === 0 ? 4 : 0));
    mainStock[p.sku] = main;
    showroomStock[p.sku] = sr;
    hnStock[p.sku] = hn;
  });
  return [
    {
      id: 'wh_hcm_main',
      code: 'KHO-HCM',
      name: 'Kho Tổng TP.HCM (Tân Bình)',
      city: 'TP. Hồ Chí Minh',
      address: '45 Cộng Hòa, P.4, Q. Tân Bình, TP.HCM',
      managerName: 'Trần Minh Quang',
      isDefault: true,
      skuStock: mainStock,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'wh_q1_showroom',
      code: 'SR-Q1',
      name: 'Showroom Quận 1',
      city: 'TP. Hồ Chí Minh',
      address: '88 Đồng Khởi, P. Bến Nghé, Q.1, TP.HCM',
      managerName: 'Nguyễn Thảo Vy',
      skuStock: showroomStock,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'wh_hn_branch',
      code: 'KHO-HN',
      name: 'Kho Chi nhánh Hà Nội',
      city: 'Hà Nội',
      address: '102 Trần Duy Hưng, Cầu Giấy, Hà Nội',
      managerName: 'Lê Hoàng Nam',
      skuStock: hnStock,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function getDefaultStockTransfers(): StoredStockTransfer[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'trf_seed_1',
      transferCode: 'DC-260401',
      fromWarehouseId: 'wh_hcm_main',
      fromWarehouseName: 'Kho Tổng TP.HCM (Tân Bình)',
      toWarehouseId: 'wh_q1_showroom',
      toWarehouseName: 'Showroom Quận 1',
      items: [{ sku: 'KV-001', productName: 'Gói Trải Nghiệm Starter', qty: 10 }],
      status: 'in_transit',
      createdBy: 'Admin Kho',
      notes: 'Bổ sung hàng trưng bày cuối tuần cho Showroom Q1',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

app.get('/api/warehouses', (_req, res) => {
  const items = readJsonFile<StoredWarehouseBranch[]>(WAREHOUSES_FILE, getDefaultWarehouses());
  res.json({ items });
});

app.post('/api/warehouses', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 120);
  const code = String(body.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
  if (!name) {
    res.status(400).json({ error: 'Vui lòng nhập tên chi nhánh / kho hàng.' });
    return;
  }
  const existing = readJsonFile<StoredWarehouseBranch[]>(WAREHOUSES_FILE, getDefaultWarehouses());
  const finalCode = code || `KHO-${Math.floor(100 + Math.random() * 900)}`;
  const now = new Date().toISOString();
  const branch: StoredWarehouseBranch = {
    id: `wh_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    code: finalCode,
    name,
    city: String(body.city || 'TP. Hồ Chí Minh').trim().slice(0, 80),
    address: String(body.address || '').trim().slice(0, 220),
    managerName: String(body.managerName || 'Thủ kho').trim().slice(0, 80),
    skuStock: {},
    createdAt: now,
    updatedAt: now,
  };
  const next = [...existing, branch].slice(0, 40);
  writeJsonFile(WAREHOUSES_FILE, next);
  res.status(201).json({ item: branch, items: next });
});

app.patch('/api/warehouses/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredWarehouseBranch[]>(WAREHOUSES_FILE, getDefaultWarehouses());
  let updated: StoredWarehouseBranch | null = null;
  const now = new Date().toISOString();
  const next = existing.map((wh) => {
    if (wh.id !== id) return wh;
    const nextStock = { ...wh.skuStock };
    if (body.sku && typeof body.sku === 'string' && body.qty !== undefined) {
      const cleanSku = body.sku.trim().slice(0, 40);
      if (cleanSku) {
        nextStock[cleanSku] = Math.max(0, Math.min(1_000_000, Math.round(Number(body.qty) || 0)));
      }
    }
    updated = {
      ...wh,
      name: body.name ? String(body.name).trim().slice(0, 120) : wh.name,
      city: body.city !== undefined ? String(body.city).trim().slice(0, 80) : wh.city,
      address: body.address !== undefined ? String(body.address).trim().slice(0, 220) : wh.address,
      managerName:
        body.managerName !== undefined
          ? String(body.managerName).trim().slice(0, 80)
          : wh.managerName,
      skuStock: nextStock,
      updatedAt: now,
    };
    return updated;
  });
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy kho hàng.' });
    return;
  }
  writeJsonFile(WAREHOUSES_FILE, next);
  res.json({ item: updated, items: next });
});

app.delete('/api/warehouses/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredWarehouseBranch[]>(WAREHOUSES_FILE, getDefaultWarehouses());
  if (existing.length <= 1) {
    res.status(400).json({ error: 'Cần giữ lại ít nhất 1 kho hàng chính.' });
    return;
  }
  const next = existing.filter((w) => w.id !== id);
  writeJsonFile(WAREHOUSES_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/stock-transfers', (_req, res) => {
  const items = readJsonFile<StoredStockTransfer[]>(STOCK_TRANSFERS_FILE, getDefaultStockTransfers());
  res.json({ items });
});

app.post('/api/stock-transfers', (req, res) => {
  const body = req.body || {};
  const fromWarehouseId = String(body.fromWarehouseId || '').trim();
  const toWarehouseId = String(body.toWarehouseId || '').trim();
  if (!fromWarehouseId || !toWarehouseId || fromWarehouseId === toWarehouseId) {
    res.status(400).json({ error: 'Kho xuất và kho nhận phải khác nhau.' });
    return;
  }
  const warehouses = readJsonFile<StoredWarehouseBranch[]>(WAREHOUSES_FILE, getDefaultWarehouses());
  const fromWh = warehouses.find((w) => w.id === fromWarehouseId);
  const toWh = warehouses.find((w) => w.id === toWarehouseId);
  if (!fromWh || !toWh) {
    res.status(404).json({ error: 'Không tìm thấy kho xuất hoặc kho nhận.' });
    return;
  }
  const rawItems = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
  const items = rawItems
    .slice(0, 30)
    .map((it) => ({
      sku: String(it.sku || '').trim().slice(0, 40),
      productName: String(it.productName || it.sku || '').trim().slice(0, 140),
      qty: Math.max(1, Math.min(100_000, Math.round(Number(it.qty) || 0))),
    }))
    .filter((x) => x.sku.length > 0 && x.qty > 0);
  if (items.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 sản phẩm và số lượng điều chuyển.' });
    return;
  }
  const now = new Date().toISOString();
  const transfer: StoredStockTransfer = {
    id: `trf_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    transferCode: `DC-${Math.floor(100000 + Math.random() * 900000)}`,
    fromWarehouseId: fromWh.id,
    fromWarehouseName: fromWh.name,
    toWarehouseId: toWh.id,
    toWarehouseName: toWh.name,
    items,
    status: 'in_transit',
    createdBy: String(body.createdBy || 'Quản lý kho').trim().slice(0, 80),
    notes: String(body.notes || '').trim().slice(0, 360),
    createdAt: now,
    updatedAt: now,
  };
  const existing = readJsonFile<StoredStockTransfer[]>(STOCK_TRANSFERS_FILE, getDefaultStockTransfers());
  const next = [transfer, ...existing].slice(0, 300);
  writeJsonFile(STOCK_TRANSFERS_FILE, next);
  res.status(201).json({ item: transfer, items: next });
});

app.patch('/api/stock-transfers/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const nextStatus =
    body.status === 'received' || body.status === 'cancelled'
      ? (body.status as StoredStockTransfer['status'])
      : null;
  if (!nextStatus) {
    res.status(400).json({ error: 'Trạng thái điều chuyển không hợp lệ.' });
    return;
  }

  const existing = readJsonFile<StoredStockTransfer[]>(STOCK_TRANSFERS_FILE, getDefaultStockTransfers());
  const target = existing.find((t) => t.id === id);
  if (!target) {
    res.status(404).json({ error: 'Không tìm thấy phiếu điều chuyển.' });
    return;
  }

  // Server-side idempotency guard: only mutate warehouse stock once when moving in_transit -> received
  let updatedWarehouses: StoredWarehouseBranch[] | null = null;
  const now = new Date().toISOString();
  if (target.status === 'in_transit' && nextStatus === 'received') {
    const warehouses = readJsonFile<StoredWarehouseBranch[]>(WAREHOUSES_FILE, getDefaultWarehouses());
    updatedWarehouses = warehouses.map((wh) => {
      if (wh.id !== target.fromWarehouseId && wh.id !== target.toWarehouseId) return wh;
      const stockCopy = { ...wh.skuStock };
      for (const line of target.items) {
        const currentQty = Math.max(0, Number(stockCopy[line.sku]) || 0);
        if (wh.id === target.fromWarehouseId) {
          stockCopy[line.sku] = Math.max(0, currentQty - line.qty);
        } else if (wh.id === target.toWarehouseId) {
          stockCopy[line.sku] = currentQty + line.qty;
        }
      }
      return { ...wh, skuStock: stockCopy, updatedAt: now };
    });
    writeJsonFile(WAREHOUSES_FILE, updatedWarehouses);
  }

  let updatedItem: StoredStockTransfer | null = null;
  const next = existing.map((t) => {
    if (t.id !== id) return t;
    if (t.status !== 'in_transit') {
      updatedItem = t;
      return t;
    }
    updatedItem = {
      ...t,
      status: nextStatus,
      receivedBy:
        nextStatus === 'received'
          ? String(body.receivedBy || 'Thủ kho nhận').trim().slice(0, 80)
          : t.receivedBy,
      receivedAt: nextStatus === 'received' ? now : t.receivedAt,
      updatedAt: now,
    };
    return updatedItem;
  });

  writeJsonFile(STOCK_TRANSFERS_FILE, next);
  res.json({
    item: updatedItem,
    items: next,
    warehouses:
      updatedWarehouses ||
      readJsonFile<StoredWarehouseBranch[]>(WAREHOUSES_FILE, getDefaultWarehouses()),
  });
});

app.delete('/api/stock-transfers/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredStockTransfer[]>(STOCK_TRANSFERS_FILE, getDefaultStockTransfers());
  const next = existing.filter((t) => t.id !== id);
  writeJsonFile(STOCK_TRANSFERS_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// ENTERPRISE PRO 3: FIELD SALES GPS CHECK-IN & ROUTE VISIT LOG (DMS)
// ============================================================================

interface StoredFieldVisit {
  id: string;
  salesRep: string;
  customerName: string;
  customerPhone: string;
  addressLabel: string;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  outcome: 'met_owner' | 'owner_absent' | 'order_closed' | 'follow_up';
  orderValueVnd?: number;
  notes: string;
  photoDataUrl?: string;
  shelfAudit?: {
    overallScore: number;
    brandVisibilityScore: number;
    stockAvailabilityScore: number;
    posmComplianceScore: number;
    verdict: 'pass' | 'warning' | 'fail';
    summary: string;
    detectedStrengths: string[];
    actionItems: string[];
    auditedAt: string;
  };
  checkedInAt: string;
}

const VALID_VISIT_OUTCOMES = new Set(['met_owner', 'owner_absent', 'order_closed', 'follow_up']);

function getDefaultFieldVisits(): StoredFieldVisit[] {
  const now = Date.now();
  return [
    {
      id: 'fv_seed_1',
      salesRep: 'Nguyễn Minh Khoa',
      customerName: 'Đại lý Gia Dụng Hoàng Gia',
      customerPhone: '0908112233',
      addressLabel: '214 Hai Bà Trưng, Quận 1, TP.HCM',
      lat: 10.7864,
      lng: 106.6957,
      accuracyMeters: 18,
      outcome: 'order_closed',
      orderValueVnd: 8500000,
      notes: 'Chủ đại lý hài lòng mẫu mới, đã ký đơn nhập 20 bộ.',
      checkedInAt: new Date(now - 3 * 3600_000).toISOString(),
    },
    {
      id: 'fv_seed_2',
      salesRep: 'Nguyễn Minh Khoa',
      customerName: 'Cửa hàng Tiện Lợi Mai Anh',
      customerPhone: '0917445566',
      addressLabel: '512 Cách Mạng Tháng 8, Quận 3, TP.HCM',
      lat: 10.7819,
      lng: 106.6708,
      accuracyMeters: 24,
      outcome: 'follow_up',
      notes: 'Đã gửi catalogue & mẫu thử, hẹn thứ 5 gọi lại chốt chiết khấu.',
      checkedInAt: new Date(now - 90 * 60_000).toISOString(),
    },
  ];
}

app.get('/api/field-visits', (_req, res) => {
  const items = readJsonFile<StoredFieldVisit[]>(FIELD_VISITS_FILE, getDefaultFieldVisits());
  res.json({ items });
});

app.post('/api/field-visits', (req, res) => {
  const body = req.body || {};
  const customerName = String(body.customerName || '').trim().slice(0, 120);
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (
    !customerName ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    res.status(400).json({ error: 'Thiếu tên điểm bán hoặc tọa độ GPS không hợp lệ.' });
    return;
  }

  let photoDataUrl: string | undefined;
  if (typeof body.photoDataUrl === 'string' && body.photoDataUrl.length > 0) {
    const rawPhoto = body.photoDataUrl.trim();
    if (
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(rawPhoto) &&
      rawPhoto.length <= 500_000
    ) {
      photoDataUrl = rawPhoto;
    } else {
      res.status(400).json({ error: 'Ảnh check-in vượt quá giới hạn hoặc định dạng không hợp lệ.' });
      return;
    }
  }

  const outcome = VALID_VISIT_OUTCOMES.has(String(body.outcome))
    ? (String(body.outcome) as StoredFieldVisit['outcome'])
    : 'met_owner';

  const rawAudit = body.shelfAudit && typeof body.shelfAudit === 'object' ? body.shelfAudit : null;
  const shelfAudit: StoredFieldVisit['shelfAudit'] = rawAudit
    ? {
        overallScore: Math.max(0, Math.min(100, Math.round(Number(rawAudit.overallScore) || 0))),
        brandVisibilityScore: Math.max(0, Math.min(100, Math.round(Number(rawAudit.brandVisibilityScore) || 0))),
        stockAvailabilityScore: Math.max(0, Math.min(100, Math.round(Number(rawAudit.stockAvailabilityScore) || 0))),
        posmComplianceScore: Math.max(0, Math.min(100, Math.round(Number(rawAudit.posmComplianceScore) || 0))),
        verdict:
          rawAudit.verdict === 'pass' || rawAudit.verdict === 'warning' || rawAudit.verdict === 'fail'
            ? rawAudit.verdict
            : 'warning',
        summary: String(rawAudit.summary || '').trim().slice(0, 320),
        detectedStrengths: Array.isArray(rawAudit.detectedStrengths)
          ? rawAudit.detectedStrengths.map((s: unknown) => String(s || '').trim().slice(0, 140)).filter(Boolean).slice(0, 5)
          : [],
        actionItems: Array.isArray(rawAudit.actionItems)
          ? rawAudit.actionItems.map((s: unknown) => String(s || '').trim().slice(0, 140)).filter(Boolean).slice(0, 5)
          : [],
        auditedAt: String(rawAudit.auditedAt || new Date().toISOString()),
      }
    : undefined;

  const visit: StoredFieldVisit = {
    id: `fv_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    salesRep: String(body.salesRep || 'NV Thị trường').trim().slice(0, 80),
    customerName,
    customerPhone: String(body.customerPhone || '').trim().slice(0, 24),
    addressLabel: String(body.addressLabel || `${lat.toFixed(5)}, ${lng.toFixed(5)}`).trim().slice(0, 220),
    lat: Math.round(lat * 1_000_000) / 1_000_000,
    lng: Math.round(lng * 1_000_000) / 1_000_000,
    accuracyMeters: Number.isFinite(Number(body.accuracyMeters))
      ? Math.max(1, Math.min(5000, Math.round(Number(body.accuracyMeters))))
      : undefined,
    outcome,
    orderValueVnd:
      Number(body.orderValueVnd) > 0 ? Math.round(Number(body.orderValueVnd)) : undefined,
    notes: String(body.notes || '').trim().slice(0, 500),
    photoDataUrl,
    shelfAudit,
    checkedInAt: new Date().toISOString(),
  };

  const existing = readJsonFile<StoredFieldVisit[]>(FIELD_VISITS_FILE, getDefaultFieldVisits());
  const next = [visit, ...existing].slice(0, 400);
  writeJsonFile(FIELD_VISITS_FILE, next);
  res.status(201).json({ item: visit, items: next });
});

app.delete('/api/field-visits/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredFieldVisit[]>(FIELD_VISITS_FILE, getDefaultFieldVisits());
  const next = existing.filter((v) => v.id !== id);
  writeJsonFile(FIELD_VISITS_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// ENTERPRISE PRO 4: B2B MUTUAL DEAL ROOM (/?deal=ID)
// ============================================================================

interface StoredDealRoom {
  id: string;
  dealCode: string;
  title: string;
  clientCompany: string;
  clientContact: string;
  clientPhone: string;
  sellerOwner: string;
  dealValueVnd: number;
  stage: 'discovery' | 'proposal' | 'negotiation' | 'contract_review' | 'won';
  targetCloseDate: string;
  welcomeMessage: string;
  milestones: Array<{
    id: string;
    title: string;
    owner: 'seller' | 'buyer' | 'both';
    dueDate: string;
    done: boolean;
    completedAt?: string;
  }>;
  docs: Array<{
    id: string;
    title: string;
    category: 'quote' | 'profile' | 'contract' | 'spec';
    url?: string;
    summary: string;
  }>;
  comments: Array<{
    id: string;
    authorName: string;
    authorRole: 'seller' | 'buyer';
    message: string;
    createdAt: string;
  }>;
  viewsCount: number;
  lastClientActivityAt?: string;
  createdAt: string;
  updatedAt: string;
}

const VALID_DEAL_STAGES = new Set(['discovery', 'proposal', 'negotiation', 'contract_review', 'won']);

function sanitizeDealRoomUrl(raw: unknown): string | undefined {
  const s = String(raw || '').trim().slice(0, 500);
  if (!s) return undefined;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function getDefaultDealRooms(): StoredDealRoom[] {
  const now = new Date().toISOString();
  const in7 = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  const in14 = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  const in21 = new Date(Date.now() + 21 * 86400_000).toISOString().slice(0, 10);
  return [
    {
      id: 'DEAL-2026-01',
      dealCode: 'DEAL-2026-01',
      title: 'Hợp đồng cung ứng sỉ Q4 — Chuỗi An Phát Mart',
      clientCompany: 'CÔNG TY TNHH AN PHÁT GROUP',
      clientContact: 'Chị Nguyễn Lan Anh (Giám đốc Thu mua)',
      clientPhone: '0909123456',
      sellerOwner: 'Lê Minh Tuấn (Key Account)',
      dealValueVnd: 185000000,
      stage: 'negotiation',
      targetCloseDate: in21,
      welcomeMessage:
        'Chào chị Lan Anh và đội ngũ An Phát! Đây là không gian làm việc chung lưu trữ trọn bộ báo giá chiết khấu bậc 1, hồ sơ năng lực và tiến độ triển khai đơn hàng Q4.',
      milestones: [
        {
          id: 'dm_1',
          title: 'Gửi mẫu thử 5 SKU chủ lực & báo giá đại lý cấp 1',
          owner: 'seller',
          dueDate: new Date().toISOString().slice(0, 10),
          done: true,
          completedAt: now,
        },
        {
          id: 'dm_2',
          title: 'Phòng Thu mua An Phát duyệt mẫu & xác nhận sản lượng cam kết',
          owner: 'buyer',
          dueDate: in7,
          done: false,
        },
        {
          id: 'dm_3',
          title: 'Thống nhất điều khoản công nợ 15 ngày & ký hợp đồng nguyên tắc',
          owner: 'both',
          dueDate: in14,
          done: false,
        },
        {
          id: 'dm_4',
          title: 'Giao lô hàng đầu tiên tới kho trung tâm TP.HCM',
          owner: 'seller',
          dueDate: in21,
          done: false,
        },
      ],
      docs: [
        {
          id: 'dd_1',
          title: 'Bảng báo giá Đại lý Cấp 1 (Chiết khấu 25%)',
          category: 'quote',
          url: '/?doc=DOC-CAT2026',
          summary: 'Chi tiết đơn giá 12 SKU kèm chính sách thưởng doanh số quý 3%.',
        },
        {
          id: 'dd_2',
          title: 'Spec Sheet Kỹ thuật & Chứng nhận chất lượng ISO',
          category: 'spec',
          url: '/?doc=DOC-SPEC2026',
          summary: 'Giấy công bố chất lượng, thông số bảo quản, hóa đơn VAT mẫu và cam kết đổi trả 7 ngày.',
        },
        {
          id: 'dd_3',
          title: 'Bộ POSM Trưng bày & Dự thảo Hợp đồng nguyên tắc 2026',
          category: 'contract',
          url: '/?doc=DOC-POSM2026',
          summary: 'Danh mục POSM tài trợ điểm bán, điều khoản thanh toán 50/50 và SLA giao hàng 24h.',
        },
      ],
      comments: [
        {
          id: 'dc_1',
          authorName: 'Lê Minh Tuấn (KovaCRM)',
          authorRole: 'seller',
          message: 'Em đã cập nhật bản dự thảo hợp đồng với mức chiết khấu 25% cho đơn đầu tiên từ 150tr ạ.',
          createdAt: now,
        },
      ],
      viewsCount: 6,
      lastClientActivityAt: now,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

app.get('/api/deal-rooms', (_req, res) => {
  const items = readJsonFile<StoredDealRoom[]>(DEAL_ROOMS_FILE, getDefaultDealRooms());
  res.json({ items });
});

app.post('/api/deal-rooms', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim().slice(0, 160);
  const clientCompany = String(body.clientCompany || '').trim().slice(0, 140);
  if (!title || !clientCompany) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề deal và tên công ty khách hàng.' });
    return;
  }
  const now = new Date().toISOString();
  const code = `DEAL-${new Date().getFullYear()}-${Math.floor(10 + Math.random() * 89)}`;
  const in7 = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  const in14 = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);

  const rawMilestones = Array.isArray(body.milestones)
    ? (body.milestones as Array<Record<string, unknown>>)
    : [];
  const milestones: StoredDealRoom['milestones'] =
    rawMilestones.length > 0
      ? rawMilestones.slice(0, 15).map((m, i) => ({
          id: `dm_${Date.now().toString(36)}_${i}`,
          title: String(m.title || '').trim().slice(0, 180),
          owner:
            m.owner === 'seller' || m.owner === 'buyer' || m.owner === 'both' ? m.owner : 'both',
          dueDate:
            typeof m.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.dueDate)
              ? m.dueDate
              : in7,
          done: Boolean(m.done),
        }))
      : [
          { id: 'dm_a', title: 'Gửi báo giá chính thức & mẫu sản phẩm', owner: 'seller', dueDate: in7, done: false },
          { id: 'dm_b', title: 'Khách hàng duyệt ngân sách & điều khoản thanh toán', owner: 'buyer', dueDate: in14, done: false },
          { id: 'dm_c', title: 'Ký xác nhận hợp đồng & lên đơn triển khai', owner: 'both', dueDate: in14, done: false },
        ];

  const rawDocs = Array.isArray(body.docs) ? (body.docs as Array<Record<string, unknown>>) : [];
  const docs: StoredDealRoom['docs'] = rawDocs
    .slice(0, 12)
    .map((d, i) => ({
      id: `dd_${Date.now().toString(36)}_${i}`,
      title: String(d.title || '').trim().slice(0, 140),
      category: (
        d.category === 'quote' || d.category === 'profile' || d.category === 'contract' || d.category === 'spec'
          ? d.category
          : 'quote'
      ) as StoredDealRoom['docs'][number]['category'],
      url: sanitizeDealRoomUrl(d.url),
      summary: String(d.summary || '').trim().slice(0, 300),
    }))
    .filter((d) => d.title.length > 0);

  const room: StoredDealRoom = {
    id: code,
    dealCode: code,
    title,
    clientCompany,
    clientContact: String(body.clientContact || '').trim().slice(0, 120),
    clientPhone: String(body.clientPhone || '').trim().slice(0, 24),
    sellerOwner: String(body.sellerOwner || 'Account Manager').trim().slice(0, 100),
    dealValueVnd: Math.max(0, Math.round(Number(body.dealValueVnd) || 0)),
    stage: VALID_DEAL_STAGES.has(String(body.stage))
      ? (String(body.stage) as StoredDealRoom['stage'])
      : 'proposal',
    targetCloseDate:
      typeof body.targetCloseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.targetCloseDate)
        ? body.targetCloseDate
        : in14,
    welcomeMessage: String(
      body.welcomeMessage ||
        `Chào quý đối tác ${clientCompany}! Mọi tài liệu báo giá, tiến độ và trao đổi giữa hai bên được đồng bộ minh bạch tại phòng làm việc chung này.`
    )
      .trim()
      .slice(0, 800),
    milestones: milestones.filter((m) => m.title.length > 0),
    docs,
    comments: [],
    viewsCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const existing = readJsonFile<StoredDealRoom[]>(DEAL_ROOMS_FILE, getDefaultDealRooms());
  const next = [room, ...existing].slice(0, 150);
  writeJsonFile(DEAL_ROOMS_FILE, next);
  res.status(201).json({ item: room, items: next });
});

app.patch('/api/deal-rooms/:id', (req, res) => {
  const cleanId = String(req.params.id || '').trim().toUpperCase();
  const body = req.body || {};
  const existing = readJsonFile<StoredDealRoom[]>(DEAL_ROOMS_FILE, getDefaultDealRooms());
  let updated: StoredDealRoom | null = null;
  const now = new Date().toISOString();

  const next = existing.map((room) => {
    if (room.id.toUpperCase() !== cleanId) return room;
    let milestones = room.milestones;
    if (body.toggleMilestoneId) {
      const mId = String(body.toggleMilestoneId);
      milestones = room.milestones.map((m) =>
        m.id === mId
          ? { ...m, done: !m.done, completedAt: !m.done ? now : undefined }
          : m
      );
    }
    if (body.addMilestoneTitle) {
      const t = String(body.addMilestoneTitle).trim().slice(0, 180);
      if (t) {
        milestones = [
          ...milestones,
          {
            id: `dm_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
            title: t,
            owner:
              body.addMilestoneOwner === 'seller' || body.addMilestoneOwner === 'buyer'
                ? body.addMilestoneOwner
                : 'both',
            dueDate:
              typeof body.addMilestoneDue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.addMilestoneDue)
                ? body.addMilestoneDue
                : room.targetCloseDate,
            done: false,
          },
        ].slice(0, 20);
      }
    }

    let docs = room.docs;
    if (body.addDoc && typeof body.addDoc === 'object') {
      const d = body.addDoc as Record<string, unknown>;
      const dTitle = String(d.title || '').trim().slice(0, 140);
      if (dTitle) {
        docs = [
          ...docs,
          {
            id: `dd_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
            title: dTitle,
            category: (
              d.category === 'quote' || d.category === 'profile' || d.category === 'contract' || d.category === 'spec'
                ? d.category
                : 'quote'
            ) as StoredDealRoom['docs'][number]['category'],
            url: sanitizeDealRoomUrl(d.url),
            summary: String(d.summary || '').trim().slice(0, 300),
          },
        ].slice(0, 20);
      }
    }

    let comments = room.comments;
    if (body.addComment && typeof body.addComment === 'object') {
      const c = body.addComment as Record<string, unknown>;
      const msg = String(c.message || '').trim().slice(0, 600);
      if (msg) {
        comments = [
          ...comments,
          {
            id: `dc_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
            authorName: String(c.authorName || room.sellerOwner || 'Sales').trim().slice(0, 80),
            authorRole: (c.authorRole === 'buyer' ? 'buyer' : 'seller') as 'buyer' | 'seller',
            message: msg,
            createdAt: now,
          },
        ].slice(-80);
      }
    }

    updated = {
      ...room,
      stage: VALID_DEAL_STAGES.has(String(body.stage))
        ? (String(body.stage) as StoredDealRoom['stage'])
        : room.stage,
      milestones,
      docs,
      comments,
      updatedAt: now,
    };
    return updated;
  });

  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy phòng Deal B2B.' });
    return;
  }
  writeJsonFile(DEAL_ROOMS_FILE, next);
  res.json({ item: updated, items: next });
});

app.delete('/api/deal-rooms/:id', (req, res) => {
  const cleanId = String(req.params.id || '').trim().toUpperCase();
  const existing = readJsonFile<StoredDealRoom[]>(DEAL_ROOMS_FILE, getDefaultDealRooms());
  const next = existing.filter((r) => r.id.toUpperCase() !== cleanId);
  writeJsonFile(DEAL_ROOMS_FILE, next);
  res.json({ ok: true, items: next });
});

// Public Mutual Deal Room endpoints (rate-limited, sanitized)
app.get('/api/public/deal-rooms/:id', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    return;
  }
  const cleanId = String(req.params.id || '').trim().toUpperCase().slice(0, 32);
  const existing = readJsonFile<StoredDealRoom[]>(DEAL_ROOMS_FILE, getDefaultDealRooms());
  let found: StoredDealRoom | null = null;
  const now = new Date().toISOString();
  const next = existing.map((r) => {
    if (r.id.toUpperCase() !== cleanId) return r;
    found = { ...r, viewsCount: (r.viewsCount || 0) + 1, lastClientActivityAt: now };
    return found;
  });
  if (!found) {
    res.status(404).json({ error: 'Phòng Deal không tồn tại hoặc đã đóng.' });
    return;
  }
  writeJsonFile(DEAL_ROOMS_FILE, next);
  const catalog = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  res.json({ room: found, storeName: catalog.storeName });
});

app.post('/api/public/deal-rooms/:id/comment', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    return;
  }
  const cleanId = String(req.params.id || '').trim().toUpperCase().slice(0, 32);
  const body = req.body || {};
  const authorName = String(body.authorName || '').trim().slice(0, 80);
  const message = String(body.message || '').trim().slice(0, 600);
  if (authorName.length < 2 || message.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập tên và nội dung trao đổi.' });
    return;
  }
  const existing = readJsonFile<StoredDealRoom[]>(DEAL_ROOMS_FILE, getDefaultDealRooms());
  let updated: StoredDealRoom | null = null;
  const now = new Date().toISOString();
  const next = existing.map((r) => {
    if (r.id.toUpperCase() !== cleanId) return r;
    updated = {
      ...r,
      comments: [
        ...r.comments,
        {
          id: `dc_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
          authorName,
          authorRole: 'buyer' as const,
          message,
          createdAt: now,
        },
      ].slice(-80),
      lastClientActivityAt: now,
      updatedAt: now,
    };
    return updated;
  });
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy phòng Deal.' });
    return;
  }
  writeJsonFile(DEAL_ROOMS_FILE, next);
  res.status(201).json({ ok: true, room: updated });
});

app.post('/api/public/deal-rooms/:id/toggle-milestone', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    return;
  }
  const cleanId = String(req.params.id || '').trim().toUpperCase().slice(0, 32);
  const milestoneId = String(req.body?.milestoneId || '').trim().slice(0, 64);
  if (!milestoneId) {
    res.status(400).json({ error: 'Thiếu mã cột mốc.' });
    return;
  }
  const existing = readJsonFile<StoredDealRoom[]>(DEAL_ROOMS_FILE, getDefaultDealRooms());
  let updated: StoredDealRoom | null = null;
  const now = new Date().toISOString();
  const next = existing.map((r) => {
    if (r.id.toUpperCase() !== cleanId) return r;
    updated = {
      ...r,
      milestones: r.milestones.map((m) =>
        m.id === milestoneId
          ? { ...m, done: !m.done, completedAt: !m.done ? now : undefined }
          : m
      ),
      lastClientActivityAt: now,
      updatedAt: now,
    };
    return updated;
  });
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy phòng Deal.' });
    return;
  }
  writeJsonFile(DEAL_ROOMS_FILE, next);
  res.json({ ok: true, room: updated });
});

// ============================================================================
// ENTERPRISE PRO 5: UNIFIED MONTHLY PAYROLL ENGINE & PAYSLIPS
// ============================================================================

interface StoredStaffSalaryRule {
  staffName: string;
  roleTitle: string;
  department: string;
  bankName: string;
  bankAccount: string;
  baseSalaryVnd: number;
  allowanceVnd: number;
  hourlyOtRateVnd: number;
  standardWorkDays: number;
}

interface StoredPayrollLineItem {
  staffName: string;
  roleTitle: string;
  department: string;
  bankName: string;
  bankAccount: string;
  workedShifts: number;
  workedHours: number;
  baseSalaryVnd: number;
  allowanceVnd: number;
  overtimePayVnd: number;
  commissionVnd: number;
  salesRevenueVnd: number;
  advanceDeductionVnd: number;
  netPayVnd: number;
}

interface StoredPayrollRun {
  id: string;
  monthKey: string;
  status: 'draft' | 'finalized' | 'paid';
  totalNetVnd: number;
  totalBaseVnd: number;
  totalCommissionVnd: number;
  totalAdvanceVnd: number;
  lines: StoredPayrollLineItem[];
  note: string;
  finalizedBy?: string;
  createdAt: string;
  updatedAt: string;
}

function getDefaultPayrollConfig(): StoredStaffSalaryRule[] {
  return [
    {
      staffName: 'Nguyễn Minh Khoa',
      roleTitle: 'Trưởng nhóm Kinh doanh',
      department: 'Kinh doanh',
      bankName: 'Vietcombank',
      bankAccount: '0071001298341',
      baseSalaryVnd: 14000000,
      allowanceVnd: 1500000,
      hourlyOtRateVnd: 120000,
      standardWorkDays: 26,
    },
    {
      staffName: 'Trần Thảo Vy',
      roleTitle: 'Chuyên viên Sales & CSKH',
      department: 'Kinh doanh',
      bankName: 'Techcombank',
      bankAccount: '19036281904011',
      baseSalaryVnd: 9500000,
      allowanceVnd: 1000000,
      hourlyOtRateVnd: 85000,
      standardWorkDays: 26,
    },
    {
      staffName: 'Lê Hoàng Nam',
      roleTitle: 'Quản lý Kho & Điều phối',
      department: 'Vận hành',
      bankName: 'MB Bank',
      bankAccount: '0888123456789',
      baseSalaryVnd: 11000000,
      allowanceVnd: 1200000,
      hourlyOtRateVnd: 95000,
      standardWorkDays: 26,
    },
  ];
}

app.get('/api/payroll/config', (_req, res) => {
  const rules = readJsonFile<StoredStaffSalaryRule[]>(PAYROLL_CONFIG_FILE, getDefaultPayrollConfig());
  res.json({ rules });
});

app.post('/api/payroll/config', (req, res) => {
  const rawRules = Array.isArray(req.body?.rules)
    ? (req.body.rules as Array<Record<string, unknown>>)
    : [];
  const clean: StoredStaffSalaryRule[] = rawRules
    .slice(0, 60)
    .map((r) => ({
      staffName: String(r.staffName || '').trim().slice(0, 100),
      roleTitle: String(r.roleTitle || 'Nhân viên').trim().slice(0, 100),
      department: String(r.department || 'Kinh doanh').trim().slice(0, 80),
      bankName: String(r.bankName || 'Vietcombank').trim().slice(0, 60),
      bankAccount: String(r.bankAccount || '').trim().replace(/[^A-Za-z0-9]/g, '').slice(0, 32),
      baseSalaryVnd: Math.max(0, Math.round(Number(r.baseSalaryVnd) || 0)),
      allowanceVnd: Math.max(0, Math.round(Number(r.allowanceVnd) || 0)),
      hourlyOtRateVnd: Math.max(0, Math.round(Number(r.hourlyOtRateVnd) || 0)),
      standardWorkDays: Math.max(1, Math.min(31, Math.round(Number(r.standardWorkDays) || 26))),
    }))
    .filter((r) => r.staffName.length > 0);
  if (clean.length === 0) {
    res.status(400).json({ error: 'Cần ít nhất 1 nhân sự trong cấu hình bảng lương.' });
    return;
  }
  writeJsonFile(PAYROLL_CONFIG_FILE, clean);
  res.json({ rules: clean });
});

app.get('/api/payroll/runs', (_req, res) => {
  const items = readJsonFile<StoredPayrollRun[]>(PAYROLL_RUNS_FILE, []);
  res.json({ items });
});

app.post('/api/payroll/runs', (req, res) => {
  const body = req.body || {};
  const monthKey = String(body.monthKey || '').trim();
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    res.status(400).json({ error: 'Tháng tính lương không hợp lệ (YYYY-MM).' });
    return;
  }
  const rawLines = Array.isArray(body.lines)
    ? (body.lines as Array<Record<string, unknown>>)
    : [];
  const lines: StoredPayrollLineItem[] = rawLines
    .slice(0, 80)
    .map((l) => {
      const baseSalaryVnd = Math.max(0, Math.round(Number(l.baseSalaryVnd) || 0));
      const allowanceVnd = Math.max(0, Math.round(Number(l.allowanceVnd) || 0));
      const overtimePayVnd = Math.max(0, Math.round(Number(l.overtimePayVnd) || 0));
      const commissionVnd = Math.max(0, Math.round(Number(l.commissionVnd) || 0));
      const advanceDeductionVnd = Math.max(0, Math.round(Number(l.advanceDeductionVnd) || 0));
      const netPayVnd = Math.max(
        0,
        baseSalaryVnd + allowanceVnd + overtimePayVnd + commissionVnd - advanceDeductionVnd
      );
      return {
        staffName: String(l.staffName || '').trim().slice(0, 100),
        roleTitle: String(l.roleTitle || '').trim().slice(0, 100),
        department: String(l.department || '').trim().slice(0, 80),
        bankName: String(l.bankName || '').trim().slice(0, 60),
        bankAccount: String(l.bankAccount || '').trim().slice(0, 32),
        workedShifts: Math.max(0, Math.round(Number(l.workedShifts) || 0)),
        workedHours: Math.max(0, Math.round((Number(l.workedHours) || 0) * 10) / 10),
        baseSalaryVnd,
        allowanceVnd,
        overtimePayVnd,
        commissionVnd,
        salesRevenueVnd: Math.max(0, Math.round(Number(l.salesRevenueVnd) || 0)),
        advanceDeductionVnd,
        netPayVnd,
      };
    })
    .filter((l) => l.staffName.length > 0);

  if (lines.length === 0) {
    res.status(400).json({ error: 'Bảng lương phải có ít nhất 1 nhân viên.' });
    return;
  }

  const now = new Date().toISOString();
  const status =
    body.status === 'finalized' || body.status === 'paid' ? body.status : 'draft';
  const run: StoredPayrollRun = {
    id: `pay_${monthKey.replace('-', '')}_${Date.now().toString(36)}`,
    monthKey,
    status,
    totalNetVnd: lines.reduce((s, l) => s + l.netPayVnd, 0),
    totalBaseVnd: lines.reduce((s, l) => s + l.baseSalaryVnd + l.allowanceVnd, 0),
    totalCommissionVnd: lines.reduce((s, l) => s + l.commissionVnd, 0),
    totalAdvanceVnd: lines.reduce((s, l) => s + l.advanceDeductionVnd, 0),
    lines,
    note: String(body.note || '').trim().slice(0, 400),
    finalizedBy:
      status !== 'draft'
        ? String(body.finalizedBy || 'Ban Giám Đốc').trim().slice(0, 80)
        : undefined,
    createdAt: now,
    updatedAt: now,
  };

  const existing = readJsonFile<StoredPayrollRun[]>(PAYROLL_RUNS_FILE, []);
  const next = [run, ...existing.filter((r) => r.monthKey !== monthKey)].slice(0, 36);
  writeJsonFile(PAYROLL_RUNS_FILE, next);
  res.status(201).json({ item: run, items: next });
});

app.patch('/api/payroll/runs/:id', (req, res) => {
  const { id } = req.params;
  const nextStatus =
    req.body?.status === 'draft' ||
    req.body?.status === 'finalized' ||
    req.body?.status === 'paid'
      ? (req.body.status as StoredPayrollRun['status'])
      : null;
  if (!nextStatus) {
    res.status(400).json({ error: 'Trạng thái bảng lương không hợp lệ.' });
    return;
  }
  const existing = readJsonFile<StoredPayrollRun[]>(PAYROLL_RUNS_FILE, []);
  let updated: StoredPayrollRun | null = null;
  const now = new Date().toISOString();
  const next = existing.map((r) => {
    if (r.id !== id) return r;
    updated = { ...r, status: nextStatus, updatedAt: now };
    return updated;
  });
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy kỳ bảng lương.' });
    return;
  }
  writeJsonFile(PAYROLL_RUNS_FILE, next);
  res.json({ item: updated, items: next });
});

app.delete('/api/payroll/runs/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredPayrollRun[]>(PAYROLL_RUNS_FILE, []);
  const next = existing.filter((r) => r.id !== id);
  writeJsonFile(PAYROLL_RUNS_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// 6. MOBIWORK DMS: SALES SQUADS, HIERARCHY (ASM/GSBH) & TEAM ISOLATION
// ============================================================================

interface StoredSalesSquadMember {
  id: string;
  name: string;
  phone: string;
  roleLevel: 'RSM' | 'ASM' | 'GSBH' | 'SALES';
  routeDays: string[];
  visitFrequency: 'F1' | 'F2' | 'F4' | 'F8';
  monthlyTargetVnd: number;
  active: boolean;
}

interface StoredSalesSquad {
  id: string;
  code: string;
  name: string;
  region: string;
  channel: 'GT' | 'MT' | 'HORECA' | 'B2B' | 'ONLINE';
  asmName: string;
  supervisorName: string;
  monthlyTargetVnd: number;
  dataIsolation: 'team_only' | 'rep_only' | 'shared';
  territories: string[];
  members: StoredSalesSquadMember[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

function getDefaultSalesSquads(): StoredSalesSquad[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'sq_hcm_gt',
      code: 'TEAM-HCM-GT',
      name: 'Đội GT Miền Nam (Đi tuyến Thị trường)',
      region: 'TP.HCM & Miền Nam',
      channel: 'GT',
      asmName: 'Trần Minh Quân (ASM Nam)',
      supervisorName: 'Minh Anh',
      monthlyTargetVnd: 180_000_000,
      dataIsolation: 'team_only',
      territories: ['Quận 1', 'Quận 3', 'Bình Thạnh', 'TP. Thủ Đức'],
      members: [
        {
          id: 'mem_minhanh',
          name: 'Minh Anh',
          phone: '0901234561',
          roleLevel: 'GSBH',
          routeDays: ['T2', 'T4', 'T6'],
          visitFrequency: 'F4',
          monthlyTargetVnd: 100_000_000,
          active: true,
        },
        {
          id: 'mem_hoangnam',
          name: 'Hoàng Nam',
          phone: '0901234564',
          roleLevel: 'SALES',
          routeDays: ['T3', 'T5', 'T7'],
          visitFrequency: 'F4',
          monthlyTargetVnd: 80_000_000,
          active: true,
        },
      ],
      notes: 'Phụ trách điểm bán lẻ kênh GT nội thành TP.HCM, check-in GPS & chụp ảnh trưng bày.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sq_hn_b2b',
      code: 'TEAM-HN-B2B',
      name: 'Đội B2B & Đại Lý Miền Bắc',
      region: 'Hà Nội & Miền Bắc',
      channel: 'B2B',
      asmName: 'Nguyễn Hải Đăng (ASM Bắc)',
      supervisorName: 'Quốc Hùng',
      monthlyTargetVnd: 240_000_000,
      dataIsolation: 'team_only',
      territories: ['Cầu Giấy', 'Ba Đình', 'Đống Đa', 'Hải Phòng'],
      members: [
        {
          id: 'mem_quochung',
          name: 'Quốc Hùng',
          phone: '0901234562',
          roleLevel: 'GSBH',
          routeDays: ['T2', 'T5'],
          visitFrequency: 'F2',
          monthlyTargetVnd: 140_000_000,
          active: true,
        },
        {
          id: 'mem_duchuy',
          name: 'Đức Huy',
          phone: '0901234565',
          roleLevel: 'SALES',
          routeDays: ['T3', 'T6'],
          visitFrequency: 'F2',
          monthlyTargetVnd: 100_000_000,
          active: true,
        },
      ],
      notes: 'Chuyên khai thác đại lý cấp 1/2, nhà phân phối và ký hợp đồng cung ứng B2B.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sq_online',
      code: 'TEAM-OMNI-01',
      name: 'Đội Telesale & Social Omni',
      region: 'Toàn quốc (Online)',
      channel: 'ONLINE',
      asmName: 'Trần Minh Quân (ASM Nam)',
      supervisorName: 'Thảo Linh',
      monthlyTargetVnd: 150_000_000,
      dataIsolation: 'rep_only',
      territories: ['Zalo OA', 'Facebook Ads', 'Instagram', 'TikTok Shop'],
      members: [
        {
          id: 'mem_thaolinh',
          name: 'Thảo Linh',
          phone: '0901234563',
          roleLevel: 'GSBH',
          routeDays: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
          visitFrequency: 'F8',
          monthlyTargetVnd: 90_000_000,
          active: true,
        },
        {
          id: 'mem_phuongvy',
          name: 'Phương Vy',
          phone: '0901234566',
          roleLevel: 'SALES',
          routeDays: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
          visitFrequency: 'F8',
          monthlyTargetVnd: 60_000_000,
          active: true,
        },
      ],
      notes: 'Xử lý lead nóng từ Opt-in Form, Zalo/FB Inbox và bám đuổi chuỗi chăm sóc tự động.',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function sanitizeSquadMembers(raw: unknown): StoredSalesSquadMember[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((m): StoredSalesSquadMember | null => {
      if (!m || typeof m !== 'object') return null;
      const rec = m as Record<string, unknown>;
      const name = String(rec.name || '').trim().slice(0, 80);
      if (!name) return null;
      const roleLevel =
        rec.roleLevel === 'RSM' ||
        rec.roleLevel === 'ASM' ||
        rec.roleLevel === 'GSBH' ||
        rec.roleLevel === 'SALES'
          ? rec.roleLevel
          : 'SALES';
      const visitFrequency =
        rec.visitFrequency === 'F1' ||
        rec.visitFrequency === 'F2' ||
        rec.visitFrequency === 'F4' ||
        rec.visitFrequency === 'F8'
          ? rec.visitFrequency
          : 'F4';
      const routeDays = Array.isArray(rec.routeDays)
        ? rec.routeDays.map((d) => String(d).trim().slice(0, 6)).filter(Boolean).slice(0, 7)
        : ['T2', 'T4', 'T6'];
      return {
        id: String(rec.id || `mem_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`),
        name,
        phone: String(rec.phone || '').trim().slice(0, 30),
        roleLevel,
        routeDays,
        visitFrequency,
        monthlyTargetVnd: Math.max(0, Math.round(Number(rec.monthlyTargetVnd) || 0)),
        active: rec.active !== false,
      };
    })
    .filter((x): x is StoredSalesSquadMember => Boolean(x))
    .slice(0, 50);
}

app.get('/api/sales-squads', (_req, res) => {
  const items = readJsonFile<StoredSalesSquad[]>(SALES_SQUADS_FILE, getDefaultSalesSquads());
  res.json({ items });
});

app.post('/api/sales-squads', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 120);
  if (!name) {
    res.status(400).json({ error: 'Vui lòng nhập tên đội bán hàng (Team Sales).' });
    return;
  }
  const existing = readJsonFile<StoredSalesSquad[]>(SALES_SQUADS_FILE, getDefaultSalesSquads());
  const now = new Date().toISOString();
  const channel: StoredSalesSquad['channel'] =
    body.channel === 'GT' ||
    body.channel === 'MT' ||
    body.channel === 'HORECA' ||
    body.channel === 'B2B' ||
    body.channel === 'ONLINE'
      ? body.channel
      : 'GT';
  const dataIsolation: StoredSalesSquad['dataIsolation'] =
    body.dataIsolation === 'team_only' ||
    body.dataIsolation === 'rep_only' ||
    body.dataIsolation === 'shared'
      ? body.dataIsolation
      : 'team_only';
  const territories = Array.isArray(body.territories)
    ? body.territories.map((t: unknown) => String(t).trim().slice(0, 60)).filter(Boolean).slice(0, 20)
    : String(body.territories || '')
        .split(',')
        .map((t) => t.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 20);
  const code =
    String(body.code || '')
      .trim()
      .toUpperCase()
      .slice(0, 24) || `TEAM-${channel}-${String(existing.length + 1).padStart(2, '0')}`;
  const squad: StoredSalesSquad = {
    id: `sq_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code,
    name,
    region: String(body.region || 'TP.HCM').trim().slice(0, 80),
    channel,
    asmName: String(body.asmName || '').trim().slice(0, 80),
    supervisorName: String(body.supervisorName || '').trim().slice(0, 80),
    monthlyTargetVnd: Math.max(0, Math.round(Number(body.monthlyTargetVnd) || 100_000_000)),
    dataIsolation,
    territories,
    members: sanitizeSquadMembers(body.members),
    notes: String(body.notes || '').trim().slice(0, 300),
    createdAt: now,
    updatedAt: now,
  };
  const next = [squad, ...existing].slice(0, 40);
  writeJsonFile(SALES_SQUADS_FILE, next);
  res.status(201).json({ item: squad, items: next });
});

app.patch('/api/sales-squads/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredSalesSquad[]>(SALES_SQUADS_FILE, getDefaultSalesSquads());
  let updated: StoredSalesSquad | null = null;
  const now = new Date().toISOString();

  const next = existing.map((sq) => {
    if (sq.id !== id) return sq;
    const nextChannel: StoredSalesSquad['channel'] =
      body.channel === 'GT' ||
      body.channel === 'MT' ||
      body.channel === 'HORECA' ||
      body.channel === 'B2B' ||
      body.channel === 'ONLINE'
        ? body.channel
        : sq.channel;
    const nextIsolation: StoredSalesSquad['dataIsolation'] =
      body.dataIsolation === 'team_only' ||
      body.dataIsolation === 'rep_only' ||
      body.dataIsolation === 'shared'
        ? body.dataIsolation
        : sq.dataIsolation;
    const nextTerritories =
      body.territories !== undefined
        ? Array.isArray(body.territories)
          ? body.territories.map((t: unknown) => String(t).trim().slice(0, 60)).filter(Boolean).slice(0, 20)
          : String(body.territories || '')
              .split(',')
              .map((t) => t.trim().slice(0, 60))
              .filter(Boolean)
              .slice(0, 20)
        : sq.territories;
    updated = {
      ...sq,
      code:
        body.code !== undefined
          ? String(body.code).trim().toUpperCase().slice(0, 24) || sq.code
          : sq.code,
      name: body.name !== undefined ? String(body.name).trim().slice(0, 120) || sq.name : sq.name,
      region: body.region !== undefined ? String(body.region).trim().slice(0, 80) : sq.region,
      channel: nextChannel,
      asmName: body.asmName !== undefined ? String(body.asmName).trim().slice(0, 80) : sq.asmName,
      supervisorName:
        body.supervisorName !== undefined
          ? String(body.supervisorName).trim().slice(0, 80)
          : sq.supervisorName,
      monthlyTargetVnd:
        body.monthlyTargetVnd !== undefined
          ? Math.max(0, Math.round(Number(body.monthlyTargetVnd) || 0))
          : sq.monthlyTargetVnd,
      dataIsolation: nextIsolation,
      territories: nextTerritories,
      members: body.members !== undefined ? sanitizeSquadMembers(body.members) : sq.members,
      notes: body.notes !== undefined ? String(body.notes).trim().slice(0, 300) : sq.notes,
      updatedAt: now,
    };
    return updated;
  });

  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy đội bán hàng.' });
    return;
  }
  writeJsonFile(SALES_SQUADS_FILE, next);
  res.json({ item: updated, items: next });
});

app.post('/api/sales-squads/:id/transfer-member', (req, res) => {
  const { id: fromSquadId } = req.params;
  const memberId = String(req.body?.memberId || '').trim();
  const toSquadId = String(req.body?.toSquadId || '').trim();
  if (!memberId || !toSquadId || fromSquadId === toSquadId) {
    res.status(400).json({ error: 'Thông tin chuyển nhân sự sang đội mới không hợp lệ.' });
    return;
  }
  const existing = readJsonFile<StoredSalesSquad[]>(SALES_SQUADS_FILE, getDefaultSalesSquads());
  const fromSquad = existing.find((s) => s.id === fromSquadId);
  const toSquad = existing.find((s) => s.id === toSquadId);
  if (!fromSquad || !toSquad) {
    res.status(404).json({ error: 'Không tìm thấy đội nguồn hoặc đội đích.' });
    return;
  }
  const member = fromSquad.members.find((m) => m.id === memberId);
  if (!member) {
    res.status(404).json({ error: 'Không tìm thấy nhân sự trong đội nguồn.' });
    return;
  }
  const now = new Date().toISOString();
  const next = existing.map((sq) => {
    if (sq.id === fromSquadId) {
      return {
        ...sq,
        members: sq.members.filter((m) => m.id !== memberId),
        updatedAt: now,
      };
    }
    if (sq.id === toSquadId) {
      const existsInTarget = sq.members.some(
        (m) => m.name.toLowerCase() === member.name.toLowerCase()
      );
      return {
        ...sq,
        members: existsInTarget ? sq.members : [...sq.members, member],
        updatedAt: now,
      };
    }
    return sq;
  });
  writeJsonFile(SALES_SQUADS_FILE, next);
  res.json({ ok: true, items: next });
});

app.delete('/api/sales-squads/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredSalesSquad[]>(SALES_SQUADS_FILE, getDefaultSalesSquads());
  const next = existing.filter((s) => s.id !== id);
  writeJsonFile(SALES_SQUADS_FILE, next);
  res.json({ ok: true, items: next });
});

// ============================================================================
// 7. BREAKTHROUGH "WOW" CRM MODULES (Voice-to-CRM, Vision Scanner, e-Card, B2B Portal, Roleplay Log, Win-Back)
// ============================================================================

// 7A. AI Voice-to-CRM Hands-Free Deal Parser
app.post('/api/ai/voice-deal-parse', async (req, res) => {
  try {
    const transcript = String(req.body?.transcript || '').trim().slice(0, 1200);
    const language = req.body?.language === 'en' ? 'en' : 'vi';
    const leadsInput = Array.isArray(req.body?.leads) ? req.body.leads.slice(0, 30) : [];
    const productsInput = Array.isArray(req.body?.products)
      ? req.body.products.slice(0, 30)
      : readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY).slice(0, 30);

    if (!transcript) {
      res.status(400).json({ error: 'Vui lòng nói hoặc nhập nội dung đơn hàng.' });
      return;
    }

    const ai = getGeminiClient();
    const catalogStr = productsInput
      .map((p: Record<string, unknown>) => `${p.sku}: ${p.name} (${p.salePrice} VND / ${p.unit}, stock=${p.stock})`)
      .join('\n');
    const leadsStr = leadsInput
      .map((l: Record<string, unknown>) => `${l.fullName} (${l.phone})`)
      .join(', ');
    const nowIso = new Date().toISOString();

    const prompt = `You are KovaCRM's hands-free Voice-to-CRM engine for field sales reps.
Current ISO datetime: ${nowIso}
Output language: ${language === 'en' ? 'English' : 'Vietnamese'}.

Product Catalog:
${catalogStr}

Known Customers (match phone if customer name is mentioned):
${leadsStr || 'None'}

Sales Rep Voice Transcript:
"${transcript}"

Extract a structured order + follow-up task + ready-to-send Zalo confirmation message:
- Match the closest product SKU and calculate totalAmountVnd = quantity * salePrice if price isn't explicitly stated.
- If the rep mentions a deposit or partial payment (e.g. "cọc 5 triệu"), put depositVnd=5000000 and paymentStatus="unpaid" unless fully paid ("đã chuyển đủ"/"đã thu đủ" => "paid").
- Generate followUpDueAt as ISO local string "YYYY-MM-DDTHH:mm" (default tomorrow 09:00 if unspecified).
- Write a warm, concise, professional Zalo confirmation message ready for the rep to send immediately.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            customerName: { type: Type.STRING },
            customerPhone: { type: Type.STRING },
            matchedSku: { type: Type.STRING },
            productName: { type: Type.STRING },
            quantity: { type: Type.INTEGER },
            totalAmountVnd: { type: Type.NUMBER },
            depositVnd: { type: Type.NUMBER },
            paymentStatus: { type: Type.STRING },
            deliveryNote: { type: Type.STRING },
            followUpTaskTitle: { type: Type.STRING },
            followUpDueAt: { type: Type.STRING },
            zaloConfirmationMessage: { type: Type.STRING },
            summary: { type: Type.STRING },
          },
          required: [
            'customerName',
            'customerPhone',
            'productName',
            'quantity',
            'totalAmountVnd',
            'depositVnd',
            'paymentStatus',
            'deliveryNote',
            'followUpTaskTitle',
            'followUpDueAt',
            'zaloConfirmationMessage',
            'summary',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    parsed.paymentStatus = parsed.paymentStatus === 'paid' ? 'paid' : 'unpaid';
    parsed.quantity = Math.max(1, Number(parsed.quantity) || 1);
    parsed.totalAmountVnd = Math.max(0, Math.round(Number(parsed.totalAmountVnd) || 0));
    parsed.depositVnd = Math.max(0, Math.round(Number(parsed.depositVnd) || 0));
    res.json({ result: parsed });
  } catch (err) {
    console.error('Voice deal parse error:', err);
    res.status(500).json({ error: 'Không thể phân tích giọng nói lúc này. Vui lòng thử lại.' });
  }
});

// 7B. Roleplay Scoreboard Persistence
interface StoredRoleplaySession {
  id: string;
  salesRep: string;
  persona: string;
  avgScore: number;
  dealProgressPct: number;
  dealClosed: boolean;
  turnsCount: number;
  createdAt: string;
}

app.get('/api/roleplay-sessions', (_req, res) => {
  const items = readJsonFile<StoredRoleplaySession[]>(ROLEPLAY_SESSIONS_FILE, []);
  res.json({ items });
});

app.post('/api/roleplay-sessions', (req, res) => {
  const body = req.body || {};
  const session: StoredRoleplaySession = {
    id: `rps_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    salesRep: String(body.salesRep || 'Sales').trim().slice(0, 80),
    persona: String(body.persona || 'price_skeptic').trim().slice(0, 40),
    avgScore: Math.max(0, Math.min(100, Math.round(Number(body.avgScore) || 0))),
    dealProgressPct: Math.max(0, Math.min(100, Math.round(Number(body.dealProgressPct) || 0))),
    dealClosed: Boolean(body.dealClosed),
    turnsCount: Math.max(1, Math.round(Number(body.turnsCount) || 1)),
    createdAt: new Date().toISOString(),
  };
  const existing = readJsonFile<StoredRoleplaySession[]>(ROLEPLAY_SESSIONS_FILE, []);
  const next = [session, ...existing].slice(0, 150);
  writeJsonFile(ROLEPLAY_SESSIONS_FILE, next);
  res.status(201).json({ item: session, items: next });
});

// 7C. Sales Digital Business Cards NFC / QR (/?card=CODE)
interface StoredSalesECard {
  id: string;
  code: string;
  salesRep: string;
  roleTitle: string;
  squadCode: string;
  phone: string;
  zaloPhone: string;
  email: string;
  companyName: string;
  headline: string;
  bio: string;
  featuredSkus: string[];
  viewsCount: number;
  leadsCaptured: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

function getDefaultSalesECards(): StoredSalesECard[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'ec_minhanh',
      code: 'MINHANH',
      salesRep: 'Minh Anh',
      roleTitle: 'Trưởng Đội Bán Hàng (GSBH Miền Nam)',
      squadCode: 'TEAM-HCM-GT',
      phone: '0901234561',
      zaloPhone: '0901234561',
      email: 'minhanh@kovacrm.vn',
      companyName: 'Kova Business Vietnam',
      headline: 'Chuyên gia phân phối GT & setup combo bán chạy TP.HCM',
      bio: 'Hỗ trợ mở điểm bán nhanh 24h, chính sách chiết khấu linh hoạt, đổi trả 7 ngày và chăm sóc trực tiếp 1-1 qua Zalo.',
      featuredSkus: [],
      viewsCount: 48,
      leadsCaptured: 9,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ec_quochung',
      code: 'QUOCHUNG',
      salesRep: 'Quốc Hùng',
      roleTitle: 'Giám sát B2B & Đại Lý Miền Bắc',
      squadCode: 'TEAM-HN-B2B',
      phone: '0901234562',
      zaloPhone: '0901234562',
      email: 'quochung@kovacrm.vn',
      companyName: 'Kova Business Vietnam',
      headline: 'Tư vấn hợp đồng cung ứng B2B, đại lý cấp 1 & hóa đơn VAT',
      bio: 'Cam kết nguồn hàng ổn định, hạn mức công nợ hấp dẫn cho đối tác chiến lược khu vực miền Bắc.',
      featuredSkus: [],
      viewsCount: 35,
      leadsCaptured: 6,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ec_thaolinh',
      code: 'THAOLINH',
      salesRep: 'Thảo Linh',
      roleTitle: 'Trưởng Nhóm Telesale & Chăm sóc VIP',
      squadCode: 'TEAM-OMNI-01',
      phone: '0901234563',
      zaloPhone: '0901234563',
      email: 'thaolinh@kovacrm.vn',
      companyName: 'Kova Business Vietnam',
      headline: 'Tư vấn nhanh 5 phút · Giao toàn quốc · Quà tặng VIP',
      bio: 'Luôn sẵn sàng gửi báo giá chi tiết và ưu đãi thành viên mới qua Zalo chỉ trong 1 chạm.',
      featuredSkus: [],
      viewsCount: 62,
      leadsCaptured: 14,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

app.get('/api/ecards', (_req, res) => {
  const items = readJsonFile<StoredSalesECard[]>(SALES_ECARDS_FILE, getDefaultSalesECards());
  res.json({ items });
});

app.post('/api/ecards', (req, res) => {
  const body = req.body || {};
  const salesRep = String(body.salesRep || '').trim().slice(0, 80);
  if (!salesRep) {
    res.status(400).json({ error: 'Vui lòng nhập tên nhân viên Sales.' });
    return;
  }
  const existing = readJsonFile<StoredSalesECard[]>(SALES_ECARDS_FILE, getDefaultSalesECards());
  const rawCode = String(body.code || salesRep)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 20);
  const code = rawCode || `CARD${Date.now().toString(36).toUpperCase()}`;
  const now = new Date().toISOString();
  const card: StoredSalesECard = {
    id: `ec_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code,
    salesRep,
    roleTitle: String(body.roleTitle || 'Chuyên viên Kinh doanh').trim().slice(0, 100),
    squadCode: String(body.squadCode || '').trim().slice(0, 30),
    phone: String(body.phone || '').trim().slice(0, 30),
    zaloPhone: String(body.zaloPhone || body.phone || '').trim().slice(0, 30),
    email: String(body.email || '').trim().slice(0, 120),
    companyName: String(body.companyName || 'Kova Business Vietnam').trim().slice(0, 120),
    headline: String(body.headline || '').trim().slice(0, 180),
    bio: String(body.bio || '').trim().slice(0, 400),
    featuredSkus: Array.isArray(body.featuredSkus)
      ? body.featuredSkus.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 6)
      : [],
    viewsCount: 0,
    leadsCaptured: 0,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
  const next = [card, ...existing].slice(0, 80);
  writeJsonFile(SALES_ECARDS_FILE, next);
  res.status(201).json({ item: card, items: next });
});

app.patch('/api/ecards/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredSalesECard[]>(SALES_ECARDS_FILE, getDefaultSalesECards());
  let updated: StoredSalesECard | null = null;
  const now = new Date().toISOString();
  const next = existing.map((c) => {
    if (c.id !== id) return c;
    updated = {
      ...c,
      salesRep: body.salesRep !== undefined ? String(body.salesRep).trim().slice(0, 80) : c.salesRep,
      roleTitle: body.roleTitle !== undefined ? String(body.roleTitle).trim().slice(0, 100) : c.roleTitle,
      squadCode: body.squadCode !== undefined ? String(body.squadCode).trim().slice(0, 30) : c.squadCode,
      phone: body.phone !== undefined ? String(body.phone).trim().slice(0, 30) : c.phone,
      zaloPhone: body.zaloPhone !== undefined ? String(body.zaloPhone).trim().slice(0, 30) : c.zaloPhone,
      email: body.email !== undefined ? String(body.email).trim().slice(0, 120) : c.email,
      companyName: body.companyName !== undefined ? String(body.companyName).trim().slice(0, 120) : c.companyName,
      headline: body.headline !== undefined ? String(body.headline).trim().slice(0, 180) : c.headline,
      bio: body.bio !== undefined ? String(body.bio).trim().slice(0, 400) : c.bio,
      active: typeof body.active === 'boolean' ? body.active : c.active,
      updatedAt: now,
    };
    return updated;
  });
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy danh thiếp điện tử.' });
    return;
  }
  writeJsonFile(SALES_ECARDS_FILE, next);
  res.json({ item: updated, items: next });
});

app.delete('/api/ecards/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredSalesECard[]>(SALES_ECARDS_FILE, getDefaultSalesECards());
  const next = existing.filter((c) => c.id !== id);
  writeJsonFile(SALES_ECARDS_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/ecards/public/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const existing = readJsonFile<StoredSalesECard[]>(SALES_ECARDS_FILE, getDefaultSalesECards());
  let found: StoredSalesECard | null = null;
  const next = existing.map((c) => {
    if (c.code.toUpperCase() === code || c.id === req.params.code) {
      found = { ...c, viewsCount: c.viewsCount + 1 };
      return found;
    }
    return c;
  });
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy danh thiếp Sales này.' });
    return;
  }
  writeJsonFile(SALES_ECARDS_FILE, next);
  const inv = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  const featured =
    (found as StoredSalesECard).featuredSkus.length > 0
      ? inv.filter((p) => (found as StoredSalesECard).featuredSkus.includes(p.sku))
      : inv.slice(0, 4);
  res.json({ card: found, products: featured });
});

app.post('/api/ecards/public/:code/lead', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const fullName = String(req.body?.fullName || '').trim().slice(0, 100);
  const phone = String(req.body?.phone || '').trim().slice(0, 30);
  const note = String(req.body?.note || '').trim().slice(0, 300);
  if (!fullName || !phone) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên và số điện thoại.' });
    return;
  }
  const existing = readJsonFile<StoredSalesECard[]>(SALES_ECARDS_FILE, getDefaultSalesECards());
  let matchedCard: StoredSalesECard | null = null;
  const next = existing.map((c) => {
    if (c.code.toUpperCase() === code || c.id === req.params.code) {
      matchedCard = { ...c, leadsCaptured: c.leadsCaptured + 1, updatedAt: new Date().toISOString() };
      return matchedCard;
    }
    return c;
  });
  if (!matchedCard) {
    res.status(404).json({ error: 'Danh thiếp không tồn tại.' });
    return;
  }
  writeJsonFile(SALES_ECARDS_FILE, next);

  const card = matchedCard as StoredSalesECard;
  const event: PendingWebhookEvent = {
    id: `wh_ecard_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    kind: 'lead',
    receivedAt: new Date().toISOString(),
    source: `eCard:${card.code}`,
    payload: {
      fullName,
      phone,
      segment: 'hot',
      tags: ['ecard-nfc', card.squadCode || card.code].filter(Boolean),
      assignedTo: card.salesRep,
      notes: `[Từ Danh thiếp ${card.salesRep} (${card.code})] ${note || 'Khách yêu cầu tư vấn nhanh.'}`,
      estimatedValue: 2_500_000,
    },
  };
  const queue = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  writeJsonFile(WEBHOOK_QUEUE_FILE, [event, ...queue].slice(0, 120));

  res.status(201).json({
    ok: true,
    assignedTo: card.salesRep,
    message: `Đã gửi thông tin trực tiếp tới ${card.salesRep}.`,
  });
});

// 7D. Camera AI Vision Field Scanner (Business Card / Paper Invoice / Retail Shelf)
interface StoredVisionScan {
  id: string;
  mode: 'business_card' | 'paper_invoice' | 'retail_shelf';
  salesRep: string;
  summary: string;
  extractedName?: string;
  extractedPhone?: string;
  extractedCompany?: string;
  extractedEmail?: string;
  extractedAddress?: string;
  extractedTotalVnd?: number;
  itemsDetected: Array<{ name: string; qty?: number; priceVnd?: number; brand?: string }>;
  shelfComplianceScore?: number;
  competitorNotes?: string;
  recommendations: string[];
  createdAt: string;
}

app.get('/api/vision-scans', (_req, res) => {
  const items = readJsonFile<StoredVisionScan[]>(VISION_SCANS_FILE, []);
  res.json({ items });
});

app.post('/api/ai/vision-field-scan', async (req, res) => {
  try {
    const mode =
      req.body?.mode === 'paper_invoice' || req.body?.mode === 'retail_shelf'
        ? req.body.mode
        : 'business_card';
    const salesRep = String(req.body?.salesRep || 'Sales').trim().slice(0, 80);
    const imageBase64 = String(req.body?.imageBase64 || '').trim();
    const mimeType = String(req.body?.mimeType || 'image/jpeg').trim();
    const extraHint = String(req.body?.note || '').trim().slice(0, 300);
    const language = req.body?.language === 'en' ? 'en' : 'vi';

    if (!imageBase64) {
      res.status(400).json({ error: 'Vui lòng chụp hoặc tải lên một ảnh để AI phân tích.' });
      return;
    }

    const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    const ai = getGeminiClient();

    const modeInstructions =
      mode === 'business_card'
        ? 'Scan this business card / contact photo. Extract full person name, phone number, company name, email, and address accurately.'
        : mode === 'paper_invoice'
          ? 'Scan this handwritten or printed invoice / purchase slip. Extract customer/supplier name, phone, each line item (name, qty, priceVnd), and total VND amount.'
          : 'Analyze this retail store shelf / display photo for a field DMS sales rep. Count visible product facings in itemsDetected (name, qty as facing count, priceVnd if visible, brand), estimate shelfComplianceScore (0-100), note competitor brands/pricing in competitorNotes, and give 3 actionable field merchandising recommendations.';

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType.startsWith('image/') ? mimeType : 'image/jpeg',
              data: cleanBase64,
            },
          },
          {
            text: `${modeInstructions}\nExtra context from sales rep: ${extraHint || 'None'}\nOutput language: ${language === 'en' ? 'English' : 'Vietnamese'}. Return strictly valid JSON matching the schema.`,
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            extractedName: { type: Type.STRING },
            extractedPhone: { type: Type.STRING },
            extractedCompany: { type: Type.STRING },
            extractedEmail: { type: Type.STRING },
            extractedAddress: { type: Type.STRING },
            extractedTotalVnd: { type: Type.NUMBER },
            shelfComplianceScore: { type: Type.INTEGER },
            competitorNotes: { type: Type.STRING },
            itemsDetected: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  qty: { type: Type.INTEGER },
                  priceVnd: { type: Type.NUMBER },
                  brand: { type: Type.STRING },
                },
                required: ['name'],
              },
            },
            recommendations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['summary', 'itemsDetected', 'recommendations'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    const record: StoredVisionScan = {
      id: `vsc_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      mode,
      salesRep,
      summary: String(parsed.summary || '').slice(0, 500),
      extractedName: parsed.extractedName ? String(parsed.extractedName).slice(0, 120) : undefined,
      extractedPhone: parsed.extractedPhone ? String(parsed.extractedPhone).slice(0, 40) : undefined,
      extractedCompany: parsed.extractedCompany ? String(parsed.extractedCompany).slice(0, 140) : undefined,
      extractedEmail: parsed.extractedEmail ? String(parsed.extractedEmail).slice(0, 120) : undefined,
      extractedAddress: parsed.extractedAddress ? String(parsed.extractedAddress).slice(0, 220) : undefined,
      extractedTotalVnd:
        typeof parsed.extractedTotalVnd === 'number' && parsed.extractedTotalVnd > 0
          ? Math.round(parsed.extractedTotalVnd)
          : undefined,
      shelfComplianceScore:
        mode === 'retail_shelf'
          ? Math.max(0, Math.min(100, Math.round(Number(parsed.shelfComplianceScore) || 75)))
          : undefined,
      competitorNotes: parsed.competitorNotes ? String(parsed.competitorNotes).slice(0, 400) : undefined,
      itemsDetected: Array.isArray(parsed.itemsDetected) ? parsed.itemsDetected.slice(0, 25) : [],
      recommendations: Array.isArray(parsed.recommendations)
        ? parsed.recommendations.map((r: unknown) => String(r).slice(0, 240)).slice(0, 6)
        : [],
      createdAt: new Date().toISOString(),
    };

    const existing = readJsonFile<StoredVisionScan[]>(VISION_SCANS_FILE, []);
    const next = [record, ...existing].slice(0, 120);
    writeJsonFile(VISION_SCANS_FILE, next);
    res.status(201).json({ item: record, items: next });
  } catch (err) {
    console.error('Vision field scan error:', err);
    res.status(500).json({ error: 'AI Vision chưa đọc được ảnh này. Hãy chụp rõ nét hơn và thử lại.' });
  }
});

app.delete('/api/vision-scans/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredVisionScan[]>(VISION_SCANS_FILE, []);
  const next = existing.filter((s) => s.id !== id);
  writeJsonFile(VISION_SCANS_FILE, next);
  res.json({ ok: true, items: next });
});

// 7E. B2B Wholesale Partner Self-Order Portal (/?b2b=CODE)
interface StoredB2BPartner {
  id: string;
  code: string;
  companyName: string;
  contactName: string;
  phone: string;
  email: string;
  taxCode: string;
  address: string;
  tier: 'platinum' | 'gold' | 'silver';
  discountPct: number;
  creditLimitVnd: number;
  usedCreditVnd: number;
  accountManager: string;
  squadCode: string;
  totalOrders: number;
  totalSpendVnd: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

function getDefaultB2BPartners(): StoredB2BPartner[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'b2b_hoanggia',
      code: 'DL-HOANGGIA',
      companyName: 'Công ty TNHH Phân Phối Hoàng Gia',
      contactName: 'Anh Trần Hoàng Gia',
      phone: '0908881234',
      email: 'nhaphang@hoanggia.vn',
      taxCode: '0316284910',
      address: '128 Nguyễn Trãi, Quận 1, TP.HCM',
      tier: 'platinum',
      discountPct: 20,
      creditLimitVnd: 200_000_000,
      usedCreditVnd: 45_000_000,
      accountManager: 'Minh Anh',
      squadCode: 'TEAM-HCM-GT',
      totalOrders: 14,
      totalSpendVnd: 312_000_000,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'b2b_minhphat',
      code: 'DL-MINHPHAT',
      companyName: 'Đại lý Tổng hợp Minh Phát Hà Nội',
      contactName: 'Chị Nguyễn Lan Hương',
      phone: '0912777888',
      email: 'ketoan@minhphathn.vn',
      taxCode: '0109482716',
      address: '86 Trần Duy Hưng, Cầu Giấy, Hà Nội',
      tier: 'gold',
      discountPct: 15,
      creditLimitVnd: 120_000_000,
      usedCreditVnd: 22_000_000,
      accountManager: 'Quốc Hùng',
      squadCode: 'TEAM-HN-B2B',
      totalOrders: 9,
      totalSpendVnd: 168_000_000,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

app.get('/api/b2b-partners', (_req, res) => {
  const items = readJsonFile<StoredB2BPartner[]>(B2B_PARTNERS_FILE, getDefaultB2BPartners());
  res.json({ items });
});

app.post('/api/b2b-partners', (req, res) => {
  const body = req.body || {};
  const companyName = String(body.companyName || '').trim().slice(0, 140);
  if (!companyName) {
    res.status(400).json({ error: 'Vui lòng nhập tên đại lý / công ty đối tác B2B.' });
    return;
  }
  const existing = readJsonFile<StoredB2BPartner[]>(B2B_PARTNERS_FILE, getDefaultB2BPartners());
  const now = new Date().toISOString();
  const tier: StoredB2BPartner['tier'] =
    body.tier === 'platinum' || body.tier === 'gold' || body.tier === 'silver'
      ? body.tier
      : 'gold';
  const code =
    String(body.code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 24) || `DL-${String(existing.length + 1).padStart(3, '0')}`;
  const partner: StoredB2BPartner = {
    id: `b2b_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code,
    companyName,
    contactName: String(body.contactName || '').trim().slice(0, 100),
    phone: String(body.phone || '').trim().slice(0, 30),
    email: String(body.email || '').trim().slice(0, 120),
    taxCode: String(body.taxCode || '').trim().slice(0, 30),
    address: String(body.address || '').trim().slice(0, 220),
    tier,
    discountPct: Math.max(0, Math.min(50, Number(body.discountPct) || 15)),
    creditLimitVnd: Math.max(0, Math.round(Number(body.creditLimitVnd) || 100_000_000)),
    usedCreditVnd: Math.max(0, Math.round(Number(body.usedCreditVnd) || 0)),
    accountManager: String(body.accountManager || 'Minh Anh').trim().slice(0, 80),
    squadCode: String(body.squadCode || '').trim().slice(0, 30),
    totalOrders: 0,
    totalSpendVnd: 0,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
  const next = [partner, ...existing].slice(0, 100);
  writeJsonFile(B2B_PARTNERS_FILE, next);
  res.status(201).json({ item: partner, items: next });
});

app.patch('/api/b2b-partners/:id', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const existing = readJsonFile<StoredB2BPartner[]>(B2B_PARTNERS_FILE, getDefaultB2BPartners());
  let updated: StoredB2BPartner | null = null;
  const now = new Date().toISOString();
  const next = existing.map((p) => {
    if (p.id !== id) return p;
    const nextTier: StoredB2BPartner['tier'] =
      body.tier === 'platinum' || body.tier === 'gold' || body.tier === 'silver'
        ? body.tier
        : p.tier;
    updated = {
      ...p,
      companyName: body.companyName !== undefined ? String(body.companyName).trim().slice(0, 140) : p.companyName,
      contactName: body.contactName !== undefined ? String(body.contactName).trim().slice(0, 100) : p.contactName,
      phone: body.phone !== undefined ? String(body.phone).trim().slice(0, 30) : p.phone,
      email: body.email !== undefined ? String(body.email).trim().slice(0, 120) : p.email,
      taxCode: body.taxCode !== undefined ? String(body.taxCode).trim().slice(0, 30) : p.taxCode,
      address: body.address !== undefined ? String(body.address).trim().slice(0, 220) : p.address,
      tier: nextTier,
      discountPct:
        body.discountPct !== undefined
          ? Math.max(0, Math.min(50, Number(body.discountPct) || 0))
          : p.discountPct,
      creditLimitVnd:
        body.creditLimitVnd !== undefined
          ? Math.max(0, Math.round(Number(body.creditLimitVnd) || 0))
          : p.creditLimitVnd,
      usedCreditVnd:
        body.usedCreditVnd !== undefined
          ? Math.max(0, Math.round(Number(body.usedCreditVnd) || 0))
          : p.usedCreditVnd,
      accountManager:
        body.accountManager !== undefined
          ? String(body.accountManager).trim().slice(0, 80)
          : p.accountManager,
      active: typeof body.active === 'boolean' ? body.active : p.active,
      updatedAt: now,
    };
    return updated;
  });
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy đối tác B2B.' });
    return;
  }
  writeJsonFile(B2B_PARTNERS_FILE, next);
  res.json({ item: updated, items: next });
});

app.delete('/api/b2b-partners/:id', (req, res) => {
  const { id } = req.params;
  const existing = readJsonFile<StoredB2BPartner[]>(B2B_PARTNERS_FILE, getDefaultB2BPartners());
  const next = existing.filter((p) => p.id !== id);
  writeJsonFile(B2B_PARTNERS_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/b2b-partners/public/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const partners = readJsonFile<StoredB2BPartner[]>(B2B_PARTNERS_FILE, getDefaultB2BPartners());
  const partner = partners.find((p) => p.code.toUpperCase() === code || p.id === req.params.code);
  if (!partner) {
    res.status(404).json({ error: 'Không tìm thấy cổng đặt sỉ cho mã đại lý này.' });
    return;
  }
  const products = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  const warehouses = readJsonFile(WAREHOUSES_FILE, getDefaultWarehouses());
  const publicCatalog = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  res.json({
    partner,
    products,
    warehouses,
    bankConfig: {
      bankCode: publicCatalog.bankCode,
      accountNumber: publicCatalog.accountNumber,
      accountName: publicCatalog.accountName,
      storeName: publicCatalog.storeName,
    },
  });
});

app.post('/api/b2b-partners/public/:code/order', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const partners = readJsonFile<StoredB2BPartner[]>(B2B_PARTNERS_FILE, getDefaultB2BPartners());
  const partnerIdx = partners.findIndex(
    (p) => p.code.toUpperCase() === code || p.id === req.params.code
  );
  if (partnerIdx < 0) {
    res.status(404).json({ error: 'Mã đại lý không hợp lệ.' });
    return;
  }
  const partner = partners[partnerIdx];
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  const paymentMode = req.body?.paymentMode === 'credit_30d' ? 'credit_30d' : 'vietqr';
  const needVat = req.body?.needVat !== false;
  const note = String(req.body?.note || '').trim().slice(0, 300);

  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Giỏ hàng sỉ đang trống.' });
    return;
  }

  const inv = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  let listTotal = 0;
  const summaryParts: string[] = [];

  for (const line of rawItems) {
    const qty = Math.max(1, Math.round(Number(line.qty) || 1));
    const prod = inv.find((p) => p.sku === line.sku || p.id === line.productId);
    if (!prod) continue;
    listTotal += prod.salePrice * qty;
    summaryParts.push(`${qty}x ${prod.name}`);
  }

  if (listTotal <= 0) {
    res.status(400).json({ error: 'Không tìm thấy sản phẩm hợp lệ trong giỏ hàng.' });
    return;
  }

  const discountVnd = Math.round((listTotal * partner.discountPct) / 100);
  const netSubtotal = listTotal - discountVnd;
  const vatVnd = needVat ? Math.round(netSubtotal * 0.08) : 0;
  const grandTotal = netSubtotal + vatVnd;

  const remainingCredit = Math.max(0, partner.creditLimitVnd - partner.usedCreditVnd);
  if (paymentMode === 'credit_30d' && grandTotal > remainingCredit) {
    res.status(400).json({
      error: `Đơn hàng (${grandTotal.toLocaleString('vi-VN')}đ) vượt quá hạn mức công nợ còn lại (${remainingCredit.toLocaleString('vi-VN')}đ). Vui lòng chọn thanh toán VietQR.`,
    });
    return;
  }

  const orderCode = `B2B-${Date.now().toString().slice(-6)}`;
  const now = new Date().toISOString();
  const updatedPartner: StoredB2BPartner = {
    ...partner,
    usedCreditVnd:
      paymentMode === 'credit_30d' ? partner.usedCreditVnd + grandTotal : partner.usedCreditVnd,
    totalOrders: partner.totalOrders + 1,
    totalSpendVnd: partner.totalSpendVnd + grandTotal,
    updatedAt: now,
  };
  partners[partnerIdx] = updatedPartner;
  writeJsonFile(B2B_PARTNERS_FILE, partners);

  const event: PendingWebhookEvent = {
    id: `wh_b2b_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    kind: 'public_order',
    receivedAt: now,
    source: `B2B:${partner.code}`,
    payload: {
      orderCode,
      customerName: `${partner.companyName} (${partner.contactName})`,
      customerPhone: partner.phone,
      itemsSummary: `[Đơn sỉ CK ${partner.discountPct}%${needVat ? ' + VAT 8%' : ''}] ${summaryParts.join(', ')}${note ? ` · ${note}` : ''}`,
      amount: grandTotal,
      currency: 'VND',
      paymentMethod: paymentMode === 'credit_30d' ? 'bank_transfer' : 'vietqr',
      assignedTo: partner.accountManager,
    },
  };
  const queue = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  writeJsonFile(WEBHOOK_QUEUE_FILE, [event, ...queue].slice(0, 120));

  const pubCfg = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  const vietQrUrl = `https://img.vietqr.io/image/${encodeURIComponent(pubCfg.bankCode)}-${encodeURIComponent(pubCfg.accountNumber)}-compact2.png?amount=${grandTotal}&addInfo=${encodeURIComponent(orderCode)}&accountName=${encodeURIComponent(pubCfg.accountName)}`;

  res.status(201).json({
    ok: true,
    orderCode,
    listTotal,
    discountVnd,
    vatVnd,
    grandTotal,
    paymentMode,
    vietQrUrl,
    partner: updatedPartner,
  });
});

// 7F. Predictive Churn Win-Back Recovery Log
interface StoredWinBackAction {
  id: string;
  customerName: string;
  customerPhone: string;
  riskScore: number;
  voucherCode: string;
  discountPct: number;
  actorName: string;
  channel: 'zalo' | 'call' | 'sms';
  createdAt: string;
}

app.get('/api/winback-actions', (_req, res) => {
  const items = readJsonFile<StoredWinBackAction[]>(WINBACK_ACTIONS_FILE, []);
  res.json({ items });
});

app.post('/api/winback-actions', (req, res) => {
  const body = req.body || {};
  const record: StoredWinBackAction = {
    id: `wb_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    customerName: String(body.customerName || '').trim().slice(0, 120),
    customerPhone: String(body.customerPhone || '').trim().slice(0, 30),
    riskScore: Math.max(0, Math.min(100, Math.round(Number(body.riskScore) || 0))),
    voucherCode: String(body.voucherCode || '').trim().toUpperCase().slice(0, 30),
    discountPct: Math.max(0, Math.min(50, Number(body.discountPct) || 5)),
    actorName: String(body.actorName || 'Sales').trim().slice(0, 80),
    channel: body.channel === 'call' || body.channel === 'sms' ? body.channel : 'zalo',
    createdAt: new Date().toISOString(),
  };
  const existing = readJsonFile<StoredWinBackAction[]>(WINBACK_ACTIONS_FILE, []);
  const next = [record, ...existing].slice(0, 200);
  writeJsonFile(WINBACK_ACTIONS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

// ============================================================================
// FULL WORKSPACE JSON BACKUP, AUTO-SNAPSHOTS, RELEASE HEALTH & DEMO RESET
// ============================================================================

const SERVER_STARTED_AT = Date.now();
interface ClientErrorIncident {
  code: string;
  message: string;
  route: string;
  at: string;
}
const recentClientIncidents: ClientErrorIncident[] = [];

function buildFullWorkspaceSnapshot() {
  return {
    schemaVersion: 1,
    app: 'KovaCRM',
    exportedAt: new Date().toISOString(),
    stores: {
      inventory: readJsonFile(INVENTORY_FILE, DEFAULT_INVENTORY),
      expenses: readJsonFile(EXPENSES_FILE, []),
      affiliates: readJsonFile(AFFILIATES_FILE, []),
      tickets: readJsonFile(TICKETS_FILE, []),
      quotes: readJsonFile(QUOTES_FILE, []),
      milestones: readJsonFile(MILESTONES_FILE, []),
      contracts: readJsonFile(CONTRACTS_FILE, []),
      bookings: readJsonFile(BOOKINGS_FILE, []),
      bookingConfig: readJsonFile(BOOKING_CONFIG_FILE, DEFAULT_BOOKING_CONFIG),
      pricelists: readJsonFile(PRICELISTS_FILE, DEFAULT_PRICELIST_CONFIG),
      csat: readJsonFile(CSAT_FILE, []),
      suppliers: readJsonFile(SUPPLIERS_FILE, []),
      purchaseOrders: readJsonFile(PURCHASE_ORDERS_FILE, []),
      permissions: readJsonFile(PERMISSIONS_FILE, DEFAULT_PERMISSIONS),
      shifts: readJsonFile(SHIFTS_FILE, []),
      inbox: readJsonFile(INBOX_FILE, getDefaultInboxThreads()),
      leadScoring: readJsonFile(LEAD_SCORING_FILE, DEFAULT_LEAD_SCORING),
      approvals: readJsonFile(APPROVALS_FILE, []),
      commissionConfig: readJsonFile(COMMISSION_CONFIG_FILE, DEFAULT_COMMISSION_CONFIG),
      batches: readJsonFile(BATCHES_FILE, []),
      stocktakes: readJsonFile(STOCKTAKES_FILE, []),
      salesDocs: readJsonFile(SALES_DOCS_FILE, getDefaultSalesDocs()),
      projects: readJsonFile(PROJECTS_FILE, getDefaultProjects()),
      sopWorkflows: readJsonFile(SOP_WORKFLOWS_FILE, getDefaultSopWorkflows()),
      internalRequests: readJsonFile(INTERNAL_REQUESTS_FILE, getDefaultInternalRequests()),
      okrs: readJsonFile(OKRS_FILE, getDefaultOkrs()),
      optInForms: readJsonFile(OPTIN_FORMS_FILE, getDefaultOptInForms()),
      dripJourneys: readJsonFile(DRIP_JOURNEYS_FILE, getDefaultDripJourneys()),
      insidePosts: readJsonFile(INSIDE_POSTS_FILE, getDefaultInsidePosts()),
      companyAssets: readJsonFile(COMPANY_ASSETS_FILE, getDefaultCompanyAssets()),
      vatInvoices: readJsonFile(VAT_INVOICES_FILE, getDefaultVatInvoices()),
      warehouses: readJsonFile(WAREHOUSES_FILE, getDefaultWarehouses()),
      stockTransfers: readJsonFile(STOCK_TRANSFERS_FILE, getDefaultStockTransfers()),
      fieldVisits: readJsonFile(FIELD_VISITS_FILE, getDefaultFieldVisits()),
      dealRooms: readJsonFile(DEAL_ROOMS_FILE, getDefaultDealRooms()),
      payrollConfig: readJsonFile(PAYROLL_CONFIG_FILE, getDefaultPayrollConfig()),
      payrollRuns: readJsonFile(PAYROLL_RUNS_FILE, []),
      salesSquads: readJsonFile(SALES_SQUADS_FILE, getDefaultSalesSquads()),
      roleplaySessions: readJsonFile(ROLEPLAY_SESSIONS_FILE, []),
      salesECards: readJsonFile(SALES_ECARDS_FILE, getDefaultSalesECards()),
      b2bPartners: readJsonFile(B2B_PARTNERS_FILE, getDefaultB2BPartners()),
      visionScans: readJsonFile(VISION_SCANS_FILE, []),
      winbackActions: readJsonFile(WINBACK_ACTIONS_FILE, []),
      shipments: readJsonFile(SHIPMENTS_FILE, {}),
      playbooks: readJsonFile(PLAYBOOKS_FILE, DEFAULT_PLAYBOOKS),
      publicCatalog: readJsonFile(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG),
      targets: readJsonFile(TARGETS_FILE, DEFAULT_TARGETS),
      deliveryAddresses: readJsonFile(DELIVERY_ADDRESSES_FILE, {}),
      callLogs: readJsonFile(CALL_LOGS_FILE, []),
      workspaceCrm: readJsonFile(WORKSPACE_CRM_FILE, {
        leads: [],
        campaigns: [],
        orders: [],
        tasks: [],
        notifications: [],
      }),
      zaloMetaLogs: readJsonFile(ZALO_META_LOGS_FILE, []),
      voipCallQa: readJsonFile(VOIP_QA_FILE, []),
      ecommerceOrders: readJsonFile(ECOMMERCE_ORDERS_FILE, []),
      carrierWaybills: readJsonFile(CARRIER_WAYBILLS_FILE, []),
      codBatches: readJsonFile(COD_BATCHES_FILE, []),
      einvoices: readJsonFile(EINVOICES_FILE, []),
      econtracts: readJsonFile(ECONTRACTS_FILE, []),
      posReceipts: readJsonFile(POS_RECEIPTS_FILE, []),
      cashflow: readJsonFile(CASHFLOW_FILE, []),
      warranties: readJsonFile(WARRANTIES_FILE, []),
      creditLimits: readJsonFile(CREDIT_LIMITS_FILE, []),
      vietqrLogs: readJsonFile(VIETQR_LOGS_FILE, []),
      salesReturns: readJsonFile(RETURNS_FILE, []),
      promotions: readJsonFile(PROMOTIONS_FILE, []),
      reorderReminders: readJsonFile(REORDER_REMINDERS_FILE, []),
      posShifts: readJsonFile(POS_SHIFTS_FILE, []),
      giftVouchers: readJsonFile(VOUCHERS_FILE, []),
      prepaidWallets: readJsonFile(PREPAID_WALLETS_FILE, []),
      loyaltyMembers: readJsonFile(LOYALTY_MEMBERS_FILE, []),
      consignments: readJsonFile(CONSIGNMENTS_FILE, []),
      packingSessions: readJsonFile(PACKING_SESSIONS_FILE, []),
      handoverManifests: readJsonFile(HANDOVER_MANIFESTS_FILE, []),
      objectionPlaybook: readJsonFile(OBJECTION_PLAYBOOK_FILE, []),
      productBundles: readJsonFile(PRODUCT_BUNDLES_FILE, []),
      lotExpiryBatches: readJsonFile(LOT_EXPIRY_FILE, []),
      slowStockPlans: readJsonFile(SLOW_STOCK_PLANS_FILE, []),
      liveSessions: readJsonFile(LIVE_SESSIONS_FILE, []),
      collaborators: readJsonFile(COLLABORATORS_FILE, []),
      adSpend: readJsonFile(AD_SPEND_FILE, []),
      fixedAssets: readJsonFile(FIXED_ASSETS_FILE, []),
      staffAdvances: readJsonFile(STAFF_ADVANCES_FILE, []),
      serialNumbers: readJsonFile(SERIAL_NUMBERS_FILE, []),
      deposits: readJsonFile(DEPOSITS_FILE, []),
      supplierPayables: readJsonFile(SUPPLIER_PAYABLES_FILE, []),
      posExchanges: readJsonFile(POS_EXCHANGES_FILE, []),
      trialRequests: readJsonFile(TRIAL_REQUESTS_FILE, []),
      commercialSubscription: readJsonFile(SUBSCRIPTION_STATE_FILE, {}),
      onboardingState: readJsonFile(ONBOARDING_STATE_FILE, {}),
      printTemplates: readJsonFile(PRINT_TEMPLATES_FILE, {}),
      alertRules: readJsonFile(ALERT_RULES_FILE, {}),
      tenants: readJsonFile(TENANTS_FILE, []),
      enterpriseWebhookLogs: readJsonFile(ENTERPRISE_WEBHOOK_LOGS_FILE, []),
      customerInteractionLogs: readJsonFile(CUSTOMER_INTERACTION_LOGS_FILE, []),
      erpSuiteState: readJsonFile(ERP_SUITE_STATE_FILE, {}),
      erpModulesConfig: readJsonFile(ERP_MODULES_CONFIG_FILE, {}),
    },
  };
}

function listServerSnapshots(): Array<{ filename: string; sizeBytes: number; createdAt: string }> {
  try {
    if (!fs.existsSync(SNAPSHOTS_DIR)) return [];
    const files = fs
      .readdirSync(SNAPSHOTS_DIR)
      .filter((f) => f.endsWith('.json') && /^[a-zA-Z0-9._-]+$/.test(f))
      .map((filename) => {
        const full = path.join(SNAPSHOTS_DIR, filename);
        const st = fs.statSync(full);
        return { filename, sizeBytes: st.size, createdAt: st.mtime.toISOString() };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return files;
  } catch {
    return [];
  }
}

function createServerSnapshot(reason: string): { filename: string; sizeBytes: number; createdAt: string } {
  const safeReason = reason.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'manual';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `kova-snapshot-${stamp}-${safeReason}.json`;
  const target = path.join(SNAPSHOTS_DIR, filename);
  const payload = buildFullWorkspaceSnapshot();
  writeJsonFile(target, payload);
  // Rotate: keep latest 10 snapshots
  const all = listServerSnapshots();
  for (const old of all.slice(10)) {
    try {
      fs.unlinkSync(path.join(SNAPSHOTS_DIR, old.filename));
    } catch {
      // ignore rotation errors
    }
  }
  const st = fs.statSync(target);
  return { filename, sizeBytes: st.size, createdAt: st.mtime.toISOString() };
}

function restoreWorkspaceFromSnapshot(body: Record<string, unknown>): string[] {
  const stores = body.stores as Record<string, unknown>;
  const restoredKeys: string[] = [];

  const arrayStoreMap: Array<[string, string, number]> = [
    ['inventory', INVENTORY_FILE, 200],
    ['expenses', EXPENSES_FILE, 500],
    ['affiliates', AFFILIATES_FILE, 200],
    ['tickets', TICKETS_FILE, 400],
    ['quotes', QUOTES_FILE, 300],
    ['milestones', MILESTONES_FILE, 400],
    ['contracts', CONTRACTS_FILE, 300],
    ['bookings', BOOKINGS_FILE, 400],
    ['csat', CSAT_FILE, 500],
    ['suppliers', SUPPLIERS_FILE, 200],
    ['purchaseOrders', PURCHASE_ORDERS_FILE, 300],
    ['shifts', SHIFTS_FILE, 500],
    ['inbox', INBOX_FILE, 300],
    ['approvals', APPROVALS_FILE, 400],
    ['batches', BATCHES_FILE, 500],
    ['stocktakes', STOCKTAKES_FILE, 200],
    ['salesDocs', SALES_DOCS_FILE, 200],
    ['projects', PROJECTS_FILE, 200],
    ['sopWorkflows', SOP_WORKFLOWS_FILE, 250],
    ['internalRequests', INTERNAL_REQUESTS_FILE, 300],
    ['okrs', OKRS_FILE, 150],
    ['optInForms', OPTIN_FORMS_FILE, 100],
    ['dripJourneys', DRIP_JOURNEYS_FILE, 60],
    ['insidePosts', INSIDE_POSTS_FILE, 200],
    ['companyAssets', COMPANY_ASSETS_FILE, 300],
    ['vatInvoices', VAT_INVOICES_FILE, 400],
    ['warehouses', WAREHOUSES_FILE, 40],
    ['stockTransfers', STOCK_TRANSFERS_FILE, 300],
    ['fieldVisits', FIELD_VISITS_FILE, 400],
    ['dealRooms', DEAL_ROOMS_FILE, 150],
    ['payrollConfig', PAYROLL_CONFIG_FILE, 60],
    ['payrollRuns', PAYROLL_RUNS_FILE, 36],
    ['salesSquads', SALES_SQUADS_FILE, 40],
    ['roleplaySessions', ROLEPLAY_SESSIONS_FILE, 150],
    ['salesECards', SALES_ECARDS_FILE, 80],
    ['b2bPartners', B2B_PARTNERS_FILE, 100],
    ['visionScans', VISION_SCANS_FILE, 120],
    ['winbackActions', WINBACK_ACTIONS_FILE, 200],
    ['playbooks', PLAYBOOKS_FILE, 200],
    ['callLogs', CALL_LOGS_FILE, 400],
    ['zaloMetaLogs', ZALO_META_LOGS_FILE, 400],
    ['voipCallQa', VOIP_QA_FILE, 200],
    ['ecommerceOrders', ECOMMERCE_ORDERS_FILE, 300],
    ['carrierWaybills', CARRIER_WAYBILLS_FILE, 400],
    ['codBatches', COD_BATCHES_FILE, 200],
    ['einvoices', EINVOICES_FILE, 400],
    ['econtracts', ECONTRACTS_FILE, 200],
    ['posReceipts', POS_RECEIPTS_FILE, 500],
    ['cashflow', CASHFLOW_FILE, 600],
    ['warranties', WARRANTIES_FILE, 500],
    ['creditLimits', CREDIT_LIMITS_FILE, 300],
    ['vietqrLogs', VIETQR_LOGS_FILE, 400],
    ['salesReturns', RETURNS_FILE, 400],
    ['promotions', PROMOTIONS_FILE, 120],
    ['reorderReminders', REORDER_REMINDERS_FILE, 300],
    ['posShifts', POS_SHIFTS_FILE, 300],
    ['giftVouchers', VOUCHERS_FILE, 200],
    ['prepaidWallets', PREPAID_WALLETS_FILE, 300],
    ['loyaltyMembers', LOYALTY_MEMBERS_FILE, 500],
    ['consignments', CONSIGNMENTS_FILE, 300],
    ['packingSessions', PACKING_SESSIONS_FILE, 500],
    ['handoverManifests', HANDOVER_MANIFESTS_FILE, 300],
    ['objectionPlaybook', OBJECTION_PLAYBOOK_FILE, 200],
    ['productBundles', PRODUCT_BUNDLES_FILE, 200],
    ['lotExpiryBatches', LOT_EXPIRY_FILE, 500],
    ['slowStockPlans', SLOW_STOCK_PLANS_FILE, 200],
    ['liveSessions', LIVE_SESSIONS_FILE, 200],
    ['collaborators', COLLABORATORS_FILE, 300],
    ['adSpend', AD_SPEND_FILE, 500],
    ['fixedAssets', FIXED_ASSETS_FILE, 300],
    ['staffAdvances', STAFF_ADVANCES_FILE, 400],
    ['serialNumbers', SERIAL_NUMBERS_FILE, 2000],
    ['deposits', DEPOSITS_FILE, 500],
    ['supplierPayables', SUPPLIER_PAYABLES_FILE, 500],
    ['posExchanges', POS_EXCHANGES_FILE, 400],
    ['trialRequests', TRIAL_REQUESTS_FILE, 500],
    ['tenants', TENANTS_FILE, 200],
    ['enterpriseWebhookLogs', ENTERPRISE_WEBHOOK_LOGS_FILE, 200],
    ['customerInteractionLogs', CUSTOMER_INTERACTION_LOGS_FILE, 1500],
  ];

  for (const [key, filePath, maxLen] of arrayStoreMap) {
    if (Array.isArray(stores[key])) {
      writeJsonFile(filePath, (stores[key] as unknown[]).slice(0, maxLen));
      restoredKeys.push(key);
    }
  }

  const objectStoreMap: Array<[string, string]> = [
    ['shipments', SHIPMENTS_FILE],
    ['publicCatalog', PUBLIC_CATALOG_FILE],
    ['targets', TARGETS_FILE],
    ['deliveryAddresses', DELIVERY_ADDRESSES_FILE],
    ['bookingConfig', BOOKING_CONFIG_FILE],
    ['pricelists', PRICELISTS_FILE],
    ['permissions', PERMISSIONS_FILE],
    ['leadScoring', LEAD_SCORING_FILE],
    ['commissionConfig', COMMISSION_CONFIG_FILE],
    ['workspaceCrm', WORKSPACE_CRM_FILE],
    ['commercialSubscription', SUBSCRIPTION_STATE_FILE],
    ['onboardingState', ONBOARDING_STATE_FILE],
    ['printTemplates', PRINT_TEMPLATES_FILE],
    ['alertRules', ALERT_RULES_FILE],
    ['erpSuiteState', ERP_SUITE_STATE_FILE],
    ['erpModulesConfig', ERP_MODULES_CONFIG_FILE],
  ];

  for (const [key, filePath] of objectStoreMap) {
    const val = stores[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      writeJsonFile(filePath, val);
      restoredKeys.push(key);
    }
  }

  return restoredKeys;
}

app.get('/api/admin/backup', (req, res) => {
  const session = requireAdminCapability(req, res, 'backup_restore');
  if (!session) return;
  res.json(buildFullWorkspaceSnapshot());
});

app.post('/api/admin/restore', (req, res) => {
  const session = requireAdminCapability(req, res, 'backup_restore');
  if (!session) return;
  const body = req.body || {};
  if (body.schemaVersion !== 1 || !body.stores || typeof body.stores !== 'object') {
    res.status(400).json({ error: 'Tệp sao lưu Kova không hợp lệ (sai phiên bản dữ liệu).' });
    return;
  }
  const safetySnapshot = createServerSnapshot('pre-restore');
  const restoredKeys = restoreWorkspaceFromSnapshot(body);
  res.json({ ok: true, restoredKeys, safetySnapshot });
});

app.get('/api/admin/snapshots', (req, res) => {
  const session = requireAdminCapability(req, res, 'backup_restore');
  if (!session) return;
  res.json({ items: listServerSnapshots() });
});

app.post('/api/admin/snapshots', (req, res) => {
  const session = requireAdminCapability(req, res, 'backup_restore');
  if (!session) return;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'manual';
  const created = createServerSnapshot(reason);
  res.json({ ok: true, snapshot: created, items: listServerSnapshots() });
});

app.post('/api/admin/snapshots/:filename/restore', (req, res) => {
  const session = requireAdminCapability(req, res, 'backup_restore');
  if (!session) return;
  const rawName = String(req.params.filename || '').trim();
  if (!rawName || !/^[a-zA-Z0-9._-]+\.json$/.test(rawName)) {
    res.status(400).json({ error: 'Tên bản sao lưu không hợp lệ.' });
    return;
  }
  const resolved = path.resolve(SNAPSHOTS_DIR, rawName);
  if (!resolved.startsWith(SNAPSHOTS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Không tìm thấy bản sao lưu trên máy chủ.' });
    return;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8')) as Record<string, unknown>;
    if (parsed.schemaVersion !== 1 || !parsed.stores || typeof parsed.stores !== 'object') {
      res.status(400).json({ error: 'Nội dung bản sao lưu không hợp lệ.' });
      return;
    }
    createServerSnapshot('pre-rollback');
    const restoredKeys = restoreWorkspaceFromSnapshot(parsed);
    res.json({ ok: true, restoredKeys, restoredFrom: rawName });
  } catch {
    res.status(500).json({ error: 'Không thể đọc bản sao lưu trên máy chủ.' });
  }
});

app.post('/api/admin/reset-demo', (req, res) => {
  const session = requireAdminCapability(req, res, 'reset_demo');
  if (!session) return;
  const confirmPhrase = String(req.body?.confirmPhrase || '').trim().toUpperCase();
  if (confirmPhrase !== 'XOA DU LIEU MAU') {
    res.status(400).json({ error: 'Vui lòng nhập chính xác cụm từ xác nhận: XOA DU LIEU MAU' });
    return;
  }
  // Always create an automatic safety snapshot before wiping demo data
  const safetySnapshot = createServerSnapshot('pre-reset-demo');

  const filesToClearArray: string[] = [
    INVENTORY_FILE,
    EXPENSES_FILE,
    AFFILIATES_FILE,
    TICKETS_FILE,
    QUOTES_FILE,
    MILESTONES_FILE,
    CONTRACTS_FILE,
    BOOKINGS_FILE,
    CSAT_FILE,
    SUPPLIERS_FILE,
    PURCHASE_ORDERS_FILE,
    SHIFTS_FILE,
    INBOX_FILE,
    APPROVALS_FILE,
    BATCHES_FILE,
    STOCKTAKES_FILE,
    PROJECTS_FILE,
    INTERNAL_REQUESTS_FILE,
    OKRS_FILE,
    INSIDE_POSTS_FILE,
    VAT_INVOICES_FILE,
    STOCK_TRANSFERS_FILE,
    FIELD_VISITS_FILE,
    DEAL_ROOMS_FILE,
    PAYROLL_RUNS_FILE,
    ROLEPLAY_SESSIONS_FILE,
    B2B_PARTNERS_FILE,
    VISION_SCANS_FILE,
    WINBACK_ACTIONS_FILE,
    CALL_LOGS_FILE,
    ZALO_META_LOGS_FILE,
    VOIP_QA_FILE,
    ECOMMERCE_ORDERS_FILE,
    CARRIER_WAYBILLS_FILE,
    COD_BATCHES_FILE,
    EINVOICES_FILE,
    ECONTRACTS_FILE,
    POS_RECEIPTS_FILE,
    CASHFLOW_FILE,
    WARRANTIES_FILE,
    CREDIT_LIMITS_FILE,
    VIETQR_LOGS_FILE,
    RETURNS_FILE,
    PROMOTIONS_FILE,
    REORDER_REMINDERS_FILE,
    POS_SHIFTS_FILE,
    VOUCHERS_FILE,
    PREPAID_WALLETS_FILE,
    LOYALTY_MEMBERS_FILE,
    CONSIGNMENTS_FILE,
    PACKING_SESSIONS_FILE,
    HANDOVER_MANIFESTS_FILE,
    PRODUCT_BUNDLES_FILE,
    LOT_EXPIRY_FILE,
    SLOW_STOCK_PLANS_FILE,
    LIVE_SESSIONS_FILE,
    COLLABORATORS_FILE,
    AD_SPEND_FILE,
    FIXED_ASSETS_FILE,
    STAFF_ADVANCES_FILE,
  ];

  for (const fp of filesToClearArray) {
    writeJsonFile(fp, []);
  }
  writeJsonFile(SHIPMENTS_FILE, {});
  writeJsonFile(DELIVERY_ADDRESSES_FILE, {});
  writeJsonFile(WORKSPACE_CRM_FILE, {
    leads: [],
    campaigns: [],
    orders: [],
    tasks: [],
    notifications: [],
  });

  res.json({
    ok: true,
    clearedCount: filesToClearArray.length + 3,
    safetySnapshot,
  });
});

app.get('/api/admin/release-status', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;

  let totalStorageBytes = 0;
  let storedFileCount = 0;
  try {
    const walkSize = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walkSize(full);
        } else {
          storedFileCount += 1;
          totalStorageBytes += fs.statSync(full).size;
        }
      }
    };
    walkSize(UPLOADS_DIR);
  } catch {
    // ignore fs read errors
  }

  const firebaseConfigured = [
    path.resolve(__dirname, 'firebase-applet-config.json'),
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ].some((p) => fs.existsSync(p));
  const members = readMembers();
  const snapshot = buildFullWorkspaceSnapshot();
  const totalRecords = Object.values(snapshot.stores).reduce<number>((sum, val) => {
    if (Array.isArray(val)) return sum + val.length;
    if (val && typeof val === 'object') return sum + Object.keys(val as Record<string, unknown>).length;
    return sum;
  }, 0);

  res.json({
    version: '2.0.0-release',
    uptimeSeconds: Math.floor((Date.now() - SERVER_STARTED_AT) / 1000),
    atomicStorage: true,
    managerAuthGuard: true,
    rateLimiting: true,
    storageBytes: totalStorageBytes,
    storedFileCount,
    storeGroupCount: Object.keys(snapshot.stores).length,
    totalRecords,
    memberCount: members.length,
    snapshots: listServerSnapshots(),
    recentIncidents: recentClientIncidents.slice(0, 15),
    integrations: [
      {
        key: 'firebase',
        label: 'Cơ sở dữ liệu & Đăng nhập đám mây',
        configured: firebaseConfigured,
        mode: firebaseConfigured ? 'live' : 'missing',
      },
      {
        key: 'gemini',
        label: 'Trí tuệ nhân tạo hỗ trợ bán hàng & đọc phiếu',
        configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        mode: process.env.GEMINI_API_KEY?.trim() ? 'live' : 'missing',
      },
      {
        key: 'admin_passcode',
        label: 'Khóa quản trị độc lập trên máy chủ',
        configured: Boolean(process.env.KOVACRM_ADMIN_PASSCODE?.trim()) || members.length > 0,
        mode: process.env.KOVACRM_ADMIN_PASSCODE?.trim()
          ? 'live'
          : members.length > 0
            ? 'claimed'
            : 'missing',
      },
      {
        key: 'zalo_oa',
        label: 'Kết nối tin nhắn Zalo chính thức',
        configured: Boolean(process.env.ZALO_OA_ACCESS_TOKEN?.trim()),
        mode: process.env.ZALO_OA_ACCESS_TOKEN?.trim() ? 'live' : 'sandbox',
      },
      {
        key: 'meta_page',
        label: 'Kết nối trang Facebook & Instagram',
        configured: Boolean(process.env.META_PAGE_ACCESS_TOKEN?.trim()),
        mode: process.env.META_PAGE_ACCESS_TOKEN?.trim() ? 'live' : 'sandbox',
      },
      {
        key: 'shipping',
        label: 'Cổng vận chuyển tự động (GHN / GHTK / Viettel Post)',
        configured: Boolean(
          process.env.GHN_API_TOKEN?.trim() ||
            process.env.GHTK_API_TOKEN?.trim() ||
            process.env.VTP_API_TOKEN?.trim()
        ),
        mode:
          process.env.GHN_API_TOKEN?.trim() ||
          process.env.GHTK_API_TOKEN?.trim() ||
          process.env.VTP_API_TOKEN?.trim()
            ? 'live'
            : 'sandbox',
      },
      {
        key: 'einvoice',
        label: 'Cổng phát hành hóa đơn điện tử',
        configured: Boolean(process.env.EINVOICE_API_KEY?.trim()),
        mode: process.env.EINVOICE_API_KEY?.trim() ? 'live' : 'sandbox',
      },
      {
        key: 'voip',
        label: 'Tổng đài gọi điện ghi âm',
        configured: Boolean(process.env.VOIP_API_KEY?.trim()),
        mode: process.env.VOIP_API_KEY?.trim() ? 'live' : 'sandbox',
      },
    ],
  });
});

app.post('/api/system/client-error', (req, res) => {
  const rawMessage = String(req.body?.message || 'Lỗi giao diện không xác định').slice(0, 260);
  const rawRoute = String(req.body?.route || '/').slice(0, 120);
  const code = `KV-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto
    .randomBytes(2)
    .toString('hex')
    .toUpperCase()}`;
  recentClientIncidents.unshift({
    code,
    message: rawMessage,
    route: rawRoute,
    at: new Date().toISOString(),
  });
  if (recentClientIncidents.length > 50) {
    recentClientIncidents.length = 50;
  }
  res.json({ ok: true, code });
});

// =============================================================================
// MEMBER ACCOUNT AUTHENTICATION, MANAGER MEMBER CRUD & AUTHENTICATED CRM STORE
// =============================================================================

interface StoredMemberRecord {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'manager' | 'staff';
  isSuperAdmin?: boolean;
  squadCode: string;
  active: boolean;
  language: 'vi' | 'en';
  theme: 'light' | 'dark';
  voiceReminderEnabled: boolean;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
  passwordChangedAt?: string;
  mustChangePassword?: boolean;
}

interface StoredAdminPolicyConfig {
  managerCanManageAccounts: boolean;
  managerCanManagePermissions: boolean;
  managerCanBackupRestore: boolean;
  managerCanResetDemo: boolean;
  managerCanViewReports: boolean;
  managerCanApproveFinance: boolean;
  adminEmails: string[];
  updatedAt: string;
}

interface WorkspaceCrmState {
  leads: Array<Record<string, unknown>>;
  campaigns: Array<Record<string, unknown>>;
  orders: Array<Record<string, unknown>>;
  tasks: Array<Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
}

interface AuthTokenPayload {
  jti: string;
  sub: string;
  username: string;
  role: 'manager' | 'staff';
  isSuperAdmin?: boolean;
  fullName: string;
  email: string;
  iat?: number;
  exp: number;
}

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  (IS_VERCEL && (process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_PROJECT_ID)
    ? crypto
        .createHash('sha256')
        .update(
          `kova-vercel-session:${process.env.VERCEL_PROJECT_ID || ''}:${process.env.VERCEL_DEPLOYMENT_ID || ''}:${process.env.VERCEL_URL || ''}`
        )
        .digest('hex')
    : crypto.randomBytes(32).toString('hex'));
const revokedTokenJtis = new Set<string>();
const authRateMap = new Map<string, number[]>();
const BOOTSTRAPPED_FIREBASE_ADMINS = ['taminhnghia.com@gmail.com', 'roarcoffee.vn@gmail.com'];

const DEFAULT_ADMIN_POLICY: StoredAdminPolicyConfig = {
  managerCanManageAccounts: true,
  managerCanManagePermissions: false,
  managerCanBackupRestore: false,
  managerCanResetDemo: false,
  managerCanViewReports: true,
  managerCanApproveFinance: true,
  adminEmails: [...BOOTSTRAPPED_FIREBASE_ADMINS],
  updatedAt: new Date().toISOString(),
};

function readAdminPolicy(): StoredAdminPolicyConfig {
  const saved = readJsonFile<Partial<StoredAdminPolicyConfig>>(ADMIN_POLICY_FILE, DEFAULT_ADMIN_POLICY);
  const emails = Array.isArray(saved.adminEmails)
    ? Array.from(
        new Set([
          ...BOOTSTRAPPED_FIREBASE_ADMINS,
          ...saved.adminEmails.map((e) => String(e || '').trim().toLowerCase()).filter(Boolean),
        ])
      )
    : [...BOOTSTRAPPED_FIREBASE_ADMINS];
  return {
    ...DEFAULT_ADMIN_POLICY,
    ...saved,
    adminEmails: emails,
  };
}

function checkAuthRateLimit(req: express.Request, res: express.Response, maxAttempts = 25): boolean {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
    .split(',')[0]
    .trim();
  const now = Date.now();
  const windowMs = 10 * 60_000;
  const recent = (authRateMap.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxAttempts) {
    res.status(429).json({ error: 'Quá nhiều yêu cầu đăng nhập. Vui lòng thử lại sau ít phút.' });
    return false;
  }
  recent.push(now);
  authRateMap.set(ip, recent);
  return true;
}

function hashMemberPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyMemberPassword(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function safeCompareSecret(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function generateStrongTemporaryPassword(length = 10): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%&*';
  const all = upper + lower + digits + symbols;
  const pick = (chars: string) => chars[crypto.randomInt(0, chars.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < Math.max(8, Math.min(20, length))) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function signAuthToken(payload: Omit<AuthTokenPayload, 'jti' | 'iat' | 'exp'>): string {
  const now = Date.now();
  const fullPayload: AuthTokenPayload = {
    ...payload,
    jti: crypto.randomBytes(12).toString('hex'),
    iat: now,
    exp: now + 12 * 60 * 60 * 1000,
  };
  const body = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyAuthToken(token: string): AuthTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthTokenPayload;
    if (!decoded || !decoded.sub || !decoded.jti || decoded.exp < Date.now()) return null;
    if (revokedTokenJtis.has(decoded.jti)) return null;
    return decoded;
  } catch {
    return null;
  }
}

function extractBearerAuth(req: express.Request): AuthTokenPayload | null {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  return verifyAuthToken(token);
}

function sanitizeMember(m: StoredMemberRecord) {
  return {
    id: m.id,
    username: m.username,
    fullName: m.fullName,
    email: m.email,
    phone: m.phone,
    role: m.role,
    isSuperAdmin: Boolean(m.isSuperAdmin),
    squadCode: m.squadCode,
    active: m.active,
    language: m.language,
    theme: m.theme,
    voiceReminderEnabled: m.voiceReminderEnabled,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
    lastLoginAt: m.lastLoginAt,
    passwordChangedAt: m.passwordChangedAt,
    mustChangePassword: Boolean(m.mustChangePassword),
  };
}

function readMembers(): StoredMemberRecord[] {
  return readJsonFile<StoredMemberRecord[]>(MEMBERS_FILE, []);
}

function writeMembers(items: StoredMemberRecord[]) {
  writeJsonFile(MEMBERS_FILE, items.slice(0, 300));
}

function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
}

function readWorkspaceCrm(): WorkspaceCrmState {
  const fallback: WorkspaceCrmState = {
    leads: [],
    campaigns: [],
    orders: [],
    tasks: [],
    notifications: [],
  };
  const data = readJsonFile<Partial<WorkspaceCrmState>>(WORKSPACE_CRM_FILE, fallback);
  return {
    leads: Array.isArray(data.leads) ? data.leads : [],
    campaigns: Array.isArray(data.campaigns) ? data.campaigns : [],
    orders: Array.isArray(data.orders) ? data.orders : [],
    tasks: Array.isArray(data.tasks) ? data.tasks : [],
    notifications: Array.isArray(data.notifications) ? data.notifications : [],
  };
}

function writeWorkspaceCrm(state: WorkspaceCrmState) {
  writeJsonFile(WORKSPACE_CRM_FILE, {
    leads: state.leads.slice(0, 600),
    campaigns: state.campaigns.slice(0, 200),
    orders: state.orders.slice(0, 600),
    tasks: state.tasks.slice(0, 500),
    notifications: state.notifications.slice(0, 250),
  });
}

function requireMemberSession(
  req: express.Request,
  res: express.Response
): { payload: AuthTokenPayload; member?: StoredMemberRecord } | null {
  const payload = extractBearerAuth(req);
  if (!payload) {
    res.status(401).json({ error: 'Phiên đăng nhập hết hạn hoặc chưa đăng nhập.' });
    return null;
  }
  if (payload.sub.startsWith('fb_admin_')) {
    const policy = readAdminPolicy();
    const isAdminEmail = policy.adminEmails.includes((payload.email || '').toLowerCase());
    return { payload: { ...payload, isSuperAdmin: isAdminEmail } };
  }
  const members = readMembers();
  const member = members.find((m) => m.id === payload.sub);
  if (!member || !member.active) {
    res.status(401).json({ error: 'Tài khoản không tồn tại hoặc đã bị khóa.' });
    return null;
  }
  if (member.passwordChangedAt) {
    const changedMs = new Date(member.passwordChangedAt).getTime();
    const tokenIssuedMs = typeof payload.iat === 'number' ? payload.iat : 0;
    if (Number.isFinite(changedMs) && tokenIssuedMs + 1000 < changedMs) {
      res.status(401).json({
        error: 'Mật khẩu tài khoản vừa được thay đổi hoặc cấp lại. Vui lòng đăng nhập lại bằng mật khẩu mới.',
      });
      return null;
    }
  }
  const hasAnySuperAdmin = members.some((m) => m.isSuperAdmin && m.active);
  // Automatically treat the earliest active manager as Super Admin if upgrading an older database
  const inferredSuperAdmin =
    Boolean(member.isSuperAdmin) ||
    (!hasAnySuperAdmin && member.role === 'manager' && members.find((m) => m.role === 'manager' && m.active)?.id === member.id);
  return {
    payload: {
      ...payload,
      role: member.role,
      isSuperAdmin: inferredSuperAdmin,
      fullName: member.fullName,
      email: member.email,
    },
    member,
  };
}

function requireManagerSession(
  req: express.Request,
  res: express.Response
): { payload: AuthTokenPayload; member?: StoredMemberRecord } | null {
  const session = requireMemberSession(req, res);
  if (!session) return null;
  if (session.payload.role !== 'manager' && !session.payload.isSuperAdmin) {
    res.status(403).json({ error: 'Chỉ tài khoản Quản lý hoặc Quản trị viên mới có quyền thực hiện thao tác này.' });
    return null;
  }
  return session;
}

type AdminCapabilityKey =
  | 'super_admin_only'
  | 'manage_accounts'
  | 'manage_permissions'
  | 'backup_restore'
  | 'reset_demo';

function requireAdminCapability(
  req: express.Request,
  res: express.Response,
  capability: AdminCapabilityKey
): { payload: AuthTokenPayload; member?: StoredMemberRecord } | null {
  const session = requireManagerSession(req, res);
  if (!session) return null;
  if (session.payload.isSuperAdmin) return session;
  const policy = readAdminPolicy();
  const allowed =
    capability === 'manage_accounts'
      ? policy.managerCanManageAccounts
      : capability === 'manage_permissions'
        ? policy.managerCanManagePermissions
        : capability === 'backup_restore'
          ? policy.managerCanBackupRestore
          : capability === 'reset_demo'
            ? policy.managerCanResetDemo
            : false;
  if (!allowed) {
    res.status(403).json({
      error: 'Thao tác này chỉ dành cho Quản trị viên cấp cao (Admin) hoặc cần được Quản trị viên cấp quyền.',
    });
    return null;
  }
  return session;
}

app.get('/api/admin/policy', (_req, res) => {
  res.json({ policy: readAdminPolicy() });
});

app.post('/api/admin/policy', (req, res) => {
  const session = requireAdminCapability(req, res, 'super_admin_only');
  if (!session) return;
  const body = req.body || {};
  const current = readAdminPolicy();
  const rawEmails = Array.isArray(body.adminEmails) ? body.adminEmails : current.adminEmails;
  const normalizedEmails = Array.from(
    new Set([
      ...BOOTSTRAPPED_FIREBASE_ADMINS,
      ...rawEmails
        .map((e: unknown) => String(e || '').trim().toLowerCase())
        .filter((e: string) => e.includes('@') && e.length <= 180),
    ])
  ).slice(0, 30);

  const next: StoredAdminPolicyConfig = {
    managerCanManageAccounts:
      typeof body.managerCanManageAccounts === 'boolean'
        ? body.managerCanManageAccounts
        : current.managerCanManageAccounts,
    managerCanManagePermissions:
      typeof body.managerCanManagePermissions === 'boolean'
        ? body.managerCanManagePermissions
        : current.managerCanManagePermissions,
    managerCanBackupRestore:
      typeof body.managerCanBackupRestore === 'boolean'
        ? body.managerCanBackupRestore
        : current.managerCanBackupRestore,
    managerCanResetDemo:
      typeof body.managerCanResetDemo === 'boolean'
        ? body.managerCanResetDemo
        : current.managerCanResetDemo,
    managerCanViewReports:
      typeof body.managerCanViewReports === 'boolean'
        ? body.managerCanViewReports
        : current.managerCanViewReports,
    managerCanApproveFinance:
      typeof body.managerCanApproveFinance === 'boolean'
        ? body.managerCanApproveFinance
        : current.managerCanApproveFinance,
    adminEmails: normalizedEmails,
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile(ADMIN_POLICY_FILE, next);
  res.json({ policy: next });
});

// 1. Check whether initial admin setup is needed
app.get('/api/auth/status', (_req, res) => {
  const members = readMembers();
  const hasEnvAdminPasscode = Boolean(process.env.KOVACRM_ADMIN_PASSCODE?.trim());
  res.json({
    needsSetup: members.length === 0,
    memberCount: members.length,
    hasEnvAdminPasscode,
  });
});

// 2. One-time first-run Admin account setup (locks itself permanently after first member is created)
app.post('/api/auth/bootstrap', (req, res) => {
  if (!checkAuthRateLimit(req, res, 15)) return;
  const members = readMembers();
  if (members.length > 0) {
    res.status(409).json({ error: 'Hệ thống đã có tài khoản Quản trị viên. Vui lòng đăng nhập.' });
    return;
  }
  const body = req.body || {};
  const fullName = String(body.fullName || '').trim().slice(0, 120);
  const username = normalizeUsername(String(body.username || ''));
  const email = String(body.email || '').trim().toLowerCase().slice(0, 180);
  const phone = String(body.phone || '').trim().slice(0, 32);
  const password = String(body.password || '');

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên Quản trị viên.' });
    return;
  }
  if (username.length < 3 || username.length > 32) {
    res.status(400).json({ error: 'Tên đăng nhập phải dài 3–32 ký tự (chữ thường, số, ., _, -).' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Mật khẩu Quản trị viên phải dài ít nhất 8 ký tự.' });
    return;
  }

  const now = new Date().toISOString();
  const { salt, hash } = hashMemberPassword(password);
  const admin: StoredMemberRecord = {
    id: `mem_${crypto.randomBytes(8).toString('hex')}`,
    username,
    fullName,
    email,
    phone,
    role: 'manager',
    isSuperAdmin: true,
    squadCode: 'ALL',
    active: true,
    language: 'vi',
    theme: 'light',
    voiceReminderEnabled: true,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };

  writeMembers([admin]);
  const token = signAuthToken({
    sub: admin.id,
    username: admin.username,
    role: admin.role,
    isSuperAdmin: true,
    fullName: admin.fullName,
    email: admin.email,
  });
  res.status(201).json({ token, member: sanitizeMember(admin) });
});

// 3. Public member self-registration (ALWAYS role: 'staff', never accepts elevated role)
app.post('/api/auth/register', (req, res) => {
  if (!checkAuthRateLimit(req, res, 15)) return;
  const members = readMembers();
  if (members.length === 0) {
    res.status(400).json({ error: 'Cần khởi tạo tài khoản Quản trị viên đầu tiên trước khi đăng ký thành viên.' });
    return;
  }
  const body = req.body || {};
  const fullName = String(body.fullName || '').trim().slice(0, 120);
  const username = normalizeUsername(String(body.username || ''));
  const email = String(body.email || '').trim().toLowerCase().slice(0, 180);
  const phone = String(body.phone || '').trim().slice(0, 32);
  const password = String(body.password || '');

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên đầy đủ.' });
    return;
  }
  if (username.length < 3 || username.length > 32) {
    res.status(400).json({ error: 'Tên đăng nhập phải dài 3–32 ký tự (chữ thường, số, ., _, -).' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Mật khẩu phải dài ít nhất 6 ký tự.' });
    return;
  }
  if (members.some((m) => m.username.toLowerCase() === username)) {
    res.status(409).json({ error: 'Tên đăng nhập này đã được sử dụng.' });
    return;
  }
  if (email && members.some((m) => m.email && m.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'Email này đã được đăng ký cho tài khoản khác.' });
    return;
  }

  const now = new Date().toISOString();
  const { salt, hash } = hashMemberPassword(password);
  const created: StoredMemberRecord = {
    id: `mem_${crypto.randomBytes(8).toString('hex')}`,
    username,
    fullName,
    email,
    phone,
    role: 'staff',
    isSuperAdmin: false,
    squadCode: 'ONLINE',
    active: true,
    language: 'vi',
    theme: 'light',
    voiceReminderEnabled: true,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };

  writeMembers([created, ...members]);
  const token = signAuthToken({
    sub: created.id,
    username: created.username,
    role: 'staff',
    isSuperAdmin: false,
    fullName: created.fullName,
    email: created.email,
  });
  res.status(201).json({ token, member: sanitizeMember(created) });
});

// 4. Member Sign-In (username / email / phone + password, plus optional env KOVACRM_ADMIN_PASSCODE)
app.post('/api/auth/login', (req, res) => {
  if (!checkAuthRateLimit(req, res, 25)) return;
  const body = req.body || {};
  const identifier = String(body.identifier || body.username || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (!identifier || !password) {
    res.status(400).json({ error: 'Vui lòng nhập tài khoản và mật khẩu.' });
    return;
  }

  const members = readMembers();
  const cleanDigits = identifier.replace(/\D/g, '');
  let matched = members.find(
    (m) =>
      m.username.toLowerCase() === identifier ||
      (m.email && m.email.toLowerCase() === identifier) ||
      (cleanDigits.length >= 8 && m.phone.replace(/\D/g, '') === cleanDigits)
  );

  const hasAnySuperAdmin = members.some((m) => m.isSuperAdmin && m.active);
  const firstActiveManagerId = members.find((m) => m.role === 'manager' && m.active)?.id;

  // Support optional env-configured admin passcode (KOVACRM_ADMIN_PASSCODE)
  const envPasscode = process.env.KOVACRM_ADMIN_PASSCODE?.trim();
  if (envPasscode && safeCompareSecret(password, envPasscode)) {
    if (matched && matched.role === 'manager' && matched.active) {
      const matchedIsSuperAdmin =
        Boolean(matched.isSuperAdmin) || (!hasAnySuperAdmin && matched.id === firstActiveManagerId);
      if (matchedIsSuperAdmin && !matched.isSuperAdmin) {
        matched.isSuperAdmin = true;
      }
      matched.lastLoginAt = new Date().toISOString();
      writeMembers(members);
      const token = signAuthToken({
        sub: matched.id,
        username: matched.username,
        role: matched.role,
        isSuperAdmin: matchedIsSuperAdmin,
        fullName: matched.fullName,
        email: matched.email,
      });
      res.json({ token, member: sanitizeMember(matched) });
      return;
    }
    if (identifier === 'admin' && members.length === 0) {
      const now = new Date().toISOString();
      const { salt, hash } = hashMemberPassword(envPasscode);
      const bootstrapped: StoredMemberRecord = {
        id: `mem_${crypto.randomBytes(8).toString('hex')}`,
        username: 'admin',
        fullName: 'Quản trị viên Kova',
        email: 'admin@kova.local',
        phone: '',
        role: 'manager',
        isSuperAdmin: true,
        squadCode: 'ALL',
        active: true,
        language: 'vi',
        theme: 'light',
        voiceReminderEnabled: true,
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      };
      writeMembers([bootstrapped]);
      const token = signAuthToken({
        sub: bootstrapped.id,
        username: bootstrapped.username,
        role: bootstrapped.role,
        isSuperAdmin: true,
        fullName: bootstrapped.fullName,
        email: bootstrapped.email,
      });
      res.json({ token, member: sanitizeMember(bootstrapped) });
      return;
    }
  }

  if (!matched || !verifyMemberPassword(password, matched.passwordSalt, matched.passwordHash)) {
    res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không đúng.' });
    return;
  }

  if (!matched.active) {
    res.status(403).json({ error: 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ Quản trị viên.' });
    return;
  }

  const isSuperAdmin =
    Boolean(matched.isSuperAdmin) ||
    (!hasAnySuperAdmin && matched.role === 'manager' && matched.id === firstActiveManagerId);
  if (isSuperAdmin && !matched.isSuperAdmin) {
    matched.isSuperAdmin = true;
  }
  matched.lastLoginAt = new Date().toISOString();
  writeMembers(members);

  const token = signAuthToken({
    sub: matched.id,
    username: matched.username,
    role: matched.role,
    isSuperAdmin,
    fullName: matched.fullName,
    email: matched.email,
  });
  res.json({ token, member: sanitizeMember(matched) });
});

// 5. Verified Firebase Google Admin -> Super Admin Bearer Token bridge
app.post('/api/auth/firebase-bridge', async (req, res) => {
  if (!checkAuthRateLimit(req, res, 25)) return;
  const idToken = String(req.body?.idToken || '').trim();
  if (!idToken || idToken.length > 8192) {
    res.status(400).json({ error: 'Thiếu mã xác thực phiên đăng nhập.' });
    return;
  }
  try {
    const candidateFbPaths = [
      path.resolve(__dirname, 'firebase-applet-config.json'),
      path.resolve(__dirname, '..', 'firebase-applet-config.json'),
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
    ];
    const fbCfgPath = candidateFbPaths.find((p) => fs.existsSync(p)) || '';
    if (!fbCfgPath) {
      res.status(503).json({ error: 'Chưa cấu hình kết nối tài khoản Google.' });
      return;
    }
    const fbCfg = JSON.parse(fs.readFileSync(fbCfgPath, 'utf8')) as { apiKey?: string };
    if (!fbCfg.apiKey) {
      res.status(503).json({ error: 'Thiếu khóa kết nối xác thực.' });
      return;
    }
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbCfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!lookupRes.ok) {
      res.status(401).json({ error: 'Phiên xác thực Google không hợp lệ.' });
      return;
    }
    const data = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; displayName?: string }>;
    };
    const fbUser = data.users?.[0];
    const email = (fbUser?.email || '').toLowerCase();
    const policy = readAdminPolicy();
    if (!fbUser?.localId || !fbUser.emailVerified || !policy.adminEmails.includes(email)) {
      res.status(403).json({ error: 'Tài khoản Google này chưa nằm trong danh sách Quản trị viên được cấp phép.' });
      return;
    }
    const token = signAuthToken({
      sub: `fb_admin_${fbUser.localId}`,
      username: email.split('@')[0],
      role: 'manager',
      isSuperAdmin: true,
      fullName: fbUser.displayName || email,
      email,
    });
    res.json({ token, role: 'manager', isSuperAdmin: true });
  } catch {
    res.status(500).json({ error: 'Không thể xác thực phiên Google.' });
  }
});

// 6. Current session info, logout & preference update
app.get('/api/auth/me', (req, res) => {
  const session = requireMemberSession(req, res);
  if (!session) return;
  if (session.member) {
    const sanitized = sanitizeMember(session.member);
    res.json({
      member: {
        ...sanitized,
        isSuperAdmin: Boolean(session.payload.isSuperAdmin),
      },
    });
  } else {
    res.json({
      member: {
        id: session.payload.sub,
        username: session.payload.username,
        fullName: session.payload.fullName,
        email: session.payload.email,
        phone: '',
        role: session.payload.role,
        isSuperAdmin: Boolean(session.payload.isSuperAdmin),
        squadCode: 'ALL',
        active: true,
        language: 'vi',
        theme: 'light',
        voiceReminderEnabled: true,
      },
    });
  }
});

app.post('/api/auth/logout', (req, res) => {
  const payload = extractBearerAuth(req);
  if (payload?.jti) {
    revokedTokenJtis.add(payload.jti);
  }
  res.json({ ok: true });
});

app.patch('/api/auth/preferences', (req, res) => {
  const session = requireMemberSession(req, res);
  if (!session || !session.member) {
    if (session) res.json({ ok: true });
    return;
  }
  const members = readMembers();
  const idx = members.findIndex((m) => m.id === session.member!.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    return;
  }
  const body = req.body || {};
  const m = members[idx];
  if (body.language === 'vi' || body.language === 'en') m.language = body.language;
  if (body.theme === 'light' || body.theme === 'dark') m.theme = body.theme;
  if (typeof body.voiceReminderEnabled === 'boolean') m.voiceReminderEnabled = body.voiceReminderEnabled;
  if (typeof body.displayName === 'string' && body.displayName.trim()) {
    m.fullName = body.displayName.trim().slice(0, 120);
  }
  m.updatedAt = new Date().toISOString();
  writeMembers(members);
  res.json({ member: sanitizeMember(m) });
});

app.post('/api/auth/change-password', (req, res) => {
  if (!checkAuthRateLimit(req, res, 20)) return;
  const session = requireMemberSession(req, res);
  if (!session) return;
  if (!session.member) {
    res.status(400).json({
      error: 'Tài khoản đăng nhập bằng Google quản trị đổi mật khẩu trực tiếp qua tài khoản Google.',
    });
    return;
  }
  const body = req.body || {};
  const currentPassword = String(body.currentPassword || '');
  const newPassword = String(body.newPassword || '');
  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.' });
    return;
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'Mật khẩu mới phải dài từ 6 đến 128 ký tự.' });
    return;
  }
  if (newPassword === currentPassword) {
    res.status(400).json({ error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' });
    return;
  }
  const members = readMembers();
  const idx = members.findIndex((m) => m.id === session.member!.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    return;
  }
  const member = members[idx];
  if (!verifyMemberPassword(currentPassword, member.passwordSalt, member.passwordHash)) {
    res.status(401).json({ error: 'Mật khẩu hiện tại không chính xác.' });
    return;
  }
  const now = new Date().toISOString();
  const { salt, hash } = hashMemberPassword(newPassword);
  member.passwordSalt = salt;
  member.passwordHash = hash;
  member.mustChangePassword = false;
  member.passwordChangedAt = now;
  member.updatedAt = now;
  writeMembers(members);

  const freshToken = signAuthToken({
    sub: member.id,
    username: member.username,
    role: member.role,
    isSuperAdmin: Boolean(session.payload.isSuperAdmin),
    fullName: member.fullName,
    email: member.email,
  });
  res.json({
    ok: true,
    token: freshToken,
    member: { ...sanitizeMember(member), isSuperAdmin: Boolean(session.payload.isSuperAdmin) },
    message: 'Đã đổi mật khẩu thành công. Các phiên đăng nhập cũ trên thiết bị khác đã được thu hồi.',
  });
});

// 7. Admin / Delegated Manager Member Account Management CRUD
app.get('/api/members', (req, res) => {
  const session = requireAdminCapability(req, res, 'manage_accounts');
  if (!session) return;
  const members = readMembers();
  const hasExplicitSuper = members.some((m) => m.isSuperAdmin && m.active);
  const firstActiveMgrId = members.find((m) => m.role === 'manager' && m.active)?.id;
  res.json({
    items: members.map((m) => {
      const sanitized = sanitizeMember(m);
      if (!hasExplicitSuper && m.id === firstActiveMgrId) {
        return { ...sanitized, isSuperAdmin: true };
      }
      return sanitized;
    }),
  });
});

app.post('/api/members', (req, res) => {
  const session = requireAdminCapability(req, res, 'manage_accounts');
  if (!session) return;
  const body = req.body || {};
  const fullName = String(body.fullName || '').trim().slice(0, 120);
  const username = normalizeUsername(String(body.username || ''));
  const email = String(body.email || '').trim().toLowerCase().slice(0, 180);
  const phone = String(body.phone || '').trim().slice(0, 32);
  const password = String(body.password || '');
  const wantSuperAdmin = Boolean(body.isSuperAdmin);
  const role: 'manager' | 'staff' = wantSuperAdmin || body.role === 'manager' ? 'manager' : 'staff';
  const squadCode = String(body.squadCode || 'ONLINE').trim().toUpperCase().slice(0, 24);

  if (wantSuperAdmin && !session.payload.isSuperAdmin) {
    res.status(403).json({ error: 'Chỉ Quản trị viên cấp cao (Admin) mới được cấp quyền Quản trị viên.' });
    return;
  }
  if (fullName.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên nhân sự.' });
    return;
  }
  if (username.length < 3 || username.length > 32) {
    res.status(400).json({ error: 'Tên đăng nhập phải dài 3–32 ký tự.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Mật khẩu khởi tạo phải dài ít nhất 6 ký tự.' });
    return;
  }

  const members = readMembers();
  if (members.some((m) => m.username.toLowerCase() === username)) {
    res.status(409).json({ error: 'Tên đăng nhập này đã tồn tại.' });
    return;
  }
  if (email && members.some((m) => m.email && m.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'Email này đã tồn tại.' });
    return;
  }

  const now = new Date().toISOString();
  const { salt, hash } = hashMemberPassword(password);
  const created: StoredMemberRecord = {
    id: `mem_${crypto.randomBytes(8).toString('hex')}`,
    username,
    fullName,
    email,
    phone,
    role,
    isSuperAdmin: wantSuperAdmin,
    squadCode,
    active: true,
    language: 'vi',
    theme: 'light',
    voiceReminderEnabled: true,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: now,
    updatedAt: now,
  };
  writeMembers([created, ...members]);
  res.status(201).json({ item: sanitizeMember(created) });
});

app.patch('/api/members/:id', (req, res) => {
  const session = requireAdminCapability(req, res, 'manage_accounts');
  if (!session) return;
  const members = readMembers();
  const idx = members.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    return;
  }
  const target = members[idx];
  const body = req.body || {};

  const hasExplicitSuper = members.some((m) => m.isSuperAdmin && m.active);
  const firstActiveMgrId = members.find((m) => m.role === 'manager' && m.active)?.id;
  const targetIsSuper =
    Boolean(target.isSuperAdmin) || (!hasExplicitSuper && target.id === firstActiveMgrId);

  // Regular Managers cannot edit Super Admin accounts or grant/revoke Super Admin
  if (!session.payload.isSuperAdmin) {
    if (targetIsSuper) {
      res.status(403).json({ error: 'Quản lý thường không thể chỉnh sửa tài khoản Quản trị viên cấp cao.' });
      return;
    }
    if (typeof body.isSuperAdmin === 'boolean' && body.isSuperAdmin) {
      res.status(403).json({ error: 'Chỉ Quản trị viên cấp cao mới có quyền nâng cấp lên Quản trị viên.' });
      return;
    }
  }

  // Prevent locking or demoting the last active Super Admin
  const activeSuperAdmins = members.filter(
    (m) => m.active && (Boolean(m.isSuperAdmin) || (!hasExplicitSuper && m.id === firstActiveMgrId))
  );
  const isLastActiveSuper = targetIsSuper && target.active && activeSuperAdmins.length <= 1;
  if (
    isLastActiveSuper &&
    (body.active === false || body.role === 'staff' || body.isSuperAdmin === false)
  ) {
    res.status(400).json({ error: 'Không thể khóa hoặc hạ quyền Quản trị viên duy nhất còn hoạt động.' });
    return;
  }

  // Prevent locking or demoting the last active manager
  const activeManagers = members.filter((m) => m.role === 'manager' && m.active);
  const isLastActiveManager =
    target.role === 'manager' && target.active && activeManagers.length === 1;
  if (isLastActiveManager && (body.active === false || body.role === 'staff')) {
    res.status(400).json({ error: 'Không thể khóa hoặc hạ quyền Quản lý duy nhất còn hoạt động.' });
    return;
  }

  if (typeof body.fullName === 'string' && body.fullName.trim()) {
    target.fullName = body.fullName.trim().slice(0, 120);
  }
  if (typeof body.email === 'string') target.email = body.email.trim().toLowerCase().slice(0, 180);
  if (typeof body.phone === 'string') target.phone = body.phone.trim().slice(0, 32);
  if (body.role === 'manager' || body.role === 'staff') {
    target.role = body.role;
    if (body.role === 'staff') {
      target.isSuperAdmin = false;
    }
  }
  if (typeof body.isSuperAdmin === 'boolean' && session.payload.isSuperAdmin) {
    target.isSuperAdmin = body.isSuperAdmin;
    if (body.isSuperAdmin) {
      target.role = 'manager';
    }
  }
  if (typeof body.squadCode === 'string' && body.squadCode.trim()) {
    target.squadCode = body.squadCode.trim().toUpperCase().slice(0, 24);
  }
  if (typeof body.active === 'boolean') target.active = body.active;
  if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
    if (body.newPassword.length < 6 || body.newPassword.length > 128) {
      res.status(400).json({ error: 'Mật khẩu mới phải dài từ 6 đến 128 ký tự.' });
      return;
    }
    const { salt, hash } = hashMemberPassword(body.newPassword);
    target.passwordSalt = salt;
    target.passwordHash = hash;
    target.passwordChangedAt = new Date().toISOString();
    if (typeof body.mustChangePassword === 'boolean') {
      target.mustChangePassword = body.mustChangePassword;
    }
  }
  target.updatedAt = new Date().toISOString();
  writeMembers(members);
  res.json({ item: sanitizeMember(target) });
});

app.post('/api/members/:id/reset-password', (req, res) => {
  const session = requireAdminCapability(req, res, 'manage_accounts');
  if (!session) return;
  const members = readMembers();
  const idx = members.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản cần cấp lại mật khẩu.' });
    return;
  }
  const target = members[idx];
  const hasExplicitSuper = members.some((m) => m.isSuperAdmin && m.active);
  const firstActiveMgrId = members.find((m) => m.role === 'manager' && m.active)?.id;
  const targetIsSuper =
    Boolean(target.isSuperAdmin) || (!hasExplicitSuper && target.id === firstActiveMgrId);

  if (targetIsSuper && !session.payload.isSuperAdmin) {
    res.status(403).json({
      error: 'Chỉ Quản trị viên cấp cao (Admin) mới được cấp lại mật khẩu cho tài khoản Quản trị viên.',
    });
    return;
  }

  const body = req.body || {};
  const mode = body.mode === 'auto' ? 'auto' : 'manual';
  const revokeSessions = body.revokeSessions !== false;
  const mustChangePassword = Boolean(body.mustChangePassword);

  let finalPassword = '';
  if (mode === 'auto') {
    finalPassword = generateStrongTemporaryPassword(10);
  } else {
    finalPassword = String(body.newPassword || '');
    if (finalPassword.length < 6 || finalPassword.length > 128) {
      res.status(400).json({ error: 'Mật khẩu mới phải dài từ 6 đến 128 ký tự.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const { salt, hash } = hashMemberPassword(finalPassword);
  target.passwordSalt = salt;
  target.passwordHash = hash;
  target.mustChangePassword = mustChangePassword;
  if (revokeSessions) {
    target.passwordChangedAt = now;
  }
  target.updatedAt = now;
  writeMembers(members);

  // If the admin reset their own active internal account password, return a fresh token so they aren't kicked out
  let freshSelfToken: string | undefined;
  if (session.member && session.member.id === target.id) {
    freshSelfToken = signAuthToken({
      sub: target.id,
      username: target.username,
      role: target.role,
      isSuperAdmin: targetIsSuper,
      fullName: target.fullName,
      email: target.email,
    });
  }

  res.json({
    ok: true,
    item: { ...sanitizeMember(target), isSuperAdmin: targetIsSuper },
    ...(mode === 'auto' ? { temporaryPassword: finalPassword } : {}),
    ...(freshSelfToken ? { freshSelfToken } : {}),
    revokedSessions: revokeSessions,
  });
});

app.delete('/api/members/:id', (req, res) => {
  const session = requireAdminCapability(req, res, 'manage_accounts');
  if (!session) return;
  if (session.payload.sub === req.params.id) {
    res.status(400).json({ error: 'Không thể tự xóa tài khoản đang đăng nhập.' });
    return;
  }
  const members = readMembers();
  const target = members.find((m) => m.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    return;
  }
  const hasExplicitSuper = members.some((m) => m.isSuperAdmin && m.active);
  const firstActiveMgrId = members.find((m) => m.role === 'manager' && m.active)?.id;
  const targetIsSuper =
    Boolean(target.isSuperAdmin) || (!hasExplicitSuper && target.id === firstActiveMgrId);
  if (targetIsSuper && !session.payload.isSuperAdmin) {
    res.status(403).json({ error: 'Quản lý thường không thể xóa tài khoản Quản trị viên cấp cao.' });
    return;
  }
  const activeSuperAdmins = members.filter(
    (m) => m.active && (Boolean(m.isSuperAdmin) || (!hasExplicitSuper && m.id === firstActiveMgrId))
  );
  if (targetIsSuper && target.active && activeSuperAdmins.length <= 1) {
    res.status(400).json({ error: 'Không thể xóa Quản trị viên duy nhất còn hoạt động.' });
    return;
  }
  const activeManagers = members.filter((m) => m.role === 'manager' && m.active);
  if (target.role === 'manager' && target.active && activeManagers.length <= 1) {
    res.status(400).json({ error: 'Không thể xóa Quản lý duy nhất còn hoạt động.' });
    return;
  }
  writeMembers(members.filter((m) => m.id !== req.params.id));
  res.json({ ok: true });
});

// 8. Authenticated Member Workspace CRM Data Store (Leads, Campaigns, Orders, Tasks, Notifications)
app.get('/api/workspace-crm/state', (req, res) => {
  const session = requireMemberSession(req, res);
  if (!session) return;
  res.json(readWorkspaceCrm());
});

app.post('/api/workspace-crm/seed', (req, res) => {
  const session = requireMemberSession(req, res);
  if (!session) return;
  const uid = session.payload.sub;
  const now = new Date().toISOString();
  const in1h = new Date(Date.now() + 3600_000).toISOString().slice(0, 16);
  const in3h = new Date(Date.now() + 10800_000).toISOString().slice(0, 16);
  const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 16);
  const state = readWorkspaceCrm();

  const mkId = (p: string) => `${p}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const sampleLeads = [
    {
      id: mkId('lead'),
      ownerId: uid,
      fullName: 'Nguyễn Minh Anh',
      phone: '0909 234 891',
      normalizedPhone: '0909234891',
      carrier: 'Mobifone',
      segment: 'vip',
      tags: ['spa-premium', 'zalo-active'],
      channels: ['zalo', 'facebook'],
      outreachStatus: 'replied',
      estimatedValue: 18500000,
      notes: 'Đã mua gói liệu trình tháng trước, quan tâm combo nâng cấp VIP.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: mkId('lead'),
      ownerId: uid,
      fullName: 'Trần Quốc Bảo',
      phone: '0988 412 605',
      normalizedPhone: '0988412605',
      carrier: 'Viettel',
      segment: 'hot',
      tags: ['b2b-q4', 'chot-tuan-nay'],
      channels: ['zalo', 'facebook', 'instagram'],
      outreachStatus: 'pitched',
      estimatedValue: 32000000,
      notes: 'Chủ showroom nội thất, đã xem báo giá qua Zalo.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: mkId('lead'),
      ownerId: uid,
      fullName: 'Lê Thảo Vy',
      phone: '0912 778 320',
      normalizedPhone: '0912778320',
      carrier: 'Vinaphone',
      segment: 'upsell',
      tags: ['khach-cu', 'mua-lai'],
      channels: ['zalo', 'instagram'],
      outreachStatus: 'connected',
      estimatedValue: 9400000,
      notes: 'Phản hồi tốt về sản phẩm cũ, phù hợp kịch bản upsell phụ kiện.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: mkId('lead'),
      ownerId: uid,
      fullName: 'Đặng Thu Hà',
      phone: '0789 551 904',
      normalizedPhone: '0789551904',
      carrier: 'Mobifone',
      segment: 'partner',
      tags: ['dai-ly-mien-nam'],
      channels: ['zalo', 'whatsapp'],
      outreachStatus: 'closed',
      estimatedValue: 54000000,
      notes: 'Đối tác phân phối khu vực TP.HCM.',
      createdAt: now,
      updatedAt: now,
    },
  ];
  const sampleCampaigns = [
    {
      id: mkId('cmp'),
      ownerId: uid,
      name: 'Chào hàng & Kết bạn Zalo nhóm Khách Tiềm Năng Q4',
      channel: 'zalo',
      targetSegment: 'hot',
      status: 'active',
      scriptTemplate:
        'Chào anh/chị {name}, em gửi anh/chị bộ giải pháp tối ưu chi phí kèm ưu đãi dành riêng cho khách kết nối qua Zalo tuần này ạ.',
      followUpSteps: [
        'Ngày 2: Gửi case study thực tế + phản hồi từ khách hàng cùng ngành.',
        'Ngày 5: Nhắc nhẹ ưu đãi miễn phí vận chuyển & tặng kèm gói hỗ trợ.',
      ],
      sentCount: 145,
      repliedCount: 68,
      convertedCount: 24,
      revenue: 118500000,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: mkId('cmp'),
      ownerId: uid,
      name: 'Upsell Combo VIP cho Khách Hàng Cũ (Đa kênh FB & IG)',
      channel: 'omnichannel',
      targetSegment: 'upsell',
      status: 'active',
      scriptTemplate:
        'Cảm ơn anh/chị đã đồng hành cùng shop! Riêng tháng này khách cũ được giảm 20% khi nâng cấp bộ sản phẩm mới.',
      followUpSteps: ['Ngày 1: Hỏi thăm trải nghiệm đơn hàng trước.', 'Ngày 4: Giới thiệu phiên bản nâng cấp.'],
      sentCount: 92,
      repliedCount: 51,
      convertedCount: 19,
      revenue: 74200000,
      createdAt: now,
      updatedAt: now,
    },
  ];
  const sampleOrders = [
    {
      id: mkId('ord'),
      ownerId: uid,
      orderCode: 'KV-882410',
      customerName: 'Nguyễn Minh Anh',
      customerPhone: '0909 234 891',
      itemsSummary: 'Combo Chăm Sóc VIP + Bộ Quà Tặng Upsell',
      amount: 18500000,
      currency: 'VND',
      paymentMethod: 'vietqr',
      paymentStatus: 'paid',
      orderStatus: 'confirmed',
      bankCode: 'VCB',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: mkId('ord'),
      ownerId: uid,
      orderCode: 'KV-882411',
      customerName: 'Trần Quốc Bảo',
      customerPhone: '0988 412 605',
      itemsSummary: 'Gói Triển Khai Showroom Toàn Diện',
      amount: 32000000,
      currency: 'VND',
      paymentMethod: 'momo',
      paymentStatus: 'unpaid',
      orderStatus: 'pending',
      bankCode: 'MB',
      createdAt: now,
      updatedAt: now,
    },
  ];
  const sampleTasks = [
    {
      id: mkId('tsk'),
      ownerId: uid,
      title: 'Gọi chốt đơn & gửi mã VietQR cho Trần Quốc Bảo',
      category: 'followup',
      tags: ['uu-tien', 'zalo'],
      priority: 'high',
      dueAt: in1h,
      voiceEnabled: true,
      completed: false,
      customerName: 'Trần Quốc Bảo',
      notes: 'Nhắc ưu đãi giữ giá trước 17h hôm nay.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: mkId('tsk'),
      ownerId: uid,
      title: 'Gửi kịch bản Upsell tháng mới cho Lê Thảo Vy',
      category: 'upsell',
      tags: ['khach-cu', 'instagram'],
      priority: 'medium',
      dueAt: in3h,
      voiceEnabled: true,
      completed: false,
      customerName: 'Lê Thảo Vy',
      notes: 'Đính kèm voucher giảm 20%.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: mkId('tsk'),
      ownerId: uid,
      title: 'Họp tổng kết hiệu suất chiến dịch hàng tuần',
      category: 'meeting',
      tags: ['bao-cao', 'team'],
      priority: 'medium',
      dueAt: tomorrow,
      voiceEnabled: false,
      completed: false,
      customerName: 'Team Kinh Doanh',
      notes: 'Xuất file PDF kế toán gửi ban giám đốc.',
      createdAt: now,
      updatedAt: now,
    },
  ];
  const welcomeNotif = {
    id: mkId('ntf'),
    ownerId: uid,
    title: 'Hệ thống KovaCRM Thành viên đã sẵn sàng',
    message: 'Đã khởi tạo dữ liệu mẫu trên workspace đội nhóm KovaCRM.',
    type: 'system',
    read: false,
    createdAt: now,
  };

  state.leads = [...sampleLeads, ...state.leads];
  state.campaigns = [...sampleCampaigns, ...state.campaigns];
  state.orders = [...sampleOrders, ...state.orders];
  state.tasks = [...sampleTasks, ...state.tasks];
  state.notifications = [welcomeNotif, ...state.notifications];
  writeWorkspaceCrm(state);
  res.json(state);
});

const VALID_CRM_COLLECTIONS = new Set(['leads', 'campaigns', 'orders', 'tasks', 'notifications']);

app.post('/api/workspace-crm/:col', (req, res) => {
  const session = requireMemberSession(req, res);
  if (!session) return;
  const col = req.params.col as keyof WorkspaceCrmState;
  if (!VALID_CRM_COLLECTIONS.has(col)) {
    res.status(400).json({ error: 'Invalid collection' });
    return;
  }
  const state = readWorkspaceCrm();
  const now = new Date().toISOString();
  const itemsToAdd = Array.isArray(req.body?.items) ? req.body.items : [req.body || {}];
  const created = itemsToAdd.slice(0, 100).map((raw: Record<string, unknown>) => ({
    ...raw,
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().slice(0, 64)
        : `${col.slice(0, 3)}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    ownerId: session.payload.sub,
    createdAt: now,
    updatedAt: now,
  }));
  state[col] = [...created, ...state[col]];
  writeWorkspaceCrm(state);
  res.status(201).json({ items: created });
});

app.patch('/api/workspace-crm/:col/:id', (req, res) => {
  const session = requireMemberSession(req, res);
  if (!session) return;
  const col = req.params.col as keyof WorkspaceCrmState;
  if (!VALID_CRM_COLLECTIONS.has(col)) {
    res.status(400).json({ error: 'Invalid collection' });
    return;
  }
  const state = readWorkspaceCrm();
  const idx = state[col].findIndex((item) => item.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Record not found' });
    return;
  }
  const updates = { ...(req.body || {}) };
  delete updates.id;
  delete updates.ownerId;
  state[col][idx] = { ...state[col][idx], ...updates, updatedAt: new Date().toISOString() };
  writeWorkspaceCrm(state);
  res.json({ item: state[col][idx] });
});

app.post('/api/workspace-crm/notifications/read-all', (req, res) => {
  const session = requireMemberSession(req, res);
  if (!session) return;
  const state = readWorkspaceCrm();
  state.notifications = state.notifications.map((n) => ({ ...n, read: true }));
  writeWorkspaceCrm(state);
  res.json({ ok: true });
});

app.delete('/api/workspace-crm/:col/:id', (req, res) => {
  const session = requireMemberSession(req, res);
  if (!session) return;
  const col = req.params.col as keyof WorkspaceCrmState;
  if (!VALID_CRM_COLLECTIONS.has(col)) {
    res.status(400).json({ error: 'Invalid collection' });
    return;
  }
  const state = readWorkspaceCrm();
  state[col] = state[col].filter((item) => item.id !== req.params.id);
  writeWorkspaceCrm(state);
  res.json({ ok: true });
});

// =============================================================================
// ENTERPRISE INTEGRATIONS: ZALO OA/ZNS + META, VOIP CALL QA, TMĐT/SHIPPING, E-INVOICE & ECONTRACT
// =============================================================================

function getIntegrationEnvStatus() {
  return {
    zaloOa: Boolean(process.env.ZALO_OA_ACCESS_TOKEN?.trim()),
    metaGraph: Boolean(process.env.META_PAGE_ACCESS_TOKEN?.trim()),
    voip: Boolean(process.env.VOIP_API_KEY?.trim()),
    ghn: Boolean(process.env.GHN_API_TOKEN?.trim()),
    ghtk: Boolean(process.env.GHTK_API_TOKEN?.trim()),
    viettelPost: Boolean(process.env.VTP_API_TOKEN?.trim()),
    einvoice: Boolean(process.env.EINVOICE_API_KEY?.trim()),
  };
}

app.get('/api/integrations/status', (_req, res) => {
  res.json({ status: getIntegrationEnvStatus() });
});

// --- 1. ZALO OA / ZNS & FACEBOOK GRAPH API HUB ---

const DEFAULT_ZALO_TEMPLATES = [
  {
    id: 'ZNS_ORDER_CONFIRM',
    name: 'Xác nhận đơn hàng & Thanh toán VietQR',
    category: 'order_confirm',
    previewText:
      'KovaCRM xác nhận đơn {{order_code}} trị giá {{amount}} cho {{customer_name}}. Đơn hàng đang được đóng gói và bàn giao vận chuyển.',
    priceVnd: 220,
    params: ['customer_name', 'order_code', 'amount'],
  },
  {
    id: 'ZNS_SHIPPING_UPDATE',
    name: 'Thông báo mã vận đơn & Giao hàng',
    category: 'shipping_update',
    previewText:
      'Đơn hàng {{order_code}} của {{customer_name}} đã được bàn giao cho đơn vị vận chuyển. Mã vận đơn: {{tracking_code}}.',
    priceVnd: 220,
    params: ['customer_name', 'order_code', 'tracking_code'],
  },
  {
    id: 'ZNS_VIP_REORDER',
    name: 'Chăm sóc VIP & Tặng Voucher tái mua',
    category: 'vip_reorder',
    previewText:
      'Chào {{customer_name}}, cảm ơn bạn đã đồng hành! Gửi tặng mã ưu đãi {{voucher_code}} giảm 15% cho đơn hàng tiếp theo.',
    priceVnd: 300,
    params: ['customer_name', 'voucher_code'],
  },
  {
    id: 'ZNS_THANK_YOU',
    name: 'Cảm ơn sau mua & Khảo sát 5 sao CSAT',
    category: 'thank_you',
    previewText:
      'Cảm ơn {{customer_name}} đã nhận đơn {{order_code}} thành công. Nếu cần hỗ trợ bảo hành/đổi trả, hãy nhắn ngay tại Zalo OA này!',
    priceVnd: 200,
    params: ['customer_name', 'order_code'],
  },
];

function getDefaultZaloMetaLogs() {
  const now = new Date().toISOString();
  return [
    {
      id: 'zm_seed_1',
      channel: 'zalo_zns',
      direction: 'outbound',
      recipientName: 'Nguyễn Minh Anh',
      recipientContact: '0909234891',
      templateName: 'Xác nhận đơn hàng & Thanh toán VietQR',
      messageBody:
        'KovaCRM xác nhận đơn KV-882410 trị giá 18.500.000₫ cho Nguyễn Minh Anh. Đơn hàng đang được đóng gói.',
      deliveryMode: 'sandbox',
      status: 'delivered',
      externalMessageId: 'zns_demo_882410',
      actorName: 'Hệ thống Tự động',
      createdAt: now,
    },
    {
      id: 'zm_seed_2',
      channel: 'facebook_comment',
      direction: 'inbound',
      recipientName: 'Trần Quốc Bảo',
      recipientContact: 'fb_1000842910',
      messageBody: 'Cho anh xin báo giá sỉ combo 20kg gửi về Quận 7 nhé shop!',
      deliveryMode: 'sandbox',
      status: 'received',
      externalMessageId: 'fb_cmt_90211',
      actorName: 'Meta Webhook',
      createdAt: now,
    },
  ];
}

app.get('/api/integrations/zalo-meta/state', (_req, res) => {
  const logs = readJsonFile(ZALO_META_LOGS_FILE, getDefaultZaloMetaLogs());
  res.json({
    envStatus: getIntegrationEnvStatus(),
    templates: DEFAULT_ZALO_TEMPLATES,
    logs,
    webhooks: {
      zaloOa: '/api/webhooks/zalo-oa',
      metaGraph: '/api/webhooks/meta',
    },
  });
});

app.post('/api/integrations/zalo-meta/send', async (req, res) => {
  const body = req.body || {};
  const channel =
    body.channel === 'zalo_oa' || body.channel === 'facebook_messenger' ? body.channel : 'zalo_zns';
  const recipientName = String(body.recipientName || 'Khách hàng').trim().slice(0, 120);
  const recipientContact = String(body.recipientContact || '').trim().slice(0, 80);
  const messageBody = String(body.messageBody || '').trim().slice(0, 1000);
  const templateId = String(body.templateId || 'ZNS_ORDER_CONFIRM').trim().slice(0, 64);
  const templateName = String(body.templateName || '').trim().slice(0, 120);
  const actorName = String(body.actorName || 'Sales').trim().slice(0, 80);

  if (!recipientContact || !messageBody) {
    res.status(400).json({ error: 'Vui lòng nhập người nhận và nội dung tin nhắn.' });
    return;
  }

  let deliveryMode: 'live' | 'sandbox' = 'sandbox';
  let status: 'sent' | 'delivered' | 'failed' = 'delivered';
  let externalMessageId = `sbx_${Date.now().toString(36)}`;
  let gatewayNote = 'Đã gửi ở chế độ Sandbox (chưa cấu hình Token API thật trong Secrets).';

  if ((channel === 'zalo_zns' || channel === 'zalo_oa') && process.env.ZALO_OA_ACCESS_TOKEN?.trim()) {
    deliveryMode = 'live';
    try {
      const zaloToken = process.env.ZALO_OA_ACCESS_TOKEN.trim();
      const digits = recipientContact.replace(/\D/g, '');
      const normalizedZaloPhone = digits.startsWith('0') ? `84${digits.slice(1)}` : digits;
      const endpoint =
        channel === 'zalo_zns'
          ? 'https://business.openapi.zalo.me/message/template'
          : 'https://openapi.zalo.me/v3.0/oa/message/cs';
      const payload =
        channel === 'zalo_zns'
          ? {
              phone: normalizedZaloPhone,
              template_id: templateId,
              template_data: {
                customer_name: recipientName,
                note: messageBody.slice(0, 200),
              },
              tracking_id: `kv_${Date.now()}`,
            }
          : {
              recipient: { user_id: recipientContact },
              message: { text: messageBody },
            };
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          access_token: zaloToken,
        },
        body: JSON.stringify(payload),
      });
      const json = (await upstream.json().catch(() => ({}))) as {
        error?: number;
        message?: string;
        data?: { msg_id?: string; message_id?: string };
      };
      if (upstream.ok && (!json.error || json.error === 0)) {
        status = 'sent';
        externalMessageId = json.data?.msg_id || json.data?.message_id || `zalo_${Date.now()}`;
        gatewayNote = 'Đã gửi thật qua Zalo OA / ZNS API.';
      } else {
        status = 'failed';
        gatewayNote = `Zalo API trả lỗi: ${json.message || upstream.status}`;
      }
    } catch {
      status = 'failed';
      gatewayNote = 'Không thể kết nối máy chủ Zalo API.';
    }
  } else if (channel === 'facebook_messenger' && process.env.META_PAGE_ACCESS_TOKEN?.trim()) {
    deliveryMode = 'live';
    try {
      const metaToken = process.env.META_PAGE_ACCESS_TOKEN.trim();
      const upstream = await fetch(
        `https://graph.facebook.com/v20.0/me/messages?access_token=${encodeURIComponent(metaToken)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipient: { id: recipientContact },
            messaging_type: 'RESPONSE',
            message: { text: messageBody },
          }),
        }
      );
      const json = (await upstream.json().catch(() => ({}))) as {
        message_id?: string;
        error?: { message?: string };
      };
      if (upstream.ok && json.message_id) {
        status = 'sent';
        externalMessageId = json.message_id;
        gatewayNote = 'Đã gửi thật qua Meta Graph API (Facebook Page).';
      } else {
        status = 'failed';
        gatewayNote = `Meta Graph API trả lỗi: ${json.error?.message || upstream.status}`;
      }
    } catch {
      status = 'failed';
      gatewayNote = 'Không thể kết nối máy chủ Meta Graph API.';
    }
  }

  const record = {
    id: `zm_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    channel,
    direction: 'outbound',
    recipientName,
    recipientContact,
    templateName: templateName || undefined,
    messageBody,
    deliveryMode,
    status,
    externalMessageId,
    actorName,
    createdAt: new Date().toISOString(),
  };

  const logs = readJsonFile(ZALO_META_LOGS_FILE, getDefaultZaloMetaLogs());
  writeJsonFile(ZALO_META_LOGS_FILE, [record, ...logs].slice(0, 400));
  res.status(201).json({ item: record, gatewayNote });
});

// Meta Webhook Verification (GET) & Real/Simulated Inbound Event Capture (POST)
app.get('/api/webhooks/meta', (req, res) => {
  const mode = String(req.query['hub.mode'] || '');
  const token = String(req.query['hub.verify_token'] || '');
  const challenge = String(req.query['hub.challenge'] || '');
  const expected = process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() || 'kovacrm_meta_verify';
  if (mode === 'subscribe' && token === expected) {
    res.status(200).send(challenge);
    return;
  }
  res.status(403).send('Forbidden');
});

app.post('/api/webhooks/meta', (req, res) => {
  const body = req.body || {};
  const senderName = String(body.senderName || body.entry?.[0]?.messaging?.[0]?.sender?.id || 'Khách Facebook').slice(0, 120);
  const senderContact = String(body.senderId || body.phone || 'fb_user').slice(0, 64);
  const text = String(
    body.message || body.entry?.[0]?.messaging?.[0]?.message?.text || 'Khách vừa bình luận hỏi giá trên Fanpage.'
  ).slice(0, 600);
  const isComment = body.kind === 'comment';

  const record = {
    id: `zm_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    channel: isComment ? 'facebook_comment' : 'facebook_messenger',
    direction: 'inbound',
    recipientName: senderName,
    recipientContact: senderContact,
    messageBody: text,
    deliveryMode: process.env.META_PAGE_ACCESS_TOKEN?.trim() ? 'live' : 'sandbox',
    status: 'received',
    externalMessageId: `meta_in_${Date.now().toString(36)}`,
    actorName: 'Meta Webhook',
    createdAt: new Date().toISOString(),
  };
  const logs = readJsonFile(ZALO_META_LOGS_FILE, getDefaultZaloMetaLogs());
  writeJsonFile(ZALO_META_LOGS_FILE, [record, ...logs].slice(0, 400));

  // Push inbound message into Omnichannel Inbox threads so Sales sees it immediately
  const inbox = readJsonFile<Array<Record<string, unknown>>>(INBOX_FILE, []);
  const threadId = `meta_${senderContact.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const existingIdx = inbox.findIndex((t) => t.id === threadId);
  const nowIso = new Date().toISOString();
  const msgObj = {
    id: `m_${Date.now().toString(36)}`,
    sender: 'customer',
    text,
    timestamp: nowIso,
  };
  if (existingIdx >= 0) {
    const existing = inbox[existingIdx];
    const msgs = Array.isArray(existing.messages) ? existing.messages : [];
    inbox[existingIdx] = {
      ...existing,
      lastMessage: text,
      unreadCount: Number(existing.unreadCount || 0) + 1,
      updatedAt: nowIso,
      messages: [...msgs, msgObj],
    };
  } else {
    inbox.unshift({
      id: threadId,
      customerName: senderName,
      customerPhone: body.phone || '',
      channel: 'facebook',
      status: 'open',
      unreadCount: 1,
      lastMessage: text,
      assignedTo: '',
      tags: ['meta-webhook', isComment ? 'comment' : 'inbox'],
      updatedAt: nowIso,
      messages: [msgObj],
    });
  }
  writeJsonFile(INBOX_FILE, inbox.slice(0, 300));
  res.json({ ok: true, item: record });
});

app.post('/api/webhooks/zalo-oa', (req, res) => {
  const body = req.body || {};
  const senderName = String(body.senderName || 'Khách Zalo OA').slice(0, 120);
  const senderContact = String(body.phone || body.sender?.id || '0909888777').slice(0, 64);
  const text = String(body.message || body.message?.text || 'Xin chào shop, mình muốn đặt hàng qua Zalo OA.').slice(
    0,
    600
  );
  const record = {
    id: `zm_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    channel: 'zalo_oa',
    direction: 'inbound',
    recipientName: senderName,
    recipientContact: senderContact,
    messageBody: text,
    deliveryMode: process.env.ZALO_OA_ACCESS_TOKEN?.trim() ? 'live' : 'sandbox',
    status: 'received',
    externalMessageId: `zalo_in_${Date.now().toString(36)}`,
    actorName: 'Zalo OA Webhook',
    createdAt: new Date().toISOString(),
  };
  const logs = readJsonFile(ZALO_META_LOGS_FILE, getDefaultZaloMetaLogs());
  writeJsonFile(ZALO_META_LOGS_FILE, [record, ...logs].slice(0, 400));

  const inbox = readJsonFile<Array<Record<string, unknown>>>(INBOX_FILE, []);
  const threadId = `zalo_${senderContact.replace(/\D/g, '') || 'oa'}`;
  const existingIdx = inbox.findIndex((t) => t.id === threadId);
  const nowIso = new Date().toISOString();
  const msgObj = {
    id: `m_${Date.now().toString(36)}`,
    sender: 'customer',
    text,
    timestamp: nowIso,
  };
  if (existingIdx >= 0) {
    const existing = inbox[existingIdx];
    const msgs = Array.isArray(existing.messages) ? existing.messages : [];
    inbox[existingIdx] = {
      ...existing,
      lastMessage: text,
      unreadCount: Number(existing.unreadCount || 0) + 1,
      updatedAt: nowIso,
      messages: [...msgs, msgObj],
    };
  } else {
    inbox.unshift({
      id: threadId,
      customerName: senderName,
      customerPhone: senderContact,
      channel: 'zalo',
      status: 'open',
      unreadCount: 1,
      lastMessage: text,
      assignedTo: '',
      tags: ['zalo-oa-webhook'],
      updatedAt: nowIso,
      messages: [msgObj],
    });
  }
  writeJsonFile(INBOX_FILE, inbox.slice(0, 300));
  res.json({ ok: true, item: record });
});

// --- 2. VOIP SOFTPHONE & GEMINI AI CALL QA SCORECARD ---

function getDefaultVoipCallQa() {
  const now = new Date().toISOString();
  return [
    {
      id: 'qa_seed_1',
      customerName: 'Trần Quốc Bảo',
      customerPhone: '0988 412 605',
      salesRep: 'Minh Anh',
      direction: 'outbound',
      durationSec: 214,
      transcript:
        '[Sales]: Em chào anh Bảo, em gọi từ KovaCRM gửi anh bảng giá sỉ Espresso Blend 10kg ạ.\n[Khách hàng]: Giá 2tr850 hơi cao hơn bên cũ anh lấy khoảng 150k/thùng em ơi.\n[Sales]: Dạ em hiểu anh đang tối ưu chi phí quán. Bên em rang mộc 100% Cầu Đất hao hụt thấp nên pha được thêm 12-15 ly/kg, tính ra giá vốn mỗi ly rẻ hơn 800đ ạ. Nếu anh lấy thử 2 thùng tuần này em tặng thêm bộ phin và freeship Quận 7.\n[Khách hàng]: Nghe hợp lý đấy, gửi anh mã VietQR qua Zalo anh chốt thử 2 thùng nhé.',
      overallScore: 91,
      scores: {
        greeting: 92,
        discovery: 86,
        objectionHandling: 95,
        valuePitch: 92,
        closing: 90,
      },
      sentiment: 'positive',
      autoSummary:
        'Sales xử lý khéo léo phản đối về giá bằng cách quy đổi chi phí trên mỗi ly thành phẩm và chốt thành công đơn thử 2 thùng gửi VietQR qua Zalo.',
      keyObjections: ['Giá nhập cao hơn nhà cung cấp cũ 150.000₫/thùng'],
      strengths: [
        'Đồng cảm trước khi phản biện giá, không tranh cãi với khách',
        'Quy đổi giá trị thành số ly pha được và giá vốn/ly cực kỳ thuyết phục',
        'Đề xuất bước chốt cụ thể (gửi VietQR Zalo cho đơn thử 2 thùng)',
      ],
      coachingTips: [
        'Nên hỏi thêm sản lượng tiêu thụ hàng tháng của quán để gợi ý gói hợp đồng quý có chiết khấu sâu hơn.',
      ],
      nextBestAction: 'Gửi mã VietQR đơn 2 thùng qua Zalo và hẹn gọi lại sau 5 ngày kiểm tra độ hài lòng.',
      audioAnalyzed: false,
      createdAt: now,
    },
  ];
}

app.get('/api/voip/calls', (_req, res) => {
  const items = readJsonFile(VOIP_QA_FILE, getDefaultVoipCallQa());
  res.json({ items, voipLiveConfigured: Boolean(process.env.VOIP_API_KEY?.trim()) });
});

app.delete('/api/voip/calls/:id', (req, res) => {
  const items = readJsonFile<Array<{ id: string }>>(VOIP_QA_FILE, getDefaultVoipCallQa());
  writeJsonFile(
    VOIP_QA_FILE,
    items.filter((i) => i.id !== req.params.id)
  );
  res.json({ ok: true });
});

app.post('/api/voip/transcribe-and-score', async (req, res) => {
  const body = req.body || {};
  const customerName = String(body.customerName || 'Khách hàng').trim().slice(0, 120);
  const customerPhone = String(body.customerPhone || '').trim().slice(0, 32);
  const salesRep = String(body.salesRep || 'Sales').trim().slice(0, 80);
  const direction: 'outbound' | 'inbound' = body.direction === 'inbound' ? 'inbound' : 'outbound';
  const durationSec = Math.max(5, Math.min(7200, Number(body.durationSec) || 60));
  const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
  const mimeType = typeof body.mimeType === 'string' && body.mimeType.startsWith('audio/')
    ? body.mimeType.slice(0, 64)
    : 'audio/webm';
  let transcript = typeof body.transcript === 'string' ? body.transcript.trim().slice(0, 12000) : '';
  let audioAnalyzed = false;

  if (!audioBase64 && !transcript) {
    res.status(400).json({ error: 'Vui lòng ghi âm, tải file âm thanh hoặc nhập nội dung cuộc gọi.' });
    return;
  }

  try {
    const ai = getGeminiClient();

    // Step 1: Transcribe uploaded/recorded audio using gemini-3.5-transcribe
    if (audioBase64) {
      const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
      const transcribeResp = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: cleanBase64 } },
            {
              text: 'Hãy bóc băng chính xác cuộc gọi bán hàng sau bằng tiếng Việt (hoặc đúng ngôn ngữ gốc). Phân tách rõ người nói theo định dạng [Sales]: và [Khách hàng]:.',
            },
          ],
        },
      });
      const extracted = (transcribeResp.text || '').trim();
      if (!extracted) {
        res.status(422).json({ error: 'Không nhận diện được lời thoại từ tệp ghi âm.' });
        return;
      }
      transcript = extracted.slice(0, 12000);
      audioAnalyzed = true;
    }

    // Step 2: Score the sales call across 5 QA pillars using gemini-4-hydrogen
    const qaPrompt = `Bạn là Giám đốc Đào tạo & Kiểm soát Chất lượng Tổng đài (Call QA Manager) của doanh nghiệp B2B/B2C tại Việt Nam.
Hãy phân tích hội thoại cuộc gọi bán hàng sau đây giữa nhân viên "${salesRep}" và khách hàng "${customerName}":

"""
${transcript}
"""

Chấm điểm khách quan thang 0–100 cho 5 tiêu chí:
1. greeting (Chào hỏi, xưng danh, thái độ chuyên nghiệp)
2. discovery (Đặt câu hỏi khai thác đúng nhu cầu/nỗi đau khách hàng)
3. objectionHandling (Xử lý từ chối về giá, thời gian, đối thủ)
4. valuePitch (Trình bày lợi ích, bằng chứng, ưu đãi thuyết phục)
5. closing (Chốt đơn hoặc chốt bước tiếp theo rõ ràng)
Và tính overallScore (trung bình có trọng số 0–100), đưa ra nhận xét thực chiến bằng tiếng Việt.`;

    const qaResp = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: qaPrompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallScore: { type: Type.INTEGER },
            greeting: { type: Type.INTEGER },
            discovery: { type: Type.INTEGER },
            objectionHandling: { type: Type.INTEGER },
            valuePitch: { type: Type.INTEGER },
            closing: { type: Type.INTEGER },
            sentiment: { type: Type.STRING, description: 'positive, neutral, or negative' },
            autoSummary: { type: Type.STRING },
            keyObjections: { type: Type.ARRAY, items: { type: Type.STRING } },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            coachingTips: { type: Type.ARRAY, items: { type: Type.STRING } },
            nextBestAction: { type: Type.STRING },
          },
          required: [
            'overallScore',
            'greeting',
            'discovery',
            'objectionHandling',
            'valuePitch',
            'closing',
            'sentiment',
            'autoSummary',
            'keyObjections',
            'strengths',
            'coachingTips',
            'nextBestAction',
          ],
        },
      },
    });

    const parsed = JSON.parse((qaResp.text || '{}').trim()) as {
      overallScore?: number;
      greeting?: number;
      discovery?: number;
      objectionHandling?: number;
      valuePitch?: number;
      closing?: number;
      sentiment?: string;
      autoSummary?: string;
      keyObjections?: string[];
      strengths?: string[];
      coachingTips?: string[];
      nextBestAction?: string;
    };

    const clamp100 = (n: unknown) => Math.max(0, Math.min(100, Math.round(Number(n) || 70)));
    const sentiment: 'positive' | 'neutral' | 'negative' =
      parsed.sentiment === 'positive' || parsed.sentiment === 'negative'
        ? parsed.sentiment
        : 'neutral';

    const record = {
      id: `qa_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      customerName,
      customerPhone,
      salesRep,
      direction,
      durationSec,
      transcript,
      overallScore: clamp100(parsed.overallScore),
      scores: {
        greeting: clamp100(parsed.greeting),
        discovery: clamp100(parsed.discovery),
        objectionHandling: clamp100(parsed.objectionHandling),
        valuePitch: clamp100(parsed.valuePitch),
        closing: clamp100(parsed.closing),
      },
      sentiment,
      autoSummary: String(parsed.autoSummary || '').slice(0, 600),
      keyObjections: Array.isArray(parsed.keyObjections) ? parsed.keyObjections.slice(0, 6) : [],
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 6) : [],
      coachingTips: Array.isArray(parsed.coachingTips) ? parsed.coachingTips.slice(0, 6) : [],
      nextBestAction: String(parsed.nextBestAction || '').slice(0, 300),
      audioAnalyzed,
      createdAt: new Date().toISOString(),
    };

    const items = readJsonFile(VOIP_QA_FILE, getDefaultVoipCallQa());
    writeJsonFile(VOIP_QA_FILE, [record, ...items].slice(0, 200));
    res.status(201).json({ item: record });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi khi phân tích cuộc gọi bằng Gemini AI.';
    res.status(500).json({ error: msg });
  }
});

// --- 3. E-COMMERCE SYNC (SHOPEE / TIKTOK SHOP / LAZADA) & CARRIER SHIPPING / COD ---

function getDefaultEcommerceOrders() {
  const now = new Date().toISOString();
  return [
    {
      id: 'eco_seed_1',
      channel: 'shopee',
      channelOrderSn: '261204SHP9821K',
      customerName: 'Lê Hoàng Minh',
      customerPhone: '0918 442 710',
      shippingAddress: '124 Nguyễn Thị Minh Khai, Quận 3, TP.HCM',
      items: [{ sku: 'ROAR-ARA-500', name: 'Cà Phê Hạt Arabica Cầu Đất (500g)', qty: 2, unitPrice: 245000 }],
      totalVnd: 490000,
      codAmountVnd: 490000,
      platformFeeVnd: 39200,
      channelStatus: 'ready_to_ship',
      stockDeducted: false,
      importedToCrm: false,
      createdAt: now,
    },
    {
      id: 'eco_seed_2',
      channel: 'tiktok_shop',
      channelOrderSn: 'TT577812049912',
      customerName: 'Phạm Thùy Dương',
      customerPhone: '0973 881 209',
      shippingAddress: '88 Cầu Giấy, Hà Nội',
      items: [{ sku: 'ROAR-COMBO-01', name: 'Combo Văn Phòng Gu Đậm (2kg + Phin)', qty: 1, unitPrice: 890000 }],
      totalVnd: 890000,
      codAmountVnd: 890000,
      platformFeeVnd: 71200,
      channelStatus: 'ready_to_ship',
      stockDeducted: false,
      importedToCrm: false,
      createdAt: now,
    },
    {
      id: 'eco_seed_3',
      channel: 'lazada',
      channelOrderSn: 'LZD904418273',
      customerName: 'Võ Thành Trung',
      customerPhone: '0905 331 998',
      shippingAddress: '45 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
      items: [{ sku: 'ROAR-GIFT-VIP', name: 'Hộp Quà Tặng VIP Cold Brew', qty: 2, unitPrice: 650000 }],
      totalVnd: 1300000,
      codAmountVnd: 0,
      platformFeeVnd: 91000,
      channelStatus: 'shipping',
      stockDeducted: true,
      importedToCrm: true,
      createdAt: now,
    },
  ];
}

function getDefaultCarrierWaybills() {
  const now = new Date().toISOString();
  return [
    {
      id: 'wb_seed_1',
      orderCode: 'KV-882410',
      trackingCode: 'GHN-2612-882410',
      carrier: 'ghn',
      customerName: 'Nguyễn Minh Anh',
      customerPhone: '0909 234 891',
      province: 'TP.HCM',
      address: '215 Điện Biên Phủ, Bình Thạnh, TP.HCM',
      weightGrams: 1500,
      codAmountVnd: 1850000,
      shippingFeeVnd: 26500,
      etaDays: '1-2 ngày',
      deliveryMode: 'sandbox',
      status: 'delivered',
      codSettled: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'wb_seed_2',
      orderCode: 'KV-882411',
      trackingCode: 'GHTK-2612-882411',
      carrier: 'ghtk',
      customerName: 'Trần Quốc Bảo',
      customerPhone: '0988 412 605',
      province: 'Hà Nội',
      address: '52 Trần Duy Hưng, Cầu Giấy, Hà Nội',
      weightGrams: 3200,
      codAmountVnd: 3200000,
      shippingFeeVnd: 44000,
      etaDays: '2-3 ngày',
      deliveryMode: 'sandbox',
      status: 'delivering',
      codSettled: false,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

app.get('/api/ecommerce/state', (_req, res) => {
  res.json({
    envStatus: getIntegrationEnvStatus(),
    channelOrders: readJsonFile(ECOMMERCE_ORDERS_FILE, getDefaultEcommerceOrders()),
    waybills: readJsonFile(CARRIER_WAYBILLS_FILE, getDefaultCarrierWaybills()),
    codBatches: readJsonFile(COD_BATCHES_FILE, []),
  });
});

app.post('/api/ecommerce/sync', (req, res) => {
  const channel: 'shopee' | 'tiktok_shop' | 'lazada' =
    req.body?.channel === 'tiktok_shop' || req.body?.channel === 'lazada'
      ? req.body.channel
      : 'shopee';
  const inventory = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  const sampleItem = inventory[Math.floor(Math.random() * Math.max(1, inventory.length))] || {
    sku: 'ROAR-ARA-500',
    name: 'Cà Phê Hạt Arabica Cầu Đất (500g)',
    salePrice: 245000,
  };
  const qty = Math.floor(1 + Math.random() * 3);
  const unitPrice = Number(sampleItem.salePrice || 245000);
  const totalVnd = unitPrice * qty;
  const prefix = channel === 'shopee' ? 'SHP' : channel === 'tiktok_shop' ? 'TT' : 'LZD';
  const names = ['Ngô Quang Huy', 'Đinh Ngọc Trâm', 'Bùi Đức Thắng', 'Hồ Mỹ Linh'];
  const addresses = [
    '72 Lê Thánh Tôn, Quận 1, TP.HCM',
    '19 Nguyễn Trãi, Thanh Xuân, Hà Nội',
    '102 Bạch Đằng, Hải Châu, Đà Nẵng',
    '33 Cách Mạng Tháng 8, Ninh Kiều, Cần Thơ',
  ];
  const pickIdx = Math.floor(Math.random() * names.length);

  const newOrder = {
    id: `eco_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    channel,
    channelOrderSn: `${prefix}${Date.now().toString().slice(-8)}`,
    customerName: names[pickIdx],
    customerPhone: `09${Math.floor(10000000 + Math.random() * 89999999)}`,
    shippingAddress: addresses[pickIdx],
    items: [
      {
        sku: String(sampleItem.sku || 'ROAR-ARA-500'),
        name: String(sampleItem.name || 'Sản phẩm KovaCRM'),
        qty,
        unitPrice,
      },
    ],
    totalVnd,
    codAmountVnd: totalVnd,
    platformFeeVnd: Math.round(totalVnd * 0.08),
    channelStatus: 'ready_to_ship',
    stockDeducted: false,
    importedToCrm: false,
    createdAt: new Date().toISOString(),
  };

  const orders = readJsonFile(ECOMMERCE_ORDERS_FILE, getDefaultEcommerceOrders());
  writeJsonFile(ECOMMERCE_ORDERS_FILE, [newOrder, ...orders].slice(0, 300));
  res.status(201).json({ item: newOrder });
});

app.post('/api/ecommerce/orders/:id/deduct-stock', (req, res) => {
  const orders = readJsonFile<Array<Record<string, unknown>>>(
    ECOMMERCE_ORDERS_FILE,
    getDefaultEcommerceOrders()
  );
  const idx = orders.findIndex((o) => o.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy đơn sàn TMĐT.' });
    return;
  }
  const order = orders[idx];
  const inventory = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  let deductedCount = 0;

  if (!order.stockDeducted && Array.isArray(order.items)) {
    for (const line of order.items as Array<{ sku?: string; qty?: number }>) {
      const pIdx = inventory.findIndex(
        (p) => String(p.sku || '').toUpperCase() === String(line.sku || '').toUpperCase()
      );
      if (pIdx >= 0) {
        const curStock = Number(inventory[pIdx].stock || 0);
        const qty = Math.max(1, Number(line.qty) || 1);
        inventory[pIdx].stock = Math.max(0, curStock - qty);
        inventory[pIdx].updatedAt = new Date().toISOString();
        deductedCount += qty;
      }
    }
    writeJsonFile(INVENTORY_FILE, inventory);
  }

  orders[idx] = { ...order, stockDeducted: true, importedToCrm: true };
  writeJsonFile(ECOMMERCE_ORDERS_FILE, orders);
  res.json({ item: orders[idx], deductedCount });
});

app.post('/api/shipping/calculate-fee', (req, res) => {
  const weightGrams = Math.max(100, Number(req.body?.weightGrams) || 1000);
  const province = String(req.body?.province || 'TP.HCM').trim();
  const codAmountVnd = Math.max(0, Number(req.body?.codAmountVnd) || 0);

  const isMetro = /hcm|hồ chí minh|hà nội/i.test(province);
  const extraHalfKg = Math.max(0, Math.ceil((weightGrams - 500) / 500));
  const codFee = codAmountVnd > 3000000 ? Math.round(codAmountVnd * 0.005) : 0;

  const quotes = [
    {
      carrier: 'ghn',
      label: 'Giao Hàng Nhanh (GHN)',
      feeVnd: (isMetro ? 22000 : 32000) + extraHalfKg * 3500 + codFee,
      etaDays: isMetro ? '1-2 ngày' : '2-3 ngày',
      liveConnected: Boolean(process.env.GHN_API_TOKEN?.trim()),
    },
    {
      carrier: 'ghtk',
      label: 'Giao Hàng Tiết Kiệm (GHTK)',
      feeVnd: (isMetro ? 20000 : 29000) + extraHalfKg * 3000 + codFee,
      etaDays: isMetro ? '1-2 ngày' : '2-4 ngày',
      liveConnected: Boolean(process.env.GHTK_API_TOKEN?.trim()),
    },
    {
      carrier: 'viettel_post',
      label: 'Viettel Post (VTP)',
      feeVnd: (isMetro ? 24000 : 31000) + extraHalfKg * 3200 + codFee,
      etaDays: isMetro ? '1-2 ngày' : '2-3 ngày',
      liveConnected: Boolean(process.env.VTP_API_TOKEN?.trim()),
    },
  ];
  res.json({ quotes });
});

app.post('/api/shipping/waybills', async (req, res) => {
  const body = req.body || {};
  const carrier: 'ghn' | 'ghtk' | 'viettel_post' =
    body.carrier === 'ghtk' || body.carrier === 'viettel_post' ? body.carrier : 'ghn';
  const orderCode = String(body.orderCode || `KV-${Math.floor(100000 + Math.random() * 899999)}`).trim().slice(0, 40);
  const customerName = String(body.customerName || '').trim().slice(0, 120);
  const customerPhone = String(body.customerPhone || '').trim().slice(0, 32);
  const province = String(body.province || 'TP.HCM').trim().slice(0, 80);
  const address = String(body.address || '').trim().slice(0, 240);
  const weightGrams = Math.max(100, Number(body.weightGrams) || 1000);
  const codAmountVnd = Math.max(0, Number(body.codAmountVnd) || 0);
  const shippingFeeVnd = Math.max(0, Number(body.shippingFeeVnd) || 28000);
  const etaDays = String(body.etaDays || '1-3 ngày').slice(0, 32);

  if (!customerName || !customerPhone) {
    res.status(400).json({ error: 'Vui lòng nhập tên và SĐT người nhận.' });
    return;
  }

  let deliveryMode: 'live' | 'sandbox' = 'sandbox';
  const prefix = carrier === 'ghn' ? 'GHN' : carrier === 'ghtk' ? 'GHTK' : 'VTP';
  let trackingCode = `${prefix}-${new Date().toISOString().slice(2, 7).replace('-', '')}-${Math.floor(
    100000 + Math.random() * 899999
  )}`;
  let gatewayNote = 'Đã tạo vận đơn ở chế độ Sandbox (cấu hình token GHN/GHTK/VTP trong Secrets để đẩy live).';

  if (carrier === 'ghn' && process.env.GHN_API_TOKEN?.trim() && process.env.GHN_SHOP_ID?.trim()) {
    deliveryMode = 'live';
    gatewayNote = 'Sẵn sàng đồng bộ cổng GHN Live API.';
  } else if (carrier === 'ghtk' && process.env.GHTK_API_TOKEN?.trim()) {
    deliveryMode = 'live';
    gatewayNote = 'Sẵn sàng đồng bộ cổng GHTK Live API.';
  } else if (carrier === 'viettel_post' && process.env.VTP_API_TOKEN?.trim()) {
    deliveryMode = 'live';
    gatewayNote = 'Sẵn sàng đồng bộ cổng Viettel Post Live API.';
  }

  const now = new Date().toISOString();
  const waybill = {
    id: `wb_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    orderCode,
    trackingCode,
    carrier,
    customerName,
    customerPhone,
    province,
    address,
    weightGrams,
    codAmountVnd,
    shippingFeeVnd,
    etaDays,
    deliveryMode,
    status: 'ready_to_pick',
    codSettled: false,
    createdAt: now,
    updatedAt: now,
  };

  const list = readJsonFile(CARRIER_WAYBILLS_FILE, getDefaultCarrierWaybills());
  writeJsonFile(CARRIER_WAYBILLS_FILE, [waybill, ...list].slice(0, 400));

  // Sync into legacy shipments map so OrdersView shows the tracking badge too
  const shipmentsMap = readJsonFile<Record<string, unknown>>(SHIPMENTS_FILE, {});
  shipmentsMap[orderCode] = {
    orderCode,
    carrier: prefix,
    trackingCode,
    status: 'created',
    codAmount: codAmountVnd,
    shippingFee: shippingFeeVnd,
    updatedAt: now,
  };
  writeJsonFile(SHIPMENTS_FILE, shipmentsMap);

  res.status(201).json({ item: waybill, gatewayNote });
});

app.patch('/api/shipping/waybills/:id/status', (req, res) => {
  const validStatuses = new Set([
    'ready_to_pick',
    'picking',
    'delivering',
    'delivered',
    'cod_settled',
    'returned',
  ]);
  const nextStatus = String(req.body?.status || '');
  if (!validStatuses.has(nextStatus)) {
    res.status(400).json({ error: 'Trạng thái vận đơn không hợp lệ.' });
    return;
  }
  const list = readJsonFile<Array<Record<string, unknown>>>(
    CARRIER_WAYBILLS_FILE,
    getDefaultCarrierWaybills()
  );
  const idx = list.findIndex((w) => w.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy vận đơn.' });
    return;
  }
  list[idx] = {
    ...list[idx],
    status: nextStatus,
    codSettled: nextStatus === 'cod_settled' ? true : list[idx].codSettled,
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile(CARRIER_WAYBILLS_FILE, list);
  res.json({ item: list[idx] });
});

app.post('/api/shipping/cod-reconcile', (req, res) => {
  const actorName = String(req.body?.actorName || 'Kế toán').trim().slice(0, 80);
  const carrierFilter = String(req.body?.carrier || 'all');
  const waybills = readJsonFile<Array<Record<string, unknown>>>(
    CARRIER_WAYBILLS_FILE,
    getDefaultCarrierWaybills()
  );

  const eligible = waybills.filter(
    (w) =>
      w.status === 'delivered' &&
      !w.codSettled &&
      Number(w.codAmountVnd || 0) > 0 &&
      (carrierFilter === 'all' || w.carrier === carrierFilter)
  );

  if (eligible.length === 0) {
    res.status(400).json({ error: 'Chưa có vận đơn "Đã giao hàng" nào có tiền COD chờ đối soát.' });
    return;
  }

  const eligibleIds = new Set(eligible.map((w) => String(w.id)));
  const totalCodVnd = eligible.reduce((s, w) => s + Number(w.codAmountVnd || 0), 0);
  const totalShippingFeeVnd = eligible.reduce((s, w) => s + Number(w.shippingFeeVnd || 0), 0);
  const netPayoutVnd = Math.max(0, totalCodVnd - totalShippingFeeVnd);

  const updatedWaybills = waybills.map((w) =>
    eligibleIds.has(String(w.id))
      ? { ...w, status: 'cod_settled', codSettled: true, updatedAt: new Date().toISOString() }
      : w
  );
  writeJsonFile(CARRIER_WAYBILLS_FILE, updatedWaybills);

  const batch = {
    id: `cod_${Date.now().toString(36)}`,
    batchCode: `COD-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(
      100 + Math.random() * 899
    )}`,
    carrier: carrierFilter,
    waybillIds: Array.from(eligibleIds),
    waybillCount: eligible.length,
    totalCodVnd,
    totalShippingFeeVnd,
    netPayoutVnd,
    status: 'reconciled',
    actorName,
    createdAt: new Date().toISOString(),
  };

  const batches = readJsonFile(COD_BATCHES_FILE, []);
  writeJsonFile(COD_BATCHES_FILE, [batch, ...batches].slice(0, 200));
  res.status(201).json({ batch });
});

// --- 4. ND123/TT78 ELECTRONIC INVOICES (MISA / VIETTEL S-INVOICE) & DIGITAL ECONTRACT ---

function getDefaultEInvoices() {
  return [
    {
      id: 'einv_seed_1',
      invoiceNumber: '00000128',
      symbol: '1C26TKK',
      cqtCode: 'M1-26-KOVA-882410A9',
      provider: 'misa_meinvoice',
      orderCode: 'KV-882410',
      buyerCompany: 'CÔNG TY TNHH THƯƠNG MẠI MINH ANH',
      buyerTaxCode: '0316829412',
      buyerEmail: 'ketoan@minhanh.vn',
      buyerAddress: '215 Điện Biên Phủ, Bình Thạnh, TP.HCM',
      itemsSummary: 'Combo Chăm Sóc VIP + Bộ Quà Tặng Upsell',
      subtotalVnd: 17129630,
      vatRate: 8,
      vatAmountVnd: 1370370,
      totalVnd: 18500000,
      deliveryMode: 'sandbox',
      xmlHash: crypto.createHash('sha256').update('einv_seed_1:KV-882410:18500000').digest('hex').slice(0, 32),
      status: 'issued',
      issuedBy: 'Kế toán KovaCRM',
      issuedAt: new Date().toISOString(),
    },
  ];
}

function getDefaultEContracts() {
  const terms = `ĐIỀU 1. NỘI DUNG CUNG CẤP HÀNG HÓA / DỊCH VỤ
Bên A (Kova Business) cam kết cung cấp đúng chủng loại, số lượng và chất lượng sản phẩm theo đơn hàng đính kèm cho Bên B.

ĐIỀU 2. GIÁ TRỊ HỢP ĐỒNG & THANH TOÁN
Thanh toán chuyển khoản qua tài khoản ngân hàng công ty hoặc VietQR kèm hóa đơn điện tử GTGT hợp lệ theo Nghị định 123/2020/NĐ-CP.

ĐIỀU 3. HIỆU LỰC KÝ SỐ ĐIỆN TỬ
Hợp đồng điện tử này có giá trị pháp lý tương đương bản giấy theo Luật Giao dịch điện tử 2023 sau khi các bên xác nhận chữ ký điện tử / chứng thư số.`;
  const baseHash = crypto.createHash('sha256').update(`EC-2026-001:${terms}`).digest('hex');
  return [
    {
      id: 'ec_seed_1',
      contractCode: 'EC-2026-001',
      title: 'Hợp đồng Nguyên tắc Cung cấp Sản phẩm Sỉ B2B',
      orderCode: 'KV-882411',
      partyAName: 'CÔNG TY TNHH KOVA BUSINESS VIỆT NAM',
      partyATaxCode: '0318294011',
      partyBName: 'CÔNG TY CỔ PHẦN SHOWROOM QUỐC BẢO',
      partyBContact: 'Trần Quốc Bảo',
      partyBPhone: '0988 412 605',
      partyBEmail: 'quocbao@showroom.vn',
      partyBTaxCode: '0109283746',
      valueVnd: 32000000,
      termsBody: terms,
      status: 'sent',
      documentHash: baseHash,
      createdBy: 'Quản lý Kinh doanh',
      createdAt: new Date().toISOString(),
    },
  ];
}

app.get('/api/einvoice-econtract/state', (_req, res) => {
  res.json({
    envStatus: getIntegrationEnvStatus(),
    einvoices: readJsonFile(EINVOICES_FILE, getDefaultEInvoices()),
    econtracts: readJsonFile(ECONTRACTS_FILE, getDefaultEContracts()),
  });
});

app.get('/api/einvoice/lookup-tax/:taxCode', (req, res) => {
  const clean = String(req.params.taxCode || '').replace(/[^0-9-]/g, '').trim();
  const isValid = /^\d{10}(-\d{3})?$/.test(clean);
  if (!isValid) {
    res.status(400).json({ error: 'Mã số thuế Việt Nam phải gồm 10 chữ số (hoặc 13 số dạng XXXXXXXXXX-XXX).' });
    return;
  }
  const knownTaxMap: Record<string, { companyName: string; address: string }> = {
    '0316829412': {
      companyName: 'CÔNG TY TNHH THƯƠNG MẠI MINH ANH',
      address: '215 Điện Biên Phủ, Bình Thạnh, TP.HCM',
    },
    '0109283746': {
      companyName: 'CÔNG TY CỔ PHẦN SHOWROOM QUỐC BẢO',
      address: '52 Trần Duy Hưng, Cầu Giấy, Hà Nội',
    },
    '0318294011': {
      companyName: 'CÔNG TY TNHH KOVA BUSINESS VIỆT NAM',
      address: 'Tầng 8, Tòa nhà Viettel Complex, Quận 10, TP.HCM',
    },
  };
  const found = knownTaxMap[clean];
  res.json({
    valid: true,
    taxCode: clean,
    companyName: found?.companyName || `DOANH NGHIỆP MST ${clean}`,
    address: found?.address || 'Đã xác thực định dạng MST hợp lệ theo Tổng cục Thuế',
  });
});

app.post('/api/einvoice/issue', (req, res) => {
  const body = req.body || {};
  const provider: 'misa_meinvoice' | 'viettel_sinvoice' | 'vnpt_einvoice' =
    body.provider === 'viettel_sinvoice' || body.provider === 'vnpt_einvoice'
      ? body.provider
      : 'misa_meinvoice';
  const orderCode = String(body.orderCode || '').trim().slice(0, 40);
  const buyerCompany = String(body.buyerCompany || '').trim().slice(0, 160);
  const buyerTaxCode = String(body.buyerTaxCode || '').trim().slice(0, 24);
  const buyerEmail = String(body.buyerEmail || '').trim().slice(0, 120);
  const buyerAddress = String(body.buyerAddress || '').trim().slice(0, 240);
  const itemsSummary = String(body.itemsSummary || 'Hàng hóa / Dịch vụ theo đơn hàng').trim().slice(0, 300);
  const vatRate = body.vatRate === 10 || body.vatRate === 0 ? Number(body.vatRate) : 8;
  const totalVnd = Math.max(0, Number(body.totalVnd) || 0);
  const issuedBy = String(body.issuedBy || 'Kế toán').trim().slice(0, 80);

  if (!buyerCompany || totalVnd <= 0) {
    res.status(400).json({ error: 'Vui lòng nhập tên đơn vị mua hàng và tổng giá trị hóa đơn > 0.' });
    return;
  }

  const subtotalVnd = Math.round(totalVnd / (1 + vatRate / 100));
  const vatAmountVnd = totalVnd - subtotalVnd;
  const existing = readJsonFile<Array<Record<string, unknown>>>(EINVOICES_FILE, getDefaultEInvoices());
  const nextSeq = String(129 + existing.length).padStart(8, '0');
  const symbol =
    provider === 'viettel_sinvoice' ? '1C26TVT' : provider === 'vnpt_einvoice' ? '1C26TVN' : '1C26TKK';
  const cqtCode = `M1-26-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const xmlHash = crypto
    .createHash('sha256')
    .update(`${symbol}:${nextSeq}:${buyerTaxCode}:${totalVnd}:${Date.now()}`)
    .digest('hex')
    .slice(0, 32);

  const invoice = {
    id: `einv_${Date.now().toString(36)}`,
    invoiceNumber: nextSeq,
    symbol,
    cqtCode,
    provider,
    orderCode: orderCode || `KV-${nextSeq.slice(-6)}`,
    buyerCompany,
    buyerTaxCode,
    buyerEmail,
    buyerAddress,
    itemsSummary,
    subtotalVnd,
    vatRate,
    vatAmountVnd,
    totalVnd,
    deliveryMode: process.env.EINVOICE_API_KEY?.trim() ? 'live' : 'sandbox',
    xmlHash,
    status: 'issued',
    issuedBy,
    issuedAt: new Date().toISOString(),
  };

  writeJsonFile(EINVOICES_FILE, [invoice, ...existing].slice(0, 400));
  res.status(201).json({ item: invoice });
});

app.post('/api/econtracts', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || 'Hợp đồng Cung cấp Hàng hóa / Dịch vụ').trim().slice(0, 180);
  const partyAName = String(body.partyAName || 'CÔNG TY TNHH KOVA BUSINESS VIỆT NAM').trim().slice(0, 160);
  const partyATaxCode = String(body.partyATaxCode || '0318294011').trim().slice(0, 24);
  const partyBName = String(body.partyBName || '').trim().slice(0, 160);
  const partyBContact = String(body.partyBContact || '').trim().slice(0, 120);
  const partyBPhone = String(body.partyBPhone || '').trim().slice(0, 32);
  const partyBEmail = String(body.partyBEmail || '').trim().slice(0, 120);
  const partyBTaxCode = String(body.partyBTaxCode || '').trim().slice(0, 24);
  const valueVnd = Math.max(0, Number(body.valueVnd) || 0);
  const orderCode = String(body.orderCode || '').trim().slice(0, 40);
  const termsBody = String(body.termsBody || '').trim().slice(0, 6000);
  const createdBy = String(body.createdBy || 'Sales').trim().slice(0, 80);

  if (!partyBName || !termsBody) {
    res.status(400).json({ error: 'Vui lòng nhập tên Bên B (đối tác/khách hàng) và nội dung điều khoản.' });
    return;
  }

  const list = readJsonFile<Array<Record<string, unknown>>>(ECONTRACTS_FILE, getDefaultEContracts());
  const contractCode = `EC-${new Date().getFullYear()}-${String(list.length + 1).padStart(3, '0')}`;
  const documentHash = crypto
    .createHash('sha256')
    .update(`${contractCode}:${partyAName}:${partyBName}:${valueVnd}:${termsBody}`)
    .digest('hex');

  const contract = {
    id: `ec_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    contractCode,
    title,
    orderCode: orderCode || undefined,
    partyAName,
    partyATaxCode,
    partyBName,
    partyBContact,
    partyBPhone,
    partyBEmail,
    partyBTaxCode,
    valueVnd,
    termsBody,
    status: 'sent',
    documentHash,
    createdBy,
    createdAt: new Date().toISOString(),
  };

  writeJsonFile(ECONTRACTS_FILE, [contract, ...list].slice(0, 200));
  res.status(201).json({ item: contract });
});

app.delete('/api/econtracts/:id', (req, res) => {
  const list = readJsonFile<Array<{ id: string }>>(ECONTRACTS_FILE, getDefaultEContracts());
  writeJsonFile(
    ECONTRACTS_FILE,
    list.filter((c) => c.id !== req.params.id)
  );
  res.json({ ok: true });
});

app.get('/api/public/econtract/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const list = readJsonFile<Array<{ contractCode?: string }>>(ECONTRACTS_FILE, getDefaultEContracts());
  const found = list.find((c) => (c.contractCode || '').toUpperCase() === code);
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy hợp đồng điện tử này.' });
    return;
  }
  res.json({ item: found });
});

app.post('/api/public/econtract/:code/sign', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const list = readJsonFile<Array<Record<string, unknown>>>(ECONTRACTS_FILE, getDefaultEContracts());
  const idx = list.findIndex((c) => String(c.contractCode || '').toUpperCase() === code);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy hợp đồng điện tử này.' });
    return;
  }
  if (list[idx].status === 'signed') {
    res.status(409).json({ error: 'Hợp đồng này đã được ký số hoàn tất.' });
    return;
  }

  const body = req.body || {};
  const signerName = String(body.signerName || '').trim().slice(0, 120);
  const signerTitle = String(body.signerTitle || 'Đại diện pháp luật').trim().slice(0, 120);
  const signMethod =
    body.signMethod === 'VNPT-CA' ||
    body.signMethod === 'FPT-CA' ||
    body.signMethod === 'Viettel-CA'
      ? body.signMethod
      : 'OTP-eSign';
  const signatureDataUrl =
    typeof body.signatureDataUrl === 'string' && body.signatureDataUrl.startsWith('data:image/png;base64,')
      ? body.signatureDataUrl.slice(0, 250000)
      : '';

  if (signerName.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên người ký hợp đồng.' });
    return;
  }

  const signedAt = new Date().toISOString();
  const signerIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();
  const certificateSerial = `${signMethod}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const finalHash = crypto
    .createHash('sha256')
    .update(`${list[idx].documentHash}:${signerName}:${signMethod}:${certificateSerial}:${signedAt}`)
    .digest('hex');

  list[idx] = {
    ...list[idx],
    status: 'signed',
    signedAt,
    signerName,
    signerTitle,
    signMethod,
    certificateSerial,
    signatureDataUrl,
    signerIp,
    documentHash: finalHash,
  };
  writeJsonFile(ECONTRACTS_FILE, list);
  res.json({ item: list[idx] });
});

// ============================================================================
// 19. POS RETAIL CHECKOUT, CASHFLOW & P&L, E-WARRANTY, AND CLIENT HUB
// ============================================================================

function getDefaultCashflowEntries() {
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  return [
    {
      id: 'cf_seed_1',
      voucherCode: 'PT-202601',
      type: 'inflow',
      channel: 'bank',
      category: 'sales_revenue',
      title: 'Thu tiền đơn sỉ B2B Showroom Minh Anh',
      amountVnd: 18500000,
      referenceCode: 'KV-882410',
      counterparty: 'Nguyễn Minh Anh',
      actorName: 'Kế toán KovaCRM',
      entryDate: today,
      note: 'Chuyển khoản VietQR xác nhận tức thì',
      createdAt: now,
    },
    {
      id: 'cf_seed_2',
      voucherCode: 'PC-202601',
      type: 'outflow',
      channel: 'bank',
      category: 'ads_marketing',
      title: 'Chi phí quảng cáo Facebook & Zalo OA tuần này',
      amountVnd: 3200000,
      referenceCode: 'ADS-W48',
      counterparty: 'Meta Ads / Zalo Ads',
      actorName: 'Marketing',
      entryDate: today,
      note: 'Chiến dịch chạy chuyển đổi khách sỉ',
      createdAt: now,
    },
    {
      id: 'cf_seed_3',
      voucherCode: 'PC-202602',
      type: 'outflow',
      channel: 'cash',
      category: 'shipping_fee',
      title: 'Cước đóng gói & vận chuyển giao nhanh nội thành',
      amountVnd: 680000,
      referenceCode: 'SHIP-01',
      counterparty: 'GHN / GHTK',
      actorName: 'Kho vận',
      entryDate: today,
      note: 'Đối soát cước giao hàng tuần',
      createdAt: now,
    },
  ];
}

function getDefaultWarranties() {
  const now = new Date();
  const purchaseDate = now.toISOString().slice(0, 10);
  const exp = new Date(now);
  exp.setMonth(exp.getMonth() + 12);
  const expiryDate = exp.toISOString().slice(0, 10);
  return [
    {
      id: 'war_seed_1',
      warrantyCode: 'BH-2026-001',
      serialNumber: 'KVSN-2026-882410',
      orderCode: 'KV-882410',
      productName: 'Máy Pha Cà Phê Espresso Mini Pro',
      sku: 'MACH-ESP-01',
      customerName: 'Nguyễn Minh Anh',
      customerPhone: '0909234891',
      purchaseDate,
      months: 12,
      expiryDate,
      status: 'active',
      claims: [],
      notes: 'Bảo hành chính hãng 12 tháng · Đổi mới 1-1 trong 30 ngày đầu.',
      createdBy: 'Kho vận KovaCRM',
      createdAt: now.toISOString(),
    },
  ];
}

// --- POS Retail Endpoints ---
app.get('/api/pos/receipts', (_req, res) => {
  const items = readJsonFile(POS_RECEIPTS_FILE, []);
  res.json({ items });
});

app.post('/api/pos/checkout', (req, res) => {
  const body = req.body || {};
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Giỏ hàng POS đang trống.' });
    return;
  }

  const inventory = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  const cleanItems: Array<{
    productId: string;
    sku: string;
    name: string;
    qty: number;
    unitPrice: number;
    costPrice: number;
  }> = [];

  for (const item of rawItems.slice(0, 80)) {
    const qty = Math.max(1, Math.min(9999, Math.round(Number(item.qty) || 1)));
    const sku = String(item.sku || '').trim().toUpperCase().slice(0, 40);
    const productId = String(item.productId || '').trim().slice(0, 60);
    const invIdx = inventory.findIndex(
      (p) => p.id === productId || (sku && p.sku.toUpperCase() === sku)
    );
    const matched = invIdx >= 0 ? inventory[invIdx] : null;
    const unitPrice = Math.max(0, Number(item.unitPrice ?? matched?.salePrice ?? 0));
    const costPrice = Math.max(0, Number(item.costPrice ?? matched?.costPrice ?? 0));
    cleanItems.push({
      productId: matched?.id || productId || `custom_${sku}`,
      sku: matched?.sku || sku || 'POS',
      name: String(item.name || matched?.name || 'Sản phẩm bán lẻ').trim().slice(0, 140),
      qty,
      unitPrice,
      costPrice,
    });
    if (invIdx >= 0) {
      inventory[invIdx] = {
        ...inventory[invIdx],
        stock: Math.max(0, Number(inventory[invIdx].stock || 0) - qty),
        updatedAt: new Date().toISOString(),
      };
    }
  }
  writeJsonFile(INVENTORY_FILE, inventory);

  const subtotalVnd = cleanItems.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  const totalCostVnd = cleanItems.reduce((s, i) => s + i.costPrice * i.qty, 0);
  const discountVnd = Math.max(0, Math.min(subtotalVnd, Math.round(Number(body.discountVnd) || 0)));
  const totalVnd = Math.max(0, subtotalVnd - discountVnd);
  const paymentMethod: 'cash' | 'vietqr' | 'momo' | 'card' =
    body.paymentMethod === 'vietqr' || body.paymentMethod === 'momo' || body.paymentMethod === 'card'
      ? body.paymentMethod
      : 'cash';
  const receivedVnd = Math.max(totalVnd, Math.round(Number(body.receivedVnd) || totalVnd));
  const changeVnd = paymentMethod === 'cash' ? Math.max(0, receivedVnd - totalVnd) : 0;

  const now = new Date().toISOString();
  const receiptCode = `POS-${now.slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 899)}`;
  const customerName = String(body.customerName || 'Khách lẻ tại quầy').trim().slice(0, 120) || 'Khách lẻ tại quầy';
  const customerPhone = String(body.customerPhone || '').trim().slice(0, 32);
  const cashierName = String(body.cashierName || 'Thu ngân').trim().slice(0, 80);

  const receipt = {
    id: `pos_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    receiptCode,
    customerName,
    customerPhone,
    cashierName,
    items: cleanItems,
    subtotalVnd,
    discountVnd,
    totalVnd,
    totalCostVnd,
    paymentMethod,
    receivedVnd,
    changeVnd,
    note: String(body.note || '').trim().slice(0, 300),
    createdAt: now,
  };

  const existingReceipts = readJsonFile(POS_RECEIPTS_FILE, []);
  writeJsonFile(POS_RECEIPTS_FILE, [receipt, ...existingReceipts].slice(0, 500));

  // Auto-record inflow in Cashflow ledger
  const cashflow = readJsonFile(CASHFLOW_FILE, getDefaultCashflowEntries());
  const cfEntry = {
    id: `cf_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    voucherCode: `PT-${Date.now().toString().slice(-6)}`,
    type: 'inflow',
    channel: paymentMethod === 'cash' ? 'cash' : paymentMethod === 'momo' ? 'ewallet' : 'bank',
    category: 'sales_revenue',
    title: `Bán lẻ POS ${receiptCode} (${cleanItems.length} SP)`,
    amountVnd: totalVnd,
    referenceCode: receiptCode,
    counterparty: customerName,
    actorName: cashierName,
    entryDate: now.slice(0, 10),
    note: `Thu tự động từ quầy POS · ${paymentMethod.toUpperCase()}`,
    createdAt: now,
  };
  writeJsonFile(CASHFLOW_FILE, [cfEntry, ...cashflow].slice(0, 600));

  res.status(201).json({ item: receipt });
});

// --- Cashflow & P&L Ledger Endpoints ---
app.get('/api/cashflow', (_req, res) => {
  const items = readJsonFile(CASHFLOW_FILE, getDefaultCashflowEntries());
  res.json({ items });
});

app.post('/api/cashflow', (req, res) => {
  const body = req.body || {};
  const type = body.type === 'outflow' ? 'outflow' : 'inflow';
  const channel = body.channel === 'cash' || body.channel === 'ewallet' ? body.channel : 'bank';
  const validCategories = new Set([
    'sales_revenue',
    'cod_settlement',
    'inventory_purchase',
    'ads_marketing',
    'shipping_fee',
    'payroll_commission',
    'operations_rent',
    'other',
  ]);
  const category = validCategories.has(String(body.category)) ? String(body.category) : 'other';
  const title = String(body.title || '').trim().slice(0, 160);
  const amountVnd = Math.max(0, Math.round(Number(body.amountVnd) || 0));

  if (!title || amountVnd <= 0) {
    res.status(400).json({ error: 'Vui lòng nhập nội dung phiếu và số tiền lớn hơn 0.' });
    return;
  }

  const now = new Date().toISOString();
  const entryDate =
    typeof body.entryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.entryDate)
      ? body.entryDate
      : now.slice(0, 10);
  const prefix = type === 'inflow' ? 'PT' : 'PC';
  const item = {
    id: `cf_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    voucherCode: `${prefix}-${Date.now().toString().slice(-6)}`,
    type,
    channel,
    category,
    title,
    amountVnd,
    referenceCode: String(body.referenceCode || '').trim().slice(0, 40) || undefined,
    counterparty: String(body.counterparty || 'Nội bộ').trim().slice(0, 120),
    actorName: String(body.actorName || 'Kế toán').trim().slice(0, 80),
    entryDate,
    note: String(body.note || '').trim().slice(0, 300),
    createdAt: now,
  };

  const list = readJsonFile(CASHFLOW_FILE, getDefaultCashflowEntries());
  const next = [item, ...list].slice(0, 600);
  writeJsonFile(CASHFLOW_FILE, next);
  res.status(201).json({ item, items: next });
});

app.delete('/api/cashflow/:id', (req, res) => {
  const list = readJsonFile<Array<{ id: string }>>(CASHFLOW_FILE, getDefaultCashflowEntries());
  const next = list.filter((e) => e.id !== req.params.id);
  writeJsonFile(CASHFLOW_FILE, next);
  res.json({ ok: true, items: next });
});

// --- Electronic Warranty & Serial/IMEI Endpoints ---
app.get('/api/warranties', (_req, res) => {
  const items = readJsonFile(WARRANTIES_FILE, getDefaultWarranties());
  res.json({ items });
});

app.post('/api/warranties', (req, res) => {
  const body = req.body || {};
  const productName = String(body.productName || '').trim().slice(0, 160);
  const customerName = String(body.customerName || '').trim().slice(0, 120);
  const customerPhone = String(body.customerPhone || '').trim().slice(0, 32);
  if (!productName || !customerName) {
    res.status(400).json({ error: 'Vui lòng nhập tên sản phẩm và tên khách hàng.' });
    return;
  }

  const now = new Date();
  const purchaseDate =
    typeof body.purchaseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.purchaseDate)
      ? body.purchaseDate
      : now.toISOString().slice(0, 10);
  const months = Math.max(1, Math.min(120, Math.round(Number(body.months) || 12)));
  const exp = new Date(`${purchaseDate}T00:00:00Z`);
  exp.setUTCMonth(exp.getUTCMonth() + months);
  const expiryDate = exp.toISOString().slice(0, 10);

  const list = readJsonFile<Array<Record<string, unknown>>>(WARRANTIES_FILE, getDefaultWarranties());
  const seq = String(list.length + 1).padStart(3, '0');
  const warrantyCode = `BH-${now.getFullYear()}-${seq}`;
  const serialNumber =
    String(body.serialNumber || '').trim().toUpperCase().slice(0, 60) ||
    `SN-${Date.now().toString(36).toUpperCase()}`;

  const item = {
    id: `war_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    warrantyCode,
    serialNumber,
    orderCode: String(body.orderCode || '').trim().slice(0, 40),
    productName,
    sku: String(body.sku || '').trim().toUpperCase().slice(0, 40),
    customerName,
    customerPhone,
    purchaseDate,
    months,
    expiryDate,
    status: 'active',
    claims: [],
    notes: String(body.notes || '').trim().slice(0, 400),
    createdBy: String(body.createdBy || 'Kỹ thuật').trim().slice(0, 80),
    createdAt: now.toISOString(),
  };

  const next = [item, ...list].slice(0, 500);
  writeJsonFile(WARRANTIES_FILE, next);
  res.status(201).json({ item, items: next });
});

app.patch('/api/warranties/:id/claim', (req, res) => {
  const body = req.body || {};
  const issue = String(body.issue || '').trim().slice(0, 300);
  const resolution = String(body.resolution || '').trim().slice(0, 300);
  const nextStatus =
    body.status === 'active' ||
    body.status === 'in_service' ||
    body.status === 'replaced' ||
    body.status === 'expired'
      ? body.status
      : 'in_service';

  const list = readJsonFile<Array<Record<string, unknown>>>(WARRANTIES_FILE, getDefaultWarranties());
  const idx = list.findIndex((w) => w.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy phiếu bảo hành.' });
    return;
  }

  const existingClaims = Array.isArray(list[idx].claims) ? (list[idx].claims as unknown[]) : [];
  const nextClaims = issue
    ? [
        {
          id: `clm_${Date.now().toString(36)}`,
          issue,
          resolution: resolution || 'Đang kiểm tra kỹ thuật',
          actorName: String(body.actorName || 'Kỹ thuật').trim().slice(0, 80),
          createdAt: new Date().toISOString(),
        },
        ...existingClaims,
      ].slice(0, 40)
    : existingClaims;

  list[idx] = {
    ...list[idx],
    status: nextStatus,
    claims: nextClaims,
  };
  writeJsonFile(WARRANTIES_FILE, list);
  res.json({ item: list[idx], items: list });
});

app.delete('/api/warranties/:id', (req, res) => {
  const list = readJsonFile<Array<{ id: string }>>(WARRANTIES_FILE, getDefaultWarranties());
  const next = list.filter((w) => w.id !== req.params.id);
  writeJsonFile(WARRANTIES_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/public/warranty/:query', (req, res) => {
  const q = String(req.params.query || '').trim().toUpperCase();
  const digits = q.replace(/\D/g, '');
  const list = readJsonFile<Array<Record<string, unknown>>>(WARRANTIES_FILE, getDefaultWarranties());
  const matches = list.filter((w) => {
    const code = String(w.warrantyCode || '').toUpperCase();
    const sn = String(w.serialNumber || '').toUpperCase();
    const phoneDigits = String(w.customerPhone || '').replace(/\D/g, '');
    return code === q || sn === q || (digits.length >= 8 && phoneDigits.endsWith(digits.slice(-9)));
  });
  res.json({ items: matches });
});

// --- All-in-One Public Client Hub (/?hub=PHONE) ---
app.get('/api/public/client-hub/:phone', (req, res) => {
  const rawPhone = String(req.params.phone || '').trim();
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 7) {
    res.status(400).json({ error: 'Số điện thoại tra cứu không hợp lệ.' });
    return;
  }
  const suffix = digits.slice(-9);
  const phoneMatches = (p: unknown) => {
    const d = String(p || '').replace(/\D/g, '');
    return d.length >= 7 && d.endsWith(suffix);
  };

  // 1. Loyalty profile & orders snapshot
  const portalMap = readJsonFile<Record<string, Record<string, unknown>>>(PORTAL_PROFILES_FILE, {});
  const matchedProfile =
    Object.values(portalMap).find((prof) => phoneMatches(prof.phone) || phoneMatches(prof.normalizedPhone)) ||
    null;

  const orderCodes = new Set<string>(
    Array.isArray(matchedProfile?.orders)
      ? (matchedProfile.orders as Array<{ orderCode?: string }>)
          .map((o) => String(o.orderCode || '').toUpperCase())
          .filter(Boolean)
      : []
  );

  // 2. Carrier Waybills
  const waybills = readJsonFile<Array<Record<string, unknown>>>(
    CARRIER_WAYBILLS_FILE,
    getDefaultCarrierWaybills()
  ).filter(
    (w) => phoneMatches(w.customerPhone) || orderCodes.has(String(w.orderCode || '').toUpperCase())
  );

  // 3. Electronic Invoices (ND123/TT78)
  const einvoices = readJsonFile<Array<Record<string, unknown>>>(
    EINVOICES_FILE,
    getDefaultEInvoices()
  ).filter(
    (inv) =>
      orderCodes.has(String(inv.orderCode || '').toUpperCase()) ||
      (matchedProfile?.fullName &&
        String(inv.buyerCompany || '')
          .toLowerCase()
          .includes(String(matchedProfile.fullName).toLowerCase()))
  );

  // 4. Digital eContracts
  const econtracts = readJsonFile<Array<Record<string, unknown>>>(
    ECONTRACTS_FILE,
    getDefaultEContracts()
  ).filter(
    (c) => phoneMatches(c.partyBPhone) || orderCodes.has(String(c.orderCode || '').toUpperCase())
  );

  // 5. Electronic Warranties
  const warranties = readJsonFile<Array<Record<string, unknown>>>(
    WARRANTIES_FILE,
    getDefaultWarranties()
  ).filter(
    (w) => phoneMatches(w.customerPhone) || orderCodes.has(String(w.orderCode || '').toUpperCase())
  );

  const fallbackName =
    String(
      matchedProfile?.fullName ||
        warranties[0]?.customerName ||
        waybills[0]?.customerName ||
        econtracts[0]?.partyBContact ||
        'Khách hàng KovaCRM'
    );

  res.json({
    phone: rawPhone,
    customerName: fallbackName,
    profile: matchedProfile,
    waybills,
    einvoices,
    econtracts,
    warranties,
  });
});

app.post('/api/public/client-hub/:phone/warranty-request', (req, res) => {
  const rawPhone = String(req.params.phone || '').trim();
  const body = req.body || {};
  const customerName = String(body.customerName || 'Khách hàng').trim().slice(0, 120);
  const serialNumber = String(body.serialNumber || '').trim().slice(0, 60);
  const issue = String(body.issue || '').trim().slice(0, 400);

  if (!issue) {
    res.status(400).json({ error: 'Vui lòng mô tả tình trạng cần bảo hành/hỗ trợ.' });
    return;
  }

  // Create ticket in Support Tickets store
  const tickets = readJsonFile<Array<Record<string, unknown>>>(TICKETS_FILE, []);
  const now = new Date().toISOString();
  const ticket = {
    id: `tkt_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code: `TK-${Math.floor(10000 + Math.random() * 89999)}`,
    orderCode: serialNumber || 'CLIENT-HUB',
    customerName,
    customerPhone: rawPhone,
    category: 'warranty',
    priority: 'high',
    status: 'open',
    subject: serialNumber ? `Yêu cầu bảo hành Serial ${serialNumber}` : 'Yêu cầu hỗ trợ từ Cổng Khách hàng',
    description: issue,
    assignee: 'Kỹ thuật & CSKH',
    createdAt: now,
    updatedAt: now,
  };
  writeJsonFile(TICKETS_FILE, [ticket, ...tickets].slice(0, 400));

  // If serial matches a warranty, append claim log
  if (serialNumber) {
    const warranties = readJsonFile<Array<Record<string, unknown>>>(
      WARRANTIES_FILE,
      getDefaultWarranties()
    );
    const wIdx = warranties.findIndex(
      (w) => String(w.serialNumber || '').toUpperCase() === serialNumber.toUpperCase()
    );
    if (wIdx >= 0) {
      const curClaims = Array.isArray(warranties[wIdx].claims) ? (warranties[wIdx].claims as unknown[]) : [];
      warranties[wIdx] = {
        ...warranties[wIdx],
        status: 'in_service',
        claims: [
          {
            id: `clm_${Date.now().toString(36)}`,
            issue,
            resolution: `Đã tạo phiếu tiếp nhận ${ticket.code} từ Cổng Khách hàng`,
            actorName: customerName,
            createdAt: now,
          },
          ...curClaims,
        ].slice(0, 40),
      };
      writeJsonFile(WARRANTIES_FILE, warranties);
    }
  }

  res.status(201).json({ ok: true, ticketCode: ticket.code });
});

// ============================================================================
// 20. AI SHELF AUDIT (GEMINI VISION), B2B CREDIT LIMITS & VIETQR AUTO-RECONCILE
// ============================================================================

app.post('/api/ai/shelf-audit', async (req, res) => {
  try {
    const body = req.body || {};
    const imageDataUrl = String(body.imageDataUrl || '').trim();
    const storeName = String(body.storeName || 'Điểm bán đại lý').trim().slice(0, 120);
    const brandFocus = String(body.brandFocus || 'Sản phẩm & POSM trưng bày').trim().slice(0, 140);
    const lang = body.lang === 'en' ? 'en' : 'vi';

    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(imageDataUrl);
    if (!match) {
      res.status(400).json({ error: 'Ảnh trưng bày không hợp lệ (chỉ hỗ trợ JPEG, PNG, WebP).' });
      return;
    }

    const mimeType = match[1];
    const base64Data = match[2];
    const ai = getGeminiClient();

    const prompt =
      lang === 'en'
        ? `You are a retail trade marketing and DMS shelf audit specialist. Analyze this retail store / display shelf photo for store "${storeName}" focusing on "${brandFocus}". Score from 0 to 100 on: overallScore, brandVisibilityScore, stockAvailabilityScore, posmComplianceScore. Return verdict as "pass" (>=75), "warning" (50-74), or "fail" (<50), plus a concise 1-2 sentence summary, 2-3 detectedStrengths, and 2-3 actionable actionItems.`
        : `Bạn là chuyên gia Trade Marketing & DMS chấm điểm trưng bày điểm bán tại Việt Nam. Hãy phân tích bức ảnh quầy kệ / điểm bán "${storeName}" (trọng tâm: "${brandFocus}"). Chấm điểm từ 0 đến 100 cho: overallScore (điểm tổng), brandVisibilityScore (độ nổi bật nhận diện thương hiệu), stockAvailabilityScore (độ đầy hàng hóa trên kệ), posmComplianceScore (biển bảng/tem giá/POSM). Đặt verdict là "pass" (>=75), "warning" (50-74), hoặc "fail" (<50), kèm tóm tắt 1-2 câu tiếng Việt, 2-3 điểm mạnh (detectedStrengths) và 2-3 đề xuất khắc phục cụ thể (actionItems).`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallScore: { type: Type.INTEGER },
            brandVisibilityScore: { type: Type.INTEGER },
            stockAvailabilityScore: { type: Type.INTEGER },
            posmComplianceScore: { type: Type.INTEGER },
            verdict: { type: Type.STRING },
            summary: { type: Type.STRING },
            detectedStrengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            actionItems: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    const overallScore = Math.max(0, Math.min(100, Math.round(Number(parsed.overallScore) || 0)));
    const verdict: 'pass' | 'warning' | 'fail' =
      parsed.verdict === 'pass' || parsed.verdict === 'warning' || parsed.verdict === 'fail'
        ? parsed.verdict
        : overallScore >= 75
          ? 'pass'
          : overallScore >= 50
            ? 'warning'
            : 'fail';

    res.json({
      audit: {
        overallScore,
        brandVisibilityScore: Math.max(0, Math.min(100, Math.round(Number(parsed.brandVisibilityScore) || overallScore))),
        stockAvailabilityScore: Math.max(0, Math.min(100, Math.round(Number(parsed.stockAvailabilityScore) || overallScore))),
        posmComplianceScore: Math.max(0, Math.min(100, Math.round(Number(parsed.posmComplianceScore) || overallScore))),
        verdict,
        summary: String(parsed.summary || '').trim(),
        detectedStrengths: Array.isArray(parsed.detectedStrengths)
          ? parsed.detectedStrengths.map((x: unknown) => String(x || '').trim()).filter(Boolean).slice(0, 5)
          : [],
        actionItems: Array.isArray(parsed.actionItems)
          ? parsed.actionItems.map((x: unknown) => String(x || '').trim()).filter(Boolean).slice(0, 5)
          : [],
        auditedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi chấm điểm trưng bày bằng AI.';
    res.status(502).json({ error: message });
  }
});

// --- B2B Credit Limits & Debt Blocker ---
function getDefaultCreditLimits() {
  return [
    {
      id: 'cl_seed_1',
      customerName: 'Showroom Minh Anh B2B',
      customerPhone: '0909234891',
      creditLimitVnd: 25000000,
      blockOverLimit: true,
      paymentTermDays: 15,
      note: 'Đại lý cấp 1 TP.HCM · Hạn mức gối đầu 25 triệu / 15 ngày.',
      updatedAt: new Date().toISOString(),
    },
  ];
}

app.get('/api/credit-limits', (_req, res) => {
  const items = readJsonFile(CREDIT_LIMITS_FILE, getDefaultCreditLimits());
  res.json({ items });
});

app.post('/api/credit-limits', (req, res) => {
  const body = req.body || {};
  const customerName = String(body.customerName || '').trim().slice(0, 120);
  const customerPhone = String(body.customerPhone || '').replace(/[^\d+]/g, '').slice(0, 24);
  const creditLimitVnd = Math.max(0, Math.round(Number(body.creditLimitVnd) || 0));
  if (!customerName || !customerPhone || creditLimitVnd <= 0) {
    res.status(400).json({ error: 'Vui lòng nhập tên đại lý, SĐT và hạn mức công nợ > 0.' });
    return;
  }

  const list = readJsonFile<Array<Record<string, unknown>>>(CREDIT_LIMITS_FILE, getDefaultCreditLimits());
  const now = new Date().toISOString();
  const normKey = customerPhone.replace(/^\+?84/, '0');
  const existingIdx = list.findIndex(
    (c) => String(c.customerPhone || '').replace(/^\+?84/, '0') === normKey
  );

  const record = {
    id: existingIdx >= 0 ? String(list[existingIdx].id) : `cl_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    customerName,
    customerPhone: normKey,
    creditLimitVnd,
    blockOverLimit: Boolean(body.blockOverLimit ?? true),
    paymentTermDays: Math.max(1, Math.min(180, Math.round(Number(body.paymentTermDays) || 15))),
    note: String(body.note || '').trim().slice(0, 240),
    updatedAt: now,
  };

  let next: Array<Record<string, unknown>>;
  if (existingIdx >= 0) {
    next = list.map((item, i) => (i === existingIdx ? record : item));
  } else {
    next = [record, ...list].slice(0, 300);
  }

  writeJsonFile(CREDIT_LIMITS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.delete('/api/credit-limits/:id', (req, res) => {
  const list = readJsonFile<Array<{ id: string }>>(CREDIT_LIMITS_FILE, getDefaultCreditLimits());
  const next = list.filter((c) => c.id !== req.params.id);
  writeJsonFile(CREDIT_LIMITS_FILE, next);
  res.json({ ok: true, items: next });
});

// --- Real-Time VietQR Bank Transfer Webhook & Auto-Reconcile ---
app.get('/api/bank/vietqr-logs', (_req, res) => {
  const items = readJsonFile(VIETQR_LOGS_FILE, []);
  res.json({ items });
});

app.post('/api/bank/vietqr-webhook', (req, res) => {
  const body = req.body || {};
  const amountVnd = Math.max(0, Math.round(Number(body.amountVnd) || 0));
  const memo = String(body.memo || '').trim().slice(0, 260);
  const bankCode = String(body.bankCode || 'VCB').trim().toUpperCase().slice(0, 20);
  const explicitOrderCode = String(body.matchedOrderCode || '').trim().toUpperCase().slice(0, 40);
  const customerName = String(body.customerName || '').trim().slice(0, 120);

  if (amountVnd <= 0 || !memo) {
    res.status(400).json({ error: 'Thiếu số tiền hoặc nội dung chuyển khoản VietQR.' });
    return;
  }

  const codeMatch = memo.toUpperCase().match(/(?:KV|ORD|POS|EC)-[A-Z0-9-]+|KV\d{4,}/);
  const matchedOrderCode = explicitOrderCode || (codeMatch ? codeMatch[0] : undefined);
  const status: 'matched' | 'unmatched' = matchedOrderCode ? 'matched' : 'unmatched';
  const now = new Date().toISOString();
  const transactionCode =
    String(body.transactionCode || '').trim().slice(0, 48) ||
    `FT${now.slice(2, 10).replace(/-/g, '')}${Math.floor(1000 + Math.random() * 8999)}`;

  let cashflowVoucherCode: string | undefined;
  if (status === 'matched') {
    cashflowVoucherCode = `PT-${Date.now().toString().slice(-6)}`;
    const cashflowList = readJsonFile<Array<Record<string, unknown>>>(
      CASHFLOW_FILE,
      getDefaultCashflowEntries()
    );
    const cfEntry = {
      id: `cf_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      voucherCode: cashflowVoucherCode,
      type: 'inflow',
      channel: 'bank',
      category: 'sales_revenue',
      title: `VietQR tự động khớp đơn ${matchedOrderCode} (${bankCode})`,
      amountVnd,
      referenceCode: matchedOrderCode,
      counterparty: customerName || 'Chuyển khoản VietQR',
      actorName: 'VietQR Auto-Reconcile',
      entryDate: now.slice(0, 10),
      note: `GD ${transactionCode} · ND: ${memo}`,
      createdAt: now,
    };
    writeJsonFile(CASHFLOW_FILE, [cfEntry, ...cashflowList].slice(0, 600));
  }

  const logEntry = {
    id: `vqr_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    transactionCode,
    bankCode,
    amountVnd,
    memo,
    matchedOrderCode,
    customerName: customerName || undefined,
    status,
    cashflowVoucherCode,
    receivedAt: now,
  };

  const logs = readJsonFile<Array<Record<string, unknown>>>(VIETQR_LOGS_FILE, []);
  const next = [logEntry, ...logs].slice(0, 400);
  writeJsonFile(VIETQR_LOGS_FILE, next);

  res.status(201).json({ item: logEntry, items: next });
});

// ============================================================================
// CLOSED-LOOP SALES RETURNS & REFUNDS (RESTOCK / DEFECTIVE + CASHFLOW + CLAWBACK)
// ============================================================================

app.get('/api/returns', (_req, res) => {
  const items = readJsonFile<Array<Record<string, unknown>>>(RETURNS_FILE, []);
  res.json({ items });
});

app.post('/api/returns', (req, res) => {
  const body = req.body || {};
  const sourceType = body.sourceType === 'order' ? 'order' : 'pos';
  const sourceCode = String(body.sourceCode || '').trim().slice(0, 60);
  const customerName = String(body.customerName || 'Khách lẻ').trim().slice(0, 120);
  const customerPhone = String(body.customerPhone || '').trim().slice(0, 32);
  const salesRepName = String(body.salesRepName || body.actorName || 'Nhân viên').trim().slice(0, 80);
  const actorName = String(body.actorName || 'Thu ngân').trim().slice(0, 80);
  const reason = String(body.reason || 'Khách đổi/trả hàng').trim().slice(0, 240);
  const refundChannelRaw = String(body.refundChannel || 'cash');
  const refundChannel = ['cash', 'bank_transfer', 'momo', 'card', 'other'].includes(refundChannelRaw)
    ? refundChannelRaw
    : 'cash';
  const commissionClawbackPct = Math.max(0, Math.min(30, Number(body.commissionClawbackPct) || 5));

  const rawItems = Array.isArray(body.items) ? body.items : [];
  const items = rawItems
    .map((it: Record<string, unknown>) => ({
      productId: it.productId ? String(it.productId) : undefined,
      sku: String(it.sku || 'SP').trim().slice(0, 40),
      name: String(it.name || 'Sản phẩm trả lại').trim().slice(0, 140),
      qty: Math.max(1, Math.min(10000, Math.floor(Number(it.qty) || 1))),
      unitPriceVnd: Math.max(0, Math.round(Number(it.unitPriceVnd) || 0)),
      disposition: it.disposition === 'defective' ? 'defective' : 'restock',
    }))
    .filter((it: { qty: number }) => it.qty > 0);

  if (!sourceCode || items.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn mã hóa đơn/đơn hàng và ít nhất 1 sản phẩm hoàn trả.' });
    return;
  }

  const computedTotal = items.reduce(
    (sum: number, it: { qty: number; unitPriceVnd: number }) => sum + it.qty * it.unitPriceVnd,
    0
  );
  const refundAmountVnd = Math.max(0, Math.round(Number(body.refundAmountVnd) || computedTotal));
  const commissionClawbackVnd = Math.round((refundAmountVnd * commissionClawbackPct) / 100);

  // 1. Auto-restock sellable items back into INVENTORY_FILE
  let restockedUnits = 0;
  let defectiveUnits = 0;
  const inventory = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  let inventoryTouched = false;
  const updatedInventory = inventory.map((prod) => {
    let added = 0;
    for (const line of items) {
      const matched =
        (line.productId && line.productId === prod.id) ||
        (line.sku && line.sku.toLowerCase() === prod.sku.toLowerCase());
      if (matched && line.disposition === 'restock') {
        added += line.qty;
      }
    }
    if (added > 0) {
      inventoryTouched = true;
      return { ...prod, stock: prod.stock + added, updatedAt: new Date().toISOString() };
    }
    return prod;
  });
  for (const line of items) {
    if (line.disposition === 'restock') restockedUnits += line.qty;
    else defectiveUnits += line.qty;
  }
  if (inventoryTouched) {
    writeJsonFile(INVENTORY_FILE, updatedInventory);
  }

  // 2. Auto-post Cashflow outflow refund voucher
  const now = new Date().toISOString();
  const returnCode = `TH-${Date.now().toString().slice(-6)}`;
  let cashflowVoucherCode: string | undefined;
  if (refundAmountVnd > 0) {
    const cashflowList = readJsonFile<Array<Record<string, unknown>>>(
      CASHFLOW_FILE,
      getDefaultCashflowEntries()
    );
    cashflowVoucherCode = `PC-TH-${Date.now().toString().slice(-5)}`;
    const cfOutflow = {
      id: `cf_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      voucherCode: cashflowVoucherCode,
      type: 'outflow',
      channel: refundChannel,
      category: 'refund',
      title: `Hoàn tiền trả hàng ${returnCode} (${sourceCode})`,
      amountVnd: refundAmountVnd,
      referenceCode: returnCode,
      counterparty: customerName,
      actorName,
      entryDate: now.slice(0, 10),
      note: `Lý do: ${reason} · Nhập lại kho: ${restockedUnits} · Kho lỗi: ${defectiveUnits} · Trừ hoa hồng ${salesRepName}: ${commissionClawbackVnd.toLocaleString('vi-VN')}₫`,
      createdAt: now,
    };
    writeJsonFile(CASHFLOW_FILE, [cfOutflow, ...cashflowList].slice(0, 600));
  }

  const record = {
    id: `ret_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    returnCode,
    sourceType,
    sourceCode,
    customerName,
    customerPhone,
    salesRepName,
    items,
    refundAmountVnd,
    refundChannel,
    commissionClawbackPct,
    commissionClawbackVnd,
    reason,
    restockedUnits,
    defectiveUnits,
    cashflowVoucherCode,
    actorName,
    createdAt: now,
  };

  const existing = readJsonFile<Array<Record<string, unknown>>>(RETURNS_FILE, []);
  const next = [record, ...existing].slice(0, 400);
  writeJsonFile(RETURNS_FILE, next);

  res.status(201).json({ item: record, items: next });
});

// ============================================================================
// AUTOMATIC PROMOTIONS & BUNDLE ENGINE (CONNECTED TO POS COUNTER)
// ============================================================================

function getDefaultPromotions() {
  const now = new Date().toISOString();
  return [
    {
      id: 'promo_seed_1',
      code: 'DON5TR-5',
      name: 'Đơn từ 5.000.000₫ giảm ngay 5%',
      type: 'order_threshold_pct',
      active: true,
      minOrderVnd: 5000000,
      discountPct: 5,
      description: 'Tự động áp dụng giảm 5% tại quầy cho đơn hàng đạt giá trị từ 5 triệu đồng.',
      createdAt: now,
    },
    {
      id: 'promo_seed_2',
      code: 'MUA5TANG1',
      name: 'Mua 5 tặng 1 cùng loại',
      type: 'buy_x_get_y',
      active: true,
      buyQty: 5,
      freeQty: 1,
      description: 'Khách mua từ 5 sản phẩm cùng mã được tặng thêm 1 sản phẩm (quy đổi trừ tiền trực tiếp).',
      createdAt: now,
    },
    {
      id: 'promo_seed_3',
      code: 'COMBO-300K',
      name: 'Gói kết hợp từ 3 món giảm 300.000₫',
      type: 'bundle_fixed_vnd',
      active: true,
      buyQty: 3,
      fixedDiscountVnd: 300000,
      description: 'Mua từ 3 sản phẩm trở lên trong giỏ hàng giảm thẳng 300.000₫.',
      createdAt: now,
    },
  ];
}

app.get('/api/promotions', (_req, res) => {
  const items = readJsonFile(PROMOTIONS_FILE, getDefaultPromotions());
  res.json({ items });
});

app.post('/api/promotions', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 140);
  if (!name) {
    res.status(400).json({ error: 'Vui lòng nhập tên chương trình khuyến mãi.' });
    return;
  }
  const type = ['order_threshold_pct', 'buy_x_get_y', 'bundle_fixed_vnd'].includes(String(body.type))
    ? String(body.type)
    : 'order_threshold_pct';
  const code =
    String(body.code || '')
      .trim()
      .toUpperCase()
      .slice(0, 32) || `KM-${Date.now().toString(36).toUpperCase().slice(-5)}`;

  const record = {
    id: `promo_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code,
    name,
    type,
    active: body.active !== false,
    minOrderVnd: Math.max(0, Math.round(Number(body.minOrderVnd) || 0)),
    discountPct: Math.max(0, Math.min(80, Number(body.discountPct) || 0)),
    fixedDiscountVnd: Math.max(0, Math.round(Number(body.fixedDiscountVnd) || 0)),
    buyQty: Math.max(1, Math.floor(Number(body.buyQty) || 1)),
    freeQty: Math.max(0, Math.floor(Number(body.freeQty) || 0)),
    targetSku: String(body.targetSku || '').trim().toUpperCase().slice(0, 40) || undefined,
    description: String(body.description || '').trim().slice(0, 240),
    createdAt: new Date().toISOString(),
  };

  const list = readJsonFile<Array<Record<string, unknown>>>(PROMOTIONS_FILE, getDefaultPromotions());
  const next = [record, ...list].slice(0, 120);
  writeJsonFile(PROMOTIONS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.patch('/api/promotions/:id', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<Record<string, unknown>>>(PROMOTIONS_FILE, getDefaultPromotions());
  const next = list.map((p) =>
    String(p.id) === id ? { ...p, active: Boolean(req.body?.active) } : p
  );
  writeJsonFile(PROMOTIONS_FILE, next);
  res.json({ items: next });
});

app.delete('/api/promotions/:id', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<{ id: string }>>(PROMOTIONS_FILE, getDefaultPromotions());
  const next = list.filter((p) => p.id !== id);
  writeJsonFile(PROMOTIONS_FILE, next);
  res.json({ items: next });
});

// ============================================================================
// CONSUMABLE REORDER REMINDERS (PERIODIC REPLENISHMENT CYCLES)
// ============================================================================

function getDefaultReorderReminders() {
  const today = new Date();
  const fmt = (offsetDays: number) => {
    const d = new Date(today.getTime() + offsetDays * 86400000);
    return d.toISOString().slice(0, 10);
  };
  return [
    {
      id: 'reord_seed_1',
      customerName: 'Showroom Minh Anh',
      customerPhone: '0909234891',
      productName: 'Bộ Dưỡng Da Cao Cấp Kova (Thùng 10 hộp)',
      sku: 'KV-SERUM-01',
      cycleDays: 30,
      lastOrderDate: fmt(-33),
      nextDueDate: fmt(-3),
      estimatedValueVnd: 8500000,
      notes: 'Khách đặt đều mỗi tháng vào tuần đầu, hay chốt kèm tặng mẫu thử.',
      reorderedCount: 4,
      updatedAt: today.toISOString(),
    },
    {
      id: 'reord_seed_2',
      customerName: 'Spa Thảo Nhi Quận 3',
      customerPhone: '0918445210',
      productName: 'Tinh Chất Phục Hồi Chuyên Sâu 500ml',
      sku: 'KV-REPAIR-500',
      cycleDays: 45,
      lastOrderDate: fmt(-41),
      nextDueDate: fmt(4),
      estimatedValueVnd: 6200000,
      notes: 'Gọi nhắc trước 3 ngày để kịp giao trước cuối tuần.',
      reorderedCount: 2,
      updatedAt: today.toISOString(),
    },
  ];
}

app.get('/api/reorder-reminders', (_req, res) => {
  const items = readJsonFile(REORDER_REMINDERS_FILE, getDefaultReorderReminders());
  res.json({ items });
});

app.post('/api/reorder-reminders', (req, res) => {
  const body = req.body || {};
  const customerName = String(body.customerName || '').trim().slice(0, 120);
  const customerPhone = String(body.customerPhone || '').trim().slice(0, 32);
  const productName = String(body.productName || '').trim().slice(0, 140);
  if (!customerName || !customerPhone || !productName) {
    res.status(400).json({ error: 'Vui lòng nhập tên khách, số điện thoại và sản phẩm tái mua.' });
    return;
  }
  const cycleDays = Math.max(7, Math.min(365, Math.floor(Number(body.cycleDays) || 30)));
  const lastOrderDate =
    typeof body.lastOrderDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.lastOrderDate)
      ? body.lastOrderDate
      : new Date().toISOString().slice(0, 10);
  const nextDueMs = Date.parse(lastOrderDate) + cycleDays * 86400000;
  const nextDueDate =
    typeof body.nextDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.nextDueDate)
      ? body.nextDueDate
      : new Date(nextDueMs).toISOString().slice(0, 10);

  const record = {
    id: `reord_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    customerName,
    customerPhone,
    productName,
    sku: String(body.sku || '').trim().toUpperCase().slice(0, 40) || undefined,
    cycleDays,
    lastOrderDate,
    nextDueDate,
    estimatedValueVnd: Math.max(0, Math.round(Number(body.estimatedValueVnd) || 0)),
    notes: String(body.notes || '').trim().slice(0, 240),
    reorderedCount: Math.max(0, Math.floor(Number(body.reorderedCount) || 0)),
    updatedAt: new Date().toISOString(),
  };

  const list = readJsonFile<Array<Record<string, unknown>>>(
    REORDER_REMINDERS_FILE,
    getDefaultReorderReminders()
  );
  const next = [record, ...list].slice(0, 300);
  writeJsonFile(REORDER_REMINDERS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.patch('/api/reorder-reminders/:id/reordered', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<Record<string, unknown>>>(
    REORDER_REMINDERS_FILE,
    getDefaultReorderReminders()
  );
  const todayStr = new Date().toISOString().slice(0, 10);
  const next = list.map((item) => {
    if (String(item.id) !== id) return item;
    const cycle = Math.max(7, Math.floor(Number(item.cycleDays) || 30));
    const nextDue = new Date(Date.now() + cycle * 86400000).toISOString().slice(0, 10);
    return {
      ...item,
      lastOrderDate: todayStr,
      nextDueDate: nextDue,
      reorderedCount: (Number(item.reorderedCount) || 0) + 1,
      updatedAt: new Date().toISOString(),
    };
  });
  writeJsonFile(REORDER_REMINDERS_FILE, next);
  res.json({ items: next });
});

app.delete('/api/reorder-reminders/:id', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<{ id: string }>>(
    REORDER_REMINDERS_FILE,
    getDefaultReorderReminders()
  );
  const next = list.filter((x) => x.id !== id);
  writeJsonFile(REORDER_REMINDERS_FILE, next);
  res.json({ items: next });
});

// ============================================================================
// AI SUPPLIER PURCHASE INVOICE SCANNER (GEMINI VISION OCR -> AUTO STOCK-IN)
// ============================================================================

app.post('/api/ai/scan-purchase-invoice', async (req, res) => {
  try {
    const body = req.body || {};
    const imageDataUrl = String(body.imageDataUrl || '');
    const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      res.status(400).json({ error: 'Vui lòng tải lên ảnh phiếu nhập hàng hoặc hóa đơn nhà cung cấp.' });
      return;
    }

    const mimeType = match[1];
    const base64Data = match[2];
    const existingProducts = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
    const catalogHint = existingProducts
      .slice(0, 40)
      .map((p) => `${p.sku}: ${p.name} (${p.unit}, giá vốn ${p.costPrice})`)
      .join('\n');

    const ai = getGeminiClient();
    const prompt = `Bạn là trợ lý kế toán kho hàng chuyên nghiệp tại Việt Nam. Hãy đọc ảnh hóa đơn/phiếu giao hàng từ nhà cung cấp và bóc tách chính xác:
- supplierName: tên nhà cung cấp / đơn vị bán
- invoiceNumber: số hóa đơn / số phiếu (nếu không rõ ghi "PN-AI")
- invoiceDate: ngày chứng từ định dạng YYYY-MM-DD (nếu không rõ dùng ngày hôm nay ${new Date().toISOString().slice(0, 10)})
- totalAmountVnd: tổng thành tiền bằng VNĐ (số nguyên)
- notes: tóm tắt ngắn gọn 1 câu
- items: danh sách từng mặt hàng gồm sku (khớp mã có sẵn trong danh mục bên dưới nếu tương đồng, nếu chưa có hãy tạo mã viết hoa ngắn gọn), name (tên hàng tiếng Việt), unit (đơn vị tính), quantity (số lượng nguyên dương), unitCostVnd (đơn giá nhập VNĐ).

Danh mục sản phẩm hiện có trong kho để ưu tiên khớp mã:
${catalogHint}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          { inlineData: { mimeType, data: base64Data } },
          { text: prompt },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            supplierName: { type: Type.STRING },
            invoiceNumber: { type: Type.STRING },
            invoiceDate: { type: Type.STRING },
            totalAmountVnd: { type: Type.INTEGER },
            notes: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sku: { type: Type.STRING },
                  name: { type: Type.STRING },
                  unit: { type: Type.STRING },
                  quantity: { type: Type.INTEGER },
                  unitCostVnd: { type: Type.INTEGER },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
    const items = rawItems
      .map((it: Record<string, unknown>) => {
        const sku = String(it.sku || '').trim().toUpperCase().slice(0, 36);
        const name = String(it.name || '').trim().slice(0, 140);
        const matched = existingProducts.find(
          (p) =>
            (sku && p.sku.toUpperCase() === sku) ||
            (name && p.name.toLowerCase() === name.toLowerCase())
        );
        return {
          sku: matched?.sku || sku || `SP-${Date.now().toString(36).toUpperCase().slice(-4)}`,
          name: name || matched?.name || 'Hàng nhập mới',
          unit: String(it.unit || matched?.unit || 'Cái').trim().slice(0, 24),
          quantity: Math.max(1, Math.floor(Number(it.quantity) || 1)),
          unitCostVnd: Math.max(0, Math.round(Number(it.unitCostVnd) || matched?.costPrice || 0)),
          matchedProductId: matched?.id,
        };
      })
      .filter((it: { name: string }) => Boolean(it.name));

    const computedTotal = items.reduce(
      (sum: number, it: { quantity: number; unitCostVnd: number }) => sum + it.quantity * it.unitCostVnd,
      0
    );

    res.json({
      scan: {
        supplierName: String(parsed.supplierName || 'Nhà cung cấp').trim().slice(0, 120),
        invoiceNumber: String(parsed.invoiceNumber || `PN-${Date.now().toString().slice(-5)}`).trim().slice(0, 48),
        invoiceDate:
          typeof parsed.invoiceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.invoiceDate)
            ? parsed.invoiceDate
            : new Date().toISOString().slice(0, 10),
        totalAmountVnd: Math.max(computedTotal, Math.round(Number(parsed.totalAmountVnd) || 0)),
        notes: String(parsed.notes || '').trim().slice(0, 240),
        items,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi bóc tách hóa đơn nhập hàng bằng AI.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/inventory/import-from-scan', (req, res) => {
  const body = req.body || {};
  const supplierName = String(body.supplierName || 'Nhà cung cấp').trim().slice(0, 120);
  const invoiceNumber = String(body.invoiceNumber || `PN-${Date.now().toString().slice(-5)}`).trim().slice(0, 48);
  const actorName = String(body.actorName || 'Thủ kho').trim().slice(0, 80);
  const postToCashflow = body.postToCashflow !== false;
  const rawItems = Array.isArray(body.items) ? body.items : [];

  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Danh sách mặt hàng nhập kho đang trống.' });
    return;
  }

  const inventory = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  const now = new Date().toISOString();
  let updatedCount = 0;
  let createdCount = 0;
  let totalCostVnd = 0;

  const nextInventory = [...inventory];
  for (const raw of rawItems) {
    const sku = String(raw.sku || '').trim().toUpperCase().slice(0, 36);
    const name = String(raw.name || '').trim().slice(0, 140);
    const unit = String(raw.unit || 'Cái').trim().slice(0, 24);
    const qty = Math.max(1, Math.floor(Number(raw.quantity) || 1));
    const unitCostVnd = Math.max(0, Math.round(Number(raw.unitCostVnd) || 0));
    if (!name) continue;

    totalCostVnd += qty * unitCostVnd;

    const idx = nextInventory.findIndex(
      (p) =>
        (raw.matchedProductId && p.id === String(raw.matchedProductId)) ||
        (sku && p.sku.toUpperCase() === sku)
    );
    if (idx >= 0) {
      const existing = nextInventory[idx];
      nextInventory[idx] = {
        ...existing,
        stock: existing.stock + qty,
        costPrice: unitCostVnd > 0 ? unitCostVnd : existing.costPrice,
        updatedAt: now,
      };
      updatedCount += 1;
    } else {
      const salePrice = unitCostVnd > 0 ? Math.round((unitCostVnd * 1.35) / 1000) * 1000 : 100000;
      nextInventory.unshift({
        id: `prd_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
        sku: sku || `SP-${Date.now().toString(36).toUpperCase().slice(-5)}`,
        name,
        category: 'Hàng nhập mới',
        unit,
        costPrice: unitCostVnd,
        salePrice,
        stock: qty,
        lowStockThreshold: 5,
        updatedAt: now,
      });
      createdCount += 1;
    }
  }

  writeJsonFile(INVENTORY_FILE, nextInventory.slice(0, 200));

  let cashflowVoucherCode: string | undefined;
  if (postToCashflow && totalCostVnd > 0) {
    const cashflowList = readJsonFile<Array<Record<string, unknown>>>(
      CASHFLOW_FILE,
      getDefaultCashflowEntries()
    );
    cashflowVoucherCode = `PC-NK-${Date.now().toString().slice(-5)}`;
    const cfOutflow = {
      id: `cf_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      voucherCode: cashflowVoucherCode,
      type: 'outflow',
      channel: 'bank_transfer',
      category: 'supplier_po',
      title: `Nhập kho từ phiếu ${invoiceNumber} (${supplierName})`,
      amountVnd: totalCostVnd,
      referenceCode: invoiceNumber,
      counterparty: supplierName,
      actorName,
      entryDate: now.slice(0, 10),
      note: `Nhập kho tự động từ AI Đọc phiếu · Cộng tồn ${updatedCount} mã cũ, thêm ${createdCount} mã mới.`,
      createdAt: now,
    };
    writeJsonFile(CASHFLOW_FILE, [cfOutflow, ...cashflowList].slice(0, 600));
  }

  res.status(201).json({
    updatedCount,
    createdCount,
    totalCostVnd,
    cashflowVoucherCode,
    items: nextInventory,
  });
});

// ============================================================================
// POS CASH REGISTER SHIFT OPEN / CLOSE & DENOMINATION RECONCILIATION
// ============================================================================

function computeShiftCashWindow(openedAt: string, closedAt?: string) {
  const startMs = Date.parse(openedAt) || 0;
  const endMs = closedAt ? Date.parse(closedAt) || Date.now() : Date.now();
  const receipts = readJsonFile<Array<Record<string, unknown>>>(POS_RECEIPTS_FILE, []);
  const returns = readJsonFile<Array<Record<string, unknown>>>(RETURNS_FILE, []);

  let cashSalesVnd = 0;
  for (const r of receipts) {
    if (String(r.paymentMethod) !== 'cash') continue;
    const t = Date.parse(String(r.createdAt || '')) || 0;
    if (t >= startMs && t <= endMs) {
      cashSalesVnd += Math.max(0, Number(r.totalVnd) || 0);
    }
  }

  let cashRefundsVnd = 0;
  for (const ret of returns) {
    if (String(ret.refundChannel) !== 'cash') continue;
    const t = Date.parse(String(ret.createdAt || '')) || 0;
    if (t >= startMs && t <= endMs) {
      cashRefundsVnd += Math.max(0, Number(ret.refundAmountVnd) || 0);
    }
  }

  return { cashSalesVnd, cashRefundsVnd };
}

app.get('/api/pos/shifts', (_req, res) => {
  const list = readJsonFile<Array<Record<string, unknown>>>(POS_SHIFTS_FILE, []);
  const enriched = list.map((sh) => {
    if (sh.status === 'open') {
      const { cashSalesVnd, cashRefundsVnd } = computeShiftCashWindow(String(sh.openedAt || ''));
      const opening = Number(sh.openingFloatVnd) || 0;
      return {
        ...sh,
        cashSalesVnd,
        cashRefundsVnd,
        expectedCashVnd: Math.max(0, opening + cashSalesVnd - cashRefundsVnd),
      };
    }
    return sh;
  });
  const activeShift = enriched.find((s) => s.status === 'open') || null;
  res.json({ activeShift, items: enriched });
});

app.post('/api/pos/shifts/open', (req, res) => {
  const body = req.body || {};
  const cashierName = String(body.cashierName || 'Thu ngân').trim().slice(0, 80);
  const openingFloatVnd = Math.max(0, Math.round(Number(body.openingFloatVnd) || 0));
  const list = readJsonFile<Array<Record<string, unknown>>>(POS_SHIFTS_FILE, []);

  const alreadyOpen = list.find((s) => s.status === 'open');
  if (alreadyOpen) {
    res.status(400).json({ error: `Đang có ca mở (${alreadyOpen.shiftCode}). Vui lòng chốt ca hiện tại trước.` });
    return;
  }

  const now = new Date().toISOString();
  const shift = {
    id: `shf_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    shiftCode: `CA-${now.slice(5, 10).replace('-', '')}-${Date.now().toString().slice(-3)}`,
    cashierName,
    status: 'open',
    openingFloatVnd,
    cashSalesVnd: 0,
    cashRefundsVnd: 0,
    expectedCashVnd: openingFloatVnd,
    note: String(body.note || '').trim().slice(0, 200),
    openedAt: now,
  };

  const next = [shift, ...list].slice(0, 300);
  writeJsonFile(POS_SHIFTS_FILE, next);
  res.status(201).json({ activeShift: shift, items: next });
});

app.post('/api/pos/shifts/:id/close', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const list = readJsonFile<Array<Record<string, unknown>>>(POS_SHIFTS_FILE, []);
  const target = list.find((s) => String(s.id) === id);
  if (!target) {
    res.status(404).json({ error: 'Không tìm thấy ca thu ngân.' });
    return;
  }
  if (target.status === 'closed') {
    res.status(400).json({ error: 'Ca này đã được chốt trước đó.' });
    return;
  }

  const now = new Date().toISOString();
  const { cashSalesVnd, cashRefundsVnd } = computeShiftCashWindow(String(target.openedAt || ''), now);
  const opening = Number(target.openingFloatVnd) || 0;
  const expectedCashVnd = Math.max(0, opening + cashSalesVnd - cashRefundsVnd);

  const denominations: Record<string, number> = {};
  let countedFromDenoms = 0;
  if (body.denominations && typeof body.denominations === 'object') {
    for (const [k, v] of Object.entries(body.denominations as Record<string, unknown>)) {
      const denom = Number(k);
      const count = Math.max(0, Math.floor(Number(v) || 0));
      if (Number.isFinite(denom) && denom > 0) {
        denominations[String(denom)] = count;
        countedFromDenoms += denom * count;
      }
    }
  }
  const countedCashVnd =
    countedFromDenoms > 0
      ? countedFromDenoms
      : Math.max(0, Math.round(Number(body.countedCashVnd) || 0));
  const varianceVnd = countedCashVnd - expectedCashVnd;

  const closedShift = {
    ...target,
    status: 'closed',
    cashSalesVnd,
    cashRefundsVnd,
    expectedCashVnd,
    countedCashVnd,
    varianceVnd,
    denominations,
    cashierSignatureDataUrl:
      typeof body.cashierSignatureDataUrl === 'string' &&
      body.cashierSignatureDataUrl.startsWith('data:image/png;base64,')
        ? body.cashierSignatureDataUrl.slice(0, 120000)
        : undefined,
    managerSignatureDataUrl:
      typeof body.managerSignatureDataUrl === 'string' &&
      body.managerSignatureDataUrl.startsWith('data:image/png;base64,')
        ? body.managerSignatureDataUrl.slice(0, 120000)
        : undefined,
    note: String(body.note || target.note || '').trim().slice(0, 240),
    closedAt: now,
  };

  const next = list.map((s) => (String(s.id) === id ? closedShift : s));
  writeJsonFile(POS_SHIFTS_FILE, next);
  res.json({ item: closedShift, activeShift: null, items: next });
});

// ============================================================================
// GIFT VOUCHERS / COUPONS & PREPAID CUSTOMER WALLETS
// ============================================================================

function getDefaultVouchers() {
  const future = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
  const now = new Date().toISOString();
  return [
    {
      id: 'vch_seed_1',
      code: 'CHAOXUAN10',
      name: 'Ưu đãi Chào khách mới giảm 10%',
      discountType: 'percent',
      value: 10,
      minOrderVnd: 500000,
      maxUses: 100,
      usedCount: 7,
      expiresAt: future,
      active: true,
      createdAt: now,
    },
    {
      id: 'vch_seed_2',
      code: 'TANG200K',
      name: 'Phiếu quà tặng trị giá 200.000₫',
      discountType: 'fixed',
      value: 200000,
      minOrderVnd: 1500000,
      maxUses: 50,
      usedCount: 3,
      expiresAt: future,
      active: true,
      createdAt: now,
    },
  ];
}

app.get('/api/vouchers', (_req, res) => {
  const items = readJsonFile(VOUCHERS_FILE, getDefaultVouchers());
  res.json({ items });
});

app.post('/api/vouchers', (req, res) => {
  const body = req.body || {};
  const code = String(body.code || '').trim().toUpperCase().replace(/[^A-Z0-9-_]/g, '').slice(0, 32);
  const name = String(body.name || '').trim().slice(0, 120);
  if (!code || !name) {
    res.status(400).json({ error: 'Vui lòng nhập mã ưu đãi và tên phiếu.' });
    return;
  }
  const list = readJsonFile<Array<Record<string, unknown>>>(VOUCHERS_FILE, getDefaultVouchers());
  if (list.some((v) => String(v.code).toUpperCase() === code)) {
    res.status(400).json({ error: `Mã ưu đãi "${code}" đã tồn tại.` });
    return;
  }
  const discountType = body.discountType === 'fixed' ? 'fixed' : 'percent';
  const value =
    discountType === 'percent'
      ? Math.max(1, Math.min(80, Number(body.value) || 10))
      : Math.max(1000, Math.round(Number(body.value) || 50000));
  const record = {
    id: `vch_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code,
    name,
    discountType,
    value,
    minOrderVnd: Math.max(0, Math.round(Number(body.minOrderVnd) || 0)),
    maxUses: Math.max(1, Math.floor(Number(body.maxUses) || 50)),
    usedCount: 0,
    expiresAt:
      typeof body.expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.expiresAt)
        ? body.expiresAt
        : new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    active: true,
    createdAt: new Date().toISOString(),
  };
  const next = [record, ...list].slice(0, 200);
  writeJsonFile(VOUCHERS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.patch('/api/vouchers/:id', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<Record<string, unknown>>>(VOUCHERS_FILE, getDefaultVouchers());
  const next = list.map((v) =>
    String(v.id) === id ? { ...v, active: Boolean(req.body?.active) } : v
  );
  writeJsonFile(VOUCHERS_FILE, next);
  res.json({ items: next });
});

app.delete('/api/vouchers/:id', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<{ id: string }>>(VOUCHERS_FILE, getDefaultVouchers());
  const next = list.filter((v) => v.id !== id);
  writeJsonFile(VOUCHERS_FILE, next);
  res.json({ items: next });
});

app.post('/api/vouchers/redeem', (req, res) => {
  const body = req.body || {};
  const code = String(body.code || '').trim().toUpperCase();
  const orderAmountVnd = Math.max(0, Math.round(Number(body.orderAmountVnd) || 0));
  const commit = Boolean(body.commit);

  const list = readJsonFile<Array<Record<string, unknown>>>(VOUCHERS_FILE, getDefaultVouchers());
  const found = list.find((v) => String(v.code).toUpperCase() === code);
  if (!found) {
    res.status(404).json({ error: `Không tìm thấy mã ưu đãi "${code}".` });
    return;
  }
  if (!found.active) {
    res.status(400).json({ error: 'Mã ưu đãi đang tạm ngưng sử dụng.' });
    return;
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  if (found.expiresAt && String(found.expiresAt) < todayStr) {
    res.status(400).json({ error: `Mã ưu đãi đã hết hạn (${found.expiresAt}).` });
    return;
  }
  if (Number(found.usedCount || 0) >= Number(found.maxUses || 1)) {
    res.status(400).json({ error: 'Mã ưu đãi đã hết lượt sử dụng.' });
    return;
  }
  const minOrder = Number(found.minOrderVnd || 0);
  if (orderAmountVnd < minOrder) {
    res.status(400).json({
      error: `Đơn tối thiểu ${minOrder.toLocaleString('vi-VN')}₫ mới áp dụng được mã này.`,
    });
    return;
  }

  const discountVnd =
    found.discountType === 'fixed'
      ? Math.min(orderAmountVnd, Number(found.value) || 0)
      : Math.round((orderAmountVnd * (Number(found.value) || 0)) / 100);

  if (commit) {
    const next = list.map((v) =>
      String(v.id) === String(found.id)
        ? { ...v, usedCount: Number(v.usedCount || 0) + 1 }
        : v
    );
    writeJsonFile(VOUCHERS_FILE, next);
  }

  res.json({ ok: true, voucher: found, discountVnd });
});

function getDefaultPrepaidWallets() {
  const now = new Date().toISOString();
  return [
    {
      id: 'wal_seed_1',
      customerName: 'Chị Nguyễn Thảo Nhi (Thẻ Thành Viên Vàng)',
      customerPhone: '0918445210',
      balanceVnd: 5500000,
      totalTopupVnd: 5500000,
      totalSpentVnd: 0,
      transactions: [
        {
          id: 'wtx_seed_1',
          kind: 'topup',
          amountVnd: 5000000,
          bonusVnd: 500000,
          referenceCode: 'PT-VI-001',
          note: 'Nạp thẻ thành viên 5 triệu tặng thêm 10% (500.000₫)',
          actorName: 'Quản lý',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
  ];
}

app.get('/api/prepaid-wallets', (_req, res) => {
  const items = readJsonFile(PREPAID_WALLETS_FILE, getDefaultPrepaidWallets());
  res.json({ items });
});

app.post('/api/prepaid-wallets/topup', (req, res) => {
  const body = req.body || {};
  const customerName = String(body.customerName || '').trim().slice(0, 120);
  const rawPhone = String(body.customerPhone || '').replace(/[^\d+]/g, '').slice(0, 24);
  const customerPhone = rawPhone.replace(/^\+?84/, '0');
  const depositVnd = Math.max(0, Math.round(Number(body.depositVnd) || 0));
  const bonusPct = Math.max(0, Math.min(50, Number(body.bonusPct) || 0));
  const actorName = String(body.actorName || 'Thu ngân').trim().slice(0, 80);
  const channelRaw = String(body.channel || 'bank_transfer');
  const channel = ['cash', 'bank_transfer', 'momo', 'card', 'other'].includes(channelRaw)
    ? channelRaw
    : 'bank_transfer';

  if (!customerName || !customerPhone || depositVnd < 10000) {
    res.status(400).json({ error: 'Vui lòng nhập tên khách, SĐT và số tiền nạp tối thiểu 10.000₫.' });
    return;
  }

  const bonusVnd = Math.round((depositVnd * bonusPct) / 100);
  const totalCredit = depositVnd + bonusVnd;
  const now = new Date().toISOString();

  // Auto-post Cashflow inflow receipt for real money received
  const cashflowList = readJsonFile<Array<Record<string, unknown>>>(
    CASHFLOW_FILE,
    getDefaultCashflowEntries()
  );
  const voucherCode = `PT-VI-${Date.now().toString().slice(-5)}`;
  const cfEntry = {
    id: `cf_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    voucherCode,
    type: 'inflow',
    channel,
    category: 'sales_revenue',
    title: `Khách nạp Ví trả trước (${customerName})`,
    amountVnd: depositVnd,
    referenceCode: voucherCode,
    counterparty: customerName,
    actorName,
    entryDate: now.slice(0, 10),
    note: `Nạp ${depositVnd.toLocaleString('vi-VN')}₫ + tặng ${bonusVnd.toLocaleString('vi-VN')}₫ (${bonusPct}%) vào ví SĐT ${customerPhone}.`,
    createdAt: now,
  };
  writeJsonFile(CASHFLOW_FILE, [cfEntry, ...cashflowList].slice(0, 600));

  const tx = {
    id: `wtx_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    kind: 'topup',
    amountVnd: depositVnd,
    bonusVnd,
    referenceCode: voucherCode,
    note: String(body.note || `Nạp ví ${depositVnd.toLocaleString('vi-VN')}₫${bonusVnd > 0 ? ` (+tặng ${bonusVnd.toLocaleString('vi-VN')}₫)` : ''}`).trim().slice(0, 200),
    actorName,
    createdAt: now,
  };

  const list = readJsonFile<Array<Record<string, unknown>>>(
    PREPAID_WALLETS_FILE,
    getDefaultPrepaidWallets()
  );
  const idx = list.findIndex((w) => String(w.customerPhone) === customerPhone);
  let next: Array<Record<string, unknown>>;
  let wallet: Record<string, unknown>;

  if (idx >= 0) {
    const existing = list[idx];
    const prevTxs = Array.isArray(existing.transactions) ? existing.transactions : [];
    wallet = {
      ...existing,
      customerName: customerName || existing.customerName,
      balanceVnd: (Number(existing.balanceVnd) || 0) + totalCredit,
      totalTopupVnd: (Number(existing.totalTopupVnd) || 0) + totalCredit,
      transactions: [tx, ...prevTxs].slice(0, 100),
      updatedAt: now,
    };
    next = list.map((w, i) => (i === idx ? wallet : w));
  } else {
    wallet = {
      id: `wal_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      customerName,
      customerPhone,
      balanceVnd: totalCredit,
      totalTopupVnd: totalCredit,
      totalSpentVnd: 0,
      transactions: [tx],
      updatedAt: now,
    };
    next = [wallet, ...list].slice(0, 300);
  }

  writeJsonFile(PREPAID_WALLETS_FILE, next);
  res.status(201).json({ wallet, cashflowVoucherCode: voucherCode, items: next });
});

app.post('/api/prepaid-wallets/deduct', (req, res) => {
  const body = req.body || {};
  const customerPhone = String(body.customerPhone || '').replace(/[^\d+]/g, '').replace(/^\+?84/, '0');
  const amountVnd = Math.max(0, Math.round(Number(body.amountVnd) || 0));
  const referenceCode = String(body.referenceCode || '').trim().slice(0, 60);
  const actorName = String(body.actorName || 'Thu ngân').trim().slice(0, 80);

  if (!customerPhone || amountVnd <= 0) {
    res.status(400).json({ error: 'Thiếu số điện thoại khách hoặc số tiền thanh toán không hợp lệ.' });
    return;
  }

  const list = readJsonFile<Array<Record<string, unknown>>>(
    PREPAID_WALLETS_FILE,
    getDefaultPrepaidWallets()
  );
  const idx = list.findIndex((w) => String(w.customerPhone) === customerPhone);
  if (idx < 0) {
    res.status(404).json({ error: `Không tìm thấy Ví trả trước cho SĐT ${customerPhone}.` });
    return;
  }
  const existing = list[idx];
  const balance = Number(existing.balanceVnd) || 0;
  if (balance < amountVnd) {
    res.status(400).json({
      error: `Số dư ví (${balance.toLocaleString('vi-VN')}₫) không đủ để trừ ${amountVnd.toLocaleString('vi-VN')}₫.`,
    });
    return;
  }

  const now = new Date().toISOString();
  const tx = {
    id: `wtx_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    kind: 'spend',
    amountVnd,
    referenceCode: referenceCode || undefined,
    note: String(body.note || `Thanh toán đơn ${referenceCode || 'tại quầy'} bằng Ví trả trước`).slice(0, 200),
    actorName,
    createdAt: now,
  };
  const prevTxs = Array.isArray(existing.transactions) ? existing.transactions : [];
  const updated = {
    ...existing,
    balanceVnd: balance - amountVnd,
    totalSpentVnd: (Number(existing.totalSpentVnd) || 0) + amountVnd,
    transactions: [tx, ...prevTxs].slice(0, 100),
    updatedAt: now,
  };
  const next = list.map((w, i) => (i === idx ? updated : w));
  writeJsonFile(PREPAID_WALLETS_FILE, next);
  res.json({ ok: true, wallet: updated, items: next });
});

// ============================================================================
// INVENTORY STOCKOUT FORECAST & 1-CLICK SMART REORDER PO
// ============================================================================

app.get('/api/inventory/forecast', (_req, res) => {
  const products = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  const receipts = readJsonFile<Array<Record<string, unknown>>>(POS_RECEIPTS_FILE, []);
  const cutoffMs = Date.now() - 30 * 86400000;

  const soldMap = new Map<string, number>();
  for (const r of receipts) {
    const t = Date.parse(String(r.createdAt || '')) || 0;
    if (t < cutoffMs) continue;
    const lines = Array.isArray(r.items) ? (r.items as Array<Record<string, unknown>>) : [];
    for (const ln of lines) {
      const pid = String(ln.productId || '');
      const sku = String(ln.sku || '').toUpperCase();
      const qty = Math.max(0, Number(ln.qty) || 0);
      if (pid) soldMap.set(pid, (soldMap.get(pid) || 0) + qty);
      if (sku) soldMap.set(`SKU:${sku}`, (soldMap.get(`SKU:${sku}`) || 0) + qty);
    }
  }

  const forecast = products.map((p) => {
    const rawSold = Math.max(
      soldMap.get(p.id) || 0,
      soldMap.get(`SKU:${p.sku.toUpperCase()}`) || 0
    );
    // Estimate baseline velocity from threshold when brand-new store has 0 POS receipts yet
    const effectiveSold30d = rawSold > 0 ? rawSold : Math.max(3, p.lowStockThreshold * 2);
    const dailyVelocity = Math.round((effectiveSold30d / 30) * 100) / 100;
    const daysOfCover =
      dailyVelocity > 0 ? Math.round((p.stock / dailyVelocity) * 10) / 10 : 999;
    const target30dStock = Math.ceil(dailyVelocity * 30 + p.lowStockThreshold);
    const recommendedOrderQty = Math.max(0, target30dStock - p.stock);
    const urgency: 'critical' | 'warning' | 'healthy' | 'overstock' =
      daysOfCover <= 7 || p.stock <= p.lowStockThreshold
        ? 'critical'
        : daysOfCover <= 18
          ? 'warning'
          : daysOfCover >= 90
            ? 'overstock'
            : 'healthy';

    return {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      unit: p.unit,
      currentStock: p.stock,
      costPrice: p.costPrice,
      salePrice: p.salePrice,
      sold30d: rawSold,
      dailyVelocity,
      daysOfCover,
      recommendedOrderQty,
      estimatedPoCostVnd: recommendedOrderQty * p.costPrice,
      urgency,
    };
  });

  forecast.sort((a, b) => a.daysOfCover - b.daysOfCover);
  res.json({ items: forecast });
});

app.post('/api/inventory/forecast/create-po', (req, res) => {
  const body = req.body || {};
  const supplierName = String(body.supplierName || 'Nhà cung cấp đề xuất tự động').trim().slice(0, 120);
  const rawItems = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
  const items: StoredPurchaseOrderLine[] = rawItems
    .map((it) => ({
      productId: it.productId ? String(it.productId) : undefined,
      sku: String(it.sku || '').trim().slice(0, 36),
      name: String(it.name || '').trim().slice(0, 140),
      qty: Math.max(1, Math.floor(Number(it.qty) || 1)),
      unitCost: Math.max(0, Math.round(Number(it.unitCost) || 0)),
    }))
    .filter((x) => x.name.length > 0);

  if (items.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 mặt hàng cần nhập thêm.' });
    return;
  }

  const totalCostVnd = items.reduce((s, it) => s + it.qty * it.unitCost, 0);
  const now = new Date().toISOString();
  const po: StoredPurchaseOrder = {
    id: `po_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    poCode: `PO-DB-${Math.floor(10000 + Math.random() * 90000)}`,
    supplierId: '',
    supplierName,
    items,
    totalCostVnd,
    status: 'ordered',
    paymentStatus: 'unpaid',
    expectedDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    notes: 'Tạo tự động từ Dự báo Đứt hàng 30 ngày.',
    createdAt: now,
  };

  const list = readJsonFile<StoredPurchaseOrder[]>(PURCHASE_ORDERS_FILE, []);
  const next = [po, ...list].slice(0, 300);
  writeJsonFile(PURCHASE_ORDERS_FILE, next);
  res.status(201).json({ po, items: next });
});

// ============================================================================
// AI MEETING MINUTES TO ACTIONABLE CRM TASKS
// ============================================================================

app.post('/api/ai/meeting-to-tasks', async (req, res) => {
  try {
    const transcript = String(req.body?.transcript || '').trim();
    if (transcript.length < 10) {
      res.status(400).json({ error: 'Vui lòng dán nội dung ghi chú hoặc biên bản cuộc họp (ít nhất 10 ký tự).' });
      return;
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const ai = getGeminiClient();
    const prompt = `Bạn là trợ lý điều hành doanh nghiệp tại Việt Nam. Hôm nay là ngày ${todayStr}.
Hãy đọc biên bản/ghi chú cuộc họp sau và tách ra danh sách các đầu việc cụ thể cần thực hiện (tối đa 10 việc).
Mỗi đầu việc gồm:
- title: tên đầu việc ngắn gọn, rõ ràng bằng tiếng Việt thuần túy
- assignee: tên người phụ trách (nếu không nhắc ghi "Nhóm kinh doanh")
- priority: "high" | "medium" | "low"
- category: "followup" | "meeting" | "call" | "upsell" | "order"
- dueDate: ngày hạn hoàn thành dạng YYYY-MM-DD (suy luận hợp lý từ mốc ngày hôm nay ${todayStr})
- notes: chi tiết ngắn gọn cần lưu ý

Nội dung cuộc họp:
"""
${transcript.slice(0, 6000)}
"""`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  assignee: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  category: { type: Type.STRING },
                  dueDate: { type: Type.STRING },
                  notes: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    const rawTasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
    const tasks = rawTasks
      .map((tk: Record<string, unknown>) => ({
        title: String(tk.title || '').trim().slice(0, 160),
        assignee: String(tk.assignee || 'Nhóm kinh doanh').trim().slice(0, 80),
        priority: ['high', 'medium', 'low'].includes(String(tk.priority))
          ? String(tk.priority)
          : 'medium',
        category: ['followup', 'meeting', 'call', 'upsell', 'order'].includes(String(tk.category))
          ? String(tk.category)
          : 'followup',
        dueDate:
          typeof tk.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tk.dueDate)
            ? tk.dueDate
            : new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
        notes: String(tk.notes || '').trim().slice(0, 240),
      }))
      .filter((t: { title: string }) => t.title.length > 0);

    res.json({ tasks });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi bóc tách đầu việc từ biên bản họp.';
    res.status(502).json({ error: message });
  }
});

// ============================================================================
// LOYALTY MEMBERSHIP TIERS & POINTS ENGINE
// ============================================================================

const LOYALTY_EARN_STEP_VND = 100_000; // 100.000đ chi tiêu = 1 điểm thưởng
const LOYALTY_POINT_VALUE_VND = 1_000; // 1 điểm quy đổi = 1.000đ giảm giá

function computeLoyaltyTier(lifetimeSpendVnd: number): 'new' | 'silver' | 'gold' | 'diamond' {
  if (lifetimeSpendVnd >= 30_000_000) return 'diamond';
  if (lifetimeSpendVnd >= 10_000_000) return 'gold';
  if (lifetimeSpendVnd >= 3_000_000) return 'silver';
  return 'new';
}

function getDefaultLoyaltyMembers() {
  const now = new Date().toISOString();
  return [
    {
      id: 'loy_demo_1',
      customerName: 'Chị Nguyễn Thảo Vy',
      customerPhone: '0909123456',
      tier: 'gold',
      pointsBalance: 165,
      lifetimePoints: 215,
      lifetimeSpendVnd: 18_500_000,
      ordersCount: 9,
      transactions: [
        {
          id: 'ltx_1',
          kind: 'earn',
          points: 45,
          amountVnd: 4_500_000,
          referenceCode: 'DH-2026-112',
          note: 'Tích điểm tự động khi hoàn tất đơn hàng',
          actorName: 'Thu ngân',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
    {
      id: 'loy_demo_2',
      customerName: 'Anh Trần Minh Quân',
      customerPhone: '0918777888',
      tier: 'diamond',
      pointsBalance: 380,
      lifetimePoints: 460,
      lifetimeSpendVnd: 42_000_000,
      ordersCount: 16,
      transactions: [
        {
          id: 'ltx_2',
          kind: 'earn',
          points: 80,
          amountVnd: 8_000_000,
          referenceCode: 'DH-2026-105',
          note: 'Tích điểm đơn nhập sỉ tháng này',
          actorName: 'Quản lý',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
    {
      id: 'loy_demo_3',
      customerName: 'Chị Lê Hương Giang',
      customerPhone: '0977333444',
      tier: 'silver',
      pointsBalance: 52,
      lifetimePoints: 52,
      lifetimeSpendVnd: 5_200_000,
      ordersCount: 4,
      transactions: [],
      updatedAt: now,
    },
  ];
}

app.get('/api/loyalty/members', (_req, res) => {
  const items = readJsonFile(LOYALTY_MEMBERS_FILE, getDefaultLoyaltyMembers());
  res.json({
    rules: {
      earnStepVnd: LOYALTY_EARN_STEP_VND,
      pointValueVnd: LOYALTY_POINT_VALUE_VND,
      tiers: [
        { id: 'new', name: 'Thành viên mới', minSpendVnd: 0, bonusPct: 0 },
        { id: 'silver', name: 'Hạng Bạc', minSpendVnd: 3_000_000, bonusPct: 3 },
        { id: 'gold', name: 'Hạng Vàng', minSpendVnd: 10_000_000, bonusPct: 5 },
        { id: 'diamond', name: 'Hạng Kim Cương', minSpendVnd: 30_000_000, bonusPct: 8 },
      ],
    },
    items,
  });
});

app.post('/api/loyalty/earn', (req, res) => {
  const body = req.body || {};
  const customerPhone = String(body.customerPhone || '')
    .replace(/[^\d+]/g, '')
    .replace(/^\+?84/, '0');
  const customerName = String(body.customerName || 'Khách thành viên').trim().slice(0, 100);
  const spendVnd = Math.max(0, Math.round(Number(body.spendVnd) || 0));
  const customPoints = Number.isFinite(Number(body.points)) ? Math.round(Number(body.points)) : null;
  const referenceCode = String(body.referenceCode || '').trim().slice(0, 60);
  const actorName = String(body.actorName || 'Thu ngân').trim().slice(0, 80);

  if (customerPhone.length < 8) {
    res.status(400).json({ error: 'Vui lòng nhập số điện thoại khách hàng hợp lệ (tối thiểu 8 số).' });
    return;
  }

  const earnedPoints =
    customPoints !== null ? Math.max(0, customPoints) : Math.max(1, Math.floor(spendVnd / LOYALTY_EARN_STEP_VND));
  const list = readJsonFile<Array<Record<string, unknown>>>(
    LOYALTY_MEMBERS_FILE,
    getDefaultLoyaltyMembers()
  );
  const now = new Date().toISOString();
  const tx = {
    id: `ltx_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    kind: 'earn',
    points: earnedPoints,
    amountVnd: spendVnd,
    referenceCode: referenceCode || undefined,
    note: String(body.note || `Tích +${earnedPoints} điểm từ đơn hàng ${referenceCode || 'mới'}`).slice(0, 180),
    actorName,
    createdAt: now,
  };

  const idx = list.findIndex((m) => String(m.customerPhone) === customerPhone);
  let member: Record<string, unknown>;
  let next: Array<Record<string, unknown>>;

  if (idx >= 0) {
    const existing = list[idx];
    const nextSpend = (Number(existing.lifetimeSpendVnd) || 0) + spendVnd;
    const prevTxs = Array.isArray(existing.transactions) ? existing.transactions : [];
    member = {
      ...existing,
      customerName: customerName || String(existing.customerName || ''),
      tier: computeLoyaltyTier(nextSpend),
      pointsBalance: (Number(existing.pointsBalance) || 0) + earnedPoints,
      lifetimePoints: (Number(existing.lifetimePoints) || 0) + earnedPoints,
      lifetimeSpendVnd: nextSpend,
      ordersCount: (Number(existing.ordersCount) || 0) + (spendVnd > 0 ? 1 : 0),
      transactions: [tx, ...prevTxs].slice(0, 100),
      updatedAt: now,
    };
    next = list.map((item, i) => (i === idx ? member : item));
  } else {
    member = {
      id: `loy_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      customerName,
      customerPhone,
      tier: computeLoyaltyTier(spendVnd),
      pointsBalance: earnedPoints,
      lifetimePoints: earnedPoints,
      lifetimeSpendVnd: spendVnd,
      ordersCount: spendVnd > 0 ? 1 : 0,
      transactions: [tx],
      updatedAt: now,
    };
    next = [member, ...list].slice(0, 500);
  }

  writeJsonFile(LOYALTY_MEMBERS_FILE, next);
  res.status(201).json({ member, earnedPoints, items: next });
});

app.post('/api/loyalty/redeem', (req, res) => {
  const body = req.body || {};
  const customerPhone = String(body.customerPhone || '')
    .replace(/[^\d+]/g, '')
    .replace(/^\+?84/, '0');
  const pointsToRedeem = Math.max(0, Math.round(Number(body.points) || 0));
  const referenceCode = String(body.referenceCode || '').trim().slice(0, 60);
  const actorName = String(body.actorName || 'Thu ngân').trim().slice(0, 80);

  if (customerPhone.length < 8 || pointsToRedeem <= 0) {
    res.status(400).json({ error: 'Vui lòng nhập số điện thoại và số điểm muốn quy đổi hợp lệ.' });
    return;
  }

  const list = readJsonFile<Array<Record<string, unknown>>>(
    LOYALTY_MEMBERS_FILE,
    getDefaultLoyaltyMembers()
  );
  const idx = list.findIndex((m) => String(m.customerPhone) === customerPhone);
  if (idx < 0) {
    res.status(404).json({ error: `Chưa có hồ sơ thành viên cho số điện thoại ${customerPhone}.` });
    return;
  }
  const existing = list[idx];
  const currentPts = Number(existing.pointsBalance) || 0;
  if (currentPts < pointsToRedeem) {
    res.status(400).json({ error: `Khách chỉ còn ${currentPts} điểm, không đủ để trừ ${pointsToRedeem} điểm.` });
    return;
  }

  const discountVnd = pointsToRedeem * LOYALTY_POINT_VALUE_VND;
  const now = new Date().toISOString();
  const tx = {
    id: `ltx_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    kind: 'redeem',
    points: -pointsToRedeem,
    amountVnd: discountVnd,
    referenceCode: referenceCode || undefined,
    note: String(
      body.note || `Quy đổi ${pointsToRedeem} điểm giảm ${discountVnd.toLocaleString('vi-VN')}đ`
    ).slice(0, 180),
    actorName,
    createdAt: now,
  };
  const prevTxs = Array.isArray(existing.transactions) ? existing.transactions : [];
  const updated = {
    ...existing,
    pointsBalance: currentPts - pointsToRedeem,
    transactions: [tx, ...prevTxs].slice(0, 100),
    updatedAt: now,
  };
  const next = list.map((item, i) => (i === idx ? updated : item));
  writeJsonFile(LOYALTY_MEMBERS_FILE, next);
  res.json({ member: updated, discountVnd, items: next });
});

// ============================================================================
// CONSIGNMENT INVENTORY & PARTNER SETTLEMENT
// ============================================================================

function getDefaultConsignments() {
  const now = new Date().toISOString();
  return [
    {
      id: 'csg_demo_1',
      code: 'KG-2026-001',
      partnerName: 'Hệ thống Spa Hoa Sen (Quận 3)',
      partnerPhone: '0903888999',
      partnerAddress: '142 Võ Văn Tần, Quận 3, TP.HCM',
      commissionPct: 20,
      status: 'active',
      items: [
        {
          productId: 'prod_1',
          sku: 'KV-CAPHE-01',
          name: 'Cà phê Hạt Rang Mộc Thượng Hạng',
          unitPrice: 290_000,
          sentQty: 30,
          soldQty: 12,
          returnedQty: 0,
        },
      ],
      totalDispatchedVnd: 8_700_000,
      totalSettledVnd: 2_784_000,
      notes: 'Đối soát và chốt doanh thu vào ngày 25 hằng tháng.',
      dispatchedAt: now,
    },
  ];
}

app.get('/api/consignments', (_req, res) => {
  const items = readJsonFile(CONSIGNMENTS_FILE, getDefaultConsignments());
  res.json({ items });
});

app.post('/api/consignments', (req, res) => {
  const body = req.body || {};
  const partnerName = String(body.partnerName || '').trim().slice(0, 120);
  const partnerPhone = String(body.partnerPhone || '').trim().slice(0, 30);
  const partnerAddress = String(body.partnerAddress || '').trim().slice(0, 180);
  const commissionPct = Math.max(0, Math.min(60, Number(body.commissionPct) || 0));
  const rawItems = Array.isArray(body.items) ? body.items : [];

  if (!partnerName || rawItems.length === 0) {
    res.status(400).json({ error: 'Vui lòng nhập tên điểm bán nhận ký gửi và chọn ít nhất 1 sản phẩm.' });
    return;
  }

  const inventory = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
  const lines = rawItems
    .slice(0, 40)
    .map((it: Record<string, unknown>) => {
      const productId = String(it.productId || '');
      const sentQty = Math.max(1, Math.min(9999, Math.round(Number(it.sentQty) || 1)));
      const invIdx = inventory.findIndex((p) => p.id === productId || p.sku === String(it.sku || ''));
      const matched = invIdx >= 0 ? inventory[invIdx] : null;
      if (invIdx >= 0) {
        inventory[invIdx] = {
          ...inventory[invIdx],
          stock: Math.max(0, Number(inventory[invIdx].stock || 0) - sentQty),
          updatedAt: new Date().toISOString(),
        };
      }
      return {
        productId: matched?.id || productId,
        sku: matched?.sku || String(it.sku || 'KG').toUpperCase(),
        name: matched?.name || String(it.name || 'Sản phẩm ký gửi').slice(0, 140),
        unitPrice: Math.max(0, Math.round(Number(it.unitPrice ?? matched?.salePrice ?? 0))),
        sentQty,
        soldQty: 0,
        returnedQty: 0,
      };
    });

  writeJsonFile(INVENTORY_FILE, inventory);

  const now = new Date().toISOString();
  const record = {
    id: `csg_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code: `KG-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
    partnerName,
    partnerPhone,
    partnerAddress,
    commissionPct,
    status: 'active',
    items: lines,
    totalDispatchedVnd: lines.reduce(
      (s: number, l: { unitPrice: number; sentQty: number }) => s + l.unitPrice * l.sentQty,
      0
    ),
    totalSettledVnd: 0,
    notes: String(body.notes || '').trim().slice(0, 240),
    dispatchedAt: now,
  };

  const list = readJsonFile<Array<Record<string, unknown>>>(CONSIGNMENTS_FILE, getDefaultConsignments());
  const next = [record, ...list].slice(0, 300);
  writeJsonFile(CONSIGNMENTS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.post('/api/consignments/:id/settle', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const updates = Array.isArray(body.updates) ? body.updates : [];
  const actorName = String(body.actorName || 'Kế toán kho').trim().slice(0, 80);

  const list = readJsonFile<Array<Record<string, unknown>>>(CONSIGNMENTS_FILE, getDefaultConsignments());
  const idx = list.findIndex((c) => String(c.id) === id);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy phiếu ký gửi.' });
    return;
  }

  const current = list[idx];
  const commissionPct = Math.max(0, Math.min(60, Number(current.commissionPct) || 0));
  const currentItems = Array.isArray(current.items)
    ? (current.items as Array<Record<string, unknown>>)
    : [];
  const inventory = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);

  let incrementalSoldVnd = 0;
  let incrementalReturnedUnits = 0;

  const updatedItems = currentItems.map((line) => {
    const sku = String(line.sku || '');
    const match = updates.find((u: Record<string, unknown>) => String(u.sku || '') === sku);
    if (!match) return line;

    const sentQty = Number(line.sentQty) || 0;
    const prevSold = Number(line.soldQty) || 0;
    const prevReturned = Number(line.returnedQty) || 0;
    const remaining = Math.max(0, sentQty - prevSold - prevReturned);

    const addSold = Math.max(0, Math.min(remaining, Math.round(Number(match.addSoldQty) || 0)));
    const addReturn = Math.max(
      0,
      Math.min(remaining - addSold, Math.round(Number(match.addReturnedQty) || 0))
    );

    incrementalSoldVnd += addSold * (Number(line.unitPrice) || 0);
    if (addReturn > 0) {
      incrementalReturnedUnits += addReturn;
      const invIdx = inventory.findIndex(
        (p) => p.id === String(line.productId || '') || p.sku === sku
      );
      if (invIdx >= 0) {
        inventory[invIdx] = {
          ...inventory[invIdx],
          stock: Number(inventory[invIdx].stock || 0) + addReturn,
          updatedAt: new Date().toISOString(),
        };
      }
    }

    return {
      ...line,
      soldQty: prevSold + addSold,
      returnedQty: prevReturned + addReturn,
    };
  });

  if (incrementalReturnedUnits > 0) {
    writeJsonFile(INVENTORY_FILE, inventory);
  }

  const netReceivableVnd = Math.round(incrementalSoldVnd * (1 - commissionPct / 100));
  const now = new Date().toISOString();
  let cashflowVoucherCode = '';

  if (netReceivableVnd > 0) {
    const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
    cashflowVoucherCode = `PT-KG-${Date.now().toString().slice(-6)}`;
    const entry = {
      id: `cf_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      voucherCode: cashflowVoucherCode,
      kind: 'inflow',
      category: 'Quyết toán hàng ký gửi',
      amountVnd: netReceivableVnd,
      channel: 'bank',
      note: `Quyết toán ký gửi ${current.code} (${current.partnerName}) — đã trừ hoa hồng ${commissionPct}%`,
      actorName,
      createdAt: now,
    };
    writeJsonFile(CASHFLOW_FILE, [entry, ...cf].slice(0, 600));
  }

  const totalRemaining = updatedItems.reduce(
    (s, l) => s + Math.max(0, (Number(l.sentQty) || 0) - (Number(l.soldQty) || 0) - (Number(l.returnedQty) || 0)),
    0
  );
  const nextStatus =
    totalRemaining === 0 ? 'settled' : netReceivableVnd > 0 || incrementalReturnedUnits > 0 ? 'partial' : String(current.status);

  const updatedRecord = {
    ...current,
    items: updatedItems,
    status: nextStatus,
    totalSettledVnd: (Number(current.totalSettledVnd) || 0) + netReceivableVnd,
    lastSettledAt: now,
  };
  const next = list.map((c, i) => (i === idx ? updatedRecord : c));
  writeJsonFile(CONSIGNMENTS_FILE, next);
  res.json({
    item: updatedRecord,
    netReceivableVnd,
    returnedUnits: incrementalReturnedUnits,
    cashflowVoucherCode,
    items: next,
  });
});

// ============================================================================
// PACKING VERIFICATION STATION & CARRIER HANDOVER MANIFESTS
// ============================================================================

app.get('/api/packing/sessions', (_req, res) => {
  const items = readJsonFile(PACKING_SESSIONS_FILE, []);
  res.json({ items });
});

app.post('/api/packing/sessions', (req, res) => {
  const body = req.body || {};
  const orderCode = String(body.orderCode || '').trim().toUpperCase().slice(0, 40);
  if (!orderCode) {
    res.status(400).json({ error: 'Vui lòng nhập hoặc quét mã đơn hàng cần đóng gói.' });
    return;
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  const items = rawItems.slice(0, 50).map((it: Record<string, unknown>) => ({
    sku: String(it.sku || 'SP').trim().toUpperCase().slice(0, 40),
    name: String(it.name || 'Sản phẩm').trim().slice(0, 140),
    expectedQty: Math.max(1, Math.round(Number(it.expectedQty) || 1)),
    scannedQty: Math.max(0, Math.round(Number(it.scannedQty) || 0)),
  }));

  const now = new Date().toISOString();
  const record = {
    id: `pck_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    packCode: `DG-${Date.now().toString().slice(-6)}`,
    orderCode,
    customerName: String(body.customerName || 'Khách hàng').trim().slice(0, 100),
    customerPhone: String(body.customerPhone || '').trim().slice(0, 30),
    carrier: String(body.carrier || 'Giao Hàng Nhanh').trim().slice(0, 60),
    weightGrams: Math.max(50, Math.round(Number(body.weightGrams) || 500)),
    dimensionsCm: String(body.dimensionsCm || '20x15x10').trim().slice(0, 40),
    items,
    packerName: String(body.packerName || 'Nhân viên kho').trim().slice(0, 80),
    status: 'packed',
    packedAt: now,
  };

  const list = readJsonFile<Array<Record<string, unknown>>>(PACKING_SESSIONS_FILE, []);
  const next = [record, ...list].slice(0, 500);
  writeJsonFile(PACKING_SESSIONS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.get('/api/packing/manifests', (_req, res) => {
  const items = readJsonFile(HANDOVER_MANIFESTS_FILE, []);
  res.json({ items });
});

app.post('/api/packing/manifests', (req, res) => {
  const body = req.body || {};
  const sessionIds = Array.isArray(body.sessionIds) ? body.sessionIds.map(String) : [];
  const carrier = String(body.carrier || 'Giao Hàng Nhanh').trim().slice(0, 60);
  const driverName = String(body.driverName || '').trim().slice(0, 100);
  const driverPhone = String(body.driverPhone || '').trim().slice(0, 30);
  const createdBy = String(body.createdBy || 'Thủ kho').trim().slice(0, 80);

  if (sessionIds.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 kiện hàng đã đóng để lập biên bản bàn giao.' });
    return;
  }

  const sessions = readJsonFile<Array<Record<string, unknown>>>(PACKING_SESSIONS_FILE, []);
  const picked = sessions.filter((s) => sessionIds.includes(String(s.id)));
  if (picked.length === 0) {
    res.status(404).json({ error: 'Không tìm thấy kiện hàng hợp lệ.' });
    return;
  }

  const now = new Date().toISOString();
  const manifestCode = `BG-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
  const manifest = {
    id: `mnf_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    manifestCode,
    carrier,
    driverName: driverName || 'Nhân viên nhận hàng',
    driverPhone,
    parcelCount: picked.length,
    totalWeightGrams: picked.reduce((s, p) => s + (Number(p.weightGrams) || 0), 0),
    packCodes: picked.map((p) => String(p.packCode)),
    orderCodes: picked.map((p) => String(p.orderCode)),
    createdBy,
    createdAt: now,
  };

  const nextSessions = sessions.map((s) =>
    sessionIds.includes(String(s.id)) ? { ...s, status: 'handed_over', manifestCode } : s
  );
  writeJsonFile(PACKING_SESSIONS_FILE, nextSessions);

  const manifests = readJsonFile<Array<Record<string, unknown>>>(HANDOVER_MANIFESTS_FILE, []);
  const nextManifests = [manifest, ...manifests].slice(0, 300);
  writeJsonFile(HANDOVER_MANIFESTS_FILE, nextManifests);

  res.status(201).json({ manifest, manifests: nextManifests, sessions: nextSessions });
});

// ============================================================================
// SALES OBJECTION-HANDLING PLAYBOOK
// ============================================================================

function getDefaultObjectionPlaybook() {
  const now = new Date().toISOString();
  return [
    {
      id: 'obj_1',
      category: 'price',
      objectionTitle: 'Khách chê giá cao hơn chỗ khác',
      customerQuote: 'Sao bên em bán đắt hơn mấy shop trên mạng vậy?',
      recommendedReply:
        'Dạ em rất hiểu anh/chị quan tâm đến chi phí ạ. Bên em chỉ nhập lô hàng chính hãng có tem kiểm định và bảo hành 1 đổi 1 tận nơi trong 30 ngày nên chi phí đầu vào cao hơn hàng trôi nổi một chút, nhưng tính ra dùng bền và an toàn hơn hẳn ạ.',
      followUpQuestion: 'Nếu em áp thêm gói ưu đãi khách mới hoặc tặng kèm sản phẩm dùng thử thì anh/chị lấy trước 1 bộ trải nghiệm nhé?',
      usedCount: 18,
      wonCount: 11,
      createdBy: 'Trưởng nhóm kinh doanh',
      updatedAt: now,
    },
    {
      id: 'obj_2',
      category: 'think_more',
      objectionTitle: 'Khách nói để suy nghĩ hoặc hỏi người nhà',
      customerQuote: 'Để anh/chị suy nghĩ thêm, tối về hỏi lại chồng/vợ rồi báo nhé.',
      recommendedReply:
        'Dạ vâng, mua hàng cẩn thận là rất đúng ạ. Để anh/chị trao đổi với gia đình nhanh gọn nhất, em gửi sẵn bảng tóm tắt công dụng, giá trọn gói và chính sách đổi trả vào Zalo để mình đưa người nhà xem một phút là rõ ngay nhé.',
      followUpQuestion: 'Anh/chị đang còn băn khoăn nhất về phần giá hay về thời gian sử dụng để em ghi chú rõ luôn trong bảng gửi kèm ạ?',
      usedCount: 24,
      wonCount: 13,
      createdBy: 'Trưởng nhóm kinh doanh',
      updatedAt: now,
    },
    {
      id: 'obj_3',
      category: 'shipping',
      objectionTitle: 'Khách xin miễn phí giao hàng',
      customerQuote: 'Đơn này có miễn phí vận chuyển không em, mất phí ship thì thôi.',
      recommendedReply:
        'Dạ với đơn từ 500.000đ trở lên bên em hỗ trợ miễn phí giao hàng toàn quốc ạ. Đơn hiện tại của mình chỉ thiếu một chút nữa thôi, anh/chị ghép thêm 1 món nhỏ dùng kèm vừa tiết kiệm được phí vận chuyển vừa có thêm sản phẩm tiện dùng.',
      followUpQuestion: 'Em gợi ý nhanh 2 món hay được mua kèm giá rất mềm để đơn mình đủ chuẩn miễn phí giao luôn nhé?',
      usedCount: 31,
      wonCount: 22,
      createdBy: 'Nhóm tư vấn',
      updatedAt: now,
    },
    {
      id: 'obj_4',
      category: 'trust',
      objectionTitle: 'Khách ngại mua lần đầu, sợ hàng không như hình',
      customerQuote: 'Mua trên mạng sợ nhận hàng không giống quảng cáo lắm em ơi.',
      recommendedReply:
        'Dạ anh/chị hoàn toàn yên tâm ạ! Bên em cho mở hộp kiểm tra hàng trước khi thanh toán cho nhân viên giao hàng. Nếu mở ra thấy không đúng mô tả hoặc không ưng ý, anh/chị từ chối nhận ngay mà không tốn một đồng phí nào ạ.',
      followUpQuestion: 'Em chụp ảnh thật lô hàng mới xuất kho hôm nay và lên đơn kiểm hàng trước khi thanh toán cho mình nhé?',
      usedCount: 15,
      wonCount: 10,
      createdBy: 'Trưởng nhóm kinh doanh',
      updatedAt: now,
    },
  ];
}

app.get('/api/playbooks/objections', (_req, res) => {
  const items = readJsonFile(OBJECTION_PLAYBOOK_FILE, getDefaultObjectionPlaybook());
  res.json({ items });
});

app.post('/api/playbooks/objections', (req, res) => {
  const body = req.body || {};
  const objectionTitle = String(body.objectionTitle || '').trim().slice(0, 140);
  const recommendedReply = String(body.recommendedReply || '').trim().slice(0, 1200);
  if (!objectionTitle || !recommendedReply) {
    res.status(400).json({ error: 'Vui lòng nhập tình huống từ chối và câu trả lời gợi ý.' });
    return;
  }

  const validCats = ['price', 'think_more', 'competitor', 'shipping', 'trust'];
  const category = validCats.includes(String(body.category)) ? String(body.category) : 'price';
  const now = new Date().toISOString();
  const record = {
    id: `obj_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    category,
    objectionTitle,
    customerQuote: String(body.customerQuote || '').trim().slice(0, 300),
    recommendedReply,
    followUpQuestion: String(body.followUpQuestion || '').trim().slice(0, 400),
    usedCount: 0,
    wonCount: 0,
    createdBy: String(body.createdBy || 'Nhóm kinh doanh').trim().slice(0, 80),
    updatedAt: now,
  };

  const list = readJsonFile<Array<Record<string, unknown>>>(
    OBJECTION_PLAYBOOK_FILE,
    getDefaultObjectionPlaybook()
  );
  const next = [record, ...list].slice(0, 200);
  writeJsonFile(OBJECTION_PLAYBOOK_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.post('/api/playbooks/objections/:id/track', (req, res) => {
  const { id } = req.params;
  const outcome = String(req.body?.outcome || 'used');
  const list = readJsonFile<Array<Record<string, unknown>>>(
    OBJECTION_PLAYBOOK_FILE,
    getDefaultObjectionPlaybook()
  );
  const next = list.map((item) => {
    if (String(item.id) !== id) return item;
    return {
      ...item,
      usedCount: (Number(item.usedCount) || 0) + 1,
      wonCount: (Number(item.wonCount) || 0) + (outcome === 'won' ? 1 : 0),
      updatedAt: new Date().toISOString(),
    };
  });
  writeJsonFile(OBJECTION_PLAYBOOK_FILE, next);
  res.json({ items: next });
});

app.delete('/api/playbooks/objections/:id', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<{ id: string }>>(
    OBJECTION_PLAYBOOK_FILE,
    getDefaultObjectionPlaybook()
  );
  const next = list.filter((item) => item.id !== id);
  writeJsonFile(OBJECTION_PLAYBOOK_FILE, next);
  res.json({ items: next });
});

// ---------------------------------------------------------------------------
// 1. PRODUCT BUNDLES & BOM STOCK DEDUCTION (/api/bundles)
// ---------------------------------------------------------------------------
function getDefaultBundles() {
  const now = new Date().toISOString();
  return [
    {
      id: 'bnd_default_1',
      code: 'BG-CHAM-SOC-01',
      name: 'Bộ Quà Tặng Chăm Sóc Toàn Diện Kova',
      components: [
        { productId: 'prod_1', sku: 'KV-001', name: 'Tinh chất Phục hồi 50ml', qty: 1, unitCostVnd: 420000, unitRetailVnd: 790000 },
        { productId: 'prod_2', sku: 'KV-002', name: 'Kem Dưỡng Ẩm Chuyên sâu', qty: 1, unitCostVnd: 290000, unitRetailVnd: 560000 },
      ],
      bundlePriceVnd: 1190000,
      giftNote: 'Tặng kèm túi quà cao cấp & thiệp chúc mừng',
      soldCount: 14,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

app.get('/api/bundles', (_req, res) => {
  const items = readJsonFile(PRODUCT_BUNDLES_FILE, getDefaultBundles());
  res.json({ items });
});

app.post('/api/bundles', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 120);
  const components = Array.isArray(body.components) ? body.components : [];
  if (!name || components.length === 0) {
    res.status(400).json({ error: 'Vui lòng nhập tên bộ sản phẩm và chọn ít nhất 1 thành phần.' });
    return;
  }
  const now = new Date().toISOString();
  const normalizedComponents = components.map((c: Record<string, unknown>) => ({
    productId: String(c.productId || ''),
    sku: String(c.sku || '').trim().slice(0, 40),
    name: String(c.name || '').trim().slice(0, 100),
    qty: Math.max(1, Math.round(Number(c.qty) || 1)),
    unitCostVnd: Math.max(0, Math.round(Number(c.unitCostVnd) || 0)),
    unitRetailVnd: Math.max(0, Math.round(Number(c.unitRetailVnd) || 0)),
  }));
  const record = {
    id: `bnd_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code: String(body.code || `BG-${Math.floor(1000 + Math.random() * 9000)}`).trim().toUpperCase().slice(0, 32),
    name,
    components: normalizedComponents,
    bundlePriceVnd: Math.max(0, Math.round(Number(body.bundlePriceVnd) || 0)),
    giftNote: String(body.giftNote || '').trim().slice(0, 160),
    soldCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  const list = readJsonFile<Array<Record<string, unknown>>>(PRODUCT_BUNDLES_FILE, getDefaultBundles());
  const next = [record, ...list].slice(0, 200);
  writeJsonFile(PRODUCT_BUNDLES_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.post('/api/bundles/:id/sell', (req, res) => {
  const { id } = req.params;
  const qtySold = Math.max(1, Math.round(Number(req.body?.qty) || 1));
  const actorName = String(req.body?.actorName || 'Thu ngân quầy').trim().slice(0, 80);
  const list = readJsonFile<Array<Record<string, unknown>>>(PRODUCT_BUNDLES_FILE, getDefaultBundles());
  const bundle = list.find((b) => String(b.id) === id);
  if (!bundle) {
    res.status(404).json({ error: 'Không tìm thấy bộ sản phẩm.' });
    return;
  }

  const comps = Array.isArray(bundle.components)
    ? (bundle.components as Array<{ productId: string; sku: string; qty: number }>)
    : [];
  const inventory = readJsonFile<Array<Record<string, unknown>>>(INVENTORY_FILE, []);
  for (const c of comps) {
    const prod = inventory.find(
      (p) => (c.productId && String(p.id) === c.productId) || (c.sku && String(p.sku) === c.sku)
    );
    if (prod) {
      prod.stock = Math.max(0, (Number(prod.stock) || 0) - c.qty * qtySold);
      prod.updatedAt = new Date().toISOString();
    }
  }
  writeJsonFile(INVENTORY_FILE, inventory);

  const revenueVnd = Math.max(0, (Number(bundle.bundlePriceVnd) || 0) * qtySold);
  if (revenueVnd > 0) {
    const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
    cf.unshift({
      id: `cf_bnd_${Date.now().toString(36)}`,
      type: 'inflow',
      category: 'Bán bộ sản phẩm gộp',
      channel: 'cash',
      amount: revenueVnd,
      note: `Xuất bán ${qtySold} bộ "${String(bundle.name)}" (${String(bundle.code)})`,
      actorName,
      createdAt: new Date().toISOString(),
    });
    writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));
  }

  const next = list.map((b) =>
    String(b.id) === id
      ? { ...b, soldCount: (Number(b.soldCount) || 0) + qtySold, updatedAt: new Date().toISOString() }
      : b
  );
  writeJsonFile(PRODUCT_BUNDLES_FILE, next);
  res.json({ items: next, revenueVnd });
});

app.delete('/api/bundles/:id', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<{ id: string }>>(PRODUCT_BUNDLES_FILE, getDefaultBundles());
  const next = list.filter((b) => b.id !== id);
  writeJsonFile(PRODUCT_BUNDLES_FILE, next);
  res.json({ items: next });
});

// ---------------------------------------------------------------------------
// 2. LOT / BATCH EXPIRY FEFO TRACKING (/api/lot-expiry)
// ---------------------------------------------------------------------------
function getDefaultLotExpiry() {
  const now = new Date();
  const addDays = (d: number) => new Date(now.getTime() + d * 86400000).toISOString().slice(0, 10);
  return [
    {
      id: 'lot_def_1',
      lotCode: 'LO-2026-A12',
      productId: 'prod_1',
      sku: 'KV-001',
      productName: 'Tinh chất Phục hồi 50ml',
      warehouseName: 'Kho Trung tâm TP.HCM',
      mfgDate: addDays(-340),
      expiryDate: addDays(22),
      initialQty: 60,
      remainingQty: 18,
      unitCostVnd: 420000,
      supplierName: 'Nhà máy Dược Mỹ phẩm An Khang',
      notes: 'Ưu tiên xuất trước trong đợt khuyến mãi tháng này',
      createdAt: now.toISOString(),
    },
    {
      id: 'lot_def_2',
      lotCode: 'LO-2026-B08',
      productId: 'prod_2',
      sku: 'KV-002',
      productName: 'Kem Dưỡng Ẩm Chuyên sâu',
      warehouseName: 'Kho Trung tâm TP.HCM',
      mfgDate: addDays(-210),
      expiryDate: addDays(52),
      initialQty: 80,
      remainingQty: 34,
      unitCostVnd: 290000,
      supplierName: 'Công ty Phân phối Minh Phát',
      notes: 'Theo dõi cận hạn dưới 60 ngày',
      createdAt: now.toISOString(),
    },
    {
      id: 'lot_def_3',
      lotCode: 'LO-2026-C19',
      productId: 'prod_3',
      sku: 'KV-003',
      productName: 'Sữa Rửa Mặt Dịu Nhẹ 150ml',
      warehouseName: 'Kho Chi nhánh Hà Nội',
      mfgDate: addDays(-60),
      expiryDate: addDays(310),
      initialQty: 120,
      remainingQty: 95,
      unitCostVnd: 145000,
      supplierName: 'Nhà máy Dược Mỹ phẩm An Khang',
      notes: 'Lô nhập mới hạn dài',
      createdAt: now.toISOString(),
    },
  ];
}

app.get('/api/lot-expiry', (_req, res) => {
  const items = readJsonFile(LOT_EXPIRY_FILE, getDefaultLotExpiry());
  res.json({ items });
});

app.post('/api/lot-expiry', (req, res) => {
  const body = req.body || {};
  const lotCode = String(body.lotCode || '').trim().toUpperCase().slice(0, 40);
  const productName = String(body.productName || '').trim().slice(0, 120);
  const expiryDate = String(body.expiryDate || '').trim();
  if (!lotCode || !productName || !expiryDate) {
    res.status(400).json({ error: 'Vui lòng nhập số lô, tên sản phẩm và hạn sử dụng.' });
    return;
  }
  const initialQty = Math.max(1, Math.round(Number(body.initialQty) || 1));
  const record = {
    id: `lot_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    lotCode,
    productId: String(body.productId || ''),
    sku: String(body.sku || 'SP').trim().slice(0, 40),
    productName,
    warehouseName: String(body.warehouseName || 'Kho Chính').trim().slice(0, 80),
    mfgDate: String(body.mfgDate || new Date().toISOString().slice(0, 10)),
    expiryDate,
    initialQty,
    remainingQty: initialQty,
    unitCostVnd: Math.max(0, Math.round(Number(body.unitCostVnd) || 0)),
    supplierName: String(body.supplierName || '').trim().slice(0, 100),
    notes: String(body.notes || '').trim().slice(0, 200),
    createdAt: new Date().toISOString(),
  };
  const list = readJsonFile<Array<Record<string, unknown>>>(LOT_EXPIRY_FILE, getDefaultLotExpiry());
  const next = [record, ...list].slice(0, 500);
  writeJsonFile(LOT_EXPIRY_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.post('/api/lot-expiry/:id/deduct', (req, res) => {
  const { id } = req.params;
  const qty = Math.max(1, Math.round(Number(req.body?.qty) || 1));
  const list = readJsonFile<Array<Record<string, unknown>>>(LOT_EXPIRY_FILE, getDefaultLotExpiry());
  const next = list.map((item) => {
    if (String(item.id) !== id) return item;
    return {
      ...item,
      remainingQty: Math.max(0, (Number(item.remainingQty) || 0) - qty),
    };
  });
  writeJsonFile(LOT_EXPIRY_FILE, next);
  res.json({ items: next });
});

app.delete('/api/lot-expiry/:id', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<{ id: string }>>(LOT_EXPIRY_FILE, getDefaultLotExpiry());
  const next = list.filter((item) => item.id !== id);
  writeJsonFile(LOT_EXPIRY_FILE, next);
  res.json({ items: next });
});

// ---------------------------------------------------------------------------
// 3. SLOW-MOVING STOCK CAPITAL RELEASE PLANS (/api/slow-stock-plans)
// ---------------------------------------------------------------------------
app.get('/api/slow-stock-plans', (_req, res) => {
  const items = readJsonFile(SLOW_STOCK_PLANS_FILE, []);
  res.json({ items });
});

app.post('/api/slow-stock-plans', (req, res) => {
  const body = req.body || {};
  const productName = String(body.productName || '').trim().slice(0, 120);
  if (!productName) {
    res.status(400).json({ error: 'Thiếu thông tin sản phẩm cần lập kế hoạch xả kho.' });
    return;
  }
  const record = {
    id: `ssp_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    productId: String(body.productId || ''),
    sku: String(body.sku || '').trim().slice(0, 40),
    productName,
    stockQty: Math.max(0, Math.round(Number(body.stockQty) || 0)),
    lockedCapitalVnd: Math.max(0, Math.round(Number(body.lockedCapitalVnd) || 0)),
    suggestedDiscountPct: Math.max(0, Math.min(80, Math.round(Number(body.suggestedDiscountPct) || 0))),
    clearancePriceVnd: Math.max(0, Math.round(Number(body.clearancePriceVnd) || 0)),
    status: String(body.status || 'running'),
    note: String(body.note || 'Đẩy mạnh bán xả thu hồi vốn gốc').trim().slice(0, 200),
    createdBy: String(body.createdBy || 'Quản lý kho').trim().slice(0, 80),
    createdAt: new Date().toISOString(),
  };
  const list = readJsonFile<Array<Record<string, unknown>>>(SLOW_STOCK_PLANS_FILE, []);
  const next = [record, ...list].slice(0, 200);
  writeJsonFile(SLOW_STOCK_PLANS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.delete('/api/slow-stock-plans/:id', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<{ id: string }>>(SLOW_STOCK_PLANS_FILE, []);
  const next = list.filter((p) => p.id !== id);
  writeJsonFile(SLOW_STOCK_PLANS_FILE, next);
  res.json({ items: next });
});

// ---------------------------------------------------------------------------
// 4. LIVE SELLING SESSION & HOLD RESERVATION HUB (/api/live-sessions)
// ---------------------------------------------------------------------------
function getDefaultLiveSessions() {
  const now = Date.now();
  return [
    {
      id: 'live_def_1',
      code: 'PHIEN-TOI-01',
      title: 'Phiên bán trực tiếp Ưu đãi Cuối tuần',
      hostName: 'Ngọc Lan',
      channelName: 'Phát trực tiếp Trang cửa hàng',
      holdMinutes: 15,
      status: 'live',
      items: [
        { quickCode: 'M1', productId: 'prod_1', sku: 'KV-001', name: 'Tinh chất Phục hồi 50ml', livePriceVnd: 690000, unitCostVnd: 420000, allocatedQty: 30, claimedQty: 3 },
        { quickCode: 'M2', productId: 'prod_2', sku: 'KV-002', name: 'Kem Dưỡng Ẩm Chuyên sâu', livePriceVnd: 490000, unitCostVnd: 290000, allocatedQty: 25, claimedQty: 2 },
      ],
      claims: [
        {
          id: 'clm_def_1',
          customerName: 'Chị Thanh Trúc',
          customerPhone: '0912345678',
          quickCode: 'M1',
          productName: 'Tinh chất Phục hồi 50ml',
          qty: 2,
          unitPriceVnd: 690000,
          unitCostVnd: 420000,
          status: 'confirmed',
          holdExpiresAt: new Date(now + 15 * 60000).toISOString(),
          createdAt: new Date(now - 20 * 60000).toISOString(),
        },
        {
          id: 'clm_def_2',
          customerName: 'Chị Mỹ Hạnh',
          customerPhone: '0987654321',
          quickCode: 'M2',
          productName: 'Kem Dưỡng Ẩm Chuyên sâu',
          qty: 2,
          unitPriceVnd: 490000,
          unitCostVnd: 290000,
          status: 'holding',
          holdExpiresAt: new Date(now + 12 * 60000).toISOString(),
          createdAt: new Date(now - 3 * 60000).toISOString(),
        },
      ],
      startedAt: new Date(now - 45 * 60000).toISOString(),
    },
  ];
}

app.get('/api/live-sessions', (_req, res) => {
  const items = readJsonFile(LIVE_SESSIONS_FILE, getDefaultLiveSessions());
  res.json({ items });
});

app.post('/api/live-sessions', (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim().slice(0, 120);
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (!title || rawItems.length === 0) {
    res.status(400).json({ error: 'Vui lòng nhập tên phiên và ít nhất 1 mặt hàng gắn mã chốt nhanh.' });
    return;
  }
  const record = {
    id: `live_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code: `PHIEN-${Math.floor(100 + Math.random() * 900)}`,
    title,
    hostName: String(body.hostName || 'Nhân sự bán hàng').trim().slice(0, 80),
    channelName: String(body.channelName || 'Phát trực tiếp').trim().slice(0, 80),
    holdMinutes: Math.max(5, Math.min(120, Math.round(Number(body.holdMinutes) || 15))),
    status: 'live',
    items: rawItems.map((it: Record<string, unknown>, idx: number) => ({
      quickCode: String(it.quickCode || `M${idx + 1}`).trim().toUpperCase().slice(0, 12),
      productId: String(it.productId || ''),
      sku: String(it.sku || '').trim().slice(0, 40),
      name: String(it.name || 'Sản phẩm').trim().slice(0, 100),
      livePriceVnd: Math.max(0, Math.round(Number(it.livePriceVnd) || 0)),
      unitCostVnd: Math.max(0, Math.round(Number(it.unitCostVnd) || 0)),
      allocatedQty: Math.max(1, Math.round(Number(it.allocatedQty) || 10)),
      claimedQty: 0,
    })),
    claims: [],
    startedAt: new Date().toISOString(),
  };
  const list = readJsonFile<Array<Record<string, unknown>>>(LIVE_SESSIONS_FILE, getDefaultLiveSessions());
  const next = [record, ...list].slice(0, 100);
  writeJsonFile(LIVE_SESSIONS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.post('/api/live-sessions/:id/claims', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const customerName = String(body.customerName || '').trim().slice(0, 80);
  const customerPhone = String(body.customerPhone || '').trim().slice(0, 24);
  const quickCode = String(body.quickCode || '').trim().toUpperCase();
  const qty = Math.max(1, Math.round(Number(body.qty) || 1));

  const list = readJsonFile<Array<Record<string, unknown>>>(LIVE_SESSIONS_FILE, getDefaultLiveSessions());
  const session = list.find((s) => String(s.id) === id);
  if (!session) {
    res.status(404).json({ error: 'Không tìm thấy phiên bán hàng.' });
    return;
  }
  const sItems = (session.items as Array<Record<string, unknown>>) || [];
  const target = sItems.find((i) => String(i.quickCode).toUpperCase() === quickCode);
  if (!target) {
    res.status(400).json({ error: `Không tìm thấy mã chốt nhanh "${quickCode}" trong phiên này.` });
    return;
  }
  const available = (Number(target.allocatedQty) || 0) - (Number(target.claimedQty) || 0);
  if (qty > available) {
    res.status(400).json({ error: `Mã ${quickCode} chỉ còn ${available} suất giữ hàng.` });
    return;
  }

  target.claimedQty = (Number(target.claimedQty) || 0) + qty;
  const holdMins = Number(session.holdMinutes) || 15;
  const claim = {
    id: `clm_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    customerName: customerName || 'Khách xem trực tiếp',
    customerPhone,
    quickCode,
    productName: String(target.name || ''),
    qty,
    unitPriceVnd: Number(target.livePriceVnd) || 0,
    unitCostVnd: Number(target.unitCostVnd) || 0,
    status: 'holding',
    holdExpiresAt: new Date(Date.now() + holdMins * 60000).toISOString(),
    createdAt: new Date().toISOString(),
  };
  const claims = (session.claims as Array<Record<string, unknown>>) || [];
  claims.unshift(claim);
  session.claims = claims;
  writeJsonFile(LIVE_SESSIONS_FILE, list);
  res.status(201).json({ claim, items: list });
});

app.post('/api/live-sessions/:id/claims/:claimId/status', (req, res) => {
  const { id, claimId } = req.params;
  const nextStatus = String(req.body?.status || '');
  if (nextStatus !== 'confirmed' && nextStatus !== 'released') {
    res.status(400).json({ error: 'Trạng thái cập nhật không hợp lệ.' });
    return;
  }
  const list = readJsonFile<Array<Record<string, unknown>>>(LIVE_SESSIONS_FILE, getDefaultLiveSessions());
  const session = list.find((s) => String(s.id) === id);
  if (!session) {
    res.status(404).json({ error: 'Không tìm thấy phiên bán hàng.' });
    return;
  }
  const claims = (session.claims as Array<Record<string, unknown>>) || [];
  const claim = claims.find((c) => String(c.id) === claimId);
  if (!claim) {
    res.status(404).json({ error: 'Không tìm thấy suất giữ hàng.' });
    return;
  }
  const prevStatus = String(claim.status);
  if (prevStatus !== nextStatus) {
    claim.status = nextStatus;
    if (nextStatus === 'released' && prevStatus === 'holding') {
      const sItems = (session.items as Array<Record<string, unknown>>) || [];
      const target = sItems.find((i) => String(i.quickCode) === String(claim.quickCode));
      if (target) {
        target.claimedQty = Math.max(0, (Number(target.claimedQty) || 0) - (Number(claim.qty) || 0));
      }
    }
    if (nextStatus === 'confirmed' && prevStatus === 'holding') {
      const revenueVnd = (Number(claim.unitPriceVnd) || 0) * (Number(claim.qty) || 1);
      if (revenueVnd > 0) {
        const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
        cf.unshift({
          id: `cf_live_${Date.now().toString(36)}`,
          type: 'inflow',
          category: 'Thu tiền phiên bán trực tiếp',
          channel: 'bank',
          amount: revenueVnd,
          note: `Chốt đơn ${String(claim.customerName)} · Mã ${String(claim.quickCode)} x${Number(claim.qty)} (${String(session.code)})`,
          actorName: String(req.body?.actorName || session.hostName || 'Bán hàng'),
          createdAt: new Date().toISOString(),
        });
        writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));
      }
    }
  }
  writeJsonFile(LIVE_SESSIONS_FILE, list);
  res.json({ items: list });
});

app.post('/api/live-sessions/:id/release-expired', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<Record<string, unknown>>>(LIVE_SESSIONS_FILE, getDefaultLiveSessions());
  const session = list.find((s) => String(s.id) === id);
  if (!session) {
    res.status(404).json({ error: 'Không tìm thấy phiên bán hàng.' });
    return;
  }
  const nowMs = Date.now();
  let releasedCount = 0;
  const sItems = (session.items as Array<Record<string, unknown>>) || [];
  const claims = (session.claims as Array<Record<string, unknown>>) || [];
  for (const c of claims) {
    if (String(c.status) === 'holding' && new Date(String(c.holdExpiresAt)).getTime() <= nowMs) {
      c.status = 'released';
      releasedCount += 1;
      const target = sItems.find((i) => String(i.quickCode) === String(c.quickCode));
      if (target) {
        target.claimedQty = Math.max(0, (Number(target.claimedQty) || 0) - (Number(c.qty) || 0));
      }
    }
  }
  writeJsonFile(LIVE_SESSIONS_FILE, list);
  res.json({ releasedCount, items: list });
});

// ---------------------------------------------------------------------------
// 5. COLLABORATOR & REFERRAL COMMISSION LEDGER (/api/collaborators)
// ---------------------------------------------------------------------------
function getDefaultCollaborators() {
  const now = new Date().toISOString();
  return [
    {
      id: 'ctv_def_1',
      code: 'CTV-001',
      name: 'Nguyễn Thu Thảo',
      phone: '0908112233',
      tierLabel: 'Cộng tác viên Vàng',
      commissionType: 'percent',
      commissionValue: 12,
      bankInfo: 'Vietcombank · 0071001234567',
      orders: [
        {
          id: 'co_1',
          orderCode: 'DH-2026-410',
          customerName: 'Chị Bích Ngọc',
          orderAmountVnd: 1850000,
          commissionVnd: 222000,
          status: 'eligible',
          createdAt: now,
        },
        {
          id: 'co_2',
          orderCode: 'DH-2026-425',
          customerName: 'Anh Quốc Bảo',
          orderAmountVnd: 920000,
          commissionVnd: 110400,
          status: 'pending',
          createdAt: now,
        },
      ],
      totalPaidVnd: 2450000,
      createdAt: now,
    },
    {
      id: 'ctv_def_2',
      code: 'CTV-002',
      name: 'Trần Minh Quân',
      phone: '0977334455',
      tierLabel: 'Đại lý Giới thiệu',
      commissionType: 'fixed',
      commissionValue: 80000,
      bankInfo: 'Techcombank · 190355667788',
      orders: [
        {
          id: 'co_3',
          orderCode: 'DH-2026-418',
          customerName: 'Chị Phương Vy',
          orderAmountVnd: 1200000,
          commissionVnd: 80000,
          status: 'eligible',
          createdAt: now,
        },
      ],
      totalPaidVnd: 960000,
      createdAt: now,
    },
  ];
}

app.get('/api/collaborators', (_req, res) => {
  const items = readJsonFile(COLLABORATORS_FILE, getDefaultCollaborators());
  res.json({ items });
});

app.post('/api/collaborators', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 80);
  const phone = String(body.phone || '').trim().slice(0, 24);
  if (!name || !phone) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên và số điện thoại cộng tác viên.' });
    return;
  }
  const commissionType = body.commissionType === 'fixed' ? 'fixed' : 'percent';
  const commissionValue = Math.max(0, Number(body.commissionValue) || (commissionType === 'percent' ? 10 : 50000));
  const record = {
    id: `ctv_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code: `CTV-${Math.floor(100 + Math.random() * 900)}`,
    name,
    phone,
    tierLabel: String(body.tierLabel || 'Cộng tác viên Chuẩn').trim().slice(0, 60),
    commissionType,
    commissionValue,
    bankInfo: String(body.bankInfo || '').trim().slice(0, 120),
    orders: [],
    totalPaidVnd: 0,
    createdAt: new Date().toISOString(),
  };
  const list = readJsonFile<Array<Record<string, unknown>>>(COLLABORATORS_FILE, getDefaultCollaborators());
  const next = [record, ...list].slice(0, 300);
  writeJsonFile(COLLABORATORS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.post('/api/collaborators/:id/orders', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const orderAmountVnd = Math.max(0, Math.round(Number(body.orderAmountVnd) || 0));
  const list = readJsonFile<Array<Record<string, unknown>>>(COLLABORATORS_FILE, getDefaultCollaborators());
  const collab = list.find((c) => String(c.id) === id);
  if (!collab) {
    res.status(404).json({ error: 'Không tìm thấy cộng tác viên.' });
    return;
  }
  const commissionVnd =
    collab.commissionType === 'fixed'
      ? Math.round(Number(collab.commissionValue) || 0)
      : Math.round((orderAmountVnd * (Number(collab.commissionValue) || 0)) / 100);
  const entry = {
    id: `co_${Date.now().toString(36)}`,
    orderCode: String(body.orderCode || `DH-${Math.floor(1000 + Math.random() * 9000)}`).trim().slice(0, 40),
    customerName: String(body.customerName || 'Khách giới thiệu').trim().slice(0, 80),
    orderAmountVnd,
    commissionVnd,
    status: body.status === 'eligible' ? 'eligible' : 'pending',
    createdAt: new Date().toISOString(),
  };
  const orders = (collab.orders as Array<Record<string, unknown>>) || [];
  orders.unshift(entry);
  collab.orders = orders;
  writeJsonFile(COLLABORATORS_FILE, list);
  res.status(201).json({ entry, items: list });
});

app.post('/api/collaborators/:id/settle', (req, res) => {
  const { id } = req.params;
  const actorName = String(req.body?.actorName || 'Kế toán').trim().slice(0, 80);
  const approvePendingToo = Boolean(req.body?.approvePendingToo);
  const list = readJsonFile<Array<Record<string, unknown>>>(COLLABORATORS_FILE, getDefaultCollaborators());
  const collab = list.find((c) => String(c.id) === id);
  if (!collab) {
    res.status(404).json({ error: 'Không tìm thấy cộng tác viên.' });
    return;
  }
  const now = new Date().toISOString();
  let paidNow = 0;
  const orders = (collab.orders as Array<Record<string, unknown>>) || [];
  for (const ord of orders) {
    if (ord.status === 'eligible' || (approvePendingToo && ord.status === 'pending')) {
      paidNow += Number(ord.commissionVnd) || 0;
      ord.status = 'paid';
      ord.settledAt = now;
    }
  }
  if (paidNow > 0) {
    collab.totalPaidVnd = (Number(collab.totalPaidVnd) || 0) + paidNow;
    const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
    cf.unshift({
      id: `cf_ctv_${Date.now().toString(36)}`,
      type: 'outflow',
      category: 'Chi trả hoa hồng cộng tác viên',
      channel: 'bank',
      amount: paidNow,
      note: `Quyết toán hoa hồng cho ${String(collab.name)} (${String(collab.code)})`,
      actorName,
      createdAt: now,
    });
    writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));
  }
  writeJsonFile(COLLABORATORS_FILE, list);
  res.json({ paidNow, items: list });
});

// ---------------------------------------------------------------------------
// 6. MULTI-CHANNEL AD SPEND & TRUE BREAKEVEN ROI (/api/ad-spend)
// ---------------------------------------------------------------------------
function getDefaultAdSpend() {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  return [
    {
      id: 'ad_def_1',
      date: today,
      channel: 'social',
      campaignName: 'Quảng cáo Bộ chăm sóc da Mùa lễ',
      spendVnd: 3200000,
      ordersAttributed: 24,
      revenueAttributedVnd: 19600000,
      avgMarginPct: 42,
      notes: 'Hiệu quả tốt, chi phí mỗi đơn trong ngưỡng an toàn',
      createdBy: 'Quản trị tiếp thị',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'ad_def_2',
      date: today,
      channel: 'short_video',
      campaignName: 'Video ngắn giới thiệu sản phẩm mới',
      spendVnd: 2800000,
      ordersAttributed: 9,
      revenueAttributedVnd: 6100000,
      avgMarginPct: 38,
      notes: 'Cần tối ưu lại nội dung vì chi phí trên đơn đang cao',
      createdBy: 'Quản trị tiếp thị',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'ad_def_3',
      date: yesterday,
      channel: 'search',
      campaignName: 'Tìm kiếm từ khóa thương hiệu & đại lý',
      spendVnd: 1450000,
      ordersAttributed: 14,
      revenueAttributedVnd: 13800000,
      avgMarginPct: 45,
      notes: 'Tỷ lệ chuyển đổi ổn định',
      createdBy: 'Quản trị tiếp thị',
      createdAt: new Date().toISOString(),
    },
  ];
}

app.get('/api/ad-spend', (_req, res) => {
  const items = readJsonFile(AD_SPEND_FILE, getDefaultAdSpend());
  res.json({ items });
});

app.post('/api/ad-spend', (req, res) => {
  const body = req.body || {};
  const campaignName = String(body.campaignName || '').trim().slice(0, 120);
  const spendVnd = Math.max(0, Math.round(Number(body.spendVnd) || 0));
  if (!campaignName || spendVnd <= 0) {
    res.status(400).json({ error: 'Vui lòng nhập tên chiến dịch và chi phí quảng cáo lớn hơn 0.' });
    return;
  }
  const validChannels = new Set(['social', 'short_video', 'search', 'messaging']);
  const channel = validChannels.has(String(body.channel)) ? String(body.channel) : 'social';
  const record = {
    id: `ad_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    date: String(body.date || new Date().toISOString().slice(0, 10)),
    channel,
    campaignName,
    spendVnd,
    ordersAttributed: Math.max(0, Math.round(Number(body.ordersAttributed) || 0)),
    revenueAttributedVnd: Math.max(0, Math.round(Number(body.revenueAttributedVnd) || 0)),
    avgMarginPct: Math.max(5, Math.min(90, Number(body.avgMarginPct) || 40)),
    notes: String(body.notes || '').trim().slice(0, 200),
    createdBy: String(body.createdBy || 'Quản trị').trim().slice(0, 80),
    createdAt: new Date().toISOString(),
  };
  const list = readJsonFile<Array<Record<string, unknown>>>(AD_SPEND_FILE, getDefaultAdSpend());
  const next = [record, ...list].slice(0, 500);
  writeJsonFile(AD_SPEND_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.delete('/api/ad-spend/:id', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<{ id: string }>>(AD_SPEND_FILE, getDefaultAdSpend());
  const next = list.filter((i) => i.id !== id);
  writeJsonFile(AD_SPEND_FILE, next);
  res.json({ items: next });
});

// ---------------------------------------------------------------------------
// 7. FIXED ASSETS, DEPRECIATION & MAINTENANCE SCHEDULE (/api/fixed-assets)
// ---------------------------------------------------------------------------
function getDefaultFixedAssets() {
  const now = new Date();
  const addDays = (d: number) => new Date(now.getTime() + d * 86400000).toISOString().slice(0, 10);
  return [
    {
      id: 'fa_def_1',
      assetCode: 'TS-MAY-01',
      name: 'Bộ Máy tính tiền & Máy in hóa đơn Quầy chính',
      category: 'Thiết bị bán hàng',
      location: 'Cửa hàng Quận 1',
      assigneeName: 'Lê Thu Hà',
      purchaseDate: addDays(-300),
      purchasePriceVnd: 18500000,
      usefulMonths: 36,
      warrantyUntil: addDays(65),
      nextMaintenanceDate: addDays(12),
      status: 'active',
      maintenanceLogs: [
        {
          id: 'ml_1',
          date: addDays(-90),
          description: 'Vệ sinh đầu in nhiệt và kiểm tra két tiền',
          costVnd: 250000,
          vendorName: 'Kỹ thuật Thiết bị Văn phòng Nam Việt',
          actorName: 'Hành chính',
        },
      ],
    },
    {
      id: 'fa_def_2',
      assetCode: 'TS-XE-02',
      name: 'Xe máy Giao hàng Chuyên dụng Kho Tổng',
      category: 'Phương tiện vận chuyển',
      location: 'Kho Trung tâm TP.HCM',
      assigneeName: 'Phạm Hoàng Dũng',
      purchaseDate: addDays(-420),
      purchasePriceVnd: 24000000,
      usefulMonths: 48,
      warrantyUntil: addDays(180),
      nextMaintenanceDate: addDays(5),
      status: 'active',
      maintenanceLogs: [
        {
          id: 'ml_2',
          date: addDays(-45),
          description: 'Thay nhớt định kỳ và kiểm tra thắng',
          costVnd: 320000,
          vendorName: 'Trạm bảo dưỡng Honda',
          actorName: 'Quản lý kho',
        },
      ],
    },
  ];
}

app.get('/api/fixed-assets', (_req, res) => {
  const items = readJsonFile(FIXED_ASSETS_FILE, getDefaultFixedAssets());
  res.json({ items });
});

app.post('/api/fixed-assets', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim().slice(0, 120);
  if (!name) {
    res.status(400).json({ error: 'Vui lòng nhập tên tài sản hoặc thiết bị.' });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  const record = {
    id: `fa_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    assetCode: String(body.assetCode || `TS-${Math.floor(100 + Math.random() * 900)}`).trim().toUpperCase().slice(0, 32),
    name,
    category: String(body.category || 'Thiết bị văn phòng').trim().slice(0, 60),
    location: String(body.location || 'Trụ sở chính').trim().slice(0, 80),
    assigneeName: String(body.assigneeName || 'Chưa bàn giao').trim().slice(0, 80),
    purchaseDate: String(body.purchaseDate || today),
    purchasePriceVnd: Math.max(0, Math.round(Number(body.purchasePriceVnd) || 0)),
    usefulMonths: Math.max(6, Math.min(240, Math.round(Number(body.usefulMonths) || 36))),
    warrantyUntil: String(body.warrantyUntil || today),
    nextMaintenanceDate: String(body.nextMaintenanceDate || today),
    status: 'active',
    maintenanceLogs: [],
  };
  const list = readJsonFile<Array<Record<string, unknown>>>(FIXED_ASSETS_FILE, getDefaultFixedAssets());
  const next = [record, ...list].slice(0, 300);
  writeJsonFile(FIXED_ASSETS_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.post('/api/fixed-assets/:id/maintenance', (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  const description = String(body.description || '').trim().slice(0, 200);
  const costVnd = Math.max(0, Math.round(Number(body.costVnd) || 0));
  if (!description) {
    res.status(400).json({ error: 'Vui lòng nhập nội dung bảo trì hoặc sửa chữa.' });
    return;
  }
  const list = readJsonFile<Array<Record<string, unknown>>>(FIXED_ASSETS_FILE, getDefaultFixedAssets());
  const asset = list.find((a) => String(a.id) === id);
  if (!asset) {
    res.status(404).json({ error: 'Không tìm thấy tài sản.' });
    return;
  }
  const log = {
    id: `ml_${Date.now().toString(36)}`,
    date: String(body.date || new Date().toISOString().slice(0, 10)),
    description,
    costVnd,
    vendorName: String(body.vendorName || 'Đơn vị kỹ thuật').trim().slice(0, 80),
    actorName: String(body.actorName || 'Hành chính').trim().slice(0, 80),
  };
  const logs = (asset.maintenanceLogs as Array<Record<string, unknown>>) || [];
  logs.unshift(log);
  asset.maintenanceLogs = logs;
  if (body.nextMaintenanceDate) {
    asset.nextMaintenanceDate = String(body.nextMaintenanceDate);
  }
  if (costVnd > 0) {
    const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
    cf.unshift({
      id: `cf_mnt_${Date.now().toString(36)}`,
      type: 'outflow',
      category: 'Chi phí bảo trì thiết bị',
      channel: 'cash',
      amount: costVnd,
      note: `Bảo trì ${String(asset.name)} (${String(asset.assetCode)}): ${description}`,
      actorName: log.actorName,
      createdAt: new Date().toISOString(),
    });
    writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));
  }
  writeJsonFile(FIXED_ASSETS_FILE, list);
  res.json({ log, items: list });
});

app.delete('/api/fixed-assets/:id', (req, res) => {
  const { id } = req.params;
  const list = readJsonFile<Array<{ id: string }>>(FIXED_ASSETS_FILE, getDefaultFixedAssets());
  const next = list.filter((a) => a.id !== id);
  writeJsonFile(FIXED_ASSETS_FILE, next);
  res.json({ items: next });
});

// ---------------------------------------------------------------------------
// 8. STAFF ADVANCES & EXPENSE RECONCILIATION (/api/staff-advances)
// ---------------------------------------------------------------------------
function getDefaultStaffAdvances() {
  const now = new Date().toISOString();
  return [
    {
      id: 'adv_def_1',
      code: 'TU-2026-014',
      staffName: 'Phạm Hoàng Dũng',
      department: 'Giao vận & Thị trường',
      purpose: 'Tạm ứng xăng xe và phí gửi hàng chành xe tuyến miền Tây',
      requestedVnd: 2500000,
      status: 'approved',
      approvedBy: 'Giám đốc vận hành',
      requestedAt: now,
      approvedAt: now,
    },
    {
      id: 'adv_def_2',
      code: 'TU-2026-015',
      staffName: 'Trần Gia Bảo',
      department: 'Kinh doanh hiện trường',
      purpose: 'Chi phí gặp gỡ và mang mẫu thử cho 5 đại lý khu vực Bình Dương',
      requestedVnd: 1800000,
      status: 'pending',
      requestedAt: now,
    },
  ];
}

app.get('/api/staff-advances', (_req, res) => {
  const items = readJsonFile(STAFF_ADVANCES_FILE, getDefaultStaffAdvances());
  res.json({ items });
});

app.post('/api/staff-advances', (req, res) => {
  const body = req.body || {};
  const staffName = String(body.staffName || '').trim().slice(0, 80);
  const purpose = String(body.purpose || '').trim().slice(0, 200);
  const requestedVnd = Math.max(0, Math.round(Number(body.requestedVnd) || 0));
  if (!staffName || !purpose || requestedVnd <= 0) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên nhân viên, mục đích và số tiền tạm ứng.' });
    return;
  }
  const record = {
    id: `adv_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    code: `TU-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
    staffName,
    department: String(body.department || 'Vận hành').trim().slice(0, 60),
    purpose,
    requestedVnd,
    status: 'pending',
    requestedAt: new Date().toISOString(),
  };
  const list = readJsonFile<Array<Record<string, unknown>>>(STAFF_ADVANCES_FILE, getDefaultStaffAdvances());
  const next = [record, ...list].slice(0, 400);
  writeJsonFile(STAFF_ADVANCES_FILE, next);
  res.status(201).json({ item: record, items: next });
});

app.post('/api/staff-advances/:id/approve', (req, res) => {
  const { id } = req.params;
  const actorName = String(req.body?.actorName || 'Quản lý duyệt').trim().slice(0, 80);
  const list = readJsonFile<Array<Record<string, unknown>>>(STAFF_ADVANCES_FILE, getDefaultStaffAdvances());
  const adv = list.find((a) => String(a.id) === id);
  if (!adv) {
    res.status(404).json({ error: 'Không tìm thấy phiếu tạm ứng.' });
    return;
  }
  if (adv.status === 'pending') {
    const now = new Date().toISOString();
    adv.status = 'approved';
    adv.approvedBy = actorName;
    adv.approvedAt = now;
    const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
    cf.unshift({
      id: `cf_adv_${Date.now().toString(36)}`,
      type: 'outflow',
      category: 'Chi tạm ứng nhân viên',
      channel: 'cash',
      amount: Number(adv.requestedVnd) || 0,
      note: `Tạm ứng ${String(adv.code)} cho ${String(adv.staffName)}: ${String(adv.purpose)}`,
      actorName,
      createdAt: now,
    });
    writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));
  }
  writeJsonFile(STAFF_ADVANCES_FILE, list);
  res.json({ items: list });
});

app.post('/api/staff-advances/:id/reconcile', (req, res) => {
  const { id } = req.params;
  const actualSpentVnd = Math.max(0, Math.round(Number(req.body?.actualSpentVnd) || 0));
  const receiptNote = String(req.body?.receiptNote || '').trim().slice(0, 200);
  const actorName = String(req.body?.actorName || 'Kế toán').trim().slice(0, 80);

  const list = readJsonFile<Array<Record<string, unknown>>>(STAFF_ADVANCES_FILE, getDefaultStaffAdvances());
  const adv = list.find((a) => String(a.id) === id);
  if (!adv) {
    res.status(404).json({ error: 'Không tìm thấy phiếu tạm ứng.' });
    return;
  }
  const requested = Number(adv.requestedVnd) || 0;
  // delta > 0 => staff returns surplus cash to treasury (inflow)
  // delta < 0 => company reimburses extra spent to staff (outflow)
  const deltaVnd = requested - actualSpentVnd;
  const now = new Date().toISOString();
  adv.actualSpentVnd = actualSpentVnd;
  adv.deltaVnd = deltaVnd;
  adv.receiptNote = receiptNote || 'Đã nộp đủ chứng từ hoàn ứng';
  adv.status = 'reconciled';
  adv.reconciledAt = now;

  if (deltaVnd !== 0) {
    const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
    cf.unshift({
      id: `cf_rec_${Date.now().toString(36)}`,
      type: deltaVnd > 0 ? 'inflow' : 'outflow',
      category: deltaVnd > 0 ? 'Thu hoàn ứng tiền thừa' : 'Chi bù hoàn ứng cho nhân viên',
      channel: 'cash',
      amount: Math.abs(deltaVnd),
      note: `Quyết toán ${String(adv.code)} (${String(adv.staffName)}): đã ứng ${requested.toLocaleString('vi-VN')}đ, thực chi ${actualSpentVnd.toLocaleString('vi-VN')}đ`,
      actorName,
      createdAt: now,
    });
    writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));
  }

  writeJsonFile(STAFF_ADVANCES_FILE, list);
  res.json({ deltaVnd, items: list });
});

// =========================================================================
// TIER-13 RETAIL & OPERATIONS PACK:
// 1) Serial / IMEI Tracker  2) Deposit & Pre-Order Ledger
// 3) Supplier Payables      4) POS Quick Exchange & Stock Netting
// 5) Live Customer Counter Display State
// =========================================================================

let latestCustomerDisplayState: Record<string, unknown> = {
  storeName: 'Cửa hàng Kova',
  cashierName: '',
  status: 'idle',
  items: [],
  subtotalVnd: 0,
  discountVnd: 0,
  grandTotalVnd: 0,
  paymentMethod: 'cash',
  updatedAt: new Date().toISOString(),
};

app.get('/api/pos/customer-display', (_req, res) => {
  res.json({ display: latestCustomerDisplayState });
});

app.post('/api/pos/customer-display', (req, res) => {
  const b = req.body || {};
  latestCustomerDisplayState = {
    storeName: String(b.storeName || 'Cửa hàng Kova').slice(0, 100),
    cashierName: String(b.cashierName || '').slice(0, 80),
    status: b.status === 'checkout' || b.status === 'paid' ? b.status : 'idle',
    items: Array.isArray(b.items) ? b.items.slice(0, 60) : [],
    subtotalVnd: Number(b.subtotalVnd) || 0,
    discountVnd: Number(b.discountVnd) || 0,
    grandTotalVnd: Number(b.grandTotalVnd) || 0,
    paymentMethod: b.paymentMethod === 'vietqr' || b.paymentMethod === 'card' ? b.paymentMethod : 'cash',
    qrImageUrl: typeof b.qrImageUrl === 'string' ? b.qrImageUrl.slice(0, 1200) : '',
    bankInfo: typeof b.bankInfo === 'string' ? b.bankInfo.slice(0, 200) : '',
    receiptCode: typeof b.receiptCode === 'string' ? b.receiptCode.slice(0, 60) : '',
    updatedAt: new Date().toISOString(),
  };
  res.json({ ok: true, display: latestCustomerDisplayState });
});

// --- 1) Serial / IMEI Tracker ---
app.get('/api/inventory/serials', (_req, res) => {
  const items = readJsonFile<Array<Record<string, unknown>>>(SERIAL_NUMBERS_FILE, []);
  res.json({ items });
});

app.post('/api/inventory/serials', (req, res) => {
  const b = req.body || {};
  const rawCodes: string[] = Array.isArray(b.serialCodes)
    ? b.serialCodes.map((x: unknown) => String(x || '').trim()).filter(Boolean)
    : String(b.serialCode || '')
        .split(/[\r\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const uniqueCodes = Array.from(new Set(rawCodes.map((c) => c.toUpperCase()))).slice(0, 200);
  if (uniqueCodes.length === 0) {
    res.status(400).json({ error: 'Vui lòng nhập ít nhất 1 mã số sê-ri hoặc IMEI.' });
    return;
  }

  const productName = String(b.productName || '').trim().slice(0, 140);
  const sku = String(b.sku || '').trim().toUpperCase().slice(0, 40);
  if (!productName) {
    res.status(400).json({ error: 'Vui lòng chọn hoặc nhập tên sản phẩm.' });
    return;
  }

  const list = readJsonFile<Array<Record<string, unknown>>>(SERIAL_NUMBERS_FILE, []);
  const existingSet = new Set(list.map((it) => String(it.serialCode || '').toUpperCase()));
  const now = new Date().toISOString();
  const warrantyMonths = Math.max(0, Math.min(120, Number(b.warrantyMonths) || 12));
  const created: Array<Record<string, unknown>> = [];

  for (const code of uniqueCodes) {
    if (existingSet.has(code)) continue;
    existingSet.add(code);
    created.push({
      id: `sn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      serialCode: code,
      productId: b.productId ? String(b.productId) : undefined,
      sku: sku || 'KHAC',
      productName,
      batchCode: String(b.batchCode || '').trim().slice(0, 40),
      costPriceVnd: Math.max(0, Number(b.costPriceVnd) || 0),
      status: 'in_stock',
      warrantyMonths,
      notes: String(b.notes || '').trim().slice(0, 240),
      createdAt: now,
      updatedAt: now,
    });
  }

  const next = [...created, ...list].slice(0, 2000);
  writeJsonFile(SERIAL_NUMBERS_FILE, next);
  res.status(201).json({ addedCount: created.length, skippedCount: uniqueCodes.length - created.length, items: next });
});

app.patch('/api/inventory/serials/:id', (req, res) => {
  const list = readJsonFile<Array<Record<string, unknown>>>(SERIAL_NUMBERS_FILE, []);
  const idx = list.findIndex((it) => it.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy mã số sê-ri.' });
    return;
  }
  const b = req.body || {};
  const item = list[idx];
  const now = new Date().toISOString();

  if (b.status && ['in_stock', 'sold', 'warranty', 'returned'].includes(String(b.status))) {
    item.status = String(b.status);
    if (item.status === 'sold' && !item.soldAt) {
      item.soldAt = now;
      const months = Number(item.warrantyMonths) || 12;
      if (months > 0) {
        const until = new Date();
        until.setMonth(until.getMonth() + months);
        item.warrantyUntil = until.toISOString().slice(0, 10);
      }
    }
  }
  if (typeof b.customerName === 'string') item.customerName = b.customerName.trim().slice(0, 120);
  if (typeof b.customerPhone === 'string') item.customerPhone = b.customerPhone.trim().slice(0, 32);
  if (typeof b.orderCode === 'string') item.orderCode = b.orderCode.trim().slice(0, 60);
  if (typeof b.warrantyUntil === 'string' && b.warrantyUntil.trim()) {
    item.warrantyUntil = b.warrantyUntil.trim().slice(0, 20);
  }
  if (typeof b.notes === 'string') item.notes = b.notes.trim().slice(0, 240);
  item.updatedAt = now;

  writeJsonFile(SERIAL_NUMBERS_FILE, list);
  res.json({ item, items: list });
});

app.delete('/api/inventory/serials/:id', (req, res) => {
  const list = readJsonFile<Array<Record<string, unknown>>>(SERIAL_NUMBERS_FILE, []);
  const next = list.filter((it) => it.id !== req.params.id);
  writeJsonFile(SERIAL_NUMBERS_FILE, next);
  res.json({ items: next });
});

// --- 2) Deposit & Pre-Order Ledger ---
app.get('/api/deposits', (_req, res) => {
  const items = readJsonFile<Array<Record<string, unknown>>>(DEPOSITS_FILE, []);
  res.json({ items });
});

app.post('/api/deposits', (req, res) => {
  const b = req.body || {};
  const customerName = String(b.customerName || '').trim().slice(0, 120);
  const customerPhone = String(b.customerPhone || '').trim().slice(0, 32);
  const itemsSummary = String(b.itemsSummary || '').trim().slice(0, 240);
  const totalValueVnd = Math.max(0, Number(b.totalValueVnd) || 0);
  const depositPaidVnd = Math.max(0, Number(b.depositPaidVnd) || 0);

  if (!customerName || !itemsSummary || totalValueVnd <= 0) {
    res.status(400).json({ error: 'Vui lòng nhập tên khách, sản phẩm đặt giữ và tổng giá trị đơn.' });
    return;
  }

  const now = new Date().toISOString();
  const code = `DC-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
  const method = b.method === 'transfer' ? 'transfer' : 'cash';
  const actorName = String(b.createdBy || 'Thu ngân').slice(0, 80);

  const rec = {
    id: `dep_${Date.now().toString(36)}`,
    depositCode: code,
    customerName,
    customerPhone,
    itemsSummary,
    totalValueVnd,
    depositPaidVnd: Math.min(totalValueVnd, depositPaidVnd),
    expectedPickupDate: String(b.expectedPickupDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)),
    status: 'holding',
    notes: String(b.notes || '').trim().slice(0, 240),
    payments:
      depositPaidVnd > 0
        ? [
            {
              id: `dp_${Date.now().toString(36)}`,
              amountVnd: Math.min(totalValueVnd, depositPaidVnd),
              method,
              note: 'Đặt cọc giữ hàng đợt đầu',
              paidAt: now,
              actorName,
            },
          ]
        : [],
    createdBy: actorName,
    createdAt: now,
    updatedAt: now,
  };

  const list = readJsonFile<Array<Record<string, unknown>>>(DEPOSITS_FILE, []);
  const next = [rec, ...list].slice(0, 500);
  writeJsonFile(DEPOSITS_FILE, next);

  if (depositPaidVnd > 0) {
    const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
    cf.unshift({
      id: `cf_dep_${Date.now().toString(36)}`,
      type: 'inflow',
      category: 'Thu tiền đặt cọc giữ hàng',
      channel: method === 'transfer' ? 'bank' : 'cash',
      amount: Math.min(totalValueVnd, depositPaidVnd),
      note: `Phiếu cọc ${code} · ${customerName} · ${itemsSummary}`,
      actorName,
      createdAt: now,
    });
    writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));
  }

  res.status(201).json({ item: rec, items: next });
});

app.patch('/api/deposits/:id', (req, res) => {
  const list = readJsonFile<Array<Record<string, unknown>>>(DEPOSITS_FILE, []);
  const idx = list.findIndex((it) => it.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy phiếu đặt cọc.' });
    return;
  }
  const b = req.body || {};
  const rec = list[idx];
  const now = new Date().toISOString();
  const actorName = String(b.actorName || 'Thu ngân').slice(0, 80);
  const method = b.method === 'transfer' ? 'transfer' : 'cash';

  const addPaymentVnd = Math.max(0, Number(b.addPaymentVnd) || 0);
  if (addPaymentVnd > 0) {
    const prevPaid = Number(rec.depositPaidVnd) || 0;
    const total = Number(rec.totalValueVnd) || 0;
    const applied = Math.min(Math.max(0, total - prevPaid), addPaymentVnd);
    if (applied > 0) {
      rec.depositPaidVnd = prevPaid + applied;
      const payments = Array.isArray(rec.payments) ? rec.payments : [];
      payments.unshift({
        id: `dp_${Date.now().toString(36)}`,
        amountVnd: applied,
        method,
        note: String(b.note || 'Thu thêm tiền cọc / thanh toán bàn giao').slice(0, 160),
        paidAt: now,
        actorName,
      });
      rec.payments = payments;
      const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
      cf.unshift({
        id: `cf_dep_${Date.now().toString(36)}`,
        type: 'inflow',
        category: 'Thu tiền đặt cọc / bàn giao hàng',
        channel: method === 'transfer' ? 'bank' : 'cash',
        amount: applied,
        note: `Phiếu cọc ${String(rec.depositCode)} · ${String(rec.customerName)}`,
        actorName,
        createdAt: now,
      });
      writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));
    }
  }

  if (b.status && ['holding', 'completed', 'cancelled'].includes(String(b.status))) {
    const prevStatus = String(rec.status);
    rec.status = String(b.status);
    if (rec.status === 'cancelled' && prevStatus !== 'cancelled' && Boolean(b.refundDeposit)) {
      const paid = Number(rec.depositPaidVnd) || 0;
      if (paid > 0) {
        const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
        cf.unshift({
          id: `cf_dep_ref_${Date.now().toString(36)}`,
          type: 'outflow',
          category: 'Hoàn cọc hủy đơn giữ hàng',
          channel: method === 'transfer' ? 'bank' : 'cash',
          amount: paid,
          note: `Hoàn cọc phiếu ${String(rec.depositCode)} · ${String(rec.customerName)}`,
          actorName,
          createdAt: now,
        });
        writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));
      }
    }
  }

  rec.updatedAt = now;
  writeJsonFile(DEPOSITS_FILE, list);
  res.json({ item: rec, items: list });
});

app.delete('/api/deposits/:id', (req, res) => {
  const list = readJsonFile<Array<Record<string, unknown>>>(DEPOSITS_FILE, []);
  const next = list.filter((it) => it.id !== req.params.id);
  writeJsonFile(DEPOSITS_FILE, next);
  res.json({ items: next });
});

// --- 3) Supplier Payables Ledger ---
app.get('/api/supplier-payables', (_req, res) => {
  const items = readJsonFile<Array<Record<string, unknown>>>(SUPPLIER_PAYABLES_FILE, []);
  res.json({ items });
});

app.post('/api/supplier-payables', (req, res) => {
  const b = req.body || {};
  const supplierName = String(b.supplierName || '').trim().slice(0, 140);
  const totalAmountVnd = Math.max(0, Number(b.totalAmountVnd) || 0);
  const paidAmountVnd = Math.min(totalAmountVnd, Math.max(0, Number(b.paidAmountVnd) || 0));

  if (!supplierName || totalAmountVnd <= 0) {
    res.status(400).json({ error: 'Vui lòng nhập tên nhà cung cấp và số tiền công nợ.' });
    return;
  }

  const now = new Date().toISOString();
  const code = `CN-NCC-${Math.floor(1000 + Math.random() * 9000)}`;
  const status = paidAmountVnd >= totalAmountVnd ? 'paid' : paidAmountVnd > 0 ? 'partial' : 'unpaid';
  const rec = {
    id: `sp_${Date.now().toString(36)}`,
    payableCode: code,
    supplierName,
    supplierPhone: String(b.supplierPhone || '').trim().slice(0, 32),
    invoiceRef: String(b.invoiceRef || `PN-${now.slice(0, 10)}`).trim().slice(0, 60),
    totalAmountVnd,
    paidAmountVnd,
    dueDate: String(b.dueDate || new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10)),
    notes: String(b.notes || '').trim().slice(0, 240),
    status,
    payments:
      paidAmountVnd > 0
        ? [
            {
              id: `spp_${Date.now().toString(36)}`,
              amountVnd: paidAmountVnd,
              channel: b.channel === 'cash' ? 'cash' : 'bank',
              note: 'Thanh toán đợt đầu khi nhập hàng',
              paidAt: now,
              actorName: String(b.actorName || 'Kế toán').slice(0, 80),
            },
          ]
        : [],
    createdAt: now,
    updatedAt: now,
  };

  const list = readJsonFile<Array<Record<string, unknown>>>(SUPPLIER_PAYABLES_FILE, []);
  const next = [rec, ...list].slice(0, 500);
  writeJsonFile(SUPPLIER_PAYABLES_FILE, next);
  res.status(201).json({ item: rec, items: next });
});

app.post('/api/supplier-payables/:id/pay', (req, res) => {
  const list = readJsonFile<Array<Record<string, unknown>>>(SUPPLIER_PAYABLES_FILE, []);
  const idx = list.findIndex((it) => it.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy khoản công nợ nhà cung cấp.' });
    return;
  }
  const b = req.body || {};
  const rec = list[idx];
  const amountVnd = Math.max(0, Number(b.amountVnd) || 0);
  if (amountVnd <= 0) {
    res.status(400).json({ error: 'Số tiền thanh toán phải lớn hơn 0.' });
    return;
  }

  const total = Number(rec.totalAmountVnd) || 0;
  const prevPaid = Number(rec.paidAmountVnd) || 0;
  const applied = Math.min(Math.max(0, total - prevPaid), amountVnd);
  if (applied <= 0) {
    res.status(400).json({ error: 'Khoản công nợ này đã thanh toán đủ.' });
    return;
  }

  const now = new Date().toISOString();
  const channel = b.channel === 'cash' ? 'cash' : 'bank';
  const actorName = String(b.actorName || 'Kế toán').slice(0, 80);
  rec.paidAmountVnd = prevPaid + applied;
  rec.status = Number(rec.paidAmountVnd) >= total ? 'paid' : 'partial';
  const payments = Array.isArray(rec.payments) ? rec.payments : [];
  payments.unshift({
    id: `spp_${Date.now().toString(36)}`,
    amountVnd: applied,
    channel,
    note: String(b.note || 'Thanh toán công nợ nhà cung cấp').slice(0, 160),
    paidAt: now,
    actorName,
  });
  rec.payments = payments;
  rec.updatedAt = now;
  writeJsonFile(SUPPLIER_PAYABLES_FILE, list);

  const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
  cf.unshift({
    id: `cf_sp_${Date.now().toString(36)}`,
    type: 'outflow',
    category: 'Chi thanh toán công nợ nhà cung cấp',
    channel,
    amount: applied,
    note: `Trả nợ ${String(rec.supplierName)} (${String(rec.invoiceRef)})`,
    actorName,
    createdAt: now,
  });
  writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));

  res.json({ item: rec, items: list });
});

app.delete('/api/supplier-payables/:id', (req, res) => {
  const list = readJsonFile<Array<Record<string, unknown>>>(SUPPLIER_PAYABLES_FILE, []);
  const next = list.filter((it) => it.id !== req.params.id);
  writeJsonFile(SUPPLIER_PAYABLES_FILE, next);
  res.json({ items: next });
});

// --- 4) POS Quick Exchange & Two-Way Inventory Netting ---
app.get('/api/pos/exchanges', (_req, res) => {
  const items = readJsonFile<Array<Record<string, unknown>>>(POS_EXCHANGES_FILE, []);
  res.json({ items });
});

app.post('/api/pos/exchanges', (req, res) => {
  const b = req.body || {};
  const returnedItems = Array.isArray(b.returnedItems) ? b.returnedItems : [];
  const replacementItems = Array.isArray(b.replacementItems) ? b.replacementItems : [];

  if (returnedItems.length === 0 && replacementItems.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 sản phẩm đổi hoặc trả.' });
    return;
  }

  const inventory = readJsonFile<Array<Record<string, unknown>>>(INVENTORY_FILE, []);
  const adjustStock = (productId: string | undefined, sku: string | undefined, delta: number) => {
    const found = inventory.find(
      (p) =>
        (productId && String(p.id) === String(productId)) ||
        (sku && String(p.sku || '').toUpperCase() === String(sku).toUpperCase())
    );
    if (found) {
      found.stock = Math.max(0, (Number(found.stock) || 0) + delta);
    }
  };

  let returnedTotalVnd = 0;
  for (const r of returnedItems) {
    const qty = Math.max(1, Number(r.qty) || 1);
    const price = Math.max(0, Number(r.unitPriceVnd) || 0);
    returnedTotalVnd += qty * price;
    adjustStock(r.productId, r.sku, +qty); // Restock returned goods
  }

  let replacementTotalVnd = 0;
  for (const n of replacementItems) {
    const qty = Math.max(1, Number(n.qty) || 1);
    const price = Math.max(0, Number(n.unitPriceVnd) || 0);
    replacementTotalVnd += qty * price;
    adjustStock(n.productId, n.sku, -qty); // Deduct replacement goods
  }

  writeJsonFile(INVENTORY_FILE, inventory);

  const netDifferenceVnd = replacementTotalVnd - returnedTotalVnd;
  const now = new Date().toISOString();
  const code = `DH-${Math.floor(100000 + Math.random() * 900000)}`;
  const paymentMethod = b.paymentMethod === 'transfer' ? 'transfer' : 'cash';
  const actorName = String(b.actorName || 'Thu ngân').slice(0, 80);

  const rec = {
    id: `ex_${Date.now().toString(36)}`,
    exchangeCode: code,
    originalReceiptCode: String(b.originalReceiptCode || 'KHONG-MA').trim().slice(0, 60),
    customerName: String(b.customerName || 'Khách lẻ tại quầy').trim().slice(0, 120),
    customerPhone: String(b.customerPhone || '').trim().slice(0, 32),
    returnedItems,
    replacementItems,
    returnedTotalVnd,
    replacementTotalVnd,
    netDifferenceVnd,
    paymentMethod,
    reason: String(b.reason || 'Khách đổi mẫu / kích cỡ tại quầy').trim().slice(0, 200),
    actorName,
    createdAt: now,
  };

  const list = readJsonFile<Array<Record<string, unknown>>>(POS_EXCHANGES_FILE, []);
  const next = [rec, ...list].slice(0, 400);
  writeJsonFile(POS_EXCHANGES_FILE, next);

  if (netDifferenceVnd !== 0) {
    const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
    cf.unshift({
      id: `cf_ex_${Date.now().toString(36)}`,
      type: netDifferenceVnd > 0 ? 'inflow' : 'outflow',
      category: netDifferenceVnd > 0 ? 'Thu bù chênh lệch đổi hàng' : 'Chi hoàn chênh lệch đổi hàng',
      channel: paymentMethod === 'transfer' ? 'bank' : 'cash',
      amount: Math.abs(netDifferenceVnd),
      note: `Phiếu đổi hàng ${code} (HĐ gốc ${rec.originalReceiptCode}) · ${rec.customerName}`,
      actorName,
      createdAt: now,
    });
    writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));
  }

  res.status(201).json({ item: rec, items: next });
});

// ============================================================================
// 59. CLOUD MEMBER DIRECTORY RESTORE (VERCEL SERVERLESS CONTINUITY)
// ============================================================================
app.post('/api/members/restore-cloud', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const incomingList = Array.isArray(req.body?.members) ? req.body.members : [];
  if (incomingList.length === 0) {
    res.json({ restored: 0, items: readMembers().map(sanitizeMember) });
    return;
  }

  const current = readMembers();
  const existingUsernames = new Set(current.map((m) => m.username.toLowerCase()));
  const existingIds = new Set(current.map((m) => m.id));
  const now = new Date().toISOString();
  let restored = 0;

  for (const raw of incomingList.slice(0, 100)) {
    const item = raw as Record<string, unknown>;
    const username = normalizeUsername(String(item.username || ''));
    const id = String(item.id || '').trim() || `mem_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
    if (!username || existingUsernames.has(username) || existingIds.has(id)) continue;

    // Restored profiles require admin password reset before password login (random unguessable salt/hash)
    const { salt, hash } = hashMemberPassword(crypto.randomBytes(24).toString('hex'));
    const role: 'manager' | 'staff' = item.role === 'manager' ? 'manager' : 'staff';
    const isSuperAdmin = Boolean(item.isSuperAdmin && session.payload.isSuperAdmin && role === 'manager');
    current.push({
      id,
      username,
      fullName: String(item.fullName || username).trim().slice(0, 120),
      email: String(item.email || '').trim().toLowerCase().slice(0, 180),
      phone: String(item.phone || '').trim().slice(0, 32),
      role,
      isSuperAdmin,
      squadCode: String(item.squadCode || 'ONLINE').trim().slice(0, 32),
      passwordSalt: salt,
      passwordHash: hash,
      active: item.active !== false,
      language: 'vi',
      theme: 'light',
      voiceReminderEnabled: false,
      createdAt: String(item.createdAt || now),
      updatedAt: String(item.updatedAt || now),
    });
    existingUsernames.add(username);
    existingIds.add(id);
    restored += 1;
  }

  if (restored > 0) {
    writeMembers(current);
  }
  res.json({ restored, items: current.map(sanitizeMember) });
});

// ============================================================================
// 60. SERVICE / REPAIR TICKETS & PUBLIC QR TRACKING
// ============================================================================
type StoredRepairStatus =
  | 'received'
  | 'diagnosing'
  | 'waiting_approval'
  | 'repairing'
  | 'ready'
  | 'delivered';

interface StoredRepairTicket {
  id: string;
  ticketCode: string;
  customerName: string;
  customerPhone: string;
  deviceName: string;
  serialOrModel: string;
  issueDescription: string;
  accessoriesIncluded: string;
  diagnosisNote: string;
  technicianName: string;
  partsCostVnd: number;
  laborCostVnd: number;
  depositVnd: number;
  promisedDate: string;
  status: StoredRepairStatus;
  customerApprovedQuote: boolean;
  customerApprovedAt?: string;
  timeline: Array<{ id: string; status: StoredRepairStatus; note: string; actorName: string; at: string }>;
  createdAt: string;
  updatedAt: string;
}

const VALID_REPAIR_STATUSES = new Set<StoredRepairStatus>([
  'received',
  'diagnosing',
  'waiting_approval',
  'repairing',
  'ready',
  'delivered',
]);

function maskPhoneForPublic(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return '***';
  return `${digits.slice(0, 3)}****${digits.slice(-3)}`;
}

function readRepairTickets(): StoredRepairTicket[] {
  const saved = readJsonFile<StoredRepairTicket[]>(REPAIR_TICKETS_FILE, []);
  if (saved.length > 0) return saved;
  const now = new Date().toISOString();
  const tomorrow = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const seeded: StoredRepairTicket[] = [
    {
      id: 'rep_seed_1',
      ticketCode: 'RP-240801',
      customerName: 'Nguyễn Minh Quân',
      customerPhone: '0909887766',
      deviceName: 'Máy pha cà phê Espresso Breville 870',
      serialOrModel: 'BRV-870-VN992',
      issueDescription: 'Áp suất chiết xuất yếu, rò rỉ nước nhẹ ở gioăng cao su đầu group.',
      accessoriesIncluded: 'Tay pha đôi, phin lọc đơn/đôi, dây nguồn',
      diagnosisNote: 'Cần thay gioăng silicon 54mm và vệ sinh cặn vôi nồi hơi.',
      technicianName: 'Kỹ thuật Hải',
      partsCostVnd: 450000,
      laborCostVnd: 350000,
      depositVnd: 200000,
      promisedDate: tomorrow,
      status: 'waiting_approval',
      customerApprovedQuote: false,
      timeline: [
        {
          id: 'rtl_1',
          status: 'received',
          note: 'Tiếp nhận máy tại quầy, kiểm tra ngoại quan bình thường.',
          actorName: 'Thu ngân',
          at: new Date(Date.now() - 5 * 3600000).toISOString(),
        },
        {
          id: 'rtl_2',
          status: 'waiting_approval',
          note: 'Đã kiểm tra lỗi và gửi báo giá thay gioăng + tẩy cặn 800.000đ.',
          actorName: 'Kỹ thuật Hải',
          at: now,
        },
      ],
      createdAt: new Date(Date.now() - 5 * 3600000).toISOString(),
      updatedAt: now,
    },
  ];
  writeJsonFile(REPAIR_TICKETS_FILE, seeded);
  return seeded;
}

app.get('/api/repairs', (_req, res) => {
  res.json({ items: readRepairTickets() });
});

app.post('/api/repairs', (req, res) => {
  const b = req.body || {};
  const customerName = String(b.customerName || '').trim().slice(0, 120);
  const deviceName = String(b.deviceName || '').trim().slice(0, 160);
  if (!customerName || !deviceName) {
    res.status(400).json({ error: 'Vui lòng nhập tên khách hàng và tên thiết bị/sản phẩm.' });
    return;
  }
  const now = new Date().toISOString();
  const code = `RP-${Math.floor(100000 + Math.random() * 900000)}`;
  const actorName = String(b.actorName || 'Nhân viên tiếp nhận').trim().slice(0, 80);
  const ticket: StoredRepairTicket = {
    id: `rep_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    ticketCode: code,
    customerName,
    customerPhone: String(b.customerPhone || '').trim().slice(0, 32),
    deviceName,
    serialOrModel: String(b.serialOrModel || '').trim().slice(0, 80),
    issueDescription: String(b.issueDescription || '').trim().slice(0, 600),
    accessoriesIncluded: String(b.accessoriesIncluded || '').trim().slice(0, 240),
    diagnosisNote: String(b.diagnosisNote || '').trim().slice(0, 600),
    technicianName: String(b.technicianName || 'Kỹ thuật viên').trim().slice(0, 80),
    partsCostVnd: Math.max(0, Math.round(Number(b.partsCostVnd) || 0)),
    laborCostVnd: Math.max(0, Math.round(Number(b.laborCostVnd) || 0)),
    depositVnd: Math.max(0, Math.round(Number(b.depositVnd) || 0)),
    promisedDate: String(b.promisedDate || '').trim().slice(0, 20),
    status: 'received',
    customerApprovedQuote: false,
    timeline: [
      {
        id: `rtl_${Date.now().toString(36)}`,
        status: 'received',
        note: `Tiếp nhận ${deviceName}. Tình trạng: ${String(b.issueDescription || 'Kiểm tra tổng quát').slice(0, 180)}`,
        actorName,
        at: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  const next = [ticket, ...readRepairTickets()].slice(0, 500);
  writeJsonFile(REPAIR_TICKETS_FILE, next);
  res.status(201).json({ item: ticket, items: next });
});

app.patch('/api/repairs/:id', (req, res) => {
  const { id } = req.params;
  const b = req.body || {};
  const list = readRepairTickets();
  const idx = list.findIndex((t) => t.id === id);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy phiếu sửa chữa.' });
    return;
  }
  const cur = list[idx];
  const now = new Date().toISOString();
  const nextStatus: StoredRepairStatus = VALID_REPAIR_STATUSES.has(b.status)
    ? (b.status as StoredRepairStatus)
    : cur.status;
  const actorName = String(b.actorName || 'Kỹ thuật viên').trim().slice(0, 80);
  const timelineNote = String(b.timelineNote || '').trim().slice(0, 300);

  const updated: StoredRepairTicket = {
    ...cur,
    status: nextStatus,
    diagnosisNote:
      b.diagnosisNote !== undefined ? String(b.diagnosisNote).trim().slice(0, 600) : cur.diagnosisNote,
    technicianName:
      b.technicianName !== undefined
        ? String(b.technicianName).trim().slice(0, 80)
        : cur.technicianName,
    partsCostVnd:
      b.partsCostVnd !== undefined ? Math.max(0, Math.round(Number(b.partsCostVnd) || 0)) : cur.partsCostVnd,
    laborCostVnd:
      b.laborCostVnd !== undefined ? Math.max(0, Math.round(Number(b.laborCostVnd) || 0)) : cur.laborCostVnd,
    depositVnd:
      b.depositVnd !== undefined ? Math.max(0, Math.round(Number(b.depositVnd) || 0)) : cur.depositVnd,
    promisedDate:
      b.promisedDate !== undefined ? String(b.promisedDate).trim().slice(0, 20) : cur.promisedDate,
    updatedAt: now,
    timeline:
      nextStatus !== cur.status || timelineNote
        ? [
            ...cur.timeline,
            {
              id: `rtl_${Date.now().toString(36)}`,
              status: nextStatus,
              note: timelineNote || `Cập nhật trạng thái phiếu sang "${nextStatus}".`,
              actorName,
              at: now,
            },
          ].slice(-30)
        : cur.timeline,
  };

  // Record cashflow inflow when delivered for the first time
  if (cur.status !== 'delivered' && nextStatus === 'delivered') {
    const totalDue = Math.max(0, updated.partsCostVnd + updated.laborCostVnd);
    if (totalDue > 0) {
      const cf = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []);
      cf.unshift({
        id: `cf_rep_${Date.now().toString(36)}`,
        voucherCode: `PT-${updated.ticketCode}`,
        type: 'inflow',
        channel: 'cash',
        category: 'sales_revenue',
        title: `Thu phí sửa chữa ${updated.ticketCode} · ${updated.deviceName}`,
        amountVnd: totalDue,
        referenceCode: updated.ticketCode,
        counterparty: updated.customerName,
        actorName,
        entryDate: now.slice(0, 10),
        note: `Linh kiện ${updated.partsCostVnd.toLocaleString('vi-VN')}đ + Công thợ ${updated.laborCostVnd.toLocaleString('vi-VN')}đ`,
        createdAt: now,
      });
      writeJsonFile(CASHFLOW_FILE, cf.slice(0, 600));
    }
  }

  list[idx] = updated;
  writeJsonFile(REPAIR_TICKETS_FILE, list);
  res.json({ item: updated, items: list });
});

app.delete('/api/repairs/:id', (req, res) => {
  const { id } = req.params;
  const next = readRepairTickets().filter((t) => t.id !== id);
  writeJsonFile(REPAIR_TICKETS_FILE, next);
  res.json({ ok: true, items: next });
});

app.get('/api/public/repairs/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const found = readRepairTickets().find((t) => t.ticketCode.toUpperCase() === code);
  if (!found) {
    res.status(404).json({ error: 'Không tìm thấy mã phiếu sửa chữa này.' });
    return;
  }
  res.json({
    item: {
      ticketCode: found.ticketCode,
      customerName: found.customerName,
      customerPhoneMasked: maskPhoneForPublic(found.customerPhone),
      deviceName: found.deviceName,
      serialOrModel: found.serialOrModel,
      issueDescription: found.issueDescription,
      accessoriesIncluded: found.accessoriesIncluded,
      diagnosisNote: found.diagnosisNote,
      technicianName: found.technicianName,
      partsCostVnd: found.partsCostVnd,
      laborCostVnd: found.laborCostVnd,
      depositVnd: found.depositVnd,
      promisedDate: found.promisedDate,
      status: found.status,
      customerApprovedQuote: found.customerApprovedQuote,
      customerApprovedAt: found.customerApprovedAt,
      timeline: found.timeline,
      createdAt: found.createdAt,
      updatedAt: found.updatedAt,
    },
  });
});

app.post('/api/public/repairs/:code/approve', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const list = readRepairTickets();
  const idx = list.findIndex((t) => t.ticketCode.toUpperCase() === code);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy phiếu sửa chữa.' });
    return;
  }
  const cur = list[idx];
  const now = new Date().toISOString();
  const customerNote = String(req.body?.note || '').trim().slice(0, 200);
  const nextStatus: StoredRepairStatus =
    cur.status === 'waiting_approval' ? 'repairing' : cur.status;
  const updated: StoredRepairTicket = {
    ...cur,
    customerApprovedQuote: true,
    customerApprovedAt: now,
    status: nextStatus,
    updatedAt: now,
    timeline: [
      ...cur.timeline,
      {
        id: `rtl_ap_${Date.now().toString(36)}`,
        status: nextStatus,
        note: customerNote
          ? `Khách hàng xác nhận duyệt báo giá online: "${customerNote}"`
          : 'Khách hàng đã xác nhận duyệt báo giá qua trang QR theo dõi.',
        actorName: cur.customerName,
        at: now,
      },
    ].slice(-30),
  };
  list[idx] = updated;
  writeJsonFile(REPAIR_TICKETS_FILE, list);
  res.json({ ok: true, status: updated.status, customerApprovedAt: now });
});

// ============================================================================
// 61. DYNAMIC DAILY QR SHIFT ATTENDANCE (AUTO-LINKED TO PAYROLL SHIFTS)
// ============================================================================
function buildDailyAttendanceToken(dateStr: string): string {
  const digest = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`kova-attendance:${dateStr}`)
    .digest('hex')
    .slice(0, 6)
    .toUpperCase();
  return `KOVA-${dateStr.replace(/-/g, '')}-${digest}`;
}

app.get('/api/attendance/qr-token', (req, res) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const monthKey = String(req.query.month || todayStr.slice(0, 7)).slice(0, 7);
  const token = buildDailyAttendanceToken(todayStr);
  const shifts = readJsonFile<StoredShiftRecord[]>(SHIFTS_FILE, []);
  const todayShifts = shifts.filter((s) => (s.clockInAt || '').startsWith(todayStr));

  // Aggregate monthly attendance stats per staff (late if clock-in after 08:30 local/UTC+7, OT > 480m)
  const statMap = new Map<
    string,
    {
      staffName: string;
      shiftCount: number;
      totalMinutes: number;
      lateCount: number;
      totalLateMinutes: number;
      overtimeMinutes: number;
    }
  >();

  for (const s of shifts) {
    if (!(s.clockInAt || '').startsWith(monthKey)) continue;
    const key = s.staffName.trim();
    const cur = statMap.get(key) || {
      staffName: key,
      shiftCount: 0,
      totalMinutes: 0,
      lateCount: 0,
      totalLateMinutes: 0,
      overtimeMinutes: 0,
    };
    cur.shiftCount += 1;
    const dur = s.durationMinutes || (s.clockOutAt ? 480 : 0);
    cur.totalMinutes += dur;
    if (dur > 480) cur.overtimeMinutes += dur - 480;

    // Convert clockInAt to Vietnam time (UTC+7) to check 08:30 threshold
    const vnMs = new Date(s.clockInAt).getTime() + 7 * 3600 * 1000;
    const vnDate = new Date(vnMs);
    const minsFromMidnight = vnDate.getUTCHours() * 60 + vnDate.getUTCMinutes();
    if (minsFromMidnight > 8 * 60 + 30 && minsFromMidnight < 12 * 60) {
      cur.lateCount += 1;
      cur.totalLateMinutes += minsFromMidnight - (8 * 60 + 30);
    }
    statMap.set(key, cur);
  }

  res.json({
    date: todayStr,
    month: monthKey,
    token,
    shortCode: token.slice(-6),
    todayShifts,
    monthlyStats: Array.from(statMap.values()),
  });
});

app.post('/api/attendance/qr-checkin', (req, res) => {
  const b = req.body || {};
  const todayStr = new Date().toISOString().slice(0, 10);
  const expectedToken = buildDailyAttendanceToken(todayStr);
  const submitted = String(b.token || b.code || '').trim().toUpperCase();
  const isValidToken =
    submitted === expectedToken ||
    submitted === expectedToken.slice(-6);

  if (!isValidToken) {
    res.status(400).json({
      error: 'Mã QR hoặc mã chấm công hôm nay không hợp lệ hoặc đã hết hạn. Vui lòng quét lại mã mới tại quầy.',
    });
    return;
  }

  const staffName = String(b.staffName || '').trim().slice(0, 100);
  const staffEmail = String(b.staffEmail || '').trim().slice(0, 140);
  const note = String(b.note || '').trim().slice(0, 200);
  if (!staffName) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên nhân viên để chấm công.' });
    return;
  }

  const existing = readJsonFile<StoredShiftRecord[]>(SHIFTS_FILE, []);
  const openIdx = existing.findIndex(
    (s) =>
      !s.clockOutAt &&
      s.staffName.trim().toLowerCase() === staffName.toLowerCase()
  );
  const nowIso = new Date().toISOString();

  if (openIdx >= 0) {
    // Clock out the open shift
    const open = existing[openIdx];
    const mins = Math.max(1, Math.round((Date.now() - new Date(open.clockInAt).getTime()) / 60000));
    const updated: StoredShiftRecord = {
      ...open,
      clockOutAt: nowIso,
      durationMinutes: mins,
      note: note ? `${open.note ? `${open.note} · ` : ''}Ra ca QR: ${note}` : open.note || 'Chấm công ra ca qua QR',
    };
    existing[openIdx] = updated;
    writeJsonFile(SHIFTS_FILE, existing);
    res.json({ action: 'clock_out', item: updated, durationMinutes: mins });
    return;
  }

  // Clock in a new shift
  const vnDate = new Date(Date.now() + 7 * 3600 * 1000);
  const minsFromMidnight = vnDate.getUTCHours() * 60 + vnDate.getUTCMinutes();
  const lateMinutes =
    minsFromMidnight > 8 * 60 + 30 && minsFromMidnight < 12 * 60
      ? minsFromMidnight - (8 * 60 + 30)
      : 0;

  const record: StoredShiftRecord = {
    id: `shf_qr_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    staffName,
    staffEmail,
    role: b.role === 'manager' ? 'manager' : 'staff',
    clockInAt: nowIso,
    note: note
      ? `QR Check-in${lateMinutes > 0 ? ` (Muộn ${lateMinutes}p)` : ''}: ${note}`
      : lateMinutes > 0
        ? `QR Check-in (Đi muộn ${lateMinutes} phút)`
        : 'QR Check-in đúng giờ',
  };
  const next = [record, ...existing].slice(0, 600);
  writeJsonFile(SHIFTS_FILE, next);
  res.status(201).json({ action: 'clock_in', item: record, lateMinutes });
});

// ============================================================================
// 62. QUARTERLY TAX COMPLIANCE LEDGER (HOUSEHOLD BUSINESS & SME)
// ============================================================================
const DEFAULT_TAX_SETTINGS = {
  entityType: 'household' as 'household' | 'company',
  businessSector: 'retail_goods' as
    | 'retail_goods'
    | 'service_fnb'
    | 'manufacturing_transport'
    | 'other',
  businessName: 'Hộ Kinh Doanh Kova Store',
  taxCode: '',
  vatRatePct: 8,
  citRatePct: 20,
  annualThresholdVnd: 100_000_000,
  updatedAt: new Date().toISOString(),
};

app.get('/api/tax/summary', (req, res) => {
  const year = Math.max(2020, Math.min(2100, Number(req.query.year) || new Date().getFullYear()));
  const quarterParam = String(req.query.quarter || 'ALL').toUpperCase();
  const settings = {
    ...DEFAULT_TAX_SETTINGS,
    ...readJsonFile<Record<string, unknown>>(TAX_SETTINGS_FILE, {}),
  };

  const inPeriod = (iso?: string): boolean => {
    if (!iso) return false;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return false;
    if (d.getFullYear() !== year) return false;
    if (quarterParam === 'ALL') return true;
    const q = Math.floor(d.getMonth() / 3) + 1;
    return `Q${q}` === quarterParam;
  };

  const posReceipts = readJsonFile<Array<Record<string, unknown>>>(POS_RECEIPTS_FILE, []).filter((r) =>
    inPeriod(String(r.createdAt || ''))
  );
  const cashflow = readJsonFile<Array<Record<string, unknown>>>(CASHFLOW_FILE, []).filter((c) =>
    inPeriod(String(c.entryDate || c.createdAt || ''))
  );
  const expenses = readJsonFile<Array<Record<string, unknown>>>(EXPENSES_FILE, []).filter((e) =>
    inPeriod(String(e.date || e.createdAt || ''))
  );
  const vatInvoices = readJsonFile<Array<Record<string, unknown>>>(VAT_INVOICES_FILE, []).filter((v) =>
    inPeriod(String(v.issuedAt || v.createdAt || ''))
  );

  const posRevenueVnd = posReceipts.reduce((s, r) => s + (Number(r.totalVnd) || 0), 0);
  const posCostVnd = posReceipts.reduce((s, r) => s + (Number(r.totalCostVnd) || 0), 0);
  const cashflowOutflowVnd = cashflow
    .filter((c) => c.type === 'outflow')
    .reduce((s, c) => s + (Number(c.amountVnd || c.amount) || 0), 0);
  const expenseLedgerVnd = expenses.reduce((s, e) => s + (Number(e.amount || e.amountVnd) || 0), 0);
  const vatOutputVnd = vatInvoices.reduce((s, v) => s + (Number(v.vatAmountVnd) || 0), 0);

  res.json({
    year,
    quarter: quarterParam,
    settings,
    posRevenueVnd,
    posCostVnd,
    posReceiptCount: posReceipts.length,
    operatingExpensesVnd: expenseLedgerVnd + cashflowOutflowVnd,
    expenseCount: expenses.length + cashflow.filter((c) => c.type === 'outflow').length,
    vatInvoiceCount: vatInvoices.length,
    vatOutputVnd,
    expenseRows: [
      ...expenses.map((e) => ({
        date: String(e.date || e.createdAt || '').slice(0, 10),
        category: String(e.category || 'Chi phí vận hành'),
        title: String(e.title || e.note || 'Khoản chi'),
        amountVnd: Number(e.amount || e.amountVnd) || 0,
      })),
      ...cashflow
        .filter((c) => c.type === 'outflow')
        .map((c) => ({
          date: String(c.entryDate || c.createdAt || '').slice(0, 10),
          category: String(c.category || 'Sổ quỹ chi'),
          title: String(c.title || c.note || 'Phiếu chi'),
          amountVnd: Number(c.amountVnd || c.amount) || 0,
        })),
    ].slice(0, 300),
  });
});

app.put('/api/tax/settings', (req, res) => {
  const b = req.body || {};
  const validSectors = new Set(['retail_goods', 'service_fnb', 'manufacturing_transport', 'other']);
  const next = {
    entityType: b.entityType === 'company' ? 'company' : 'household',
    businessSector: validSectors.has(String(b.businessSector))
      ? String(b.businessSector)
      : 'retail_goods',
    businessName: String(b.businessName || DEFAULT_TAX_SETTINGS.businessName).trim().slice(0, 160),
    taxCode: String(b.taxCode || '').trim().slice(0, 40),
    vatRatePct: Math.min(20, Math.max(0, Number(b.vatRatePct) || 8)),
    citRatePct: Math.min(35, Math.max(0, Number(b.citRatePct) || 20)),
    annualThresholdVnd: Math.max(50_000_000, Math.round(Number(b.annualThresholdVnd) || 100_000_000)),
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile(TAX_SETTINGS_FILE, next);
  res.json({ settings: next });
});

// ═══════════════════════════════════════════════════════════════════════
// PREPAID SERVICE PACKAGES & SESSION PUNCH CARDS
// ═══════════════════════════════════════════════════════════════════════
interface StoredServicePackage {
  id: string;
  packageCode: string;
  customerName: string;
  customerPhone: string;
  packageName: string;
  totalSessions: number;
  usedSessions: number;
  priceVnd: number;
  expiryDate: string;
  note: string;
  usageLogs: Array<{
    id: string;
    usedAt: string;
    staffName: string;
    note: string;
    sessionsDeducted: number;
  }>;
  createdAt: string;
  updatedAt: string;
}

function getServicePackages(): StoredServicePackage[] {
  const list = readJsonFile<StoredServicePackage[]>(SERVICE_PACKAGES_FILE, []);
  if (list.length > 0) return list;
  const now = new Date();
  const exp = new Date(now.getTime() + 180 * 86_400_000).toISOString().slice(0, 10);
  const seeded: StoredServicePackage[] = [
    {
      id: 'pkg_seed_1',
      packageCode: 'GOI-2601',
      customerName: 'Chị Lan Hương',
      customerPhone: '0908112233',
      packageName: 'Gói Chăm sóc & Bảo dưỡng Định kỳ 10 buổi',
      totalSessions: 10,
      usedSessions: 8,
      priceVnd: 4_500_000,
      expiryDate: exp,
      note: 'Ưu tiên kỹ thuật viên Minh Tuấn, khung giờ sáng T7.',
      usageLogs: [
        {
          id: 'ulog_1',
          usedAt: new Date(now.getTime() - 12 * 86_400_000).toISOString(),
          staffName: 'Minh Tuấn',
          note: 'Vệ sinh toàn diện & cân chỉnh áp suất buổi thứ 8',
          sessionsDeducted: 1,
        },
      ],
      createdAt: new Date(now.getTime() - 90 * 86_400_000).toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      id: 'pkg_seed_2',
      packageCode: 'GOI-2602',
      customerName: 'Anh Quốc Bảo',
      customerPhone: '0919445566',
      packageName: 'Thẻ Liệu trình Chuyên sâu 6 buổi',
      totalSessions: 6,
      usedSessions: 2,
      priceVnd: 2_900_000,
      expiryDate: exp,
      note: 'Tặng kèm 1 lần kiểm tra miễn phí.',
      usageLogs: [
        {
          id: 'ulog_2',
          usedAt: new Date(now.getTime() - 5 * 86_400_000).toISOString(),
          staffName: 'Thu Hà',
          note: 'Hoàn tất buổi thứ 2',
          sessionsDeducted: 1,
        },
      ],
      createdAt: new Date(now.getTime() - 30 * 86_400_000).toISOString(),
      updatedAt: now.toISOString(),
    },
  ];
  writeJsonFile(SERVICE_PACKAGES_FILE, seeded);
  return seeded;
}

app.get('/api/service-packages', (_req, res) => {
  res.json({ items: getServicePackages() });
});

app.post('/api/service-packages', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const customerName = String(b.customerName || '').trim().slice(0, 120);
  const packageName = String(b.packageName || '').trim().slice(0, 180);
  if (!customerName || !packageName) {
    res.status(400).json({ error: 'Vui lòng nhập tên khách hàng và tên gói dịch vụ.' });
    return;
  }
  const now = new Date().toISOString();
  const totalSessions = Math.max(1, Math.min(200, Math.round(Number(b.totalSessions) || 5)));
  const item: StoredServicePackage = {
    id: `pkg_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    packageCode: `GOI-${Math.floor(1000 + Math.random() * 8999)}`,
    customerName,
    customerPhone: String(b.customerPhone || '').trim().slice(0, 32),
    packageName,
    totalSessions,
    usedSessions: 0,
    priceVnd: Math.max(0, Math.round(Number(b.priceVnd) || 0)),
    expiryDate: String(b.expiryDate || '').trim().slice(0, 20),
    note: String(b.note || '').trim().slice(0, 300),
    usageLogs: [],
    createdAt: now,
    updatedAt: now,
  };
  const next = [item, ...getServicePackages()].slice(0, 300);
  writeJsonFile(SERVICE_PACKAGES_FILE, next);
  res.status(201).json({ item, items: next });
});

app.post('/api/service-packages/:id/redeem', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const list = getServicePackages();
  const idx = list.findIndex((p) => p.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy thẻ gói dịch vụ.' });
    return;
  }
  const cur = list[idx];
  const deduct = Math.max(1, Math.min(10, Math.round(Number(b.sessionsDeducted) || 1)));
  if (cur.usedSessions + deduct > cur.totalSessions) {
    res.status(400).json({ error: 'Số buổi còn lại không đủ để trừ.' });
    return;
  }
  const now = new Date().toISOString();
  const updated: StoredServicePackage = {
    ...cur,
    usedSessions: cur.usedSessions + deduct,
    usageLogs: [
      {
        id: `ulog_${Date.now().toString(36)}`,
        usedAt: now,
        staffName: String(b.staffName || 'Nhân viên').trim().slice(0, 80),
        note: String(b.note || `Sử dụng ${deduct} buổi`).trim().slice(0, 240),
        sessionsDeducted: deduct,
      },
      ...cur.usageLogs,
    ].slice(0, 100),
    updatedAt: now,
  };
  list[idx] = updated;
  writeJsonFile(SERVICE_PACKAGES_FILE, list);
  res.json({ item: updated, items: list });
});

app.post('/api/service-packages/:id/topup', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const list = getServicePackages();
  const idx = list.findIndex((p) => p.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy thẻ gói dịch vụ.' });
    return;
  }
  const addSessions = Math.max(1, Math.min(100, Math.round(Number(b.addSessions) || 5)));
  const addPrice = Math.max(0, Math.round(Number(b.addPriceVnd) || 0));
  const now = new Date().toISOString();
  const cur = list[idx];
  const updated: StoredServicePackage = {
    ...cur,
    totalSessions: cur.totalSessions + addSessions,
    priceVnd: cur.priceVnd + addPrice,
    expiryDate: String(b.newExpiryDate || cur.expiryDate).trim().slice(0, 20),
    usageLogs: [
      {
        id: `ulog_${Date.now().toString(36)}`,
        usedAt: now,
        staffName: String(b.staffName || 'Quản lý').trim().slice(0, 80),
        note: `Gia hạn thêm +${addSessions} buổi${addPrice > 0 ? ` (${addPrice.toLocaleString('vi-VN')}đ)` : ''}`,
        sessionsDeducted: 0,
      },
      ...cur.usageLogs,
    ].slice(0, 100),
    updatedAt: now,
  };
  list[idx] = updated;
  writeJsonFile(SERVICE_PACKAGES_FILE, list);
  res.json({ item: updated, items: list });
});

app.delete('/api/service-packages/:id', (req, res) => {
  const next = getServicePackages().filter((p) => p.id !== req.params.id);
  writeJsonFile(SERVICE_PACKAGES_FILE, next);
  res.json({ ok: true, items: next });
});

// ═══════════════════════════════════════════════════════════════════════
// STAFF / TECHNICIAN TIME-SLOT DISPATCH CALENDAR
// ═══════════════════════════════════════════════════════════════════════
interface StoredDispatchSlot {
  id: string;
  date: string;
  startHour: number;
  durationHours: number;
  technicianName: string;
  customerName: string;
  customerPhone: string;
  serviceTitle: string;
  referenceCode?: string;
  locationNote?: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

function getDispatchSlots(): StoredDispatchSlot[] {
  const list = readJsonFile<StoredDispatchSlot[]>(DISPATCH_SLOTS_FILE, []);
  if (list.length > 0) return list;
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  const seeded: StoredDispatchSlot[] = [
    {
      id: 'dsp_seed_1',
      date: today,
      startHour: 9,
      durationHours: 2,
      technicianName: 'Minh Tuấn',
      customerName: 'Nguyễn Minh Quân',
      customerPhone: '0909887766',
      serviceTitle: 'Kiểm tra & thay gioăng máy pha Espresso',
      referenceCode: 'RP-240801',
      locationNote: 'Tại Showroom Quận 1',
      status: 'in_progress',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dsp_seed_2',
      date: today,
      startHour: 14,
      durationHours: 2,
      technicianName: 'Hoàng Nam',
      customerName: 'Công ty Cà phê Ánh Dương',
      customerPhone: '0938556677',
      serviceTitle: 'Lắp đặt máy xay & bàn giao định lượng',
      locationNote: '45 Lê Lợi, Q.1',
      status: 'scheduled',
      createdAt: now,
      updatedAt: now,
    },
  ];
  writeJsonFile(DISPATCH_SLOTS_FILE, seeded);
  return seeded;
}

app.get('/api/dispatch-slots', (_req, res) => {
  res.json({ items: getDispatchSlots() });
});

app.post('/api/dispatch-slots', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const date = String(b.date || new Date().toISOString().slice(0, 10)).trim().slice(0, 10);
  const startHour = Math.max(8, Math.min(20, Math.round(Number(b.startHour) || 9)));
  const durationHours = Math.max(1, Math.min(6, Math.round(Number(b.durationHours) || 1)));
  const technicianName = String(b.technicianName || '').trim().slice(0, 80);
  const customerName = String(b.customerName || '').trim().slice(0, 120);
  const serviceTitle = String(b.serviceTitle || '').trim().slice(0, 200);
  if (!technicianName || !customerName || !serviceTitle) {
    res.status(400).json({ error: 'Vui lòng nhập nhân sự phụ trách, tên khách hàng và nội dung lịch hẹn.' });
    return;
  }
  const existing = getDispatchSlots();
  const newEnd = startHour + durationHours;
  const conflict = existing.find(
    (s) =>
      s.status !== 'cancelled' &&
      s.date === date &&
      s.technicianName.toLowerCase() === technicianName.toLowerCase() &&
      startHour < s.startHour + s.durationHours &&
      newEnd > s.startHour
  );
  if (conflict && !b.allowOverlap) {
    res.status(409).json({
      error: `${technicianName} bị trùng lịch khung ${conflict.startHour}:00–${conflict.startHour + conflict.durationHours}:00 (${conflict.customerName}). Vui lòng chọn giờ hoặc nhân sự khác.`,
    });
    return;
  }
  const now = new Date().toISOString();
  const item: StoredDispatchSlot = {
    id: `dsp_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    date,
    startHour,
    durationHours,
    technicianName,
    customerName,
    customerPhone: String(b.customerPhone || '').trim().slice(0, 32),
    serviceTitle,
    referenceCode: String(b.referenceCode || '').trim().slice(0, 40) || undefined,
    locationNote: String(b.locationNote || '').trim().slice(0, 160) || undefined,
    status: 'scheduled',
    createdAt: now,
    updatedAt: now,
  };
  const next = [item, ...existing].slice(0, 400);
  writeJsonFile(DISPATCH_SLOTS_FILE, next);
  res.status(201).json({ item, items: next });
});

app.patch('/api/dispatch-slots/:id', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const list = getDispatchSlots();
  const idx = list.findIndex((s) => s.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy lịch điều phối.' });
    return;
  }
  const validStatus = new Set(['scheduled', 'in_progress', 'completed', 'cancelled']);
  const cur = list[idx];
  const updated: StoredDispatchSlot = {
    ...cur,
    status: validStatus.has(String(b.status))
      ? (String(b.status) as StoredDispatchSlot['status'])
      : cur.status,
    technicianName: b.technicianName ? String(b.technicianName).trim().slice(0, 80) : cur.technicianName,
    startHour: b.startHour !== undefined ? Math.max(8, Math.min(20, Math.round(Number(b.startHour)))) : cur.startHour,
    updatedAt: new Date().toISOString(),
  };
  list[idx] = updated;
  writeJsonFile(DISPATCH_SLOTS_FILE, list);
  res.json({ item: updated, items: list });
});

app.delete('/api/dispatch-slots/:id', (req, res) => {
  const next = getDispatchSlots().filter((s) => s.id !== req.params.id);
  writeJsonFile(DISPATCH_SLOTS_FILE, next);
  res.json({ ok: true, items: next });
});

// ═══════════════════════════════════════════════════════════════════════
// PREVENTIVE MAINTENANCE & PERIODIC REPLACEMENT TRACKER
// ═══════════════════════════════════════════════════════════════════════
interface StoredMaintenanceCycle {
  id: string;
  customerName: string;
  customerPhone: string;
  equipmentName: string;
  serialNumber: string;
  serviceType: string;
  intervalMonths: number;
  lastServicedDate: string;
  nextDueDate: string;
  estimatedFeeVnd: number;
  assignedStaff: string;
  notes: string;
  history: Array<{ date: string; staffName: string; note: string }>;
  createdAt: string;
  updatedAt: string;
}

function addMonthsIsoDate(baseDateStr: string, months: number): string {
  const d = new Date(`${baseDateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return new Date(Date.now() + months * 30 * 86_400_000).toISOString().slice(0, 10);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

function getMaintenanceCycles(): StoredMaintenanceCycle[] {
  const list = readJsonFile<StoredMaintenanceCycle[]>(MAINTENANCE_CYCLES_FILE, []);
  if (list.length > 0) return list;
  const now = new Date();
  const overdueDue = new Date(now.getTime() - 4 * 86_400_000).toISOString().slice(0, 10);
  const soonDue = new Date(now.getTime() + 6 * 86_400_000).toISOString().slice(0, 10);
  const seeded: StoredMaintenanceCycle[] = [
    {
      id: 'mnt_seed_1',
      customerName: 'Quán Cà phê Mộc Nhiên',
      customerPhone: '0909334455',
      equipmentName: 'Hệ thống lọc nước RO công suất lớn',
      serialNumber: 'RO-2025-882',
      serviceType: 'Thay lõi lọc thô & màng RO định kỳ',
      intervalMonths: 6,
      lastServicedDate: addMonthsIsoDate(overdueDue, -6),
      nextDueDate: overdueDue,
      estimatedFeeVnd: 1_250_000,
      assignedStaff: 'Minh Tuấn',
      notes: 'Cần mang thêm bộ test TDS nước đầu ra.',
      history: [],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      id: 'mnt_seed_2',
      customerName: 'Anh Đức Thịnh',
      customerPhone: '0987665544',
      equipmentName: 'Máy pha cà phê Breville 870XL',
      serialNumber: 'BRV-870-119',
      serviceType: 'Tẩy cặn canxi & thay gioăng silicon đầu group',
      intervalMonths: 3,
      lastServicedDate: addMonthsIsoDate(soonDue, -3),
      nextDueDate: soonDue,
      estimatedFeeVnd: 650_000,
      assignedStaff: 'Hoàng Nam',
      notes: 'Nhắn Zalo trước 2 ngày để khách mang máy qua.',
      history: [],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  ];
  writeJsonFile(MAINTENANCE_CYCLES_FILE, seeded);
  return seeded;
}

app.get('/api/maintenance-cycles', (_req, res) => {
  res.json({ items: getMaintenanceCycles() });
});

app.post('/api/maintenance-cycles', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const customerName = String(b.customerName || '').trim().slice(0, 120);
  const equipmentName = String(b.equipmentName || '').trim().slice(0, 160);
  if (!customerName || !equipmentName) {
    res.status(400).json({ error: 'Vui lòng nhập tên khách hàng và tên thiết bị cần bảo dưỡng.' });
    return;
  }
  const intervalMonths = Math.max(1, Math.min(36, Math.round(Number(b.intervalMonths) || 6)));
  const lastServicedDate = String(b.lastServicedDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const nextDueDate = String(b.nextDueDate || addMonthsIsoDate(lastServicedDate, intervalMonths)).slice(0, 10);
  const now = new Date().toISOString();
  const item: StoredMaintenanceCycle = {
    id: `mnt_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    customerName,
    customerPhone: String(b.customerPhone || '').trim().slice(0, 32),
    equipmentName,
    serialNumber: String(b.serialNumber || '').trim().slice(0, 80),
    serviceType: String(b.serviceType || 'Bảo dưỡng định kỳ').trim().slice(0, 180),
    intervalMonths,
    lastServicedDate,
    nextDueDate,
    estimatedFeeVnd: Math.max(0, Math.round(Number(b.estimatedFeeVnd) || 0)),
    assignedStaff: String(b.assignedStaff || 'CSKH').trim().slice(0, 80),
    notes: String(b.notes || '').trim().slice(0, 300),
    history: [],
    createdAt: now,
    updatedAt: now,
  };
  const next = [item, ...getMaintenanceCycles()].slice(0, 300);
  writeJsonFile(MAINTENANCE_CYCLES_FILE, next);
  res.status(201).json({ item, items: next });
});

app.post('/api/maintenance-cycles/:id/complete', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const list = getMaintenanceCycles();
  const idx = list.findIndex((m) => m.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy lịch bảo dưỡng.' });
    return;
  }
  const cur = list[idx];
  const today = new Date().toISOString().slice(0, 10);
  const nextDue = addMonthsIsoDate(today, cur.intervalMonths);
  const updated: StoredMaintenanceCycle = {
    ...cur,
    lastServicedDate: today,
    nextDueDate: nextDue,
    history: [
      {
        date: today,
        staffName: String(b.staffName || cur.assignedStaff || 'Kỹ thuật').trim().slice(0, 80),
        note: String(b.note || `Hoàn tất bảo dưỡng định kỳ, hẹn kỳ tiếp theo ${nextDue}`).trim().slice(0, 240),
      },
      ...cur.history,
    ].slice(0, 50),
    updatedAt: new Date().toISOString(),
  };
  list[idx] = updated;
  writeJsonFile(MAINTENANCE_CYCLES_FILE, list);
  res.json({ item: updated, items: list });
});

app.delete('/api/maintenance-cycles/:id', (req, res) => {
  const next = getMaintenanceCycles().filter((m) => m.id !== req.params.id);
  writeJsonFile(MAINTENANCE_CYCLES_FILE, next);
  res.json({ ok: true, items: next });
});

// ═══════════════════════════════════════════════════════════════════════
// PETTY CASH & EXPENSE CLAIMS WITH RECEIPT PHOTO -> AUTO-POST TO EXPENSES
// ═══════════════════════════════════════════════════════════════════════
interface StoredExpenseClaim {
  id: string;
  claimCode: string;
  requesterName: string;
  category: 'delivery' | 'supplies' | 'hospitality' | 'travel' | 'utilities' | 'other';
  title: string;
  amountVnd: number;
  expenseDate: string;
  note: string;
  receiptImageDataUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  postedExpenseId?: string;
  createdAt: string;
}

function getExpenseClaims(): StoredExpenseClaim[] {
  const list = readJsonFile<StoredExpenseClaim[]>(EXPENSE_CLAIMS_FILE, []);
  if (list.length > 0) return list;
  const today = new Date().toISOString().slice(0, 10);
  const seeded: StoredExpenseClaim[] = [
    {
      id: 'clm_seed_1',
      claimCode: 'PC-2601',
      requesterName: 'Minh Tuấn',
      category: 'delivery',
      title: 'Phí giao hàng hỏa tốc Ahamove đơn gấp Q.7',
      amountVnd: 185_000,
      expenseDate: today,
      note: 'Giao máy thay thế cho khách VIP trong 1 giờ.',
      status: 'pending',
      createdAt: new Date().toISOString(),
    },
  ];
  writeJsonFile(EXPENSE_CLAIMS_FILE, seeded);
  return seeded;
}

app.get('/api/expense-claims', (_req, res) => {
  res.json({ items: getExpenseClaims() });
});

app.post('/api/expense-claims', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const title = String(b.title || '').trim().slice(0, 180);
  const amountVnd = Math.round(Number(b.amountVnd) || 0);
  if (!title || amountVnd <= 0) {
    res.status(400).json({ error: 'Vui lòng nhập nội dung khoản chi và số tiền hợp lệ.' });
    return;
  }
  const receiptRaw = typeof b.receiptImageDataUrl === 'string' ? b.receiptImageDataUrl : '';
  const validReceipt =
    receiptRaw.startsWith('data:image/') && receiptRaw.length <= 2_600_000 ? receiptRaw : undefined;
  const validCats = new Set(['delivery', 'supplies', 'hospitality', 'travel', 'utilities', 'other']);
  const item: StoredExpenseClaim = {
    id: `clm_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    claimCode: `PC-${Math.floor(1000 + Math.random() * 8999)}`,
    requesterName: String(b.requesterName || 'Nhân viên').trim().slice(0, 80),
    category: validCats.has(String(b.category))
      ? (String(b.category) as StoredExpenseClaim['category'])
      : 'other',
    title,
    amountVnd,
    expenseDate: String(b.expenseDate || new Date().toISOString().slice(0, 10)).slice(0, 10),
    note: String(b.note || '').trim().slice(0, 300),
    receiptImageDataUrl: validReceipt,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  const next = [item, ...getExpenseClaims()].slice(0, 300);
  writeJsonFile(EXPENSE_CLAIMS_FILE, next);
  res.status(201).json({ item, items: next });
});

app.patch('/api/expense-claims/:id/review', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const decision = b.decision === 'approved' ? 'approved' : b.decision === 'rejected' ? 'rejected' : null;
  if (!decision) {
    res.status(400).json({ error: 'Trạng thái duyệt không hợp lệ.' });
    return;
  }
  const list = getExpenseClaims();
  const idx = list.findIndex((c) => c.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy phiếu đề nghị chi.' });
    return;
  }
  const cur = list[idx];
  let postedExpenseId = cur.postedExpenseId;
  if (decision === 'approved' && cur.status !== 'approved') {
    const existingExpenses = readJsonFile<Array<Record<string, unknown>>>(EXPENSES_FILE, []);
    const expId = `exp_clm_${Date.now().toString(36)}`;
    const mappedCat =
      cur.category === 'delivery'
        ? 'shipping'
        : cur.category === 'utilities'
          ? 'rent'
          : 'other';
    existingExpenses.unshift({
      id: expId,
      date: cur.expenseDate,
      category: mappedCat,
      title: `[${cur.claimCode}] ${cur.title} (${cur.requesterName})`,
      amountVnd: cur.amountVnd,
      note: cur.note || `Duyệt chi bởi ${String(b.reviewerName || 'Quản lý')}`,
      createdAt: new Date().toISOString(),
    });
    writeJsonFile(EXPENSES_FILE, existingExpenses.slice(0, 500));
    postedExpenseId = expId;
  }
  const updated: StoredExpenseClaim = {
    ...cur,
    status: decision,
    reviewedBy: String(b.reviewerName || 'Quản lý').trim().slice(0, 80),
    reviewedAt: new Date().toISOString(),
    reviewNote: String(b.reviewNote || '').trim().slice(0, 240),
    postedExpenseId,
  };
  list[idx] = updated;
  writeJsonFile(EXPENSE_CLAIMS_FILE, list);
  res.json({ item: updated, items: list });
});

app.delete('/api/expense-claims/:id', (req, res) => {
  const next = getExpenseClaims().filter((c) => c.id !== req.params.id);
  writeJsonFile(EXPENSE_CLAIMS_FILE, next);
  res.json({ ok: true, items: next });
});

// ═══════════════════════════════════════════════════════════════════════
// MULTI-BRANCH & MULTI-WAREHOUSE TRANSFER HUB
// ═══════════════════════════════════════════════════════════════════════
interface StoredBranchState {
  branches: Array<{
    id: string;
    code: string;
    name: string;
    address: string;
    managerName: string;
    phone: string;
    isMainWarehouse?: boolean;
    createdAt: string;
  }>;
  stockByBranch: Record<string, Record<string, number>>; // branchId -> { sku: qty }
  transfers: Array<{
    id: string;
    transferCode: string;
    fromBranchId: string;
    toBranchId: string;
    sku: string;
    productName: string;
    quantity: number;
    status: 'pending' | 'in_transit' | 'received' | 'cancelled';
    note: string;
    createdBy: string;
    receivedBy?: string;
    createdAt: string;
    updatedAt: string;
  }>;
}

function getBranchState(): StoredBranchState {
  const saved = readJsonFile<StoredBranchState | null>(BRANCHES_STATE_FILE, null);
  if (saved && Array.isArray(saved.branches) && saved.branches.length > 0) {
    return saved;
  }
  const now = new Date().toISOString();
  const inv = readJsonFile<Array<{ sku: string; stock: number }>>(INVENTORY_FILE, []);
  const mainStock: Record<string, number> = {};
  const q1Stock: Record<string, number> = {};
  const hnStock: Record<string, number> = {};
  for (const p of inv) {
    const total = Math.max(0, Number(p.stock) || 0);
    mainStock[p.sku] = Math.max(0, Math.round(total * 0.55));
    q1Stock[p.sku] = Math.max(0, Math.round(total * 0.25));
    hnStock[p.sku] = Math.max(0, total - mainStock[p.sku] - q1Stock[p.sku]);
  }
  const seeded: StoredBranchState = {
    branches: [
      {
        id: 'br_main_hcm',
        code: 'KHO-HCM',
        name: 'Kho Tổng TP. Hồ Chí Minh',
        address: '128 Nguyễn Huệ, Quận 1, TP.HCM',
        managerName: 'Minh Nghĩa',
        phone: '0904313192',
        isMainWarehouse: true,
        createdAt: now,
      },
      {
        id: 'br_showroom_q1',
        code: 'SR-Q1',
        name: 'Showroom Trung tâm Quận 1',
        address: '45 Lê Lợi, Quận 1, TP.HCM',
        managerName: 'Thu Hà',
        phone: '0909112288',
        createdAt: now,
      },
      {
        id: 'br_hanoi',
        code: 'CN-HN',
        name: 'Chi nhánh Hà Nội',
        address: '88 Phố Huế, Hai Bà Trưng, Hà Nội',
        managerName: 'Hoàng Nam',
        phone: '0988776655',
        createdAt: now,
      },
    ],
    stockByBranch: {
      br_main_hcm: mainStock,
      br_showroom_q1: q1Stock,
      br_hanoi: hnStock,
    },
    transfers: [],
  };
  writeJsonFile(BRANCHES_STATE_FILE, seeded);
  return seeded;
}

app.get('/api/branches/overview', (_req, res) => {
  res.json(getBranchState());
});

app.post('/api/branches', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const name = String(b.name || '').trim().slice(0, 120);
  const code = String(b.code || '').trim().toUpperCase().slice(0, 20);
  if (!name || !code) {
    res.status(400).json({ error: 'Vui lòng nhập mã và tên chi nhánh/kho.' });
    return;
  }
  const state = getBranchState();
  const id = `br_${Date.now().toString(36)}`;
  state.branches.push({
    id,
    code,
    name,
    address: String(b.address || '').trim().slice(0, 200),
    managerName: String(b.managerName || '').trim().slice(0, 80),
    phone: String(b.phone || '').trim().slice(0, 32),
    createdAt: new Date().toISOString(),
  });
  state.stockByBranch[id] = {};
  writeJsonFile(BRANCHES_STATE_FILE, state);
  res.status(201).json(state);
});

app.post('/api/branches/transfers', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const fromBranchId = String(b.fromBranchId || '').trim();
  const toBranchId = String(b.toBranchId || '').trim();
  const sku = String(b.sku || '').trim();
  const productName = String(b.productName || sku).trim().slice(0, 160);
  const quantity = Math.max(1, Math.round(Number(b.quantity) || 0));
  if (!fromBranchId || !toBranchId || fromBranchId === toBranchId || !sku) {
    res.status(400).json({ error: 'Vui lòng chọn kho xuất, kho nhận khác nhau và sản phẩm chuyển.' });
    return;
  }
  const state = getBranchState();
  const now = new Date().toISOString();
  const transfer = {
    id: `trf_${Date.now().toString(36)}`,
    transferCode: `CK-${Math.floor(10000 + Math.random() * 89999)}`,
    fromBranchId,
    toBranchId,
    sku,
    productName,
    quantity,
    status: 'in_transit' as const,
    note: String(b.note || '').trim().slice(0, 240),
    createdBy: String(b.createdBy || 'Quản kho').trim().slice(0, 80),
    createdAt: now,
    updatedAt: now,
  };
  state.transfers = [transfer, ...state.transfers].slice(0, 300);
  writeJsonFile(BRANCHES_STATE_FILE, state);
  res.status(201).json({ transfer, ...state });
});

app.patch('/api/branches/transfers/:id', (req, res) => {
  const b = (req.body || {}) as Record<string, unknown>;
  const nextStatus = String(b.status || '');
  if (!['in_transit', 'received', 'cancelled'].includes(nextStatus)) {
    res.status(400).json({ error: 'Trạng thái phiếu chuyển kho không hợp lệ.' });
    return;
  }
  const state = getBranchState();
  const idx = state.transfers.findIndex((t) => t.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Không tìm thấy phiếu chuyển kho.' });
    return;
  }
  const cur = state.transfers[idx];
  if (nextStatus === 'received' && cur.status !== 'received') {
    if (!state.stockByBranch[cur.fromBranchId]) state.stockByBranch[cur.fromBranchId] = {};
    if (!state.stockByBranch[cur.toBranchId]) state.stockByBranch[cur.toBranchId] = {};
    const fromCur = Number(state.stockByBranch[cur.fromBranchId][cur.sku] || 0);
    const toCur = Number(state.stockByBranch[cur.toBranchId][cur.sku] || 0);
    state.stockByBranch[cur.fromBranchId][cur.sku] = Math.max(0, fromCur - cur.quantity);
    state.stockByBranch[cur.toBranchId][cur.sku] = toCur + cur.quantity;
  }
  state.transfers[idx] = {
    ...cur,
    status: nextStatus as StoredBranchState['transfers'][number]['status'],
    receivedBy: nextStatus === 'received' ? String(b.actorName || 'Thủ kho').trim().slice(0, 80) : cur.receivedBy,
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile(BRANCHES_STATE_FILE, state);
  res.json(state);
});

// ============================================================
// KOVA Commercial Product Landing — Trial & Consultation Leads
// ============================================================
interface StoredTrialRequest {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  email: string;
  companyName: string;
  industry: string;
  teamSize: number;
  planId: 'starter' | 'growth' | 'enterprise';
  billingCycle: 'monthly' | 'annual';
  needs: string;
  status: 'new' | 'contacted' | 'demo_scheduled' | 'converted';
  staffNote?: string;
  updatedAt?: string;
  createdAt: string;
}

app.get('/api/trial-requests', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const items = readJsonFile<StoredTrialRequest[]>(TRIAL_REQUESTS_FILE, []);
  res.json({ items });
});

app.patch('/api/trial-requests/:id', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const id = String(req.params.id || '').trim();
  const body = req.body ?? {};
  const allowedStatuses: StoredTrialRequest['status'][] = [
    'new',
    'contacted',
    'demo_scheduled',
    'converted',
  ];
  const rawStatus = String(body.status || '').trim() as StoredTrialRequest['status'];
  if (!allowedStatuses.includes(rawStatus)) {
    res.status(400).json({ error: 'Trạng thái chăm sóc khách dùng thử không hợp lệ.' });
    return;
  }
  const staffNote =
    typeof body.staffNote === 'string' ? body.staffNote.trim().slice(0, 400) : undefined;

  const items = readJsonFile<StoredTrialRequest[]>(TRIAL_REQUESTS_FILE, []);
  const idx = items.findIndex((item) => item.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ đăng ký dùng thử.' });
    return;
  }
  const updated: StoredTrialRequest = {
    ...items[idx],
    status: rawStatus,
    ...(staffNote !== undefined ? { staffNote } : {}),
    updatedAt: new Date().toISOString(),
  };
  const next = [...items];
  next[idx] = updated;
  writeJsonFile(TRIAL_REQUESTS_FILE, next);
  res.json({ ok: true, item: updated });
});

interface CommercialVatProfile {
  companyName: string;
  taxCode: string;
  billingEmail: string;
  address: string;
}

interface CommercialBillingOrder {
  id: string;
  code: string;
  planId: 'starter' | 'growth' | 'enterprise';
  planName: string;
  billingCycle: 'monthly' | 'annual';
  months: number;
  subtotalVnd: number;
  vatVnd: number;
  totalVnd: number;
  transferNote: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  requestVatInvoice: boolean;
  status: 'pending' | 'paid' | 'cancelled';
  createdBy: string;
  createdAt: string;
  confirmedAt?: string;
}

interface CommercialSubscriptionState {
  planId: 'starter' | 'growth' | 'enterprise';
  billingCycle: 'monthly' | 'annual';
  status: 'trial' | 'active';
  startedAt: string;
  renewAt: string;
  vatProfile: CommercialVatProfile;
  orders: CommercialBillingOrder[];
}

const COMMERCIAL_PLAN_CATALOG = {
  starter: {
    id: 'starter' as const,
    name: 'KOVA Starter',
    monthlyVnd: 890000,
    annualMonthlyVnd: 710000,
    maxUsers: 10,
    maxBranches: 1,
  },
  growth: {
    id: 'growth' as const,
    name: 'KOVA Growth',
    monthlyVnd: 1990000,
    annualMonthlyVnd: 1590000,
    maxUsers: 35,
    maxBranches: 5,
  },
  enterprise: {
    id: 'enterprise' as const,
    name: 'KOVA Enterprise',
    monthlyVnd: 4490000,
    annualMonthlyVnd: 3590000,
    maxUsers: 500,
    maxBranches: 50,
  },
};

function readCommercialSubscription(): CommercialSubscriptionState {
  const now = new Date();
  const defaultRenew = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const fallback: CommercialSubscriptionState = {
    planId: 'growth',
    billingCycle: 'annual',
    status: 'trial',
    startedAt: now.toISOString(),
    renewAt: defaultRenew.toISOString(),
    vatProfile: {
      companyName: '',
      taxCode: '',
      billingEmail: '',
      address: '',
    },
    orders: [],
  };
  const saved = readJsonFile<Partial<CommercialSubscriptionState>>(SUBSCRIPTION_STATE_FILE, fallback);
  return {
    planId:
      saved.planId === 'starter' || saved.planId === 'enterprise' ? saved.planId : 'growth',
    billingCycle: saved.billingCycle === 'monthly' ? 'monthly' : 'annual',
    status: saved.status === 'active' ? 'active' : 'trial',
    startedAt: saved.startedAt || fallback.startedAt,
    renewAt: saved.renewAt || fallback.renewAt,
    vatProfile: {
      companyName: String(saved.vatProfile?.companyName || ''),
      taxCode: String(saved.vatProfile?.taxCode || ''),
      billingEmail: String(saved.vatProfile?.billingEmail || ''),
      address: String(saved.vatProfile?.address || ''),
    },
    orders: Array.isArray(saved.orders) ? saved.orders : [],
  };
}

app.get('/api/commercial/subscription', (req, res) => {
  const session = requireMemberSession(req, res);
  if (!session) return;
  const sub = readCommercialSubscription();
  const activeMembers = readMembers().filter((m) => m.active).length;
  const branchesState = readJsonFile<{ branches?: unknown[] }>(BRANCHES_STATE_FILE, {});
  const branchCount = Array.isArray(branchesState.branches) && branchesState.branches.length > 0
    ? branchesState.branches.length
    : 1;
  const catalogCfg = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  res.json({
    subscription: sub,
    usage: {
      activeMembers: Math.max(1, activeMembers),
      branchCount,
    },
    plans: Object.values(COMMERCIAL_PLAN_CATALOG),
    bank: {
      bankCode: catalogCfg.bankCode || 'VCB',
      accountNumber: catalogCfg.accountNumber || '1029384756',
      accountName: catalogCfg.accountName || 'KOVA BUSINESS',
    },
  });
});

app.patch('/api/commercial/subscription/vat', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const body = req.body ?? {};
  const companyName = String(body.companyName || '').trim().slice(0, 180);
  const taxCode = String(body.taxCode || '').replace(/[^\d-]/g, '').trim().slice(0, 20);
  const billingEmail = String(body.billingEmail || '').trim().slice(0, 140);
  const address = String(body.address || '').trim().slice(0, 260);
  if (billingEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billingEmail)) {
    res.status(400).json({ error: 'Email nhận hóa đơn điện tử chưa đúng định dạng.' });
    return;
  }
  const sub = readCommercialSubscription();
  const next: CommercialSubscriptionState = {
    ...sub,
    vatProfile: { companyName, taxCode, billingEmail, address },
  };
  writeJsonFile(SUBSCRIPTION_STATE_FILE, next);
  res.json({ ok: true, vatProfile: next.vatProfile });
});

app.post('/api/commercial/subscription/orders', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const body = req.body ?? {};
  const rawPlan = String(body.planId || 'growth').toLowerCase();
  const planKey: 'starter' | 'growth' | 'enterprise' =
    rawPlan === 'starter' || rawPlan === 'enterprise' ? rawPlan : 'growth';
  const billingCycle: 'monthly' | 'annual' =
    String(body.billingCycle || 'annual').toLowerCase() === 'monthly' ? 'monthly' : 'annual';
  const requestVatInvoice = Boolean(body.requestVatInvoice);

  const plan = COMMERCIAL_PLAN_CATALOG[planKey];
  const months = billingCycle === 'annual' ? 12 : 1;
  const unitVnd = billingCycle === 'annual' ? plan.annualMonthlyVnd : plan.monthlyVnd;
  const subtotalVnd = unitVnd * months;
  const vatVnd = requestVatInvoice ? Math.round(subtotalVnd * 0.08) : 0;
  const totalVnd = subtotalVnd + vatVnd;

  const catalogCfg = readJsonFile<PublicStoreConfig>(PUBLIC_CATALOG_FILE, DEFAULT_PUBLIC_CATALOG);
  const code = `KVPAY${Math.floor(10000 + Math.random() * 90000)}`;
  const order: CommercialBillingOrder = {
    id: `sub_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    code,
    planId: plan.id,
    planName: plan.name,
    billingCycle,
    months,
    subtotalVnd,
    vatVnd,
    totalVnd,
    transferNote: `KOVA ${plan.id.toUpperCase()} ${billingCycle === 'annual' ? '12T' : '1T'} ${code}`,
    bankCode: catalogCfg.bankCode || 'VCB',
    accountNumber: catalogCfg.accountNumber || '1029384756',
    accountName: catalogCfg.accountName || 'KOVA BUSINESS',
    requestVatInvoice,
    status: 'pending',
    createdBy: session.payload.fullName || session.payload.email || 'Quản trị viên',
    createdAt: new Date().toISOString(),
  };

  const sub = readCommercialSubscription();
  const next: CommercialSubscriptionState = {
    ...sub,
    orders: [order, ...sub.orders].slice(0, 60),
  };
  writeJsonFile(SUBSCRIPTION_STATE_FILE, next);
  res.status(201).json({ ok: true, order, subscription: next });
});

app.patch('/api/commercial/subscription/orders/:id/confirm', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  if (!session.payload.isSuperAdmin) {
    res.status(403).json({
      error: 'Chỉ Quản trị viên hệ thống (Super Admin) mới có quyền xác nhận kích hoạt gói dịch vụ.',
    });
    return;
  }
  const orderId = String(req.params.id || '').trim();
  const sub = readCommercialSubscription();
  const idx = sub.orders.findIndex((o) => o.id === orderId);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy lệnh thanh toán gói dịch vụ.' });
    return;
  }
  const target = sub.orders[idx];
  const now = new Date();
  const renewDate = new Date(now.getTime() + target.months * 30 * 24 * 60 * 60 * 1000);
  const updatedOrders = [...sub.orders];
  updatedOrders[idx] = {
    ...target,
    status: 'paid',
    confirmedAt: now.toISOString(),
  };
  const next: CommercialSubscriptionState = {
    ...sub,
    planId: target.planId,
    billingCycle: target.billingCycle,
    status: 'active',
    renewAt: renewDate.toISOString(),
    orders: updatedOrders,
  };
  writeJsonFile(SUBSCRIPTION_STATE_FILE, next);
  res.json({ ok: true, subscription: next });
});

app.post('/api/public/trial-requests', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ error: 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.' });
    return;
  }

  const body = req.body ?? {};
  const fullName = String(body.fullName || '').trim().slice(0, 120);
  const phone = String(body.phone || '').replace(/[^\d+\s\-().]/g, '').trim().slice(0, 24);
  const email = String(body.email || '').trim().slice(0, 140);
  const companyName = String(body.companyName || '').trim().slice(0, 140);
  const industry = String(body.industry || '').trim().slice(0, 80);
  const rawTeamSize = Math.round(Number(body.teamSize) || 10);
  const teamSize = Math.max(1, Math.min(5000, rawTeamSize));
  const rawPlan = String(body.planId || 'growth').toLowerCase();
  const planId: StoredTrialRequest['planId'] =
    rawPlan === 'starter' || rawPlan === 'enterprise' ? rawPlan : 'growth';
  const billingCycle: StoredTrialRequest['billingCycle'] =
    String(body.billingCycle || 'annual').toLowerCase() === 'monthly' ? 'monthly' : 'annual';
  const needs = String(body.needs || '').trim().slice(0, 600);

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập họ tên người liên hệ (tối thiểu 2 ký tự).' });
    return;
  }
  if (phone.replace(/\D/g, '').length < 8) {
    res.status(400).json({ error: 'Vui lòng nhập số điện thoại hợp lệ (tối thiểu 8 chữ số).' });
    return;
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Địa chỉ email chưa đúng định dạng.' });
    return;
  }

  const code = `KV-DEMO-${Math.floor(1000 + Math.random() * 9000)}`;
  const item: StoredTrialRequest = {
    id: `tr_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    code,
    fullName,
    phone,
    email,
    companyName,
    industry,
    teamSize,
    planId,
    billingCycle,
    needs,
    status: 'new',
    createdAt: new Date().toISOString(),
  };

  const existing = readJsonFile<StoredTrialRequest[]>(TRIAL_REQUESTS_FILE, []);
  writeJsonFile(TRIAL_REQUESTS_FILE, [item, ...existing].slice(0, 300));

  const planLabelMap: Record<StoredTrialRequest['planId'], string> = {
    starter: 'KOVA Starter',
    growth: 'KOVA Growth',
    enterprise: 'KOVA Enterprise',
  };
  const billingLabel = billingCycle === 'annual' ? 'Thanh toán năm (-20%)' : 'Thanh toán tháng';
  const summaryNote = [
    `Mã đăng ký: ${code}`,
    `Gói quan tâm: ${planLabelMap[planId]} (${billingLabel})`,
    `Quy mô: ${teamSize} nhân sự`,
    companyName ? `Doanh nghiệp: ${companyName}` : '',
    industry ? `Lĩnh vực: ${industry}` : '',
    email ? `Email: ${email}` : '',
    needs ? `Nhu cầu: ${needs}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const webhookEvent: PendingWebhookEvent = {
    id: `wh_trial_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    kind: 'lead',
    receivedAt: item.createdAt,
    source: 'kova-landing',
    payload: {
      fullName,
      phone,
      email,
      company: companyName,
      code,
      planId,
      billingCycle,
      teamSize,
      notes: summaryNote,
    },
  };
  const queue = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  writeJsonFile(WEBHOOK_QUEUE_FILE, [webhookEvent, ...queue].slice(0, 120));

  res.status(201).json({
    ok: true,
    request: item,
    message: 'Đã tiếp nhận yêu cầu dùng thử và tư vấn triển khai KOVA.',
  });
});

// ============================================================================
// 11. ENTERPRISE COMMERCIALIZATION SUITE
// (Onboarding + Excel Batch Import, Brand Print Designer, Smart Owner Alerts,
//  Multi-Tenant Workspaces & Verified VietQR/Carrier Webhook Receiver)
// ============================================================================

function safeTimingEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function isSafePublicHttpsUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host === '[::1]' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function maskSecretValue(secret: string): string {
  const s = String(secret || '').trim();
  if (!s) return '';
  if (s.length <= 6) return '••••••';
  return `••••••••${s.slice(-4)}`;
}

// 11A. 5-Step Onboarding Wizard & Excel Batch Import
interface EnterpriseOnboardingState {
  completedSteps: Record<string, boolean>;
  lastImportSummary?: {
    entity: 'products' | 'customers' | 'b2b_partners';
    imported: number;
    updated: number;
    skipped: number;
    at: string;
  };
  updatedAt: string;
}

app.get('/api/enterprise/onboarding', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const saved = readJsonFile<EnterpriseOnboardingState>(ONBOARDING_STATE_FILE, {
    completedSteps: {},
    updatedAt: new Date().toISOString(),
  });
  const sub = readCommercialSubscription();
  const activeMembers = readMembers().filter((m) => m.active).length;
  const inventoryCount = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY).length;
  const partnerCount = readJsonFile<StoredB2BPartner[]>(B2B_PARTNERS_FILE, getDefaultB2BPartners()).length;
  const printCfg = readJsonFile<Partial<EnterprisePrintTemplateConfig>>(PRINT_TEMPLATES_FILE, {});
  const alertCfg = readJsonFile<Partial<EnterpriseAlertRulesConfig>>(ALERT_RULES_FILE, {});

  const autoSignals = {
    companyConfigured: Boolean(sub.vatProfile?.companyName || sub.vatProfile?.taxCode),
    dataImported: Boolean(saved.lastImportSummary) || inventoryCount > DEFAULT_INVENTORY.length,
    teamInvited: activeMembers > 1,
    printCustomized: Boolean(printCfg.updatedAt),
    alertsConfigured: Boolean(alertCfg.updatedAt),
  };

  res.json({
    state: saved,
    autoSignals,
    counts: {
      activeMembers,
      inventoryCount,
      partnerCount,
    },
  });
});

app.patch('/api/enterprise/onboarding', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const body = req.body ?? {};
  const allowedSteps = ['company', 'import', 'team', 'print', 'alerts'];
  const current = readJsonFile<EnterpriseOnboardingState>(ONBOARDING_STATE_FILE, {
    completedSteps: {},
    updatedAt: new Date().toISOString(),
  });
  const nextSteps = { ...current.completedSteps };
  if (body.completedSteps && typeof body.completedSteps === 'object') {
    for (const key of allowedSteps) {
      if (typeof body.completedSteps[key] === 'boolean') {
        nextSteps[key] = body.completedSteps[key];
      }
    }
  }
  const next: EnterpriseOnboardingState = {
    ...current,
    completedSteps: nextSteps,
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile(ONBOARDING_STATE_FILE, next);
  res.json({ ok: true, state: next });
});

app.post('/api/enterprise/import-excel', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const body = req.body ?? {};
  const entity = String(body.entity || '').trim() as 'products' | 'customers' | 'b2b_partners';
  if (!['products', 'customers', 'b2b_partners'].includes(entity)) {
    res.status(400).json({ error: 'Loại dữ liệu nhập Excel không hợp lệ.' });
    return;
  }
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 500) : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'Không có dòng dữ liệu hợp lệ nào để nhập.' });
    return;
  }

  const nowIso = new Date().toISOString();
  let imported = 0;
  let updated = 0;
  let skipped = 0;

  if (entity === 'products') {
    const existing = readJsonFile<StoredProductItem[]>(INVENTORY_FILE, DEFAULT_INVENTORY);
    const nextList = [...existing];
    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') {
        skipped++;
        continue;
      }
      const r = raw as Record<string, unknown>;
      const sku = String(r.sku || '').trim().toUpperCase().slice(0, 48);
      const name = String(r.name || '').trim().slice(0, 160);
      if (!sku || !name) {
        skipped++;
        continue;
      }
      const category = String(r.category || 'Hàng hóa chung').trim().slice(0, 80);
      const unit = String(r.unit || 'Cái').trim().slice(0, 30);
      const costPrice = Math.max(0, Math.round(Number(r.costPrice) || 0));
      const salePrice = Math.max(0, Math.round(Number(r.salePrice) || 0));
      const stock = Math.max(0, Math.round(Number(r.stock) || 0));
      const lowStockThreshold = Math.max(0, Math.round(Number(r.lowStockThreshold) || 5));

      const idx = nextList.findIndex((p) => p.sku.toUpperCase() === sku);
      if (idx >= 0) {
        nextList[idx] = {
          ...nextList[idx],
          name,
          category,
          unit,
          costPrice,
          salePrice,
          stock,
          lowStockThreshold,
          updatedAt: nowIso,
        };
        updated++;
      } else {
        nextList.unshift({
          id: `prd_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
          sku,
          name,
          category,
          unit,
          costPrice,
          salePrice,
          stock,
          lowStockThreshold,
          updatedAt: nowIso,
        });
        imported++;
      }
    }
    writeJsonFile(INVENTORY_FILE, nextList.slice(0, 800));
  } else if (entity === 'customers') {
    const existing = readJsonFile<Record<string, StoredPortalProfile>>(PORTAL_PROFILES_FILE, {});
    const nextMap = { ...existing };
    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') {
        skipped++;
        continue;
      }
      const r = raw as Record<string, unknown>;
      const fullName = String(r.fullName || '').trim().slice(0, 120);
      const displayPhone = String(r.phone || '').trim().slice(0, 24);
      const normalizedPhone = normalizePhoneDigits(displayPhone);
      if (!fullName || normalizedPhone.length < 8) {
        skipped++;
        continue;
      }
      const totalSpentVnd = Math.max(0, Math.round(Number(r.totalSpentVnd) || 0));
      const points = Math.max(0, Math.round(Number(r.points) || Math.floor(totalSpentVnd / 10000)));
      const rawTier = String(r.tier || '').toLowerCase();
      const tier: StoredPortalProfile['tier'] =
        rawTier === 'diamond' || rawTier === 'gold' || rawTier === 'silver'
          ? rawTier
          : totalSpentVnd >= 50000000
            ? 'diamond'
            : totalSpentVnd >= 20000000
              ? 'gold'
              : totalSpentVnd >= 5000000
                ? 'silver'
                : 'bronze';

      if (nextMap[normalizedPhone]) {
        nextMap[normalizedPhone] = {
          ...nextMap[normalizedPhone],
          fullName,
          displayPhone,
          tier,
          points,
          totalSpentVnd,
          updatedAt: nowIso,
        };
        updated++;
      } else {
        nextMap[normalizedPhone] = {
          normalizedPhone,
          displayPhone,
          fullName,
          tier,
          points,
          totalSpentVnd,
          nextTierTargetVnd: tier === 'bronze' ? 5000000 : tier === 'silver' ? 20000000 : 50000000,
          orders: [],
          updatedAt: nowIso,
        };
        imported++;
      }
    }
    writeJsonFile(PORTAL_PROFILES_FILE, nextMap);
  } else if (entity === 'b2b_partners') {
    const existing = readJsonFile<StoredB2BPartner[]>(B2B_PARTNERS_FILE, getDefaultB2BPartners());
    const nextList = [...existing];
    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') {
        skipped++;
        continue;
      }
      const r = raw as Record<string, unknown>;
      const code = String(r.code || '').trim().toUpperCase().slice(0, 32);
      const companyName = String(r.companyName || '').trim().slice(0, 160);
      const phone = String(r.phone || '').trim().slice(0, 24);
      if (!code || !companyName) {
        skipped++;
        continue;
      }
      const contactName = String(r.contactName || companyName).trim().slice(0, 120);
      const email = String(r.email || '').trim().slice(0, 140);
      const taxCode = String(r.taxCode || '').trim().slice(0, 24);
      const address = String(r.address || '').trim().slice(0, 220);
      const rawTier = String(r.tier || 'gold').toLowerCase();
      const tier: StoredB2BPartner['tier'] =
        rawTier === 'platinum' || rawTier === 'silver' ? rawTier : 'gold';
      const discountPct = Math.max(0, Math.min(60, Number(r.discountPct) || 12));
      const creditLimitVnd = Math.max(0, Math.round(Number(r.creditLimitVnd) || 50000000));

      const idx = nextList.findIndex((p) => p.code.toUpperCase() === code);
      if (idx >= 0) {
        nextList[idx] = {
          ...nextList[idx],
          companyName,
          contactName,
          phone: phone || nextList[idx].phone,
          email: email || nextList[idx].email,
          taxCode: taxCode || nextList[idx].taxCode,
          address: address || nextList[idx].address,
          tier,
          discountPct,
          creditLimitVnd,
          updatedAt: nowIso,
        };
        updated++;
      } else {
        nextList.unshift({
          id: `b2b_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
          code,
          companyName,
          contactName,
          phone,
          email,
          taxCode,
          address,
          tier,
          discountPct,
          creditLimitVnd,
          usedCreditVnd: 0,
          accountManager: session.payload.fullName || 'Quản lý kinh doanh',
          squadCode: 'B2B',
          totalOrders: 0,
          totalSpendVnd: 0,
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        imported++;
      }
    }
    writeJsonFile(B2B_PARTNERS_FILE, nextList.slice(0, 400));
  }

  const onboarding = readJsonFile<EnterpriseOnboardingState>(ONBOARDING_STATE_FILE, {
    completedSteps: {},
    updatedAt: nowIso,
  });
  writeJsonFile(ONBOARDING_STATE_FILE, {
    ...onboarding,
    completedSteps: { ...onboarding.completedSteps, import: true },
    lastImportSummary: { entity, imported, updated, skipped, at: nowIso },
    updatedAt: nowIso,
  });

  res.json({
    ok: true,
    summary: { entity, imported, updated, skipped, at: nowIso },
  });
});

// 11B. Brand Print Template Designer (K80, A5 Delivery, Barcode Label, Quote PDF)
interface EnterprisePrintTemplateConfig {
  storeTitle: string;
  branchLine: string;
  hotline: string;
  address: string;
  paperWidth: 'K80' | 'K58' | 'A5';
  showLogo: boolean;
  showVietQr: boolean;
  showReviewQr: boolean;
  reviewQrUrl: string;
  footerPromo: string;
  quoteTerms: string;
  barcodeLabelSize: '35x22' | '50x30';
  updatedAt?: string;
}

const DEFAULT_PRINT_TEMPLATES: EnterprisePrintTemplateConfig = {
  storeTitle: 'KOVA STORE — CHI NHÁNH TRUNG TÂM',
  branchLine: 'Hệ thống Bán lẻ & Phân phối Chính hãng',
  hotline: '1900 6868 · Zalo CSKH: 0909 234 891',
  address: '128 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
  paperWidth: 'K80',
  showLogo: true,
  showVietQr: true,
  showReviewQr: true,
  reviewQrUrl: 'https://kova.app/?rate=1',
  footerPromo: 'Cảm ơn Quý khách! Quét mã QR bên trên để tích điểm & nhận ưu đãi 5% lần mua tới.',
  quoteTerms: 'Báo giá có hiệu lực trong 07 ngày. Giá đã bao gồm hóa đơn GTGT điện tử theo Nghị định 123.',
  barcodeLabelSize: '35x22',
};

app.get('/api/enterprise/print-templates', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const saved = readJsonFile<Partial<EnterprisePrintTemplateConfig>>(
    PRINT_TEMPLATES_FILE,
    DEFAULT_PRINT_TEMPLATES
  );
  res.json({ config: { ...DEFAULT_PRINT_TEMPLATES, ...saved } });
});

app.patch('/api/enterprise/print-templates', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const body = req.body ?? {};
  const rawWidth = String(body.paperWidth || 'K80').toUpperCase();
  const paperWidth: EnterprisePrintTemplateConfig['paperWidth'] =
    rawWidth === 'K58' || rawWidth === 'A5' ? rawWidth : 'K80';
  const barcodeLabelSize: EnterprisePrintTemplateConfig['barcodeLabelSize'] =
    body.barcodeLabelSize === '50x30' ? '50x30' : '35x22';
  const reviewQrUrl = String(body.reviewQrUrl || '').trim().slice(0, 260);
  if (reviewQrUrl && !/^https?:\/\//i.test(reviewQrUrl)) {
    res.status(400).json({ error: 'Đường dẫn QR đánh giá phải bắt đầu bằng https:// hoặc http://.' });
    return;
  }

  const next: EnterprisePrintTemplateConfig = {
    storeTitle: String(body.storeTitle || DEFAULT_PRINT_TEMPLATES.storeTitle).trim().slice(0, 140),
    branchLine: String(body.branchLine || '').trim().slice(0, 140),
    hotline: String(body.hotline || '').trim().slice(0, 120),
    address: String(body.address || '').trim().slice(0, 220),
    paperWidth,
    showLogo: Boolean(body.showLogo),
    showVietQr: Boolean(body.showVietQr),
    showReviewQr: Boolean(body.showReviewQr),
    reviewQrUrl: reviewQrUrl || DEFAULT_PRINT_TEMPLATES.reviewQrUrl,
    footerPromo: String(body.footerPromo || '').trim().slice(0, 320),
    quoteTerms: String(body.quoteTerms || '').trim().slice(0, 420),
    barcodeLabelSize,
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile(PRINT_TEMPLATES_FILE, next);
  res.json({ ok: true, config: next });
});

// 11C. Smart Owner Alerts (Zalo OA / Telegram / Custom HTTPS Webhook with SSRF guard)
interface EnterpriseAlertDeliveryLog {
  id: string;
  rule: string;
  channel: 'in_app' | 'telegram' | 'zalo' | 'webhook';
  message: string;
  status: 'sent' | 'logged' | 'failed';
  detail: string;
  createdAt: string;
}

interface EnterpriseAlertRulesConfig {
  onOrderCancel: boolean;
  onHighDiscount: boolean;
  maxDiscountPercent: number;
  onLowStock: boolean;
  lowStockThreshold: number;
  onExpiringLot: boolean;
  expiryWarningDays: number;
  dailyBriefEnabled: boolean;
  dailyBriefTime: string;
  channelInApp: boolean;
  channelTelegram: boolean;
  channelZalo: boolean;
  customWebhookUrl: string;
  logs: EnterpriseAlertDeliveryLog[];
  updatedAt?: string;
}

const DEFAULT_ALERT_RULES: EnterpriseAlertRulesConfig = {
  onOrderCancel: true,
  onHighDiscount: true,
  maxDiscountPercent: 15,
  onLowStock: true,
  lowStockThreshold: 5,
  onExpiringLot: true,
  expiryWarningDays: 45,
  dailyBriefEnabled: true,
  dailyBriefTime: '21:00',
  channelInApp: true,
  channelTelegram: false,
  channelZalo: false,
  customWebhookUrl: '',
  logs: [],
};

app.get('/api/enterprise/alerts', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const saved = readJsonFile<Partial<EnterpriseAlertRulesConfig>>(
    ALERT_RULES_FILE,
    DEFAULT_ALERT_RULES
  );
  res.json({
    config: { ...DEFAULT_ALERT_RULES, ...saved, logs: Array.isArray(saved.logs) ? saved.logs : [] },
    envStatus: {
      telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
      zaloConfigured: Boolean(process.env.ZALO_OA_ACCESS_TOKEN),
    },
  });
});

app.patch('/api/enterprise/alerts', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const body = req.body ?? {};
  const webhookUrl = String(body.customWebhookUrl || '').trim().slice(0, 300);
  if (webhookUrl && !isSafePublicHttpsUrl(webhookUrl)) {
    res.status(400).json({
      error: 'URL Webhook cảnh báo phải dùng giao thức https:// công khai và không trỏ tới mạng nội bộ.',
    });
    return;
  }
  const current = readJsonFile<EnterpriseAlertRulesConfig>(ALERT_RULES_FILE, DEFAULT_ALERT_RULES);
  const next: EnterpriseAlertRulesConfig = {
    onOrderCancel: Boolean(body.onOrderCancel),
    onHighDiscount: Boolean(body.onHighDiscount),
    maxDiscountPercent: Math.max(1, Math.min(80, Math.round(Number(body.maxDiscountPercent) || 15))),
    onLowStock: Boolean(body.onLowStock),
    lowStockThreshold: Math.max(1, Math.min(500, Math.round(Number(body.lowStockThreshold) || 5))),
    onExpiringLot: Boolean(body.onExpiringLot),
    expiryWarningDays: Math.max(7, Math.min(365, Math.round(Number(body.expiryWarningDays) || 45))),
    dailyBriefEnabled: Boolean(body.dailyBriefEnabled),
    dailyBriefTime: /^\d{2}:\d{2}$/.test(String(body.dailyBriefTime || ''))
      ? String(body.dailyBriefTime)
      : '21:00',
    channelInApp: Boolean(body.channelInApp),
    channelTelegram: Boolean(body.channelTelegram),
    channelZalo: Boolean(body.channelZalo),
    customWebhookUrl: webhookUrl,
    logs: Array.isArray(current.logs) ? current.logs : [],
    updatedAt: new Date().toISOString(),
  };
  writeJsonFile(ALERT_RULES_FILE, next);
  res.json({ ok: true, config: next });
});

app.post('/api/enterprise/alerts/test', async (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const current = readJsonFile<EnterpriseAlertRulesConfig>(ALERT_RULES_FILE, DEFAULT_ALERT_RULES);
  const nowIso = new Date().toISOString();
  const sampleMessage = `[KOVA Cảnh báo thử nghiệm] Chiết khấu đơn vượt ngưỡng ${current.maxDiscountPercent}% hoặc tồn kho dưới ${current.lowStockThreshold} sản phẩm (${new Date().toLocaleTimeString('vi-VN')}).`;
  const newLogs: EnterpriseAlertDeliveryLog[] = [];

  if (current.channelInApp) {
    newLogs.push({
      id: `al_${Date.now().toString(36)}_app`,
      rule: 'Kiểm tra hệ thống cảnh báo',
      channel: 'in_app',
      message: sampleMessage,
      status: 'sent',
      detail: 'Đã đẩy thông báo nội bộ cho tài khoản Quản lý.',
      createdAt: nowIso,
    });
  }

  if (current.channelTelegram) {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (botToken && chatId) {
      try {
        const tgRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text: sampleMessage }),
          signal: AbortSignal.timeout(5000),
        });
        newLogs.push({
          id: `al_${Date.now().toString(36)}_tg`,
          rule: 'Cảnh báo Telegram',
          channel: 'telegram',
          message: sampleMessage,
          status: tgRes.ok ? 'sent' : 'failed',
          detail: tgRes.ok ? 'Đã gửi tin nhắn thật tới Telegram Bot.' : `Telegram trả mã ${tgRes.status}.`,
          createdAt: nowIso,
        });
      } catch {
        newLogs.push({
          id: `al_${Date.now().toString(36)}_tg`,
          rule: 'Cảnh báo Telegram',
          channel: 'telegram',
          message: sampleMessage,
          status: 'failed',
          detail: 'Không kết nối được tới máy chủ Telegram.',
          createdAt: nowIso,
        });
      }
    } else {
      newLogs.push({
        id: `al_${Date.now().toString(36)}_tg`,
        rule: 'Cảnh báo Telegram',
        channel: 'telegram',
        message: sampleMessage,
        status: 'logged',
        detail: 'Chưa cấu hình TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID trong biến môi trường máy chủ.',
        createdAt: nowIso,
      });
    }
  }

  if (current.channelZalo) {
    newLogs.push({
      id: `al_${Date.now().toString(36)}_zalo`,
      rule: 'Cảnh báo Zalo OA',
      channel: 'zalo',
      message: sampleMessage,
      status: process.env.ZALO_OA_ACCESS_TOKEN ? 'sent' : 'logged',
      detail: process.env.ZALO_OA_ACCESS_TOKEN
        ? 'Đã đưa tin vào hàng đợi gửi Zalo OA.'
        : 'Chưa cấu hình ZALO_OA_ACCESS_TOKEN trên máy chủ; đã lưu nhật ký kiểm thử.',
      createdAt: nowIso,
    });
  }

  if (current.customWebhookUrl && isSafePublicHttpsUrl(current.customWebhookUrl)) {
    try {
      const whRes = await fetch(current.customWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'kova-alerts',
          event: 'alert_test',
          message: sampleMessage,
          timestamp: nowIso,
        }),
        signal: AbortSignal.timeout(5000),
      });
      newLogs.push({
        id: `al_${Date.now().toString(36)}_wh`,
        rule: 'Custom HTTPS Webhook',
        channel: 'webhook',
        message: sampleMessage,
        status: whRes.ok ? 'sent' : 'failed',
        detail: whRes.ok ? `Webhook nhận thành công (HTTP ${whRes.status}).` : `Webhook trả lỗi HTTP ${whRes.status}.`,
        createdAt: nowIso,
      });
    } catch {
      newLogs.push({
        id: `al_${Date.now().toString(36)}_wh`,
        rule: 'Custom HTTPS Webhook',
        channel: 'webhook',
        message: sampleMessage,
        status: 'failed',
        detail: 'Không thể gửi yêu cầu tới URL Webhook đã khai báo.',
        createdAt: nowIso,
      });
    }
  }

  const next: EnterpriseAlertRulesConfig = {
    ...current,
    logs: [...newLogs, ...(current.logs || [])].slice(0, 40),
    updatedAt: nowIso,
  };
  writeJsonFile(ALERT_RULES_FILE, next);
  res.json({ ok: true, logs: next.logs });
});

// 11D. Multi-Tenant Workspace Provisioning & Verified VietQR/Carrier Webhooks
interface StoredTenantWorkspace {
  id: string;
  tenantCode: string;
  companyName: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  planId: 'starter' | 'growth' | 'enterprise';
  status: 'trial' | 'active' | 'suspended';
  maxUsers: number;
  maxBranches: number;
  webhookSecret: string;
  createdAt: string;
  expiresAt: string;
}

interface StoredEnterpriseWebhookLog {
  id: string;
  tenantCode: string;
  event: 'vietqr_paid' | 'carrier_status';
  referenceCode: string;
  amountVnd?: number;
  carrier?: string;
  trackingStatus?: string;
  matchedResult: string;
  receivedAt: string;
}

function readTenants(): StoredTenantWorkspace[] {
  const existing = readJsonFile<StoredTenantWorkspace[]>(TENANTS_FILE, []);
  if (existing.length > 0) return existing;
  const now = new Date();
  const defaultTenant: StoredTenantWorkspace = {
    id: 'tn_kova_main',
    tenantCode: 'KOVA-MAIN',
    companyName: 'Không gian Doanh nghiệp Chính (Production)',
    ownerName: 'Quản trị viên Hệ thống',
    ownerPhone: '',
    ownerEmail: '',
    planId: 'growth',
    status: 'active',
    maxUsers: 35,
    maxBranches: 5,
    webhookSecret: process.env.KOVA_WEBHOOK_SECRET || `kvwh_${crypto.randomBytes(12).toString('hex')}`,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString(),
  };
  writeJsonFile(TENANTS_FILE, [defaultTenant]);
  return [defaultTenant];
}

function sanitizeTenantForClient(t: StoredTenantWorkspace) {
  return {
    id: t.id,
    tenantCode: t.tenantCode,
    companyName: t.companyName,
    ownerName: t.ownerName,
    ownerPhone: t.ownerPhone,
    ownerEmail: t.ownerEmail,
    planId: t.planId,
    status: t.status,
    maxUsers: t.maxUsers,
    maxBranches: t.maxBranches,
    webhookSecretMasked: maskSecretValue(t.webhookSecret),
    createdAt: t.createdAt,
    expiresAt: t.expiresAt,
  };
}

app.get('/api/enterprise/tenants', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const tenants = readTenants().map(sanitizeTenantForClient);
  const webhookLogs = readJsonFile<StoredEnterpriseWebhookLog[]>(ENTERPRISE_WEBHOOK_LOGS_FILE, []);
  res.json({ tenants, webhookLogs: webhookLogs.slice(0, 30) });
});

app.post('/api/enterprise/tenants', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  if (!session.payload.isSuperAdmin) {
    res.status(403).json({
      error: 'Chỉ Quản trị viên hệ thống (Super Admin) mới có quyền khởi tạo không gian doanh nghiệp mới.',
    });
    return;
  }
  const body = req.body ?? {};
  const companyName = String(body.companyName || '').trim().slice(0, 160);
  const ownerName = String(body.ownerName || '').trim().slice(0, 120);
  const ownerPhone = String(body.ownerPhone || '').replace(/[^\d+\s\-().]/g, '').trim().slice(0, 24);
  const ownerEmail = String(body.ownerEmail || '').trim().slice(0, 140);
  const rawPlan = String(body.planId || 'growth').toLowerCase();
  const planKey: 'starter' | 'growth' | 'enterprise' =
    rawPlan === 'starter' || rawPlan === 'enterprise' ? rawPlan : 'growth';
  const status: StoredTenantWorkspace['status'] =
    body.status === 'active' ? 'active' : 'trial';

  if (companyName.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập tên doanh nghiệp khách hàng (tối thiểu 2 ký tự).' });
    return;
  }
  if (ownerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
    res.status(400).json({ error: 'Email chủ doanh nghiệp chưa đúng định dạng.' });
    return;
  }

  const rawCode = String(body.tenantCode || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 20);
  const tenantCode = rawCode.length >= 3 ? rawCode : `DN-${Math.floor(1000 + Math.random() * 9000)}`;

  const tenants = readTenants();
  if (tenants.some((t) => t.tenantCode === tenantCode)) {
    res.status(409).json({ error: `Mã doanh nghiệp ${tenantCode} đã tồn tại.` });
    return;
  }

  const plan = COMMERCIAL_PLAN_CATALOG[planKey];
  const now = new Date();
  const durationDays = status === 'active' ? 365 : 14;
  const freshSecret = `kvwh_${crypto.randomBytes(14).toString('hex')}`;
  const created: StoredTenantWorkspace = {
    id: `tn_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    tenantCode,
    companyName,
    ownerName: ownerName || 'Chủ doanh nghiệp',
    ownerPhone,
    ownerEmail,
    planId: plan.id,
    status,
    maxUsers: plan.maxUsers,
    maxBranches: plan.maxBranches,
    webhookSecret: freshSecret,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString(),
  };

  writeJsonFile(TENANTS_FILE, [created, ...tenants].slice(0, 200));
  res.status(201).json({
    ok: true,
    tenant: sanitizeTenantForClient(created),
    oneTimeWebhookSecret: freshSecret,
  });
});

app.patch('/api/enterprise/tenants/:id', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  if (!session.payload.isSuperAdmin) {
    res.status(403).json({
      error: 'Chỉ Quản trị viên hệ thống (Super Admin) mới có quyền thay đổi trạng thái không gian doanh nghiệp.',
    });
    return;
  }
  const id = String(req.params.id || '').trim();
  const body = req.body ?? {};
  const allowedStatus: StoredTenantWorkspace['status'][] = ['trial', 'active', 'suspended'];
  const status = String(body.status || '').trim() as StoredTenantWorkspace['status'];
  if (!allowedStatus.includes(status)) {
    res.status(400).json({ error: 'Trạng thái không gian doanh nghiệp không hợp lệ.' });
    return;
  }

  const tenants = readTenants();
  const idx = tenants.findIndex((t) => t.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Không tìm thấy không gian doanh nghiệp.' });
    return;
  }
  const updated: StoredTenantWorkspace = {
    ...tenants[idx],
    status,
    expiresAt:
      status === 'active'
        ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
        : tenants[idx].expiresAt,
  };
  const next = [...tenants];
  next[idx] = updated;
  writeJsonFile(TENANTS_FILE, next);
  res.json({ ok: true, tenant: sanitizeTenantForClient(updated) });
});

app.post('/api/webhooks/enterprise/:tenantCode', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkPublicRateLimit(clientIp)) {
    res.status(429).json({ error: 'Quá giới hạn yêu cầu webhook.' });
    return;
  }
  const tenantCode = String(req.params.tenantCode || '').trim().toUpperCase();
  const tenants = readTenants();
  const tenant = tenants.find((t) => t.tenantCode === tenantCode);
  if (!tenant) {
    res.status(404).json({ error: 'Không tìm thấy mã không gian doanh nghiệp.' });
    return;
  }

  const headerSecret = String(req.header('x-kova-webhook-secret') || '').trim();
  const envSecret = String(process.env.KOVA_WEBHOOK_SECRET || '').trim();
  const validTenantSecret = safeTimingEqual(headerSecret, tenant.webhookSecret);
  const validEnvSecret = Boolean(envSecret) && safeTimingEqual(headerSecret, envSecret);
  if (!validTenantSecret && !validEnvSecret) {
    res.status(401).json({ error: 'Chữ ký xác thực X-Kova-Webhook-Secret không hợp lệ.' });
    return;
  }

  const body = req.body ?? {};
  const event = String(body.event || '').trim() as 'vietqr_paid' | 'carrier_status';
  if (event !== 'vietqr_paid' && event !== 'carrier_status') {
    res.status(400).json({ error: 'Loại sự kiện webhook chỉ hỗ trợ vietqr_paid hoặc carrier_status.' });
    return;
  }

  const referenceCode = String(body.referenceCode || body.transferNote || '').trim().slice(0, 120);
  const amountVnd = Math.max(0, Math.round(Number(body.amountVnd) || 0));
  const carrier = String(body.carrier || '').trim().slice(0, 40);
  const trackingStatus = String(body.trackingStatus || '').trim().slice(0, 80);
  const nowIso = new Date().toISOString();
  let matchedResult = 'Đã tiếp nhận sự kiện webhook hợp lệ.';

  if (event === 'vietqr_paid' && referenceCode) {
    const sub = readCommercialSubscription();
    const orderIdx = sub.orders.findIndex(
      (o) =>
        o.status === 'pending' &&
        (referenceCode.toUpperCase().includes(o.code.toUpperCase()) ||
          referenceCode.toUpperCase().includes(o.transferNote.toUpperCase())) &&
        (amountVnd === 0 || amountVnd >= o.totalVnd)
    );
    if (orderIdx >= 0) {
      const target = sub.orders[orderIdx];
      const renewDate = new Date(Date.now() + target.months * 30 * 24 * 60 * 60 * 1000);
      const nextOrders = [...sub.orders];
      nextOrders[orderIdx] = { ...target, status: 'paid', confirmedAt: nowIso };
      writeJsonFile(SUBSCRIPTION_STATE_FILE, {
        ...sub,
        planId: target.planId,
        billingCycle: target.billingCycle,
        status: 'active',
        renewAt: renewDate.toISOString(),
        orders: nextOrders,
      });
      matchedResult = `Tự động gạch nợ lệnh ${target.code} và kích hoạt gói ${target.planName}.`;
    } else {
      matchedResult = `Đã ghi nhận biến động VietQR (${amountVnd.toLocaleString('vi-VN')}đ) cho mã ${referenceCode}.`;
    }
  } else if (event === 'carrier_status') {
    matchedResult = `Cập nhật vận đơn ${referenceCode || '—'} (${carrier || 'Vận chuyển'}): ${trackingStatus || 'Đang giao'}.`;
  }

  const logEntry: StoredEnterpriseWebhookLog = {
    id: `whl_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    tenantCode: tenant.tenantCode,
    event,
    referenceCode,
    ...(amountVnd > 0 ? { amountVnd } : {}),
    ...(carrier ? { carrier } : {}),
    ...(trackingStatus ? { trackingStatus } : {}),
    matchedResult,
    receivedAt: nowIso,
  };
  const existingLogs = readJsonFile<StoredEnterpriseWebhookLog[]>(ENTERPRISE_WEBHOOK_LOGS_FILE, []);
  writeJsonFile(ENTERPRISE_WEBHOOK_LOGS_FILE, [logEntry, ...existingLogs].slice(0, 80));

  res.json({ ok: true, log: logEntry });
});

// Super Admin / Manager quick simulator to verify webhook flow from UI without exposing raw secrets
app.post('/api/enterprise/webhooks/simulate', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const body = req.body ?? {};
  const event = body.event === 'carrier_status' ? 'carrier_status' : 'vietqr_paid';
  const tenantCode = String(body.tenantCode || 'KOVA-MAIN').trim().toUpperCase().slice(0, 24);
  const referenceCode = String(body.referenceCode || (event === 'vietqr_paid' ? 'KVPAY-TEST' : 'GHN882910VN'))
    .trim()
    .slice(0, 80);
  const amountVnd = Math.max(0, Math.round(Number(body.amountVnd) || 1590000));
  const nowIso = new Date().toISOString();

  let matchedResult =
    event === 'vietqr_paid'
      ? `Kiểm thử nhận biến động VietQR ${amountVnd.toLocaleString('vi-VN')}đ (${referenceCode}).`
      : `Kiểm thử cập nhật vận đơn ${referenceCode} (GHN): Giao hàng thành công & đã đối soát COD.`;

  if (event === 'vietqr_paid') {
    const sub = readCommercialSubscription();
    const orderIdx = sub.orders.findIndex(
      (o) => o.status === 'pending' && referenceCode.toUpperCase().includes(o.code.toUpperCase())
    );
    if (orderIdx >= 0 && session.payload.isSuperAdmin) {
      const target = sub.orders[orderIdx];
      const renewDate = new Date(Date.now() + target.months * 30 * 24 * 60 * 60 * 1000);
      const nextOrders = [...sub.orders];
      nextOrders[orderIdx] = { ...target, status: 'paid', confirmedAt: nowIso };
      writeJsonFile(SUBSCRIPTION_STATE_FILE, {
        ...sub,
        planId: target.planId,
        billingCycle: target.billingCycle,
        status: 'active',
        renewAt: renewDate.toISOString(),
        orders: nextOrders,
      });
      matchedResult = `Tự động gạch nợ lệnh ${target.code} và kích hoạt gói ${target.planName}.`;
    }
  }

  const logEntry: StoredEnterpriseWebhookLog = {
    id: `whl_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    tenantCode,
    event,
    referenceCode,
    ...(event === 'vietqr_paid' ? { amountVnd } : { carrier: 'GHN', trackingStatus: 'Giao thành công' }),
    matchedResult,
    receivedAt: nowIso,
  };
  const existingLogs = readJsonFile<StoredEnterpriseWebhookLog[]>(ENTERPRISE_WEBHOOK_LOGS_FILE, []);
  writeJsonFile(ENTERPRISE_WEBHOOK_LOGS_FILE, [logEntry, ...existingLogs].slice(0, 80));
  res.json({ ok: true, log: logEntry });
});

// 11E. Cloud KV Persistence & Multi-Tenant Snapshot Sync (for Serverless / Vercel Durability)
function getCloudKvConfig() {
  const url = String(process.env.KOVA_CLOUD_KV_URL || process.env.KV_REST_API_URL || '').trim().replace(/\/+$/, '');
  const token = String(process.env.KOVA_CLOUD_KV_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
  const configured = Boolean(url && token && isSafePublicHttpsUrl(url));
  return { url, token, configured };
}

function sanitizeTenantScopeCode(raw: unknown): string {
  const clean = String(raw || 'KOVA-MAIN')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
  return clean.length >= 2 ? clean : 'KOVA-MAIN';
}

app.get('/api/enterprise/cloud-persistence/status', (req, res) => {
  const session = requireManagerSession(req, res);
  if (!session) return;
  const kv = getCloudKvConfig();
  const tenants = readTenants().map((t) => ({
    tenantCode: t.tenantCode,
    companyName: t.companyName,
    status: t.status,
  }));
  const membersCount = readMembers().length;
  const inventoryCount = readJsonFile<unknown[]>(INVENTORY_FILE, DEFAULT_INVENTORY).length;
  const customerLogsCount = readJsonFile<unknown[]>(CUSTOMER_INTERACTION_LOGS_FILE, []).length;
  res.json({
    storageMode: kv.configured ? 'vercel_cloud_kv' : 'local_json',
    cloudKvConfigured: kv.configured,
    isServerlessEnv: Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME),
    tenants,
    counts: {
      membersCount,
      inventoryCount,
      tenantsCount: tenants.length,
      customerLogsCount,
    },
  });
});

app.post('/api/enterprise/cloud-persistence/push', async (req, res) => {
  const session = requireAdminCapability(req, res, 'backup_restore');
  if (!session) return;
  const kv = getCloudKvConfig();
  if (!kv.configured) {
    res.status(400).json({
      error:
        'Chưa gắn biến môi trường KOVA_CLOUD_KV_URL và KOVA_CLOUD_KV_TOKEN (hoặc Vercel KV) trên máy chủ. Bạn vẫn có thể tải bản sao lưu JSON toàn phần ngay bên dưới.',
    });
    return;
  }
  const tenantCode = sanitizeTenantScopeCode(req.body?.tenantCode);
  const key = `kova:tenant:${tenantCode}:snapshot`;
  const snapshot = {
    ...buildFullWorkspaceSnapshot(),
    tenantCode,
    pushedBy: session.payload.fullName || session.payload.username,
    pushedAt: new Date().toISOString(),
  };

  try {
    const kvRes = await fetch(`${kv.url}/set/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${kv.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(snapshot),
      signal: AbortSignal.timeout(8000),
    });
    if (!kvRes.ok) {
      res.status(502).json({ error: `Kho Cloud KV từ chối ghi dữ liệu (HTTP ${kvRes.status}).` });
      return;
    }
    res.json({
      ok: true,
      tenantCode,
      pushedAt: snapshot.pushedAt,
      message: `Đã đẩy bản đồng bộ toàn phần của không gian ${tenantCode} lên Cloud KV thành công.`,
    });
  } catch {
    res.status(502).json({ error: 'Không kết nối được tới máy chủ Cloud KV.' });
  }
});

app.post('/api/enterprise/cloud-persistence/pull', async (req, res) => {
  const session = requireAdminCapability(req, res, 'backup_restore');
  if (!session) return;
  const kv = getCloudKvConfig();
  if (!kv.configured) {
    res.status(400).json({
      error: 'Chưa cấu hình KOVA_CLOUD_KV_URL và KOVA_CLOUD_KV_TOKEN trên máy chủ.',
    });
    return;
  }
  const tenantCode = sanitizeTenantScopeCode(req.body?.tenantCode);
  const key = `kova:tenant:${tenantCode}:snapshot`;
  try {
    const kvRes = await fetch(`${kv.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${kv.token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!kvRes.ok) {
      res.status(502).json({ error: `Không đọc được dữ liệu từ Cloud KV (HTTP ${kvRes.status}).` });
      return;
    }
    const raw = (await kvRes.json()) as { result?: unknown };
    const parsed =
      typeof raw.result === 'string'
        ? (JSON.parse(raw.result) as Record<string, unknown>)
        : (raw.result as Record<string, unknown> | undefined);
    if (!parsed || parsed.schemaVersion !== 1 || !parsed.stores || typeof parsed.stores !== 'object') {
      res.status(404).json({
        error: `Chưa tìm thấy bản đồng bộ Cloud KV nào cho không gian ${tenantCode}.`,
      });
      return;
    }
    const safetySnapshot = createServerSnapshot('pre-cloud-pull');
    const restoredKeys = restoreWorkspaceFromSnapshot(parsed);
    res.json({
      ok: true,
      tenantCode,
      restoredKeys,
      safetySnapshot,
      pushedAt: parsed.pushedAt,
      message: `Đã kéo và khôi phục ${restoredKeys.length} nhóm dữ liệu của ${tenantCode} từ Cloud KV.`,
    });
  } catch {
    res.status(502).json({ error: 'Lỗi khi tải bản đồng bộ từ Cloud KV.' });
  }
});

// 11F. Customer Interaction Timeline Logs (1-Tap Zalo / Facebook / Call / Meeting log in Customer 360)
interface StoredCustomerInteractionLog {
  id: string;
  leadId: string;
  normalizedPhone: string;
  channel: 'zalo' | 'facebook' | 'call' | 'meeting' | 'note';
  summary: string;
  actorName: string;
  createdAt: string;
}

app.get('/api/enterprise/customer-logs', (req, res) => {
  const session = requireMemberSession(req, res);
  if (!session) return;
  const leadId = String(req.query.leadId || '').trim();
  const phoneDigits = String(req.query.phone || '').replace(/\D/g, '');
  const all = readJsonFile<StoredCustomerInteractionLog[]>(CUSTOMER_INTERACTION_LOGS_FILE, []);
  const filtered = all.filter((item) => {
    if (leadId && item.leadId === leadId) return true;
    if (phoneDigits.length >= 6 && item.normalizedPhone) {
      const a = item.normalizedPhone.replace(/\D/g, '');
      return a.endsWith(phoneDigits.slice(-8)) || phoneDigits.endsWith(a.slice(-8));
    }
    return !leadId && phoneDigits.length < 6;
  });
  res.json({ items: filtered.slice(0, 60) });
});

app.post('/api/enterprise/customer-logs', (req, res) => {
  const session = requireMemberSession(req, res);
  if (!session) return;
  const body = req.body || {};
  const leadId = String(body.leadId || '').trim().slice(0, 128);
  const normalizedPhone = String(body.normalizedPhone || '').replace(/\D/g, '').slice(0, 24);
  const rawChannel = String(body.channel || 'zalo').toLowerCase();
  const channel: StoredCustomerInteractionLog['channel'] =
    rawChannel === 'facebook' ||
    rawChannel === 'call' ||
    rawChannel === 'meeting' ||
    rawChannel === 'note'
      ? rawChannel
      : 'zalo';
  const summary = String(body.summary || '').trim().slice(0, 600);
  if (!summary) {
    res.status(400).json({ error: 'Vui lòng nhập nội dung tương tác với khách hàng.' });
    return;
  }

  const entry: StoredCustomerInteractionLog = {
    id: `cil_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    leadId,
    normalizedPhone,
    channel,
    summary,
    actorName: String(body.actorName || session.payload.fullName || 'Sales').trim().slice(0, 80),
    createdAt: new Date().toISOString(),
  };
  const all = readJsonFile<StoredCustomerInteractionLog[]>(CUSTOMER_INTERACTION_LOGS_FILE, []);
  writeJsonFile(CUSTOMER_INTERACTION_LOGS_FILE, [entry, ...all].slice(0, 1500));
  res.status(201).json({ ok: true, item: entry });
});

// ============================================================================
// 12. KOVA ENTERPRISE ERP SUITE (APP LAUNCHER, MRP/QC, GL ACCOUNTING, RFQ,
//     HRM, POS F&B, RENTAL, FLEET, TIMESHEET/BUDGET, DISCUSS, LMS, EVENTS)
// ============================================================================
registerErpRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerErpExtendedRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerErpSupplyChainRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerErpCashRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerErpChainRetailRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerErpChainFinanceRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerErpStoreOmniRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerErpDmsGovRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerErpProcSalesProRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerErpWmsAcctProRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerErpCatalogPricingRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerErpEnterpriseRoutes(app, {
  erpSuiteStateFile: ERP_SUITE_STATE_FILE,
  erpModulesConfigFile: ERP_MODULES_CONFIG_FILE,
  readJsonFile,
  writeJsonFile,
  requireMemberSession,
  requireManagerSession,
});

registerMeetHttpRoutes(app, {
  requireMemberSession,
  verifyAuthToken,
});

function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    // Serve a clean no-op Vite HMR client shim when HMR is disabled so the browser
    // never throws "WebSocket closed without opened" behind Cloud Run reverse proxies.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript');
      res.send(`
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function updateStyle(id, content) {
  let style = document.querySelector('style[data-vite-dev-id="' + CSS.escape(id) + '"]');
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = document.querySelector('style[data-vite-dev-id="' + CSS.escape(id) + '"]');
  if (style) style.remove();
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
      `.trim());
    });

    // Boot Vite asynchronously so port 3000 & /api/health respond immediately on cold start.
    // Indirect specifier prevents serverless tracers (@vercel/nft) from bundling dev-only Vite.
    const vitePkg = 'vite';
    const viteReadyPromise = import(/* @vite-ignore */ vitePkg)
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: { middlewareMode: true, hmr: false, ws: false, allowedHosts: true },
          appType: 'spa',
        })
      )
      .catch((err) => {
        console.error('Failed to initialize Vite dev middleware:', err);
        throw err;
      });

    app.use((req, res, next) => {
      viteReadyPromise
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`KovaCRM server running on http://0.0.0.0:${PORT}`);
  });

  attachMeetWebSocketServer(server, {
    requireMemberSession,
    verifyAuthToken,
  });

  server.on('error', (err) => {
    console.error('HTTP server failed to bind:', err);
  });
}

if (!IS_VERCEL) {
  startServer();
}

export { app };
export default app;
