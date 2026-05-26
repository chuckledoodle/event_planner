'use client'

import { useState, useTransition } from 'react'
import { createUserEvent } from '../actions'

type Props = {
  boroughs: readonly string[]
}

export default function CreateEventForm({ boroughs }: Props) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [hasSeries, setHasSeries] = useState(false)

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    setError(null)
    startTransition(async () => {
      const result = await createUserEvent(formData)
      if (result?.error) {
        setError(result.error)
      } else {
        setOpen(false)
        setHasSeries(false)
      }
    })
  }

  const inputClass =
    'w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-[#F2F2F5] placeholder:text-[#52525C] focus:outline-none focus:ring-2 focus:ring-brand/40 focus:border-brand/40 transition-colors'

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 text-sm font-semibold text-[#8E8E98] hover:text-brand transition-colors"
      >
        <span className="text-lg leading-none">+</span>
        Add event
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false) }}
        >
          <div className="bg-[#162030] border border-white/10 rounded-2xl p-6 w-full max-w-md shadow-2xl shadow-black/60">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-base font-bold text-[#F2F2F5]">Add an event</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-[#52525C] hover:text-[#F2F2F5] text-2xl leading-none transition-colors w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/8"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                name="title"
                required
                placeholder="Event title"
                className={inputClass}
              />
              <input
                name="date"
                type="datetime-local"
                required
                className={inputClass}
              />
              <input
                name="venue_name"
                required
                placeholder="Venue"
                className={inputClass}
              />
              <select
                name="borough"
                required
                defaultValue=""
                className={inputClass}
              >
                <option value="" disabled>Borough</option>
                {boroughs.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
              <input
                name="external_url"
                type="url"
                placeholder="Link (optional)"
                className={inputClass}
              />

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
                    <input
                      name="series_name"
                      required={hasSeries}
                      placeholder="Series name"
                      className={inputClass}
                    />
                    <input
                      name="series_cadence"
                      placeholder="Cadence (optional) — e.g. Every Friday evening"
                      className={inputClass}
                    />
                  </div>
                )}
              </div>

              {error && <p className="text-sm text-red-400">{error}</p>}
              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-4 py-2.5 text-sm font-medium text-[#52525C] hover:text-[#F2F2F5] transition-colors"
                >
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
