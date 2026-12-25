# BlinkBudget Security Testing Checklist

## OWASP Top 10 2021 Focus Areas

### 1. Broken Access Control (A01:2021)

#### Authentication & Authorization

- [ ] **IDOR Testing**: Verify users can only access their own data (transactions, budgets, goals)
- [ ] **Route Protection**: Test authenticated vs unauthenticated route access
- [ ] **Firebase Rules Validation**: Ensure Firestore security rules prevent cross-user data access
- [ ] **Session Management**: Verify proper session invalidation on logout
- [ ] **Token Validation**: Test JWT token expiration and refresh mechanisms

#### Test Cases

```javascript
// IDOR Test Example
// 1. Login as User A
// 2. Create transaction T1
// 3. Get transaction ID
// 4. Logout
// 5. Login as User B
// 6. Try to access /transactions/T1
// Expected: 403 Forbidden
```

### 2. Cryptographic Failures (A02:2021)

#### Data Protection

- [ ] **Password Storage**: Verify passwords are hashed (Firebase Auth handles this)
- [ ] **Data in Transit**: Ensure HTTPS everywhere (Firebase enforces)
- [ ] **Sensitive Data Exposure**: Check for API keys, secrets in client-side code
- [ ] **Local Storage Security**: localStorage is plaintext by design (local-first); verify data is namespaced per user/guest and that no secrets are stored
- [ ] **Firebase Config Security**: Ensure no sensitive config exposed

#### Test Cases

```javascript
// Sensitive Data Check
// 1. Scan source code for API keys, passwords
// 2. Check localStorage for plaintext sensitive data
// 3. Verify network requests use HTTPS
```

### 3. Injection (A03:2021)

#### Input Validation

- [ ] **XSS Prevention**: Test HTML/script injection in all input fields
- [ ] **SQL/NoSQL Injection**: Test Firestore query manipulation
- [ ] **Command Injection**: Test any system command execution paths
- [ ] **LDAP Injection**: Not applicable (no LDAP)

#### Test Cases

```javascript
// XSS Test Vectors
const xssPayloads = [
  '<script>alert("XSS")</script>',
  '"><script>alert("XSS")</script>',
  '<img src=x onerror=alert("XSS")>',
  'javascript:alert("XSS")',
  '<svg onload=alert("XSS")>',
];

// Test in: transaction notes, category names, budget names
```

### 4. Insecure Design (A04:2021)

#### Business Logic Flaws

- [ ] **Rate Limiting Bypass**: Test authentication rate limiting circumvention
- [ ] **Race Conditions**: Test concurrent transaction operations
- [ ] **Logic Bypass**: Try to skip validation steps
- [ ] **Workflow Abuse**: Test abnormal user flows

#### Test Cases

```javascript
// Rate Limiting Test
// 1. Attempt 10 failed logins in 1 minute
// 2. Verify rate limiting activates
// 3. Try different IPs/user agents
// 4. Test distributed attacks
```

### 5. Security Misconfiguration (A05:2021)

#### Configuration Security

- [ ] **Firebase Security Rules**: Comprehensive testing of all rules
- [ ] **CORS Configuration**: Verify proper cross-origin restrictions
- [ ] **Security Headers**: Check for missing security headers
- [ ] **Error Handling**: Verify no sensitive info in error messages
- [ ] **Debug Information**: Ensure debug mode disabled in production

#### Test Cases

```javascript
// Security Headers Check
// Check for:
// - Content-Security-Policy
// - X-Frame-Options
// - X-Content-Type-Options
// - Referrer-Policy
// - Permissions-Policy
```

### 6. Vulnerable and Outdated Components (A06:2021)

#### Dependency Security

- [ ] **Package Vulnerabilities**: Run `yarn npm audit --all` for known vulnerabilities (same command the CI `security-audit` job blocks on)
- [ ] **Firebase SDK Versions**: Ensure latest secure versions
- [ ] **Third-party Scripts**: Audit any external dependencies
- [ ] **Browser Compatibility**: Test security across browsers

#### Test Commands

```bash
yarn npm audit --all
npx snyk test --severity-threshold=high
```

### 7. Identification and Authentication Failures (A07:2021)

#### Authentication Security

