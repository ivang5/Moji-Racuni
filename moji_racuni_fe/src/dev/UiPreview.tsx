import { useState, type ReactNode } from "react";
import {
  BellIcon,
  ChevronDownIcon,
  InboxIcon,
  PlusIcon,
  ReceiptTextIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react";
import { srLatn } from "react-day-picker/locale";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

// Pregled shadcn komponenti i brend tokena; ruta /_ui postoji samo u dev modu.

const COLOR_TOKENS = [
  ["background", "foreground"],
  ["card", "card-foreground"],
  ["primary", "primary-foreground"],
  ["secondary", "secondary-foreground"],
  ["muted", "muted-foreground"],
  ["accent", "accent-foreground"],
  ["destructive", "primary-foreground"],
  ["warning", "warning-foreground"],
  ["border", "foreground"],
  ["input", "foreground"],
  ["ring", "foreground"],
] as const;

const CHART_TOKENS = [
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
] as const;

const SORT_ITEMS = [
  { label: "Datum", value: "date" },
  { label: "Ukupan iznos", value: "totalPrice" },
  { label: "PDV", value: "totalVat" },
];

const RECEIPTS = [
  {
    id: 699,
    company: "Market Šumadija",
    date: "25.11.2026.",
    total: "2.082,08",
  },
  { id: 670, company: "Mesara Ćevap", date: "08.11.2026.", total: "3.202,69" },
  { id: 673, company: "Pekara Kod Đure", date: "06.11.2026.", total: "516,65" },
];

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-4">
    <h2 className="font-heading text-xl font-semibold">{title}</h2>
    {children}
  </section>
);

