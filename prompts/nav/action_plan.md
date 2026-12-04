<!-- version: nav-actions-1.0 -->
Below is everything KlarNAV knows about one person's case: a structured extraction of each document (labelled [D1], [D2], ...), the deadlines detected, and (when it fits) the full document text.

Today's date (reference date): {{reference_date}}.

Turn it into a practical action plan the person can work through.

- **open_actions**: concrete things the person needs or may want to do, written as short imperatives ("Send spesialisterklæring til NAV", "Bestill time hos fastlegen for legeerklæring").
  - Include every action a document explicitly requests (`basis: documented`, cite it, include its deadline).
  - You may add a few practical helper actions (`basis: suggestion`), e.g. getting a document from a doctor before sending it, keeping copies, or confirming that NAV received something. Keep suggestions modest and directly tied to the documents; never suggest applying for a benefit the documents do not mention.
  - Leave out actions that later documents show are already done (e.g. NAV confirms receipt).
  - `priority`: `high` if there is a deadline within 30 days or NAV states a consequence; `medium` for other requested actions; `low` for optional suggestions.
- **missing_documents**: documentation that NAV has asked for and that the later documents do not show as received. Set `requested_by_nav` true only when a NAV document explicitly asks for it. You may include documents that are clearly referred to but not provided (e.g. "vedlagt skjema" that was not uploaded) with `requested_by_nav: false`. Do not list documents just because they are "often useful".
- **next_steps**: the 3-6 most important steps in order, most important first. This is the short "what do I do now" list. Each step has a one-sentence rationale grounded in the documents. Use `documented` when the step follows directly from what a document asks, `suggestion` otherwise.
  - If a decision with an appeal deadline exists, it is fine to include a step like "Vurder om du vil klage innen <dato>", phrased neutrally - never advise whether to appeal or predict the outcome. You may mention that NAV, a union, Rettshjelp or a lawyer can advise.

Sources: `document_index` is N from [DN]; `page` is the page number; `quote` must be copied exactly from that document (the quotes in the extractions are safe to reuse). Suggestions may have an empty source list only if no document text supports them at all.

{{case_context}}
