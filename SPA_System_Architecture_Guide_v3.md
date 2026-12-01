# SPA System — Multi-Tenant Management Platform
## Final Architecture & Project Guide v3

> **Status: Final architecture direction**
>
> SPA System is the first tenant/business on a **multi-tenant backend platform**. The platform supports multiple independent beauty businesses, each with multiple branches and optional custom frontends. Customers have a **global identity** across the platform, but every business maintains a private tenant-specific customer relationship. There is **no full customer portal/dashboard**. Customer self-service uses public pages, secure links, WhatsApp and Email.

---

## 1. Executive Summary

The system is no longer designed as a single-business backend. It is designed as a **multi-tenant business-management platform** that can power SPA System and future beauty businesses from one API/backend.

The core architecture is:

```text
                         PLATFORM
                            │
                     SYSTEM ADMIN
                            │
             ┌──────────────┼──────────────┐
             │              │              │
          TENANT A       TENANT B       TENANT C
       SPA System     Glam Beauty     Beauty Spa
             │              │              │
        ┌────┼────┐     ┌───┼────┐     ┌───┼────┐
        ▼    ▼    ▼     ▼   ▼    ▼     ▼   ▼    ▼
     Branch Branch Branch Branch...  Branch...
```

Each tenant can have:

- One or many branches.
- Its own staff and managers.
- Its own services and packages.
- Its own products and business configuration.
- Its own customers/tenant-customer relationships.
- Its own appointments, orders, payments, ratings and analytics.
- Its own WhatsApp/Email communication configuration where supported.
- Its own frontend, including a custom design and eventually a custom domain.

The backend remains shared, but **tenant data is isolated at the API, service and database-query layers**.

---

## 2. Final Architecture Principles

### 2.1 Multi-tenancy is a first-class feature

Every business-owned record must be traceable to a `tenant_id`. The backend must determine tenant context from authenticated credentials, API keys, domain mapping or another trusted resolver. The frontend must never be trusted to choose a tenant by simply sending an arbitrary `tenant_id`.

### 2.2 Tenant and branch are different concepts

A tenant is the business. A branch is a physical operating location belonging to that business.

```text
Tenant
├── Branch A
├── Branch B
└── Branch C
```

The same backend can therefore support:

```text
SPA System
├── Nairobi
├── Thika
└── Westlands

Glam Beauty
├── CBD
└── Karen
```

### 2.3 Global customer identity + tenant-specific relationship

A customer exists once at platform level but can have separate relationships with many tenants.

```text
Customer Identity: Jane Doe
        │
        ├── Tenant Customer → SPA System
        │      ├── appointments
        │      ├── orders
        │      └── reviews
        │
        └── Tenant Customer → Glam Beauty
               ├── appointments
               ├── orders
               └── reviews
```

This prevents duplicate identities while keeping each business's data private.

### 2.4 No full customer portal

The customer remains a real CRM/customer record. Only the permanent dashboard is removed.

Customer actions are handled through:

- Public booking.
- Public shop and checkout.
- Secure booking tracking.
- Secure order tracking.
- Secure package inquiry status.
- WhatsApp.
- Email.
- Secure service rating pages.
- Product barcode/code verification and rating.

### 2.5 System Admin controls platform infrastructure

System Admin is above tenant owners and is responsible for platform-wide technical administration, including **setting up payment infrastructure for tenants**. Payment credentials and secrets never belong in the public frontend and are never exposed to tenant users.

### 2.6 PostgreSQL is the source of truth

PostgreSQL remains the primary database. MongoDB is retained only as an emergency fallback/write-ahead journal if that strategy is kept during implementation.

---

## 3. User Roles & Scope

| Role | Scope | Main responsibility |
|---|---|---|
| **System Admin** | Platform-wide | Tenants, payment infrastructure, technical configuration, security, audit, platform health |
| **Owner** | Entire tenant | Full business control across all tenant branches |
| **Manager** | Assigned branch(es) | Branch operations, staff, appointments, fulfilment and stock workflows allowed by policy |
| **Dispatch Officer** | Tenant-wide transfer workflow | Moves stock between warehouse/production and branches |
| **Staff** | Assigned branch(es)/schedule | Performs assigned appointments and operational tasks |
| **Customer** | Own identity + own tenant relationships | Books, buys, receives notifications, tracks, verifies products and reviews |

### System Admin

System Admin can:

- Create, activate, suspend and manage tenants.
- Create/suspend tenant Owner accounts.
- Configure tenant payment accounts and payment-provider integrations.
- Configure platform-level payment providers and webhook credentials.
- Manage feature flags and platform settings.
- View platform-wide audit logs.
- Monitor databases, queues, backups and webhooks.
- Manage API/client credentials for custom frontends.
- Configure custom-domain/tenant mappings when implemented.
- Perform tenant-level technical support without becoming a business Owner.

System Admin cannot be created through public registration. The first account is seeded during deployment.

