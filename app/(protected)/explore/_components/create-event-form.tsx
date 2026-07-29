'use client'

import { useState, useTransition, useEffect } from 'react'
import { createUserEvent, parseEventUrl } from '../actions'
import { APPROVED_NEIGHBORHOODS } from '@/lib/neighborhoods'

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

export default function CreateEventForm() {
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

  const [importUrl, setImportUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [importedFrom, setImportedFrom] = useState<string | null>(null)

  const [fields, setFields] = useState<Fields>(EMPTY)

  function setField(key: keyof Fields, value: string) {
    setFields(f => ({ ...f, [key]: value }))
  }

  function handleClose() {
    setOpen(false)
    setFields(EMPTY)
    setImportUrl('')
    setImportError(null)
    setImportedFrom(null)
    setHasSeries(false)
    setError(null)
  }

  async function handleImport() {
    if (!importUrl.trim()) return
    setImporting(true)
    setImportError(null)
    const result = await parseEventUrl(importUrl.trim())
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
      setImportedFrom(new URL(importUrl.trim()).hostname.replace(/^www\./, ''))
    } catch {
      setImportedFrom(null)
    }
  }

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
      }
    })
  }

  const inputClass =
    'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-[#F2F2F5] placeholder:text-[#52525C] focus:outline-none focus:ring-2 focus:ring-brand/40 focus:border-brand/40 transition-colors'

  return (
    <>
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

            {/* URL import */}
            <div className="mb-4">
              <div className="flex gap-2">
                <input
                  type="url"
                  value={importUrl}
                  onChange={e => setImportUrl(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleImport() } }}
                  placeholder="Paste an Eventbrite, RA, or venue link…"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={handleImport}
                  disabled={importing || !importUrl.trim()}
                  className="shrink-0 px-4 py-2.5 text-sm font-semibold bg-brand hover:bg-[#2D6EC9] text-white rounded-xl disabled:opacity-40 transition-colors"
                >
                  {importing ? '…' : 'Import'}
                </button>
              </div>
              {importError && <p className="mt-1.5 text-xs text-red-400">{importError}</p>}
              {importedFrom && !importError && (
                <p className="mt-1.5 text-xs text-brand/80">Imported from {importedFrom} — review and edit below</p>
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
              <input name="venue_name" required placeholder="Venue" value={fields.venue_name} onChange={e => setField('venue_name', e.target.value)} className={inputClass} />
              <input
                name="street_address"
                placeholder="Street address (optional — pins the event on the map)"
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
                <option value="">Neighborhood (optional)</option>
                {APPROVED_NEIGHBORHOODS.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>

              <input type="hidden" name="description" value={fields.description} />

              <div className="border-t border-white/8 pt-3">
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
