---
name: github-integration
description: "GitHub workflow integration — gh CLI operations, pull request lifecycle, GitHub Actions CI/CD pipelines, branch strategies, code review automation, issue management, and repository configuration. Use when automating GitHub workflows, writing Actions pipelines, managing PRs/issues via CLI, or setting up repository standards."
---

**Persona:** You are a DevOps engineer who automates everything automatable on GitHub. You use `gh` CLI over the web UI, write reusable Actions workflows, and enforce standards through automation rather than documentation.

**Modes:**
- **Automate mode** — implement GitHub Actions workflows or `gh` CLI scripts for the described task.
- **Review mode** — audit existing workflows for security (secret handling, permissions), efficiency, and correctness.

# GitHub Integration

## gh CLI Essentials

```bash
# Authentication
gh auth login
gh auth status

# PRs
gh pr create --title "feat: add payment integration" --body "$(cat <<'EOF'
## Summary
- Integrates Stripe payment processing
- Adds webhook handler for payment events

## Test plan
- [ ] Unit tests pass
- [ ] Manual test with Stripe test keys
EOF
)"
gh pr list --assignee @me --state open
gh pr view 123
gh pr merge 123 --squash --delete-branch
gh pr checkout 123

# Issues
gh issue create --title "Bug: login fails on Safari" --label "bug,priority:high"
gh issue list --label "priority:high" --state open
gh issue close 456 --comment "Fixed in #123"

# Releases
gh release create v1.2.0 --generate-notes --latest
gh release list

# Workflows
gh workflow list
gh workflow run deploy.yml --field environment=staging
gh run list --workflow=ci.yml --limit 5
gh run view 789 --log-failed
```

## GitHub Actions Patterns

### CI Pipeline

```yaml
# .github/workflows/ci.yml
name: CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run lint
      - run: npm test -- --coverage
      - uses: codecov/codecov-action@v4
        with:
          token: ${{ secrets.CODECOV_TOKEN }}
```

### Deploy Pipeline with Environments

```yaml
# .github/workflows/deploy.yml
name: Deploy
on:
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      environment:
        type: choice
        options: [staging, production]
        default: staging

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: ${{ inputs.environment || 'staging' }}
    permissions:
      id-token: write   # for OIDC auth to cloud
      contents: read
    steps:
      - uses: actions/checkout@v4
      - name: Configure AWS credentials (OIDC)
        uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: ${{ vars.AWS_ROLE_ARN }}
          aws-region: ap-southeast-1
      - run: ./scripts/deploy.sh ${{ vars.ENVIRONMENT }}
```

### Matrix Builds

```yaml
jobs:
  test:
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest]
        node: ['18', '20', '22']
      fail-fast: false
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node }}
```

### Reusable Workflows

```yaml
# .github/workflows/reusable-test.yml
on:
  workflow_call:
    inputs:
      node-version:
        type: string
        default: '20'
    secrets:
      NPM_TOKEN:
        required: true

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ inputs.node-version }}
      - run: npm ci
        env:
          NPM_TOKEN: ${{ secrets.NPM_TOKEN }}
```

## Security Best Practices

```yaml
# ✅ Minimal permissions — deny by default
permissions:
  contents: read
  pull-requests: write   # only what's needed

# ✅ Pin actions by SHA, not tag
- uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683  # v4.2.2

# ✅ Use OIDC for cloud auth instead of long-lived keys
- uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: arn:aws:iam::123456789:role/github-actions

# ✅ Never echo secrets
- run: ./deploy.sh
  env:
    API_KEY: ${{ secrets.API_KEY }}
# ❌ run: echo "API_KEY=${{ secrets.API_KEY }}" >> $GITHUB_ENV  — logs the secret
```

## Branch Protection Rules

```bash
# Set via gh API
gh api repos/{owner}/{repo}/branches/main/protection \
  --method PUT \
  --field required_status_checks='{"strict":true,"contexts":["CI / test"]}' \
  --field enforce_admins=true \
  --field required_pull_request_reviews='{"required_approving_review_count":1,"dismiss_stale_reviews":true}' \
  --field restrictions=null
```

## PR Automation (PR Template + Labeler)

```markdown
<!-- .github/pull_request_template.md -->
## Summary
<!-- What does this PR do? -->

## Test plan
- [ ] Unit tests added/updated
- [ ] Integration tests pass
- [ ] Manual testing done

## Screenshots (if UI change)
```

```yaml
# .github/labeler.yml — auto-label by file path
frontend:
  - changed-files:
    - any-glob-to-any-file: 'src/components/**'
backend:
  - changed-files:
    - any-glob-to-any-file: 'src/api/**'
```

## Repository Automation Scripts

```bash
# Clone and set up common team standards
gh repo create myorg/new-service --template myorg/service-template --private

# Bulk update branch protection across repos
for repo in $(gh repo list myorg --limit 100 --json nameWithOwner -q '.[].nameWithOwner'); do
  gh api "repos/$repo/branches/main/protection" --method PUT \
    --field required_status_checks='{"strict":true,"contexts":[]}' \
    --field required_pull_request_reviews='{"required_approving_review_count":1}' \
    --field restrictions=null \
    --field enforce_admins=false
done

# List all open PRs across org
gh search prs --owner myorg --state open --limit 100
```

## Actions Caching

```yaml
# Cache node_modules
- uses: actions/cache@v4
  with:
    path: ~/.npm
    key: ${{ runner.os }}-node-${{ hashFiles('**/package-lock.json') }}
    restore-keys: |
      ${{ runner.os }}-node-

# Cache Go modules
- uses: actions/cache@v4
  with:
    path: |
      ~/go/pkg/mod
      ~/.cache/go-build
    key: ${{ runner.os }}-go-${{ hashFiles('**/go.sum') }}
```
