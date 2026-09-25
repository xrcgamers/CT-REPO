import { useCaretakeTheme } from '@/hooks/use-caretake-theme';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { CareRecipient } from '@/types/booking';

const MAX_VISIBLE_RECIPIENTS = 4;

export function RecipientQuickPicker({
  recipients,
  onSelect,
  onSomeoneElse,
  onViewAll,
}: {
  recipients: CareRecipient[];
  onSelect: (recipient: CareRecipient) => void;
  onSomeoneElse: () => void;
  onViewAll?: () => void;
}) {
  const theme = useCaretakeTheme();
  const styles = createStyles(theme);
  const active = recipients.filter(
    item => item.isActive !== false,
  );
  const visible = active.slice(0, MAX_VISIBLE_RECIPIENTS);
  const hasMore = active.length > MAX_VISIBLE_RECIPIENTS;

  return (
    <View>
      <View style={styles.heading}>
        <Text style={styles.title}>Who needs care?</Text>

        {hasMore && onViewAll ? (
          <Pressable onPress={onViewAll}>
            <Text style={styles.more}>See all</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {visible.map(item => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => onSelect(item)}
            style={styles.person}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {item.firstName.slice(0, 1).toUpperCase()}
              </Text>
            </View>

            <Text numberOfLines={1} style={styles.name}>
              {item.firstName}
            </Text>
          </Pressable>
        ))}

        <Pressable
          accessibilityRole="button"
          onPress={onSomeoneElse}
          style={styles.person}
        >
          <View style={[styles.avatar, styles.addAvatar]}>
            <Text style={styles.add}>+</Text>
          </View>

          <Text numberOfLines={1} style={styles.name}>
            New person
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function createStyles(theme: ReturnType<typeof useCaretakeTheme>) { return StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },

  title: {
    ...theme.typography.sectionTitle,
    color: theme.colors.text,
  },

  more: {
    ...theme.typography.button,
    color: theme.colors.primary,
  },

  row: {
    gap: 12,
    paddingTop: 14,
    paddingRight: 12,
  },

  person: {
    width: 68,
    alignItems: 'center',
  },

  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primarySoft,
  },

  addAvatar: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },

  avatarText: {
    ...theme.typography.cardTitle,
    color: theme.colors.primary,
  },

  add: {
    ...theme.typography.sectionTitle,
    color: theme.colors.primary,
  },

  name: {
    ...theme.typography.caption,
    color: theme.colors.text,
    marginTop: 6,
    textAlign: 'center',
    width: 68,
  },
}); }