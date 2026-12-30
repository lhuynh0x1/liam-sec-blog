# Terminal chat backend

A Cloudflare Worker that holds the Anthropic API key and answers questions from the site's terminal. The site is prebuilt files on GitHub Pages, so the key can't live there.

`scripts/build-knowledge.mjs` rebuilds what the assistant knows from `src/content/` on every deploy, leaving out drafts. With the Cloudflare setup below, publishing an article redeploys the Worker too.

## Deploy

1. In the [Claude Console](https://platform.claude.com), create a separate workspace for this site, set a monthly spend limit on it, and create an API key there. The rate limit slows abuse; the spend limit is what caps the bill.
2. In the Cloudflare dashboard, create a Worker from this GitHub repo:
   - Project name: `liam-sec-blog-chat`
   - Root directory: `worker`
   - Deploy command: `npx wrangler deploy`
   - Build watch paths: `worker/*` and `src/content/*` (so article changes redeploy it too)
3. In the Worker's settings, add a **secret** named `ANTHROPIC_API_KEY`.
4. Put the Worker's `https://….workers.dev` URL in `CHAT_API` in `src/config.js` and push.

## Run locally

Needs Node 22.19 or later.

```sh
cd worker
npm install
cat > .dev.vars <<'EOF'
ANTHROPIC_API_KEY=your-key
ALLOWED_ORIGINS=http://localhost:4321
EOF
npm run dev                  # http://localhost:8787

# in another terminal, from the repo root
npm run dev
```

Set `CHAT_API` to `http://localhost:8787` while testing. `.dev.vars` is gitignored.
