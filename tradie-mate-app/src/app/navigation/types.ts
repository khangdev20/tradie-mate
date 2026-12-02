// src/app/navigation/types.ts
import type { NavigatorScreenParams } from '@react-navigation/native'

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList> | undefined
  App: undefined
}

export type AuthStackParamList = {
  /** `tab` opens a sign-in tab, e.g. from Forgot password or after a reset */
  Login: { tab?: 'mobile' | 'email' } | undefined
  OTP: { phone: string; mode?: 'signIn' | 'attachPhone' }
  TradeType: undefined
  Register: undefined
  /** Resume email sign-up when onboarding is still PHONE_PENDING */
  VerifyMobile: undefined
  ForgotPassword: undefined
  /** `token` comes from the reset link and is cleared from the route once read */
  ResetPassword: { token: string }
  ABN: undefined
  DocumentUpload: undefined
}

export type AppTabParamList = {
  Today: NavigatorScreenParams<TodayStackParamList> | undefined
  Jobs: NavigatorScreenParams<JobsStackParamList> | undefined
  Invoices: NavigatorScreenParams<InvoicesStackParamList> | undefined
  Profile: NavigatorScreenParams<ProfileStackParamList> | undefined
}

export type TodayStackParamList = {
  Dashboard: undefined
  Notifications: undefined
  Calendar: undefined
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
  PayOptions: { invoiceId?: string; amountCents?: number } | undefined
  CashPaid: undefined
}

export type InvoicesStackParamList = {
  InvoiceList: undefined
  InvoiceBuilder: { jobId: string }
  Signature: { invoiceId: string; amountCents: number }
  Payment: { invoiceId: string; amountCents: number }
  PayOptions: { invoiceId?: string; amountCents?: number } | undefined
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
  Settings: undefined
  Website: undefined
  /** Dev-only design system catalogue */
  DesignCatalog: undefined
  /** Dev-only offline dashboard preview */
  Offline: undefined
}
