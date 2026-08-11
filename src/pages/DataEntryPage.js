'use strict';

/**
 * Page Object for the main data-entry form of The Automation Challenge.
 *
 * The form always shows the same 7 semantic fields:
 *   company_name, address, ein, sector, automation_tool, annual_saving, date
 *
 * HOWEVER, after every "Submit" click Bubble re-renders the fields with a
 * NEW numeric id suffix and in a NEW random position/layout. For example the
 * company field might be `company_name_input_field_5` on round 1 and
 * `company_name_input_field_19` on round 2. The DOM also keeps a hidden
 * 0x0 clone named `..._input_field_1` for every field.
 *
 * Strategy (dynamic-field handling):
 *   - Identify the REAL (current round) input for each semantic prefix by
 *     requiring `offsetParent !== null` (the hidden clone has a zero-sized
 *     box). We resolve the exact element id in page context, then fill that
 *     specific element by id — no ambiguous :visible matching.
 *   - Do NOT click the "Round N of 50" button — doing so resets the whole
 *     run back to the Start screen. The next round's form is already loaded
 *     right after Submit, so we simply fill it again.
 */

const { handleRecaptchaIfPresent } = require('../recaptcha-handler');

class DataEntryPage {
  /**
   * @param {import('playwright').Page} page
   * @param {object} fieldMapping config.fieldMapping from config.js
   */
  constructor(page, fieldMapping) {
    this.page = page;
    this.mapping = fieldMapping; // { formPrefix: excelColumnName }
  }

  _roundCounterButton(roundNumber) {
    return this.page.getByRole('button', {
      name: new RegExp(`^Round ${roundNumber} of 50$`)
    });
  }

