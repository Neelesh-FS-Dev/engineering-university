---
id: L020
slug: aws-cloud-architecture-and-terraform
module: aws-cloud
order: 1
day: 19
title: "AWS cloud architecture, IAM, S3 presigned uploads and Terraform"
summary: "The core AWS building blocks (accounts, IAM, VPCs, compute, storage, queues), how to think about least-privilege access, how a presigned S3 POST limits uploads without a server in the path, and how Terraform describes that infrastructure as reviewable code. The upload helper is tested offline; the AWS and Terraform commands were not run because there is no AWS account and Terraform is not installed here."
difficulty: intermediate
prerequisites: [L007, L012, L015]
tags: [aws, iam, s3, presigned-urls, vpc, terraform, infrastructure-as-code, least-privilege, cloud]
related: [L007, L017, L019]
status: drafted
quiz:
  - question: "Why does an IAM policy with Action 's3:*' on Resource '*' violate least privilege?"
    options:
      - "It is too slow."
      - "It grants every S3 action on every bucket in the account, far beyond what the workload needs."
      - "IAM does not support S3."
      - "It only applies to the root user."
    answer: 1
    explanation: "Least privilege means granting only the actions on the resources the workload uses. A wildcard action on all resources lets a compromised workload delete or read data it never needed."
  - question: "Why use a presigned POST rather than a presigned PUT for user uploads?"
    options:
      - "A presigned POST is cheaper."
      - "A presigned POST can enforce a maximum size and content type in the signed policy; a presigned PUT cannot limit the size."
      - "A presigned PUT cannot upload images."
      - "Only POST works from browsers."
    answer: 1
    explanation: "The policy of a presigned POST carries conditions such as content-length-range, so S3 rejects an oversized file. A presigned PUT signs the request but not the body size."
  - question: "What does Terraform's plan step do?"
    options:
      - "It creates the resources immediately."
      - "It compares the desired configuration with the recorded state and shows the changes it would make, without applying them."
      - "It deletes the state file."
      - "It runs the application tests."
    answer: 1
    explanation: "Plan is a read-only preview. Apply makes the changes. Reviewing the plan before applying is the main safety step in infrastructure-as-code."
interview:
  - question: "How would you give a web service access to one S3 bucket and nothing else?"
    level: intermediate
    answer: "Attach an IAM role to the compute (task role, instance profile or service account), not long-lived access keys. The role's policy allows only the needed actions (for example s3:GetObject and s3:PutObject) on the bucket and prefix it uses, with an explicit Resource ARN such as arn:aws:s3:::bucket/prefix/*. Add a bucket policy if cross-account access is needed, and enable server-side encryption and public access blocks. Verify with IAM policy simulation and by trying a forbidden action from the workload."
    signal_source: author
    follow_ups:
      - "What is the difference between an IAM user and a role?"
      - "How do you avoid leaking credentials into logs or code?"
  - question: "Design a file upload for user avatars that does not pass through your servers."
    level: advanced
    answer: "The API issues a presigned POST scoped to a per-user key prefix, with a content-length-range, an allowed content type and a short expiry. The browser uploads directly to S3. A bucket notification or a worker validates the object (real content type, dimensions, malware scan if needed), rewrites it to a canonical format, and only then marks the avatar as active in the database. Until validation, the object is not served. This keeps large bodies off your servers and makes the upload policy enforceable by S3."
    signal_source: author
    follow_ups:
      - "What if a user uploads a valid image under a fake extension?"
      - "How do you stop a user from overwriting another user's object?"
  - question: "How do you manage infrastructure changes safely across environments?"
    level: advanced
    answer: "Describe infrastructure as code in a version-controlled repository, with separate state per environment and a remote locked state backend. Changes go through a pull request that shows the plan output. Apply runs from CI with restricted credentials after approval, never from a laptop against production. Use modules for shared patterns, pin provider versions, and detect drift by running plan on a schedule."
    signal_source: author
    follow_ups:
      - "What happens if two people apply at the same time?"
      - "How do you import a resource that was created by hand?"
