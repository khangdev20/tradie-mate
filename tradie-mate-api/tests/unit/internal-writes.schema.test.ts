import { describe, expect, it } from 'vitest'
import {
  createJobFromEnquiryBodySchema,
  sendSmsBodySchema,
  startPaymentBodySchema,
} from '@tradiemate/contracts'

describe('core-internal write schemas', () => {
  it('accepts a from-enquiry body', () => {
    const parsed = createJobFromEnquiryBodySchema.parse({
      enquiryId: '00000000-0000-0000-0000-0000000000e1',
      customerName: 'Sam',
      customerPhone: '+61411112222',
      message: 'Hot water not working',
    })
    expect(parsed.enquiryId).toBe('00000000-0000-0000-0000-0000000000e1')
  })

  it('accepts sms purposes', () => {
    expect(sendSmsBodySchema.parse({
      to: '+61411112222',
      body: 'Hello',
      purpose: 'enquiry_reply',
    }).purpose).toBe('enquiry_reply')
  })

  it('discriminates payment purposes', () => {
    expect(startPaymentBodySchema.parse({
      purpose: 'invoice',
      invoiceId: '00000000-0000-0000-0000-000000000011',
    }).purpose).toBe('invoice')

    expect(startPaymentBodySchema.parse({
      purpose: 'template',
      templateId: 'harbour',
      successUrl: 'https://panel.example/ok',
      cancelUrl: 'https://panel.example/cancel',
    }).purpose).toBe('template')
  })
})
