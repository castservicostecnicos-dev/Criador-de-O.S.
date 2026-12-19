import type { CFContext } from '../../_lib/env';
import { extractTokenFromRequest, getAuthConfig, verifySessionToken } from '../../_lib/auth';
import { jsonResponse } from '../../_lib/http';

export async function onRequestGet({ request, env }: CFContext): Promise<Response> {
  const cfg = await getAuthConfig(env);
  let authenticated = false;
  if (!cfg.needsSetup) {
    const token = extractTokenFromRequest(request);
    if (token) {
      authenticated = await verifySessionToken(env, token);
    }
  }
  return jsonResponse({
    authenticated,
    needsSetup: cfg.needsSetup,
    envPasswordConfigured: cfg.envPasswordConfigured,
  });
}
