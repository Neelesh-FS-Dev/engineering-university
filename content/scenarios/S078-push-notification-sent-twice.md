---
id: S078
title: "Users get the same push notification twice when the app is open on two phones"
difficulty: intermediate
module: react-native
scale_assumptions: "Hypothetical: a messaging app with 2 million users, about 30 percent with two devices; a push is sent to every registered device of the recipient; some devices also show an in-app banner for the same message. Numbers are for this exercise."
status: drafted
---

## Problem

A message arrives on a user's phone and tablet, and both show a push notification. If the app is also open, an in-app banner appears as well. Users see up to three alerts for one message.

## Constraints

- Each device should alert for a message the user has not seen on any device.
- Alerts must still arrive promptly when the device is idle.
- Delivery must not depend on the app being open.

## Naive approach

Send a push to every device of every recipient.

## Why it fails

Every device receives the push independently, and the in-app banner duplicates it when the app is in the foreground. Nothing records that the message was already shown.

## Possible solutions

1. **Collapse keys** on the push, so a newer notification for the same conversation replaces an older one on the device. The platform push services support this; check the current documentation for each platform.
2. **Read state across devices.** When a message is read on one device, the server marks it read and cancels pending pushes for the other devices that have not yet shown it.
3. **Suppress in-app banners** when the same message already produced a push on that device, using the message ID.

Use option 1 for grouping and option 2 for cross-device suppression. Option 3 stops the foreground duplicate.

## Recommended architecture

- Push payload carries the message ID and a collapse key per conversation.
- Server records delivery and read state per device.
- The app checks its local store before showing a banner.

## Execution flow

1. A message is sent; the server pushes to the phone and the tablet with the same message ID.
2. The user reads on the phone; the server marks the message read and sends a silent update that clears the tablet's notification.
3. If the app is open on the tablet, the banner checks the local store and does not repeat the push.

## Trade-offs

- Silent updates are not guaranteed to be delivered on time; the tablet may still show the alert briefly.
- Read state needs an extra write per read.

## Edge cases

- **Offline device** receives the push later; the read-state update may arrive after it shows the alert.
- **Notification permission** disabled on one device; skip it without an error.

## Failure recovery

- If read-state updates fail, the duplicate is a nuisance rather than data loss; the message is still in the app.

## Testing strategy

- Send one message to two registered devices; assert the banner logic shows one alert when the app is open.
- Mark read on one device; assert the other receives a clear-notification update.

## Interview cross-questions

1. What is a collapse key? (Answer: a label that lets the push service replace an older notification with a newer one on the device.)
2. Why track delivery per device? (Answer: a user may read on one device and not on another.)
3. Why is a silent update not guaranteed? (Answer: the platform may defer background work to save battery.)
