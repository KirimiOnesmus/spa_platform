# Connecting a React website to the SPA platform

The salon **dashboard** (owner portal) and a **customer website** are separate React apps. They do not share React state, sessions, or a Vite port. They share **one tenant’s data** through the platform API.

Staff keep working at `/app/...` on the portal. Customers never log into that portal.

```
React website (any port)          Platform API                 Dashboard
  catalogue, book, chat    →      /api/v1/public/:slug   →     appointments,
                                  PostgreSQL tenant rows        packages, products,
                                                               conversations
```

Royal Beauty Hub is the working example: site on `http://localhost:5174`, API on `http://127.0.0.1:3000`, tenant slug `royalbeautyhub`, portal on `http://localhost:5173`.

For a **Next.js + TypeScript** site, see [connect-nextjs-website.md](./connect-nextjs-website.md).

---

## Choose an integration path

| Path | Use when | Secrets in the React app? |
| --- | --- | --- |
| **Public slug API** | Customer-facing marketing / booking / shop site | No |
| **API client** | A **backend** that must call the API with credentials | Never put these in Vite `VITE_*` |

For a normal React salon website, use the **public slug API**.

---

## Path 1 — Public website

The site is identified by the **tenant slug** (Settings in the dashboard), not by the salon display name.

### 1. Prepare the tenant in the dashboard

The salon must exist and be `active` or `trial`. Whatever the website should show must be saved and marked public/active:

- **Branches** — active and public
- **Services** — active, with name, price, duration, photo
- **Packages** — active and public, with included services ticked
- **Products** — active, if the shop sells retail items

If it is not in the dashboard, the website cannot display it.

### 2. Environment variables on the website

In the React app `.env` (Vite):

```bash
VITE_API_URL=/api/v1
VITE_TENANT_SLUG=royalbeautyhub
```

- `VITE_API_URL` is the API prefix **without** a trailing slash.
- `VITE_TENANT_SLUG` must match the tenant slug in the portal.
- Restart the Vite dev server after changing env files.

### 3. Reach the API from another port

Browsers treat `localhost:5173` and `localhost:5174` as different origins.

**Option A — Vite proxy (recommended in development)**

The website calls `/api/...` on its own origin. Vite forwards to the API.

```js
// vite.config.js
export default defineConfig({
  server: {
    port: 5174, // this website's port
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3000",
        changeOrigin: true,
      },
    },
  },
});
```

Keep `VITE_API_URL=/api/v1`. No extra CORS setup for local proxy traffic.

**Option B — Call the API origin directly**

```bash
VITE_API_URL=http://127.0.0.1:3000/api/v1
```

