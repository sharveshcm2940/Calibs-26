import { z } from "zod";

const blank = z.string().optional().transform((v) => v?.trim() || undefined);
const bool = z.enum(["true", "false"]).default("false").transform((v) => v === "true");

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(4000),
  APP_ORIGIN: z.string().url().default("http://localhost:5173"),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  RESEARCH_USER_AGENT: z.string().default("OneSashIntelligence/1.0"),
  RESEARCH_CACHE_HOURS: z.coerce.number().min(0).default(72),
  RESEARCH_USE_PROXY: bool,
  INTELLIGENCE_PROVIDER: z.enum(["deterministic"]).default("deterministic"),
  GOOGLE_PLACES_API_KEY: blank,
  BRAVE_SEARCH_API_KEY: blank,
  REDDIT_CLIENT_ID: blank,
  REDDIT_CLIENT_SECRET: blank,
  APOLLO_API_KEY: blank,
  HUNTER_API_KEY: blank,
  PAGESPEED_API_KEY: blank,
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:\n" + z.prettifyError(parsed.error));
  process.exit(1);
}
export const env = parsed.data;
