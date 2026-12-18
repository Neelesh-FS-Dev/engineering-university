---
id: L019
slug: containers-and-kubernetes
module: containers-kubernetes
order: 1
day: 20
title: "Containers, images and Kubernetes: scheduling, probes and rollouts"
summary: "How a container is a Linux process with namespaces and cgroups, how images are layered and why their build order matters, and how Kubernetes keeps a desired set of pods running with probes, resource requests, services and rolling updates. The manifest's selectors were checked statically; no image was built and no cluster was used, because the Docker daemon is not running and kubectl is not installed here."
difficulty: intermediate
prerequisites: [L001, L020, L012]
tags: [docker, containers, kubernetes, pods, deployments, probes, cgroups, namespaces, helm, rollouts]
related: [L020, L021, L017]
status: drafted
quiz:
  - question: "What are cgroups responsible for in a container?"
    options:
      - "Isolating the network namespace."
      - "Limiting and accounting CPU, memory and I/O for a group of processes."
      - "Building the image layers."
      - "Storing secrets."
    answer: 1
    explanation: "Namespaces isolate what a process can see. Cgroups limit what it can use. A memory limit that is exceeded causes the kernel to kill the process (OOMKilled)."
  - question: "What is the difference between a readiness probe and a liveness probe in Kubernetes?"
    options:
      - "They are the same check with different names."
      - "Readiness decides whether the pod receives traffic; liveness decides whether the container should be restarted."
      - "Liveness routes traffic; readiness restarts containers."
      - "Probes only run at deploy time."
    answer: 1
    explanation: "A failing readiness probe removes the pod from service endpoints without restarting it. A failing liveness probe restarts the container. Confusing them causes restart loops or traffic to broken pods."
  - question: "Why does a Dockerfile copy the lock file and install dependencies before copying the rest of the source?"
    options:
      - "It makes the image smaller."
      - "Layers are cached in order, so changing source code does not invalidate the dependency layer."
      - "Docker requires that order."
      - "It makes the container run faster."
    answer: 1
    explanation: "Each instruction makes a layer. When a layer changes, all later layers rebuild. Putting the rarely changing dependency install first keeps builds fast."
interview:
  - question: "What happens when you push a new image tag to a Kubernetes Deployment?"
    level: intermediate
    answer: "The Deployment controller creates a new ReplicaSet for the new pod template. It scales the new ReplicaSet up and the old one down within the rolling update limits (maxSurge and maxUnavailable). A new pod receives traffic only after its readiness probe passes, so a broken image does not take all traffic. If the rollout stalls, the Deployment's progress deadline is reached and the change can be rolled back to the previous ReplicaSet."
    signal_source: author
    follow_ups:
      - "What happens if the new version needs a database migration?"
      - "Why should you not use the latest tag?"
  - question: "A pod keeps restarting with OOMKilled. What do you check?"
    level: intermediate
    answer: "OOMKilled means the container exceeded its memory limit and the kernel killed it. Check the memory usage over time against the limit, whether the application's heap or cache is unbounded, whether the runtime is sized to the limit (for example a JVM or Node heap that is larger than the container limit), and whether a recent change increased memory use. Fix by bounding caches, setting runtime heap limits below the container limit, profiling, or raising the limit with a measured reason."
    signal_source: author
    follow_ups:
      - "How does a CPU limit differ from a memory limit?"
      - "What is the difference between requests and limits?"
  - question: "How do you run an application on Kubernetes that must be reachable only from inside the cluster?"
    level: intermediate
    answer: "Use a Service of type ClusterIP, which gives the pods a stable virtual IP and DNS name inside the cluster. Do not expose it through an Ingress or LoadBalancer. Apply NetworkPolicies to restrict which pods may connect, and use an internal load balancer only if other networks must reach it. Clients inside the cluster address it by the service DNS name, which keeps working as pods come and go."
    signal_source: author
    follow_ups:
      - "What does a NetworkPolicy do if the cluster's network plugin does not enforce it?"
      - "How does DNS resolve a service name?"
