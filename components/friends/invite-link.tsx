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
          className="rounded-md bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700 disabled:opacity-50"
        >
          {loading ? 'Generating…' : 'Generate invite link'}
        </button>
      ) : (
        <div className="flex gap-2">
          <input
            readOnly
            value={link}
            className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-600 bg-gray-50 focus:outline-none"
          />
          <button
            onClick={handleCopy}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700"
          >
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
