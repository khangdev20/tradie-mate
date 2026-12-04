import { hashPassword } from 'better-auth/crypto'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { randomUUID } from 'crypto'
import { db } from '../config/db'
import { subscriptionPlans, planEntitlements } from './schema/subscriptions'
import { tradies, tradieAuthMethods } from './schema/tradies'
import { customers } from './schema/customers'
import { jobs } from './schema/jobs'
import { invoices, invoiceItems, invoiceSequence } from './schema/invoices'
import { user as authUsers, account as authAccounts } from './schema/better-auth'

/** Local web/panel sign-in (Better Auth email + password). */
export const SEED_TEST_EMAIL = 'test@tradiemate.com'
export const SEED_TEST_PASSWORD = 'Password123!'
export const SEED_TEST_PHONE = '+61412345678'

async function ensureBetterAuthCredential(authUserId: string) {
  const passwordHash = await hashPassword(SEED_TEST_PASSWORD)
  let [authUser] = await db.select().from(authUsers).where(eq(authUsers.id, authUserId)).limit(1)
  if (!authUser) {
    ;[authUser] = await db.select().from(authUsers).where(eq(authUsers.email, SEED_TEST_EMAIL)).limit(1)
  }

  if (!authUser) {
    console.log(`🌱 Creating Better Auth user ${SEED_TEST_EMAIL}...`)
    // Trigger provision_tradie_for_auth_user creates/links the Core tradie row.
    ;[authUser] = await db.insert(authUsers).values({
      id: authUserId,
      name: 'Dave Plumber',
      email: SEED_TEST_EMAIL,
      emailVerified: true,
      phoneNumber: SEED_TEST_PHONE,
      phoneNumberVerified: true,
    }).returning()
  } else {
    await db.update(authUsers).set({
      name: 'Dave Plumber',
      email: SEED_TEST_EMAIL,
      emailVerified: true,
      phoneNumber: SEED_TEST_PHONE,
      phoneNumberVerified: true,
      updatedAt: new Date(),
    }).where(eq(authUsers.id, authUser.id))
  }

  const [credential] = await db.select().from(authAccounts).where(and(
    eq(authAccounts.userId, authUser.id),
    eq(authAccounts.providerId, 'credential'),
  )).limit(1)

  if (credential) {
    await db.update(authAccounts).set({
      password: passwordHash,
      accountId: authUser.id,
      updatedAt: new Date(),
    }).where(eq(authAccounts.id, credential.id))
  } else {
    await db.insert(authAccounts).values({
      id: randomUUID(),
      userId: authUser.id,
      accountId: authUser.id,
      providerId: 'credential',
      password: passwordHash,
    })
  }

  console.log(`✓ Better Auth credential ready for ${SEED_TEST_EMAIL}`)
  return authUser
}

