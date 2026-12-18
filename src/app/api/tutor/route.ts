import { createTutorApi, type TutorEnv } from '@/lib/tutor';

// The handler reads the environment and calls the model, so it must run per request on the server.
export const dynamic = 'force-dynamic';

const api = createTutorApi({ env: process.env as TutorEnv });

/** Reports whether the tutor is configured. Returns no key and no detail about the key. */
export function GET() {
  return api.status();
}

/** Answers one question about one lesson. The lesson text is looked up on the server by id. */
export function POST(request: Request) {
  return api.ask(request);
}
