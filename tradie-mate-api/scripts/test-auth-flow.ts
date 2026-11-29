import 'dotenv/config'

// Test login flow + calling protected API endpoints through backend (Better Auth).
// Run while the server is running at 127.0.0.1:3000.

const BASE = process.env.TEST_API_URL || 'http://127.0.0.1:3000'

async function main() {
  // 1. Login with email/password via API (Better Auth under the hood).
  const loginRes = await fetch(`${BASE}/auth/email/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'test@tradiemate.com', password: 'Password123!' }),
  })

  const login: any = await loginRes.json()
  const token = login?.access_token ?? login?.data?.access_token
  if (!token) {
    throw new Error(`login failed (${loginRes.status}): ${JSON.stringify(login)}`)
  }

  // 2. GET /jobs with bearer token.
  const res = await fetch(`${BASE}/jobs`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const body = await res.text()
  console.log('GET /jobs STATUS', res.status)
  console.log('GET /jobs BODY', body.slice(0, 300))

  // 3. POST /jobs with bearer token.
  const createRes = await fetch(`${BASE}/jobs`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Test Job via auth flow',
      address: '1 Test St, Brisbane QLD 4000',
    }),
  })
  const createBody = await createRes.text()
  console.log('POST /jobs STATUS', createRes.status)
  console.log('POST /jobs BODY', createBody.slice(0, 300))
}

main().catch((err) => {
  console.error('ERR', (err as Error).message)
  process.exit(1)
})
