"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.allocateNextUniqueDrawCode = exports.getGameLastDrawNum = exports.loadAllExistingDrawCodes = exports.formatDrawCode = exports.getDrawCodeBandMax = exports.getDrawCodeBase = exports.DRAW_CODE_BASES = void 0;
const Draw_1 = __importDefault(require("../models/Draw"));
/**
 * Dải mã kỳ quay (drawCode) RIÊNG BIỆT, không chồng chéo giữa bất kỳ game nào.
 * Tất cả đều giữ định dạng #<chữ số> để tương thích tuyệt đối với Mobile/CMS/Backend.
 */
exports.DRAW_CODE_BASES = {
    // Xổ số Kiến Thiết / Lô Đề 3 Miền
    MB: 10000,
    MT: 20000,
    MN: 30000,
    // Vietlott & Điện toán định kỳ (10.000 mã/game => >27 năm không trùng)
    power_655: 110000,
    mega_645: 120000,
    max_3d: 130000,
    max_3d_pro: 140000,
    max_4d: 150000,
    lotto_535: 160000,
    lotto_570: 170000,
    mua_chung: 180000,
    // Điện toán & Lô tô (10.000 mã/game)
    dientoan_636: 210000,
    bao_636: 220000,
    than_tai_4: 230000,
    dientoan_123: 240000,
    loto_235: 250000,
    loto_cap: 260000,
    truot_loto: 270000,
    bao_loto_2: 280000,
    // Game quay nhanh (120+ kỳ/ngày => 1.000.000 mã/game)
    keno: 1000000,
    bingo18: 2000000,
};
const getDrawCodeBase = (gameCode) => {
    const code = String(gameCode || '').trim();
    if (exports.DRAW_CODE_BASES[code] !== undefined) {
        return exports.DRAW_CODE_BASES[code];
    }
    // Fallback deterministic range cho các game mới thêm sau này (300000..899000)
    let hash = 0;
    for (let i = 0; i < code.length; i++) {
        hash = (hash * 31 + code.charCodeAt(i)) % 600;
    }
    return 300000 + hash * 1000;
};
exports.getDrawCodeBase = getDrawCodeBase;
const getDrawCodeBandMax = (gameCode) => {
    const base = (0, exports.getDrawCodeBase)(gameCode);
    if (base >= 1000000)
        return base + 999999;
    return base + 9999;
};
exports.getDrawCodeBandMax = getDrawCodeBandMax;
const formatDrawCode = (num) => {
    return `#${num}`;
};
exports.formatDrawCode = formatDrawCode;
/**
 * Lấy tập hợp tất cả drawCode hiện đang tồn tại trên TOÀN BỘ hệ thống (mọi game).
 */
const loadAllExistingDrawCodes = async () => {
    const docs = await Draw_1.default.find({}).select('drawCode').lean();
    const set = new Set();
    for (const d of docs) {
        if (d.drawCode)
            set.add(String(d.drawCode).trim());
    }
    return set;
};
exports.loadAllExistingDrawCodes = loadAllExistingDrawCodes;
/**
 * Tính số bắt đầu tiếp theo (lastDrawNum) cho một game trong dải riêng của nó.
 * Không bao giờ rơi về số cũ nằm ngoài dải (tránh va chạm với game khác).
 */
const getGameLastDrawNum = async (gameId, gameCode) => {
    const base = (0, exports.getDrawCodeBase)(gameCode);
    const bandMax = (0, exports.getDrawCodeBandMax)(gameCode);
    const draws = await Draw_1.default.find({ game: gameId }).select('drawCode').lean();
    let maxInBand = base;
    for (const d of draws) {
        const match = String(d.drawCode || '').match(/^#?(\d+)$/);
        if (match) {
            const val = parseInt(match[1], 10);
            if (!isNaN(val) && val >= base && val <= bandMax) {
                if (val > maxInBand)
                    maxInBand = val;
            }
        }
    }
    return maxInBand;
};
exports.getGameLastDrawNum = getGameLastDrawNum;
/**
 * Sinh mã kỳ quay DUY NHẤT TOÀN HỆ THỐNG cho một game.
 */
const allocateNextUniqueDrawCode = (currentLastNum, globalExistingCodes) => {
    let num = currentLastNum;
    let code = '';
    do {
        num += 1;
        code = (0, exports.formatDrawCode)(num);
    } while (globalExistingCodes.has(code));
    globalExistingCodes.add(code);
    return { nextNum: num, drawCode: code };
};
exports.allocateNextUniqueDrawCode = allocateNextUniqueDrawCode;
