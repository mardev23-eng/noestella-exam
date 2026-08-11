'use strict';

import type { AuthConfig } from './config';
import config from './config';

/**
 * Builds an AuthConfig that SIGNS UP a brand-new, unique account for one test.
 *
 * The challenge tracks each run server-side against the account: an in-flight
 * run has a timer and cannot be restarted until it expires, and the round
 * counter carries over between sessions. Sharing one account across tests — or
 * across re-runs — therefore makes the specs order-dependent and
 * non-repeatable. A unique account per test gives every test a clean round 1
 * and full isolation.
 *
 * Emails use "+<suffix>" addressing derived from the configured account, so no
 * real mailboxes or new registrations are needed.
 */
export function freshAuthConfig(): AuthConfig {
  const [local, domain] = config.auth.email.split('@');
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    ...config.auth,
    signUp: true,
    email: `${local}+${suffix}@${domain}`
  };
}
