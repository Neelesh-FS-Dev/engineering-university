import { S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';

/**
 * Presigned POST: the browser uploads straight to S3. The policy signed here limits the size,
 * the content type and the key prefix, and it expires. A presigned PUT cannot enforce a size limit.
 */
export async function createUpload(
  client: S3Client,
  opts: { bucket: string; keyPrefix: string; keyName: string; contentType: string; maxBytes: number; expiresSec: number },
) {
  if (opts.maxBytes <= 0 || opts.maxBytes > 50 * 1024 * 1024) throw new RangeError('maxBytes must be 1 byte to 50 MB');
  if (!/^[a-zA-Z0-9._-]+$/.test(opts.keyName)) throw new RangeError('keyName must be a plain file name');
  return createPresignedPost(client, {
    Bucket: opts.bucket,
    Key: `${opts.keyPrefix}${opts.keyName}`,
    Conditions: [
      ['content-length-range', 1, opts.maxBytes],
      ['starts-with', '$key', opts.keyPrefix],
      { 'Content-Type': opts.contentType },
    ],
    Fields: { 'Content-Type': opts.contentType },
    Expires: opts.expiresSec,
  });
}
