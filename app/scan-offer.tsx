import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ProGate } from '@/components/ProGate';
import { Card, Header, PrimaryButton, Screen } from '@/components/ui';
import { colors, radius } from '@/constants/theme';
import { useApp } from '@/context/AppProvider';
import { recognizeOfferImage } from '@/lib/ocr';
import { scoreOffer } from '@/lib/scoreOffer';
import { estimateOfferTraffic } from '@/lib/traffic';
import type { OfferScan, OfferScore } from '@/lib/types';

export default function ScanOfferScreen() {
  return (
    <ProGate title="Scan Offer" feature="One-tap live score">
      <ScanOfferBody />
    </ProGate>
  );
}

function ScanOfferBody() {
  const { data } = useApp();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraError, setCameraError] = useState('');
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState<OfferScan | null>(null);
  const [score, setScore] = useState<OfferScore | null>(null);

  async function readImage(uri: string) {
    setBusy(true);
    setScore(null);
    try {
      const next = await recognizeOfferImage(uri);
      setScan(next);
      const traffic = await estimateOfferTraffic(next.pickup, next.dropoff);
      setScore(scoreOffer(next, data, traffic));
    } finally {
      setBusy(false);
    }
  }

  async function capture() {
    setCameraError('');
    try {
      const photo = await cameraRef.current?.takePictureAsync({ quality: 0.8 });
      if (photo?.uri) await readImage(photo.uri);
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : 'Could not capture a photo.');
    }
  }

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      await readImage(result.assets[0].uri);
    }
  }

  function updateScan(patch: Partial<OfferScan>) {
    if (!scan) return;
    setScan({ ...scan, ...patch });
    setScore(null);
  }

  async function scoreCurrent() {
    if (!scan) return;
    setBusy(true);
    try {
      const traffic = await estimateOfferTraffic(scan.pickup, scan.dropoff);
      setScore(scoreOffer(scan, data, traffic));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Header title="Scan Offer" back />
      <Text style={styles.copy}>
        Point the camera at another phone showing a live DoorDash offer, or use a photo. DashInsight scores take or skip immediately, with dollars per mile and traffic when it is available. You still accept or decline in DoorDash.
      </Text>

      {!permission?.granted ? (
        <PrimaryButton label="Allow camera" onPress={() => requestPermission()} />
      ) : (
        <View style={styles.cameraWrap}>
          <CameraView
            ref={cameraRef}
            style={styles.camera}
            facing="back"
            onMountError={(event) => setCameraError(event.message || 'Camera preview is unavailable on this device.')}
          />
        </View>
      )}
      {cameraError ? <Text style={styles.error}>{cameraError}</Text> : null}
      <PrimaryButton label="Capture offer" onPress={capture} />
      <Pressable onPress={pickPhoto} style={styles.secondaryBtn}>
        <Text style={styles.secondaryText}>Use a photo instead</Text>
      </Pressable>
      {busy ? <ActivityIndicator color={colors.red} /> : null}

      {scan ? (
        <Card>
          <Text style={styles.title}>Review offer fields</Text>
          {scan.imageUri ? <Image source={{ uri: scan.imageUri }} style={styles.preview} /> : null}
          <Field label="Pay" value={scan.pay} onChange={(pay) => updateScan({ pay })} />
          <Field label="Miles" value={scan.miles} onChange={(miles) => updateScan({ miles })} />
          <Field label="Minutes" value={scan.minutes} onChange={(minutes) => updateScan({ minutes })} />
          <Field label="Merchant" value={scan.merchant} onChange={(merchant) => updateScan({ merchant })} />
          <Field label="Pickup" value={scan.pickup} onChange={(pickup) => updateScan({ pickup })} />
          <Field label="Dropoff" value={scan.dropoff} onChange={(dropoff) => updateScan({ dropoff })} />
          <Text style={styles.raw}>{scan.rawText || 'No OCR text. Enter the fields manually.'}</Text>
          <PrimaryButton label="Score again" onPress={() => void scoreCurrent()} />
        </Card>
      ) : null}

      {score ? (
        <Card>
          <Text style={[styles.badge, score.recommendation === 'good' ? styles.good : styles.skip]}>
            {score.recommendation === 'good' ? 'TAKE' : 'SKIP'}
          </Text>
          {score.recommendation === 'borderline' ? <Text style={styles.note}>The numbers are borderline, so the one-tap call is SKIP.</Text> : null}
          <Text style={styles.metric}>Pay ${score.pay.toFixed(2)}</Text>
          <Text style={styles.metric}>
            {score.miles || '—'} mi · {score.offerMinutes || '—'} min on the offer
          </Text>
          {score.trafficIncluded ? (
            <Text style={styles.metric}>
              Traffic-adjusted {score.trafficMinutes} min
              {score.trafficDelayMinutes ? ` · ${score.trafficDelayMinutes} min delay` : ''}
            </Text>
          ) : null}
          <Text style={styles.metric}>${score.perMile.toFixed(2)} / mile</Text>
          <Text style={styles.metric}>${score.perHour.toFixed(2)} / hour</Text>
          <Text style={styles.metric}>History ${score.historyPay.toFixed(2)} / delivery</Text>
          <Text style={styles.metric}>History ${score.historyHourly.toFixed(2)} / active hour</Text>
          {score.merchantAvg ? <Text style={styles.metric}>Merchant history ${score.merchantAvg.toFixed(2)}</Text> : null}
          <Text style={styles.note}>{score.trafficNote}</Text>
          {score.reasons
            .filter((reason) => reason !== score.trafficNote)
            .map((reason) => (
              <Text key={reason} style={styles.reason}>
                {reason}
              </Text>
            ))}
          <Text style={styles.note}>Accept or decline this offer in DoorDash. DashInsight does not control the other app.</Text>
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
  copy: { color: colors.muted, lineHeight: 20 },
  cameraWrap: { height: 280, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' },
  camera: { flex: 1 },
  error: { color: colors.red, fontWeight: '700' },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: colors.card,
  },
  secondaryText: { color: colors.text, fontWeight: '800' },
  title: { color: colors.text, fontWeight: '800', marginBottom: 10 },
  preview: { width: '100%', height: 160, borderRadius: 12, marginBottom: 12, backgroundColor: colors.cardAlt },
  label: { color: colors.muted, marginBottom: 4, fontSize: 12 },
  input: {
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  raw: { color: colors.muted2, fontSize: 11, marginVertical: 8 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#8A6A12',
    color: colors.text,
    fontWeight: '800',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 10,
  },
  good: { backgroundColor: '#1F7A45' },
  skip: { backgroundColor: colors.red },
  metric: { color: colors.text, fontWeight: '700', marginBottom: 4 },
  note: { color: colors.muted, marginTop: 8, lineHeight: 18 },
  reason: { color: colors.text, marginTop: 4 },
});
