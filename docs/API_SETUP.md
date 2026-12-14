# Credentials and configuration

No secrets are committed. Put values in `.env.local` (development) or the Vercel project's environment variables.

| Variable | Where to get it | Exposure |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → Data API | browser |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys → publishable (`sb_publishable_…`) | browser |
| `SUPABASE_SECRET_KEY` | Same page → secret key (`sb_secret_…`) | **server only** |
| `OFFSCRIPT_OWNER_EMAIL` | Your email; the only one allowed to create the workspace | server |
| `OFFSCRIPT_APP_URL` | Deployment URL, e.g. `https://offscript.vercel.app` | server |
| `AI_GATEWAY_API_KEY` | Vercel dashboard → AI Gateway → API Keys. **Set a monthly budget on the key ($5 to stay within the free credit).** | **server only** |

On Vercel, AI Gateway can authenticate with the project's OIDC token instead of a key; the app detects `VERCEL_OIDC_TOKEN`.

## Free tier, plainly
Every Vercel team gets $5 of AI Gateway credit each month, usable on a subset of models with lower rate limits. Buying Gateway credits moves the team to the paid tier and ends the monthly free credit. OFFSCRIPT keeps paid usage off unless the owner confirms it in Settings, caps monthly spend at the lower of the limit and the free allowance, and learns which models are outside the free tier from the Gateway's 403 responses.

## Supabase Auth settings
- Authentication → Sign In / Providers → Email: enabled. **Allow new users to sign up: off.** (Accounts are created server-side by bootstrap and invitations.)
- URL configuration: Site URL = `OFFSCRIPT_APP_URL`; add `${OFFSCRIPT_APP_URL}/auth/callback` to redirect URLs.
