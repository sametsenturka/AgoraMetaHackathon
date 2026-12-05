import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { dayMonth, daysBetween, fromIso, isoDay } from '@/lib/dates';
import { C, F } from '@/ui/theme';

import type { Point } from './metrics';

/* The trend screens' line chart, laid out as the design's 350 × 200 SVG with the width from layout. */

const HEIGHT = 200;
const LEFT = 40;
const RIGHT = 10;
/** Where the highest and the lowest value sit. */
const TOP = 29.4;
const BOTTOM = 158.6;
/** Three grid lines, labelled with the value at their height. */
const GRID = [150, 94, 38];
const BASELINE = 178.5;
const LABEL_Y = 194;
// SVG text needs its own family: React Native has no default font (and the web would fall back to serif).
const LABEL = { fontSize: 11, fontFamily: F.regular } as const;

function addDays(iso: string, n: number): string {
  const d = fromIso(iso);
  d.setDate(d.getDate() + n);
  return isoDay(d);
}

export function TrendChart({
  points,
  from,
  to,
  format,
  digits,
  target,
  accessibilityLabel,
}: {
  /** Oldest first; at least one. */
  points: readonly Point[];
  /** First and last day of the period, yyyy-mm-dd. */
  from: string;
  to: string;
  format: (v: number) => string;
  /** Decimals `format` shows; grid lines snap to that precision so each label is the value at its line. */
  digits: number;
  /** The dashed daily target, e.g. { value: 2100, label: '2.100 kcal' }. */
  target?: { value: number; label: string } | null;
  accessibilityLabel: string;
}) {
  const [width, setWidth] = useState(0);
  if (!points.length) return null;

  const values = points.map((p) => p.value);
  const all = target ? [...values, target.value] : values;
  const min = Math.min(...all);
  const max = Math.max(...all);
  // A flat series gets some room so it sits in the middle instead of on an edge.
  const pad = max > min ? 0 : Math.max(1, Math.abs(max) * 0.05);
  const lo = min - pad;
  const hi = max + pad;
  const span = Math.max(1, daysBetween(from, to));
  const x = (date: string) => LEFT + (daysBetween(from, date) / span) * (width - LEFT - RIGHT);
  const y = (v: number) => BOTTOM - ((v - lo) / (hi - lo)) * (BOTTOM - TOP);
  const valueAt = (py: number) => lo + ((BOTTOM - py) / (BOTTOM - TOP)) * (hi - lo);

  const xy = points.map((p) => [x(p.date), y(p.value)] as const);
  const line = xy.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
  const [x0] = xy[0];
  const [xn, yn] = xy[xy.length - 1];
  const area = `${line} L${xn.toFixed(1)} ${BASELINE - 0.5} L${x0.toFixed(1)} ${BASELINE - 0.5} Z`;
  // Equal steps: weekly over 30 days as in the design (6, 13, 20, 27 Kas, 5 Ara). Over 7 days a one-day step would put
  // the second label against the first, so the inner three sit around the middle instead.
  const step = Math.floor(span / 4);
  const inner = step >= 2 ? [step, 2 * step, 3 * step] : [Math.ceil(span / 4), Math.round(span / 2), Math.floor((3 * span) / 4)];
  const ticks = [0, ...inner, span].map((n) => addDays(from, n));
  const ty = target ? y(target.value) : 0;
  // Over a narrow range (61–64 bpm) the value at a fixed height rounds away from it, so each line moves to its rounded value.
  const unit = 10 ** -digits;
  const grid = [...new Set(GRID.map((gy) => Math.round(valueAt(gy) / unit) * unit))].map((v) => ({ v, gy: y(v) }));

  return (
    <View style={{ height: HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          {grid.map(({ v, gy }) => (
            <G key={v}>
              <Line x1={LEFT} y1={gy} x2={width - RIGHT} y2={gy} stroke={C.track} strokeWidth={1} />
              <SvgText x={LEFT - 8} y={gy + 4} textAnchor="end" fill={C.faint} {...LABEL}>
                {format(v)}
              </SvgText>
            </G>
          ))}
          {ticks.map((date, i) => (
            <SvgText key={i} x={x(date)} y={LABEL_Y} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'} fill={C.faint} {...LABEL}>
              {dayMonth(date)}
            </SvgText>
          ))}
          <Line x1={LEFT} y1={BASELINE} x2={width - RIGHT} y2={BASELINE} stroke={C.line} strokeWidth={1} />
          <Path d={area} fill={C.track} fillOpacity={0.8} />
          {target ? (
            <G>
              <Line x1={LEFT} y1={ty} x2={width - RIGHT} y2={ty} stroke={C.mute} strokeWidth={1} strokeDasharray="4 4" />
              <SvgText x={LEFT + 4} y={ty - 5} fill={C.mute} {...LABEL}>
                {`Target ${target.label}`}
              </SvgText>
            </G>
          ) : null}
          <Path d={line} fill="none" stroke={C.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={xn} cy={yn} r={5} fill={C.yellow} stroke={C.ink} strokeWidth={2} />
        </Svg>
      ) : null}
    </View>
  );
}
