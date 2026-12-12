import { AwsClient } from 'aws4fetch'
import type { AssetSigner } from './asset-signer'

export function createWorkerAssetSigner(env: {
  R2_ACCOUNT_ID: string
  R2_ACCESS_KEY_ID: string
  R2_SECRET_ACCESS_KEY: string
  R2_BUCKET: string
}): AssetSigner {
  const hostname = `${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
  const presigner = new AwsClient({
    service: 's3', region: 'auto', accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  })

  return {
    async signUpload({ key, contentType }) {
      const path = `/${[env.R2_BUCKET, ...key.split('/')].map(encodeURIComponent).join('/')}`
      const expiresIn = 300
      const uploadUrl = new URL(`https://${hostname}${path}`)
      uploadUrl.searchParams.set('X-Amz-Expires', String(expiresIn))
      const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString()
      const signed = await presigner.sign(uploadUrl, {
        method: 'PUT', headers: { 'content-type': contentType }, aws: { signQuery: true },
      })
      return { uploadUrl: signed.url, expiresAt }
    },
  }
}
