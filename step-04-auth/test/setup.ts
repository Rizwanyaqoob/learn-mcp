import { applyD1Migrations, env } from "cloudflare:test";
import schemaSql from "../migrations/0001_auth.sql?raw";

// The D1 test database starts empty. Apply the same migration the deployed
// database uses, so the tests exercise the real schema.
const queries = schemaSql
  .split(";")
  .map((statement) => statement.trim())
  .filter((statement) => statement.length > 0);

await applyD1Migrations(env.AUTH_DB, [{ name: "0001_auth", queries }]);
