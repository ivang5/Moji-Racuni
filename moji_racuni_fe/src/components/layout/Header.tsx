import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import {
  Building2Icon,
  ChartColumnIcon,
  ChevronDownIcon,
  CircleUserRoundIcon,
  FlagIcon,
  HouseIcon,
  LogOutIcon,
  MenuIcon,
  ReceiptTextIcon,
  ShieldCheckIcon,
  UserRoundIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import useUnseenReportsCountQuery from "@/hooks/queries/useUnseenReportsCountQuery";
import useAuth from "@/hooks/useAuth";
import useAuthUser from "@/hooks/useAuthUser";
import Logo from "@/icons/logo/Logo_bg_color.svg";
import { pluralize } from "@/lib/plural";
import { capitalize, formatCount } from "@/utils/utils";

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  adminOnly?: boolean;
};

const NAV_ITEMS: readonly NavItem[] = [
  { to: "/", label: "Početna", icon: HouseIcon, end: true },
  { to: "/statistika", label: "Statistika", icon: ChartColumnIcon },
  { to: "/racuni", label: "Računi", icon: ReceiptTextIcon },
  { to: "/preduzeca", label: "Preduzeća", icon: Building2Icon },
  { to: "/korisnici", label: "Korisnici", icon: UsersIcon, adminOnly: true },
  { to: "/prijave", label: "Prijave", icon: FlagIcon, adminOnly: true },
];

const desktopLinkClass =
  "relative flex h-9 items-center rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-accent aria-[current=page]:text-foreground aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-3 aria-[current=page]:after:-bottom-px aria-[current=page]:after:h-0.5 aria-[current=page]:after:rounded-full aria-[current=page]:after:bg-primary";

const mobileLinkClass =
  "flex items-center gap-3 rounded-md px-3 py-2.5 text-base font-medium text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-accent aria-[current=page]:text-foreground [&_svg]:size-5 [&_svg]:shrink-0 aria-[current=page]:[&_svg]:text-primary";

const UNSEEN_RESPONSES_FORMS = {
  one: "{n} nov odgovor",
  few: "{n} nova odgovora",
  other: "{n} novih odgovora",
};

/** Broj uz stavku menija; za čitač ekrana je u imenu stavke ("Moje prijave, 2 nova odgovora"). */
const CountBadge = ({ count }: { count: number }) =>
  count > 0 ? (
    <Badge aria-hidden="true" className="ml-auto tabular-nums">
      {formatCount(count)}
    </Badge>
  ) : null;

/** Tačka na dugmetu koje otvara meni sa stavkom koja ima bedž (ime dugmeta kaže zašto). */
const NotificationDot = () => (
  <span
    aria-hidden="true"
    className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-primary ring-2 ring-background"
  />
);

const Header = () => {
  const { logout } = useAuth();
  const { username, isAdmin, isRegular } = useAuthUser();
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { data: unseenCount = 0 } = useUnseenReportsCountQuery(isRegular);
  // Dodatak imenu stavke i dugmeta koje otvara meni, npr. ", 2 nova odgovora" (aria-label, jer
  // sakriven tekst u flex stavci čitač ekrana odvaja razmakom: "Moje prijave , 2 ...")
  const unseenSuffix =
    unseenCount > 0
      ? `, ${pluralize(unseenCount, UNSEEN_RESPONSES_FORMS)}`
      : "";

  const items = NAV_ITEMS.filter((item) => isAdmin || !item.adminOnly);
  const displayName = capitalize(username);
  const profileActive =
    pathname === "/profil" ||
    pathname === "/podaci" ||
    (isRegular && pathname.startsWith("/prijave"));
  const userLinks = [
    { to: "/profil", label: "Profil", icon: UserRoundIcon },
    ...(isRegular
      ? [
          {
            to: "/prijave",
            label: "Moje prijave",
            icon: FlagIcon,
            count: unseenCount,
            ariaLabel: unseenSuffix ? `Moje prijave${unseenSuffix}` : undefined,
          },
        ]
      : []),
    { to: "/podaci", label: "O podacima", icon: ShieldCheckIcon },
  ];
  const closeMobile = () => setMobileOpen(false);

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 supports-backdrop-filter:bg-background/80 supports-backdrop-filter:backdrop-blur">
      <div className="mx-auto flex h-16 max-w-360 items-center gap-6 px-5">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <img src={Logo} alt="" className="size-10" />
          <span className="font-heading text-lg font-semibold">
            Moji Računi
          </span>
        </Link>

        <nav aria-label="Glavni meni" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={desktopLinkClass}
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto hidden min-w-0 lg:block">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  aria-label={`Korisnički meni: ${displayName}${unseenSuffix}`}
                  className={cn(
                    "font-medium",
                    profileActive && "bg-accent text-foreground",
                  )}
                />
              }
            >
              <span className="relative flex">
                <CircleUserRoundIcon data-icon="inline-start" />
                {unseenCount > 0 && <NotificationDot />}
              </span>
              <span className="max-w-48 truncate">{displayName}</span>
              <ChevronDownIcon data-icon="inline-end" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {userLinks.map(
                ({ to, label, icon: Icon, count = 0, ariaLabel }) => (
                  <DropdownMenuItem
                    key={to}
                    render={<Link to={to} />}
                    aria-label={ariaLabel}
                  >
                    <Icon />
                    {label}
                    <CountBadge count={count} />
                  </DropdownMenuItem>
                ),
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => logout()}>
                <LogOutIcon />
                Odjavi se
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Otvori meni${unseenSuffix}`}
                className="ml-auto lg:hidden"
              />
            }
          >
            <span className="relative flex">
              <MenuIcon className="size-6" />
              {unseenCount > 0 && <NotificationDot />}
            </span>
          </SheetTrigger>
          <SheetContent side="right" className="w-72 gap-0">
            <SheetHeader className="border-b">
              <SheetTitle className="text-lg">Meni</SheetTitle>
            </SheetHeader>
            <nav aria-label="Glavni meni" className="overflow-y-auto p-3">
              <ul className="flex flex-col gap-1">
                {items.map(({ to, label, icon: Icon, end }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={end}
                      className={mobileLinkClass}
                      onClick={closeMobile}
                    >
                      <Icon aria-hidden="true" />
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
              <Separator className="my-3" />
              <p className="flex items-center gap-3 px-3 pb-2 text-sm text-muted-foreground">
                <CircleUserRoundIcon className="size-5" aria-hidden="true" />
                {displayName}
              </p>
              <ul className="flex flex-col gap-1">
                {userLinks.map(
                  ({ to, label, icon: Icon, count = 0, ariaLabel }) => (
                    <li key={to}>
                      <NavLink
                        to={to}
                        aria-label={ariaLabel}
                        className={mobileLinkClass}
                        onClick={closeMobile}
                      >
                        <Icon aria-hidden="true" />
                        {label}
                        <CountBadge count={count} />
                      </NavLink>
                    </li>
                  ),
                )}
                <li>
                  <button
                    type="button"
                    className={cn(mobileLinkClass, "w-full")}
                    onClick={() => {
                      closeMobile();
                      logout();
                    }}
                  >
                    <LogOutIcon aria-hidden="true" />
                    Odjavi se
                  </button>
                </li>
              </ul>
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
};

export default Header;
