---
id: S146
title: "A push notification link opens the home screen instead of the order, and sometimes opens a different user's order"
difficulty: intermediate
module: react-native
scale_assumptions: "Hypothetical: a shopping app with deep links such as /orders/:id; links are sent in push notifications; the app restores the last session before handling the link. Numbers are for this exercise."
status: drafted
---

## Problem

Tapping a notification opens the home screen when the app was closed, because the link is handled before sign-in finishes. In a shared-device case, a link can open an order belonging to the previous user.

## Constraints

- A deep link must resolve only after the session is known.
- Links must never open data for the wrong account.
- Links to screens the user cannot access must fail clearly.

## Naive approach

Navigate to the link as soon as the app receives it.

## Why it fails

The navigation runs before the session and the data are ready, so the route falls back to the default screen. If an old navigation state is still in memory, it can show the previous account's content.

## Possible solutions

1. **Hold the link until authentication is resolved**, then navigate. The app keeps the pending link in state and handles it after sign-in.
2. **Check ownership on the screen**, so the order is loaded only if it belongs to the signed-in account, and the screen shows a clear message otherwise.
3. **Clear navigation state on account change**, so no screen from the previous account survives a switch.

Use all three. Holding the link fixes timing, the ownership check protects data, and clearing state prevents carry-over.

## Recommended architecture

- A link router that stores the pending path until the session is ready.
- Screens load data by ID with the viewer's identity, and the server enforces ownership.
- Account switch resets the navigation stack.

## Execution flow

1. The app opens from a notification; the link is stored as pending.
2. Sign-in and session restore complete; the router navigates to the order.
3. The order screen requests the order; the server returns it only if the viewer owns it.

## Trade-offs

- A pending link waits for sign-in, so a signed-out user sees the sign-in screen first, then the order.
- Server checks add a request that the client could skip; the check is what keeps data safe.

## Edge cases

- **Links opened when the app is already running** need the same rules.
- **Expired links** should show a message rather than a blank screen.

## Failure recovery

- A link that fails shows the reason and a path back to the home screen, and it is logged with the route name.

## Testing strategy

- Open a link with the app closed; assert navigation happens after sign-in to the right order.
- Switch accounts and open a link for the first account; assert the second account sees no data.

## Interview cross-questions

1. Why does the link need to wait? (Answer: the destination depends on who is signed in, and that is not known until the session is restored.)
2. Why check ownership on the server? (Answer: the client's routing cannot be trusted to enforce access.)
3. What does an account switch need to clear? (Answer: any navigation state and cached data from the previous account.)
