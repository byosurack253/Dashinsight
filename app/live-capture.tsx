import { Link, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { ProGate } from '@/components/ProGate';
import { Card, Header, PrimaryButton, Screen } from '@/components/ui';
import { colors, radius } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import {
  captureLiveFields,
  isLiveShareActive,
  liveCaptureSupported,
  liveCaptureUnavailableReason,
  startLiveShare,
  stopLiveShare,
} from '@/lib/capture';
import { parseMoney, round2 } from '@/lib/format';
import type { Delivery, ExtractedFields } from '@/lib/types';

export default function LiveCaptureScreen() {
  return (
    <ProGate title="Live Screen Capture" feature="Live Android screen capture">
      <LiveCaptureBody />
    </ProGate>
  );
}

function LiveCaptureBody() {
  const router = useRouter();
  const { addDeliveries } = useApp();
  const { width } = useWindowDimensions();
  const compact = width < 420;
  const supported = liveCaptureSupported();
  const [sharing, setSharing] = useState(isLiveShareActive());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<ExtractedFields | null>(null);

  const unavailable = useMemo(() => liveCaptureUnavailableReason(), []);

  async function startShare() {
    setError('');
    setBusy(true);
    try {
      await startLiveShare();
      setSharing(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Screen share did not start.');
    } finally {
      setBusy(false);
    }
  }

  async function stopShare() {
    await stopLiveShare();
    setSharing(false);
  }

  async function captureNow() {
    setError('');
    setBusy(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 350));
      const fields = await captureLiveFields();
      setDraft(fields);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the current screen.');
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!draft) return;
    const basePay = parseMoney(draft.basePay);
    const tip = parseMoney(draft.tip);
    const total = parseMoney(draft.total) || round2(basePay + tip);
    const delivery: Delivery = {
      id: `cap-${Date.now()}`,
      merchant: draft.merchant || 'Unknown merchant',
      date: draft.date,
      time: draft.time,
      basePay,
      tip,
      total,
      status: 'completed',
      source: 'capture',
      area: draft.area?.trim() || undefined,
      miles: Number(draft.miles) || undefined,
      minutes: Number(draft.minutes) || undefined,
    };
    await addDeliveries([delivery]);
    router.replace('/(tabs)/orders');
  }

  return (
    <Screen>
      <Header title={compact ? 'Live Capture' : 'Live Screen Capture'} back />
      {!supported ? (
        <Card>
          <Text style={styles.title}>Import screenshots instead</Text>
          <Text style={styles.copy}>{unavailable}</Text>
          <Link href="/import" asChild>
            <Pressable style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Import Screenshots</Text>
            </Pressable>
          </Link>
        </Card>
      ) : (
        <>
          <Text style={styles.copy}>
            Start screen share yourself. Android will show the system capture indicator. DashInsight reads merchant, pay, tip, time, and totals from the frames, then waits for you to review before saving. It does not open or control DoorDash.
          </Text>
          <View style={[styles.row, compact && styles.rowCompact]}>
            <View style={{ flex: 1 }}>
              {sharing ? (
                <PrimaryButton label="Stop share" onPress={stopShare} />
              ) : (
                <PrimaryButton label="Start screen share" onPress={startShare} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Pressable onPress={captureNow} disabled={!sharing || busy} style={[styles.secondaryBtn, (!sharing || busy) && styles.disabled]}>
                <Text style={styles.secondaryText}>Capture & OCR</Text>
              </Pressable>
            </View>
          </View>
          {busy ? <ActivityIndicator color={colors.red} /> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {sharing ? <Text style={styles.status}>Screen share is on. The Android capture indicator stays visible.</Text> : null}
        </>
      )}

      {draft ? (
        <Card>
          <Text style={styles.title}>Review extracted fields</Text>
          {draft.imageUri ? <Image source={{ uri: draft.imageUri }} style={[styles.preview, compact && styles.previewCompact]} /> : null}
          <Field label="Merchant" value={draft.merchant} onChange={(merchant) => setDraft({ ...draft, merchant })} />
          <Field label="Area" value={draft.area ?? ''} onChange={(area) => setDraft({ ...draft, area })} />
          <Field label="Date" value={draft.date} onChange={(date) => setDraft({ ...draft, date })} />
          <Field label="Time" value={draft.time} onChange={(time) => setDraft({ ...draft, time })} />
          <Field label="DoorDash Pay" value={draft.basePay} onChange={(basePay) => setDraft({ ...draft, basePay })} />
          <Field label="Tip" value={draft.tip} onChange={(tip) => setDraft({ ...draft, tip })} />
          <Field label="Total" value={draft.total} onChange={(total) => setDraft({ ...draft, total })} />
          <Field label="Miles" value={draft.miles ?? ''} onChange={(miles) => setDraft({ ...draft, miles })} />
          <Field label="Minutes" value={draft.minutes ?? ''} onChange={(minutes) => setDraft({ ...draft, minutes })} />
          <Text style={styles.raw}>{draft.rawText || 'No OCR text. Enter the fields manually.'}</Text>
          <PrimaryButton label="Save captured order" onPress={save} />
        </Card>
      ) : null}
    </Screen>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <View style={{ marginBottom: 8 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} style={styles.input} placeholderTextColor={colors.muted} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontWeight: '800', fontSize: 16, marginBottom: 8 },
  copy: { color: colors.muted, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 8 },
  rowCompact: { flexDirection: 'column' },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: colors.card,
  },
  secondaryText: { color: colors.text, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  error: { color: colors.red, fontWeight: '700' },
  status: { color: colors.green, fontWeight: '700' },
  preview: { width: '100%', height: 180, borderRadius: 12, marginBottom: 12, backgroundColor: colors.cardAlt },
  previewCompact: { height: 120 },
  label: { color: colors.muted, marginBottom: 4, fontSize: 12 },
  input: {
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  raw: { color: colors.muted2, fontSize: 11, marginVertical: 8 },
});
