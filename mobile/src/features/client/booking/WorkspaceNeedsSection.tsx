// CARETAKE_HOME_CARE_QUANTITY_V1
// CARETAKE_NAV_PRICING_TEXTNODE_FIX_V1
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { mobileTheme as theme } from '@/design';
import type {
  WorkspaceCategory,
  WorkspacePricingFactor,
} from '@/lib/service-workspace-api';

function money(
  value: string | number | null | undefined,
  currency: string,
) {
  if (value == null || value === '') {
    return '';
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return '';
  }

  return `${currency} ${Math.round(number).toLocaleString()}`;
}

function pricingLabel(
  factor: WorkspacePricingFactor | undefined,
  currency: string,
) {
  if (!factor) return '';

  switch (factor.pricingMethod) {
    case 'INCLUDED':
      return 'Included';
    case 'FIXED':
      return money(factor.amount, currency);
    case 'PER_UNIT': {
      const amount = money(factor.amount, currency);
      return amount ? `${amount} per unit` : 'Priced per unit';
    }
    case 'PER_RECIPIENT': {
      const amount = money(factor.amount, currency);
      return amount ? `${amount} per person` : 'Priced per person';
    }
    case 'PER_HOUR': {
      const amount = money(factor.amount, currency);
      return amount ? `${amount} per hour` : 'Priced per hour';
    }
    case 'PER_OCCURRENCE': {
      const amount = money(factor.amount, currency);
      return amount ? `${amount} per visit` : 'Priced per visit';
    }
    case 'PERCENT':
      return factor.amount != null
        ? `${Number(factor.amount)}% adjustment`
        : 'Percentage adjustment';
    default:
      return '';
  }
}

