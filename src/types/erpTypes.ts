export type ErpIndustryPreset =
  | 'all'
  | 'retail_pos'
  | 'manufacturing'
  | 'fnb_restaurant'
  | 'service_agency';

export type ErpSubModuleId =
  | 'mrp_qc'
  | 'accounting_gl'
  | 'procurement_rfq'
  | 'hrm_suite'
  | 'pos_restaurant'
  | 'rental'
  | 'fleet'
  | 'timesheet_budget'
  | 'discuss'
  | 'knowledge_lms'
  | 'events_surveys';

export interface ErpModulesConfig {
  preset: ErpIndustryPreset;
  disabledModules: string[];
  updatedAt: string;
}

// --- Gói A1: Manufacturing (MRP / BoM) & Quality Control (QC) ---
export interface ErpBomMaterial {
  id: string;
  materialSku: string;
  materialName: string;
  qtyPerUnit: number;
  unit: string;
  unitCostVnd: number;
}

export interface ErpBom {
  id: string;
  code: string;
  productSku: string;
  productName: string;
  laborCostPerUnitVnd: number;
  overheadCostPerUnitVnd: number;
  materials: ErpBomMaterial[];
  updatedAt: string;
}

export interface ErpManufacturingOrder {
  id: string;
  code: string;
  bomId: string;
  productName: string;
  productSku: string;
  plannedQty: number;
  producedQty: number;
  scrapQty: number;
  status: 'draft' | 'in_progress' | 'qc_pending' | 'done';
  unitCostVnd: number;
  totalCostVnd: number;
  assignee: string;
  dueDate: string;
  journalPosted?: boolean;
  createdAt: string;
}

export interface ErpQcCheck {
  id: string;
  code: string;
  referenceType: 'manufacturing' | 'purchase_receipt';
  referenceCode: string;
  itemName: string;
  inspectedQty: number;
  passedQty: number;
  failedQty: number;
  result: 'pass' | 'fail' | 'conditional';
  inspector: string;
  defectNotes: string;
  checkedAt: string;
}

// --- Gói A2: Double-Entry Accounting (TT200 / TT133) ---
export interface ErpGlAccount {
  code: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  openingDebitVnd: number;
  openingCreditVnd: number;
}

export interface ErpJournalLine {
  accountCode: string;
  accountName: string;
  debitVnd: number;
  creditVnd: number;
  memo?: string;
}

export interface ErpJournalEntry {
  id: string;
  code: string;
  date: string;
  reference: string;
  source: 'manual' | 'sales' | 'purchase' | 'manufacturing' | 'payroll' | 'restaurant' | 'rental';
  description: string;
  lines: ErpJournalLine[];
  totalVnd: number;
  createdBy: string;
  createdAt: string;
}

// --- Gói A3: Procurement RFQ & 3-Way Matching ---
export interface ErpRfqVendorQuote {
  id: string;
  vendorName: string;
  unitPriceVnd: number;
  leadTimeDays: number;
  paymentTerms: string;
  selected: boolean;
}

export interface ErpRfqRecord {
  id: string;
  code: string;
  itemName: string;
  sku: string;
  requestedQty: number;
  unit: string;
  status: 'comparing' | 'po_issued' | 'received' | 'matched_paid';
  quotes: ErpRfqVendorQuote[];
  poQty: number;
  poUnitPriceVnd: number;
  receivedQty: number;
  vendorBillQty: number;
  vendorBillAmountVnd: number;
  threeWayStatus: 'pending' | 'matched' | 'discrepancy';
  createdAt: string;
}

// --- Gói A4: Comprehensive HRM (Leaves, Contracts, Recruitment, Appraisal) ---
export interface ErpLeaveRequest {
  id: string;
  employeeName: string;
  department: string;
  leaveType: 'annual' | 'sick' | 'unpaid' | 'business_trip';
  fromDate: string;
  toDate: string;
  days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  annualBalanceRemaining: number;
  reviewedBy?: string;
  createdAt: string;
}

export interface ErpEmployeeContract {
  id: string;
  employeeCode: string;
  fullName: string;
  department: string;
  title: string;
  managerName: string;
  contractType: 'probation' | '1_year' | '3_year' | 'indefinite';
  startDate: string;
  endDate: string;
  baseSalaryVnd: number;
  annualLeaveQuota: number;
  annualLeaveUsed: number;
  status: 'active' | 'expiring_soon' | 'ended';
}

export interface ErpRecruitmentCandidate {
  id: string;
  fullName: string;
  phone: string;
  position: string;
  department: string;
  expectedSalaryVnd: number;
  stage: 'applied' | 'screening' | 'interview' | 'offer' | 'hired';
  interviewer: string;
  notes: string;
  createdAt: string;
}

export interface ErpAppraisal {
  id: string;
  employeeName: string;
  department: string;
  period: string;
  kpiScore: number;
  attitudeScore: number;
  teamworkScore: number;
  overallScore: number;
  reviewer: string;
  summary: string;
  createdAt: string;
}

// --- Gói B5: POS Restaurant / F&B ---
export interface ErpRestaurantOrderItem {
  id: string;
  name: string;
  qty: number;
  unitPriceVnd: number;
  kitchenSent: boolean;
  note?: string;
}

