import { execFileSync } from "node:child_process";
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? "postgresql://onesash:onesash@localhost:5432/onesash_test";
  // Tests empty every table, so refuse anything that is not clearly a test database.
  if (!/test/.test(new URL(url).pathname)) throw new Error("TEST_DATABASE_URL must name a test database.");
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}
