import * as ImagePicker from 'expo-image-picker';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, Header, PrimaryButton, Screen } from '@/components/ui';
import { colors, radius } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { parseMoney, round2 } from '@/lib/format';
import { recognizeImage } from '@/lib/ocr';
import type { Delivery, ExtractedFields } from '@/lib/types';

export default function ImportScreen() {
  const router = useRouter();
  const { addDeliveries } = useApp();
  const [images, setImages] = useState<string[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [drafts, setDrafts] = useState<ExtractedFields[]>([]);

  async function pickImages() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 1,
    });
    if (!result.canceled) {
      setImages(result.assets.map((asset) => asset.uri));
      setDrafts([]);
    }
  }

  async function extract() {
    if (!images.length) return;
    setExtracting(true);
    try {
      const next: ExtractedFields[] = [];
      for (const uri of images) {
        next.push(await recognizeImage(uri));
      }
      setDrafts(next);
    } finally {
      setExtracting(false);
    }
  }

  function updateDraft(index: number, patch: Partial<ExtractedFields>) {
    setDrafts((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  }

  async function save() {
    const deliveries: Delivery[] = drafts.map((draft, index) => {
      const basePay = parseMoney(draft.basePay);
      const tip = parseMoney(draft.tip);
      const total = parseMoney(draft.total) || round2(basePay + tip);
      return {
        id: `imp-${Date.now()}-${index}`,
        merchant: draft.merchant || 'Unknown merchant',
        date: draft.date,
        time: draft.time,
        basePay,
        tip,
        total,
        status: 'completed',
        source: 'import',
        area: draft.area?.trim() || undefined,
      };
    });
    await addDeliveries(deliveries);
    router.replace('/(tabs)/orders');
  }

  return (
    <Screen>
      <Header title="Import Screenshots" back />
      <Text style={styles.copy}>
        Add screenshots of earnings and order details. OCR runs on this device or in the browser. If a field is wrong, correct it before saving. Data stays local.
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
      {Platform.OS === 'web' ? (
        <Text style={styles.copy}>
          Live screen reading is not available in the browser. iPhone cannot read another app's screen, so import is the path there.
        </Text>
      ) : null}
      <View style={styles.thumbs}>
        {images.map((uri) => (
          <Image key={uri} source={{ uri }} style={styles.thumb} />
        ))}
        <Pressable onPress={pickImages} style={styles.add}>
          <Text style={styles.addText}>+ Add Screenshots</Text>
        </Pressable>
      </View>
      {extracting ? <ActivityIndicator color={colors.red} /> : <PrimaryButton label="Import & Extract" onPress={extract} />}
      {drafts.map((draft, index) => (
        <Card key={`${draft.imageUri}-${index}`}>
          <Text style={styles.reviewTitle}>Review extracted fields</Text>
          <Field label="Merchant" value={draft.merchant} onChange={(merchant) => updateDraft(index, { merchant })} />
          <Field label="Area" value={draft.area ?? ''} onChange={(area) => updateDraft(index, { area })} />
          <Field label="Date" value={draft.date} onChange={(date) => updateDraft(index, { date })} />
          <Field label="Time" value={draft.time} onChange={(time) => updateDraft(index, { time })} />
          <Field label="DoorDash Pay" value={draft.basePay} onChange={(basePay) => updateDraft(index, { basePay })} />
          <Field label="Tip" value={draft.tip} onChange={(tip) => updateDraft(index, { tip })} />
          <Field label="Total" value={draft.total} onChange={(total) => updateDraft(index, { total })} />
          <Text style={styles.raw}>{draft.rawText || 'No OCR text. Enter the fields manually.'}</Text>
        </Card>
      ))}
      {drafts.length ? <PrimaryButton label="Save imported orders" onPress={save} /> : null}
    </Screen>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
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
  add: {
    minWidth: 120,
    height: 72,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  addText: { color: colors.text, fontWeight: '700' },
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
});