export interface ErpRestaurantTable {
  id: string;
  code: string;
  name: string;
  zone: string;
  seats: number;
  status: 'available' | 'occupied' | 'billing';
  guestCount: number;
  openedAt?: string;
  items: ErpRestaurantOrderItem[];
}

export interface ErpRestaurantMenuItem {
  id: string;
  name: string;
  category: string;
  priceVnd: number;
}

// --- Gói B6: Rental Management ---
export interface ErpRentalBooking {
  id: string;
  code: string;
  assetName: string;
  assetCode: string;
  customerName: string;
  customerPhone: string;
  startDate: string;
  endDate: string;
  ratePerDayVnd: number;
  totalRentalVnd: number;
  depositVnd: number;
  status: 'reserved' | 'checked_out' | 'returned' | 'cancelled';
  conditionNote: string;
  createdAt: string;
}

// --- Gói B7: Fleet Management ---
export interface ErpFleetVehicle {
  id: string;
  plateNumber: string;
  model: string;
  driverName: string;
  odometerKm: number;
  inspectionDueDate: string;
  insuranceDueDate: string;
  status: 'active' | 'maintenance' | 'idle';
  fuelCostMonthVnd: number;
  maintenanceCostMonthVnd: number;
}

export interface ErpFleetLog {
  id: string;
  vehicleId: string;
  plateNumber: string;
  type: 'fuel' | 'maintenance' | 'toll_parking' | 'inspection';
  date: string;
  odometerKm: number;
  amountVnd: number;
  note: string;
}

// --- Gói B8: Project Timesheet & Department Budgets ---
export interface ErpTimesheetEntry {
  id: string;
  projectName: string;
  taskTitle: string;
  employeeName: string;
  date: string;
  hours: number;
  hourlyCostVnd: number;
  billableRateVnd: number;
  billable: boolean;
}

export interface ErpDepartmentBudget {
  id: string;
  department: string;
  period: string;
  category: string;
  plannedVnd: number;
  actualVnd: number;
  ownerName: string;
}

// --- Gói C9: Internal Discuss ---
export interface ErpDiscussChannel {
  id: string;
  slug: string;
  name: string;
  description: string;
}

export interface ErpDiscussMessage {
  id: string;
  channelId: string;
  senderName: string;
  senderRole: string;
  content: string;
  referenceTag?: string;
  createdAt: string;
}

// --- Gói C10: Knowledge Base (Wiki) & eLearning (LMS) ---
export interface ErpKnowledgeArticle {
  id: string;
  title: string;
  category: string;
  author: string;
  content: string;
  updatedAt: string;
}

export interface ErpLmsQuestion {
  question: string;
  options: string[];
  correctIndex: number;
}

export interface ErpLmsCourse {
  id: string;
  title: string;
  department: string;
  durationMinutes: number;
  summary: string;
  lessons: string[];
  quiz: ErpLmsQuestion[];
  completions: Array<{
    employeeName: string;
    scorePct: number;
    passed: boolean;
    completedAt: string;
  }>;
}

// --- Gói C11: Events & Surveys ---
export interface ErpEventAttendee {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  ticketCode: string;
  checkedIn: boolean;
  checkedInAt?: string;
}

export interface ErpEventRecord {
  id: string;
  code: string;
  title: string;
  date: string;
  location: string;
  capacity: number;
  ticketPriceVnd: number;
  status: 'upcoming' | 'ongoing' | 'completed';
  attendees: ErpEventAttendee[];
}

export interface ErpSurveyQuestion {
  id: string;
  prompt: string;
  options: string[];
}

export interface ErpSurveyRecord {
  id: string;
  title: string;
  audience: string;
  active: boolean;
  questions: ErpSurveyQuestion[];
  responses: Array<{
    id: string;
    respondentName: string;
    answers: Record<string, string>;
    submittedAt: string;
  }>;
  createdAt: string;
}

export interface ErpSuiteState {
  boms: ErpBom[];
  manufacturingOrders: ErpManufacturingOrder[];
  qcChecks: ErpQcCheck[];
  glAccounts: ErpGlAccount[];
  journalEntries: ErpJournalEntry[];
  rfqs: ErpRfqRecord[];
  leaveRequests: ErpLeaveRequest[];
  employeeContracts: ErpEmployeeContract[];
  candidates: ErpRecruitmentCandidate[];
  appraisals: ErpAppraisal[];
  restaurantTables: ErpRestaurantTable[];
  restaurantMenu: ErpRestaurantMenuItem[];
  rentals: ErpRentalBooking[];
  fleetVehicles: ErpFleetVehicle[];
  fleetLogs: ErpFleetLog[];
  timesheets: ErpTimesheetEntry[];
  budgets: ErpDepartmentBudget[];
  discussChannels: ErpDiscussChannel[];
  discussMessages: ErpDiscussMessage[];
  knowledgeArticles: ErpKnowledgeArticle[];
  lmsCourses: ErpLmsCourse[];
  events: ErpEventRecord[];
  surveys: ErpSurveyRecord[];
}
