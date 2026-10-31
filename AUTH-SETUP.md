# Customer authentication

Implemented pages: `/login`, `/signup`, `/account`, `/forgot-password`, `/auth/confirm`, `/reset-password`. Passwords require 12–128 characters and matching confirmation. Password changes require the current password. Reset links carry a single-use recovery token and do not leave an authenticated recovery session after saving. Customer cookies are separate from the admin cookie; customer signup never writes `admin_members`.

The account APIs are server-side Supabase Auth requests using the publishable key. No service-role key, password or refresh token is exposed in a browser JSON response or saved to localStorage. Access/refresh cookies are HttpOnly with SameSite=Lax; production HTTPS cookies are Secure. Session responses are private/no-store. Refresh uses a POST request and rotates both cookies. Supabase verifies users before any account response. Metadata is only used for displaying a name, never authorization. Local rate limits supplement Supabase's own Auth rate limits; they are not a durable distributed abuse-control system.

## Email delivery gate

`AH_AUTH_EMAIL_READY` defaults to false. Existing verified users can log in. New-account creation, resend and reset-email requests return a clear unavailable response and their form buttons stay disabled. No fake email-success messages are displayed. This is intentional until the owner has a verified email sender; Supabase's default SMTP only supports project-team addresses and is unsuitable for public signup.

To enable email flows later:

1. Connect a custom SMTP service with an authorised sender in Supabase Authentication → Emails → SMTP settings. Use a verified sender/domain and disable email link tracking. Do not put SMTP passwords in Git or frontend variables.
2. In Authentication → Sign In / Providers → Email, keep **Confirm email enabled** and require a minimum password length of 12. Do not auto-confirm public signups.
3. In Authentication → URL Configuration, set Site URL to `https://after-hours-perfumes.netlify.app`. Allow that exact origin and the two callback paths below. Update this when a custom domain is connected.
4. Edit **Confirm signup** email template to use:

```html
<h2>Welcome to After Hours</h2>
<p>Confirm your email to create your personal account.</p>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Verify my email</a></p>
<p>If you did not request an account, ignore this message.</p>
```

5. Edit **Reset password** template to use:

```html
<h2>A fresh beginning</h2>
<p>Follow this link to choose a new password for your After Hours account.</p>
<p><a href="{{ .SiteURL }}/reset-password?token_hash={{ .TokenHash }}&type=recovery">Choose a new password</a></p>
<p>If you did not request a reset, ignore this email. Your password has not changed.</p>
```

6. Set `AH_SITE_URL=https://after-hours-perfumes.netlify.app` and `AH_AUTH_EMAIL_READY=true` in Netlify. Redeploy.
7. Test real delivery, new account confirmation, resend, expiry/reuse, reset and login from a different browser. Do not claim email delivery is verified until these tests pass.

The confirmation screen requires a button click and resets require form submission, so merely fetching the email link does not consume its token. Tokens are removed from the address bar after the page reads them into memory; reopening the original email link is necessary after refreshing a reset form. Redirects never use a caller-supplied external destination.

## Tests

`npm test` includes an isolated mock Auth service for signup, unverified/verified login, separate customer/admin cookies, verification expiry/reuse, recovery proofs, password changes, refresh/logout, CSRF and disabled email delivery. These tests send no real email, create no real accounts and never change a real user's password. Browser testing of page presentation is separate from actual email-delivery testing.
