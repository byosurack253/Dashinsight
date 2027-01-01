import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Card, Header, Screen } from '@/components/ui';
import { colors } from '@/constants/theme';
import { useEntitlement } from '@/context/EntitlementProvider';
import {
  PRO_MONTHLY_PRICE,
  PRO_MONTHLY_PRODUCT_ID,
  PRO_TRIAL_DAYS,
  PRO_YEARLY_PRICE,
  PRO_YEARLY_PRODUCT_ID,
  STORE_PRODUCTS,
  storeBillingUnavailableReason,
  type StoreProductId,
} from '@/lib/billing';

const FREE_FEATURES = ['Dashboard', 'Order history', 'Screenshot import', 'Weekly profit and shareable recap'];
const PRO_FEATURES = ['One-tap live offer score', 'Live hotspot map', 'Live Android screen capture', 'TomTom traffic on the offer score'];

export default function ProScreen() {
  const { isPro, entitlement, startTrial, unlockPro, clearUnlock } = useEntitlement();
  const [selected, setSelected] = useState<StoreProductId>(PRO_MONTHLY_PRODUCT_ID);
  const [message, setMessage] = useState('');

  async function requestStorePurchase() {
    setMessage(storeBillingUnavailableReason());
  }

  async function beginTrial() {
    await startTrial(selected);
    setMessage(`Development trial started for ${PRO_TRIAL_DAYS} days. No charge was made.`);
  }

  async function unlock() {
    await unlockPro(selected);
    setMessage('Development unlock is on. No charge was made.');
  }

  async function lock() {
    await clearUnlock();
    setMessage('Development unlock cleared. Free features stay available.');
  }

  return (
    <Screen>
      <Header title="DashInsight Pro" back />
      <Text style={styles.lead}>
        {PRO_MONTHLY_PRICE} a month or {PRO_YEARLY_PRICE} a year. {PRO_TRIAL_DAYS}-day trial. No ads.
      </Text>

      <Card>
        <Text style={styles.section}>Free</Text>
        {FREE_FEATURES.map((item) => (
          <Text key={item} style={styles.line}>
            {item}
          </Text>
        ))}
      </Card>

      <Card>
        <Text style={styles.section}>Pro</Text>
        {PRO_FEATURES.map((item) => (
          <Text key={item} style={styles.line}>
            {item}
          </Text>
        ))}
      </Card>

      {STORE_PRODUCTS.map((product) => {
        const active = selected === product.id;
        return (
          <Pressable key={product.id} onPress={() => setSelected(product.id)}>
            <Card style={[styles.plan, active && styles.planActive]}>
              <Text style={styles.planTitle}>{product.title}</Text>
              <Text style={styles.planPrice}>
                {product.price} / {product.period}
              </Text>
              <Text style={styles.planId}>{product.id}</Text>
              <Text style={styles.planTrial}>{product.trialDays}-day trial</Text>
            </Card>
          </Pressable>
        );
      })}

      <Pressable style={styles.primary} onPress={requestStorePurchase}>
        <Text style={styles.primaryText}>
          Subscribe {selected === PRO_YEARLY_PRODUCT_ID ? PRO_YEARLY_PRICE : PRO_MONTHLY_PRICE}
        </Text>
      </Pressable>

      <Card>
        <Text style={styles.section}>Development unlock</Text>
        <Text style={styles.copy}>
          Real Apple and Google billing cannot finish without store accounts. These buttons unlock Pro on this device only. They do not charge a card and they do not talk to the stores.
        </Text>
        <Pressable style={styles.secondary} onPress={beginTrial}>
          <Text style={styles.secondaryText}>Start {PRO_TRIAL_DAYS}-day development trial</Text>
        </Pressable>
        <Pressable style={styles.secondary} onPress={unlock}>
          <Text style={styles.secondaryText}>Unlock Pro for development</Text>
        </Pressable>
        {isPro ? (
          <Pressable style={styles.secondary} onPress={lock}>
            <Text style={styles.secondaryText}>Clear development unlock</Text>
          </Pressable>
        ) : null}
        <Text style={styles.status}>
          {isPro
            ? `Pro is on (${entitlement.source}${entitlement.trialEndsAt ? `, trial until ${entitlement.trialEndsAt.slice(0, 10)}` : ''}).`
            : 'Pro is off. Free features stay available.'}
        </Text>
      </Card>

      {message ? <Text style={styles.message}>{message}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  lead: { color: colors.text, fontSize: 16, fontWeight: '700', lineHeight: 22 },
  section: { color: colors.red, fontWeight: '800', marginBottom: 8 },
  line: { color: colors.text, marginBottom: 4 },
  plan: { borderWidth: 1, borderColor: colors.border },
  planActive: { borderColor: colors.red },
  planTitle: { color: colors.text, fontWeight: '800', fontSize: 16 },
  planPrice: { color: colors.text, marginTop: 4, fontSize: 18, fontWeight: '700' },
  planId: { color: colors.muted, marginTop: 4, fontSize: 12 },
  planTrial: { color: colors.muted, marginTop: 2, fontSize: 12 },
  primary: {
    backgroundColor: colors.red,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryText: { color: colors.text, fontWeight: '800', fontSize: 16 },
  copy: { color: colors.muted, lineHeight: 20, marginBottom: 12 },
  secondary: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  secondaryText: { color: colors.text, fontWeight: '700' },
  status: { color: colors.muted, marginTop: 4 },
  message: { color: colors.text, lineHeight: 20 },
});
