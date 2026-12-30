"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateOrderAdmin = exports.getOrderSummary = exports.getAllOrders = exports.getOrderById = exports.getMyOrders = exports.createOrder = exports.checkoutOrders = void 0;
const orderIdGenerator_1 = require("../utils/orderIdGenerator");
const gameSchedule_1 = require("../utils/gameSchedule");
const checkoutOrders = async (req, res) => {
    try {
        const rawOrdersInput = req.body.orders || req.body.items || [];
        if (!Array.isArray(rawOrdersInput) || rawOrdersInput.length === 0) {
            return res.status(400).json({ message: "Giỏ hàng trống" });
        }
        // Tự động tách mọi yêu cầu nhiều kỳ (drawIds.length > 1) thành từng vé riêng biệt cho từng kỳ quay
        const rawOrders = [];
        for (const ord of rawOrdersInput) {
            const ids = Array.isArray(ord?.drawIds) ? ord.drawIds.filter((id) => Boolean(id)) : [];
            if (ids.length > 1) {
                const codes = Array.isArray(ord.drawCodes) ? ord.drawCodes : [];
                const dates = Array.isArray(ord.drawDates) ? ord.drawDates : [];
                const cleanPlayType = typeof ord.playType === "string"
                    ? ord.playType.replace(/\s*\(\d+\s*kỳ\)\s*$/i, "").trim()
                    : ord.playType;
                ids.forEach((dId, idx) => {
                    rawOrders.push({
                        ...ord,
                        drawIds: undefined,
                        drawCodes: undefined,
                        drawDates: undefined,
                        drawId: dId,
                        drawCode: codes[idx] ?? ord.drawCode,
                        drawDate: dates[idx] ?? ord.drawDate,
                        playType: cleanPlayType || ord.playType,
                    });
                });
            }
            else if (ids.length === 1) {
                const codes = Array.isArray(ord.drawCodes) ? ord.drawCodes : [];
                const dates = Array.isArray(ord.drawDates) ? ord.drawDates : [];
                rawOrders.push({
                    ...ord,
                    drawIds: undefined,
                    drawCodes: undefined,
                    drawDates: undefined,
                    drawId: ids[0] || ord.drawId,
                    drawCode: codes[0] ?? ord.drawCode,
                    drawDate: dates[0] ?? ord.drawDate,
                });
            }
            else {
                rawOrders.push(ord);
            }
        }
        const now = new Date();
        const vnTimeStr = now.toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" });
        const vnDate = new Date(vnTimeStr);
        const [user, allGames, allProvinces] = await Promise.all([
            User_1.default.findById(req.user.id),
            Game_1.default.find({}).select('_id code name').lean(),
            Province_1.default.find({}).lean()
        ]);
        if (!user) {
            return res.status(400).json({ message: "Người dùng không tồn tại" });
        }
        const gameCache = {};
        const gameMapByCode = new Map();
        const gameMapById = new Map();
        allGames.forEach((g) => {
            if (g.code) {
                gameCache[g.code] = g;
                gameMapByCode.set(g.code.toLowerCase(), g);
            }
            gameMapById.set(g._id.toString(), g);
        });
        const relatedGameIds = allGames
            .filter((g) => ["xoso_3mien", "lode", "MB", "MT", "MN", "mb", "mt", "mn"].includes(g.code))
            .map((g) => g._id);
        const provinceCache = {};
        const provMap = new Map();
        allProvinces.forEach((p) => {
            if (p.provinceId) {
                provMap.set(p.provinceId.toLowerCase(), p);
                provinceCache[p.provinceId] = p;
            }
            if (p.code)
                provMap.set(p.code.toLowerCase(), p);
            if (p.name)
                provMap.set(p.name.toLowerCase().trim(), p);
        });
        const drawCache = {};
        let totalBatchCost = 0;
        const preparedOrders = [];
        for (const rawOrd of rawOrders) {
            const gameType = rawOrd.gameType || rawOrd.gameId;
            const playType = rawOrd.playType || rawOrd.subCategory || rawOrd.category || "Cơ bản";
            let drawId = rawOrd.drawId || "DUMMY_DRAW_ID";
            let drawCode = rawOrd.drawCode;
            const provinceName = rawOrd.provinceName;
            const drawDate = rawOrd.drawDate;
            const items = Array.isArray(rawOrd.items) ? rawOrd.items : (rawOrd.numbers ? [{
                    id: "A",
                    numbers: Array.isArray(rawOrd.numbers) ? rawOrd.numbers : [rawOrd.numbers],
                    cost: (rawOrd.cost || 10000) * (rawOrd.quantity || 1),
                    baseCost: rawOrd.baseCost || rawOrd.cost || 10000,
                    unitAmount: rawOrd.unitAmount || rawOrd.cost || 10000,
                    multiplier: rawOrd.multiplier || 10000,
                }] : []);
            if (!gameType || items.length === 0)
                continue;
            let ordCost = 0;
            items.forEach((it) => { ordCost += (Number(it.cost) || 0); });
            totalBatchCost += ordCost;
            // Resolve draw / time limit
            if (gameType.startsWith("kienthiet_")) {
                const provinceId = gameType.replace("kienthiet_", "");
                const todayDay = String(vnDate.getDate()).padStart(2, "0");
                const todayMonth = String(vnDate.getMonth() + 1).padStart(2, "0");
                const todayYear = vnDate.getFullYear();
                const todayStr = `${todayDay}/${todayMonth}/${todayYear}`;
                const targetDateStr = (drawId || "").substring(0, 10);
                if (targetDateStr === todayStr) {
                    const currentMinutes = vnDate.getHours() * 60 + vnDate.getMinutes();
                    if (!provinceCache[provinceId]) {
                        provinceCache[provinceId] = await Province_1.default.findOne({ provinceId });
                    }
                    const province = provinceCache[provinceId];
                    if (province) {
                        if (!gameCache[province.region]) {
                            gameCache[province.region] = await Game_1.default.findOne({ code: province.region }).lean();
                        }
                        const regionCutoff = (0, gameSchedule_1.getGameCutoff)(gameCache[province.region], province.region);
                        if (currentMinutes >= regionCutoff.minutes) {
                            return res.status(400).json({ message: `Đài ${province.name || provinceId} đã quá thời gian chốt vé hôm nay (${regionCutoff.formatted}).` });
                        }
                    }
                }
            }
            else {
                const isMbDerivedDienToan = ['loto_235', 'loto_cap', 'bao_loto_2', 'truot_loto'].includes(gameType);
                if (isMbDerivedDienToan) {
                    const todayDay = String(vnDate.getDate()).padStart(2, "0");
                    const todayMonth = String(vnDate.getMonth() + 1).padStart(2, "0");
                    const todayYear = vnDate.getFullYear();
                    const todayStr = `${todayDay}/${todayMonth}/${todayYear}`;
                    const targetDateStr = (drawDate || (typeof drawId === "string" && /^\d{2}\/\d{2}\/\d{4}/.test(drawId) ? drawId : "")).substring(0, 10);
                    if (targetDateStr === todayStr) {
                        if (!gameCache['MB']) {
                            gameCache['MB'] = await Game_1.default.findOne({ code: 'MB' }).lean();
                        }
                        const mbCutoff = (0, gameSchedule_1.getGameCutoff)(gameCache['MB'], 'MB');
                        const currentMinutes = vnDate.getHours() * 60 + vnDate.getMinutes();
                        if (currentMinutes >= mbCutoff.minutes) {
                            return res.status(400).json({ message: `Đã quá thời gian chốt vé (${mbCutoff.formatted}) của ngày hôm nay. Vui lòng mua vé cho kỳ quay kế tiếp.` });
                        }
                    }
                }
                const cacheKey = `${gameType}_${drawId}_${provinceName || ""}_${drawDate || ""}`;
                if (!drawCache[cacheKey]) {
                    const searchGameCode = ['loto_235', 'loto_cap', 'truot_loto', 'bao_loto_2'].includes(gameType)
                        ? 'MB'
                        : ((gameType === "bao_keno" || gameType === "clln_keno") ? "keno" : gameType);
                    if (!gameCache[searchGameCode]) {
                        gameCache[searchGameCode] = await Game_1.default.findOne({ code: searchGameCode });
                    }
                    const gameDoc = gameCache[searchGameCode];
                    let draw = null;
                    const isLodeOrRegion = ["xoso_3mien", "lode", "MB", "MT", "MN", "mb", "mt", "mn"].includes(searchGameCode) || ['loto_235', 'loto_cap', 'truot_loto', 'bao_loto_2'].includes(gameType);
                    const isScheduledDate = (typeof drawId === "string" && (drawId.startsWith("sched_") || /^\d{2}\/\d{2}\/\d{4}/.test(drawId))) || (drawDate && /^\d{2}\/\d{2}\/\d{4}/.test(drawDate));
                    if (drawId === "DUMMY_DRAW_ID") {
                        if (gameDoc) {
                            draw = await Draw_1.default.findOne({ game: gameDoc._id, status: "open", closeTime: { $gt: now } }).sort({ closeTime: 1 });
                        }
                    }
                    else if (mongoose_1.default.Types.ObjectId.isValid(drawId)) {
                        draw = await Draw_1.default.findById(drawId);
                    }
                    else if (typeof drawId === "string" && drawId.trim().length > 0) {
                        const cleanCode = drawId.startsWith("#") ? drawId : `#${drawId}`;
                        if (isLodeOrRegion) {
                            draw = await Draw_1.default.findOne({ game: { $in: relatedGameIds }, drawCode: { $in: [drawId, cleanCode] } });
                        }
                        else if (gameDoc) {
                            draw = await Draw_1.default.findOne({ game: gameDoc._id, drawCode: { $in: [drawId, cleanCode] } });
                        }
                        if (!draw) {
                            draw = await Draw_1.default.findOne({ drawCode: { $in: [drawId, cleanCode] } });
                        }
                    }
                    if (!draw && gameDoc) {
                        const rawSearchStr = `${drawId || ''} ${drawDate || ''}`;
                        const matchCode = rawSearchStr.match(/#\d+/);
                        if (matchCode) {
                            const codeVariant = matchCode[0];
                            const rawNum = codeVariant.replace(/^#/, '');
                            draw = await Draw_1.default.findOne({
                                game: gameDoc._id,
                                drawCode: { $in: [codeVariant, rawNum, `#${rawNum.padStart(5, '0')}`, rawNum.padStart(5, '0')] }
                            });
                        }
                    }
                    if (!draw && (gameType === 'bingo18' || gameType === 'bingo_18') && gameDoc) {
                        draw = await Draw_1.default.findOne({
                            game: gameDoc._id,
                            status: 'open',
                            closeTime: { $gt: now }
                        }).sort({ closeTime: 1 });
                    }
                    if (draw && isLodeOrRegion && (draw.status !== "open" || now > draw.closeTime)) {
                        draw = null;
                    }
                    // Khớp kỳ quay theo ngày và đài đối với Lô Đề / XSKT nếu chưa tìm thấy draw theo drawId
                    if (!draw && isLodeOrRegion) {
                        const targetDateStr = drawDate || (typeof drawId === "string" && /^\d{2}\/\d{2}\/\d{4}/.test(drawId) ? drawId : null);
                        if (targetDateStr) {
                            const dateParts = targetDateStr.split('/');
                            if (dateParts.length === 3) {
                                const day = parseInt(dateParts[0], 10);
                                const month = parseInt(dateParts[1], 10);
                                const year = parseInt(dateParts[2], 10);
                                const startOfDay = new Date(Date.UTC(year, month - 1, day, 0 - 7, 0, 0));
                                const endOfDay = new Date(Date.UTC(year, month - 1, day, 23 - 7, 59, 59, 999));
                                let provCode = null;
                                if (provinceName) {
                                    const prov = provMap.get(provinceName.trim().toLowerCase());
                                    if (prov)
                                        provCode = prov.provinceId;
                                }
                                if (provCode) {
                                    draw = await Draw_1.default.findOne({
                                        game: { $in: relatedGameIds },
                                        provinceId: { $in: [provCode, provinceName] },
                                        closeTime: { $gte: startOfDay, $lte: endOfDay },
                                        status: "open",
                                        $or: [{ closeTime: { $gt: now } }]
                                    }).sort({ closeTime: 1 });
                                }
                                if (!draw) {
                                    draw = await Draw_1.default.findOne({
                                        game: { $in: relatedGameIds },
                                        closeTime: { $gte: startOfDay, $lte: endOfDay },
                                        status: "open",
                                        $or: [{ closeTime: { $gt: now } }]
                                    }).sort({ closeTime: 1 });
                                }
                            }
                        }
                    }
                    if (isLodeOrRegion && !draw) {
                        // Đối với vé lô đề khi chưa có kỳ quay open từ CMS, giữ nguyên targetDateStr làm drawId/drawDate
                        const targetDateStr = drawDate || (typeof drawId === "string" && /^\d{2}\/\d{2}\/\d{4}/.test(drawId) ? drawId : null);
                        drawId = (typeof drawId === "string" && drawId.startsWith("#")) ? drawId : (targetDateStr || drawDate || (typeof drawId === "string" ? drawId.replace("sched_", "") : drawId));
                        drawCode = (typeof drawCode === "string" && drawCode.startsWith("#")) ? drawCode : undefined;
                    }
                    else {
                        if (!draw || draw.status !== "open" || now > draw.closeTime) {
                            if (gameDoc) {
                                const fallbackDraw = await Draw_1.default.findOne({ game: gameDoc._id, status: "open", closeTime: { $gt: now } }).sort({ closeTime: 1 });
                                if (fallbackDraw)
                                    draw = fallbackDraw;
                            }
                        }
                    }
                    drawCache[cacheKey] = {
                        drawId: draw ? draw._id : drawId,
                        drawCode: (draw && draw.drawCode) ? draw.drawCode : drawCode
                    };
                }
                drawId = drawCache[cacheKey]?.drawId || drawCache[cacheKey];
                if (drawCache[cacheKey]?.drawCode) {
                    drawCode = drawCache[cacheKey].drawCode;
                }
            }
            preparedOrders.push({
                gameType,
                playType,
                drawId,
                drawCode,
                provinceName,
                drawDate,
                items,
                totalCost: ordCost,
            });
        }
        if (preparedOrders.length === 0) {
            return res.status(400).json({ message: "Không có vé hợp lệ trong giỏ hàng" });
        }
        if (user.balance < totalBatchCost) {
            return res.status(400).json({ message: `Số dư không đủ! Tổng tiền: ${totalBatchCost.toLocaleString("vi-VN")} đ, số dư: ${user.balance.toLocaleString("vi-VN")} đ.` });
        }
        // Deduct user balance once
        const balanceBefore = user.balance;
        user.balance -= totalBatchCost;
        const balanceAfter = user.balance;
        await user.save();
        const rawIp = req.headers["x-forwarded-for"] || req.socket?.remoteAddress || req.ip || "";
        const ipAddress = Array.isArray(rawIp) ? rawIp[0] : (typeof rawIp === "string" ? rawIp.split(",")[0].trim() : rawIp);
        const loginDevice = req.headers["user-agent"] || "";
        // Clear cart immediately ONLY if this checkout explicitly requested clearing cart (e.g. from Cart checkout)
        if (req.body.clearCart === true) {
            await Cart_1.default.findOneAndUpdate({ user: req.user.id }, { items: [] }).catch(() => { });
        }
        // Prepare all order documents with concise auto-incrementing orderId (a_0000001...)
        const orderIds = await (0, orderIdGenerator_1.getNextOrderIds)(preparedOrders.length);
        let runningBalance = balanceBefore;
        const orderDocs = preparedOrders.map((ord, idx) => {
            const ordBefore = runningBalance;
            runningBalance -= ord.totalCost;
            const ordAfter = runningBalance;
            return {
                balanceBefore: ordBefore,
                balanceAfter: ordAfter,
                user: req.user.id,
                orderId: orderIds[idx],
                gameType: ord.gameType,
                playType: ord.playType,
                drawId: ord.drawId,
                drawCode: ord.drawCode,
                provinceName: ord.provinceName,
                drawDate: ord.drawDate,
                items: ord.items,
                totalCost: ord.totalCost,
                status: "pending",
                ipAddress: ipAddress,
                loginDevice: loginDevice
            };
        });
        const createdOrders = await Order_1.default.insertMany(orderDocs);
        // Kien Thiet tickets update in background
        (async () => {
            try {
                for (const ord of preparedOrders) {
                    if (ord.gameType.startsWith("kienthiet_")) {
                        const provinceId = ord.gameType.replace("kienthiet_", "");
                        const nums = ord.items.flatMap((item) => item.numbers.flatMap((n) => n.split(" ")));
                        const numCounts = {};
                        nums.forEach((n) => { numCounts[n] = (numCounts[n] || 0) + 1; });
                        for (const [num, count] of Object.entries(numCounts)) {
                            const ticket = await Ticket_1.default.findOne({ provinceId, number: num, isSold: false });
                            if (ticket) {
                                const isSpecial = num.toLowerCase().startsWith("x");
                                const currentMult = ticket.multiplier || 1;
                                if (isSpecial) {
                                    ticket.isSold = true;
                                    ticket.multiplier = 0;
                                }
                                else {
                                    const newMult = currentMult - count;
                                    if (newMult <= 0) {
                                        ticket.isSold = true;
                                        ticket.multiplier = 0;
                                    }
                                    else {
                                        ticket.multiplier = newMult;
                                    }
                                }
                                await ticket.save();
                            }
                        }
                    }
                }
            }
            catch (e) {
                console.error("Error updating tickets in checkoutOrders:", e);
            }
        })();
        const GAME_NAMES_MAP = {
            power_655: "POWER 6/55",
            mega_645: "MEGA 6/45",
            keno: "KENO",
            bao_keno: "BAO KENO",
            clln_keno: "KENO CHẴN LẺ / LỚN NHỎ",
            max_3d: "MAX 3D",
            max_3d_pro: "MAX 3D PRO",
            max_4d: "MAX 4D",
            bingo18: "BINGO 18",
            lotto_535: "LOTTO 5/35",
            lotto_570: "LOTTO 5/70",
            loto_235: "LÔ TÔ 2-3-5",
            loto_cap: "LÔ TÔ CẶP SỐ",
            dientoan_636: "ĐIỆN TOÁN 6X36",
            than_tai_4: "ĐIỆN TOÁN THẦN TÀI",
            dientoan_123: "ĐIỆN TOÁN 1*2*3",
            truot_loto: "TRƯỢT LÔ TÔ",
            MB: "LÔ ĐỀ MIỀN BẮC",
            MT: "LÔ ĐỀ MIỀN TRUNG",
            MN: "LÔ ĐỀ MIỀN NAM",
        };
        // Tạo thông báo riêng biệt cho từng vé đã mua bằng batch insert không gây block response
        const notificationDocs = createdOrders.map((ord) => {
            let gameTitle = GAME_NAMES_MAP[ord.gameType] || ord.gameType;
            if (ord.gameType && ord.gameType.startsWith("kienthiet_")) {
                const provCode = ord.gameType.replace("kienthiet_", "").toUpperCase();
                gameTitle = `XSKT ${ord.provinceName || provCode}`;
            }
            else if (gameCache[ord.gameType]?.name) {
                gameTitle = gameCache[ord.gameType].name;
            }
            else if (gameMapByCode.get(ord.gameType?.toLowerCase())?.name) {
                gameTitle = gameMapByCode.get(ord.gameType?.toLowerCase()).name;
            }
            return {
                user: user._id,
                title: "Mua vé thành công",
                body: `Bạn đã thanh toán thành công vé ${gameTitle} (#${ord.orderId}). Tiền thanh toán: ${(ord.totalCost || 0).toLocaleString("vi-VN")} đ`,
                type: "order",
                category: "important",
                orderId: ord._id.toString()
            };
        });
        if (notificationDocs.length > 0) {
            Notification_1.default.insertMany(notificationDocs, { ordered: false }).catch(() => { });
        }
        // Send single email containing full, clearly separated details of each ticket in background
        (async () => {
            try {
                const alertEmail = process.env.ADMIN_ALERT_EMAIL || "developervnteam@gmail.com";
                const orderDateStr = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
                const drawIdsToFetch = createdOrders
                    .map((o) => o.drawId)
                    .filter((d) => d && mongoose_1.default.Types.ObjectId.isValid(d));
                const drawsList = await Draw_1.default.find({ _id: { $in: drawIdsToFetch } }).select("_id drawCode").lean();
                const drawMap = new Map();
                drawsList.forEach((d) => drawMap.set(d._id.toString(), d.drawCode));
                const ticketCardsHtml = createdOrders.map((ord, idx) => {
                    let gameTitle = GAME_NAMES_MAP[ord.gameType] || ord.gameType;
                    if (ord.gameType.startsWith("kienthiet_")) {
                        const provCode = ord.gameType.replace("kienthiet_", "").toUpperCase();
                        gameTitle = `XỔ SỐ KIẾN THIẾT - ${ord.provinceName || provCode}`;
                    }
                    else if (gameCache[ord.gameType]?.name) {
                        gameTitle = gameCache[ord.gameType].name;
                    }
                    let displayDraw = ord.drawDate || ord.drawId;
                    if (ord.drawId && drawMap.has(ord.drawId.toString())) {
                        displayDraw = drawMap.get(ord.drawId.toString());
                    }
                    const itemsListHtml = (ord.items || []).map((it) => {
                        let numStr = "";
                        if (Array.isArray(it.numbers)) {
                            if (it.numbers.length > 25) {
                                numStr = `${it.numbers.slice(0, 25).join(", ")} ... (+${it.numbers.length - 25} số khác)`;
                            }
                            else {
                                numStr = it.numbers.join(", ");
                            }
                        }
                        else {
                            numStr = String(it.numbers || "");
                        }
                        return `
            <li style="margin-bottom: 5px; font-size: 13px;">
              ${it.playType && it.playType !== ord.playType ? `<span style="background: #EBF3FF; color: #007AFF; padding: 2px 6px; border-radius: 4px; font-size: 11px; margin-right: 4px;">${it.playType}</span>` : ""}
              <strong>${it.id ? `${it.id}: ` : ""}</strong>
              <span style="font-weight: bold; color: #0F2942; font-size: 14px;">${numStr}</span>
              ${it.specialNumbers && it.specialNumbers.length > 0 ? ` | <span style="color: #FF5C00; font-weight: bold;">${it.specialNumbers.join(", ")}</span>` : ""}
              - <span style="color: #E51F27; font-weight: bold;">${(Number(it.cost) || 0).toLocaleString("vi-VN")} đ</span>
            </li>
          `;
                    }).join("");
                    return `
            <div style="border: 1px solid #D0D7DE; border-radius: 6px; padding: 12px 14px; margin-bottom: 12px; background-color: #FAFAFA;">
              <table style="width: 100%; border-bottom: 1px dashed #DDD; padding-bottom: 8px; margin-bottom: 8px;">
                <tr>
                  <td style="text-align: left;">
                    <span style="background-color: #E51F27; color: #FFF; font-weight: bold; font-size: 11px; padding: 2px 8px; border-radius: 4px; margin-right: 6px;">VÉ #${idx + 1}</span>
                    <strong style="color: #0A3B7C; font-size: 14px;">${gameTitle}</strong>
                    ${ord.provinceName ? `<span style="color: #555; font-size: 12px;"> (${ord.provinceName})</span>` : ""}
                  </td>
                  <td style="text-align: right;">
                    <span style="color: #007AFF; font-weight: bold; font-size: 13px;">#${ord.orderId}</span>
                  </td>
                </tr>
              </table>

              <table style="width: 100%; font-size: 13px; color: #444; margin-bottom: 8px;">
                <tr>
                  <td style="width: 50%;"><strong>Loại cược:</strong> ${ord.playType || "Vé cơ bản"}</td>
                  <td style="width: 50%;"><strong>Kỳ quay / Ngày:</strong> ${displayDraw || "Đang cập nhật"}</td>
                </tr>
              </table>

              <div style="background-color: #FFF; border: 1px solid #EAEAEA; border-radius: 4px; padding: 8px 10px; margin-bottom: 6px;">
                <div style="font-size: 12px; font-weight: bold; color: #666; margin-bottom: 4px; text-transform: uppercase;">Dãy số đặt:</div>
                <ul style="margin: 0; padding-left: 18px;">
                  ${itemsListHtml}
                </ul>
              </div>

              <div style="text-align: right; font-size: 13px;">
                Tiền vé: <strong style="color: #E51F27; font-size: 15px;">${(ord.totalCost || 0).toLocaleString("vi-VN")} đ</strong>
              </div>
            </div>
          `;
                }).join("");
                const emailHtml = `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 650px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; padding: 20px; background-color: #FFFFFF;">
            <h2 style="color: #E51F27; margin-top: 0; border-bottom: 2px solid #E51F27; padding-bottom: 10px;">
              Có đơn cược mới (${createdOrders.length} vé)!
            </h2>
            <div style="background-color: #F0F7FF; border-left: 4px solid #007AFF; padding: 10px 14px; margin-bottom: 18px; border-radius: 4px;">
              <p style="margin: 4px 0;"><strong>Khách hàng:</strong> ${user.name} (${user.phone})</p>
              <p style="margin: 4px 0;"><strong>Tổng số vé:</strong> <span style="color: #007AFF; font-weight: bold; font-size: 15px;">${createdOrders.length} vé</span></p>
              <p style="margin: 4px 0;"><strong>Tổng tiền thanh toán:</strong> <span style="color: #E51F27; font-size: 17px; font-weight: bold;">${totalBatchCost.toLocaleString("vi-VN")} đ</span></p>
              <p style="margin: 4px 0;"><strong>Thời gian cược:</strong> ${orderDateStr}</p>
            </div>

            <h3 style="color: #0F2942; border-bottom: 1px solid #eee; padding-bottom: 6px; margin-top: 20px;">
              Chi tiết từng vé (${createdOrders.length} vé):
            </h3>

            <div style="margin-top: 14px;">
              ${ticketCardsHtml}
            </div>

            <div style="margin-top: 20px; padding: 12px; background-color: #FFF8E6; border: 1px solid #FFE58F; border-radius: 6px; text-align: center;">
              <span style="font-size: 14px; color: #874D00;">Tổng cộng đơn hàng: <strong>${createdOrders.length} vé</strong> - Tổng tiền: <strong style="color: #E51F27; font-size: 16px;">${totalBatchCost.toLocaleString("vi-VN")} đ</strong></span>
            </div>
          </div>
        `;
                await (0, sendEmail_1.sendEmail)(alertEmail, `[Vua Xổ Số] Đơn cược mới (${createdOrders.length} vé) - Khách: ${user.name} (${user.phone})`, emailHtml);
            }
            catch (err) {
                console.error("Failed to send batch order email:", err);
            }
        })();
        const orderSummaries = createdOrders.map((ord) => ({
            _id: ord._id,
            orderId: ord.orderId,
            gameType: ord.gameType,
            playType: ord.playType,
            totalCost: ord.totalCost,
            status: ord.status,
            drawId: ord.drawId,
            drawCode: ord.drawCode,
            provinceName: ord.provinceName,
        }));
        return res.status(201).json({
            success: true,
            message: `Thanh toán thành công ${createdOrders.length} vé!`,
            orders: orderSummaries,
            totalCost: totalBatchCost,
            newBalance: user.balance
        });
    }
    catch (error) {
        console.error("checkoutOrders error:", error);
        return res.status(500).json({ message: error.message || "Lỗi xử lý thanh toán" });
    }
};
exports.checkoutOrders = checkoutOrders;
const AdminLog_1 = __importDefault(require("../models/AdminLog"));
const mongoose_1 = __importDefault(require("mongoose"));
const Draw_1 = __importDefault(require("../models/Draw"));
const Game_1 = __importDefault(require("../models/Game"));
const Notification_1 = __importDefault(require("../models/Notification"));
const Order_1 = __importDefault(require("../models/Order"));
const Cart_1 = __importDefault(require("../models/Cart"));
const Province_1 = __importDefault(require("../models/Province"));
const Ticket_1 = __importDefault(require("../models/Ticket"));
const User_1 = __importDefault(require("../models/User"));
const BalanceHistory_1 = __importDefault(require("../models/BalanceHistory"));
const Transaction_1 = __importDefault(require("../models/Transaction"));
const sendEmail_1 = require("../utils/sendEmail");
const EncryptionHelper_1 = require("../utils/EncryptionHelper");
const prizeService_1 = require("../services/prizeService");
const bingo18Utils_1 = require("../utils/bingo18Utils");
const createOrder = async (req, res) => {
    if (Array.isArray(req.body.orders)) {
        return (0, exports.checkoutOrders)(req, res);
    }
    try {
        let { gameType, drawId, items, playType, provinceName, drawDate } = req.body;
        // items: [{ numbers: ['12', '34'], cost: 10000 }]
        if (!gameType || !items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ message: 'Giỏ hàng trống' });
        }
        // --- CHECK TIME LIMIT ---
        const now = new Date();
        const vnTimeStr = now.toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" });
        const vnDate = new Date(vnTimeStr);
        const todayDay = String(vnDate.getDate()).padStart(2, '0');
        const todayMonth = String(vnDate.getMonth() + 1).padStart(2, '0');
        const todayYear = vnDate.getFullYear();
        const todayStr = `${todayDay}/${todayMonth}/${todayYear}`;
        // For Kien Thiet
        if (gameType.startsWith('kienthiet_')) {
            const provinceId = gameType.replace('kienthiet_', ''); // e.g., "05/08/2026"
            // The `drawId` from frontend for Kien Thiet is usually the date string e.g. "05/08/2026" (or "05/08/2026 (Hôm nay)")
            // Wait, the client sends "05/08/2026 (Hôm nay)" or just "05/08/2026" ?
            // Let's just extract the date part (first 10 chars)
            const targetDateStr = (drawId || '').substring(0, 10);
            if (targetDateStr === todayStr) {
                const currentMinutes = vnDate.getHours() * 60 + vnDate.getMinutes();
                const province = await Province_1.default.findOne({ provinceId });
                if (province) {
                    const regionGame = await Game_1.default.findOne({ code: province.region }).lean();
                    const regionCutoff = (0, gameSchedule_1.getGameCutoff)(regionGame, province.region);
                    if (currentMinutes >= regionCutoff.minutes) {
                        return res.status(400).json({ message: `Đã quá thời gian chốt vé tự động (${regionCutoff.formatted}) của ngày hôm nay. Vui lòng mua vé cho kỳ quay sau.` });
                    }
                }
            }
        }
        else {
            // For Vietlott / Dien Toan
            let draw;
            const searchGameCode = ['loto_235', 'loto_cap', 'truot_loto', 'bao_loto_2'].includes(gameType)
                ? 'MB'
                : ((gameType === 'bao_keno' || gameType === 'clln_keno') ? 'keno' : gameType);
            const gameDoc = await Game_1.default.findOne({ code: searchGameCode });
            const isLodeOrRegion = ["xoso_3mien", "lode", "MB", "MT", "MN", "mb", "mt", "mn"].includes(searchGameCode) || ['loto_235', 'loto_cap', 'truot_loto', 'bao_loto_2'].includes(gameType);
            const isMbDerivedDienToan = ['loto_235', 'loto_cap', 'bao_loto_2', 'truot_loto'].includes(gameType);
            const isScheduledDate = (typeof drawId === "string" && (drawId.startsWith("sched_") || /^\d{2}\/\d{2}\/\d{4}/.test(drawId))) || (drawDate && /^\d{2}\/\d{2}\/\d{4}/.test(drawDate));
            if (isMbDerivedDienToan) {
                const targetDateStr = (drawDate || (typeof drawId === 'string' && /^\d{2}\/\d{2}\/\d{4}/.test(drawId) ? drawId : '')).substring(0, 10);
                if (targetDateStr === todayStr) {
                    const mbGame = await Game_1.default.findOne({ code: 'MB' }).lean();
                    const mbCutoff = (0, gameSchedule_1.getGameCutoff)(mbGame, 'MB');
                    const currentMinutes = vnDate.getHours() * 60 + vnDate.getMinutes();
                    if (currentMinutes >= mbCutoff.minutes) {
                        return res.status(400).json({ message: `Đã quá thời gian chốt vé (${mbCutoff.formatted}) của ngày hôm nay. Vui lòng mua vé cho kỳ quay kế tiếp.` });
                    }
                }
            }
            if (drawId === 'DUMMY_DRAW_ID') {
                if (!gameDoc) {
                    return res.status(400).json({ message: 'Không tìm thấy loại hình vé số này' });
                }
                draw = await Draw_1.default.findOne({ game: gameDoc._id, status: 'open', closeTime: { $gt: now } }).sort({ closeTime: 1 });
            }
            else if (mongoose_1.default.Types.ObjectId.isValid(drawId)) {
                draw = await Draw_1.default.findById(drawId);
            }
            else if (typeof drawId === 'string' && drawId.trim().length > 0) {
                const cleanCode = drawId.startsWith('#') ? drawId : `#${drawId}`;
                if (isLodeOrRegion) {
                    const relatedGames = await Game_1.default.find({ code: { $in: ["xoso_3mien", "lode", "MB", "MT", "MN", "mb", "mt", "mn"] } }).select("_id");
                    const relatedGameIds = relatedGames.map(g => g._id);
                    draw = await Draw_1.default.findOne({ game: { $in: relatedGameIds }, drawCode: { $in: [drawId, cleanCode] } });
                }
                else if (gameDoc) {
                    draw = await Draw_1.default.findOne({ game: gameDoc._id, drawCode: { $in: [drawId, cleanCode] } });
                }
                if (!draw) {
                    draw = await Draw_1.default.findOne({ drawCode: { $in: [drawId, cleanCode] } });
                }
                if (!draw && gameDoc && drawDate) {
                    const matchCode = String(drawDate).match(/#\d+/);
                    if (matchCode) {
                        const codeVariant = matchCode[0];
                        const rawNum = codeVariant.replace(/^#/, '');
                        draw = await Draw_1.default.findOne({
                            game: gameDoc._id,
                            drawCode: { $in: [codeVariant, rawNum, `#${rawNum.padStart(5, '0')}`, rawNum.padStart(5, '0')] }
                        });
                    }
                }
            }
            if (!draw && isMbDerivedDienToan && gameDoc) {
                const targetDateStr = drawDate || (typeof drawId === 'string' && /^\d{2}\/\d{2}\/\d{4}/.test(drawId) ? drawId : null);
                if (targetDateStr) {
                    const dateParts = targetDateStr.substring(0, 10).split('/');
                    if (dateParts.length === 3) {
                        const day = parseInt(dateParts[0], 10);
                        const month = parseInt(dateParts[1], 10);
                        const year = parseInt(dateParts[2], 10);
                        const startOfDay = new Date(Date.UTC(year, month - 1, day, 0 - 7, 0, 0));
                        const endOfDay = new Date(Date.UTC(year, month - 1, day, 23 - 7, 59, 59, 999));
                        draw = await Draw_1.default.findOne({
                            game: gameDoc._id,
                            status: 'open',
                            closeTime: { $gte: startOfDay, $lte: endOfDay, $gt: now }
                        }).sort({ closeTime: 1 });
                    }
                }
            }
            // Khớp kỳ quay theo ngày và đài đối với Lô Đề / XSKT nếu chưa tìm thấy draw theo drawId
            if (!draw && isLodeOrRegion) {
                const targetDateStr = drawDate || (typeof drawId === 'string' && /^\d{2}\/\d{2}\/\d{4}/.test(drawId) ? drawId : null);
                if (targetDateStr) {
                    const dateParts = targetDateStr.split('/');
                    if (dateParts.length === 3) {
                        const day = parseInt(dateParts[0], 10);
                        const month = parseInt(dateParts[1], 10);
                        const year = parseInt(dateParts[2], 10);
                        const startOfDay = new Date(Date.UTC(year, month - 1, day, 0 - 7, 0, 0));
                        const endOfDay = new Date(Date.UTC(year, month - 1, day, 23 - 7, 59, 59, 999));
                        const relatedGames = await Game_1.default.find({ code: { $in: ['xoso_3mien', 'lode', 'MB', 'MT', 'MN', 'mb', 'mt', 'mn'] } }).select('_id');
                        const relatedGameIds = relatedGames.map(g => g._id);
                        let provCode = null;
                        if (provinceName) {
                            const prov = await Province_1.default.findOne({
                                $or: [
                                    { name: new RegExp(`^${provinceName.trim()}$`, 'i') },
                                    { provinceId: new RegExp(`^${provinceName.trim()}$`, 'i') },
                                    { code: new RegExp(`^${provinceName.trim()}$`, 'i') }
                                ]
                            }).lean();
                            if (prov)
                                provCode = prov.provinceId;
                        }
                        if (provCode) {
                            draw = await Draw_1.default.findOne({
                                game: { $in: relatedGameIds },
                                provinceId: { $in: [provCode, provinceName] },
                                closeTime: { $gte: startOfDay, $lte: endOfDay }
                            }).sort({ closeTime: 1 });
                        }
                        if (!draw) {
                            draw = await Draw_1.default.findOne({
                                game: { $in: relatedGameIds },
                                closeTime: { $gte: startOfDay, $lte: endOfDay }
                            }).sort({ closeTime: 1 });
                        }
                    }
                }
            }
            if (isLodeOrRegion && isScheduledDate && !draw) {
                // Đối với vé lô đề đặt trước theo ngày tương lai không có kỳ CMS, giữ nguyên ngày/drawId
                drawId = (typeof drawId === 'string' && drawId.startsWith('#')) ? drawId : (drawDate || (typeof drawId === 'string' ? drawId.replace('sched_', '') : drawId));
            }
            else {
                // If draw not found or specified draw is closed/expired, fallback to current active open draw for this game
                if (!draw || draw.status !== 'open' || now > draw.closeTime) {
                    if (gameDoc) {
                        const fallbackDraw = await Draw_1.default.findOne({ game: gameDoc._id, status: 'open', closeTime: { $gt: now } }).sort({ closeTime: 1 });
                        if (fallbackDraw) {
                            draw = fallbackDraw;
                        }
                    }
                }
                if (!draw) {
                    return res.status(400).json({ message: 'Không tìm thấy kỳ quay khả dụng' });
                }
                // Update drawId for order creation
                drawId = draw._id;
            }
        }
        // --- END CHECK TIME LIMIT ---
        // --- CHECK BET LIMITS ---
        const getMaxAllowed = (pType) => {
            const t = (pType || '').toLowerCase();
            if (t.includes('xiên 2'))
                return Math.floor(4950 * 0.7);
            if (t.includes('xiên 3'))
                return Math.floor(161700 * 0.7);
            if (t.includes('xiên 4'))
                return Math.floor(3921225 * 0.7);
            if (t.includes('3 số') || t.includes('3 càng'))
                return 700;
            if (t.includes('4 số') || t.includes('4 càng'))
                return 7000;
            if (t.includes('đề đầu') || t.includes('đề đuôi') || t.includes('xiên đb') || t.includes('xiên giải 1') || t.includes('xiên 3 đb') || t.includes('xiên 4 đb'))
                return 7;
            return 70;
        };
        const maxAllowed = getMaxAllowed(playType);
        let totalNumbersInBet = 0;
        items.forEach((item) => {
            totalNumbersInBet += item.numbers.length;
        });
        // Disabled 70% bet limit restriction to allow users to bet up to 100% of numbers
        // const isVietlott = ['keno', 'bao_keno', 'power', 'mega', 'max_3d', 'max_3d_pro', 'max_3d_plus', 'bingo18', 'lotto_535', 'lotto_570', 'loto_235', 'loto_cap', 'dientoan_636', 'truot_loto', 'than_tai_4'].includes(gameType);
        // if (!gameType.startsWith('kienthiet_') && !isVietlott && totalNumbersInBet > maxAllowed) {
        //   return res.status(400).json({ message: `Chỉ được cược tối đa 70% số lượng con (${maxAllowed} con) cho loại cược này` });
        // }
        // --- CHECK 100M VND EXPOSURE LIMIT ---
        const newExposure = {};
        items.forEach((item) => {
            const costPerNum = item.cost / item.numbers.length;
            item.numbers.forEach((num) => {
                newExposure[num] = (newExposure[num] || 0) + costPerNum;
            });
        });
        const existingOrders = await Order_1.default.find({ gameType, drawId, status: { $ne: 'cancelled' } });
        const currentExposure = {};
        existingOrders.forEach((existingOrder) => {
            if (existingOrder.items) {
                existingOrder.items.forEach((item) => {
                    const costPerNum = item.cost / item.numbers.length;
                    item.numbers.forEach((num) => {
                        currentExposure[num] = (currentExposure[num] || 0) + costPerNum;
                    });
                });
            }
        });
        for (const num of Object.keys(newExposure)) {
            if ((currentExposure[num] || 0) + newExposure[num] > 100000000) {
                return res.status(400).json({ message: `Con số ${num} đã vượt quá hạn mức cược trong ngày (Max 100 triệu). Vui lòng giảm số tiền hoặc chọn số khác.` });
            }
        }
        // --- END CHECK BET LIMITS ---
        // --- BỎ GIỚI HẠN 60 VÉ / SỐ 1 KỲ Ở TẤT CẢ CÁC GAME ---
        // (Đã dỡ bỏ hạn mức 60 vé/kỳ cho Keno và tất cả các game theo yêu cầu)
        let totalCost = 0;
        items.forEach((item) => totalCost += item.cost);
        const user = await User_1.default.findById(req.user.id);
        if (!user || user.balance < totalCost) {
            return res.status(400).json({ message: 'Số dư không đủ' });
        }
        const balanceBefore = user.balance;
        user.balance -= totalCost;
        const balanceAfter = user.balance;
        await user.save();
        const rawIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || req.ip || '';
        const ipAddress = Array.isArray(rawIp) ? rawIp[0] : (typeof rawIp === 'string' ? rawIp.split(',')[0].trim() : rawIp);
        const loginDevice = req.headers['user-agent'] || '';
        await Cart_1.default.findOneAndUpdate({ user: req.user.id }, { items: [] }).catch(() => { });
        const [nextOrderId] = await (0, orderIdGenerator_1.getNextOrderIds)(1);
        const order = await Order_1.default.create({
            balanceBefore,
            balanceAfter,
            user: req.user.id,
            orderId: nextOrderId,
            gameType,
            playType,
            drawId,
            provinceName,
            drawDate,
            items: items,
            totalCost: totalCost,
            status: 'pending',
            ipAddress: ipAddress,
            loginDevice: loginDevice
        });
        if (gameType.startsWith('kienthiet_')) {
            const provinceId = gameType.replace('kienthiet_', '');
            const nums = items.flatMap((item) => item.numbers.flatMap((n) => n.split(' ')));
            const numCounts = {};
            nums.forEach((n) => { numCounts[n] = (numCounts[n] || 0) + 1; });
            for (const [num, count] of Object.entries(numCounts)) {
                const ticket = await Ticket_1.default.findOne({ provinceId, number: num, isSold: false });
                if (ticket) {
                    const isSpecial = num.toLowerCase().startsWith('x');
                    const currentMult = ticket.multiplier || 1;
                    if (isSpecial) {
                        ticket.isSold = true;
                        ticket.multiplier = 0;
                    }
                    else {
                        const newMult = currentMult - count;
                        if (newMult <= 0) {
                            ticket.isSold = true;
                            ticket.multiplier = 0;
                        }
                        else {
                            ticket.multiplier = newMult;
                        }
                    }
                    await ticket.save();
                }
            }
        }
        await Notification_1.default.create({
            user: user._id,
            title: 'Mua vé thành công',
            body: `Bạn đã mua vé thành công. Mã đơn hàng #${order.orderId}`,
            type: 'order',
            category: 'important',
            orderId: order._id.toString()
        });
        // Send Realtime Email Alert
        try {
            const orderDateStr = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
            const GAME_NAMES_MAP = {
                power_655: 'POWER 6/55',
                mega_645: 'MEGA 6/45',
                keno: 'KENO',
                bao_keno: 'BAO KENO',
                clln_keno: 'KENO CHẴN LẺ / LỚN NHỎ',
                max_3d: 'MAX 3D',
                max_3d_pro: 'MAX 3D PRO',
                max_4d: 'MAX 4D',
                bingo18: 'BINGO 18',
                lotto_535: 'LOTTO 5/35',
                lotto_570: 'LOTTO 5/70',
                loto_235: 'LÔ TÔ 2-3-5',
                loto_cap: 'LÔ TÔ CẶP SỐ',
                dientoan_636: 'ĐIỆN TOÁN 6X36',
                than_tai_4: 'ĐIỆN TOÁN THẦN TÀI',
                dientoan_123: 'ĐIỆN TOÁN 1*2*3',
                truot_loto: 'TRƯỢT LÔ TÔ',
                MB: 'LÔ ĐỀ MIỀN BẮC',
                MT: 'LÔ ĐỀ MIỀN TRUNG',
                MN: 'LÔ ĐỀ MIỀN NAM',
            };
            let gameTitle = GAME_NAMES_MAP[gameType] || gameType;
            if (gameType.startsWith('kienthiet_')) {
                const provCode = gameType.replace('kienthiet_', '').toUpperCase();
                gameTitle = `XỔ SỐ KIẾN THIẾT - ${provinceName || provCode}`;
            }
            else if (!GAME_NAMES_MAP[gameType]) {
                const foundGame = await Game_1.default.findOne({ code: gameType }).lean();
                if (foundGame)
                    gameTitle = foundGame.name;
            }
            let displayDraw = drawDate || drawId;
            if (displayDraw && mongoose_1.default.Types.ObjectId.isValid(displayDraw)) {
                const foundDraw = await Draw_1.default.findById(displayDraw).lean();
                if (foundDraw && foundDraw.drawCode)
                    displayDraw = foundDraw.drawCode;
            }
            const emailHtml = `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; padding: 20px;">
          <h2 style="color: #E51F27; margin-top: 0; border-bottom: 2px solid #E51F27; padding-bottom: 10px;">Có đơn cược mới!</h2>
          <p><strong>Khách hàng:</strong> ${user.name} (${user.phone})</p>
          <p><strong>Mã đơn:</strong> <span style="color: #007AFF; font-weight: bold;">${order.orderId}</span></p>
          <p><strong>Thời gian cược:</strong> ${orderDateStr}</p>
          <p><strong>Loại Game:</strong> <span style="color: #E51F27; font-weight: bold;">${gameTitle}</span></p>
          ${provinceName ? `<p><strong>Đài / Tỉnh:</strong> <span style="font-weight: bold; color: #007AFF;">${provinceName}</span></p>` : ''}
          <p><strong>Loại cược:</strong> <span style="font-weight: bold;">${playType || 'Vé cơ bản'}</span></p>
          <p><strong>Ngày xổ / Kỳ quay:</strong> <span style="font-weight: bold;">${displayDraw}</span></p>
          <p><strong>Tổng tiền:</strong> <span style="color: #E51F27; font-size: 16px; font-weight: bold;">${totalCost.toLocaleString('vi-VN')} đ</span></p>
          
          <h3 style="color: #0F2942; border-bottom: 1px solid #eee; padding-bottom: 6px; margin-top: 20px;">Chi tiết vé:</h3>
          <ul style="padding-left: 20px;">
            ${items.map((i) => `
              <li style="margin-bottom: 8px;">
                ${i.playType && i.playType !== playType ? `<span style="background: #EBF3FF; color: #007AFF; padding: 2px 6px; border-radius: 4px; font-size: 12px; margin-right: 6px;">${i.playType}</span>` : ''}
                <strong>${i.id ? `${i.id}: ` : ''}</strong>
                <span style="font-size: 15px; font-weight: bold; color: #0F2942;">${i.numbers.join(', ')}</span>
                ${i.specialNumbers && i.specialNumbers.length > 0 ? ` | <span style="color: #FF5C00; font-weight: bold;">${i.specialNumbers.join(', ')}</span>` : ''}
                - <span style="color: #E51F27; font-weight: bold;">${i.cost.toLocaleString('vi-VN')} đ</span>
              </li>
            `).join('')}
          </ul>
        </div>
      `;
            // Send Realtime Email Alert asynchronously in background (non-blocking)
            const alertEmail = process.env.ADMIN_ALERT_EMAIL || 'developervnteam@gmail.com';
            (0, sendEmail_1.sendEmail)(alertEmail, `[Vua Xổ Số] Đơn cược mới #${order.orderId} - ${gameTitle}${provinceName ? ` (${provinceName})` : ''}`, emailHtml)
                .catch((err) => console.error('Failed to send order email:', err));
        }
        catch (err) {
            console.error('Failed to prepare order email:', err);
        }
        res.status(201).json([order]);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.createOrder = createOrder;
const getMyOrders = async (req, res) => {
    try {
        const page = req.query.page ? parseInt(req.query.page) : undefined;
        const limit = req.query.limit ? parseInt(req.query.limit) : 10;
        const { status, gameType } = req.query;
        const filter = { user: req.user.id };
        if (status) {
            filter.status = status;
        }
        if (gameType) {
            if (Array.isArray(gameType)) {
                filter.gameType = { $in: gameType };
            }
            else if (typeof gameType === "string" && gameType.includes(",")) {
                const types = gameType.split(",").map((t) => t.trim());
                const hasKienThiet = types.includes("kienthiet");
                if (hasKienThiet) {
                    filter.$or = [
                        { gameType: { $in: types } },
                        { gameType: { $regex: "^kienthiet", $options: "i" } }
                    ];
                }
                else {
                    filter.gameType = { $in: types };
                }
            }
            else if (gameType === "kienthiet") {
                filter.gameType = { $regex: "^kienthiet", $options: "i" };
            }
            else if (gameType === "lode" || gameType === "xoso_3mien") {
                filter.gameType = { $in: ["MB", "MT", "MN", "mb", "mt", "mn", "xoso_3mien", "lode"] };
            }
            else {
                filter.gameType = gameType;
            }
        }
        let query = Order_1.default.find(filter).lean().sort({ createdAt: -1 });
        if (page) {
            query = query.skip((page - 1) * limit).limit(limit);
        }
        const orders = await query;
        const drawObjIds = Array.from(new Set(orders.map((o) => o.drawId).filter((id) => id && mongoose_1.default.Types.ObjectId.isValid(id))));
        const drawCodesList = Array.from(new Set(orders.flatMap((o) => [o.drawCode, o.drawId]).filter((c) => typeof c === 'string' && (c.startsWith('#') || /^\d{3,}$/.test(c.trim()))).map(c => String(c).trim())));
        const drawLookupOr = [];
        if (drawObjIds.length > 0)
            drawLookupOr.push({ _id: { $in: drawObjIds } });
        if (drawCodesList.length > 0) {
            const rawC = drawCodesList.map(c => c.replace(/^#/, ''));
            const hashC = rawC.map(c => `#${c}`);
            drawLookupOr.push({ drawCode: { $in: [...rawC, ...hashC] } });
        }
        if (drawLookupOr.length > 0) {
            const draws = await Draw_1.default.find({ $or: drawLookupOr }).select("_id drawCode status winningNumbers").lean();
            const drawIdMap = new Map(draws.map((d) => [d._id.toString(), d]));
            const drawCodeMap = new Map();
            draws.forEach((d) => {
                if (d.drawCode) {
                    const raw = d.drawCode.replace(/^#/, '');
                    drawCodeMap.set(d.drawCode, d);
                    drawCodeMap.set(raw, d);
                    drawCodeMap.set(`#${raw}`, d);
                }
            });
            for (const order of orders) {
                let matchedDraw = null;
                if (order.drawId && drawIdMap.has(order.drawId.toString())) {
                    matchedDraw = drawIdMap.get(order.drawId.toString());
                }
                else if (order.drawCode && drawCodeMap.has(order.drawCode)) {
                    matchedDraw = drawCodeMap.get(order.drawCode);
                }
                else if (order.drawId && drawCodeMap.has(order.drawId)) {
                    matchedDraw = drawCodeMap.get(order.drawId);
                }
                if (matchedDraw && matchedDraw.drawCode) {
                    order.drawId = matchedDraw.drawCode;
                }
            }
        }
        // Tự động khôi phục số kỳ quay (#number) cho các đơn vé đang bị thiếu hoặc chỉ lưu ngày
        const unresolvedOrders = orders.filter((o) => {
            if (!o.drawId)
                return true;
            const str = String(o.drawId).trim();
            if (!str.startsWith("#"))
                return true;
            // Nếu là #day (ví dụ #20 khi ngày là 20)
            const numPart = str.replace(/^#+/, '');
            const targetDate = o.drawDate || '';
            const dayPart = targetDate.split(/[\/\-\s]/)[0];
            if (dayPart && numPart === dayPart && numPart.length <= 2)
                return true;
            return false;
        });
        if (unresolvedOrders.length > 0) {
            const relatedGames = await Game_1.default.find({ code: { $in: ["xoso_3mien", "lode", "MB", "MT", "MN", "mb", "mt", "mn"] } }).select("_id").lean();
            const relatedGameIds = relatedGames.map(g => g._id);
            const provinces = await Province_1.default.find({}).lean();
            const provMap = new Map();
            provinces.forEach((p) => {
                if (p.name)
                    provMap.set(p.name.toLowerCase().trim(), p.provinceId);
                if (p.code)
                    provMap.set(p.code.toLowerCase().trim(), p.provinceId);
                if (p.provinceId)
                    provMap.set(p.provinceId.toLowerCase().trim(), p.provinceId);
            });
            const resolveDrawCache = new Map();
            for (const order of unresolvedOrders) {
                const targetDateStr = order.drawDate || (typeof order.drawId === "string" && /^\d{2}\/\d{2}\/\d{4}/.test(order.drawId) ? order.drawId : null);
                if (targetDateStr) {
                    const provKey = order.provinceName ? order.provinceName.toLowerCase().trim() : '';
                    const cacheKey = `${targetDateStr}_${provKey}`;
                    if (resolveDrawCache.has(cacheKey)) {
                        const cachedCode = resolveDrawCache.get(cacheKey);
                        if (cachedCode) {
                            order.drawCode = cachedCode;
                            order.drawId = cachedCode;
                            Order_1.default.updateOne({ _id: order._id }, { $set: { drawCode: cachedCode, drawId: cachedCode } }).catch(() => { });
                        }
                        continue;
                    }
                    const dateParts = targetDateStr.split('/');
                    if (dateParts.length === 3) {
                        const day = parseInt(dateParts[0], 10);
                        const month = parseInt(dateParts[1], 10);
                        const year = parseInt(dateParts[2], 10);
                        const startOfDay = new Date(Date.UTC(year, month - 1, day, 0 - 7, 0, 0));
                        const endOfDay = new Date(Date.UTC(year, month - 1, day, 23 - 7, 59, 59, 999));
                        const provId = provMap.get(provKey);
                        let matchedDraw = null;
                        if (provId) {
                            matchedDraw = await Draw_1.default.findOne({
                                game: { $in: relatedGameIds },
                                provinceId: { $in: [provId, order.provinceName].filter(Boolean) },
                                closeTime: { $gte: startOfDay, $lte: endOfDay }
                            }).select("_id drawCode status winningNumbers").lean();
                        }
                        if (!matchedDraw) {
                            matchedDraw = await Draw_1.default.findOne({
                                game: { $in: relatedGameIds },
                                closeTime: { $gte: startOfDay, $lte: endOfDay }
                            }).select("_id drawCode status winningNumbers").lean();
                        }
                        if (matchedDraw && matchedDraw.drawCode) {
                            resolveDrawCache.set(cacheKey, matchedDraw.drawCode);
                            order.drawCode = matchedDraw.drawCode;
                            order.drawId = matchedDraw.drawCode;
                            Order_1.default.updateOne({ _id: order._id }, { $set: { drawCode: matchedDraw.drawCode, drawId: matchedDraw.drawCode } }).catch(() => { });
                        }
                        else {
                            resolveDrawCache.set(cacheKey, null);
                        }
                    }
                }
            }
        }
        let finalOrders = orders;
        if (status === 'pending') {
            finalOrders = orders.filter((o) => o.status === 'pending');
        }
        else if (status === 'completed') {
            finalOrders = orders.filter((o) => o.status === 'completed');
        }
        res.json(finalOrders);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getMyOrders = getMyOrders;
const getOrderById = async (req, res) => {
    try {
        const rawId = req.params.id;
        const cleanId = String(rawId || "").replace(/^#/, "").trim();
        let order = null;
        if (mongoose_1.default.Types.ObjectId.isValid(cleanId)) {
            order = await Order_1.default.findById(cleanId).lean();
        }
        if (!order) {
            const escapedCleanId = cleanId.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
            order = await Order_1.default.findOne({
                $or: [
                    { orderId: cleanId },
                    { orderId: "#" + cleanId },
                    { orderId: rawId },
                    { orderId: new RegExp("^#?" + escapedCleanId + "$", "i") }
                ]
            }).lean();
        }
        if (!order) {
            return res.status(404).json({ message: "Không tìm thấy đơn hàng" });
        }
        // Check if the user is authorized to view this order (either admin or owner)
        const orderUserId = String(order.user?._id || order.user || "");
        const currentUserId = String(req.user?._id || req.user?.id || "");
        if (orderUserId && currentUserId && orderUserId !== currentUserId && req.user?.role !== "admin") {
            return res.status(403).json({ message: "Không có quyền truy cập" });
        }
        try {
            let drawDoc = null;
            if (order.drawId && mongoose_1.default.Types.ObjectId.isValid(order.drawId)) {
                drawDoc = await Draw_1.default.findById(order.drawId).lean();
            }
            // Xác định các Game ID phù hợp cho order để tránh lấy nhầm drawCode trùng số của game khác
            let candidateCodes = ["xoso_3mien", "lode", "MB", "MT", "MN", "mb", "mt", "mn", "loto_235", "loto_cap", "bao_loto_2", "truot_loto"];
            if (order.gameType) {
                if (order.gameType.includes('max_3d') || order.gameType.includes('max3d')) {
                    candidateCodes.push('max_3d', 'max_3d_pro');
                }
                else if (order.gameType.includes('mega')) {
                    candidateCodes.push('mega_645', 'mega');
                }
                else if (order.gameType.includes('power')) {
                    candidateCodes.push('power_655', 'power');
                }
                else if (order.gameType.includes('max_4d') || order.gameType.includes('max4d')) {
                    candidateCodes.push('max_4d');
                }
                else {
                    candidateCodes.push(order.gameType);
                }
            }
            const relatedGames = await Game_1.default.find({ code: { $in: candidateCodes } }).select("_id code").lean();
            const isLotoDerivedMb = ["loto_235", "loto_cap", "bao_loto_2", "truot_loto"].includes(order.gameType);
            const mbGame = relatedGames.find(g => g.code === "MB");
            const targetGame = isLotoDerivedMb ? mbGame : relatedGames.find(g => g.code === order.gameType);
            const relatedGameIds = targetGame ? [targetGame._id] : (isLotoDerivedMb && mbGame ? [mbGame._id] : relatedGames.map(g => g._id));
            if (!drawDoc && (order.drawId || order.drawCode || order.drawDate)) {
                const matchCode = String(order.drawCode || order.drawId || order.drawDate || "").match(/#*(\d{3,})/);
                const extractedCode = matchCode ? matchCode[1] : "";
                const cleanCode = String(order.drawId || "").replace(/^#/, "").trim();
                const targetDate = order.drawDate || (typeof order.drawId === 'string' && /^\d{2}\/\d{2}\/\d{4}/.test(order.drawId) ? order.drawId : '');
                const dayPart = targetDate.split(/[\/\-\s]/)[0];
                const possibleCodes = Array.from(new Set([
                    order.drawCode,
                    order.drawId,
                    cleanCode,
                    extractedCode,
                    extractedCode ? "#" + extractedCode : "",
                    cleanCode ? "#" + cleanCode : ""
                ].filter(Boolean))).filter(c => {
                    const rawNum = c.replace(/^#+/, '');
                    if (dayPart && rawNum === dayPart && rawNum.length <= 2)
                        return false;
                    return true;
                });
                let query = { drawCode: { $in: possibleCodes } };
                if (relatedGameIds.length > 0) {
                    query.game = { $in: relatedGameIds };
                }
                if (order.provinceName) {
                    const escapedName = order.provinceName.trim().replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
                    const prov = await Province_1.default.findOne({
                        $or: [
                            { name: new RegExp("^" + escapedName + "$", "i") },
                            { provinceId: new RegExp("^" + escapedName + "$", "i") },
                            { code: new RegExp("^" + escapedName + "$", "i") }
                        ]
                    }).lean();
                    if (prov) {
                        query.provinceId = prov.provinceId;
                    }
                }
                if (possibleCodes.length > 0) {
                    drawDoc = await Draw_1.default.findOne(query).sort({ closeTime: -1, createdAt: -1 }).lean();
                }
                if (!drawDoc && possibleCodes.length > 0 && !order.provinceName && !["xoso_3mien", "lode", "MB", "MT", "MN", "mb", "mt", "mn"].includes(order.gameType)) {
                    drawDoc = await Draw_1.default.findOne({ drawCode: { $in: possibleCodes } }).sort({ closeTime: -1, createdAt: -1 }).lean();
                }
            }
            if (!drawDoc) {
                let targetDateStr = order.drawDate || null;
                if (!targetDateStr && typeof order.drawId === "string") {
                    const matchIso = order.drawId.match(/(\d{4})(\d{2})(\d{2})/);
                    if (matchIso) {
                        targetDateStr = matchIso[3] + "/" + matchIso[2] + "/" + matchIso[1];
                    }
                    else if (/^\d{2}\/\d{2}\/\d{4}/.test(order.drawId)) {
                        targetDateStr = order.drawId.substring(0, 10);
                    }
                }
                if (targetDateStr) {
                    const dateParts = targetDateStr.split("/");
                    if (dateParts.length === 3) {
                        const day = parseInt(dateParts[0], 10);
                        const month = parseInt(dateParts[1], 10);
                        const year = parseInt(dateParts[2], 10);
                        const startOfDay = new Date(Date.UTC(year, month - 1, day, 0 - 7, 0, 0));
                        const endOfDay = new Date(Date.UTC(year, month - 1, day, 23 - 7, 59, 59, 999));
                        const candidateCodes = ["xoso_3mien", "lode", "MB", "MT", "MN", "mb", "mt", "mn", "loto_235", "loto_cap", "bao_loto_2", "truot_loto"];
                        if (order.gameType)
                            candidateCodes.push(order.gameType);
                        const relatedGames = await Game_1.default.find({ code: { $in: candidateCodes } }).select("_id code").lean();
                        const isLotoDerivedMb = ["loto_235", "loto_cap", "bao_loto_2", "truot_loto"].includes(order.gameType);
                        const mbGame = relatedGames.find(g => g.code === "MB");
                        const targetGame = isLotoDerivedMb ? mbGame : relatedGames.find(g => g.code === order.gameType);
                        const relatedGameIds = targetGame ? [targetGame._id] : (isLotoDerivedMb && mbGame ? [mbGame._id] : relatedGames.map(g => g._id));
                        let provId = null;
                        if (order.provinceName) {
                            const escapedProv = order.provinceName.trim().replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
                            const p = await Province_1.default.findOne({
                                $or: [
                                    { name: new RegExp("^" + escapedProv + "$", "i") },
                                    { provinceId: new RegExp("^" + escapedProv + "$", "i") },
                                    { code: new RegExp("^" + escapedProv + "$", "i") }
                                ]
                            }).lean();
                            if (p)
                                provId = p.provinceId;
                        }
                        if (provId) {
                            drawDoc = await Draw_1.default.findOne({
                                game: { $in: relatedGameIds },
                                provinceId: { $in: [provId, order.provinceName].filter(Boolean) },
                                closeTime: { $gte: startOfDay, $lte: endOfDay }
                            }).lean();
                        }
                        if (!drawDoc) {
                            drawDoc = await Draw_1.default.findOne({
                                game: { $in: relatedGameIds },
                                closeTime: { $gte: startOfDay, $lte: endOfDay }
                            }).lean();
                        }
                    }
                }
            }
            if (drawDoc) {
                // Gắn province detail nếu có
                if (drawDoc.provinceId && !drawDoc.province) {
                    const escapedPid = String(drawDoc.provinceId).trim().replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
                    const p = await Province_1.default.findOne({
                        $or: [
                            { provinceId: drawDoc.provinceId },
                            { code: drawDoc.provinceId },
                            { name: new RegExp("^" + escapedPid + "$", "i") }
                        ]
                    }).lean();
                    if (p)
                        drawDoc.province = p;
                }
                order.draw = drawDoc;
                order.drawCode = drawDoc.drawCode;
                order.drawId = drawDoc.drawCode;
                if (drawDoc.drawCode && order.drawCode !== drawDoc.drawCode) {
                    Order_1.default.updateOne({ _id: order._id }, { $set: { drawCode: drawDoc.drawCode, drawId: drawDoc.drawCode } }).catch(() => { });
                }
                const isAlreadySettled = Boolean(order.isSettled) ||
                    (order.status === "completed" && Array.isArray(order.winningNumbers) && order.winningNumbers.length > 0) ||
                    (Boolean(order.isWinner) && Number(order.prizeAmount) > 0);
                if (!isAlreadySettled && drawDoc.status === "completed" && drawDoc.winningNumbers && drawDoc.winningNumbers.length > 0) {
                    try {
                        await (0, prizeService_1.processDrawResults)(drawDoc._id.toString());
                    }
                    catch (pe) {
                        console.error("Error processing draw results in getOrderById:", pe);
                    }
                    const fresh = await Order_1.default.findById(order._id).populate("user", "name phone balance").lean();
                    if (fresh) {
                        order = fresh;
                        order.draw = drawDoc;
                    }
                    // Lớp bảo vệ dự phòng cấp 2: Nếu order vẫn chưa được dò thưởng dù drawDoc đã completed
                    const isStillUnsettled = !Boolean(order.isSettled) &&
                        !(order.status === "completed" && Array.isArray(order.winningNumbers) && order.winningNumbers.length > 0) &&
                        !(Boolean(order.isWinner) && Number(order.prizeAmount) > 0);
                    if (isStillUnsettled) {
                        let isWin = false;
                        let prize = 0;
                        if (order.gameType === "bingo18" || order.gameType === "bingo_18") {
                            const gameDoc = await Game_1.default.findOne({ code: { $in: ["bingo18", "bingo_18"] } }).lean();
                            const calc = (0, bingo18Utils_1.calculateBingo18Prize)(order, drawDoc.winningNumbers, gameDoc?.payoutRates);
                            if (calc.isWinner) {
                                isWin = true;
                                prize = calc.prizeAmount;
                            }
                        }
                        if (isWin && prize > 0) {
                            try {
                                const existingTx = await Transaction_1.default.findOne({ txId: order.orderId });
                                if (!existingTx) {
                                    const u = await User_1.default.findById(order.user?._id || order.user);
                                    if (u) {
                                        const bBefore = u.balance;
                                        u.balance += prize;
                                        const bAfter = u.balance;
                                        await u.save();
                                        await BalanceHistory_1.default.create({
                                            user: u._id,
                                            type: "win",
                                            amount: prize,
                                            balanceBefore: bBefore,
                                            balanceAfter: bAfter,
                                            description: "Trả thưởng cược vé " + order.orderId,
                                            reference: order._id.toString()
                                        });
                                        await Transaction_1.default.create({
                                            user: u._id,
                                            type: "win",
                                            txId: order.orderId,
                                            amount: prize,
                                            status: "approved",
                                            balanceBefore: bBefore,
                                            balanceAfter: bAfter,
                                            note: "Thắng cược vé " + order.orderId
                                        });
                                    }
                                }
                            }
                            catch (txErr) {
                                console.error("Error recording win transaction in getOrderById:", txErr);
                            }
                        }
                        await Order_1.default.updateOne({ _id: order._id }, {
                            $set: {
                                status: "completed",
                                isSettled: true,
                                isWinner: isWin,
                                prizeAmount: prize,
                                winningNumbers: drawDoc.winningNumbers,
                                drawId: drawDoc.drawCode
                            }
                        });
                        order.status = "completed";
                        order.isSettled = true;
                        order.isWinner = isWin;
                        order.prizeAmount = prize;
                        order.winningNumbers = drawDoc.winningNumbers;
                    }
                }
                else {
                    if ((!order.winningNumbers || order.winningNumbers.length === 0) && drawDoc.winningNumbers && drawDoc.winningNumbers.length > 0) {
                        order.winningNumbers = drawDoc.winningNumbers;
                    }
                    const updateFields = { drawId: drawDoc.drawCode };
                    if (drawDoc.winningNumbers && drawDoc.winningNumbers.length > 0) {
                        updateFields.winningNumbers = drawDoc.winningNumbers;
                    }
                    Order_1.default.updateOne({ _id: order._id }, { $set: updateFields }).catch(() => { });
                }
                if (!order.draw) {
                    order.draw = drawDoc;
                }
            }
        }
        catch (drawErr) {
            console.error("Error resolving draw or settlement in getOrderById:", drawErr);
        }
        return res.json(order);
    }
    catch (error) {
        console.error("getOrderById error:", error);
        return res.status(500).json({ message: error.message });
    }
};
exports.getOrderById = getOrderById;
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const buildOrderAdminConditions = async (params) => {
    const { date, startDate, endDate, search, result, province, gameType, minBet, minWin, userId, playType, orderId, number, drawCode, } = params || {};
    const andConditions = [];
    const effectiveStart = startDate || (date && !endDate ? date : undefined);
    const effectiveEnd = endDate || (date && !startDate ? date : undefined);
    if (effectiveStart || effectiveEnd) {
        const dateFilter = {};
        if (effectiveStart) {
            const sStr = effectiveStart;
            const start = sStr.length <= 10 ? new Date(`${sStr}T00:00:00+07:00`) : new Date(sStr);
            dateFilter.$gte = start;
        }
        if (effectiveEnd) {
            const eStr = effectiveEnd;
            const end = eStr.length <= 10 ? new Date(`${eStr}T23:59:59.999+07:00`) : new Date(eStr);
            dateFilter.$lte = end;
        }
        andConditions.push({ createdAt: dateFilter });
    }
    if (userId) {
        andConditions.push({ user: userId });
    }
    else if (search && String(search).trim()) {
        const searchStr = String(search).trim();
        const searchRegex = new RegExp(escapeRegex(searchStr), "i");
        const exactEncryptedPhone = EncryptionHelper_1.EncryptionHelper.encryptDeterministic(searchStr);
        const users = await User_1.default.find({
            $or: [{ name: searchRegex }, { phone: searchRegex }, { phone: exactEncryptedPhone }]
        }).select("_id");
        const userIds = users.map(u => u._id);
        andConditions.push({
            $or: [
                { orderId: searchRegex },
                { user: { $in: userIds } }
            ]
        });
    }
    if (orderId && String(orderId).trim()) {
        const cleanOrderId = String(orderId).trim().replace(/^#/, "");
        if (cleanOrderId) {
            const orderRegex = new RegExp(escapeRegex(cleanOrderId), "i");
            andConditions.push({ orderId: orderRegex });
        }
    }
    if (playType && String(playType).trim() && String(playType).trim().toLowerCase() !== "all") {
        const cleanPlayType = String(playType).trim();
        const playTypeRegex = new RegExp(escapeRegex(cleanPlayType), "i");
        andConditions.push({
            $or: [
                { playType: playTypeRegex },
                { "items.playType": playTypeRegex }
            ]
        });
    }
    if (number && String(number).trim()) {
        const rawNum = String(number).trim();
        const tokens = rawNum.split(/[,;\s]+/).map(t => t.trim()).filter(Boolean);
        if (tokens.length > 0) {
            const tokenConditions = tokens.map(tok => {
                const escapedTok = escapeRegex(tok);
                const tokenRegex = new RegExp(`(^|[^0-9a-zA-ZÀ-ỹ])${escapedTok}([^0-9a-zA-ZÀ-ỹ]|$)`, "i");
                return {
                    $or: [
                        { "items.numbers": tokenRegex },
                        { numbers: tokenRegex }
                    ]
                };
            });
            if (tokenConditions.length === 1) {
                andConditions.push(tokenConditions[0]);
            }
            else {
                andConditions.push({ $or: tokenConditions });
            }
        }
    }
    if (drawCode && String(drawCode).trim()) {
        const rawDraw = String(drawCode).trim();
        const cleanDraw = rawDraw.replace(/^#/, "").trim();
        const drawRegex = new RegExp(escapeRegex(cleanDraw || rawDraw), "i");
        const matchingDraws = await Draw_1.default.find({
            drawCode: drawRegex
        }).select("_id drawCode").lean();
        const matchedDrawIds = [];
        const matchedDrawCodes = [];
        matchingDraws.forEach((d) => {
            if (d._id) {
                matchedDrawIds.push(d._id.toString());
                matchedDrawIds.push(d._id);
            }
            if (d.drawCode) {
                matchedDrawCodes.push(d.drawCode);
                matchedDrawCodes.push(String(d.drawCode).replace(/^#/, ""));
            }
        });
        const drawOrConditions = [
            { drawCode: drawRegex },
            { drawId: drawRegex },
            { drawDate: drawRegex }
        ];
        if (matchedDrawIds.length > 0) {
            drawOrConditions.push({ drawId: { $in: matchedDrawIds } });
        }
        if (matchedDrawCodes.length > 0) {
            drawOrConditions.push({ drawCode: { $in: matchedDrawCodes } });
            drawOrConditions.push({ drawId: { $in: matchedDrawCodes } });
        }
        andConditions.push({ $or: drawOrConditions });
    }
    if (result && result !== "all") {
        if (result === "win") {
            andConditions.push({
                status: { $ne: "cancelled" },
                $or: [{ isWinner: true }, { prizeAmount: { $gt: 0 } }]
            });
        }
        else if (result === "lose") {
            andConditions.push({
                status: { $ne: "cancelled" },
                isWinner: { $ne: true },
                $or: [{ prizeAmount: { $lte: 0 } }, { prizeAmount: { $exists: false } }],
                "winningNumbers.0": { $exists: true }
            });
        }
        else if (result === "pending") {
            andConditions.push({
                status: { $ne: "cancelled" },
                $or: [
                    { winningNumbers: { $exists: false } },
                    { winningNumbers: { $size: 0 } },
                    { winningNumbers: null }
                ]
            });
        }
        else if (result === "cancelled") {
            andConditions.push({ status: "cancelled" });
        }
    }
    if (province && province !== "all") {
        andConditions.push({
            $or: [{ provinceName: province }, { gameType: province }]
        });
    }
    if (gameType && String(gameType).trim() && String(gameType).trim() !== "all") {
        const gt = String(gameType).trim();
        const GAME_TYPE_ALIASES = {
            keno: ['keno'],
            bao_keno: ['bao_keno'],
            clln_keno: ['clln_keno'],
            power_655: ['power_655', 'power'],
            mega_645: ['mega_645', 'mega'],
            max_3d: ['max_3d', 'max_3d_pro', 'max_3d_plus', 'max3d'],
            max_4d: ['max_4d', 'max4d'],
            lotto_535: ['lotto_535'],
            lotto_570: ['lotto_570'],
            bingo18: ['bingo18', 'bingo_18'],
            dientoan_636: ['dientoan_636'],
            bao_636: ['bao_636'],
            than_tai_4: ['than_tai_4', 'than_tai'],
            dientoan_123: ['dientoan_123', 'dientoan123', 'dt123'],
            loto_235: ['loto_235'],
            loto_cap: ['loto_cap'],
            truot_loto: ['truot_loto'],
            bao_loto_2: ['bao_loto_2'],
        };
        if (gt === 'group:vietlott') {
            andConditions.push({
                gameType: {
                    $in: [
                        'keno', 'bao_keno', 'clln_keno',
                        'power_655', 'power', 'mega_645', 'mega',
                        'max_3d', 'max_3d_pro', 'max_3d_plus', 'max3d',
                        'max_4d', 'max4d', 'lotto_535', 'lotto_570'
                    ]
                }
            });
        }
        else if (gt === 'group:dientoan') {
            andConditions.push({
                gameType: {
                    $in: [
                        'dientoan_636', 'bao_636', 'than_tai_4', 'than_tai',
                        'dientoan_123', 'dientoan123', 'dt123',
                        'bingo18', 'bingo_18',
                        'loto_235', 'loto_cap', 'truot_loto', 'bao_loto_2'
                    ]
                }
            });
        }
        else if (gt === 'group:3mien') {
            andConditions.push({
                $or: [
                    { gameType: { $in: ['MB', 'MT', 'MN', 'mb', 'mt', 'mn', 'xoso_3mien', 'lode', 'lode_3mien', 'xsmb', 'xsmt', 'xsmn'] } },
                    { gameType: { $regex: /^kienthiet_/i } }
                ]
            });
        }
        else if (gt.toUpperCase() === 'MB' || gt.toUpperCase() === 'MT' || gt.toUpperCase() === 'MN') {
            const regionUpper = gt.toUpperCase();
            const regionLower = gt.toLowerCase();
            const regionProvs = await Province_1.default.find({ region: regionUpper }).select('provinceId name').lean();
            const provCodes = regionProvs.map((p) => `kienthiet_${p.provinceId}`);
            const provNames = regionProvs.map((p) => p.name).filter(Boolean);
            const regionOr = [
                { gameType: { $in: [regionUpper, regionLower, `xs${regionLower}`, `kienthiet_${regionLower}`, ...provCodes] } }
            ];
            if (regionUpper === 'MB') {
                regionOr.push({ provinceName: { $regex: /miền bắc|hà nội|mb/i } });
            }
            else if (provNames.length > 0) {
                regionOr.push({ provinceName: { $in: provNames } });
            }
            andConditions.push({ $or: regionOr });
        }
        else if (GAME_TYPE_ALIASES[gt]) {
            andConditions.push({ gameType: { $in: GAME_TYPE_ALIASES[gt] } });
        }
        else {
            andConditions.push({ gameType: gt });
        }
    }
    if (minBet) {
        andConditions.push({ totalCost: { $gte: Number(minBet) } });
    }
    if (minWin) {
        andConditions.push({ prizeAmount: { $gte: Number(minWin) } });
    }
    return andConditions.length > 0 ? { $and: andConditions } : {};
};
// Admin
const getAllOrders = async (req, res) => {
    try {
        const { page, limit } = req.query;
        const query = await buildOrderAdminConditions(req.query);
        const pageNum = page ? parseInt(page) : undefined;
        const limitNum = limit ? parseInt(limit) : 10;
        const total = await Order_1.default.countDocuments(query);
        let dbQuery = Order_1.default.find(query).populate("user", "name phone loginIp registerIp loginDevice").lean().sort({ createdAt: -1 });
        if (pageNum) {
            dbQuery = dbQuery.skip((pageNum - 1) * limitNum).limit(limitNum);
        }
        const orders = await dbQuery;
        const drawIds = Array.from(new Set(orders.map((o) => o.drawId).filter((id) => id && mongoose_1.default.Types.ObjectId.isValid(id))));
        const drawMap = new Map();
        if (drawIds.length > 0) {
            const draws = await Draw_1.default.find({ _id: { $in: drawIds } }).select("_id drawCode drawTime closeTime winningNumbers").lean();
            draws.forEach((d) => drawMap.set(d._id.toString(), d));
        }
        for (const order of orders) {
            if (order.user && typeof order.user.phone === "string") {
                order.user.phone = EncryptionHelper_1.EncryptionHelper.decryptDeterministic(order.user.phone);
            }
            if (!order.ipAddress) {
                order.ipAddress = order.user?.loginIp || order.user?.registerIp || "";
            }
            if (!order.loginDevice) {
                order.loginDevice = order.user?.loginDevice || "";
            }
            if (order.drawId && drawMap.has(order.drawId.toString())) {
                const draw = drawMap.get(order.drawId.toString());
                order.drawId = draw.drawCode;
                if (!order.drawDate && (draw.drawTime || draw.closeTime)) {
                    const timeToDisplay = draw.drawTime || draw.closeTime;
                    order.drawDate = new Date(timeToDisplay).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
                }
                if ((!order.winningNumbers || order.winningNumbers.length === 0) && draw.winningNumbers && draw.winningNumbers.length > 0) {
                    order.winningNumbers = draw.winningNumbers;
                }
            }
        }
        if (pageNum) {
            res.json({
                orders,
                total,
                page: pageNum,
                limit: limitNum,
                totalPages: Math.ceil(total / limitNum)
            });
        }
        else {
            res.json(orders);
        }
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getAllOrders = getAllOrders;
const getOrderSummary = async (req, res) => {
    try {
        const query = await buildOrderAdminConditions(req.query);
        const stats = await Order_1.default.aggregate([
            { $match: query },
            {
                $group: {
                    _id: null,
                    totalTickets: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 0, 1] } },
                    cancelledCount: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
                    totalSales: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 0, { $ifNull: ["$totalCost", 0] }] } },
                    totalPrize: {
                        $sum: {
                            $cond: [
                                { $eq: ["$status", "cancelled"] },
                                0,
                                {
                                    $cond: [
                                        { $or: [{ $eq: ["$isWinner", true] }, { $gt: ["$prizeAmount", 0] }] },
                                        { $ifNull: ["$prizeAmount", 0] },
                                        0
                                    ]
                                }
                            ]
                        }
                    },
                    winCount: {
                        $sum: {
                            $cond: [
                                { $eq: ["$status", "cancelled"] },
                                0,
                                { $cond: [{ $or: [{ $eq: ["$isWinner", true] }, { $gt: ["$prizeAmount", 0] }] }, 1, 0] }
                            ]
                        }
                    },
                    pendingCount: {
                        $sum: {
                            $cond: [
                                { $eq: ["$status", "cancelled"] },
                                0,
                                {
                                    $cond: [
                                        {
                                            $and: [
                                                { $ne: ["$isWinner", true] },
                                                { $or: [{ $eq: ["$prizeAmount", 0] }, { $eq: [{ $ifNull: ["$prizeAmount", null] }, null] }] },
                                                {
                                                    $or: [
                                                        { $eq: [{ $ifNull: ["$winningNumbers", null] }, null] },
                                                        { $eq: [{ $size: { $ifNull: ["$winningNumbers", []] } }, 0] }
                                                    ]
                                                }
                                            ]
                                        },
                                        1,
                                        0
                                    ]
                                }
                            ]
                        }
                    },
                    loseCount: {
                        $sum: {
                            $cond: [
                                { $eq: ["$status", "cancelled"] },
                                0,
                                {
                                    $cond: [
                                        {
                                            $and: [
                                                { $ne: ["$isWinner", true] },
                                                { $or: [{ $eq: ["$prizeAmount", 0] }, { $eq: [{ $ifNull: ["$prizeAmount", null] }, null] }] },
                                                { $gt: [{ $size: { $ifNull: ["$winningNumbers", []] } }, 0] }
                                            ]
                                        },
                                        1,
                                        0
                                    ]
                                }
                            ]
                        }
                    }
                }
            }
        ]);
        const s = stats[0] || {
            totalTickets: 0,
            totalSales: 0,
            totalPrize: 0,
            winCount: 0,
            loseCount: 0,
            pendingCount: 0,
            cancelledCount: 0
        };
        res.json({
            totalTickets: s.totalTickets || 0,
            totalSales: s.totalSales || 0,
            totalPrize: s.totalPrize || 0,
            totalLoss: (s.totalSales || 0) - (s.totalPrize || 0),
            winCount: s.winCount || 0,
            loseCount: s.loseCount || 0,
            pendingCount: s.pendingCount || 0,
            cancelledCount: s.cancelledCount || 0
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getOrderSummary = getOrderSummary;
const updateOrderAdmin = async (req, res) => {
    try {
        const { status, ticketImageUrl, isWinner, prizeAmount, note, adjustBalance } = req.body;
        const order = await Order_1.default.findById(req.params.id);
        if (!order) {
            return res.status(404).json({ message: 'Không tìm thấy vé' });
        }
        // Kiểm tra nếu đây là thao tác điều chỉnh kết quả hoặc tiền thắng vé cược
        const isEditingResult = isWinner !== undefined || prizeAmount !== undefined || (note && typeof note === 'string' && note.trim() !== '');
        if (isEditingResult) {
            // Kiểm tra quyền Master Admin
            const adminUser = req.user;
            const isMaster = !!adminUser && (adminUser.isMasterAdmin ||
                adminUser.name === 'Admin Master' ||
                adminUser.phone === 'admin' ||
                adminUser.phone === '0899955742' ||
                (adminUser.role === 'admin' && (!adminUser.permissions?.tabs || Object.keys(adminUser.permissions.tabs).length === 0)));
            if (!isMaster) {
                return res.status(403).json({ message: 'Chỉ tài khoản Master mới có quyền sửa kết quả và tiền thắng vé cược' });
            }
            if (!note || typeof note !== 'string' || !note.trim()) {
                return res.status(400).json({ message: 'Vui lòng nhập lý do/ghi chú sửa kết quả để lưu vào Nhật ký hoạt động' });
            }
            const oldIsWinner = !!order.isWinner;
            const oldPrizeAmount = Number(order.prizeAmount) || 0;
            const oldStatus = order.status;
            const newIsWinner = isWinner !== undefined ? Boolean(isWinner) : oldIsWinner;
            let newPrizeAmount = oldPrizeAmount;
            if (isWinner !== undefined && !isWinner) {
                newPrizeAmount = 0;
            }
            else if (prizeAmount !== undefined) {
                newPrizeAmount = Math.max(0, Number(prizeAmount));
            }
            let newStatus = status || order.status;
            if (newIsWinner || (isWinner !== undefined && !isWinner)) {
                if (!status || status === 'pending') {
                    newStatus = 'completed';
                }
            }
            // Tính chênh lệch tiền trả thưởng cho người chơi
            const oldCredited = (oldIsWinner && oldStatus === 'completed') ? oldPrizeAmount : 0;
            const newCredited = (newIsWinner && newStatus === 'completed') ? newPrizeAmount : 0;
            const delta = newCredited - oldCredited;
            let userDoc = null;
            if (order.user) {
                userDoc = await User_1.default.findById(order.user);
            }
            // Điều chỉnh số dư khách hàng nếu có chênh lệch và bật tuỳ chọn adjustBalance
            if (userDoc && adjustBalance !== false && delta !== 0) {
                const balanceBefore = userDoc.balance || 0;
                userDoc.balance = Math.max(0, balanceBefore + delta);
                const balanceAfter = userDoc.balance;
                await userDoc.save();
                await BalanceHistory_1.default.create({
                    user: userDoc._id,
                    type: delta > 0 ? 'win' : 'refund',
                    amount: Math.abs(delta),
                    balanceBefore,
                    balanceAfter,
                    description: `Master sửa kết quả vé #${order.orderId}: ${delta > 0 ? 'Cộng thêm thưởng' : 'Thu hồi tiền thưởng'} (Lý do: ${note.trim()})`,
                    reference: order._id.toString()
                });
                await Transaction_1.default.create({
                    user: userDoc._id,
                    type: delta > 0 ? 'deposit' : 'withdraw',
                    amount: Math.abs(delta),
                    status: 'approved',
                    balanceBefore,
                    balanceAfter,
                    note: `Master sửa kết quả vé #${order.orderId}: ${note.trim()}`
                });
                await Notification_1.default.create({
                    user: userDoc._id,
                    title: delta > 0 ? '🎉 CẬP NHẬT TRÚNG THƯỞNG BỔ SUNG' : '⚠️ ĐIỀU CHỈNH KẾT QUẢ VÉ CƯỢC',
                    body: `Đơn cược #${order.orderId} đã được điều chỉnh kết quả. Số dư thay đổi: ${delta > 0 ? '+' : ''}${delta.toLocaleString('vi-VN')} đ. Lý do: ${note.trim()}`,
                    type: delta > 0 ? 'win' : 'order',
                    category: 'important',
                    orderId: order._id.toString()
                });
            }
            // Cập nhật thông tin vé
            order.isWinner = newIsWinner;
            order.prizeAmount = newPrizeAmount;
            order.status = newStatus;
            if (ticketImageUrl)
                order.ticketImageUrl = ticketImageUrl;
            order.adminNote = note.trim();
            await order.save();
            // Báo cáo thay đổi về Lịch sử hoạt động (AdminLog)
            const oldResultText = oldStatus === 'pending' ? 'Chờ KQ' : (oldIsWinner ? `Thắng (${oldPrizeAmount.toLocaleString('vi-VN')}đ)` : 'Thua');
            const newResultText = newStatus === 'pending' ? 'Chờ KQ' : (newIsWinner ? `Thắng (${newPrizeAmount.toLocaleString('vi-VN')}đ)` : (newStatus === 'cancelled' ? 'Đã huỷ' : 'Thua'));
            const changes = [
                {
                    field: 'Trạng thái kết quả',
                    old: oldResultText,
                    new: newResultText
                }
            ];
            if (oldPrizeAmount !== newPrizeAmount) {
                changes.push({
                    field: 'Tiền thắng',
                    old: `${oldPrizeAmount.toLocaleString('vi-VN')} đ`,
                    new: `${newPrizeAmount.toLocaleString('vi-VN')} đ`
                });
            }
            if (delta !== 0) {
                changes.push({
                    field: 'Biến động số dư KH',
                    old: `${delta > 0 ? '+' : ''}${delta.toLocaleString('vi-VN')} đ`,
                    new: `Số dư KH: ${userDoc ? userDoc.balance.toLocaleString('vi-VN') : 0} đ`
                });
            }
            changes.push({
                field: 'Lý do / Ghi chú sửa',
                old: '(Trống)',
                new: note.trim()
            });
            const summary = `Sửa vé #${order.orderId}: [${oldResultText} ➔ ${newResultText}]${delta !== 0 ? ` (${delta > 0 ? '+' : ''}${delta.toLocaleString('vi-VN')}đ)` : ''}. Lý do: ${note.trim()}`;
            await AdminLog_1.default.create({
                adminId: adminUser._id,
                adminName: adminUser.name || 'Admin Master',
                targetUserId: userDoc?._id || order.user,
                action: 'UPDATE_ORDER_RESULT',
                details: JSON.stringify({ summary, changes })
            });
            return res.json({
                success: true,
                message: 'Cập nhật vé cược và ghi nhận lịch sử hoạt động thành công',
                order,
                delta
            });
        }
        // Logic cũ: Cập nhật trạng thái in vé / huỷ vé / upload ảnh vé
        if (status && status !== order.status) {
            order.status = status;
            if (status === 'completed') {
                await Notification_1.default.create({
                    user: order.user,
                    title: 'Thông tin đơn hàng',
                    body: `Đơn hàng #${order.orderId} đã được xử lý hoàn tất!`,
                    type: 'order',
                    category: 'important',
                    orderId: order._id.toString()
                });
            }
            else if (status === 'cancelled') {
                await Notification_1.default.create({
                    user: order.user,
                    title: 'Đơn hàng bị hủy',
                    body: `Đơn hàng #${order.orderId} đã bị hủy.`,
                    type: 'order',
                    category: 'important',
                    orderId: order._id.toString()
                });
            }
        }
        if (ticketImageUrl)
            order.ticketImageUrl = ticketImageUrl;
        await order.save();
        return res.json(order);
    }
    catch (error) {
        console.error('updateOrderAdmin error:', error);
        res.status(500).json({ message: error.message || 'Lỗi cập nhật vé cược' });
    }
};
exports.updateOrderAdmin = updateOrderAdmin;
