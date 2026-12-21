import AdminLog from '../models/AdminLog';
import { Response } from 'express';
import Game from '../models/Game';
import Draw from '../models/Draw';
import { getDefaultCutoffStrings, getGameCutoff, getGameSecondCutoff, parseDrawScheduleFromCron, getVNCutoffDate } from '../utils/gameSchedule';

export const getGames = async (req: any, res: Response) => {
  try {
    const { search, admin } = req.query;

    if (admin === 'true') {
      try {
        await Game.deleteMany({ code: { $in: ['clln_keno', 'bao_keno'] } });
      } catch (e) {}

      const count = await Game.countDocuments();
      if (count < 22) {
        try {
          const { ensureGameConfigs } = require('../services/cronService');
          if (ensureGameConfigs) await ensureGameConfigs();
        } catch (e) {
          console.error('Error auto-ensuring game configs in getGames:', e);
        }
      }
    }

    const query: any = {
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
    const games = await Game.find(query).lean();
    const enrichedGames = games.map((g: any) => {
      const defaults = getDefaultCutoffStrings(g.code);
      if (!defaults) return g;
      return {
        ...g,
        cutoffTime: g.cutoffTime || defaults.cutoffTime,
        secondCutoffTime: g.secondCutoffTime || defaults.secondCutoffTime,
      };
    });
    res.json(enrichedGames);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

// Admin Routes
export const createGame = async (req: any, res: Response) => {
  try {
    const { code, name, type, brandColor, bgColor, badge } = req.body;
    
    const gameExists = await Game.findOne({ code });
    if (gameExists) {
      return res.status(400).json({ message: 'Mã game đã tồn tại' });
    }

    const game = await Game.create({
      code, name, type, brandColor, bgColor, badge
    });
    await AdminLog.create({ adminId: req.user?._id, adminName: req.user?.name || 'Admin', action: 'Tạo Game', details: `Tạo game: ${game.name}` });
    res.status(201).json(game);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const updateGame = async (req: any, res: Response) => {
  try {
    const game = await Game.findById(req.params.id);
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

    const scheduleChanged =
      (req.body.cutoffTime !== undefined && req.body.cutoffTime !== prevCutoff) ||
      (req.body.secondCutoffTime !== undefined && req.body.secondCutoffTime !== prevSecondCutoff) ||
      (req.body.cronExpression !== undefined && req.body.cronExpression !== prevCron);

    if (scheduleChanged && !['keno', 'bingo18'].includes(game.code)) {
      const now = new Date();
      const startOfTodayVN = getVNCutoffDate(now, 0, 0);
      const upcomingDraws = await Draw.find({
        game: game._id,
        status: { $in: ['open', 'closed'] },
        closeTime: { $gte: startOfTodayVN }
      });

      const defaultSlot =
        game.code === 'MN'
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

      const { slots } = parseDrawScheduleFromCron(game.cronExpression, defaultSlot);
      const cutoff1 = getGameCutoff(game);
      const cutoff2 = getGameSecondCutoff(game);

      for (const d of upcomingDraws) {
        if (d.winningNumbers && d.winningNumbers.length > 0) continue;
        const baseDate = new Date(d.closeTime);
        const vnHour = Number(
          baseDate.toLocaleTimeString('en-US', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false, hour: '2-digit' })
        );
        const isSecondSession = cutoff2 !== null && vnHour >= 16;
        const targetCutoff = isSecondSession && cutoff2 ? cutoff2 : cutoff1;
        const targetDrawSlot =
          isSecondSession && slots.length > 1 ? slots[1] : slots[0];

        const newClose = getVNCutoffDate(baseDate, targetCutoff.hour, targetCutoff.minute);
        const newDrawTime = getVNCutoffDate(baseDate, targetDrawSlot.hour, targetDrawSlot.minute);
        d.closeTime = newClose;
        d.drawTime = newDrawTime;
        d.status = newClose > now ? 'open' : 'closed';
        await d.save();
      }
    }

    await AdminLog.create({
      adminId: req.user?._id,
      adminName: req.user?.name || 'Admin',
      action: 'Cập nhật Game',
      details: `Cập nhật game ${game.name} (${game.code}) - Lịch chốt: ${game.cutoffTime || getGameCutoff(game).formatted}`
    }).catch(() => {});

    res.json(game);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const updateGameRates = async (req: any, res: Response) => {
  try {
    const { rates } = req.body;
    const game = await Game.findById(req.params.id);
    if (!game) {
      return res.status(404).json({ message: 'Không tìm thấy game' });
    }
    game.payoutRates = rates;
    game.markModified('payoutRates');
    await game.save();
    res.json(game);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteGame = async (req: any, res: Response) => {
  try {
    const game = await Game.findById(req.params.id);
    if (!game) {
      return res.status(404).json({ message: 'Không tìm thấy game' });
    }
    const Draw = require('../models/Draw').default;
    await Draw.deleteMany({ game: game._id });
    await Game.findByIdAndDelete(req.params.id);
    await AdminLog.create({
      adminId: req.user?._id,
      adminName: req.user?.name || 'Admin',
      action: 'Xoá Game',
      details: `Đã xoá game: ${game.name} (${game.code})`
    });
    res.json({ message: 'Đã xoá game thành công' });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};