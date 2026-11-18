# Project conventions

- Keep third-party API endpoints under `/api/public/v1/` and validate a hashed, active user API key before any account-scoped data access; this keeps external integrations versioned and isolated by owner.
- Public storefront checkout creates orders without reading customer records back; order-item inserts are validated against an active public product and its storefront owner so private order data can remain owner/staff-only.
