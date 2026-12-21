"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getVNDateKey = exports.getVNCutoffDate = exports.parseDrawScheduleFromCron = exports.getGameSecondCutoff = exports.getGameCutoff = exports.getDefaultCutoffStrings = exports.parseHHMM = exports.DEFAULT_CUTOFF_TIMES = void 0;
exports.DEFAULT_CUTOFF_TIMES = {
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
const parseHHMM = (timeStr, fallbackHour = 17, fallbackMinute = 20) => {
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
exports.parseHHMM = parseHHMM;
const getDefaultCutoffStrings = (code) => {
    if (!code)
        return null;
    return exports.DEFAULT_CUTOFF_TIMES[code] || null;
};
exports.getDefaultCutoffStrings = getDefaultCutoffStrings;
const getGameCutoff = (game, codeOverride) => {
    const code = codeOverride || game?.code;
    const defaults = (0, exports.getDefaultCutoffStrings)(code);
    const fallback = (0, exports.parseHHMM)(defaults?.cutoffTime, 17, 20);
    if (game?.cutoffTime) {
        return (0, exports.parseHHMM)(game.cutoffTime, fallback.hour, fallback.minute);
    }
    return fallback;
};
exports.getGameCutoff = getGameCutoff;
const getGameSecondCutoff = (game, codeOverride) => {
    const code = codeOverride || game?.code;
    const defaults = (0, exports.getDefaultCutoffStrings)(code);
    const rawSecond = game?.secondCutoffTime || defaults?.secondCutoffTime;
    if (!rawSecond)
        return null;
    const fallback = (0, exports.parseHHMM)(defaults?.secondCutoffTime, 20, 0);
    return (0, exports.parseHHMM)(rawSecond, fallback.hour, fallback.minute);
};
exports.getGameSecondCutoff = getGameSecondCutoff;
const parseDrawScheduleFromCron = (cronExpression, fallbackSlots = [{ hour: 18, minute: 0 }], fallbackDays = [0, 1, 2, 3, 4, 5, 6]) => {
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
    const slots = !isNaN(minute) && minute >= 0 && minute <= 59 && hours.length > 0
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
    }
    else if (dayPart === '*') {
        drawDays = [0, 1, 2, 3, 4, 5, 6];
    }
    return { slots, drawDays };
};
exports.parseDrawScheduleFromCron = parseDrawScheduleFromCron;
const getVNCutoffDate = (date, vnHour = 17, vnMinute = 20) => {
    const vnStr = date.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
    const [year, month, day] = vnStr.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day, vnHour - 7, vnMinute, 0, 0));
};
exports.getVNCutoffDate = getVNCutoffDate;
const getVNDateKey = (date) => {
    return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
};
exports.getVNDateKey = getVNDateKey;
