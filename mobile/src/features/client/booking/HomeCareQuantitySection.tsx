// CARETAKE_HOME_CARE_QUANTITY_V1
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { mobileTheme as theme } from '@/design';
import type {
  WorkspaceItem,
  WorkspacePricingFactor,
} from '@/lib/service-workspace-api';

type Props = {
  items: WorkspaceItem[];
  pricingFactors: WorkspacePricingFactor[];
  quantities: Record<string, number>;
  currency: string;
  onChange(
    code: string,
    quantity: number,
  ): void;
};

function unitFor(code: string) {
  const units: Record<string, [string, string]> = {
    HOME_BEDROOM_CLEANING: ['room', 'rooms'],
    HOME_LIVING_ROOM_CLEANING: ['room', 'rooms'],
    HOME_BATHROOM_CLEANING: ['bathroom', 'bathrooms'],
    HOME_KITCHEN_CLEANING: ['kitchen', 'kitchens'],
    HOME_LAUNDRY: ['load', 'loads'],
    HOME_IRONING: ['batch', 'batches'],
    HOME_BEDS_LINEN: ['bed', 'beds'],
    HOME_BED_LINEN: ['bed', 'beds'],
    HOME_ORGANISING: ['area', 'areas'],
    HOME_DISHES: ['batch', 'batches'],
    HOME_LIGHT_FOOD_PREP: ['batch', 'batches'],
  };

  return units[code] ?? ['unit', 'units'];
}

function money(
  currency: string,
  amount: number,
) {
  return `${currency} ${Math.round(amount).toLocaleString()}`;
}

function durationLabel(minutes: number) {
  if (minutes < 60) {
    return `about ${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  return remainder
    ? `about ${hours}h ${remainder}m`
    : `about ${hours}h`;
}

export function HomeCareQuantitySection({
  items,
  pricingFactors,
  quantities,
  currency,
  onChange,
}: Props) {
  const factors = new Map(
    pricingFactors
      .filter(factor => factor.serviceItemCode)
      .map(factor => [
        factor.serviceItemCode as string,
        factor,
      ]),
  );

  return (
    <View style={styles.root}>
      {items.map(item => {
        const factor =
          factors.get(item.code);

        const minimum =
          Math.max(
            1,
            item.minimumQuantity ??
              factor?.minimumQuantity ??
              1,
          );

        const maximum =
          Math.max(
            minimum,
            item.maximumQuantity ??
              factor?.maximumQuantity ??
              20,
          );

        const quantity =
          Math.min(
            maximum,
            Math.max(
              minimum,
              quantities[item.code] ??
                minimum,
            ),
          );

        const [singular, plural] =
          unitFor(item.code);

        const amount =
          Number(factor?.amount ?? 0);

        const lineAmount =
          Number.isFinite(amount)
            ? amount * quantity
            : 0;

        const minutes =
          factor?.estimatedMinutes != null
            ? factor.estimatedMinutes * quantity
            : null;

        return (
          <View
            key={item.code}
            style={styles.card}
          >
            <View style={styles.copy}>
              <Text style={styles.title}>
                {item.displayName}
              </Text>

              <Text style={styles.summary}>
                {quantity}{' '}
                {quantity === 1
                  ? singular
                  : plural}
                {lineAmount > 0
                  ? ` · ${money(currency, lineAmount)}`
                  : ''}
              </Text>

              {minutes != null &&
              minutes > 0 ? (
                <Text style={styles.time}>
                  {durationLabel(minutes)}
                </Text>
              ) : null}
            </View>

            <View style={styles.counter}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Reduce ${item.displayName}`}
                disabled={quantity <= minimum}
                onPress={() =>
                  onChange(
                    item.code,
                    quantity - 1,
                  )
                }
                style={[
                  styles.counterButton,
                  quantity <= minimum &&
                    styles.disabled,
                ]}
              >
                <Text style={styles.counterText}>−</Text>
              </Pressable>

              <Text style={styles.quantity}>
                {quantity}
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Increase ${item.displayName}`}
                disabled={quantity >= maximum}
                onPress={() =>
                  onChange(
                    item.code,
                    quantity + 1,
                  )
                }
                style={[
                  styles.counterButton,
                  quantity >= maximum &&
                    styles.disabled,
                ]}
              >
                <Text style={styles.counterText}>+</Text>
              </Pressable>
            </View>
          </View>
        );
      })}

      <Text style={styles.help}>
        Your estimated time and task charges update with these quantities.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: theme.spacing.sm,
  },
  card: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
  },
  copy: {
    flex: 1,
  },
  title: {
    ...theme.typography.label,
    color: theme.colors.text,
  },
  summary: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    marginTop: 3,
  },
  time: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  counterButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  disabled: {
    opacity: 0.35,
  },
  counterText: {
    ...theme.typography.headline,
    color: theme.colors.primary,
  },
  quantity: {
    ...theme.typography.headline,
    color: theme.colors.text,
    minWidth: 22,
    textAlign: 'center',
  },
  help: {
    ...theme.typography.caption,
    color: theme.colors.textSecondary,
  },
});
