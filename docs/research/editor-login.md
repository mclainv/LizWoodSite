# Options for a single-owner Editor login

Research for issue #6. Researched 2026-12-02. Every product fact below carries a source link; statements marked "(my reasoning)" are engineering judgement, not sourced. Pricing and status change often, so re-check the linked pages before committing.

## Requirements this is judged against

- Exactly two people sign in (the owner and the developer). No public accounts, no sign-up.
- The login must protect the Editor's browser routes and the server endpoints that write data and accept uploads.
- The owner is non-technical and often on a phone.
- Free or near-free, low traffic, solo developer, low upkeep. Hosting is not fixed.

## Short answer

All the managed providers can be locked to two known people and can verify a caller in a serverless function. The real differences are: (1) which ones tie you to a host, (2) which ones also bring a database or file storage, and (3) which ones give the owner a phone-friendly sign-in without a password to forget.

## Netlify Identity: current status

- **Status: maintained and supported. It was announced as deprecated, then the decision was reversed.**
  - Netlify's blog post says: "Netlify Identity will continue as a supported authentication option on Netlify", dated February 19, 2026, and that it "remains a supported authentication solution on Netlify." It also says "Earlier, we announced plans to deprecate Netlify Identity." Source: https://www.netlify.com/blog/auth0-extension-identity-changes
  - Netlify's knowledge-base article says Identity "was announced as discontinued and that decision was reversed after community pushback", and that it is included on all credit-based plans at no extra cost. Source: https://www.netlify.com/knowledge-base/netlify-auth-site-protection-app-login-or-team-sso/
  - Netlify's current docs describe Identity as "available on all credit-based plans at no additional cost" and mark only **Git Gateway** (a separate feature used by Decap CMS) as deprecated. Source: https://docs.netlify.com/security/secure-access-to-sites/identity/
  - Caveat: I could not retrieve the original February 2025 deprecation changelog page (the URL I tried returned 404), so the original wording and date of the deprecation come from the search result for https://netlify.com/changelog/deprecation-netlify-identity and the two Netlify pages above, not from a page I read directly. Also, I found the reversal in a blog post and a KB article, not in a dedicated changelog entry. Netlify's community thread titled "Netlify Identity is staying (Feb 2026 reversal)" discusses it: https://answers.netlify.com/t/netlify-identity-is-staying-feb-2026-reversal-what-changed-whos-affected-and-how-to-proceed/162733 (title seen in search results only; not read in full).
- **Library**: the current client library is `@netlify/identity` (npm); it replaces the older `netlify-identity-widget` and `gotrue-js` for new projects. Source: https://raw.githubusercontent.com/netlify/context-and-tools/main/skills/netlify-identity/SKILL.md
- **Residual risk (my reasoning)**: the product was nearly shut down once; it is also Netlify-only, so choosing it commits you to staying on Netlify.

## Option-by-option

### 1. Netlify Identity
- **Maintenance**: supported, see above.
- **Free tier**: Identity docs list "Active users: Unlimited" and "Invite-only users: Unlimited" for Free and Personal. Source: https://docs.netlify.com/security/secure-access-to-sites/identity/ The Netlify Free plan itself is 300 credits/month with a hard limit, no auto-recharge and no rollover ("300 credits/month with credit hard limit"). Source: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/ The pricing page lists Free at $0 forever, Personal $9/month, Pro $20/month. Source: https://www.netlify.com/pricing/ Functions compute is 10 credits per GB-hour and web requests 2 credits per 10,000 (same credits docs page).
- **Protecting serverless endpoints**: in a function, call `getUser()` from `@netlify/identity`; it returns `null` when not logged in, so return 401. Roles are on `user.roles` (from `app_metadata.roles`) for a 403 check; role changes apply at next login or token refresh. Source: https://docs.netlify.com/manage/security/secure-access-to-sites/identity/use-identity-in-functions
- **Phone sign-in**: email and password, or OAuth with Google, GitHub, GitLab or Bitbucket. The Netlify Identity material I read does not mention magic-link or passkey sign-in. Source: SKILL.md link above.
- **Restricting to two people**: dashboard Registration set to **Invite only**, under which "all users, including external-provider logins, must be invited first." An invited person accepts via an invite link and sets a password. You can also reject sign-ups in code with a `userValidate` handler calling `event.deny()`. Source: SKILL.md link above.
- **Setup effort**: low if the site stays on Netlify (client library + one `getUser()` call per function). Custom SMTP sender and custom email templates need Pro or higher (same SKILL.md); default emails are available without it.
- **Data/media**: no database in Identity itself, but the same platform offers Netlify Blobs (key/value and blob store, 5 GB max object) https://docs.netlify.com/build/data-and-storage/netlify-blobs/ and Netlify Database (managed Postgres, credit-based plans only; storage "currently free", compute and bandwidth use credits) https://docs.netlify.com/build/data-and-storage/netlify-db/ . I did not find Blobs pricing or a GA label on those pages.