const UiPreview = () => {
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [notifications, setNotifications] = useState(true);

  return (
    <TooltipProvider>
      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-4 pt-28 pb-16 text-foreground">
        <header className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl font-bold">UI pregled</h1>
          <p className="text-muted-foreground">
            shadcn/ui (Base UI) komponente u brend temi. Latinica sa
            dijakriticima: č ć š ž đ Č Ć Š Ž Đ.
          </p>
        </header>

        <Section title="Boje">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {COLOR_TOKENS.map(([bg, fg]) => (
              <div
                key={bg}
                className="flex h-20 flex-col justify-end rounded-lg border p-3 text-sm"
                style={{ background: `var(--${bg})`, color: `var(--${fg})` }}
              >
                <span className="font-semibold">--{bg}</span>
                <span className="opacity-80">tekst: --{fg}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            {CHART_TOKENS.map((token) => (
              <div
                key={token}
                className="h-10 flex-1 rounded-md"
                style={{ background: `var(--${token})` }}
                title={`--${token}`}
              />
            ))}
          </div>
        </Section>

        <Section title="Tipografija">
          <div className="flex flex-col gap-2">
            <p className="font-heading text-4xl font-bold">
              Poppins — Pregled računa
            </p>
            <p className="font-heading text-2xl font-semibold">
              Najposećenija preduzeća
            </p>
            <p className="text-lg">
              Source Sans Pro — Ukupno potrošeno u novembru: 95.572,06 RSD
            </p>
            <p className="text-sm text-muted-foreground">
              Sitan prigušen tekst (muted-foreground).{" "}
              <a
                className="text-primary underline-offset-4 hover:underline"
                href="#"
              >
                Link u primarnoj boji
              </a>
            </p>
          </div>
        </Section>

        <Section title="Dugmad i bedževi">
          <div className="flex flex-wrap items-center gap-2">
            <Button>
              <PlusIcon data-icon="inline-start" />
              Dodaj račun
            </Button>
            <Button variant="secondary">Sekundarno</Button>
            <Button variant="outline">Okvir</Button>
            <Button variant="ghost">Bez pozadine</Button>
            <Button variant="destructive">
              <Trash2Icon data-icon="inline-start" />
              Obriši
            </Button>
            <Button variant="link">Link</Button>
            <Button disabled>Onemogućeno</Button>
            <Button size="sm">Malo</Button>
            <Button size="lg">Veliko</Button>
            <Button size="icon" aria-label="Pretraga">
              <SearchIcon />
            </Button>
            <Button disabled>
              <Spinner data-icon="inline-start" />
              Učitavanje
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge>Primarni</Badge>
            <Badge variant="secondary">Sekundarni</Badge>
            <Badge variant="outline">Okvir</Badge>
            <Badge variant="destructive">Zatvorena</Badge>
            <Badge className="bg-warning text-warning-foreground">
              Nepročitano
            </Badge>
          </div>
        </Section>

        <Section title="Forme">
          <FieldGroup className="max-w-md">
            <Field>
              <FieldLabel htmlFor="ui-link">Link fiskalnog računa</FieldLabel>
              <Input
                id="ui-link"
                placeholder="https://suf.purs.gov.rs/v/?vl=..."
              />
              <FieldDescription>
                Link sa QR koda na fiskalnom računu.
              </FieldDescription>
            </Field>
            <Field data-invalid>
              <FieldLabel htmlFor="ui-username">Korisničko ime</FieldLabel>
              <Input id="ui-username" aria-invalid defaultValue="qa" />
              <FieldError>
                Korisničko ime mora imati bar 4 karaktera.
              </FieldError>
            </Field>
            <Field>
              <FieldLabel htmlFor="ui-request">Opis nepravilnosti</FieldLabel>
              <Textarea id="ui-request" placeholder="Šta nije u redu?" />
            </Field>
            <Field>
              <FieldLabel>Sortiraj po</FieldLabel>
              <Select items={SORT_ITEMS} defaultValue="date">
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {SORT_ITEMS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field orientation="horizontal">
              <Switch
                id="ui-notifications"
                checked={notifications}
                onCheckedChange={setNotifications}
              />
              <Label htmlFor="ui-notifications">Obaveštenja o prijavama</Label>
            </Field>
          </FieldGroup>
        </Section>

        <Section title="Dijalozi i plutajući sadržaj">
          <div className="flex flex-wrap gap-2">
            <Dialog>
              <DialogTrigger render={<Button variant="outline" />}>
                Dijalog
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Račun #699</DialogTitle>
                  <DialogDescription>
                    Market Šumadija, 25.11.2026. u 07:49
                  </DialogDescription>
                </DialogHeader>
                <p>Ukupno: 2.082,08 RSD</p>
                <DialogFooter>
                  <DialogClose render={<Button variant="outline" />}>
                    Zatvori
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <AlertDialog>
              <AlertDialogTrigger render={<Button variant="destructive" />}>
                Potvrda brisanja
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Obrisati račun?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Račun i njegove stavke se trajno brišu.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Otkaži</AlertDialogCancel>
                  <AlertDialogAction variant="destructive">
                    Obriši
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <Sheet>
              <SheetTrigger render={<Button variant="outline" />}>
                Bočni panel
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Filteri</SheetTitle>
                  <SheetDescription>Suzite listu računa.</SheetDescription>
                </SheetHeader>
                <div className="flex flex-col gap-3 px-4">
                  <Label htmlFor="ui-sheet-tin">PIB</Label>
                  <Input id="ui-sheet-tin" placeholder="900000001" />
                </div>
                <SheetFooter>
                  <SheetClose render={<Button />}>Primeni</SheetClose>
                </SheetFooter>
              </SheetContent>
            </Sheet>

            <Popover>
              <PopoverTrigger render={<Button variant="outline" />}>
                Popover
              </PopoverTrigger>
              <PopoverContent>
                <PopoverHeader>
                  <PopoverTitle>Tip preduzeća</PopoverTitle>
                  <PopoverDescription>
                    Npr. Market, Restoran, Apoteka.
                  </PopoverDescription>
                </PopoverHeader>
              </PopoverContent>
            </Popover>

            <Tooltip>
              <TooltipTrigger render={<Button variant="outline" />}>
                Tooltip
              </TooltipTrigger>
              <TooltipContent>Preuzmi statistiku kao PDF</TooltipContent>
            </Tooltip>

            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" />}>
                Qa_regular
                <ChevronDownIcon data-icon="inline-end" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Nalog</DropdownMenuLabel>
                  <DropdownMenuItem>Profil</DropdownMenuItem>
                  <DropdownMenuItem>Moje prijave</DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive">
                  Odjava
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="outline"
              onClick={() =>
                toast.success("Račun je dodat", {
                  description: "Market Šumadija, 2.082,08 RSD",
                })
              }
            >
              <BellIcon data-icon="inline-start" />
              Obaveštenje
            </Button>
          </div>
        </Section>

        <Section title="Kartice, tabovi i prekidači">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Potrošnja ovog meseca</CardTitle>
                <CardDescription>U odnosu na prošli mesec</CardDescription>
                <CardAction>
                  <Badge variant="secondary">+12%</Badge>
                </CardAction>
              </CardHeader>
              <CardContent>
                <p className="font-heading text-3xl font-bold">12.430,50 RSD</p>
              </CardContent>
              <CardFooter className="gap-2">
                <Avatar>
                  <AvatarFallback>QA</AvatarFallback>
                </Avatar>
                <span className="text-sm text-muted-foreground">
                  qa_regular
                </span>
              </CardFooter>
            </Card>
            <Card>
              <CardContent className="flex flex-col gap-4">
                <Tabs defaultValue="month">
                  <TabsList>
                    <TabsTrigger value="month">Mesec</TabsTrigger>
                    <TabsTrigger value="year">Godina</TabsTrigger>
                    <TabsTrigger value="all">Sve</TabsTrigger>
                  </TabsList>
                  <TabsContent value="month">Statistika za mesec.</TabsContent>
                  <TabsContent value="year">Statistika za godinu.</TabsContent>
                  <TabsContent value="all">
                    Statistika za sve vreme.
                  </TabsContent>
                </Tabs>
                <Separator />
                <ToggleGroup defaultValue={["spent"]} variant="outline">
                  <ToggleGroupItem value="spent">Potrošnja</ToggleGroupItem>
                  <ToggleGroupItem value="visits">Posete</ToggleGroupItem>
                </ToggleGroup>
              </CardContent>
            </Card>
          </div>
        </Section>

        <Section title="Tabela i paginacija">
          <Table>
            <TableCaption>Poslednji računi</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Račun</TableHead>
                <TableHead>Preduzeće</TableHead>
                <TableHead>Datum</TableHead>
                <TableHead className="text-right">Ukupno</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {RECEIPTS.map((receipt) => (
                <TableRow key={receipt.id}>
                  <TableCell className="font-medium">#{receipt.id}</TableCell>
                  <TableCell>{receipt.company}</TableCell>
                  <TableCell>{receipt.date}</TableCell>
                  <TableCell className="text-right">{receipt.total}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious href="#" text="Prethodna" />
              </PaginationItem>
              <PaginationItem>
                <PaginationLink href="#" isActive>
                  1
                </PaginationLink>
              </PaginationItem>
              <PaginationItem>
                <PaginationLink href="#">2</PaginationLink>
              </PaginationItem>
              <PaginationItem>
                <PaginationEllipsis />
              </PaginationItem>
              <PaginationItem>
                <PaginationNext href="#" text="Sledeća" />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </Section>

        <Section title="Kalendar, učitavanje i prazno stanje">
          <div className="flex flex-wrap items-start gap-6">
            <Calendar
              mode="single"
              selected={date}
              onSelect={setDate}
              locale={srLatn}
              className="rounded-lg border"
            />
            <div className="flex w-64 flex-col gap-3">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner /> Učitavanje računa…
              </div>
            </div>
            <Empty className="max-w-sm border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <InboxIcon />
                </EmptyMedia>
                <EmptyTitle>Nema računa</EmptyTitle>
                <EmptyDescription>
                  Dodajte prvi račun preko linka sa QR koda.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button size="sm">
                  <ReceiptTextIcon data-icon="inline-start" />
                  Dodaj račun
                </Button>
              </EmptyContent>
            </Empty>
          </div>
        </Section>
      </main>
      {/* Bez tamne teme: inače sonner prati temu OS-a i opis postaje svetao na beloj pozadini */}
      <Toaster theme="light" />
    </TooltipProvider>
  );
};

export default UiPreview;
