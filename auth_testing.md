# Auth-Gated App Testing Playbook

## Step 1: Create a Test Session in PostgreSQL

Use a test account that already exists in the `users` table. Create a session with a unique token:

```sql
INSERT INTO user_sessions (user_id, session_token, expires_at)
SELECT user_id, 'test_session_replace_with_random_value', NOW() + INTERVAL '1 hour'
FROM users
WHERE email = 'test.user@example.com'
RETURNING user_id, session_token, expires_at;
```

The query returns no row if the email does not match an existing user. Do not add a test user to a production database.

## Step 2: Test Backend API

```bash
curl -X GET "https://your-app.com/api/auth/me" \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN"

curl -X GET "https://your-app.com/api/dashboard/overview" \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN"
```

## Step 3: Browser Testing

```javascript
await page.context.add_cookies([{
  name: "session_token",
  value: "YOUR_SESSION_TOKEN",
  domain: "your-app.com",
  path: "/",
  httpOnly: true,
  secure: true,
  sameSite: "None"
}]);
await page.goto("https://your-app.com");
```

## Inspect and Clean Up

Use parameterized queries with Prisma Client when working in application code. For a database console, inspect and remove only the test session you created:

```sql
SELECT user_id, expires_at
FROM user_sessions
WHERE session_token = 'test_session_replace_with_random_value';

DELETE FROM user_sessions
WHERE session_token = 'test_session_replace_with_random_value';
```

## Checklist

- The test account exists in PostgreSQL and is active.
- The session `user_id` matches the account's `user_id`.
- The session has not expired.
- `/api/auth/me` returns the expected user data.
- The browser loads the authenticated dashboard.
