import type { ReactNode } from "react";
import {
  Page,
  View,
  Text,
  Document,
  StyleSheet,
  Image,
  Font,
} from "@react-pdf/renderer";
import poppinsLatin500 from "@fontsource/poppins/files/poppins-latin-500-normal.woff";
import poppinsLatin600 from "@fontsource/poppins/files/poppins-latin-600-normal.woff";
import poppinsLatinExt500 from "@fontsource/poppins/files/poppins-latin-ext-500-normal.woff";
import poppinsLatinExt600 from "@fontsource/poppins/files/poppins-latin-ext-600-normal.woff";
import sourceSansCyrillic400 from "@fontsource/source-sans-pro/files/source-sans-pro-cyrillic-400-normal.woff";
import sourceSansCyrillic600 from "@fontsource/source-sans-pro/files/source-sans-pro-cyrillic-600-normal.woff";
import sourceSansLatin400 from "@fontsource/source-sans-pro/files/source-sans-pro-latin-400-normal.woff";
import sourceSansLatin600 from "@fontsource/source-sans-pro/files/source-sans-pro-latin-600-normal.woff";
import sourceSansLatinExt400 from "@fontsource/source-sans-pro/files/source-sans-pro-latin-ext-400-normal.woff";
import sourceSansLatinExt600 from "@fontsource/source-sans-pro/files/source-sans-pro-latin-ext-600-normal.woff";
import { dateFormatter, formatPrice } from "../utils/utils";
import Logo from "../icons/logo/Logo_bg_color.png";
import type { StatPlots, StatsSummary } from "../types/api";

const averageFormat = new Intl.NumberFormat("sr-Latn-RS", {
  maximumFractionDigits: 1,
});

type ReviewProps = {
  statPlots: StatPlots;
  baseStats: StatsSummary;
  period: string;
  showCompanyTypes: boolean;
};

// Fontovi aplikacije se učitavaju iz same aplikacije (@fontsource), bez spoljnih zahteva. Fajlovi su
// podeljeni po pismu (č, ć, š, ž, đ su u "latin-ext"), a react-pdf svaki znak uzima iz prve porodice
// u `fontFamily` koja ga ima, pa je svaki podskup posebna porodica.
const registerSubsets = (
  family: string,
  subsets: Record<string, Record<number, string>>,
) =>
  Object.entries(subsets).map(([subset, files]) => {
    const name = `${family} ${subset}`;
    Font.register({
      family: name,
      fonts: Object.entries(files).map(([fontWeight, src]) => ({
        src,
        fontWeight: Number(fontWeight),
      })),
    });
    return name;
  });

/** Naslovi (stalan tekst, samo latinica). */
const HEADING_FONT = registerSubsets("Poppins", {
  latin: { 500: poppinsLatin500, 600: poppinsLatin600 },
  "latin-ext": { 500: poppinsLatinExt500, 600: poppinsLatinExt600 },
});

/** Ostali tekst; nazivi preduzeća i stavki sa PURS-a mogu biti i na ćirilici. */
const TEXT_FONT = registerSubsets("Source Sans Pro", {
  latin: { 400: sourceSansLatin400, 600: sourceSansLatin600 },
  "latin-ext": { 400: sourceSansLatinExt400, 600: sourceSansLatinExt600 },
  cyrillic: { 400: sourceSansCyrillic400, 600: sourceSansCyrillic600 },
});

