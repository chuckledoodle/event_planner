'use client'

import { useRef, useState, useTransition } from 'react'
import Image from 'next/image'
import { uploadAvatar } from '@/app/(protected)/profile/actions'

type Props = {
  userId: string
  currentUrl: string | null
}

export default function AvatarUpload({ userId: _userId, currentUrl }: Props) {
  const [url, setUrl] = useState(currentUrl)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const inputRef = useRef<HTMLInputElement>(null)

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setUrl(URL.createObjectURL(file))
    setError(null)

    startTransition(async () => {
      const formData = new FormData()
      formData.append('avatar', file)
      const result = await uploadAvatar(formData)
      if (result.error) {
        setError(result.error)
        setUrl(currentUrl)
      } else if (result.url) {
        setUrl(`${result.url}?t=${Date.now()}`)
      }
    })
  }

  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={isPending}
        className="relative h-20 w-20 overflow-hidden rounded-full bg-gray-100 hover:opacity-80 transition-opacity disabled:opacity-50"
      >
        {url ? (
          <Image src={url} alt="Profile photo" fill className="object-cover" unoptimized />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-2xl text-gray-400">
            ?
          </span>
        )}
      </button>

      <div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isPending}
          className="text-sm text-gray-600 hover:text-gray-900 underline disabled:opacity-50"
        >
          {isPending ? 'Uploading…' : 'Change photo'}
        </button>
        {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleChange}
      />
    </div>
  )
}
