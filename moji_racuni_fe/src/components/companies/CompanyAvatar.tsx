import { StoreIcon } from "lucide-react";
import { cn } from "cn";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

type CompanyAvatarProps = {
  image: string | null | undefined;
  /** "xl" je za detalje preduzeća. */
  size?: "default" | "lg" | "xl";
  className?: string;
};

const CompanyAvatar = ({
  image,
  size = "lg",
  className,
}: CompanyAvatarProps) => (
  <Avatar
    size={size === "xl" ? "lg" : size}
    className={cn(
      "rounded-lg after:rounded-lg",
      size === "xl" && "size-16",
      className,
    )}
  >
    {image && (
      <AvatarImage
        src={image}
        alt=""
        className="rounded-lg bg-white object-contain p-0.5"
      />
    )}
    <AvatarFallback className="rounded-lg">
      <StoreIcon
        className={size === "xl" ? "size-7" : "size-5"}
        aria-hidden="true"
      />
    </AvatarFallback>
  </Avatar>
);

export default CompanyAvatar;
