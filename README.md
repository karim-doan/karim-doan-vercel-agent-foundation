# Ship It Shop — Vercel Agent Foundations Certification

A Next.js e-commerce app used as the hands-on project for the [Vercel Agent Foundations Certification](https://ship-sf-agent-foundations-docs.vercel.app/docs). The storefront brand is **Ship It Shop**; the backend it talks to is the Vercel Swag Store API.

The repo contains the storefront from the starter plus two agents:

| Agent | Surface | What it does | Tools |
| --- | --- | --- | --- |
| Shopping | Storefront chat (robot icon in the header) | Finds products, shows details, files returns | `searchProducts`, `getAllCategories`, `getProductDetails`, `returnOrder` |
| Store admin | `/admin` (behind the admin login) | Investigates support, returns, inventory and sales | `getSupportTickets`, `getReturnsHistory`, `getInventoryStock`, `getSalesAnalytics`, catalog tools, `bash`, `saveMemory` |

## Architecture

- **Separate agents.** Each has its own route, workflow (`lib/workflows/`), instructions and tool set. They share only the read-only catalog tools. `/api/admin/*` checks the admin cookie in every handler.
- **Durable runs.** Both chats run a `WorkflowAgent` inside a Vercel Workflow, and every tool is a step, so transient API failures retry and a dropped stream can be replayed. The shopping chat also resumes after a page refresh. `instrumentation.ts` makes the local engine pick up unfinished runs after a server restart, and only the last 60 messages of a chat are sent to the model.
- **Returns.** `returnOrder` starts a separate background workflow: notify, pre-authorize, file and await the decision are separate steps, so a retry does not repeat completed ones. Runs are deduplicated per order. The store API has no idempotency key, so a lost response from the filing call could still file twice.
- **Sandbox.** Admin commands run in one persistent Vercel Sandbox with no network access. Back-office tools save their full results there as JSON, so the model computes from the data instead of retyping numbers.
- **Memory.** A `memory.md` file in the same sandbox. The workflow reads it before the agent runs; `saveMemory` appends to it.
- **Limits.** The admin chat keeps its conversation until the page is reloaded. The admin login is the starter's demo-grade gate, and all admin users share one memory file and sandbox, as do local and deployed environments of one project.

## Tech stack

- **Next.js 16** (App Router) with **React 19**
- **TypeScript** (`strict`), `@/*` path alias → project root
- **Tailwind CSS v4** + **shadcn/ui** (new-york style); `lucide-react` icons
- **AI SDK 7** (`ai`, `@ai-sdk/react`, `@ai-sdk/workflow`), **Vercel Workflows** (`workflow`), and **Vercel Sandbox** (`@vercel/sandbox`) for the agents
- **pnpm >= 11** (see `package.json` and `pnpm-lock.yaml`)

## Getting started

Prerequisites: Node.js 22+ (Node.js 24+ if continuing to the Eve chapters) and [pnpm](https://pnpm.io) >= 11.

```bash
pnpm install
cp .env.example .env.local   # then fill in BYPASS_SECRET
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

The storefront only needs `BYPASS_SECRET` to run. The agents also need a Vercel project: link the project with `vercel link && vercel env pull` (uses Vercel OIDC for AI Gateway and Sandbox; the local token expires after 12 hours). `AI_GATEWAY_API_KEY` can replace OIDC for model calls only. AI Gateway requires a credit card on the Vercel team, even for free credit.

Both agents use `deepseek/deepseek-v4.1-flash-1214` (`lib/models.ts`), which works on the Gateway free tier. That tier excludes some models, including Claude, and limits others to a few requests per minute, which is too low for a tool-using chat.

## Trying the agents

- Shopping: "Show me hoodies", then "I'd like to return order 11111". Orders `11111`-`33333` are returnable; `44444` and `55555` are refused.
- Admin: sign in at `/admin` with the password from the assignment brief, then ask "Which products have the highest return rates?" or "Which top sellers are low on stock?". To check memory, state a preference, start a new chat and ask what it remembers.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `BYPASS_SECRET` | Yes | Vercel deployment-protection bypass secret. Sent as the `x-vercel-protection-bypass` header (and query param) on every Swag Store API call. Server-only — never give it a `NEXT_PUBLIC_` prefix. |
| `API_BASE_URL` | No | Override the backend API base URL. Defaults to `https://vercel-agentic-swag-store-api.vercel.app/api`. |
| `VERCEL_OIDC_TOKEN` | For agents | Authenticates AI Gateway and Sandbox. Added by `vercel env pull`; set automatically on Vercel. |
| `AI_GATEWAY_API_KEY` | Optional (local) | Vercel AI Gateway API key. Not needed when linked to a Vercel project via `vercel link` / OIDC. |
| `NEXT_PUBLIC_SITE_URL` | No | Public site URL used for metadata. Defaults to `http://localhost:3000`. |

`.env.local` is gitignored; `.env.example` is the redacted template.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the dev server on http://localhost:3000 |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |

There is no test framework configured.

## Project structure

```
app/
  (store)/                 # storefront route group
    page.tsx               # / — home (force-static, revalidate 60)
    search/                # /search — dynamic, reads ?q & ?category
    products/[param]/      # /products/:idOrSlug — SSG product detail
  admin/                   # /admin dashboard + /admin/login (demo auth)
  api/
    chat/                  # shopping chat + stream resume
    admin/chat/            # admin chat + stream resume (auth required)
  layout.tsx               # synchronous root layout (keeps routes statically renderable)
lib/
  api.ts                   # typed fetch wrapper for the Swag Store API (server-only)
  types.ts                 # shared API/domain types
  format.ts                # formatPrice() — API prices are integer cents
  cart-token.ts            # httpOnly cart_token cookie helpers
  cart-actions.ts          # 'use server' cart mutations (revalidateTag('cart'))
  admin-auth.ts            # demo admin auth constants
  admin-actions.ts         # 'use server' admin login/logout
  agent.ts, tools.ts       # shopping instructions and tools
  admin-agent.ts, admin-sandbox.ts                   # admin agent instructions, sandbox + memory
  admin-tools.ts                                     # admin tool set: catalog, data and workspace tools
  admin-data-tools.ts, admin-dataset.ts              # read-only back-office tools and their data files
  admin-workspace-tools.ts                           # sandbox bash and saved memory
  chat-*.ts                # request validation and streaming shared by both chats
  models.ts                # AI Gateway model ids
  workflows/               # chat, admin chat and return flows
components/
  cart-*.tsx               # cart provider, button, and sheet (client)
  agent-chat.tsx, admin-agent-chat.tsx, ai-elements/   # chat UI
  shopping/, admin/, chat/ # tool result components
  header, footer, product-*, promo-banner, category-showcase, ...
```

## How it works

### Storefront & data layer

`lib/api.ts` is a typed `fetch` wrapper that talks to the live Swag Store API and injects the `BYPASS_SECRET`. It's server-only by convention. Read endpoints use ISR (`next: { revalidate: 300, tags: [...] }`); stock checks and all cart endpoints use `cache: 'no-store'`. Cart mutations run as Server Actions and call `revalidateTag('cart')`.

The cart UUID issued by the API is stored in an `httpOnly` `cart_token` cookie (`lib/cart-token.ts`). `components/cart-provider.tsx` hydrates the cart on the client at mount and uses `useOptimistic` for snappy updates, so the root layout can stay synchronous and routes can render statically.

Render modes: `/` is **static** (`force-static`, `revalidate = 60`), `/products/[param]` is **SSG** (`generateStaticParams` + `generateMetadata`), and `/search` is **dynamic** (it reads `searchParams`).

### Admin

`/admin` is gated behind `/admin/login` with a simple demo cookie set by `lib/admin-actions.ts`. The dashboard hosts the admin agent chat UI, which posts to `/api/admin/chat`. The route rejects requests without the admin cookie.

## Deployment

Deploys to [Vercel](https://vercel.com). In the project's environment variables set `BYPASS_SECRET` (and `AI_GATEWAY_API_KEY` if you are using a provided key instead of Vercel OIDC). `images.remotePatterns` in `next.config.mjs` is whitelisted for the Vercel Blob hosts the API serves product images from — add hostnames there if the API starts returning images from a new domain.
