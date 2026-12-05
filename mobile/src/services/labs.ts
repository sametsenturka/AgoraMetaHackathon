import * as DocumentPicker from 'expo-document-picker';

import { daysAgo } from '@/lib/dates';

/**
 * Blood tests. The person uploads a lab report as a PDF; five values earn up to 50 points for 365
 * days (rules in server/lib/scoring/lab.ts). The server cannot read a PDF yet, so readLab() returns
 * a sample result marked `sample: true`, and nothing changes the score. A server endpoint that
 * extracts the five values plugs in at readLab().
 */

export type LabId = 'glucose_fasting' | 'hba1c' | 'ldl' | 'hdl' | 'triglycerides';
export type LabStatus = 'normal' | 'borderline' | 'risk';

export interface LabValue {
  id: LabId;
  label: string;
  value: number;
  /** "94 mg/dL", "%5,4". */
  display: string;
  status: LabStatus;
  points: number;
}

export interface LabResult {
  /** Test date, yyyy-mm-dd. */
  date: string;
  fasting: boolean;
  validDays: number;
  values: LabValue[];
  points: { upload: number; values: number; improvement: number; total: number; max: number };
  firstTest: boolean;
  tip: { title: string; body: string } | null;
  /** True while there is no reading service: the values are an example, not the person's. */
  sample: boolean;
  fileName: string | null;
}

export const LAB_STATUS_LABEL: Record<LabStatus, string> = { normal: 'Normal', borderline: 'Borderline', risk: 'Risk' };

/** Points per value and the caps, as server/lib/scoring/config.ts. */
export const LAB_POINTS = { normal: 6, borderline: 3, risk: 0, upload: 10, improvementEach: 5, improvementMax: 10, max: 50, validDays: 365 } as const;

/** Reference ranges used by the server's lab score. Glucose and triglycerides assume fasting. */
export function classify(id: LabId, v: number): LabStatus {
  switch (id) {
    case 'glucose_fasting':
      return v < 100 ? 'normal' : v < 126 ? 'borderline' : 'risk';
    case 'hba1c':
      return v < 5.7 ? 'normal' : v < 6.5 ? 'borderline' : 'risk';
    case 'ldl':
      return v < 130 ? 'normal' : v < 160 ? 'borderline' : 'risk';
    case 'hdl':
      return v >= 40 ? 'normal' : 'risk';
    case 'triglycerides':
      return v < 150 ? 'normal' : v < 200 ? 'borderline' : 'risk';
  }
}

const value = (id: LabId, label: string, v: number, display: string): LabValue => {
  const status = classify(id, v);
  return { id, label, value: v, display, status, points: LAB_POINTS[status] };
};

function sampleLab(fileName: string | null): LabResult {
  const values = [
    value('glucose_fasting', 'Fasting glucose', 94, '94 mg/dL'),
    value('hba1c', 'HbA1c', 5.4, '%5,4'),
    value('ldl', 'LDL cholesterol', 142, '142 mg/dL'),
    value('hdl', 'HDL cholesterol', 48, '48 mg/dL'),
    value('triglycerides', 'Triglycerides', 160, '160 mg/dL'),
  ];
  const fromValues = values.reduce((s, v) => s + v.points, 0);
  return {
    date: daysAgo(7),
    fasting: true,
    validDays: LAB_POINTS.validDays,
    values,
    points: { upload: LAB_POINTS.upload, values: fromValues, improvement: 0, total: LAB_POINTS.upload + fromValues, max: LAB_POINTS.max },
    firstTest: true,
    tip: {
      title: 'Watch your meals',
      body: 'LDL and triglycerides are borderline: meals lower in saturated fat and sugar help these values.',
    },
    sample: true,
    fileName,
  };
}

export interface PickedFile {
  name: string;
  uri: string;
  size: number | null;
}

/** Opens the file picker for a PDF; null if the person cancels. */
export async function pickLabPdf(): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  return { name: a.name, uri: a.uri, size: a.size ?? null };
}

/** Reads the report. For now: the sample result (see the note at the top). */
export async function readLab(file: PickedFile | null): Promise<LabResult> {
  return sampleLab(file?.name ?? null);
}

// The last result, for the result screen after navigation (not stored: it is a sample).
let last: LabResult | null = null;
export const setLastLab = (r: LabResult) => {
  last = r;
};
export const lastLab = () => last;
