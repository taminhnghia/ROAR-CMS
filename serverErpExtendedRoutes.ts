import crypto from 'crypto';
import type express from 'express';
import type {
  ErpActivityLog,
  ErpApprovalRecord,
  ErpESignDocument,
  ErpEsgMetric,
  ErpMaintenanceEquipment,
  ErpMaintenanceRequest,
  ErpRecordNote,
  ErpReferralRecord,
  ErpScheduledActivity,
  ErpShiftPlan,
  ErpSpreadsheetSheet,
  ErpStudioApp,
  ErpStudioField,
  ErpSubModuleId,
  ErpSuiteState,
  ErpWorkspaceDocItem,
} from './src/types/erpTypes';
import { getDefaultErpSuiteState, type ErpRouterDeps } from './serverErpRoutes.js';
import { hydrateSupplyChainState } from './serverErpSupplyChainRoutes.js';
import { hydrateCashTreasuryState } from './serverErpCashRoutes.js';
import { hydrateChainRetailState } from './serverErpChainRetailRoutes.js';
import { hydrateChainFinanceState } from './serverErpChainFinanceRoutes.js';
import { hydrateStoreOmniState } from './serverErpStoreOmniRoutes.js';
import { hydrateDmsGovState } from './serverErpDmsGovRoutes.js';
import { hydrateProcSalesProState } from './serverErpProcSalesProRoutes.js';
import { hydrateWmsAcctProState } from './serverErpWmsAcctProRoutes.js';
import { hydrateCatalogPricingState } from './serverErpCatalogPricingRoutes.js';
import { hydrateEnterpriseState } from './serverErpEnterpriseRoutes.js';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
}

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampNum(val: unknown, min = 0, max = 100_000_000_000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function getDefaultExtendedErpSlice(): Required<
  Pick<
    ErpSuiteState,
    | 'approvals'
    | 'esignDocs'
    | 'maintenanceEquipment'
    | 'maintenanceRequests'
    | 'shiftPlans'
    | 'referrals'
    | 'workspaceDocs'
    | 'spreadsheets'
    | 'esgMetrics'
    | 'studioApps'
    | 'activityLogs'
    | 'recordNotes'
    | 'scheduledActivities'
  >
> {
  const today = new Date().toISOString().slice(0, 10);
  const ym = today.slice(0, 7);
  const plusDays = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  return {
    approvals: [
      {
        id: 'apr_001',
        code: 'PD-2026-001',
        category: 'purchase',
        title: 'Đề xuất mua 2 máy in tem mã vạch nhiệt cho kho trung tâm',
        requesterName: 'Trần Quốc Bảo',
        department: 'Sản xuất & Kho',
        amountVnd: 9_600_000,
        neededByDate: plusDays(3),
        description: 'Phục vụ đóng gói đơn đại lý cuối tháng và kiểm kê mã vạch tự động.',
        approverLevel1: 'Trưởng bộ phận Vận hành',
        approverLevel2: 'Ban Giám đốc',
        status: 'pending_l1',
        decisionNotes: [],
        createdAt: nowIso,
      },
      {
        id: 'apr_002',
        code: 'PD-2026-002',
        category: 'travel',
        title: 'Tạm ứng công tác khảo sát mở 3 đại lý tại Cần Thơ',
        requesterName: 'Nguyễn Minh Anh',
        department: 'Kinh doanh',
        amountVnd: 4_500_000,
        neededByDate: plusDays(5),
        description: 'Chi phí di chuyển, lưu trú 2 đêm và quà mẫu trưng bày đại lý.',
        approverLevel1: 'Ban Giám đốc',
        status: 'approved',
        decisionNotes: [
          {
            actor: 'Ban Giám đốc',
            decision: 'approved',
            note: 'Đồng ý tạm ứng, quyết toán hóa đơn trong 5 ngày sau công tác.',
            at: nowIso,
          },
        ],
        createdAt: nowIso,
      },
    ],
    esignDocs: [
      {
        id: 'esg_doc_001',
        code: 'KY-2026-001',
        title: 'Hợp đồng Nguyên tắc Cung ứng Đại lý B2B — Chuỗi Café Sài Gòn',
        docType: 'contract',
        counterpartyName: 'Công ty TNHH Café Sài Gòn',
        counterpartyEmail: 'hopdong@saigoncafe.vn',
        content:
          'ĐIỀU 1: PHẠM VI CUNG ỨNG\nBên A cam kết cung cấp sản phẩm đúng tiêu chuẩn chất lượng, bao bì nguyên vẹn và đầy đủ chứng từ VAT.\n\nĐIỀU 2: CHÍNH SÁCH CHIẾT KHẤU & CÔNG NỢ\nChiết khấu đại lý theo sản lượng từng tháng. Thanh toán đối soát định kỳ vào ngày 05 hàng tháng qua chuyển khoản ngân hàng.\n\nĐIỀU 3: HIỆU LỰC KÝ ĐIỆN TỬ\nCác bên xác nhận chữ ký điện tử kèm mã kiểm chứng SHA-256 trên hệ thống KOVA có giá trị làm căn cứ triển khai đơn hàng.',
        status: 'pending',
        createdBy: 'Nguyễn Minh Anh',
        createdAt: nowIso,
      },
      {
        id: 'esg_doc_002',
        code: 'KY-2026-002',
        title: 'Biên bản Bàn giao Thiết bị Demo & Quầy Trưng bày POSM',
        docType: 'handover',
        counterpartyName: 'Quán Cà Phê Mộc — Quận 3',
        counterpartyEmail: 'moc.coffee@gmail.com',
        content:
          'Xác nhận bàn giao 01 máy pha Espresso 2 Group, 02 bộ Standee POSM và 05kg hạt mẫu thử nghiệm. Thiết bị hoạt động ổn định, nguyên tem niêm phong.',
        status: 'signed',
        signedByName: 'Nguyễn Văn Dũng',
        signedByTitle: 'Chủ quán Cà Phê Mộc',
        signedAt: nowIso,
        verificationHash: crypto
          .createHash('sha256')
          .update('KY-2026-002|Nguyễn Văn Dũng|seed')
          .digest('hex')
          .slice(0, 24)
          .toUpperCase(),
        createdBy: 'Trần Quốc Bảo',
        createdAt: nowIso,
      },
    ],
    maintenanceEquipment: [
      {
        id: 'eq_001',
        code: 'TB-RANG-01',
        name: 'Máy Rang Cà Phê Công Nghiệp 30kg',
        category: 'Máy sản xuất',
        location: 'Xưởng rang — Khu A',
        serialNumber: 'SR-R30-2024-088',
        nextPreventiveDate: plusDays(10),
        status: 'operational',
      },
      {
        id: 'eq_002',
        code: 'TB-HAN-02',
        name: 'Máy Hàn Miệng Túi Liên Tục Tự Động',
        category: 'Đóng gói',
        location: 'Dây chuyền đóng gói — Khu B',
        serialNumber: 'SR-PK-2025-114',
        nextPreventiveDate: plusDays(25),
        status: 'under_repair',
      },
    ],
    maintenanceRequests: [
      {
        id: 'mr_001',
        code: 'BT-TB-001',
        equipmentId: 'eq_002',
        equipmentName: 'Máy Hàn Miệng Túi Liên Tục Tự Động',
        type: 'corrective',
        priority: 'urgent',
        issueSummary: 'Nhiệt độ thanh hàn dao động nhẹ, cần thay cảm biến nhiệt & dây curoa.',
        technician: 'Lê Minh Tuấn',
        scheduledDate: today,
        estimatedCostVnd: 1_450_000,
        stage: 'in_progress',
        createdAt: nowIso,
      },
      {
        id: 'mr_002',
        code: 'BT-TB-002',
        equipmentId: 'eq_001',
        equipmentName: 'Máy Rang Cà Phê Công Nghiệp 30kg',
        type: 'preventive',
        priority: 'normal',
        issueSummary: 'Vệ sinh ống khói, tra dầu vòng bi định kỳ hàng tháng.',
        technician: 'Trần Quốc Bảo',
        scheduledDate: plusDays(10),
        estimatedCostVnd: 650_000,
        stage: 'new',
        createdAt: nowIso,
      },
    ],
    shiftPlans: [
      {
        id: 'sp_001',
        employeeName: 'Phạm Thảo Vy',
        department: 'Kinh doanh',
        date: today,
        shiftType: 'morning',
        hours: 8,
        roleNote: 'Trực hộp thư Zalo/FB & chốt đơn sỉ',
        published: true,
      },
      {
        id: 'sp_002',
        employeeName: 'Trần Quốc Bảo',
        department: 'Sản xuất & Kho',
        date: today,
        shiftType: 'full_day',
        hours: 8,
        roleNote: 'Giám sát lệnh SX & xuất hàng tuyến tỉnh',
        published: true,
      },
      {
        id: 'sp_003',
        employeeName: 'Nguyễn Minh Anh',
        department: 'Kinh doanh',
        date: plusDays(1),
        shiftType: 'onsite',
        hours: 8,
        roleNote: 'Đi tuyến gặp khách đại lý khu vực Bình Dương',
        published: false,
      },
    ],
    referrals: [
      {
        id: 'ref_001',
        referrerName: 'Nguyễn Minh Anh',
        candidateName: 'Trịnh Quang Huy',
        candidatePhone: '0902 661 445',
        position: 'Chuyên viên Kinh doanh B2B',
        stage: 'interviewing',
        pointsEarned: 300,
        rewardStatus: 'accumulating',
        createdAt: nowIso,
      },
      {
        id: 'ref_002',
        referrerName: 'Trần Quốc Bảo',
        candidateName: 'Đỗ Hoàng Phúc',
        candidatePhone: '0933 884 102',
        position: 'Kỹ thuật viên Vận hành Kho',
        stage: 'hired',
        pointsEarned: 1000,
        rewardStatus: 'redeemed',
        createdAt: nowIso,
      },
    ],
    workspaceDocs: [
      {
        id: 'wdoc_001',
        folder: 'contracts',
        title: 'Mẫu Hợp đồng Đại lý Phân phối Độc quyền Khu vực 2026',
        ownerName: 'Pháp chế & Kinh doanh',
        fileType: 'doc',
        summary: 'Quy định rõ chiết khấu, cam kết sản lượng, bảo hành & thanh toán.',
        externalUrl: '/?doc=DOC-CAT2026',
        updatedAt: nowIso,
      },
      {
        id: 'wdoc_002',
        folder: 'operations',
        title: 'Spec Sheet Tiêu chuẩn Bảo quản & Hướng dẫn Trưng bày POSM',
        ownerName: 'Sản xuất & Marketing',
        fileType: 'spec',
        summary: 'Thông số độ ẩm, quy cách thùng carton và bố trí quầy kệ cho quán/đại lý.',
        externalUrl: '/?doc=DOC-SPEC2026',
        updatedAt: nowIso,
      },
    ],
    spreadsheets: [
      {
        id: 'sh_001',
        title: 'Bảng Dự toán Doanh thu & Chi phí Tháng ' + ym,
        columns: ['Hạng mục', 'Kế hoạch (VNĐ)', 'Thực hiện (VNĐ)', 'Ghi chú'],
        rows: [
          ['Doanh thu kênh Đại lý B2B', 280_000_000, 245_000_000, 'Đạt 87.5% kế hoạch'],
          ['Doanh thu bán lẻ tại Quầy POS', 95_000_000, 102_500_000, 'Vượt 7.8%'],
          ['Chi phí nguyên vật liệu & đóng gói', 142_000_000, 134_000_000, 'Tối ưu giá nhập RFQ'],
          ['Chi phí Marketing & POSM', 35_000_000, 31_200_000, 'Trong ngân sách'],
        ],
        updatedAt: nowIso,
      },
    ],
    esgMetrics: [
      {
        id: 'esg_m_1',
        pillar: 'E',
        metricName: 'Tỷ lệ bao bì giấy kraft / tái chế',
        unit: '%',
        period: ym,
        targetValue: 85,
        actualValue: 78,
        note: 'Đã chuyển đổi toàn bộ thùng carton & túi giấy quà tặng sang giấy tái chế.',
      },
      {
        id: 'esg_m_2',
        pillar: 'E',
        metricName: 'Điện năng tiêu thụ xưởng rang / 100kg thành phẩm',
        unit: 'kWh',
        period: ym,
        targetValue: 42,
        actualValue: 39,
        note: 'Tối ưu lịch rang gộp mẻ giảm 7% điện năng.',
      },
      {
        id: 'esg_m_3',
        pillar: 'S',
        metricName: 'Giờ đào tạo nâng cao kỹ năng nhân sự / quý',
        unit: 'giờ',
        period: ym,
        targetValue: 120,
        actualValue: 136,
        note: 'Hoàn thành 100% khóa học hội nhập & an toàn vận hành trên LMS.',
      },
      {
        id: 'esg_m_4',
        pillar: 'G',
        metricName: 'Tỷ lệ chứng từ mua hàng khớp 3 chiều & minh bạch sổ cái',
        unit: '%',
        period: ym,
        targetValue: 100,
        actualValue: 96,
        note: 'Áp dụng quy trình phê duyệt 2 cấp và đối khớp tự động.',
      },
    ],
    studioApps: [
      {
        id: 'st_app_001',
        name: 'Nhật ký Tiếp đón Khách tham quan Xưởng / Showroom',
        description: 'Biểu mẫu tùy chỉnh tạo bằng KOVA Studio để ghi nhận đối tác đến tham quan và thử mẫu.',
        fields: [
          { id: 'f_visitor', label: 'Tên khách / Đại diện doanh nghiệp', type: 'text', required: true },
          { id: 'f_phone', label: 'Số điện thoại liên hệ', type: 'text', required: true },
          { id: 'f_date', label: 'Ngày đến làm việc', type: 'date', required: true },
          {
            id: 'f_interest',
            label: 'Nhu cầu quan tâm',
            type: 'select',
            options: ['Mở Đại lý B2B', 'Gia công OEM', 'Mua sỉ Quán Café', 'Hợp tác Sự kiện'],
          },
          { id: 'f_sample', label: 'Đã gửi bộ mẫu thử', type: 'checkbox' },
        ],
        records: [
          {
            id: 'st_rec_1',
            values: {
              f_visitor: 'Anh Hoàng — Chuỗi Trà & Cà phê Phố Mới',
              f_phone: '0909 331 820',
              f_date: today,
              f_interest: 'Mở Đại lý B2B',
              f_sample: true,
            },
            createdBy: 'Nguyễn Minh Anh',
            createdAt: nowIso,
          },
        ],
        createdAt: nowIso,
      },
    ],
    activityLogs: [
      {
        id: 'act_seed_1',
        module: 'approvals',
        recordCode: 'PD-2026-002',
        actorName: 'Ban Giám đốc',
        summary: 'Đã phê duyệt phiếu tạm ứng công tác khảo sát mở 3 đại lý tại Cần Thơ.',
        createdAt: nowIso,
      },
      {
        id: 'act_seed_2',
        module: 'esign',
        recordCode: 'KY-2026-002',
        actorName: 'Nguyễn Văn Dũng',
        summary: 'Hoàn tất ký điện tử Biên bản Bàn giao Thiết bị Demo & cấp mã xác thực SHA-256.',
        createdAt: nowIso,
      },
    ],
    recordNotes: [
      {
        id: 'note_seed_1',
        module: 'approvals',
        recordId: 'apr_001',
        recordCode: 'PD-2026-001',
        authorName: 'Trần Quốc Bảo',
        body: 'Đã đính kèm báo giá 2 đơn vị cung cấp máy in tem mã vạch nhiệt, đề nghị ưu tiên duyệt sớm trước đợt xuất hàng cuối tháng.',
        isInternal: true,
        createdAt: nowIso,
      },
      {
        id: 'note_seed_2',
        module: 'esign',
        recordId: 'esg_doc_001',
        recordCode: 'KY-2026-001',
        authorName: 'Nguyễn Minh Anh',
        body: 'Đối tác đã xác nhận điều khoản chiết khấu quý và công nợ 15 ngày, sẵn sàng ký điện tử.',
        isInternal: false,
        createdAt: nowIso,
      },
    ],
    scheduledActivities: [
      {
        id: 'sact_seed_1',
        module: 'approvals',
        recordId: 'apr_001',
        recordCode: 'PD-2026-001',
        activityType: 'call',
        summary: 'Trao đổi nhanh với Kế toán trưởng về hạn mức duyệt Cấp 2',
        dueDate: today,
        assigneeName: 'Ban Giám đốc',
        status: 'open',
        createdBy: 'Trần Quốc Bảo',
        createdAt: nowIso,
      },
      {
        id: 'sact_seed_2',
        module: 'esign',
        recordId: 'esg_doc_001',
        recordCode: 'KY-2026-001',
        activityType: 'email',
        summary: 'Gửi bản sao PDF hợp đồng có mã SHA-256 cho đối tác ngay sau khi ký',
        dueDate: plusDays(1),
        assigneeName: 'Nguyễn Minh Anh',
        status: 'open',
        createdBy: 'Nguyễn Minh Anh',
        createdAt: nowIso,
      },
    ],
  };
}

export function hydrateExtendedState(raw: ErpSuiteState): ErpSuiteState {
  const extDefaults = getDefaultExtendedErpSlice();
  return {
    ...raw,
    approvals: Array.isArray(raw.approvals) ? raw.approvals : extDefaults.approvals,
    esignDocs: Array.isArray(raw.esignDocs) ? raw.esignDocs : extDefaults.esignDocs,
    maintenanceEquipment: Array.isArray(raw.maintenanceEquipment)
      ? raw.maintenanceEquipment
      : extDefaults.maintenanceEquipment,
    maintenanceRequests: Array.isArray(raw.maintenanceRequests)
      ? raw.maintenanceRequests
      : extDefaults.maintenanceRequests,
    shiftPlans: Array.isArray(raw.shiftPlans) ? raw.shiftPlans : extDefaults.shiftPlans,
    referrals: Array.isArray(raw.referrals) ? raw.referrals : extDefaults.referrals,
    workspaceDocs: Array.isArray(raw.workspaceDocs) ? raw.workspaceDocs : extDefaults.workspaceDocs,
    spreadsheets: Array.isArray(raw.spreadsheets) ? raw.spreadsheets : extDefaults.spreadsheets,
    esgMetrics: Array.isArray(raw.esgMetrics) ? raw.esgMetrics : extDefaults.esgMetrics,
    studioApps: Array.isArray(raw.studioApps) ? raw.studioApps : extDefaults.studioApps,
    activityLogs: Array.isArray(raw.activityLogs) ? raw.activityLogs : extDefaults.activityLogs,
    recordNotes: Array.isArray(raw.recordNotes) ? raw.recordNotes : extDefaults.recordNotes,
    scheduledActivities: Array.isArray(raw.scheduledActivities)
      ? raw.scheduledActivities
      : extDefaults.scheduledActivities,
  };
}

function appendActivity(
  state: ErpSuiteState,
  module: ErpSubModuleId,
  recordCode: string,
  actorName: string,
  summary: string
) {
  const entry: ErpActivityLog = {
    id: uid('act'),
    module,
    recordCode,
    actorName: actorName || 'Hệ thống KOVA',
    summary,
    createdAt: new Date().toISOString(),
  };
  state.activityLogs = [entry, ...(state.activityLogs || [])].slice(0, 120);
}

export function registerErpExtendedRoutes(app: express.Express, deps: ErpRouterDeps) {
  const readFullState = (): ErpSuiteState => {
    const base = {
      ...getDefaultErpSuiteState(),
      ...deps.readJsonFile<Partial<ErpSuiteState>>(deps.erpSuiteStateFile, getDefaultErpSuiteState()),
    };
    return hydrateEnterpriseState(
      hydrateCatalogPricingState(
        hydrateWmsAcctProState(
          hydrateProcSalesProState(
            hydrateDmsGovState(
              hydrateStoreOmniState(
                hydrateChainFinanceState(
                  hydrateChainRetailState(
                    hydrateCashTreasuryState(hydrateSupplyChainState(hydrateExtendedState(base)))
                  )
                )
              )
            )
          )
        )
      )
    );
  };

  const saveFullState = (next: ErpSuiteState) => {
    deps.writeJsonFile(deps.erpSuiteStateFile, next);
  };

  // Extended unified state read (guarantees Gói D defaults hydrated)
  app.get('/api/erp/extended/state', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    res.json({ state: readFullState() });
  });

  // --- D12: Approvals ---
  app.post('/api/erp/approvals', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const body = req.body ?? {};
    const title = clampStr(body.title, 180);
    if (!title) {
      res.status(400).json({ error: 'Vui lòng nhập tiêu đề yêu cầu phê duyệt.' });
      return;
    }
    const validCats: ErpApprovalRecord['category'][] = [
      'expense',
      'purchase',
      'payment',
      'travel',
      'hr_promotion',
      'contract',
      'asset_borrow',
    ];
    const category: ErpApprovalRecord['category'] = validCats.includes(body.category)
      ? body.category
      : 'expense';
    const amountVnd = Math.round(clampNum(body.amountVnd, 0));
    const state = readFullState();
    const list = state.approvals || [];
    const item: ErpApprovalRecord = {
      id: uid('apr'),
      code: `PD-${new Date().getFullYear()}-${String(list.length + 1).padStart(3, '0')}`,
      category,
      title,
      requesterName: clampStr(body.requesterName, 80) || session.payload.fullName || 'Nhân viên',
      department: clampStr(body.department, 60) || 'Vận hành',
      amountVnd,
      neededByDate: clampStr(body.neededByDate, 20) || new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10),
      description: clampStr(body.description, 500),
      approverLevel1: clampStr(body.approverLevel1, 80) || 'Quản lý trực tiếp',
      approverLevel2: amountVnd >= 5_000_000 ? clampStr(body.approverLevel2, 80) || 'Ban Giám đốc' : undefined,
      status: 'pending_l1',
      decisionNotes: [],
      createdAt: new Date().toISOString(),
    };
    state.approvals = [item, ...list].slice(0, 300);
    saveFullState(state);
    res.status(201).json({ ok: true, item, state });
  });

  app.patch('/api/erp/approvals/:id/decide', (req, res) => {
    const session = deps.requireManagerSession(req, res);
    if (!session) return;
    const state = readFullState();
    const list = state.approvals || [];
    const idx = list.findIndex((a) => a.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy phiếu phê duyệt.' });
      return;
    }
    const cur = list[idx];
    const decision: 'approved' | 'rejected' = req.body?.decision === 'rejected' ? 'rejected' : 'approved';
    const note = clampStr(req.body?.note, 300);
    let nextStatus: ErpApprovalRecord['status'] = cur.status;
    if (decision === 'rejected') {
      nextStatus = 'rejected';
    } else if (cur.status === 'pending_l1' && cur.approverLevel2) {
      nextStatus = 'pending_l2';
    } else {
      nextStatus = 'approved';
    }
    list[idx] = {
      ...cur,
      status: nextStatus,
      decisionNotes: [
        ...cur.decisionNotes,
        {
          actor: session.payload.fullName || 'Quản lý',
          decision,
          note: note || (decision === 'approved' ? 'Đã phê duyệt.' : 'Không phê duyệt.'),
          at: new Date().toISOString(),
        },
      ],
    };
    state.approvals = list;
    appendActivity(
      state,
      'approvals',
      cur.code,
      session.payload.fullName || 'Quản lý',
      decision === 'approved'
        ? `Phê duyệt phiếu "${cur.title}" (${nextStatus === 'pending_l2' ? 'chuyển Cấp 2' : 'hoàn tất'}).`
        : `Từ chối phiếu "${cur.title}".`
    );
    saveFullState(state);
    res.json({ ok: true, item: list[idx], state });
  });

  // Cross-module ERP link: Post Approved Expense/Purchase straight to Double-Entry GL Journal
  app.post('/api/erp/approvals/:id/post-journal', (req, res) => {
    const session = deps.requireManagerSession(req, res);
    if (!session) return;
    const state = readFullState();
    const list = state.approvals || [];
    const idx = list.findIndex((a) => a.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy phiếu phê duyệt.' });
      return;
    }
    const cur = list[idx];
    if (cur.status !== 'approved') {
      res.status(400).json({ error: 'Chỉ hạch toán sổ cái cho phiếu đã phê duyệt hoàn tất.' });
      return;
    }
    if (cur.journalPosted) {
      res.status(409).json({ error: `Phiếu ${cur.code} đã được hạch toán (${cur.journalCode}).` });
      return;
    }
    if (cur.amountVnd <= 0) {
      res.status(400).json({ error: 'Phiếu có giá trị 0 đ nên không cần ghi bút toán kế toán.' });
      return;
    }

    const debitMap: Record<ErpApprovalRecord['category'], { code: string; name: string }> = {
      purchase: { code: '152', name: 'Nguyên liệu, vật liệu' },
      payment: { code: '331', name: 'Phải trả cho người bán' },
      expense: { code: '642', name: 'Chi phí quản lý doanh nghiệp' },
      travel: { code: '641', name: 'Chi phí bán hàng & công tác' },
      contract: { code: '642', name: 'Chi phí quản lý doanh nghiệp' },
      hr_promotion: { code: '642', name: 'Chi phí nhân sự & phúc lợi' },
      asset_borrow: { code: '153', name: 'Công cụ, dụng cụ' },
    };
    const debitAcc = debitMap[cur.category] || { code: '642', name: 'Chi phí quản lý doanh nghiệp' };
    const jeCode = `BT-PD-${String(state.journalEntries.length + 1).padStart(4, '0')}`;
    const je = {
      id: uid('je'),
      code: jeCode,
      date: new Date().toISOString().slice(0, 10),
      reference: cur.code,
      source: 'purchase' as const,
      description: `Hạch toán tự động từ phiếu duyệt ${cur.code}: ${cur.title}`,
      lines: [
        {
          accountCode: debitAcc.code,
          accountName: debitAcc.name,
          debitVnd: cur.amountVnd,
          creditVnd: 0,
          memo: cur.department,
        },
        {
          accountCode: '112',
          accountName: 'Tiền gửi ngân hàng',
          debitVnd: 0,
          creditVnd: cur.amountVnd,
          memo: `Chi theo phiếu ${cur.code}`,
        },
      ],
      totalVnd: cur.amountVnd,
      createdBy: session.payload.fullName || 'Kế toán trưởng',
      createdAt: new Date().toISOString(),
    };
    state.journalEntries = [je, ...state.journalEntries].slice(0, 500);
    list[idx] = { ...cur, journalPosted: true, journalCode: jeCode };
    state.approvals = list;
    appendActivity(
      state,
      'accounting_gl',
      jeCode,
      session.payload.fullName || 'Quản lý',
      `Tự động ghi bút toán kép Nợ ${debitAcc.code} / Có 112 (${cur.amountVnd.toLocaleString('vi-VN')} đ) từ phiếu duyệt ${cur.code}.`
    );
    saveFullState(state);
    res.json({ ok: true, item: list[idx], journalEntry: je, state });
  });

  // --- D13: E-Sign ---
  app.post('/api/erp/esign', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const body = req.body ?? {};
    const title = clampStr(body.title, 180);
    const content = clampStr(body.content, 6000);
    if (!title || !content) {
      res.status(400).json({ error: 'Vui lòng nhập tiêu đề và nội dung văn bản cần ký điện tử.' });
      return;
    }
    const validTypes: ErpESignDocument['docType'][] = ['contract', 'proposal', 'nda', 'hr_offer', 'handover'];
    const state = readFullState();
    const list = state.esignDocs || [];
    const doc: ErpESignDocument = {
      id: uid('esg'),
      code: `KY-${new Date().getFullYear()}-${String(list.length + 1).padStart(3, '0')}`,
      title,
      docType: validTypes.includes(body.docType) ? body.docType : 'contract',
      counterpartyName: clampStr(body.counterpartyName, 120) || 'Đối tác',
      counterpartyEmail: clampStr(body.counterpartyEmail, 120),
      content,
      status: 'pending',
      createdBy: session.payload.fullName || 'Thành viên',
      createdAt: new Date().toISOString(),
    };
    state.esignDocs = [doc, ...list].slice(0, 200);
    saveFullState(state);
    res.status(201).json({ ok: true, doc, state });
  });

  app.post('/api/erp/esign/:id/sign', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const list = state.esignDocs || [];
    const idx = list.findIndex((d) => d.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy tài liệu ký điện tử.' });
      return;
    }
    const signedByName = clampStr(req.body?.signedByName, 100) || session.payload.fullName || 'Người ký';
    const signedByTitle = clampStr(req.body?.signedByTitle, 100) || 'Đại diện ký kết';
    const rawSig = typeof req.body?.signatureDataUrl === 'string' ? req.body.signatureDataUrl : '';
    const safeSig = rawSig.startsWith('data:image/png;base64,') && rawSig.length < 300_000 ? rawSig : undefined;
    const signedAt = new Date().toISOString();
    const verificationHash = crypto
      .createHash('sha256')
      .update(`${list[idx].code}|${signedByName}|${signedAt}|${list[idx].content.slice(0, 200)}`)
      .digest('hex')
      .slice(0, 24)
      .toUpperCase();

    list[idx] = {
      ...list[idx],
      status: 'signed',
      signatureDataUrl: safeSig,
      signedByName,
      signedByTitle,
      signedAt,
      verificationHash,
    };
    state.esignDocs = list;
    appendActivity(
      state,
      'esign',
      list[idx].code,
      signedByName,
      `Ký điện tử văn bản "${list[idx].title}" (SHA-256: ${verificationHash}).`
    );
    saveFullState(state);
    res.json({ ok: true, doc: list[idx], state });
  });

  app.post('/api/erp/esign/:id/send-approval', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const doc = (state.esignDocs || []).find((d) => d.id === req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Không tìm thấy văn bản ký điện tử.' });
      return;
    }
    const approvals = state.approvals || [];
    const approval: ErpApprovalRecord = {
      id: uid('apr'),
      code: `PD-${new Date().getFullYear()}-${String(approvals.length + 1).padStart(3, '0')}`,
      category: 'contract',
      title: `Phê duyệt trước khi ký: ${doc.title}`.slice(0, 160),
      requesterName: session.payload.fullName || doc.createdBy,
      department: 'Kinh doanh & Pháp chế',
      amountVnd: Math.round(clampNum(req.body?.amountVnd, 0)),
      neededByDate: new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10),
      description: `Văn bản ${doc.code} với đối tác ${doc.counterpartyName}. ${doc.content.slice(0, 200)}`,
      approverLevel1: 'Trưởng bộ phận',
      approverLevel2: 'Ban Giám đốc',
      status: 'pending_l1',
      decisionNotes: [],
      createdAt: new Date().toISOString(),
    };
    state.approvals = [approval, ...approvals].slice(0, 300);
    appendActivity(
      state,
      'esign',
      doc.code,
      session.payload.fullName || 'Thành viên',
      `Chuyển văn bản "${doc.title}" sang trình Phê duyệt (${approval.code}).`
    );
    saveFullState(state);
    res.status(201).json({ ok: true, approval, state });
  });

  // --- D14: Equipment Maintenance ---
  app.post('/api/erp/maintenance/equipment', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const body = req.body ?? {};
    const name = clampStr(body.name, 140);
    if (!name) {
      res.status(400).json({ error: 'Vui lòng nhập tên thiết bị / máy móc.' });
      return;
    }
    const state = readFullState();
    const eqList = state.maintenanceEquipment || [];
    const item: ErpMaintenanceEquipment = {
      id: uid('eq'),
      code: clampStr(body.code, 30).toUpperCase() || `TB-${String(eqList.length + 1).padStart(3, '0')}`,
      name,
      category: clampStr(body.category, 60) || 'Thiết bị vận hành',
      location: clampStr(body.location, 100) || 'Kho / Văn phòng',
      serialNumber: clampStr(body.serialNumber, 60) || 'N/A',
      nextPreventiveDate:
        clampStr(body.nextPreventiveDate, 20) || new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
      status: 'operational',
    };
    state.maintenanceEquipment = [item, ...eqList].slice(0, 200);
    saveFullState(state);
    res.status(201).json({ ok: true, item, state });
  });

  app.post('/api/erp/maintenance/requests', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const body = req.body ?? {};
    const state = readFullState();
    const eqList = state.maintenanceEquipment || [];
    const eq = eqList.find((e) => e.id === String(body.equipmentId || ''));
    const issueSummary = clampStr(body.issueSummary, 300);
    if (!eq || !issueSummary) {
      res.status(400).json({ error: 'Vui lòng chọn thiết bị và mô tả nội dung bảo trì / sự cố.' });
      return;
    }
    const reqList = state.maintenanceRequests || [];
    const reqItem: ErpMaintenanceRequest = {
      id: uid('mr'),
      code: `BT-TB-${String(reqList.length + 1).padStart(3, '0')}`,
      equipmentId: eq.id,
      equipmentName: eq.name,
      type: body.type === 'preventive' ? 'preventive' : 'corrective',
      priority: body.priority === 'urgent' || body.priority === 'low' ? body.priority : 'normal',
      issueSummary,
      technician: clampStr(body.technician, 80) || session.payload.fullName || 'Kỹ thuật viên',
      scheduledDate: clampStr(body.scheduledDate, 20) || new Date().toISOString().slice(0, 10),
      estimatedCostVnd: Math.round(clampNum(body.estimatedCostVnd, 0)),
      stage: 'new',
      createdAt: new Date().toISOString(),
    };
    if (reqItem.type === 'corrective') {
      eq.status = 'under_repair';
    }
    state.maintenanceRequests = [reqItem, ...reqList].slice(0, 300);
    saveFullState(state);
    res.status(201).json({ ok: true, request: reqItem, state });
  });

  app.patch('/api/erp/maintenance/requests/:id', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const reqList = state.maintenanceRequests || [];
    const idx = reqList.findIndex((r) => r.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy phiếu bảo dưỡng.' });
      return;
    }
    const nextStage: ErpMaintenanceRequest['stage'] =
      req.body?.stage === 'in_progress' || req.body?.stage === 'done' ? req.body.stage : 'new';
    const prevStage = reqList[idx].stage;
    reqList[idx].stage = nextStage;
    if (nextStage === 'done') {
      const eq = (state.maintenanceEquipment || []).find((e) => e.id === reqList[idx].equipmentId);
      if (eq) eq.status = 'operational';

      // Cross-module automation: Post maintenance expense to GL & update Department Budget
      const mReq = reqList[idx];
      if (prevStage !== 'done' && mReq.estimatedCostVnd > 0 && !mReq.journalCode) {
        const jeCode = `BT-BD-${String(state.journalEntries.length + 1).padStart(4, '0')}`;
        mReq.journalCode = jeCode;
        state.journalEntries = [
          {
            id: uid('je'),
            code: jeCode,
            date: new Date().toISOString().slice(0, 10),
            reference: mReq.code,
            source: 'purchase' as const,
            description: `Chi phí bảo dưỡng hoàn tất ${mReq.code} — ${mReq.equipmentName}`,
            lines: [
              {
                accountCode: '642',
                accountName: 'Chi phí quản lý doanh nghiệp',
                debitVnd: mReq.estimatedCostVnd,
                creditVnd: 0,
                memo: mReq.equipmentName,
              },
              {
                accountCode: '112',
                accountName: 'Tiền gửi ngân hàng',
                debitVnd: 0,
                creditVnd: mReq.estimatedCostVnd,
                memo: `Thanh toán bảo dưỡng ${mReq.code}`,
              },
            ],
            totalVnd: mReq.estimatedCostVnd,
            createdBy: session.payload.fullName || 'Kỹ thuật',
            createdAt: new Date().toISOString(),
          },
          ...state.journalEntries,
        ].slice(0, 500);

        // Update matching operational budget actuals
        const targetBudget = (state.budgets || []).find(
          (b) => b.department.toLowerCase().includes('vận hành') || b.department.toLowerCase().includes('sản xuất')
        ) || (state.budgets || [])[0];
        if (targetBudget) {
          targetBudget.actualVnd += mReq.estimatedCostVnd;
        }
      }
    }
    state.maintenanceRequests = reqList;
    appendActivity(
      state,
      'maintenance',
      reqList[idx].code,
      session.payload.fullName || 'Kỹ thuật',
      `Cập nhật phiếu bảo dưỡng ${reqList[idx].equipmentName} sang trạng thái "${nextStage === 'done' ? 'Hoàn tất' : nextStage === 'in_progress' ? 'Đang xử lý' : 'Mới'}"${reqList[idx].journalCode && nextStage === 'done' ? ` & tự hạch toán ${reqList[idx].journalCode}` : ''}.`
    );
    saveFullState(state);
    res.json({ ok: true, request: reqList[idx], state });
  });

  // Cross-module ERP link: Maintenance Request -> Multi-level Approval
  app.post('/api/erp/maintenance/requests/:id/request-approval', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const reqList = state.maintenanceRequests || [];
    const idx = reqList.findIndex((r) => r.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy phiếu bảo dưỡng.' });
      return;
    }
    const mReq = reqList[idx];
    if (mReq.approvalCode) {
      res.status(409).json({ error: `Phiếu bảo dưỡng đã tạo đề xuất duyệt ${mReq.approvalCode}.` });
      return;
    }
    const aprList = state.approvals || [];
    const aprCode = `PD-${new Date().getFullYear()}-${String(aprList.length + 1).padStart(3, '0')}`;
    const newApr: ErpApprovalRecord = {
      id: uid('apr'),
      code: aprCode,
      category: 'expense',
      title: `Duyệt chi phí bảo dưỡng ${mReq.equipmentName} (${mReq.code})`,
      requesterName: session.payload.fullName || 'Kỹ thuật viên',
      department: 'Kỹ thuật & Bảo dưỡng',
      amountVnd: mReq.estimatedCostVnd,
      neededByDate: mReq.scheduledDate,
      description: `Liên kết từ phiếu ${mReq.code}: ${mReq.issueSummary}`,
      approverLevel1: 'Trưởng bộ phận Vận hành',
      approverLevel2: mReq.estimatedCostVnd >= 5_000_000 ? 'Ban Giám đốc' : undefined,
      status: 'pending_l1',
      decisionNotes: [],
      createdAt: new Date().toISOString(),
    };
    state.approvals = [newApr, ...aprList].slice(0, 300);
    reqList[idx] = { ...mReq, approvalCode: aprCode };
    state.maintenanceRequests = reqList;
    appendActivity(
      state,
      'maintenance',
      mReq.code,
      session.payload.fullName || 'Kỹ thuật viên',
      `Tạo phiếu trình duyệt chi phí ${aprCode} (${mReq.estimatedCostVnd.toLocaleString('vi-VN')} đ) từ phiếu bảo dưỡng ${mReq.code}.`
    );
    saveFullState(state);
    res.status(201).json({ ok: true, approval: newApr, state });
  });

  // --- D15: Shift Planning & Employee Referrals ---
  app.post('/api/erp/planning/shifts', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const body = req.body ?? {};
    const employeeName = clampStr(body.employeeName, 100);
    const date = clampStr(body.date, 20);
    if (!employeeName || !date) {
      res.status(400).json({ error: 'Vui lòng nhập nhân viên và ngày phân ca.' });
      return;
    }
    const validShifts: ErpShiftPlan['shiftType'][] = ['morning', 'afternoon', 'evening', 'full_day', 'onsite'];
    const shiftType: ErpShiftPlan['shiftType'] = validShifts.includes(body.shiftType)
      ? body.shiftType
      : 'morning';
    const state = readFullState();
    const list = state.shiftPlans || [];
    const conflict = list.find(
      (s) =>
        s.employeeName.toLowerCase() === employeeName.toLowerCase() &&
        s.date === date &&
        (s.shiftType === shiftType || s.shiftType === 'full_day' || shiftType === 'full_day')
    );
    if (conflict) {
      res.status(409).json({
        error: `Nhân sự ${employeeName} đã được xếp ca trùng trong ngày ${date}.`,
      });
      return;
    }
    const item: ErpShiftPlan = {
      id: uid('sp'),
      employeeName,
      department: clampStr(body.department, 60) || 'Kinh doanh',
      date,
      shiftType,
      hours: clampNum(body.hours, 1, 16) || 8,
      roleNote: clampStr(body.roleNote, 180),
      published: Boolean(body.published),
    };
    state.shiftPlans = [item, ...list].slice(0, 400);
    saveFullState(state);
    res.status(201).json({ ok: true, shift: item, state });
  });

  app.post('/api/erp/planning/shifts/publish-all', (req, res) => {
    const session = deps.requireManagerSession(req, res);
    if (!session) return;
    const state = readFullState();
    state.shiftPlans = (state.shiftPlans || []).map((s) => ({ ...s, published: true }));
    saveFullState(state);
    res.json({ ok: true, state });
  });

  app.post('/api/erp/referrals', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const body = req.body ?? {};
    const candidateName = clampStr(body.candidateName, 100);
    if (!candidateName) {
      res.status(400).json({ error: 'Vui lòng nhập họ tên ứng viên được giới thiệu.' });
      return;
    }
    const state = readFullState();
    const list = state.referrals || [];
    const item: ErpReferralRecord = {
      id: uid('ref'),
      referrerName: session.payload.fullName || 'Nhân viên',
      candidateName,
      candidatePhone: clampStr(body.candidatePhone, 30),
      position: clampStr(body.position, 100) || 'Nhân viên Kinh doanh',
      stage: 'submitted',
      pointsEarned: 100,
      rewardStatus: 'accumulating',
      createdAt: new Date().toISOString(),
    };
    state.referrals = [item, ...list].slice(0, 200);
    // Also push straight into Recruitment Kanban so HR tracks immediately
    state.candidates = [
      {
        id: uid('cand'),
        fullName: candidateName,
        phone: item.candidatePhone,
        position: item.position,
        department: 'Giới thiệu nội bộ',
        expectedSalaryVnd: 0,
        stage: 'applied' as const,
        interviewer: item.referrerName,
        notes: `Được giới thiệu bởi ${item.referrerName}`,
        createdAt: new Date().toISOString(),
      },
      ...state.candidates,
    ].slice(0, 300);
    saveFullState(state);
    res.status(201).json({ ok: true, referral: item, state });
  });

  app.patch('/api/erp/referrals/:id', (req, res) => {
    const session = deps.requireManagerSession(req, res);
    if (!session) return;
    const state = readFullState();
    const list = state.referrals || [];
    const idx = list.findIndex((r) => r.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ giới thiệu.' });
      return;
    }
    const stage: ErpReferralRecord['stage'] =
      req.body?.stage === 'interviewing' || req.body?.stage === 'hired' || req.body?.stage === 'not_fit'
        ? req.body.stage
        : list[idx].stage;
    const pointsMap: Record<ErpReferralRecord['stage'], number> = {
      submitted: 100,
      interviewing: 300,
      hired: 1000,
      not_fit: 50,
    };
    list[idx] = {
      ...list[idx],
      stage,
      pointsEarned: pointsMap[stage],
      rewardStatus: req.body?.redeem ? 'redeemed' : list[idx].rewardStatus,
    };
    state.referrals = list;
    saveFullState(state);
    res.json({ ok: true, referral: list[idx], state });
  });

  // --- D16: Workspace Documents, Interactive Spreadsheet & ESG ---
  app.post('/api/erp/docs', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const body = req.body ?? {};
    const title = clampStr(body.title, 160);
    if (!title) {
      res.status(400).json({ error: 'Vui lòng nhập tên tài liệu.' });
      return;
    }
    const validFolders: ErpWorkspaceDocItem['folder'][] = ['contracts', 'finance', 'hr', 'operations'];
    const validFileTypes: ErpWorkspaceDocItem['fileType'][] = ['pdf', 'sheet', 'doc', 'spec'];
    const state = readFullState();
    const list = state.workspaceDocs || [];
    const doc: ErpWorkspaceDocItem = {
      id: uid('wdoc'),
      folder: validFolders.includes(body.folder) ? body.folder : 'operations',
      title,
      ownerName: session.payload.fullName || 'Thành viên',
      fileType: validFileTypes.includes(body.fileType) ? body.fileType : 'doc',
      summary: clampStr(body.summary, 300),
      externalUrl: clampStr(body.externalUrl, 400) || undefined,
      updatedAt: new Date().toISOString(),
    };
    state.workspaceDocs = [doc, ...list].slice(0, 300);
    saveFullState(state);
    res.status(201).json({ ok: true, doc, state });
  });

  // Cross-module ERP link: Workspace Document -> E-Sign workflow
  app.post('/api/erp/docs/:id/send-esign', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const doc = (state.workspaceDocs || []).find((d) => d.id === req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Không tìm thấy tài liệu.' });
      return;
    }
    const list = state.esignDocs || [];
    const code = `KY-${new Date().getFullYear()}-${String(list.length + 1).padStart(3, '0')}`;
    const esignDoc: ErpESignDocument = {
      id: uid('esg'),
      code,
      title: doc.title,
      docType: doc.folder === 'contracts' ? 'contract' : doc.folder === 'hr' ? 'hr_offer' : 'proposal',
      counterpartyName: clampStr(req.body?.counterpartyName, 120) || 'Đối tác / Nội bộ',
      counterpartyEmail: clampStr(req.body?.counterpartyEmail, 120),
      content: `${doc.title}\n\nTóm tắt nội dung:\n${doc.summary || 'Văn bản chuyển trực tiếp từ Kho Tài liệu KOVA để ký xác nhận điện tử.'}`,
      status: 'pending',
      createdBy: session.payload.fullName || 'Thành viên',
      createdAt: new Date().toISOString(),
    };
    state.esignDocs = [esignDoc, ...list].slice(0, 200);
    appendActivity(
      state,
      'esign',
      code,
      session.payload.fullName || 'Thành viên',
      `Chuyển tài liệu "${doc.title}" sang quy trình Ký tên điện tử (${code}).`
    );
    saveFullState(state);
    res.status(201).json({ ok: true, doc: esignDoc, state });
  });

  // Create new Interactive Spreadsheet
  app.post('/api/erp/spreadsheets', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const title = clampStr(req.body?.title, 140);
    if (!title) {
      res.status(400).json({ error: 'Vui lòng nhập tên bảng tính mới.' });
      return;
    }
    const template = String(req.body?.template || 'budget');
    const templates: Record<string, { columns: string[]; rows: Array<Array<string | number>> }> = {
      budget: {
        columns: ['Hạng mục', 'Kế hoạch (VNĐ)', 'Thực hiện (VNĐ)', 'Ghi chú'],
        rows: [
          ['Doanh thu dự kiến', 200_000_000, 0, ''],
          ['Chi phí triển khai', 50_000_000, 0, ''],
        ],
      },
      pricing: {
        columns: ['Sản phẩm / Mã SKU', 'Giá vốn (VNĐ)', 'Giá sỉ Đại lý (VNĐ)', 'Giá bán lẻ (VNĐ)'],
        rows: [
          ['Sản phẩm mẫu A', 120_000, 185_000, 240_000],
          ['Sản phẩm mẫu B', 95_000, 145_000, 195_000],
        ],
      },
      kpi: {
        columns: ['Nhân sự / Bộ phận', 'Chỉ tiêu KPI', 'Thực đạt', 'Nhận xét'],
        rows: [
          ['Kinh doanh B2B', 100, 88, 'Đạt tiến độ tốt'],
          ['Kho & Vận hành', 100, 95, 'Giao đúng hẹn'],
        ],
      },
    };
    const tpl = templates[template] || templates.budget;
    const state = readFullState();
    const newSheet: ErpSpreadsheetSheet = {
      id: uid('sh'),
      title,
      columns: tpl.columns,
      rows: tpl.rows,
      updatedAt: new Date().toISOString(),
    };
    state.spreadsheets = [newSheet, ...(state.spreadsheets || [])].slice(0, 40);
    appendActivity(
      state,
      'docs_sheets_esg',
      newSheet.id.toUpperCase(),
      session.payload.fullName || 'Thành viên',
      `Tạo bảng tính tương tác mới: "${title}".`
    );
    saveFullState(state);
    res.status(201).json({ ok: true, sheet: newSheet, state });
  });

  app.post('/api/erp/spreadsheets/:id/save', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const sheets = state.spreadsheets || [];
    const idx = sheets.findIndex((s) => s.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy bảng tính.' });
      return;
    }
    const rawRows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const cleanRows = (rawRows as unknown[][])
      .slice(0, 100)
      .map((row) =>
        Array.isArray(row)
          ? row.slice(0, 12).map((cell) => {
              if (typeof cell === 'number' && Number.isFinite(cell)) return cell;
              const s = clampStr(cell, 160);
              return s !== '' && !Number.isNaN(Number(s)) ? Number(s) : s;
            })
          : []
      );
    sheets[idx] = {
      ...sheets[idx],
      title: clampStr(req.body?.title, 140) || sheets[idx].title,
      rows: cleanRows,
      updatedAt: new Date().toISOString(),
    };
    state.spreadsheets = sheets;
    saveFullState(state);
    res.json({ ok: true, sheet: sheets[idx], state });
  });

  app.post('/api/erp/esg', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const body = req.body ?? {};
    const metricName = clampStr(body.metricName, 160);
    if (!metricName) {
      res.status(400).json({ error: 'Vui lòng nhập tên chỉ số ESG.' });
      return;
    }
    const pillar: ErpEsgMetric['pillar'] = body.pillar === 'S' || body.pillar === 'G' ? body.pillar : 'E';
    const state = readFullState();
    const list = state.esgMetrics || [];
    const item: ErpEsgMetric = {
      id: uid('esg_m'),
      pillar,
      metricName,
      unit: clampStr(body.unit, 20) || '%',
      period: clampStr(body.period, 20) || new Date().toISOString().slice(0, 7),
      targetValue: clampNum(body.targetValue, 0),
      actualValue: clampNum(body.actualValue, 0),
      note: clampStr(body.note, 300),
    };
    state.esgMetrics = [item, ...list].slice(0, 150);
    saveFullState(state);
    res.status(201).json({ ok: true, metric: item, state });
  });

  // --- D17: KOVA Studio (Custom App & Form Builder) ---
  app.post('/api/erp/studio/apps', (req, res) => {
    const session = deps.requireManagerSession(req, res);
    if (!session) return;
    const body = req.body ?? {};
    const name = clampStr(body.name, 140);
    const rawFields = Array.isArray(body.fields) ? body.fields : [];
    const validFieldTypes: ErpStudioField['type'][] = ['text', 'number', 'date', 'select', 'checkbox'];
    const fields: ErpStudioField[] = (rawFields as Record<string, unknown>[])
      .slice(0, 15)
      .map((f, idx) => ({
        id: `f_${idx + 1}_${Date.now().toString(36)}`,
        label: clampStr(f.label, 80),
        type: validFieldTypes.includes(f.type as ErpStudioField['type'])
          ? (f.type as ErpStudioField['type'])
          : 'text',
        options: Array.isArray(f.options)
          ? f.options.map((o: unknown) => clampStr(o, 60)).filter(Boolean).slice(0, 10)
          : undefined,
        required: Boolean(f.required),
      }))
      .filter((f) => Boolean(f.label));

    if (!name || fields.length === 0) {
      res.status(400).json({ error: 'Ứng dụng Studio cần tên và ít nhất 1 trường dữ liệu.' });
      return;
    }
    const state = readFullState();
    const apps = state.studioApps || [];
    const customApp: ErpStudioApp = {
      id: uid('st_app'),
      name,
      description: clampStr(body.description, 260),
      fields,
      records: [],
      createdAt: new Date().toISOString(),
    };
    state.studioApps = [customApp, ...apps].slice(0, 50);
    saveFullState(state);
    res.status(201).json({ ok: true, app: customApp, state });
  });

  app.post('/api/erp/studio/apps/:id/records', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const apps = state.studioApps || [];
    const target = apps.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy ứng dụng Studio.' });
      return;
    }
    const rawVals = req.body?.values && typeof req.body.values === 'object' ? req.body.values : {};
    const cleanValues: Record<string, string | number | boolean> = {};
    for (const f of target.fields) {
      const v = rawVals[f.id];
      if (f.type === 'checkbox') {
        cleanValues[f.id] = Boolean(v);
      } else if (f.type === 'number') {
        cleanValues[f.id] = clampNum(v, -1_000_000_000, 100_000_000_000);
      } else {
        cleanValues[f.id] = clampStr(v, 240);
      }
    }
    target.records = [
      {
        id: uid('st_rec'),
        values: cleanValues,
        createdBy: session.payload.fullName || 'Thành viên',
        createdAt: new Date().toISOString(),
      },
      ...target.records,
    ].slice(0, 500);
    saveFullState(state);
    res.status(201).json({ ok: true, app: target, state });
  });

  // --- Record-level Chatter Notes & Scheduled Activities ---
  app.post('/api/erp/chatter/notes', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const body = req.body ?? {};
    const recordId = clampStr(body.recordId, 120);
    const recordCode = clampStr(body.recordCode, 60) || recordId;
    const text = clampStr(body.body, 1500);
    const moduleId = clampStr(body.module, 40) as ErpSubModuleId;
    if (!recordId || !text) {
      res.status(400).json({ error: 'Vui lòng nhập nội dung ghi chú / bình luận.' });
      return;
    }
    const state = readFullState();
    const note: ErpRecordNote = {
      id: uid('note'),
      module: moduleId || 'approvals',
      recordId,
      recordCode,
      authorName: session.payload.fullName || 'Thành viên KOVA',
      body: text,
      isInternal: Boolean(body.isInternal),
      createdAt: new Date().toISOString(),
    };
    state.recordNotes = [note, ...(state.recordNotes || [])].slice(0, 600);
    appendActivity(
      state,
      note.module,
      note.recordCode,
      note.authorName,
      `${note.isInternal ? '[Ghi chú nội bộ]' : '[Bình luận]'} ${text.slice(0, 110)}`
    );
    saveFullState(state);
    res.status(201).json({ ok: true, note, state });
  });

  app.post('/api/erp/chatter/activities', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const body = req.body ?? {};
    const recordId = clampStr(body.recordId, 120);
    const recordCode = clampStr(body.recordCode, 60) || recordId;
    const summary = clampStr(body.summary, 240);
    const dueDate = clampStr(body.dueDate, 20) || new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
    const moduleId = clampStr(body.module, 40) as ErpSubModuleId;
    const validTypes: ErpScheduledActivity['activityType'][] = ['call', 'email', 'meeting', 'todo'];
    const activityType: ErpScheduledActivity['activityType'] = validTypes.includes(body.activityType)
      ? body.activityType
      : 'todo';
    if (!recordId || !summary) {
      res.status(400).json({ error: 'Vui lòng nhập nội dung lịch nhắc việc.' });
      return;
    }
    const state = readFullState();
    const activity: ErpScheduledActivity = {
      id: uid('sact'),
      module: moduleId || 'approvals',
      recordId,
      recordCode,
      activityType,
      summary,
      dueDate,
      assigneeName: clampStr(body.assigneeName, 100) || session.payload.fullName || 'Thành viên KOVA',
      status: 'open',
      createdBy: session.payload.fullName || 'Thành viên KOVA',
      createdAt: new Date().toISOString(),
    };
    state.scheduledActivities = [activity, ...(state.scheduledActivities || [])].slice(0, 500);
    appendActivity(
      state,
      activity.module,
      activity.recordCode,
      activity.createdBy,
      `Đặt lịch nhắc việc (${dueDate}): ${summary}`
    );
    saveFullState(state);
    res.status(201).json({ ok: true, activity, state });
  });

  app.patch('/api/erp/chatter/activities/:id', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const state = readFullState();
    const list = state.scheduledActivities || [];
    const idx = list.findIndex((a) => a.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Không tìm thấy lịch nhắc việc.' });
      return;
    }
    const nextStatus = req.body?.status === 'done' ? 'done' : 'open';
    list[idx] = {
      ...list[idx],
      status: nextStatus,
      completedAt: nextStatus === 'done' ? new Date().toISOString() : undefined,
    };
    state.scheduledActivities = list;
    saveFullState(state);
    res.json({ ok: true, activity: list[idx], state });
  });

  // --- Bulk Approval Decisions (Manager-only) ---
  app.post('/api/erp/approvals/bulk-decide', (req, res) => {
    const session = deps.requireManagerSession(req, res);
    if (!session) return;
    const ids = Array.isArray(req.body?.ids)
      ? req.body.ids.map((v: unknown) => clampStr(v, 100)).filter(Boolean).slice(0, 50)
      : [];
    const decision = req.body?.decision === 'rejected' ? 'rejected' : 'approved';
    const note = clampStr(req.body?.note, 300) || (decision === 'approved' ? 'Phê duyệt hàng loạt.' : 'Từ chối hàng loạt.');
    if (ids.length === 0) {
      res.status(400).json({ error: 'Vui lòng chọn ít nhất một phiếu để xử lý hàng loạt.' });
      return;
    }
    const idSet = new Set(ids);
    const state = readFullState();
    const list = state.approvals || [];
    let updatedCount = 0;
    const actor = session.payload.fullName || 'Quản lý';
    const nowIso = new Date().toISOString();

    state.approvals = list.map((cur) => {
      if (!idSet.has(cur.id)) return cur;
      if (cur.status !== 'pending_l1' && cur.status !== 'pending_l2') return cur;
      updatedCount += 1;
      const nextStatus: ErpApprovalRecord['status'] =
        decision === 'rejected'
          ? 'rejected'
          : cur.status === 'pending_l1' && cur.approverLevel2
            ? 'pending_l2'
            : 'approved';
      return {
        ...cur,
        status: nextStatus,
        decisionNotes: [...cur.decisionNotes, { actor, decision, note, at: nowIso }],
      };
    });

    if (updatedCount > 0) {
      appendActivity(
        state,
        'approvals',
        `BULK-${updatedCount}`,
        actor,
        `${decision === 'approved' ? 'Phê duyệt' : 'Từ chối'} hàng loạt ${updatedCount} phiếu đề xuất.`
      );
      saveFullState(state);
    }
    res.json({ ok: true, updatedCount, state });
  });

  // --- Cloud Hydration Endpoint (Restores Firestore snapshot into Serverless cold-start container) ---
  app.post('/api/erp/state/hydrate', (req, res) => {
    const session = deps.requireMemberSession(req, res);
    if (!session) return;
    const incoming = req.body?.snapshot;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      res.status(400).json({ error: 'Dữ liệu đồng bộ đám mây không hợp lệ.' });
      return;
    }
    const current = readFullState();
    const allowedArrayKeys: Array<keyof ErpSuiteState> = [
      'boms',
      'manufacturingOrders',
      'qcChecks',
      'glAccounts',
      'journalEntries',
      'rfqs',
      'leaveRequests',
      'employeeContracts',
      'candidates',
      'appraisals',
      'restaurantTables',
      'rentals',
      'fleetVehicles',
      'fleetLogs',
      'timesheets',
      'budgets',
      'discussChannels',
      'discussMessages',
      'knowledgeArticles',
      'lmsCourses',
      'events',
      'surveys',
      'approvals',
      'esignDocs',
      'maintenanceEquipment',
      'maintenanceRequests',
      'shiftPlans',
      'referrals',
      'workspaceDocs',
      'spreadsheets',
      'esgMetrics',
      'studioApps',
      'activityLogs',
      'recordNotes',
      'scheduledActivities',
      'warehouses',
      'stockLots',
      'stockMoves',
      'warehouseTransfers',
      'salesOrders',
      'debtEntries',
      'fnbRecipes',
      'cashVaults',
      'cashTransactions',
      'cashShifts',
      'storeRemittances',
      'kdsTickets',
      'branchTransfers',
      'wastageRecords',
      'loyaltyMembers',
      'giftVouchers',
      'promoRules',
      'retailReceipts',
      'reorderRules',
      'fixedAssets',
      'bankReconciliations',
      'automationRules',
      'stocktakes',
      'sopChecklists',
      'deliveryOrders',
      'vatInvoices',
      'dmsRoutes',
      'franchiseContracts',
      'branchScopes',
      'accountingPeriods',
      'purchaseRequisitions',
      'vendorPricelists',
      'purchaseReturns',
      'landedCosts',
      'salesQuotations',
      'salesPricelists',
      'salesReturns',
      'salesCommissionRules',
      'warehouseBins',
      'uomConversions',
      'stockReservations',
      'wavePicks',
      'paymentRuns',
      'prepaidExpenses',
      'employeeAdvances',
      'periodClosings',
    ];
    const next: ErpSuiteState = { ...current };
    for (const key of allowedArrayKeys) {
      const candidate = (incoming as Record<string, unknown>)[key];
      if (Array.isArray(candidate) && candidate.length > 0) {
        (next as unknown as Record<string, unknown>)[key] = candidate.slice(0, 500);
      }
    }
    saveFullState(next);
    res.json({ ok: true, state: next });
  });
}
