import type { CannedSnippet, Language } from '../types';

const STORAGE_KEY = 'kovacrm_custom_snippets_v1';

export const BUILTIN_SNIPPETS: CannedSnippet[] = [
  {
    id: 'snp_price',
    title: 'Chào giá nhanh',
    category: 'greeting',
    bodyVi:
      'Chào anh/chị {{name}}, em gửi bảng giá ưu đãi tuần này cho mình tham khảo nhé! Đặt combo hôm nay bên em freeship tận nơi và tặng kèm ưu đãi thành viên ạ.',
    bodyEn:
      'Hi {{name}}, here is our special pricing for this week! Orders placed today qualify for free nationwide delivery and member perks.',
  },
  {
    id: 'snp_confirm',
    title: 'Xác nhận đơn & CK',
    category: 'order',
    bodyVi:
      'Dạ em xác nhận đơn hàng {{orderCode}} ({{amount}}) của anh/chị {{name}} đã lên hệ thống ạ. Bên em sẽ ưu tiên đóng gói giao sớm nhất cho mình nhé!',
    bodyEn:
      'Hi {{name}}, your order {{orderCode}} ({{amount}}) is confirmed! We are prioritizing packing and will dispatch shortly.',
  },
  {
    id: 'snp_ship',
    title: 'Báo đang giao hàng',
    category: 'shipping',
    bodyVi:
      'Anh/chị {{name}} ơi, đơn hàng {{orderCode}} đã bàn giao cho đơn vị vận chuyển rồi ạ. Anh/chị chú ý điện thoại giúp em để nhận hàng nhé, cần hỗ trợ cứ nhắn Zalo em ngay!',
    bodyEn:
      'Hi {{name}}, your order {{orderCode}} has just been handed to our courier! Please keep your phone handy for delivery updates.',
  },
  {
    id: 'snp_review',
    title: 'Xin đánh giá 5 sao',
    category: 'review',
    bodyVi:
      'Chào anh/chị {{name}}, mình dùng sản phẩm đơn {{orderCode}} thấy hài lòng không ạ? Nếu ưng ý anh/chị cho shop xin 1 dòng feedback để bên em tặng thêm voucher giảm 10% cho đơn kế tiếp nhé!',
    bodyEn:
      'Hi {{name}}, how are you enjoying your recent order {{orderCode}}? If you love it, we would be grateful for a quick review — plus a 10% thank-you voucher for your next order!',
  },
  {
    id: 'snp_portal',
    title: 'Gửi Thẻ Thành Viên',
    category: 'followup',
    bodyVi:
      'Chào {{name}}, em gửi link Thẻ Thành Viên riêng để anh/chị kiểm tra điểm thưởng, lịch sử đơn hàng và đặt lại nhanh trong 1 chạm nhé: {{portalUrl}}',
    bodyEn:
      'Hi {{name}}, here is your personal Member Portal link to check reward points, order history, and reorder in 1 tap: {{portalUrl}}',
  },
];

export function loadCannedSnippets(): CannedSnippet[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const custom: CannedSnippet[] = raw ? JSON.parse(raw) : [];
    return [...custom, ...BUILTIN_SNIPPETS];
  } catch {
    return BUILTIN_SNIPPETS;
  }
}

export function saveCustomSnippet(title: string, body: string, lang: Language): CannedSnippet[] {
  const newItem: CannedSnippet = {
    id: `cust_${Date.now().toString(36)}`,
    title: title.trim().slice(0, 60),
    category: 'followup',
    bodyVi: body.trim().slice(0, 600),
    bodyEn: body.trim().slice(0, 600),
    isCustom: true,
  };
  let existingCustom: CannedSnippet[] = [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) existingCustom = JSON.parse(raw);
  } catch {
    existingCustom = [];
  }
  const nextCustom = [newItem, ...existingCustom].slice(0, 30);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextCustom));
  } catch {
    // ignore storage quota
  }
  void lang;
  return [...nextCustom, ...BUILTIN_SNIPPETS];
}

export function deleteCustomSnippet(id: string): CannedSnippet[] {
  let existingCustom: CannedSnippet[] = [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) existingCustom = JSON.parse(raw);
  } catch {
    existingCustom = [];
  }
  const nextCustom = existingCustom.filter((x) => x.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextCustom));
  } catch {
    // ignore
  }
  return [...nextCustom, ...BUILTIN_SNIPPETS];
}

export function renderSnippetText(
  snippet: CannedSnippet,
  lang: Language,
  vars: {
    name?: string;
    phone?: string;
    orderCode?: string;
    amount?: string;
    portalUrl?: string;
  }
): string {
  const tpl = lang === 'vi' ? snippet.bodyVi : snippet.bodyEn;
  return tpl
    .replace(/\{\{name\}\}/g, vars.name || (lang === 'vi' ? 'quý khách' : 'there'))
    .replace(/\{\{phone\}\}/g, vars.phone || '')
    .replace(/\{\{orderCode\}\}/g, vars.orderCode || '#KV-NEW')
    .replace(/\{\{amount\}\}/g, vars.amount || '')
    .replace(/\{\{portalUrl\}\}/g, vars.portalUrl || window.location.origin);
}
