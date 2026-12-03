# Connecting a Next.js (TypeScript) website to the SPA platform

The salon **dashboard** and a **Next.js customer site** are separate apps. They do not share sessions or React state. They share **one tenant’s data** through the platform API.

Staff keep working at `/app/...` on the portal (`http://localhost:5173`). Customers never log into that portal.

```
Next.js site (use port 3001+)     Platform API                 Dashboard
  App Router + TypeScript    →    /api/v1/public/:slug   →     appointments,
                                  PostgreSQL tenant rows        packages, products,
                                                               conversations
```

The Vite React guide is [connect-react-website.md](./connect-react-website.md). This document is the Next.js App Router + TypeScript equivalent.

**Port clash:** the platform API already uses `3000`. Do **not** run Next.js on `3000`. Use `3001` (or another free port).

---

## Choose an integration path

| Path | Use when | Secrets in the browser bundle? |
| --- | --- | --- |
| **Public slug API** | Customer marketing / booking / shop site | No |
| **API client from Route Handlers** | You want Next.js to proxy the platform so the browser never talks to `:3000` | Keep key/secret in **server** env only |
| **API client from a separate backend** | A non-Next server calls the platform | Never `NEXT_PUBLIC_*` |

For a normal salon website, start with the **public slug API**. Next.js can call it from Server Components (no CORS) or from the browser (CORS or rewrites).

---

## Path 1 — Public website

The site is identified by the **tenant slug** in portal Settings, not the salon display name.

### 1. Prepare the tenant in the dashboard

The salon must be `active` or `trial`. Publish what the site should show:

- **Branches** — active and public
- **Services** — active, with name, price, duration, photo
- **Packages** — active and public, with included services ticked
- **Products** — active, if you sell retail

If it is not in the dashboard, Next.js cannot display it.

### 2. Environment variables

`.env.local` in the Next.js app:

```bash
# Public (safe in the browser)
NEXT_PUBLIC_TENANT_SLUG=royalbeautyhub
NEXT_PUBLIC_API_URL=/api/v1

# Server-only: used by next.config rewrites and Server Components
PLATFORM_API_ORIGIN=http://127.0.0.1:3000
```

