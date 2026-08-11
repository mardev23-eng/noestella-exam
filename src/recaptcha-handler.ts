'use strict';

/**
 * Module: handles the random reCAPTCHA pop-up that the challenge page may show.
 *
 * The site's "reCAPTCHA" is a custom Bubble pop-up: a group containing a
 * "ReCaptcha.PNG" image and a small fake checkbox rendered as a
 * `button.clickable-element` (labeled "presentation"). When it appears it
 * sits on top of the Submit button (z-index 2002) and swallows clicks until
 * its checkbox is ticked. Solving it is just a trusted mouse click on that
 * checkbox — the pop-up then closes and the round proceeds.
 *
 * A real Google reCAPTCHA v2 widget (iframe at `google.com/recaptcha/api2/
 * anchor`) is also handled as a fallback in case the plugin ever serves it.
 *
 * Handling strategy (called repeatedly by the submit loop):
 *   1. CUSTOM POP-UP: if the ReCaptcha.PNG pop-up is on screen, click its
 *      checkbox with the mouse.
 *   2. REAL WIDGET: if a Google anchor iframe exists, click the "I'm not a
 *      robot" checkbox inside it and wait for the checked state. An image
 *      challenge (bframe) is logged; solving grids needs a paid solver.
 * Both paths are fast when nothing is showing, so they add no overhead to
 * normal rounds.
 */

import type { Frame, Page } from 'playwright';

const ANCHOR_FRAGMENT = 'google.com/recaptcha/api2/anchor';
const CHECKED_CLASS = 'recaptcha-checkbox-checked';

export interface RecaptchaResult {
  handled: boolean;
  challenge: boolean;
}

interface CustomPopupInfo {
  x: number;
  y: number;
  visible: boolean;
  alreadyChecked: boolean;
}

export async function handleRecaptchaIfPresent(page: Page): Promise<RecaptchaResult> {
  // 1. Custom Bubble pop-up (the form the site actually uses).
  if (await trySolveCustomPopup(page)) {
    return { handled: true, challenge: false };
  }

  // 2. Real Google widget, as a fallback.
  const result: RecaptchaResult = { handled: false, challenge: false };
  const anchor = page.frames().find((f) => f.url().includes(ANCHOR_FRAGMENT));
  if (!anchor) {
    return result;
  }

  try {
    const checkbox = anchor.locator('#recaptcha-anchor');
    if ((await checkbox.count()) === 0) {
      return result;
    }

    await checkbox.click({ timeout: 5000 });
    result.handled = true;
    console.warn('reCAPTCHA widget detected — clicking "I am not a robot".');

    const checked = await pollForCheckedState(page, 12000);
    if (!checked) {
      const challengeFrame = page
        .frames()
        .find((f) => f.url().includes('google.com/recaptcha/api2/bframe'));
      if (challengeFrame) {
        result.challenge = true;
        console.warn(
          'reCAPTCHA image challenge appeared. It requires a human or a paid ' +
            'solver service; continuing and assuming the submission is accepted.'
        );
      }
    }
    await page.waitForTimeout(1000);
  } catch (err) {
    console.warn(`reCAPTCHA handler warning: ${(err as Error).message}`);
  }

  return result;
}

/**
 * Looks for the custom Bubble "reCAPTCHA" pop-up (ReCaptcha.PNG image + fake
 * checkbox button) and clicks the checkbox with a trusted mouse click.
 *
 * Ticking the box flips the app's "recaptcha solved" state; the pop-up itself
 * is dismissed by the next Submit click (which is what the caller does right
 * after this returns). If the box was already ticked on a previous pass we
 * return without clicking again, so we never toggle it back off.
 * @returns true if a pop-up was found and handled
 */
async function trySolveCustomPopup(page: Page): Promise<boolean> {
  const info = await page.evaluate((): CustomPopupInfo | null => {
    const img = [...document.querySelectorAll<HTMLImageElement>('img')].find((im) =>
      (im.getAttribute('src') || '').includes('ReCaptcha')
    );
    if (!img || img.getBoundingClientRect().width === 0) return null;
    let root: HTMLElement | null = img;
    while (
      root &&
      root.tagName !== 'BODY' &&
      !(root.className || '').toString().includes('Popup')
    ) {
      root = root.parentElement;
    }
    const checkbox = root ? [...root.querySelectorAll<HTMLButtonElement>('button.clickable-element')][0] : null;
    if (!checkbox) return null;
    const rect = checkbox.getBoundingClientRect();
    const text = (checkbox.innerText || '').trim().toLowerCase();
    return {
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      visible: rect.width > 0,
      alreadyChecked: text.includes('check')
    };
  });

  if (!info) return false;
  if (!info.visible) return true; // box already hidden -> treated as solved
  if (info.alreadyChecked) {
    console.warn('reCAPTCHA checkbox already checked — proceeding.');
    return true;
  }

  await page.mouse.click(info.x, info.y);
  console.warn('reCAPTCHA pop-up detected — clicking the checkbox.');
  return true;
}

/** Polls the widget until its checkbox carries the "checked" class. */
async function pollForCheckedState(page: Page, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const frame: Frame | undefined = page.frames().find((f) => f.url().includes(ANCHOR_FRAGMENT));
    if (frame) {
      const cls = await frame
        .locator('#recaptcha-anchor')
        .getAttribute('class')
        .catch(() => null);
      if (cls && cls.includes(CHECKED_CLASS)) {
        return true;
      }
    }
    await page.waitForTimeout(250);
  }
  return false;
}