- [ ] **Password Policies**: Enforce strong password requirements
- [ ] **Account Lockout**: Test brute force protection
- [ ] **Password Reset**: Verify secure password reset flow
- [ ] **Multi-Factor Auth**: Consider MFA implementation
- [ ] **Session Fixation**: Test session hijacking prevention

#### Test Cases

```javascript
// Authentication Tests
// 1. Weak password acceptance
// 2. Password reset token guessing
// 3. Session cookie security
// 4. Remember me functionality
```

### 8. Software and Data Integrity Failures (A08:2021)

#### Data Integrity

- [ ] **Data Tampering**: Test if users can modify transaction amounts
- [ ] **Checksum Validation**: Verify data integrity checks
- [ ] **Secure Updates**: Test update/patch mechanisms
- [ ] **CI/CD Integrity**: Verify build pipeline security

#### Test Cases

```javascript
// Data Integrity Tests
// 1. Intercept and modify transaction data
// 2. Test offline/online sync integrity
// 3. Verify backup/restore integrity
```

### 9. Security Logging and Monitoring Failures (A09:2021)

#### Logging & Monitoring

- [ ] **Security Events**: Verify all security events are logged
- [ ] **Log Tampering**: Test log protection mechanisms
- [ ] **Monitoring Alerts**: Test security alerting
- [ ] **Forensic Data**: Ensure adequate audit trail

#### Test Cases

```javascript
// Logging Tests
// 1. Verify login attempts logged
// 2. Test failed transaction logging
// 3. Check for sensitive data in logs
// 4. Test log rotation/deletion
```

### 10. Server-Side Request Forgery (A10:2021)

#### SSRF Protection

- [ ] **External Requests**: Test any external API calls
- [ ] **URL Validation**: Verify URL input validation
- [ ] **Network Access**: Test restricted network access
- [ ] **Firebase Functions**: Test Cloud Functions security

## Additional Security Tests

### Mobile / PWA Security

> BlinkBudget ships as an installable PWA and an Android TWA. iOS-only items are marked N/A.

- [ ] **Biometric Auth (Touch ID/Face ID)**: N/A — no biometric authentication is implemented (future consideration: WebAuthn/passkeys)
- [ ] **HTTPS Enforcement**: Verify HTTPS everywhere and that the TWA disallows cleartext traffic (see A02)
- [ ] **Local Storage on Mobile**: Verify sensitive-data handling in localStorage/IndexedDB on mobile browsers (see A02)
- [ ] **Deep Links (App Links)**: Verify TWA App Links association via `public/.well-known/assetlinks.json` and that hash-based routes resolve from external links

### Performance & DoS

- [ ] **Resource Exhaustion**: Test memory/CPU limits
- [ ] **Algorithmic Complexity**: Test for DoS vulnerabilities
- [ ] **Network Flooding**: Test request flooding protection
- [ ] **Large Payloads**: Test file size limits

### Privacy & Compliance

- [ ] **Data Minimization**: Verify only necessary data collected
- [ ] **Data Retention**: Test data deletion policies
- [ ] **GDPR Compliance**: Verify right to deletion
- [ ] **Privacy Policy**: Verify privacy policy accuracy

## Test Environment Setup

### Tools Required

```bash
# Security Testing Tools (standalone global installs; npm -g is fine regardless of the project's yarn)
npm install -g snyk
npm install -g audit-ci

# OWASP ZAP is not distributed via npm — use the official Docker image instead:
# docker run -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t $URL
#
# Note: inside the container, localhost/127.0.0.1 refer to the container itself,
# not your host machine. To scan a local dev server, use an address reachable
# from the container — e.g. `host.docker.internal` on Docker Desktop
# (add `--add-host=host.docker.internal:host-gateway` on Linux), or the host's
# LAN IP. Example: docker run -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t http://host.docker.internal:3000

# Browser Extensions
# - OWASP ZAP
# - Cookie Editor
# - Security Headers
```

### Test Data

- [ ] **Mock PII**: Create test data with personally identifiable information
- [ ] **Financial Data**: Create various transaction scenarios
- [ ] **Edge Cases**: Boundary conditions and unusual inputs
- [ ] **Malicious Payloads**: XSS, SQL injection, command injection payloads

## Reporting Format

### Security Issue Template

