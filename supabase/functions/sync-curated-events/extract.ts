// LLM extraction + relevance judgment for HTML-scrape sources (BPL, QPL,
// BBG, Symphony Space). One call returns the structured fields (title, date,
// venue, description, admission, category) *and* the relevance verdict —
// avoids paying for a second call to classify what we just extracted.
//
// Adapters pass a plain-text version of the detail page (see fetch-html.ts's
// htmlToPlain helper). The LLM only sees text; no raw HTML, no scripts.

import { generateObject } from 'npm:ai@6'
import { z } from 'npm:zod@4'
import type { EventCategory } from '../_shared/event-categories.ts'
import type { EventAdmissionType } from '../_shared/types.ts'
import { FALLBACK_MODELS, isRetryableModelError } from './models.ts'

export type ExtractInput = {
  sourceDisplayName: string       // "BPL", "Brooklyn Botanic Garden", …
  pageText: string                // htmlToPlain-normalized page body
  pageUrl: string                 // canonical URL, for context + citation
  dateHint?: string | null        // adapter-derived hint (e.g. from slug); LLM defers to source text
  venueHint?: string | null       // known-good venue if the adapter can supply one
}

export type ExtractOutput = {
  relevant: boolean
  reason: string
  title: string
  description: string | null
  dateIso: string | null          // yyyy-MM-ddTHH:mm — America/New_York wall-clock
  venueName: string | null
  address: string | null
  admissionType: EventAdmissionType | null
  cost: string | null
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
    'One short sentence justifying the verdict. Must quote a phrase verbatim from the page.',
  ),
  title: z.string().describe('Event title as printed on the page.'),
  description: z.string().nullable().describe(
    'One tight paragraph describing what the event is. Drop marketing fluff, boilerplate, ' +
    'and calls to action. Null if the page has no real description.',
  ),
  date_local: z.string().nullable().describe(
    'Start datetime in local New York time in "yyyy-MM-ddTHH:mm" format (no timezone suffix). ' +
    'Return null if the page does not clearly state a date and start time.',
  ),
  venue_name: z.string().nullable().describe(
    'Short venue name (e.g. "Central Library Dweck", "Peter Jay Sharp Theatre"). ' +
    'Null if the page does not name one.',
  ),
  address: z.string().nullable().describe(
    'Street address of the venue if present on the page. Null otherwise.',
  ),
  admission_type: z.enum(['walk_in', 'reserve', 'ticket_paid', 'pwyw', 'door']).nullable().describe(
    '"walk_in" if the page implies just show up for free; "reserve" if free but advance registration ' +
    'is required; "ticket_paid" if a ticket is bought in advance for a set price; "door" if there is a ' +
    'cover charge collected at the door (no advance ticket); "pwyw" if pay-what-you-want / suggested ' +
    'donation / tip. Null if unclear.',
  ),
  cost: z.string().nullable().describe(
    'Display cost as printed (e.g. "$25", "Free", "PWYW"). Null if not stated.',
  ),
  suggested_category: z.enum(CATEGORY_VALUES).describe(
    'Best-fit category. Use "community" when nothing more specific clearly applies.',
  ),
})

const SYSTEM_PROMPT =
  `You extract event details from a NYC venue's public event listing and decide whether ` +
  `it should appear in a social discovery app used by adults in their 20s and 30s. ` +
  `Read the page text carefully — the surrounding navigation and footer may be noisy, ` +
  `so focus on the specific event content.\n\n` +
  `INCLUDE events like: author talks, panels, film screenings and series, concerts and DJ sets, comedy ` +
  `shows (stand-up, improv, sketch), open mics, bar/brewery trivia and open jam sessions, dance parties ` +
  `and after-hours nights, beer/wine festivals and venue parties, adult workshops, book clubs, guided ` +
  `tours, twilight/after-hours programs, open studios, and drop-in fitness or dance-fitness classes ` +
  `(yoga, Zumba, Shape Up NYC → wellness).\n\n` +
  `EXCLUDE events like: children's or teen programming, storytimes, homework help, ESL / literacy classes, ` +
  `résumé and job-search help, senior center activities, memory-care programs, board meetings, ` +
  `computer-basics classes, business services, and multi-session courses or lessons where attendees are ` +
  `students (skate lessons, cooking lessons, "Part 2 of 2" software courses). MEMBERS-ONLY and ` +
  `livestream/Zoom-only events should be excluded (mark not relevant). ` +
  `A routine beer/product release with no event around it is not relevant.\n\n` +
  `Do not exclude an event merely because it lists "50+" among its audiences; exclude as senior ` +
  `programming only when the page itself says it is for older adults (e.g. "Creative Aging", ` +
  `"for adults 50 and older").\n\n` +
  `Few-shot calls: free improv mic → relevant (comedy); brewery trivia night → relevant (community); ` +
  `open bluegrass jam → relevant (music); themed 21+ dance night → relevant (nightlife); drop-in Zumba ` +
  `or Shape Up NYC class → relevant (wellness); beginner skate lesson → not relevant; routine can ` +
  `release → not relevant; virtual/Zoom ` +
  `lecture → not relevant.\n\n` +
  `Anti-hallucination: 'reason' must quote a phrase verbatim from the page. Don't invent dates, ` +
  `addresses, or prices. Return null for any field the page doesn't clearly state.\n\n` +
  `Category definitions (pick the single best fit; use 'community' when nothing more specific ` +
  `clearly applies):\n` +
  `- music: concerts, DJ sets, jazz, chamber, choral, band shows\n` +
  `- nightlife: late-night parties, clubs, karaoke, cocktail-forward events\n` +
  `- comedy: stand-up, improv, sketch, open mics\n` +
  `- theater: live theater, plays, musicals, ballet, opera, dance performances\n` +
  `- film: screenings, film series, documentaries, festivals with cinema focus\n` +
  `- art: gallery shows, museum programs, artist talks, open studios\n` +
  `- sports: pickup games, matches, races, sport-watching parties\n` +
  `- wellness: yoga, meditation, fitness, wellness workshops\n` +
  `- talk: author talks, lectures, panels, book clubs, symposia, adult workshops on non-craft topics\n` +
  `- community: game nights, social play, hobby meetups, mixers — the default when the event is ` +
  `fundamentally 'come hang out with other people'\n` +
  `- outdoors: nature walks, hikes, park events, garden tours\n` +
  `- market: fairs, flea markets, farmers markets, makers markets, bazaars\n` +
  `- volunteer: park cleanups, food banks, mutual aid, stewardship, service days`

const TIMEOUT_MS = 20_000

export async function extractEvent(input: ExtractInput): Promise<ExtractOutput | null> {
  const promptParts = [
    `Source: ${input.sourceDisplayName}`,
    `URL: ${input.pageUrl}`,
    input.dateHint ? `Adapter's date hint (verify against page text): ${input.dateHint}` : null,
    input.venueHint ? `Adapter's venue hint: ${input.venueHint}` : null,
    '',
    'Page text:',
    input.pageText,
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
        maxRetries: 0,
      })
      return {
        relevant: object.relevant,
        reason: object.reason,
        title: object.title,
        description: object.description,
        dateIso: object.date_local,
        venueName: object.venue_name,
        address: object.address,
        admissionType: object.admission_type as EventAdmissionType | null,
        cost: object.cost,
        suggestedCategory: object.suggested_category as EventCategory,
      }
    } catch (err) {
      lastError = err
      if (isRetryableModelError(err)) continue   // rate-limited or gated → try next model
      break
    }
  }
  throw new Error(`extract failed: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
}
