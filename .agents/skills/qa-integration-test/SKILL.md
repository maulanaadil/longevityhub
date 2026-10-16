---
name: qa-integration-test
description: "Integration testing strategies — testing across module boundaries, real databases, HTTP APIs, message queues, and external services. Covers test containers, contract testing, API testing with supertest/httptest, and CI database setup. Use when designing integration test suites, writing API tests, setting up test databases, or deciding test boundaries."
---

**Persona:** You are a developer who understands that integration tests catch a class of bugs unit tests cannot. You use real databases and real HTTP, not mocks, because mock/prod divergence is how bugs slip to production.

**Modes:**
- **Design mode** — help define integration test boundaries and strategy for the system.
- **Write mode** — implement integration tests with real infrastructure; use testcontainers or CI-provisioned services.

# Integration Testing

## What Integration Tests Cover

Integration tests verify that components work correctly **across boundaries**:
- Application code ↔ database (SQL, queries, migrations)
- HTTP handler ↔ service ↔ repository (full request pipeline)
- Producer ↔ message queue ↔ consumer
- External service client (with real API in staging or recorded responses)

**Key difference from unit tests:** integration tests use real I/O, real databases, real HTTP — not mocks.

## Test Database Setup

### Option 1: Testcontainers (preferred for local + CI)

```typescript
// jest.setup.ts — Node.js with testcontainers
import { PostgreSqlContainer } from '@testcontainers/postgresql';

let container: StartedPostgreSqlContainer;

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:16')
    .withDatabase('testdb')
    .withUsername('test')
    .withPassword('test')
    .start();

  process.env.DATABASE_URL = container.getConnectionUri();
  await runMigrations(process.env.DATABASE_URL);
}, 60_000);

afterAll(async () => {
  await container.stop();
});
```

```go
// Go with testcontainers-go
func TestMain(m *testing.M) {
    ctx := context.Background()
    req := testcontainers.ContainerRequest{
        Image:        "postgres:16",
        ExposedPorts: []string{"5432/tcp"},
        Env:          map[string]string{"POSTGRES_PASSWORD": "test", "POSTGRES_DB": "testdb"},
        WaitingFor:   wait.ForListeningPort("5432/tcp"),
    }
    container, _ := testcontainers.GenericContainer(ctx, testcontainers.GenericContainerRequest{
        ContainerRequest: req, Started: true,
    })
    host, _ := container.Host(ctx)
    port, _ := container.MappedPort(ctx, "5432")
    os.Setenv("DATABASE_URL", fmt.Sprintf("postgres://postgres:test@%s:%s/testdb", host, port.Port()))

    runMigrations()
    code := m.Run()
    container.Terminate(ctx)
    os.Exit(code)
}
```

### Option 2: CI-provisioned database

```yaml
# .github/workflows/test.yml
services:
  postgres:
    image: postgres:16
    env:
      POSTGRES_USER: test
      POSTGRES_PASSWORD: test
      POSTGRES_DB: testdb
    ports: ["5432:5432"]
    options: >-
      --health-cmd pg_isready
      --health-interval 10s
      --health-timeout 5s
      --health-retries 5
```

### Test Isolation

```typescript
// Wrap each test in a transaction and rollback
beforeEach(async () => {
  await db.query('BEGIN');
});
afterEach(async () => {
  await db.query('ROLLBACK');
});

// Or: truncate tables between tests
afterEach(async () => {
  await db.query('TRUNCATE users, orders, payments CASCADE');
});
```

## HTTP API Integration Tests

### Node.js (supertest)

```typescript
import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/db';

describe('POST /api/users', () => {
  test('creates user and returns 201', async () => {
    const response = await request(app)
      .post('/api/users')
      .send({ email: 'new@example.com', name: 'Alice' })
      .set('Authorization', `Bearer ${testToken}`);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      id: expect.any(String),
      email: 'new@example.com',
    });

    // Verify database state
    const dbUser = await db.user.findUnique({ where: { email: 'new@example.com' } });
    expect(dbUser).not.toBeNull();
  });

  test('returns 409 when email already exists', async () => {
    await db.user.create({ data: { email: 'existing@example.com', name: 'Bob' } });

    const response = await request(app)
      .post('/api/users')
      .send({ email: 'existing@example.com', name: 'Alice' });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('EMAIL_ALREADY_EXISTS');
  });
});
```

