import * as ImagePicker from 'expo-image-picker';
import { Link } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, Header, PrimaryButton, Screen } from '@/components/ui';
import { colors, radius } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { dashAlreadyLoggedLabel } from '@/lib/dashKey';
import { parseMoney } from '@/lib/format';
import { recognizeDashImage } from '@/lib/ocr';
import type { DashDraft } from '@/lib/parseDash';
import type { Delivery } from '@/lib/types';

export default function ImportScreen() {
  const { importDash, dashLogged } = useApp();
  const [images, setImages] = useState<string[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [drafts, setDrafts] = useState<DashDraft[]>([]);
  const [message, setMessage] = useState('');

  async function addUris(uris: string[]) {
    setImages((current) => [...current, ...uris]);
    setDrafts([]);
    setMessage('');
  }

  async function pickImages() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 1,
    });
    if (!result.canceled) await addUris(result.assets.map((asset) => asset.uri));
  }

  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setMessage('Camera permission is needed to photograph a DoorDash earnings screen.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 1 });
    if (!result.canceled && result.assets[0]?.uri) await addUris([result.assets[0].uri]);
  }

  async function extract() {
    if (!images.length) return;
    setExtracting(true);
    setMessage('');
    try {
      const next: DashDraft[] = [];
      for (const uri of images) {
        next.push(...(await recognizeDashImage(uri)));
      }
      setDrafts(next);
      const failed = next.filter((draft) => !draft.total && draft.rawText.startsWith('OCR failed'));
      if (failed.length) setMessage(failed.map((draft) => draft.rawText).join('\n'));
      else if (next.length && next.every((draft) => !draft.total && !draft.merchants.length)) {
        setMessage(next[0]?.rawText || 'No DoorDash earnings were found in these photos.');
      }
    } finally {
      setExtracting(false);
    }
  }

  function updateDraft(index: number, patch: Partial<DashDraft>) {
    setDrafts((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  }

  async function save() {
    const notes: string[] = [];
    let saved = 0;
    for (const [index, draft] of drafts.entries()) {
      const total = parseMoney(draft.total);
      if (!draft.date || !total) {
        notes.push(`Dash ${index + 1} needs a date and total before it can be logged.`);
        continue;
      }
      if (dashLogged(draft.date, draft.startTime, draft.endTime, total)) {
        notes.push(dashAlreadyLoggedLabel(draft.date, draft.startTime, draft.endTime, total));
        continue;
      }
      const merchants = draft.merchants.length ? draft.merchants : [{ name: draft.reimbursement ? 'Reimbursement' : 'DoorDash dash', amount: draft.total }];
      const single = merchants.length === 1;
      const deliveries: Delivery[] = merchants.map((merchant, merchantIndex) => ({
        id: `imp-${Date.now()}-${index}-${merchantIndex}`,
        merchant: merchant.name,
        date: draft.date,
        time: draft.startTime || '12:00',
        basePay: merchant.basePay ? parseMoney(merchant.basePay) : single ? parseMoney(draft.basePay) : 0,
        tip: merchant.tip ? parseMoney(merchant.tip) : single ? parseMoney(draft.tip) : 0,
        total: parseMoney(merchant.amount) || total,
        status: 'completed',
        source: 'import',
        minutes: Number(draft.activeMinutes) || undefined,
        notes: draft.deliveryCount ? `${draft.deliveryCount} deliveries on this dash` : undefined,
      }));
      const result = await importDash({
        deliveries,
        session: {
          id: `dash-${Date.now()}-${index}`,
          date: draft.date,
          dashMinutes: Number(draft.dashMinutes) || 0,
          activeMinutes: Number(draft.activeMinutes) || 0,
          startTime: draft.startTime,
          endTime: draft.endTime,
          total,
          basePay: parseMoney(draft.basePay) || undefined,
          tip: parseMoney(draft.tip) || undefined,
        },
        date: draft.date,
        startTime: draft.startTime,
        endTime: draft.endTime,
        total,
      });
      if (result === 'duplicate') notes.push(dashAlreadyLoggedLabel(draft.date, draft.startTime, draft.endTime, total));
      else saved += 1;
    }
    const savedNote = saved ? `Logged ${saved} dash${saved === 1 ? '' : 'es'}.` : '';
    setMessage([savedNote, ...notes].filter(Boolean).join('\n') || 'Nothing new was logged.');
  }

  return (
    <Screen>
      <Header title="Import Earnings" back />
      <Text style={styles.copy}>
        Upload a DoorDash screenshot, or photograph another phone showing the earnings screen. DashInsight reads the dash total, start and end, active time, offers, deliveries, merchants, base pay, and tips. If the photo cannot be read, the reason is shown here. A dash already logged with the same date, start, end, and total is not counted twice.
      </Text>
      {Platform.OS === 'ios' ? (
        <Text style={styles.copy}>iPhone cannot read another app's screen, so import is the path there.</Text>
      ) : null}
      {Platform.OS === 'android' ? (
        <Link href="/live-capture" asChild>
          <Pressable>
            <Text style={styles.link}>Or start live screen capture on Android</Text>
          </Pressable>
        </Link>
      ) : null}
      <View style={styles.thumbs}>
        {images.map((uri) => (
          <Image key={uri} source={{ uri }} style={styles.thumb} />
        ))}
      </View>
      <PrimaryButton label="Upload screenshot or photo" onPress={() => void pickImages()} />
      <Pressable onPress={() => void takePhoto()} style={styles.secondary}>
        <Text style={styles.secondaryText}>Take photo</Text>
      </Pressable>
      {images.length ? <PrimaryButton label="Read earnings" onPress={() => void extract()} /> : null}
      {extracting ? <ActivityIndicator color={colors.red} /> : null}
      {drafts.map((draft, index) => {
        const total = parseMoney(draft.total);
        const duplicate = Boolean(draft.date && total && dashLogged(draft.date, draft.startTime, draft.endTime, total));
        return (
          <Card key={`${draft.imageUri}-${index}`}>
            <Text style={styles.reviewTitle}>{draft.reimbursement ? 'Reimbursement' : draft.inProgress ? 'Dash so far' : 'Dash'}</Text>
            {duplicate ? <Text style={styles.warn}>{dashAlreadyLoggedLabel(draft.date, draft.startTime, draft.endTime, total)}</Text> : null}
            <Field label="Date" value={draft.date} onChange={(date) => updateDraft(index, { date })} />
            <Field label="Start time" value={draft.startTime} onChange={(startTime) => updateDraft(index, { startTime })} />
            <Field label="End time" value={draft.endTime} onChange={(endTime) => updateDraft(index, { endTime })} />
            <Field label="DoorDash base pay" value={draft.basePay} onChange={(basePay) => updateDraft(index, { basePay })} />
            <Field label="Customer tips" value={draft.tip} onChange={(tip) => updateDraft(index, { tip })} />
            <Field label="Total" value={draft.total} onChange={(totalValue) => updateDraft(index, { total: totalValue })} />
            <Field label="Active minutes" value={draft.activeMinutes} onChange={(activeMinutes) => updateDraft(index, { activeMinutes })} />
            <Field label="Dash minutes" value={draft.dashMinutes} onChange={(dashMinutes) => updateDraft(index, { dashMinutes })} />
            {draft.merchants.map((merchant) => (
              <Text key={`${merchant.name}-${merchant.amount}`} style={styles.merchant}>
                {merchant.name} ${merchant.amount}
                {merchant.basePay || merchant.tip ? ` · base $${merchant.basePay || '—'} · tip $${merchant.tip || '—'}` : ''}
              </Text>
            ))}
            <Text style={styles.raw}>{draft.rawText || 'No OCR text. Enter the fields manually.'}</Text>
          </Card>
        );
      })}
      {drafts.length ? <PrimaryButton label="Log earnings" onPress={() => void save()} /> : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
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
  copy: { color: colors.muted, lineHeight: 20 },
  link: { color: colors.red, fontWeight: '700' },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: colors.card },
  secondary: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: colors.card,
  },
  secondaryText: { color: colors.text, fontWeight: '800' },
  reviewTitle: { color: colors.text, fontWeight: '800', marginBottom: 10 },
  label: { color: colors.muted, marginBottom: 4, fontSize: 12 },
  input: {
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  raw: { color: colors.muted2, fontSize: 11, marginTop: 6 },
  merchant: { color: colors.text, marginTop: 4 },
  warn: { color: colors.red, fontWeight: '700', marginBottom: 8 },
  message: { color: colors.text, lineHeight: 20 },
});
