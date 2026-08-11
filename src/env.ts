'use strict';

/**
 * Module: loads environment variables for local development.
 *
 * Resolution order (highest wins):
 *   1. Real process environment — CI/CD (e.g. GitHub Actions) injects
 *      variables directly, so nothing extra is needed there.
 *   2. `.env` in the project root — local development (copy `.env.example`).
 *   3. Defaults hard-coded in src/config.ts.
 *
 * dotenv never overrides variables that are already set, so CI-injected
 * values always take precedence over the `.env` file.
 */

import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env'), quiet: true });