| Variable | Exposed to the browser? | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_TENANT_SLUG` | Yes | Same slug as the portal |
| `NEXT_PUBLIC_API_URL` | Yes | Prefix the browser uses (`/api/v1` with a rewrite, or the full API origin) |
| `PLATFORM_API_ORIGIN` | **No** | Real API origin for rewrites and server `fetch` |

Restart `next dev` after changing env files.

### 3. Run Next.js on a free port and proxy `/api`

`package.json`:

```json
{
  "scripts": {
    "dev": "next dev --port 3001"
  }
}
```

`next.config.ts` rewrite so the browser can call `/api/v1/...` on the Next origin and Next forwards to the platform:

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    const origin = process.env.PLATFORM_API_ORIGIN || "http://127.0.0.1:3000";
    return [
      {
        source: "/api/:path*",
        destination: `${origin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
```

Keep `NEXT_PUBLIC_API_URL=/api/v1`. Same-origin requests from the browser do not need CORS.

**Alternative:** skip the rewrite and set `NEXT_PUBLIC_API_URL=http://127.0.0.1:3000/api/v1`. In development the API allows `localhost` / `127.0.0.1` on any port. In production you must allow the Next.js origin (see [CORS](#7-cors-and-website-origin)).

### 4. TypeScript types

`src/lib/platform.ts`:

```ts
export type ApiEnvelope<T> = {
  success?: boolean;
  ok?: boolean;
  data?: T;
  error?: { message?: string; code?: string };
};

export type PublicTenant = {
  name: string;
  slug: string;
  logoPath: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  timezone: string | null;
};

export type PublicBranch = {
  branch_id: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  timezone: string | null;
};

export type PublicService = {
  service_id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  duration_minutes: number;
  base_price: number;
  category_name: string | null;
};

export type PublicPackageItem = {
  service_id: string;
  name: string;
  quantity: number;
};

export type PublicPackage = {
  package_id: string;
  name: string;
  package_type: string | null;
  description: string | null;
  image_url: string | null;
  price: number;
  duration_minutes: number | null;
  branch_id: string | null;
  items: PublicPackageItem[];
  includes: string[];
};

export type PublicProduct = {
  product_id: string;
  name: string;
  description: string | null;
  unit_price: number;
};

export type PublicCatalogue = {
  tenant: PublicTenant;
  branches: PublicBranch[];
  services: PublicService[];
  packages: PublicPackage[];
  products: PublicProduct[];
  testimonials: Array<{
    rating_id: string;
    score: number;
    comment: string | null;
    customer_name: string | null;
    created_at: string;
  }>;
};

export type CreateBookingInput = {
  branchId: string;
  serviceId: string;
  staffId?: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm or HH:mm:ss
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  notes?: string;
};
```

### 5. Typed API helper

Works in Server Components, Route Handlers, and Client Components.

```ts
import type { ApiEnvelope, PublicCatalogue } from "./platform";

const API = (process.env.NEXT_PUBLIC_API_URL || "/api/v1").replace(/\/+$/, "");
const SLUG = process.env.NEXT_PUBLIC_TENANT_SLUG || "";

async function unwrap<T>(res: Response): Promise<T> {
  const json = (await res.json()) as ApiEnvelope<T>;
  if (!res.ok || json.ok === false || json.success === false) {
    throw new Error(json.error?.message || `Request failed (${res.status})`);
  }
  if (json.data === undefined) {
    throw new Error("Empty API response");
  }
  return json.data;
}

export async function getCatalogue(): Promise<PublicCatalogue> {
  const res = await fetch(
    `${API}/public/catalogue/${encodeURIComponent(SLUG)}`,
    { next: { revalidate: 60 } },
  );
  return unwrap<PublicCatalogue>(res);
}
```

On the **server**, you can also call the platform origin directly so ISR/SSR does not depend on the rewrite:

```ts
const SERVER_API = `${process.env.PLATFORM_API_ORIGIN || "http://127.0.0.1:3000"}/api/v1`;
```

Use `SERVER_API` only in files that never run in the browser (no `"use client"`).

Do **not** send owner/staff JWTs. Public routes do not use `Authorization`.

### 6. Public endpoints

Replace `:slug` with `NEXT_PUBLIC_TENANT_SLUG`.

| Website need | Method | Path |
| --- | --- | --- |
| Catalogue (services, packages, products, branches, branding) | `GET` | `/api/v1/public/catalogue/:slug` |
| Open slots | `GET` | `/api/v1/public/availability/:slug?branchId=&serviceId=&date=` |
| Create a booking | `POST` | `/api/v1/public/bookings/:slug` |
| Track a booking | `POST` | `/api/v1/public/bookings/:slug/lookup` |
| Start chat | `POST` | `/api/v1/public/chat/:slug/session` |
| Send chat message | `POST` | `/api/v1/public/chat/:slug/messages` |
| Chat history | `GET` | `/api/v1/public/chat/:slug/messages` |

Bookings created here appear under **Appointments** in the dashboard.

Map fields in the UI:

- `package_id` / `service_id` / `product_id` → your `id`
- `image_url` → cover image
- `items[].name` or `includes` on a package → ticked services (not the description)
- `base_price` / `unit_price` / `price` → price
- `duration_minutes` → duration

**Server Component (catalogue list):**

```tsx
import { getCatalogue } from "@/lib/api";

export default async function ServicesPage() {
  const catalogue = await getCatalogue();
  return (
    <ul>
      {catalogue.services.map((service) => (
        <li key={service.service_id}>{service.name}</li>
      ))}
    </ul>
  );
}
```

**Client Component (booking form):** mark `"use client"`, then `POST` JSON `{ branchId, serviceId, scheduledDate, scheduledTime, customerName, customerPhone }`.

### 7. CORS and website origin

Owner portal: **Settings → Public website origin**.

Examples:

- `http://localhost:3001`
- `https://www.thesalon.com`

That stores `website_origin` for CORS (especially browser chat).

Optional API env `CORS_ALLOWED_ORIGINS` (comma-separated). After changing `server/.env`, restart `npm start` in `server`.

If the browser only talks to Next.js (`/api` rewrite or Route Handlers), CORS on the platform matters less for catalogue/booking, but **chat and the embed widget** still need the Next origin saved.

### 8. Website chat (Ask Royal)

1. Settings → enable **Website chat**.
2. Save origin `http://localhost:3001` (or the production HTTPS origin).
3. Load the widget from a Client Component or `app/layout.tsx` with `next/script`:

```tsx
import Script from "next/script";

export function AskRoyalWidget() {
  return (
    <Script
      src="http://localhost:5173/spa-chat-widget.js"
      data-slug={process.env.NEXT_PUBLIC_TENANT_SLUG}
      data-api="http://127.0.0.1:3000/api/v1"
      strategy="afterInteractive"
    />
  );
}
```

In production, `src` is the portal URL that serves `spa-chat-widget.js`, and `data-api` is `https://api.example.com/api/v1`. Threads show under **Conversations**.

### 9. Production

1. Host Next.js on HTTPS (`next start` or Vercel).
2. Host the platform API on public HTTPS.
3. Set `PLATFORM_API_ORIGIN=https://api.example.com`.
4. Keep `NEXT_PUBLIC_API_URL=/api/v1` if rewrites stay in place, or point it at the public API.
5. Settings → website origin = `https://www.thesalon.com` (scheme + host, no path).
6. Point the chat widget at the HTTPS portal and API.

---

## Path 2 — Next.js Route Handlers as a BFF

Use this if you do not want the browser to call the platform at all, or you later attach an **API client** secret.

`app/api/catalogue/route.ts`:

```ts
import { NextResponse } from "next/server";

const ORIGIN = process.env.PLATFORM_API_ORIGIN || "http://127.0.0.1:3000";
const SLUG = process.env.NEXT_PUBLIC_TENANT_SLUG || "";

export async function GET() {
  const res = await fetch(
    `${ORIGIN}/api/v1/public/catalogue/${encodeURIComponent(SLUG)}`,
    { next: { revalidate: 60 } },
  );
  const json = await res.json();
  return NextResponse.json(json, { status: res.status });
}
```

The React tree then fetches `/api/catalogue` on the **Next** origin.

If you switch this handler to a **tenant API client**, store `PLATFORM_CLIENT_KEY` and `PLATFORM_CLIENT_SECRET` in `.env.local` **without** the `NEXT_PUBLIC_` prefix. Send `Authorization: Basic` (base64 of `key:secret`) or `X-Client-Key` / `X-Client-Secret` from the Route Handler only.

Create the client under platform admin → **API clients**. Scopes: `services:read`, `branches:read`, `booking:create`, `booking:read`, `products:read` as needed.

A simple marketing/booking site does **not** need API client credentials.

---

## Pages Router

Same env, rewrites, and endpoints. Put `getCatalogue()` in `getServerSideProps` / `getStaticProps` instead of a Server Component. Keep booking forms as client pages.

---

## What not to do

- Do not run Next.js on port **3000** while the platform API is on 3000.
- Do not iframe `/app/products` or reuse the owner session on the public site.
- Do not put dashboard JWTs or API client secrets in `NEXT_PUBLIC_*`.
- Do not assume Next.js and the Vite portal share React state; they only share PostgreSQL data via the API.
- If the site is a **different business**, create a **new tenant** (new slug).

---

## Local checklist

- [ ] Tenant exists (`active` or `trial`); you know the slug.
- [ ] Services / packages / products / public branches are saved in the dashboard.
- [ ] Next.js `.env.local` has `NEXT_PUBLIC_TENANT_SLUG`, `NEXT_PUBLIC_API_URL`, `PLATFORM_API_ORIGIN`.
- [ ] `next dev` uses a port other than `3000` (for example `3001`).
- [ ] Rewrites send `/api/*` to `http://127.0.0.1:3000`, **or** CORS allows `http://localhost:3001`.
- [ ] `GET /api/v1/public/catalogue/{slug}` returns that salon’s rows.
- [ ] Settings → **Public website origin** is `http://localhost:3001`.
- [ ] A test booking appears under **Appointments**.
- [ ] (Optional) Website chat on; widget loads; thread in **Conversations**.
- [ ] Platform API restarted after any `server/.env` change.

---

## Local ports

| App | Typical URL | Role |
| --- | --- | --- |
| Owner / manager portal | `http://localhost:5173` | Dashboard |
| Platform API | `http://127.0.0.1:3000` | Source of truth |
| Next.js customer site | `http://localhost:3001` | Public website |

Use a new tenant slug only if this Next.js app is a different salon.
