---
id: L018
slug: linux-git-shell-and-nginx
module: linux-git-nginx
order: 1
day: 23
title: "Linux, git, shell scripting and nginx in practice"
summary: "The working tools behind most backend work: how processes, signals, file permissions and exit codes behave, how a shell script can be made safe with strict mode, a lock and a cleanup trap, how git bisect finds a regression automatically, and how nginx proxies, rate-limits and compresses. Each example was run in a scratch lab; the lab ran on macOS with BSD tools and bash 3.2, not on a Linux server."
difficulty: intermediate
prerequisites: [L001, L012, L019]
tags: [linux, shell, bash, git, bisect, nginx, reverse-proxy, rate-limiting, gzip, processes, signals, file-permissions]
related: [L019, L021, L012]
status: drafted
quiz:
  - question: "What does exit code 75 mean in the lock example, and why use it instead of 1?"
    options:
      - "It means the script succeeded."
      - "It signals a temporary failure (EX_TEMPFAIL) so a caller can retry later, which is different from a permanent error."
      - "It is a signal number."
      - "It means the file was missing."
    answer: 1
    explanation: "Exit codes carry meaning for callers. A lock held by another run is temporary and worth retrying; a missing file is permanent and is reported with 1."
  - question: "Why does a shell script that uses mkdir as a lock release it in an EXIT trap?"
    options:
      - "So that the lock survives the script's end."
      - "So the lock is removed on every exit path, including errors that set -e triggers, not only on the success path."
      - "Because mkdir does not work without a trap."
      - "To print the exit code."
    answer: 1
    explanation: "Without the trap, an error after the lock is taken leaves it behind and every later run fails until someone removes it by hand."
  - question: "A proxied response is not compressed when a client request has passed through another proxy. Which nginx setting changes that?"
    options:
      - "gzip_types"
      - "gzip_proxied any"
      - "proxy_buffering off"
      - "limit_req_status"
    answer: 1
    explanation: "gzip_proxied decides compression for requests that carry a Via header from an earlier proxy. The default is off, so those responses are not compressed until it is set."
interview:
  - question: "A service started failing after a deploy. How do you find the bad commit?"
    level: intermediate
    answer: "Find a known good commit and the current bad one, then use git bisect with a script that exits 0 for good and 1 for bad. Bisect halves the range each step, so it needs about log2(n) runs for n commits. Make the check deterministic: if a test is flaky, bisect can point at the wrong commit. Run it with git bisect run so the search is automatic, then read the commit it reports and confirm the cause before reverting."
    signal_source: author
    follow_ups:
      - "What do you do if the regression depends on timing?"
      - "How do you handle commits that cannot be built?"
  - question: "How would you rate-limit an API at the edge with nginx?"
    level: intermediate
    answer: "Define a limit_req_zone keyed by client address with a rate such as 5 requests per second, then apply limit_req to the location with a burst and nodelay, and set limit_req_status 429 so clients see the right status. Check the behaviour with a burst test. Remember that the key is the address the proxy sees: behind another load balancer you must use the real client address from a trusted header, or every client shares one limit."
    signal_source: author
    follow_ups:
      - "Why does the key matter when clients sit behind NAT?"
      - "What does burst with nodelay do differently from a queue?"
  - question: "Walk through what happens between a browser request and an nginx upstream."
    level: intermediate
    answer: "nginx accepts the TCP connection on a listening socket, parses the HTTP request, selects a server block by Host and a location by the request path, applies policies such as rate limits and headers, then opens or reuses a connection to the upstream and proxies the request, adding forwarding headers. It buffers or streams the response back to the client, compressing it if the configuration allows. Each step is a point where a timeout, a limit or a misconfigured header can change the outcome."
    signal_source: author
    follow_ups:
      - "Where does TLS terminate, and what changes if it terminates at nginx?"
      - "What is the role of X-Forwarded-For, and why must you trust it selectively?"
