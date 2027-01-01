import { readAuthConfig } from '../server/authProviders';

export async function GET() {
  return Response.json(readAuthConfig());
}
