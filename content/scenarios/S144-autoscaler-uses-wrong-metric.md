---
id: S144
title: "The autoscaler adds pods during a traffic spike, but latency stays high because the pods are waiting on a database"
difficulty: intermediate
module: containers-kubernetes
scale_assumptions: "Hypothetical: a service whose requests are mostly waiting on a database; CPU per pod stays around 20 percent; the autoscaler targets 70 percent CPU and never scales out; latency is 1.8 seconds at peak. Numbers are for this exercise. Kubernetes was not run in this repository; autoscaling behaviour is described from the Kubernetes documentation."
status: drafted
---

## Problem

Latency is high during peaks, but the autoscaler does not add pods because CPU is low. The service is busy waiting, not computing, and adding pods would add more waiting on the same database.

## Constraints

- Scaling must respond to real saturation.
- Adding pods must not overload the database.
- The metric must reflect the service's actual bottleneck.

## Naive approach

Lower the CPU target so the autoscaler scales sooner.

## Why it fails

CPU is not the limit. A lower target scales out on noise without fixing the bottleneck, and it would add more connections to the database.

## Possible solutions

1. **Scale on a request-based metric**, such as in-flight requests or queue depth per pod, which reflects waiting. The [Kubernetes HorizontalPodAutoscaler documentation](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/) describes custom and external metrics.
2. **Fix the bottleneck**: the database queries or connection pool, as in [Scenario S051](/scenarios/S051).
3. **Bound the scale-out** with the database's connection budget, so more pods cannot exceed what the database can serve.

Use option 2 as the main fix, option 1 so scaling follows real load, and option 3 to protect the database.

## Recommended architecture

- Autoscaler on in-flight requests per pod, with a maximum replica count derived from the database budget.
- Dashboards for latency, in-flight requests and database wait time together.
- Connection pool sized per pod, so the total stays within budget.

## Execution flow

1. Traffic rises; in-flight requests per pod grow past the target, and the autoscaler adds pods up to the cap.
2. The database wait time is visible, showing whether more pods help or whether the database is the limit.
3. When the database is saturated, the cap holds and the alert says so.

## Trade-offs

- Custom metrics need a metrics pipeline and adapter; setup cost is real.
- A cap can leave latency high; the alert must point to the database, not to the service.

## Edge cases

- **Scale-in** can remove pods holding in-flight work; use graceful shutdown.
- **Cold pods** take time to warm; set the metric target with that in mind.

## Failure recovery

- During an incident, the replica cap can be raised only if database headroom exists; check first.

## Testing strategy

- Load test with a database stub that has a fixed limit; assert pods stop scaling at the cap and latency reflects the limit.
- Assert scaling responds to in-flight growth within the expected window.

## Interview cross-questions

1. Why does CPU mislead here? (Answer: the service spends its time waiting on I/O, so CPU stays low while requests queue.)
2. What metric reflects waiting? (Answer: in-flight requests or queue depth.)
3. Why cap replicas? (Answer: more replicas can overload a shared dependency.)