references:
  - title: "Module ngx_http_limit_req_module"
    source: nginx.org
    url: https://nginx.org/en/docs/http/ngx_http_limit_req_module.html
    type: official-docs
    difficulty: intermediate
    why: "limit_req_zone, burst, nodelay and limit_req_status as used in the lab."
  - title: "Module ngx_http_gzip_module"
    source: nginx.org
    url: https://nginx.org/en/docs/http/ngx_http_gzip_module.html
    type: official-docs
    difficulty: intermediate
    why: "gzip and gzip_proxied, including the Via-header rule and its default of off."
  - title: "Module ngx_http_proxy_module"
    source: nginx.org
    url: https://nginx.org/en/docs/http/ngx_http_proxy_module.html
    type: official-docs
    difficulty: intermediate
    why: "proxy_pass, proxy_set_header and the forwarding variables for client addresses."
  - title: "Module ngx_http_core_module"
    source: nginx.org
    url: https://nginx.org/en/docs/http/ngx_http_core_module.html
    type: official-docs
    difficulty: beginner
    why: "server and location selection, which decides which block handles a request."
  - title: "git bisect"
    source: Git documentation
    url: https://git-scm.com/docs/git-bisect
    type: official-docs
    difficulty: intermediate
    why: "The binary search over history and the exit-code convention for git bisect run."
  - title: "Bash Reference Manual"
    source: GNU
    url: https://www.gnu.org/software/bash/manual/bash.html
    type: official-docs
    difficulty: intermediate
    why: "Strict mode, traps, parameter expansion and exit status."
  - title: "sysexits.h (exit codes)"
    source: OpenBSD manual
    url: https://man.openbsd.org/sysexits
    type: official-docs
    difficulty: beginner
    why: "The meaning of EX_TEMPFAIL (75) and other conventional exit codes."
  - title: "signal(7)"
    source: Linux man-pages
    url: https://www.man7.org/linux/man-pages/man7/signal.7.html
    type: official-docs
    difficulty: intermediate
    why: "SIGTERM, SIGKILL and why SIGKILL cannot be caught."
  - title: "flock(1)"
    source: Linux man-pages
    url: https://www.man7.org/linux/man-pages/man1/flock.1.html
    type: official-docs
    difficulty: intermediate
    why: "The standard file-lock tool on Linux, compared with the mkdir lock used in the lab."
  - title: "ShellCheck"
    source: ShellCheck project
    url: https://www.shellcheck.net/
    type: repo
    difficulty: beginner
    why: "Static analysis for shell scripts, recommended in the practical assignment."
---

## What is it

Most backend work runs on Linux servers or in containers, and it is driven from a shell. The tools in this lesson are the everyday ones: processes and signals, file permissions and exit codes, the shell scripts that automate operations, git for history and debugging, and nginx as the reverse proxy in front of applications. Knowing how they behave, including their failure modes, is what separates a quick fix from a long outage.

## Why does it exist

Systems fail at the edges between tools: a script that ignores a failed command, a lock that survives a crash, a proxy that silently skips compression, a regression hidden in a hundred commits. Each failure is small and each is quick to fix once understood, and slow to find without the habits this lesson describes.

## Prerequisites

- HTTP requests, headers and status codes ([Lesson L001](/learn/networking-browser/from-url-to-rendered-page)).
- The rate limiter and error contract in [Lesson L012](/learn/api-backend-architecture/api-design-errors-and-rate-limiting).
- Containers and the process model from [Lesson L019](/learn/containers-kubernetes/containers-and-kubernetes).

## How it works internally

**Processes and signals.** Each running program is a process with an ID. A process ends with an exit code (0 for success, 1 to 255 for failure). A signal interrupts a process: SIGTERM asks it to stop and gives it a chance to clean up; SIGKILL stops it immediately and cannot be caught. Well-behaved servers handle SIGTERM by stopping new work and finishing current requests, which is what container orchestrators expect.

**File permissions.** Every file has an owner, a group and permission bits for read, write and execute. A directory must be writable and executable to create or enter entries. A `Permission denied` error from `cp` usually means the destination directory, not the file, is the problem.

