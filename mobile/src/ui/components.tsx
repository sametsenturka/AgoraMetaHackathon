import Slider from '@react-native-community/slider';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { SymbolViewProps } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import type { ColorValue, StyleProp, TextInputProps, TextProps as RNTextProps, TextStyle, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Glyph } from './icons';
import type { GlyphName } from './icons';
import { C, F, MAX_WIDTH, PAD, RADIUS, S, typo } from './theme';

/*
 * The design system of the final canvas: DM Sans, black / grays / white with one yellow accent,
 * 12px white cards with a 1px border, 52px black buttons, 44px chips. Every Text sets a
 * DM Sans fontFamily through `typo` (React Native has no app-wide default font).
 */

// ─── Layout ──────────────────────────────────────────────────────────────────

/**
 * Page wrapper: safe area, the page background, 20px sides, a centered column on wide screens.
 * `footer` stays pinned under the content (an input bar, a save button) and rises with the keyboard.
 * `overlay` sits above everything, outside the scroll view: the useFlash() message goes there.
 */
export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  gap = S.lg,
  footer,
  overlay,
  style,
  contentStyle,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: ('top' | 'bottom')[];
  gap?: number;
  footer?: ReactNode;
  overlay?: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const body = scroll ? (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={[styles.column, { gap }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      // With a footer the KeyboardAvoidingView already makes room; without one, iOS scrolls the focused input into view.
      automaticallyAdjustKeyboardInsets={!footer}
      showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.column, { gap, flex: 1 }, contentStyle]}>{children}</View>
  );
  return (
    <SafeAreaView style={[styles.safe, style]} edges={edges}>
      {footer ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          {body}
          <View style={styles.footerColumn}>{footer}</View>
        </KeyboardAvoidingView>
      ) : (
        body
      )}
      {overlay}
    </SafeAreaView>
  );
}

export function Row({ children, style, gap = S.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[styles.row, { gap }, style]}>{children}</View>;
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: C.line }, style]} />;
}

// ─── Text ────────────────────────────────────────────────────────────────────

/** Plain DM Sans text, 15/20 ink unless `style` says otherwise. */
export function Txt({ style, ...props }: RNTextProps) {
  return <Text {...props} style={[typo.body, style]} />;
}

type TextProps = { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number };

/** 28/34 semibold: the Home question. */
export const H1 = ({ children, style, numberOfLines }: TextProps) => (
  <Text style={[typo.display, style]} numberOfLines={numberOfLines} accessibilityRole="header">
    {children}
  </Text>
);
/** 24/28 semibold: a sub-screen's title. */
export const H2 = ({ children, style, numberOfLines }: TextProps) => (
  <Text style={[typo.title, style]} numberOfLines={numberOfLines} accessibilityRole="header">
    {children}
  </Text>
);
export const Title = H2;
/** 17/22 semibold: a card's heading. */
export const H3 = ({ children, style, numberOfLines }: TextProps) => (
  <Text style={[typo.heading, style]} numberOfLines={numberOfLines}>
    {children}
  </Text>
);
export const Body = ({ children, style, numberOfLines }: TextProps) => (
  <Text style={[typo.body, style]} numberOfLines={numberOfLines}>
    {children}
  </Text>
);
/** 13/18 mute. */
export const Small = ({ children, style, numberOfLines }: TextProps) => (
  <Text style={[typo.small, style]} numberOfLines={numberOfLines}>
    {children}
  </Text>
);
/** A small uppercase label (the old mono step labels). */
export const Mono = ({ children, style }: TextProps) => <Text style={[styles.label, style]}>{children}</Text>;

/** "01  Your data" (older screens). */
export function Step({ n, title }: { n: string; title: string }) {
  return (
    <View style={styles.step}>
      <Mono>{n}</Mono>
      <H3>{title}</H3>
    </View>
  );
}

/** Small mute line under a screen: "Tıbbi tavsiye değildir." */
export const Disclaimer = ({ children, style }: TextProps) => <Text style={[typo.small, { textAlign: 'center' }, style]}>{children}</Text>;

