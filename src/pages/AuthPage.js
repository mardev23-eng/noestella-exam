'use strict';

/**
 * Page Object for the authentication modal of The Automation Challenge.
 *
 * Flow observed on the live site:
 *   1. Clicking "Start" opens a SIGN UP / LOG IN modal.
 *   2. The modal offers a SIGN UP form (First Name, Last Name, Email,
 *      Password) and an "OR LOGIN" switch that reveals a LOG IN form
 *      (Email, Password).
 *   3. On success the modal closes and the header shows the user's first
 *      name instead of "SIGN UP OR LOGIN".
 */

class AuthPage {
  /**
   * @param {import('playwright').Page} page
   * @param {object} authConfig config.auth from config.js
   */
  constructor(page, authConfig) {
    this.page = page;
    this.auth = authConfig;
  }

  /** Selector helpers (kept as methods so they read like documentation). */
  _signupOrLoginButton() {
    return this.page.getByRole('button', { name: 'SIGN UP OR LOGIN', exact: true });
  }
  _firstNameInput() {
    return this.page.locator('input[placeholder="First Name"]:visible').first();
  }
  _lastNameInput() {
    return this.page.locator('input[placeholder="Last Name"]:visible').first();
  }
  _emailInput() {
    return this.page.locator('input[type="email"]:visible').first();
  }
  _passwordInput() {
    return this.page.locator('input[type="password"]:visible').first();
  }

  /**
   * Makes sure the session is authenticated, either by signing up a brand
   * new account or by logging in to an existing one (config.auth.signUp).
   *
   * If the header already shows a user name we assume we are logged in.
   */
  async ensureLoggedIn() {
    await this.page.waitForTimeout(2500);

    // Already logged in? (header shows the first name, not "SIGN UP OR LOGIN")
    const alreadyLoggedIn =
      (await this._signupOrLoginButton().count()) === 0 &&
      (await this.page.getByRole('button', { name: this.auth.firstName }).count()) > 0;

    if (alreadyLoggedIn) {
      return false; // nothing to do
    }

    // Click "Start" to pop open the auth modal.
    await this.page.getByRole('button', { name: 'Start' }).click({ timeout: 20000 });
    await this.page.waitForTimeout(2000);

    if (this.auth.signUp) {
      await this._signUp();
    } else {
      await this._logIn();
    }

    // Wait for the modal to close (header button changes to the first name).
    await this.page
      .getByRole('button', { name: this.auth.firstName })
      .waitFor({ state: 'visible', timeout: 30000 });
    return true;
  }

  /** Fills the SIGN UP form and submits it. */
  async _signUp() {
    await this._firstNameInput().fill(this.auth.firstName);
    await this._lastNameInput().fill(this.auth.lastName);
    await this._emailInput().fill(this.auth.email);
    await this._passwordInput().fill(this.auth.password);
    await this.page.getByRole('button', { name: 'SIGN UP', exact: true }).click();
  }

  /** Switches to the LOG IN form, fills it and submits it. */
  async _logIn() {
    await this.page.getByRole('button', { name: 'OR LOGIN', exact: true }).click();
    await this.page.waitForTimeout(1500);

    await this._emailInput().fill(this.auth.email);
    await this._passwordInput().fill(this.auth.password);

    // Tick the "remember me" checkbox if the form shows one (Bubble default).
    const remember = this.page.locator('input[type="checkbox"]:visible').first();
    if ((await remember.count()) > 0) {
      await remember.check({ force: true }).catch(() => {});
    }

    await this.page.getByRole('button', { name: 'LOG IN', exact: true }).click();
  }
}

module.exports = { AuthPage };
