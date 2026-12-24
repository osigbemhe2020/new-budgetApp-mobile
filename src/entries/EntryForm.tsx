import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { FormField } from '@/components/ui/FormField';
import { ChoiceGroup } from '@/components/ui/ChoiceGroup';
import { DateField } from '@/components/ui/DateField';
import { FormError } from '@/components/auth/FormError';
import { PrimaryButton } from '@/components/auth/PrimaryButton';
import { todayString } from '@/utils/date';
import { CATEGORIES, CategoryId } from './categories';
import { isValidNairaInput, parseNairaToKobo } from './money';
import type { Direction, Entry, NewEntry } from './types';

type Props = {
  // Must resolve only after the entry is really stored, and throw if it was not.
  onSave: (entry: NewEntry) => Promise<void>;
  entry?: Entry | null;
  initialDirection?: Direction;
  serverBacked?: boolean;
};

export function EntryForm({ onSave, entry, initialDirection = 'expense', serverBacked = false }: Props) {
  const isEditing = entry !== null && entry !== undefined;
  const [direction, setDirection] = useState<Direction>(entry?.direction ?? initialDirection);
  const [amount, setAmount] = useState(
    entry ? (entry.amountKobo / 100).toFixed(2) : ''
  );
  const [label, setLabel] = useState(entry?.label ?? '');
  const [category, setCategory] = useState<CategoryId | null>(entry?.category ?? null);
  const [date, setDate] = useState(entry?.date ?? todayString());
  const [errors, setErrors] = useState({ amount: '', label: '', category: '' });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const savingRef = useRef(false); // blocks a second tap before the screen re-renders
  const pendingId = useRef(entry?.id ?? Crypto.randomUUID());

  useEffect(() => {
    if (entry) {
      setDirection(entry.direction);
      setAmount((entry.amountKobo / 100).toFixed(2));
      setLabel(entry.label);
      setCategory(entry.category);
      setDate(entry.date);
      pendingId.current = entry.id;
      setErrors({ amount: '', label: '', category: '' });
      setFormError('');
      return;
    }

    setDirection(initialDirection);
    setAmount('');
    setLabel('');
    setCategory(null);
    setDate(todayString());
    pendingId.current = Crypto.randomUUID();
    setErrors({ amount: '', label: '', category: '' });
    setFormError('');
  }, [entry, initialDirection]);

  const handleSave = async () => {
    if (savingRef.current) return;

    const amountKobo = parseNairaToKobo(amount);
    const next = { amount: '', label: '', category: '' };

    if (!amount) next.amount = 'Enter an amount';
    else if (amountKobo === null) next.amount = 'Enter an amount above ₦0 with up to 2 decimal places';
    if (!label.trim()) next.label = 'Add a short label';
    if (direction === 'expense' && !category) next.category = 'Choose a category';

    setErrors(next);
    if (amountKobo === null || (direction === 'expense' && !category) || next.label) return;

    savingRef.current = true;
    setSaving(true);
    setFormError('');

    try {
      await onSave({
        id: isEditing ? entry!.id : pendingId.current,
        amountKobo,
        direction,
        label: label.trim(),
        date,
        category: category ?? 'other',
      });
    } catch {
      // Keep everything the user typed so they can retry.
      setFormError('Not saved. Your entry is still here, so you can try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <View style={styles.directionBadge}>
        <Ionicons
          name={direction === 'income' ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'}
          size={18}
          color={direction === 'income' ? '#16804A' : '#BA1A1A'}
        />
        <Text style={styles.directionText}>{direction === 'income' ? 'Income' : 'Expense'}</Text>
      </View>

      <FormField
        label="Amount"
        prefix="₦"
        placeholder="0.00"
        value={amount}
        onChangeText={(text) => {
          // Ignore keystrokes that would make the amount invalid (letters, a 3rd decimal, ...)
          if (!isValidNairaInput(text)) return;
          setAmount(text);
          if (errors.amount) setErrors((e) => ({ ...e, amount: '' }));
          if (formError) setFormError('');
        }}
        error={errors.amount}
        keyboardType="decimal-pad"
        editable={!saving}
      />

      <FormField
        label="Label"
        icon="pricetag-outline"
        placeholder="e.g. Bread, Salary"
        value={label}
        onChangeText={(text) => {
          setLabel(text);
          if (errors.label) setErrors((e) => ({ ...e, label: '' }));
          if (formError) setFormError('');
        }}
        error={errors.label}
        autoCapitalize="sentences"
        maxLength={60}
        editable={!saving}
      />

      {direction === 'expense' && (
        <ChoiceGroup
          label="Category"
          options={CATEGORIES}
          value={category}
          onChange={(value) => {
            setCategory(value);
            if (errors.category) setErrors((e) => ({ ...e, category: '' }));
          }}
          error={errors.category}
          disabled={saving}
        />
      )}

      {(!serverBacked || (entry?.origin === 'legacy')) && (
        <DateField label="Date" value={date} onChange={setDate} />
      )}

      <FormError message={formError} />

      <PrimaryButton
        label={isEditing ? 'Save changes' : 'Save entry'}
        loadingLabel={isEditing ? 'Saving changes...' : 'Saving...'}
        loading={saving}
        onPress={handleSave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  directionBadge: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: '#F1F3F8',
  },
  directionText: { color: '#434655', fontSize: 13, lineHeight: 18, fontWeight: '600' },
});