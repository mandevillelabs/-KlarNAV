export default function Privacy() {
  return (
    <article className="max-w-3xl space-y-4 leading-relaxed text-slate-800">
      <h1 className="text-2xl font-bold">Personvern og sikkerhet</h1>
      <p>
        KlarNAV er laget for å behandle så lite personopplysninger som mulig. Dette er en MVP. Les punktene under før du laster opp
        dokumenter.
      </p>
      <h2 className="text-lg font-semibold">Hva skjer med dokumentene?</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Teksten hentes ut av PDF-filen på vår server. Skannede sider leses med OCR på serveren.</li>
        <li>Fødselsnummer, D-nummer og kontonummer fjernes fra teksten før den lagres eller analyseres.</li>
        <li>Selve PDF-filen lagres ikke. Bare den maskerte teksten lagres.</li>
        <li>
          Den maskerte teksten sendes til Anthropic (Claude) for analyse. Navn, adresse og helseopplysninger i brevene kan fortsatt
          være med.
        </li>
        <li>Saken slettes automatisk etter 30 dager. Du kan slette den selv når som helst.</li>
      </ul>
      <h2 className="text-lg font-semibold">Ingen innlogging</h2>
      <p>
        Sakene dine er knyttet til en tilfeldig nøkkel som er lagret i denne nettleseren. Vi kjenner ikke navnet eller e-posten din.
        Hvis du sletter nettleserdata, mister du tilgangen til sakene. De slettes uansett automatisk.
      </p>
      <h2 className="text-lg font-semibold">Ikke juridisk rådgivning</h2>
      <p>
        KlarNAV lager en oversikt. Vi vurderer ikke om du har rett til en ytelse eller om et vedtak er riktig. Hvis du er i tvil,
        kontakt NAV, fagforeningen din, en rettshjelpsordning eller en advokat.
      </p>
    </article>
  );
}
