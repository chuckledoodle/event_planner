// Bottom-sheet event creation. Three modes:
//   - Link: paste URL → parse-event-url Edge Function auto-populates the form
//   - Text: paste natural-language description → parse-event-text Edge Function
//     (Gemini via Vercel AI Gateway) auto-populates
//   - Manual: fill in the form directly
// On submit: geocode Edge Function resolves lat/lng, event row inserted, and
// creator auto-RSVP'd as "going". Opens the event sheet on success.

import { BottomSheetBackdrop, BottomSheetModal, BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { ChevronDown, Link, MapPin, Pencil, Sparkles, X } from 'lucide-react-native';
import { useMemo, useState, type Ref } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useEventSheet } from '@/components/events/event-sheet-context';
import DateTimeField from '@/components/ui/date-time-field';
import { APPROVED_NEIGHBORHOODS } from '@/lib/neighborhoods';
import { supabase } from '@/lib/supabase';

type Mode = 'link' | 'text' | 'manual';

type ParsedData = {
  title?: string;
  description?: string;
  date?: string;
  venue_name?: string;
  neighborhood?: string;
  street_address?: string;
  external_url?: string;
};

export type LocationHint = {
  latitude: number;
  longitude: number;
  neighborhood: string | null;
};

type Props = {
  userId: string;
  hint?: LocationHint | null;
  ref?: Ref<BottomSheetModal>;
};

// text-[14px] not text-sm: a lineHeight on an iOS TextInput clips descenders (g, p).
const inputBase = 'rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-[14px] text-[#F2F2F5]';

// No 'public': a user-created event is for your network. The DB enforces
// the same (events_user_created_not_public, 2026-09-11).
const VISIBILITY_OPTIONS: readonly {
  value: 'friends_only' | 'friends_of_friends';
  label: string;
  description: string;
}[] = [
  { value: 'friends_only', label: 'Friends', description: 'Only your direct friends can see this event.' },
  { value: 'friends_of_friends', label: 'Friends+', description: 'Your friends and their friends can see this event.' },
];

