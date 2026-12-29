import { buildOutreach, CONTACT_STATUS_LABEL, gmailComposeUrl, OUTREACH_KINDS, SERVICE_LABEL, type BusinessDetail, type OutreachKind, type ServiceKey } from "@onesash/shared";
import { Check, Copy, Mail } from "lucide-react";
import { useState } from "react";
import { api } from "../../api/client";
import { useMe, useWrite } from "../../api/hooks";
import { Button, Field, Input, Panel, PanelHead, Select, Textarea, toOptions } from "../ui/core";

export function Outreach({ b }: { b: BusinessDetail }) {
  const { data: me } = useMe();
  const people = b.decisionMakers.flatMap((d) => d.contacts.filter((c) => !["INVALID_SYNTAX", "DOMAIN_NOT_FOUND", "NO_MAIL_SERVER"].includes(c.status)).map((c) => ({ email: c.email, name: d.fullName as string | null, label: `${d.fullName}, ${c.email}`, note: d.isConfirmed ? `${CONTACT_STATUS_LABEL[c.status]}.` : "This person hasn't been confirmed yet. Check the name and role first." })));
  const published = (b.website?.snapshot?.emails ?? []).filter((e) => !people.some((p) => p.email === e)).map((email) => ({ email, name: null, label: `${email} (published on the website)`, note: "A general address published on the company's website." }));
  const recipients = [...people, ...published];
  const [to, setTo] = useState(recipients[0]?.email ?? "");
  const [service, setService] = useState<ServiceKey>(b.primaryService ?? "WEBSITE");
  const [kind, setKind] = useState<OutreachKind>("FIRST");
  const [edits, setEdits] = useState<{ subject?: string; body?: string }>({});
  const recipient = recipients.find((r) => r.email === to);
  const draft = buildOutreach({ business: b, service, kind, recipient: recipient?.name ?? null, sender: me?.name ?? "" });
  const subject = edits.subject ?? draft.subject;
  const body = edits.body ?? draft.body;
  const copy = useWrite(() => navigator.clipboard.writeText(`${subject}\n\n${body}`), { success: "Email copied" });
  const contacted = useWrite(() => api(`/businesses/${b.id}`, { method: "PATCH", body: { status: "CONTACTED" } }), { success: "Marked as contacted" });
  /** A new choice starts from a fresh template. */
  const pick = <T,>(set: (v: T) => void) => (v: T) => { set(v); setEdits({}); };
  return <Panel><PanelHead title="Email draft" note="Opens in your own Gmail. Nothing is sent until you press Send there." />
    <div className="grid gap-6 border-t border-line px-5 py-5 lg:grid-cols-[18rem_1fr]">
      <div className="space-y-4">
        <Field label="Recipient" hint={recipient?.note ?? "No published address is saved. Add one under Decision makers, or type it in Gmail."}>{(p) => <Select {...p} value={to} empty="Fill in later in Gmail" options={recipients.map((r) => ({ value: r.email, label: r.label }))} onChange={(e) => pick(setTo)(e.target.value)} />}</Field>
        <Field label="Service">{(p) => <Select {...p} value={service} options={toOptions(SERVICE_LABEL)} onChange={(e) => pick(setService)(e.target.value as ServiceKey)} />}</Field>
        <Field label="Template">{(p) => <Select {...p} value={kind} options={toOptions(OUTREACH_KINDS)} onChange={(e) => pick(setKind)(e.target.value as OutreachKind)} />}</Field>
        {!draft.personalised && <p className="text-sm leading-relaxed text-warn">This draft is generic. Validate a finding for this service under Revenue opportunities to mention it here.</p>}
      </div>
      <div className="min-w-0 space-y-4">
        <Field label="Subject">{(p) => <Input {...p} value={subject} onChange={(e) => setEdits({ ...edits, subject: e.target.value })} />}</Field>
        <Field label="Message">{(p) => <Textarea {...p} rows={17} value={body} onChange={(e) => setEdits({ ...edits, body: e.target.value })} />}</Field>
        <div className="flex flex-wrap gap-2"><Button variant="primary" icon={Mail} onClick={() => window.open(gmailComposeUrl(to, subject, body), "_blank", "noopener")}>Open in Gmail</Button><Button icon={Copy} onClick={() => copy.mutate()}>Copy</Button>{b.status !== "CONTACTED" && <Button variant="quiet" icon={Check} busy={contacted.isPending} onClick={() => contacted.mutate()}>Mark as contacted</Button>}</div>
      </div>
    </div></Panel>;
}
