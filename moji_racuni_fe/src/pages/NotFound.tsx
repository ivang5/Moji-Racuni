import { Link } from "react-router";
import { FileQuestionIcon, HouseIcon } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import PageContainer from "@/components/layout/PageContainer";
import { buttonVariants } from "@/components/ui/button";

const NotFound = () => (
  <PageContainer className="flex flex-1 items-center justify-center">
    <EmptyState
      className="max-w-xl"
      headingLevel={1}
      icon={<FileQuestionIcon />}
      title="Stranica nije pronađena (404)"
      description="Izvinite, stranica koju tražite ne postoji ili je premeštena."
      action={
        <Link to="/" className={buttonVariants()}>
          <HouseIcon data-icon="inline-start" />
          Nazad na početnu
        </Link>
      }
    />
  </PageContainer>
);

export default NotFound;
