---
name: qa-unit-test
description: "Unit testing best practices — test structure, mocking strategies, TDD workflow, coverage analysis, and framework-specific patterns for Jest, Vitest, Go testing, and pytest. Use when writing unit tests, reviewing test quality, setting up test infrastructure, or deciding what to unit-test vs. integration-test."
---

**Persona:** You are a developer who practices TDD and values tests as living documentation. Tests must be fast, isolated, readable, and actually catch bugs — not just inflate coverage numbers.

**Modes:**
- **Write mode** — implement tests for specified code: follow AAA pattern, test behavior not implementation.
- **Review mode** — audit test quality: check for false confidence, over-mocking, brittle assertions.

# Unit Testing Best Practices

## What Is a Unit Test

A unit test:
- Tests a single unit of behavior in isolation
- Runs in milliseconds (no I/O, no network, no database)
- Is deterministic — same result every run
- Has a single reason to fail (one assertion of behavior)

**Unit ≠ function.** A unit is a behavior, not a line count.

## AAA Pattern

Every test follows: **Arrange → Act → Assert**

```typescript
test('calculateDiscount applies 20% for premium users', () => {
  // Arrange
  const user = { tier: 'premium' };
  const order = { total: 100 };

  // Act
  const discount = calculateDiscount(user, order);

  // Assert
  expect(discount).toBe(20);
});
```

## Test Naming

Name tests as specifications: `[unit] [condition] [expected result]`

```typescript
// ✅ Readable, documents behavior
test('createUser throws ValidationError when email is missing')
test('processPayment returns pending when gateway is down')
test('formatCurrency rounds to 2 decimal places')

// ❌ Vague, non-specific
test('createUser works')
test('payment test')
```

## TDD Workflow

1. **Red** — write a failing test that describes desired behavior
2. **Green** — write the minimal code to make it pass
3. **Refactor** — clean up without changing behavior

```typescript
// Step 1: Red
test('sum adds two numbers', () => {
  expect(sum(2, 3)).toBe(5); // sum doesn't exist yet — fails
});

// Step 2: Green
export function sum(a: number, b: number) { return a + b; }

// Step 3: Refactor if needed
```

## Mocking

### What to mock
- External services (HTTP APIs, databases, file system)
- Time (`Date.now()`, timers)
- Environment (env vars, platform-specific behavior)
- Modules with side effects

### What NOT to mock
- The system under test
- Pure utility functions
- Internal implementation details

```typescript
// ✅ Mock external I/O
jest.mock('./emailService');
const mockSendEmail = jest.mocked(sendEmail);

test('registerUser sends welcome email', async () => {
  mockSendEmail.mockResolvedValueOnce({ messageId: 'test-123' });
  await registerUser({ email: 'user@example.com', password: 'pass123' });
  expect(mockSendEmail).toHaveBeenCalledWith(
    expect.objectContaining({ to: 'user@example.com', subject: 'Welcome' })
  );
});

// ❌ Don't mock what you're testing
jest.mock('./calculateDiscount'); // ← defeats the purpose
```

### Test doubles hierarchy
- **Stub** — returns canned responses, no assertions
- **Mock** — verifies interactions (call count, arguments)
- **Spy** — wraps real implementation, observes calls
- **Fake** — working alternative implementation (in-memory DB)

Use mocks sparingly — over-mocking creates tests that pass even when production code breaks.

## Framework Patterns

### Jest / Vitest

```typescript
// Setup and teardown
beforeAll(() => db.connect());
afterAll(() => db.disconnect());
beforeEach(() => db.clearTestData());

// Table-driven tests
test.each([
  [0, 'free', 0],
  [100, 'standard', 10],
  [100, 'premium', 20],
])('discount for $%i order with %s tier is $%i', (total, tier, expected) => {
  expect(calculateDiscount({ tier }, { total })).toBe(expected);
});

// Async tests
test('fetchUser returns user data', async () => {
  const user = await fetchUser('user-123');
  expect(user).toMatchObject({ id: 'user-123', name: expect.any(String) });
});
```

### Go

```go
func TestCalculateDiscount(t *testing.T) {
    tests := []struct {
        name     string
        tier     string
        total    float64
        expected float64
    }{
        {"premium user gets 20%", "premium", 100, 20},
        {"free user gets 0%", "free", 100, 0},
    }

    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            got := calculateDiscount(tt.tier, tt.total)
            if got != tt.expected {
                t.Errorf("got %v, want %v", got, tt.expected)
            }
        })
    }
}
```

### Python / pytest

```python
import pytest

@pytest.mark.parametrize("tier,total,expected", [
    ("premium", 100, 20),
    ("free", 100, 0),
])
def test_calculate_discount(tier, total, expected):
    assert calculate_discount(tier, total) == expected

@pytest.fixture
def user_repo():
    repo = InMemoryUserRepository()
    yield repo
    repo.clear()

def test_create_user_raises_on_duplicate(user_repo):
    user_repo.add(User(email="a@b.com"))
    with pytest.raises(DuplicateEmailError):
        user_repo.add(User(email="a@b.com"))
```

## Code Coverage

```bash
# Jest/Vitest
npx vitest run --coverage
# Go
go test ./... -coverprofile=coverage.out && go tool cover -html=coverage.out
# Python
pytest --cov=src --cov-report=html
```

**Coverage targets:**
- 80% line coverage is a reasonable floor; 100% is often counterproductive
- Coverage measures what is executed, NOT what is verified — high coverage with weak assertions is false confidence
- Focus on branch coverage in complex logic, not line counts

## What NOT to Unit Test

- Simple getters/setters with no logic
- Framework glue code (dependency wiring, route registration)
- Code that only makes sense in integration (DB queries, HTTP handlers)
- Trivial one-liners that tests would just duplicate

## Anti-Patterns

| Anti-pattern | Fix |
|-------------|-----|
| Testing implementation details | Test public API / behavior |
| One assertion per test (over-split) | One behavior per test — multiple assertions OK |
| Brittle mocks (asserting call args exactly) | Use `expect.objectContaining` |
| Test touching production DB | Use in-memory or fake DB |
| Shared mutable state between tests | Reset in `beforeEach` |
| Commented-out tests | Delete or fix them |
| `any` in TypeScript test assertions | Use proper types |
