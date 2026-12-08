import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ChevronRightIcon, KeyRoundIcon, PencilIcon } from "lucide-react";
import { cn } from "cn";
import EmptyState from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import PasswordChangeDialog from "@/components/profile/PasswordChangeDialog";
import PendingEmailNotice from "@/components/profile/PendingEmailNotice";
import ProfileInfoDialog from "@/components/profile/ProfileInfoDialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import useUserByIdQuery from "@/hooks/queries/useUserByIdQuery";
import useAuthUser from "@/hooks/useAuthUser";
import type { UserRole } from "@/types/api";
import { apiDateFormatter } from "@/utils/utils";

const ROLE_LABELS: Record<UserRole, string> = {
  REGULAR: "Korisnik",
  ADMIN: "Administrator",
};

type ProfileDialog = "info" | "password" | null;

const ProfileDetail = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div className="flex min-w-0 flex-col gap-1">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="text-base font-medium break-words">{children}</dd>
  </div>
);

const Profile = () => {
  const { userId, isRegular } = useAuthUser();
  const { data: user, isLoading, refetch } = useUserByIdQuery(userId);
  const [dialog, setDialog] = useState<ProfileDialog>(null);

  const dialogOpenChange = (name: Exclude<ProfileDialog, null>) => {
    return (open: boolean) => setDialog(open ? name : null);
  };

  let content: ReactNode;
  if (user) {
    content = (
      <>
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-lg">Podaci naloga</CardTitle>
            <CardDescription>
              Korisničko ime i email možete promeniti u bilo kom trenutku; nova
              email adresa važi kada je potvrdite.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <dl className="grid gap-4 sm:grid-cols-2">
              <ProfileDetail label="Korisničko ime">
                {user.username}
              </ProfileDetail>
              <ProfileDetail label="Email">{user.email}</ProfileDetail>
              <ProfileDetail label="Korisnik od">
                {apiDateFormatter(user.date_joined)}
              </ProfileDetail>
              <ProfileDetail label="Uloga">
                <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
              </ProfileDetail>
            </dl>
            {user.pendingEmail && <PendingEmailNotice user={user} />}
          </CardContent>
          <CardFooter className="flex-wrap gap-2">
            <Button onClick={() => setDialog("info")}>
              <PencilIcon data-icon="inline-start" />
              Izmeni podatke
            </Button>
            <Button variant="outline" onClick={() => setDialog("password")}>
              <KeyRoundIcon data-icon="inline-start" />
              Promeni lozinku
            </Button>
            {isRegular && (
              <Link
                to="/prijave"
                className={cn(
                  buttonVariants({ variant: "link" }),
                  "sm:ml-auto",
                )}
              >
                Moje prijave
                <ChevronRightIcon data-icon="inline-end" />
              </Link>
            )}
          </CardFooter>
        </Card>
        <ProfileInfoDialog
          user={user}
          open={dialog === "info"}
          onOpenChange={dialogOpenChange("info")}
        />
        <PasswordChangeDialog
          user={user}
          open={dialog === "password"}
          onOpenChange={dialogOpenChange("password")}
        />
      </>
    );
  } else if (isLoading) {
    content = <LoadingState label="Učitavanje profila..." />;
  } else {
    content = (
      <EmptyState
        className="max-w-2xl"
        title="Podaci profila nisu učitani"
        description="Došlo je do greške pri učitavanju korisničkih informacija."
        action={
          <Button variant="outline" onClick={() => refetch()}>
            Pokušaj ponovo
          </Button>
        }
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader title="Profil" description="Pregled i izmena vašeg naloga." />
      {content}
    </PageContainer>
  );
};

export default Profile;
