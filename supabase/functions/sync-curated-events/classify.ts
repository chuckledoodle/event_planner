// LLM relevance judgment for structured-source events (NYPL, Green-Wood,
// NY Historical). The adapter has already extracted typed fields; this
// pass decides "would a 20s/30s New Yorker bring a friend?" and returns
// a polished description + category hint.
//
// Uses the same Vercel AI Gateway + AI SDK pipeline as parse-event-text.
// Models are tried in FALLBACK_MODELS order — Vercel enforces per-model
// rate limits on the free tier, so cycling across providers effectively
// multiplies our throughput. Once we have paid credits, drop the list to
// a single cheap model.

import { generateObject } from 'npm:ai@6'
import { z } from 'npm:zod@4'
import type { EventCategory } from '../_shared/event-categories.ts'
import { FALLBACK_MODELS, isRetryableModelError } from './models.ts'

export type ClassifyInput = {
  title: string
  description: string | null
  eventType: string | null      // source taxonomy label, e.g. "Author Talk"
  audience: string | null       // source audience label, e.g. "Adults"
  venueName: string | null
  source: string                // "NYPL", "Green-Wood", etc — for prompt context
}

export type ClassifyOutput = {
  relevant: boolean
  reason: string
  polishedDescription: string | null
  suggestedCategory: EventCategory
}

const CATEGORY_VALUES = [
  'music', 'nightlife', 'comedy', 'theater', 'film', 'art',
  'sports', 'wellness', 'talk', 'community', 'outdoors',
  'market', 'volunteer',
] as const

const OutputSchema = z.object({
  relevant: z.boolean().describe(
    'True if a person in their 20s or 30s would plausibly bring a friend to this event.',
  ),
  reason: z.string().describe(
    'One short sentence justifying the verdict. Must quote a phrase verbatim from the title or description.',
  ),
  polished_description: z.string().nullable().describe(
    'A tightened one-paragraph rewrite of the description if the source is verbose or marketing-heavy. ' +
    'Return null if the source description is already concise and factual.',
  ),
  suggested_category: z.enum(CATEGORY_VALUES).describe(
    'Best-fit category from the fixed list.',
  ),
})

const SYSTEM_PROMPT =
  `You screen NYC event listings for a social discovery app used by adults in their 20s and 30s. ` +
  `Your job is to decide which events are worth surfacing so users can bring a friend along, and to lightly ` +
  `polish overlong descriptions.\n\n` +
  `INCLUDE events like: author talks, panels, film screenings and series, concerts and DJ sets, comedy shows ` +
  `(stand-up, improv, sketch), open mics, bar/brewery trivia and open jam sessions, dance parties and ` +
  `after-hours nights, beer/wine festivals and venue parties, adult workshops, book clubs, guided tours, ` +
  `twilight/after-hours programs, open studios, and drop-in fitness or dance-fitness classes (yoga, Zumba, ` +
  `Shape Up NYC → wellness).\n\n` +
  `EXCLUDE events like: children's or teen programming, storytimes, homework help, ESL / literacy classes, ` +
  `résumé and job-search help, senior center activities, memory-care programs, board meetings, ` +
  `computer-basics classes, business services (notary, tax help), and multi-session courses or lessons ` +
  `where attendees are students (skate lessons, cooking lessons, "Part 2 of 2" software courses). ` +
  `Members-only and livestream/Zoom-only events ` +
  `should be excluded. A routine beer/product release with no event around it is not relevant.\n\n` +
  `Audience tags are unreliable: NYPL applies "50+" to most general adult programming, so treat ` +
  `"Adults, 50+" as open to all adults and judge the event by its title and description. Exclude as ` +
  `senior programming only when the event itself says so (e.g. "Creative Aging", "Senior", ` +
  `"for adults 50 and older", memory programs).\n\n` +
  `Few-shot calls: free improv mic → relevant (comedy); brewery trivia night → relevant (community); ` +
  `open bluegrass jam → relevant (music); beer festival → relevant; themed 21+ dance night → relevant ` +
  `(nightlife); drop-in Zumba or Shape Up NYC class → relevant (wellness); beginner skate lesson → not ` +
  `relevant; routine can release → not ` +
  `relevant; virtual/Zoom lecture → not relevant.\n\n` +
  `The 'reason' field must quote a specific phrase from the title or description as evidence — do not invent ` +
  `justifications. If the source description is 3 sentences or fewer and free of marketing fluff, return ` +
  `null for polished_description. Otherwise rewrite it as a single tight paragraph.\n\n` +
  `Category definitions (pick the single best fit; use 'community' when nothing more specific clearly ` +
  `applies):\n` +
  `- music: concerts, DJ sets, jazz, chamber, choral, band shows\n` +
  `- nightlife: late-night parties, clubs, karaoke, cocktail-forward events\n` +
  `- comedy: stand-up, improv, sketch, open mics\n` +
  `- theater: live theater, plays, musicals, ballet, opera, dance performances\n` +
  `- film: screenings, film series, documentaries, festivals with cinema focus\n` +
  `- art: gallery shows, museum programs, artist talks, open studios\n` +
  `- sports: pickup games, matches, races, sport-watching parties\n` +
  `- wellness: yoga, meditation, fitness, wellness workshops\n` +
  `- talk: author talks, lectures, panels, book clubs, symposia, adult workshops on non-craft topics\n` +
  `- community: game nights, social play (mahjongg / chess / trivia), hobby meetups, mixers — the default ` +
  `when the event is fundamentally 'come hang out with other people'\n` +
  `- outdoors: nature walks, hikes, park events, garden tours\n` +
  `- market: fairs, flea markets, farmers markets, makers markets, bazaars\n` +
  `- volunteer: park cleanups, food banks, mutual aid, stewardship, service days`

const TIMEOUT_MS = 15000

export async function classifyEvent(input: ClassifyInput): Promise<ClassifyOutput | null> {
  const promptParts = [
    `Source: ${input.source}`,
    input.venueName ? `Venue: ${input.venueName}` : null,
    input.eventType ? `Event type (from source): ${input.eventType}` : null,
    input.audience ? `Audience (from source): ${input.audience}` : null,
    `Title: ${input.title}`,
    input.description ? `Description: ${input.description}` : 'Description: (none provided)',
  ].filter(Boolean).join('\n')

  let lastError: unknown = null
  for (const model of FALLBACK_MODELS) {
    try {
      const { object } = await generateObject({
        model,
        schema: OutputSchema,
        system: SYSTEM_PROMPT,
        prompt: promptParts,
        abortSignal: AbortSignal.timeout(TIMEOUT_MS),
        // No internal retries — our fallback chain handles retry across
        // different models; the SDK's default (3 retries per call) would
        // otherwise burn through each model's free-tier RPM cap on retries.
        maxRetries: 0,
      })
      return {
        relevant: object.relevant,
        reason: object.reason,
        polishedDescription: object.polished_description,
        suggestedCategory: object.suggested_category as EventCategory,
      }
    } catch (err) {
      lastError = err
      if (isRetryableModelError(err)) continue   // rate-limited or gated → try next model
      break                                       // schema mismatch, timeout — no point retrying
    }
  }
  throw new Error(`classify failed: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
}
