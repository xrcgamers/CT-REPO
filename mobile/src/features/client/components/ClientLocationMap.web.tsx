import { typography as careTypography } from '@/design/typography';
import { StyleSheet, Text, View } from 'react-native';
import { mobileTheme as clientTheme } from '@/features/mobile/ui/theme';

export interface ClientLocationMapProps {
  coordinate: { latitude: number; longitude: number };
  onCoordinateChange: (coordinate: { latitude: number; longitude: number }) => void;
}

export function ClientLocationMap({ coordinate }: ClientLocationMapProps) {
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Location selected</Text>
      <Text style={styles.text}>Interactive pin adjustment is available on Android and iOS.</Text>
      <Text style={styles.coords}>{coordinate.latitude.toFixed(5)}, {coordinate.longitude.toFixed(5)}</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  box: { minHeight: 150, marginTop: 12, borderRadius: 16, backgroundColor: '#F5F4FC', alignItems: 'center', justifyContent: 'center', padding: 18 },
  title: {...careTypography.headline, color: clientTheme.colors.text},
  text: {...careTypography.body, color: clientTheme.colors.textSecondary, textAlign: 'center', marginTop: 5},
  coords: {...careTypography.body, color: clientTheme.colors.primary, marginTop: 8},
});
