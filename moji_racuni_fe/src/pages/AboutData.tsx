import type { ReactNode } from "react";
import { Link } from "react-router";
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import { CONTACT_EMAIL, SOURCE_CODE_URL } from "@/config";

const LINK_CLASS =
  "font-medium text-primary underline underline-offset-4 hover:no-underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-3">
    <h2 className="font-heading text-xl font-semibold">{title}</h2>
    {children}
  </section>
);

const List = ({ children }: { children: ReactNode }) => (
  <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-muted-foreground">
    {children}
  </ul>
);

/** O podacima (/podaci): šta aplikacija čuva i ko to vidi; dostupna i bez prijave. */
const AboutData = () => (
  <PageContainer>
    <PageHeader
      title="O podacima"
      description="Šta aplikacija čuva, ko to vidi i kako da obrišete nalog."
    />
    <div className="flex max-w-prose flex-col gap-8 text-base/relaxed">
      <p>
        Moji Računi je nekomercijalni hobi projekat. Ovde je, bez pravnog
        jezika, opisano šta aplikacija čuva kada je koristite i ko može da vidi
        te podatke.
      </p>

      <Section title="Šta se čuva">
        <List>
          <li>
            <strong>Nalog:</strong> korisničko ime, email adresa, vreme
            registracije i poslednje prijave. Lozinka se ne čuva kao tekst, nego
            samo kao heš (otisak iz kog ne može da se pročita). Email adresa
            služi samo za poruke o nalogu (potvrda adrese, nova lozinka), bez
            reklama.
          </li>
          <li>
            <strong>Računi:</strong> kada unesete link sa QR koda, server sa
            sajta Poreske uprave (suf.purs.gov.rs) preuzima račun i čuva
            prodavnicu i prodajno mesto, vreme kupovine, stavke sa cenama i
            količinama, ukupan iznos i porez, kao i sam link.
          </li>
          <li>
            <strong>Tipovi preduzeća</strong> koje napravite i dodelite
            preduzećima.
          </li>
          <li>
            <strong>Prijave nepravilnosti</strong> koje pošaljete i odgovori na
            njih.
          </li>
          <li>
            <strong>Tehnički zapisi:</strong> kao i svaki sajt, server beleži
            zahteve (IP adresa, vreme, adresa stranice) radi rada i bezbednosti
            aplikacije. Ti zapisi se čuvaju ograničeno vreme.
          </li>
        </List>
      </Section>

      <Section title="U vašem browser-u">
        <p>
          Posle prijave browser čuva tokene za prijavu, da ne morate da se
          prijavljujete pri svakom otvaranju aplikacije; odjava ih briše.
          Aplikacija nema kolačiće za praćenje, analitiku ni reklame i ne
          učitava ništa sa drugih sajtova.
        </p>
        <p>
          Kamera se koristi samo dok je otvoren skener QR koda. Slika se
          obrađuje u vašem browser-u i ne šalje se nigde; serveru stiže samo
          link sa računa.
        </p>
      </Section>

      <Section title="Ko vidi podatke">
        <List>
          <li>Vi vidite samo svoje podatke; drugi korisnici ih ne vide.</li>
          <li>
            Administrator vidi podatke svih korisnika (račune sa stavkama,
            prijave, korisnička imena i email adrese), da bi mogao da uoči
            moguće greške i unapredi aplikaciju. Može i da blokira nalog.
          </li>
          <li>
            Preduzeća i prodajna mesta (naziv, PIB, adresa) su zajednička za sve
            korisnike, jer su to javni podaci sa računa.
          </li>
        </List>
      </Section>

      <Section title="Kome se podaci daju">
        <p>
          Nikome. Podaci se ne prodaju i ne dele ni sa kim, i tako će zauvek
          ostati.
        </p>
      </Section>

      <Section title="Koliko dugo se čuvaju">
        <p>
          Dok ne obrišete nalog. Rezervne kopije baze se čuvaju ograničeno
          vreme, pa obrisani podaci iz njih nestaju kada te kopije isteknu.
        </p>
      </Section>

      <Section title="Brisanje naloga">
        <p>
          Nalog možete obrisati sami, na stranici{" "}
          <Link to="/profil" className={LINK_CLASS}>
            Profil
          </Link>{" "}
          (dugme „Obriši nalog” i vaša lozinka). Odmah i trajno se brišu nalog,
          svi računi sa stavkama, prijave i vaši tipovi preduzeća. Preduzeća i
          prodajna mesta ostaju, jer su zajednička.
        </p>
        <p>
          Ako ne možete da pristupite nalogu (na primer, blokiran je), pišite na
          adresu ispod.
        </p>
      </Section>

      <Section title="Otvoren kod i sopstvena kopija">
        <p>
          Aplikacija je otvorenog koda i on je javno dostupan na{" "}
          <a href={SOURCE_CODE_URL} className={LINK_CLASS}>
            GitHub-u
          </a>
          , pa svako može da pokrene sopstvenu kopiju na svom serveru ili
          računaru. Ako imate tu mogućnost, preporučujemo vam da to uradite:
          tada su svi vaši podaci samo kod vas i potpuno privatni.
        </p>
      </Section>

      <Section title="Kontakt">
        <p>
          Pitanja o podacima i zahteve šaljite na{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className={LINK_CLASS}>
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </Section>
    </div>
  </PageContainer>
);

export default AboutData;