export default function CreateEventSheet({ userId, hint, ref }: Props) {
  const { openEvent, bumpRefresh, setFocusCreated } = useEventSheet();

  const [mode, setMode] = useState<Mode>('text');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Keep the form lightweight: fields stay hidden until the user has done
  // something that would populate them (parse succeeded, dropped a pin,
  // switched to manual, or explicitly asked to see them).
  const [fieldsRevealed, setFieldsRevealed] = useState<boolean>(Boolean(hint));

  // Form fields (populated by parse results or filled manually).
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(''); // YYYY-MM-DDTHH:MM
  const [venueName, setVenueName] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState(hint?.neighborhood ?? '');
  const [description, setDescription] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [showNeighborhoodPicker, setShowNeighborhoodPicker] = useState(false);
  const [visibility, setVisibility] = useState<'friends_only' | 'friends_of_friends'>('friends_only');

  // Coords sourced from a map long-press. When present we skip the geocode
  // Edge Function on submit — exact tap location beats any address guess.
  const [pinnedCoords, setPinnedCoords] = useState<{ latitude: number; longitude: number } | null>(
    hint ? { latitude: hint.latitude, longitude: hint.longitude } : null
  );

  // Re-seed when a NEW hint comes in (e.g. user drops another pin without
  // dismissing between opens). During render, keyed on hint identity, so
  // the form never paints the old pin first.
  const [seenHint, setSeenHint] = useState(hint);
  if (hint !== seenHint) {
    setSeenHint(hint);
    if (hint) {
      setNeighborhood(hint.neighborhood ?? '');
      setPinnedCoords({ latitude: hint.latitude, longitude: hint.longitude });
    }
  }

  function reset() {
    setMode('text');
    setUrl('');
    setText('');
    setError(null);
    setTitle('');
    setDate('');
    setVenueName('');
    setStreetAddress('');
    setNeighborhood('');
    setDescription('');
    setExternalUrl('');
    setShowNeighborhoodPicker(false);
    setPinnedCoords(null);
    setFieldsRevealed(false);
  }

  function applyParsed(data: ParsedData) {
    if (data.title) setTitle(data.title);
    if (data.date) setDate(data.date);
    if (data.venue_name) setVenueName(data.venue_name);
    if (data.street_address) setStreetAddress(data.street_address);
    if (data.neighborhood) setNeighborhood(data.neighborhood);
    if (data.description) setDescription(data.description);
    if (data.external_url) setExternalUrl(data.external_url);
    // Something came back — reveal the form so the user can tweak.
    setFieldsRevealed(true);
  }

  async function handleParseUrl() {
    if (!url.trim()) return;
    setError(null);
    setParsing(true);
    const { data, error: fnError } = await supabase.functions.invoke('parse-event-url', {
      body: { url: url.trim() },
    });
    setParsing(false);
    if (fnError) return setError(fnError.message);
    const result = data as { data?: ParsedData; error?: string };
    if (result.error) return setError(result.error);
    if (result.data) applyParsed(result.data);
  }

  async function handleParseText() {
    if (!text.trim()) return;
    setError(null);
    setParsing(true);
    const { data, error: fnError } = await supabase.functions.invoke('parse-event-text', {
      body: { text: text.trim() },
    });
    setParsing(false);
    if (fnError) return setError(fnError.message);
    const result = data as { data?: ParsedData; error?: string };
    if (result.error) return setError(result.error);
    if (result.data) applyParsed(result.data);
  }

  async function handleSubmit() {
    setError(null);

    if (!title.trim()) return setError('Title is required');
    if (!date.trim()) return setError('Date is required');
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) return setError('Invalid date');
    if (parsedDate < new Date()) return setError('Date must be in the future');

    setSubmitting(true);
    // 1) Resolve coords. If the user long-pressed a spot on the map, honor
    // that exactly and skip the geocode chain entirely. Otherwise run the
    // fallback chain via the geocode Edge Function.
    let geo: { latitude: number; longitude: number; neighborhood: string | null };
    if (pinnedCoords) {
      geo = {
        latitude: pinnedCoords.latitude,
        longitude: pinnedCoords.longitude,
        neighborhood: neighborhood.trim() || null,
      };
    } else {
      const { data: geoResp, error: geoErr } = await supabase.functions.invoke('geocode', {
        body: {
          street_address: streetAddress.trim() || null,
          venue_name: venueName.trim() || null,
          neighborhood: neighborhood.trim() || null,
        },
      });
      if (geoErr) {
        setSubmitting(false);
        return setError(geoErr.message);
      }
      const resp = geoResp as { latitude?: number; longitude?: number; neighborhood?: string | null; error?: string };
      if (resp.error || resp.latitude == null || resp.longitude == null) {
        setSubmitting(false);
        return setError(resp.error ?? "Couldn't resolve a location.");
      }
      geo = { latitude: resp.latitude, longitude: resp.longitude, neighborhood: resp.neighborhood ?? null };
    }

    // 2) Insert event.
    const { data: inserted, error: insertError } = await supabase
      .from('events')
      .insert({
        title: title.trim(),
        description: description.trim() || '',
        date: parsedDate.toISOString(),
        venue_name: venueName.trim() || null,
        street_address: streetAddress.trim() || null,
        neighborhood: geo.neighborhood ?? (neighborhood.trim() || null),
        latitude: geo.latitude,
        longitude: geo.longitude,
        external_url: externalUrl.trim() || null,
        source: 'user_created',
        created_by: userId,
        visibility,
      })
      .select('id')
      .single();

    if (insertError || !inserted) {
      setSubmitting(false);
      return setError(insertError?.message ?? 'Failed to create event');
    }

    // 3) Auto-RSVP creator as going (matches web semantics).
    await supabase
      .from('event_interests')
      .insert({ user_id: userId, event_id: inserted.id, status: 'going' });

    setSubmitting(false);
    // Broadcast so any screen showing event lists / map pins reloads.
    bumpRefresh();
    // Signal the map to jump to the new pin (Friends mode, correct week,
    // centered coords). No-op if the event is outside the slider's range.
    setFocusCreated({
      eventId: inserted.id,
      date: parsedDate.toISOString(),
      latitude: geo.latitude,
      longitude: geo.longitude,
    });
    (ref as { current?: BottomSheetModal | null } | null)?.current?.dismiss();
    // Small delay so sheet dismisses cleanly before the next one opens.
    setTimeout(() => openEvent(inserted.id, { title: title.trim(), date: parsedDate.toISOString(), venueName: venueName || null }), 300);
  }

  const modeMeta: Record<Mode, { label: string; icon: typeof Link }> = useMemo(
    () => ({
      text: { label: 'Describe it', icon: Sparkles },
      link: { label: 'Paste link', icon: Link },
      manual: { label: 'Manual', icon: Pencil },
    }),
    []
  );

  function selectMode(m: Mode) {
    setMode(m);
    // Manual is form-first — reveal fields immediately when picked.
    if (m === 'manual') setFieldsRevealed(true);
  }

  return (
    <BottomSheetModal
      // Library default accessible={true} collapses the sheet into ONE
      // accessibility element: contents vanish from VoiceOver and UI
      // automation (found 2026-09-13). Expose the children.
      accessible={false}
      ref={ref}
      snapPoints={['70%', '92%']}
      backgroundStyle={{ backgroundColor: '#0F1523' }}
      handleIndicatorStyle={{ backgroundColor: '#52525C' }}
      enablePanDownToClose
      onDismiss={reset}
      // extend (not interactive): sheet top stays put, internal area grows
      // upward to meet the keyboard. Leaves the map visible above the sheet
      // and removes the gap between form content and keyboard top.
      keyboardBehavior="extend"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.55} pressBehavior="close" />
      )}>
      <View className="flex-row items-center justify-between border-b border-white/10 px-5 pb-3">
        <Text className="text-base font-semibold text-[#F2F2F5]">New event</Text>
        <Pressable
          onPress={() => (ref as { current?: BottomSheetModal | null } | null)?.current?.dismiss()}
          hitSlop={12}
          className="h-8 w-8 items-center justify-center rounded-full bg-white/10">
          <X size={16} color="#F2F2F5" />
        </Pressable>
      </View>

      <BottomSheetScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled">
        <View className="flex-row gap-2">
          {(['text', 'link', 'manual'] as const).map((m) => {
            const Icon = modeMeta[m].icon;
            const selected = mode === m;
            return (
              <Pressable
                key={m}
                onPress={() => selectMode(m)}
                className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 ${
                  selected ? 'border border-[#3B7DD8] bg-[#3B7DD8]/15' : 'border border-white/10 bg-white/5'
                }`}>
                <Icon size={13} color={selected ? '#3B7DD8' : '#8E8E98'} />
                <Text className={`text-xs font-semibold ${selected ? 'text-[#3B7DD8]' : 'text-[#8E8E98]'}`}>
                  {modeMeta[m].label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {mode === 'link' ? (
          <View className="mt-4 gap-2">
            <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
              Event URL
            </Text>
            <View className="flex-row gap-2">
              <BottomSheetTextInput
                value={url}
                onChangeText={setUrl}
                placeholder="https://…"
                placeholderTextColor="#52525C"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                className={`${inputBase} flex-1`}
              />
              <Pressable
                onPress={handleParseUrl}
                disabled={parsing || !url.trim()}
                className="items-center justify-center rounded-xl bg-[#3B7DD8] px-4 disabled:opacity-40">
                {parsing ? <ActivityIndicator color="#fff" /> : <Text className="text-sm font-semibold text-white">Fetch</Text>}
              </Pressable>
            </View>
            <Text className="text-[11px] text-[#52525C]">
              We&apos;ll fetch the page and auto-fill the fields below.
            </Text>
          </View>
        ) : null}

        {mode === 'text' ? (
          <View className="mt-4 gap-2">
            <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
              Describe the event
            </Text>
            <BottomSheetTextInput
              value={text}
              onChangeText={setText}
              placeholder="Pilates at Prospect Park this Sunday at 10am"
              placeholderTextColor="#52525C"
              multiline
              numberOfLines={4}
              maxLength={2000}
              className={`${inputBase} min-h-[100px]`}
            />
            <Pressable
              onPress={handleParseText}
              disabled={parsing || !text.trim()}
              className="flex-row items-center justify-center gap-1.5 rounded-xl bg-[#3B7DD8] px-4 py-2.5 disabled:opacity-40">
              {parsing ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Sparkles size={13} color="#fff" />
                  <Text className="text-sm font-semibold text-white">Extract fields</Text>
                </>
              )}
            </Pressable>
          </View>
        ) : null}

        {error ? <Text className="mt-3 text-sm text-red-400">{error}</Text> : null}

        {pinnedCoords ? (
          <View className="mt-4 flex-row items-center gap-2 rounded-xl border border-[#3B7DD8]/30 bg-[#3B7DD8]/10 px-3 py-2.5">
            <MapPin size={14} color="#3B7DD8" />
            <Text className="text-xs text-[#3B7DD8]">
              Pin dropped{neighborhood ? ` in ${neighborhood}` : ''} — this exact spot will be used.
            </Text>
          </View>
        ) : null}

        {/* Form fields — hidden by default to keep the sheet lightweight.
            Auto-revealed after a successful parse, when the user drops a pin,
            or when they switch to Manual. Also a soft "fill in manually" link
            for anyone who wants to override without parsing. */}
        {!fieldsRevealed ? (
          <Pressable onPress={() => setFieldsRevealed(true)} className="mt-4 py-3">
            <Text className="text-center text-xs text-[#8E8E98]">
              Prefer to fill in details yourself? <Text className="text-[#3B7DD8]">Show fields</Text>
            </Text>
          </Pressable>
        ) : null}

        {fieldsRevealed ? (
        <View className="mt-6 gap-3 border-t border-white/10 pt-6">
          <FormField label="Title" required>
            <BottomSheetTextInput
              value={title}
              onChangeText={setTitle}
              placeholder="What's it called?"
              placeholderTextColor="#52525C"
              maxLength={200}
              className={inputBase}
            />
          </FormField>

          <FormField label="Date & time" required>
            <DateTimeField
              mode="datetime"
              value={date}
              onChange={setDate}
              placeholder="Pick date & time"
              minimumDate={new Date()}
            />
          </FormField>

          <FormField label="Venue">
            <BottomSheetTextInput
              value={venueName}
              onChangeText={setVenueName}
              placeholder="Madison Square Garden"
              placeholderTextColor="#52525C"
              maxLength={200}
              className={inputBase}
            />
          </FormField>

          <FormField label="Address">
            <BottomSheetTextInput
              value={streetAddress}
              onChangeText={setStreetAddress}
              placeholder="123 Main St, Brooklyn"
              placeholderTextColor="#52525C"
              maxLength={300}
              className={inputBase}
            />
          </FormField>

          <FormField label="Neighborhood">
            <Pressable
              onPress={() => setShowNeighborhoodPicker((s) => !s)}
              className={`${inputBase} flex-row items-center justify-between`}>
              <Text className={neighborhood ? 'text-sm text-[#F2F2F5]' : 'text-sm text-[#52525C]'}>
                {neighborhood || 'Pick a neighborhood'}
              </Text>
              <ChevronDown size={14} color="#8E8E98" />
            </Pressable>
            {showNeighborhoodPicker ? (
              <View className="mt-2 max-h-56 rounded-xl border border-white/10 bg-[#080D16] p-2">
                <BottomSheetScrollView>
                  <Pressable
                    onPress={() => { setNeighborhood(''); setShowNeighborhoodPicker(false); }}
                    className="px-3 py-2">
                    <Text className="text-sm text-[#52525C]">Clear</Text>
                  </Pressable>
                  {APPROVED_NEIGHBORHOODS.map((n) => (
                    <Pressable
                      key={n}
                      onPress={() => { setNeighborhood(n); setShowNeighborhoodPicker(false); }}
                      className={`rounded-lg px-3 py-2 ${neighborhood === n ? 'bg-[#3B7DD8]/15' : ''}`}>
                      <Text className={neighborhood === n ? 'text-sm text-[#3B7DD8]' : 'text-sm text-[#F2F2F5]'}>
                        {n}
                      </Text>
                    </Pressable>
                  ))}
                </BottomSheetScrollView>
              </View>
            ) : null}
          </FormField>

          <FormField label="Description">
            <BottomSheetTextInput
              value={description}
              onChangeText={setDescription}
              placeholder="What's the vibe?"
              placeholderTextColor="#52525C"
              multiline
              numberOfLines={3}
              maxLength={2000}
              className={`${inputBase} min-h-[80px]`}
            />
          </FormField>

          {externalUrl ? (
            <FormField label="Source URL">
              <BottomSheetTextInput
                value={externalUrl}
                onChangeText={setExternalUrl}
                autoCapitalize="none"
                keyboardType="url"
                className={inputBase}
              />
            </FormField>
          ) : null}

          <FormField label="Who can see this?">
            <View className="flex-row gap-1.5">
              {VISIBILITY_OPTIONS.map((opt) => {
                const selected = visibility === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setVisibility(opt.value)}
                    className={`flex-1 rounded-xl px-2 py-2 ${
                      selected ? 'border border-[#3B7DD8] bg-[#3B7DD8]/15' : 'border border-white/10 bg-white/5 active:bg-white/10'
                    }`}>
                    <Text
                      className={`text-center text-xs font-semibold ${
                        selected ? 'text-[#3B7DD8]' : 'text-[#8E8E98]'
                      }`}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text className="text-[10px] text-[#52525C]">
              {VISIBILITY_OPTIONS.find((o) => o.value === visibility)!.description}
            </Text>
          </FormField>
        </View>
        ) : null}

        <Pressable
          onPress={handleSubmit}
          disabled={submitting || !fieldsRevealed || !title.trim() || !date.trim()}
          className="mt-6 flex-row items-center justify-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80 disabled:opacity-40">
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-base font-semibold text-white">Create event</Text>
          )}
        </Pressable>
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

function FormField({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View className="gap-1.5">
      <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
        {label}
        {required ? <Text className="text-red-400"> *</Text> : null}
      </Text>
      {children}
      {hint ? <Text className="text-[10px] text-[#52525C]">{hint}</Text> : null}
    </View>
  );
}
