import { describe, expect, it } from 'vitest';
import { S3Client } from '@aws-sdk/client-s3';
import { createUpload } from '@/lib/uploads';

// Offline signing with the AWS documentation's example credentials: nothing is sent to AWS.
const client = new S3Client({
  region: 'eu-west-1',
  credentials: { accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' },
});

const base = { bucket: 'eu-uploads', keyPrefix: 'users/42/', keyName: 'avatar.png', contentType: 'image/png', maxBytes: 2_000_000, expiresSec: 300 };

describe('presigned POST upload', () => {
  it('signs a policy that limits size, content type and key prefix, and expires', async () => {
    const { url, fields } = await createUpload(client, base);
    expect(url).toContain('eu-uploads');
    expect(fields.key).toBe('users/42/avatar.png');
    const policy = JSON.parse(Buffer.from(fields.Policy!, 'base64').toString('utf8'));
    expect(policy.conditions).toEqual(expect.arrayContaining([
      ['content-length-range', 1, 2_000_000],
      ['starts-with', '$key', 'users/42/'],
      { 'Content-Type': 'image/png' },
    ]));
    const expires = new Date(policy.expiration).getTime();
    expect(expires - Date.now()).toBeGreaterThan(250_000);
    expect(expires - Date.now()).toBeLessThan(310_000);
    expect(fields['X-Amz-Signature']).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects a path traversal in the file name', async () => {
    await expect(createUpload(client, { ...base, keyName: '../secrets.txt' })).rejects.toThrow('plain file name');
  });

  it('rejects an unbounded size limit', async () => {
    await expect(createUpload(client, { ...base, maxBytes: 10 * 1024 * 1024 * 1024 })).rejects.toThrow('maxBytes');
  });
});
