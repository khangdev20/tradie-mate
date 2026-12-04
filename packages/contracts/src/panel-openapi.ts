/**
 * OpenAPI 3 document for Business Panel Native routes (generated from the zod contracts in panel-api.ts).
 * Served by tradie-mate-business/api at /docs.
 */
import type { ZodTypeAny } from 'zod'
import { zodToJsonSchema } from 'zod-to-json-schema'
import {
  apiErrorSchema,
  assetsListResponseSchema,
  completeAssetBodySchema,
  createAssetBodySchema,
  createAssetResponseSchema,
  createDomainBodySchema,
  createSiteBodySchema,
  createSiteResponseSchema,
  domainSchema,
  domainsListResponseSchema,
  enquiriesListResponseSchema,
  enquiryAcceptResponseSchema,
  enquiryCloseBodySchema,
  enquiryCloseResponseSchema,
  enquiryDetailSchema,
  enquiryQuoteResponseSchema,
  enquiryReplyBodySchema,
  enquiryReplyResponseSchema,
  meResponseSchema,
  publicEnquiryBodySchema,
  publicEnquiryResponseSchema,
  publicTrackBodySchema,
  publicTrackResponseSchema,
  publishSiteResponseSchema,
  saveDraftResponseSchema,
  siteDetailSchema,
  siteVersionsResponseSchema,
  switchTemplateBodySchema,
  switchTemplateResponseSchema,
  trafficBreakdownResponseSchema,
  trafficSummaryResponseSchema,
  templatesListResponseSchema,
  overviewResponseSchema,
  rollbackSiteBodySchema,
  switchProfileBodySchema,
  switchProfileResponseSchema,
  templateCheckoutResponseSchema,
} from './panel-api'
import {
  assignJobBodySchema,
  cursorPageSchema,
  customerDetailSchema,
  customerJobSchema,
  customerSummarySchema,
  invoiceListItemSchema,
  nudgeQuotesResponseSchema,
  okResponseSchema,
  paymentsSummarySchema,
  quoteListItemSchema,
  quotesSummarySchema,
  remindInvoiceResponseSchema,
  replyToReviewBodySchema,
  reportsSummarySchema,
  reviewListItemSchema,
  reviewsSummarySchema,
  scheduleResponseSchema,
  updateCustomerNotesBodySchema,
} from './core-internal'

type JsonSchema = Record<string, unknown>

/** Convert a zod contract to an OpenAPI 3.0 schema object (no $ref indirection, no $schema key). */
function toSchema(schema: ZodTypeAny): JsonSchema {
  // The generic zodToJsonSchema<Target> signature recurses too deeply for ZodTypeAny; the output is plain JSON.
  const convert = zodToJsonSchema as unknown as (s: ZodTypeAny, o: { target: string; $refStrategy: string }) => JsonSchema
  const { $schema: _ignored, ...rest } = convert(schema, { target: 'openApi3', $refStrategy: 'none' })
  return rest
}

function ref(name: string): JsonSchema {
  return { $ref: `#/components/schemas/${name}` }
}