  /**
   * Resolves the id of the REAL visible input for a semantic prefix.
   * @returns {Promise<string|null>}
   */
  async _resolveFieldId(prefix) {
    return this.page.evaluate((p) => {
      const els = [...document.querySelectorAll(`input[id^="${p}_input_field_"]`)];
      const real = els.find((el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0);
      return real ? real.id : null;
    }, prefix);
  }

  /**
   * Waits until the current round's form is fully rendered (all 7 real
   * inputs exist and the Submit button is available).
   */
  async _waitForRoundForm(timeoutMs) {
    const prefixes = Object.keys(this.mapping);
    await this.page.waitForFunction(
      (list) => list.every((p) =>
        [...document.querySelectorAll(`input[id^="${p}_input_field_"]`)]
          .some((el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0)
      ),
      prefixes,
      { timeout: timeoutMs }
    );
  }

  /** Starts the challenge (round 1). The auth modal must already be closed. */
  async start() {
    await this.page.getByRole('button', { name: 'Start' }).click({ timeout: 20000 });
    await this._waitForRoundForm(30000);
  }

  /**
   * Fills the current round's form from one Excel row.
   * @param {Record<string,string>} row keyed by semantic prefix
   */
  async fillRound(row) {
    for (const prefix of Object.keys(this.mapping)) {
      const value = row[prefix];
      if (value === undefined || value === '') {
        throw new Error(`Row is missing a value for field "${prefix}"`);
      }
      const id = await this._resolveFieldId(prefix);
      if (!id) {
        // Form may have been mid-render; wait and retry once.
        await this._waitForRoundForm(10000);
        const retried = await this._resolveFieldId(prefix);
        if (!retried) {
          throw new Error(`Could not locate visible input for field "${prefix}"`);
        }
        await this.page.locator(`input#${retried}`).fill(value, { timeout: 10000 });
      } else {
        // Scope to the <input> tag: the app sometimes reuses the same id on
        // a container <div> too, so an id-only locator would be ambiguous.
        await this.page.locator(`input#${id}`).fill(value, { timeout: 10000 });
      }
    }
  }

  /**
   * Clicks the REAL (visible) Submit button using a real mouse click.
   *
   * Bubble keeps every previous round's Submit button in the DOM as a hidden
   * 0x0 clone (submit1, submit2, ...), so role/locator-based clicks resolve to
   * the wrong (hidden) element and timeout. Instead we locate the visible copy
   * (identified by `offsetParent !== null` + non-zero size), read its center
   * coordinates, and drive the mouse to it. A genuine mouse click produces
   * trusted input events, which Bubble's workflow reliably processes — a plain
   * DOM `.click()` (isTrusted=false) is NOT sufficient and leaves the round
   * stuck after clearing the form.
   * @returns {Promise<boolean>} whether a visible Submit button was clicked
   */
  async _clickSubmit() {
    const box = await this.page.evaluate(() => {
      const button = [...document.querySelectorAll('button')].find(
        (b) =>
          (b.innerText || '').trim() === 'Submit' &&
          b.offsetParent !== null &&
          b.getBoundingClientRect().width > 0
      );
      if (!button) return null;
      const rect = button.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    });
    if (!box) return false;
    await this.page.mouse.click(box.x, box.y);
    return true;
  }

  /**
   * Submits the current round and blocks until the submission is ACCEPTED.
   *
   * Acceptance signal for rounds 1..49 is the "Round N+1 of 50" counter
   * appearing. The click itself is retried because it can occasionally land on
   * a transient overlay (Bubble re-renders during animations), and a reCAPTCHA
   * pop-up can gate the round — `handleRecaptchaIfPresent` clears it before
   * every retry. A hard deadline bounds the whole thing.
   *
   * For round 50 there is no next-round counter; acceptance is signalled by
   * the real inputs being cleared and the Submit button disappearing (the
   * app moves to a completion state).
   *
   * @param {number} roundNumber 1-based round that is being submitted
   */
  async submit(roundNumber) {
    const isLast = roundNumber === 50;
    const deadline = Date.now() + 30000;
    let clickCount = 0;

    while (Date.now() < deadline) {
      // Already accepted on a previous attempt?
      if (await this._submissionAccepted(isLast, roundNumber)) return;

      // Clear a reCAPTCHA pop-up that is gating the round (may appear async).
      const res = await handleRecaptchaIfPresent(this.page);
      if (res.handled) {
        console.warn(`[round ${roundNumber}] cleared reCAPTCHA pop-up.`);
      }

      // Click the visible Submit button (trusted mouse events).
      const clicked = await this._clickSubmit();
      if (clicked) {
        clickCount++;
        await this.page.waitForTimeout(700);
        if (await this._submissionAccepted(isLast, roundNumber)) return;
      } else {
        // Submit button gone means the round completed (final round) — or the
        // form is mid-render; brief wait, then re-check.
        await this.page.waitForTimeout(500);
      }
    }

    // Dump page state for diagnosis before throwing.
    const state = await this.page.evaluate(() => ({
      buttons: [...document.querySelectorAll('button')]
        .filter((b) => b.offsetParent !== null)
        .map((b) => (b.innerText || '').trim().slice(0, 40))
        .slice(0, 15),
      iframes: [...document.querySelectorAll('iframe')]
        .map((f) => f.src)
        .filter(Boolean)
        .slice(0, 5),
      dialogs: [...document.querySelectorAll('[role="dialog"], .bubble-element, .modal')]
        .filter((d) => d.offsetParent !== null)
        .map((d) => (d.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 120))
        .slice(0, 5),
    }));
    await this.page
      .screenshot({ path: require('path').join(__dirname, '..', '..', 'failure-state.png'), fullPage: false })
      .catch(() => {});
    throw new Error(
      `[round ${roundNumber}] submission not accepted after ${clickCount} click(s) within 30s\n` +
        JSON.stringify(state, null, 2)
    );
  }

  /** True when the round's submission has been accepted by the app. */
  async _submissionAccepted(isLast, roundNumber) {
    if (!isLast) {
      return (await this._roundCounterButton(roundNumber + 1).count()) > 0;
    }
    return this.evaluateLastRoundAccepted();
  }

  /**
   * True when the last round has been accepted: the Submit button has
   * disappeared and no visible input still holds a value (the app has moved
   * to a completion state and cleared the form).
   */
  async evaluateLastRoundAccepted() {
    return this.page.evaluate(() => {
      const submitVisible = [...document.querySelectorAll('button')].some(
        (b) =>
          (b.innerText || '').trim() === 'Submit' &&
          b.offsetParent !== null &&
          b.getBoundingClientRect().width > 0
      );
      if (submitVisible) return false;
      const anyValue = [...document.querySelectorAll('input')].some(
        (i) => i.offsetParent !== null && i.value !== ''
      );
      return !anyValue;
    });
  }

  /**
   * Waits until the round counter advances to `nextRound` (i.e. the previous
   * submission was accepted and the next form is ready).
   * @param {number} nextRound e.g. 3 when round 2 was just submitted
   */
  async waitForNextRound(nextRound) {
    await this._roundCounterButton(nextRound).waitFor({ state: 'visible', timeout: 25000 });
    // Make sure the freshly rendered fields are ready for the next fill.
    await this._waitForRoundForm(15000);
    // Bubble still runs layout/velocity animations on the new round; a short
    // settle keeps the very next Submit click from racing the re-render.
    await this.page.waitForTimeout(400);
  }

  /** Text of the visible round counter button, e.g. "Round 4 of 50". */
  async roundCounterText() {
    const counter = this.page.getByRole('button', { name: /Round \d+ of 50/ });
    if ((await counter.count()) === 0) return null;
    return (await counter.first().innerText()).trim();
  }
}

module.exports = { DataEntryPage };

