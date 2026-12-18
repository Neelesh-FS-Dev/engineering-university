/** Problem Details (RFC 9457) error responses: one shape for every endpoint. */
export class ApiProblem extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500,
    readonly type: string,
    readonly title: string,
    readonly detail: string,
  ) {
    super(title);
  }
}

export function toResponse(err: unknown, requestId: string, log: (entry: unknown) => void = console.error): Response {
  const problem = err instanceof ApiProblem
    ? err
    : new ApiProblem(500, 'https://api.example.com/problems/internal', 'Internal error', 'An unexpected error occurred.');
  if (problem.status === 500) log({ requestId, err }); // full detail goes to logs, not the client
  return new Response(
    JSON.stringify({ type: problem.type, title: problem.title, status: problem.status, detail: problem.detail, requestId }),
    { status: problem.status, headers: { 'content-type': 'application/problem+json' } },
  );
}