references:
  - title: "Presigned URLs and presigned POST for uploads"
    source: AWS S3 User Guide
    url: https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html
    type: official-docs
    difficulty: intermediate
    why: "How time-limited upload access works and what a presigned POST policy can enforce."
  - title: "Security best practices in IAM"
    source: AWS IAM User Guide
    url: https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html
    type: official-docs
    difficulty: intermediate
    why: "The least-privilege and role guidance used in the lesson."
  - title: "IAM policies and their evaluation"
    source: AWS IAM User Guide
    url: https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies.html
    type: official-docs
    difficulty: intermediate
    why: "Explicit Deny, default Deny and how statements combine."
  - title: "Blocking public access to your Amazon S3 storage"
    source: AWS S3 User Guide
    url: https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html
    type: official-docs
    difficulty: intermediate
    why: "The account and bucket settings that prevent accidental public exposure."
  - title: "Amazon S3 data consistency"
    source: Amazon Web Services
    url: https://aws.amazon.com/s3/consistency/
    type: official-docs
    difficulty: intermediate
    why: "Read-after-write consistency, which the lesson relies on when reasoning about uploads."
  - title: "Terraform state"
    source: HashiCorp
    url: https://developer.hashicorp.com/terraform/language/state
    type: official-docs
    difficulty: intermediate
    why: "What state holds, why it must be shared and locked, and how drift appears."
  - title: "terraform plan command"
    source: HashiCorp
    url: https://developer.hashicorp.com/terraform/cli/commands/plan
    type: official-docs
    difficulty: beginner
    why: "The plan step and its exit codes used in review pipelines."
  - title: "Terraform documentation"
    source: HashiCorp
    url: https://developer.hashicorp.com/terraform/docs
    type: official-docs
    difficulty: beginner
    why: "The reference for configuration language, providers and the CLI."
  - title: "File Upload Cheat Sheet"
    source: OWASP
    url: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
    type: official-docs
    difficulty: intermediate
    why: "Validating uploads by content rather than extension or declared type."
---

## What is it

Amazon Web Services (AWS) is a set of cloud services: compute (virtual machines, containers, functions), storage (object, block and file), databases, queues, networking and identity. Terraform is a tool that describes those resources in configuration files and creates, changes or deletes them to match the description. Together they let a team build, change and review infrastructure with the same discipline as application code.

## Why does it exist

Clicking through a console works once. It does not reproduce, it leaves no review trail, and it drifts from what anyone thinks is running. Cloud services also make security mistakes easy to make at scale: a permissive policy or a public bucket is one click away. Infrastructure as code and least-privilege identity address both problems.

## Prerequisites

- Authentication, tokens and authorisation from [Lesson L007](/learn/auth-security/authentication-tokens-and-authorization) apply directly to IAM.
- Request and response contracts from [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting) help with the upload flow.
- Real-time and long-lived connections from [Lesson L015](/learn/realtime/websockets-and-realtime-systems) matter for load balancers.

## How it works internally

**Accounts and identity.** An AWS account is a boundary for billing and resources. Identity and Access Management (IAM) decides who or what can perform actions. A policy is a JSON document with statements: an effect (Allow or Deny), actions, resources and optional conditions. Access is denied by default; an explicit Deny overrides any Allow.

**Roles, not keys.** A workload should assume a role. The compute platform gives it temporary credentials that rotate automatically. Long-lived access keys in code or environment files leak and are rarely rotated.

**Networking.** A Virtual Private Cloud (VPC) is a private network with subnets. Public subnets route to the internet; private subnets do not, and reach it through a NAT gateway. Security groups act as stateful firewalls on instances and network interfaces. The default posture should be private unless a component must be public.

**Storage.** S3 stores objects in buckets with keys. Access is controlled by IAM policies, bucket policies and access control lists. Block Public Access should be on by default. A presigned URL or presigned POST gives a client time-limited access without credentials.

**Presigned POST.** The server signs a policy document that describes the allowed upload: the bucket, a key prefix, a size range, a content type and an expiry. The client sends a multipart form to S3 with the signed fields and the file. S3 checks the signature and each condition before it stores the object. The server never sees the bytes.

**Terraform.** A configuration declares resources and their arguments. Terraform keeps a state file that maps declarations to real resource IDs. `terraform plan` compares configuration, state and the real world, and prints the intended changes. `terraform apply` executes them. The state must be stored remotely with locking, so two applies cannot run together.

## Step-by-step execution flow

An avatar upload:

1. The browser asks the API for an upload. The API checks the user's session and returns a presigned POST for `avatars/<userId>/` with a 2 MB limit, `image/png` or `image/jpeg`, and a five-minute expiry.
2. The browser posts the file directly to the S3 bucket with the signed fields.
3. S3 rejects the request if the size, the type, the key prefix or the signature does not match, or if the policy has expired.
4. S3 stores the object and emits an event. A worker reads the object, checks its real type and dimensions, writes a canonical copy, and records the result in the database.
5. The avatar URL is shown only after the worker marks the upload as valid.

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|1. request presigned POST| API[API: checks session]
  API -->|2. signed policy| B
  B -->|3. multipart POST, file| S3[(S3 bucket: quarantine/)]
  S3 -->|4. object created event| W[Validation worker]
  W -->|5. canonical copy| S3P[(S3 bucket: public/)]
  W --> DB[(Database: avatar status)]
```

The API never touches file bytes. The worker is the only component that moves a file into the public prefix.

## Real-world analogy

A building's keycard system. Each contractor gets a card that opens only the rooms on their job, for the hours of their shift, and is issued by the front desk rather than copied from a master key. A delivery drops parcels at a locked hatch with the size and label checked by the hatch, not by the front desk; a porter inspects each parcel before it goes to the shelf.

## Practical example

The upload helper is `src/lib/uploads.ts`, with three tests in `tests/uploads.test.ts`. The tests sign offline with the AWS documentation's example credentials, so nothing is sent to AWS. They decode the signed policy and check its conditions:

| Check | Result |
|---|---|
| Policy contains `content-length-range` 1 to 2,000,000 bytes, the key prefix and the content type | Pass |
| Policy expiry is about 300 seconds ahead | Pass |
| A file name with `../` is rejected before signing | Pass |
| A size limit of 10 GB is rejected | Pass |

Nothing was uploaded to S3, so the test proves that the policy is correct, not that S3 accepts the upload. A real upload needs an account and a bucket.

## Production-level code examples

The least-privilege policy for the upload worker, written as Terraform. The ARNs are placeholders for your own bucket:

```hcl
data "aws_iam_policy_document" "avatar_worker" {
  statement {
    sid       = "ReadQuarantine"
    actions   = ["s3:GetObject"]
    resources = ["arn:aws:s3:::eu-uploads/avatars/quarantine/*"]
  }
  statement {
    sid       = "WritePublic"
    actions   = ["s3:PutObject"]
    resources = ["arn:aws:s3:::eu-uploads/avatars/public/*"]
  }
  statement {
    sid       = "DeleteQuarantine"
    actions   = ["s3:DeleteObject"]
    resources = ["arn:aws:s3:::eu-uploads/avatars/quarantine/*"]
  }
}