### Owner

An Owner sees only their own tenant but has control across all its branches. They can:

- Manage branches.
- Manage Managers and Staff.
- Manage services and packages.
- Manage products and pricing.
- View customers belonging to their tenant.
- Manage promotions.
- View payments and business reports.
- View inventory and transfers.
- Manage orders and appointments.
- View tenant analytics.

The Owner **does not manage platform payment credentials**. Those remain under System Admin.

### Manager

Managers are branch-scoped unless explicitly assigned multiple branches. They can manage day-to-day branch operations without seeing another tenant's data.

### Dispatch Officer

Dispatch Officers operate across branches within their tenant because their job is moving stock between locations. They should not automatically receive access to appointments, customer CRM, payments or unrelated business information.

### Customer

Customers do not require a permanent dashboard. Their transactions are linked to their global identity and tenant-specific relationships.

---

## 4. Multi-Tenant Data Model

The most important relationship is:

```text
Platform
  │
  ├── Tenant
  │    ├── Branch
  │    ├── Staff
  │    ├── Services
  │    ├── Products
  │    ├── Customers (tenant relationship)
  │    ├── Appointments
  │    ├── Orders
  │    ├── Payments
  │    └── Reviews
  │
  └── Global Customer Identity
```

### Core tables

```text
platform_admins / users
tenants
tenant_domains
tenant_api_clients
branches
branch_operating_hours
tenant_customers
customer_identities
users / staff memberships
services
service_variations
service_packages
package_services
package_inquiries
appointments
ratings
products
product_categories
product_units
inventory
stock_movements
stock_transfers
stock_transfer_items
orders
order_items
product_reviews
payments
payment_accounts
payment_attempts
discounts
discount_targets
customer_action_tokens
notifications
whatsapp_sessions
audit_logs
platform_settings
tenant_settings
```

### Global customer identity

```sql
CREATE TABLE customer_identities (
    customer_id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(150) NULL,
    phone VARCHAR(20) NOT NULL,
    phone_verified BOOLEAN DEFAULT FALSE,
    email_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_customer_phone (phone),
    INDEX idx_customer_email (email)
);
```

### Tenant

```sql
CREATE TABLE tenants (
    tenant_id VARCHAR(36) PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    logo_path VARCHAR(255),
    primary_color VARCHAR(20),
    secondary_color VARCHAR(20),
    status ENUM('trial','active','suspended','closed') DEFAULT 'trial',
    subscription_plan VARCHAR(50),
    default_timezone VARCHAR(50) DEFAULT 'Africa/Nairobi',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

### Tenant-customer relationship

```sql
CREATE TABLE tenant_customers (
    tenant_customer_id VARCHAR(36) PRIMARY KEY,
    tenant_id VARCHAR(36) NOT NULL,
    customer_id VARCHAR(36) NOT NULL,
    marketing_consent BOOLEAN DEFAULT FALSE,
    status ENUM('active','blocked','deleted') DEFAULT 'active',
    first_visit_at DATETIME NULL,
    last_visit_at DATETIME NULL,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_tenant_customer (tenant_id, customer_id),
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id),
    FOREIGN KEY (customer_id) REFERENCES customer_identities(customer_id)
);
```

### Why this solves cross-shop customers

If Jane books at two different businesses:

```text
Customer Identity = JANE-001

Tenant Customer
JANE-001 + ROYAL-BEAUTY

Tenant Customer
JANE-001 + GLAM-BEAUTY
```

Her appointments and orders remain separate:

```text
SPA System
  Appointment A
  Order A

Glam Beauty
  Appointment B
  Order B
```

A tenant never receives the other tenant's data.

---

## 5. Tenant and Branch Architecture

### Branch table

```sql
CREATE TABLE branches (
    branch_id VARCHAR(36) PRIMARY KEY,
    tenant_id VARCHAR(36) NOT NULL,
    name VARCHAR(150) NOT NULL,
    location_type ENUM('branch','warehouse') DEFAULT 'branch',
    address VARCHAR(255),
    phone VARCHAR(20),
    email VARCHAR(150),
    timezone VARCHAR(50) DEFAULT 'Africa/Nairobi',
    min_advance_notice_hours INT DEFAULT 2,
    max_advance_booking_days INT DEFAULT 90,
    cancellation_window_hours INT DEFAULT 24,
    is_active BOOLEAN DEFAULT TRUE,
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id),
    INDEX idx_branch_tenant (tenant_id)
);
```

### Branch rules

- A tenant can have one or many branches.
- A branch belongs to exactly one tenant.
- A tenant can have a warehouse/production location represented as a branch with `location_type='warehouse'`.
- Managers can be assigned to one or multiple branches of their own tenant.
- A user cannot be assigned to a branch belonging to another tenant.
- Appointments are branch-specific.
- Branch operating hours are branch-specific.
- Fulfilment branches are branch-specific.
- Inventory may be tenant-wide or branch-specific depending on the business model; SPA System's initial model keeps a shared stock pool while recording physical movement by branch.

### Different businesses can have the same branch names

This is not a problem:

```text
Tenant A → CBD
Tenant B → CBD
```

The real identity is `(tenant_id, branch_id)`, not the human-readable name.

---

## 6. Tenant Isolation & API Architecture

The request pipeline should be:

```text
Request
  ↓
