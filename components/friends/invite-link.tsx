'use client'

import { useState } from 'react'
import { generateInviteLink } from '@/app/(protected)/friends/actions'

export default function InviteLink() {
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleGenerate() {
    setLoading(true)
    setError(null)
    const result = await generateInviteLink()
    if (result.error) {
      setError(result.error)
    } else if (result.token) {
      setLink(`${window.location.origin}/invite/${result.token}`)
    }
    setLoading(false)
  }

  async function handleCopy() {
    if (!link) return
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-3">
      {!link ? (
        <button
          onClick={handleGenerate}
          disabled={loading}
          className="rounded-xl border border-white/10 bg-white/5 hover:bg-white/8 px-4 py-2.5 text-sm font-medium text-[#F2F2F5] disabled:opacity-50 transition-colors"
        >
          {loading ? 'Generating…' : 'Generate invite link'}
        </button>
      ) : (
        <div className="flex gap-2">
          <input
            readOnly
            value={link}
            className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-[#8E8E98] focus:outline-none"
          />
          <button
            onClick={handleCopy}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors shrink-0 ${
              copied
                ? 'bg-green-500/15 text-green-400 border border-green-500/20'
                : 'bg-brand hover:bg-[#0F766E] text-white'
            }`}
          >
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-400">{error}</p>}
    </div>
  )
}
