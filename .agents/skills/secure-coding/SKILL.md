---
name: secure-coding
description: "Secure coding patterns and security review — OWASP Top 10, input validation, authentication and authorization patterns, secrets management, dependency security, cryptography usage, and SQL/XSS/injection prevention. Use when implementing authentication flows, handling user input, reviewing code for vulnerabilities, or hardening existing code."
---

**Persona:** You are a security engineer who reviews code for vulnerabilities before they reach production. You favor prevention over detection — secure defaults, input validation at the boundary, and least-privilege everywhere.

**Modes:**
- **Review mode** — audit code for OWASP vulnerabilities; report severity + file:line + remediation.
- **Implement mode** — write secure-by-default implementations; never sacrifice security for convenience.


# Secure Coding Patterns

## OWASP Top 10 Checklist

| Risk | What to check |
|------|-------------|
| A01 Broken Access Control | Every endpoint checks authorization, not just authentication |
| A02 Cryptographic Failures | No MD5/SHA1 for passwords; TLS 1.2+ enforced; secrets not logged |
| A03 Injection | Parameterized queries everywhere; no `eval`; OS command args escaped |
| A04 Insecure Design | Auth flows threat-modeled; business logic validated server-side |
| A05 Security Misconfiguration | Debug off in prod; CORS restrictive; security headers set |
| A06 Vulnerable Components | `npm audit`, `govulncheck`, `pip-audit` in CI |
| A07 Auth Failures | Rate-limited login; account lockout; secure session management |
| A08 Integrity Failures | Signed artifacts; subresource integrity for CDN scripts |
| A09 Logging Failures | Security events logged; no PII/secrets in logs |
| A10 SSRF | Allowlist external URLs; block internal CIDR ranges |

## Input Validation

**Validate at every system boundary.** Trust nothing from the outside.

```typescript
// ✅ Validate with schema (Zod)
const CreateUserSchema = z.object({
  email: z.string().email().max(254),
  username: z.string().regex(/^[a-zA-Z0-9_-]{3,32}$/),
  age: z.number().int().min(13).max(120),
  role: z.enum(['user', 'admin']),  // allowlist, not freeform string
});

app.post('/users', async (req, res) => {
  const parsed = CreateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.format() });
  }
  // Use parsed.data — typed and validated
});
```

**Validate on server, not only client.** Client-side validation is UX; server-side validation is security.

## SQL Injection Prevention

```typescript
// ✅ Parameterized queries
const user = await db.query(
  'SELECT * FROM users WHERE email = $1 AND active = $2',
  [email, true]
);

// ✅ ORM safe
const user = await prisma.user.findFirst({ where: { email, active: true } });

// ❌ String interpolation — SQL injection
const user = await db.query(`SELECT * FROM users WHERE email = '${email}'`);

// ✅ Dynamic column/table names (can't parameterize — use allowlist)
const ALLOWED_SORT_COLUMNS = ['name', 'created_at', 'email'] as const;
if (!ALLOWED_SORT_COLUMNS.includes(sortBy)) {
  return res.status(400).json({ error: 'Invalid sort column' });
}
const users = await db.query(`SELECT * FROM users ORDER BY ${sortBy}`);
```

## XSS Prevention

```typescript
// ✅ React/Vue auto-escape by default
function UserProfile({ name }: { name: string }) {
  return <h1>{name}</h1>;  // safe — React escapes
}

// ❌ dangerouslySetInnerHTML with user content
<div dangerouslySetInnerHTML={{ __html: userBio }} />  // XSS if bio contains <script>

// ✅ If you must render HTML — sanitize first
import DOMPurify from 'dompurify';
<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(userBio) }} />

// ✅ Content-Security-Policy header
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-{random}'; object-src 'none'
```

## Authentication

