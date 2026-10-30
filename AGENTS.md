# Project conventions

- Keep third-party API endpoints under `/api/public/v1/` and validate a hashed, active user API key before any account-scoped data access; this keeps external integrations versioned and isolated by owner.