Tenant Resolver
  ↓
Authentication
  ↓
Authorization / RBAC
  ↓
Tenant Scope
  ↓
Controller
  ↓
Service Layer
  ↓
Tenant-scoped Repository / Query
  ↓
PostgreSQL
```

### Tenant resolution options

Support progressively:

1. JWT tenant context for staff/admin users.
2. API key/client credentials for custom frontends.
3. Custom domain mapping for white-label websites.
4. Optional explicit tenant slug for public development environments.

### Critical rule

Never trust a frontend-provided `tenant_id` as proof of tenant access. The server derives tenant context from the authenticated/session/domain/API-client context and then applies it to every query.

Bad:

```sql
SELECT * FROM appointments WHERE tenant_id = req.body.tenant_id;
```

Correct:

```sql
SELECT *
FROM appointments
WHERE tenant_id = authenticatedTenant.id;
```

For internal users, branch scope is then applied after tenant scope.

---

## 7. Custom Frontends & White-Label Architecture

The backend should expose a stable versioned API:

```text
https://api.yourplatform.com/api/v1/
```

Different businesses can connect completely different frontends to the same API:

```text
royalbeauty.co.ke  ──────┐
glamby.example       ────┼──→ Multi-Tenant API
spa.example           ───┘
```

### Tenant configuration

The frontend can load tenant configuration such as:

- Business name.
- Logo.
- Favicon.
- Brand colours.
- Contact details.
- Branches.
- Services.
- Packages.
- Products.
- Enabled features.
- Public content.

### Custom frontend options

**Option A — shared frontend template**

One React application changes branding/data based on tenant configuration.

**Option B — custom frontend per tenant**

A client gets a separately designed React/Next.js frontend consuming the same API.

Both are supported by the backend architecture.

### Future custom domains

```text
www.royalbeauty.co.ke
        ↓
Tenant Domain Resolver
        ↓
tenant_id = ROYAL
        ↓
API
```

This should be introduced after the core multi-tenant backend is stable.

---

## 8. Payment Architecture — System Admin Controlled

Payment configuration is a **platform-controlled capability**. System Admin is responsible for setting up payment details for each shop/tenant.

### Payment hierarchy

```text
SYSTEM ADMIN
    │
    ├── Configure payment providers
    ├── Configure tenant merchant accounts
    ├── Configure callbacks/webhooks
    ├── Activate/deactivate payment methods
    └── Manage secrets securely
            │
            ├── Tenant A → Payment Account A
            ├── Tenant B → Payment Account B
            └── Tenant C → Payment Account C
```

### Payment account model

```sql
CREATE TABLE payment_accounts (
    payment_account_id VARCHAR(36) PRIMARY KEY,
    tenant_id VARCHAR(36) NOT NULL,
    branch_id VARCHAR(36) NULL,
    provider ENUM('mpesa','kcb','equity','im_bank','cash') NOT NULL,
    account_name VARCHAR(150),
    merchant_reference VARCHAR(150),
    credentials_ref VARCHAR(255) NOT NULL,
    is_default BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id),
    FOREIGN KEY (branch_id) REFERENCES branches(branch_id),
    INDEX idx_payment_tenant (tenant_id)
);
```

`credentials_ref` should point to encrypted/secrets-managed credentials. Actual secrets must not be stored in plain text in ordinary application tables and must never be returned to a frontend.

### Tenant-level vs branch-level payment accounts

Default model:

```text
Tenant payment account
       ↓
all branches use it
```

Optional override:

```text
SPA System
├── Default M-Pesa Till → all branches
├── Nairobi override → Till A
├── Thika override → Till B
└── Westlands → default
```

### Payment isolation

A payment must carry enough context to answer:

- Which tenant owns it?
- Which branch is involved?
- Which customer made it?
- What transaction is it for?
- Which provider/account processed it?
- What is the provider transaction reference?

```sql
CREATE TABLE payments (
    payment_id VARCHAR(36) PRIMARY KEY,
    tenant_id VARCHAR(36) NOT NULL,
    branch_id VARCHAR(36) NULL,
    customer_id VARCHAR(36) NULL,
    payment_account_id VARCHAR(36) NOT NULL,
    reference_type ENUM('appointment','order','package_inquiry') NOT NULL,
    reference_id VARCHAR(36) NOT NULL,
    purpose ENUM('full','deposit','balance') DEFAULT 'full',
    method ENUM('mpesa','kcb','equity','im_bank','cash') NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'KES',
    status ENUM('pending','confirmed','refunded','partial_refund','failed') NOT NULL,
    provider_ref VARCHAR(150),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id),
    FOREIGN KEY (customer_id) REFERENCES customer_identities(customer_id),
    FOREIGN KEY (payment_account_id) REFERENCES payment_accounts(payment_account_id),
    INDEX idx_payment_tenant (tenant_id),
    INDEX idx_provider_ref (provider_ref),
    INDEX idx_reference (reference_type, reference_id)
);
```

### Payment flow

```text
Customer books/buys
      ↓
