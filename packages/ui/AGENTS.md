# UI Package — Codex Instructions

## Stack

- React 18.3 + TypeScript 5.7 + Vite 6
- Tailwind CSS 4 (uses `@theme` directive, NOT `tailwind.config.js`)
- State: Zustand 5 (`useAuthStore`, `useTenantStore`)
- Routing: React Router 7 (lazy-loaded pages)
- UI primitives: Radix UI + shadcn/ui components in `src/components/ui/`
- Charts: Recharts 2.15
- Icons: lucide-react
- Forms: React Hook Form + Zod

## File Organization

```
src/
  api/client.ts       — Typed API client (auto-attaches Bearer token)
  components/
    layout/           — Shell, Header, Sidebar
    chat/             — AdminChatWidget
    ui/               — shadcn primitives (Button, Card, Dialog, etc.)
  pages/              — Route pages (Dashboard, Conversations, etc.)
  stores/             — Zustand stores
  lib/types.ts        — Shared TypeScript types
```

## Component Pattern

```tsx
// One-line description
export function MyComponent({ prop }: { prop: string }) {
  return <div className="...">{prop}</div>;
}
```

## API Client Usage

```typescript
import { api } from "@/api/client";
const stats = await api.getDashboardStats(tenantId);
```

## Styling Rules

- Use Tailwind utility classes, NOT inline styles
- Use `cn()` helper from `src/lib/utils.ts` for conditional classes
- Responsive: mobile-first (`sm:`, `md:`, `lg:` breakpoints)
- Dark mode: NOT implemented, don't add it

## Domain Context

- DomainType is `"hotel"` only — no other domains exist
- Tenant dashboard (T2) — used by hotel owners to manage their business
- Test tenant: `ten_hotel_01` (Savanna Hotel, Nairobi)

## Authentication & Routing

- Landing page at `/` is the public homepage (unauthenticated)
- Login page at `/login` — only hotel owner credentials (NO platform admin)
- Demo credential: `admin@savannahotel.test` (Hotel Owner role)
- Platform admin login (`admin@concierge.co`) is **NOT** available in the UI app — admin access is via the separate `packages/admin` Next.js app
- Logout navigates to `/` (landing page), NOT `/login`
- Shell redirects unauthenticated users to `/` (landing page)
- Login page has a "Back to homepage" link to `/`

## Deployment

- UI is deployed to Netlify via GitHub Actions CI (`nwtgck/actions-netlify`)
- Netlify auto-build is **disabled** — CI handles building and deploying `packages/ui/dist/`
- SPA routing: `public/_redirects` file (`/* /index.html 200`) handles client-side routes
- Root `netlify.toml` exists as fallback if Netlify builds from repo directly
- The admin panel (`packages/admin`) deploys to a **separate** Netlify site

## Verification

After ANY change in this package, run:

```bash
npx prettier --write <changed-files>    # MUST pass — CI rejects unformatted code
npm run typecheck --workspace=@concierge/ui
```

Must exit 0 before committing.