const schemas: Record<string, JsonSchema> = {
  ApiError: toSchema(apiErrorSchema),
  MeResponse: toSchema(meResponseSchema),
  SiteDetail: toSchema(siteDetailSchema),
  CreateSiteBody: toSchema(createSiteBodySchema),
  CreateSiteResponse: toSchema(createSiteResponseSchema),
  SaveDraftResponse: toSchema(saveDraftResponseSchema),
  SwitchTemplateBody: toSchema(switchTemplateBodySchema),
  SwitchTemplateResponse: toSchema(switchTemplateResponseSchema),
  PublishSiteResponse: toSchema(publishSiteResponseSchema),
  SiteVersionsResponse: toSchema(siteVersionsResponseSchema),
  CreateAssetBody: toSchema(createAssetBodySchema),
  CreateAssetResponse: toSchema(createAssetResponseSchema),
  CompleteAssetBody: toSchema(completeAssetBodySchema),
  AssetsListResponse: toSchema(assetsListResponseSchema),
  Domain: toSchema(domainSchema),
  DomainsListResponse: toSchema(domainsListResponseSchema),
  CreateDomainBody: toSchema(createDomainBodySchema),
  EnquiriesListResponse: toSchema(enquiriesListResponseSchema),
  EnquiryDetail: toSchema(enquiryDetailSchema),
  EnquiryReplyBody: toSchema(enquiryReplyBodySchema),
  EnquiryReplyResponse: toSchema(enquiryReplyResponseSchema),
  EnquiryCloseBody: toSchema(enquiryCloseBodySchema),
  EnquiryCloseResponse: toSchema(enquiryCloseResponseSchema),
  EnquiryAcceptResponse: toSchema(enquiryAcceptResponseSchema),
  EnquiryQuoteResponse: toSchema(enquiryQuoteResponseSchema),
  TrafficSummaryResponse: toSchema(trafficSummaryResponseSchema),
  TemplatesListResponse: toSchema(templatesListResponseSchema),
  TrafficBreakdownResponse: toSchema(trafficBreakdownResponseSchema),
  PublicEnquiryBody: toSchema(publicEnquiryBodySchema),
  PublicEnquiryResponse: toSchema(publicEnquiryResponseSchema),
  PublicTrackBody: toSchema(publicTrackBodySchema),
  PublicTrackResponse: toSchema(publicTrackResponseSchema),
  RollbackSiteBody: toSchema(rollbackSiteBodySchema),
  SwitchProfileBody: toSchema(switchProfileBodySchema),
  SwitchProfileResponse: toSchema(switchProfileResponseSchema),
  TemplateCheckoutResponse: toSchema(templateCheckoutResponseSchema),
  OverviewResponse: toSchema(overviewResponseSchema),
  CustomersPage: toSchema(cursorPageSchema(customerSummarySchema)),
  CustomerDetail: toSchema(customerDetailSchema),
  CustomerJobsPage: toSchema(cursorPageSchema(customerJobSchema)),
  UpdateCustomerNotesBody: toSchema(updateCustomerNotesBodySchema),
  PaymentsSummary: toSchema(paymentsSummarySchema),
  InvoicesPage: toSchema(cursorPageSchema(invoiceListItemSchema)),
  RemindInvoiceResponse: toSchema(remindInvoiceResponseSchema),
  ReportsSummary: toSchema(reportsSummarySchema),
  QuotesSummary: toSchema(quotesSummarySchema),
  QuotesPage: toSchema(cursorPageSchema(quoteListItemSchema)),
  NudgeQuotesResponse: toSchema(nudgeQuotesResponseSchema),
  ReviewsSummary: toSchema(reviewsSummarySchema),
  ReviewsPage: toSchema(cursorPageSchema(reviewListItemSchema)),
  ReplyToReviewBody: toSchema(replyToReviewBodySchema),
  ScheduleResponse: toSchema(scheduleResponseSchema),
  AssignJobBody: toSchema(assignJobBodySchema),
  Ok: toSchema(okResponseSchema),
}

function op(
  summary: string,
  opts: {
    tag: string
    security?: boolean
    body?: string
    response: string
    status?: '200' | '202'
    params?: Record<string, JsonSchema>
    query?: Record<string, JsonSchema>
  },
) {
  const operation: Record<string, unknown> = {
    summary,
    tags: [opts.tag],
    responses: {
      [opts.status ?? '200']: { description: 'OK', content: { 'application/json': { schema: ref(opts.response) } } },
      '401': { description: 'Unauthorized', content: { 'application/json': { schema: ref('ApiError') } } },
      '403': { description: 'Forbidden', content: { 'application/json': { schema: ref('ApiError') } } },
      '404': { description: 'Not found', content: { 'application/json': { schema: ref('ApiError') } } },
      '422': { description: 'Validation', content: { 'application/json': { schema: ref('ApiError') } } },
    },
  }
  if (opts.security !== false) {
    operation.security = [{ cookieAuth: [] }, { bearerAuth: [] }]
  }
  if (opts.body) {
    operation.requestBody = {
      required: true,
      content: { 'application/json': { schema: ref(opts.body) } },
    }
  }
  const parameters: unknown[] = []
  if (opts.params) {
    for (const [name, schema] of Object.entries(opts.params)) {
      parameters.push({ name, in: 'path', required: true, schema })
    }
  }
  if (opts.query) {
    for (const [name, schema] of Object.entries(opts.query)) {
      parameters.push({ name, in: 'query', required: false, schema })
    }
  }
  if (parameters.length) operation.parameters = parameters
  return operation
}

const idParam = { type: 'string', format: 'uuid' }
const cursorQuery = {
  cursor: { type: 'string', format: 'uuid' },
  limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
}

