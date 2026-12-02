import { NextResponse } from 'next/server'

/** iOS universal links for password reset (ADR-0020). Set APPLE_TEAM_ID in the web env. */
export function GET() {
  const teamId = process.env.APPLE_TEAM_ID?.trim()
  if (!teamId) {
    return NextResponse.json(
      { error: 'APPLE_TEAM_ID is not configured' },
      { status: 503 },
    )
  }

  return NextResponse.json(
    {
      applinks: {
        apps: [],
        details: [
          {
            appID: `${teamId}.com.tradiemate`,
            paths: ['/reset-password', '/reset-password/*'],
          },
        ],
      },
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=3600',
      },
    },
  )
}
