import { COMPANY_SIZE_LABEL, INDUSTRIES, OPPORTUNITY_TYPE_LABEL, SERVICE_LABEL } from "@onesash/shared";
import { useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import { useWrite } from "../../api/hooks";
import { useMode } from "../../lib/mode";
import { Dialog, DialogForm, Field, Input, Select, Textarea, toOptions } from "../ui/core";

const orNull = (v?: string) => v?.trim() || null;
export const IndustryInput = (p: React.ComponentProps<"input">) => <><Input list="industries" autoComplete="off" {...p} /><datalist id="industries">{INDUSTRIES.map((i) => <option key={i} value={i} />)}</datalist></>;

const EvidenceFields = () => <>
  <Field label="Source link" hint="The public page where you found this. LinkedIn and Justdial links are stored, never opened.">{(p) => <Input {...p} name="sourceUrl" required placeholder="https://" />}</Field>
  <Field label="What the source shows">{(p) => <Textarea {...p} name="evidence" required maxLength={1000} placeholder="Quote or describe it in your own words" />}</Field>
  <div className="grid gap-4 sm:grid-cols-2">
    <Field label="Type of signal">{(p) => <Select {...p} name="opportunityType" defaultValue="POTENTIAL_DEMAND" options={toOptions(OPPORTUNITY_TYPE_LABEL)} />}</Field>
    <Field label="Service they asked for">{(p) => <Select {...p} name="requestedService" empty="None stated" options={toOptions(SERVICE_LABEL)} />}</Field>
  </div>
</>;

export function AddBusiness({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { setMode } = useMode();
  const save = useWrite((d: Record<string, string>) => api<{ id: string }>("/businesses", { method: "POST", body: { ...d, website: orNull(d.website), industry: orNull(d.industry), city: orNull(d.city), requestedService: orNull(d.requestedService) } }), { quiet: true, success: "Business saved", onSuccess: (r) => { setMode("live"); onClose(); navigate(`/opportunities/${r.id}`); } });
  return (
    <Dialog wide title="Add a business" note="Every record needs a source, so anyone on the team can check it." onClose={onClose}>
      <DialogForm submit="Save business" busy={save.isPending} error={save.error} onClose={onClose} onSubmit={(d) => save.mutate(d)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Business name">{(p) => <Input {...p} name="name" required maxLength={160} autoFocus />}</Field>
          <Field label="Website">{(p) => <Input {...p} name="website" placeholder="example.com" />}</Field>
          <Field label="Industry">{(p) => <IndustryInput {...p} name="industry" />}</Field>
          <Field label="City">{(p) => <Input {...p} name="city" />}</Field>
          <Field label="Company size">{(p) => <Select {...p} name="size" defaultValue="UNKNOWN" options={toOptions(COMPANY_SIZE_LABEL)} />}</Field>
        </div>
        <EvidenceFields />
      </DialogForm>
    </Dialog>
  );
}
export function AddSource({ businessId, onClose }: { businessId: string; onClose: () => void }) {
  const save = useWrite((d: Record<string, string>) => api(`/businesses/${businessId}/discoveries`, { method: "POST", body: { ...d, requestedService: orNull(d.requestedService) } }), { quiet: true, success: "Source recorded", onSuccess: onClose });
  return <Dialog title="Add a source" onClose={onClose}><DialogForm submit="Save source" busy={save.isPending} error={save.error} onClose={onClose} onSubmit={(d) => save.mutate(d)}><EvidenceFields /></DialogForm></Dialog>;
}
