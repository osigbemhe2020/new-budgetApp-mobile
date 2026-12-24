import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

type StartupSplashProps = {
  onLayout: (event: LayoutChangeEvent) => void;
};

export function StartupSplash({ onLayout }: StartupSplashProps) {
  return (
    <View onLayout={onLayout} style={styles.screen}>
      <StatusBar hidden />
      <View pointerEvents="none" style={styles.decoration}>
        <View style={styles.topGlow} />
        <View style={styles.sideGlow} />
      </View>

      <View style={styles.brand}>
        <Text accessibilityRole="header" style={styles.title}>
          BudgetWise
        </Text>
        <Text style={styles.tagline}>
          Your financial identity, built cycle by cycle
        </Text>
      </View>

      <View accessibilityLabel="Loading" accessibilityRole="progressbar" style={styles.loading}>
        <View style={styles.dot} />
        <View style={styles.dot} />
        <View style={styles.dot} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#2563EB',
  },
  decoration: {
    ...StyleSheet.absoluteFill,
  },
  topGlow: {
    position: 'absolute',
    width: 195,
    height: 195,
    top: -150,
    left: -40,
    borderRadius: 100,
    backgroundColor: '#FFFFFF',
    opacity: 0.05,
  },
  sideGlow: {
    position: 'absolute',
    width: 234,
    height: 234,
    top: '60%',
    right: -78,
    borderRadius: 120,
    backgroundColor: '#FFFFFF',
    opacity: 0.05,
  },
  brand: {
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 24,
    transform: [{ translateY: 62 }],
  },
  title: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 40,
    textAlign: 'center',
  },
  tagline: {
    maxWidth: 280,
    marginTop: 8,
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 24,
    textAlign: 'center',
  },
  loading: {
    position: 'absolute',
    bottom: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
});