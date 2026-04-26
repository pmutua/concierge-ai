// =============================================================================
// Kynes MAP — Features (Barrel Export)
// =============================================================================

export { trackPaymentStatus } from "./mpesa-tracker";
export type { PaymentTrackRequest, PaymentTrackResult } from "./mpesa-tracker";

export { parseSwahiliIntent } from "./swahili-intent";
export type { IntentParseRequest, IntentParseResult, BusinessIntent } from "./swahili-intent";

export { generateReceipt, getReceipt } from "./receipt-generator";
export type { ReceiptRequest, ReceiptResult } from "./receipt-generator";

export { analyzeChurnRisk, batchChurnAnalysis, logCancelLanguageSignal, logBotBlockedSignal } from "./churn-detector";
export type { ChurnAnalysisResult, ChurnSignal } from "./churn-detector";

export { validateKycLite, getKycCollectionPrompts } from "./kyc-lite";
export type { KycSubmission, KycValidationResult } from "./kyc-lite";

export {
  createChamaGroup, listChamaGroups, getChamaGroup,
  recordContribution, getChamaSummary, getUpcomingReminders,
  formatSummaryForChannel,
} from "./chama-tracker";
export type { ChamaGroup, ChamaContribution, CreateGroupRequest, ChamaSummary } from "./chama-tracker";

export { processInvoice, handleInvoiceApproval } from "./invoice-workflow";
export type { InvoiceSubmission, InvoiceApprovalRequest, InvoiceProcessResult } from "./invoice-workflow";

export {
  createCatalogueItem, updateCatalogueItem, deleteCatalogueItem,
  queryCatalogue, getCatalogueItem, getCatalogueCategories,
  uploadCatalogueImage, formatCatalogueForChannel,
} from "./catalogue";
export type { CatalogueItem, CreateItemRequest, CatalogueQuery } from "./catalogue";

export { retrieveRAGContext, formatRAGForPrompt } from "./rag-retriever";
export type { RAGContext } from "./rag-retriever";

export { scoreLead, getLeadPipeline, updateLeadStage } from "./lead-qualifier";
export type { LeadRecord, LeadScoreResult, LeadStage, LeadSignals } from "./lead-qualifier";

export { runScheduledReminders } from "./reminder-engine";
export type { ReminderResult } from "./reminder-engine";

export {
  createProperty, getProperty, updateProperty, deleteProperty,
  searchProperties, matchProperties,
  formatPropertiesForChannel, formatPropertyDetail,
} from "./property-manager";
export type { Property, CreatePropertyRequest, PropertySearchQuery, PropertyType, ListingType } from "./property-manager";

export {
  scheduleViewing, getAvailableSlots, confirmViewing, cancelViewing,
  completeViewing, getViewing, getUpcomingViewings, getViewings,
  getViewingsForTomorrow, formatViewingConfirmation, formatAvailableSlots,
} from "./viewing-scheduler";
export type { PropertyViewing, ScheduleViewingRequest, TimeSlot, ViewingStatus } from "./viewing-scheduler";

export {
  listUnits, getUnit, getUnitByNumber, getVacantUnits, createUnit, updateUnit,
  getUnitBalance, getBalanceBySubscriber, recordRentPayment, getPaymentHistory,
  getUnitsNeedingRentReminder, getExpiringLeases,
  createMaintenanceTicket, getMaintenanceTicket, updateTicketStatus, getMaintenanceTickets,
  formatBalanceForChannel, formatMaintenanceTicketForChannel, formatVacantUnitsForChannel,
} from "./unit-manager";
export type { TenantUnit, RentPayment, MaintenanceTicket, UnitBalance, UnitStatus, TicketStatus, TicketCategory, TicketPriority } from "./unit-manager";

export {
  listConnectors, getConnector, createConnector, updateConnector, deleteConnector,
  syncConnector, PROVIDER_META,
} from "./kb-connector";
export type {
  KBConnector, ConnectorProvider, ConnectorStatus, SyncFrequency,
  CreateConnectorRequest, SyncResult, ProviderMeta, ConfigField,
} from "./kb-connector";