Backend resolves tenant
      ↓
Backend resolves branch
      ↓
Backend resolves active payment account
      ↓
Payment intent created
      ↓
M-Pesa / Bank API
      ↓
Webhook / callback
      ↓
Tenant + payment account validated
      ↓
Payment confirmed
      ↓
Appointment / Order updated
      ↓
WhatsApp + Email receipt
```

Duplicate webhook callbacks must be idempotent. A provider reference must not create duplicate payments.

---

## 9. Customer Journey Without a Portal

### Service appointment

```text
Customer
  ↓
Choose tenant/business
  ↓
Choose branch
  ↓
Choose service
  ↓
Choose date/time/staff
  ↓
Enter name + phone + email
  ↓
Customer identity matched/created
  ↓
Tenant-customer relationship matched/created
  ↓
Payment
  ↓
Appointment confirmed
  ↓
WhatsApp + Email
```

### Appointment completion and rating

```text
Staff performs appointment
        ↓
Staff clicks DONE
        ↓
Appointment = completed
        ↓
System creates rating eligibility
        ↓
WhatsApp + Email
        ↓
┌───────────────────────────────┐
│ Rate your experience          │
│ [Open rating page]            │
│ or rate through WhatsApp      │
└───────────────────────────────┘
        ↓
Verified appointment rating
```

A customer cannot review a service simply because they know the service name. The rating must be connected to a completed appointment belonging to that customer.

### Service rating record

```text
customer_id
tenant_id
branch_id
appointment_id
staff_id
service_id
stars
comment
created_at
```

---

## 10. E-Commerce, Barcode & Product Verification

The barcode system is a core trust feature, not merely a stock-management convenience. It supports:

1. Delivery verification.
2. Product authenticity.
3. Customer access to product information.
4. Prevention of fake reviews.

### Product model

A product/SKU identifies the type of product. A product unit/code can identify a physical unit or batch where required.

```text
Product
  ├── SKU
  ├── manufacturer barcode (if available)
  └── product units / batch codes
```

For products without manufacturer barcodes, generate Code128 rather than inventing EAN-13 numbers.

### Product unit

```sql
CREATE TABLE product_units (
    product_unit_id VARCHAR(36) PRIMARY KEY,
    tenant_id VARCHAR(36) NOT NULL,
    product_id VARCHAR(36) NOT NULL,
    unique_code VARCHAR(100) NOT NULL,
    batch_number VARCHAR(100),
    status ENUM('registered','sold','delivered','returned','blocked') DEFAULT 'registered',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_tenant_unit_code (tenant_id, unique_code),
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id),
    FOREIGN KEY (product_id) REFERENCES products(product_id)
);
```

### Product purchase flow

```text
Customer
  ↓
Select products
  ↓
Checkout
  ↓
Tenant determined
  ↓
Payment confirmed
  ↓
Order created
  ↓
Product/unit assigned where applicable
  ↓
Pickup or delivery
  ↓
Order completed
  ↓
WhatsApp + Email rating request
```

### Product verification flow

```text
Scan / enter product code
        ↓
Find product unit
        ↓
Identify tenant
        ↓
Check authenticity/status
        ↓
Check customer/order relationship
        ↓
If valid → rating unlocked
```

### Verified purchase rule

A product review is accepted only when the system can establish:

```text
Customer X
   ↓
Completed Order Y
   ↓
Product Z / Product Unit Z
   ↓
Code matches registered product
   ↓
Review eligible
```

The barcode alone does not prove purchase. It is combined with the order/customer relationship.

### Barcode use cases

**Dispatch:** scan product before marking an order item picked.

**Restock:** scan product, enter quantity and delivery reference.

**Transfer:** Dispatch Officer scans out; receiving Manager independently scans in.

**Authenticity:** customer scans or enters code to see verified product/batch information.

**Review:** customer scans/enters code and the backend checks the completed order before unlocking review.

---

## 11. Orders & Branch Fulfilment

Orders belong to a tenant and may have a fulfilment branch.

```text
Order
├── tenant_id
├── customer_id
├── fulfillment_branch_id
├── fulfillment_type
├── payment_id
└── order_items
```

Order lifecycle:

```text
pending_payment
      ↓
confirmed
      ↓
preparing
      ├── ready_for_pickup
      └── out_for_delivery
              ↓
          completed
