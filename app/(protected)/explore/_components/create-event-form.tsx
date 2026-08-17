'use client'

import { useState, useTransition, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createUserEvent, parseEventUrl, parseEventText } from '../actions'
import { APPROVED_NEIGHBORHOODS } from '@/lib/neighborhoods'

type CaptureMode = 'link' | 'text'

type Fields = {
  title: string
  date: string
  venue_name: string
  street_address: string
  neighborhood: string
  description: string
}

const EMPTY: Fields = {
  title: '',
  date: '',
  venue_name: '',
  street_address: '',
  neighborhood: '',
  description: '',
}

const WEB_VISIBILITY_OPTIONS: readonly {
  value: 'friends_only' | 'friends_of_friends' | 'public'
  label: string
  description: string
}[] = [
  { value: 'friends_only', label: 'Friends', description: 'Only your direct friends can see this event.' },
  { value: 'friends_of_friends', label: 'Friends+', description: 'Your friends and their friends can see this event.' },
  { value: 'public', label: 'Public', description: 'Anyone on Atlas can see this event.' },
]

type Variant = 'link' | 'fab'

export default function CreateEventForm({ variant = 'link' }: { variant?: Variant } = {}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [hasSeries, setHasSeries] = useState(false)

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(false), 3000)
    return () => clearTimeout(t)
  }, [success])

  const [captureMode, setCaptureMode] = useState<CaptureMode>('link')
  const [visibility, setVisibility] = useState<'friends_only' | 'friends_of_friends' | 'public'>('friends_only')

  const [importUrl, setImportUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [importedFrom, setImportedFrom] = useState<string | null>(null)
  const lastAutoImportedRef = useRef<string | null>(null)

  const [describeText, setDescribeText] = useState('')
  const [parsing, setParsing] = useState(false)
  const [parseError, setParseError] = useState<string | null>(null)
  const [parsedFromText, setParsedFromText] = useState(false)

  const [fields, setFields] = useState<Fields>(EMPTY)
  const [detailsOpen, setDetailsOpen] = useState(false)

  function setField(key: keyof Fields, value: string) {
    setFields(f => ({ ...f, [key]: value }))
  }

  function handleClose() {
    setOpen(false)
    setFields(EMPTY)
    setImportUrl('')
    setImportError(null)
    setImportedFrom(null)
    setDescribeText('')
    setParseError(null)
    setParsedFromText(false)
    setCaptureMode('link')
    setHasSeries(false)
    setError(null)
    setDetailsOpen(false)
    lastAutoImportedRef.current = null
  }

  async function runImport(rawUrl: string) {
    const url = rawUrl.trim()
    if (!url) return
    setImporting(true)
    setImportError(null)
    const result = await parseEventUrl(url)
    setImporting(false)
    if (result.error) {
      setImportError(result.error)
      return
    }
    const d = result.data!
    setFields(f => ({
      ...f,
      title: d.title ?? f.title,
      date: d.date ?? f.date,
      venue_name: d.venue_name ?? f.venue_name,
      street_address: d.street_address ?? f.street_address,
      neighborhood: d.neighborhood ?? f.neighborhood,
      description: d.description ?? f.description,
    }))
    try {
      setImportedFrom(new URL(url).hostname.replace(/^www\./, ''))
    } catch {
      setImportedFrom(null)
    }
  }

  async function handleImport() {
    await runImport(importUrl)
  }

  async function handleParseText() {
    const text = describeText.trim()
    if (!text) return
    setParsing(true)
    setParseError(null)
    setParsedFromText(false)
    const result = await parseEventText(text)
    setParsing(false)
    if (result.error) {
      setParseError(result.error)
      return
    }
    const d = result.data!
    setFields(f => ({
      ...f,
      title: d.title ?? f.title,
      date: d.date ?? f.date,
      venue_name: d.venue_name ?? f.venue_name,
      street_address: d.street_address ?? f.street_address,
      neighborhood: d.neighborhood ?? f.neighborhood,
      description: d.description ?? f.description,
    }))
    setParsedFromText(true)
  }

  function isLikelyHttpUrl(value: string): boolean {
    const trimmed = value.trim()
    if (!/^https?:\/\/\S+\.\S+/i.test(trimmed)) return false
    try {
      const u = new URL(trimmed)
      return u.protocol === 'http:' || u.protocol === 'https:'
    } catch {
      return false
    }
  }

  // Debounced auto-import: kicks in when the input looks like a full URL and
  // the user has paused typing — removes the need to click "Import".
  useEffect(() => {
    const url = importUrl.trim()
    if (!isLikelyHttpUrl(url)) return
    if (importing) return
    if (lastAutoImportedRef.current === url) return
    const t = setTimeout(() => {
      lastAutoImportedRef.current = url
      runImport(url)
    }, 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [importUrl])

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    setError(null)
    startTransition(async () => {
      const result = await createUserEvent(formData)
      if (result?.error) {
        setError(result.error)
      } else {
        handleClose()
        setSuccess(true)
        // Navigate to the Friends map with a highlight param so the map jumps
        // to the new event's week and pulses its pin. Server-revalidated data
        // will contain the new event by the time the page re-renders.
        if (result.eventId) {
          router.push(`/friends?highlight=${result.eventId}`)
        }
      }
    })
  }

  const inputClass =
    'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-[#F2F2F5] placeholder:text-[#52525C] focus:outline-none focus:ring-2 focus:ring-brand/40 focus:border-brand/40 transition-colors'

  return (
    <>
      {variant === 'fab' ? (
        <>
          <button
            onClick={() => setOpen(true)}
            aria-label="Add event"
            style={{ bottom: 'max(11rem, calc(9rem + env(safe-area-inset-bottom)))' }}
            className="fixed right-4 sm:right-6 sm:!bottom-6 z-[1001] h-14 w-14 rounded-full bg-brand hover:bg-[#2D6EC9] text-white text-3xl leading-none shadow-lg shadow-black/50 flex items-center justify-center transition-colors active:scale-95"
          >
            +
          </button>
          {success && (
            <span
              style={{ bottom: 'max(15.5rem, calc(13.5rem + env(safe-area-inset-bottom)))' }}
              className="fixed right-4 sm:right-6 sm:!bottom-24 z-[1001] px-3 py-1.5 rounded-full bg-green-500/90 text-white text-xs font-medium shadow-lg"
            >
              Event added!
            </span>
          )}
        </>
      ) : (
        <div className="flex items-center gap-3">
          <button
            onClick={() => setOpen(true)}
            className="flex items-center gap-1.5 text-sm font-semibold text-[#8E8E98] hover:text-brand transition-colors"
          >
            <span className="text-lg leading-none">+</span>
            Add event
          </button>
          {success && (
            <span className="text-xs font-medium text-green-400 animate-pulse">
              Event added!
            </span>
          )}
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => { if (e.target === e.currentTarget) handleClose() }}
        >
          <div className="bg-[#162030] border border-white/10 rounded-2xl p-6 w-full max-w-md shadow-2xl shadow-black/60">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-bold text-[#F2F2F5]">Add an event</h2>
              <button
                type="button"
                onClick={handleClose}
                className="text-[#52525C] hover:text-[#F2F2F5] text-2xl leading-none transition-colors w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/8"
              >
                ×
              </button>
            </div>

            {/* Capture area — tabs switch between URL paste and free-text description */}
            <div className="mb-4">
              <div role="tablist" aria-label="Event capture mode" className="flex gap-1 mb-3 p-0.5 bg-white/5 rounded-xl">
                <button
                  type="button"
                  role="tab"
                  aria-selected={captureMode === 'link'}
                  onClick={() => setCaptureMode('link')}
                  className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${captureMode === 'link' ? 'bg-white/10 text-[#F2F2F5]' : 'text-[#8E8E98] hover:text-[#F2F2F5]'}`}
                >
                  Paste link
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={captureMode === 'text'}
                  onClick={() => setCaptureMode('text')}
                  className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${captureMode === 'text' ? 'bg-white/10 text-[#F2F2F5]' : 'text-[#8E8E98] hover:text-[#F2F2F5]'}`}
                >
                  Describe it
                </button>
              </div>

              {captureMode === 'link' && (
                <>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={importUrl}
                      onChange={e => setImportUrl(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleImport() } }}
                      placeholder="Paste a link — we'll fill in the details…"
                      className={inputClass}
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleImport}
                      disabled={importing || !importUrl.trim()}
                      aria-label="Import from URL"
                      className="shrink-0 px-4 py-2.5 text-sm font-semibold bg-brand hover:bg-[#2D6EC9] text-white rounded-xl disabled:opacity-40 transition-colors"
                    >
                      {importing ? '…' : '↵'}
                    </button>
                  </div>
                  {importError && <p className="mt-1.5 text-xs text-red-400">{importError}</p>}
                  {importedFrom && !importError && (
                    <p className="mt-1.5 text-xs text-brand/80">Imported from {importedFrom} — review and edit below</p>
                  )}
                </>
              )}

              {captureMode === 'text' && (
                <>
                  <textarea
                    value={describeText}
                    onChange={e => setDescribeText(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); handleParseText() } }}
                    placeholder="e.g. Sofar Sounds at a warehouse in Bushwick next Friday 8pm"
                    rows={3}
                    maxLength={2000}
                    className={`${inputClass} resize-none`}
                    autoFocus
                  />
                  <div className="flex items-center justify-between mt-2 gap-2">
                    <p className="text-[11px] text-[#52525C]">
                      {parsing ? 'Reading…' : 'Include date, place, and any details you remember'}
                    </p>
                    <button
                      type="button"
                      onClick={handleParseText}
                      disabled={parsing || describeText.trim().length < 5}
                      className="shrink-0 px-3 py-1.5 text-xs font-semibold bg-brand hover:bg-[#2D6EC9] text-white rounded-lg disabled:opacity-40 transition-colors"
                    >
                      {parsing ? '…' : 'Extract'}
                    </button>
                  </div>
                  {parseError && <p className="mt-1.5 text-xs text-red-400">{parseError}</p>}
                  {parsedFromText && !parseError && (
                    <p className="mt-1.5 text-xs text-brand/80">Parsed — review and edit below</p>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-white/8" />
              <span className="text-xs text-[#52525C]">or fill in manually</span>
              <div className="flex-1 h-px bg-white/8" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <input name="title" required placeholder="Event title" value={fields.title} onChange={e => setField('title', e.target.value)} className={inputClass} />
              <input name="date" type="datetime-local" required value={fields.date} onChange={e => setField('date', e.target.value)} className={inputClass} />
              <input name="venue_name" placeholder="Venue name (optional)" value={fields.venue_name} onChange={e => setField('venue_name', e.target.value)} className={inputClass} />
              <input
                name="street_address"
                placeholder="Street address"
                value={fields.street_address}
                onChange={e => setField('street_address', e.target.value)}
                className={inputClass}
              />
              <select
                name="neighborhood"
                value={fields.neighborhood}
                onChange={e => setField('neighborhood', e.target.value)}
                className={inputClass}
              >
                <option value="">Neighborhood</option>
                {APPROVED_NEIGHBORHOODS.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              <p className="text-[11px] text-[#52525C] px-1">
                Add a street address or pick a neighborhood so your event appears on the map.
              </p>

              <input type="hidden" name="description" value={fields.description} />

              <button
                type="button"
                onClick={() => setDetailsOpen(v => !v)}
                aria-expanded={detailsOpen}
                className="w-full flex items-center justify-between text-xs font-medium text-[#8E8E98] hover:text-[#F2F2F5] transition-colors border-t border-white/8 pt-3"
              >
                <span>
                  {detailsOpen ? '− Hide details' : '+ Add details'}
                  <span className="ml-1.5 text-[#52525C]">
                    (recurring series)
                  </span>
                </span>
              </button>

              <div className={detailsOpen ? 'space-y-3' : 'hidden'}>
                <div>
                  <label className="flex items-center gap-3 cursor-pointer select-none group">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={hasSeries}
                      onClick={() => setHasSeries(v => !v)}
                      className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${hasSeries ? 'bg-brand' : 'bg-white/10'}`}
                    >
                      <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform duration-200 ${hasSeries ? 'translate-x-4' : 'translate-x-0'}`} />
                    </button>
                    <span className="text-sm text-[#8E8E98] group-hover:text-[#F2F2F5] transition-colors">
                      Part of a recurring series
                    </span>
                  </label>

                  {hasSeries && (
                    <div className="mt-3 space-y-3">
                      <input name="series_name" required={hasSeries} placeholder="Series name" className={inputClass} />
                      <input name="series_cadence" placeholder="Cadence (optional) — e.g. Every Friday evening" className={inputClass} />
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
                  Who can see this?
                </p>
                <div className="flex gap-1.5">
                  {WEB_VISIBILITY_OPTIONS.map(opt => {
                    const selected = visibility === opt.value
                    return (
                      <button
                        type="button"
                        key={opt.value}
                        onClick={() => setVisibility(opt.value)}
                        className={`flex-1 rounded-xl px-2 py-2 text-xs font-semibold transition-colors ${
                          selected
                            ? 'border border-brand bg-brand/15 text-brand'
                            : 'border border-white/10 bg-white/5 text-[#8E8E98] hover:border-white/20 hover:text-[#F2F2F5]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
                <p className="text-[10px] text-[#52525C]">
                  {WEB_VISIBILITY_OPTIONS.find(o => o.value === visibility)!.description}
                </p>
                <input type="hidden" name="visibility" value={visibility} />
              </div>

              {error && <p className="text-sm text-red-400">{error}</p>}
              <div className="flex gap-2 justify-end pt-2">
                <button type="button" onClick={handleClose} className="px-4 py-2.5 text-sm font-medium text-[#52525C] hover:text-[#F2F2F5] transition-colors">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="px-5 py-2.5 text-sm font-semibold bg-brand hover:bg-[#2D6EC9] text-white rounded-xl disabled:opacity-50 transition-colors"
                >
                  {pending ? 'Adding…' : 'Add event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
