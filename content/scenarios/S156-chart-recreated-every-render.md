---
id: S156
title: "A dashboard with eight charts takes two seconds to update one filter, because every chart is rebuilt from scratch"
difficulty: intermediate
module: advanced-react
scale_assumptions: "Hypothetical: a dashboard with eight canvas charts; the chart library is initialised inside each component's render; a filter change re-renders the page; each chart takes about 250 ms to initialise. Numbers are for this exercise."
status: drafted
---

## Problem

Changing a filter rebuilds all eight charts. Each chart destroys and recreates its canvas and internal state, which costs about 250 ms each, so the filter feels frozen.

## Constraints

- Charts must update when their data changes.
- Initialisation must happen once per chart instance.
- Cleanup must free the library's resources.

## Naive approach

Create the chart object in the render body and update it there.

## Why it fails

Each render creates a new instance, the previous one is not destroyed properly, and the library does full setup each time. Memory and time both grow.

## Possible solutions

1. **Create the chart in an effect** on mount, and destroy it in the effect's cleanup, so there is one instance per chart.
2. **Update data through the instance's API** in a separate effect that depends on the data, rather than recreating the chart.
3. **Memoise the chart component** and pass only the data it needs, so unchanged charts do not re-render ([Scenario S031](/scenarios/S031)).

Use all three. The effect ties the instance to the component's life, the data effect updates it cheaply, and memoisation avoids work for unchanged charts.

## Recommended architecture

- Each chart component owns a ref to its instance.
- Mount effect creates it; cleanup destroys it.
- Data effect calls the library's update method.

## Execution flow

1. The page mounts; each chart is created once in its effect.
2. A filter changes the data; each affected chart's data effect calls update.
3. The update takes a few milliseconds instead of 250.

## Trade-offs

- Imperative chart APIs need care with React's strict-mode double effects; cleanup must be correct.
- Some libraries cannot update every option in place; those options need a recreation path with a clear trigger.

## Edge cases

- **Resizing** needs its own handling; the library may need a resize call.
- **Hidden charts** in tabs can be created lazily when shown.

## Failure recovery

- A leaked instance shows as growing memory on repeated filter changes; the test below catches it.

## Testing strategy

- Count instance creations across 20 filter changes; assert one per chart.
- Assert cleanup destroys each instance on unmount.

## Interview cross-questions

1. Why is creating in render wrong? (Answer: render must be pure and may run many times, so side effects and resource creation belong in effects.)
2. What does the cleanup return? (Answer: the library's resources, such as canvas contexts and listeners.)
3. Why update instead of recreate? (Answer: updating reuses the existing setup and is much cheaper.)