### 2. Clerk
- **Maintenance**: commercial product with a current pricing page and current docs (sources below).
- **Free tier**: Hobby is free with "50,000 per app" Monthly Retained Users, up to 3 dashboard seats; session lifetime fixed at 7 days; passkeys, MFA, SMS codes and custom email templates are not on Hobby. Pro is $25/month ($20 billed annually). Source: https://clerk.com/pricing
- **Protecting endpoints**: `createClerkClient({ secretKey })` then `clerk.authenticateRequest(request, { authorizedParties, jwtKey })`; takes a standard `Request`, so it fits any serverless handler, and supplying `jwtKey` makes verification networkless. The docs' examples are Next.js; using it in a plain function is my adaptation. Source: https://clerk.com/docs/reference/backend/authenticate-request
- **Phone sign-in**: strategies are email code, email link, password, passkey. Email links "expire after 10 minutes" and "must be opened on the same device and browser where sign-up or sign-in started" (a problem if a mail app opens links in its own browser). Passkeys "require a paid plan for production use". Source: https://clerk.com/docs/guides/configure/auth-strategies/sign-up-sign-in-options
- **Restricting to two people**: dashboard Access mode **Invite-only** (sign-up only via invitation link; users can also be created manually). The allowlist feature "requires a paid plan for production use"; the page states no plan requirement for Invite-only. Source: https://clerk.com/docs/guides/secure/restricting-access
- **Setup effort**: low to medium (React components for sign-in, one backend call per function).
- **Data/media**: none. Auth only.