export function WorkspaceNeedsSection({
  categories,
  pricingFactors,
  currency,
  selected,
  onToggle,
  notes,
  onNotesChange,
  minimumActivities,
  maximumActivities,
  maximumChargeableActivities,
}: {
  categories: WorkspaceCategory[];
  pricingFactors: WorkspacePricingFactor[];
  currency: string;
  selected: string[];
  onToggle(displayName: string): void;
  notes: string;
  onNotesChange(value: string): void;
  minimumActivities?: number | null;
  maximumActivities?: number | null;
  maximumChargeableActivities?: number | null;
}) {
  const count = selected.length;

  const normalizeFactorKey = (
    value: string | null | undefined,
  ) =>
    (value ?? '')
      .trim()
      .toLocaleLowerCase();

  const factorsByItemCode = new Map(
    pricingFactors
      .filter(
        (factor) =>
          factor.serviceItemCode,
      )
      .map((factor) => [
        normalizeFactorKey(
          factor.serviceItemCode,
        ),
        factor,
      ]),
  );

  const factorsByCode = new Map(
    pricingFactors.map((factor) => [
      normalizeFactorKey(
        factor.code,
      ),
      factor,
    ]),
  );

  const factorsByName = new Map(
    pricingFactors.map((factor) => [
      normalizeFactorKey(
        factor.displayName,
      ),
      factor,
    ]),
  );

  return (
    <View style={styles.root}>
      <View style={styles.counter}>
        <Text style={styles.counterTitle}>
          {maximumActivities != null
            ? `${count} of ${maximumActivities} selected`
            : `${count} selected`}
        </Text>

        {minimumActivities != null &&
        count < minimumActivities ? (
          <Text style={styles.counterHelp}>
            Choose {minimumActivities - count} more to continue.
          </Text>
        ) : null}

        {maximumChargeableActivities != null &&
        maximumActivities != null &&
        maximumActivities >
          maximumChargeableActivities ? (
          <Text style={styles.counterHelp}>
            Up to {maximumChargeableActivities} selections affect the task charge.
            Extra selections may change the total.
          </Text>
        ) : null}

        {maximumActivities != null &&
        count >= maximumActivities ? (
          <Text style={styles.counterHelp}>
            Maximum reached.
          </Text>
        ) : null}
      </View>

      {categories.map((category) => (
        <View
          key={category.code}
          style={styles.category}
        >
          <Text style={styles.categoryTitle}>
            {category.displayName}
          </Text>

          {category.description ? (
            <Text style={styles.categoryDescription}>
              {category.description}
            </Text>
          ) : null}

          <View style={styles.itemGrid}>
            {category.items.map((item) => {
              const isSelected =
                selected.includes(
                  item.displayName,
                );

              const isDisabled =
                !isSelected &&
                maximumActivities != null &&
                count >= maximumActivities;

              const factor =
                factorsByItemCode.get(
                  normalizeFactorKey(
                    item.code,
                  ),
                ) ??
                factorsByCode.get(
                  normalizeFactorKey(
                    item.code,
                  ),
                ) ??
                factorsByName.get(
                  normalizeFactorKey(
                    item.displayName,
                  ),
                );

              const price =
                pricingLabel(
                  factor,
                  currency,
                );

              return (
                <Pressable
                  key={item.code}
                  disabled={isDisabled}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: isSelected,
                    disabled: isDisabled,
                  }}
                  onPress={() =>
                    onToggle(item.displayName)
                  }
                  style={[
                    styles.item,
                    isSelected &&
                      styles.itemSelected,
                    isDisabled &&
                      styles.itemDisabled,
                  ]}
                >
                  <View
                    style={[
                      styles.check,
                      isSelected &&
                        styles.checkSelected,
                    ]}
                  >
                    {isSelected ? (
                      <Text style={styles.checkText}>
                        ✓
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.itemCopy}>
                    <View style={styles.itemHeading}>
                      <Text
                        style={[
                          styles.itemTitle,
                          isSelected &&
                            styles.itemTitleSelected,
                        ]}
                      >
                        {item.displayName}
                      </Text>

                      {price ? (
                        <Text style={styles.price}>
                          {price}
                        </Text>
                      ) : null}
                    </View>

                    {item.description ? (
                      <Text
                        style={styles.itemDescription}
                        numberOfLines={2}
                      >
                        {item.description}
                      </Text>
                    ) : null}

                    {factor?.estimatedMinutes != null ? (
                      <Text style={styles.meta}>
                        Usually about {factor.estimatedMinutes} min
                      </Text>
                    ) : null}

                    
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}

      <Text style={styles.notesLabel}>
        Anything else we should know?
      </Text>

      <TextInput
        value={notes}
        onChangeText={onNotesChange}
        placeholder="Optional care notes"
        placeholderTextColor={
          theme.colors.textTertiary
        }
        style={styles.notes}
        multiline
        textAlignVertical="top"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: theme.spacing.md,
  },
  counter: {
    padding: theme.spacing.md,
    borderRadius: theme.radius.lg,
    backgroundColor:
      theme.colors.surfaceMuted,
  },
  counterTitle: {
    ...theme.typography.label,
    color: theme.colors.text,
  },
  counterHelp: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 3,
  },
  category: {
    gap: theme.spacing.sm,
  },
  categoryTitle: {
    ...theme.typography.headline,
    color: theme.colors.text,
  },
  categoryDescription: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  itemGrid: {
    gap: 8,
  },
  item: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
  },
  itemSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.surfaceMuted,
  },
  itemDisabled: {
    opacity: 0.4,
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
  },
  checkSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary,
  },
  checkText: {
    ...theme.typography.button,
    color: theme.colors.textInverse,
  },
  itemCopy: {
    flex: 1,
  },
  itemHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  itemTitle: {
    ...theme.typography.label,
    color: theme.colors.text,
    flex: 1,
  },
  itemTitleSelected: {
    color: theme.colors.primary,
  },
  itemDescription: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  price: {
    ...theme.typography.caption,
    color: theme.colors.primary,
    fontWeight: '700',
  },
  meta: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 3,
  },
  notesLabel: {
    ...theme.typography.label,
    color: theme.colors.text,
    marginTop: 4,
  },
  notes: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    backgroundColor: theme.colors.background,
    color: theme.colors.text,
    ...theme.typography.body,
  },
});