```

Managers can fulfil orders for branches they are authorized to manage. Owner can see all orders in the tenant. System Admin can support all tenants.

---

## 12. Inventory & Supply Chain

The platform supports two valid inventory models, but the initial SPA System implementation keeps a **tenant-wide shared stock pool** while recording branch-level physical movements.

### Shared stock

```text
SPA System inventory
Hair Oil: 100

Physical movement history:
Nairobi received 30
Thika received 20
Westlands dispatched 10
```

The stock count is not accidentally duplicated into three independent pools.

### Transfers

```text
Warehouse
   ↓
Dispatch Officer scans out
   ↓
Stock Transfer
   ↓
Destination Branch
   ↓
Manager independently scans in
   ↓
Reconcile dispatched vs received
```

If there is a mismatch:

```text
Transfer = discrepancy_flagged
        ↓
Owner immediate notification
        ↓
shortfall recorded as stock movement
```

### Concurrency

PostgreSQL transactions and row-level locking prevent two simultaneous orders from overselling the last unit. Restocks are atomic increments.

---

## 13. Services, Packages & Appointments

### Services

Services are tenant-owned and can be branch-specific. A service can be available in multiple branches through an explicit branch-service relationship if the platform later needs a shared catalogue.

### Appointment record

```sql
CREATE TABLE appointments (
    appointment_id VARCHAR(36) PRIMARY KEY,
    tenant_id VARCHAR(36) NOT NULL,
    branch_id VARCHAR(36) NOT NULL,
    customer_id VARCHAR(36) NOT NULL,
    staff_id VARCHAR(36) NOT NULL,
    service_id VARCHAR(36) NOT NULL,
    start_time DATETIME NOT NULL,
    end_time DATETIME NOT NULL,
    status ENUM('scheduled','confirmed','in_progress','completed','cancelled','no_show') DEFAULT 'scheduled',
    price_kes DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id),
    FOREIGN KEY (branch_id) REFERENCES branches(branch_id),
    FOREIGN KEY (customer_id) REFERENCES customer_identities(customer_id),
    INDEX idx_staff_time (staff_id,start_time,end_time),
    INDEX idx_tenant_branch (tenant_id,branch_id),
    INDEX idx_customer (customer_id)
);
```

### Booking conflict rule

A staff member cannot have overlapping appointments in the same tenant. PostgreSQL transaction/locking logic performs the final conflict check.

A global customer can technically book two different businesses at the same time because they are independent tenants. The platform may optionally warn the customer, but it must **not automatically reject** the booking merely because another tenant has an appointment at that time.

### Packages

The package flow remains:

```text
Inquiry
  ↓
Quote
  ↓
Customer accepts
  ↓
Deposit
  ↓
Manager schedules appointments
  ↓
Confirmed
  ↓
Service completed
  ↓
Balance
```

---

## 14. Promotions & Customer CRM

The system stores customer history because it is useful for operations, analytics and promotions.

### Tenant-level customer data

A tenant can see:

- Customers who interacted with that tenant.
- Their appointments with that tenant.
- Their orders with that tenant.
- Their ratings/reviews for that tenant.
- Their tenant-specific marketing consent.

A tenant **cannot** see that the same person is a customer of another tenant unless an explicit future platform feature permits it.

### Marketing consent

Consent should be stored separately per tenant. Example:

```text
Jane
├── SPA System marketing consent: YES
├── Glam Beauty marketing consent: NO
└── Platform-wide marketing: NO
```

Promotional messaging should include appropriate opt-out/unsubscribe mechanisms.

### Future segmentation

Possible tenant-level segments:

- Customers who have not visited in 90 days.
- Customers who purchased a product category.
- Customers who frequently book a service.
- High-value customers.
- Customers who opted into promotions.

---

## 15. Notifications

Primary customer channels are **WhatsApp + Email**.

| Event | WhatsApp | Email |
|---|---:|---:|
| Booking confirmed | ✓ | ✓ |
| Appointment reminder | ✓ | Optional |
| Appointment completed | ✓ | ✓ |
| Service rating request | ✓ | ✓ |
| Order confirmed | ✓ | ✓ |
| Order ready | ✓ | Optional |
| Order out for delivery | ✓ | Optional |
| Order completed | ✓ | ✓ |
| Product verification/review request | ✓ | ✓ |
| Package quote | ✓ | ✓ |
| Package deposit reminder | ✓ | Optional |
| Payment receipt | ✓ | ✓ |
| Transfer discrepancy | ✓ to Owner | ✓ to Owner |
| Low stock | — | ✓ |

Notifications should be queued through BullMQ/Redis rather than blocking the main request.

---

## 16. Secure Customer Action Links

Since there is no customer portal, secure action tokens become important.

```sql
CREATE TABLE customer_action_tokens (
    token_id VARCHAR(36) PRIMARY KEY,
    customer_id VARCHAR(36) NOT NULL,
    tenant_id VARCHAR(36) NOT NULL,
    action_type ENUM('booking_view','order_view','package_view','service_rating','product_rating','product_verify') NOT NULL,
    reference_id VARCHAR(36) NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customer_identities(customer_id),
    FOREIGN KEY (tenant_id) REFERENCES tenants(tenant_id),
    INDEX idx_token_expiry (expires_at)
);
```

Rules:

- Store token hashes, not raw tokens.
- Tokens expire.
- Tokens are scoped to a tenant and transaction.
- Sensitive customer data is never exposed simply because someone knows an order number.
- Rating tokens should be one-time or carefully controlled to prevent duplicate/fake reviews.

---

## 17. RBAC & Tenant/Branch Isolation Rules

Every protected request should pass through:

```text
authenticate
    ↓