### 3. Auth0
- **Maintenance**: commercial product with a current pricing page.
- **Free tier**: Free plan, 25,000 MAUs, $0; passkeys and passwordless included; 1 custom domain (needs credit card verification); MFA not available; role management and customized signup/login not available. Paid B2C Essentials starts at $35/month. Source: https://auth0.com/pricing
- **Protecting endpoints**: validate the access token's `iss` and `aud` claims; Auth0's backend quickstart uses `express-oauth2-jwt-bearer` (middleware for Express; in a plain function you would use a JWT library such as `jose` against the tenant's JWKS, my reasoning). Source: https://auth0.com/docs/quickstart/backend/nodejs
- **Phone sign-in**: Universal Login with email/password, social, or email-OTP/passkey via "Passwordless Authentication on Database Connections", which Auth0 labels **Early Access**, not GA; passkey-only is not supported (an email or phone method must also be enabled). Source: https://auth0.com/docs/authenticate/database-connections/passwordless-authentication-for-db-connect
- **Restricting to two people**: turn on **Disable Sign Ups** on the database connection, create the two users yourself through the dashboard or Management API and send a password-change ticket link as the invitation. Warnings: with social connections sign-up cannot be disabled, and Organization Signup overrides the restriction. Source: https://support.auth0.com/center/s/article/Is-it-possible-to-implement-an-invitation-flow-using-Auth0-organizations-while-disabling-sign-up-on-a-connection
- **Setup effort**: medium. Tenant, application, API audience, and more concepts than the task needs.
- **Data/media**: none. Auth only.
- Netlify itself presents Auth0 as an option for "teams that require advanced enterprise authentication features." Source: https://www.netlify.com/blog/auth0-extension-identity-changes

### 4. Supabase Auth
- **Maintenance**: commercial platform with a current pricing page. Open-source core.
- **Free tier**: 50,000 MAUs, 500 MB database, 1 GB file storage, 5 GB egress; "Free projects are paused after 1 week of inactivity"; Pro from $25/month. Source: https://supabase.com/pricing
- **Protecting endpoints**: verify the JWT against the project's JWKS (`https://<project>.supabase.co/auth/v1/.well-known/jwks.json`) with a library such as `jose`, then check `iss`, `exp`, `sub`, `role`. The JWKS endpoint returns keys only if the project uses asymmetric signing keys. Source: https://supabase.com/docs/guides/auth/jwts . Alternatively use Row Level Security so the browser writes to the database directly with the user's token (my reasoning; not read from a source here).
- **Phone sign-in**: email magic link or six-digit email code (code avoids the open-in-wrong-browser problem, my reasoning); by default one request per 60 seconds and links/codes expire after 1 hour. Source: https://supabase.com/docs/guides/auth/auth-email-passwordless . Passkeys exist but the docs say "Passkey support is experimental. The API may change without notice." Source: https://supabase.com/docs/guides/auth/passkeys
- **Email caveat**: without custom SMTP, Auth sends only to project team members, about two emails per hour, best-effort and "meant for testing and non-production use". Source: https://supabase.com/docs/guides/auth/auth-smtp . For two team-member addresses this might work, but a custom SMTP sender is the safe choice.
- **Restricting to two people**: turn off "Allow new users to sign up" ("only existing users can sign in"). Source: https://supabase.com/docs/guides/auth/general-configuration . Also set `shouldCreateUser: false` on OTP sign-in (otherwise OTP sign-in creates users). Source: auth-email-passwordless page above.
- **Setup effort**: low to medium.
- **Data/media**: yes. Postgres database and file storage on the same free project, so it can cover the companion decision. Note the inactivity pause (any activity presumably counts, but I did not verify what counts as activity).

### 5. Firebase Authentication
- **Maintenance**: Google product with a current pricing page and docs.
- **Free tier**: 50K MAUs on Spark (no-cost) and Blaze; phone auth is not available on Spark. Firestore Spark: 1 GiB stored, 50K reads and 20K writes per day. Cloud Storage: the legacy `*.appspot.com` bucket has Spark quota (5 GB); newer `*.firebasestorage.app` buckets show every Spark metric as "Not applicable", which suggests they need the pay-as-you-go Blaze plan (the page does not say so directly). Source: https://firebase.google.com/pricing
- **Protecting endpoints**: send the ID token over HTTPS and call Admin SDK `getAuth().verifyIdToken(idToken)`; does not check revocation unless you do so separately. Or verify the RS256 JWT with a library against Google's public keys (`iss` = `https://securetoken.google.com/<projectId>`). Source: https://firebase.google.com/docs/auth/admin/verify-id-tokens
- **Phone sign-in**: email/password, email link ("passwordless", must complete inside the app), federated providers. Source: https://firebase.google.com/docs/auth/web/password-auth (as summarised by search). I found no Firebase Authentication documentation for passkeys, so I cannot confirm support.
- **Restricting to two people**: in the console, disable user actions under Authentication settings, which "prevents account creation and deletion by end-users"; create the two users as admin. Source: https://firebase.google.com/docs/auth/users
- **Setup effort**: low to medium; the Admin SDK in a serverless function needs a service-account credential or project ID.
- **Data/media**: yes. Firestore and Cloud Storage, with the Storage/Blaze caveat above.

### 6. Auth.js (formerly NextAuth)
- **Maintenance**: in maintenance mode. On September 22, 2025 it moved under the Better Auth team, which "will continue to provide security patches and urgent fixes"; the post "strongly recommend[s] new projects to start with Better Auth", except where a feature is missing, notably stateless sessions without a database. Source: https://better-auth.com/blog/authjs-joins-better-auth . Better Auth announced it is joining Vercel on July 7, 2026 and did not say how Auth.js would be handled. Source: https://better-auth.com/blog/better-auth-joins-vercel . Auth.js's own site says "The Auth.js project is now part of Better Auth." Source: https://authjs.dev/getting-started
- **Free tier**: open-source library, free. You host it and pay for whatever runs it and its database.
- **Protecting endpoints**: library middleware/session helpers inside your own server; it is a runtime-agnostic library on standard Web APIs but the headline integrations are Next.js, SvelteKit, Qwik and Express. Source: https://authjs.dev/getting-started . For a React single-page app on serverless functions this is custom wiring (my reasoning).
- **Phone sign-in**: the email (magic link) provider requires a database ("It is not possible to enable an email provider without using a database"). Source: https://authjs.dev/getting-started/authentication/email . The Passkey provider "is experimental and not recommended for production use". Source: https://authjs.dev/getting-started/authentication/webauthn
- **Restricting to two people**: not covered on the pages I read; the usual route is a `signIn` callback that checks the email against an allowlist (my reasoning, not verified in docs).
- **Setup effort**: highest of the managed-style options for this stack, and the status makes it a poor new choice. A new project would more naturally look at Better Auth (not assessed here).
- **Data/media**: none, but it requires you to bring a database for magic links.

### 7. Passkey or magic-link sign-in (built yourself, or via a provider above)
- **Passkeys**: replace passwords with a private credential on the user's device, approved by biometric; the service stores only a public key. Source: https://passkeys.dev/docs/intro/what-are-passkeys/ On iPhone they sync through iCloud Keychain and sign-in is by Face ID or Touch ID. Source: https://developer.apple.com/passkeys/
- **DIY**: SimpleWebAuthn offers `@simplewebauthn/server` and `@simplewebauthn/browser`. Source: https://simplewebauthn.dev/docs/ (the page did not state runtimes or what to store; you would need a small credential store).
- **Magic link / email code**: needs an email sender and a token store. Resend's free plan is $0 with 3,000 emails/month, limited to 100/day, 3 domains. Source: https://resend.com/pricing . For two users this is ample. Link-in-email has the same-browser caveat noted under Clerk (Clerk's docs); a typed code avoids it (my reasoning).
- **Protecting endpoints**: after the passkey/link check, your function issues a session (signed cookie or JWT) that other functions verify, same as option 8 (my reasoning).
- **Restricting to two people**: you hold the allowlist; trivially two entries (my reasoning).
- **Setup effort**: medium for passkeys (registration ceremony, credential storage, recovery path if a phone is lost); low to medium for email codes.
- **Data/media**: none unless you add it.

