"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
const dotenv_1 = __importDefault(require("dotenv"));
const Game_1 = __importDefault(require("../models/Game"));
const Draw_1 = __importDefault(require("../models/Draw"));
const Order_1 = __importDefault(require("../models/Order"));
const Province_1 = __importDefault(require("../models/Province"));
const drawCodeHelper_1 = require("../utils/drawCodeHelper");
dotenv_1.default.config();
const isDryRun = process.argv.includes('--dry-run');
const getOrderGameTypesForGame = (gameCode) => {
    switch (gameCode) {
        case 'keno':
            return ['keno', 'bao_keno', 'clln_keno'];
        case 'dientoan_636':
            return ['dientoan_636'];
        case 'bao_636':
            return ['bao_636'];
        case 'than_tai_4':
            return ['than_tai_4', 'than_tai'];
        case 'dientoan_123':
            return ['dientoan_123', 'dt123', 'dientoan123'];
        case 'bingo18':
            return ['bingo18', 'bingo_18'];
        case 'max_3d':
            return ['max_3d', 'max_3d_plus'];
        case 'MB':
            return ['MB', 'mb', 'xoso_3mien', 'lode'];
        case 'MT':
            return ['MT', 'mt', 'xoso_3mien', 'lode'];
        case 'MN':
            return ['MN', 'mn', 'xoso_3mien', 'lode'];
        default:
            return [gameCode];
    }
};
const getVnDateStr = (d) => {
    return new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' });
};
async function main() {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vuaxoso';
    await mongoose_1.default.connect(mongoUri);
    console.log(`Connected to MongoDB. Mode: ${isDryRun ? 'DRY RUN (không ghi DB)' : 'EXECUTE (cập nhật DB)'}`);
    const [games, provinces, allDraws] = await Promise.all([
        Game_1.default.find({}).lean(),
        Province_1.default.find({}).lean(),
        Draw_1.default.find({}).sort({ closeTime: 1, createdAt: 1, _id: 1 }).lean(),
    ]);
    const gameById = new Map(games.map((g) => [String(g._id), g]));
    const provNameById = new Map();
    for (const p of provinces) {
        if (p.provinceId && p.name)
            provNameById.set(p.provinceId, p.name);
    }
    // Group draws by game
    const drawsByGame = new Map();
    for (const d of allDraws) {
        const gId = String(d.game);
        if (!drawsByGame.has(gId))
            drawsByGame.set(gId, []);
        drawsByGame.get(gId).push(d);
    }
    // Detect games needing renumbering: any draw outside its dedicated band or colliding globally
    const codeCount = new Map();
    for (const d of allDraws) {
        const code = String(d.drawCode || '').trim();
        codeCount.set(code, (codeCount.get(code) || 0) + 1);
    }
    const usedGlobalCodes = new Set();
    const renames = [];
    for (const [gId, list] of drawsByGame.entries()) {
        const game = gameById.get(gId);
        if (!game)
            continue;
        const base = (0, drawCodeHelper_1.getDrawCodeBase)(game.code);
        const bandMax = (0, drawCodeHelper_1.getDrawCodeBandMax)(game.code);
        const needsRenumber = list.some((d) => {
            const code = String(d.drawCode || '').trim();
            const match = code.match(/^#(\d+)$/);
            const num = match ? parseInt(match[1], 10) : NaN;
            const outsideBand = isNaN(num) || num < base || num > bandMax;
            const duplicated = (codeCount.get(code) || 0) > 1;
            return outsideBand || duplicated;
        });
        if (!needsRenumber) {
            for (const d of list)
                usedGlobalCodes.add(String(d.drawCode).trim());
            console.log(`✓ [SKIP] ${game.code} (${list.length} kỳ): đã nằm gọn trong dải riêng, không trùng.`);
            continue;
        }
        let nextNum = base;
        for (const d of list) {
            let newCode = '';
            do {
                nextNum += 1;
                newCode = (0, drawCodeHelper_1.formatDrawCode)(nextNum);
            } while (usedGlobalCodes.has(newCode));
            usedGlobalCodes.add(newCode);
            renames.push({
                drawId: d._id,
                gameCode: game.code,
                gameName: game.name,
                oldCode: String(d.drawCode || '').trim(),
                newCode,
                provinceId: d.provinceId,
                closeTime: d.closeTime,
            });
        }
        const first = renames[renames.length - list.length];
        const last = renames[renames.length - 1];
        console.log(`→ [PLAN] ${game.code} (${game.name}): ${list.length} kỳ → ${first.newCode} .. ${last.newCode}`);
    }
    console.log(`\nTổng số kỳ quay cần đổi mã: ${renames.length}`);
    if (renames.length === 0) {
        console.log('Không có kỳ quay nào bị trùng. Hoàn tất!');
        await mongoose_1.default.disconnect();
        return;
    }
    if (isDryRun) {
        console.log('DRY RUN hoàn tất. Chạy lại không có --dry-run để áp dụng.');
        await mongoose_1.default.disconnect();
        return;
    }
    // Bước 1: Đổi sang mã tạm để tránh đụng unique index { game, drawCode, provinceId }
    const tmpOps = renames.map((r) => ({
        updateOne: {
            filter: { _id: r.drawId },
            update: { $set: { drawCode: `#TMP_${r.drawId.toString()}` } },
        },
    }));
    await Draw_1.default.bulkWrite(tmpOps);
    // Bước 2: Gán mã mới duy nhất toàn hệ thống
    const finalOps = renames.map((r) => ({
        updateOne: {
            filter: { _id: r.drawId },
            update: { $set: { drawCode: r.newCode } },
        },
    }));
    await Draw_1.default.bulkWrite(finalOps);
    console.log(`✅ Đã cập nhật ${renames.length} Draw sang mã mới duy nhất.`);
    // Bước 3: Đồng bộ lại toàn bộ Order trỏ đến các Draw đã đổi mã (snapshot chống ghi đè chéo)
    const touchedOrderIds = new Set();
    let ordersUpdated = 0;
    for (const r of renames) {
        const idStr = r.drawId.toString();
        // 3a. Đơn trỏ trực tiếp bằng ObjectId
        const byObjId = await Order_1.default.find({ drawId: idStr }).select('_id').lean();
        if (byObjId.length > 0) {
            const ids = byObjId.map((o) => o._id);
            const resObj = await Order_1.default.updateMany({ _id: { $in: ids } }, { $set: { drawCode: r.newCode } });
            ordersUpdated += resObj.modifiedCount || 0;
            ids.forEach((oid) => touchedOrderIds.add(String(oid)));
        }
    }
    for (const r of renames) {
        // 3b. Đơn trỏ bằng drawCode cũ (lọc đúng gameType & tỉnh/ngày nếu là đài kiến thiết/lô đề)
        if (!r.oldCode)
            continue;
        const gameTypes = getOrderGameTypesForGame(r.gameCode);
        const rawOld = r.oldCode.replace(/^#/, '');
        const oldVariants = [r.oldCode, rawOld];
        const baseFilter = { gameType: { $in: gameTypes } };
        if (['MB', 'MT', 'MN'].includes(r.gameCode)) {
            const vnDate = getVnDateStr(r.closeTime);
            baseFilter.drawDate = vnDate;
            if (r.provinceId && r.gameCode !== 'MB') {
                const pName = provNameById.get(r.provinceId);
                if (pName)
                    baseFilter.provinceName = pName;
            }
        }
        const candidates = await Order_1.default.find({
            ...baseFilter,
            $or: [{ drawId: { $in: oldVariants } }, { drawCode: { $in: oldVariants } }],
        })
            .select('_id drawId drawCode')
            .lean();
        for (const o of candidates) {
            const oKey = String(o._id);
            if (touchedOrderIds.has(oKey))
                continue;
            touchedOrderIds.add(oKey);
            const updateFields = { drawCode: r.newCode };
            if (oldVariants.includes(String(o.drawId || '').trim())) {
                updateFields.drawId = r.newCode;
            }
            const resOne = await Order_1.default.updateOne({ _id: o._id }, { $set: updateFields });
            ordersUpdated += resOne.modifiedCount || 0;
        }
    }
    console.log(`✅ Đã đồng bộ ${ordersUpdated} cập nhật liên kết trên collection Orders.`);
    // Bước 4: Kiểm chứng lại toàn bộ DB không còn bất kỳ mã trùng nào
    const remainingDups = await Draw_1.default.aggregate([
        { $group: { _id: '$drawCode', count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
    ]);
    console.log(`🔍 Kiểm tra sau migration — số drawCode còn trùng trên toàn DB: ${remainingDups.length}`);
    if (remainingDups.length > 0) {
        console.log('Cảnh báo các mã còn trùng:', remainingDups);
    }
    await mongoose_1.default.disconnect();
}
main().catch((err) => {
    console.error('Migration error:', err);
    process.exit(1);
});