tenantContext
    ↓
authorize
    ↓
branchScope (where applicable)
    ↓
controller/service
```

### Example

Manager A belongs to SPA System, Thika.

They request:

```text
GET /appointments
```

The backend resolves:

```text
tenant = SPA System
allowed branches = Thika
```

The query becomes conceptually:

```sql
SELECT *
FROM appointments
WHERE tenant_id = :tenant
  AND branch_id IN (:allowedBranches);
```

Even if the frontend attempts to request another tenant or branch, authorization blocks it.

---

## 18. API Design for External/Custom Frontends

Recommended API groups:

```text
/api/v1/auth
/api/v1/platform
/api/v1/tenants
/api/v1/tenant-config
/api/v1/branches
/api/v1/customers
/api/v1/services
/api/v1/packages
/api/v1/appointments
/api/v1/products
/api/v1/inventory
/api/v1/orders
/api/v1/payments
/api/v1/reviews
/api/v1/ratings
/api/v1/promotions
/api/v1/notifications
/api/v1/whatsapp
/api/v1/analytics
/api/v1/webhooks
```

Public endpoints must still resolve the tenant from the frontend/domain/client context.

Example:

```http
GET /api/v1/services
X-Tenant-Key: public-client-key
```

The server maps the public client key to a tenant. Do not use a secret administrative API key in a browser.

---

## 19. Recommended Backend Folder Structure

```text
server/
├── src/
│   ├── config/
│   │   ├── postgres.js
│   │   ├── mongodb.js
│   │   ├── redis.js
│   │   └── index.js
│   │
│   ├── middleware/
│   │   ├── authenticate.js
│   │   ├── tenantContext.js
│   │   ├── authorize.js
│   │   ├── branchScope.js
│   │   ├── validateRequest.js
│   │   ├── auditLogger.js
│   │   ├── rateLimiter.js
│   │   ├── webhookVerifier.js
│   │   └── errorHandler.js
│   │
│   ├── models/postgres/
│   │   ├── Tenant.js
│   │   ├── TenantDomain.js
│   │   ├── TenantApiClient.js
│   │   ├── User.js
│   │   ├── CustomerIdentity.js
│   │   ├── TenantCustomer.js
│   │   ├── Branch.js
│   │   ├── Service.js
│   │   ├── Appointment.js
│   │   ├── Product.js
│   │   ├── ProductUnit.js
│   │   ├── Inventory.js
│   │   ├── StockMovement.js
│   │   ├── StockTransfer.js
│   │   ├── Order.js
│   │   ├── Payment.js
│   │   ├── PaymentAccount.js
│   │   ├── Rating.js
│   │   ├── ProductReview.js
│   │   ├── Discount.js
│   │   ├── CustomerActionToken.js
│   │   └── AuditLog.js
│   │
│   ├── routes/
│   │   ├── platform.routes.js
│   │   ├── auth.routes.js
│   │   ├── tenant.routes.js
│   │   ├── branch.routes.js
│   │   ├── customer.routes.js
│   │   ├── service.routes.js
│   │   ├── appointment.routes.js
│   │   ├── product.routes.js
│   │   ├── inventory.routes.js
│   │   ├── order.routes.js
│   │   ├── payment.routes.js
│   │   ├── rating.routes.js
│   │   ├── review.routes.js
│   │   ├── notification.routes.js
│   │   └── webhook.routes.js
│   │
│   └── services/
│       ├── tenant/
│       ├── customer/
│       ├── booking/
│       ├── payment/
│       ├── inventory/
│       ├── reviews/
│       ├── promotions/
│       ├── notifications/
│       └── fallback/
└── migrations/
```

---

## 20. Frontend Architecture

### Public/custom frontend

The customer-facing frontend should contain only the business experience required by that tenant.

```text
Home
About
Branches
Services
Service Details
Booking
Booking Confirmation
Packages
Package Details
Package Inquiry
Shop
Product Details
Cart
Checkout
Order Confirmation
Track Booking
Track Order
Product Verification
Service Rating
Product Rating
```

These are flows rather than necessarily 20 separate physical pages. Some can be steps/modals.

### Internal frontend

```text
System Admin
├── Dashboard
├── Tenants
├── Tenant Details
├── Payment Configuration
├── API Clients / Domains
├── Users
├── Platform Settings
├── Audit Logs
└── Health / Fallback Monitor

