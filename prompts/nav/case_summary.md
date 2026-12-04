<!-- version: nav-summary-1.0 -->
Below is everything KlarNAV knows about one person's case: a structured extraction of each document (labelled [D1], [D2], ...), the deadlines detected, and (when it fits) the full document text.

Today's date (reference date): {{reference_date}}.

Produce the case overview:

- **case_summary**: 3-6 sentences telling the person, in plain language, what has happened in their case so far and where it stands now. Speak to them as "du" (or "you"). Base it only on the documents. Mention the most important upcoming deadline if there is one.
- **primary_case_type**: the main benefit or case these documents concern, or null if unclear.
- **current_status**: choose the code that best describes the *latest* state of the case, based on the most recent document(s):
  - `application_under_review` - an application is being processed and nothing is requested from the person right now
  - `documentation_requested` - NAV is waiting for documentation or information from the person
  - `benefit_approved` / `benefit_partially_approved` / `benefit_denied` / `benefit_stopped` - a decision has been made
  - `appeal_deadline_approaching` - a negative or partial decision exists and its stated appeal deadline is within 21 days of the reference date
  - `appeal_under_review` - documents show an appeal (klage) has been sent and is being handled
  - `unclear` - the documents do not make the status clear
  Write `label` as a short phrase in the output language (e.g. "Venter på dokumentasjon fra deg") and `explanation` as 1-2 sentences citing what the documents say.
- **risks**: things that could go wrong or need attention - typically missed deadlines, missing documents, contradictions between documents, consequences stated by NAV (e.g. "søknaden kan bli avslått hvis ..."). Use `documented` when the risk/consequence is stated in a document, `suggestion` when it is your own practical observation. Do not speculate about the merits of a decision.
- **questions_to_ask_nav**: up to 5 neutral, concrete questions the person could ask NAV to clear up what is unclear (e.g. "Har dere mottatt legeerklæringen jeg sendte 3. november?").
- **limitations**: what you could not determine (e.g. "Det er uklart om spesialisterklæringen allerede er sendt").

Sources: `document_index` is N from [DN]; `page` is the page number; `quote` must be copied exactly from that document (the quotes in the extractions are safe to reuse).

{{case_context}}