### 8. One shared password checked by a serverless function that sets a signed cookie
- **Maintenance**: nothing to track; you own the code. Netlify functions can set cookies with `context.cookies.set(...)`; `netlify.app` is on the Public Suffix List so cookies do not work across subdomains without a custom domain. Source: https://docs.netlify.com/build/functions/api/
- **Free tier**: free; uses ordinary function invocations.
- **Protecting endpoints**: each write/upload function reads the cookie and verifies its HMAC signature and expiry (my reasoning). The Editor routes check a session endpoint.
- **Phone sign-in**: type a password (or use the phone's password manager); no email round trip, no redirect.
- **Restricting to two people**: not applicable in the usual sense: anyone with the password is in, and the two people share one identity, so no per-person revocation or audit trail (my reasoning). Rotating the password signs both out.
- **Hardening you must do yourself (my reasoning)**: hash or constant-time-compare the password, rate-limit attempts (Netlify exposes a function `rateLimit` config with `aggregateBy` of `ip` or `domain`, Source: https://docs.netlify.com/build/functions/api/ , I did not verify plan availability), `HttpOnly; Secure; SameSite` cookie, and CSRF protection on write endpoints.
- **Setup effort**: lowest to build (roughly one login function plus a verify helper), but every security property is yours to get right and maintain.
- **Data/media**: none.

### 9. Platform-level gates

**Cloudflare Access**
- **Maintenance**: Cloudflare product with current docs. Cloudflare's docs now steer new static and full-stack apps to Workers rather than Pages (Pages is "available on all plans"). Source: https://developers.cloudflare.com/pages/
- **Free tier**: Zero Trust Free plan, $0, capped at 50 users, ZTNA (Access) included. Source: https://www.cloudflare.com/plans/sase-zero-trust.md
- **Protecting endpoints**: Access sits in front of the whole hostname or wildcard paths, so both Editor routes and write endpoints can be covered by one rule. Functions verify the `Cf-Access-Jwt-Assertion` header: fetch keys from `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs`, verify with `jwtVerify`, and check `iss` and the application's `aud` tag ("A valid signature alone doesn't prove the token was issued for your application"). Source: https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/ . Wildcard path scoping: https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/
- **Phone sign-in**: One-time PIN: enter email, receive a code, paste it. The PIN "expires 10 minutes after the initial request", single use; mail security scanners can consume it first. Source: https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/
- **Restricting to two people**: an Allow policy with an Emails selector; "Access is deny by default". Blocked users get no email but still see "A code has been emailed to you." Sources: https://developers.cloudflare.com/cloudflare-one/access-controls/policies/ and the one-time-PIN page above.
- **Setup effort**: low in the dashboard, but the domain must be "An active domain on Cloudflare" (full or partial setup), so a custom domain on Cloudflare is needed. Source: self-hosted-public-app page above.
- **Data/media**: separate Cloudflare products. R2 free tier: 10 GB-months, 1M Class A and 10M Class B ops, no egress charge (https://developers.cloudflare.com/r2/pricing/). D1 free: 5 GB, 5M rows read and 100K rows written per day, 10 databases; at the daily limit "you will not be able to run queries" (https://developers.cloudflare.com/d1/platform/pricing/).

**Netlify site password protection / project visibility**
- **Free tier**: password protection is not available on credit-based Free and Personal plans; it needs Pro ($20/month) where it appears as Project visibility "Password protected". Source: https://docs.netlify.com/manage/security/secure-access-to-sites/password-protection/ and https://docs.netlify.com/manage/security/secure-access-to-sites/project-visibility/
- **What it protects**: site deploys. The docs I read do not say it gates serverless functions, so I could not confirm it protects write endpoints. Private projects use Netlify login (team members and invitees); there the docs say functions can read `context.user`. Source: password-protection page above.
- **Fit**: a shared password (no per-person identity), a paid plan, and unconfirmed coverage of functions. Netlify's own guidance separates "site protection" from "app login". Source: https://www.netlify.com/knowledge-base/netlify-auth-site-protection-app-login-or-team-sso/ . It also notes stacking site protection and Identity makes users log in twice.
- **Data/media**: none.

## Comparison table

| Option | Status | Free tier | Endpoint check | Phone sign-in | Two-person lock | Effort | Also covers data/media |
|---|---|---|---|---|---|---|---|
| Netlify Identity | Supported (deprecation reversed Feb 2026) | Unlimited users, on Netlify credit plans | `getUser()` in function | Email+password, OAuth | Invite-only registration | Low (Netlify only) | No (Blobs, Database are separate Netlify products) |
| Clerk | Active | 50K retained users, no passkeys | `authenticateRequest()` | Email code or link, password | Invite-only mode (allowlist is paid) | Low-medium | No |
| Auth0 | Active | 25K MAUs, no MFA | Verify JWT (`iss`, `aud`) | Email/passkey passwordless is Early Access | Disable Sign Ups + admin-created users | Medium | No |
| Supabase Auth | Active | 50K MAUs; project pauses after 1 week idle | Verify JWT via JWKS | Magic link or email code; passkeys experimental | Turn off sign-ups | Low-medium | Yes: Postgres 500 MB + 1 GB files |
| Firebase Auth | Active | 50K MAUs | `verifyIdToken()` | Email link, password | Disable user actions + admin-created | Low-medium | Yes: Firestore + Storage (Blaze caveat) |
| Auth.js | Maintenance mode under Better Auth | Library is free; you host | Library session in your server | Email needs a database; passkey experimental | Custom `signIn` check | High for this stack | No |
| Passkey / email-code, DIY | Standards-based, you own it | Free (+ Resend 3,000/month) | Your signed session | Face ID/Touch ID or typed code | Your own allowlist | Medium | No |
| Shared password + signed cookie | You own it | Free | Verify cookie HMAC | Type or autofill one password | None (one shared identity) | Lowest to build; you own all hardening | No |
| Cloudflare Access | Active | Free, up to 50 users | Verify `Cf-Access-Jwt-Assertion` | Email one-time PIN | Allow policy with two emails | Low; needs domain on Cloudflare | Separate: R2, D1 |
| Netlify password protection | Active | Needs Pro ($20/month) | Not documented for functions | Shared password prompt | None (shared password) | Lowest | No |

## Shortlist (my opinion)

1. **Supabase Auth, if the companion decision picks Supabase for content and media too.** One free project gives auth, a small Postgres database and file storage, and a function verifies callers with a standard JWKS check. Turn off sign-ups, create two users, use email codes. Cost of this choice: the inactivity pause on the free tier, and needing a custom SMTP sender for reliable email.
2. **Cloudflare Access if the site moves to Cloudflare, or Netlify Identity if it stays on Netlify.** Access is the least code (no login UI, no user table, one policy listing two emails) and covers both routes and endpoints; the price is requiring the domain on Cloudflare and one JWT check per endpoint. Netlify Identity is the simplest fit if hosting stays put, but it is Netlify-only and was nearly retired once.

I would not pick Auth.js (maintenance mode, and email sign-in needs a database), Auth0 (more machinery than two users need, and the phone-friendly passwordless path is Early Access), or Netlify password protection (paid, shared password, function coverage unconfirmed). Clerk is a reasonable low-effort alternative if free-tier restrictions (no passkeys, allowlist paid) do not matter. A hand-rolled shared password is acceptable only if the owner and developer accept a single shared identity.

## Open questions

- Netlify Identity: the original deprecation notice and the community thread were not read in full; confirm the status at the time of the decision.
- Whether Netlify's function rate limiting is available on the Free plan was not verified.
- Whether Firebase Authentication supports passkeys was not found in Firebase docs.
- Supabase: what counts as "activity" for the free-tier inactivity pause was not verified.
