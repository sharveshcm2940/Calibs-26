import type { BusinessDetail } from "./api";
import { SERVICE_PHRASE, type ServiceKey } from "./constants";

export const OUTREACH_KINDS = { FIRST: "First email", FOLLOW_UP: "Follow-up" } as const;
export type OutreachKind = keyof typeof OUTREACH_KINDS;

const OFFER: Record<ServiceKey, { subject: string; help: string; ask: string }> = {
  WEBSITE: { subject: "your website", help: "We design and build business websites that make it easy for customers to understand what you offer and get in touch.", ask: "Would a short call this week suit you? I can walk through what I would change first." },
  AUTOMATION: { subject: "reducing manual work", help: "We build automations that take over repeated work such as enquiry follow-up, quotations, scheduling and reporting, using the tools a team already has where possible.", ask: "Would a short call this week suit you? I would like to hear which tasks take up most of your team's time." },
  SEO: { subject: "how customers find you online", help: "We help businesses get found on search engines by fixing the technical basics and improving the pages customers search for.", ask: "Shall I send a short list of the first fixes I would make?" },
  SAAS: { subject: "your product build", help: "We design and build SaaS products, from a first working version through to launch and ongoing development.", ask: "Would a short call this week suit you? I would like to understand what the first version needs to do." },
};

type Input = {
  business: Pick<BusinessDetail, "name" | "discoveries" | "findings">;
  service: ServiceKey; kind: OutreachKind; recipient: string | null; sender: string;
};

/** Fills a fixed template. Only a public request or findings that someone validated are mentioned as facts. */
export function buildOutreach({ business, service, kind, recipient, sender }: Input) {
  const offer = OFFER[service];
  const request = business.discoveries.find((d) => d.opportunityType === "EXISTING_DEMAND" && (!d.requestedService || d.requestedService === service));
  const findings = business.findings.filter((f) => f.status === "VALIDATED" && f.service === service).slice(0, 2);
  const greeting = `Hi ${recipient?.trim().split(/\s+/)[0] || "there"},`;
  const sign = `Regards,\n${sender}\nOneSash`;
  const optOut = "If this isn't relevant, just reply to say so and I won't write again.";
  const subject = request ? `Your ${SERVICE_PHRASE[service]} requirement` : `${business.name}: ${offer.subject}`;
  if (kind === "FOLLOW_UP") return {
    subject: `Re: ${subject}`, personalised: true,
    body: [greeting, `I wrote recently about ${SERVICE_PHRASE[service]} for ${business.name}, and wanted to check whether it's something you're looking at.`, "If someone else handles this, could you point me to them?", optOut, sign].join("\n\n"),
  };
  const opening = request ? `I saw your public request for help with ${SERVICE_PHRASE[service]}: ${request.sourceUrl}`
    : findings.length ? `I was looking at the ${business.name} website and noticed ${findings.length === 1 ? "something" : "two things"} that could be worth improving:\n\n${findings.map((f) => `- ${f.observation}`).join("\n")}`
    : `I came across ${business.name} and wanted to introduce OneSash.`;
  return { subject, personalised: !!request || findings.length > 0, body: [greeting, opening, offer.help, offer.ask, optOut, sign].join("\n\n") };
}

/** Opens Gmail's compose window with everything filled in. Nothing is sent until the person presses Send there. */
export const gmailComposeUrl = (to: string, subject: string, body: string) =>
  `https://mail.google.com/mail/?${[["view", "cm"], ["fs", "1"], ["to", to], ["su", subject], ["body", body]].map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&")}`;
