"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteDraw = exports.updateDraw = exports.getAllDraws = exports.enterResults = exports.normalizeDrawResults = exports.syncMbResultsToDienToan = exports.createDraw = exports.getDrawResults = exports.getActiveDraws = exports.ensureKienThietDraws = exports.getKienThietSchedule = void 0;
const AdminLog_1 = __importDefault(require("../models/AdminLog"));
const mongoose_1 = __importDefault(require("mongoose"));
const Draw_1 = __importDefault(require("../models/Draw"));
const Province_1 = __importDefault(require("../models/Province"));
const Game_1 = __importDefault(require("../models/Game"));
const prizeService_1 = require("../services/prizeService");
const bingo18Utils_1 = require("../utils/bingo18Utils");
const gameSchedule_1 = require("../utils/gameSchedule");
const getKienThietSchedule = async (req, res) => {
    try {
        const daysOfWeek = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
        const today = new Date();
        const vnTimeStr = today.toLocaleTimeString('en-US', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false, hour: '2-digit', minute: '2-digit' });
        const [hour, min] = vnTimeStr.split(':').map(Number);
        const currentMinutes = hour * 60 + min;
        const ktGames = await Game_1.default.find({ code: { $in: ['MN', 'MT', 'MB'] } }).lean();
        const gameByCode = {};
        for (const g of ktGames)
            gameByCode[g.code] = g;
        const mnCutoff = (0, gameSchedule_1.getGameCutoff)(gameByCode['MN'], 'MN');
        const mtCutoff = (0, gameSchedule_1.getGameCutoff)(gameByCode['MT'], 'MT');
        const mbCutoff = (0, gameSchedule_1.getGameCutoff)(gameByCode['MB'], 'MB');
        const mbDrawSlot = (0, gameSchedule_1.parseDrawScheduleFromCron)(gameByCode['MB']?.cronExpression, [{ hour: 18, minute: 15 }]).slots[0];
        const mbDrawMinutes = mbDrawSlot.hour * 60 + mbDrawSlot.minute;
        let baseOffset = 0;
        // Sau giờ xổ Miền Bắc (mặc định 18h15) auto chuyển sang ngày bán vé kế tiếp của 3 miền
        if (currentMinutes >= mbDrawMinutes) {
            baseOffset = 1;
            today.setDate(today.getDate() + 1); // shift base day to tomorrow
        }
        const formatDate = (date) => {
            const dayName = daysOfWeek[date.getDay()];
            const day = String(date.getDate()).padStart(2, '0');
            const month = String(date.getMonth() + 1).padStart(2, '0');
            return `${dayName}, ${day}/${month}`;
        };
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);
        const dayAfter = new Date(today);
        dayAfter.setDate(today.getDate() + 2);
        const mapProvince = (p) => ({
            id: p.provinceId,
            name: p.name,
            code: p.code,
            region: p.region
        });
        const todayDay = getVNDayOfWeek(today);
        const tomorrowDay = getVNDayOfWeek(tomorrow);
        const dayAfterDay = getVNDayOfWeek(dayAfter);
        const [todayProvinces, tomorrowProvinces, dayAfterProvinces] = await Promise.all([
            Province_1.default.find({ drawDays: todayDay }),
            Province_1.default.find({ drawDays: tomorrowDay }),
            Province_1.default.find({ drawDays: dayAfterDay })
        ]);
        const getRegionData = (provs, region) => provs.filter(p => p.region === region).map(mapProvince);
        // Khi baseOffset === 0 (hàng đầu tiên là hôm nay): đóng bán vé theo cấu hình giờ chốt từng miền
        const isMNClosedToday = baseOffset === 0 && currentMinutes >= mnCutoff.minutes;
        const isMTClosedToday = baseOffset === 0 && currentMinutes >= mtCutoff.minutes;
        const isMBClosedToday = baseOffset === 0 && currentMinutes >= mbCutoff.minutes;
        const schedule = [
            {
                dateString: formatDate(today) + (baseOffset === 0 ? " (Hôm nay)" : " (Ngày mai)"),
                isToday: baseOffset === 0, isTomorrow: baseOffset === 1, isDayAfterTomorrow: baseOffset === 2,
                offset: baseOffset,
                mb: isMBClosedToday ? [] : getRegionData(todayProvinces, 'MB'),
                mt: isMTClosedToday ? [] : getRegionData(todayProvinces, 'MT'),
                mn: isMNClosedToday ? [] : getRegionData(todayProvinces, 'MN')
            },
            {
                dateString: formatDate(tomorrow) + (baseOffset === 0 ? " (Ngày mai)" : " (Ngày kia)"),
                isToday: false, isTomorrow: baseOffset === 0, isDayAfterTomorrow: baseOffset === 1,
                offset: baseOffset + 1,
                mb: getRegionData(tomorrowProvinces, 'MB'),
                mt: getRegionData(tomorrowProvinces, 'MT'),
                mn: getRegionData(tomorrowProvinces, 'MN')
            },
            {
                dateString: formatDate(dayAfter) + (baseOffset === 0 ? " (Ngày kia)" : ""),
                isToday: false, isTomorrow: false, isDayAfterTomorrow: baseOffset === 0,
                offset: baseOffset + 2,
                mb: getRegionData(dayAfterProvinces, 'MB'),
                mt: getRegionData(dayAfterProvinces, 'MT'),
                mn: getRegionData(dayAfterProvinces, 'MN')
            }
        ];
        res.json(schedule);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getKienThietSchedule = getKienThietSchedule;
