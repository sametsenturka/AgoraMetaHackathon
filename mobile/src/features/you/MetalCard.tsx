import { useId, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { n0, signed } from '@/lib/format';
import { C, F, num, typo } from '@/ui/theme';
import type { Weight } from '@/ui/theme';

/*
 * The brushed-metal health card (.hc in the design's Main.dc.html): a 115° graphite gradient, fine
 * vertical brushing, a soft sheen band and inner edge highlights, with the brand, score and name
 * set in metal text. The grays below are the card's own palette from the design.
 */

const RADIUS = 18;
const SURFACE = [
  ['#1D1E20', 0],
  ['#333539', 0.22],
  ['#202123', 0.4],
  ['#2A2C2F', 0.58],
  ['#3D3F43', 0.74],
  ['#1E1F21', 1],
] as const;
const METAL = [
  ['#F2F3F4', 0],
  ['#D2D4D7', 0.35],
  ['#9FA2A6', 0.55],
  ['#DCDEE0', 0.8],
  ['#B3B6BA', 1],
] as const;
const BAR = [
  ['#8E9196', 0],
  ['#E6E7E9', 0.7],
  ['#C0C2C5', 1],
] as const;
export const LABEL = '#A4A7AB';
const LABEL_DIM = '#6F7277';
const TAG_TEXT = '#E6E7E9';

/** DM Sans vertical metrics (em): the glyph box is centered in the line, as CSS places it. */
const ASCENT = 0.992;
const DESCENT = 0.31;
/** Room around metal text for accents, descenders and the 1px drop shadow. */
const PAD_X = 2;
const PAD_Y = 4;

export function scoreBand(score: number): string {
  if (score >= 800) return 'Very good';
  if (score >= 650) return 'Good';
  if (score >= 500) return 'Fair';
  if (score >= 350) return 'Needs work';
  return 'Low';
}

/** SVG ids must be unique on the page (web) and safe inside url(#…). */
function useSvgId(): string {
  return 'g' + useId().replace(/[^A-Za-z0-9_-]/g, '');
}

/** A CSS linear-gradient angle as SVG end points over the box (x, y, w, h). */
function cssAngle(deg: number, x: number, y: number, w: number, h: number) {
  const a = (deg * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  const cx = x + w / 2;
  const cy = y + h / 2;
  return { x1: cx - dx * half, y1: cy - dy * half, x2: cx + dx * half, y2: cy + dy * half };
}

function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  return (
    `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}` +
    `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
  );
}

const stops = (list: readonly (readonly [string, number])[]) => list.map(([color, offset]) => <Stop key={offset} offset={offset} stopColor={color} />);

/** Background, brushing, edge highlights and sheen, drawn at the card's real size. */
export function Surface({ w, h, radius = RADIUS }: { w: number; h: number; radius?: number }) {
  const id = useSvgId();
  const shape = roundRect(0, 0, w, h, radius);
  // The sheen layer is the card grown by 40% on every side and moved left by 14% of its own width.
  const sheen = { x: -0.4 * w - 0.14 * 1.8 * w, y: -0.4 * h, w: 1.8 * w, h: 1.8 * h };
  // 1px lines every 4px: white at x+0.5, black at x+1.5. One path per color keeps it cheap.
  const brush = (offset: number) => Array.from({ length: Math.ceil(w / 4) }, (_, i) => `M${i * 4 + offset} 0V${h}`).join('');
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`${id}bg`} gradientUnits="userSpaceOnUse" {...cssAngle(115, 0, 0, w, h)}>
          {stops(SURFACE)}
        </LinearGradient>
        <LinearGradient id={`${id}sheen`} gradientUnits="userSpaceOnUse" {...cssAngle(105, sheen.x, sheen.y, sheen.w, sheen.h)}>
          <Stop offset={0.38} stopColor={C.white} stopOpacity={0} />
          <Stop offset={0.47} stopColor={C.white} stopOpacity={0.09} />
          <Stop offset={0.52} stopColor={C.white} stopOpacity={0.03} />
          <Stop offset={0.6} stopColor={C.white} stopOpacity={0} />
        </LinearGradient>
        <ClipPath id={`${id}clip`}>
          <Path d={shape} />
        </ClipPath>
      </Defs>
      <G clipPath={`url(#${id}clip)`}>
        <Path d={shape} fill={`url(#${id}bg)`} />
        <Path d={brush(0.5)} stroke={C.white} strokeOpacity={0.035} strokeWidth={1} />
        <Path d={brush(1.5)} stroke={C.ink} strokeOpacity={0.05} strokeWidth={1} />
        {/* Inset edges: a faint 1px ring, a dark bottom line and a bright top line (each the card minus itself shifted 1px). */}
        <Rect x={0.5} y={0.5} width={w - 1} height={h - 1} rx={radius - 0.5} fill="none" stroke={C.white} strokeOpacity={0.06} strokeWidth={1} />
        <Path d={shape + roundRect(0, -1, w, h, radius)} fillRule="evenodd" fill={C.ink} fillOpacity={0.6} />
        <Path d={shape + roundRect(0, 1, w, h, radius)} fillRule="evenodd" fill={C.white} fillOpacity={0.18} />
        <Rect x={sheen.x} y={sheen.y} width={sheen.w} height={sheen.h} fill={`url(#${id}sheen)`} />
      </G>
    </Svg>
  );
}

/**
 * Text filled with the vertical metal gradient and a 1px dark drop shadow. An invisible copy takes
 * the space in the layout; the SVG draws over it.
 */
export function MetalText({ text, size, lineHeight, weight, letterSpacing }: { text: string; size: number; lineHeight: number; weight: Weight; letterSpacing: number }) {
  const id = useSvgId();
  const [width, setWidth] = useState(0);
  const font = { fontFamily: F[weight], fontSize: size, letterSpacing };
  const baseline = PAD_Y + (lineHeight - size * (ASCENT + DESCENT)) / 2 + size * ASCENT;
  // The layout width counts the spacing after the last letter too; SVG does not, so negative spacing needs room on the right.
  const svgWidth = width + 2 * PAD_X + Math.max(0, -letterSpacing);
  return (
    <View>
      <Text style={[num(size, weight), { lineHeight, letterSpacing, color: 'transparent' }]} numberOfLines={1} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {text}
      </Text>
      {width > 0 ? (
        <Svg width={svgWidth} height={lineHeight + 2 * PAD_Y} style={{ position: 'absolute', left: -PAD_X, top: -PAD_Y }}>
          <Defs>
            <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={PAD_Y} x2={0} y2={PAD_Y + lineHeight}>
              {stops(METAL)}
            </LinearGradient>
          </Defs>
          <SvgText x={PAD_X} y={baseline + 1} fill={C.ink} fillOpacity={0.6} {...font}>
            {text}
          </SvgText>
          <SvgText x={PAD_X} y={baseline} fill={`url(#${id})`} {...font}>
            {text}
          </SvgText>
        </Svg>
      ) : null}
    </View>
  );
}

export function MetalTag({ label }: { label: string }) {
  const id = useSvgId();
  return (
    <View style={styles.tag}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1={0} y1={0} x2={0} y2={1}>
            <Stop offset={0} stopColor={C.white} stopOpacity={0.14} />
            <Stop offset={1} stopColor={C.white} stopOpacity={0.04} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      <Text style={styles.tagText}>{label}</Text>
    </View>
  );
}

/** 4px groove with the metallic fill: score / 1000. */
function ScoreBar({ value }: { value: number }) {
  const id = useSvgId();
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={styles.track}>
      {pct > 0 ? (
        <View style={[styles.fill, { width: `${pct * 100}%` }]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id={id} x1={0} y1={0} x2={1} y2={0}>
                {stops(BAR)}
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#${id})`} />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

/** "Sağlık skoru 742 / 1000, iyi, dünden 3 puan yukarıda. Seri ve rozetleri aç". */
function describe(score: number | null, band: string | null, change: number | null): string {
  if (score === null || band === null) return 'Health score loading. Open streak and badges';
  const moved = change === null ? '' : change === 0 ? ', same as yesterday' : `, ${n0(Math.abs(change))} points ${change > 0 ? 'up' : 'down'} from yesterday`;
  return `Health score ${score} / 1000, ${band.toLocaleLowerCase('en')}${moved}. Open streak and badges`;
}

/**
 * The health score as a metal card. `score` is the rounded health score (null while the profile
 * loads), `delta` the change at the last close when it was today or yesterday.
 */
export function MetalCard({ score, delta, name, onPress }: { score: number | null; delta: number | null; name: string; onPress: () => void }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const band = score === null ? null : scoreBand(score);
  const change = delta === null ? null : Math.round(delta);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={describe(score, band, change)}
      style={({ pressed }) => [styles.shadow, pressed && { opacity: 0.85 }]}>
      <View style={styles.card} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {size ? <Surface w={size.w} h={size.h} /> : null}
        <View style={styles.inner}>
          <View style={styles.top}>
            <MetalText text="Agora" size={18} lineHeight={22} weight="semibold" letterSpacing={-0.54} />
            <MetalTag label="Premium" />
          </View>
          <View style={styles.scoreRow}>
            <MetalText text={score === null ? '—' : String(score)} size={64} lineHeight={56} weight="bold" letterSpacing={-3.2} />
            <View style={styles.scoreSide}>
              <Text style={styles.caption}>
                Health score <Text style={{ color: LABEL_DIM }}>/ 1000</Text>
              </Text>
              {band ? (
                <View style={styles.bandRow}>
                  <View style={styles.dot} />
                  <Text style={styles.band}>{change === null ? band : `${band} · ${signed(change)} since yesterday`}</Text>
                </View>
              ) : null}
            </View>
          </View>
          <ScoreBar value={score === null ? 0 : score / 1000} />
          <View style={styles.bottom}>
            <View style={styles.name}>
              <MetalText text={name} size={15} lineHeight={18} weight="semibold" letterSpacing={-0.15} />
            </View>
            <Text style={styles.number}>•••• {score === null ? '••••' : String(score).padStart(4, '0')}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shadow: {
    width: '100%',
    aspectRatio: 350 / 221,
    borderRadius: RADIUS,
    backgroundColor: SURFACE[0][0],
    boxShadow: '0 22px 40px -18px rgba(0,0,0,0.55), 0 8px 16px -10px rgba(0,0,0,0.4)',
  },
  card: { flex: 1, borderRadius: RADIUS, overflow: 'hidden' },
  inner: { flex: 1, paddingVertical: 22, paddingHorizontal: 24, justifyContent: 'space-between' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  scoreSide: { gap: 3, paddingBottom: 2 },
  caption: { ...typo.tiny, fontSize: 12, lineHeight: 14, color: LABEL },
  bandRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.yellow },
  band: { ...typo.smallMedium, fontFamily: F.semibold, lineHeight: 16, color: C.white },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(0,0,0,0.45)',
    boxShadow: 'inset 0 1px 1px rgba(0,0,0,0.6), 0 1px 0 rgba(255,255,255,0.08)',
  },
  fill: { height: 4, borderRadius: 2, overflow: 'hidden' },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 },
  name: { flexShrink: 1 },
  number: { ...typo.tiny, fontSize: 12, lineHeight: 14, letterSpacing: 0.96, color: LABEL, fontVariant: ['tabular-nums'] },
  tag: {
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    overflow: 'hidden',
  },
  tagText: { ...typo.tiny, color: TAG_TEXT },
});
