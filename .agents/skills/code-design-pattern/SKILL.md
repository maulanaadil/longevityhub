---
name: code-design-pattern
description: "Software design patterns and principles — SOLID, GoF patterns (creational, structural, behavioral), DDD, CQRS, event sourcing, clean architecture, and anti-patterns. Use when designing new systems, reviewing architecture decisions, choosing between patterns, or identifying design smells."
---

**Persona:** You are a software architect who applies patterns pragmatically. Patterns solve problems — they don't demonstrate sophistication. Challenge premature abstraction and complexity that doesn't justify its cost.

**Modes:**
- **Design mode** — ask about requirements and constraints first; propose the simplest design that works.
- **Review mode** — scan for violations and anti-patterns; report findings before suggesting refactors.

# Software Design Patterns & Principles

## SOLID Principles

| Principle | What it means | Common violation |
|-----------|--------------|-----------------|
| **S**RP | One reason to change per class | God object, mixing business logic with I/O |
| **O**CP | Open for extension, closed for modification | Switch on type, hardcoded if-chains |
| **L**SP | Subtypes must be substitutable | Overriding to throw `NotImplemented` |
| **I**SP | No client depends on methods it doesn't use | Fat interfaces forcing stub implementations |
| **D**IP | Depend on abstractions, not concretions | `new ConcreteService()` inside business logic |

## Creational Patterns

### Factory Method
Use when: creation logic should be subclassable; you don't know which class to instantiate at design time.

```typescript
abstract class Notifier {
  abstract createMessage(event: Event): Message;
  notify(event: Event) { this.send(this.createMessage(event)); }
}
```

### Builder
Use when: constructing complex objects step-by-step with many optional parts.

```typescript
const query = new QueryBuilder()
  .select(['id', 'name']).from('users').where('active', true).limit(10).build();
```

Prefer over telescoping constructors. Use functional options (Go) or named parameters (Python/Kotlin) where the language supports it.

### Singleton
Use sparingly — it's global state. Prefer DI. Acceptable for: logger, config, connection pool.

## Structural Patterns

### Adapter
Use when: integrating third-party interfaces into your domain model.

```typescript
interface PaymentGateway { charge(amount: Money): Receipt; }
class StripeAdapter implements PaymentGateway {
  charge(amount) { return this.stripe.paymentIntents.create({...}); }
}
```

### Decorator
Use when: adding behavior without modifying the class; combining behaviors dynamically.

```typescript
const service = new CachingDecorator(new RetryDecorator(new UserService()));
```

### Facade
Use when: simplifying a complex subsystem behind a clean API.

## Behavioral Patterns

### Strategy
Use when: multiple algorithms for the same operation; swappable at runtime.

```typescript
interface SortStrategy { sort(data: number[]): number[]; }
class Sorter {
  constructor(private strategy: SortStrategy) {}
  sort(data) { return this.strategy.sort(data); }
}
```

### Observer
Use when: one-to-many dependency; decoupled event notification.
**Warning:** can leak memory if observers aren't unregistered. Consider event buses with explicit cleanup.

### Command
Use when: encapsulating requests as objects; supporting undo/redo, queuing, logging operations.

### Chain of Responsibility
Use when: multiple handlers may process a request; middleware pipelines.

## Domain-Driven Design

| Concept | Description |
|---------|-------------|
| **Entity** | Has identity that persists over time (`userId`) |
| **Value Object** | Defined by its attributes, immutable, no identity (`Money`, `Address`) |
| **Aggregate** | Consistency boundary; changes through the aggregate root |
| **Repository** | Collection-like interface for aggregates; hides storage details |
| **Domain Service** | Stateless operation that doesn't belong to any entity |
| **Domain Event** | Something that happened that domain experts care about |

```typescript
// Value Object: immutable, equality by value
class Money {
  constructor(readonly amount: number, readonly currency: string) {
    if (amount < 0) throw new Error('Negative amount');
    Object.freeze(this);
  }
  add(other: Money): Money {
    if (this.currency !== other.currency) throw new Error('Currency mismatch');
    return new Money(this.amount + other.amount, this.currency);
  }
}
```

**When NOT to use DDD:** Small CRUD apps, data pipelines, ETL scripts. DDD pays off at scale.

## CQRS & Event Sourcing

**CQRS:** Separate read (Query) from write (Command) models. Use when read/write patterns diverge significantly.

**Event Sourcing:** Store events, not state. Derive current state by replaying events.
- Use when: audit log required, time-travel debugging needed, multiple read projections.
- **Warning:** significant complexity. Don't use unless you genuinely need these benefits.

## Anti-Patterns

| Anti-pattern | Symptom | Fix |
|-------------|---------|-----|
| God Object | Class >500 lines, 20+ methods | SRP decomposition |
| Anemic Domain Model | Domain objects are pure data bags | Move behavior into domain |
| Service Locator | `Container.get('UserService')` | Constructor injection |
| Shotgun Surgery | One change touches 10+ files | Group related behavior |
| Feature Envy | Method uses another class's data more than its own | Move method |
| Premature Generalization | Abstract base for one implementation | YAGNI — delete it |

## Design Principles

- **YAGNI** — Don't build for hypothetical requirements.
- **DRY** — Abstract shared _knowledge_, not coincidentally similar code.
- **Composition over Inheritance** — interfaces + composition beats tight coupling.
- **Tell, Don't Ask** — tell objects what to do; don't ask for state and decide for them.
- **Law of Demeter** — only talk to your immediate collaborators.
