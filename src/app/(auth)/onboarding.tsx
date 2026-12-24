import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const ONBOARDING_COMPLETED_KEY = '@budgetwise/onboarding-completed';

const slides = [
  {
    title: 'Track Every Naira',
    description: 'Income, expenses, savings and debt — all in one place, built for how you earn',
  },
  {
    title: 'Know where it goes',
    description: 'See your spending clearly and keep every budget cycle in balance.',
  },
  {
    title: 'Build your next move',
    description: 'Set savings goals, stay ahead of debt and make progress one cycle at a time.',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const [activeSlide, setActiveSlide] = useState(0);

  const finishOnboarding = async () => {
    try {
      await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
    } catch {
      // Continue to signup if onboarding state cannot be persisted.
    }
    router.replace('/(auth)/signup');
  };

  const slide = slides[activeSlide];
  const isLastSlide = activeSlide === slides.length - 1;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={finishOnboarding} hitSlop={12}>
          <Text style={styles.skip}>Skip</Text>
        </Pressable>
      </View>

      <View style={styles.content}>
        <View style={styles.artwork}>
          {activeSlide === 0 ? <FirstSlideArtwork /> : <FinanceArtwork variant={activeSlide} />}
        </View>
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={styles.title}>
            {slide.title}
          </Text>
          <Text style={styles.description}>{slide.description}</Text>
        </View>
      </View>

      <View style={styles.footer}>
        <View accessibilityLabel={`Step ${activeSlide + 1} of ${slides.length}`} style={styles.pagination}>
          {slides.map((item, index) => (
            <View
              key={item.title}
              style={[styles.dot, index === activeSlide ? styles.activeDot : styles.inactiveDot]}
            />
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (isLastSlide) {
              void finishOnboarding();
            } else {
              setActiveSlide((current) => current + 1);
            }
          }}
          style={styles.nextButton}>
          <Text style={styles.nextText}>{isLastSlide ? 'Get started' : 'Next'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function FirstSlideArtwork() {
  return (
    <Image
      contentFit="contain"
      source={require('../../../assets/onboarding-icon.png')}
      style={styles.firstIllustration}
    />
  );
}

function FinanceArtwork({ variant }: { variant: number }) {
  if (variant === 1) {
    return (
      <View style={styles.financeScene}>
        <View style={styles.sceneHeader}>
          <View>
            <Text style={styles.sceneEyebrow}>THIS CYCLE</Text>
            <Text style={styles.sceneHeading}>Cash flow</Text>
          </View>
          <Text style={styles.scenePeriod}>JUL 01–31</Text>
        </View>
        <View style={styles.incomePanel}>
          <Text style={styles.panelLabel}>AVAILABLE THIS CYCLE</Text>
          <Text style={styles.incomeAmount}>₦428,500</Text>
          <View style={styles.incomeRule} />
          <View style={styles.incomeMeta}>
            <Text style={styles.metaText}>Income  ₦560,000</Text>
            <Text style={styles.metaText}>Spent  ₦131,500</Text>
          </View>
        </View>
        <View style={styles.chart}>
          <View style={[styles.chartBar, styles.chartBarOne]} />
          <View style={[styles.chartBar, styles.chartBarTwo]} />
          <View style={[styles.chartBar, styles.chartBarThree]} />
          <View style={[styles.chartBar, styles.chartBarFour]} />
          <View style={[styles.chartBar, styles.chartBarFive]} />
          <View style={[styles.chartBar, styles.chartBarSix]} />
          <View style={[styles.chartBar, styles.chartBarSeven]} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.financeScene}>
      <View style={styles.sceneHeader}>
        <View>
          <Text style={styles.sceneEyebrow}>YOUR NEXT MILESTONE</Text>
          <Text style={styles.sceneHeading}>Emergency fund</Text>
        </View>
        <View style={styles.goalBadge}>
          <Text style={styles.goalBadgeText}>GOAL</Text>
        </View>
      </View>
      <View style={styles.goalPanel}>
        <View style={styles.goalAmountRow}>
          <Text style={styles.goalAmount}>₦180,000</Text>
          <Text style={styles.goalTarget}>of ₦300,000</Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={styles.progressFill} />
        </View>
        <View style={styles.goalFooter}>
          <Text style={styles.goalPercent}>60% there</Text>
          <Text style={styles.goalCycles}>4 cycles to go</Text>
        </View>
      </View>
      <View style={styles.goalSummary}>
        <View style={styles.summaryMark}>
          <Text style={styles.summaryMarkText}>₦</Text>
        </View>
        <View style={styles.summaryCopy}>
          <Text style={styles.summaryTitle}>A little every cycle</Text>
          <Text style={styles.summaryDescription}>You’re building a stronger buffer</Text>
        </View>
        <Text style={styles.summaryCheck}>✓</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAF8FF',
  },
  header: {
    height: 48,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  skip: {
    color: '#505F76',
    fontFamily: 'serif',
    fontSize: 16,
    lineHeight: 24,
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 448,
    alignSelf: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  artwork: {
    width: '100%',
    aspectRatio: 358 / 390,
    maxHeight: 390,
    marginBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  firstIllustration: {
    width: '100%',
    height: 300,
    marginTop: 29,
  },
  financeScene: {
    width: '100%',
    height: '77%',
    maxHeight: 300,
    justifyContent: 'center',
    padding: 22,
    borderRadius: 22,
    backgroundColor: '#EFF4FF',
  },
  sceneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sceneEyebrow: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  sceneHeading: {
    marginTop: 4,
    color: '#191B23',
    fontFamily: 'serif',
    fontSize: 20,
    fontWeight: '700',
  },
  scenePeriod: {
    color: '#505F76',
    fontSize: 10,
    fontWeight: '600',
  },
  incomePanel: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  panelLabel: {
    color: '#64748B',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.45,
  },
  incomeAmount: {
    marginTop: 5,
    color: '#191B23',
    fontFamily: 'serif',
    fontSize: 27,
    fontWeight: '700',
  },
  incomeRule: {
    height: 1,
    marginVertical: 11,
    backgroundColor: '#E8ECF4',
  },
  incomeMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metaText: {
    color: '#505F76',
    fontSize: 10,
  },
  chart: {
    height: 36,
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  chartBar: {
    width: '10%',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    backgroundColor: '#82B7FF',
  },
  chartBarOne: { height: '42%' },
  chartBarTwo: { height: '66%' },
  chartBarThree: { height: '52%' },
  chartBarFour: { height: '90%', backgroundColor: '#2563EB' },
  chartBarFive: { height: '72%' },
  chartBarSix: { height: '100%', backgroundColor: '#2563EB' },
  chartBarSeven: { height: '62%' },
  goalBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: '#DDEBFF',
  },
  goalBadgeText: {
    color: '#004AC6',
    fontSize: 9,
    fontWeight: '700',
  },
  goalPanel: {
    padding: 18,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  goalAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
  },
  goalAmount: {
    color: '#191B23',
    fontFamily: 'serif',
    fontSize: 26,
    fontWeight: '700',
  },
  goalTarget: {
    color: '#64748B',
    fontSize: 11,
  },
  progressTrack: {
    height: 9,
    marginTop: 18,
    overflow: 'hidden',
    borderRadius: 99,
    backgroundColor: '#E1E2ED',
  },
  progressFill: {
    width: '60%',
    height: '100%',
    borderRadius: 99,
    backgroundColor: '#2563EB',
  },
  goalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  goalPercent: {
    color: '#004AC6',
    fontSize: 11,
    fontWeight: '700',
  },
  goalCycles: {
    color: '#64748B',
    fontSize: 11,
  },
  goalSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#E5F5EF',
  },
  summaryMark: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: '#C5E9D9',
  },
  summaryMarkText: {
    color: '#18794E',
    fontSize: 16,
    fontWeight: '700',
  },
  summaryCopy: {
    flex: 1,
    marginLeft: 10,
  },
  summaryTitle: {
    color: '#214D3C',
    fontSize: 11,
    fontWeight: '700',
  },
  summaryDescription: {
    marginTop: 3,
    color: '#4C7664',
    fontSize: 9,
  },
  summaryCheck: {
    color: '#18794E',
    fontSize: 17,
    fontWeight: '700',
  },
  copy: {
    width: '100%',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 8,
  },
  title: {
    color: '#191B23',
    fontFamily: 'serif',
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 40,
    textAlign: 'center',
  },
  description: {
    maxWidth: 330,
    color: '#505F76',
    fontFamily: 'serif',
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  footer: {
    minHeight: 96,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 20,
    backgroundColor: '#FAF8FF',
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    height: 8,
    borderRadius: 99,
  },
  activeDot: {
    width: 32,
    backgroundColor: '#004AC6',
  },
  inactiveDot: {
    width: 8,
    backgroundColor: '#E1E2ED',
  },
  nextButton: {
    minWidth: 88,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderRadius: 24,
    backgroundColor: '#2563EB',
    elevation: 1,
  },
  nextText: {
    color: '#FFFFFF',
    fontFamily: 'serif',
    fontSize: 14,
    fontWeight: '500',
  },
});