/** A section: 13px mute heading (with optional right text or link) over its content. */
export function Section({
  title,
  right,
  onRightPress,
  children,
  style,
}: {
  title: string;
  right?: string;
  onRightPress?: () => void;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ gap: S.sm }, style]}>
      <View style={styles.sectionHead}>
        <Text style={typo.section} accessibilityRole="header">
          {title}
        </Text>
        {right ? (
          onRightPress ? (
            <Pressable onPress={onRightPress} hitSlop={12} accessibilityRole="button">
              <Text style={[typo.smallMedium, { color: C.ink }]}>{right}</Text>
            </Pressable>
          ) : (
            <Text style={typo.small}>{right}</Text>
          )
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** "‹ Bugün": goes back, or home when there is nothing to go back to. */
export function BackLink({ label, onPress }: { label: string; onPress?: () => void }) {
  const router = useRouter();
  return (
    <Pressable
      onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
      accessibilityRole="button"
      accessibilityLabel={`Back to ${label}`}
      hitSlop={8}
      style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}>
      <Text style={[typo.body, { color: C.mute }]}>‹ {label}</Text>
    </Pressable>
  );
}

// ─── Surfaces ────────────────────────────────────────────────────────────────

/** White card: 1px border, 12px corners, 16px padding. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** A card of rows separated by hairlines (lists, settings). Put ListRow inside. */
export function ListCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.listCard, style]}>{children}</View>;
}

/** One row of a ListCard: title (and subtitle) on the left, anything on the right. Pass `last` on the final row. */
export function ListRow({
  title,
  subtitle,
  left,
  right,
  onPress,
  chevron,
  last,
  minHeight = 48,
  accessibilityLabel,
  style,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  last?: boolean;
  minHeight?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const content = (
    <>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        {typeof title === 'string' ? <Text style={typo.body}>{title}</Text> : title}
        {subtitle ? typeof subtitle === 'string' ? <Text style={typo.small}>{subtitle}</Text> : subtitle : null}
      </View>
      {right}
      {chevron ? <Text style={[typo.body, { color: C.mute }]}>›</Text> : null}
    </>
  );
  const rowStyle = [styles.listRow, { minHeight }, !last && styles.listRowLine, style];
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [rowStyle, pressed && { opacity: 0.6 }]}>
      {content}
    </Pressable>
  ) : (
    <View style={rowStyle} accessibilityLabel={accessibilityLabel}>
      {content}
    </View>
  );
}

/** Stat tile: label, big number with a small unit, optional extra (a progress bar). */
export function Tile({
  label,
  value,
  unit,
  children,
  onPress,
  accessibilityLabel,
  style,
}: {
  label: string;
  value: string;
  unit?: string;
  children?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const body = (
    <>
      <Text style={[typo.small, { lineHeight: 16 }]}>{label}</Text>
      <Text style={styles.tileValue}>
        {value}
        {unit ? <Text style={styles.tileUnit}>{unit}</Text> : null}
      </Text>
      {children}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [styles.tile, pressed && { opacity: 0.7 }, style]}>
      {body}
    </Pressable>
  ) : (
    <View style={[styles.tile, style]} accessibilityLabel={accessibilityLabel}>
      {body}
    </View>
  );
}

/** Notices. `tip` is the pale-yellow box from the design (title + text). */
export function Notice({ children, tone = 'info', title }: { children: ReactNode; tone?: 'info' | 'error' | 'tip'; title?: string }) {
  return (
    <View
      style={[styles.notice, tone === 'error' && { borderColor: C.error, backgroundColor: '#FBF2F3' }, tone === 'tip' && styles.tip]}
      accessibilityRole={tone === 'error' ? 'alert' : undefined}>
      {title ? <Text style={typo.bodySemibold}>{title}</Text> : null}
      <Text style={[typo.small, { color: tone === 'error' ? C.error : tone === 'tip' ? C.dark : C.ink }]}>{children}</Text>
    </View>
  );
}