In **development**, the API already allows `localhost` and `127.0.0.1` on any port. In **production**, you must allow the real site origin (see [CORS and website origin](#6-cors-and-website-origin)).

### 4. HTTP client

Use `fetch` or axios. Envelope shape is `{ success, data, error? }`. Read `data`.

Do **not** send owner/staff JWTs. Public routes do not use `Authorization`.

Example:

```js
const API = import.meta.env.VITE_API_URL || "/api/v1";
const SLUG = import.meta.env.VITE_TENANT_SLUG;

export async function getCatalogue() {
  const res = await fetch(`${API}/public/catalogue/${encodeURIComponent(SLUG)}`);
  const json = await res.json();
  if (!res.ok || json?.ok === false) {
    throw new Error(json?.error?.message || "Catalogue failed");
  }
  return json.data;
}
```

### 5. Public endpoints

Replace `:slug` with `VITE_TENANT_SLUG`.

| Website need | Method | Path |
| --- | --- | --- |
| Services, packages, products, branches, tenant branding | `GET` | `/api/v1/public/catalogue/:slug` |
| Open slots | `GET` | `/api/v1/public/availability/:slug?branchId=&serviceId=&date=` |
| Create a booking | `POST` | `/api/v1/public/bookings/:slug` |
| Track a booking | `POST` | `/api/v1/public/bookings/:slug/lookup` |
| Start chat | `POST` | `/api/v1/public/chat/:slug/session` |
| Send chat message | `POST` | `/api/v1/public/chat/:slug/messages` |
| Chat history | `GET` | `/api/v1/public/chat/:slug/messages` |

A booking created from the website is a normal **appointment** in the dashboard. Packages and products added in the portal appear on the next catalogue fetch.

Map API fields to your UI, for example:

- `package_id` / `service_id` / `product_id` → your `id`
- `image_url` → cover image
- `items[].name` on a package → included services (not the description)
- `base_price` / `unit_price` / `price` → display price
- `duration_minutes` → duration

### 6. CORS and website origin

In the owner portal: **Settings → Public website origin**.

Examples:

- `http://localhost:5174`
- `https://www.thesalon.com`

That stores tenant setting `website_origin` and is used for CORS (especially browser chat).

Optionally set API env `CORS_ALLOWED_ORIGINS` to a comma-separated list of origins. After changing `server/.env`, restart `npm start` in `server` (`node server.js` does not hot-reload).

### 7. Website chat (Ask Royal)

1. Settings → enable **Website chat**.
2. Save the public website origin.
3. Embed the widget on the React site (or a static HTML shell):

```html
<script
  src="http://localhost:5173/spa-chat-widget.js"
  data-slug="royalbeautyhub"
  data-api="http://127.0.0.1:3000/api/v1"
  async
></script>
```

In production, `src` is the portal origin that serves `spa-chat-widget.js`, and `data-api` is the public HTTPS API base (`https://api.example.com/api/v1`).

Chat threads appear under **Conversations** in the dashboard.

### 8. Production

The Vite `/api` proxy to port 3000 **does not exist** after you deploy the salon website. If `VITE_API_URL` stays `/api/v1`, the browser calls `https://your-salon-site/.../api/v1/public/catalogue/...` on the **website** host and you get **404**.

1. Host the React site on HTTPS.
2. Host the API on a public HTTPS URL (Render).
3. In the **website** host’s build env (Netlify / Vercel), set the **full** API prefix and rebuild:

   ```bash
   VITE_API_URL=https://YOUR-API.onrender.com/api/v1
   VITE_TENANT_SLUG=royalbeautyhub
   VITE_USE_MOCK=false
   ```

   Vite bakes `VITE_*` at **build** time. Changing env without a new deploy does nothing.
4. Confirm the tenant slug exists on the **hosted** database (`active` or `trial`). A missing slug is also HTTP 404 (`Salon not found`).
5. Set API `CORS_ALLOWED_ORIGINS` to include the salon site origin, and Owner Settings → **Public website origin** to `https://www.thesalon.com` (scheme + host, no path).
6. Point the chat widget `data-api` and script `src` at those HTTPS URLs.

Quick check: open the site, DevTools → Network, and look at the catalogue request. It must go to `https://YOUR-API.onrender.com/api/v1/public/catalogue/{slug}`, not to the salon website origin.

---

## Path 2 — API client (server to server)

Use this when **another backend** must read catalogue or create bookings with credentials. Do not put the client secret in a public React bundle.

1. Sign in as platform admin.
2. Open **API clients** → create a client for that tenant.
3. **Allowed origins** = the caller’s browser origin if it will call from a browser; a server-only caller may not send `Origin`.
4. Grant only the scopes needed:

   - `public:config`
   - `services:read`
   - `branches:read`
   - `booking:create`
   - `booking:read`
   - `products:read`
   - `customers:read`

5. Copy the **client key** and **client secret** once. Store them on the server.
6. Authenticate with either:

   - `Authorization: Basic` base64 of `key:secret`
   - headers `X-Client-Key` and `X-Client-Secret`

A customer marketing site does **not** need this path.

---

## What not to do

- Do not iframe `/app/products` or share the owner session with the public site.
- Do not put dashboard JWTs or API client secrets in `VITE_*` variables.
- Do not assume two Vite ports share React state; they only share PostgreSQL data via the API.
- If the second site is a **different business**, create a **new tenant** with its own slug. One slug is one salon.

---

## Local checklist

- [ ] Tenant exists (`active` or `trial`) and you know the slug.
- [ ] Services / packages / products / public branches are saved in the dashboard.
- [ ] Website `.env` has `VITE_TENANT_SLUG` and `VITE_API_URL`.
- [ ] Vite proxies `/api` to `http://127.0.0.1:3000`, **or** CORS allows the site origin.
- [ ] `GET /api/v1/public/catalogue/{slug}` returns that salon’s rows.
- [ ] Settings → **Public website origin** matches the site (`http://localhost:PORT`).
- [ ] A test booking from the website appears under **Appointments**.
- [ ] (Optional) Website chat enabled; widget or chat API works; thread shows in **Conversations**.
- [ ] API process restarted after any `server/.env` change.

---

## Local ports (current Royal Beauty setup)

| App | Typical URL | Role |
| --- | --- | --- |
| Owner / manager portal | `http://localhost:5173` | Dashboard |
| Platform API | `http://127.0.0.1:3000` | Source of truth |
| Customer React site | `http://localhost:5174` (or another free port) | Public website |

To add **another** React site on a new port, repeat Path 1 with that origin in Settings and a matching Vite `server.port` + proxy (or direct `VITE_API_URL`). Use a new tenant slug only if it is a different salon.
