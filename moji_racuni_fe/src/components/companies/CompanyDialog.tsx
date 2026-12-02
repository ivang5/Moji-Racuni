import { TriangleAlertIcon } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import ResponsiveDialog from "@/components/common/ResponsiveDialog";
import CompanyAvatar from "@/components/companies/CompanyAvatar";
import CompanyDetails from "@/components/companies/CompanyDetails";
import CompanyImageUpload from "@/components/companies/CompanyImageUpload";
import CompanyTypeSelect from "@/components/companies/CompanyTypeSelect";
import { Button } from "@/components/ui/button";
import useCompanyDetailQuery from "@/hooks/queries/useCompanyDetailQuery";
import useAuthUser from "@/hooks/useAuthUser";
import type { CompanyType } from "@/types/api";

type CompanyDialogProps = {
  /** Ostaje postavljen i posle zatvaranja, da se sadržaj ne menja tokom animacije. */
  companyTin: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyTypes: CompanyType[];
};

const CompanyDialog = ({
  companyTin,
  open,
  onOpenChange,
  companyTypes,
}: CompanyDialogProps) => {
  const { isAdmin } = useAuthUser();
  const companyQuery = useCompanyDetailQuery(open ? companyTin : null);
  const company = companyQuery.data;

  let content;
  if (company) {
    content = (
      <div className="flex flex-col gap-6">
        {isAdmin ? (
          <CompanyImageUpload key={company.tin} company={company} />
        ) : (
          <div className="flex items-start gap-4">
            <CompanyAvatar image={company.image} size="xl" />
            <div className="min-w-0 flex-1">
              <CompanyTypeSelect company={company} types={companyTypes} />
            </div>
          </div>
        )}
        <CompanyDetails company={company} />
      </div>
    );
  } else if (companyQuery.isError) {
    content = (
      <EmptyState
        icon={<TriangleAlertIcon />}
        title="Preduzeće nije učitano"
        description="Proverite vezu i pokušajte ponovo."
        action={
          <Button variant="outline" onClick={() => companyQuery.refetch()}>
            Pokušaj ponovo
          </Button>
        }
        className="border-0"
      />
    );
  } else {
    content = <LoadingState label="Učitavanje preduzeća..." />;
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={company?.name ?? "Preduzeće"}
      description={company ? `PIB ${company.tin}` : undefined}
      className="sm:max-w-xl"
    >
      {content}
    </ResponsiveDialog>
  );
};

export default CompanyDialog;
