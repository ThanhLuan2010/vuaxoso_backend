"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processDrawResults = exports.extractCombos = void 0;
const Draw_1 = __importDefault(require("../models/Draw"));
const Province_1 = __importDefault(require("../models/Province"));
const Order_1 = __importDefault(require("../models/Order"));
const User_1 = __importDefault(require("../models/User"));
const Transaction_1 = __importDefault(require("../models/Transaction"));
const BalanceHistory_1 = __importDefault(require("../models/BalanceHistory"));
const Notification_1 = __importDefault(require("../models/Notification"));
const Game_1 = __importDefault(require("../models/Game"));
const AdminLog_1 = __importDefault(require("../models/AdminLog"));
const EncryptionHelper_1 = require("../utils/EncryptionHelper");
const bingo18Utils_1 = require("../utils/bingo18Utils");
const getCombinationsList = (array, k) => {
    const result = [];
    const helper = (start, combo) => {
        if (combo.length === k) {
            result.push([...combo]);
            return;
        }
        for (let i = start; i < array.length; i++) {
            combo.push(array[i]);
            helper(i + 1, combo);
            combo.pop();
        }
    };
    helper(0, []);
    return result;
};
/**
 * Trích xuất danh sách các bộ số xiên / trượt từ board.numbers.
 * Hỗ trợ các định dạng:
 * - Dạng ghép bằng '&': ['12&34', '56&78'] hoặc ['12&34, 56&78']
 * - Dạng phân tách bằng dấu phẩy, khoảng trắng, gạch ngang: ['12 34'] hoặc ['12, 34']
 * - Dạng mảng số rời rạc: ['12', '34'] (1 cặp) hoặc ['12', '34', '56', '78'] (2 cặp)
 * - Tự động chuẩn hóa padStart(2, '0') cho từng số (vd: '5' -> '05')
 */
const extractCombos = (rawNumbers, requiredSize) => {
    if (!rawNumbers || !Array.isArray(rawNumbers) || rawNumbers.length === 0)
        return [];
    const flattened = [];
    for (const item of rawNumbers) {
        if (typeof item !== 'string')
            continue;
        const trimmed = item.trim();
        if (!trimmed)
            continue;
        if (trimmed.includes('&')) {
            const parts = trimmed.split(/[,;\s\n]+/).map(s => s.trim()).filter(Boolean);
            flattened.push(...parts);
        }
        else {
            flattened.push(trimmed);
        }
    }
    if (flattened.length === 0)
        return [];
    const hasAmp = flattened.some(s => s.includes('&'));
    if (hasAmp) {
        const result = [];
        for (const item of flattened) {
            const parts = item
                .split(/[&,;\s-]+/)
                .map(s => s.trim().padStart(2, '0'))
                .filter(s => /^\d{2}$/.test(s));
            if (parts.length === requiredSize) {
                result.push(parts);
            }
            else if (parts.length > requiredSize && parts.length % requiredSize === 0) {
                for (let i = 0; i < parts.length; i += requiredSize) {
                    result.push(parts.slice(i, i + requiredSize));
                }
            }
            else if (parts.length >= requiredSize) {
                result.push(parts.slice(0, requiredSize));
            }
        }
        return result;
    }
    const firstItemParts = flattened[0]
        .split(/[,;\s-]+/)
        .map(s => s.trim().padStart(2, '0'))
        .filter(s => /^\d{2}$/.test(s));
    if (firstItemParts.length >= requiredSize) {
        const result = [];
        for (const item of flattened) {
            const parts = item
                .split(/[,;\s-]+/)
                .map(s => s.trim().padStart(2, '0'))
                .filter(s => /^\d{2}$/.test(s));
            if (parts.length === requiredSize) {
                result.push(parts);
            }
            else if (parts.length > requiredSize && parts.length % requiredSize === 0) {
                for (let i = 0; i < parts.length; i += requiredSize) {
                    result.push(parts.slice(i, i + requiredSize));
                }
            }
            else if (parts.length >= requiredSize) {
                result.push(parts.slice(0, requiredSize));
            }
        }
        return result;
    }
    const allNums = [];
    for (const item of flattened) {
        const parts = item
            .split(/[,;\s-]+/)
            .map(s => s.trim().padStart(2, '0'))
            .filter(s => /^\d{2}$/.test(s));
        allNums.push(...parts);
    }
    if (allNums.length === requiredSize) {
        return [allNums];
    }
    else if (allNums.length > requiredSize && allNums.length % requiredSize === 0) {
        const result = [];
        for (let i = 0; i < allNums.length; i += requiredSize) {
            result.push(allNums.slice(i, i + requiredSize));
        }
        return result;
    }
    else if (allNums.length >= requiredSize) {
        return [allNums.slice(0, requiredSize)];
    }
    return [];
};
exports.extractCombos = extractCombos;
const sameWinningNumbers = (a, b) => Array.isArray(a) &&
    Array.isArray(b) &&
    a.length > 0 &&
    a.length === b.length &&
    a.every((v, i) => String(v) === String(b[i]));
