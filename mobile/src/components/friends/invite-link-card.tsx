import { useState } from 'react';
import { ActivityIndicator, Pressable, Share, Text, View } from 'react-native';

import { supabase } from '@/lib/supabase';

const INVITE_BASE = 'https://event-planner-plum-chi.vercel.app/invite';

type Props = {
  myUserId: string;
};

export default function InviteLinkCard({ myUserId }: Props) {
  const [link, setLink] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ensureLink(): Promise<string | null> {
    if (link) return link;
    setError(null);

    const { data: existing } = await supabase
      .from('invite_links')
      .select('token')
      .eq('user_id', myUserId)
      .maybeSingle();

    if (existing) {
      const url = `${INVITE_BASE}/${existing.token}`;
      setLink(url);
      return url;
    }

    const { data, error: insertError } = await supabase
      .from('invite_links')
      .insert({ user_id: myUserId })
      .select('token')
      .single();
    if (insertError) {
      setError(insertError.message);
      return null;
    }
    const url = `${INVITE_BASE}/${data.token}`;
    setLink(url);
    return url;
  }

  async function handleShare() {
    setLoading(true);
    const url = await ensureLink();
    setLoading(false);
    if (!url) return;
    try {
      await Share.share({ message: `Add me on Our Atlas: ${url}`, url });
    } catch (e: unknown) {
      const err = e as { message?: string };
      setError(err.message ?? 'Share failed');
    }
  }

  return (
    <View className="gap-3">
      {link ? (
        <View className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
          <Text className="text-xs text-[#8E8E98]" selectable numberOfLines={1}>
            {link}
          </Text>
        </View>
      ) : null}
      <Pressable
        onPress={handleShare}
        disabled={loading}
        className="flex-row items-center justify-center rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 active:opacity-70 disabled:opacity-50">
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text className="text-sm font-medium text-[#F2F2F5]">{link ? 'Share again' : 'Generate & share invite link'}</Text>
        )}
      </Pressable>
      {error ? <Text className="text-sm text-red-400">{error}</Text> : null}
    </View>
  );
}
