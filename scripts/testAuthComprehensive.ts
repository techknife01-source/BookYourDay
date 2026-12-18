import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { runSeed } from '../backend/src/seed/seed.js';
import apiRoutes from '../backend/src/routes/apiRoutes.js';
import { env } from '../backend/src/config/env.js';
import { UserModel } from '../backend/src/models/User.js';

async function reqJson(method: string, url: string, body?: any, token?: string): Promise<{ status: number; body: any }> {
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, body: data };
}

function assert(cond: boolean, message: string) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function runTests() {
  console.log('================================================================');
  console.log('🧪 BookYourDay - Comprehensive Backend Auth & RBAC Test Suite');
  console.log('================================================================\n');

  let memServer: MongoMemoryServer | null = null;
  let server: any = null;

  try {
    memServer = await MongoMemoryServer.create();
    const memUri = memServer.getUri();
    await mongoose.connect(memUri, { dbName: 'book-your-day-auth-test' });
    await runSeed();

    const app = express();
    app.use(express.json());
    const resolvedApiRoutes = (apiRoutes as any).default || apiRoutes;
    app.use('/api', resolvedApiRoutes);

    server = app.listen(0);
    const address = server.address() as any;
    const baseUrl = `http://127.0.0.1:${address.port}/api`;
    console.log(`🌐 Isolated Test API listening at ${baseUrl}\n`);

    let passed = 0;
    const pass = (name: string, detail: string) => {
      passed++;
      console.log(`  ✅ [${passed}] ${name}: ${detail}`);
    };

    // 1. Successful registration (and verify role cannot be self-escalated)
    const regEmail = `qa.register.${Date.now()}@example.com`;
    const regRes = await reqJson('POST', `${baseUrl}/auth/register`, {
      name: 'QA Registered User',
      email: regEmail,
      password: 'Password123!',
      phone: '+91 9811122233',
      role: 'admin' // attempted privilege escalation must be ignored
    });
    assert(regRes.status === 201 && regRes.body.success === true, `Expected 201 on register, got ${regRes.status}`);
    assert(regRes.body.user?.role === 'user' && regRes.body.data?.user?.role === 'user', 'Registered role must strictly be "user"');
    assert(Boolean(regRes.body.token && regRes.body.data?.token), 'JWT token must be issued in root and data envelope');
    pass('Registration & Role Lock', `Created ${regEmail} with locked role="user" despite role="admin" in body`);

    // 2. Duplicate registration rejected (409)
    const dupRegRes = await reqJson('POST', `${baseUrl}/auth/register`, {
      name: 'Duplicate User',
      email: regEmail,
      password: 'Password123!'
    });
    assert(dupRegRes.status === 409 && dupRegRes.body.success === false, `Expected 409 on duplicate email, got ${dupRegRes.status}`);
    pass('Duplicate Registration Rejected', `HTTP 409 returned: ${dupRegRes.body.message}`);

    // 3. Register with admin@bookyourday.com rejected (409) or blocked from elevation
    const adminRegRes = await reqJson('POST', `${baseUrl}/auth/register`, {
      name: 'Fake Admin',
      email: 'admin@bookyourday.com',
      password: 'Password123!'
    });
    assert(adminRegRes.status === 409, `Expected 409 on existing admin email, got ${adminRegRes.status}`);
    pass('Admin Registration Collision Prevented', 'HTTP 409 returned for seeded admin email');

    // 4. Valid user login
    const userLogin = await reqJson('POST', `${baseUrl}/auth/login`, {
      email: 'alex.mercer@example.com',
      password: 'password123'
    });
    assert(userLogin.status === 200 && userLogin.body.success === true, 'Alex Mercer login failed');
    const userToken = userLogin.body.token;
    assert(userLogin.body.user?.role === 'user' && userLogin.body.data?.user?.id, 'User data envelope incomplete');
    pass('Valid User Login', `Alex Mercer authenticated (role=${userLogin.body.user.role})`);

    // 5. Missing password returns HTTP 400
    const missingPass = await reqJson('POST', `${baseUrl}/auth/login`, {
      email: 'alex.mercer@example.com'
    });
    assert(missingPass.status === 400 && missingPass.body.success === false, `Expected 400, got ${missingPass.status}`);
    pass('Missing Password Validation', `HTTP 400 returned: ${missingPass.body.message}`);

    // 6. Invalid password returns HTTP 401
    const badPass = await reqJson('POST', `${baseUrl}/auth/login`, {
      email: 'alex.mercer@example.com',
      password: 'WrongPassword!'
    });
    assert(badPass.status === 401 && badPass.body.success === false, `Expected 401, got ${badPass.status}`);
    pass('Invalid Password Rejected', `HTTP 401 returned: ${badPass.body.message}`);

    // 7. Nonexistent email returns HTTP 401 and does NOT auto-create user in DB
    const ghostEmail = `nonexistent.${Date.now()}@nowhere.test`;
    const ghostLogin = await reqJson('POST', `${baseUrl}/auth/login`, {
      email: ghostEmail,
      password: 'password123'
    });
    assert(ghostLogin.status === 401 && ghostLogin.body.success === false, `Expected 401, got ${ghostLogin.status}`);
    const ghostInDb = await UserModel.findOne({ email: ghostEmail });
    assert(!ghostInDb, 'Nonexistent user must NEVER be auto-created in MongoDB');
    pass('Nonexistent Email Rejected & DB Clean', `HTTP 401 returned and no fake user created`);

    // 8. Partner login
    const partnerLogin = await reqJson('POST', `${baseUrl}/auth/login`, {
      email: 'partner@bookyourday.com',
      password: 'password123'
    });
    assert(partnerLogin.status === 200 && partnerLogin.body.user?.role === 'partner', 'Partner login failed');
    const partnerToken = partnerLogin.body.token;
    pass('Partner Login', `Authenticated ${partnerLogin.body.user.name} (role=partner)`);

    // 9. Admin login
    const adminLogin = await reqJson('POST', `${baseUrl}/auth/login`, {
      email: 'admin@bookyourday.com',
      password: 'password123'
    });
    assert(adminLogin.status === 200 && adminLogin.body.user?.role === 'admin', 'Admin login failed');
    const adminToken = adminLogin.body.token;
    pass('Admin Login', `Authenticated ${adminLogin.body.user.name} (role=admin)`);

    // 10. JWT validation via /auth/me
    const meUser = await reqJson('GET', `${baseUrl}/auth/me`, undefined, userToken);
    assert(meUser.status === 200 && meUser.body.user?.email === 'alex.mercer@example.com', '/auth/me failed');
    pass('Session Endpoint (/api/auth/me)', 'Valid token returned authoritative MongoDB profile');

    // 11. Expired JWT rejected (401)
    const expiredToken = jwt.sign(
      { userId: userLogin.body.user.id, email: 'alex.mercer@example.com', role: 'user' },
      env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await reqJson('GET', `${baseUrl}/auth/me`, undefined, expiredToken);
    assert(expiredRes.status === 401 && expiredRes.body.success === false, `Expected 401 for expired token, got ${expiredRes.status}`);
    pass('Expired JWT Rejected', `HTTP 401 returned: ${expiredRes.body.message}`);

    // 12. Corrupted / tampered JWT rejected (401)
    const tamperedRes = await reqJson('GET', `${baseUrl}/auth/me`, undefined, `${userToken.slice(0, -5)}xxxxx`);
    const undefinedRes = await reqJson('GET', `${baseUrl}/auth/me`, undefined, 'undefined');
    assert(tamperedRes.status === 401 && undefinedRes.status === 401, 'Corrupted tokens must return 401');
    pass('Corrupted & Tampered JWTs Rejected', 'HTTP 401 returned for both tampered signature and "undefined" string');

    // 13. Role Authorization Enforcement
    // User cannot access admin or partner dashboards
    const userOnAdmin = await reqJson('GET', `${baseUrl}/admin/metrics`, undefined, userToken);
    const userOnPartnerStats = await reqJson('GET', `${baseUrl}/partner/stats`, undefined, userToken);
    const userOnPartnerMe = await reqJson('GET', `${baseUrl}/partner/me`, undefined, userToken);
    assert(userOnAdmin.status === 403, `Expected 403 for user->admin, got ${userOnAdmin.status}`);
    assert(userOnPartnerStats.status === 403 && userOnPartnerMe.status === 403, 'Expected 403 for user->partner');
    // Partner cannot access admin
    const partnerOnAdmin = await reqJson('GET', `${baseUrl}/admin/metrics`, undefined, partnerToken);
    assert(partnerOnAdmin.status === 403, `Expected 403 for partner->admin, got ${partnerOnAdmin.status}`);
    // Partner CAN access partner dashboard
    const partnerOnStats = await reqJson('GET', `${baseUrl}/partner/stats`, undefined, partnerToken);
    assert(partnerOnStats.status === 200 && partnerOnStats.body.success === true, `Expected 200 for partner->partner/stats, got ${partnerOnStats.status}`);
    // Admin CAN access admin dashboard
    const adminOnMetrics = await reqJson('GET', `${baseUrl}/admin/metrics`, undefined, adminToken);
    assert(adminOnMetrics.status === 200 && adminOnMetrics.body.success === true, `Expected 200 for admin->admin/metrics, got ${adminOnMetrics.status}`);
    pass('RBAC Matrix Verified', 'User blocked (403) from Partner & Admin; Partner blocked (403) from Admin; Partner & Admin allowed their scopes');

    // 14. Spoofed JWT role claim overridden by authoritative DB role
    const spoofedAdminToken = jwt.sign(
      { userId: userLogin.body.user.id, email: 'alex.mercer@example.com', role: 'admin' },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const spoofedAttempt = await reqJson('GET', `${baseUrl}/admin/metrics`, undefined, spoofedAdminToken);
    assert(spoofedAttempt.status === 403, `Expected 403 when JWT role claim spoofed, got ${spoofedAttempt.status}`);
    pass('Authoritative DB Role Check', 'Tampered role="admin" JWT for normal user rejected with HTTP 403');

    // 15. Profile mass-assignment blocked (cannot inflate wallet arbitrarily)
    const walletTamper = await reqJson('PATCH', `${baseUrl}/users/profile`, { walletBalance: 999999, role: 'admin' }, userToken);
    assert(walletTamper.status === 400, `Expected 400 for arbitrary wallet tampering, got ${walletTamper.status}`);
    const safeProfileUpdate = await reqJson('PATCH', `${baseUrl}/users/profile`, { name: 'Alex Mercer QA' }, userToken);
    assert(safeProfileUpdate.status === 200 && safeProfileUpdate.body.data?.role === 'user', 'Safe profile update failed');
    pass('Profile Mass Assignment Blocked', 'Arbitrary walletBalance/role tamper rejected; safe fields updated cleanly');

    // 16. Suspended user blocked from login and API
    await UserModel.updateOne({ email: regEmail }, { $set: { status: 'SUSPENDED' } });
    const suspendedLogin = await reqJson('POST', `${baseUrl}/auth/login`, { email: regEmail, password: 'Password123!' });
    const suspendedMe = await reqJson('GET', `${baseUrl}/auth/me`, undefined, regRes.body.token);
    assert(suspendedLogin.status === 403 && suspendedMe.status === 403, 'Suspended user must receive 403 on login and protected routes');
    pass('Suspended Account Blocked', 'HTTP 403 enforced on both login and existing active token');

    // 17. Logout & missing token protected access
    const logoutRes = await reqJson('POST', `${baseUrl}/auth/logout`, {}, userToken);
    const unauthProtected = await reqJson('GET', `${baseUrl}/bookings/my`);
    assert(logoutRes.status === 200 && unauthProtected.status === 401, 'Logout / unauthenticated access check failed');
    pass('Logout & Protected Route Isolation', 'Logout succeeded (200); unauthenticated /bookings/my blocked (401)');

    // 18. Disconnected DB returns 503 cleanly (no fake in-memory user!)
    await mongoose.disconnect();
    const dbDownLogin = await reqJson('POST', `${baseUrl}/auth/login`, {
      email: 'alex.mercer@example.com',
      password: 'password123'
    });
    assert(dbDownLogin.status === 503 && dbDownLogin.body.success === false, `Expected 503 when DB disconnected, got ${dbDownLogin.status}`);
    pass('Missing DB Handled Cleanly', 'HTTP 503 returned when DB offline (no fake in-memory fallback)');

    console.log(`\n🎉 ALL ${passed}/18 BACKEND AUTH, SECURITY & RBAC TESTS PASSED!`);
  } finally {
    if (server) server.close();
    if (mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
    }
    if (memServer) await memServer.stop();
  }
}

runTests().catch((err) => {
  console.error('\n❌ TEST SUITE FAILED:', err);
  process.exit(1);
});
