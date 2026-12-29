import { SERVICE_PHRASE, type DecisionMakerDto } from "@onesash/shared";
import { Check, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { useWrite } from "../../api/hooks";
import { dateTime } from "../../lib/format";
import { Button, Dialog, DialogForm, Field, IconButton, Input, Tag, Textarea } from "../ui/core";
import { ContactTag, LevelMark, ProvenanceTag, SourceLink } from "./marks";

export function PersonForm({ businessId, person, onClose }: { businessId?: string; person?: DecisionMakerDto; onClose: () => void }) {
  const save = useWrite((d: Record<string, string>) => api(person ? `/people/${person.id}` : `/businesses/${businessId}/people`, { method: person ? "PATCH" : "POST", body: person ? { ...d, isConfirmed: true } : d }), { quiet: true, success: "Person saved", onSuccess: onClose });
  return (
    <Dialog wide title={person ? "Edit person" : "Add a decision-maker"} note="Record public, professional information only." onClose={onClose}>
      <DialogForm submit={person ? "Save and confirm" : "Save person"} busy={save.isPending} error={save.error} onClose={onClose} onSubmit={(d) => save.mutate(d)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">{(p) => <Input {...p} name="fullName" required defaultValue={person?.fullName} autoFocus />}</Field>
          <Field label="Designation">{(p) => <Input {...p} name="designation" required defaultValue={person?.designation} placeholder="Head of Operations" />}</Field>
          <Field label="Source link">{(p) => <Input {...p} name="sourceUrl" required defaultValue={person?.sourceUrl} placeholder="https://" />}</Field>
          <Field label="Professional profile link">{(p) => <Input {...p} name="profileUrl" defaultValue={person?.profileUrl ?? ""} placeholder="https://" />}</Field>
        </div>
        <Field label="Relevant background">{(p) => <Textarea {...p} rows={2} name="background" defaultValue={person?.background ?? ""} />}</Field>
        <Field label="Publicly documented business interests">{(p) => <Input {...p} name="interests" defaultValue={person?.interests ?? ""} />}</Field>
        <Field label="Relevant company announcements">{(p) => <Textarea {...p} rows={2} name="announcements" defaultValue={person?.announcements ?? ""} />}</Field>
      </DialogForm>
    </Dialog>
  );
}

function ContactForm({ d, onClose }: { d: DecisionMakerDto; onClose: () => void }) {
  const save = useWrite((b: Record<string, string>) => api(`/people/${d.id}/contacts`, { method: "POST", body: b }), { quiet: true, success: "Address saved, check started", onSuccess: onClose });
  return <Dialog title={`Add an address for ${d.fullName}`} note="Only add an address that is published somewhere. Don't guess from a naming pattern." onClose={onClose}><DialogForm submit="Save and check" busy={save.isPending} error={save.error} onClose={onClose} onSubmit={(b) => save.mutate(b)}><Field label="Email">{(p) => <Input {...p} name="email" type="email" required autoFocus />}</Field><Field label="Where it is published">{(p) => <Input {...p} name="sourceUrl" required placeholder="https://" />}</Field></DialogForm></Dialog>;
}

export function PersonCard({ d, showBusiness, demo }: { d: DecisionMakerDto; showBusiness?: boolean; demo: boolean }) {
  const [dialog, setDialog] = useState<"edit" | "contact" | "remove" | null>(null);
  const close = () => setDialog(null);
  const confirm = useWrite(() => api(`/people/${d.id}`, { method: "PATCH", body: { isConfirmed: true } }), { success: "Person confirmed, score recalculated" });
  const remove = useWrite(() => api(`/people/${d.id}`, { method: "DELETE" }), { success: "Person removed", onSuccess: close });
  const contact = useWrite(({ id, act }: { id: string; act: "check" | "confirm" | "delete" }) => api(act === "delete" ? `/contacts/${id}` : `/contacts/${id}/${act}`, { method: act === "delete" ? "DELETE" : "POST" }), { success: "Contact updated" });
  const extra = [["Background", d.background], ["Business interests", d.interests], ["Company announcements", d.announcements]].filter(([, v]) => v);
  return (
    <article className="px-5 py-5">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64"><h3 className="flex flex-wrap items-center gap-2 text-lg">{d.fullName}{!d.isConfirmed && <Tag tone="warn">Needs confirmation</Tag>}</h3><p className="mt-0.5 text-soft">{d.designation}{showBusiness && d.business && <>, <Link to={`/opportunities/${d.business.id}/people`} className="text-ink underline decoration-line-strong underline-offset-3 hover:decoration-accent">{d.business.name}</Link></>}</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted"><span className="flex items-center gap-1">Source <SourceLink url={d.sourceUrl} /></span>{d.profileUrl && <span className="flex items-center gap-1">Profile <SourceLink url={d.profileUrl} /></span>}<ProvenanceTag value={d.provenance} /></p></div>
        <div className="basis-72"><LevelMark value={d.relevance.level} label="relevance" />{d.business?.primaryService && <span className="text-sm text-muted"> for {SERVICE_PHRASE[d.business.primaryService]}</span>}<p className="mt-1 text-sm leading-relaxed text-soft">{d.relevance.reason}</p></div>
      </div>
      {extra.length > 0 && <dl className="mt-4 grid gap-4 text-sm md:grid-cols-3">{extra.map(([k, v]) => <div key={k}><dt className="text-xs font-medium text-muted">{k}</dt><dd className="mt-1 leading-relaxed text-soft">{v}</dd></div>)}</dl>}
      {d.contacts.length > 0 && <ul className="mt-4 divide-y divide-line rounded-md border border-line">{d.contacts.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3.5 py-2.5 text-sm"><span className="font-medium break-all">{c.email}</span><ContactTag value={c.status} /><span className="flex items-center gap-1 text-muted">Published at <SourceLink url={c.sourceUrl} /></span><span className="text-muted">{c.checkedAt ? `Checked ${dateTime(c.checkedAt)}` : "Check pending"}</span>
        {!demo && <span className="ml-auto flex items-center">{c.status === "DOMAIN_ACCEPTS_MAIL" && <Button small variant="quiet" icon={Check} title="Use this after a reply or a phone call" onClick={() => contact.mutate({ id: c.id, act: "confirm" })}>Confirm mailbox</Button>}<IconButton label="Check again" icon={RefreshCw} onClick={() => contact.mutate({ id: c.id, act: "check" })} /><IconButton label="Remove address" icon={Trash2} onClick={() => contact.mutate({ id: c.id, act: "delete" })} /></span>}{c.detail && <span className="basis-full text-muted">{c.detail}</span>}</li>)}</ul>}
      {!demo && <div className="mt-4 flex flex-wrap gap-2">{!d.isConfirmed && <Button small icon={Check} busy={confirm.isPending} onClick={() => confirm.mutate()}>Confirm person</Button>}<Button small icon={Plus} onClick={() => setDialog("contact")}>Add address</Button><Button small variant="quiet" icon={Pencil} onClick={() => setDialog("edit")}>Edit</Button><Button small variant="quiet" icon={Trash2} onClick={() => setDialog("remove")}>Remove</Button></div>}
      {dialog === "edit" && <PersonForm person={d} onClose={close} />}{dialog === "contact" && <ContactForm d={d} onClose={close} />}
      {dialog === "remove" && <Dialog title={`Remove ${d.fullName}?`} note="Their contact addresses are removed too." onClose={close}><DialogForm danger submit="Remove person" busy={remove.isPending} onClose={close} onSubmit={() => remove.mutate()} /></Dialog>}
    </article>
  );
}
