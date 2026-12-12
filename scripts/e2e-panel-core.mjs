#!/usr/bin/env node
/**
 * End-to-end smoke: public enquiry -> accept -> job in core -> reply -> GET /v1/customers.
 * Requires Core and the Business Panel server, plus a published fixture site.
 *
 * Usage:
 *   CORE_URL=http://localhost:3000 BUSINESS_URL=http://localhost:4200 \
 *   PUBLIC_SITE_URL=https://fixture.tradiemate.site \
 *   PANEL_COOKIE='...' EXPECTED_PROFILE_ID='...' ORG_ID='...' \
 *   node scripts/e2e-panel-core.mjs
 */
const coreUrl = (process.env.CORE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '')
const businessUrl = new URL(process.env.BUSINESS_URL ?? 'http://localhost:4200').origin
const cookie = process.env.PANEL_COOKIE
const profileId = process.env.EXPECTED_PROFILE_ID
const publicSiteUrl = process.env.PUBLIC_SITE_URL
const serviceToken = process.env.INTERNAL_SERVICE_TOKEN

function fail(message) {
  console.error(`FAIL: ${message}`)
  process.exit(1)
}

async function json(res) {
  try {
    return await res.json()
  } catch {
    return null
  }
}

async function main() {
  if (!cookie || !profileId) {
    fail('Set PANEL_COOKIE and EXPECTED_PROFILE_ID for an authenticated Panel session')
  }
  if (!serviceToken) {
    fail('Set INTERNAL_SERVICE_TOKEN to query core for the created job')
  }
  if (!publicSiteUrl) {
    fail('Set PUBLIC_SITE_URL to the published fixture site origin')
  }
  const publicOrigin = new URL(publicSiteUrl).origin

  const healthBiz = await fetch(`${businessUrl}/health`)
  if (!healthBiz.ok) fail(`business /health ${healthBiz.status}`)
  const healthCore = await fetch(`${coreUrl}/health`)
  if (!healthCore.ok) fail(`core /health ${healthCore.status}`)

  const enquiryRes = await fetch(`${publicOrigin}/public/enquiries`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: publicOrigin },
    body: JSON.stringify({
      name: 'E2E Customer',
      phone: '+61400009999',
      message: 'E2E hot water enquiry',
      kind: 'booking',
    }),
  })
  const enquiryBody = await json(enquiryRes)
  if (!enquiryRes.ok) fail(`public enquiry ${enquiryRes.status} ${JSON.stringify(enquiryBody)}`)
  const enquiryId = enquiryBody?.id ?? enquiryBody?.enquiryId
  if (!enquiryId) fail('public enquiry missing id')

  const headers = {
    cookie,
    origin: process.env.PANEL_ORIGIN ?? businessUrl,
    'x-expected-profile-id': profileId,
    'content-type': 'application/json',
    'idempotency-key': `e2e-accept-${enquiryId}`,
  }

  const acceptRes = await fetch(`${businessUrl}/v1/enquiries/${enquiryId}/accept`, {
    method: 'POST',
    headers,
  })
  const acceptBody = await json(acceptRes)
  if (!acceptRes.ok) fail(`accept ${acceptRes.status} ${JSON.stringify(acceptBody)}`)
  const { jobId, customerId } = acceptBody
  if (!jobId || !customerId) fail('accept missing jobId/customerId')

  const orgId = process.env.ORG_ID
  if (orgId) {
    const customerRes = await fetch(`${coreUrl}/internal/orgs/${orgId}/customers/${customerId}`, {
      headers: { authorization: `Bearer ${serviceToken}` },
    })
    if (!customerRes.ok) fail(`core customer ${customerRes.status}`)
  }

  const replyRes = await fetch(`${businessUrl}/v1/enquiries/${enquiryId}/reply`, {
    method: 'POST',
    headers: { ...headers, 'idempotency-key': `e2e-reply-${enquiryId}` },
    body: JSON.stringify({ text: 'Thanks — we will be in touch.' }),
  })
  const replyBody = await json(replyRes)
  if (!replyRes.ok) fail(`reply ${replyRes.status} ${JSON.stringify(replyBody)}`)

  const listRes = await fetch(`${businessUrl}/v1/customers`, { headers })
  const listBody = await json(listRes)
  if (!listRes.ok) fail(`customers ${listRes.status} ${JSON.stringify(listBody)}`)
  const items = listBody?.items ?? []
  if (!items.some((c) => c.id === customerId)) {
    fail(`customers list missing ${customerId}`)
  }

  // Customer history (ADR-0042 B1): the accepted job shows up under its customer.
  const historyRes = await fetch(`${businessUrl}/v1/customers/${customerId}/jobs`, { headers })
  const historyBody = await json(historyRes)
  if (!historyRes.ok) fail(`customer history ${historyRes.status} ${JSON.stringify(historyBody)}`)
  if (!(historyBody?.items ?? []).some((j) => j.jobId === jobId)) {
    fail(`customer history missing job ${jobId}`)
  }

  console.log('PASS: enquiry -> accept -> reply -> customers -> history')
  console.log(JSON.stringify({ enquiryId, jobId, customerId }, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
