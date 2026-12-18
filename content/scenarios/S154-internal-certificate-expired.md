---
id: S154
title: "An internal service stops accepting connections at midnight because its TLS certificate expired without anyone noticing"
difficulty: intermediate
module: networking-browser
scale_assumptions: "Hypothetical: 40 internal services use certificates issued by an internal authority; the renewal was manual and the certificate was issued with a one-year lifetime; the expiry happened on a weekend. Numbers are for this exercise."
status: drafted
---

## Problem

An internal API stops working at midnight. Clients report certificate errors. The certificate was valid for a year and the renewal reminder went to a mailbox nobody reads.

## Constraints

- Certificates must renew before expiry without manual steps.
- Expiry must be visible before it causes an outage.
- The fix must cover all services, not only this one.

## Naive approach

Renew the certificate and set a calendar reminder.

## Why it fails

A reminder depends on a person. The team has 40 certificates, and the next expiry is already scheduled.

## Possible solutions

1. **Automated issuance and renewal** with a protocol-based client, such as ACME for a certificate authority that supports it, or the internal authority's API.
2. **Expiry monitoring** that alerts at 30, 14 and 7 days, and pages when a certificate is within 48 hours of expiry.
3. **Short lifetimes** combined with automation, so renewal happens often and any failure is found quickly.
4. **Inventory** of every certificate, its owner and the service it protects.

Use options 1 and 2 together, option 4 to know what exists, and option 3 where automation is in place.

## Recommended architecture

- Certificate inventory generated from configuration.
- Renewal automated per service, with a dry run in CI.
- Monitoring that reads each service's presented certificate, not just the file on disk.

## Execution flow

1. A renewal job requests a new certificate 30 days before expiry and installs it.
2. The monitor connects to each service and reads the presented certificate's expiry.
3. A certificate that fails to renew alerts the owner with time to act.

## Trade-offs

- Automation needs credentials for the authority and careful permissions.
- Short lifetimes need reliable automation; without it, they make outages more frequent.

## Edge cases

- **Certificates on devices** that cannot be automated need a separate process and a longer warning window.
- **Clients pinning certificates** must be updated with the renewal; avoid pinning or automate it.

## Failure recovery

- A certificate that expires is replaced immediately; the outage is then tied to the monitor's missed alert and fixed.

## Testing strategy

- A monitor test with a certificate 10 days from expiry; assert the alert fires.
- A renewal test in staging that replaces the certificate and asserts the service presents the new one.

## Interview cross-questions

1. Why don't reminders work? (Answer: they rely on a person remembering, and at scale the reminders are missed.)
2. What should the monitor read? (Answer: the certificate the service actually presents, since the file on disk may differ.)
3. Why shorter lifetimes? (Answer: they force automation to be reliable, so renewal is routine.)