async function getOrCreateTestUser() {
  console.log('🔍 Ensuring Dave Plumber test account (real Better Auth user)...')

  let [existingTradie] = await db.select().from(tradies).where(eq(tradies.email, SEED_TEST_EMAIL)).limit(1)
  const authUserId = existingTradie?.authUserId ?? randomUUID()
  const authUser = await ensureBetterAuthCredential(authUserId)

  let [tradie] = await db.select().from(tradies).where(eq(tradies.authUserId, authUser.id)).limit(1)
  if (!tradie && existingTradie) {
    tradie = existingTradie
  }
  if (!tradie) {
    ;[tradie] = await db.select().from(tradies).where(eq(tradies.email, SEED_TEST_EMAIL)).limit(1)
  }
  if (!tradie) {
    throw new Error('Failed to provision tradie for seeded Better Auth user')
  }

  const [updated] = await db.update(tradies).set({
    firstName: 'Dave',
    lastName: 'Plumber',
    phone: SEED_TEST_PHONE,
    email: SEED_TEST_EMAIL,
    tradeType: 'PLUMBER',
    abn: '51824753556',
    abnEntityName: 'DAVE PLUMBING PTY LTD',
    abnGstRegistered: true,
    abnVerifiedAt: new Date(),
    emailVerifiedAt: new Date(),
    hourlyRateCents: 8500,
    calloutFeeCents: 5750,
    licenceVerified: true,
    insuranceVerified: true,
    isOnboarded: true,
    isActive: true,
    hasPassword: true,
    // Keep status past Activate Profile so resume_step is not "business".
    onboardingStatus: 'PROFILE_SUBMITTED',
  }).where(eq(tradies.id, tradie.id)).returning()

  await db.insert(tradieAuthMethods).values([
    {
      tradieId: updated.id,
      provider: 'email',
      providerId: authUser.id,
      email: SEED_TEST_EMAIL,
      isPrimary: true,
    },
    {
      tradieId: updated.id,
      provider: 'phone',
      providerId: authUser.id,
      phone: SEED_TEST_PHONE,
      isPrimary: false,
    },
  ]).onConflictDoNothing()

  // Personal org + owner profile for panel session resolution (C1).
  await db.execute(sql`select * from public.ensure_personal_org_and_owner_profile(${updated.id}::uuid)`)

  console.log(`✓ Test tradie ready: ${updated.firstName} ${updated.lastName}`)
  console.log(`   Email    ${SEED_TEST_EMAIL}`)
  console.log(`   Password ${SEED_TEST_PASSWORD}`)
  console.log(`   Phone    ${SEED_TEST_PHONE}`)
  return updated
}


