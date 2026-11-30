import { useState } from "react";
import { useSearchParams } from "react-router";
import { FlagIcon, InboxIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import DatePicker from "@/components/common/DatePicker";
import DateRangePicker from "@/components/common/DateRangePicker";
import EmptyState from "@/components/common/EmptyState";
import InfoHint from "@/components/common/InfoHint";
import ListPagination from "@/components/common/ListPagination";
import {
  CardGridSkeleton,
  LoadingState,
} from "@/components/common/LoadingState";
import ResponsiveDialog from "@/components/common/ResponsiveDialog";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getPresetRange,
  toApiDateRange,
  type DateRangeValue,
} from "@/lib/dateRanges";
import { dateFormatter } from "@/utils/utils";

// Zajedničke komponente aplikacije (src/components/common i layout) na stranici /_ui.

const ITEMS = Array.from({ length: 24 }, (_, index) => ({
  name: `Stavka ${index + 1} — Hleb beli 500g (Đ)`,
  quantity: (index % 3) + 1,
  total: ((index + 1) * 87.5).toFixed(2),
}));

const PreviewBlock = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
    <h3 className="font-heading text-sm font-semibold text-muted-foreground">
      {title}
    </h3>
    {children}
  </div>
);

const CommonPreview = () => {
  const [day, setDay] = useState<Date | undefined>();
  const [range, setRange] = useState<DateRangeValue>(() =>
    getPresetRange("thisMonth"),
  );
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [detailsConfirmOpen, setDetailsConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [searchParams] = useSearchParams();
  const page = Number(searchParams.get("strana") ?? 1);
  const apiRange = toApiDateRange(range);

  const deleteReceipt = () => {
    setDeleting(true);
    setTimeout(() => {
      setDeleting(false);
      setConfirmOpen(false);
      setDetailsConfirmOpen(false);
      setDetailsOpen(false);
      toast.success("Račun je uspešno obrisan.");
    }, 1000);
  };

  return (
    <div className="flex flex-col gap-4">
      <PreviewBlock title="PageHeader">
        <PageHeader
          className="pb-0"
          title="Pregled računa"
          description="Svi računi koje ste uneli, od najnovijeg."
          actions={
            <Button>
              <PlusIcon data-icon="inline-start" />
              Dodaj račun
            </Button>
          }
        />
      </PreviewBlock>

      <div className="grid gap-4 md:grid-cols-2">
        <PreviewBlock title="DatePicker i InfoHint">
          <Field>
            <div className="flex items-center gap-1">
              <FieldLabel htmlFor="ui-date">Datum računa</FieldLabel>
              <InfoHint>
                <p>
                  Za dodavanje novog računa unesite link koji dobijete
                  skeniranjem QR koda sa fiskalnog računa.
                </p>
                <p>
                  Ukoliko unesete validan link, a dobijete grešku, izdavalac
                  računa verovatno još uvek nije uneo račun u sistem.
                </p>
              </InfoHint>
            </div>
            <DatePicker id="ui-date" value={day} onChange={setDay} />
          </Field>
          <p className="text-sm text-muted-foreground">
            Izabrano: {day ? dateFormatter(day) : "—"}
          </p>
        </PreviewBlock>

        <PreviewBlock title="DateRangePicker">
          <Field>
            <FieldLabel htmlFor="ui-range">Period</FieldLabel>
            <DateRangePicker id="ui-range" value={range} onChange={setRange} />
          </Field>
          <p className="text-sm text-muted-foreground">
            API: dateFrom={apiRange.dateFrom}, dateTo={apiRange.dateTo}
          </p>
        </PreviewBlock>
      </div>

      <PreviewBlock title="ResponsiveDialog (Drawer ispod md) i ConfirmDialog">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setDetailsOpen(true)}>
            Detalji računa
          </Button>
          <ConfirmDialog
            trigger={
              <Button variant="destructive">
                <Trash2Icon data-icon="inline-start" />
                Potvrda brisanja
              </Button>
            }
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Obrisati račun?"
            description="Račun i sve njegove stavke se trajno brišu."
            confirmLabel="Obriši"
            destructive
            pending={deleting}
            onConfirm={deleteReceipt}
          />
        </div>
        <ResponsiveDialog
          open={detailsOpen}
          onOpenChange={setDetailsOpen}
          title="Račun #699"
          description="Market Šumadija, 25/11/2026 - 07:49:12"
          className="sm:max-w-2xl"
          footer={
            <>
              <Button variant="outline">
                <FlagIcon data-icon="inline-start" />
                Prijavi nepravilnost
              </Button>
              <Button
                variant="destructive"
                onClick={() => setDetailsConfirmOpen(true)}
              >
                <Trash2Icon data-icon="inline-start" />
                Obriši račun
              </Button>
            </>
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Naziv</TableHead>
                <TableHead className="text-right">Kol.</TableHead>
                <TableHead className="text-right">Ukupno</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ITEMS.map((item) => (
                <TableRow key={item.name}>
                  <TableCell className="whitespace-normal">
                    {item.name}
                  </TableCell>
                  <TableCell className="text-right">{item.quantity}</TableCell>
                  <TableCell className="text-right">{item.total}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ResponsiveDialog>
        {/* Bez okidača: otvara se iz dijaloga, fokus se vraća na dugme "Obriši račun" */}
        <ConfirmDialog
          open={detailsConfirmOpen}
          onOpenChange={setDetailsConfirmOpen}
          title="Obrisati račun?"
          description="Račun i sve njegove stavke se trajno brišu."
          confirmLabel="Obriši"
          destructive
          pending={deleting}
          onConfirm={deleteReceipt}
        />
      </PreviewBlock>

      <PreviewBlock title="ListPagination (URL: ?strana=N)">
        <ListPagination
          page={page}
          pageCount={12}
          getHref={(nextPage) => `/_ui?strana=${nextPage}`}
        />
      </PreviewBlock>

      <div className="grid gap-4 md:grid-cols-2">
        <PreviewBlock title="LoadingState">
          <LoadingState label="Učitavanje računa..." />
        </PreviewBlock>
        <PreviewBlock title="EmptyState">
          <EmptyState
            icon={<InboxIcon />}
            title="Nema računa"
            description="Dodajte prvi račun preko linka sa QR koda."
            action={
              <Button size="sm">
                <PlusIcon data-icon="inline-start" />
                Dodaj račun
              </Button>
            }
          />
        </PreviewBlock>
      </div>

      <PreviewBlock title="CardGridSkeleton">
        <CardGridSkeleton count={3} />
      </PreviewBlock>
    </div>
  );
};

export default CommonPreview;