/** Centered message for an empty list, with an optional action. */
export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Text style={[typo.bodySemibold, { textAlign: 'center' }]}>{title}</Text>
      {body ? <Text style={[typo.small, { textAlign: 'center' }]}>{body}</Text> : null}
      {action}
    </View>
  );
}

// ─── Controls ────────────────────────────────────────────────────────────────

/**
 * Buttons. primary: black, 52px. outline: white with a black border. quiet: text only.
 * size "md" is 44px for buttons inside rows.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  size = 'lg',
  disabled,
  loading,
  style,
  accessibilityLabel,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'quiet';
  icon?: GlyphName;
  size?: 'lg' | 'md';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  /** What happens on press when the label does not say it ("Paylaşma ekranını açar"). */
  accessibilityHint?: string;
}) {
  const color = variant === 'primary' ? C.white : C.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }}
      style={({ pressed }) => [
        styles.button,
        size === 'md' && styles.buttonMd,
        variant === 'primary' && styles.buttonPrimary,
        variant === 'outline' && styles.buttonOutline,
        variant === 'quiet' && styles.buttonQuiet,
        disabled && !loading && { opacity: 0.4 },
        pressed && { opacity: 0.7 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {icon ? <Glyph name={icon} size={18} color={color} /> : null}
          <Text style={[typo.bodyMedium, { color }]} numberOfLines={1}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** Primary button (older screens). */
export function Pill({ label, onPress, disabled, loading, style }: { label: string; onPress: () => void; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle> }) {
  return <Button label={label} onPress={onPress} disabled={disabled} loading={loading} style={style} />;
}

/**
 * Choice chip: 44px pill with a gray border; `active` fills it black. `small` is 36px (13px text,
 * semibold when active, as the period chips of the design) with a hit area grown to 44px.
 */
export function Chip({
  label,
  onPress,
  active,
  disabled,
  small,
  icon,
  accessibilityLabel,
  style,
}: {
  label: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  small?: boolean;
  icon?: GlyphName;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={small ? 4 : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: Boolean(active), disabled: Boolean(disabled) }}
      style={({ pressed }) => [styles.chip, small && styles.chipSmall, active && styles.chipActive, (pressed || disabled) && { opacity: 0.6 }, style]}>
      {icon ? <Glyph name={icon} size={small ? 16 : 18} color={active ? C.white : C.ink} /> : null}
      <Text style={[small ? typo.smallMedium : typo.body, { color: active ? C.white : C.ink }, small && active && { fontFamily: F.semibold }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Outlined chip (older screens). */
export function Ghost({ label, onPress, active, disabled, small }: { label: string; onPress: () => void; active?: boolean; disabled?: boolean; small?: boolean }) {
  return <Chip label={label} onPress={onPress} active={active} disabled={disabled} small={small} />;
}

/** A wrapping row of chips, one of them selected. */
export function Segmented<T extends string | number>({ options, value, onChange, small }: { options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void; small?: boolean }) {
  return (
    <Row style={{ flexWrap: 'wrap' }} gap={S.sm}>
      {options.map((o) => (
        <Chip key={String(o.value)} small={small} label={o.label} active={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </Row>
  );
}

/**
 * Equal-width segments in one bordered bar: the 4-way chart switch (variant "bar") or the
 * Kadın / Erkek, Hafif / Orta / Yüksek choice buttons (variant "buttons").
 */
export function SegmentBar<T extends string | number>({
  options,
  value,
  onChange,
  variant = 'bar',
}: {
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  variant?: 'bar' | 'buttons';
}) {
  const bar = variant === 'bar';
  return (
    <View style={bar ? styles.segBar : styles.segButtons} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole={bar ? 'tab' : 'button'}
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [bar ? styles.segItem : styles.segButton, on && styles.segOn, pressed && !on && { opacity: 0.6 }]}>
            <Text style={[typo.body, { color: on ? C.white : C.ink, fontFamily: on || !bar ? F.semibold : F.medium }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** − value + (portion steppers). */
export function Stepper({
  label,
  onDec,
  onInc,
  decDisabled,
  incDisabled,
  name,
}: {
  label: string;
  onDec: () => void;
  onInc: () => void;
  decDisabled?: boolean;
  incDisabled?: boolean;
  /** What is being changed, for screen readers: "Mercimek çorbası porsiyonu". */
  name?: string;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={onDec}
        disabled={decDisabled}
        accessibilityRole="button"
        accessibilityLabel={name ? `Decrease ${name}` : 'Decrease'}
        style={({ pressed }) => [styles.stepBtn, (pressed || decDisabled) && { opacity: 0.4 }]}>
        <Glyph name="minus" size={18} />
      </Pressable>
      <Text style={[typo.bodyMedium, styles.stepValue]} numberOfLines={1}>
        {label}
      </Text>
      <Pressable
        onPress={onInc}
        disabled={incDisabled}
        accessibilityRole="button"
        accessibilityLabel={name ? `Increase ${name}` : 'Increase'}
        style={({ pressed }) => [styles.stepBtn, (pressed || incDisabled) && { opacity: 0.4 }]}>
        <Glyph name="plus" size={18} />
      </Pressable>
    </View>
  );
}

// React Native Web colors the "on" thumb and track from its own props (teal by default), not thumbColor/trackColor.
const WEB_SWITCH = Platform.OS === 'web' ? ({ activeThumbColor: C.white, activeTrackColor: C.ink } as object) : {};

/** On/off switch in the design's black. */
export function Toggle({ value, onChange, accessibilityLabel, disabled }: { value: boolean; onChange: (v: boolean) => void; accessibilityLabel: string; disabled?: boolean }) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      trackColor={{ false: C.track, true: C.ink }}
      thumbColor={C.white}
      ios_backgroundColor={C.track}
      {...WEB_SWITCH}
    />
  );
}

/** Labeled text input: 48px, gray border, 6px corners, the design's 13px semibold label. `suffix` shows a unit at the right ("cm"). */
export function Field({ label, suffix, ...props }: TextInputProps & { label?: string; suffix?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View style={styles.inputWrap}>
        <TextInput
          placeholderTextColor={C.faint}
          accessibilityLabel={props.accessibilityLabel ?? label}
          {...props}
          style={[styles.input, props.multiline && { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }, suffix ? { paddingRight: 44 } : null, props.style]}
        />
        {suffix ? <Text style={[typo.body, styles.suffix]}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

/** Labeled slider. Heavy screens pass `onCommit` so they only recompute when the finger lifts. */
export function LabeledSlider({
  label,
  hint,
  value,
  min,
  max,
  step,
  format,
  onChange,
  onCommit,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange?: (v: number) => void;
  onCommit?: (v: number) => void;
}) {
  // The label follows the finger while dragging; a new `value` from outside resets it.
  const [shown, setShown] = useState(value);
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setShown(value);
  }
  return (
    <View style={{ gap: 2 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={typo.body}>
          {label}
          {hint ? <Text style={{ color: C.mute }}>{'  ' + hint}</Text> : null}
        </Text>
        <Text style={[typo.bodyMedium, { fontVariant: ['tabular-nums'] }]}>{format(shown)}</Text>
      </Row>
      <Slider
        value={value}
        minimumValue={min}
        maximumValue={max}
        step={step}
        minimumTrackTintColor={C.ink}
        maximumTrackTintColor={C.track}
        thumbTintColor={C.ink}
        onValueChange={(v) => {
          setShown(v);
          onChange?.(v);
        }}
        onSlidingComplete={(v) => onCommit?.(v)}
      />
    </View>
  );
}

// ─── Small pieces ────────────────────────────────────────────────────────────

/** 6px progress bar; value 0–1. */
export function ProgressBar({
  value,
  color = C.ink,
  height = 6,
  track = C.track,
  style,
  accessibilityLabel,
}: {
  value: number;
  color?: string;
  height?: number;
  track?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const pct = Math.max(0, Math.min(1, value || 0));
  return (
    <View
      style={[{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }, style]}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}>
      <View style={{ width: `${pct * 100}%`, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

/** Segmented progress: `filled` of `total` short bars (badges 1 / 5). */
export function Segments({ filled, total, color = C.ink }: { filled: number; total: number; color?: string }) {
  return (
    <Row gap={3}>
      {[...Array(total)].map((_, i) => (
        <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < filled ? color : C.track }} />
      ))}
    </Row>
  );
}

/** Small pill label: "Lider" (yellow), "Normal" / "Sınırda" / "Risk", "Örnek". */
export function Tag({ label, tone = 'soft' }: { label: string; tone?: 'yellow' | 'soft' | 'ink' | 'outline' | 'pale' }) {
  return (
    <View
      style={[
        styles.tag,
        tone === 'yellow' && { backgroundColor: C.yellow },
        tone === 'soft' && { backgroundColor: C.soft },
        tone === 'pale' && { backgroundColor: C.paleYellow },
        tone === 'ink' && { backgroundColor: C.ink },
        tone === 'outline' && { borderWidth: 1, borderColor: C.faint },
      ]}>
      <Text style={[styles.tagText, tone === 'ink' && { color: C.white }]}>{label}</Text>
    </View>
  );
}

/** Day-over-day change as in the rankings: "+4" on a yellow pill when up, a plain gray "−2" when down. */
export function DeltaChip({ value, digits = 0, suffix = '' }: { value: number; digits?: number; suffix?: string }) {
  const r = Number(value.toFixed(digits));
  const text = (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(digits).replace('.', ',') + suffix;
  return (
    <View style={[styles.delta, r > 0 && { backgroundColor: C.yellow }]} accessibilityLabel={r > 0 ? `up ${text}` : r < 0 ? `down ${text}` : 'unchanged'}>
      <Text style={[styles.deltaText, r <= 0 && { color: C.slate }]}>{text}</Text>
    </View>
  );
}

/** Two-line stat: big number and a caption (older screens). */
export function Stat({ value, label, accent, style }: { value: string; label: string; accent?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.stat, style]}>
      <Text style={[styles.statValue, accent && { backgroundColor: C.yellow, alignSelf: 'flex-start', paddingHorizontal: 4 }]}>{value}</Text>
      <Small>{label}</Small>
    </View>
  );
}

/** Letter avatar. tone: ink (black), light (gray), yellow (you), acc (legacy = ink). */
export function Avatar({ letter, size = 36, tone = 'ink' }: { letter: string; size?: number; tone?: 'ink' | 'acc' | 'light' | 'yellow' }) {
  const bg = tone === 'light' ? C.soft : tone === 'yellow' ? C.yellow : C.ink;
  const fg = tone === 'light' || tone === 'yellow' ? C.ink : C.white;
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={{ color: fg, fontSize: Math.round(size * 0.42), lineHeight: Math.round(size * 0.5), fontFamily: F.semibold }}>{letter}</Text>
    </View>
  );
}

/** SF Symbols / Material icon (older screens). New screens use Glyph from ui/icons. */
export function Icon({ name, color = C.ink, size = 22 }: { name: SymbolViewProps['name']; color?: ColorValue; size?: number }) {
  return <SymbolView name={name} tintColor={color} size={size} />;
}

/** Five-cell meter (older screens). */
export function Meter({ filled, color = C.ink }: { filled: number; color?: string }) {
  return (
    <Row gap={4}>
      {[1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={{ width: 22, height: 6, borderRadius: 3, backgroundColor: i <= filled ? color : C.track }} />
      ))}
    </Row>
  );
}

/** A short-lived message at the bottom of the screen (badges earned, saved, copied). */
export function useFlash(): [ReactNode, (message: string) => void] {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const flash = (m: string) => {
    setMessage(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 2600);
  };
  const node = message ? (
    <View pointerEvents="none" style={styles.flashWrap} accessibilityLiveRegion="polite">
      <Text style={styles.flash}>{message}</Text>
    </View>
  ) : null;
  return [node, flash];
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  column: { paddingHorizontal: PAD, paddingTop: S.lg, paddingBottom: S.xl, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  footerColumn: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { fontFamily: F.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.6, color: C.mute, textTransform: 'uppercase' },
  step: { flexDirection: 'row', alignItems: 'baseline', gap: S.md },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: S.sm },
  back: { height: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  card: { borderWidth: 1, borderColor: C.line, borderRadius: RADIUS.card, padding: S.lg, gap: S.md, backgroundColor: C.card },
  listCard: { borderWidth: 1, borderColor: C.line, borderRadius: RADIUS.card, paddingHorizontal: S.lg, backgroundColor: C.card },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.sm },
  listRowLine: { borderBottomWidth: 1, borderBottomColor: C.line },
  tile: { flex: 1, gap: 4, paddingVertical: S.sm, paddingHorizontal: S.md, borderWidth: 1, borderColor: C.line, borderRadius: RADIUS.card, backgroundColor: C.card },
  tileValue: { fontFamily: F.bold, fontSize: 22, lineHeight: 28, color: C.ink, fontVariant: ['tabular-nums'] },
  tileUnit: { fontFamily: F.medium, fontSize: 13, color: C.mute },
  notice: { borderWidth: 1, borderColor: C.line, backgroundColor: C.soft, borderRadius: RADIUS.card, paddingVertical: S.md, paddingHorizontal: S.lg, gap: 4 },
  tip: { backgroundColor: C.paleYellow, borderColor: C.paleYellow },
  empty: { alignItems: 'center', gap: S.sm, paddingVertical: S.xl, paddingHorizontal: S.lg },
  button: { height: 52, borderRadius: RADIUS.button, paddingHorizontal: S.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.sm },
  buttonMd: { height: 44, paddingHorizontal: 14 },
  buttonPrimary: { backgroundColor: C.ink, borderWidth: 1, borderColor: C.ink },
  buttonOutline: { backgroundColor: C.card, borderWidth: 1, borderColor: C.ink },
  buttonQuiet: { backgroundColor: 'transparent' },
  chip: { height: 44, paddingHorizontal: S.lg, borderRadius: RADIUS.chip, borderWidth: 1, borderColor: C.faint, backgroundColor: C.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  chipSmall: { height: 36, paddingHorizontal: 14, borderRadius: 18 },
  chipActive: { backgroundColor: C.ink, borderColor: C.ink },
  segBar: { flexDirection: 'row', gap: 2, padding: 3, borderWidth: 1, borderColor: C.line, borderRadius: 11, backgroundColor: C.card },
  segItem: { flex: 1, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segButtons: { flexDirection: 'row', gap: S.sm },
  segButton: { flex: 1, height: 44, borderRadius: RADIUS.button, borderWidth: 1, borderColor: C.faint, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.ink, borderColor: C.ink },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card },
  stepValue: { minWidth: 72, textAlign: 'center', fontVariant: ['tabular-nums'] },
  fieldLabel: { fontFamily: F.semibold, fontSize: 13, lineHeight: 18, color: C.ink },
  inputWrap: { justifyContent: 'center' },
  input: { height: 48, borderWidth: 1, borderColor: C.faint, borderRadius: RADIUS.button, paddingHorizontal: S.md, fontFamily: F.regular, fontSize: 15, color: C.ink, backgroundColor: C.card },
  suffix: { position: 'absolute', right: 14, color: C.mute },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: RADIUS.pill },
  tagText: { fontFamily: F.semibold, fontSize: 12, lineHeight: 16, color: C.ink },
  delta: { minWidth: 36, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  deltaText: { fontFamily: F.bold, fontSize: 12, lineHeight: 16, color: C.ink, fontVariant: ['tabular-nums'] },
  stat: { gap: 2, minWidth: 130, flexGrow: 1, flexBasis: 0 },
  statValue: { fontFamily: F.bold, fontSize: 24, lineHeight: 28, color: C.ink, fontVariant: ['tabular-nums'] },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  flashWrap: { position: 'absolute', left: 0, right: 0, bottom: 24, alignItems: 'center' },
  flash: { backgroundColor: C.ink, color: C.white, paddingHorizontal: S.lg, paddingVertical: 10, borderRadius: RADIUS.pill, overflow: 'hidden', fontSize: 14, fontFamily: F.medium },
});