references:
  - title: "Pods"
    source: Kubernetes documentation
    url: https://kubernetes.io/docs/concepts/workloads/pods/
    type: official-docs
    difficulty: beginner
    why: "What a pod is, how containers share network and storage in it, and its lifecycle."
  - title: "Deployments"
    source: Kubernetes documentation
    url: https://kubernetes.io/docs/concepts/workloads/controllers/deployment/
    type: official-docs
    difficulty: intermediate
    why: "Rolling updates, ReplicaSets and the progress deadline used in the rollout section."
  - title: "Configure liveness, readiness and startup probes"
    source: Kubernetes documentation
    url: https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/
    type: official-docs
    difficulty: intermediate
    why: "The exact semantics of each probe and what a failure does."
  - title: "Resource Management for Pods and Containers"
    source: Kubernetes documentation
    url: https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/
    type: official-docs
    difficulty: intermediate
    why: "Requests, limits, OOMKilled and CPU throttling."
  - title: "Service"
    source: Kubernetes documentation
    url: https://kubernetes.io/docs/concepts/services-networking/service/
    type: official-docs
    difficulty: intermediate
    why: "Stable virtual IPs, selectors and endpoints."
  - title: "Network Policies"
    source: Kubernetes documentation
    url: https://kubernetes.io/docs/concepts/services-networking/network-policies/
    type: official-docs
    difficulty: advanced
    why: "How NetworkPolicies select pods and why the network plugin must enforce them."
  - title: "Disruptions and PodDisruptionBudgets"
    source: Kubernetes documentation
    url: https://kubernetes.io/docs/concepts/workloads/pods/disruptions/
    type: official-docs
    difficulty: intermediate
    why: "How voluntary evictions are limited to keep capacity available during maintenance."
  - title: "Pod Security Standards"
    source: Kubernetes documentation
    url: https://kubernetes.io/docs/concepts/security/pod-security-standards/
    type: official-docs
    difficulty: intermediate
    why: "The baseline and restricted profiles behind runAsNonRoot and capability limits."
  - title: "Multi-stage builds"
    source: Docker documentation
    url: https://docs.docker.com/build/building/multi-stage/
    type: official-docs
    difficulty: beginner
    why: "How the build stage is separated from the runtime image."
  - title: "Docker build cache"
    source: Docker documentation
    url: https://docs.docker.com/build/cache/
    type: official-docs
    difficulty: intermediate
    why: "Why instruction order determines which layers are reused."
  - title: "Control Group v2"
    source: Linux kernel documentation
    url: https://docs.kernel.org/admin-guide/cgroup-v2.html
    type: official-docs
    difficulty: advanced
    why: "How cgroups account for and limit CPU and memory of a process group."
  - title: "namespaces(7)"
    source: Linux man-pages
    url: https://man7.org/linux/man-pages/man7/namespaces.7.html
    type: official-docs
    difficulty: advanced
    why: "The namespace types that isolate what a container process can see."
---

## What is it

A container is an ordinary Linux process that the kernel isolates with namespaces (what it can see: process IDs, network interfaces, mounts, hostnames) and limits with control groups (cgroups: how much CPU, memory and I/O it can use). An image is a bundle of read-only layers plus configuration, and a container is a writable layer on top of an image. Kubernetes is a system that runs many containers across many machines and keeps the number and placement of those containers matching a declared desired state.

## Why does it exist

Applications depend on specific libraries, runtimes and operating system files. Containers package those together so that a build runs the same way on a laptop, in CI and in production. Kubernetes exists because running containers by hand does not scale: something must place them on machines, restart them when they fail, route traffic to healthy copies, and roll out new versions without downtime.

## Prerequisites

- You should know processes, files and the network stack ([Lesson L001](/learn/networking-browser/from-url-to-rendered-page)).
- Cloud infrastructure and IAM from [Lesson L020](/learn/aws-cloud/aws-cloud-architecture-and-terraform) apply to where clusters run.
- Error and health-check conventions from [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting) help with probe design.

## How it works internally

**Namespaces and cgroups.** The Linux kernel provides the mechanisms. Namespaces separate PID, network, mount, UTS (hostname) and user views. Cgroups account for and limit resources. When a container exceeds its memory limit, the kernel's out-of-memory handler kills a process in that cgroup, and Kubernetes reports the container as `OOMKilled`. CPU limits do not kill; they throttle.

**Image layers.** Each Dockerfile instruction that changes the filesystem creates a layer identified by a content hash. Layers are shared between images and cached during builds. A build reuses a cached layer only if the instruction and its inputs are unchanged, and it rebuilds every later layer when one changes. Ordering instructions from least to most frequently changing keeps builds fast.

**Kubernetes control plane.** The API server stores desired state in etcd. Controllers watch that state and act on the difference: the Deployment controller manages ReplicaSets, which manage Pods. The scheduler assigns pods to nodes that have enough free resource requests. Each node runs a kubelet that starts containers and reports their health.

**Requests and limits.** A request is what the scheduler reserves for a pod; a limit is the maximum the container may use. A pod with requests that fit nowhere stays Pending. Memory limits are enforced by the kernel; CPU limits are enforced by throttling.

**Probes.** A readiness probe decides whether a pod is in its Service's endpoints. A liveness probe decides whether the kubelet restarts the container. A startup probe delays the other two for slow-starting applications. Keeping the liveness check shallow (process is responsive) and the readiness check meaningful (dependencies reachable) avoids restart storms when a database is briefly unavailable.

**Services.** A Service gives a stable virtual IP and DNS name that routes to pods matching its selector and ready endpoints. Clients use the name; pods can come and go behind it.