async function seed() {
  console.log('🌱 Starting subscription plans seed...')

  const plans = [
    {
      code: 'SOLO_STARTER',
      displayName: 'Solo Starter',
      description: 'Perfect for new solo operators.',
      priceCents: 2900,
      currency: 'AUD',
      billingInterval: 'MONTH' as const,
      stripePriceId: 'price_starter_mock',
      isPublic: true,
      sortOrder: 1,
    },
    {
      code: 'SOLO_PRO',
      displayName: 'Solo Pro',
      description: 'The complete toolkit for serious solo tradies.',
      priceCents: 4900,
      currency: 'AUD',
      billingInterval: 'MONTH' as const,
      stripePriceId: 'price_pro_mock',
      isPublic: true,
      sortOrder: 2,
    },
    {
      code: 'TEAM',
      displayName: 'Team Pro',
      description: 'Scale your business and onboard multiple staff.',
      priceCents: 8900,
      currency: 'AUD',
      billingInterval: 'MONTH' as const,
      stripePriceId: 'price_team_mock',
      isPublic: true,
      sortOrder: 3,
    },
  ]

  const entitlements = [
    {
      planCode: 'SOLO_STARTER',
      entitlements: {
        maxJobsPerMonth: 15,
        maxInvoicesPerMonth: 10,
        tapToPayEnabled: false,
        customerTrackingEnabled: false,
        reviewRequestsEnabled: false,
        xeroSyncEnabled: false,
        teamMembersLimit: 1,
        callToJobEnabled: false,
        aiVoiceEnabled: false,
      },
    },
    {
      planCode: 'SOLO_PRO',
      entitlements: {
        maxJobsPerMonth: 100,
        maxInvoicesPerMonth: 100,
        tapToPayEnabled: true,
        customerTrackingEnabled: true,
        reviewRequestsEnabled: true,
        xeroSyncEnabled: true,
        teamMembersLimit: 1,
        callToJobEnabled: false,
        aiVoiceEnabled: false,
      },
    },
    {
      planCode: 'TEAM',
      entitlements: {
        maxJobsPerMonth: 9999,
        maxInvoicesPerMonth: 9999,
        tapToPayEnabled: true,
        customerTrackingEnabled: true,
        reviewRequestsEnabled: true,
        xeroSyncEnabled: true,
        teamMembersLimit: 5,
        callToJobEnabled: true,
        aiVoiceEnabled: true,
      },
    },
  ]

  // Upsert plans
  for (const p of plans) {
    const [existing] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.code, p.code))
      .limit(1)

    if (!existing) {
      await db.insert(subscriptionPlans).values(p)
      console.log(`Plan ${p.code} created.`)
    } else {
      await db
        .update(subscriptionPlans)
        .set(p)
        .where(eq(subscriptionPlans.code, p.code))
      console.log(`Plan ${p.code} updated.`)
    }
  }

  // Upsert entitlements
  for (const e of entitlements) {
    const [existing] = await db
      .select()
      .from(planEntitlements)
      .where(eq(planEntitlements.planCode, e.planCode))
      .limit(1)

    if (!existing) {
      await db.insert(planEntitlements).values(e)
      console.log(`Entitlements for ${e.planCode} created.`)
    } else {
      await db
        .update(planEntitlements)
        .set({ entitlements: e.entitlements })
        .where(eq(planEntitlements.planCode, e.planCode))
      console.log(`Entitlements for ${e.planCode} updated.`)
    }
  }

  // --- ACCOUNT LEVEL SEEDING ---
  const args = process.argv.slice(2)
  const phoneArg = args.find(arg => arg.startsWith('--phone='))
  const targetPhone = phoneArg ? phoneArg.split('=')[1] : null

  let targetTradie: any = null
  if (targetPhone) {
    const [tradie] = await db
      .select()
      .from(tradies)
      .where(eq(tradies.phone, targetPhone))
      .limit(1)
    targetTradie = tradie
    
    if (!targetTradie) {
      console.log(`⚠️ Tradie with phone ${targetPhone} not found.`)
    }
  } else {
    // Default: always ensure the Dave Plumber Better Auth account, then seed demo rows for it.
    targetTradie = await getOrCreateTestUser()
  }

  if (!targetTradie) {
    throw new Error('No tradie available to seed demo data against')
  }

  if (targetTradie) {
    const [identity] = await db.execute<{ org_id: string }>(
      sql`select org_id from public.ensure_personal_org_and_owner_profile(${targetTradie.id}::uuid)`,
    )
    if (!identity) throw new Error('Demo account needs a personal organisation')
    const orgId = identity.org_id
    console.log(`🌱 Seeding demo data for tradie: ${targetTradie.firstName} ${targetTradie.lastName} (Phone: ${targetTradie.phone})`)

    // To make seed idempotent and clean, delete existing jobs/invoices/customers for this tradie if they exist
    console.log(`🧹 Cleaning existing demo data for tradie: ${targetTradie.firstName}...`)
    const tradieInvoices = await db.select({ id: invoices.id }).from(invoices).where(eq(invoices.tradieId, targetTradie.id))
    const invoiceIds = tradieInvoices.map(i => i.id)
    if (invoiceIds.length > 0) {
      await db.delete(invoiceItems).where(inArray(invoiceItems.invoiceId, invoiceIds))
      await db.delete(invoices).where(inArray(invoices.id, invoiceIds))
    }
    await db.delete(jobs).where(eq(jobs.tradieId, targetTradie.id))
    await db.delete(customers).where(eq(customers.tradieId, targetTradie.id))
    console.log('✓ Cleaned existing demo data.')

    // 1. Create a demo customer
    const [customer] = await db.insert(customers).values({
      orgId,
      tradieId: targetTradie.id,
      name: 'Sarah Jenkins',
      phone: '+61499888777',
      email: 'sarah@example.com',
      address: '45 Bunnings Rd, Fortitude Valley QLD 4006',
      suburb: 'Fortitude Valley',
      state: 'QLD',
      postcode: '4006',
      notes: 'Please check the side gates for entry access.',
      source: 'MANUAL',
    }).returning()

    console.log(`✓ Seeded demo customer: ${customer.name}`)

    // 2. Create demo jobs
    // Job 1: Today upcoming
    const [job1] = await db.insert(jobs).values({
      orgId,
      tradieId: targetTradie.id,
      customerId: customer.id,
      title: 'Kitchen Sink Leaking Repair',
      description: 'Customer reported leaking pipe under kitchen sink.',
      jobType: 'Repair',
      status: 'UPCOMING',
      urgency: 'TODAY',
      scheduledAt: new Date(Date.now() + 2 * 3600 * 1000), // in 2 hours
      estimatedDurationMin: 60,
      address: '45 Bunnings Rd, Fortitude Valley QLD 4006',
      lat: '-27.45678',
      lng: '153.03456',
      notes: 'Bring spare copper pipe fittings.',
    }).returning()

    // Job 2: Today active commute
    const [job2] = await db.insert(jobs).values({
      orgId,
      tradieId: targetTradie.id,
      customerId: customer.id,
      title: 'Install Bathroom Shower Head',
      description: 'Upgrade old shower head to a new rain shower variant.',
      jobType: 'Installation',
      status: 'COMMUTING',
      urgency: 'FLEXIBLE',
      scheduledAt: new Date(Date.now() + 4 * 3600 * 1000),
      estimatedDurationMin: 45,
      address: '12 Queen St, Brisbane City QLD 4000',
      lat: '-27.47012',
      lng: '153.02102',
    }).returning()

    // Job 3: Completed yesterday
    const [job3] = await db.insert(jobs).values({
      orgId,
      tradieId: targetTradie.id,
      customerId: customer.id,
      title: 'Fix Hot Water Valves',
      description: 'Hot water system pressure release valve keeps dripping.',
      jobType: 'Repair',
      status: 'COMPLETED',
      urgency: 'EMERGENCY',
      scheduledAt: new Date(Date.now() - 24 * 3600 * 1000), // yesterday
      estimatedDurationMin: 90,
      address: '99 Sandgate Rd, Clayfield QLD 4011',
      lat: '-27.42011',
      lng: '153.04112',
      completedAt: new Date(Date.now() - 22.5 * 3600 * 1000),
    }).returning()

    console.log('✓ Seeded demo jobs (Upcoming, Commuting, and Completed)')

    // 3. Create Invoices
    // Setup sequence counter
    await db.insert(invoiceSequence).values({
      orgId,
      counter: 2,
    }).onConflictDoUpdate({
      target: invoiceSequence.orgId,
      set: { counter: 2 }
    })

    // Invoice for completed Job 3 (PAID)
    const [invoice1] = await db.insert(invoices).values({
      orgId,
      tradieId: targetTradie.id,
      jobId: job3.id,
      customerId: customer.id,
      invoiceNumber: 'INV-0001',
      invoicePrefix: 'INV',
      sequenceNumber: 1,
      status: 'PAID',
      subtotalCents: 25500,
      gstCents: 2550,
      totalCents: 28050,
      paidCents: 28050,
      paidAt: new Date(),
      signedAt: new Date(),
      signatureData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADIA...',
    }).returning()

    await db.insert(invoiceItems).values([
      {
        invoiceId: invoice1.id,
        description: 'Pressure valves 15mm replacement',
        qty: '2.000',
        unitPriceCents: 3500,
        lineTotalCents: 7000,
      },
      {
        invoiceId: invoice1.id,
        description: 'Plumbing Service Labour hour',
        qty: '1.500',
        unitPriceCents: 8500,
        lineTotalCents: 12750,
      },
      {
        invoiceId: invoice1.id,
        description: 'Plumbing Callout Fee',
        qty: '1.000',
        unitPriceCents: 5750,
        lineTotalCents: 5750,
      }
    ])

    // Invoice for commuting Job 2 (DRAFT)
    const [invoice2] = await db.insert(invoices).values({
      orgId,
      tradieId: targetTradie.id,
      jobId: job2.id,
      customerId: customer.id,
      invoiceNumber: 'INV-0002',
      invoicePrefix: 'INV',
      sequenceNumber: 2,
      status: 'DRAFT',
      subtotalCents: 18000,
      gstCents: 1800,
      totalCents: 19800,
    }).returning()

    await db.insert(invoiceItems).values({
      invoiceId: invoice2.id,
      description: 'Bathroom rain shower head standard fixture',
      qty: '1.000',
      unitPriceCents: 18000,
      lineTotalCents: 18000,
    })

    console.log('✓ Seeded demo invoices (Paid & Draft)')
  }

  console.log('🌿 Seeding completed successfully!')
  process.exit(0)
}

seed().catch((err) => {
  console.error('❌ Seeding failed:', err)
  process.exit(1)
})
