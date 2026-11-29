// src/app/navigation/types.ts
import type { NavigatorScreenParams } from '@react-navigation/native'

export type RootStackParamList = {
  Auth: undefined
  App: undefined
}

export type AuthStackParamList = {
  Login: undefined
  Phone: undefined
  OTP: { phone: string }
  TradeType: undefined
  Register: undefined
  ForgotPassword: undefined
  ResetPassword: { token: string }
  ABN: undefined
  DocumentUpload: undefined
}

export type AppTabParamList = {
  Dashboard: undefined
  Jobs: NavigatorScreenParams<JobsStackParamList> | undefined
  Calendar: undefined
  Invoices: NavigatorScreenParams<InvoicesStackParamList> | undefined
  Notifications: undefined
  Profile: NavigatorScreenParams<ProfileStackParamList> | undefined
}

export type JobsStackParamList = {
  JobList: undefined
  JobDetail: { jobId: string }
  NewJob: undefined
  QuickJob: undefined
  Invoice: { jobId: string }
  Signature: { invoiceId: string }
  Payment: { invoiceId: string; amountCents: number }
  Knockoff: undefined
  Backlog: undefined
  Deadlines: undefined
}

export type InvoicesStackParamList = {
  InvoiceList: undefined
  InvoiceBuilder: { jobId: string }
  Signature: { invoiceId: string; amountCents: number }
  Payment: { invoiceId: string; amountCents: number }
  Quote: undefined
  SnapDocket: undefined
  CashPaid: undefined
}

export type ProfileStackParamList = {
  ProfileMain: undefined
  SyncHealth: undefined
  Earnings: undefined
  Team: undefined
  Documents: undefined
  Customers: undefined
  CustomerDetail: { customerId?: string }
  Reviews: undefined
  Supplies: undefined
  Integrations: undefined
  VoiceAgent: undefined
  Language: undefined
  Expenses: undefined
  AddExpense: { receipt: 'telstra' } | undefined
  TaxReport: undefined
  PayoutSetup: undefined
  Readiness: undefined
  Invite: undefined
  Account: undefined
  /** Dev-only design system catalogue */
  DesignCatalog: undefined
  /** Dev-only offline dashboard preview */
  Offline: undefined
}