**Exit codes and strict mode.** A shell script continues after a failed command unless told otherwise. `set -euo pipefail` makes it stop on the first failing command (`-e`), on use of an unset variable (`-u`), and on a failure anywhere in a pipeline (`-o pipefail`). Exit codes carry meaning: `sysexits.h` defines 75 (EX_TEMPFAIL) for a temporary failure worth retrying.

**Locks with mkdir.** `mkdir` either creates a directory or fails because it exists, in one step. That makes a directory a simple lock. `flock` is the usual tool on Linux, but it is not installed on macOS by default, so the mkdir form works on both.

**Traps.** `trap 'command' EXIT` runs the command whenever the script exits, including after an error that `set -e` triggers. Use it to release locks and remove temporary files.

**git history and bisect.** Every commit is a snapshot with a parent. `git bisect` performs a binary search over a range of commits: you name a known good and a known bad commit, and it checks out the middle one. `git bisect run <script>` automates the search: the script exits 0 for good, 1 for bad and 125 to skip a commit that cannot be tested. For n commits, it needs about log2(n) checks.

**nginx as a reverse proxy.** nginx selects a `server` block by the listening address and `server_name`, then a `location` block by the request path. A `proxy_pass` forwards the request to an upstream and returns its response. `limit_req_zone` defines a token-style limit keyed by a variable such as the client address; `limit_req` applies it to a location, with a `burst` for short spikes. `gzip` compresses responses by type. For requests that came through an earlier proxy (signalled by a `Via` header), `gzip_proxied` decides whether to compress, and its default is `off`.

## Step-by-step execution flow

A nightly backup job that rotates a database file:

1. Cron starts `rotate.sh` with the file and a retention count.
2. The script enables strict mode and checks that the source exists. A missing file exits 1 at once.
3. It takes the lock with `mkdir`. If another run holds the lock, it exits 75, which tells the scheduler to retry later.
4. It registers the EXIT trap that removes the lock, then copies the file with a UTC timestamp.
5. It removes the oldest copies beyond the retention count.
6. The trap removes the lock on every exit path, including a failed copy.

## Architecture

```mermaid
flowchart LR
  C[Client] --> N[nginx: server block, location, limit_req, gzip]
  N -->|proxy_pass, forwarding headers| A1[App instance 1]
  N --> A2[App instance 2]
  N -->|static files| FS[(Static root)]
  N -->|429 when over limit| C
```

nginx holds the policies that apply to every request before the application sees it: limits, compression and headers. The application holds the rules that depend on business data.

## Real-world analogy

A building's security desk. The desk checks who is entering (server block), sends each visitor to the right floor (location), limits how many people may come through per minute (rate limit), and passes the visitor's name along on a slip so the floor knows who came in (forwarding headers). A night-shift routine has a checklist (strict mode), a sign on the door that says the room is in use (the lock), and a rule that the sign comes down whatever happens during the shift (the trap).

## Practical example

The lab ran each example on macOS (BSD tools, bash 3.2, nginx 1.31.11, git 2.54). Each test below was run and its output recorded.

**Rotation script.** Five runs with retention 3 left three copies. A missing file exited 1 with a message. A lock held by another run exited 75 with `another rotation is running`. A failed copy (the backup directory made read-only) exited 1 and removed the lock, and a normal run succeeded after the directory was made writable again.

**nginx proxy.** The static file was served directly. `/api/` proxied to a backend on port 3100 with the client address forwarded. A burst of 20 requests with `rate=5r/s burst=5 nodelay` returned 5 responses with status 200 and 15 with 429.

**gzip with a Via header.** A request with `Via: 1.1 upstream-cdn` and `Accept-Encoding: gzip` was not compressed under the default setting, and was compressed after `gzip_proxied any` was added. A request without `Via` was compressed under both settings.

**git bisect.** A ten-commit history had a regression introduced at commit 6. `git bisect run` with a check script found commit 6 as the first bad commit.

## Production-level code examples

The rotation script as tested in the lab:

```bash
#!/usr/bin/env bash
set -euo pipefail

src="${1:?usage: rotate.sh <file> [keep]}"
keep="${2:-3}"
dest_dir="$(dirname "$0")/backups"
lock="$(dirname "$0")/.rotate.lock"

[[ -f "$src" ]] || { echo "error: $src not found" >&2; exit 1; }

if ! mkdir "$lock" 2>/dev/null; then
  echo "another rotation is running" >&2
  exit 75                                  # temporary: the scheduler may retry
fi
trap 'rmdir "$lock"' EXIT                  # release on every exit path

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
cp -p "$src" "$dest_dir/$(basename "$src").$stamp"
ls -t "$dest_dir/$(basename "$src")".* 2>/dev/null | tail -n +"$((keep + 1))" | while IFS= read -r old; do rm -f -- "$old"; done
```

The nginx configuration used for the rate-limit and compression tests:

```nginx
http {
  gzip on;
  gzip_types application/json;
  gzip_proxied any;                          # compress responses to requests that came through a proxy

  limit_req_zone $binary_remote_addr zone=api:10m rate=5r/s;

  server {
    listen 127.0.0.1:8081;
    location /api/ {
      limit_req zone=api burst=5 nodelay;
      limit_req_status 429;                  # the right status for rate limits, not the default 503
      proxy_pass http://127.0.0.1:3100;
      proxy_set_header Host $host;
      proxy_set_header X-Forwarded-For $remote_addr;
      proxy_read_timeout 5s;
    }
  }
}
```

Two cautions from the lab. The rate-limit key is `$binary_remote_addr`, the address nginx sees: behind another load balancer every client shares one address, so you must derive the real address from a trusted forwarding header. And `proxy_set_header X-Forwarded-For $remote_addr` replaces any value the client sent, while `$proxy_add_x_forwarded_for` appends to it. Either way the application must trust only the entries its own proxies added.

## Trade-offs

- **Shell scripts versus a programming language.** Shell is ideal for gluing commands together and for short operational tasks; a language with tests is better once a script grows past a screen or handles complex data.
- **nginx versus an application-level limiter.** nginx limits cheaply before the application runs, but it sees only addresses and paths. An application limiter knows the user and the business rule.
- **Bisect versus reading history.** Bisect is systematic and needs a reliable check. Reading the log is faster when the change is obvious.
- **Compression versus CPU.** Compressing responses saves bandwidth and costs CPU; compress text types, and skip images and already compressed files.

## Performance implications

- A file copy in the rotation script is I/O bound; run it on a schedule outside peak hours.
- `ls -t` on a directory with many thousands of files is slow; keep retention directories small or use a naming scheme that avoids sorting.
- nginx compression at a high level costs CPU per response; the default level is a sensible trade-off.
- `proxy_read_timeout` bounds how long nginx waits for a slow upstream. Set it above the upstream's normal worst case and below the client's patience.

## Security considerations

- Do not run services as root. A web process needs a low-privilege user and access only to the files it serves.
- Check file permissions on secrets and configuration; a world-readable key file is an incident waiting to happen.
- Never trust `X-Forwarded-For` or `Via` from the internet. Only accept them from proxies you control.
- Validate script inputs. Quote every variable and check file names before using them in a command.
- Keep nginx and its modules updated; expose only the listening addresses you need.

## Scalability considerations

- nginx handles many connections with a small number of worker processes, because it is event-driven. Tune `worker_connections` to the file descriptor limit.
- Rate limits keyed by address behave differently at scale: a large office behind one address can be throttled as a single client.
- Shell-driven maintenance across many hosts is better done with an orchestration tool than a loop over SSH.
- Bisect runs cost one build and test per step; a slow test makes a large history expensive to search.

## Common mistakes

- **Missing `set -e`.** A failed command is ignored and the script reports success.
- **No cleanup trap.** A crash leaves a stale lock and every later run fails.
- **Unquoted variables.** A file name with a space splits into two arguments.
- **Default 503 for rate limits.** Clients cannot tell overload from a limit.
- **Trusting forwarded addresses.** A client can spoof them and bypass per-address limits.
- **A flaky bisect check.** The search points at an innocent commit.

## Edge cases and failure scenarios