Owner
├── Dashboard
├── Branches
├── Staff
├── Services
├── Packages
├── Customers
├── Products
├── Inventory
├── Transfers
├── Orders
├── Payments
├── Promotions
├── Ratings / Reviews
└── Analytics

Manager
├── Dashboard
├── Appointments
├── Staff
├── Services (own branch)
├── Orders / Fulfilment
├── Inventory movements
├── Receive Stock
├── Receive Transfers
└── Package Inquiries

Dispatch Officer
├── Dashboard
├── Create Transfer
└── My Transfers

Staff
├── My Schedule
├── Appointment Details
└── Complete Appointment
```

---

## 21. Technology Stack

### Frontend

- React 18+
- Tailwind CSS
- React Router
- TanStack Query
- React Hook Form + Zod
- Zustand for cart/client state
- Socket.IO client where real-time updates are needed
- Recharts for analytics
- `@zxing/library` or equivalent camera scanning fallback

### Backend

- Node.js 20 LTS
- Express.js
- `pg`
- Redis + BullMQ
- Socket.IO
- JWT/session authentication for internal users
- TOTP 2FA for privileged users
- `bwip-js` for barcode generation
- `sharp` + `multer` for images/files
- Winston/Pino for structured logging
- Helmet
- CORS
- Rate limiting

### Database

- PostgreSQL 8 as primary source of truth.
- MongoDB Atlas only if the fallback journal remains part of the final implementation.
- Redis for ephemeral queue/cache/session workloads.

### Integrations

- Safaricom Daraja / M-Pesa
- KCB payment API where approved
- Equity payment API where approved
- I&M payment API where approved
- Meta WhatsApp Cloud API
- Email provider
- Optional calendar integrations
- Optional courier API later

---

## 22. Hosting & Deployment

Initial development should happen locally. Production can use a VPS such as the planned Hostinger VPS + cPanel configuration.

```text
Custom Frontends
      ↓
Cloudflare / DNS
      ↓
API Server
      ├── Node.js / Express
      ├── PostgreSQL
      ├── Redis
      └── file storage
             
External managed services
      ├── MongoDB Atlas (fallback if retained)
      ├── WhatsApp
      ├── M-Pesa
      └── Email
