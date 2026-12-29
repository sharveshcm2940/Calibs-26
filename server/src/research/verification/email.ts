import { Resolver } from "node:dns/promises";
import type { ContactStatus } from "@onesash/shared";

const SYNTAX = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/i;
export const isValidEmail = (e: string) => e.length <= 254 && e.indexOf("@") <= 64 && SYNTAX.test(e);

export interface MailDns { mx(domain: string): Promise<{ exchange: string; priority: number }[]>; address(domain: string): Promise<string[]> }
const resolver = new Resolver({ timeout: 5000, tries: 2 });
const systemDns: MailDns = { mx: (d) => resolver.resolveMx(d), address: async (d) => { try { return await resolver.resolve4(d); } catch (e) { if (noRecord(e)) return resolver.resolve6(d); throw e; } } };

const noRecord = (e: unknown) => ["ENOTFOUND", "ENODATA"].includes((e as NodeJS.ErrnoException).code ?? "");

export interface EmailCheck { status: ContactStatus; syntaxValid: boolean; domainResolves: boolean | null; mxHosts: string[]; detail: string }

/** Checks what DNS can prove. It never reports that a mailbox exists. */
export async function checkEmail(email: string, dns: MailDns = systemDns): Promise<EmailCheck> {
  if (!isValidEmail(email)) return { status: "INVALID_SYNTAX", syntaxValid: false, domainResolves: null, mxHosts: [], detail: "The address is not correctly formed." };
  const domain = email.split("@")[1]!.toLowerCase();
  const mx = await dns.mx(domain).catch((e) => { if (noRecord(e)) return []; throw new Error(`DNS lookup for ${domain} failed. It will be tried again.`); });
  const hosts = mx.sort((a, b) => a.priority - b.priority).map((m) => m.exchange).filter((h) => h && h !== ".");
  if (hosts.length) return { status: "DOMAIN_ACCEPTS_MAIL", syntaxValid: true, domainResolves: true, mxHosts: hosts, detail: "The domain has mail servers. This does not prove that the mailbox exists." };
  const addrs = await dns.address(domain).catch((e) => { if (noRecord(e)) return []; throw new Error(`DNS lookup for ${domain} failed. It will be tried again.`); });
  return addrs.length
    ? { status: "NO_MAIL_SERVER", syntaxValid: true, domainResolves: true, mxHosts: [], detail: "The domain exists but publishes no mail servers." }
    : { status: "DOMAIN_NOT_FOUND", syntaxValid: true, domainResolves: false, mxHosts: [], detail: "The domain has no DNS records." };
}
