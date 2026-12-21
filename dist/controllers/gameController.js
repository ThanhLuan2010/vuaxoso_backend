"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteGame = exports.updateGameRates = exports.updateGame = exports.createGame = exports.getGames = void 0;
const AdminLog_1 = __importDefault(require("../models/AdminLog"));
const Game_1 = __importDefault(require("../models/Game"));
const Draw_1 = __importDefault(require("../models/Draw"));
const gameSchedule_1 = require("../utils/gameSchedule");
const getGames = async (req, res) => {
    try {
        const { search, admin } = req.query;
        if (admin === 'true') {
            try {
                await Game_1.default.deleteMany({ code: { $in: ['clln_keno', 'bao_keno'] } });
            }
            catch (e) { }
            const count = await Game_1.default.countDocuments();
            if (count < 22) {
                try {
                    const { ensureGameConfigs } = require('../services/cronService');
                    if (ensureGameConfigs)
                        await ensureGameConfigs();
                }
                catch (e) {
                    console.error('Error auto-ensuring game configs in getGames:', e);
                }
            }
        }
        const query = {
            code: { $nin: ['clln_keno', 'bao_keno'] }
        };
        if (admin !== 'true') {
            query.isActive = true;
        }
        if (search) {
            const normalizedSearch = search.replace(/loto/gi, 'lot+o').replace(/lotto/gi, 'lot+o');
            query.$and = [
                { code: { $nin: ['clln_keno', 'bao_keno'] } },
                {
                    $or: [
                        { name: { $regex: normalizedSearch, $options: 'i' } },
                        { code: { $regex: normalizedSearch, $options: 'i' } }
                    ]
                }
            ];
            delete query.code;
        }
        const games = await Game_1.default.find(query).lean();
        const enrichedGames = games.map((g) => {
            const defaults = (0, gameSchedule_1.getDefaultCutoffStrings)(g.code);
            if (!defaults)
                return g;
            return {
                ...g,
                cutoffTime: g.cutoffTime || defaults.cutoffTime,
                secondCutoffTime: g.secondCutoffTime || defaults.secondCutoffTime,
            };
        });
        res.json(enrichedGames);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getGames = getGames;
// Admin Routes
const createGame = async (req, res) => {
    try {
        const { code, name, type, brandColor, bgColor, badge } = req.body;
        const gameExists = await Game_1.default.findOne({ code });
        if (gameExists) {
            return res.status(400).json({ message: 'Mã game đã tồn tại' });
        }
        const game = await Game_1.default.create({
            code, name, type, brandColor, bgColor, badge
        });
        await AdminLog_1.default.create({ adminId: req.user?._id, adminName: req.user?.name || 'Admin', action: 'Tạo Game', details: `Tạo game: ${game.name}` });
        res.status(201).json(game);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.createGame = createGame;
const updateGame = async (req, res) => {
    try {
        const game = await Game_1.default.findById(req.params.id);
        if (!game) {
            return res.status(404).json({ message: 'Không tìm thấy game' });
        }
        const prevCutoff = game.cutoffTime;
        const prevSecondCutoff = game.secondCutoffTime;
        const prevCron = game.cronExpression;
        Object.assign(game, req.body);
        if (req.body.payoutRates) {
            game.markModified('payoutRates');
        }
        await game.save();
        const scheduleChanged = (req.body.cutoffTime !== undefined && req.body.cutoffTime !== prevCutoff) ||
            (req.body.secondCutoffTime !== undefined && req.body.secondCutoffTime !== prevSecondCutoff) ||
            (req.body.cronExpression !== undefined && req.body.cronExpression !== prevCron);
        if (scheduleChanged && !['keno', 'bingo18'].includes(game.code)) {
            const now = new Date();
            const startOfTodayVN = (0, gameSchedule_1.getVNCutoffDate)(now, 0, 0);
            const upcomingDraws = await Draw_1.default.find({
                game: game._id,
                status: { $in: ['open', 'closed'] },
                closeTime: { $gte: startOfTodayVN }
            });
            const defaultSlot = game.code === 'MN'
                ? [{ hour: 16, minute: 15 }]
                : game.code === 'MT'
                    ? [{ hour: 17, minute: 15 }]
                    : game.code === 'MB' || game.code === 'dientoan_123'
                        ? [{ hour: 18, minute: 15 }]
                        : game.code === 'lotto_535'
                            ? [{ hour: 13, minute: 0 }, { hour: 21, minute: 0 }]
                            : game.code === 'lotto_570'
                                ? [{ hour: 12, minute: 45 }, { hour: 20, minute: 45 }]
                                : [{ hour: 18, minute: 0 }];
            const { slots } = (0, gameSchedule_1.parseDrawScheduleFromCron)(game.cronExpression, defaultSlot);
            const cutoff1 = (0, gameSchedule_1.getGameCutoff)(game);
            const cutoff2 = (0, gameSchedule_1.getGameSecondCutoff)(game);
            for (const d of upcomingDraws) {
                if (d.winningNumbers && d.winningNumbers.length > 0)
                    continue;
                const baseDate = new Date(d.closeTime);
                const vnHour = Number(baseDate.toLocaleTimeString('en-US', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false, hour: '2-digit' }));
                const isSecondSession = cutoff2 !== null && vnHour >= 16;
                const targetCutoff = isSecondSession && cutoff2 ? cutoff2 : cutoff1;
                const targetDrawSlot = isSecondSession && slots.length > 1 ? slots[1] : slots[0];
                const newClose = (0, gameSchedule_1.getVNCutoffDate)(baseDate, targetCutoff.hour, targetCutoff.minute);
                const newDrawTime = (0, gameSchedule_1.getVNCutoffDate)(baseDate, targetDrawSlot.hour, targetDrawSlot.minute);
                d.closeTime = newClose;
                d.drawTime = newDrawTime;
                d.status = newClose > now ? 'open' : 'closed';
                await d.save();
            }
        }
        await AdminLog_1.default.create({
            adminId: req.user?._id,
            adminName: req.user?.name || 'Admin',
            action: 'Cập nhật Game',
            details: `Cập nhật game ${game.name} (${game.code}) - Lịch chốt: ${game.cutoffTime || (0, gameSchedule_1.getGameCutoff)(game).formatted}`
        }).catch(() => { });
        res.json(game);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.updateGame = updateGame;
const updateGameRates = async (req, res) => {
    try {
        const { rates } = req.body;
        const game = await Game_1.default.findById(req.params.id);
        if (!game) {
            return res.status(404).json({ message: 'Không tìm thấy game' });
        }
        game.payoutRates = rates;
        game.markModified('payoutRates');
        await game.save();
        res.json(game);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.updateGameRates = updateGameRates;
const deleteGame = async (req, res) => {
    try {
        const game = await Game_1.default.findById(req.params.id);
        if (!game) {
            return res.status(404).json({ message: 'Không tìm thấy game' });
        }
        const Draw = require('../models/Draw').default;
        await Draw.deleteMany({ game: game._id });
        await Game_1.default.findByIdAndDelete(req.params.id);
        await AdminLog_1.default.create({
            adminId: req.user?._id,
            adminName: req.user?.name || 'Admin',
            action: 'Xoá Game',
            details: `Đã xoá game: ${game.name} (${game.code})`
        });
        res.json({ message: 'Đã xoá game thành công' });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.deleteGame = deleteGame;