export const panelOpenApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'TradieMate Business Panel API',
    version: '0.3.0',
    description:
      'Native and Facade Panel routes (ADR-0035 / ADR-0036). Schemas are generated from the zod contracts in @tradiemate/contracts (panel-api.ts, core-internal.ts).',
  },
  components: {
    securitySchemes: {
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'better-auth.session_token' },
      bearerAuth: { type: 'http', scheme: 'bearer' },
    },
    schemas,
  },
  paths: {
    '/health': {
      get: {
        summary: 'Health check',
        tags: ['System'],
        security: [],
        responses: { '200': { description: 'OK' }, '503': { description: 'Unavailable' } },
      },
    },
    '/v1/me': {
      get: op('Current session', { tag: 'Session', response: 'MeResponse' }),
    },
    '/v1/sites': {
      get: op('List sites', { tag: 'Sites', response: 'CreateSiteResponse' }),
      post: op('Create site', { tag: 'Sites', body: 'CreateSiteBody', response: 'CreateSiteResponse' }),
    },
    '/v1/sites/{id}': {
      get: op('Site detail', {
        tag: 'Sites',
        response: 'SiteDetail',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/draft': {
      put: op('Save draft', {
        tag: 'Sites',
        response: 'SaveDraftResponse',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/template': {
      put: op('Switch template', {
        tag: 'Sites',
        body: 'SwitchTemplateBody',
        response: 'SwitchTemplateResponse',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/publish': {
      post: op('Publish site', {
        tag: 'Sites',
        response: 'PublishSiteResponse',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/versions': {
      get: op('List versions / build status', {
        tag: 'Sites',
        response: 'SiteVersionsResponse',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/assets': {
      get: op('List assets', {
        tag: 'Assets',
        response: 'AssetsListResponse',
        params: { id: idParam },
      }),
      post: op('Start asset upload', {
        tag: 'Assets',
        body: 'CreateAssetBody',
        response: 'CreateAssetResponse',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/assets/{assetId}/complete': {
      post: op('Complete asset upload', {
        tag: 'Assets',
        body: 'CompleteAssetBody',
        response: 'CreateAssetResponse',
        params: { id: idParam, assetId: idParam },
      }),
    },
    '/v1/sites/{id}/assets/{assetId}': {
      delete: op('Soft-delete asset', {
        tag: 'Assets',
        response: 'SaveDraftResponse',
        params: { id: idParam, assetId: idParam },
      }),
    },
    '/v1/sites/{id}/domains': {
      get: op('List domains', {
        tag: 'Domains',
        response: 'DomainsListResponse',
        params: { id: idParam },
      }),
      post: op('Connect domain', {
        tag: 'Domains',
        body: 'CreateDomainBody',
        response: 'Domain',
        params: { id: idParam },
      }),
    },
    '/v1/sites/{id}/domains/{domainId}/verify': {
      post: op('Verify domain', {
        tag: 'Domains',
        response: 'Domain',
        params: { id: idParam, domainId: idParam },
      }),
    },
    '/v1/sites/{id}/domains/{domainId}/primary': {
      put: op('Set primary domain', {
        tag: 'Domains',
        response: 'Domain',
        params: { id: idParam, domainId: idParam },
      }),
    },
    '/v1/sites/{id}/domains/{domainId}': {
      delete: op('Remove domain', {
        tag: 'Domains',
        response: 'Domain',
        params: { id: idParam, domainId: idParam },
      }),
    },
    '/v1/enquiries': {
      get: op('List enquiries', {
        tag: 'Enquiries',
        response: 'EnquiriesListResponse',
        query: {
          status: { type: 'string' },
          siteId: { type: 'string', format: 'uuid' },
          q: { type: 'string' },
          limit: { type: 'integer' },
          cursor: { type: 'string' },
        },
      }),
    },
    '/v1/enquiries/{id}': {
      get: op('Enquiry detail', {
        tag: 'Enquiries',
        response: 'EnquiryDetail',
        params: { id: idParam },
      }),
    },
    '/v1/enquiries/{id}/reply': {
      post: op('Reply by text', {
        tag: 'Enquiries',
        body: 'EnquiryReplyBody',
        response: 'EnquiryReplyResponse',
        params: { id: idParam },
      }),
    },
    '/v1/enquiries/{id}/accept': {
      post: op('Accept enquiry → job', {
        tag: 'Enquiries',
        response: 'EnquiryAcceptResponse',
        params: { id: idParam },
      }),
    },
    '/v1/enquiries/{id}/quote': {
      post: op('Mark quoted', {
        tag: 'Enquiries',
        response: 'EnquiryQuoteResponse',
        params: { id: idParam },
      }),
    },
    '/v1/enquiries/{id}/close': {
      post: op('Close or mark spam', {
        tag: 'Enquiries',
        body: 'EnquiryCloseBody',
        response: 'EnquiryCloseResponse',
        params: { id: idParam },
      }),
    },
    '/v1/traffic': {
      get: op('Traffic summary', {
        tag: 'Traffic',
        response: 'TrafficSummaryResponse',
        query: {
          siteId: { type: 'string', format: 'uuid' },
          range: { type: 'string', enum: ['7d', '30d', '12m'] },
          compare: { type: 'boolean' },
        },
      }),
    },
    '/v1/traffic/breakdown': {
      get: op('Traffic breakdown (90 days)', {
        tag: 'Traffic',
        response: 'TrafficBreakdownResponse',
        query: {
          siteId: { type: 'string', format: 'uuid' },
          by: { type: 'string', enum: ['page', 'device'] },
        },
      }),
    },
    '/v1/me/profile': {
      post: op('Switch active profile', {
        tag: 'Session',
        body: 'SwitchProfileBody',
        response: 'SwitchProfileResponse',
      }),
    },
    '/v1/sites/{id}/rollback': {
      post: op('Roll back to an earlier version (creates a new version)', {
        tag: 'Sites',
        body: 'RollbackSiteBody',
        response: 'PublishSiteResponse',
        status: '202',
        params: { id: idParam },
      }),
    },
    '/v1/templates': {
      get: op('List live templates with price, ownership and which one is in use', { tag: 'Templates', response: 'TemplatesListResponse' }),
    },
    '/v1/templates/{id}/checkout': {
      post: op('Start template purchase (owner)', {
        tag: 'Templates',
        response: 'TemplateCheckoutResponse',
        params: { id: { type: 'string' } },
      }),
    },
    '/v1/overview': {
      get: op('Dashboard overview', { tag: 'Facade', response: 'OverviewResponse' }),
    },
    '/v1/customers': {
      get: op('List customers', { tag: 'Facade', response: 'CustomersPage', query: { ...cursorQuery, owing: { type: 'string', enum: ['true', 'false'] } } }),
    },
    '/v1/customers/{id}': {
      get: op('Customer detail', { tag: 'Facade', response: 'CustomerDetail', params: { id: idParam } }),
    },
    '/v1/customers/{id}/jobs': {
      get: op('Customer history: jobs and invoices (no amounts for managers)', {
        tag: 'Facade',
        response: 'CustomerJobsPage',
        params: { id: idParam },
        query: cursorQuery,
      }),
    },
    '/v1/customers/{id}/notes': {
      put: op('Save customer notes', {
        tag: 'Facade',
        body: 'UpdateCustomerNotesBody',
        response: 'Ok',
        params: { id: idParam },
      }),
    },
    '/v1/payments/summary': {
      get: op('Payments summary (owner)', { tag: 'Facade', response: 'PaymentsSummary' }),
    },
    '/v1/payments/invoices': {
      get: op('List invoices', {
        tag: 'Facade',
        response: 'InvoicesPage',
        query: { ...cursorQuery, status: { type: 'string', enum: ['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'VOID'] } },
      }),
    },
    '/v1/payments/invoices/{id}/remind': {
      post: op('Text a payment reminder', {
        tag: 'Facade',
        response: 'RemindInvoiceResponse',
        params: { id: idParam },
      }),
    },
    '/v1/reports': {
      get: op('Reports (owner)', {
        tag: 'Facade',
        response: 'ReportsSummary',
        query: {
          period: { type: 'string', enum: ['week', 'month', 'quarter', 'year'] },
          from: { type: 'string', format: 'date' },
        },
      }),
    },
    '/v1/quotes/summary': {
      get: op('Quotes summary', { tag: 'Facade', response: 'QuotesSummary' }),
    },
    '/v1/quotes': {
      get: op('List quotes', {
        tag: 'Facade',
        response: 'QuotesPage',
        query: {
          ...cursorQuery,
          state: { type: 'string', enum: ['notOpened', 'opened', 'accepted', 'declined', 'expired'] },
        },
      }),
    },
    '/v1/quotes/nudge': {
      post: op('Nudge quotes with no answer', { tag: 'Facade', response: 'NudgeQuotesResponse' }),
    },
    '/v1/reviews/summary': {
      get: op('Reviews summary', { tag: 'Facade', response: 'ReviewsSummary' }),
    },
    '/v1/reviews': {
      get: op('List reviews', {
        tag: 'Facade',
        response: 'ReviewsPage',
        query: {
          ...cursorQuery,
          needsReply: { type: 'boolean' },
          profileId: { type: 'string', format: 'uuid' },
        },
      }),
    },
    '/v1/reviews/{id}/reply': {
      put: op('Reply to a review', {
        tag: 'Facade',
        body: 'ReplyToReviewBody',
        response: 'Ok',
        params: { id: idParam },
      }),
    },
    '/v1/schedule': {
      get: op('Schedule board', {
        tag: 'Facade',
        response: 'ScheduleResponse',
        query: { from: { type: 'string', format: 'date' }, to: { type: 'string', format: 'date' } },
      }),
    },
    '/v1/jobs/{id}/assignment': {
      put: op('Assign a job to a person and day', {
        tag: 'Facade',
        body: 'AssignJobBody',
        response: 'Ok',
        params: { id: idParam },
      }),
    },
    '/public/enquiries': {
      post: op('Public enquiry ingest', {
        tag: 'Public',
        security: false,
        body: 'PublicEnquiryBody',
        response: 'PublicEnquiryResponse',
      }),
    },
    '/public/track': {
      post: op('Public traffic track', {
        tag: 'Public',
        security: false,
        body: 'PublicTrackBody',
        response: 'PublicTrackResponse',
      }),
    },
  },
} as const
