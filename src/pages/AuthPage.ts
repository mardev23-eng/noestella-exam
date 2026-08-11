'use strict';

/**
 * Page Object: authentication modal of The Automation Challenge.
 *
 * Flow observed on the live site:
 *   1. Clicking "Start" opens a SIGN UP / LOG IN modal.
 *   2. The modal offers a SIGN UP form (First Name, Last Name, Email,
 *      Password) and an "OR LOGIN" switch that reveals a LOG IN form
 *      (Email, Password).
 *   3. On success the modal closes and the header shows the user's first
 *      name instead of "SIGN UP OR LOGIN".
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
  private firstNameInput(): Locator {
    return this.page.locator('input[placeholder="First Name"]:visible').first();
  }
  private lastNameInput(): Locator {
    return this.page.locator('input[placeholder="Last Name"]:visible').first();
  }
  private emailInput(): Locator {
    return this.page.locator('input[type="email"]:visible').first();
  }
  private passwordInput(): Locator {
    return this.page.locator('input[type="password"]:visible').first();
  }

  /**
   * Makes sure the session is authenticated, either by signing up a brand
   * new account or by logging in to an existing one (config.auth.signUp).
   *
   * If the header already shows a user name we assume we are logged in.
   * @returns true if an auth action was performed, false if already logged in
   */
  async ensureLoggedIn(): Promise<boolean> {
    await this.page.waitForTimeout(2500);

    // Already logged in? (header shows the first name, not "SIGN UP OR LOGIN")
    const alreadyLoggedIn =
      (await this.signupOrLoginButton().count()) === 0 &&
      (await this.page.getByRole('button', { name: this.auth.firstName }).count()) > 0;

    if (alreadyLoggedIn) {
      return false; // nothing to do
    }

    // Click "Start" to pop open the auth modal.
    await this.page.getByRole('button', { name: 'Start' }).click({ timeout: 20000 });
    await this.page.waitForTimeout(2000);

    if (this.auth.signUp) {
      await this.signUp();
    } else {
      await this.logIn();
    }

    // Wait for the modal to close (header button changes to the first name).
    await this.page
      .getByRole('button', { name: this.auth.firstName })
      .waitFor({ state: 'visible', timeout: 30000 });
    return true;
  }

  /** Fills the SIGN UP form and submits it. */
  private async signUp(): Promise<void> {
    await this.firstNameInput().fill(this.auth.firstName);
    await this.lastNameInput().fill(this.auth.lastName);
    await this.emailInput().fill(this.auth.email);
    await this.passwordInput().fill(this.auth.password);
    await this.page.getByRole('button', { name: 'SIGN UP', exact: true }).click();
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
