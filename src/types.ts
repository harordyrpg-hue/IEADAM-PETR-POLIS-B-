export type UserRole = 'super_admin' | 'media_admin' | 'media_member' | 'secretaria';

export interface PasswordAuditEntry {
  action: 'first_access' | 'super_admin_set_password' | 'super_admin_reset_first_access';
  at: string;
  ip: string;
  byEmail: string;
  byUid: string;
  byRole: string;
}

export interface User {
  uid: string;
  id?: string;
  authUid?: string;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  avatar: string;
  status: 'active' | 'blocked';
  canManageChurchPage?: boolean;
  canManageFinances?: boolean;
  canCreateAlbums?: boolean;
  firstAccessPending?: boolean;
  firstAccessCompletedAt?: string;
  firstAccessVersion?: number;
  mustChangePassword?: boolean;
  passwordSetOnce?: boolean;
  passwordUpdatedAt?: string;
  passwordAuditLog?: PasswordAuditEntry[];
  createdAt: string;
  updatedAt?: string;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  color?: string;
  ownerUid: string;
  isFavorite: boolean;
  inTrash: boolean;
  trashedAt?: string | null;
  driveFolderId?: string | null;
  driveSyncPending?: boolean;
  driveSyncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type MediaCategory = 'photo' | 'video' | 'art' | 'audio' | 'document' | 'archive' | 'other';

export interface FileRecord {
  id: string;
  name: string;
  originalName: string;
  extension: string;
  mimeType: string;
  size: number;
  type: MediaCategory;
  storagePath: string; // Cloud Storage or gdrive:// path
  storageKey?: string; // Compatibility alias
  downloadUrl: string; // Serving / download URL
  thumbnailUrl: string | null;
  driveFileId?: string | null;
  driveMimeType?: string | null;
  driveSize?: number | null;
  legacyUrl?: string | null;
  legacyStoragePath?: string | null;
  thumbnailDriveFileId?: string | null;
  migratedToDriveAt?: string | null;
  folderId: string | null;
  eventId: string | null;
  ownerUid: string;
  ownerName: string;
  userName?: string; // Compatibility alias
  isFavorite: boolean;
  inTrash: boolean;
  trashedAt: string | null;
  tags: string[];
  resolution: string | null;
  duration: string | null;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface ChurchEvent {
  id: string;
  name: string;
  description: string;
  date: string;
  time?: string; // e.g. "19:30" or "08:00"
  location?: string; // e.g. "Templo Central", "Púlpito"
  category: string;
  coverUrl: string;
  responsibles: string[];
  ownerUid: string;
  isFestive?: boolean;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  stats?: {
    totalFiles: number;
    photos: number;
    videos: number;
    arts: number;
    audios: number;
    docs: number;
    totalBytes: number;
  };
}

export interface ShareLink {
  id: string;
  token: string;
  resourceType: 'file' | 'folder' | 'event';
  resourceId: string;
  resourceName: string;
  allowDownload: boolean;
  requireAuth: boolean;
  expiresAt: string | null;
  ownerUid: string;
  createdByName: string;
  createdAt: string;
}

export interface Activity {
  id: string;
  userId: string;
  userName: string;
  action: string;
  actionLabel: string;
  targetType: string;
  targetName: string;
  details: string;
  createdAt: string;
}

export interface StorageStats {
  totalBytesUsed: number;
  totalQuota: number;
  availableBytes: number;
  usedPercentage: number;
  breakdown: {
    photos: { bytes: number; count: number };
    videos: { bytes: number; count: number };
    arts: { bytes: number; count: number };
    audios: { bytes: number; count: number };
    documents: { bytes: number; count: number };
    others: { bytes: number; count: number };
    trash: { bytes: number; count: number };
  };
  counts: {
    totalFiles: number;
    totalFolders: number;
    totalEvents: number;
    totalUsers: number;
    totalShares: number;
  };
  recentActivities: Activity[];
}

export interface SystemSettings {
  churchName: string;
  churchSubtitle: string;
  storageEngine: string;
  totalQuotaBytes: number;
  updatedAt: string;
  projectId?: string;
  storageBucket?: string;
  firestoreDatabaseId?: string;
  authDomain?: string;
  gcsBucket?: string;
  gcsProjectId?: string;
  settings?: any;
  gcsInstructions?: any;
}

export interface UploadQueueItem {
  id: string;
  file: File;
  progress: number;
  status: 'waiting' | 'uploading' | 'processing' | 'completed' | 'error';
  speed?: string;
  error?: string;
  folderId?: string | null;
  eventId?: string | null;
  tags?: string[];
  uploadTask?: any;
}

export type ViewTab =
  | 'dashboard'
  | 'files'
  | 'schedule'
  | 'photos'
  | 'videos'
  | 'arts'
  | 'audios'
  | 'documents'
  | 'events'
  | 'recents'
  | 'favorites'
  | 'shares'
  | 'trash'
  | 'users'
  | 'church'
  | 'admin'
  | 'history'
  | 'settings'
  | 'storage'
  | 'transmission'
  | 'albums'
  | 'album_studio'
  | 'photo_booth'
  | 'store'
  | 'profile'
  | 'finances'
  | 'registrations'
  | 'attendance'
  | 'secretariat'
  | 'survey'
  | 'future_projects'
  | 'bingo';

export interface ChurchLeadershipMember {
  id: string;
  name: string;
  role: string;
  bio?: string;
  photoUrl?: string;
}

export interface ChurchServiceSchedule {
  id: string;
  day: string;
  time: string;
  title: string;
  description?: string;
}

export interface ChurchProfile {
  id: string;
  name: string;
  slogan: string;
  highlightVerse: {
    text: string;
    reference: string;
  };
  welcomeMessage: string;
  history: string;
  mission: string;
  vision: string;
  values: string[];
  leadership: ChurchLeadershipMember[];
  serviceTimes: ChurchServiceSchedule[];
  heroBannerUrl: string;
  logoUrl?: string;
  contact: {
    phone: string;
    whatsapp: string;
    email: string;
    address: string;
    cityState: string;
    mapsEmbedUrl?: string;
    mapsLink?: string;
  };
  social: {
    instagram?: string;
    youtube?: string;
    facebook?: string;
    spotify?: string;
  };
  updatedAt: string;
  updatedBy?: string;
}

export type PublicationStatus = 'draft' | 'published';

export interface ChurchAnnouncement {
  id: string;
  title: string;
  content: string;
  category: string;
  date: string;
  isPinned: boolean;
  status: PublicationStatus;
  scheduledAt?: string | null;
  imageUrl?: string | null;
  authorName: string;
  authorUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChurchPublicEvent {
  id: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  location: string;
  category: string;
  bannerUrl?: string | null;
  registrationLink?: string | null;
  status: PublicationStatus;
  authorName: string;
  authorUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChurchArticle {
  id: string;
  title: string;
  summary: string;
  content: string;
  author: string;
  category: string;
  tags: string[];
  coverImageUrl?: string | null;
  status: PublicationStatus;
  publishedAt: string;
  authorUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChurchAlbumPhoto {
  id: string;
  url: string;
  caption?: string;
}

export interface ChurchAlbumVideo {
  id: string;
  title: string;
  youtubeUrl: string;
  youtubeId: string;
}

export interface ChurchAlbum {
  id: string;
  title: string;
  description: string;
  date: string;
  category: string;
  coverUrl: string;
  photos: ChurchAlbumPhoto[];
  videos: ChurchAlbumVideo[];
  status: PublicationStatus;
  authorName: string;
  authorUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChurchDownload {
  id: string;
  title: string;
  description: string;
  category: 'boletim' | 'estudo' | 'partitura' | 'leitura' | 'outro';
  fileUrl: string;
  fileSize: number;
  format: string;
  downloadCount: number;
  status: PublicationStatus;
  authorName: string;
  authorUid: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// CENTRAL DE AGENDA, ESCALAS & ANOTAÇÕES DA EQUIPE
// ==========================================
export type TeamTaskCategory =
  | 'transmissao'
  | 'som'
  | 'projecao'
  | 'fotografia'
  | 'video'
  | 'design_redes'
  | 'iluminacao'
  | 'outro';

export type TeamTaskPriority = 'baixa' | 'media' | 'alta' | 'urgente';

export type TeamTaskStatus = 'pendente' | 'em_andamento' | 'concluido';

export interface TeamTaskChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface TeamTask {
  id: string;
  title: string;
  description?: string;
  category: TeamTaskCategory;
  eventId?: string | null;
  eventName?: string | null;
  assignedToUid: string;
  assignedToName: string;
  assignedToEmail?: string;
  assignedToAvatar?: string;
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:MM
  priority: TeamTaskPriority;
  status: TeamTaskStatus;
  createdByUid: string;
  createdByName: string;
  isPrivate?: boolean;
  completedAt?: string | null;
  checklist?: TeamTaskChecklistItem[];
  createdAt: string;
  updatedAt: string;
}

export interface TeamNote {
  id: string;
  title: string;
  content: string;
  category?: string;
  color?: 'amber' | 'emerald' | 'sky' | 'rose' | 'purple' | 'stone';
  isPinned: boolean;
  isPrivate?: boolean;
  publicOnly?: boolean;
  targetUids?: string[];
  targetNames?: string[];
  authorUid: string;
  authorName: string;
  relatedEventId?: string | null;
  relatedEventName?: string | null;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// LIVRO FINANCEIRO, CAIXA & GASTOS — PT-B MÍDIA
// ==========================================
export type FinancialTransactionType = 'entrada' | 'saida';

export type FinancialPaymentMethod =
  | 'pix'
  | 'dinheiro'
  | 'cartao_credito'
  | 'cartao_debito'
  | 'transferencia'
  | 'boleto'
  | 'outro';

export type FinancialCategory =
  | 'dizimos_ofertas'
  | 'doacao_especifica'
  | 'equipamentos'
  | 'cabos_conectores'
  | 'streaming_internet'
  | 'iluminacao'
  | 'cenografia'
  | 'manutencao_tecnica'
  | 'servicos_terceiros'
  | 'alimentacao_equipe'
  | 'transporte'
  | 'eventos_especiais'
  | 'outro';

export interface FinancialReceipt {
  url: string;
  name: string;
  type: 'image' | 'pdf' | 'document';
  size?: number;
}

export interface FinancialTransaction {
  id: string;
  type: FinancialTransactionType;
  title: string;
  amount: number; // In BRL (Reais)
  date: string; // YYYY-MM-DD
  category: FinancialCategory | string;
  description: string; // Motivo detalhado (de onde veio ou para onde vai)
  counterparty: string; // De quem veio (origem) ou para quem foi (destino/favorecido)
  paymentMethod: FinancialPaymentMethod;
  receipt?: FinancialReceipt | null;
  status: 'confirmado' | 'pendente' | 'cancelado';
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type FinancialBillType = 'a_pagar' | 'a_receber';
export type FinancialBillPriority = 'baixa' | 'media' | 'alta' | 'urgente';
export type FinancialBillStatus = 'pendente' | 'pago' | 'cancelado';

export interface FinancialBill {
  id: string;
  type: FinancialBillType;
  title: string;
  amount: number;
  category: FinancialCategory | string;
  description: string; // Motivo / finalidade
  counterparty: string; // Favorecido ou Pagador
  dueDate: string | null; // YYYY-MM-DD ou null se for sem previsão
  hasNoForecast: boolean; // Gasto futuro sem data definida
  priority: FinancialBillPriority;
  status: FinancialBillStatus;
  paidAt?: string | null;
  receipt?: FinancialReceipt | null;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialSummary {
  currentBalance: number; // Total Entradas confirmadas - Total Saídas confirmadas
  totalIncome: number;
  totalExpense: number;
  pendingPayable: number;
  pendingReceivable: number;
  futureExpensesWithDate: number;
  futureExpensesWithoutForecast: number;
}

// ==========================================
// SISTEMA DE EVENTOS PÚBLICOS COM INSCRIÇÃO & QR CODE
// ==========================================
export type RegistrationThemeColor =
  | 'amber'
  | 'emerald'
  | 'blue'
  | 'indigo'
  | 'rose'
  | 'purple'
  | 'neutral';

export type EventPaymentType = 'pix' | 'whatsapp';

export type RegistrationPaymentStatus =
  | 'free'                  // Evento gratuito, confirmado direto
  | 'filling'               // Preenchendo formulário (iniciado)
  | 'waiting_confirmation'  // Aguardando confirmação do vendedor/admin
  | 'paid'                  // Pagamento confirmado pelo admin (Pagou)
  | 'rejected'              // Pagamento rejeitado pelo admin (Não pagou)
  | 'abandoned'             // Abandonou formulário
  | 'expired';              // Tempo máximo de espera atingido

export interface RegistrationStandardFieldConfig {
  enabled: boolean;
  required: boolean;
  label: string;
}

export interface RegistrationCustomField {
  id: string;
  label: string;
  type: 'text' | 'select' | 'checkbox' | 'textarea' | 'number';
  required: boolean;
  placeholder?: string;
  options?: string[]; // for 'select'
}

export interface EventCashboxMovement {
  id: string;
  type: 'entrada' | 'estorno';
  amount: number;
  registrationId: string;
  attendeeName: string;
  paymentType?: EventPaymentType;
  reason: string;
  adminName: string;
  timestamp: string;
}

export interface EventRegistrationsSummary {
  total: number;
  waiting: number;
  paid: number;
  rejected: number;
  cashboxBalance: number;
  pendingBalance: number;
  rejectedBalance: number;
}

export interface PublicRegistrationEvent {
  id: string;
  name: string;
  description: string;
  date: string; // YYYY-MM-DD
  time: string; // e.g. "19:00" ou "18:30 às 21:30"
  location: string; // e.g. "IEADAM Petrópolis B - Templo Central"
  bannerUrl: string | null;
  themeColor: RegistrationThemeColor;
  rulesAndNotes: string; // Termos, regras e orientações
  maxRegistrations?: number | null;
  status: 'aberto' | 'encerrado' | 'em_breve';

  // Configurações de Evento Pago / Gratuito
  isPaid?: boolean;
  price?: number; // Preço do ingresso em R$ (ex: 35.00)
  paymentType?: EventPaymentType; // 'pix' ou 'whatsapp'
  pixKey?: string; // Chave Pix (ex: email, celular, CPF, CNPJ, aleatória)
  pixCode?: string; // Código Pix Copia e Cola
  pixBeneficiary?: string; // Nome do recebedor/beneficiário do Pix
  whatsappPaymentNumber?: string; // Número do vendedor WhatsApp (wa.me)
  paymentTimeoutMinutes?: number; // 5, 10, 15, 20 ou customizado (padrão: 10m)
  supportWhatsappNumber?: string; // WhatsApp de suporte quando expirar tempo limite
  cashboxMovements?: EventCashboxMovement[]; // Histórico de entradas e estornos/reversões do caixa do evento

  standardFields: {
    fullName: RegistrationStandardFieldConfig;
    phone: RegistrationStandardFieldConfig;
    email: RegistrationStandardFieldConfig;
    church: RegistrationStandardFieldConfig;
    area: RegistrationStandardFieldConfig;
    responsibleLeader: RegistrationStandardFieldConfig;
    responsiblePastor: RegistrationStandardFieldConfig;
  };
  customFields?: RegistrationCustomField[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface EventRegistration {
  id: string; // e.g. "REG-2026-PTB-XXXXX"
  eventId: string;
  eventName: string;
  fullName: string;
  phone: string;
  email?: string;
  church?: string;
  area?: string;
  responsibleLeader?: string;
  responsiblePastor?: string;
  customResponses?: Record<string, any>;
  status: 'confirmada' | 'presente' | 'cancelada' | 'pendente';
  qrCodeData: string;
  registeredAt: string;
  createdAt?: string;
  checkInAt?: string | null;
  checkedInByUid?: string | null;
  checkedInByName?: string | null;

  // Informações de Pagamento e Fila
  isPaidEvent?: boolean;
  ticketPrice?: number;
  paymentType?: EventPaymentType;
  paymentStatus?: RegistrationPaymentStatus;
  paymentTimeoutMinutes?: number;
  paymentRequestedAt?: string; // ISO string de quando iniciou espera
  paymentExpiresAt?: string;   // ISO string de quando vence o tempo limite
  extendedMinutes?: number;    // Minutos adicionados pelo admin (+5m)
  maxWaitExceeded?: boolean;   // Flag visual se estourou tempo limite
  paidConfirmedAt?: string | null;
  confirmedByAdminUid?: string | null;
  confirmedByAdminName?: string | null;
  rejectionReason?: string;
}

// ==========================================
// SISTEMA DE CHAMADA, PRESENÇA & FALTAS DE MEMBROS
// ==========================================
export type AttendanceDepartmentKind = 'departamento' | 'ministerio' | 'equipe';

export interface AttendanceDepartment {
  id: string;
  name: string;
  kind: AttendanceDepartmentKind;
  order: number;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceMember {
  id: string;
  departmentId: string;
  name: string;
  memberCode?: string;
  roleTitle?: string;
  phone?: string;
  email?: string;
  congregation?: string;
  area?: string;
  notes?: string;
  // Dados Eclesiásticos & Nascimento (editáveis na ficha de membros pelo administrador)
  birthDate?: string;
  gender?: 'Masc.' | 'Fem.' | '';
  conversionDate?: string;
  previouslyBaptized?: 'sim' | 'nao' | '';
  baptismDate?: string;
  recommendingPastor?: string;
  baptismRegistrationId?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus = 'presente' | 'falta';

export interface AttendanceEntry {
  memberId: string;
  memberName: string;
  departmentId: string;
  departmentName: string;
  status: AttendanceStatus;
  justification?: string;
  noJustification?: boolean;
  markedByUid: string;
  markedByName: string;
  markedAt: string;
}

export interface AttendanceCall {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  includedMemberIds: string[];
  records: Record<string, AttendanceEntry>;
  activeOperatorUid?: string | null;
  activeOperatorName?: string | null;
  activeOperatorEmail?: string | null;
  activeOperatorStartedAt?: string | null;
  callStatus?: 'aberta' | 'em_andamento' | 'finalizada';
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// SECRETARIA — BATISMO NAS ÁGUAS (FICHA PÚBLICA + PAINEL ADMIN)
// ==========================================
export type BaptismFormStatus = 'aberto' | 'pausado' | 'fechado';

export type BaptismRegistrationStatus = 'pendente' | 'aprovado' | 'batizado' | 'arquivado';

export interface BaptismFormSettings {
  id: string; // 'default'
  status: BaptismFormStatus;
  churchTitle: string;
  formTitle: string;
  subtitle: string;
  nextBaptismDate?: string;
  baptismLocation?: string;
  pausedMessage?: string;
  closedMessage?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt: string;
}

export interface BaptismRegistration {
  id: string;
  protocolNumber: string;
  // Dados do Candidato(a) — preenchidos no formulário público
  fullName: string;
  cpf?: string;
  birthDate: string;
  age: string;
  gender: 'Masc.' | 'Fem.' | '';
  naturalidade?: string;
  maritalStatus?: string;
  spouseName?: string;
  motherName?: string;
  fatherName?: string;
  phone: string;
  cep?: string;
  address?: string;
  congregation: string;
  guardianName?: string;
  // Declaração
  declarationAccepted: boolean;
  declarationCity?: string;
  declarationDate?: string;
  // Dados Eclesiásticos — preenchidos/editados depois pelo administrador (e na ficha de membros)
  conversionDate?: string;
  previouslyBaptized?: 'sim' | 'nao' | '';
  recommendingPastor?: string;
  // Registro da Secretaria
  baptismDate?: string;
  receivedBy?: string;
  secretaryNotes?: string;
  status: BaptismRegistrationStatus;
  linkedMemberId?: string;
  createdAt: string;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

// ==========================================
// CONFRA FIRE — INSCRIÇÕES JOVENS (FORMULÁRIO PÚBLICO + PAINEL ADMIN)
// ==========================================
export type ConfraFireFormStatus = 'aberto' | 'pausado' | 'encerrado';

export type ConfraFirePaymentStatus = 'pending' | 'paid';

export interface ConfraFireSettings {
  id: string; // 'default'
  eventName: string; // 'CONFRA FIRE'
  subtitle: string;
  status: ConfraFireFormStatus;
  pixKey: string; // 'fireegeracao@gmail.com'
  whatsappNumber: string; // '559294472324'
  leaderName: string; // 'Líder Rayssa'
  contributionValue: number; // Valor padrão sugerido para o caixa (R$)
  eventDate?: string;
  eventLocation?: string;
  pausedMessage?: string;
  closedMessage?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt: string;
}

export interface ConfraFireRegistration {
  id: string;
  registrationCode: string; // e.g. 'CF-2026-ABCD'
  fullName: string;
  phone: string;
  birthDate: string; // YYYY-MM-DD
  age: number;
  cellName?: string;
  isMinor: boolean;
  guardianName?: string;
  guardianPhone?: string;
  paymentStatus: ConfraFirePaymentStatus; // 'pending' | 'paid'
  paidAmount: number;
  paidConfirmedAt?: string | null;
  confirmedByAdminUid?: string | null;
  confirmedByAdminName?: string | null;
  checkedIn: boolean;
  checkInAt?: string | null;
  checkedInByName?: string | null;
  qrCodeData: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// PESQUISA — MINISTÉRIO DE MÍDIA E CRIATIVIDADE
// ==========================================
export type MediaSurveyFormStatus = 'aberto' | 'pausado' | 'encerrado';

export interface MediaSurveySettings {
  id: string; // 'default'
  title: string;
  guidance: string;
  status: MediaSurveyFormStatus;
  pausedMessage?: string;
  closedMessage?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt: string;
}

export interface MediaSurveyResponse {
  id: string;
  responseCode: string; // e.g. 'PQ-2026-XXXX'
  respondentName: string;
  whatsapp: string;
  performanceScore: number; // 1..10
  improvementNeedScore: number; // 1..10
  likedWork: string;
  suggestedActivities: string;
  whatToAdd: string;
  whatToImprove: string;
  suggestionsAndIdeas: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// EVENTO DE FOTOS — CONFRA FIRE (#SomosFire2026)
// ==========================================
export type ConfraPhotoEventStatus = 'aberto' | 'pausado' | 'encerrado';
export type ConfraPhotoDesignId = 'design1' | 'design2' | 'design3';

export interface ConfraPhotoEventState {
  id: string; // 'confrafire_2026'
  eventName: string;
  hashtag: string;
  status: ConfraPhotoEventStatus;
  startClicks: number;
  downloadClicks: number;
  design1Downloads: number;
  design2Downloads: number;
  pausedMessage?: string;
  closedMessage?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt: string;
}

// ==========================================
// PROJETOS DO HENRIQUE — ANIMAÇÃO DE NATAL ("A HISTÓRIA DE JESUS")
// ==========================================
export type ChristmasAnimationStatus = 'aberto' | 'pausado' | 'encerrado';
export type ChristmasAvatarGender = 'feminino' | 'masculino';

export interface ChristmasAnimationSettings {
  id: string; // 'default'
  eventName: string;
  subtitle: string;
  status: ChristmasAnimationStatus;
  pausedMessage?: string;
  closedMessage?: string;
  narrationAudioBaseUrl?: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt: string;
}

export interface ChristmasAnimationViewRecord {
  id: string;
  viewerName: string;
  avatarGender: ChristmasAvatarGender;
  currentChapter: string;
  currentSceneId: string;
  currentSceneTitle: string;
  scenesVisitedCount: number;
  progressPercent: number;
  completed: boolean;
  startedAt: string;
  completedAt?: string | null;
  updatedAt: string;
}

// ==========================================
// LOJA FIRE — CAIXA DE POLAROID & QUADRO DECORATIVO
// ==========================================
export type LojaFireProductType = 'polaroid' | 'quadro';
export type LojaFirePaymentStatus = 'pending' | 'paid';
export type LojaFireOrderStatus = 'anotado' | 'encomendado' | 'entregue';
export type LojaFireStoreCampaign = 'natal_2026' | 'ano_novo_2027';
export type LojaFireStoreProductSlug =
  | 'combo_quadro_5_fotos'
  | 'fotos_5_reveladas'
  | 'quadro_moldura';

export interface LojaFireOrderPhoto {
  id: string;
  orderId: string;
  productType: LojaFireProductType;
  index: number;
  filename: string;
  dataUrl: string;
  createdAt: string;
}

export interface LojaFireOrder {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  storeCampaign?: LojaFireStoreCampaign;
  productSlug?: LojaFireStoreProductSlug;
  productName?: string;
  hasPolaroid: boolean;
  polaroidCount: number;
  polaroidPhotoIds: string[];
  extraPhotoCount?: number;
  hasQuadro: boolean;
  quadroCount: number;
  quadroPhotoIds: string[];
  framePhotoIndex?: number;
  isRecommendedCombo?: boolean;
  totalAmount: number;
  paymentStatus: LojaFirePaymentStatus;
  paidAmount: number;
  paidConfirmedAt?: string | null;
  confirmedByAdminUid?: string | null;
  confirmedByAdminName?: string | null;
  orderStatus: LojaFireOrderStatus;
  pixKey: string;
  deliveryNote: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// GALERIA CONFRA FIRE 2026 — ÁLBUM COM RECONHECIMENTO FACIAL
// ==========================================
export type ConfraGalleryMoment =
  | 'Geral'
  | 'Louvor'
  | 'Palavra'
  | 'Comunhão'
  | 'Cabine'
  | 'Batismo';

export interface ConfraGalleryFaceVector {
  x: number; // Normalized 0..1
  y: number;
  w: number;
  h: number;
  descriptor: number[]; // 128-dim facial embedding rounded to 4 decimals
}

export interface ConfraGalleryPhoto {
  id: string;
  albumName: string;
  title: string;
  moment: ConfraGalleryMoment;
  photographer: string;
  thumbnailDataUrl: string;
  width: number;
  height: number;
  faceCount: number;
  faces: ConfraGalleryFaceVector[];
  uploadedByUid: string;
  uploadedByName: string;
  createdAt: string;
  updatedAt: string;
  mediaType?: 'photo' | 'video';
  mimeType?: string;
  mediaUrl?: string;
  filename?: string;
  durationSec?: number;
  fileSize?: number;
  localOnly?: boolean;
}

export interface ConfraGalleryPhotoFile {
  id: string;
  photoId: string;
  filename: string;
  dataUrl: string;
  createdAt: string;
  mediaType?: 'photo' | 'video';
  mimeType?: string;
  localOnly?: boolean;
}

// ==========================================
// PESQUISAS E PROJETOS FUTUROS — MINISTÉRIO DE LOUVOR
// ==========================================
export type FutureSurveyFormStatus = 'aberto' | 'pausado' | 'encerrado';

export interface FutureSurveyQuestion {
  id: string;
  text: string;
  required: boolean;
  order: number;
}

export interface FutureSurveySettings {
  id: 'default';
  title: string;
  guidance: string;
  status: FutureSurveyFormStatus;
  pausedMessage?: string;
  closedMessage?: string;
  questions: FutureSurveyQuestion[];
  updatedByUid?: string;
  updatedByName?: string;
  updatedAt: string;
}

export interface FutureSurveyAnswer {
  questionId: string;
  questionText: string;
  answer: string;
}

export interface FutureSurveyResponse {
  id: string;
  responseCode: string;
  respondentName: string;
  phone: string;
  ministryRole: string;
  answers: FutureSurveyAnswer[];
  createdAt: string;
  updatedAt: string;
  localOnly?: boolean;
}

// ==========================================
// DRIVE DA MÍDIA — DRIVES PARTICULARES POR MEMBRO
// ==========================================
export type MediaDriveItemKind = 'folder' | 'useful_link';

export interface MediaDrive {
  id: string;
  name: string;
  ownerUid: string | null;
  ownerAuthUid?: string | null;
  ownerName?: string | null;
  ownerEmail?: string | null;
  ownerAvatar?: string | null;
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
  localOnly?: boolean;
}

export interface MediaDriveItem {
  id: string;
  driveId: string;
  ownerUid: string | null;
  ownerAuthUid?: string | null;
  kind: MediaDriveItemKind;
  name: string;
  url: string;
  isFavorite: boolean;
  order?: number;
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
  localOnly?: boolean;
}

// ==========================================
// ESTÚDIO DE ÁLBUNS — CRIAÇÃO E PUBLICAÇÃO
// ==========================================
export type AlbumFontFamily = 'Poppins' | 'Lora' | 'Work Sans' | 'Caladea';

export type AlbumTemplateId =
  | 'claro'
  | 'escuro'
  | 'ano-novo-2027'
  | 'jovens'
  | 'ceia'
  | 'congresso';

export type AlbumStatus =
  | 'draft'
  | 'published'
  | 'paused'
  | 'admin_disabled'
  | 'admin_canceled';

export interface AlbumColorValue {
  mode: 'solid' | 'gradient';
  primary: string;
  secondary?: string;
}

export interface AlbumExtraButton {
  id: string;
  label: string;
  url?: string;
}

export interface AlbumDriveFolderItem {
  id: string;
  name: string;
  folderId: string;
  url: string;
  createdAt: string;
}

export interface AlbumStudioConfig {
  templateId: AlbumTemplateId;
  fontFamily: AlbumFontFamily;
  background: AlbumColorValue;
  buttonColor: AlbumColorValue;
  textColor: AlbumColorValue;
  coverImages: string[];
  primaryButtonLabel: string;
  extraTexts: string[];
  extraButtons: AlbumExtraButton[];
}

export interface StudioAlbumRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  eventDate: string; // YYYY-MM-DD
  ownerUid: string;
  ownerAuthUid?: string | null;
  ownerName: string;
  status: AlbumStatus;
  studio: AlbumStudioConfig;
  driveFolders: AlbumDriveFolderItem[];
  publishedAt?: string | null;
  adminActionByUid?: string | null;
  adminActionByName?: string | null;
  adminActionAt?: string | null;
  createdAt: string;
  updatedAt: string;
}




