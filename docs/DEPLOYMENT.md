# Deployment

Deployment is a decision that needs the owner's approval. Nothing here has been deployed.

1. **Supabase**: create a project (your free org currently has 2 active projects, the free limit, so pause one or upgrade). Apply both migrations. Turn off public sign-ups and set the URLs (API_SETUP.md). Check Advisors → Security.
2. **AI Gateway**: create a key with a $5 monthly budget.
3. **Vercel**: import the GitHub repo. Framework: Next.js. Add the environment variables from `.env.example`. Deploy.
4. Open `/setup` on the deployment, create the workspace with the owner email, then sign in.
5. In Settings → Models, accept data terms for the providers you're comfortable with (the workspace is confidential by default, so nothing runs until at least one is accepted), then **Check prices and availability**.
6. Invite teammates from Settings → Team.

Route handlers set `maxDuration = 300` for `advance` and `generate`; confirm your Vercel plan allows that duration, or lower it.

## Installing the app
- Android / Chrome / Edge desktop: install from the address-bar icon or menu → Install app.
- iOS / iPadOS: Safari → Share → Add to Home Screen.
- macOS Safari: File → Add to Dock.
Behaviour is a web app on every platform; it doesn't claim native features (background sync, push) it doesn't have.
