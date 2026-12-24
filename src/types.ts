export type SubmissionStatus =
  | 'Submitted'
  | 'With Editor'
  | 'Under Review'
  | 'Major Revision'
  | 'Minor Revision'
  | 'Accepted'
  | 'Published'
  | 'Desk Reject'
  | 'Rejected'
  | 'Transferred';

export type RejectionTag =
  | 'Scope不符'
  | '创新性不足'
  | '审稿周期过长'
  | '数据/方法质疑'
  | '其他';

export interface StatusEvent {
  id: string;
  status: SubmissionStatus;
  date: string; // YYYY-MM-DD
  note?: string;
}

export interface SubmissionRecord {
  id: string;
  journalName: string;
  isSpecialIssue: boolean;
  specialIssueName?: string;
  manuscriptId?: string;
  isDirectPublished?: boolean;
  publishedDate?: string;
  publishedTags?: string[];
  doiOrUrl?: string;
  events: StatusEvent[];
  rejectionTags: RejectionTag[];
  notes: string;
  createdAt: string;
}

export type IndexDatabasePreference =
  | 'SCIE（含原SCI）'
  | 'SSCI'
  | 'ESCI'
  | 'EI / Scopus'
  | '双检索优先（SCIE + SSCI）';

export type JournalIndexType =
  | 'SCIE'
  | 'SSCI'
  | 'SCIE+SSCI'
  | 'ESCI'
  | 'EI'
  | 'Scopus'
  | 'EI+Scopus';

export type CasPartitionOption =
  | '一区 Top'
  | '一区'
  | '二区 Top'
  | '二区'
  | '三区'
  | '四区';

export type JcrPartitionOption = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export type RecommendCountOption = 6 | 9 | 12;

export interface JournalRecommendation {
  name: string;
  publisher: string;
  issn: string;
  indexType: JournalIndexType;
  isPureEsci?: boolean;
  journalPositioning?: string; // e.g., '主学科传统权威' | '交叉/综合高契合'
  submissionTier?: string; // e.g., '冲刺' | '稳妥' | '保底'
  coveredDisciplines?: string[];
  impactFactor: string;
  casQuartile: string;
  jcrQuartile: string;
  reviewSpeed: string;
  openAccess: string;
  apcEstimate: string;
  matchScore: number;
  matchReason: string;
  rejectionMitigation: string;
  submissionTips: string;
  officialUrl?: string;
}

export type AppLanguage = 'zh' | 'en';

export type AcademicLetterType = 'cover-letter' | 'pre-submission' | 'reminder';

export interface SpecialIssueRecommendation {
  title: string;
  journalName: string;
  publisher: string;
  indexType?: JournalIndexType;
  impactFactor: string;
  casQuartile: string;
  jcrQuartile?: string;
  deadline: string;
  guestEditors: string;
  fitReason: string;
  rejectionMitigation: string;
  officialUrl?: string;
}

export interface ReferenceInsight {
  journalName: string;
  citationCount: number;
  sharePercent: number;
  avgImpactFactor: string;
  casQuartile: string;
  jcrQuartile?: string;
  editorialNote: string;
  officialUrl?: string;
}

export interface RecommendationResult {
  strategySummary: string;
  journals: JournalRecommendation[];
  specialIssues: SpecialIssueRecommendation[];
  referenceInsights: ReferenceInsight[];
  inferredDisciplines?: {
    primaryDisciplines: string[];
    interdisciplinaryFocus: string[];
  };
  generatedAt: string;
  excludedJournals?: string[];
}

export interface ManuscriptInput {
  title: string;
  abstract: string;
  keywords: string;
  references: string;
  discipline: string;
  primaryDisciplines: string[];
  interdisciplinaryFocus: string[];
  targetIndexes: IndexDatabasePreference[];
  excludePureEsci: boolean;
  casPartitions: CasPartitionOption[];
  jcrPartitions: JcrPartitionOption[];
  preferCasTop: boolean;
  avoidWarningJournals: boolean;
  targetPartition: string;
  oaPreference: string;
  speedPriority: string;
  recommendCount?: RecommendCountOption;
  autoExcludeSubmitted?: boolean;
  excludedJournals?: string[];
  unexcludedSubmittedJournals?: string[];
}

export type ChecklistCategoryId =
  | 'structure'
  | 'blinding'
  | 'formatting'
  | 'figures'
  | 'references'
  | 'attachments';

export type ChecklistSourceTag = 'official_guide' | 'verify_official' | 'custom';

export interface ChecklistItem {
  id: string;
  categoryId: ChecklistCategoryId;
  title: string;
  detail: string;
  sourceTag: ChecklistSourceTag;
  checked: boolean;
}

export interface JournalChecklistRecord {
  journalName: string;
  officialUrl?: string;
  guideExcerpt?: string;
  usedOfficialGuide: boolean;
  summaryNote?: string;
  items: ChecklistItem[];
  updatedAt: string;
}

export interface PaperProject {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  input: ManuscriptInput;
  recommendation: RecommendationResult | null;
  submissions: SubmissionRecord[];
  hasShownCongratsPrompt?: boolean;
  checklists?: Record<string, JournalChecklistRecord>;
  activeChecklistJournal?: string;
}

export interface ReminderLetterResponse {
  subject: string;
  body: string;
  chineseSummary: string;
  tips: string[];
}

export type ActiveResultTab =
  | 'journals'
  | 'special-issues'
  | 'references'
  | 'tracking'
  | 'checklist';

export type JournalPlatform =
  | 'Editorial Manager'
  | 'ScholarOne'
  | 'Elsevier/EM'
  | 'Springer Nature'
  | 'Wiley'
  | 'MDPI'
  | 'Frontiers'
  | '其他';

export interface EncryptedBlob {
  iv: string; // base64 12-byte IV
  ct: string; // base64 AES-GCM ciphertext
}

export interface JournalCredential {
  id: string;
  journalName: string;
  portalUrl: string;
  platform: JournalPlatform;
  username: string;
  /** Plaintext password when unlocked in memory (or when Vault Lock is disabled) */
  password: string;
  /** Encrypted password persisted when Vault Lock (AES-GCM) is enabled */
  encryptedPassword?: EncryptedBlob;
  orcidLogin: boolean;
  notes: string;
  updatedAt: string;
}

export interface StoredVaultEntry {
  id: string;
  journalName: string;
  portalUrl: string;
  platform: JournalPlatform;
  username: string;
  password?: string;
  encryptedPassword?: EncryptedBlob;
  orcidLogin: boolean;
  notes: string;
  updatedAt: string;
}

export interface StoredVault {
  version: 1;
  lockEnabled: boolean;
  salt?: string;
  verifier?: EncryptedBlob;
  entries: StoredVaultEntry[];
}
