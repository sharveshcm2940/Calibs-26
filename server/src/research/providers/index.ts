import { env } from "../../config/env";
import { deterministic } from "./deterministic";
import type { Providers } from "./types";

/** Add a provider here and to INTELLIGENCE_PROVIDER in config/env.ts. There is no fallback: an unknown name stops start-up. */
const registry: Record<typeof env.INTELLIGENCE_PROVIDER, Providers> = { deterministic };
export const providers = registry[env.INTELLIGENCE_PROVIDER];
