import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import mime from 'mime'
import { glob } from 'node:fs/promises'
import { env } from './config/env'

/** R2 is S3-compatible. Point @aws-sdk/client-s3 at the Cloudflare endpoint. */
export function r2Client(): S3Client {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
  })
}

/**
 * Upload all files in distDir to R2 under the prefix (e.g. sites/<id>/v<n>/).
 * Return the number of files uploaded.
 */
export async function uploadDir(client: S3Client, distDir: string, prefix: string): Promise<number> {
  let count = 0
  for await (const entry of glob('**/*', { cwd: distDir, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const rel = path.relative(distDir, path.join(entry.parentPath ?? entry.path, entry.name))
    const body = await readFile(path.join(distDir, rel))
    const key = `${prefix}${rel.split(path.sep).join('/')}`
    await client.send(
      new PutObjectCommand({
        Bucket: env.R2_BUCKET,
        Key: key,
        Body: body,
        ContentType: mime.getType(rel) ?? 'application/octet-stream',
      }),
    )
    count += 1
  }
  return count
}
