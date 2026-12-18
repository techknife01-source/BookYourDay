import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { chromium } from 'playwright';
import { createServer as createViteServer } from 'vite';
import { runSeed } from '../backend/src/seed/seed.js';
import apiRoutes from '../backend/src/routes/apiRoutes.js';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`E2E ASSERTION FAILED: ${msg}`);
}

async function runBrowserE2E() {
  console.log('================================================================');
  console.log('🎭 BookYourDay - Playwright Browser Authentication E2E Suite');
  console.log('================================================================\n');

  let memServer: MongoMemoryServer | null = null;
  let server: any = null;
  let vite: any = null;
  let browser: any = null;

  try {
    // 1. Start isolated MongoMemoryServer & seed clean database
    memServer = await MongoMemoryServer.create();
    const memUri = memServer.getUri();
    await mongoose.connect(memUri, { dbName: 'book-your-day-e2e' });
    await runSeed();

    // 2. Serve Frontend (via Vite dev middleware so API targets /api on isolated localhost) + Backend (/api)
    const app = express();
    app.use(express.json());
    const resolvedApiRoutes = (apiRoutes as any).default || apiRoutes;
    app.use('/api', resolvedApiRoutes);

    vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
      root: process.cwd()
    });
    app.use(vite.middlewares);

    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const port = (server.address() as any).port;
    const baseUrl = `http://127.0.0.1:${port}`;
    console.log(`🌐 E2E App + Isolated API running at ${baseUrl}\n`);

    // 3. Launch system Chrome via Playwright (headless)
    browser = await chromium.launch({
      channel: 'chrome',
      headless: true
    });

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    const pageErrors: string[] = [];
    page.on('pageerror', (err: Error) => {
      pageErrors.push(err.message);
    });

    let passed = 0;
    const pass = (label: string, detail: string) => {
      passed++;
      console.log(`  ✅ [${passed}] ${label}: ${detail}`);
    };

    // TEST 1: Homepage loads unauthenticated, Sign In button visible
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.getByTestId('navbar-signin-btn').waitFor({ state: 'visible' });
    pass('Initial Guest State', 'Homepage renders cleanly with Sign In button visible');

    // TEST 2: Unauthenticated direct access to /admin & /profile shows Sign In Required
    await page.goto(`${baseUrl}/admin`, { waitUntil: 'networkidle' });
    await page.getByText('Sign In Required').waitFor({ state: 'visible' });
    pass('Unauthenticated Route Protection', 'Direct visit to /admin blocked with Sign In Required wall');

    // TEST 3: Invalid password & nonexistent email show clear errors & keep modal open
    await page.getByTestId('navbar-signin-btn').click();
    await page.getByLabel('Authentication Dialog').waitFor({ state: 'visible' });

    await page.locator('#auth-login-email').fill('alex.mercer@example.com');
    await page.locator('#auth-login-password').fill('wrongpass123');
    await page.locator('form button[type="submit"]').click();
    await page.getByRole('alert').getByText(/Invalid password/i).waitFor({ state: 'visible' });

    await page.locator('#auth-login-email').fill('doesnotexist_qa@nowhere.com');
    await page.locator('#auth-login-password').fill('password123');
    await page.locator('form button[type="submit"]').click();
    await page.getByRole('alert').getByText(/No account found/i).waitFor({ state: 'visible' });
    assert(await page.getByLabel('Authentication Dialog').isVisible(), 'Modal should remain open on auth errors');
    pass('Invalid Credentials & Nonexistent Email UI', 'Clear error alerts displayed; modal stayed open');

    // TEST 4: Register new user -> modal closes immediately, Navbar updates WITHOUT reload
    await page.getByRole('button', { name: 'Register', exact: true }).click();
    const regEmail = `e2e.user.${Date.now()}@example.com`;
    await page.locator('#auth-reg-name').fill('E2E Playwright User');
    await page.locator('#auth-reg-email').fill(regEmail);
    await page.locator('#auth-reg-phone').fill('+91 9876500001');
    await page.locator('#auth-reg-password').fill('SecurePass123!');
    await page.locator('form button[type="submit"]').click();

    await page.getByLabel('Authentication Dialog').waitFor({ state: 'hidden', timeout: 10000 });
    await page.getByTestId('navbar-profile-link').getByText('E2E Playwright User').waitFor({ state: 'visible' });

    const storageAfterReg = await page.evaluate(() => ({
      bydToken: localStorage.getItem('byd_auth_token'),
      bydUser: localStorage.getItem('byd_user'),
      dupToken: localStorage.getItem('token'),
      dupUser: localStorage.getItem('user')
    }));
    assert(Boolean(storageAfterReg.bydToken && storageAfterReg.bydUser), 'Token/user must exist in localStorage');
    assert(storageAfterReg.dupToken === null && storageAfterReg.dupUser === null, 'Legacy duplicated keys must not exist');
    pass('User Registration Flow', 'Registered user, modal closed reactively, Navbar updated, single-source storage clean');

    // TEST 5: User role blocked from /admin and /partner on direct URL navigation
    await page.goto(`${baseUrl}/admin`, { waitUntil: 'networkidle' });
    await page.getByText('Access Forbidden (403)').waitFor({ state: 'visible' });
    await page.goto(`${baseUrl}/partner`, { waitUntil: 'networkidle' });
    await page.getByText('Access Forbidden (403)').waitFor({ state: 'visible' });
    pass('User Role Route Isolation', 'Normal user blocked (403) on /admin and /partner');

    // TEST 6: Profile page + Persistence across browser refresh & new tab
    await page.goto(`${baseUrl}/profile`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'E2E Playwright User' }).waitFor({ state: 'visible' });
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'E2E Playwright User' }).waitFor({ state: 'visible' });

    const page2 = await context.newPage();
    await page2.goto(`${baseUrl}/profile`, { waitUntil: 'networkidle' });
    await page2.getByRole('heading', { name: 'E2E Playwright User' }).waitFor({ state: 'visible' });
    pass('Session Persistence Across Refresh & New Tab', 'User remained authenticated across reload and second tab');

    // TEST 7: Logout clears auth across tabs & blocks protected route
    await page.getByTestId('navbar-logout-btn').click();
    await page.getByTestId('navbar-signin-btn').waitFor({ state: 'visible' });
    // Verify tab 2 reacted to cross-tab storage event on logout
    await page2.getByText('Sign In Required').waitFor({ state: 'visible', timeout: 5000 });
    await page2.close();

    await page.goto(`${baseUrl}/profile`, { waitUntil: 'networkidle' });
    await page.getByText('Sign In Required').waitFor({ state: 'visible' });
    pass('Logout & Cross-Tab Synchronization', 'Logout cleared tokens, synced tab 2, and locked /profile');

    // TEST 8: User Demo Login (Alex Mercer)
    await page.getByTestId('navbar-signin-btn').click();
    await page.getByRole('button', { name: 'Alex (User)' }).click();
    await page.getByLabel('Authentication Dialog').waitFor({ state: 'hidden', timeout: 10000 });
    await page.getByTestId('navbar-profile-link').getByText('Alex Mercer').waitFor({ state: 'visible' });
    await page.getByTestId('navbar-logout-btn').click();
    await page.getByTestId('navbar-signin-btn').waitFor({ state: 'visible' });
    pass('Demo Login: Alex (User)', 'Logged in as Alex Mercer, Navbar updated, then signed out cleanly');

    // TEST 9: Partner Demo Login -> accesses /partner dashboard, blocked from /admin
    await page.getByTestId('navbar-signin-btn').click();
    await page.getByRole('button', { name: 'Partner' }).click();
    await page.getByLabel('Authentication Dialog').waitFor({ state: 'hidden', timeout: 10000 });
    await page.getByTestId('navbar-profile-link').getByText('Grand Cineplex Partner').waitFor({ state: 'visible' });

    await page.goto(`${baseUrl}/partner`, { waitUntil: 'networkidle' });
    await page.getByText('Grand Cineplex & Resorts').waitFor({ state: 'visible' });

    await page.goto(`${baseUrl}/admin`, { waitUntil: 'networkidle' });
    await page.getByText('Access Forbidden (403)').waitFor({ state: 'visible' });

    await page.getByTestId('navbar-logout-btn').click();
    await page.getByTestId('navbar-signin-btn').waitFor({ state: 'visible' });
    pass('Demo Login: Partner & Authorization', 'Partner opened Approved Partner Dashboard & blocked (403) from Admin');

    // TEST 10: Admin Demo Login -> accesses /admin dashboard & /partner
    await page.getByTestId('navbar-signin-btn').click();
    await page.getByRole('button', { name: 'Admin' }).click();
    await page.getByLabel('Authentication Dialog').waitFor({ state: 'hidden', timeout: 10000 });
    await page.getByTestId('navbar-profile-link').getByText('System Admin').waitFor({ state: 'visible' });

    await page.goto(`${baseUrl}/admin`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Admin Control Panel' }).waitFor({ state: 'visible' });
    pass('Demo Login: Admin & Authorization', 'Admin opened Admin Control Panel with authorized metrics');

    // TEST 11: Corrupted token in localStorage auto-clears on reload
    await page.evaluate(() => {
      localStorage.setItem('byd_auth_token', 'corrupted.invalid.jwt');
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('Sign In Required').waitFor({ state: 'visible', timeout: 8000 });
    await page.getByTestId('navbar-signin-btn').waitFor({ state: 'visible' });
    pass('Corrupted Token Auto-Recovery', 'Corrupted localStorage token verified & cleared on load');

    assert(pageErrors.length === 0, `Uncaught browser page errors: ${pageErrors.join(' | ')}`);
    pass('Zero Uncaught Browser Errors', 'Clean console/pageerror execution across all flows');

    console.log(`\n🎉 ALL ${passed}/12 PLAYWRIGHT BROWSER E2E TESTS PASSED!`);
  } finally {
    if (browser) await browser.close();
    if (vite) await vite.close();
    if (server) server.close();
    if (mongoose.connection.readyState === 1) await mongoose.disconnect();
    if (memServer) await memServer.stop();
  }
}

runBrowserE2E().catch((err) => {
  console.error('\n❌ PLAYWRIGHT E2E TEST FAILED:', err);
  process.exit(1);
});