const styles = StyleSheet.create({
  page: {
    fontFamily: TEXT_FONT,
  },
  thirdWidth: {
    marginLeft: 2,
    marginRight: 2,
    width: "33%",
    textAlign: "center",
  },
  title: {
    marginTop: 10,
    fontFamily: HEADING_FONT,
    fontSize: 26,
    textAlign: "center",
    fontWeight: 600,
  },
  statType: {
    fontFamily: HEADING_FONT,
    fontSize: 15,
    textAlign: "center",
    fontWeight: 600,
  },
  statDate: {
    marginTop: 5,
    marginBottom: 30,
    fontSize: 12,
    textAlign: "center",
  },
  subTitle: {
    alignSelf: "flex-start",
    marginTop: 20,
    marginBottom: 25,
    marginLeft: 10,
    paddingBottom: 2,
    fontFamily: HEADING_FONT,
    fontSize: 17,
    fontWeight: 500,
    borderBottomWidth: 2,
    borderBottomColor: "#087f3c",
  },
  infoGroup: {
    display: "flex",
    flexDirection: "row",
    marginRight: 7,
    marginLeft: 7,
    paddingTop: 10,
    paddingBottom: 10,
    backgroundColor: "#087f3c1a",
    borderRadius: 20,
  },
  infoTitle: {
    marginBottom: 2,
    fontSize: 11,
    color: "#979595",
  },
  infoVal: {
    fontSize: 16,
    fontWeight: 600,
  },
  footer: {
    position: "absolute",
    bottom: 10,
    left: 15,
    right: 15,
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerBrand: {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
  },
  footerBrandName: {
    marginLeft: 8,
    fontFamily: HEADING_FONT,
    fontSize: 11,
    fontWeight: 600,
  },
  footerInfo: {
    fontSize: 10,
    color: "#555555",
  },
  logo: {
    height: 25,
    width: 25,
  },
});

type SummaryValue = { label: string; value: ReactNode };

type StatsPageProps = {
  section: string;
  period: string;
  summary: [SummaryValue, SummaryValue, SummaryValue];
  chartTitle: string;
  /** PNG grafikona kodiran u base64. */
  chart: string;
  createdAt: string;
};

const StatsPage = ({
  section,
  period,
  summary,
  chartTitle,
  chart,
  createdAt,
}: StatsPageProps) => (
  <Page size="A4" style={styles.page}>
    <Text style={styles.title}>Pregled statistike</Text>
    <Text style={styles.statType}>– {section} –</Text>
    <Text style={styles.statDate}>{period}</Text>
    <View style={styles.infoGroup}>
      {summary.map(({ label, value }) => (
        <View key={label} style={styles.thirdWidth}>
          <Text style={styles.infoTitle}>{label}</Text>
          <Text style={styles.infoVal}>{value}</Text>
        </View>
      ))}
    </View>
    <Text style={styles.subTitle}>{chartTitle}</Text>
    <Image src={`data:image/png;base64,${chart}`} />
    <View style={styles.footer} fixed>
      <View style={styles.footerBrand}>
        <Image src={Logo} style={styles.logo} />
        <Text style={styles.footerBrandName}>Moji Računi</Text>
      </View>
      <Text
        style={styles.footerInfo}
        render={({ pageNumber, totalPages }) =>
          `Napravljeno ${createdAt} · Strana ${pageNumber} od ${totalPages}`
        }
        fixed
      />
    </View>
  </Page>
);

const amount = (value: number | null | undefined) =>
  `${value ? formatPrice(value) : 0} RSD`;

const Review = ({
  statPlots,
  baseStats,
  period,
  showCompanyTypes,
}: ReviewProps) => {
  const createdAt = dateFormatter(new Date());
  const companiesSummary: StatsPageProps["summary"] = [
    {
      label: "Najposećenije preduzeće",
      value: baseStats.topCompany?.companyName,
    },
    { label: "Broj posećenih preduzeća", value: baseStats.companyCount },
    { label: "Broj posećenih prodajnih mesta", value: baseStats.unitCount },
  ];

  return (
    <Document>
      <StatsPage
        section="Računi"
        period={period}
        summary={[
          { label: "Ukupan broj računa", value: baseStats.receiptsCount },
          {
            label: "Najveći račun",
            value: amount(baseStats.mostSpentReceipt),
          },
          {
            label: "Prosečna vrednost računa",
            value: amount(baseStats.avgSpentReceipt),
          },
        ]}
        chartTitle="Broj računa"
        chart={statPlots.receipts}
        createdAt={createdAt}
      />
      <StatsPage
        section="Potrošnja"
        period={period}
        summary={[
          { label: "Ukupno potrošeno", value: amount(baseStats.totalSpent) },
          {
            label: "Potrošeno na PDV",
            value: amount(baseStats.totalSpentVat),
          },
          {
            label: "Najviše potrošeno u jednom danu",
            value: amount(baseStats.mostSpentInADay),
          },
        ]}
        chartTitle="Potrošnja"
        chart={statPlots.spending}
        createdAt={createdAt}
      />
      <StatsPage
        section="Preduzeća"
        period={period}
        summary={companiesSummary}
        chartTitle="Preduzeća"
        chart={statPlots.companies}
        createdAt={createdAt}
      />
      {showCompanyTypes && (
        <StatsPage
          section="Tipovi preduzeća"
          period={period}
          summary={companiesSummary}
          chartTitle="Tipovi preduzeća"
          chart={statPlots.types}
          createdAt={createdAt}
        />
      )}
      <StatsPage
        section="Stavke"
        period={period}
        summary={[
          {
            label: "Najskuplja stavka",
            value: baseStats.topItem?.name,
          },
          {
            label: "Najviše stavki na jednom računu",
            value: baseStats.mostItems,
          },
          {
            label: "Prosečan broj stavki na računu",
            value: averageFormat.format(baseStats.avgItems ?? 0),
          },
        ]}
        chartTitle="Stavke računa"
        chart={statPlots.items}
        createdAt={createdAt}
      />
    </Document>
  );
};

export default Review;
