/**
 * Schema is managed declaratively via Drizzle Kit (`src/db/schema.ts`)
 * and applied via Cloud SQL UpdateSchema. Keeping this export avoids
 * running eager DDL probes during server startup.
 */
export const ensureSchemaMigrations = async () => {};
