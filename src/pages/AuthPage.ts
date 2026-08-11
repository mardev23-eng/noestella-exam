'use strict';

/**
 * Page Object: authentication modal of The Automation Challenge.
 *
 * Flow observed on the live site:
 *   1. The header shows a "SIGN UP OR LOGIN" button while logged out.
 *   2. Clicking "Start" opens the auth modal; "OR LOGIN" reveals a LOG IN
 *      form (Email, Password).
 *   3. On success the modal closes and the header button is replaced by the
 *      account's name (so "SIGN UP OR LOGIN" disappearing means success).
 *
 * This automation uses the LOG IN flow only — no sign-up.
 */

import type { Locator, Page } from 'playwright';
import type { AuthConfig } from '../config';

export class AuthPage {
  private readonly page: Page;
  private readonly auth: AuthConfig;

  constructor(page: Page, authConfig: AuthConfig) {
    this.page = page;
    this.auth = authConfig;
  }

  /** Selector helpers (kept as methods so they read like documentation). */
  private signupOrLoginButton(): Locator {
    return this.page.getByRole('button', { name: 'SIGN UP OR LOGIN', exact: true });
  }
  private emailInput(): Locator {
    return this.page.locator('input[type="email"]:visible').first();
  }
  private passwordInput(): Locator {
    return this.page.locator('input[type="password"]:visible').first();
  }

  /**
   * Makes sure the session is authenticated by logging in with the configured
   * account. The header shows "SIGN UP OR LOGIN" while logged out, so its
   * absence is the "already logged in" signal.
   * @returns true if a login was performed, false if already logged in
   */
  async ensureLoggedIn(): Promise<boolean> {
    await this.page.waitForTimeout(2500);

    // Already logged in? (header no longer shows "SIGN UP OR LOGIN")
    if ((await this.signupOrLoginButton().count()) === 0) {
      return false; // nothing to do
    }

    // Click "Start" to pop open the auth modal.
    await this.page.getByRole('button', { name: 'Start' }).click({ timeout: 20000 });
    await this.page.waitForTimeout(2000);

    await this.logIn();

    // Wait for the modal to close (header button changes away from
    // "SIGN UP OR LOGIN").
    await this.signupOrLoginButton().waitFor({ state: 'hidden', timeout: 30000 });
    return true;
  }

  /** Switches to the LOG IN form, fills it and submits it. */
  private async logIn(): Promise<void> {
    await this.page.getByRole('button', { name: 'OR LOGIN', exact: true }).click();
    await this.page.waitForTimeout(1500);

    await this.emailInput().fill(this.auth.email);
    await this.passwordInput().fill(this.auth.password);

    // Tick the "remember me" checkbox if the form shows one (Bubble default).
    const remember = this.page.locator('input[type="checkbox"]:visible').first();
    if ((await remember.count()) > 0) {
      await remember.check({ force: true }).catch(() => {});
    }

    await this.page.getByRole('button', { name: 'LOG IN', exact: true }).click();
  }
}