- **Script killed with SIGKILL.** No trap runs, so the lock stays. Detect stale locks with a timestamp or a PID file, and remove them only after checking the owner is gone.
- **Disk full during copy.** The copy fails; `set -e` stops the script and the trap removes the lock, but the partial file remains and should be removed.
- **nginx reload with a bad config.** `nginx -t` checks the syntax; a reload with an invalid file is refused and the old configuration keeps running.
- **Upstream closes early.** nginx returns a 502 to the client; check the upstream's logs for the matching request.
- **Clock differences on timestamps.** Using UTC in file names avoids ordering problems across time zones.

## Debugging and troubleshooting

1. **Check the exit code.** `echo $?` after a command; for a script, read the code and the message.
2. **Run a script with `bash -x`.** It prints each command before it runs.
3. **Find what holds a port.** `lsof -i :8081` (or `ss -ltnp` on Linux) shows the process listening.
4. **Test nginx before reload.** `nginx -t` checks the configuration; `nginx -T` prints the effective configuration.
5. **Read the nginx error log.** Limits, upstream failures and permission errors all appear there with the request context.
6. **Use `git bisect log`** to see the search so far, and `git bisect reset` when done.

## Best practices

- Start scripts with `set -euo pipefail`, quote variables, and check inputs.
- Release every resource in an EXIT trap.
- Use meaningful exit codes, and document what callers should do with each.
- Run `nginx -t` before every reload, and keep the configuration in version control.
- Use `limit_req_status 429` and `Retry-After` for rate limits.
- Trust forwarding headers only from known proxies.
- Make a bisect check deterministic and fast; retry flaky checks before trusting them.

## Frequently asked questions

**Should I use bash or sh?** Use bash when you need arrays or other bash features, and declare it with a `#!/usr/bin/env bash` line. Plain POSIX sh is more portable but more limited.

**Why is my nginx returning 503 for rate-limited requests?** The default `limit_req_status` is 503. Set it to 429.

**What is the difference between SIGTERM and SIGKILL?** SIGTERM asks a process to stop and lets it clean up. SIGKILL cannot be caught and stops it at once.

**Can git bisect handle merges?** Yes, with `git bisect run` and a script that tests the commit as checked out. Merge-heavy histories may need care when choosing good and bad commits.

## Interview questions

**Q: A service broke after a deploy. How do you find the commit?**
Use `git bisect` between a known good and the bad commit with a deterministic check, and let `git bisect run` do the search. Confirm the commit it reports before reverting.

**Q: How would you rate-limit an API at the edge with nginx?**
A `limit_req_zone` keyed by the real client address, `limit_req` with a burst and nodelay, and `limit_req_status 429`. Test it with a burst, and make sure the key is the real client address when there is another proxy in front.

**Q: What happens between a browser request and an nginx upstream?**
The socket is accepted, the request is parsed, a server block and location are selected, policies are applied, the request is proxied with forwarding headers, and the response is streamed or buffered back, compressed if allowed.

## Practical assignment

1. Run `shellcheck` on the rotation script if you have it, and fix every warning. Then test the script on a file with spaces in its name.
2. Add a stale-lock detector: store the PID in the lock directory and remove the lock if that process no longer exists. Test it by creating a lock with a dead PID.
3. Set up nginx with two upstreams and a health check, and show that a stopped upstream is skipped. Write down which nginx version and which open-source features you used.
4. Create a git repository with 50 commits and a regression in commit 37. Time how long `git bisect run` takes and count the checks it made.

## Revision notes

- Exit codes: 0 success, 1 failure, 75 temporary failure worth retrying.
- `set -euo pipefail` plus quoting makes scripts stop on errors.
- `mkdir` is an atomic lock; release it in an EXIT trap.
- SIGTERM lets a process clean up; SIGKILL does not.
- `git bisect run` finds the first bad commit in about log2(n) checks.
- nginx: `limit_req` with burst and nodelay; `limit_req_status 429`.
- `gzip_proxied any` is needed to compress responses to requests that came through another proxy.
- Trust forwarding headers only from proxies you control.

## Further reading

The sources for this lesson are listed in the Sources block below the quiz, with the type, difficulty and reason for each.