**Rolling updates.** A Deployment replaces pods gradually. `maxSurge` and `maxUnavailable` bound how many extra and how many missing pods are allowed during the rollout. A new pod is added to the Service only when it is ready.

## Step-by-step execution flow

A release of `booking-api` version 1.4.2:

1. CI builds the image from the Dockerfile and pushes it to a registry with an immutable tag, such as the commit SHA.
2. The manifest is updated to the new image and applied. The Deployment controller creates a new ReplicaSet.
3. The scheduler places new pods where requests fit. Each new pod starts, and the kubelet runs its startup and readiness probes.
4. When the readiness probe passes, the pod joins the Service. The old ReplicaSet scales down one pod at a time as new pods become ready.
5. If new pods never become ready, the rollout stalls. The team rolls back, which scales the old ReplicaSet back up.

## Architecture

```mermaid
flowchart LR
  CI[CI: build and push image] --> R[(Registry)]
  D[Deployment: desired 3 replicas] --> RS[ReplicaSet v1.4.2]
  RS --> P1[Pod]
  RS --> P2[Pod]
  RS --> P3[Pod]
  S[Service: stable name] -->|ready endpoints only| P1
  S --> P2
  S --> P3
  K[kubelet on each node] -->|probes| P1
```

The Service selects pods by label. A pod that fails its readiness probe stays in the cluster but leaves the endpoint list.

## Real-world analogy

A restaurant with a pass. The kitchen (cluster) keeps a set number of cooks (pods) on shifts, replaces any cook who leaves, and reassigns stations based on who has spare capacity (requests). The host (Service) seats guests only at stations where the cook is ready (readiness), and a manager who sees a cook frozen at the stove (liveness) sends in a replacement. A new menu is introduced one station at a time, so the restaurant never closes.

## Practical example

The Dockerfile below would build the API. It was not built in this lab: the Docker CLI is installed, but no daemon is running, and the Docker Desktop app is not installed.

```dockerfile
# syntax=docker/dockerfile:1
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci                      # changes only when dependencies change: cached layer
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node                       # not root
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

The Kubernetes manifest below was checked statically in this lab: the Deployment's selector matches its pod template labels, and the Service selects the same pods. That check is a parse of the YAML, not a deployment.

## Production-level code examples

The manifest for the API, with requests, limits, probes and a security context:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: booking-api
spec:
  replicas: 3
  selector:
    matchLabels: { app: booking-api }
  strategy:
    rollingUpdate: { maxSurge: 1, maxUnavailable: 0 }   # never drop below 3 ready pods
  template:
    metadata:
      labels: { app: booking-api }
    spec:
      containers:
        - name: api
          image: registry.example.com/booking-api:1.4.2  # immutable tag, not "latest"
          ports: [{ containerPort: 3000 }]
          resources:
            requests: { cpu: 250m, memory: 256Mi }
            limits: { memory: 512Mi }                    # memory limit only: CPU limits cause throttling
          readinessProbe:
            httpGet: { path: /healthz, port: 3000 }      # checks dependencies
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /livez, port: 3000 }        # process responsiveness only
            initialDelaySeconds: 20
          securityContext:
            runAsNonRoot: true
            allowPrivilegeEscalation: false
---
apiVersion: v1
kind: Service
metadata:
  name: booking-api
spec:
  selector: { app: booking-api }
  ports: [{ port: 80, targetPort: 3000 }]
```

Two choices matter here. The rolling update keeps `maxUnavailable` at zero, so capacity never drops during a release. The liveness probe uses a different path from the readiness probe, so a slow database does not restart healthy pods.

## Trade-offs

- **Containers versus virtual machines.** Containers start in milliseconds and use less memory, but share the host kernel, so they are a weaker isolation boundary than a VM.
- **Kubernetes versus managed platforms.** Kubernetes offers control and portability at the cost of operational complexity. Simpler platforms are often the better choice for a small team.
- **Helm versus plain manifests.** Helm templates reduce repetition across environments and add a templating language to review.
- **Memory limits versus unlimited memory.** A limit protects neighbours on the node; too low a limit causes OOM kills under normal load.

## Performance implications

- Image size affects pull time and cold start; use slim base images and multi-stage builds.
- CPU limits can throttle a container even when the node has spare CPU, because of how the kernel enforces quotas; many teams set CPU requests and leave CPU limits off.
- Resource requests drive scheduling density. Requests far above real usage waste capacity; requests below it cause contention.
- Horizontal Pod Autoscaling scales on measured usage; its reaction time adds lag to traffic spikes.

## Security considerations

- Run as a non-root user, drop capabilities, and set `allowPrivilegeEscalation: false`.
- Do not bake secrets into images. Inject them at runtime from a secret store.
- Pin base images to specific versions and scan them for known vulnerabilities.
- Restrict network access with NetworkPolicies, which only work if the cluster's network plugin enforces them.
- Limit who can apply manifests with role-based access control, and audit the API server.

