import { Plus } from "lucide-react";
import { useState } from "react";
import { BusinessList } from "../components/business/BusinessList";
import { DemoLink } from "../components/business/DemoOffer";
import { AddBusiness } from "../components/business/forms";
import { Button, ButtonLink, Empty, PageHead } from "../components/ui/core";
import { useTitle } from "../lib/format";

export default function Opportunities() {
  useTitle("All Opportunities");
  const [adding, setAdding] = useState(false);
  return <><PageHead title="All opportunities" note="A score shows how strong the evidence is. It does not predict whether a business will buy."><Button icon={Plus} variant="primary" onClick={() => setAdding(true)}>Add business</Button></PageHead>
    <BusinessList view="score" defaultSort="score" empty={<Empty title="No opportunities yet" action={<><ButtonLink to="/radar" variant="primary">Find opportunities</ButtonLink><DemoLink /></>}>Businesses you save from a search or add by hand appear here.</Empty>} />
    {adding && <AddBusiness onClose={() => setAdding(false)} />}</>;
}