resource "aws_s3_bucket_public_access_block" "uploads" {
  bucket                  = aws_s3_bucket.uploads.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
```

**Not run in this lab:** Terraform is not installed here and there is no AWS account, so this configuration has not been validated, planned or applied. Run `terraform fmt`, `terraform validate` and `terraform plan` before use, and review the plan output in a pull request.

## Trade-offs

- **Managed services versus self-hosting.** Managed services reduce operations work and cost more per unit; self-hosting is cheaper at scale and needs staff to run it.
- **Presigned uploads versus proxying through the API.** Direct uploads save server bandwidth and keep bodies off your servers, but you lose the chance to inspect bytes in the request path.
- **One account per environment versus shared accounts.** Separate accounts limit blast radius and make permissions simpler; they cost more to administer.
- **Terraform versus the cloud's native tool.** Terraform works across providers and has a large ecosystem; a native tool may integrate more tightly with one cloud.

## Performance implications

- A VPC endpoint for S3 keeps traffic on the AWS network and avoids NAT gateway charges for S3 calls from private subnets.
- Multipart upload speeds large files by sending parts in parallel; presigned POST is best for files up to a few hundred megabytes.
- Cross-region calls add latency; keep the compute and the bucket in the same region.
- Terraform plan on a large state can be slow; split state by component so each plan is small.

## Security considerations

- Never embed access keys in code, images or CI logs. Use roles, OIDC federation for CI, and short-lived tokens.
- Enable Block Public Access on every account and bucket, and enable default encryption.
- Give each workload its own role with only the actions and resources it uses.
- Log access with CloudTrail for management events and S3 server access or data events where needed.
- Treat uploaded files as hostile: validate the real content, strip metadata, and never serve from the quarantine prefix.

## Scalability considerations

- S3 scales request rates per key prefix, so spreading keys across prefixes helps very high request rates. Modern S3 handles most workloads without special naming.
- Auto scaling groups and container services scale compute; the database and queues are usually the real limits.
- Keep Terraform modules small and versioned so that many teams can change their part without conflicts.
- Plan account and region structure early; moving workloads later is costly.

## Common mistakes

- **Wildcard IAM policies.** One compromised workload then reaches every resource.
- **Public buckets for private files.** Block Public Access is the safety net.
- **Long-lived access keys.** They leak and outlive their purpose.
- **Applying Terraform from a laptop to production.** Nobody else sees the change, and the state can be corrupted.
- **Local Terraform state.** It is not shared, not locked and easy to lose.
- **Trusting uploaded content type.** The browser's claim is not a validation.

## Edge cases and failure scenarios

- **Expired presigned POST.** S3 rejects the upload with an access error; the client must request a new policy rather than retry the same one.
- **Upload succeeded but the worker crashed.** The object stays in quarantine. A retry of the event or a periodic sweep finds it.
- **Concurrent Terraform applies.** With remote locking, the second apply waits or fails; without it, the state can diverge.
- **Drift.** A resource changed by hand differs from the code. Plan shows the difference; apply would revert it, so decide first whether the change should be kept.
- **Object without a database row.** A crash between the upload and the database write leaves an object nobody knows about. Record the pending upload in the database before issuing the policy, and sweep quarantine for rows that never completed. (S3 itself is strongly consistent for reads after writes, so the gap is in your application's bookkeeping.)

## Debugging and troubleshooting

1. **Read the error code.** `AccessDenied` on a call means IAM or a bucket policy; check the role, the policy statements and any explicit Deny.
2. **Use the IAM policy simulator.** It shows whether an action on a resource is allowed for a given principal.
3. **Check the presigned POST fields.** A `SignatureDoesNotMatch` error usually means the fields were changed or the clock is wrong.
4. **Run `terraform plan` with `-detailed-exitcode`** in CI; exit code 2 means changes are pending.
5. **Trace events.** For a missing validation, check the bucket notification configuration and the worker's logs for the object key.

## Best practices

- Use roles and short-lived credentials for every workload and for CI.
- Write the smallest policy that works, with explicit resource ARNs.
- Keep buckets private by default and encrypt them.
- Put Terraform state in a remote, locked backend, one state per environment.
- Review every plan before apply, and apply from CI with approvals.
- Validate uploads server-side before they are served.
- Tag resources with owner, environment and cost centre.

## Frequently asked questions

**Should I use Lambda, containers or virtual machines?** Choose by the workload: functions for short event-driven work, containers for services with steady traffic, virtual machines when you need full control. Lesson L019 covers containers.

**Is S3 presigned POST the only way to upload?** No. Presigned PUT suits small files where size enforcement is not needed, and multipart upload suits very large files.

**Why not store uploads in the database?** Large binary data in a database is expensive to back up and slow to serve. Object storage is designed for it.

**Do I need Terraform if I have a few resources?** A few resources can be managed by hand, but the review trail and reproducibility are worth it as soon as more than one person or environment is involved.

## Interview questions

**Q: How would you give a web service access to one S3 bucket and nothing else?**
Attach a role to the compute with an explicit policy: the needed actions on the bucket and prefix only. No long-lived keys. Block public access, encrypt, and verify with the policy simulator.

**Q: Design an avatar upload that does not pass through your servers.**
A presigned POST with size, type, prefix and expiry. The browser uploads to a quarantine prefix. A worker validates and rewrites the file, and only then does the avatar become visible.

**Q: How do you manage infrastructure changes safely?**
Infrastructure as code in version control, remote locked state per environment, plans reviewed in pull requests, apply from CI with restricted credentials, and scheduled plans to detect drift.

## Practical assignment

1. Run `npx vitest run tests/uploads.test.ts`. Add a test that the policy rejects a content type not in an allow list.
2. Create an AWS account with billing alerts, enable Block Public Access, and create one bucket and one role with the policy above. Test with the policy simulator and with an actual upload of a small file.
3. Install Terraform, write the configuration above in a module, and run `terraform fmt`, `terraform validate` and `terraform plan`. Record the plan output.
4. Write a short runbook for an upload that fails validation: what the user sees, how the quarantined object is found, and how it is deleted.

## Revision notes

- IAM: deny by default; explicit Deny wins; least privilege with explicit resource ARNs.
- Prefer roles and temporary credentials to access keys.
- Private subnets by default; NAT for outbound access.
- Presigned POST enforces size and type in the signed policy; presigned PUT does not limit size.
- Validate uploads server-side before serving them.
- Terraform: plan before apply; remote locked state; one state per environment.
- Block Public Access and encryption by default on buckets.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