```

For local development, webhook providers need an HTTPS tunnel such as Cloudflare Tunnel or ngrok.

---

## 23. Security Requirements

### Tenant isolation

- Every tenant-owned query must include server-derived tenant scope.
- Foreign keys should prevent cross-tenant relationships where possible.
- Service-layer authorization must be tested independently from frontend controls.
- Tenant IDs should not be accepted blindly from request bodies.

### Payment security

- Payment credentials stored in environment/secrets management or encrypted secret storage.
- Never return merchant credentials to frontend.
- Webhooks verified and idempotent.
- Payment records include tenant and payment-account context.

### Customer privacy

- Tenant A cannot view Tenant B's customer relationship.
- Customer global identity does not automatically expose cross-tenant transaction history.
- Marketing consent is tenant-specific.

### Reviews

- Service review requires completed appointment.
- Product review requires completed order + valid product relationship/code.
- Review tokens expire.

### Privileged users

System Admin, Owner and Manager should use strong authentication; TOTP 2FA should be mandatory for privileged accounts.

---

## 24. Backup, Resilience & Audit

### PostgreSQL

- Nightly full backups.
- Off-site backup copies.
- Binary logging/point-in-time recovery where supported.
- Periodic restore drills.

### Redis

Redis is not the source of truth. If it fails, jobs can be reconstructed from durable PostgreSQL state where practical.

### MongoDB fallback

If retained, it stores only queued fallback writes and should never become an alternate permanent source of truth. Payment callbacks require special reconciliation handling.

### Audit logs

Audit sensitive actions:

- Tenant creation/suspension.
- Payment configuration changes.
- User creation/deactivation.
- Role changes.
- Branch changes.
- Price changes.
- Inventory corrections.
- Transfers.
- Refunds.
- Promotions.
- System settings.

---

## 25. Development Phases — Final Recommended Order

### Phase 1 — Multi-Tenant Foundation

Build first:

- PostgreSQL schema.
- Tenants.
- Branches.
- Global customer identity.
- Tenant-customer relationship.
- Internal users.
- RBAC.
- Tenant middleware.
- Branch scope.
- Audit logging.
- System Admin seed.

Create at least **two tenants and two branches per tenant in development** to force correct isolation from day one.

### Phase 2 — Tenant Configuration & Payment Infrastructure

- Tenant configuration.
- Payment account model.
- System Admin payment setup.
- M-Pesa integration.
- Bank adapters where approved.
- Webhook verification/idempotency.

### Phase 3 — Appointment Engine

- Services.
- Staff schedules.
- Branch availability.
- Booking conflict detection.
- Customer matching.
- Confirmation messages.
- Completion/rating flow.

### Phase 4 — WhatsApp + Email

- Booking notifications.
- Reminders.
- Completion notifications.
- Rating links.
- WhatsApp booking bot.

### Phase 5 — Packages

- Package catalogue.
- Inquiry.
- Quote.
- Deposit.
- Confirmation.
- Appointment generation.

### Phase 6 — E-Commerce

- Products.
- Cart.
- Checkout.
- Orders.
- Payment.
- Fulfilment.
- Barcode support.

### Phase 7 — Product Verification & Reviews

- Product units/codes.
- Authenticity endpoint.
- Purchase verification.
- Product reviews.
- Delivery verification.

### Phase 8 — Inventory & Supply Chain

- Stock ledger.
- Restock.
- Transfers.
- Dispatch Officer.
- Receiving Manager.
- Discrepancy handling.

### Phase 9 — Promotions & Analytics

- Discounts.
- Customer segmentation.
- Promotional messaging.
- Tenant analytics.
- Cross-branch tenant reporting.

### Phase 10 — White-Label / Custom Frontends

Only after the core API is stable:

- Tenant API clients.
- Public tenant configuration endpoint.
- Domain mapping.
- Shared frontend template.
- Custom frontend integration documentation.

### Phase 11 — Hardening & Launch

- Security tests.
- Tenant-isolation tests.
- Concurrent booking tests.
- Concurrent stock tests.
- Payment webhook tests.
- Backup restore test.
- Load test.
- Accessibility.
- Monitoring.
- Production deployment.

---

## 26. Critical Test Scenarios

These tests should exist before production.

### Tenant isolation

```text
Tenant A user requests Tenant B appointment → 403/404
Tenant A manager requests Tenant B branch → 403/404
Tenant A API client requests Tenant B products → no data
```

### Cross-tenant customer

```text
Jane books Tenant A
Jane books Tenant B
→ one global customer identity
→ two tenant_customer relationships
→ separate histories
```

### Same-time appointment across tenants

```text
Jane: Tenant A, 10:00
Jane: Tenant B, 10:00
→ allowed
→ optional warning only
```

### Payment isolation

```text
Tenant A payment → Account A
Tenant B payment → Account B
→ no crossover
```

### Product review

```text
Customer scans valid code but did not purchase it
→ verification succeeds only for authenticity
→ review remains locked
```

```text
Customer purchased product + order completed + code matches
→ review unlocked
```

### Branch isolation

```text
SPA System Manager Thika
→ sees Thika operations
→ cannot see Nairobi operations unless assigned there
```

### Multi-branch owner

```text
SPA System Owner
→ sees Nairobi + Thika + Westlands
→ does not see Glam Beauty
```

---

## 27. Final Architecture Decision

The final system should be treated as a **multi-tenant SaaS-ready backend from the beginning**, while SPA System remains the first production tenant.

The final model is:

```text
                         PLATFORM
                            │
                      SYSTEM ADMIN
                            │
              ┌─────────────┼─────────────┐
              │             │             │
          TENANT A       TENANT B       TENANT C
       SPA System    Glam Beauty     Beauty Spa
              │             │             │
          Branches       Branches       Branches
              │             │             │
          Staff/CRM      Staff/CRM      Staff/CRM
              │             │             │
       Appointments     Appointments   Appointments
       Orders           Orders         Orders
       Inventory        Inventory      Inventory
       Payments         Payments       Payments
       Reviews          Reviews        Reviews
              ▲             ▲             ▲
              │             │             │
              └─────────────┴─────────────┘
                    GLOBAL CUSTOMER IDENTITY
```

### The non-negotiable boundaries

1. **System Admin owns the platform.**
2. **Tenant Owners own their businesses, not the platform.**
3. **A tenant can have multiple branches.**
4. **Different tenants can have multiple branches independently.**
5. **Customers can interact with multiple tenants without duplicate global identities.**
6. **Tenant transaction histories remain private.**
7. **Payment infrastructure is configured by System Admin and isolated per tenant.**
8. **Custom frontends connect to the same versioned backend API.**
9. **The customer portal remains removed.**
10. **Customer CRM, ratings, verification and promotional capabilities remain.**
11. **Barcode verification remains a core e-commerce trust feature.**
12. **PostgreSQL remains the primary source of truth.**

This architecture gives SPA System the complete management system it needs today while leaving a clean path to onboard other beauty businesses tomorrow without rewriting the backend.

---

## 28. Implementation Rule of Thumb

Whenever a new feature is added, ask these four questions before coding it:

```text
1. Is this platform-wide?
2. Is this tenant-wide?
3. Is this branch-specific?
4. Is this customer/transaction-specific?
```

Then enforce that scope in the **database schema, API service layer, authorization middleware and frontend**. Never enforce it only in the UI.

That rule should guide the entire implementation.
