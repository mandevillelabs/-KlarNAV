<!-- version: nav-extract-1.0 -->
Analyse the single document below and return the structured extraction.

Today's date (reference date): {{reference_date}}. Use it only to interpret phrases like "i dag"; do not use it as the document date.

What to extract:

- **document_type**: the kind of document. `decision` = a vedtak; `request_for_information` = NAV asks for documentation or information; `confirmation_of_receipt` = kvittering / bekreftelse på mottatt søknad; `medical_assessment` = legeerklæring, spesialisterklæring, arbeidsevnevurdering etc.; `employment_document` = arbeidsavtale, arbeidsgivers bekreftelse etc.; `activity_plan` = aktivitetsplan / oppfølgingsvedtak; `information_letter` = general information (e.g. forventet saksbehandlingstid).
- **case_types**: which benefit(s) or case(s) the document concerns (e.g. AAP, sykepenger, uføretrygd, dagpenger, kontantstøtte). Only what the document names.
- **document_date**: the date the document was written or sent, if shown.
- **key_facts**: the facts a person most needs to know (3-8 items). Statements only - no advice.
- **events**: things that happened or are scheduled, with dates as stated (e.g. "Søknad mottatt 2026-10-02", "Møte med veileder 2026-12-15").
- **deadlines**: every explicit time limit (svarfrist, klagefrist, frist for innsending, møtetidspunkt that requires action). Include the consequence only if the document states one.
- **requested_actions**: what the document explicitly asks the recipient to do.
- **requested_documents**: every document, statement or piece of evidence the document explicitly asks for.
- **decision**: fill only for decisions (vedtak). `reasoning_summary` is NAV's stated reasoning, summarised neutrally - not your evaluation. `appeal_information` is what the letter says about klage.
- **uncertainties**: anything unclear, illegible, contradictory or missing (e.g. "Side 2 er delvis uleselig", "Dokumentet nevner et vedlegg som ikke er lastet opp").

Every `source.page` is the number from the "=== Side N ===" marker, and every `source.quote` must be copied exactly from that page.

{{document}}