const processDrawResults = async (drawId, options) => {
    try {
        const draw = await Draw_1.default.findById(drawId).populate('game');
        if (!draw || draw.status !== 'completed' || !draw.winningNumbers || draw.winningNumbers.length === 0) {
            console.log(`PrizeService: Kỳ quay ${drawId} chưa hoàn thành hoặc chưa có kết quả.`);
            return;
        }
        const game = draw.game;
        console.log(`PrizeService: Bắt đầu dò vé cho kỳ quay ${draw.drawCode} (Game: ${game.code})`);
        // Lấy các đơn hàng có drawId là ObjectId hoặc drawCode VÀ phải đúng gameType
        // Lấy cả 'pending' (chưa in) và 'completed' (đã in trên CMS) để dò vé
        const cleanDrawCode = draw.drawCode ? (draw.drawCode.startsWith('#') ? draw.drawCode : `#${draw.drawCode}`) : '';
        const rawDrawCode = draw.drawCode ? draw.drawCode.replace(/^#/, '') : '';
        const possibleDrawIds = [
            draw._id,
            draw._id.toString(),
            draw.drawCode,
            cleanDrawCode,
            rawDrawCode
        ].filter(Boolean);
        // Tính ngày xổ theo múi giờ Việt Nam (Asia/Ho_Chi_Minh)
        const closeTimeDate = new Date(draw.closeTime || draw.drawTime || draw.createdAt);
        const vnDayStr = closeTimeDate.toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' }); // "10/11/2026"
        const vnIsoDate = closeTimeDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }); // "2026-11-10"
        const cleanDateCompact = vnIsoDate.replace(/-/g, '');
        const schedDate = `sched_${vnIsoDate}`;
        const dateList = [
            vnDayStr,
            vnIsoDate,
            schedDate,
            `sched_${vnDayStr}`,
            `truot_${cleanDateCompact}`,
            `loto_cap_${cleanDateCompact}`,
            cleanDateCompact
        ];
        const is3MienOrLode = game.type === 'kienthiet' || game.type === 'lode' || ['MB', 'MT', 'MN', 'xoso_3mien', 'lode'].includes(game.code);
        if (is3MienOrLode && draw.provinceId && draw.provinceId !== 'MB') {
            // Chỉ tìm các kỳ quay trùng lặp của ĐÚNG TỈNH ĐÓ (provinceId khớp chính xác) để thêm vào possibleDrawIds
            // Tuyệt đối không can thiệp hay ghi đè kết quả của các tỉnh/đài khác!
            const sameProvinceDraws = await Draw_1.default.find({
                _id: { $ne: draw._id },
                game: draw.game,
                provinceId: draw.provinceId,
                closeTime: {
                    $gte: new Date(closeTimeDate.getTime() - 2 * 3600 * 1000),
                    $lte: new Date(closeTimeDate.getTime() + 2 * 3600 * 1000)
                }
            }).select('_id drawCode').lean();
            sameProvinceDraws.forEach(sd => {
                possibleDrawIds.push(sd._id);
                possibleDrawIds.push(sd._id.toString());
                if (sd.drawCode) {
                    possibleDrawIds.push(sd.drawCode);
                    possibleDrawIds.push(sd.drawCode.replace(/^#/, ''));
                }
            });
        }
        let orderConditions = [
            { drawId: { $in: possibleDrawIds } },
            { drawCode: { $in: possibleDrawIds } }
        ];
        if (rawDrawCode) {
            const escapedRawCode = rawDrawCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            orderConditions.push({ drawId: { $regex: new RegExp(`(#|^|\\b)${escapedRawCode}(\\b|\\s|$)`, 'i') } });
            orderConditions.push({ drawDate: { $regex: new RegExp(`#${escapedRawCode}(\\b|\\s|$)`, 'i') } });
            orderConditions.push({ drawCode: { $regex: new RegExp(`(#|^|\\b)${escapedRawCode}(\\b|\\s|$)`, 'i') } });
        }
        if (game.code === 'bingo18' || game.code === 'bingo_18') {
            const codeClean = (cleanDrawCode || rawDrawCode || '').replace(/^#+/, '');
            const escapedCodeClean = codeClean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const numOnly = codeClean.replace(/\D/g, '');
            const intNum = numOnly ? parseInt(numOnly, 10).toString() : '';
            const drawCodeVariants = [
                draw.drawCode,
                cleanDrawCode,
                rawDrawCode,
                codeClean ? `#${codeClean}` : '',
                codeClean,
                intNum ? `#${intNum}` : '',
                intNum
            ].filter(Boolean);
            const closeDt = new Date(draw.closeTime || draw.drawTime || draw.createdAt);
            const closeHrs = String(closeDt.getHours()).padStart(2, '0');
            const closeMins = String(closeDt.getMinutes()).padStart(2, '0');
            const timeSlotVariants = [
                `bingo18_${cleanDateCompact}_${closeHrs}${closeMins}`,
                `bingo18_${cleanDateCompact}`,
                `${closeHrs}:${closeMins}`,
                `${closeHrs}${closeMins}`
            ];
            orderConditions.push({
                $and: [
                    { gameType: { $in: ['bingo18', 'bingo_18'] } },
                    {
                        $or: [
                            { drawId: { $in: [...possibleDrawIds, ...drawCodeVariants, ...timeSlotVariants] } },
                            { drawDate: { $in: [...drawCodeVariants, ...timeSlotVariants] } },
                            ...(escapedCodeClean ? [
                                { drawDate: { $regex: new RegExp(`#${escapedCodeClean}(\\b|\\s|$)`, 'i') } },
                                { drawId: { $regex: new RegExp(`(#|^|\\b)${escapedCodeClean}(\\b|\\s|$)`, 'i') } }
                            ] : []),
                            {
                                $and: [
                                    { $or: [{ drawId: { $in: [null, '', 'DUMMY_DRAW_ID'] } }, { drawId: { $exists: false } }] },
                                    { $or: [{ drawCode: { $in: [null, ''] } }, { drawCode: { $exists: false } }] },
                                    {
                                        createdAt: {
                                            $gte: new Date(closeTimeDate.getTime() - 20 * 60 * 1000),
                                            $lte: closeTimeDate
                                        }
                                    }
                                ]
                            }
                        ]
                    }
                ]
            });
        }
        if (['loto_235', 'loto_cap', 'bao_loto_2', 'truot_loto'].includes(game.code)) {
            orderConditions.push({
                $and: [
                    {
                        $or: [
                            { drawDate: { $in: dateList } },
                            { drawId: { $in: [...dateList, ...possibleDrawIds] } },
                            { drawId: { $regex: new RegExp(cleanDateCompact, 'i') } }
                        ]
                    },
                    { gameType: game.code }
                ]
            });
        }
        if (is3MienOrLode) {
            const isMB = game.code === 'MB' || draw.provinceId === 'MB';
            const isMT = game.code === 'MT';
            const isMN = game.code === 'MN';
            let targetProvince = null;
            if (draw.provinceId && draw.provinceId !== 'MB') {
                const cleanP = String(draw.provinceId).trim();
                const escapedP = cleanP.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
                targetProvince = await Province_1.default.findOne({
                    $or: [
                        { provinceId: cleanP },
                        { provinceId: new RegExp(`^${escapedP}$`, 'i') },
                        { code: new RegExp(`^${escapedP}$`, 'i') },
                        { name: new RegExp(`^${escapedP}$`, 'i') }
                    ]
                }).lean();
            }
            if (isMB) {
                const mbRegex = /miền bắc|hà nội|mb|xsmb/i;
                orderConditions.push({
                    $and: [
                        {
                            $or: [
                                { drawDate: { $in: dateList } },
                                { drawId: { $in: [...dateList, ...possibleDrawIds] } },
                                { drawCode: { $in: possibleDrawIds } }
                            ]
                        },
                        {
                            $or: [
                                { gameType: { $in: ['MB', 'mb', 'kienthiet_mb', 'loto_235', 'loto_cap', 'truot_loto', 'bao_loto_2'] } },
                                {
                                    gameType: { $in: ['xoso_3mien', 'lode'] },
                                    $or: [
                                        { provinceName: { $regex: mbRegex } },
                                        { provinceName: { $in: [null, '', undefined] } }
                                    ]
                                },
                                { provinceName: { $regex: mbRegex } }
                            ]
                        }
                    ]
                });
            }
            else if (targetProvince || (draw.provinceId && draw.provinceId !== 'MB')) {
                // Cho MT / MN khi có đài/tỉnh cụ thể: Chỉ dò vé của đúng đài/tỉnh này!
                const provNames = targetProvince
                    ? [targetProvince.name, targetProvince.code, targetProvince.provinceId]
                    : [draw.provinceId];
                const escapedNames = provNames
                    .filter(Boolean)
                    .map((s) => s.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&'));
                const provRegex = new RegExp(`(${escapedNames.join('|')})`, 'i');
                const ktGameType = targetProvince
                    ? `kienthiet_${targetProvince.provinceId.toLowerCase()}`
                    : `kienthiet_${String(draw.provinceId).toLowerCase()}`;
                orderConditions.push({
                    $and: [
                        {
                            $or: [
                                { drawDate: { $in: [...dateList, ...possibleDrawIds] } },
                                { drawId: { $in: [...dateList, ...possibleDrawIds] } },
                                { drawCode: { $in: possibleDrawIds } },
                                ...(rawDrawCode ? [
                                    { drawId: { $regex: new RegExp(`(#|^|\\b)${rawDrawCode}(\\b|\\s|$)`, 'i') } },
                                    { drawDate: { $regex: new RegExp(`(#|^|\\b)${rawDrawCode}(\\b|\\s|$)`, 'i') } },
                                    { drawCode: { $regex: new RegExp(`(#|^|\\b)${rawDrawCode}(\\b|\\s|$)`, 'i') } }
                                ] : [])
                            ]
                        },
                        {
                            $or: [
                                { provinceName: { $regex: provRegex } },
                                { gameType: ktGameType }
                            ]
                        }
                    ]
                });
            }
            else if (isMN || isMT) {
                // Fallback khi kỳ quay cũ không gắn provinceId
                const regionGameTypes = [game.code, game.code.toLowerCase(), `kienthiet_${game.code.toLowerCase()}`];
                const regionRegex = isMN ? /miền nam|mn/i : /miền trung|mt/i;
                orderConditions.push({
                    $and: [
                        {
                            $or: [
                                { drawDate: { $in: [...dateList, ...possibleDrawIds] } },
                                { drawId: { $in: [...dateList, ...possibleDrawIds] } },
                                { drawCode: { $in: possibleDrawIds } }
                            ]
                        },
                        {
                            $or: [
                                { gameType: { $in: regionGameTypes } },
                                { provinceName: { $regex: regionRegex } }
                            ]
                        }
                    ]
                });
            }
        }
        let orderQuery = {
            $or: orderConditions,
            status: { $in: ['pending', 'completed'] },
        };
        if (is3MienOrLode) {
            orderQuery.gameType = {
                $in: [
                    game.code,
                    `kienthiet_${game.code.toLowerCase()}`,
                    'MB', 'MT', 'MN',
                    'xoso_3mien',
                    'lode',
                    'loto_235',
                    'loto_cap',
                    'truot_loto',
                    'bao_loto_2',
                    /^kienthiet_/i
                ]
            };
        }
        else if (game.code === 'keno' || game.code === 'bao_keno' || game.code === 'clln_keno') {
            orderQuery.gameType = { $in: ['keno', 'bao_keno', 'clln_keno'] };
        }
        else if (game.code === 'max_3d' || game.code === 'max_3d_pro' || game.code === 'max_3d_plus') {
            orderQuery.gameType = { $in: ['max_3d', 'max_3d_pro', 'max_3d_plus'] };
        }
        else if (game.code === 'dientoan_636' || game.code === 'bao_636') {
            orderQuery.gameType = { $in: ['dientoan_636', 'bao_636'] };
        }
        else if (game.code === 'than_tai_4') {
            orderQuery.gameType = { $in: ['than_tai_4', 'than_tai'] };
        }
        else if (game.code === 'bingo18' || game.code === 'bingo_18') {
            orderQuery.gameType = { $in: ['bingo18', 'bingo_18'] };
        }
        else {
            orderQuery.gameType = game.code;
        }
        let orders = await Order_1.default.find(orderQuery);
        // Chỉ xử lý những vé chưa được dò thưởng (tránh dò lại vé thua cũ gây spam log/email và tránh trả thưởng đúp)
        const forceReprocess = options?.forceReprocess === true;
        orders = orders.filter(o => {
            if (o.isWinner && o.prizeAmount && o.prizeAmount > 0)
                return false;
            if (sameWinningNumbers(o.winningNumbers, draw.winningNumbers))
                return false;
            if (!forceReprocess) {
                if (o.isSettled)
                    return false;
                if (o.status === 'completed' && Array.isArray(o.winningNumbers) && o.winningNumbers.length > 0)
                    return false;
            }
            return true;
        });
        console.log(`PrizeService: Tìm thấy ${orders.length} đơn hàng đang chờ dò vé.`);
        if (orders.length === 0) {
            return;
        }
        // PASS 1: Keno Jackpot calculation
        let totalJackpotWinners = 0;
        if (game.code === 'keno') {
            const drawNumbers = new Set(draw.winningNumbers);
            orders.forEach(order => {
                let allBoards = [];
                if (order.items && order.items.length > 0)
                    allBoards = order.items.map(item => ({ numbers: item.numbers, cost: item.cost }));
                else if (order.numbers && order.numbers.length > 0)
                    allBoards = [{ numbers: order.numbers, cost: order.totalCost }];
                allBoards.forEach((board) => {
                    if (board.numbers.length === 10) {
                        let matchCount = 0;
                        board.numbers.forEach((numStr) => { if (drawNumbers.has(numStr))
                            matchCount++; });
                        if (matchCount === 10) {
                            const multiplier = Math.floor(board.cost / 10000);
                            totalJackpotWinners += (multiplier > 0 ? multiplier : 1);
                        }
                    }
                });
            });
        }
        const maxJackpotPool = 10000000000; // 10 Tỷ
        let jackpotPrizePerWinner = 1000010000; // 1 Tỷ + 10k
        if (totalJackpotWinners * 1000010000 > maxJackpotPool) {
            jackpotPrizePerWinner = Math.floor(maxJackpotPool / totalJackpotWinners);
        }
        const subGames = await Game_1.default.find({
            code: { $in: ['truot_loto', 'loto_cap', 'loto_235', 'bao_loto_2', 'xoso_3mien', 'lode'] }
        }).lean();
        const gameRatesMap = {};
        subGames.forEach(sg => {
            gameRatesMap[sg.code] = sg.payoutRates || {};
        });
        for (const order of orders) {
            try {
                let isWinner = false;
                let prizeAmount = 0;
                let allBoards = [];
                if (order.items && order.items.length > 0) {
                    allBoards = order.items.map(item => ({
                        numbers: item.numbers,
                        specialNumbers: item.specialNumbers,
                        cost: item.cost,
                        baseCost: item.baseCost,
                        playType: item.playType || order.playType
                    }));
                }
                else if (order.numbers && order.numbers.length > 0) {
                    allBoards = [{ numbers: order.numbers, cost: order.totalCost, playType: order.playType }];
                }
                // --- LOGIC DÒ VÉ BINGO 18 (111 - 666) ---
                if (game.code === 'bingo18' || game.code === 'bingo_18' || order.gameType === 'bingo18' || order.gameType === 'bingo_18') {
                    const bingoCalc = (0, bingo18Utils_1.calculateBingo18Prize)(order, draw.winningNumbers, game.payoutRates);
                    if (bingoCalc.isWinner) {
                        isWinner = true;
                        prizeAmount = bingoCalc.prizeAmount;
                    }
                }
                else if (game.code === 'keno' || game.code === 'bao_keno' || game.code === 'clln_keno') {
                    const isBaoKeno = order.gameType === 'bao_keno' || (order.playType && order.playType.includes('Bao'));
                    if (isBaoKeno) {
                        // BAO KENO LOGIC (Theo bảng tỷ lệ thưởng chuẩn)
                        const drawNumbers = new Set(draw.winningNumbers);
                        const BAO_KENO_RATES = {
                            2: 9, // Bậc 2: 1 ăn 9 -> 90.000đ
                            3: 30, // Bậc 3: 1 ăn 30 -> 300.000đ
                            4: 150, // Bậc 4: 1 ăn 150 -> 1.500.000đ
                            5: 350, // Bậc 5: 1 ăn 350 -> 3.500.000đ
                            6: 650, // Bậc 6: 1 ăn 650 -> 6.500.000đ
                            7: 950, // Bậc 7: 1 ăn 950 -> 9.500.000đ
                            8: 1950, // Bậc 8: 1 ăn 1950 -> 19.500.000đ
                            9: 2950, // Bậc 9: 1 ăn 2950 -> 29.500.000đ
                            10: 4500, // Bậc 10: 1 ăn 4500 -> 45.000.000đ
                        };
                        const combinationsCount = (n, k) => {
                            if (k < 0 || k > n)
                                return 0;
                            if (k === 0 || k === n)
                                return 1;
                            let res = 1;
                            for (let i = 1; i <= k; i++) {
                                res = (res * (n - i + 1)) / i;
                            }
                            return Math.round(res);
                        };
                        allBoards.forEach((board) => {
                            let matchCount = 0;
                            board.numbers.forEach((numStr) => {
                                if (drawNumbers.has(numStr))
                                    matchCount++;
                            });
                            // Lấy Bậc K từ playType (vd: "Bao 3 - Bậc 2") hoặc từ số lượng con nếu là vé xiên cũ
                            const match = (order.playType || '').match(/Bậc\s+(\d+)/i);
                            const baoBac = match ? parseInt(match[1], 10) : (board.numbers.length <= 10 ? board.numbers.length : 2);
                            const baoType = board.numbers.length;
                            if (matchCount >= baoBac) {
                                const winningPairsCount = combinationsCount(matchCount, baoBac);
                                const rate = BAO_KENO_RATES[baoBac] || 0;
                                const totalPairsInBet = combinationsCount(baoType, baoBac);
                                const baseCost = totalPairsInBet > 0 ? totalPairsInBet * 10000 : 10000;
                                const multiplierCount = Math.max(1, Math.round(board.cost / baseCost));
                                const boardPrize = winningPairsCount * (rate * 10000) * multiplierCount;
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                        });
                    }
                    else {
                        // Keno Cơ Bản & Chẵn Lẻ - Lớn Nhỏ
                        const drawNumbers = new Set(draw.winningNumbers);
                        let lonCount = 0, nhoCount = 0, chanCount = 0, leCount = 0;
                        draw.winningNumbers.forEach(n => {
                            const num = parseInt(n, 10);
                            if (num >= 41 && num <= 80)
                                lonCount++;
                            if (num >= 1 && num <= 40)
                                nhoCount++;
                            if (num % 2 === 0)
                                chanCount++;
                            if (num % 2 !== 0)
                                leCount++;
                        });
                        allBoards.forEach((board) => {
                            let matchCount = 0;
                            let boardPrize = 0;
                            const bac = board.numbers.length;
                            const numStr1 = board.numbers[0];
                            if (bac === 1 && isNaN(parseInt(numStr1, 10))) {
                                // Chẵn Lẻ - Lớn Nhỏ logic
                                const betType = numStr1;
                                if (betType === 'Lớn' && lonCount >= 13)
                                    boardPrize = (lonCount >= 15 ? 200000 : 40000);
                                else if (betType === 'Hòa LN' && lonCount === 10 && nhoCount === 10)
                                    boardPrize = 26000;
                                else if (betType === 'Nhỏ' && nhoCount >= 13)
                                    boardPrize = (nhoCount >= 15 ? 200000 : 40000);
                                else if (betType === 'Lớn 11-12' && (lonCount === 11 || lonCount === 12))
                                    boardPrize = 20000;
                                else if (betType === 'Nhỏ 11-12' && (nhoCount === 11 || nhoCount === 12))
                                    boardPrize = 20000;
                                else if (betType === 'Chẵn' && chanCount >= 13)
                                    boardPrize = (chanCount >= 15 ? 200000 : 40000);
                                else if (betType === 'Hòa CL' && chanCount === 10 && leCount === 10)
                                    boardPrize = 26000;
                                else if (betType === 'Lẻ' && leCount >= 13)
                                    boardPrize = (leCount >= 15 ? 200000 : 40000);
                                else if (betType === 'Chẵn 11-12' && (chanCount === 11 || chanCount === 12))
                                    boardPrize = 20000;
                                else if (betType === 'Lẻ 11-12' && (leCount === 11 || leCount === 12))
                                    boardPrize = 20000;
                            }
                            else {
                                // Keno Cơ Bản
                                board.numbers.forEach((numStr) => {
                                    if (drawNumbers.has(numStr))
                                        matchCount++;
                                });
                                if (bac === 1 && matchCount === 1)
                                    boardPrize = 30000;
                                else if (bac === 2 && matchCount === 2)
                                    boardPrize = 100000;
                                else if (bac === 3) {
                                    if (matchCount === 2)
                                        boardPrize = 30000;
                                    if (matchCount === 3)
                                        boardPrize = 200000;
                                }
                                else if (bac === 4) {
                                    if (matchCount === 2)
                                        boardPrize = 20000;
                                    if (matchCount === 3)
                                        boardPrize = 50000;
                                    if (matchCount === 4)
                                        boardPrize = 410000;
                                }
                                else if (bac === 5) {
                                    if (matchCount === 3)
                                        boardPrize = 20000;
                                    if (matchCount === 4)
                                        boardPrize = 160000;
                                    if (matchCount === 5)
                                        boardPrize = 4410000;
                                }
                                else if (bac === 6) {
                                    if (matchCount === 3)
                                        boardPrize = 20000;
                                    if (matchCount === 4)
                                        boardPrize = 50000;
                                    if (matchCount === 5)
                                        boardPrize = 460000;
                                    if (matchCount === 6)
                                        boardPrize = 12510000;
                                }
                                else if (bac === 7) {
                                    if (matchCount === 4)
                                        boardPrize = 30000;
                                    if (matchCount === 5)
                                        boardPrize = 110000;
                                    if (matchCount === 6)
                                        boardPrize = 1210000;
                                    if (matchCount === 7)
                                        boardPrize = 40010000;
                                }
                                else if (bac === 8) {
                                    if (matchCount === 0)
                                        boardPrize = 10000;
                                    if (matchCount === 5)
                                        boardPrize = 60000;
                                    if (matchCount === 6)
                                        boardPrize = 510000;
                                    if (matchCount === 7)
                                        boardPrize = 5010000;
                                    if (matchCount === 8)
                                        boardPrize = 200010000;
                                }
                                else if (bac === 9) {
                                    if (matchCount === 0)
                                        boardPrize = 10000;
                                    if (matchCount === 5)
                                        boardPrize = 20000;
                                    if (matchCount === 6)
                                        boardPrize = 160000;
                                    if (matchCount === 7)
                                        boardPrize = 1510000;
                                    if (matchCount === 8)
                                        boardPrize = 12010000;
                                    if (matchCount === 9)
                                        boardPrize = 800010000;
                                }
                                else if (bac === 10) {
                                    if (matchCount === 0)
                                        boardPrize = 10000;
                                    if (matchCount === 5)
                                        boardPrize = 20000;
                                    if (matchCount === 6)
                                        boardPrize = 30000;
                                    if (matchCount === 7)
                                        boardPrize = 50000;
                                    if (matchCount === 8)
                                        boardPrize = 1000000;
                                    if (matchCount === 9)
                                        boardPrize = 100010000;
                                    if (matchCount === 10)
                                        boardPrize = jackpotPrizePerWinner;
                                }
                            }
                            if (boardPrize > 0) {
                                isWinner = true;
                                const multiplier = Math.floor(board.cost / 10000);
                                prizeAmount += boardPrize * (multiplier > 0 ? multiplier : 1);
                            }
                        });
                    }
                }
                else if (game.type === 'vietlott' && game.code !== 'bingo18' && game.code !== 'bingo_18') {
                    if (game.code === 'max_3d' || game.code === 'max_3d_pro') {
                        const w = draw.winningNumbers;
                        if (w && w.length >= 20) {
                            const dacBiet = w.slice(0, 2);
                            const nhat = w.slice(2, 6);
                            const nhi = w.slice(6, 12);
                            const ba = w.slice(12, 20);
                            const otherPrizes = [...nhat, ...nhi, ...ba];
                            const allPrizes = [...dacBiet, ...otherPrizes];
                            const hasTwoMatches = (n1, n2, pool) => {
                                if (n1 === n2)
                                    return pool.filter(x => x === n1).length >= 2;
                                return pool.includes(n1) && pool.includes(n2);
                            };
                            allBoards.forEach((board) => {
                                let boardPrize = 0;
                                let num1 = '';
                                let num2 = null;
                                if (board.numbers.length === 2 && board.numbers[0].length === 3 && board.numbers[1].length === 3) {
                                    num1 = board.numbers[0];
                                    num2 = board.numbers[1];
                                }
                                else if (board.numbers.length === 1 && board.numbers[0].length === 3) {
                                    num1 = board.numbers[0];
                                }
                                else if (board.numbers.length === 1 && board.numbers[0].length === 6) {
                                    num1 = board.numbers[0].slice(0, 3);
                                    num2 = board.numbers[0].slice(3, 6);
                                }
                                else {
                                    num1 = board.numbers.slice(0, 3).join('');
                                    num2 = board.numbers.length >= 6 ? board.numbers.slice(3, 6).join('') : null;
                                }
                                const playType = board.playType || 'Max3D'; // Default
                                if (playType === 'Max3D') {
                                    boardPrize += dacBiet.filter(x => x === num1).length * 1000000;
                                    boardPrize += nhat.filter(x => x === num1).length * 350000;
                                    boardPrize += nhi.filter(x => x === num1).length * 210000;
                                    boardPrize += ba.filter(x => x === num1).length * 100000;
                                }
                                else if (playType === 'Max3D+') {
                                    if (num1 && num2) {
                                        if (hasTwoMatches(num1, num2, dacBiet))
                                            boardPrize = 1000000000;
                                        else if (hasTwoMatches(num1, num2, nhat))
                                            boardPrize = 40000000;
                                        else if (hasTwoMatches(num1, num2, nhi))
                                            boardPrize = 10000000;
                                        else if (hasTwoMatches(num1, num2, ba))
                                            boardPrize = 5000000;
                                        else if ((dacBiet.includes(num1) && otherPrizes.includes(num2)) || (dacBiet.includes(num2) && otherPrizes.includes(num1))) {
                                            boardPrize = 100000;
                                        }
                                        else if (hasTwoMatches(num1, num2, otherPrizes)) {
                                            boardPrize = 40000;
                                        }
                                        else if (otherPrizes.includes(num1) || otherPrizes.includes(num2)) {
                                            // Trúng 1 bộ thuộc Nhất, Nhì, Ba (bộ còn lại trật)
                                            boardPrize = 40000;
                                        }
                                    }
                                }
                                else if (playType === 'Max3D Pro') {
                                    if (num1 && num2) {
                                        // Max 3D Pro (Chọn 2 bộ 3 chữ số - bộ A và bộ B):
                                        // 1. Giải Đặc Biệt: Trúng đúng thứ tự 2 bộ số Đặc Biệt (2,000,000,000đ)
                                        if (num1 === dacBiet[0] && num2 === dacBiet[1])
                                            boardPrize = 2000000000;
                                        // 2. Giải Phụ Đặc Biệt: Trúng ngược thứ tự 2 bộ số Đặc Biệt (400,000,000đ)
                                        else if (num1 === dacBiet[1] && num2 === dacBiet[0])
                                            boardPrize = 400000000;
                                        // 3. Giải Nhất: Trúng cả 2 bộ số ở hạng Giải Nhất (30,000,000đ)
                                        else if (hasTwoMatches(num1, num2, nhat))
                                            boardPrize = 30000000;
                                        // 4. Giải Nhì: Trúng cả 2 bộ số ở hạng Giải Nhì (10,000,000đ)
                                        else if (hasTwoMatches(num1, num2, nhi))
                                            boardPrize = 10000000;
                                        // 5. Giải Ba: Trúng cả 2 bộ số ở hạng Giải Ba (4,000,000đ)
                                        else if (hasTwoMatches(num1, num2, ba))
                                            boardPrize = 4000000;
                                        // 6. Giải Tư: Trúng bất kỳ 2 bộ số trong 20 bộ số mở thưởng (1,000,000đ)
                                        else if (hasTwoMatches(num1, num2, allPrizes)) {
                                            boardPrize = 1000000;
                                        }
                                        // 7. Giải Năm: Trúng 1 bộ số ở Giải Đặc Biệt (100,000đ)
                                        else if (dacBiet.includes(num1) || dacBiet.includes(num2)) {
                                            boardPrize = 100000;
                                        }
                                        // 8. Giải Sáu: Trúng 1 bộ số thuộc Giải Nhất, Nhì hoặc Ba (40,000đ)
                                        else if (otherPrizes.includes(num1) || otherPrizes.includes(num2)) {
                                            boardPrize = 40000;
                                        }
                                    }
                                }
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    const multiplier = Math.floor(board.cost / 10000);
                                    prizeAmount += boardPrize * (multiplier > 0 ? multiplier : 1);
                                }
                            });
                        }
                    }
                    else if (game.code === 'max_4d') {
                        const w = (draw.winningNumbers || []).map((s) => String(s).trim().padStart(4, '0'));
                        if (w.length >= 6) {
                            const nhat = w[0];
                            const nhi = w.slice(1, 3);
                            const ba = w.slice(3, 6);
                            allBoards.forEach((board) => {
                                let boardPrize = 0;
                                const rawNums = Array.isArray(board.numbers) ? board.numbers : [board.numbers];
                                const numStr = rawNums.join('').replace(/\D/g, '').padStart(4, '0');
                                if (numStr.length === 4) {
                                    // 1. Giải Nhất: Trúng đúng 4 chữ số (15.000.000đ)
                                    if (numStr === nhat) {
                                        boardPrize = 15000000;
                                    }
                                    // 2. Giải Nhì: Trúng đúng 4 chữ số (6.500.000đ)
                                    else if (nhi.includes(numStr)) {
                                        boardPrize = 6500000;
                                    }
                                    // 3. Giải Ba: Trúng đúng 4 chữ số (3.000.000đ)
                                    else if (ba.includes(numStr)) {
                                        boardPrize = 3000000;
                                    }
                                    // 4. Khuyến khích 1: Khớp 3 chữ số cuối giải Nhất (1.000.000đ)
                                    else if (numStr.slice(-3) === nhat.slice(-3)) {
                                        boardPrize = 1000000;
                                    }
                                    // 5. Khuyến khích 2: Khớp 2 chữ số cuối giải Nhất (100.000đ)
                                    else if (numStr.slice(-2) === nhat.slice(-2)) {
                                        boardPrize = 100000;
                                    }
                                }
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    const multiplier = Math.floor((board.cost || 10000) / 10000);
                                    prizeAmount += boardPrize * (multiplier > 0 ? multiplier : 1);
                                }
                            });
                        }
                    }
                    else if (game.code === 'lotto_535' || game.code === 'lotto_570') {
                        const is570 = game.code === 'lotto_570';
                        const jackpotBase = is570 ? 6000000000 : 3000000000;
                        const jackpotPrize = (draw.jackpotAmount && draw.jackpotAmount > 0)
                            ? Math.max(draw.jackpotAmount, jackpotBase)
                            : jackpotBase;
                        // Bảng trả thưởng Lotto 5/35 & 5/70 theo đúng bảng Excel quy ước (ngoài các giải liệt kê = 0đ)
                        const LOTTO535_MAIN_BAO_PRIZES = {
                            4: { baseCost: 310000, hit4Sp: 5640000, hit1to3Sp: 100000 },
                            6: { baseCost: 60000, hit5Sp: 3025000000, hit5NoSp: 12600000, hit4Sp: 10500000, hit1to3Sp: 110000 },
                            7: { baseCost: 210000, hit5Sp: 3051000000, hit5NoSp: 12700000, hit4Sp: 10600000, hit1to3Sp: 120000 },
                            8: { baseCost: 560000, hit5Sp: 3078100000, hit5NoSp: 12800000, hit4Sp: 10700000, hit1to3Sp: 130000, hit0Sp: 10000 },
                            9: { baseCost: 1260000, hit5Sp: 3106450000, hit5NoSp: 12900000, hit4Sp: 10800000, hit1to3Sp: 140000, hit0Sp: 10000 },
                            10: { baseCost: 2520000, hit5Sp: 3136260000, hit5NoSp: 13000000, hit4Sp: 10900000, hit1to3Sp: 150000, hit0Sp: 10000 },
                            11: { baseCost: 4620000, hit5Sp: 3167810000, hit5NoSp: 13100000, hit4Sp: 11000000, hit1to3Sp: 160000, hit0Sp: 10000 },
                            12: { baseCost: 7920000, hit5Sp: 3201460000, hit5NoSp: 13200000, hit4Sp: 11100000, hit1to3Sp: 170000, hit0Sp: 10000 },
                            13: { baseCost: 12870000, hit5Sp: 3237660000, hit5NoSp: 13300000, hit4Sp: 11200000, hit1to3Sp: 180000, hit0Sp: 10000 },
                            14: { baseCost: 20020000, hit5Sp: 3276960000, hit5NoSp: 13400000, hit4Sp: 11300000, hit1to3Sp: 190000, hit0Sp: 10000 },
                            15: { baseCost: 30030000, hit5Sp: 3320020000, hit5NoSp: 13500000, hit4Sp: 11400000, hit1to3Sp: 200000, hit0Sp: 10000 },
                        };
                        const LOTTO570_MAIN_BAO_PRIZES = {
                            4: { baseCost: 310000, hit4Sp: 38000000, hit1to3Sp: 100000 },
                            6: { baseCost: 60000, hit5Sp: 6025000000, hit5NoSp: 12600000, hit4Sp: 10500000, hit1to3Sp: 110000 },
                            7: { baseCost: 210000, hit5Sp: 6051000000, hit5NoSp: 12700000, hit4Sp: 10600000, hit1to3Sp: 120000 },
                            8: { baseCost: 560000, hit5Sp: 6078100000, hit5NoSp: 12800000, hit4Sp: 10700000, hit1to3Sp: 130000, hit0Sp: 10000 },
                            9: { baseCost: 1260000, hit5Sp: 6106450000, hit5NoSp: 12900000, hit4Sp: 10800000, hit1to3Sp: 140000, hit0Sp: 10000 },
                            10: { baseCost: 2520000, hit5Sp: 6136260000, hit5NoSp: 13000000, hit4Sp: 10900000, hit1to3Sp: 150000, hit0Sp: 10000 },
                            11: { baseCost: 4620000, hit5Sp: 6167810000, hit5NoSp: 13100000, hit4Sp: 11000000, hit1to3Sp: 160000, hit0Sp: 10000 },
                            12: { baseCost: 7920000, hit5Sp: 6201460000, hit5NoSp: 13200000, hit4Sp: 11100000, hit1to3Sp: 170000, hit0Sp: 10000 },
                            13: { baseCost: 12870000, hit5Sp: 6237660000, hit5NoSp: 13300000, hit4Sp: 11200000, hit1to3Sp: 180000, hit0Sp: 10000 },
                            14: { baseCost: 20020000, hit5Sp: 6276960000, hit5NoSp: 13400000, hit4Sp: 11300000, hit1to3Sp: 190000, hit0Sp: 10000 },
                            15: { baseCost: 30030000, hit5Sp: 6320020000, hit5NoSp: 13500000, hit4Sp: 11400000, hit1to3Sp: 200000, hit0Sp: 10000 },
                        };
                        const LOTTO535_SPECIAL_BAO_PRIZES = {
                            2: { hit5NoSp: 20000000, hit4Sp: 10000000, hit4NoSp: 1000000, hit1to3Sp: 200000, hit0Sp: 20000 },
                            3: { hit5NoSp: 30000000, hit4Sp: 15000000, hit4NoSp: 1500000, hit1to3Sp: 300000, hit0Sp: 30000 },
                            4: { hit5NoSp: 45000000, hit4Sp: 22500000, hit4NoSp: 2250000, hit1to3Sp: 450000, hit0Sp: 45000 },
                            5: { hit5NoSp: 67500000, hit4Sp: 33750000, hit4NoSp: 3375000, hit1to3Sp: 675000, hit0Sp: 67500 },
                            6: { hit5NoSp: 101250000, hit4Sp: 50625000, hit4NoSp: 5062500, hit1to3Sp: 1012500, hit0Sp: 101250 },
                            7: { hit5NoSp: 151875000, hit4Sp: 75937500, hit4NoSp: 7593750, hit1to3Sp: 1518750, hit0Sp: 151875 },
                            8: { hit5NoSp: 227812500, hit4Sp: 113906250, hit4NoSp: 11390625, hit1to3Sp: 2278125, hit0Sp: 227813 },
                            9: { hit5NoSp: 341718750, hit4Sp: 170859375, hit4NoSp: 17085938, hit1to3Sp: 3417188, hit0Sp: 341719 },
                            10: { hit5NoSp: 512578125, hit4Sp: 256289063, hit4NoSp: 25628906, hit1to3Sp: 5125781, hit0Sp: 512578 },
                            11: { hit5NoSp: 768867188, hit4Sp: 384433594, hit4NoSp: 38443359, hit1to3Sp: 7688672, hit0Sp: 768867 },
                            12: { hit5NoSp: 1153300781, hit4Sp: 576650391, hit4NoSp: 57665039, hit1to3Sp: 11533008, hit0Sp: 1153301 },
                        };
                        const LOTTO570_SPECIAL_BAO_PRIZES = {
                            2: { hit5NoSp: 20000000, hit4Sp: 20000000, hit4NoSp: 18000000, hit1to3Sp: 18000000, hit0Sp: 20000 },
                            3: { hit5NoSp: 30000000, hit4Sp: 30000000, hit4NoSp: 27000000, hit1to3Sp: 27000000, hit0Sp: 30000 },
                            4: { hit5NoSp: 45000000, hit4Sp: 45000000, hit4NoSp: 40500000, hit1to3Sp: 40500000, hit0Sp: 45000 },
                            5: { hit5NoSp: 67500000, hit4Sp: 67500000, hit4NoSp: 60750000, hit1to3Sp: 60750000, hit0Sp: 67500 },
                            6: { hit5NoSp: 101250000, hit4Sp: 101250000, hit4NoSp: 91125000, hit1to3Sp: 91125000, hit0Sp: 101250 },
                            7: { hit5NoSp: 151875000, hit4Sp: 151875000, hit4NoSp: 136687500, hit1to3Sp: 136687500, hit0Sp: 151875 },
                            8: { hit5NoSp: 227812500, hit4Sp: 227812500, hit4NoSp: 205031250, hit1to3Sp: 205031250, hit0Sp: 227813 },
                            9: { hit5NoSp: 341718750, hit4Sp: 341718750, hit4NoSp: 307546875, hit1to3Sp: 307546875, hit0Sp: 341719 },
                            10: { hit5NoSp: 512578125, hit4Sp: 512578125, hit4NoSp: 461320313, hit1to3Sp: 461320313, hit0Sp: 512578 },
                            11: { hit5NoSp: 768867188, hit4Sp: 768867188, hit4NoSp: 691980469, hit1to3Sp: 691980469, hit0Sp: 768867 },
                            12: { hit5NoSp: 1153300781, hit4Sp: 1153300781, hit4NoSp: 1037970703, hit1to3Sp: 1037970703, hit0Sp: 1153301 },
                        };
                        const mainBaoTable = is570 ? LOTTO570_MAIN_BAO_PRIZES : LOTTO535_MAIN_BAO_PRIZES;
                        const specialBaoTable = is570 ? LOTTO570_SPECIAL_BAO_PRIZES : LOTTO535_SPECIAL_BAO_PRIZES;
                        // Phân biệt rõ ràng 5 số thường (drawMain) và 1 số đặc biệt (drawSpecial)
                        let drawMain = [];
                        let drawSpecial = '';
                        // 1. Ưu tiên lấy từ draw.specialNumbers nếu có
                        if (draw.specialNumbers && draw.specialNumbers.length > 0) {
                            drawSpecial = String(draw.specialNumbers[0]).trim().padStart(2, '0');
                        }
                        // 2. Làm sạch các số từ winningNumbers (loại bỏ ký tự phân cách như '|', '+', chỉ giữ số)
                        const cleanW = (draw.winningNumbers || [])
                            .map((n) => String(n).trim())
                            .filter((n) => /^\d+$/.test(n))
                            .map((n) => n.padStart(2, '0'));
                        if (cleanW.length >= 6) {
                            drawMain = cleanW.slice(0, 5);
                            if (!drawSpecial)
                                drawSpecial = cleanW[5];
                        }
                        else if (cleanW.length === 5 && drawSpecial) {
                            drawMain = cleanW;
                        }
                        if (drawMain.length === 5 && drawSpecial) {
                            const drawMainSet = new Set(drawMain);
                            allBoards.forEach((board) => {
                                let boardPrize = 0;
                                let mainPool = Array.from(new Set((board.numbers || [])
                                    .map((n) => String(n).trim())
                                    .filter((n) => /^\d+$/.test(n))
                                    .map((n) => n.padStart(2, '0'))));
                                let specialPool = Array.from(new Set((board.specialNumbers || [])
                                    .map((n) => String(n).trim())
                                    .filter((n) => /^\d+$/.test(n))
                                    .map((n) => n.padStart(2, '0'))));
                                const pTypeLotto = String(board.playType || order.playType || '').toLowerCase();
                                // Nếu người chơi gửi 6 số trong mainPool (dạng Cơ bản cũ) và specialPool rỗng, tách số thứ 6 làm số đặc biệt
                                if (specialPool.length === 0 && mainPool.length === 6 && !pTypeLotto.includes('bao')) {
                                    specialPool = [mainPool[5]];
                                    mainPool = mainPool.slice(0, 5);
                                }
                                const matchCount = mainPool.filter((n) => drawMainSet.has(n)).length;
                                const hasSpecial = specialPool.some((s) => s === drawSpecial);
                                let baseBoardCost = 10000;
                                if (mainPool.length === 5 && specialPool.length >= 2) {
                                    // Bao số ĐB (Bao 2 -> Bao 12)
                                    const rule = specialBaoTable[specialPool.length];
                                    baseBoardCost = specialPool.length * 10000;
                                    if (rule) {
                                        if (matchCount === 5 && hasSpecial)
                                            boardPrize = jackpotPrize;
                                        else if (matchCount === 5 && !hasSpecial)
                                            boardPrize = rule.hit5NoSp;
                                        else if (matchCount === 4 && hasSpecial)
                                            boardPrize = rule.hit4Sp;
                                        else if (matchCount === 4 && !hasSpecial)
                                            boardPrize = rule.hit4NoSp;
                                        else if (matchCount >= 1 && matchCount <= 3 && hasSpecial)
                                            boardPrize = rule.hit1to3Sp;
                                        else if (matchCount === 0 && hasSpecial)
                                            boardPrize = rule.hit0Sp;
                                    }
                                }
                                else if (mainPool.length === 4 || (mainPool.length >= 6 && mainPool.length <= 15)) {
                                    // Bao số chính (Bao 4, Bao 6 -> Bao 15)
                                    const rule = mainBaoTable[mainPool.length];
                                    if (rule) {
                                        baseBoardCost = rule.baseCost;
                                        const jackpotExtra = Math.max(0, jackpotPrize - jackpotBase);
                                        if (matchCount === 5 && hasSpecial && rule.hit5Sp)
                                            boardPrize = rule.hit5Sp + jackpotExtra;
                                        else if (matchCount === 5 && !hasSpecial && rule.hit5NoSp)
                                            boardPrize = rule.hit5NoSp;
                                        else if (matchCount === 4 && hasSpecial)
                                            boardPrize = rule.hit4Sp;
                                        else if (matchCount >= 1 && matchCount <= 3 && hasSpecial)
                                            boardPrize = rule.hit1to3Sp;
                                        else if (matchCount === 0 && hasSpecial && rule.hit0Sp)
                                            boardPrize = rule.hit0Sp;
                                    }
                                }
                                else if (mainPool.length === 5) {
                                    // Cơ bản (5 số chính + 1 số ĐB)
                                    baseBoardCost = 10000;
                                    if (is570) {
                                        if (matchCount === 5 && hasSpecial)
                                            boardPrize = jackpotPrize;
                                        else if (matchCount === 5 && !hasSpecial)
                                            boardPrize = 10000000;
                                        else if (matchCount === 4 && hasSpecial)
                                            boardPrize = 10000000;
                                        else if (matchCount === 4 && !hasSpecial)
                                            boardPrize = 9000000;
                                        else if (matchCount === 3 && hasSpecial)
                                            boardPrize = 9000000;
                                        else if (matchCount === 3 && !hasSpecial)
                                            boardPrize = 5000000;
                                        else if (matchCount === 2 && hasSpecial)
                                            boardPrize = 5000000;
                                        else if (matchCount === 1 && hasSpecial)
                                            boardPrize = 1000000;
                                        else if (matchCount === 0 && hasSpecial)
                                            boardPrize = 100000;
                                        else if (matchCount === 1 && !hasSpecial)
                                            boardPrize = 10000;
                                    }
                                    else {
                                        if (matchCount === 5 && hasSpecial)
                                            boardPrize = jackpotPrize;
                                        else if (matchCount === 5 && !hasSpecial)
                                            boardPrize = 10000000;
                                        else if (matchCount === 4 && hasSpecial)
                                            boardPrize = 5000000;
                                        else if (matchCount === 4 && !hasSpecial)
                                            boardPrize = 500000;
                                        else if (matchCount === 3 && hasSpecial)
                                            boardPrize = 100000;
                                        else if (matchCount === 3 && !hasSpecial)
                                            boardPrize = 30000;
                                        else if (matchCount >= 0 && matchCount <= 2 && hasSpecial)
                                            boardPrize = 10000;
                                    }
                                }
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    const multiplier = Math.max(1, Math.round((board.cost || baseBoardCost) / baseBoardCost));
                                    prizeAmount += boardPrize * multiplier;
                                }
                            });
                        }
                    }
                    else {
                        const isMega = game.code === 'mega_645';
                        const isPower = game.code === 'power_655';
                        const specialNumber = (draw.specialNumbers && draw.specialNumbers.length > 0)
                            ? String(draw.specialNumbers[0]).trim().padStart(2, '0')
                            : (draw.winningNumbers.length > 6 ? String(draw.winningNumbers[6]).trim().padStart(2, '0') : null);
                        const drawMain6 = draw.winningNumbers.slice(0, 6).map((n) => String(n).trim().padStart(2, '0'));
                        allBoards.forEach((board) => {
                            let boardPrize = 0;
                            const mainPool = (board.numbers || []).map(n => String(n).trim().padStart(2, '0'));
                            let subCombos = [];
                            if (mainPool.length === 5) {
                                // Bao 5: Chọn 5 số, kết hợp với các số còn lại (1..45 với Mega, 1..55 với Power)
                                const maxNum = isMega ? 45 : 55;
                                for (let i = 1; i <= maxNum; i++) {
                                    const s = String(i).padStart(2, '0');
                                    if (!mainPool.includes(s)) {
                                        subCombos.push([...mainPool, s]);
                                    }
                                }
                            }
                            else if (mainPool.length >= 6) {
                                subCombos = getCombinationsList(mainPool, 6);
                            }
                            const totalCombos = Math.max(1, subCombos.length);
                            const multiplier = Math.max(1, Math.round((board.cost || 10000) / totalCombos / 10000));
                            // Đánh giá xem trên toàn bộ tập số của board này có trúng đủ 6 số chính không (Jackpot 1)
                            const boardMainMatches = mainPool.filter(n => drawMain6.includes(n)).length;
                            const boardHasJackpot1 = isPower && (boardMainMatches >= 6);
                            subCombos.forEach((combo) => {
                                let matchCount = 0;
                                let hasSpecial = false;
                                combo.forEach((numStr) => {
                                    if (drawMain6.includes(numStr))
                                        matchCount++;
                                    else if (specialNumber && numStr === specialNumber)
                                        hasSpecial = true;
                                });
                                let singlePrize = 0;
                                if (isMega) {
                                    if (matchCount === 3)
                                        singlePrize = 30000;
                                    else if (matchCount === 4)
                                        singlePrize = 300000;
                                    else if (matchCount === 5)
                                        singlePrize = 10000000;
                                    else if (matchCount >= 6)
                                        singlePrize = 800000000; // Jackpot
                                }
                                else if (isPower) {
                                    if (matchCount === 3)
                                        singlePrize = 50000; // Giải Ba: 50.000đ
                                    else if (matchCount === 4)
                                        singlePrize = 500000; // Giải Nhì: 500.000đ
                                    else if (matchCount === 5 && !hasSpecial)
                                        singlePrize = 40000000; // Giải Nhất: 40.000.000đ
                                    else if (matchCount === 5 && hasSpecial) {
                                        // Nếu trong vé Bao đã có combo ăn Jackpot 1 thì các combo 5 số + đặc biệt được tính là Giải Nhất (40tr)
                                        singlePrize = boardHasJackpot1 ? 40000000 : 1500000000; // Jackpot 2: 1.5 Tỷ
                                    }
                                    else if (matchCount === 6) {
                                        singlePrize = 2000000000; // Jackpot 1: 2 Tỷ
                                    }
                                }
                                else {
                                    if (matchCount >= 3)
                                        singlePrize = 100000;
                                }
                                boardPrize += singlePrize;
                            });
                            if (boardPrize > 0) {
                                isWinner = true;
                                prizeAmount += boardPrize * multiplier;
                            }
                        });
                    }
                }
                else if (['loto_235', 'loto_cap', 'truot_loto', 'bao_loto_2'].includes(order.gameType) || ['loto_235', 'loto_cap', 'truot_loto', 'bao_loto_2'].includes(game.code)) {
                    const w = draw.winningNumbers;
                    if (w && w.length >= 9) {
                        const w2 = w.map(n => String(n || '').trim().padStart(2, '0').slice(-2)); // Get last 2 digits of all winning numbers
                        const w2Set = new Set(w2);
                        allBoards.forEach((board) => {
                            let ticketPrize = 0;
                            const multiplier = Math.floor(board.cost / 10000);
                            if (order.gameType === 'truot_loto' || game.code === 'truot_loto') {
                                // Người chơi thắng khi TẤT CẢ các cặp số đã chọn KHÔNG xuất hiện trong bảng kết quả (w2)
                                const flatNums = (board.numbers || [])
                                    .flatMap((s) => String(s).split(/[&,;\s-]+/))
                                    .map((s) => s.trim().padStart(2, '0'))
                                    .filter((s) => /^\d{2}$/.test(s));
                                const pType = (board.playType || order.playType || '').toLowerCase();
                                const isGenericTruot = pType.includes('4') && pType.includes('8') && pType.includes('10');
                                let reqCount = 4;
                                if (!isGenericTruot && (pType.includes('10') && !pType.includes('4') && !pType.includes('8'))) {
                                    reqCount = 10;
                                }
                                else if (!isGenericTruot && (pType.includes('8') && !pType.includes('4') && !pType.includes('10'))) {
                                    reqCount = 8;
                                }
                                else if (!isGenericTruot && (pType.includes('4') && !pType.includes('8') && !pType.includes('10'))) {
                                    reqCount = 4;
                                }
                                else {
                                    if (flatNums.length >= 10)
                                        reqCount = 10;
                                    else if (flatNums.length >= 8)
                                        reqCount = 8;
                                    else
                                        reqCount = 4;
                                }
                                let defaultRate = 2.3;
                                if (reqCount === 10)
                                    defaultRate = 12;
                                else if (reqCount === 8)
                                    defaultRate = 8;
                                else
                                    defaultRate = 2.3;
                                const rateKey = reqCount === 10 ? 'Trượt 10' : reqCount === 8 ? 'Trượt 8' : 'Trượt 4';
                                const effectiveRates = (order.gameType && gameRatesMap[order.gameType]) || game.payoutRates || {};
                                const rate = (effectiveRates[rateKey] || effectiveRates[rateKey.toLowerCase()]) ?? defaultRate;
                                const combos = (0, exports.extractCombos)(board.numbers || [], reqCount);
                                const comboCount = Math.max(1, combos.length);
                                const betPerCombo = (board.baseCost && board.baseCost > 0)
                                    ? board.baseCost
                                    : Math.max(1000, Math.round((board.cost || 10000) / comboCount));
                                combos.forEach((combo) => {
                                    if (combo.length >= reqCount && combo.every((num) => !w2Set.has(num))) {
                                        ticketPrize += Math.round(betPerCombo * rate);
                                    }
                                });
                            }
                            else if (order.gameType === 'loto_cap' || game.code === 'loto_cap') {
                                // Người chơi thắng khi TẤT CẢ các cặp số trong bộ số ĐỀU xuất hiện trong bảng kết quả (w2)
                                const flatNums = (board.numbers || [])
                                    .flatMap((s) => String(s).split(/[&,;\s-]+/))
                                    .map((s) => s.trim().padStart(2, '0'))
                                    .filter((s) => /^\d{2}$/.test(s));
                                const pType = (board.playType || order.playType || '').toLowerCase();
                                const isGenericCap = pType.includes('2') && pType.includes('3') && pType.includes('4');
                                let reqCount = 2;
                                if (!isGenericCap && (pType.includes('4 cặp') || pType.includes('4 cap') || (pType.includes('4') && !pType.includes('2') && !pType.includes('3')))) {
                                    reqCount = 4;
                                }
                                else if (!isGenericCap && (pType.includes('3 cặp') || pType.includes('3 cap') || (pType.includes('3') && !pType.includes('2') && !pType.includes('4')))) {
                                    reqCount = 3;
                                }
                                else if (!isGenericCap && (pType.includes('2 cặp') || pType.includes('2 cap') || (pType.includes('2') && !pType.includes('3') && !pType.includes('4')))) {
                                    reqCount = 2;
                                }
                                else {
                                    if (flatNums.length >= 4)
                                        reqCount = 4;
                                    else if (flatNums.length === 3)
                                        reqCount = 3;
                                    else
                                        reqCount = 2;
                                }
                                let defaultRate = 15;
                                if (reqCount === 4)
                                    defaultRate = 170;
                                else if (reqCount === 3)
                                    defaultRate = 65;
                                else
                                    defaultRate = 15;
                                const rateKey = reqCount === 4 ? 'Lô tô 4 cặp' : reqCount === 3 ? 'Lô tô 3 cặp' : 'Lô tô 2 cặp';
                                const effectiveRates = (order.gameType && gameRatesMap[order.gameType]) || game.payoutRates || {};
                                const rate = (effectiveRates[rateKey] || effectiveRates[rateKey.toLowerCase()]) ?? defaultRate;
                                const combos = (0, exports.extractCombos)(board.numbers || [], reqCount);
                                const comboCount = Math.max(1, combos.length);
                                const betPerCombo = (board.baseCost && board.baseCost > 0)
                                    ? board.baseCost
                                    : Math.max(1000, Math.round((board.cost || 10000) / comboCount));
                                combos.forEach((combo) => {
                                    if (combo.length >= reqCount && combo.every((num) => w2Set.has(num))) {
                                        ticketPrize += Math.round(betPerCombo * rate);
                                    }
                                });
                            }
                            else {
                                // loto_235 hoặc các game con của điện toán loto
                                const numCount = (board.numbers || []).length;
                                const betPerNum = (board.baseCost && board.baseCost > 0)
                                    ? board.baseCost
                                    : Math.max(1000, Math.round((board.cost || 10000) / Math.max(1, numCount)));
                                const pTypeLower = (board.playType || order.playType || '').toLowerCase();
                                board.numbers.forEach((ticketStr) => {
                                    let singlePrize = 0;
                                    if (order.gameType === 'loto_235' || order.gameType?.includes('loto') || game.code === 'loto_235' || game.code.includes('loto')) {
                                        const numLen = ticketStr.length;
                                        if (order.gameType === 'bao_loto_2' || game.code === 'bao_loto_2' || pTypeLower.includes('bao lô tô 2')) {
                                            // Bao Lô Tô 2 Số (27 giải MB): tính theo tiền cược 1 con (cost / 27 / numCount), tỉ lệ chuẩn 99.9
                                            const baoLoto2Rates = gameRatesMap['bao_loto_2'] || game.payoutRates || {};
                                            const rawRate = baoLoto2Rates['Bao 2 số'] || baoLoto2Rates['bao_2'] || baoLoto2Rates['Bao lô tô 2 số'];
                                            const parsedRate = rawRate ? Number(rawRate) : 99.9;
                                            const rate = parsedRate === 99 ? 99.9 : parsedRate;
                                            const inferredUnit = Math.max(100, Math.round((board.cost || 27000) / (27 * Math.max(1, numCount))));
                                            const unitBet = (board.baseCost && board.baseCost > 0 && board.baseCost <= inferredUnit + 1)
                                                ? board.baseCost
                                                : inferredUnit;
                                            const cleanTicket = String(ticketStr || '').trim().padStart(2, '0').slice(-2);
                                            for (let i = 0; i < w.length; i++) {
                                                const winLast2 = String(w[i] || '').trim().padStart(2, '0').slice(-2);
                                                if (winLast2 === cleanTicket) {
                                                    singlePrize += Math.round(unitBet * rate);
                                                }
                                            }
                                        }
                                        else if (pTypeLower.includes('bao 2 số') || pTypeLower.includes('bao 2 so')) {
                                            // Tab Bao 2 số trong Lô tô 2,3,5: Trúng 2 số cuối của 27 giải (x2.7 theo tổng tiền)
                                            const cleanTicket = String(ticketStr || '').trim().padStart(2, '0').slice(-2);
                                            for (let i = 0; i < w.length; i++) {
                                                const winLast2 = String(w[i] || '').trim().padStart(2, '0').slice(-2);
                                                if (winLast2 === cleanTicket) {
                                                    singlePrize += Math.round(betPerNum * 2.7);
                                                }
                                            }
                                        }
                                        else if (pTypeLower.includes('5 số') || pTypeLower.includes('5 so') || numLen === 5) {
                                            // Lô tô 5 số (27 giải MB):
                                            // - ĐB (w[0]) hoặc Giải Nhất (w[1]): trùng 5 số -> x90,000
                                            // - Giải Nhì (w[2..3]) & Giải Ba (w[4..9]): trùng 5 số -> x10
                                            // - Giải Tư & Năm (w[10..19]): trùng 4 số cuối -> x10
                                            // - Giải Sáu (w[20..22]): trùng 3 số cuối -> x10
                                            // - Giải Bảy (w[23..26]): trùng 2 số cuối -> x10
                                            const target5 = String(ticketStr || '').trim().padStart(5, '0').slice(-5);
                                            const wClean = w.map((x) => String(x || '').trim());
                                            for (const idx of [0, 1]) {
                                                if (wClean[idx] && wClean[idx].padStart(5, '0').slice(-5) === target5) {
                                                    singlePrize += betPerNum * 90000;
                                                }
                                            }
                                            for (let i = 2; i <= 9 && i < wClean.length; i++) {
                                                if (wClean[i] && wClean[i].padStart(5, '0').slice(-5) === target5) {
                                                    singlePrize += betPerNum * 10;
                                                }
                                            }
                                            const target4 = target5.slice(-4);
                                            for (let i = 10; i <= 19 && i < wClean.length; i++) {
                                                if (wClean[i] && wClean[i].padStart(4, '0').slice(-4) === target4) {
                                                    singlePrize += betPerNum * 10;
                                                }
                                            }
                                            const target3 = target5.slice(-3);
                                            for (let i = 20; i <= 22 && i < wClean.length; i++) {
                                                if (wClean[i] && wClean[i].padStart(3, '0').slice(-3) === target3) {
                                                    singlePrize += betPerNum * 10;
                                                }
                                            }
                                            const target2 = target5.slice(-2);
                                            for (let i = 23; i <= 26 && i < wClean.length; i++) {
                                                if (wClean[i] && wClean[i].padStart(2, '0').slice(-2) === target2) {
                                                    singlePrize += betPerNum * 10;
                                                }
                                            }
                                        }
                                        else {
                                            // Lô tô 2 / 3 / 4 số (4 cửa: cuối ĐB, đầu ĐB, cuối Giải Nhất, đầu Giải Nhất)
                                            const digitCfg = (pTypeLower.includes('2 số') || pTypeLower.includes('2 so') || numLen === 2) && numLen === 2 ? { d: 2, tailDbRate: 90 }
                                                : (pTypeLower.includes('3 số') || pTypeLower.includes('3 so') || numLen === 3) && numLen === 3 ? { d: 3, tailDbRate: 900 }
                                                    : (pTypeLower.includes('4 số') || pTypeLower.includes('4 so') || numLen === 4) && numLen === 4 ? { d: 4, tailDbRate: 9000 }
                                                        : null;
                                            if (digitCfg) {
                                                const { d, tailDbRate } = digitCfg;
                                                const target = String(ticketStr || '').trim().padStart(d, '0').slice(-d);
                                                const specialStr = String(w[0] || '').trim();
                                                const g1Str = String(w[1] || '').trim();
                                                if (specialStr.length >= 5) {
                                                    if (specialStr.slice(-d) === target)
                                                        singlePrize += betPerNum * tailDbRate;
                                                    if (specialStr.slice(0, d) === target)
                                                        singlePrize += betPerNum * 10;
                                                }
                                                if (g1Str.length >= 5) {
                                                    if (g1Str.slice(-d) === target)
                                                        singlePrize += betPerNum * 10;
                                                    if (g1Str.slice(0, d) === target)
                                                        singlePrize += betPerNum * 10;
                                                }
                                            }
                                        }
                                    }
                                    else {
                                        if (w2.includes(ticketStr))
                                            singlePrize = 10000;
                                    }
                                    ticketPrize += singlePrize;
                                });
                            }
                            if (ticketPrize > 0) {
                                isWinner = true;
                                prizeAmount += (order.gameType === 'loto_235' || order.gameType?.includes('loto') || game.code === 'loto_235' || game.code.includes('loto')) ? ticketPrize : ticketPrize * (multiplier > 0 ? multiplier : 1);
                            }
                        });
                    }
                }
                else if (game.type === 'kienthiet' || game.type === 'lode') {
                    const w = draw.winningNumbers;
                    if (w && w.length >= 9) {
                        allBoards.forEach((board) => {
                            const currentPlayType = (board.playType || order.playType || '').trim();
                            // Chuẩn hóa tên loại cược (bỏ các chú thích trong ngoặc như "(Miền Bắc)", "(An Giang)")
                            const cleanPlayType = currentPlayType.replace(/\s*\(.*?\)\s*/g, '').trim();
                            const pTypeLower = cleanPlayType.toLowerCase();
                            const isMB = game.code === 'MB' ||
                                (order.gameType && order.gameType.toUpperCase() === 'MB') ||
                                (order.provinceName && /miền bắc|hà nội|mb/i.test(order.provinceName));
                            const getLodeMultiplier = (pType) => {
                                const p = pType.toLowerCase();
                                if (p.includes('1k'))
                                    return 1;
                                if (p.includes('lô 2 số đầu') || p.includes('lo 2 so dau') || p.includes('lô 2 đầu số') || p.includes('lo 2 dau so'))
                                    return isMB ? 27 : 18;
                                if (p.includes('lô 2 số') || p.includes('lo 2 so'))
                                    return isMB ? 27 : 18;
                                if (p.includes('lô giải 3') || p.includes('lo giai 3') || p.includes('lô giải 5') || p.includes('lo giai 5'))
                                    return 6;
                                if (p.includes('lô giải 4') || p.includes('lo giai 4'))
                                    return 7;
                                if (p.includes('lô giải 6') || p.includes('lo giai 6'))
                                    return 3;
                                if (p.includes('lô 3 số') || p.includes('lo 3 so'))
                                    return isMB ? 23 : 17;
                                if (p.includes('lô 4 số') || p.includes('lo 4 so'))
                                    return isMB ? 20 : 16;
                                if (p.includes('đề đầu đuôi') || p.includes('de dau duoi'))
                                    return isMB ? 5 : 2;
                                if ((p.includes('đề đầu') || p.includes('de dau') || p.includes('đề đuôi') || p.includes('de duoi')) && !p.includes('đb') && !p.includes('db') && !p.includes('giải 1') && !p.includes('giai 1') && !p.includes('g1'))
                                    return 10;
                                if (p.includes('đề giải 7') || p.includes('de giai 7'))
                                    return 4;
                                if (p.includes('3 càng giải 6') || p.includes('3 cang giai 6'))
                                    return 3;
                                if (p.includes('3 càng đầu đuôi') || p.includes('3 cang dau duoi'))
                                    return isMB ? 4 : 2;
                                return 1;
                            };
                            const mult = getLodeMultiplier(cleanPlayType);
                            const numCount = board.numbers && board.numbers.length > 0 ? board.numbers.length : 1;
                            const baseCost = (board.baseCost && board.baseCost > 0)
                                ? board.baseCost
                                : Math.max(1000, Math.round(board.cost / numCount / mult));
                            const betPerNum = baseCost;
                            const allLast2 = w.map((n) => String(n || '').trim().padStart(2, '0').slice(-2));
                            const allFirst2 = w.map((n) => String(n || '').trim().padStart(2, '0').slice(0, 2));
                            const allLast3 = w.filter((n) => (n || '').length >= 3).map((n) => String(n).trim().slice(-3));
                            const allLast4 = w.filter((n) => (n || '').length >= 4).map((n) => String(n).trim().slice(-4));
                            const allLast2Set = new Set(allLast2);
                            const specialLast2 = (w[0] || '').slice(-2);
                            const specialFirst2 = (w[0] || '').slice(0, 2);
                            const specialLast3 = (w[0] || '').slice(-3);
                            const specialFirst3 = (w[0] || '').slice(0, 3);
                            const specialLast4 = (w[0] || '').slice(-4);
                            const specialFirst4 = (w[0] || '').slice(0, 4);
                            const g1Last2 = (w[1] || '').slice(-2);
                            const g1First2 = (w[1] || '').slice(0, 2);
                            const g1Last3 = (w[1] || '').slice(-3);
                            const g1First3 = (w[1] || '').slice(0, 3);
                            const g1Last4 = (w[1] || '').slice(-4);
                            const g1First4 = (w[1] || '').slice(0, 4);
                            const isPermutation = (a, b) => {
                                if (a.length !== b.length)
                                    return false;
                                return a.split('').sort().join('') === b.split('').sort().join('');
                            };
                            let g3Pool = [];
                            let g4Pool = [];
                            let g5Pool = [];
                            let g6Pool = [];
                            let g7Pool = [];
                            let g8Pool = [];
                            if (isMB) {
                                if (w.length >= 27) {
                                    g3Pool = [w[4], w[5], w[6], w[7], w[8], w[9]];
                                    g4Pool = [w[10], w[11], w[12], w[13]];
                                    g5Pool = [w[14], w[15], w[16], w[17], w[18], w[19]];
                                    g6Pool = [w[20], w[21], w[22]];
                                    g7Pool = [w[23], w[24], w[25], w[26]];
                                }
                                else if (w.length >= 9) {
                                    g3Pool = [w[3]];
                                    g4Pool = [w[4]];
                                    g5Pool = [w[5]];
                                    g6Pool = [w[6]];
                                    g7Pool = [w[7]];
                                }
                            }
                            else {
                                if (w.length >= 18) {
                                    g3Pool = [w[3], w[4]];
                                    g4Pool = [w[5], w[6], w[7], w[8], w[9], w[10], w[11]];
                                    g5Pool = [w[12]];
                                    g6Pool = [w[13], w[14], w[15]];
                                    g7Pool = [w[16]];
                                    g8Pool = [w[17]];
                                }
                                else if (w.length >= 9) {
                                    g3Pool = [w[3]];
                                    g4Pool = [w[4]];
                                    g5Pool = [w[5]];
                                    g6Pool = [w[6]];
                                    g7Pool = [w[7]];
                                    g8Pool = [w[8]];
                                }
                            }
                            // 1. Xiên ĐB (Tỉ lệ 4.8)
                            if (pTypeLower === 'xiên đb' || pTypeLower === 'xien db') {
                                const rate = (game.payoutRates && (game.payoutRates['Xiên ĐB'] || game.payoutRates['xien_db'])) ?? 4.8;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (specialLast2.includes(numStr)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2. Xiên G1 / Xiên giải 1 (Tỉ lệ 4.8)
                            else if (pTypeLower === 'xiên g1' || pTypeLower === 'xien g1' || pTypeLower === 'xiên giải 1' || pTypeLower === 'xien giai 1') {
                                const rate = (game.payoutRates && (game.payoutRates['Xiên G1'] || game.payoutRates['Xiên giải 1'] || game.payoutRates['xien_g1'])) ?? 4.8;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (g1Last2.includes(numStr)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.1. Xiên 3 ĐB (Tỉ lệ 3.2)
                            else if (pTypeLower === 'xiên 3 đb' || pTypeLower === 'xien 3 db' || pTypeLower === 'xiên 3 càng đb' || pTypeLower === 'xien 3 cang db') {
                                const rate = (game.payoutRates && (game.payoutRates['Xiên 3 ĐB'] || game.payoutRates['Xiên 3 càng ĐB'] || game.payoutRates['xien_3cang_db'])) ?? 3.2;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (specialLast3.includes(numStr)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.2. Xiên 3 G1 (Tỉ lệ 3.2)
                            else if (pTypeLower === 'xiên 3 g1' || pTypeLower === 'xien 3 g1' || pTypeLower === 'xiên 3 càng g1' || pTypeLower === 'xiên 3 càng giải 1' || pTypeLower === 'xien 3 cang g1' || pTypeLower === 'xien 3 cang giai 1') {
                                const rate = (game.payoutRates && (game.payoutRates['Xiên 3 G1'] || game.payoutRates['Xiên 3 càng giải 1'] || game.payoutRates['xien_3cang_g1'])) ?? 3.2;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (g1Last3.includes(numStr)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.3. Xiên 4 ĐB (Tỉ lệ 2.4)
                            else if (pTypeLower === 'xiên 4 đb' || pTypeLower === 'xien 4 db' || pTypeLower === 'xiên 4 càng đb' || pTypeLower === 'xien 4 cang db') {
                                const rate = (game.payoutRates && (game.payoutRates['Xiên 4 ĐB'] || game.payoutRates['Xiên 4 càng ĐB'] || game.payoutRates['xien_4cang_db'])) ?? 2.4;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (specialLast4.includes(numStr)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.4. Xiên 4 G1 (Tỉ lệ 2.4)
                            else if (pTypeLower === 'xiên 4 g1' || pTypeLower === 'xien 4 g1' || pTypeLower === 'xiên 4 càng g1' || pTypeLower === 'xiên 4 càng giải 1' || pTypeLower === 'xien 4 cang g1' || pTypeLower === 'xien 4 cang giai 1') {
                                const rate = (game.payoutRates && (game.payoutRates['Xiên 4 G1'] || game.payoutRates['Xiên 4 càng giải 1'] || game.payoutRates['xien_4cang_g1'])) ?? 2.4;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (g1Last4.includes(numStr)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.5. Đảo 2 số (Đảo ĐB, Đảo G1, Đảo Đầu ĐB, Đảo Đầu G1 - Tỉ lệ 4.9)
                            else if (pTypeLower === 'đảo đb' || pTypeLower === 'dao db' || pTypeLower === '2c đảo đb' || pTypeLower === '2c dao db') {
                                const rate = (game.payoutRates && (game.payoutRates['Đảo ĐB'] || game.payoutRates['dao_db'])) ?? 4.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(2, '0');
                                    if (isPermutation(clean.slice(-2), specialLast2) || (clean.length === 1 && specialLast2.includes(clean))) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            else if (pTypeLower === 'đảo g1' || pTypeLower === 'dao g1' || pTypeLower === 'đảo giải 1' || pTypeLower === 'dao giai 1' || pTypeLower === '2c đảo g1') {
                                const rate = (game.payoutRates && (game.payoutRates['Đảo G1'] || game.payoutRates['dao_g1'])) ?? 4.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(2, '0');
                                    if (isPermutation(clean.slice(-2), g1Last2) || (clean.length === 1 && g1Last2.includes(clean))) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            else if (pTypeLower === 'đảo đầu đb' || pTypeLower === 'dao dau db' || pTypeLower === '2c đảo đầu đb') {
                                const rate = (game.payoutRates && (game.payoutRates['Đảo Đầu ĐB'] || game.payoutRates['dao_dau_db'])) ?? 4.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(2, '0');
                                    if (isPermutation(clean.slice(-2), specialFirst2) || (clean.length === 1 && specialFirst2.includes(clean))) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            else if (pTypeLower === 'đảo đầu g1' || pTypeLower === 'dao dau g1' || pTypeLower === 'đảo đầu giải 1' || pTypeLower === 'dao dau giai 1' || pTypeLower === '2c đảo đầu g1') {
                                const rate = (game.payoutRates && (game.payoutRates['Đảo Đầu G1'] || game.payoutRates['dao_dau_g1'])) ?? 4.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(2, '0');
                                    if (isPermutation(clean.slice(-2), g1First2) || (clean.length === 1 && g1First2.includes(clean))) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.6. 4 Càng ĐB (Tỉ lệ 1 ăn 9000)
                            else if (pTypeLower === '4 càng đb' || pTypeLower === '4 cang db' || pTypeLower === '4 càng' || pTypeLower === '4 cang') {
                                const rate = (game.payoutRates && (game.payoutRates['4 Càng ĐB'] || game.payoutRates['4_cang_db'])) ?? 9000;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === specialLast4) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.7. 4 Càng đầu ĐB (Tỉ lệ 1 ăn 9000)
                            else if (pTypeLower === '4 càng đầu đb' || pTypeLower === '4 cang dau db') {
                                const rate = (game.payoutRates && (game.payoutRates['4 Càng đầu ĐB'] || game.payoutRates['4_cang_dau_db'])) ?? 9000;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === specialFirst4) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.8. 4 Càng G1 / 4 Càng giải 1 (Tỉ lệ 1 ăn 9000)
                            else if (pTypeLower === '4 càng g1' || pTypeLower === '4 cang g1' || pTypeLower === '4 càng giải 1' || pTypeLower === '4 cang giai 1') {
                                const rate = (game.payoutRates && (game.payoutRates['4 Càng G1'] || game.payoutRates['4 Càng giải 1'] || game.payoutRates['4_cang_g1'])) ?? 9000;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === g1Last4) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.9. 4 Càng đầu G1 / 4 Càng đầu giải 1 (Tỉ lệ 1 ăn 9000)
                            else if (pTypeLower === '4 càng đầu g1' || pTypeLower === '4 cang dau g1' || pTypeLower === '4 càng đầu giải 1' || pTypeLower === '4 cang dau giai 1') {
                                const rate = (game.payoutRates && (game.payoutRates['4 Càng đầu G1'] || game.payoutRates['4 Càng đầu giải 1'] || game.payoutRates['4_cang_dau_g1'])) ?? 9000;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === g1First4) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.10. 4C Đảo (MB: 388, MN/MT: 414)
                            else if (pTypeLower === '4c đảo đb' || pTypeLower === '4c dao db' || pTypeLower === '4 càng đảo đb' || pTypeLower === '4 cang dao db') {
                                const defaultRate = isMB ? 388 : 414;
                                const rate = (game.payoutRates && (game.payoutRates['4C Đảo ĐB'] || game.payoutRates['4 Càng Đảo ĐB'] || game.payoutRates['4c_dao_db'])) ?? defaultRate;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(4, '0').slice(-4);
                                    if (isPermutation(clean, specialLast4)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            else if (pTypeLower === '4c đảo g1' || pTypeLower === '4c dao g1' || pTypeLower === '4 càng đảo g1' || pTypeLower === '4 càng đảo giải 1' || pTypeLower === '4 cang dao g1' || pTypeLower === '4 cang dao giai 1') {
                                const defaultRate = isMB ? 388 : 414;
                                const rate = (game.payoutRates && (game.payoutRates['4C Đảo G1'] || game.payoutRates['4 Càng Đảo G1'] || game.payoutRates['4c_dao_g1'])) ?? defaultRate;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(4, '0').slice(-4);
                                    if (isPermutation(clean, g1Last4)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            else if (pTypeLower === '4c đảo đầu đb' || pTypeLower === '4c dao dau db' || pTypeLower === '4 càng đảo đầu đb' || pTypeLower === '4 cang dao dau db') {
                                const defaultRate = isMB ? 388 : 414;
                                const rate = (game.payoutRates && (game.payoutRates['4C Đảo Đầu ĐB'] || game.payoutRates['4 Càng Đảo Đầu ĐB'] || game.payoutRates['4c_dao_dau_db'])) ?? defaultRate;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(4, '0').slice(-4);
                                    if (isPermutation(clean, specialFirst4)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            else if (pTypeLower === '4c đảo đầu g1' || pTypeLower === '4c dao dau g1' || pTypeLower === '4 càng đảo đầu g1' || pTypeLower === '4 càng đảo đầu giải 1' || pTypeLower === '4 cang dao dau g1' || pTypeLower === '4 cang dao dau giai 1') {
                                const defaultRate = isMB ? 388 : 414;
                                const rate = (game.payoutRates && (game.payoutRates['4C Đảo Đầu G1'] || game.payoutRates['4 Càng Đảo Đầu G1'] || game.payoutRates['4c_dao_dau_g1'])) ?? defaultRate;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(4, '0').slice(-4);
                                    if (isPermutation(clean, g1First4)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.11. 3 Càng ĐB (Tỉ lệ 1 ăn 980)
                            else if (pTypeLower === '3 càng đb' || pTypeLower === '3 cang db' || pTypeLower === '3 càng' || pTypeLower === '3 cang') {
                                const rate = (game.payoutRates && (game.payoutRates['3 Càng ĐB'] || game.payoutRates['3_cang_db'])) ?? 980;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === specialLast3) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.12. 3 Càng đầu ĐB (Tỉ lệ 1 ăn 980)
                            else if (pTypeLower === '3 càng đầu đb' || pTypeLower === '3 cang dau db') {
                                const rate = (game.payoutRates && (game.payoutRates['3 Càng đầu ĐB'] || game.payoutRates['3_cang_dau_db'])) ?? 980;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === specialFirst3) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.13. 3 Càng G1 / 3 Càng giải 1 (Tỉ lệ 1 ăn 980)
                            else if (pTypeLower === '3 càng g1' || pTypeLower === '3 cang g1' || pTypeLower === '3 càng giải 1' || pTypeLower === '3 cang giai 1') {
                                const rate = (game.payoutRates && (game.payoutRates['3 Càng G1'] || game.payoutRates['3 Càng giải 1'] || game.payoutRates['3_cang_g1'])) ?? 980;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === g1Last3) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.14. 3 Càng đầu G1 / 3 Càng đầu giải 1 (Tỉ lệ 1 ăn 980)
                            else if (pTypeLower === '3 càng đầu g1' || pTypeLower === '3 cang dau g1' || pTypeLower === '3 càng đầu giải 1' || pTypeLower === '3 cang dau giai 1') {
                                const rate = (game.payoutRates && (game.payoutRates['3 Càng đầu G1'] || game.payoutRates['3 Càng đầu giải 1'] || game.payoutRates['3_cang_dau_g1'])) ?? 980;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === g1First3) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.15. 3 Càng giải 6 (MB)
                            else if (pTypeLower === '3 càng giải 6' || pTypeLower === '3 cang giai 6') {
                                const rate = (game.payoutRates && (game.payoutRates['3 Càng giải 6'] || game.payoutRates['3_cang_g6'])) ?? 980;
                                const g6Last3 = g6Pool.map(n => (n || '').slice(-3));
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const hitCount = g6Last3.filter(n => n === numStr).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.16. 3 Càng G7 / 3 Càng giải 7 (MN/MT)
                            else if (pTypeLower === '3 càng g7' || pTypeLower === '3 cang g7' || pTypeLower === '3 càng giải 7' || pTypeLower === '3 cang giai 7') {
                                const rate = (game.payoutRates && (game.payoutRates['3 Càng G7'] || game.payoutRates['3 Càng giải 7'] || game.payoutRates['3_cang_g7'])) ?? 980;
                                const g7Last3 = (g7Pool[0] || '').slice(-3);
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === g7Last3) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.17. 3 Càng đầu đuôi
                            else if (pTypeLower === '3 càng đầu đuôi' || pTypeLower === '3 cang dau duoi') {
                                const rate = (game.payoutRates && (game.payoutRates['3 Càng đầu đuôi'] || game.payoutRates['3_cang_dau_duoi'])) ?? 980;
                                const otherLast3 = isMB ? g6Pool.map(n => (n || '').slice(-3)) : [(g7Pool[0] || '').slice(-3)];
                                const all3Targets = [specialLast3, ...otherLast3];
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const hitCount = all3Targets.filter(n => n === numStr).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 2.18. 3C Đảo (MB: 158, MN/MT: 165)
                            else if (pTypeLower === '3c đảo đb' || pTypeLower === '3c dao db' || pTypeLower === '3 càng đảo đb' || pTypeLower === '3 cang dao db') {
                                const defaultRate = isMB ? 158 : 165;
                                const rate = (game.payoutRates && (game.payoutRates['3C Đảo ĐB'] || game.payoutRates['3 Càng Đảo ĐB'] || game.payoutRates['3c_dao_db'])) ?? defaultRate;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(3, '0').slice(-3);
                                    if (isPermutation(clean, specialLast3)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            else if (pTypeLower === '3c đảo g1' || pTypeLower === '3c dao g1' || pTypeLower === '3 càng đảo g1' || pTypeLower === '3 càng đảo giải 1' || pTypeLower === '3 cang dao g1' || pTypeLower === '3 cang dao giai 1') {
                                const defaultRate = isMB ? 158 : 165;
                                const rate = (game.payoutRates && (game.payoutRates['3C Đảo G1'] || game.payoutRates['3 Càng Đảo G1'] || game.payoutRates['3c_dao_g1'])) ?? defaultRate;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(3, '0').slice(-3);
                                    if (isPermutation(clean, g1Last3)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            else if (pTypeLower === '3c đảo đầu đb' || pTypeLower === '3c dao dau db' || pTypeLower === '3 càng đảo đầu đb' || pTypeLower === '3 cang dao dau db') {
                                const defaultRate = isMB ? 158 : 165;
                                const rate = (game.payoutRates && (game.payoutRates['3C Đảo Đầu ĐB'] || game.payoutRates['3 Càng Đảo Đầu ĐB'] || game.payoutRates['3c_dao_dau_db'])) ?? defaultRate;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(3, '0').slice(-3);
                                    if (isPermutation(clean, specialFirst3)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            else if (pTypeLower === '3c đảo đầu g1' || pTypeLower === '3c dao dau g1' || pTypeLower === '3 càng đảo đầu g1' || pTypeLower === '3 càng đảo đầu giải 1' || pTypeLower === '3 cang dao dau g1' || pTypeLower === '3 cang dao dau giai 1') {
                                const defaultRate = isMB ? 158 : 165;
                                const rate = (game.payoutRates && (game.payoutRates['3C Đảo Đầu G1'] || game.payoutRates['3 Càng Đảo Đầu G1'] || game.payoutRates['3c_dao_dau_g1'])) ?? defaultRate;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const clean = String(numStr).trim().padStart(3, '0').slice(-3);
                                    if (isPermutation(clean, g1First3)) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 3. Đề ĐB (Tỉ lệ 1 ăn 99.9)
                            else if (pTypeLower === 'đề đb' || pTypeLower === 'de db') {
                                const rate = (game.payoutRates && (game.payoutRates['Đề ĐB'] || game.payoutRates['de_db'])) ?? 99.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === specialLast2) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 3.1. Đề Đầu ĐB (Tỉ lệ 1 ăn 99.9)
                            else if (pTypeLower === 'đề đầu đb' || pTypeLower === 'de dau db') {
                                const rate = (game.payoutRates && (game.payoutRates['Đề Đầu ĐB'] || game.payoutRates['de_dau_db'])) ?? 99.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === specialFirst2) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4. Đề G1 / Đề giải 1 (Tỉ lệ 1 ăn 99.9)
                            else if (pTypeLower === 'đề g1' || pTypeLower === 'de g1' || pTypeLower === 'đề giải 1' || pTypeLower === 'de giai 1') {
                                const rate = (game.payoutRates && (game.payoutRates['Đề G1'] || game.payoutRates['Đề giải 1'] || game.payoutRates['de_giai_1'])) ?? 99.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === g1Last2) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.1. Đề đầu G1 / Đề đầu giải 1 (Tỉ lệ 1 ăn 99.9)
                            else if (pTypeLower === 'đề đầu g1' || pTypeLower === 'de dau g1' || pTypeLower === 'đề đầu giải 1' || pTypeLower === 'de dau giai 1') {
                                const rate = (game.payoutRates && (game.payoutRates['Đề đầu G1'] || game.payoutRates['Đề đầu giải 1'] || game.payoutRates['de_dau_g1'])) ?? 99.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === g1First2) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.2. Đề giải 7 (MB)
                            else if (pTypeLower === 'đề giải 7' || pTypeLower === 'de giai 7') {
                                const g7Last2 = g7Pool.map(n => (n || '').slice(-2));
                                const rate = (game.payoutRates && (game.payoutRates['Đề giải 7'] || game.payoutRates['de_g7'])) ?? 99.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const hitCount = g7Last2.filter(n => n === numStr).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.3. Đề giải 8 (MN/MT)
                            else if (pTypeLower === 'đề giải 8' || pTypeLower === 'de giai 8') {
                                const g8Last2 = (g8Pool[0] || (w[w.length - 1] || '')).slice(-2);
                                const rate = (game.payoutRates && (game.payoutRates['Đề giải 8'] || game.payoutRates['de_g8'])) ?? 99.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === g8Last2) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.4. Đề đầu (Chữ số hàng chục của giải ĐB)
                            else if (pTypeLower === 'đề đầu' || pTypeLower === 'de dau') {
                                const specialChuc = (w[0] || '').slice(-2, -1);
                                const rate = (game.payoutRates && (game.payoutRates['Đề đầu'] || game.payoutRates['de_dau'])) ?? 99.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === specialChuc) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.5. Đề đuôi (Chữ số hàng đơn vị của giải ĐB)
                            else if (pTypeLower === 'đề đuôi' || pTypeLower === 'de duoi') {
                                const specialDonVi = (w[0] || '').slice(-1);
                                const rate = (game.payoutRates && (game.payoutRates['Đề đuôi'] || game.payoutRates['de_duoi'])) ?? 99.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    if (numStr === specialDonVi) {
                                        boardPrize += Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.6. Đề đầu đuôi
                            else if (pTypeLower === 'đề đầu đuôi' || pTypeLower === 'de dau duoi') {
                                const specialLast2 = (w[0] || '').slice(-2);
                                const otherTargets = isMB ? g7Pool.map(n => (n || '').slice(-2)) : [(g8Pool[0] || (w[w.length - 1] || '')).slice(-2)];
                                const allTargets = [specialLast2, ...otherTargets];
                                const rate = (game.payoutRates && (game.payoutRates['Đề đầu đuôi'] || game.payoutRates['de_dau_duoi'])) ?? 99.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const hitCount = allTargets.filter(n => n === numStr).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.7. Lô 2 số (Bao lô 18 giải MN/MT hoặc 27 giải MB)
                            else if (pTypeLower === 'lô 2 số' || pTypeLower === 'lo 2 so') {
                                const rate = (game.payoutRates && (game.payoutRates['Lô 2 số'] || game.payoutRates['lo_2_so'])) ?? 99.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const cleanNum = String(numStr || '').trim().padStart(2, '0');
                                    const hitCount = allLast2.filter(n => n === cleanNum).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.8. Lô 2 số đầu (2 số đầu tiên của tất cả các giải)
                            else if (!pTypeLower.includes('1k') && (pTypeLower === 'lô 2 số đầu' || pTypeLower === 'lo 2 so dau' ||
                                pTypeLower.includes('lô 2 số đầu') || pTypeLower.includes('lo 2 so dau') ||
                                pTypeLower.includes('lô 2 đầu số') || pTypeLower.includes('lo 2 dau so'))) {
                                const rate = (game.payoutRates && (game.payoutRates['Lô 2 số đầu'] || game.payoutRates['lo_2_so_dau'])) ?? 99.9;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const cleanNum = String(numStr || '').trim().padStart(2, '0');
                                    const hitCount = allFirst2.filter(n => n === cleanNum).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.9. Lô 2 số 1k
                            else if (pTypeLower === 'lô 2 số 1k' || pTypeLower === 'lo 2 so 1k') {
                                const defaultRate = isMB ? 3.7 : 5.445;
                                const rate = (game.payoutRates && (game.payoutRates['Lô 2 số 1k'] || game.payoutRates['lo_2_so_1k'])) ?? defaultRate;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const cleanNum = String(numStr || '').trim().padStart(2, '0');
                                    const hitCount = allLast2.filter(n => n === cleanNum).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.10. Lô 2 số đầu 1k (2 số đầu tiên của tất cả các giải)
                            else if (pTypeLower === 'lô 2 số đầu 1k' || pTypeLower === 'lo 2 so dau 1k' ||
                                ((pTypeLower.includes('lô 2 số đầu') || pTypeLower.includes('lo 2 so dau') || pTypeLower.includes('lô 2 đầu số') || pTypeLower.includes('lo 2 dau so')) && pTypeLower.includes('1k'))) {
                                const defaultRate = isMB ? 3.7 : 5.445;
                                const rate = (game.payoutRates && (game.payoutRates['Lô 2 số đầu 1k'] || game.payoutRates['lo_2_so_dau_1k'])) ?? defaultRate;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const cleanNum = String(numStr || '').trim().padStart(2, '0');
                                    const hitCount = allFirst2.filter(n => n === cleanNum).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.11. Lô Giải 3 (MB)
                            else if (pTypeLower === 'lô giải 3' || pTypeLower === 'lo giai 3') {
                                const rate = (game.payoutRates && (game.payoutRates['Lô Giải 3'] || game.payoutRates['lo_g3'])) ?? 99.9;
                                const g3Last2 = g3Pool.map(n => (n || '').slice(-2));
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const hitCount = g3Last2.filter(n => n === numStr).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.12. Lô Giải 4 (MN/MT)
                            else if (pTypeLower === 'lô giải 4' || pTypeLower === 'lo giai 4') {
                                const rate = (game.payoutRates && (game.payoutRates['Lô Giải 4'] || game.payoutRates['lo_g4'])) ?? 99.9;
                                const g4Last2 = g4Pool.map(n => (n || '').slice(-2));
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const hitCount = g4Last2.filter(n => n === numStr).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.13. Lô Giải 5 (MB)
                            else if (pTypeLower === 'lô giải 5' || pTypeLower === 'lo giai 5') {
                                const rate = (game.payoutRates && (game.payoutRates['Lô Giải 5'] || game.payoutRates['lo_g5'])) ?? 99.9;
                                const g5Last2 = g5Pool.map(n => (n || '').slice(-2));
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const hitCount = g5Last2.filter(n => n === numStr).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.14. Lô Giải 6 (MN/MT)
                            else if (pTypeLower === 'lô giải 6' || pTypeLower === 'lo giai 6') {
                                const rate = (game.payoutRates && (game.payoutRates['Lô Giải 6'] || game.payoutRates['lo_g6'])) ?? 99.9;
                                const g6Last2 = g6Pool.map(n => (n || '').slice(-2));
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const hitCount = g6Last2.filter(n => n === numStr).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.15. Lô 3 số
                            else if (pTypeLower === 'lô 3 số' || pTypeLower === 'lo 3 so') {
                                const rate = (game.payoutRates && (game.payoutRates['Lô 3 số'] || game.payoutRates['lo_3_so'])) ?? 980;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const hitCount = allLast3.filter(n => n === numStr).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.16. Lô 4 số
                            else if (pTypeLower === 'lô 4 số' || pTypeLower === 'lo 4 so') {
                                const rate = (game.payoutRates && (game.payoutRates['Lô 4 số'] || game.payoutRates['lo_4_so'])) ?? 9000;
                                let boardPrize = 0;
                                board.numbers.forEach((numStr) => {
                                    const hitCount = allLast4.filter(n => n === numStr).length;
                                    if (hitCount > 0) {
                                        boardPrize += hitCount * Math.round(betPerNum * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.17. Lô Xiên 2
                            else if ((pTypeLower.includes('xiên 2') || pTypeLower.includes('xien 2') || pTypeLower.includes('2 cặp') || pTypeLower.includes('2 cap')) &&
                                !pTypeLower.includes('đb') && !pTypeLower.includes('db') &&
                                !pTypeLower.includes('giải 1') && !pTypeLower.includes('giai 1') &&
                                !pTypeLower.includes('3 càng') && !pTypeLower.includes('4 càng')) {
                                const defaultRate = isMB ? 16 : 28;
                                const rate = (game.payoutRates && (game.payoutRates['Xiên 2'] || game.payoutRates['xien_2'] || game.payoutRates['Lô tô 2 cặp'])) ?? defaultRate;
                                let boardPrize = 0;
                                const combos = (0, exports.extractCombos)(board.numbers || [], 2);
                                const comboCount = Math.max(1, combos.length);
                                const betPerCombo = Math.max(1000, Math.round(board.cost / comboCount));
                                combos.forEach((pair) => {
                                    if (pair.length >= 2 && pair.every(n => allLast2Set.has(n))) {
                                        boardPrize += Math.round(betPerCombo * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.18. Lô Xiên 3
                            else if ((pTypeLower.includes('xiên 3') || pTypeLower.includes('xien 3') || pTypeLower.includes('3 cặp') || pTypeLower.includes('3 cap')) &&
                                !pTypeLower.includes('đb') && !pTypeLower.includes('db') &&
                                !pTypeLower.includes('giải 1') && !pTypeLower.includes('giai 1') &&
                                !pTypeLower.includes('3 càng') && !pTypeLower.includes('4 càng')) {
                                const defaultRate = isMB ? 65 : 150;
                                const rate = (game.payoutRates && (game.payoutRates['Xiên 3'] || game.payoutRates['xien_3'] || game.payoutRates['Lô tô 3 cặp'])) ?? defaultRate;
                                let boardPrize = 0;
                                const combos = (0, exports.extractCombos)(board.numbers || [], 3);
                                const comboCount = Math.max(1, combos.length);
                                const betPerCombo = Math.max(1000, Math.round(board.cost / comboCount));
                                combos.forEach((trip) => {
                                    if (trip.length >= 3 && trip.every(n => allLast2Set.has(n))) {
                                        boardPrize += Math.round(betPerCombo * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.19. Lô Xiên 4
                            else if ((pTypeLower.includes('xiên 4') || pTypeLower.includes('xien 4') || pTypeLower.includes('4 cặp') || pTypeLower.includes('4 cap')) &&
                                !pTypeLower.includes('trượt') && !pTypeLower.includes('truot') &&
                                !pTypeLower.includes('đb') && !pTypeLower.includes('db') &&
                                !pTypeLower.includes('giải 1') && !pTypeLower.includes('giai 1') &&
                                !pTypeLower.includes('3 càng') && !pTypeLower.includes('4 càng')) {
                                const defaultRate = isMB ? 180 : 750;
                                const rate = (game.payoutRates && (game.payoutRates['Xiên 4'] || game.payoutRates['xien_4'] || game.payoutRates['Lô tô 4 cặp'])) ?? defaultRate;
                                let boardPrize = 0;
                                const combos = (0, exports.extractCombos)(board.numbers || [], 4);
                                const comboCount = Math.max(1, combos.length);
                                const betPerCombo = Math.max(1000, Math.round(board.cost / comboCount));
                                combos.forEach((quad) => {
                                    if (quad.length >= 4 && quad.every(n => allLast2Set.has(n))) {
                                        boardPrize += Math.round(betPerCombo * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.19b. Lô Xiên Chung (Nếu playType chỉ là 'Xiên' hoặc 'Lô Xiên' mà không chỉ rõ bậc)
                            else if ((pTypeLower === 'xiên' || pTypeLower === 'xien' || pTypeLower === 'lô xiên' || pTypeLower === 'lo xien' || pTypeLower === 'cặp' || pTypeLower === 'cap' || pTypeLower === 'lô tô cặp' || pTypeLower === 'loto cap') &&
                                !pTypeLower.includes('đb') && !pTypeLower.includes('db') &&
                                !pTypeLower.includes('giải 1') && !pTypeLower.includes('giai 1') &&
                                !pTypeLower.includes('3 càng') && !pTypeLower.includes('4 càng')) {
                                let sampleK = 2;
                                const firstItem = (board.numbers || [])[0] || '';
                                const firstParts = firstItem.split(/[&,;\s-]+/).map(s => s.trim()).filter(Boolean);
                                if (firstParts.length >= 4)
                                    sampleK = 4;
                                else if (firstParts.length === 3)
                                    sampleK = 3;
                                else
                                    sampleK = 2;
                                let defaultRate = isMB ? 16 : 28;
                                let rateKey = 'Xiên 2';
                                if (sampleK === 4) {
                                    defaultRate = isMB ? 180 : 750;
                                    rateKey = 'Xiên 4';
                                }
                                else if (sampleK === 3) {
                                    defaultRate = isMB ? 65 : 150;
                                    rateKey = 'Xiên 3';
                                }
                                const rate = (game.payoutRates && (game.payoutRates[rateKey] || game.payoutRates[rateKey.toLowerCase().replace(/\s+/g, '_')])) ?? defaultRate;
                                let boardPrize = 0;
                                const combos = (0, exports.extractCombos)(board.numbers || [], sampleK);
                                const comboCount = Math.max(1, combos.length);
                                const betPerCombo = Math.max(1000, Math.round(board.cost / comboCount));
                                combos.forEach((combo) => {
                                    if (combo.length >= sampleK && combo.every(n => allLast2Set.has(n))) {
                                        boardPrize += Math.round(betPerCombo * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 4.20. Lô Trượt (Xiên 4, 6, 8, 10)
                            else if (pTypeLower.includes('trượt') || pTypeLower.includes('truot')) {
                                let requiredSize = 4;
                                let defaultRate = isMB ? 2.3 : 1.8;
                                if (pTypeLower.includes('10')) {
                                    requiredSize = 10;
                                    defaultRate = isMB ? 12.0 : 4.3;
                                }
                                else if (pTypeLower.includes('8')) {
                                    requiredSize = 8;
                                    defaultRate = isMB ? 8.0 : 3.3;
                                }
                                else if (pTypeLower.includes('6')) {
                                    requiredSize = 6;
                                    defaultRate = isMB ? 4.5 : 2.5;
                                }
                                else {
                                    requiredSize = 4;
                                    defaultRate = isMB ? 2.3 : 1.8;
                                }
                                const rateKey = Object.keys(game.payoutRates || {}).find(k => k.toLowerCase() === pTypeLower) || '';
                                const rate = (rateKey && game.payoutRates[rateKey]) ? game.payoutRates[rateKey] : defaultRate;
                                let boardPrize = 0;
                                const combos = (0, exports.extractCombos)(board.numbers || [], requiredSize);
                                const comboCount = Math.max(1, combos.length);
                                const betPerCombo = Math.max(1000, Math.round(board.cost / comboCount));
                                combos.forEach((nums) => {
                                    if (nums.length >= requiredSize && nums.every(n => !allLast2Set.has(n))) {
                                        boardPrize += Math.round(betPerCombo * rate);
                                    }
                                });
                                if (boardPrize > 0) {
                                    isWinner = true;
                                    prizeAmount += boardPrize;
                                }
                            }
                            // 5. Vé số kiến thiết truyền thống (vé giấy 6 số)
                            else {
                                for (const ticketStr of board.numbers) {
                                    const isWildcard = ticketStr.toLowerCase().startsWith('x');
                                    const ticketNum = isWildcard ? ticketStr.slice(1) : ticketStr;
                                    let ticketPrize = 0;
                                    const g8Val = g8Pool[0] || (w.length >= 9 ? w[8] : w[w.length - 1]);
                                    const g7Val = g7Pool[0] || (w.length >= 8 ? w[7] : '');
                                    const g6Vals = g6Pool.length > 0 ? g6Pool : (w.length >= 7 ? [w[6]] : []);
                                    const g5Val = g5Pool[0] || (w.length >= 6 ? w[5] : '');
                                    const g4Vals = g4Pool.length > 0 ? g4Pool : (w.length >= 5 ? [w[4]] : []);
                                    const g3Vals = g3Pool.length > 0 ? g3Pool : (w.length >= 4 ? [w[3]] : []);
                                    const g2Vals = w.length >= 18 ? [w[2]] : (w.length >= 3 ? [w[2]] : []);
                                    const g1Val = w[1] || '';
                                    const gdbVal = w[0] || '';
                                    if (g8Val && g8Val.endsWith(ticketNum.slice(-2)))
                                        ticketPrize += 100000;
                                    if (g7Val && g7Val.endsWith(ticketNum.slice(-3)))
                                        ticketPrize += 200000;
                                    if (g6Vals.some(v => v && v.endsWith(ticketNum.slice(-4))))
                                        ticketPrize += 400000;
                                    if (g5Val && g5Val.endsWith(ticketNum.slice(-4)))
                                        ticketPrize += 1000000;
                                    if (g4Vals.some(v => v && v.endsWith(ticketNum.slice(-5))))
                                        ticketPrize += 3000000;
                                    if (g3Vals.some(v => v && v.endsWith(ticketNum.slice(-5))))
                                        ticketPrize += 10000000;
                                    if (g2Vals.some(v => v && v.endsWith(ticketNum.slice(-5))))
                                        ticketPrize += 15000000;
                                    if (g1Val && g1Val.endsWith(ticketNum.slice(-5)))
                                        ticketPrize += 30000000;
                                    if (!isWildcard && ticketNum === gdbVal) {
                                        ticketPrize += 2000000000;
                                    }
                                    else if (gdbVal && gdbVal.endsWith(ticketNum.slice(-5))) {
                                        ticketPrize += 50000000;
                                    }
                                    if (ticketPrize > 0) {
                                        isWinner = true;
                                        const multiplier = Math.floor(board.cost / 10000);
                                        prizeAmount += ticketPrize * (multiplier > 0 ? multiplier : 1);
                                    }
                                }
                            }
                        });
                    }
                }
                else if (game.code === 'dientoan_636' || game.code === 'bao_636' || order.gameType === 'dientoan_636' || order.gameType === 'bao_636') {
                    const w = draw.winningNumbers;
                    if (w && w.length >= 6) {
                        const drawMainSet = new Set(w.slice(0, 6).map(n => String(n).trim().padStart(2, '0')));
                        // Cơ cấu giải thưởng Điện Toán 6x36 (01-36):
                        // 1. Trúng cả 6 số: Jackpot / Đặc biệt (khởi điểm 500,000,000đ hoặc tỷ lệ 100,000x)
                        // 2. Trúng 5 trong 6 số: 1,800,000đ (tỷ lệ 180x)
                        // 3. Trúng 4 trong 6 số: 900,000đ (tỷ lệ 90x)
                        // 4. Trúng 3 trong 6 số: 500,000đ (tỷ lệ 50x)
                        // 5. Trúng 2 trong 6 số: 50,000đ (tỷ lệ 5x)
                        const dbPrize = (draw.jackpotAmount || (game.payoutRates && (game.payoutRates['Trúng cả 6 số'] || game.payoutRates['Đặc Biệt'] || game.payoutRates['Jackpot'] || game.payoutRates['db'] || game.payoutRates['trung_6']))) ?? 500000000;
                        const nhatPrize = (game.payoutRates && (game.payoutRates['Trúng 5 trong 6 số'] || game.payoutRates['Giải Nhất'] || game.payoutRates['nhat'] || game.payoutRates['trung_5'])) ?? 1800000;
                        const nhiPrize = (game.payoutRates && (game.payoutRates['Trúng 4 trong 6 số'] || game.payoutRates['Giải Nhì'] || game.payoutRates['nhi'] || game.payoutRates['trung_4'])) ?? 900000;
                        const baPrize = (game.payoutRates && (game.payoutRates['Trúng 3 trong 6 số'] || game.payoutRates['Giải Ba'] || game.payoutRates['ba'] || game.payoutRates['trung_3'])) ?? 500000;
                        const tuPrize = (game.payoutRates && (game.payoutRates['Trúng 2 trong 6 số'] || game.payoutRates['Giải Tư'] || game.payoutRates['Giải Khuyến Khích'] || game.payoutRates['khuyen_khich'] || game.payoutRates['trung_2'])) ?? 50000;
                        allBoards.forEach((board) => {
                            let boardPrize = 0;
                            let subTickets = [];
                            const rawPool = (board.numbers || [])
                                .flatMap((n) => String(n ?? '').trim().split(/[\s,;]+/))
                                .filter(Boolean)
                                .map((n) => n.padStart(2, '0'));
                            const mainPool = Array.from(new Set(rawPool));
                            const pType636 = (board.playType || order.playType || '').toLowerCase();
                            const isBao4 = rawPool.length === 4 && mainPool.length === 4 && !pType636.includes('cơ bản');
                            const isBao5 = rawPool.length === 5 && mainPool.length === 5 && !pType636.includes('cơ bản');
                            if (isBao4) {
                                // Bao 4: Chọn 4 số + 2 số ngẫu nhiên còn lại (C(32, 2) = 496 tổ hợp)
                                const remaining = [];
                                for (let i = 1; i <= 36; i++) {
                                    const num = String(i).padStart(2, '0');
                                    if (!mainPool.includes(num))
                                        remaining.push(num);
                                }
                                const remainingCombos = getCombinationsList(remaining, 2);
                                remainingCombos.forEach((combo) => {
                                    subTickets.push([...mainPool, ...combo]);
                                });
                            }
                            else if (isBao5) {
                                // Bao 5: Chọn 5 số + 1 số ngẫu nhiên còn lại (C(31, 1) = 31 tổ hợp)
                                for (let i = 1; i <= 36; i++) {
                                    const num = String(i).padStart(2, '0');
                                    if (!mainPool.includes(num)) {
                                        subTickets.push([...mainPool, num]);
                                    }
                                }
                            }
                            else if (mainPool.length >= 6) {
                                // Cơ bản (6 số = 1 tổ hợp), Bao 7 -> Bao 18
                                const combinations = getCombinationsList(mainPool, 6);
                                combinations.forEach((combo) => {
                                    subTickets.push(combo);
                                });
                            }
                            else if (rawPool.length >= 6 && mainPool.length < 6) {
                                // Vé có số trùng khiến số lượng duy nhất < 6: chỉ dò 1 vé duy nhất, KHÔNG bung thành Bao 4/5
                                subTickets.push(mainPool);
                            }
                            // Theo bảng tỉ lệ Điện Toán 6x36: cả Cơ bản và Hệ Bao đều chỉ nhận 1 mức giải thưởng cao nhất đạt được (không cộng dồn các tổ hợp con)
                            subTickets.forEach((ticket) => {
                                let matchCount = 0;
                                ticket.forEach((num) => {
                                    if (drawMainSet.has(num))
                                        matchCount++;
                                });
                                let ticketPrize = 0;
                                if (matchCount === 6)
                                    ticketPrize = dbPrize;
                                else if (matchCount === 5)
                                    ticketPrize = nhatPrize;
                                else if (matchCount === 4)
                                    ticketPrize = nhiPrize;
                                else if (matchCount === 3)
                                    ticketPrize = baPrize;
                                else if (matchCount === 2)
                                    ticketPrize = tuPrize;
                                if (ticketPrize > boardPrize) {
                                    boardPrize = ticketPrize;
                                }
                            });
                            if (boardPrize > 0) {
                                isWinner = true;
                                // Cơ bản (1 tổ hợp): tiền cược chuẩn 10,000đ; Bao (nhiều tổ hợp): mỗi tổ hợp vé con chuẩn 5,000đ
                                const baseCost = subTickets.length === 1 ? 10000 : (subTickets.length * 5000);
                                const multiplier = Math.max(1, Math.round((board.cost || baseCost) / baseCost));
                                prizeAmount += boardPrize * multiplier;
                            }
                        });
                    }
                }
                else if (game.code === 'than_tai_4' || game.code === 'dientoan_123') {
                    const w = draw.winningNumbers;
                    const isPermStr = (s1, s2) => s1.split('').sort().join('') === s2.split('').sort().join('');
                    const parseDt123WinningGroups = (raw) => {
                        const clean = (raw || []).map(x => String(x ?? '').trim()).filter(x => x !== '');
                        if (clean.length === 0)
                            return null;
                        if (clean.length === 3 && clean[0].length <= 1 && clean[1].length <= 2 && clean[2].length <= 3) {
                            return [clean[0].slice(-1), clean[1].padStart(2, '0'), clean[2].padStart(3, '0')];
                        }
                        const joined = clean.join('').replace(/\D/g, '');
                        if (joined.length === 6) {
                            return [joined[0], joined.slice(1, 3), joined.slice(3, 6)];
                        }
                        if (clean.length >= 3) {
                            return [clean[0].slice(-1), clean[1].padStart(2, '0').slice(-2), clean[2].padStart(3, '0').slice(-3)];
                        }
                        return null;
                    };
                    const calcDt123BoardPrize = (numbers, rawWin) => {
                        const ticketStr = (numbers || []).map(x => String(x ?? '').trim()).join('').replace(/\D/g, '');
                        const winGroups = parseDt123WinningGroups(rawWin);
                        if (ticketStr.length !== 6 || !winGroups)
                            return 0;
                        const ticketB1 = ticketStr[0];
                        const ticketB2 = ticketStr.slice(1, 3);
                        const ticketB3 = ticketStr.slice(3, 6);
                        const [wB1, wB2, wB3] = winGroups;
                        let prize3 = 0;
                        let prize2 = 0;
                        let prize1 = 0;
                        // Bộ 3 số (3 số cuối) — cơ cấu mới theo bảng tỉ lệ:
                        // - Trúng 3 số cuối đúng thứ tự: x400 (4.000.000đ / vé 10k)
                        // - Trúng 3 số cuối không đúng thứ tự: x100 (1.000.000đ / vé 10k)
                        // - Trúng 2 chữ số cuối đúng thứ tự: x10 (100.000đ / vé 10k)
                        // - Trúng 1 chữ số bên phải (hàng đơn vị): x1 (10.000đ / vé 10k)
                        if (ticketB3 === wB3)
                            prize3 = 4000000;
                        else if (isPermStr(ticketB3, wB3))
                            prize3 = 1000000;
                        else if (ticketB3.slice(1) === wB3.slice(1))
                            prize3 = 100000;
                        else if (ticketB3.slice(2) === wB3.slice(2))
                            prize3 = 10000;
                        // Bộ 2 số (2 số giữa):
                        // - Trúng 2 chữ số đúng thứ tự: x40 (400.000đ / vé 10k)
                        // - Trúng 1 chữ số bên phải (hàng đơn vị): x1 (10.000đ / vé 10k)
                        if (ticketB2 === wB2)
                            prize2 = 400000;
                        else if (ticketB2.slice(1) === wB2.slice(1))
                            prize2 = 10000;
                        // Bộ 1 số (1 số đầu):
                        // - Trúng chính xác 1 chữ số: x2 (20.000đ / vé 10k)
                        if (ticketB1 === wB1)
                            prize1 = 20000;
                        return prize1 + prize2 + prize3;
                    };
                    if (w && w.length > 0) {
                        allBoards.forEach((board) => {
                            let boardPrize = 0;
                            const multiplier = Math.floor(board.cost / 10000);
                            const isDt123Order = game.code === 'dientoan_123' || order.playType === 'Điện toán 1-2-3';
                            if (isDt123Order) {
                                boardPrize = calcDt123BoardPrize(board.numbers, w);
                            }
                            else {
                                const ticketStr = (board.numbers || []).map((x) => String(x ?? '').trim()).join('').replace(/\D/g, '');
                                const cleanWin = (w || []).map((x) => String(x ?? '').trim()).filter((x) => x !== '');
                                const joinedWin = cleanWin.join('').replace(/\D/g, '');
                                const WXYZ = joinedWin.length === 4
                                    ? joinedWin
                                    : (cleanWin.length === 1 && joinedWin.length > 0 && joinedWin.length < 4 ? joinedWin.padStart(4, '0') : joinedWin);
                                if (ticketStr.length === 4 && WXYZ.length === 4) {
                                    const A = ticketStr[0], D = ticketStr[3];
                                    const W = WXYZ[0], Z = WXYZ[3];
                                    const first3Ticket = ticketStr.slice(0, 3);
                                    const first3Win = WXYZ.slice(0, 3);
                                    const last3Ticket = ticketStr.slice(1, 4);
                                    const last3Win = WXYZ.slice(1, 4);
                                    const first2Ticket = ticketStr.slice(0, 2);
                                    const first2Win = WXYZ.slice(0, 2);
                                    const last2Ticket = ticketStr.slice(2, 4);
                                    const last2Win = WXYZ.slice(2, 4);
                                    if (ticketStr === WXYZ) {
                                        boardPrize = 12200000; // Trúng cả 4 chữ số theo đúng thứ tự: x1.220
                                    }
                                    else if (isPermStr(ticketStr, WXYZ)) {
                                        boardPrize = 2000000; // Trúng cả 4 chữ số sai thứ tự: x200
                                    }
                                    else if (last3Ticket === last3Win || first3Ticket === first3Win) {
                                        boardPrize = 1000000; // Trúng 3 số cuối/đầu đúng thứ tự: x100
                                    }
                                    else if (isPermStr(last3Ticket, last3Win) ||
                                        isPermStr(first3Ticket, first3Win) ||
                                        last2Ticket === last2Win ||
                                        first2Ticket === first2Win) {
                                        boardPrize = 100000; // Trúng 3 số cuối/đầu sai thứ tự hoặc 2 số cuối/đầu: x10
                                    }
                                    else if (D === Z || A === W) {
                                        boardPrize = 10000; // Trúng 1 số cuối bên phải hoặc 1 số đầu bên trái: x1
                                    }
                                }
                            }
                            if (boardPrize > 0) {
                                isWinner = true;
                                prizeAmount += boardPrize * (multiplier > 0 ? multiplier : 1);
                            }
                        });
                    }
                }
                // --- CẬP NHẬT TRẠNG THÁI ---
                order.status = 'completed';
                order.isSettled = true;
                order.winningNumbers = draw.winningNumbers;
                if (isWinner && prizeAmount > 0) {
                    order.isWinner = true;
                    order.prizeAmount = prizeAmount;
                    // Cộng tiền cho User (Không trừ phí thắng)
                    const user = await User_1.default.findById(order.user);
                    if (user) {
                        const finalPrize = prizeAmount;
                        const balanceBefore = user.balance;
                        user.balance += finalPrize;
                        const balanceAfter = user.balance;
                        await user.save();
                        await BalanceHistory_1.default.create({
                            user: user._id,
                            type: 'win',
                            amount: finalPrize,
                            balanceBefore,
                            balanceAfter,
                            description: `Trả thưởng cược vé ${order.orderId}`,
                            reference: order._id.toString()
                        });
                        // Ghi lại giao dịch với mã GD là mã vé và loại là thắng cược
                        await Transaction_1.default.create({
                            user: user._id,
                            type: 'win',
                            txId: order.orderId,
                            amount: finalPrize,
                            status: 'approved',
                            balanceBefore,
                            balanceAfter,
                            note: `Thắng cược vé ${order.orderId}`
                        });
                        // Tạo thông báo
                        await Notification_1.default.create({
                            user: user._id,
                            title: '🎉 CHÚC MỪNG TRÚNG THƯỞNG 🎉',
                            body: `Quý khách đã trúng thưởng vé thuộc kỳ quay ${draw.drawCode} (${game.name}). Tổng giá trị giải thưởng: ${finalPrize.toLocaleString('vi-VN')} đ`,
                            type: 'win',
                            category: 'important',
                            orderId: order._id.toString()
                        });
                        console.log(`PrizeService: User ${user.phone} TRÚNG THƯỞNG ${finalPrize}đ`);
                        const userName = user.name || 'Khách hàng';
                        const userPhone = user.phone ? EncryptionHelper_1.EncryptionHelper.decryptDeterministic(user.phone) : '';
                        await AdminLog_1.default.create({
                            targetUserId: user._id,
                            adminName: 'Hệ thống',
                            action: 'THẮNG CƯỢC',
                            details: `Vé #${order.orderId} TRÚNG THƯỞNG: +${finalPrize.toLocaleString('vi-VN')} đ. Khách hàng: ${userName}${userPhone ? ` (${userPhone})` : ''}. Kỳ quay: ${draw.drawCode} (${game.name || game.code}). Tiền cược: ${(order.totalCost || 0).toLocaleString('vi-VN')} đ.`
                        });
                    }
                }
                else {
                    order.isWinner = false;
                    order.prizeAmount = 0;
                    try {
                        const user = await User_1.default.findById(order.user);
                        const userName = user?.name || 'Khách hàng';
                        const userPhone = user?.phone ? EncryptionHelper_1.EncryptionHelper.decryptDeterministic(user.phone) : '';
                        await AdminLog_1.default.create({
                            targetUserId: (user?._id || order.user?._id || order.user),
                            adminName: 'Hệ thống',
                            action: 'THUA CƯỢC',
                            details: `Vé #${order.orderId} KHÔNG TRÚNG (THUA CƯỢC): -${(order.totalCost || 0).toLocaleString('vi-VN')} đ. Khách hàng: ${userName}${userPhone ? ` (${userPhone})` : ''}. Kỳ quay: ${draw.drawCode} (${game.name || game.code}).`
                        });
                    }
                    catch (logErr) {
                        console.error('Error creating lose admin log:', logErr);
                    }
                }
                await order.save();
            }
            catch (orderErr) {
                console.error(`PrizeService: Lỗi xử lý vé ${order?.orderId}:`, orderErr);
                try {
                    order.status = 'completed';
                    order.isSettled = true;
                    order.winningNumbers = draw.winningNumbers;
                    await order.save();
                }
                catch (saveFallbackErr) {
                    console.error(`PrizeService: Fallback save failed for ${order?.orderId}:`, saveFallbackErr);
                }
            }
        }
        console.log(`PrizeService: Hoàn tất dò vé cho kỳ quay ${draw.drawCode}.`);
    }
    catch (error) {
        console.error(`PrizeService Lỗi:`, error);
    }
};
exports.processDrawResults = processDrawResults;
