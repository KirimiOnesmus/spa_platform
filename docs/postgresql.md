# PostgreSQL setup

The API uses PostgreSQL as its primary relational database. Set `DATABASE_URL`
to a PostgreSQL connection string, or provide `PGHOST`, `PGPORT`, `PGDATABASE`,
`PGUSER`, and `PGPASSWORD`. Hosted connections can use `PGSSLMODE=require`;
set `PGSSL_CA` when the provider requires a custom certificate authority.

For a new, empty database, run `npm run migrate` from `server/`. The baseline
schema in `server/migrations/001_schema.sql` contains the core PostgreSQL
schema. Historical MySQL migrations are not run by the PostgreSQL migration
runner. PostgreSQL-specific additive migrations provide later features,
including subscription plans in `006_subscription_plans.sql`.

Existing MySQL data is not copied automatically. Export and load that data into
PostgreSQL with an appropriate data migration before directing production
traffic to the new database. Preserve IDs, timestamps, JSON fields, and foreign
key relationships during that transfer.