## Scalability considerations

- Stateless pods scale horizontally by adding replicas; stateful workloads need their own patterns.
- Spread replicas across nodes and zones with anti-affinity or topology spread constraints, so one failure does not take all copies.
- Cluster autoscaling adds nodes when pods are pending; its speed limits how fast you can absorb a spike.
- Large clusters need care with DNS and API server load; monitor both.

## Common mistakes

- **Using the `latest` tag.** A rollout then cannot be traced or reverted cleanly.
- **Liveness probes that check dependencies.** A database outage restarts every pod at once.
- **No resource requests.** The scheduler cannot place pods sensibly and nodes are overcommitted.
- **Running as root.** A container escape then gives root on the node.
- **Huge images.** Pull times delay every scale-out and rollout.
- **Storing state in the container filesystem.** It disappears with the container.

## Edge cases and failure scenarios

- **A new version starts but fails readiness.** The rollout stalls and the old pods keep serving. Roll back or fix forward.
- **Node failure.** Pods on it are rescheduled elsewhere after the node is marked unready and the eviction timeout passes.
- **Image pull failure.** Pods stay in `ImagePullBackOff`; check registry credentials and the exact tag.
- **Pod disruption during maintenance.** A PodDisruptionBudget keeps a minimum number of pods available during voluntary evictions.
- **Clock and DNS problems.** Service discovery depends on cluster DNS; DNS failures look like random connection errors.

## Debugging and troubleshooting

1. **Read pod status.** `kubectl get pods` and `kubectl describe pod` show events such as `OOMKilled`, `Pending` reasons and failed probes.
2. **Read logs of the previous container.** `kubectl logs --previous` shows the output of a crashed container.
3. **Check the rollout.** `kubectl rollout status deployment/booking-api` shows whether the new ReplicaSet is progressing.
4. **Check endpoints.** `kubectl get endpoints booking-api` shows which pods the Service currently routes to; an empty list usually means failing readiness or a selector mismatch.
5. **Inspect the image.** Confirm the running image digest matches the one you built.

## Best practices

- Build small images with multi-stage builds, a non-root user and pinned base versions.
- Tag images with immutable identifiers, and deploy by digest where possible.
- Set requests for every container, a memory limit, and probes that check the right things.
- Use rolling updates with `maxUnavailable: 0` for user-facing services.
- Keep secrets out of images and manifests.
- Scan images in CI and fail the build on critical findings.
- Use a PodDisruptionBudget for services that must stay available.

## Frequently asked questions

**Do I need Kubernetes?** Often not. One or two services on a managed container platform or a single virtual machine may be simpler. Kubernetes pays off with many services, teams and environments.

**What is the difference between a Pod and a container?** A pod is the smallest deployable unit and can hold one or more containers that share a network namespace and storage volumes.

**Why does my pod keep restarting?** Read the events and the previous logs. Common causes are OOMKilled, a failing liveness probe, a crash on startup, or a missing configuration value.

**Is Docker still needed with Kubernetes?** Kubernetes runs containers through a container runtime such as containerd. Docker remains a common way to build images.

## Interview questions

**Q: What happens when you push a new image tag to a Deployment?**
A new ReplicaSet is created; pods are added and removed within the rollout limits; a pod takes traffic only when its readiness probe passes; a stalled rollout can be rolled back.

**Q: A pod keeps restarting with OOMKilled. What do you check?**
Memory against the limit over time, unbounded caches, runtime heap sizing relative to the container limit, and recent changes. Fix the cause, then set the limit from measurement.

**Q: How do you make a service reachable only inside the cluster?**
A ClusterIP Service with NetworkPolicies, reached by its DNS name. No Ingress or external load balancer.

## Practical assignment

1. Install Docker Desktop or another container runtime. Build the Dockerfile above for a small Node app, and record the image size before and after switching to multi-stage.
2. Run the image with `--memory 128m` and make it allocate 200 MB. Observe the exit code and explain it.
3. Deploy the manifest to a local cluster (for example kind or minikube). Break the readiness probe and watch the rollout stall. Then roll back.
4. Write a NetworkPolicy that allows only the frontend pods to reach `booking-api`, and test that a pod with a different label is refused.

## Revision notes

- A container is a process with namespaces (what it sees) and cgroups (what it uses).
- Image layers cache in order: dependencies before source.
- Deployment to ReplicaSet to Pods; the scheduler places pods by requests.
- Readiness controls traffic; liveness controls restarts. Keep liveness shallow.
- Memory limits kill (OOMKilled); CPU limits throttle.
- Rolling updates with `maxUnavailable: 0` keep capacity during releases.
- Use immutable image tags and non-root users.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
