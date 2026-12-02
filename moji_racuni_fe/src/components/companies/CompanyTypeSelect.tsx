import { toast } from "sonner";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useSetCompanyTypeMutation } from "@/hooks/mutations/useCompanyTypeMutations";
import type { CompanyDetail, CompanyType } from "@/types/api";

// Vrednost opcije "Bez tipa" (Select radi sa string vrednostima)
const NO_TYPE = "bez";

const toValue = (typeId: number | null) =>
  typeId === null ? NO_TYPE : String(typeId);

type CompanyTypeSelectProps = {
  company: CompanyDetail;
  types: CompanyType[];
};

const CompanyTypeSelect = ({ company, types }: CompanyTypeSelectProps) => {
  const { mutate, isPending, variables } = useSetCompanyTypeMutation();
  const savedTypeId = company.type?.id ?? null;
  const shownTypeId = isPending && variables ? variables.type : savedTypeId;

  const items = [
    { value: NO_TYPE, label: "Bez tipa" },
    ...types.map((type) => ({ value: String(type.id), label: type.name })),
  ];
  // Tipovi se možda još učitavaju, a tip preduzeća je već poznat iz detalja
  if (company.type && !types.some((type) => type.id === company.type?.id)) {
    items.push({ value: String(company.type.id), label: company.type.name });
  }

  const changeType = (value: string | null) => {
    if (value === null) {
      return;
    }
    const typeId = value === NO_TYPE ? null : Number(value);
    if (typeId === savedTypeId) {
      return;
    }
    mutate(
      { tin: company.tin, type: typeId },
      {
        onSuccess: () => toast.success("Tip preduzeća je sačuvan."),
        onError: () =>
          toast.error("Tip preduzeća nije promenjen, pokušajte ponovo."),
      },
    );
  };

  return (
    <Field>
      <FieldLabel htmlFor="preduzece-tip">Tip preduzeća</FieldLabel>
      <div className="flex items-center gap-2">
        <Select
          items={items}
          value={toValue(shownTypeId)}
          onValueChange={changeType}
          // Dok se čuva, izbor se ne menja, ali polje zadržava fokus (za razliku od disabled)
          readOnly={isPending}
        >
          <SelectTrigger
            id="preduzece-tip"
            aria-describedby="preduzece-tip-opis"
            aria-busy={isPending || undefined}
            className="w-full sm:w-72"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isPending && (
          <Spinner
            className="size-4 text-muted-foreground"
            aria-label="Čuvanje tipa"
          />
        )}
      </div>
      <FieldDescription id="preduzece-tip-opis">
        {types.length > 0
          ? "Tip vidite samo vi; po njemu filtrirate preduzeća i pratite statistiku."
          : "Još nemate nijedan tip. Tipove dodajete preko dugmeta „Tipovi preduzeća” na stranici."}
      </FieldDescription>
    </Field>
  );
};

export default CompanyTypeSelect;
