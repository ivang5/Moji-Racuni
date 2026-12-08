import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { TriangleAlertIcon } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import ReceiptImportCard from "@/components/home/ReceiptImportCard";
import StatsOverview from "@/components/home/StatsOverview";
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import ReceiptDetails from "@/components/receipts/ReceiptDetails";
import ReportDetails from "@/components/reports/ReportDetails";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import useLastReceiptQuery from "@/hooks/queries/useLastReceiptQuery";
import useLastReportQuery from "@/hooks/queries/useLastReportQuery";
import useAuthUser from "@/hooks/useAuthUser";
import { isNewUserState } from "@/lib/authNavigation";
import { capitalize } from "@/utils/utils";

type LatestSectionProps = {
  id: string;
  heading: string;
  children: ReactNode;
};

const LatestSection = ({ id, heading, children }: LatestSectionProps) => (
  <section aria-labelledby={id} className="flex flex-col gap-4">
    <h2 id={id} className="font-heading text-xl font-semibold tracking-tight">
      {heading}
    </h2>
    {children}
  </section>
);

type LatestCardProps = {
  title: string;
  linkTo: string;
  linkLabel: string;
  children: ReactNode;
};

const LatestCard = ({
  title,
  linkTo,
  linkLabel,
  children,
}: LatestCardProps) => (
  <Card className="max-w-3xl">
    <CardHeader className="border-b">
      <CardTitle className="text-lg">{title}</CardTitle>
      <CardAction>
        <Link
          to={linkTo}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {linkLabel}
        </Link>
      </CardAction>
    </CardHeader>
    <CardContent>{children}</CardContent>
  </Card>
);

const LoadError = ({
  title,
  onRetry,
}: {
  title: string;
  onRetry: () => void;
}) => (
  <EmptyState
    className="max-w-3xl"
    icon={<TriangleAlertIcon />}
    title={title}
    description="Proverite vezu i pokušajte ponovo."
    action={
      <Button variant="outline" onClick={onRetry}>
        Pokušaj ponovo
      </Button>
    }
  />
);

const LastReceipt = () => {
  const {
    data: receipt,
    isPending,
    isError,
    refetch,
  } = useLastReceiptQuery(true);

  if (isPending) {
    return <LoadingState label="Učitavanje računa..." />;
  }
  if (isError) {
    return (
      <LoadError
        title="Poslednji račun nije učitan"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!receipt) {
    return (
      <EmptyState
        className="max-w-3xl"
        title="Još nemate nijedan račun"
        description="Dodajte račun preko linka sa QR koda i ovde će se prikazati poslednji."
      />
    );
  }
  return (
    <LatestCard
      title={`Račun #${receipt.id}`}
      linkTo="/racuni"
      linkLabel="Svi računi"
    >
      <ReceiptDetails receipt={receipt} />
    </LatestCard>
  );
};

const LastReport = () => {
  const {
    data: report,
    isPending,
    isError,
    refetch,
  } = useLastReportQuery(true);

  if (isPending) {
    return <LoadingState label="Učitavanje prijave..." />;
  }
  if (isError) {
    return (
      <LoadError
        title="Poslednja prijava nije učitana"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!report) {
    return (
      <EmptyState
        className="max-w-3xl"
        title="Još nema nijedne prijave"
        description="Kada korisnik prijavi nepravilnost na računu, prijava će se prikazati ovde."
      />
    );
  }
  return (
    <LatestCard
      title={`Prijava #${report.id}`}
      linkTo="/prijave"
      linkLabel="Sve prijave"
    >
      <ReportDetails report={report} />
    </LatestCard>
  );
};

const Home = () => {
  const { isRegular, username } = useAuthUser();
  const { state } = useLocation();
  const name = capitalize(username);
  // Isti upit koristi i odeljak "Poslednji račun" (keš), pa ne pravi dodatni zahtev
  const lastReceiptQuery = useLastReceiptQuery(isRegular);
  const noReceipts = isRegular && lastReceiptQuery.data === null;

  return (
    <PageContainer className="flex flex-col gap-10">
      <div className="flex flex-col gap-6">
        <PageHeader
          className="pb-0"
          title={
            isNewUserState(state)
              ? `Dobrodošli, ${name}!`
              : `${name}, dobrodošli nazad!`
          }
          description={
            isRegular
              ? "Dodajte račun i pratite svoju potrošnju."
              : "Pregled računa i prijava svih korisnika."
          }
        />
        {isRegular && <ReceiptImportCard />}
      </div>
      <StatsOverview noReceipts={noReceipts} />
      {isRegular ? (
        <LatestSection id="poslednji-racun" heading="Poslednji račun">
          <LastReceipt />
        </LatestSection>
      ) : (
        <LatestSection id="poslednja-prijava" heading="Poslednja prijava">
          <LastReport />
        </LatestSection>
      )}
    </PageContainer>
  );
};

export default Home;
