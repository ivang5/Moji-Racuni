import { Link } from "react-router";
import { FileQuestionIcon, HouseIcon } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import PageContainer from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";

const NotFound = () => (
  <PageContainer className="flex flex-1 items-center justify-center">
    <EmptyState
      className="max-w-xl"
      headingLevel={1}
      icon={<FileQuestionIcon />}
      title="Stranica nije pronađena (404)"
      description="Izvinite, stranica koju tražite ne postoji ili je premeštena."
      action={
        <Button nativeButton={false} render={<Link to="/" />}>
          <HouseIcon data-icon="inline-start" />
          Nazad na početnu
        </Button>
      }
    />
  </PageContainer>
);

export default NotFound;