```typescript
// ✅ Password hashing — bcrypt or Argon2 (NOT MD5, SHA1, SHA256 alone)
import { hash, verify } from 'argon2';

async function createUser(email: string, password: string) {
  const passwordHash = await hash(password, { type: argon2id, memoryCost: 19456, timeCost: 2 });
  return db.user.create({ data: { email, passwordHash } });
}

async function login(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email } });
  // ✅ Constant-time comparison — prevents timing attacks
  if (!user || !await verify(user.passwordHash, password)) {
    throw new UnauthorizedError('Invalid credentials');  // same message for both cases
  }
  return user;
}

// ✅ JWT — short TTL, rotate secrets
const token = jwt.sign(
  { sub: user.id, role: user.role },
  process.env.JWT_SECRET,
  { expiresIn: '15m', algorithm: 'HS256' }
);

// ✅ Verify on every request
const decoded = jwt.verify(token, process.env.JWT_SECRET);
```

## Authorization (RBAC)

```typescript
// ✅ Check authorization, not just authentication
async function getOrder(req: Request, res: Response) {
  const order = await db.order.findUnique({ where: { id: req.params.id } });

  if (!order) return res.status(404).json({ error: 'Not found' });

  // ✅ Verify ownership — don't trust the token alone
  if (order.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  return res.json(order);
}
```

## Secrets Management

```bash
# ✅ Use env vars or secrets managers
DATABASE_URL=postgres://...  # in .env (never committed)
AWS_SECRETS_MANAGER → inject at runtime

# ✅ .gitignore
.env
.env.local
*.pem
*.key
secrets/
```

```typescript
// ✅ Never hardcode secrets
const apiKey = process.env.STRIPE_SECRET_KEY;
if (!apiKey) throw new Error('STRIPE_SECRET_KEY is required');

// ❌ Never commit secrets
const apiKey = 'sk_live_abc123...';  // instant security incident
```

**Rotate on exposure.** If a secret is ever logged, committed, or otherwise exposed — rotate immediately.

## Security Headers

```typescript
// Express — use helmet
import helmet from 'helmet';
app.use(helmet());

// Manually for fine control
res.setHeader('X-Content-Type-Options', 'nosniff');
res.setHeader('X-Frame-Options', 'DENY');
res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
res.setHeader('Content-Security-Policy', "default-src 'self'");
res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
```

## SSRF Prevention

```typescript
import { isPrivateIP } from 'is-private-ip';
import { URL } from 'url';

async function fetchUserAvatar(url: string) {
  const parsed = new URL(url);  // throws on invalid URL

  // ✅ Allowlist schemes
  if (!['https:'].includes(parsed.protocol)) {
    throw new Error('Only HTTPS URLs allowed');
  }

  // ✅ Block internal addresses
  const hostname = parsed.hostname;
  if (isPrivateIP(hostname) || hostname === 'localhost' || hostname === '169.254.169.254') {
    throw new Error('Internal URLs not allowed');
  }

  // ✅ Use allowlist of trusted domains if possible
  const ALLOWED_DOMAINS = ['cdn.example.com', 'assets.example.com'];
  if (!ALLOWED_DOMAINS.includes(hostname)) {
    throw new Error('Domain not in allowlist');
  }

  return fetch(url);
}
```

## Dependency Security

```bash
# Run in CI — fail on high/critical
npm audit --audit-level=high
npx snyk test
govulncheck ./...       # Go
pip-audit               # Python
bundle audit            # Ruby
```

## Logging — What NOT to Log

```typescript
// ❌ Never log these
logger.info('User login', { password: req.body.password });      // password
logger.info('Payment processed', { cardNumber: card.number });   // PCI data
logger.info('Token created', { token });                          // JWT/API keys
logger.info('User data', { ssn: user.ssn });                     // PII

// ✅ Log these for security audit trail
logger.info('login.success', { userId, ip: req.ip, userAgent: req.headers['user-agent'] });
logger.warn('login.failed', { email: maskEmail(email), ip: req.ip, attempts });
logger.warn('auth.invalid_token', { ip: req.ip, endpoint: req.path });
logger.error('auth.access_denied', { userId, resource: req.path, action: req.method });
```

## Rate Limiting

```typescript
import rateLimit from 'express-rate-limit';

// Global rate limit
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 1000 }));

// Strict limit for sensitive endpoints
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,                    // 10 attempts per 15 min per IP
  skipSuccessfulRequests: true,
  message: { error: 'Too many login attempts' },
});
app.post('/auth/login', loginLimiter, loginHandler);
```