function getVNCutoffDate(date, vnHour = 17, vnMinute = 20) {
    const vnStr = date.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
    const [year, month, day] = vnStr.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day, vnHour - 7, vnMinute, 0, 0));
}
function getVNDayOfWeek(date) {
    const dayStr = date.toLocaleDateString('en-US', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short' });
    const dayMap = { 'Sun': 0, 'Mon': 1, 'Tue': 2, 'Wed': 3, 'Thu': 4, 'Fri': 5, 'Sat': 6 };
    return dayMap[dayStr] ?? date.getDay();
}
// Public: Lấy danh sách các kỳ quay đang mở
let isEnsuringKienThiet = false;
let lastEnsureKienThietTime = 0;
const ensureKienThietDraws = async () => {
    if (isEnsuringKienThiet)
        return;
    isEnsuringKienThiet = true;
    try {
        const Game = require("../models/Game").default;
        const now = new Date();
        const ktGames = await Game.find({ code: { $in: ["MB", "MT", "MN"] } }).lean();
        if (!ktGames || ktGames.length === 0)
            return;
        // Auto-close any expired open draws
        await Draw_1.default.updateMany({ status: "open", closeTime: { $lte: now } }, { $set: { status: "closed" } });
        // Đảm bảo Thừa Thiên Huế luôn có lịch quay Chủ Nhật (0) và Thứ Hai (1)
        await Province_1.default.updateOne({ provinceId: 'TTH', drawDays: { $nin: [0] } }, { $addToSet: { drawDays: 0 } });
        // Load tất cả đài tỉnh miền Trung & Nam 1 lần duy nhất thay vì query lặp
        const allProvinces = await Province_1.default.find({ region: { $in: ["MT", "MN"] } }).lean();
        for (const game of ktGames) {
            const cutoffCfg = (0, gameSchedule_1.getGameCutoff)(game, game.code);
            const cutoffHour = cutoffCfg.hour;
            const cutoffMin = cutoffCfg.minute;
            const defaultDrawSlot = game.code === "MN"
                ? [{ hour: 16, minute: 15 }]
                : game.code === "MT"
                    ? [{ hour: 17, minute: 15 }]
                    : [{ hour: 18, minute: 15 }];
            const parsedDrawSlot = (0, gameSchedule_1.parseDrawScheduleFromCron)(game.cronExpression, defaultDrawSlot).slots[0];
            const drawHour = parsedDrawSlot.hour;
            const drawMin = parsedDrawSlot.minute;
            // 1. Thu thập tất cả drawCode đã tồn tại của game này để đảm bảo TÍNH DUY NHẤT TUYỆT ĐỐI
            const allGameDraws = await Draw_1.default.find({ game: game._id }).select("drawCode status closeTime").lean();
            const existingDrawCodes = new Set();
            let maxDrawNum = game.code === "MN" ? 1100 : (game.code === "MT" ? 1200 : 1350);
            for (const d of allGameDraws) {
                if (d.drawCode) {
                    existingDrawCodes.add(d.drawCode);
                    const match = d.drawCode.match(/(\d+)/);
                    if (match) {
                        const val = parseInt(match[1], 10);
                        if (!isNaN(val) && val < 9000) {
                            maxDrawNum = Math.max(maxDrawNum, val);
                        }
                    }
                }
            }
            // 2. Tự động chuẩn hóa / khử trùng lặp cho các kỳ open hiện tại nếu có kỳ bị trùng mã
            const openDraws = await Draw_1.default.find({ game: game._id, status: "open" }).sort({ closeTime: 1, createdAt: 1 });
            const seenOpenCodes = new Set();
            for (const od of openDraws) {
                if (seenOpenCodes.has(od.drawCode)) {
                    let newUniqueCode = "";
                    do {
                        maxDrawNum += 1;
                        newUniqueCode = "#" + String(maxDrawNum).padStart(4, "0");
                    } while (existingDrawCodes.has(newUniqueCode));
                    existingDrawCodes.add(newUniqueCode);
                    seenOpenCodes.add(newUniqueCode);
                    await Draw_1.default.updateOne({ _id: od._id }, { $set: { drawCode: newUniqueCode } });
                }
                else {
                    seenOpenCodes.add(od.drawCode);
                }
            }
            // Lấy khoảng thời gian 14 ngày tới để luôn đủ kỳ quay cho khách đặt trước
            const minCutoff = getVNCutoffDate(now, cutoffHour, cutoffMin);
            const maxCheckDate = new Date(now.getTime() + 15 * 24 * 3600 * 1000);
            const maxCutoff = getVNCutoffDate(maxCheckDate, cutoffHour, cutoffMin);
            // Query toàn bộ kỳ quay đã tồn tại trong khoảng 14 ngày tới trong 1 query duy nhất
            const existingDraws = await Draw_1.default.find({
                game: game._id,
                closeTime: {
                    $gte: new Date(minCutoff.getTime() - 24 * 3600 * 1000),
                    $lte: new Date(maxCutoff.getTime() + 24 * 3600 * 1000)
                }
            }).select("provinceId closeTime").lean();
            const existingSet = new Set(existingDraws.map(d => `${d.provinceId || "MB"}_${(0, gameSchedule_1.getVNDateKey)(new Date(d.closeTime))}`));
            const newDraws = [];
            for (let dayOffset = 0; dayOffset <= 14; dayOffset++) {
                const checkDate = new Date(now.getTime() + dayOffset * 24 * 3600 * 1000);
                const dayOfWeek = getVNDayOfWeek(checkDate);
                const dateKey = (0, gameSchedule_1.getVNDateKey)(checkDate);
                const cutoff = getVNCutoffDate(checkDate, cutoffHour, cutoffMin);
                const drawCutoff = getVNCutoffDate(checkDate, drawHour, drawMin);
                const status = cutoff > now ? "open" : "closed";
                if (game.code === "MB") {
                    const key = `MB_${dateKey}`;
                    if (!existingSet.has(key)) {
                        existingSet.add(key);
                        let uniqueCode = "";
                        do {
                            maxDrawNum += 1;
                            uniqueCode = "#" + String(maxDrawNum).padStart(4, "0");
                        } while (existingDrawCodes.has(uniqueCode));
                        existingDrawCodes.add(uniqueCode);
                        newDraws.push({
                            game: game._id,
                            drawCode: uniqueCode,
                            provinceId: "MB",
                            openTime: new Date(cutoff.getTime() - 24 * 3600 * 1000),
                            closeTime: cutoff,
                            drawTime: drawCutoff,
                            status
                        });
                    }
                }
                else {
                    const dayProvinces = allProvinces.filter((p) => p.region === game.code && p.drawDays.includes(dayOfWeek));
                    for (const prov of dayProvinces) {
                        const key = `${prov.provinceId}_${dateKey}`;
                        if (!existingSet.has(key)) {
                            existingSet.add(key);
                            let uniqueCode = "";
                            do {
                                maxDrawNum += 1;
                                uniqueCode = "#" + String(maxDrawNum).padStart(4, "0");
                            } while (existingDrawCodes.has(uniqueCode));
                            existingDrawCodes.add(uniqueCode);
                            newDraws.push({
                                game: game._id,
                                drawCode: uniqueCode,
                                provinceId: prov.provinceId,
                                openTime: new Date(cutoff.getTime() - 24 * 3600 * 1000),
                                closeTime: cutoff,
                                drawTime: drawCutoff,
                                status
                            });
                        }
                    }
                }
            }
            if (newDraws.length > 0) {
                await Draw_1.default.insertMany(newDraws);
            }
        }
    }
    catch (err) {
        console.error("ensureKienThietDraws error:", err);
    }
    finally {
        isEnsuringKienThiet = false;
    }
};
exports.ensureKienThietDraws = ensureKienThietDraws;
let lastActiveSyncTime = 0;
let cachedProvinceMap = new Map();
let cachedProvincesTime = 0;
const getActiveDraws = async (req, res) => {
    try {
        const now = new Date();
        const nowMs = Date.now();
        // Fast-path: Nếu vừa đồng bộ các kỳ quay trong vòng 20 giây qua, trả về kết quả ngay lập tức
        if (nowMs - lastActiveSyncTime < 20 * 1000) {
            const draws = await Draw_1.default.find({ status: 'open', closeTime: { $gt: now } })
                .populate('game')
                .sort({ closeTime: 1 })
                .lean();
            return res.json(draws);
        }
        lastActiveSyncTime = nowMs;
        const Game = require('../models/Game').default;
        const games = await Game.find({ isActive: true });
        // Auto-close các kỳ quay mở đã hết hạn của các game KHÔNG PHẢI Keno / Bingo18 (chờ Admin nhập kết quả)
        const autoGames = games.filter((g) => ['keno', 'bao_keno', 'clln_keno', 'bingo18'].includes(g.code));
        const autoGameIds = autoGames.map((g) => g._id);
        await Draw_1.default.updateMany({ game: { $nin: autoGameIds }, status: 'open', closeTime: { $lte: now } }, { $set: { status: 'closed' } });
        for (const game of games) {
            if (game.code === 'keno' || game.code === 'bao_keno' || game.code === 'clln_keno' || game.code === 'bingo18') {
                if (game.code === 'bingo18') {
                    // Xóa tất cả các kỳ quay mở cũ bị gán nhầm lịch hàng ngày (closeTime > 3 tiếng tới)
                    const maxAllowedCloseTime = new Date(now.getTime() + 3 * 3600 * 1000);
                    await Draw_1.default.deleteMany({
                        game: game._id,
                        status: 'open',
                        closeTime: { $gt: maxAllowedCloseTime }
                    });
                }
                // Tự động sinh kết quả và trả thưởng cho Keno và Bingo18 khi hết giờ
                const expiredDraws = await Draw_1.default.find({
                    game: game._id,
                    status: 'open',
                    closeTime: { $lte: now }
                });
                for (const d of expiredDraws) {
                    let winningNumbers = [];
                    if (game.riggedResult) {
                        winningNumbers = game.riggedResult.split(',').map((n) => n.trim()).filter(Boolean);
                        game.riggedResult = '';
                        await game.save();
                    }
                    else if (game.code === 'bingo18') {
                        for (let i = 0; i < 3; i++) {
                            winningNumbers.push((Math.floor(Math.random() * 6) + 1).toString());
                        }
                    }
                    else {
                        const nums = new Set();
                        while (nums.size < 20) {
                            const rnd = Math.floor(Math.random() * 80) + 1;
                            nums.add(rnd.toString().padStart(2, '0'));
                        }
                        winningNumbers = Array.from(nums);
                    }
                    d.winningNumbers = winningNumbers;
                    d.status = 'completed';
                    await d.save();
                    try {
                        (0, prizeService_1.processDrawResults)(d._id.toString());
                    }
                    catch (err) {
                        console.error(`getActiveDraws: Lỗi processDrawResults cho ${d.drawCode}:`, err);
                    }
                }
                const durationMinutes = game.code === 'bingo18' ? 8 : (game.drawDurationMinutes || 8);
                const openDraws = await Draw_1.default.find({
                    game: game._id,
                    status: 'open',
                    closeTime: { $gt: now }
                }).sort({ closeTime: 1 });
                if (openDraws.length < 10) {
                    let lastCloseTime = now;
                    let lastDrawNum = 1;
                    if (openDraws.length > 0) {
                        const last = openDraws[openDraws.length - 1];
                        lastCloseTime = new Date(last.closeTime);
                        const match = last.drawCode.match(/#?(\d+)/);
                        if (match)
                            lastDrawNum = parseInt(match[1]);
                    }
                    else {
                        const lastCompleted = await Draw_1.default.findOne({ game: game._id }).sort({ closeTime: -1 });
                        if (lastCompleted) {
                            lastCloseTime = new Date(Math.max(now.getTime(), new Date(lastCompleted.closeTime).getTime()));
                            const match = lastCompleted.drawCode.match(/#?(\d+)/);
                            if (match)
                                lastDrawNum = parseInt(match[1]);
                        }
                    }
                    const needed = 10 - openDraws.length;
                    for (let i = 0; i < needed; i++) {
                        const openTime = new Date(lastCloseTime.getTime());
                        const closeTime = new Date(openTime.getTime() + durationMinutes * 60 * 1000);
                        lastDrawNum += 1;
                        const drawCode = `#${String(lastDrawNum).padStart(5, '0')}`;
                        const exists = await Draw_1.default.findOne({
                            game: game._id,
                            $or: [{ drawCode }, { closeTime }]
                        });
                        if (!exists) {
                            try {
                                await Draw_1.default.create({
                                    game: game._id,
                                    drawCode,
                                    openTime,
                                    closeTime,
                                    status: 'open'
                                });
                            }
                            catch (err) {
                                if (err.code !== 11000)
                                    throw err;
                            }
                        }
                        lastCloseTime = closeTime;
                    }
                }
            }
            else if (game.code === 'lotto_535' || game.code === 'lotto_570') {
                const openDraws = await Draw_1.default.find({
                    game: game._id,
                    status: 'open',
                    closeTime: { $gt: now }
                }).sort({ closeTime: 1 });
                if (openDraws.length < 10) {
                    let lastDrawNum = 1300;
                    const allDraws = await Draw_1.default.find({ game: game._id }).sort({ closeTime: -1 });
                    if (allDraws.length > 0) {
                        const match = allDraws[0].drawCode.match(/#?(\d+)/);
                        if (match)
                            lastDrawNum = parseInt(match[1]);
                    }
                    let checkDay = new Date(now);
                    const needed = 10 - openDraws.length;
                    let created = 0;
                    while (created < needed) {
                        const prevDay = new Date(checkDay.getTime() - 24 * 3600 * 1000);
                        const is570 = game.code === 'lotto_570';
                        const cutoff1 = (0, gameSchedule_1.getGameCutoff)(game, game.code);
                        const cutoff2 = (0, gameSchedule_1.getGameSecondCutoff)(game, game.code) || cutoff1;
                        const defaultSlots = is570
                            ? [{ hour: 12, minute: 45 }, { hour: 20, minute: 45 }]
                            : [{ hour: 13, minute: 0 }, { hour: 21, minute: 0 }];
                        const { slots } = (0, gameSchedule_1.parseDrawScheduleFromCron)(game.cronExpression, defaultSlots);
                        const slot1 = slots[0] || defaultSlots[0];
                        const slot2 = slots[1] || defaultSlots[1];
                        const cutoffs = [
                            { close: getVNCutoffDate(checkDay, cutoff1.hour, cutoff1.minute), draw: getVNCutoffDate(checkDay, slot1.hour, slot1.minute), open: getVNCutoffDate(prevDay, cutoff1.hour, cutoff1.minute) },
                            { close: getVNCutoffDate(checkDay, cutoff2.hour, cutoff2.minute), draw: getVNCutoffDate(checkDay, slot2.hour, slot2.minute), open: getVNCutoffDate(checkDay, cutoff1.hour, cutoff1.minute) }
                        ];
                        for (const item of cutoffs) {
                            if (item.close > now) {
                                const exists = await Draw_1.default.findOne({ game: game._id, closeTime: item.close });
                                if (!exists && created < needed) {
                                    lastDrawNum += 1;
                                    const drawCode = `#${String(lastDrawNum).padStart(4, '0')}`;
                                    try {
                                        await Draw_1.default.create({
                                            game: game._id,
                                            drawCode,
                                            openTime: item.open,
                                            closeTime: item.close,
                                            drawTime: item.draw,
                                            status: 'open'
                                        });
                                        created++;
                                    }
                                    catch (err) {
                                        if (err.code !== 11000)
                                            throw err;
                                    }
                                }
                            }
                        }
                        checkDay.setDate(checkDay.getDate() + 1);
                    }
                }
            }
            else if (game.code === 'power_655' ||
                game.code === 'mega_645' ||
                game.code === 'max_3d' ||
                game.code === 'max_3d_pro' ||
                game.code === 'max_4d' ||
                game.code === 'dientoan_636' ||
                game.code === 'bao_636' ||
                (game.type === 'dientoan' && !['bingo18'].includes(game.code)) ||
                game.type === 'vietlott') {
                const openDraws = await Draw_1.default.find({
                    game: game._id,
                    status: 'open',
                    closeTime: { $gt: now }
                }).sort({ closeTime: 1 });
                if (openDraws.length < 10) {
                    let defaultDrawDays = [0, 1, 2, 3, 4, 5, 6];
                    if (game.code === 'power_655' || game.code === 'max_3d_pro') {
                        defaultDrawDays = [2, 4, 6];
                    }
                    else if (game.code === 'mega_645') {
                        defaultDrawDays = [3, 5, 0];
                    }
                    else if (game.code === 'max_3d') {
                        defaultDrawDays = [1, 3, 5];
                    }
                    else if (game.code === 'dientoan_636' || game.code === 'bao_636') {
                        defaultDrawDays = [3, 6];
                    }
                    const is18h15Default = ['dientoan_123', 'loto_235', 'loto_cap', 'truot_loto', 'bao_loto_2'].includes(game.code);
                    const defaultDrawSlot = is18h15Default ? [{ hour: 18, minute: 15 }] : [{ hour: 18, minute: 0 }];
                    const { slots: parsedSlots, drawDays } = (0, gameSchedule_1.parseDrawScheduleFromCron)(game.cronExpression, defaultDrawSlot, defaultDrawDays);
                    const drawSlot = parsedSlots[0] || defaultDrawSlot[0];
                    const gameCutoff = (0, gameSchedule_1.getGameCutoff)(game, game.code);
                    let lastDrawNum = 1000;
                    if (game.code === 'mega_645')
                        lastDrawNum = 1250;
                    else if (game.code === 'power_655')
                        lastDrawNum = 1323;
                    else if (game.code === 'max_4d')
                        lastDrawNum = 750;
                    else if (game.code === 'max_3d')
                        lastDrawNum = 850;
                    else if (game.code === 'max_3d_pro')
                        lastDrawNum = 1539;
                    if (openDraws.length > 0) {
                        const match = openDraws[openDraws.length - 1].drawCode.match(/#?(\d+)/);
                        if (match)
                            lastDrawNum = parseInt(match[1]);
                    }
                    else {
                        const lastCompleted = await Draw_1.default.findOne({ game: game._id }).sort({ closeTime: -1 });
                        if (lastCompleted) {
                            const match = lastCompleted.drawCode.match(/#?(\d+)/);
                            if (match)
                                lastDrawNum = parseInt(match[1]);
                        }
                    }
                    let checkDate = new Date(now);
                    if (openDraws.length > 0) {
                        const lastOpenCloseTime = new Date(openDraws[openDraws.length - 1].closeTime);
                        checkDate = new Date(lastOpenCloseTime.getTime() + 24 * 3600 * 1000);
                    }
                    const needed = 10 - openDraws.length;
                    let created = 0;
                    while (created < needed) {
                        const dayOfWeek = getVNDayOfWeek(checkDate);
                        if (drawDays.includes(dayOfWeek)) {
                            const closeCutoff = getVNCutoffDate(checkDate, gameCutoff.hour, gameCutoff.minute);
                            const drawCutoff = getVNCutoffDate(checkDate, drawSlot.hour, drawSlot.minute);
                            if (closeCutoff > now) {
                                lastDrawNum += 1;
                                const drawCode = `#${String(lastDrawNum).padStart(4, "0")}`;
                                let openTime;
                                const isPeriodicWeeklyGame = ['power_655', 'mega_645', 'max_3d', 'max_3d_pro', 'dientoan_636', 'bao_636'].includes(game.code);
                                if (isPeriodicWeeklyGame && drawDays.length < 7) {
                                    let prevDayOffset = 1;
                                    while (prevDayOffset <= 7) {
                                        const checkDow = (dayOfWeek - prevDayOffset + 7) % 7;
                                        if (drawDays.includes(checkDow)) {
                                            break;
                                        }
                                        prevDayOffset++;
                                    }
                                    const prevDate = new Date(checkDate.getTime() - prevDayOffset * 24 * 3600 * 1000);
                                    openTime = getVNCutoffDate(prevDate, gameCutoff.hour, gameCutoff.minute);
                                }
                                else {
                                    openTime = new Date(closeCutoff.getTime() - 24 * 3600 * 1000);
                                }
                                const exists = await Draw_1.default.findOne({
                                    game: game._id,
                                    $or: [{ drawCode }, { closeTime: closeCutoff }]
                                });
                                if (!exists) {
                                    try {
                                        await Draw_1.default.create({
                                            game: game._id,
                                            drawCode,
                                            openTime,
                                            closeTime: closeCutoff,
                                            drawTime: drawCutoff,
                                            status: 'open'
                                        });
                                        created++;
                                    }
                                    catch (err) {
                                        if (err.code !== 11000)
                                            throw err;
                                    }
                                }
                            }
                        }
                        checkDate.setDate(checkDate.getDate() + 1);
                    }
                }
            }
        }
        // Đảm bảo luôn có đầy đủ các kỳ quay 14 ngày tới cho Lô Đề / XSKT 3 Miền (với mã kỳ quay duy nhất theo tỉnh thành)
        await (0, exports.ensureKienThietDraws)();
        const draws = await Draw_1.default.find({ status: 'open', closeTime: { $gt: now } }).populate('game').sort({ closeTime: 1 }).lean();
        res.json(draws);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getActiveDraws = getActiveDraws;
// Public: Lấy kết quả (kỳ quay đã hoàn thành)
const getDrawResults = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const type = req.query.type;
        const code = req.query.code;
        let drawQuery = { status: 'completed' };
        // Nếu có truyền type hoặc code thì query Game để lọc trước
        if (type || code) {
            let gameQuery = {};
            if (type)
                gameQuery.type = type;
            if (code) {
                if (type === 'kienthiet') {
                    // Đối với xổ số kiến thiết, filter theo mã vùng (vd: mien_bac -> MB)
                    let dbCode = code;
                    if (code === 'mien_bac')
                        dbCode = 'MB';
                    else if (code === 'mien_trung')
                        dbCode = 'MT';
                    else if (code === 'mien_nam')
                        dbCode = 'MN';
                    gameQuery.code = dbCode;
                }
                else {
                    gameQuery.code = code;
                }
            }
            // Lấy model Game. (Sử dụng require or mongoose.model do không import sẵn, nhưng import thì tốt hơn)
            // Chờ đã, file này không import model Game. Hãy import. 
            // Nhưng require cho an toàn.
            const Game = require('../models/Game').default;
            const matchingGames = await Game.find(gameQuery);
            const gameIds = matchingGames.map((g) => g._id);
            drawQuery.game = { $in: gameIds };
        }
        const skip = (page - 1) * limit;
        const draws = await Draw_1.default.find(drawQuery)
            .populate('game')
            .sort({ updatedAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();
        // Attach province details if available (using 5-minute memory cache)
        if (cachedProvinceMap.size === 0 || Date.now() - cachedProvincesTime > 5 * 60 * 1000) {
            const Province = require('../models/Province').default;
            const provinces = await Province.find().lean();
            cachedProvinceMap = new Map();
            provinces.forEach((p) => cachedProvinceMap.set(p.provinceId, p));
            cachedProvincesTime = Date.now();
        }
        const enrichedDraws = draws.map((d) => {
            if (d.provinceId && cachedProvinceMap.has(d.provinceId)) {
                d.province = cachedProvinceMap.get(d.provinceId);
            }
            return d;
        });
        res.json(enrichedDraws);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getDrawResults = getDrawResults;
// Admin: Tạo kỳ quay mới
const createDraw = async (req, res) => {
    try {
        let { gameId, drawCode, openTime, closeTime, drawTime, jackpotAmount, provinceId } = req.body;
        if (!drawCode || !String(drawCode).trim()) {
            return res.status(400).json({ message: 'Mã kỳ quay không được để trống' });
        }
        if (!mongoose_1.default.Types.ObjectId.isValid(gameId)) {
            let gDoc = await Game_1.default.findOne({ code: gameId });
            if (!gDoc) {
                try {
                    const { ensureGameConfigs } = require('../services/cronService');
                    if (ensureGameConfigs)
                        await ensureGameConfigs();
                    gDoc = await Game_1.default.findOne({ code: gameId });
                }
                catch (e) { }
            }
            if (gDoc) {
                gameId = gDoc._id;
            }
            else {
                return res.status(400).json({ message: 'Không tìm thấy loại game hợp lệ' });
            }
        }
        const cleanDrawCode = String(drawCode).trim().startsWith('#')
            ? String(drawCode).trim()
            : `#${String(drawCode).trim()}`;
        // Kiểm tra kỳ quay trùng lặp cho cùng một game
        const existing = await Draw_1.default.findOne({
            game: gameId,
            drawCode: cleanDrawCode
        });
        if (existing) {
            return res.status(400).json({ message: `Mã kỳ quay ${cleanDrawCode} đã tồn tại trong hệ thống, không được trùng!` });
        }
        const draw = await Draw_1.default.create({
            game: gameId,
            drawCode: cleanDrawCode,
            openTime,
            closeTime,
            drawTime: drawTime || closeTime,
            jackpotAmount,
            provinceId
        });
        await AdminLog_1.default.create({ adminId: req.user?._id, adminName: req.user?.name || 'Admin', action: 'Tạo Kỳ Quay', details: `Tạo kỳ quay: ${draw.drawCode}` });
        res.status(201).json(draw);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.createDraw = createDraw;
// Admin: Cập nhật kết quả trúng thưởng
// Tự động đồng bộ kết quả XSMB sang 4 game điện toán: loto_235, loto_cap, bao_loto_2, truot_loto
const syncMbResultsToDienToan = async (mbDraw) => {
    try {
        const Game = require('../models/Game').default;
        const mbCloseDate = new Date(mbDraw.closeTime || mbDraw.drawTime || mbDraw.createdAt);
        const vnDayStr = mbCloseDate.toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' });
        const [d, m, y] = vnDayStr.split('/').map(Number);
        const startOfDay = new Date(Date.UTC(y, m - 1, d, 0 - 7, 0, 0));
        const endOfDay = new Date(Date.UTC(y, m - 1, d, 23 - 7, 59, 59, 999));
        const mbDerivedGames = await Game.find({
            code: { $in: ['loto_235', 'loto_cap', 'bao_loto_2', 'truot_loto'] }
        });
        for (const g of mbDerivedGames) {
            let targetDraw = await Draw_1.default.findOne({
                game: g._id,
                closeTime: { $gte: startOfDay, $lte: endOfDay }
            });
            if (targetDraw) {
                targetDraw.winningNumbers = mbDraw.winningNumbers;
                targetDraw.status = 'completed';
                await targetDraw.save();
                await (0, prizeService_1.processDrawResults)(targetDraw._id.toString());
                console.log('syncMbResultsToDienToan: Đã cập nhật kết quả MB sang ' + g.code + ' (Kỳ ' + targetDraw.drawCode + ')');
            }
        }
    }
    catch (err) {
        console.error('Lỗi khi syncMbResultsToDienToan:', err);
    }
};
exports.syncMbResultsToDienToan = syncMbResultsToDienToan;
const normalizeDrawResults = (gameCode, winningNumbersInput, specialNumbersInput) => {
    if (winningNumbersInput === undefined && specialNumbersInput === undefined) {
        return { winningNumbers: [] };
    }
    // Parse raw special numbers if given
    let specialList = [];
    if (specialNumbersInput !== undefined && specialNumbersInput !== null) {
        if (Array.isArray(specialNumbersInput)) {
            specialList = specialNumbersInput.map((s) => String(s).trim()).filter(Boolean);
        }
        else if (typeof specialNumbersInput === 'string') {
            specialList = specialNumbersInput.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
        }
    }
    // Parse raw winning numbers
    let rawList = [];
    if (Array.isArray(winningNumbersInput)) {
        rawList = winningNumbersInput.map((s) => String(s).trim()).filter(Boolean);
    }
    else if (typeof winningNumbersInput === 'string') {
        if (['lotto_535', 'lotto_570', 'power_655'].includes(gameCode) && (winningNumbersInput.includes('|') || winningNumbersInput.includes('+'))) {
            const sep = winningNumbersInput.includes('|') ? '|' : '+';
            const parts = winningNumbersInput.split(sep);
            const mainPart = parts[0] || '';
            const specialPart = parts.slice(1).join(' ') || '';
            const mains = mainPart.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
            const specials = specialPart.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
            if (specials.length > 0 && specialList.length === 0) {
                specialList = specials;
            }
            rawList = mains;
        }
        else {
            rawList = winningNumbersInput.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
        }
    }
    // Filter out any standalone separator tokens
    const cleanTokens = rawList.filter(token => token !== '|' && token !== '+' && token !== '-');
    const gCodeLower = (gameCode || '').toLowerCase();
    if (gCodeLower === 'bingo18' || gCodeLower === 'bingo_18') {
        const parsed = (0, bingo18Utils_1.parseBingo18WinningNumbers)(cleanTokens);
        if (parsed.length === 3) {
            return {
                winningNumbers: parsed.map(String)
            };
        }
        return {
            winningNumbers: cleanTokens.slice(0, 3)
        };
    }
    if (gameCode === 'max_3d' || gameCode === 'max_3d_pro') {
        return {
            winningNumbers: cleanTokens.map(n => n.padStart(3, '0')),
            specialNumbers: specialList.length > 0 ? specialList : undefined
        };
    }
    if (gameCode === 'max_4d') {
        return {
            winningNumbers: cleanTokens.map(n => n.padStart(4, '0')),
            specialNumbers: specialList.length > 0 ? specialList : undefined
        };
    }
    if (gameCode === 'than_tai_4' || gameCode === 'than_tai') {
        let tokens = cleanTokens;
        if (tokens.length === 1 && tokens[0].length === 4 && /^\d{4}$/.test(tokens[0])) {
            tokens = tokens[0].split('');
        }
        return {
            winningNumbers: tokens.slice(0, 4)
        };
    }
    if (gameCode === 'dientoan_123' || gameCode === 'dt123') {
        let tokens = cleanTokens;
        if (tokens.length >= 3) {
            tokens = [
                tokens[0].slice(-1),
                tokens[1].slice(-2).padStart(2, '0'),
                tokens[2].slice(-3).padStart(3, '0')
            ];
        }
        return {
            winningNumbers: tokens
        };
    }
    if (gameCode === 'lotto_535' || gameCode === 'lotto_570') {
        // 5 số thường (01-35 hoặc 01-70) + 1 số đặc biệt
        let mains = [];
        let specialNum = '';
        if (specialList.length > 0) {
            specialNum = specialList[0].padStart(2, '0');
            mains = cleanTokens.slice(0, 5).map(n => n.padStart(2, '0'));
        }
        else if (cleanTokens.length >= 6) {
            mains = cleanTokens.slice(0, 5).map(n => n.padStart(2, '0'));
            specialNum = cleanTokens[5].padStart(2, '0');
        }
        else {
            mains = cleanTokens.map(n => n.padStart(2, '0'));
        }
        const finalWinning = specialNum ? [...mains, specialNum] : mains;
        return {
            winningNumbers: finalWinning,
            specialNumbers: specialNum ? [specialNum] : []
        };
    }
    if (gameCode === 'power_655') {
        let mains = [];
        let specialNum = '';
        if (specialList.length > 0) {
            specialNum = specialList[0].padStart(2, '0');
            mains = cleanTokens.slice(0, 6).map(n => n.padStart(2, '0'));
        }
        else if (cleanTokens.length >= 7) {
            mains = cleanTokens.slice(0, 6).map(n => n.padStart(2, '0'));
            specialNum = cleanTokens[6].padStart(2, '0');
        }
        else {
            mains = cleanTokens.map(n => n.padStart(2, '0'));
        }
        const finalWinning = specialNum ? [...mains, specialNum] : mains;
        return {
            winningNumbers: finalWinning,
            specialNumbers: specialNum ? [specialNum] : []
        };
    }
    return {
        winningNumbers: cleanTokens,
        specialNumbers: specialList.length > 0 ? specialList : undefined
    };
};
exports.normalizeDrawResults = normalizeDrawResults;
const enterResults = async (req, res) => {
    try {
        const { winningNumbers, specialNumbers, provinceId } = req.body;
        const draw = await Draw_1.default.findById(req.params.id).populate('game');
        if (!draw) {
            return res.status(404).json({ message: 'Không tìm thấy kỳ quay' });
        }
        const gameCurrent = draw.game;
        const gCode = gameCurrent?.code || '';
        const normalized = (0, exports.normalizeDrawResults)(gCode, winningNumbers, specialNumbers);
        draw.winningNumbers = normalized.winningNumbers;
        if (normalized.specialNumbers) {
            draw.specialNumbers = normalized.specialNumbers;
        }
        if (provinceId)
            draw.provinceId = provinceId;
        draw.status = 'completed';
        await draw.save();
        // Chạy logic dò vé để trả thưởng cho User (Phase 3)
        await (0, prizeService_1.processDrawResults)(draw._id.toString(), { forceReprocess: true });
        // Nếu là kỳ quay Miền Bắc (MB), tự động đồng bộ kết quả cho 4 game điện toán theo KQ MB
        if (gameCurrent && gameCurrent.code === 'MB' && draw.winningNumbers && draw.winningNumbers.length >= 27) {
            (0, exports.syncMbResultsToDienToan)(draw).catch(e => console.error('enterResults syncMbResultsToDienToan error:', e));
        }
        // Auto-create next draw if no active draw exists (Only for Keno / fast-interval games)
        const game = draw.game;
        if (game && (game.code.includes('keno') || game.code === 'bingo18')) {
            const activeDraws = await Draw_1.default.countDocuments({ game: game._id, status: 'open' });
            if (activeDraws === 0) {
                const durationMinutes = game.drawDurationMinutes || 8;
                const openTime = new Date();
                const closeTime = new Date(openTime.getTime() + durationMinutes * 60000);
                let nextDrawCode = '';
                const match = draw.drawCode.match(/#?(\d+)/);
                if (match) {
                    const nextNum = parseInt(match[1]) + 1;
                    nextDrawCode = `#${nextNum}`;
                }
                else {
                    nextDrawCode = `#${Date.now()}`;
                }
                const existing = await Draw_1.default.findOne({ game: game._id, drawCode: nextDrawCode });
                if (!existing) {
                    await Draw_1.default.create({
                        game: game._id,
                        drawCode: nextDrawCode,
                        openTime,
                        closeTime,
                        status: 'open'
                    });
                }
            }
        }
        res.json(draw);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.enterResults = enterResults;
// Admin: Lấy tất cả kỳ quay để quản lý
const getAllDraws = async (req, res) => {
    try {
        // Chạy đồng bộ kỳ quay Kiến Thiết trong background nếu đã quá 5 phút kể từ lần chạy trước (không block request)
        const nowMs = Date.now();
        if (nowMs - lastEnsureKienThietTime > 5 * 60 * 1000) {
            lastEnsureKienThietTime = nowMs;
            (0, exports.ensureKienThietDraws)().catch(err => console.error("ensureKienThietDraws bg error:", err));
        }
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.max(1, Math.min(100, parseInt(req.query.limit) || 10));
        const { gameId, provinceId, status, search, date } = req.query;
        let query = {};
        if (gameId) {
            if (mongoose_1.default.Types.ObjectId.isValid(gameId)) {
                query.game = gameId;
            }
            else {
                let gDoc = await Game_1.default.findOne({ code: gameId });
                if (!gDoc) {
                    try {
                        const { ensureGameConfigs, ensureUpcomingDraws } = require('../services/cronService');
                        if (ensureGameConfigs)
                            await ensureGameConfigs();
                        gDoc = await Game_1.default.findOne({ code: gameId });
                        if (gDoc && ensureUpcomingDraws) {
                            ensureUpcomingDraws().catch((e) => console.error('ensureUpcomingDraws error:', e));
                        }
                    }
                    catch (e) {
                        console.error('Error auto-seeding game config:', e);
                    }
                }
                if (gDoc) {
                    query.game = gDoc._id;
                }
                else {
                    // Trả về mảng rỗng nếu không tìm thấy loại game hợp lệ thay vì lỗi CastError 500
                    return res.json({ data: [], total: 0, page, limit, totalPages: 0 });
                }
            }
        }
        if (provinceId && provinceId !== "all") {
            query.provinceId = provinceId;
        }
        if (status && status !== "all") {
            query.status = status;
        }
        if (search && search.trim()) {
            query.drawCode = { $regex: search.trim(), $options: "i" };
        }
        if (date) {
            const parts = date.split("-").map(Number);
            if (parts.length === 3) {
                const [year, month, day] = parts;
                const startUtc = new Date(Date.UTC(year, month - 1, day, -7, 0, 0, 0));
                const endUtc = new Date(Date.UTC(year, month - 1, day, 16, 59, 59, 999));
                query.$or = [
                    { closeTime: { $gte: startUtc, $lte: endUtc } },
                    { drawTime: { $gte: startUtc, $lte: endUtc } }
                ];
            }
        }
        const skip = (page - 1) * limit;
        const isFiltered = Object.keys(query).length > 0;
        let sortObj = { closeTime: -1, createdAt: -1 };
        if (status === 'open') {
            sortObj = { closeTime: 1 };
        }
        else if (!status || status === 'all') {
            sortObj = { status: -1, closeTime: 1 };
        }
        const [draws, total] = await Promise.all([
            Draw_1.default.find(query)
                .populate("game")
                .sort(sortObj)
                .skip(skip)
                .limit(limit)
                .lean(),
            isFiltered ? Draw_1.default.countDocuments(query) : Draw_1.default.estimatedDocumentCount()
        ]);
        res.json({ data: draws, total, page, limit });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getAllDraws = getAllDraws;
// Admin/Master: Cập nhật thông tin kỳ quay
const updateDraw = async (req, res) => {
    try {
        const { id } = req.params;
        const { drawCode, openTime, closeTime, drawTime, status, winningNumbers, specialNumbers, jackpotAmount, provinceId } = req.body;
        const draw = await Draw_1.default.findById(id).populate('game');
        if (!draw) {
            return res.status(404).json({ message: 'Không tìm thấy kỳ quay' });
        }
        if (drawCode !== undefined) {
            const cleanDrawCode = String(drawCode).trim().startsWith('#')
                ? String(drawCode).trim()
                : `#${String(drawCode).trim()}`;
            const existing = await Draw_1.default.findOne({
                _id: { $ne: id },
                game: draw.game,
                drawCode: cleanDrawCode
            });
            if (existing) {
                return res.status(400).json({ message: `Mã kỳ quay ${cleanDrawCode} đã tồn tại trong hệ thống, không thể cập nhật trùng!` });
            }
            draw.drawCode = cleanDrawCode;
        }
        if (openTime !== undefined)
            draw.openTime = new Date(openTime);
        if (closeTime !== undefined)
            draw.closeTime = new Date(closeTime);
        if (drawTime !== undefined)
            draw.drawTime = drawTime ? new Date(drawTime) : undefined;
        if (status !== undefined)
            draw.status = status;
        const gameCurrent = draw.game;
        const gCode = gameCurrent?.code || '';
        if (winningNumbers !== undefined || specialNumbers !== undefined) {
            const normalized = (0, exports.normalizeDrawResults)(gCode, winningNumbers, specialNumbers);
            draw.winningNumbers = normalized.winningNumbers;
            if (normalized.specialNumbers) {
                draw.specialNumbers = normalized.specialNumbers;
            }
        }
        if (jackpotAmount !== undefined)
            draw.jackpotAmount = jackpotAmount;
        if (provinceId !== undefined)
            draw.provinceId = provinceId;
        if (draw.winningNumbers && draw.winningNumbers.length > 0 && status !== 'cancelled') {
            draw.status = 'completed';
        }
        else if (status !== undefined) {
            draw.status = status;
        }
        await draw.save();
        if (draw.winningNumbers && draw.winningNumbers.length > 0 && draw.status === 'completed') {
            await (0, prizeService_1.processDrawResults)(draw._id.toString(), { forceReprocess: true });
            const gameCurrent = draw.game;
            if (gameCurrent && gameCurrent.code === 'MB' && draw.winningNumbers.length >= 27) {
                (0, exports.syncMbResultsToDienToan)(draw).catch(e => console.error('updateDraw syncMbResultsToDienToan error:', e));
            }
        }
        const updated = await Draw_1.default.findById(id).populate('game');
        res.json({ message: 'Cập nhật kỳ quay thành công', draw: updated });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.updateDraw = updateDraw;
// Admin/Master: Xóa kỳ quay
const deleteDraw = async (req, res) => {
    try {
        const { id } = req.params;
        const draw = await Draw_1.default.findById(id);
        if (!draw) {
            return res.status(404).json({ message: 'Không tìm thấy kỳ quay' });
        }
        await Draw_1.default.findByIdAndDelete(id);
        res.json({ message: 'Xóa kỳ quay thành công' });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.deleteDraw = deleteDraw;
