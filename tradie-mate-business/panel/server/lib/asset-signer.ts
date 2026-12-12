export type AssetSigner = {
  signUpload(input: { key: string; contentType: string }): Promise<{ uploadUrl: string; expiresAt: string }>
}

/**
 * Test / fallback signer — still returns a URL shape for the Panel contract.
 */
export function createStubAssetSigner(base = 'https://upload.example.test'): AssetSigner {
  return {
    async signUpload({ key, contentType }) {
      const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString()
      const uploadUrl = `${base}/${encodeURIComponent(key)}?contentType=${encodeURIComponent(contentType)}`
      return { uploadUrl, expiresAt }
    },
  }
}

/** Cloudflare R2 via S3-compatible presigned PUT. */
export function createR2AssetSigner(env: {
  R2_ACCOUNT_ID: string
  R2_ACCESS_KEY_ID: string
  R2_SECRET_ACCESS_KEY: string
  R2_BUCKET: string
}): AssetSigner {
  // Lazy require so unit tests that never call signUpload stay light.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3') as typeof import('@aws-sdk/client-s3')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getSignedUrl } = require('@aws-sdk/s3-request-presigner') as typeof import('@aws-sdk/s3-request-presigner')

  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
  })

  return {
    async signUpload({ key, contentType }) {
      const expiresIn = 300
      const uploadUrl = await getSignedUrl(
        client,
        new PutObjectCommand({ Bucket: env.R2_BUCKET, Key: key, ContentType: contentType }),
        { expiresIn },
      )
      return { uploadUrl, expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString() }
    },
  }
}
