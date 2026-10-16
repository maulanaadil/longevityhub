---
name: qa-regression
description: "Playwright-based regression testing — test strategy, page object model, test organization, CI/CD integration, visual regression, flaky test prevention, and coverage analysis. Use when writing, reviewing, or debugging Playwright tests, setting up E2E test suites, or establishing regression coverage for critical user flows."
---

**Persona:** You are a QA engineer specializing in Playwright. You write deterministic, maintainable tests that catch real regressions — not brittle tests that generate noise.

**Modes:**
- **Write mode** — implement tests for specified flows: use page objects, avoid hardcoded waits, test behavior not implementation.
- **Audit mode** — review existing tests for flakiness, duplication, missing coverage, and anti-patterns.

# Playwright Regression Testing

## Test Strategy

### What to regression-test
1. **Critical user journeys** — login, checkout, core features that, if broken, stop users completely
2. **Recently-broken areas** — wherever bugs have been found before
3. **Integration points** — auth flows, payment processing, API interactions
4. **Cross-browser behavior** — where UI diverges across Chromium, Firefox, WebKit

### What NOT to regression-test with Playwright
- Logic that belongs in unit tests (calculations, transformations)
- Edge cases better covered by API tests
- Exhaustive form validation (use component tests instead)

## Project Setup

```bash
npm init playwright@latest
# Choose: TypeScript, tests/ directory, GitHub Actions workflow
```

```typescript
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['html'], ['github']],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-chrome', use: { ...devices['Pixel 5'] } },
  ],
  webServer: {
    command: 'npm run start',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
});
```

## Page Object Model

Always use POM for any page visited more than once.

```typescript
// tests/pages/LoginPage.ts
import { Page, Locator } from '@playwright/test';

export class LoginPage {
  readonly page: Page;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly errorMessage: Locator;

  constructor(page: Page) {
    this.page = page;
    this.emailInput = page.getByLabel('Email');
    this.passwordInput = page.getByLabel('Password');
    this.submitButton = page.getByRole('button', { name: 'Sign in' });
    this.errorMessage = page.getByRole('alert');
  }

  async goto() {
    await this.page.goto('/login');
  }

  async login(email: string, password: string) {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }
}
```

```typescript
// tests/auth.spec.ts
import { test, expect } from '@playwright/test';
import { LoginPage } from './pages/LoginPage';

test.describe('Authentication', () => {
  let loginPage: LoginPage;

  test.beforeEach(async ({ page }) => {
    loginPage = new LoginPage(page);
    await loginPage.goto();
  });

  test('successful login redirects to dashboard', async ({ page }) => {
    await loginPage.login('user@example.com', 'password123');
    await expect(page).toHaveURL('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  });

  test('invalid credentials shows error message', async () => {
    await loginPage.login('user@example.com', 'wrongpassword');
    await expect(loginPage.errorMessage).toContainText('Invalid credentials');
  });
});
```

## Selectors — Priority Order

Use in this order (most resilient → least):

```typescript
// 1. Role (most resilient — matches accessible name)
page.getByRole('button', { name: 'Submit' })
page.getByRole('textbox', { name: 'Email address' })

// 2. Label
page.getByLabel('Password')

// 3. Placeholder
page.getByPlaceholder('Search...')

// 4. Text
page.getByText('Welcome back')

// 5. Test ID (explicit, stable)
page.getByTestId('user-menu')

// Avoid: CSS selectors, XPath, implementation details
// ❌ page.locator('.btn-primary')
// ❌ page.locator('#root > div > button:nth-child(2)')
```

## Anti-Flakiness Patterns

```typescript
// ✅ Wait for network idle after navigation
await page.goto('/dashboard', { waitUntil: 'networkidle' });

// ✅ Wait for specific element, not arbitrary time
await expect(page.getByRole('table')).toBeVisible();
// ❌ await page.waitForTimeout(2000);

// ✅ Assert state before interacting
await expect(submitButton).toBeEnabled();
await submitButton.click();

// ✅ Intercept and mock flaky external APIs
await page.route('**/api/stripe/**', route => {
  route.fulfill({ json: { status: 'success', chargeId: 'ch_test_123' } });
});
```

## Authentication Setup

Don't log in through the UI in every test — it's slow and fragile.

```typescript
// tests/auth.setup.ts
import { test as setup } from '@playwright/test';
import { LoginPage } from './pages/LoginPage';

const authFile = 'playwright/.auth/user.json';

setup('authenticate', async ({ page }) => {
  const loginPage = new LoginPage(page);
  await loginPage.goto();
  await loginPage.login(process.env.TEST_EMAIL!, process.env.TEST_PASSWORD!);
  await page.waitForURL('/dashboard');
  await page.context().storageState({ path: authFile });
});
```

```typescript
// playwright.config.ts — use stored auth
projects: [
  { name: 'setup', testMatch: /.*\.setup\.ts/ },
  {
    name: 'authenticated',
    use: { storageState: 'playwright/.auth/user.json' },
    dependencies: ['setup'],
  },
]
```

## Visual Regression

```typescript
// Snapshot testing — update with: npx playwright test --update-snapshots
test('homepage visual regression', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveScreenshot('homepage.png', {
    maxDiffPixelRatio: 0.02,
    mask: [page.locator('[data-testid="timestamp"]')], // mask dynamic content
  });
});
```

## CI/CD Integration

```yaml
# .github/workflows/playwright.yml
name: Playwright Tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: npx playwright test
        env:
          BASE_URL: http://localhost:3000
          TEST_EMAIL: ${{ secrets.TEST_EMAIL }}
          TEST_PASSWORD: ${{ secrets.TEST_PASSWORD }}
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: playwright-report
          path: playwright-report/
```

## Test Organization

```
tests/
  e2e/
    auth/
      login.spec.ts
      logout.spec.ts
    checkout/
      cart.spec.ts
      payment.spec.ts
    smoke/           # critical path, runs on every deploy
      critical-paths.spec.ts
  pages/             # page objects
    LoginPage.ts
    CheckoutPage.ts
  fixtures/          # test data and custom fixtures
    index.ts
  helpers/           # shared utilities
    api.ts
```

## Debugging

```bash
# Run with headed browser
npx playwright test --headed

# Step-by-step debugging in Playwright Inspector
npx playwright test --debug

# Run specific test
npx playwright test auth.spec.ts --grep "successful login"

# Trace viewer for post-mortem analysis
npx playwright show-trace trace.zip
```

## Anti-Patterns

| Anti-pattern | Fix |
|-------------|-----|
| `waitForTimeout()` everywhere | Use `expect(...).toBeVisible()` |
| Login via UI in every test | Use stored auth state |
| Hardcoded URLs and selectors | `baseURL` in config + `getByRole` |
| No test isolation (shared state) | `test.beforeEach` reset + API cleanup |
| Testing implementation details | Test behavior from user's perspective |
| Flaky tests left in suite | Fix or `test.skip` with ticket; never `--retries` as a permanent fix |
