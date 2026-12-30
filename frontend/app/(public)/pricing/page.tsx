import { PageBand } from '@/components/shell';
import { PlanCards } from '@/components/catalog';
import { Alert } from '@/components/ui';
export default function Pricing() {
  return (
    <>
      <PageBand eyebrow="Pricing" title="Plans and entitlements" text="Each plan lists exactly what it includes and any limits." />
      <div className="wrap page-body"><Alert>Free plans activate immediately. Paid plans activate only after the server has verified your payment.</Alert><PlanCards /></div>
    </>
  );
}
