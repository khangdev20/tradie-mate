import { NextResponse } from 'next/server'

/** Android app links for password reset (ADR-0020). Set ANDROID_CERT_SHA256 in the web env. */
export function GET() {
  const fingerprints = (process.env.ANDROID_CERT_SHA256 ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)

  if (fingerprints.length === 0) {
    return NextResponse.json(
      { error: 'ANDROID_CERT_SHA256 is not configured' },
      { status: 503 },
    )
  }

  return NextResponse.json(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'com.tradiemate',
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ],
    {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=3600',
      },
    },
  )
}