```markdown
## Security Issue: [Title]

**Severity**: Critical/High/Medium/Low  
**OWASP Category**: A01-A10  
**CVSS Score**: [Score]

### Description

[Brief description of the vulnerability]

### Steps to Reproduce

1. [Step 1]
2. [Step 2]
3. [Step 3]

### Expected Behavior

[What should happen]

### Actual Behavior

[What actually happens]

### Impact

[Business/security impact]

### Remediation

[How to fix the issue]

### Test Verification

[How to verify the fix]
```

## Automation

### Automated Security Tests

- [ ] **Unit Tests**: Security utility function tests
- [ ] **Integration Tests**: Authentication flow tests
- [ ] **E2E Tests**: Critical security path tests
- [ ] **Static Analysis**: Code security scanning
- [ ] **Dependency Scanning**: Automated vulnerability scanning

### CI/CD Integration (Implemented)

The project has a GitHub Actions CI pipeline in `.github/workflows/ci.yml` that runs on every push/PR to `main`:

- **Dependency Audit**: `yarn npm audit --all` blocks on known vulnerabilities
- **Quality Checks**: `yarn run check` (ESLint, Stylelint, Prettier, docs validation)
- **Unit Tests**: Full Vitest suite (`yarn test`)
- **Production Build**: `yarn run build` with output verification
- **Release Gate**: `node scripts/verify-release.js` — rejects sourcemaps in `dist/`, unsafe service-worker caching (Firebase endpoints, CDN scripts, precached recovery pages), telemetry analytics references (GA/GTM/`gtag`/`VITE_FIREBASE_MEASUREMENT_ID`), wildcard proxy targets, Node/Yarn version drift, and inline handlers/scripts in `index.html`; emits `dist-manifest-sha256.txt` as an uploaded checksum artifact
- **Snyk Scan**: `snyk test --severity-threshold=high` (requires `SNYK_TOKEN` secret; the skip is announced via a `::warning` annotation when the token is absent)
- **Snyk Monitor**: Continuous dependency monitoring on main pushes

Dependabot (`.github/dependabot.yml`) provides weekly dependency update PRs; Dependabot alerts require GitHub repository or organization security settings.

> **Note**: OWASP ZAP baseline scanning is not yet integrated. It can be added as a scheduled job or on-demand via `docker run -t owasp/zap2docker-stable zap-baseline.py -t $URL`.

## Frequency

### Security Testing Schedule

- **Daily**: Automated dependency scanning (CI `security-audit` job + Dependabot)
- **Weekly**: Automated security test suite
- **Monthly**: Manual penetration testing
- **Quarterly**: Full security audit / penetration test
- **Pre-release**: Comprehensive security validation before each release

## Current Testing Tools

- **yarn npm audit**: Built-in dependency vulnerability scanner (via Yarn; used by CI)
- **Release gate**: `scripts/verify-release.js` — post-build security assertions and dist checksum (run in CI)
- **Snyk**: Automated vulnerability monitoring (configured)
- **Environment Validation**: `config/validate-env.cjs`
- **Security Headers**: Configured in netlify.toml

## Responsibilities

### Role-Based Accountability

Each security task has assigned ownership:

#### QA Engineer

- **Monthly Manual Reviews**: Conduct monthly manual penetration testing
- **Pre-release Validation**: Comprehensive security validation before releases
- **Test Case Maintenance**: Maintain and update security test cases
- **Vulnerability Tracking**: Monitor and track security findings

#### Developer

- **Code Security**: Implement secure coding practices and fix vulnerabilities
- **Dependency Management**: Keep dependencies updated and apply patches
- **Security Feature Implementation**: Implement authentication, encryption, and access controls
- **Code Review**: Participate in security-focused code reviews

#### DevOps

- **Environment Security**: Secure CI/CD pipelines and manage secrets
- **Infrastructure Protection**: Configure firewalls, rate limiting, and monitoring
- **Security Headers**: Implement and maintain security headers in deployment
- **Backup Recovery**: Ensure backup systems are functional and tested

### Cross-Functional Responsibilities

- **Security Training**: All team members complete security awareness training
- **Incident Response**: Participate in security incident response procedures
- **Documentation**: Maintain security documentation and runbooks

**Last Updated**: December 26, 2026  
**Version**: 1.3