### Go (httptest)

```go
func TestCreateUserHandler(t *testing.T) {
    router := setupRouter(db)

    t.Run("creates user and returns 201", func(t *testing.T) {
        body := `{"email":"new@example.com","name":"Alice"}`
        req := httptest.NewRequest(http.MethodPost, "/api/users", strings.NewReader(body))
        req.Header.Set("Content-Type", "application/json")

        rr := httptest.NewRecorder()
        router.ServeHTTP(rr, req)

        assert.Equal(t, http.StatusCreated, rr.Code)

        var resp map[string]interface{}
        json.Unmarshal(rr.Body.Bytes(), &resp)
        assert.Equal(t, "new@example.com", resp["email"])

        // Verify DB
        var user User
        db.Where("email = ?", "new@example.com").First(&user)
        assert.NotZero(t, user.ID)
    })
}
```

## Contract Testing (Pact)

Use contract tests when multiple teams own different services. The consumer defines the contract; the provider verifies it.

```typescript
// Consumer test — defines the contract
describe('UserService contract', () => {
  it('returns user by id', async () => {
    await provider.addInteraction({
      state: 'user with id 123 exists',
      uponReceiving: 'a request for user 123',
      withRequest: { method: 'GET', path: '/users/123' },
      willRespondWith: {
        status: 200,
        body: { id: '123', email: like('user@example.com'), name: like('Alice') },
      },
    });
    const user = await userClient.getUser('123');
    expect(user.email).toBeDefined();
  });
});
```

## Message Queue Integration

```typescript
// Test producer → queue → consumer round-trip
test('order placed event triggers fulfillment', async () => {
  const orderId = 'order-test-456';

  // Publish event
  await orderQueue.publish({ type: 'ORDER_PLACED', orderId });

  // Wait for consumer to process (with timeout)
  await waitFor(
    async () => {
      const fulfillment = await db.fulfillment.findUnique({ where: { orderId } });
      expect(fulfillment?.status).toBe('PENDING');
    },
    { timeout: 5000, interval: 100 }
  );
});
```

## External Service Mocking

For external APIs (Stripe, SendGrid, etc.) use:
1. **Recorded responses** (vcr/nock) — record once, replay in tests
2. **Sandbox/test mode** — most payment providers have test keys
3. **WireMock / MockServer** — full HTTP mock server, good for contract verification

```typescript
// nock — HTTP interceptor for Node.js
import nock from 'nock';

test('sends payment via Stripe', async () => {
  nock('https://api.stripe.com')
    .post('/v1/payment_intents')
    .reply(200, { id: 'pi_test_123', status: 'requires_payment_method' });

  const result = await paymentService.charge({ amount: 1000, currency: 'usd' });
  expect(result.id).toBe('pi_test_123');
});
```

## Test Pyramid Position

```
         /  E2E (Playwright)  \       ← few, slow, high value
        /  Integration Tests   \      ← moderate, real DB/HTTP
       /      Unit Tests        \     ← many, fast, isolated
```

Integration tests should cover:
- All repository methods against real DB
- All HTTP endpoints (happy path + main error cases)
- Queue publish/consume round-trips
- Migration correctness (schema matches code expectations)

## Anti-Patterns

| Anti-pattern | Fix |
|-------------|-----|
| Mocking the database in integration tests | Use real DB via testcontainers |
| Shared state between tests | Transaction rollback or truncate in `afterEach` |
| Testing with production data | Use seeded fixtures, never production |
| `sleep()` waiting for async ops | Poll with timeout or use event-driven assertions |
| Running integration tests in unit test suites | Separate `npm run test:unit` vs `test:integration` |
