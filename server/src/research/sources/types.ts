import type { Candidate, DiscoveryQuery, Reliability, SourceKey } from "@onesash/shared";

export type RawCandidate = Omit<Candidate, "id" | "savedBusinessId">;
export interface SourceAdapter {
  key: SourceKey;
  name: string;
  /** How data is obtained, in words the user can check. */
  access: string;
  reliability: Reliability;
  finds: string;
  /** Environment variables this source needs. */
  env: string[];
  configured: boolean;
  note: string;
  /** Left out when a source has no permitted search method. Its URLs can still be added by hand. */
  search?(q: DiscoveryQuery): Promise<RawCandidate[]>;
}
