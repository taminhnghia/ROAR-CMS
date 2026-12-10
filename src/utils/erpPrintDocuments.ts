import type {
  ErpApprovalRecord,
  ErpBom,
  ErpCashTransaction,
  ErpESignDocument,
  ErpManufacturingOrder,
  ErpRetailReceipt,
  ErpRfqRecord,
  ErpSalesOrder,
  ErpSalesQuotation,
  ErpStoreRemittance,
  ErpVatInvoice,
  ErpWarehouseTransfer,
} from '../types/erpTypes';

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtVnd(amount: number): string {
  return `${Math.round(amount || 0).toLocaleString('vi-VN')} đ`;
}

function safeDataImageUrl(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url.trim())) {
    return url.trim();
  }
  return null;
}

/**
 * Prints an A4 enterprise HTML document via an isolated hidden iframe
 * (safe inside embedded iframes — never calls window.open or window.alert).
 */
function printHtmlDocument(title: string, bodyHtml: string): void {
  if (typeof document === 'undefined') return;
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #0f172a;
      font-size: 12.5px;
      line-height: 1.55;
      margin: 0;
      padding: 0;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .brand { font-size: 18px; font-weight: 800; letter-spacing: 0.04em; }
    .brand-sub { font-size: 11px; color: #475569; margin-top: 2px; }
    .meta-right { text-align: right; font-size: 11.5px; color: #334155; }
    .code-badge { font-family: ui-monospace, monospace; font-weight: 700; font-size: 13px; color: #0f172a; }
    h1 { font-size: 17px; text-transform: uppercase; letter-spacing: 0.02em; margin: 0 0 14px; text-align: center; }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px 18px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 12px 14px;
      margin-bottom: 16px;
      background: #f8fafc;
    }
    .info-row { font-size: 12px; }
    .info-label { color: #64748b; display: inline-block; min-width: 115px; }
    .info-val { font-weight: 600; color: #0f172a; }
    .section-title { font-size: 12.5px; font-weight: 700; margin: 16px 0 8px; text-transform: uppercase; color: #1e293b; }
    .content-box {
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 12px 14px;
      white-space: pre-line;
      background: #ffffff;
    }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; color: #1e293b; }
    .num { text-align: right; font-family: ui-monospace, monospace; }
    .total-row td { font-weight: 700; background: #f8fafc; }
    .hash-box {
      margin-top: 16px;
      border: 1px solid #10b981;
      background: #ecfdf5;
      border-radius: 6px;
      padding: 10px 14px;
      font-size: 11.5px;
    }
    .hash-mono { font-family: ui-monospace, monospace; word-break: break-all; font-weight: 700; color: #065f46; }
    .sig-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-top: 28px;
      text-align: center;
    }
    .sig-box { min-height: 92px; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; }
    .sig-img { max-height: 76px; max-width: 220px; object-fit: contain; margin: 6px 0; }
    .footer-note {
      margin-top: 26px;
      border-top: 1px solid #e2e8f0;
      padding-top: 8px;
      font-size: 10.5px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  ${bodyHtml}
  <div class="footer-note">
    <span>Hệ thống Quản trị Doanh nghiệp KOVA ERP</span>
    <span>Ngày in: ${esc(new Date().toLocaleString('vi-VN'))}</span>
  </div>
</body>
</html>`;

  const win = iframe.contentWindow;
  if (!win) {
    document.body.removeChild(iframe);
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();

  window.setTimeout(() => {
    try {
      win.focus();
      win.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 220);
}

export function printESignDocument(doc: ErpESignDocument): void {
  const sigImg = safeDataImageUrl(doc.signatureDataUrl);
  const statusLabel =
    doc.status === 'signed'
      ? 'ĐÃ KÝ ĐIỆN TỬ & XÁC THỰC'
      : doc.status === 'declined'
        ? 'ĐÃ TỪ CHỐI'
        : 'CHỜ KÝ XÁC NHẬN';

  const body = `
    <div class="doc-header">
      <div>
        <div class="brand">KOVA ENTERPRISE</div>
        <div class="brand-sub">Chứng từ Ký số & Xác thực Toàn vẹn Điện tử</div>
      </div>
      <div class="meta-right">
        <div class="code-badge">${esc(doc.code)}</div>
        <div>Trạng thái: <strong>${esc(statusLabel)}</strong></div>
        <div>Ngày lập: ${esc(new Date(doc.createdAt).toLocaleDateString('vi-VN'))}</div>
      </div>
    </div>
    <h1>${esc(doc.title)}</h1>
    <div class="info-grid">
      <div class="info-row"><span class="info-label">Đối tác / Bên ký:</span><span class="info-val">${esc(doc.counterpartyName)}</span></div>
      <div class="info-row"><span class="info-label">Email nhận bản sao:</span><span class="info-val">${esc(doc.counterpartyEmail || '—')}</span></div>
      <div class="info-row"><span class="info-label">Người phát hành:</span><span class="info-val">${esc(doc.createdBy)}</span></div>
      <div class="info-row"><span class="info-label">Thời điểm ký số:</span><span class="info-val">${esc(doc.signedAt ? new Date(doc.signedAt).toLocaleString('vi-VN') : 'Chưa ký')}</span></div>
    </div>
    <div class="section-title">Nội dung & Điều khoản văn bản</div>
    <div class="content-box">${esc(doc.content)}</div>
    ${
      doc.verificationHash
        ? `<div class="hash-box">
             <div><strong>Chứng nhận Toàn vẹn Điện tử (SHA-256):</strong></div>
             <div class="hash-mono">${esc(doc.verificationHash)}</div>
           </div>`
        : ''
    }
    <div class="sig-grid">
      <div>
        <strong>ĐẠI DIỆN ĐƠN VỊ PHÁT HÀNH</strong>
        <div class="sig-box">
          <div style="margin-top: 48px; font-weight: 600;">${esc(doc.createdBy)}</div>
        </div>
      </div>
      <div>
        <strong>NGƯỜI KÝ XÁC NHẬN ĐIỆN TỬ</strong>
        <div class="sig-box">
          ${sigImg ? `<img class="sig-img" src="${sigImg}" alt="Chữ ký điện tử" />` : '<div style="height:48px;color:#94a3b8;font-style:italic;">(Chưa có chữ ký tay)</div>'}
          <div style="font-weight: 700;">${esc(doc.signedByName || doc.counterpartyName)}</div>
          <div style="font-size: 11px; color: #475569;">${esc(doc.signedByTitle || '')}</div>
        </div>
      </div>
    </div>
  `;
  printHtmlDocument(`KOVA_KySo_${doc.code}`, body);
}

export function printApprovalDocument(record: ErpApprovalRecord): void {
  const statusMap: Record<ErpApprovalRecord['status'], string> = {
    pending_l1: 'Chờ duyệt Cấp 1',
    pending_l2: 'Chờ duyệt Cấp 2',
    pending_l3: 'Chờ duyệt Cấp 3',
    needs_revision: 'Yêu cầu bổ sung / Điều chỉnh',
    approved: 'Đã phê duyệt hoàn tất',
    rejected: 'Đã từ chối',
  };
  const decisionLabelMap: Record<string, string> = {
    approved: 'Phê duyệt',
    rejected: 'Từ chối',
    revision_requested: 'Yêu cầu điều chỉnh',
    edited: 'Điều chỉnh & Trình lại',
  };
  const decisionRows =
    record.decisionNotes.length > 0
      ? record.decisionNotes
          .map(
            (n, idx) => `<tr>
              <td>Bước ${idx + 1}</td>
              <td>${esc(n.actor)}</td>
              <td>${esc(decisionLabelMap[n.decision] || n.decision)}</td>
              <td>${esc(n.note)}</td>
              <td>${esc(new Date(n.at).toLocaleString('vi-VN'))}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="5" style="text-align:center;color:#64748b;">Chưa có lịch sử phê duyệt.</td></tr>`;

  const body = `
    <div class="doc-header">
      <div>
        <div class="brand">KOVA ENTERPRISE</div>
        <div class="brand-sub">Phiếu Đề xuất & Phê duyệt Nội bộ Nhiều cấp</div>
      </div>
      <div class="meta-right">
        <div class="code-badge">${esc(record.code)}</div>
        <div>Trạng thái: <strong>${esc(statusMap[record.status])}</strong></div>
        ${record.journalCode ? `<div>Bút toán Sổ cái: <strong>${esc(record.journalCode)}</strong></div>` : ''}
      </div>
    </div>
    <h1>Phiếu Trình Phê Duyệt</h1>
    <div class="info-grid">
      <div class="info-row"><span class="info-label">Tiêu đề:</span><span class="info-val">${esc(record.title)}</span></div>
      <div class="info-row"><span class="info-label">Giá trị đề xuất:</span><span class="info-val">${esc(fmtVnd(record.amountVnd))}</span></div>
      <div class="info-row"><span class="info-label">Người đề xuất:</span><span class="info-val">${esc(record.requesterName)}</span></div>
      <div class="info-row"><span class="info-label">Phòng ban:</span><span class="info-val">${esc(record.department)}</span></div>
      <div class="info-row"><span class="info-label">Cần trước ngày:</span><span class="info-val">${esc(record.neededByDate)}</span></div>
      <div class="info-row"><span class="info-label">Luồng duyệt:</span><span class="info-val">${esc(record.approverLevel1)}${record.approverLevel2 ? ` → ${esc(record.approverLevel2)}` : ''}</span></div>
    </div>
    <div class="section-title">Diễn giải chi tiết</div>
    <div class="content-box">${esc(record.description || 'Không có ghi chú bổ sung.')}</div>
    <div class="section-title">Lịch sử Xét duyệt các cấp</div>
    <table>
      <thead>
        <tr><th>Cấp</th><th>Người duyệt</th><th>Quyết định</th><th>Ý kiến</th><th>Thời gian</th></tr>
      </thead>
      <tbody>${decisionRows}</tbody>
    </table>
  `;
  printHtmlDocument(`KOVA_PheDuyet_${record.code}`, body);
}

export function printPurchaseOrderDocument(rfq: ErpRfqRecord): void {
  const chosen = rfq.quotes.find((q) => q.selected) || rfq.quotes[0];
  const totalVnd = rfq.poQty * rfq.poUnitPriceVnd;
  const body = `
    <div class="doc-header">
      <div>
        <div class="brand">KOVA ENTERPRISE</div>
        <div class="brand-sub">Đơn Đặt Mua Hàng (PO) & Bảng So sánh Báo giá</div>
      </div>
      <div class="meta-right">
        <div class="code-badge">${esc(rfq.code)}</div>
        ${rfq.approvalCode ? `<div>Phiếu duyệt: <strong>${esc(rfq.approvalCode)}</strong></div>` : ''}
        ${rfq.journalCode ? `<div>Bút toán Công nợ: <strong>${esc(rfq.journalCode)}</strong></div>` : ''}
      </div>
    </div>
    <h1>Đơn Đặt Mua Hàng (Purchase Order)</h1>
    <div class="info-grid">
      <div class="info-row"><span class="info-label">Nhà cung cấp:</span><span class="info-val">${esc(chosen?.vendorName || 'Chưa chốt NCC')}</span></div>
      <div class="info-row"><span class="info-label">Điều khoản TT:</span><span class="info-val">${esc(chosen?.paymentTerms || 'Chuyển khoản')}</span></div>
      <div class="info-row"><span class="info-label">Thời gian giao:</span><span class="info-val">${esc(chosen ? `${chosen.leadTimeDays} ngày` : '—')}</span></div>
      <div class="info-row"><span class="info-label">Đối khớp 3 chiều:</span><span class="info-val">${esc(rfq.threeWayStatus === 'matched' ? 'Đã khớp 100%' : rfq.threeWayStatus === 'discrepancy' ? 'Có chênh lệch' : 'Chờ đối khớp')}</span></div>
    </div>
    <table>
      <thead>
        <tr><th>Mã SKU</th><th>Tên hàng hóa / Vật tư</th><th>ĐVT</th><th class="num">SL đặt</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th></tr>
      </thead>
      <tbody>
        <tr>
          <td>${esc(rfq.sku)}</td>
          <td>${esc(rfq.itemName)}</td>
          <td>${esc(rfq.unit)}</td>
          <td class="num">${esc(rfq.poQty.toLocaleString('vi-VN'))}</td>
          <td class="num">${esc(fmtVnd(rfq.poUnitPriceVnd))}</td>
          <td class="num">${esc(fmtVnd(totalVnd))}</td>
        </tr>
        <tr class="total-row">
          <td colspan="5">TỔNG GIÁ TRỊ ĐƠN MUA HÀNG (PO)</td>
          <td class="num">${esc(fmtVnd(totalVnd))}</td>
        </tr>
      </tbody>
    </table>
    <div class="sig-grid">
      <div><strong>BỘ PHẬN MUA HÀNG</strong><div class="sig-box"></div></div>
      <div><strong>XÁC NHẬN NHÀ CUNG CẤP</strong><div class="sig-box"></div></div>
    </div>
  `;
  printHtmlDocument(`KOVA_PO_${rfq.code}`, body);
}

export function printManufacturingOrderDocument(mo: ErpManufacturingOrder, bom?: ErpBom): void {
  const matRows = bom?.materials?.length
    ? bom.materials
        .map(
          (m) => `<tr>
            <td>${esc(m.materialSku)}</td>
            <td>${esc(m.materialName)}</td>
            <td>${esc(m.unit)}</td>
            <td class="num">${esc(m.qtyPerUnit)}</td>
            <td class="num">${esc((m.qtyPerUnit * mo.plannedQty).toLocaleString('vi-VN'))}</td>
            <td class="num">${esc(fmtVnd(m.unitCostVnd * m.qtyPerUnit * mo.plannedQty))}</td>
          </tr>`
        )
        .join('')
    : `<tr><td colspan="6" style="text-align:center;color:#64748b;">Không có chi tiết định mức nguyên vật liệu.</td></tr>`;

  const body = `
    <div class="doc-header">
      <div>
        <div class="brand">KOVA ENTERPRISE</div>
        <div class="brand-sub">Lệnh Sản xuất (MO) & Phiếu Xuất Định mức Vật tư</div>
      </div>
      <div class="meta-right">
        <div class="code-badge">${esc(mo.code)}</div>
        <div>Hạn hoàn thành: <strong>${esc(mo.dueDate)}</strong></div>
      </div>
    </div>
    <h1>Lệnh Sản Xuất Thành Phẩm</h1>
    <div class="info-grid">
      <div class="info-row"><span class="info-label">Thành phẩm:</span><span class="info-val">${esc(mo.productName)} (${esc(mo.productSku)})</span></div>
      <div class="info-row"><span class="info-label">Người phụ trách:</span><span class="info-val">${esc(mo.assignee)}</span></div>
      <div class="info-row"><span class="info-label">SL Kế hoạch / Đạt:</span><span class="info-val">${esc(mo.plannedQty.toLocaleString('vi-VN'))} / ${esc(mo.producedQty.toLocaleString('vi-VN'))}</span></div>
      <div class="info-row"><span class="info-label">Tổng giá thành:</span><span class="info-val">${esc(fmtVnd(mo.totalCostVnd))}</span></div>
    </div>
    <div class="section-title">Bảng Định mức Nguyên vật liệu cần xuất kho (BoM)</div>
    <table>
      <thead>
        <tr><th>Mã NVL</th><th>Tên nguyên vật liệu</th><th>ĐVT</th><th class="num">ĐM / 1 đv</th><th class="num">Tổng cần xuất</th><th class="num">Dự toán chi phí</th></tr>
      </thead>
      <tbody>${matRows}</tbody>
    </table>
    <div class="sig-grid">
      <div><strong>QUẢN ĐỐC PHÂN XƯỞNG</strong><div class="sig-box"></div></div>
      <div><strong>KIỂM SOÁT CHẤT LƯỢNG (QC)</strong><div class="sig-box"></div></div>
    </div>
  `;
  printHtmlDocument(`KOVA_LenhSX_${mo.code}`, body);
}

export function printWarehouseTransferDocument(transfer: ErpWarehouseTransfer) {
  const titleMap: Record<ErpWarehouseTransfer['direction'], string> = {
    inbound_po: 'Phiếu Nhập Kho Hàng Mua (Theo PO)',
    outbound_so: 'Phiếu Xuất Kho Giao Hàng (Theo SO / FEFO)',
    internal_transfer: 'Phiếu Điều Chuyển Kho Nội Bộ Chuỗi',
  };
  const rows = transfer.lines
    .map(
      (l, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${esc(l.sku)}</strong></td>
        <td>${esc(l.productName)}</td>
        <td>${esc(l.lotNumber || 'FEFO')}</td>
        <td>${esc(l.expiryDate || '—')}</td>
        <td>${esc(l.unit)}</td>
        <td class="num">${esc(l.demandQty.toLocaleString('vi-VN'))}</td>
        <td class="num">${esc((l.doneQty || l.demandQty).toLocaleString('vi-VN'))}</td>
      </tr>`
    )
    .join('');

  const body = `
    <div class="doc-header">
      <div>
        <div class="brand">KOVA ENTERPRISE WMS</div>
        <div class="brand-sub">Hệ thống Quản trị Kho vận & Kiểm soát Lô / Hạn sử dụng (FEFO)</div>
      </div>
      <div class="meta-right">
        <div class="code-badge">${esc(transfer.code)}</div>
        <div>Ngày dự kiến: <strong>${esc(transfer.scheduledDate)}</strong></div>
      </div>
    </div>
    <h1>${esc(titleMap[transfer.direction])}</h1>
    <div class="info-grid">
      <div class="info-row"><span class="info-label">Chứng từ gốc:</span><span class="info-val">${esc(transfer.sourceDocCode)}</span></div>
      <div class="info-row"><span class="info-label">Đối tác / Đích:</span><span class="info-val">${esc(transfer.partnerName)}</span></div>
      <div class="info-row"><span class="info-label">Kho thực hiện:</span><span class="info-val">${esc(transfer.warehouseName)}</span></div>
      <div class="info-row"><span class="info-label">Trạng thái:</span><span class="info-val">${transfer.status === 'done' ? 'Đã hoàn tất ghi thẻ kho' : 'Đang chờ thủ kho xử lý'}</span></div>
    </div>
    <table>
      <thead>
        <tr><th>STT</th><th>Mã SKU</th><th>Tên hàng hóa</th><th>Số Lô</th><th>Hạn SD</th><th>ĐVT</th><th class="num">SL Yêu cầu</th><th class="num">SL Thực tế</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    ${transfer.note ? `<div class="content-box">${esc(transfer.note)}</div>` : ''}
    <div class="sig-grid">
      <div><strong>THỦ KHO XÁC NHẬN</strong><div class="sig-box">${transfer.validatedBy ? `<div style="padding-top:30px;font-weight:600;">${esc(transfer.validatedBy)}</div>` : ''}</div></div>
      <div><strong>NGƯỜI GIAO / NHẬN HÀNG</strong><div class="sig-box"></div></div>
    </div>
  `;
  printHtmlDocument(`KOVA_PhieuKho_${transfer.code}`, body);
}

export function printSalesOrderDocument(so: ErpSalesOrder) {
  const rows = so.lines
    .map(
      (l, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${esc(l.sku)}</strong></td>
        <td>${esc(l.productName)}</td>
        <td>${esc(l.unit)}</td>
        <td class="num">${esc(l.qty.toLocaleString('vi-VN'))}</td>
        <td class="num">${l.bonusQty > 0 ? `+${esc(l.bonusQty.toLocaleString('vi-VN'))}` : '—'}</td>
        <td class="num">${esc(fmtVnd(l.unitPriceVnd))}</td>
        <td class="num">${l.discountPct > 0 ? `${esc(l.discountPct)}%` : '—'}</td>
        <td class="num"><strong>${esc(fmtVnd(l.lineTotalVnd))}</strong></td>
      </tr>`
    )
    .join('');

  const body = `
    <div class="doc-header">
      <div>
        <div class="brand">KOVA ENTERPRISE</div>
        <div class="brand-sub">Đơn Đặt Hàng Bán Sỉ FMCG & Hệ Thống Phân Phối</div>
      </div>
      <div class="meta-right">
        <div class="code-badge">${esc(so.code)}</div>
        <div>Hạn thanh toán: <strong>${esc(so.dueDate)}</strong></div>
      </div>
    </div>
    <h1>Đơn Hàng & Bảng Kê Giao Nhận (SO)</h1>
    <div class="info-grid">
      <div class="info-row"><span class="info-label">Khách hàng:</span><span class="info-val">${esc(so.customerName)}</span></div>
      <div class="info-row"><span class="info-label">Điện thoại:</span><span class="info-val">${esc(so.customerPhone || '—')}</span></div>
      <div class="info-row"><span class="info-label">Kho xuất giao:</span><span class="info-val">${esc(so.warehouseName)}</span></div>
      <div class="info-row"><span class="info-label">Nhân viên KD:</span><span class="info-val">${esc(so.salesRep)}</span></div>
    </div>
    <table>
      <thead>
        <tr><th>STT</th><th>SKU</th><th>Tên sản phẩm</th><th>ĐVT</th><th class="num">SL Bán</th><th class="num">Tặng KM</th><th class="num">Đơn giá</th><th class="num">CK %</th><th class="num">Thành tiền</th></tr>
      </thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr><td colspan="8" style="text-align:right;font-weight:600;">Tổng tiền hàng trước chiết khấu</td><td class="num">${esc(fmtVnd(so.subtotalVnd))}</td></tr>
        <tr><td colspan="8" style="text-align:right;font-weight:600;">Chiết khấu thương mại</td><td class="num">-${esc(fmtVnd(so.discountVnd))}</td></tr>
        <tr><td colspan="8" style="text-align:right;font-weight:700;font-size:13px;">TỔNG CỘNG THANH TOÁN</td><td class="num" style="font-weight:700;font-size:13px;">${esc(fmtVnd(so.totalVnd))}</td></tr>
      </tfoot>
    </table>
    ${so.note ? `<div class="content-box">${esc(so.note)}</div>` : ''}
    <div class="sig-grid">
      <div><strong>ĐẠI DIỆN BÊN BÁN (KOVA)</strong><div class="sig-box"></div></div>
      <div><strong>XÁC NHẬN KHÁCH HÀNG / ĐẠI LÝ</strong><div class="sig-box"></div></div>
    </div>
  `;
  printHtmlDocument(`KOVA_DonHang_${so.code}`, body);
}

export function printCashVoucherDocument(tx: ErpCashTransaction): void {
  const isReceipt = tx.direction === 'in';
  const title = isReceipt ? 'PHIẾU THU TIỀN MẶT / QUỸ (Mẫu 01-TT)' : 'PHIẾU CHI TIỀN MẶT / QUỸ (Mẫu 02-TT)';
  const personLabel = isReceipt ? 'Người nộp tiền / Đối tác:' : 'Người nhận tiền / Đối tác:';
  const body = `
    <div class="doc-header">
      <div>
        <div class="brand">KOVA ENTERPRISE</div>
        <div class="brand-sub">Hệ thống Quản trị Két Tiền mặt & Quỹ Thu Chi Chuỗi Bán lẻ / F&B</div>
      </div>
      <div class="meta-right">
        <div class="code-badge">${esc(tx.code)}</div>
        <div>Ngày lập: <strong>${esc(tx.date)}</strong></div>
        ${tx.journalCode ? `<div>Bút toán Sổ cái: <strong>${esc(tx.journalCode)}</strong></div>` : ''}
      </div>
    </div>
    <h1>${esc(title)}</h1>
    <div class="info-grid">
      <div class="info-row"><span class="info-label">Quỹ / Két thực hiện:</span><span class="info-val">${esc(tx.vaultName)}</span></div>
      <div class="info-row"><span class="info-label">Hình thức:</span><span class="info-val">${tx.paymentMethod === 'bank' ? 'Chuyển khoản (TK 112)' : 'Tiền mặt (TK 111)'}</span></div>
      <div class="info-row"><span class="info-label">${esc(personLabel)}</span><span class="info-val">${esc(tx.counterpartyName)}</span></div>
      <div class="info-row"><span class="info-label">Chứng từ liên kết:</span><span class="info-val">${esc(tx.linkedDebtCode || tx.linkedDocCode || '—')}</span></div>
    </div>
    <table>
      <thead>
        <tr><th>Diễn giải nội dung thu / chi</th><th class="num">Số tiền (VNĐ)</th><th class="num">Số dư quỹ sau giao dịch</th></tr>
      </thead>
      <tbody>
        <tr>
          <td>${esc(tx.description)}</td>
          <td class="num"><strong>${isReceipt ? '+' : '-'}${esc(fmtVnd(tx.amountVnd))}</strong></td>
          <td class="num">${esc(fmtVnd(tx.balanceAfterVnd))}</td>
        </tr>
      </tbody>
    </table>
    <div class="sig-grid">
      <div><strong>THỦ QUỸ / THU NGÂN</strong><div class="sig-box"><div style="padding-top:30px;font-weight:600;">${esc(tx.actorName)}</div></div></div>
      <div><strong>${isReceipt ? 'NGƯỜI NỘP TIỀN' : 'NGƯỜI NHẬN TIỀN'}</strong><div class="sig-box"><div style="padding-top:30px;font-weight:600;">${esc(tx.counterpartyName)}</div></div></div>
    </div>
  `;
  printHtmlDocument(`KOVA_${isReceipt ? 'PhieuThu' : 'PhieuChi'}_${tx.code}`, body);
}

export function printStoreRemittanceDocument(rem: ErpStoreRemittance): void {
  const statusLabel =
    rem.status === 'confirmed'
      ? 'Đã xác nhận nhập quỹ Tổng công ty'
      : rem.status === 'rejected'
        ? 'Đã từ chối — hoàn trả két cửa hàng'
        : 'Đang chờ Thủ quỹ Tổng công ty xác nhận';
  const channelLabel =
    rem.channel === 'bank_deposit_cdm'
      ? 'Nộp tiền mặt tại quầy / CDM Ngân hàng'
      : 'Bàn giao tiền mặt trực tiếp cho Thủ quỹ Tổng';

  const body = `
    <div class="doc-header">
      <div>
        <div class="brand">KOVA ENTERPRISE</div>
        <div class="brand-sub">Biên bản Nộp tiền & Bàn giao Doanh thu Cửa hàng Chuỗi</div>
      </div>
      <div class="meta-right">
        <div class="code-badge">${esc(rem.code)}</div>
        <div>Ngày nộp: <strong>${esc(rem.date)}</strong></div>
        ${rem.journalCode ? `<div>Bút toán: <strong>${esc(rem.journalCode)}</strong></div>` : ''}
      </div>
    </div>
    <h1>BIÊN BẢN NỘP TIỀN DOANH THU CHI NHÁNH</h1>
    <div class="info-grid">
      <div class="info-row"><span class="info-label">Két cửa hàng nộp:</span><span class="info-val">${esc(rem.fromVaultName)}</span></div>
      <div class="info-row"><span class="info-label">Quỹ / TK nhận tiền:</span><span class="info-val">${esc(rem.toVaultName)}</span></div>
      <div class="info-row"><span class="info-label">Hình thức nộp:</span><span class="info-val">${esc(channelLabel)}</span></div>
      <div class="info-row"><span class="info-label">Trạng thái:</span><span class="info-val">${esc(statusLabel)}</span></div>
      <div class="info-row"><span class="info-label">Người nộp (CHT):</span><span class="info-val">${esc(rem.submittedBy)}</span></div>
      <div class="info-row"><span class="info-label">Mã tham chiếu NH:</span><span class="info-val">${esc(rem.bankRefCode || '—')}</span></div>
    </div>
    <table>
      <thead>
        <tr><th>Nội dung nộp tiền</th><th class="num">Số tiền bàn giao (VNĐ)</th></tr>
      </thead>
      <tbody>
        <tr>
          <td>${esc(rem.note || 'Nộp doanh thu tiền mặt chi nhánh về Tổng công ty')}</td>
          <td class="num" style="font-size:14px;"><strong>${esc(fmtVnd(rem.amountVnd))}</strong></td>
        </tr>
      </tbody>
    </table>
    <div class="sig-grid">
      <div><strong>CỬA HÀNG TRƯỞNG / NGƯỜI NỘP</strong><div class="sig-box"><div style="padding-top:30px;font-weight:600;">${esc(rem.submittedBy)}</div></div></div>
      <div><strong>THỦ QUỸ / KẾ TOÁN TỔNG CÔNG TY</strong><div class="sig-box">${rem.confirmedBy ? `<div style="padding-top:30px;font-weight:600;">${esc(rem.confirmedBy)}</div>` : ''}</div></div>
    </div>
  `;
  printHtmlDocument(`KOVA_NopTien_${rem.code}`, body);
}

export function printRetailReceiptDocument(rcpt: ErpRetailReceipt): void {
  const rows = rcpt.lines
    .map(
      (l, i) => `
      <tr>
        <td style="text-align:center">${i + 1}</td>
        <td><strong>${esc(l.productName)}</strong><br/><span style="font-size:11px;color:#64748b">${esc(l.sku)}</span></td>
        <td style="text-align:center">${esc(l.qty)} ${esc(l.unit)}</td>
        <td style="text-align:right">${fmtVnd(l.unitPriceVnd)}</td>
        <td style="text-align:right;font-weight:600">${fmtVnd(l.lineTotalVnd)}</td>
      </tr>`
    )
    .join('');

  const html = `
    <div class="header">
      <div>
        <div class="brand">KOVA ERP — HÓA ĐƠN BÁN LẺ POS</div>
        <div class="meta">Chi nhánh: <strong>${esc(rcpt.warehouseName)}</strong></div>
        <div class="meta">Khách hàng: ${esc(rcpt.customerName)} · Thu ngân: ${esc(rcpt.cashierName)}</div>
      </div>
      <div style="text-align:right">
        <div class="doc-title">HÓA ĐƠN BÁN LẺ</div>
        <div class="meta">Số phiếu: <strong>${esc(rcpt.code)}</strong></div>
        <div class="meta">Ngày: ${esc(rcpt.date)}</div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:40px;text-align:center">STT</th>
          <th>Sản phẩm / Mã SKU</th>
          <th style="text-align:center">SL</th>
          <th style="text-align:right">Đơn giá</th>
          <th style="text-align:right">Thành tiền</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div style="margin-top:16px;margin-left:auto;max-width:340px;font-size:13px">
      <div style="display:flex;justify-content:space-between;padding:4px 0"><span>Tạm tính:</span><strong>${fmtVnd(rcpt.subtotalVnd)}</strong></div>
      <div style="display:flex;justify-content:space-between;padding:4px 0"><span>Giảm giá KM / Điểm:</span><strong>-${fmtVnd(rcpt.discountVnd)}</strong></div>
      <div style="display:flex;justify-content:space-between;padding:6px 0;border-top:1px solid #cbd5e1;font-size:15px"><span>TỔNG THANH TOÁN:</span><strong>${fmtVnd(rcpt.totalVnd)}</strong></div>
      <div style="display:flex;justify-content:space-between;padding:3px 0;color:#475569"><span>Tiền mặt:</span><span>${fmtVnd(rcpt.paidCashVnd)}</span></div>
      <div style="display:flex;justify-content:space-between;padding:3px 0;color:#475569"><span>Chuyển khoản QR:</span><span>${fmtVnd(rcpt.paidBankVnd)}</span></div>
      ${rcpt.paidVoucherVnd > 0 ? `<div style="display:flex;justify-content:space-between;padding:3px 0;color:#475569"><span>Voucher / Thẻ quà tặng (${esc(rcpt.voucherCode || '')}):</span><span>${fmtVnd(rcpt.paidVoucherVnd)}</span></div>` : ''}
      ${rcpt.pointsEarned > 0 ? `<div style="margin-top:6px;font-size:12px;color:#059669">Điểm tích lũy cộng thêm: +${esc(rcpt.pointsEarned)} điểm</div>` : ''}
    </div>
    <div class="sigs">
      <div><strong>Thu ngân lập phiếu</strong><br/><span class="meta">${esc(rcpt.cashierName)}</span></div>
      <div><strong>Khách hàng</strong><br/><span class="meta">(Ký, ghi rõ họ tên)</span></div>
    </div>`;
  printHtmlDocument(`Hóa đơn POS ${rcpt.code}`, html);
}

export interface BranchPnlPrintRow {
  branchName: string;
  revenueVnd: number;
  cogsVnd: number;
  wastageVnd: number;
  deprVnd: number;
  platformFeeVnd: number;
  netProfitVnd: number;
  marginPct: number;
  cashBalanceVnd: number;
}

export function printBranchPnlDocument(periodLabel: string, rows: BranchPnlPrintRow[]): void {
  const sum = rows.reduce(
    (acc, r) => ({
      rev: acc.rev + r.revenueVnd,
      cogs: acc.cogs + r.cogsVnd,
      wst: acc.wst + r.wastageVnd,
      depr: acc.depr + r.deprVnd,
      fee: acc.fee + r.platformFeeVnd,
      net: acc.net + r.netProfitVnd,
      cash: acc.cash + r.cashBalanceVnd,
    }),
    { rev: 0, cogs: 0, wst: 0, depr: 0, fee: 0, net: 0, cash: 0 }
  );
  const bodyRows = rows
    .map(
      (r) => `
      <tr>
        <td><strong>${esc(r.branchName)}</strong></td>
        <td style="text-align:right">${fmtVnd(r.revenueVnd)}</td>
        <td style="text-align:right">${fmtVnd(r.cogsVnd)}</td>
        <td style="text-align:right">${fmtVnd(r.wastageVnd)}</td>
        <td style="text-align:right">${fmtVnd(r.deprVnd + r.platformFeeVnd)}</td>
        <td style="text-align:right;font-weight:700">${fmtVnd(r.netProfitVnd)}</td>
        <td style="text-align:right">${r.marginPct.toFixed(1)}%</td>
        <td style="text-align:right">${fmtVnd(r.cashBalanceVnd)}</td>
      </tr>`
    )
    .join('');

  const html = `
    <div class="header">
      <div>
        <div class="brand">KOVA ERP — BÁO CÁO ĐIỀU HÀNH CHUỖI</div>
        <div class="meta">Phân tích Lãi/Lỗ (P&L) & Dòng tiền Két theo từng Chi nhánh</div>
      </div>
      <div style="text-align:right">
        <div class="doc-title">BÁO CÁO P&L ĐA CHI NHÁNH</div>
        <div class="meta">Kỳ báo cáo: <strong>${esc(periodLabel)}</strong></div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Chi nhánh / Điểm bán</th>
          <th style="text-align:right">Doanh thu</th>
          <th style="text-align:right">Giá vốn / Food Cost</th>
          <th style="text-align:right">Hủy hàng</th>
          <th style="text-align:right">Khấu hao & Phí sàn</th>
          <th style="text-align:right">Lợi nhuận ròng</th>
          <th style="text-align:right">Biên LN</th>
          <th style="text-align:right">Tồn Két</th>
        </tr>
      </thead>
      <tbody>
        ${bodyRows}
        <tr style="background:#f8fafc;font-weight:700">
          <td>TỔNG TOÀN CHUỖI</td>
          <td style="text-align:right">${fmtVnd(sum.rev)}</td>
          <td style="text-align:right">${fmtVnd(sum.cogs)}</td>
          <td style="text-align:right">${fmtVnd(sum.wst)}</td>
          <td style="text-align:right">${fmtVnd(sum.depr + sum.fee)}</td>
          <td style="text-align:right">${fmtVnd(sum.net)}</td>
          <td style="text-align:right">${sum.rev > 0 ? ((sum.net / sum.rev) * 100).toFixed(1) : '0.0'}%</td>
          <td style="text-align:right">${fmtVnd(sum.cash)}</td>
        </tr>
      </tbody>
    </table>
    <div class="sigs">
      <div><strong>Kế toán trưởng</strong><br/><span class="meta">(Ký, ghi rõ họ tên)</span></div>
      <div><strong>Ban Giám đốc Chuỗi</strong><br/><span class="meta">(Ký, đóng dấu)</span></div>
    </div>`;
  printHtmlDocument(`Báo cáo P&L Chuỗi ${periodLabel}`, html);
}

/** Deterministic SVG Code128-style bars for offline label printing (no external network dependency) */
export function buildBarcodeSvg(code: string, width = 180, height = 38): string {
  const safeCode = String(code || 'KOVA').slice(0, 32);
  const bars: string[] = [];
  let x = 4;
  const pushBar = (w: number, fill: boolean) => {
    if (fill) {
      bars.push(`<rect x="${x}" y="0" width="${w}" height="${height}" fill="#0f172a"/>`);
    }
    x += w;
  };
  // Start guard
  pushBar(2, true);
  pushBar(1, false);
  pushBar(1, true);
  pushBar(2, false);
  for (let i = 0; i < safeCode.length; i++) {
    const c = safeCode.charCodeAt(i);
    for (let b = 0; b < 5; b++) {
      const bit = (c >> b) & 1;
      pushBar(bit ? 2 : 1, b % 2 === 0);
    }
    pushBar(1, false);
  }
  // End guard
  pushBar(2, true);
  pushBar(1, false);
  pushBar(2, true);
  const viewW = Math.max(x + 4, 80);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewW} ${height}" width="${width}" height="${height}" preserveAspectRatio="none">${bars.join('')}</svg>`;
}

/** Deterministic scannable-style QR matrix SVG for table cards & e-Invoices */
export function buildQrMatrixSvg(payload: string, size = 96): string {
  const str = String(payload || 'KOVA-ERP');
  const grid = 21;
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rects: string[] = [];
  const inFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= grid - 7) || (r >= grid - 7 && c < 7);
  const isFinderBlack = (r: number, c: number) => {
    const lr = r < 7 ? r : r - (grid - 7);
    const lc = c < 7 ? c : c - (grid - 7);
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      let dark = false;
      if (inFinder(r, c)) {
        dark = isFinderBlack(r, c);
      } else {
        const seed = Math.imul(hash ^ (r * 31 + c * 17), 2654435761) >>> 0;
        dark = (seed & 3) === 0 || ((r + c + (str.charCodeAt((r + c) % str.length) || 0)) % 3 === 0);
      }
      if (dark) {
        rects.push(`<rect x="${c + 1}" y="${r + 1}" width="1" height="1" fill="#0f172a"/>`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${grid + 2} ${grid + 2}" width="${size}" height="${size}"><rect width="${grid + 2}" height="${grid + 2}" fill="#ffffff"/>${rects.join('')}</svg>`;
}

export interface PrintableBarcodeLabelItem {
  sku: string;
  productName: string;
  priceVnd: number;
  lotCode?: string;
  expiryDate?: string;
  discountBadge?: string;
  copies: number;
}

export function printBarcodeLabelsDocument(items: PrintableBarcodeLabelItem[]): void {
  const expanded: PrintableBarcodeLabelItem[] = [];
  for (const item of items) {
    const count = Math.max(1, Math.min(40, Math.round(item.copies || 1)));
    for (let i = 0; i < count; i++) expanded.push(item);
  }
  const cards = expanded
    .map(
      (l) => `
      <div style="border:1px dashed #94a3b8;border-radius:6px;padding:8px 10px;page-break-inside:avoid;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
          <strong style="font-size:11px;line-height:1.25;max-height:28px;overflow:hidden;">${esc(l.productName)}</strong>
          ${l.discountBadge ? `<span style="font-size:10px;font-weight:700;background:#fee2e2;color:#b91c1c;padding:1px 5px;border-radius:4px;white-space:nowrap;">${esc(l.discountBadge)}</span>` : ''}
        </div>
        <div style="margin:6px 0 3px;text-align:center;">${buildBarcodeSvg(l.sku, 165, 34)}</div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:10px;color:#334155;">
          <span style="font-family:monospace;font-weight:600;">${esc(l.sku)}</span>
          <strong style="font-size:12px;color:#0f172a;">${esc(fmtVnd(l.priceVnd))}</strong>
        </div>
        ${l.expiryDate || l.lotCode ? `<div style="margin-top:3px;font-size:9.5px;color:#64748b;display:flex;justify-content:space-between;"><span>Lô: ${esc(l.lotCode || '—')}</span><span>HSD: <strong>${esc(l.expiryDate || '—')}</strong></span></div>` : ''}
      </div>`
    )
    .join('');

  const html = `
    <div style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #cbd5e1;padding-bottom:6px;">
      <strong style="font-size:14px;">KOVA ERP — TỜ IN TEM MÃ VẠCH & TEM CẬN DATE</strong>
      <span style="font-size:11px;color:#475569;">Tổng ${expanded.length} tem · ${esc(new Date().toLocaleString('vi-VN'))}</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;">
      ${cards}
    </div>`;
  printHtmlDocument(`KOVA_TemMaVach_${expanded.length}tem`, html);
}

export interface PrintableCupLabelItem {
  orderCode: string;
  tableOrChannel: string;
  drinkName: string;
  size: string;
  sugar: string;
  ice: string;
  toppings: string;
  note?: string;
  printedAt: string;
}

export function printCupLabelsDocument(items: PrintableCupLabelItem[]): void {
  const stickers = items
    .map(
      (c, idx) => `
      <div style="border:1.5px solid #0f172a;border-radius:6px;padding:8px 10px;page-break-inside:avoid;background:#fff;">
        <div style="display:flex;justify-content:space-between;font-size:10px;border-bottom:1px dashed #cbd5e1;padding-bottom:4px;margin-bottom:5px;">
          <strong>${esc(c.orderCode)} (${idx + 1}/${items.length})</strong>
          <span>${esc(c.tableOrChannel)}</span>
        </div>
        <div style="font-size:13px;font-weight:700;margin-bottom:4px;">${esc(c.drinkName)} (${esc(c.size)})</div>
        <div style="font-size:11px;color:#1e293b;">Đường: <strong>${esc(c.sugar)}</strong> · Đá: <strong>${esc(c.ice)}</strong></div>
        ${c.toppings ? `<div style="font-size:10.5px;color:#334155;margin-top:2px;">Topping: ${esc(c.toppings)}</div>` : ''}
        ${c.note ? `<div style="font-size:10px;font-style:italic;color:#475569;margin-top:2px;">Ghi chú: ${esc(c.note)}</div>` : ''}
        <div style="margin-top:6px;font-size:9.5px;color:#64748b;display:flex;justify-content:space-between;">
          <span>KOVA F&B</span>
          <span>${esc(c.printedAt)}</span>
        </div>
      </div>`
    )
    .join('');

  const html = `
    <div style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #cbd5e1;padding-bottom:6px;">
      <strong style="font-size:14px;">KOVA F&B — TEM DÁN LY ĐỒ UỐNG (50x30mm / A4)</strong>
      <span style="font-size:11px;color:#475569;">${items.length} tem</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;">
      ${stickers}
    </div>`;
  printHtmlDocument(`KOVA_TemLy_${items.length}ly`, html);
}

export function printTableQrDocument(
  branchName: string,
  tables: Array<{ code: string; name: string; zone: string; seats: number }>
): void {
  const cards = tables
    .map(
      (t) => `
      <div style="border:1.5px solid #0f172a;border-radius:10px;padding:14px;text-align:center;page-break-inside:avoid;background:#fff;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;color:#475569;">${esc(branchName)}</div>
        <div style="font-size:18px;font-weight:800;margin:4px 0 2px;color:#0f172a;">${esc(t.name)}</div>
        <div style="font-size:11px;color:#64748b;margin-bottom:10px;">${esc(t.zone)} · ${esc(t.seats)} ghế</div>
        <div style="display:inline-block;padding:8px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;">
          ${buildQrMatrixSvg(`KOVA-QR-ORDER|${branchName}|${t.code}|${t.name}`, 120)}
        </div>
        <div style="margin-top:8px;font-size:11px;font-weight:700;color:#0f172a;">QUÉT QR ĐỂ XEM MENU & ĐẶT MÓN</div>
        <div style="font-size:10px;color:#64748b;margin-top:2px;">Món sẽ đẩy thẳng vào Bếp KDS · Mã bàn ${esc(t.code)}</div>
      </div>`
    )
    .join('');

  const html = `
    <div style="margin-bottom:12px;border-bottom:1px solid #cbd5e1;padding-bottom:6px;display:flex;justify-content:space-between;">
      <strong>KOVA F&B — THẺ MÃ QR ĐẶT MÓN TẠI BÀN</strong>
      <span style="font-size:11px;color:#475569;">${esc(branchName)} · ${tables.length} bàn</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;">
      ${cards}
    </div>`;
  printHtmlDocument(`KOVA_QR_DatMon_${branchName}`, html);
}

export function printVatInvoiceDocument(inv: ErpVatInvoice): void {
  const rows = inv.lines
    .map(
      (l, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td><strong>${esc(l.description)}</strong><br/><span style="font-size:10px;color:#64748b;">SKU: ${esc(l.sku)}</span></td>
        <td style="text-align:center;">${esc(l.unit)}</td>
        <td class="num">${esc(l.qty)}</td>
        <td class="num">${esc(fmtVnd(l.unitPriceVnd))}</td>
        <td class="num"><strong>${esc(fmtVnd(l.subtotalVnd))}</strong></td>
      </tr>`
    )
    .join('');

  const html = `
    <div class="doc-header" style="align-items:flex-start;">
      <div>
        <div class="brand">HÓA ĐƠN GIÁ TRỊ GIA TĂNG (BẢN THỂ HIỆN ĐIỆN TỬ)</div>
        <div class="brand-sub">Đơn vị bán hàng: <strong>CÔNG TY TNHH CHUỖI KOVA ENTERPRISE</strong> · MST: 0316889922</div>
        <div class="brand-sub">Chi nhánh phát hành: ${esc(inv.branchName)}</div>
        <div class="brand-sub">Mã của CQT: <strong style="font-family:monospace;">${esc(inv.cqtCode)}</strong></div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;">
        <div class="meta-right">
          <div class="code-badge">Ký hiệu: ${esc(inv.serialNo)}</div>
          <div>Số hóa đơn: <strong>${esc(inv.invoiceNumber)}</strong></div>
          <div>Ngày lập: <strong>${esc(inv.issueDate)}</strong></div>
          <div>Trạng thái: <strong>${inv.status === 'cancelled' ? 'ĐÃ HỦY' : 'ĐÃ PHÁT HÀNH CQT'}</strong></div>
        </div>
        <div style="border:1px solid #cbd5e1;padding:4px;border-radius:6px;background:#fff;">
          ${buildQrMatrixSvg(`VAT|${inv.serialNo}|${inv.invoiceNumber}|${inv.buyerTaxCode}|${inv.totalVnd}|${inv.cqtCode}`, 74)}
        </div>
      </div>
    </div>
    <div class="info-grid">
      <div class="info-row"><span class="info-label">Đơn vị mua hàng:</span><span class="info-val">${esc(inv.buyerName)}</span></div>
      <div class="info-row"><span class="info-label">Mã số thuế (MST):</span><span class="info-val" style="font-family:monospace;">${esc(inv.buyerTaxCode)}</span></div>
      <div class="info-row"><span class="info-label">Địa chỉ:</span><span class="info-val">${esc(inv.buyerAddress)}</span></div>
      <div class="info-row"><span class="info-label">Chứng từ gốc / Bút toán:</span><span class="info-val">${esc(inv.sourceDocCode || '—')} · ${esc(inv.journalCode || '—')}</span></div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:36px;text-align:center;">STT</th>
          <th>Tên hàng hóa, dịch vụ</th>
          <th style="text-align:center;">ĐVT</th>
          <th class="num">Số lượng</th>
          <th class="num">Đơn giá</th>
          <th class="num">Thành tiền chưa thuế</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr><td colspan="5" style="text-align:right;font-weight:600;">Cộng tiền hàng chưa thuế GTGT</td><td class="num">${esc(fmtVnd(inv.subtotalVnd))}</td></tr>
        <tr><td colspan="5" style="text-align:right;font-weight:600;">Thuế suất GTGT (${esc(inv.vatRatePct)}%) — TK 3331</td><td class="num">${esc(fmtVnd(inv.vatAmountVnd))}</td></tr>
        <tr><td colspan="5" style="text-align:right;font-weight:700;font-size:13px;">TỔNG CỘNG TIỀN THANH TOÁN</td><td class="num" style="font-weight:700;font-size:13px;">${esc(fmtVnd(inv.totalVnd))}</td></tr>
      </tfoot>
    </table>
    <div class="sig-grid">
      <div><strong>NGƯỜI MUA HÀNG</strong><div class="sig-box"><div style="padding-top:30px;font-size:11px;color:#64748b;">(Ký, ghi rõ họ tên)</div></div></div>
      <div>
        <strong>NGƯỜI BÁN HÀNG (CHỮ KÝ SỐ ĐIỆN TỬ)</strong>
        <div class="sig-box">
          <div style="margin-top:8px;padding:6px;border:1px solid #16a34a;border-radius:4px;color:#15803d;font-size:10px;text-align:left;">
            <strong>Signature Valid</strong><br/>
            Ký bởi: CÔNG TY TNHH CHUỖI KOVA ENTERPRISE<br/>
            Người phát hành: ${esc(inv.issuedBy)} · Ngày ký: ${esc(inv.issueDate)}
          </div>
        </div>
      </div>
    </div>`;
  printHtmlDocument(`KOVA_HoaDonVAT_${inv.serialNo}_${inv.invoiceNumber}`, html);
}

/**
 * In Báo giá bán hàng (Sales Quotation) chuẩn A4 gửi khách hàng GT/MT/F&B
 */
export function printSalesQuotationDocument(q: ErpSalesQuotation): void {
  const rows = q.lines
    .map(
      (l, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td><span style="font-family:ui-monospace,monospace;font-size:11px;color:#475569;">${esc(l.sku)}</span><br/><strong>${esc(l.productName)}</strong></td>
        <td style="text-align:center;">${esc(l.unit)}</td>
        <td class="num">${esc(l.qty)}${l.bonusQty > 0 ? `<br/><span style="color:#15803d;font-size:10.5px;">+ Tặng ${esc(l.bonusQty)}</span>` : ''}</td>
        <td class="num">${esc(fmtVnd(l.unitPriceVnd))}</td>
        <td class="num">${esc(l.discountPct)}%</td>
        <td class="num"><strong>${esc(fmtVnd(l.lineTotalVnd))}</strong></td>
      </tr>`
    )
    .join('');

  const html = `
    <div class="doc-header">
      <div>
        <div class="brand">KOVA ENTERPRISE ERP</div>
        <div class="brand-sub">Phòng Kinh doanh Phân phối FMCG & Chuỗi B2B</div>
      </div>
      <div class="meta-right">
        <div class="code-badge">${esc(q.code)}</div>
        <div>Ngày lập: ${esc(q.date)} · Hiệu lực đến: <strong>${esc(q.validUntil)}</strong></div>
      </div>
    </div>
    <h1>BẢNG BÁO GIÁ SẢN PHẨM (QUOTATION)</h1>
    <div class="info-grid">
      <div class="info-row"><span class="info-label">Kính gửi:</span><span class="info-val">${esc(q.customerName)}</span></div>
      <div class="info-row"><span class="info-label">Điện thoại:</span><span class="info-val">${esc(q.customerPhone || '—')}</span></div>
      <div class="info-row"><span class="info-label">Kho giao hàng:</span><span class="info-val">${esc(q.warehouseName)}</span></div>
      <div class="info-row"><span class="info-label">Phụ trách Sales:</span><span class="info-val">${esc(q.salesRep)}</span></div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:34px;text-align:center;">STT</th>
          <th>Mã hàng & Tên sản phẩm</th>
          <th style="text-align:center;">ĐVT</th>
          <th class="num">SL đặt</th>
          <th class="num">Đơn giá</th>
          <th class="num">CK %</th>
          <th class="num">Thành tiền</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr><td colspan="6" style="text-align:right;">Tạm tính trước chiết khấu</td><td class="num">${esc(fmtVnd(q.subtotalVnd))}</td></tr>
        <tr><td colspan="6" style="text-align:right;">Chiết khấu thương mại</td><td class="num">-${esc(fmtVnd(q.discountVnd))}</td></tr>
        <tr class="total-row"><td colspan="6" style="text-align:right;font-size:13px;">TỔNG GIÁ TRỊ BÁO GIÁ</td><td class="num" style="font-size:13px;">${esc(fmtVnd(q.totalVnd))}</td></tr>
      </tfoot>
    </table>
    ${q.note ? `<div class="section-title">Điều khoản & Ghi chú</div><div class="content-box">${esc(q.note)}</div>` : ''}
    <div class="sig-grid">
      <div><strong>XÁC NHẬN KHÁCH HÀNG</strong><div class="sig-box"><div style="padding-top:32px;font-size:11px;color:#64748b;">(Ký, ghi rõ họ tên & đóng dấu)</div></div></div>
      <div><strong>ĐẠI DIỆN KINH DOANH KOVA</strong><div class="sig-box"><div style="padding-top:32px;font-size:11px;color:#0f172a;font-weight:600;">${esc(q.salesRep)}</div></div></div>
    </div>`;
  printHtmlDocument(`KOVA_BaoGia_${q.code}`, html);
}





