const dateFmt = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric" });

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Uten dato";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : dateFmt.format(d);
}

export function daysLabel(days: number | null): string {
  if (days === null) return "";
  if (days < 0) return `${Math.abs(days)} dager siden`;
  if (days === 0) return "i dag";
  if (days === 1) return "i morgen";
  return `om ${days} dager`;
}

export const DOC_TYPE_LABEL: Record<string, string> = {
  decision: "Vedtak",
  request_for_information: "Forespørsel om opplysninger",
  confirmation_of_receipt: "Kvittering",
  medical_assessment: "Medisinsk vurdering",
  employment_document: "Arbeidsdokument",
  activity_plan: "Aktivitetsplan",
  meeting_summary: "Møtereferat",
  payment_notice: "Utbetaling",
  information_letter: "Informasjonsbrev",
  other: "Annet",
};
