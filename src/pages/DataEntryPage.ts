'use strict';

/**
 * Page Object: main data-entry form of The Automation Challenge.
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

import path from 'path';
import type { Locator, Page } from 'playwright';
import type { FieldMapping } from '../config';
import type { FormRow } from '../excel-reader';
import { handleRecaptchaIfPresent } from '../recaptcha-handler';

interface Point {
  x: number;
  y: number;
}

interface FailureState {
  buttons: string[];
  iframes: string[];
  dialogs: string[];
}

export class DataEntryPage {
  private readonly page: Page;
  private readonly mapping: FieldMapping;

  constructor(page: Page, fieldMapping: FieldMapping) {
    this.page = page;
    this.mapping = fieldMapping; // { formPrefix: excelColumnName }
  }

  private roundCounterButton(roundNumber: number): Locator {
    return this.page.getByRole('button', {
      name: new RegExp(`^Round ${roundNumber} of 50$`)
    });
  }

  /**
   * Resolves the id of the REAL visible input for a semantic prefix.
   * @returns the element id, or null if no visible input exists yet
   */
  private async resolveFieldId(prefix: string): Promise<string | null> {
    return this.page.evaluate((p: string) => {
      const els = [...document.querySelectorAll<HTMLInputElement>(`input[id^="${p}_input_field_"]`)];
      const real = els.find(
        (el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0
      );
      return real ? real.id : null;
    }, prefix);
  }

  /**
   * Waits until the current round's form is fully rendered (all 7 real
   * inputs exist).
   */
  private async waitForRoundForm(timeoutMs: number): Promise<void> {
    const prefixes = Object.keys(this.mapping);
    await this.page.waitForFunction(
      (list: string[]) =>
        list.every((p) =>
          [...document.querySelectorAll<HTMLInputElement>(`input[id^="${p}_input_field_"]`)].some(
            (el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0
          )
        ),
      prefixes,
      { timeout: timeoutMs }
    );
  }

  /**
   * Starts the challenge (round 1). Idempotent: if a round is already in
   * progress (counter visible), it does nothing — clicking "Start" in the
   * middle of a challenge would reset the run to the Start screen.
   * The auth modal must already be closed.
   */
  async start(): Promise<void> {
    if ((await this.roundCounterText()) !== null) return;
    await this.page.getByRole('button', { name: 'Start' }).click({ timeout: 20000 });
    await this.waitForRoundForm(30000);
  }

  /**
   * Fills the current round's form from one Excel row.
   * @param row values keyed by semantic prefix
   */
  async fillRound(row: FormRow): Promise<void> {
    for (const prefix of Object.keys(this.mapping)) {
      const value = row[prefix];
      if (value === undefined || value === '') {
        throw new Error(`Row is missing a value for field "${prefix}"`);
      }
      const id = await this.resolveFieldId(prefix);
      if (!id) {
        // Form may have been mid-render; wait and retry once.
        await this.waitForRoundForm(10000);
        const retried = await this.resolveFieldId(prefix);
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
   * @returns whether a visible Submit button was clicked
   */
  private async clickSubmit(): Promise<boolean> {
    const box = await this.page.evaluate((): Point | null => {
      const button = [...document.querySelectorAll<HTMLButtonElement>('button')].find(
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
   * @param roundNumber 1-based round that is being submitted
   */
  async submit(roundNumber: number): Promise<void> {
    const isLast = roundNumber === 50;
    const deadline = Date.now() + 30000;
    let clickCount = 0;

    while (Date.now() < deadline) {
      // Already accepted on a previous attempt?
      if (await this.submissionAccepted(isLast, roundNumber)) return;

      // Clear a reCAPTCHA pop-up that is gating the round (may appear async).
      const res = await handleRecaptchaIfPresent(this.page);
      if (res.handled) {
        console.warn(`[round ${roundNumber}] cleared reCAPTCHA pop-up.`);
      }

      // Click the visible Submit button (trusted mouse events).
      const clicked = await this.clickSubmit();
      if (clicked) {
        clickCount++;
        await this.page.waitForTimeout(700);
        if (await this.submissionAccepted(isLast, roundNumber)) return;
      } else {
        // Submit button gone means the round completed (final round) — or the
        // form is mid-render; brief wait, then re-check.
        await this.page.waitForTimeout(500);
      }
    }

    // Dump page state for diagnosis before throwing.
    const state = await this.page.evaluate((): FailureState => ({
      buttons: [...document.querySelectorAll<HTMLButtonElement>('button')]
        .filter((b) => b.offsetParent !== null)
        .map((b) => (b.innerText || '').trim().slice(0, 40))
        .slice(0, 15),
      iframes: [...document.querySelectorAll<HTMLIFrameElement>('iframe')]
        .map((f) => f.src)
        .filter(Boolean)
        .slice(0, 5),
      dialogs: [...document.querySelectorAll<HTMLElement>('[role="dialog"], .bubble-element, .modal')]
        .filter((d) => d.offsetParent !== null)
        .map((d) => (d.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 120))
        .slice(0, 5)
    }));
    await this.page
      .screenshot({
        path: path.join(__dirname, '..', '..', 'failure-state.png'),
        fullPage: false
      })
      .catch(() => {});
    throw new Error(
      `[round ${roundNumber}] submission not accepted after ${clickCount} click(s) within 30s\n` +
        JSON.stringify(state, null, 2)
    );
  }

  /** True when the round's submission has been accepted by the app. */
  private async submissionAccepted(isLast: boolean, roundNumber: number): Promise<boolean> {
    if (!isLast) {
      return (await this.roundCounterButton(roundNumber + 1).count()) > 0;
    }
    return this.evaluateLastRoundAccepted();
  }

  /**
   * True when the last round has been accepted: the Submit button has
   * disappeared and no visible input still holds a value (the app has moved
   * to a completion state and cleared the form).
   */
  async evaluateLastRoundAccepted(): Promise<boolean> {
    return this.page.evaluate((): boolean => {
      const submitVisible = [...document.querySelectorAll<HTMLButtonElement>('button')].some(
        (b) =>
          (b.innerText || '').trim() === 'Submit' &&
          b.offsetParent !== null &&
          b.getBoundingClientRect().width > 0
      );
      if (submitVisible) return false;
      const anyValue = [...document.querySelectorAll<HTMLInputElement>('input')].some(
        (i) => i.offsetParent !== null && i.value !== ''
      );
      return !anyValue;
    });
  }

  /**
   * Waits until the round counter advances to `nextRound` (i.e. the previous
   * submission was accepted and the next form is ready).
   * @param nextRound e.g. 3 when round 2 was just submitted
   */
  async waitForNextRound(nextRound: number): Promise<void> {
    await this.roundCounterButton(nextRound).waitFor({ state: 'visible', timeout: 25000 });
    // Make sure the freshly rendered fields are ready for the next fill.
    await this.waitForRoundForm(15000);
    // Bubble still runs layout/velocity animations on the new round; a short
    // settle keeps the very next Submit click from racing the re-render.
    await this.page.waitForTimeout(400);
  }

  /** Text of the visible round counter button, e.g. "Round 4 of 50". */
  async roundCounterText(): Promise<string | null> {
    const counter = this.page.getByRole('button', { name: /Round \d+ of 50/ });
    if ((await counter.count()) === 0) return null;
    return (await counter.first().innerText()).trim();
  }

  /**
   * Reads the CURRENT value of every visible form input, keyed by its
   * semantic prefix. Lets a test assert that each field holds exactly the
   * Excel value after filling.
   */
  async readRoundValues(): Promise<Record<string, string>> {
    return this.page.evaluate((list: string[]) => {
      const result: Record<string, string> = {};
      for (const prefix of list) {
        const els = [
          ...document.querySelectorAll<HTMLInputElement>(`input[id^="${prefix}_input_field_"]`)
        ];
        const real = els.find(
          (el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0
        );
        result[prefix] = real ? real.value : '';
      }
      return result;
    }, Object.keys(this.mapping));
  }
}
