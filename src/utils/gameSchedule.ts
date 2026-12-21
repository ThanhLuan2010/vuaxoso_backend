export interface ParsedTime {
  hour: number;
  minute: number;
  minutes: number;
  formatted: string;
}

export interface DefaultCutoffConfig {
  cutoffTime: string;
  secondCutoffTime?: string;
}

export const DEFAULT_CUTOFF_TIMES: Record<string, DefaultCutoffConfig> = {
  MN: { cutoffTime: '16:10' },
  MT: { cutoffTime: '17:10' },
  MB: { cutoffTime: '18:10' },
  loto_235: { cutoffTime: '18:10' },
  loto_cap: { cutoffTime: '18:10' },
  truot_loto: { cutoffTime: '18:10' },
  bao_loto_2: { cutoffTime: '18:10' },
  lotto_535: { cutoffTime: '12:00', secondCutoffTime: '20:00' },
  lotto_570: { cutoffTime: '12:30', secondCutoffTime: '20:30' },
  power_655: { cutoffTime: '17:20' },
  mega_645: { cutoffTime: '17:20' },
  max_3d: { cutoffTime: '17:20' },
  max_3d_pro: { cutoffTime: '17:20' },
  max_3d_plus: { cutoffTime: '17:20' },
  max_4d: { cutoffTime: '17:20' },
  dientoan_636: { cutoffTime: '17:20' },
  bao_636: { cutoffTime: '17:20' },
  than_tai_4: { cutoffTime: '17:20' },
  dientoan_123: { cutoffTime: '17:20' },
};

export const parseHHMM = (timeStr?: string, fallbackHour = 17, fallbackMinute = 20): ParsedTime => {
  if (typeof timeStr === 'string') {
    const match = timeStr.trim().match(/^(\d{1,2}):(\d{1,2})$/);
    if (match) {
      const h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        return {
          hour: h,
          minute: m,
          minutes: h * 60 + m,
          formatted: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
        };
      }
    }
  }
  return {
    hour: fallbackHour,
    minute: fallbackMinute,
    minutes: fallbackHour * 60 + fallbackMinute,
    formatted: `${String(fallbackHour).padStart(2, '0')}:${String(fallbackMinute).padStart(2, '0')}`,
  };
};

export const getDefaultCutoffStrings = (code?: string): DefaultCutoffConfig | null => {
  if (!code) return null;
  return DEFAULT_CUTOFF_TIMES[code] || null;
};

export const getGameCutoff = (game: any, codeOverride?: string): ParsedTime => {
  const code = codeOverride || game?.code;
  const defaults = getDefaultCutoffStrings(code);
  const fallback = parseHHMM(defaults?.cutoffTime, 17, 20);
  if (game?.cutoffTime) {
    return parseHHMM(game.cutoffTime, fallback.hour, fallback.minute);
  }
  return fallback;
};

export const getGameSecondCutoff = (game: any, codeOverride?: string): ParsedTime | null => {
  const code = codeOverride || game?.code;
  const defaults = getDefaultCutoffStrings(code);
  const rawSecond = game?.secondCutoffTime || defaults?.secondCutoffTime;
  if (!rawSecond) return null;
  const fallback = parseHHMM(defaults?.secondCutoffTime, 20, 0);
  return parseHHMM(rawSecond, fallback.hour, fallback.minute);
};

export const parseDrawScheduleFromCron = (
  cronExpression?: string,
  fallbackSlots: { hour: number; minute: number }[] = [{ hour: 18, minute: 0 }],
  fallbackDays: number[] = [0, 1, 2, 3, 4, 5, 6]
): { slots: { hour: number; minute: number }[]; drawDays: number[] } => {
  if (!cronExpression || typeof cronExpression !== 'string') {
    return { slots: fallbackSlots, drawDays: fallbackDays };
  }
  const parts = cronExpression.trim().split(/\s+/);
  if (parts.length !== 5 || parts[0].startsWith('*/')) {
    return { slots: fallbackSlots, drawDays: fallbackDays };
  }

  const [minPart, hourPart, , , dayPart] = parts;
  const minute = parseInt(minPart, 10);
  const hours = hourPart
    .split(',')
    .map((h) => parseInt(h, 10))
    .filter((h) => !isNaN(h) && h >= 0 && h <= 23);

  const slots =
    !isNaN(minute) && minute >= 0 && minute <= 59 && hours.length > 0
      ? hours.map((hour) => ({ hour, minute }))
      : fallbackSlots;

  let drawDays = fallbackDays;
  if (dayPart && dayPart !== '*') {
    const parsedDays = dayPart
      .split(',')
      .map((d) => parseInt(d, 10))
      .filter((d) => !isNaN(d) && d >= 0 && d <= 6);
    if (parsedDays.length > 0) {
      drawDays = parsedDays;
    }
  } else if (dayPart === '*') {
    drawDays = [0, 1, 2, 3, 4, 5, 6];
  }

  return { slots, drawDays };
};

export const getVNCutoffDate = (date: Date, vnHour = 17, vnMinute = 20): Date => {
  const vnStr = date.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  const [year, month, day] = vnStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, vnHour - 7, vnMinute, 0, 0));
};

export const getVNDateKey = (date: Date): string => {
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
};
