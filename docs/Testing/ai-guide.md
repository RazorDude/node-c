# AI Guide - Testing

Checklists for working on the e2e suite. See [End-to-end tests](./e2e.md) for the setup, the file layout and the seeded users.

## Before writing a test

1. Find the file it belongs to - files are numbered by flow (admin CRUD in 01-07, non-admin users in 08, no-access checks in 09). A new flow gets the next number.
2. Check what earlier files did to the data you need (creates in 02/04, updates in 06, soft deletes in 07). The login logs are deleted in 07 and 08: 07 soft-deletes some of the admin's logs and erases the support user's logs, and 08 soft-deletes all of user 0's logs. Compare with the admin's result for the same query rather than hardcoding values.
3. Use the helpers in `common/e2e.common.ts` and the types in `common/e2e.common.definitions.ts`.
4. No `expect` inside conditionals - check the individual properties of the affected items.

## When a test fails

1. Read `logs/app_logs_<NODE_ENV>.txt` - access control, authentication and data errors are all logged there.
2. Empty-body 401: the token or the route (see [Authentication](../Security/authentication.md)).
3. 403: find the error code in the log and walk the user's permissions in id order (see [Access Control](../Security/access-control.md)).
4. Passes alone, fails in the full run (or the other way round): shared data changed by an earlier file.
5. A seed or migration change has no effect: rebuild `apps/test`.
6. A user's role or relation change isn't visible: their token's user is from login time, and logging in again in the same run may still return the cached user.

## Coverage

`npm run test` collects V8 coverage from the running apps and the startup variant scripts into `coverage/results-data`. `npm run test:report-coverage` prints the text report, writes the HTML one to `coverage/report` and exits with an error when statements are below 99.62%, branches below 98.42%, functions below 99.59% or lines below 99.62%. Migrations, seeds and a few generated or CLI files are excluded.

When adding code to the framework, add the e2e cases that reach it in the same change:

1. A path that needs a config the running apps can't have (a missing setting, a broken auth service config) gets a test-app service or route with that config, like the `oauth2No*` services of the SSO app and the `userLocal*` consumers of the federated API. A path that only a wrong answer of another app reaches gets an auth mock route that gives that answer, like `PUT /nodeC/users/tokens`, which renews tokens without returning them, for the `userLocalRenewalWithoutTokens` consumer.
2. A path that only runs at startup, or without a server, gets a variant in one of the `apps/test/test/e2e/scripts` scripts and a case in `00.general.e2e.spec.ts`. The script must exit on its own, or no coverage is written.
3. A path that depends on a token's expiry or content gets a forged token (`signTestToken`).
4. Find the uncovered branches in the HTML report: `missing-if-branch` and `cbranch-no` mark them.
