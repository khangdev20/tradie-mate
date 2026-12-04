/**
 * OpenAPI 3.1 document for Core public + partner surfaces (ADR-0044).
 * Generated from Zod contracts — run `npm run openapi:core` in packages/contracts.
 */
import type { ZodTypeAny } from 'zod'
import { zodToJsonSchema } from 'zod-to-json-schema'
import {
  coreErrorBodySchema,
  listCursorMetaSchema,
  customerCreateBodySchema,
  invoiceCreateBodySchema,
  jobCreateBodySchema,
  jobTransitionBodySchema,
  partnerLeadBodySchema,
  partnerWebhookPayloadSchema,
} from './core-api'

type JsonSchema = Record<string, unknown>

function toSchema(schema: ZodTypeAny): JsonSchema {
  const convert = zodToJsonSchema as unknown as (
    s: ZodTypeAny,
    o: { target: string; $refStrategy: string },
  ) => JsonSchema
  const { $schema: _ignored, ...rest } = convert(schema, {
    target: 'openApi3',
    $refStrategy: 'none',
  })
  return rest
}

function ref(name: string): JsonSchema {
  return { $ref: `#/components/schemas/${name}` }
}

const schemas: Record<string, JsonSchema> = {
  CoreError: toSchema(coreErrorBodySchema),
  CursorMeta: toSchema(listCursorMetaSchema),
  InvoiceCreateBody: toSchema(invoiceCreateBodySchema),
  JobCreateBody: toSchema(jobCreateBodySchema),
  JobTransitionBody: toSchema(jobTransitionBodySchema),
  CustomerCreateBody: toSchema(customerCreateBodySchema),
  PartnerLeadBody: toSchema(partnerLeadBodySchema),
  PartnerWebhookPayload: toSchema(partnerWebhookPayloadSchema),
}

export const coreOpenApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'TradieMate Core API',
    version: '1.0.0',
    description:
      'Core public and partner HTTP contracts (ADR-0044). Legacy mobile routes may still wrap successes as `{ success, data }` during the dual-envelope compatibility period. Partner routes use `{ data, meta }` and `{ error: { code, message, details } }` only.',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      partnerApiKey: {
        type: 'apiKey',
        in: 'header',
        name: 'Authorization',
        description: 'Use `Bearer pk_live_…` or `Bearer sk_live_…`.',
      },
    },
    schemas,
  },
  paths: {
    '/invoices': {
      post: {
        operationId: 'createInvoice',
        tags: ['Invoices'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('InvoiceCreateBody') } },
        },
        responses: {
          '201': { description: 'Invoice created' },
          '422': { description: 'Validation error', content: { 'application/json': { schema: ref('CoreError') } } },
        },
      },
      get: {
        operationId: 'listInvoices',
        tags: ['Invoices'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'cursor', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
          { name: 'status', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Cursor page of invoices' } },
      },
    },
    '/jobs': {
      get: {
        operationId: 'listJobs',
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'cursor', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
          { name: 'status', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Cursor page of jobs' } },
      },
      post: {
        operationId: 'createJob',
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('JobCreateBody') } },
        },
        responses: { '201': { description: 'Job created' } },
      },
    },
    '/jobs/{id}/status': {
      patch: {
        operationId: 'transitionJobStatus',
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('JobTransitionBody') } },
        },
        responses: {
          '200': { description: 'Status updated' },
          '409': { description: 'Optimistic concurrency conflict', content: { 'application/json': { schema: ref('CoreError') } } },
        },
      },
    },
    '/customers': {
      get: {
        operationId: 'listCustomers',
        tags: ['Customers'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'cursor', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Cursor page of customers' } },
      },
      post: {
        operationId: 'createCustomer',
        tags: ['Customers'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('CustomerCreateBody') } },
        },
        responses: { '201': { description: 'Customer created' } },
      },
    },
    '/partner/leads': {
      post: {
        operationId: 'partnerCreateLead',
        tags: ['Partner'],
        security: [{ partnerApiKey: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('PartnerLeadBody') } },
        },
        responses: {
          '201': { description: 'Lead accepted' },
          '403': { description: 'Scope denied', content: { 'application/json': { schema: ref('CoreError') } } },
        },
      },
    },
    '/partner/jobs/{id}': {
      get: {
        operationId: 'partnerGetJob',
        tags: ['Partner'],
        security: [{ partnerApiKey: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          '200': { description: 'Job detail' },
          '403': { description: 'Scope denied', content: { 'application/json': { schema: ref('CoreError') } } },
        },
      },
    },
  },
} as const

export function buildCoreOpenApiJson(): string {
  return `${JSON.stringify(coreOpenApiDocument, null, 2)}\n`
}
