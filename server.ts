import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// Persistent local storage directory for uploaded media and backend data
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const MEDIA_DIR = path.join(UPLOADS_DIR, 'media');
const MEDIA_INDEX_FILE = path.join(UPLOADS_DIR, 'media-index.json');
const WEBHOOK_QUEUE_FILE = path.join(UPLOADS_DIR, 'webhook-events.json');
const PLAYBOOKS_FILE = path.join(UPLOADS_DIR, 'playbooks.json');
const PUBLIC_CATALOG_FILE = path.join(UPLOADS_DIR, 'public-catalog.json');

fs.mkdirSync(MEDIA_DIR, { recursive: true });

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

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, data: unknown) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

// Keep webhook token strictly in server memory (or process.env.WEBHOOK_TOKEN) — never inside a web-served directory
const WEBHOOK_TOKEN =
  process.env.WEBHOOK_TOKEN && process.env.WEBHOOK_TOKEN.trim().length >= 16
    ? process.env.WEBHOOK_TOKEN.trim()
    : `kv_wh_${crypto.randomBytes(16).toString('hex')}`;

// Serve ONLY the public uploaded images directory, never internal JSON queues
app.use('/uploads/media', express.static(MEDIA_DIR));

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
  const itemsSummary =
    mode === 'lead'
      ? `Đăng ký tư vấn (${selectedItem?.name || 'Sản phẩm'})`
      : `${selectedItem?.name || 'Gói sản phẩm'} x${qty}`;

  const event: PendingWebhookEvent = {
    id: `whpub_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
    kind: 'public_order',
    receivedAt: new Date().toISOString(),
    source: cleanSource,
    payload: {
      fullName: cleanName,
      phone: cleanPhone,
      orderCode,
      itemsSummary,
      amount: totalAmount,
      bankCode: catalog.bankCode,
      mode: mode === 'lead' ? 'lead' : 'order',
      notes: String(notes || '').trim().slice(0, 500),
    },
  };

  const queue = readJsonFile<PendingWebhookEvent[]>(WEBHOOK_QUEUE_FILE, []);
  writeJsonFile(WEBHOOK_QUEUE_FILE, [event, ...queue].slice(0, 120));

  res.status(201).json({
    ok: true,
    orderCode,
    itemsSummary,
    amount: totalAmount,
    bank: {
      bankCode: catalog.bankCode,
      accountNumber: catalog.accountNumber,
      accountName: catalog.accountName,
    },
  });
});

async function startServer() {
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

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KovaCRM server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
