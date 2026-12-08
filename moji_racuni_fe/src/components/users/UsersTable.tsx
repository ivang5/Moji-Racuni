import { useState } from "react";
import { cn } from "cn";
import { toast } from "sonner";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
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
import useUpdateUserMutation from "@/hooks/mutations/useUpdateUserMutation";
import type { User } from "@/types/api";
import { apiDateFormatter } from "@/utils/utils";

const UsersTable = ({ users }: { users: User[] }) => {
  const [target, setTarget] = useState<User | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { mutateAsync: updateUser, isPending } = useUpdateUserMutation();
  const blocking = target?.is_active ?? true;

  const requestToggle = (user: User) => {
    setTarget(user);
    setConfirmOpen(true);
  };

  const toggleActive = async () => {
    if (!target) {
      return;
    }
    let updated;
    try {
      updated = await updateUser({
        id: target.id,
        input: {
          username: target.username,
          email: target.email,
          is_active: !target.is_active,
        },
      });
    } catch {
      toast.error("Status korisnika nije promenjen, pokušajte ponovo.");
      return;
    }
    setConfirmOpen(false);
    toast.success(
      updated.is_active
        ? `Korisnik ${updated.username} je odblokiran.`
        : `Korisnik ${updated.username} je blokiran.`,
    );
  };

  return (
    <>
      <div className="rounded-xl border bg-card">
        <Table>
          <TableCaption className="sr-only">
            Korisnici; prekidač u koloni Status blokira ili odblokira nalog.
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="hidden w-16 pl-4 sm:table-cell">
                ID
              </TableHead>
              <TableHead className="pl-4 sm:pl-2">Korisnik</TableHead>
              <TableHead className="hidden md:table-cell">Email</TableHead>
              <TableHead className="hidden sm:table-cell">
                Registrovan
              </TableHead>
              <TableHead className="pr-4 text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow
                key={user.id}
                className={cn(!user.is_active && "bg-muted/40")}
              >
                <TableCell className="hidden pl-4 text-muted-foreground tabular-nums sm:table-cell">
                  {user.id}
                </TableCell>
                <TableCell className="pl-4 whitespace-normal sm:pl-2">
                  <span className="font-medium break-all">{user.username}</span>
                  <span className="text-muted-foreground tabular-nums sm:hidden">
                    {" "}
                    #{user.id}
                  </span>
                  <span className="block break-all text-muted-foreground md:hidden">
                    {user.email}
                  </span>
                  {!user.emailVerified && (
                    <Badge variant="outline" className="mt-1 flex w-fit">
                      Email nije potvrđen
                    </Badge>
                  )}
                  {/* Uzak ekran: status je ispod imena, a u koloni Status je samo prekidač */}
                  {!user.is_active && (
                    <span
                      aria-hidden="true"
                      className="block font-medium text-destructive sm:hidden"
                    >
                      Blokiran
                    </span>
                  )}
                </TableCell>
                <TableCell className="hidden break-all whitespace-normal md:table-cell">
                  {user.email}
                </TableCell>
                <TableCell className="hidden tabular-nums sm:table-cell">
                  {apiDateFormatter(user.date_joined)}
                </TableCell>
                <TableCell className="pr-4">
                  <div className="flex items-center justify-end gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "hidden sm:inline",
                        !user.is_active && "font-medium text-destructive",
                      )}
                    >
                      {user.is_active ? "Aktivan" : "Blokiran"}
                    </span>
                    <Switch
                      checked={user.is_active}
                      aria-label={`Aktivan nalog: ${user.username}`}
                      onCheckedChange={() => requestToggle(user)}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={
          blocking
            ? `Blokirati korisnika ${target?.username ?? ""}?`
            : `Odblokirati korisnika ${target?.username ?? ""}?`
        }
        description={
          blocking
            ? "Korisnik više neće moći da se prijavi ni da koristi aplikaciju. Njegovi podaci ostaju sačuvani."
            : "Korisnik će ponovo moći da se prijavi."
        }
        confirmLabel={blocking ? "Blokiraj" : "Odblokiraj"}
        destructive={blocking}
        pending={isPending}
        onConfirm={toggleActive}
      />
    </>
  );
};

export default UsersTable;
