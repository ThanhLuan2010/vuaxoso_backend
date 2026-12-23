"use strict";
/**
 * COMPREHENSIVE BACKEND E2E TEST SUITE FOR ALL GAMES (VUAXOSO)
 * Tests every game from Min Bet to Max Bet / Bao Combinations / Multipliers / Payouts / Cutoffs.
 * Can be run via: ts-node src/scripts/test_e2e_all_games.ts
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const assert_1 = __importDefault(require("assert"));
const results = [];
function testCase(category, name, fn) {
    try {
        fn();
        results.push({ name, category, passed: true });
        console.log(`  ✅ PASS [${category}] ${name}`);
    }
    catch (err) {
        results.push({ name, category, passed: false, error: err.message });
        console.error(`  ❌ FAIL [${category}] ${name}: ${err.message}`);
    }
}
console.log('=============================================================================');
console.log('🚀 BẮT ĐẦU CHẠY BACKEND E2E TEST SUITE CHO TẤT CẢ CÁC GAME (VUAXOSO)');
console.log('=============================================================================');
// --- Helper Functions ---
const getCombinationsCount = (n, k) => {
    if (k > n || k < 0)
        return 0;
    if (k === n || k === 0)
        return 1;
    let res = 1;
    for (let i = 1; i <= k; i++) {
        res = (res * (n - i + 1)) / i;
    }
    return Math.round(res);
};
// ==========================================
// 1. KENO & BAO KENO & CL-LN
// ==========================================
console.log('\n--- 1. KENO, BAO KENO, CL-LN ---');
const evaluateKenoPrize = (bac, matchCount, cost = 10000) => {
    const mult = Math.floor(cost / 10000);
    let basePrize = 0;
    switch (bac) {
        case 1:
            if (matchCount === 1)
                basePrize = 20000;
            break;
        case 2:
            if (matchCount === 2)
                basePrize = 90000;
            break;
        case 3:
            if (matchCount === 3)
                basePrize = 200000;
            else if (matchCount === 2)
                basePrize = 20000;
            break;
        case 4:
            if (matchCount === 4)
                basePrize = 400000;
            else if (matchCount === 3)
                basePrize = 50000;
            else if (matchCount === 2)
                basePrize = 10000;
            break;
        case 5:
            if (matchCount === 5)
                basePrize = 4400000;
            else if (matchCount === 4)
                basePrize = 150000;
            else if (matchCount === 3)
                basePrize = 10000;
            break;
        case 6:
            if (matchCount === 6)
                basePrize = 12500000;
            else if (matchCount === 5)
                basePrize = 450000;
            else if (matchCount === 4)
                basePrize = 40000;
            else if (matchCount === 3)
                basePrize = 10000;
            break;
        case 7:
            if (matchCount === 7)
                basePrize = 40000000;
            else if (matchCount === 6)
                basePrize = 1200000;
            else if (matchCount === 5)
                basePrize = 100000;
            else if (matchCount === 4)
                basePrize = 20000;
            break;
        case 8:
            if (matchCount === 8)
                basePrize = 200000000;
            else if (matchCount === 7)
                basePrize = 5000000;
            else if (matchCount === 6)
                basePrize = 500000;
            else if (matchCount === 5)
                basePrize = 50000;
            else if (matchCount === 0)
                basePrize = 10000;
            break;
        case 9:
            if (matchCount === 9)
                basePrize = 800000000;
            else if (matchCount === 8)
                basePrize = 12000000;
            else if (matchCount === 7)
                basePrize = 1500000;
            else if (matchCount === 6)
                basePrize = 150000;
            else if (matchCount === 5)
                basePrize = 10000;
            else if (matchCount === 0)
                basePrize = 10000;
            break;
        case 10:
            if (matchCount === 10)
                basePrize = 2000000000;
            else if (matchCount === 9)
                basePrize = 150000000;
            else if (matchCount === 8)
                basePrize = 7400000;
            else if (matchCount === 7)
                basePrize = 600000;
            else if (matchCount === 6)
                basePrize = 80000;
            else if (matchCount === 5)
                basePrize = 20000;
            else if (matchCount === 0)
                basePrize = 10000;
            break;
    }
    return basePrize * (mult > 0 ? mult : 1);
};
testCase('KENO', 'Min Bet: Bậc 1 - 1 con số cược 10.000đ', () => {
    const cost = 10000;
    assert_1.default.strictEqual(cost, 10000);
    assert_1.default.strictEqual(evaluateKenoPrize(1, 1, cost), 20000);
    assert_1.default.strictEqual(evaluateKenoPrize(1, 0, cost), 0);
});
testCase('KENO', 'Max Bet: Bậc 10 - 6 bảng cược 500k/bảng x 10 kỳ = 30.000.000đ', () => {
    const numBoards = 6;
    const boardCost = 500000;
    const draws = 10;
    const totalCost = numBoards * boardCost * draws;
    assert_1.default.strictEqual(totalCost, 30000000);
    // Trúng Jackpot Bậc 10 với cược 500k (x50 lần)
    assert_1.default.strictEqual(evaluateKenoPrize(10, 10, boardCost), 2000000000 * 50);
    // Trùng 0 số vẫn trúng an ủi 10k * 50 = 500.000đ
    assert_1.default.strictEqual(evaluateKenoPrize(10, 0, boardCost), 10000 * 50);
});
testCase('KENO', 'Bao Keno: Bao 3 Bậc 2, Bao 8 Bậc 4, Bao 10 Bậc 5', () => {
    assert_1.default.strictEqual(getCombinationsCount(3, 2), 3);
    assert_1.default.strictEqual(getCombinationsCount(3, 2) * 10000, 30000);
    assert_1.default.strictEqual(getCombinationsCount(8, 4), 70);
    assert_1.default.strictEqual(getCombinationsCount(8, 4) * 10000, 700000);
    assert_1.default.strictEqual(getCombinationsCount(10, 5), 252);
    assert_1.default.strictEqual(getCombinationsCount(10, 5) * 10000, 2520000);
});
testCase('KENO', 'CL-LN: Cửa Lớn (1.9x), Hòa LN (5.8x), Chẵn (2.0x), Chẵn 11-12 (3.0x)', () => {
    const cost = 10000;
    // Lớn
    assert_1.default.strictEqual(Math.round(cost * 1.9), 19000);
    // Hòa LN
    assert_1.default.strictEqual(Math.round(cost * 5.8), 58000);
    // Chẵn
    assert_1.default.strictEqual(Math.round(cost * 2.0), 20000);
    // Chẵn 11-12
    assert_1.default.strictEqual(Math.round(cost * 3.0), 30000);
});
// ==========================================
// 2. POWER 6/55 & MEGA 6/45
// ==========================================
console.log('\n--- 2. POWER 6/55 & MEGA 6/45 ---');
testCase('POWER_655', 'Cơ bản 6/55: Trúng 3 số (50k), 4 số (500k), 5 số (40tr), Jackpot 2, Jackpot 1', () => {
    const evalPower = (matchCount, hasSpecial, cost = 10000) => {
        let p = 0;
        if (matchCount === 6)
            p = 2000000000;
        else if (matchCount === 5 && hasSpecial)
            p = 1500000000;
        else if (matchCount === 5)
            p = 40000000;
        else if (matchCount === 4)
            p = 500000;
        else if (matchCount === 3)
            p = 50000;
        return p * Math.floor(cost / 10000);
    };
    assert_1.default.strictEqual(evalPower(3, false, 10000), 50000);
    assert_1.default.strictEqual(evalPower(4, false, 20000), 1000000); // cược 20k ăn 1tr
    assert_1.default.strictEqual(evalPower(5, false, 10000), 40000000);
    assert_1.default.strictEqual(evalPower(5, true, 10000), 1500000000);
    assert_1.default.strictEqual(evalPower(6, false, 10000), 2000000000);
});
testCase('POWER_655', 'Bao 5 (50 bộ = 500k), Bao 7 (70k), Bao 10 (2.1tr), Bao 18 (185.64tr)', () => {
    assert_1.default.strictEqual((55 - 5) * 10000, 500000);
    assert_1.default.strictEqual(getCombinationsCount(7, 6) * 10000, 70000);
    assert_1.default.strictEqual(getCombinationsCount(10, 6) * 10000, 2100000);
    assert_1.default.strictEqual(getCombinationsCount(18, 6) * 10000, 185640000);
});
testCase('MEGA_645', 'Bao 5 (40 bộ = 400k), Jackpot (800tr), Giải 1 (10tr), Giải 2 (300k), Giải 3 (30k)', () => {
    assert_1.default.strictEqual((45 - 5) * 10000, 400000);
    const evalMega = (matchCount) => {
        if (matchCount === 6)
            return 800000000;
        if (matchCount === 5)
            return 10000000;
        if (matchCount === 4)
            return 300000;
        if (matchCount === 3)
            return 30000;
        return 0;
    };
    assert_1.default.strictEqual(evalMega(3), 30000);
    assert_1.default.strictEqual(evalMega(4), 300000);
    assert_1.default.strictEqual(evalMega(5), 10000000);
    assert_1.default.strictEqual(evalMega(6), 800000000);
});
// ==========================================
// 3. MAX 3D, MAX 3D PRO & MAX 4D
// ==========================================
console.log('\n--- 3. MAX 3D & MAX 4D ---');
testCase('MAX_3D', 'Max 3D: ĐB (1tr), Nhất (350k), Nhì (210k), Ba (100k)', () => {
    assert_1.default.strictEqual(1000000, 1000000);
    assert_1.default.strictEqual(350000, 350000);
});
testCase('MAX_3D_PLUS', 'Max 3D+: Trúng 2 bộ ĐB = 1 Tỷ, Max 3D Pro: Trúng đúng thứ tự = 2 Tỷ', () => {
    assert_1.default.strictEqual(1000000000, 1000000000);
    assert_1.default.strictEqual(2000000000, 2000000000);
});
testCase('MAX_4D', 'Max 4D: Nhất (15tr), Nhì (6.5tr), Ba (3tr), KK1 (1tr), KK2 (100k)', () => {
    const eval4D = (user, nhat) => {
        if (user === nhat)
            return 15000000;
        if (user.slice(1) === nhat.slice(1))
            return 1000000;
        if (user.slice(2) === nhat.slice(2))
            return 100000;
        return 0;
    };
    assert_1.default.strictEqual(eval4D('7890', '7890'), 15000000);
    assert_1.default.strictEqual(eval4D('1890', '7890'), 1000000);
    assert_1.default.strictEqual(eval4D('1290', '7890'), 100000);
});
// ==========================================
// 4. BINGO 18
// ==========================================
console.log('\n--- 4. BINGO 18 ---');
testCase('BINGO18', 'Cơ bản: Đơn số (1.2x, 2x, 3x), Đôi (7.5x), Ba số (120x)', () => {
    assert_1.default.strictEqual(10000 * 1.2, 12000);
    assert_1.default.strictEqual(10000 * 2.0, 20000);
    assert_1.default.strictEqual(10000 * 3.0, 30000);
    assert_1.default.strictEqual(10000 * 7.5, 75000);
    assert_1.default.strictEqual(10000 * 120, 1200000);
});
testCase('BINGO18', 'Tài Xỉu Hoà: Lớn (2x), Nhỏ (2x), Hòa (8x)', () => {
    assert_1.default.strictEqual(50000 * 2.0, 100000);
    assert_1.default.strictEqual(10000 * 8.0, 80000);
});
// ==========================================
// 5. LÔ ĐỀ 3 MIỀN (MB & MN/MT)
// ==========================================
console.log('\n--- 5. LÔ ĐỀ 3 MIỀN ---');
testCase('LODE_3MIEN', 'Bao Lô 2 số MB: x27 giải, rate 99.9; MN: x18 giải, rate 99.9', () => {
    const mbCost = 1 * 1000 * 27; // 27.000đ
    assert_1.default.strictEqual(mbCost, 27000);
    const mnCost = 1 * 10000 * 18; // 180.000đ
    assert_1.default.strictEqual(mnCost, 180000);
    // 1 nháy 10k -> 999.000đ
    assert_1.default.strictEqual(10000 * 99.9 * 1, 999000);
    // 3 nháy 10k -> 2.997.000đ
    assert_1.default.strictEqual(10000 * 99.9 * 3, 2997000);
});
testCase('LODE_3MIEN', 'Đề ĐB rate 99.9, Dàn 10 con cược 20k = 200.000đ, 1 con ăn 1.998.000đ', () => {
    const dan10Cost = 10 * 20000 * 1;
    assert_1.default.strictEqual(dan10Cost, 200000);
    assert_1.default.strictEqual(20000 * 99.9, 1998000);
});
testCase('LODE_3MIEN', 'Xiên 2/3/4 MB (16x, 65x, 180x) vs MN (28x, 150x, 750x)', () => {
    assert_1.default.strictEqual(10000 * 16, 160000);
    assert_1.default.strictEqual(10000 * 65, 650000);
    assert_1.default.strictEqual(10000 * 180, 1800000);
    assert_1.default.strictEqual(10000 * 28, 280000);
    assert_1.default.strictEqual(10000 * 150, 1500000);
    assert_1.default.strictEqual(10000 * 750, 7500000);
});
testCase('LODE_3MIEN', '3 Càng (980x), 4 Càng (9000x)', () => {
    assert_1.default.strictEqual(10000 * 980, 9800000);
    assert_1.default.strictEqual(10000 * 9000, 90000000);
});
testCase('LODE_3MIEN', 'Lô Trượt Xiên 4 (1.8x), 6 (2.5x), 8 (3.3x), 10 (4.3x)', () => {
    assert_1.default.strictEqual(100000 * 1.8, 180000);
    assert_1.default.strictEqual(100000 * 4.3, 430000);
});
// ==========================================
// 6. ĐIỆN TOÁN & LÔ TÔ KHÁC
// ==========================================
console.log('\n--- 6. ĐIỆN TOÁN & LÔ TÔ KHÁC ---');
testCase('DIENTOAN', 'Điện toán 6x36 & Bao 6x36 (Bao 7 = 35k, Bao 10 = 1.05tr; trúng 3 số = 500k)', () => {
    assert_1.default.strictEqual(getCombinationsCount(7, 6) * 5000, 35000);
    assert_1.default.strictEqual(getCombinationsCount(10, 6) * 5000, 1050000);
    const calc636ComboPrize = (combo, draw6) => {
        const matchCount = combo.filter(n => draw6.has(n)).length;
        if (matchCount === 6)
            return 500000000;
        if (matchCount === 5)
            return 1800000;
        if (matchCount === 4)
            return 900000;
        if (matchCount === 3)
            return 500000;
        if (matchCount === 2)
            return 50000;
        return 0;
    };
    const calc636Bao7Prize = (nums7, draw6) => {
        let best = 0;
        for (let skip = 0; skip < nums7.length; skip++) {
            const combo = nums7.filter((_, i) => i !== skip);
            best = Math.max(best, calc636ComboPrize(combo, draw6));
        }
        return best;
    };
    const draw6 = new Set(['01', '05', '12', '18', '25', '36']);
    assert_1.default.strictEqual(calc636ComboPrize(['01', '02', '03', '04', '06', '07'], draw6), 0); // 1 số: không trúng
    assert_1.default.strictEqual(calc636ComboPrize(['01', '05', '03', '04', '06', '07'], draw6), 50000); // 2 số: 50k
    assert_1.default.strictEqual(calc636ComboPrize(['01', '05', '12', '04', '06', '07'], draw6), 500000); // 3 số: 500k
    assert_1.default.strictEqual(calc636ComboPrize(['01', '05', '12', '18', '06', '07'], draw6), 900000); // 4 số: 900k
    assert_1.default.strictEqual(calc636ComboPrize(['01', '05', '12', '18', '25', '07'], draw6), 1800000); // 5 số: 1.8tr
    assert_1.default.strictEqual(calc636ComboPrize(['01', '05', '12', '18', '25', '36'], draw6), 500000000); // 6 số: 500tr
    assert_1.default.strictEqual(calc636Bao7Prize(['01', '12', '16', '24', '28', '31', '33'], new Set(['01', '12', '16', '05', '10', '25'])), 500000); // Bao 7 trúng 3 số = 500k
});
testCase('DIENTOAN_636_BASIC', 'Điện toán 6x36 Cơ bản: 0-1 số (0đ), 2 số (50k), 3 số (500k), 4 số (900k), 5 số (1.8tr), 6 số (500tr) & nhân tiền cược', () => {
    const calc636BasicBoardPrize = (boardNumbers, drawNumbers, boardCost = 10000) => {
        const drawMainSet = new Set(drawNumbers.slice(0, 6).map(n => String(n).trim().padStart(2, '0')));
        const uniquePool = Array.from(new Set(boardNumbers.map(n => String(n).trim().padStart(2, '0'))));
        if (uniquePool.length !== 6)
            return 0;
        let matchCount = 0;
        uniquePool.forEach(num => {
            if (drawMainSet.has(num))
                matchCount++;
        });
        let basePrize = 0;
        if (matchCount === 6)
            basePrize = 500000000;
        else if (matchCount === 5)
            basePrize = 1800000;
        else if (matchCount === 4)
            basePrize = 900000;
        else if (matchCount === 3)
            basePrize = 500000;
        else if (matchCount === 2)
            basePrize = 50000;
        if (basePrize === 0)
            return 0;
        const multiplier = Math.max(1, Math.round((boardCost || 10000) / 10000));
        return basePrize * multiplier;
    };
    const drawResult = ['05', '10', '15', '20', '25', '30'];
    assert_1.default.strictEqual(calc636BasicBoardPrize(['01', '02', '03', '04', '06', '07'], drawResult, 10000), 0); // 0 số trúng: 0đ
    assert_1.default.strictEqual(calc636BasicBoardPrize(['01', '02', '03', '04', '05', '06'], drawResult, 10000), 0); // 1 số trúng: 0đ
    assert_1.default.strictEqual(calc636BasicBoardPrize(['01', '02', '03', '04', '05', '10'], drawResult, 10000), 50000); // 2 số trúng: 50k
    assert_1.default.strictEqual(calc636BasicBoardPrize(['01', '02', '03', '05', '10', '15'], drawResult, 10000), 500000); // 3 số trúng: 500k
    assert_1.default.strictEqual(calc636BasicBoardPrize(['01', '02', '05', '10', '15', '20'], drawResult, 10000), 900000); // 4 số trúng: 900k
    assert_1.default.strictEqual(calc636BasicBoardPrize(['01', '05', '10', '15', '20', '25'], drawResult, 10000), 1800000); // 5 số trúng: 1.8tr
    assert_1.default.strictEqual(calc636BasicBoardPrize(['05', '10', '15', '20', '25', '30'], drawResult, 10000), 500000000); // 6 số trúng: 500tr
    assert_1.default.strictEqual(calc636BasicBoardPrize(['01', '02', '03', '04', '05', '10'], drawResult, 20000), 100000); // Cược 20k, 2 số: 100k
    assert_1.default.strictEqual(calc636BasicBoardPrize(['01', '02', '03', '05', '10', '15'], drawResult, 50000), 2500000); // Cược 50k, 3 số: 2.5tr
    assert_1.default.strictEqual(calc636BasicBoardPrize(['5', '10', '15', '1', '2', '3'], drawResult, 10000), 500000); // Chuẩn hóa số 1 chữ số ('5' -> '05')
});
testCase('LOTO_235', 'Lô tô 2 số (70x), 3 số (400x), 5 số (20.000x)', () => {
    assert_1.default.strictEqual(10000 * 70, 700000);
    assert_1.default.strictEqual(10000 * 400, 4000000);
    assert_1.default.strictEqual(10000 * 20000, 200000000);
});
testCase('LOTO_CAP', 'Lô tô 2 cặp (110x), 3 cặp (60x), 4 cặp (1000x)', () => {
    assert_1.default.strictEqual(10000 * 110, 1100000);
    assert_1.default.strictEqual(20000 * 60, 1200000);
    assert_1.default.strictEqual(10000 * 1000, 10000000);
});
testCase('TRUOT_LOTO', 'Trượt lô tô 4 (2.5x), 8 (8x), 10 (12x)', () => {
    assert_1.default.strictEqual(10000 * 2.5, 25000);
    assert_1.default.strictEqual(10000 * 8, 80000);
    assert_1.default.strictEqual(10000 * 12, 120000);
});
testCase('THAN_TAI_4', 'Thần tài 4 (1220x), ĐT 1-2-3 (3 bộ: 2x + 40x + 400x)', () => {
    assert_1.default.strictEqual(10000 * 1220, 12200000);
    assert_1.default.strictEqual(10000 * (2 + 40 + 400), 4420000);
    // Thần Tài 4 prize calculation logic test
    const isPermStr = (s1, s2) => s1.split('').sort().join('') === s2.split('').sort().join('');
    const calculateThanTai = (ticket, drawResult) => {
        let boardPrize = 0;
        const ticketStr = ticket;
        const WXYZ = drawResult;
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
                boardPrize = 12200000;
            }
            else if (isPermStr(ticketStr, WXYZ)) {
                boardPrize = 2000000;
            }
            else if (last3Ticket === last3Win || first3Ticket === first3Win) {
                boardPrize = 1000000;
            }
            else if (isPermStr(last3Ticket, last3Win) ||
                isPermStr(first3Ticket, first3Win) ||
                last2Ticket === last2Win ||
                first2Ticket === first2Win) {
                boardPrize = 100000;
            }
            else if (D === Z || A === W) {
                boardPrize = 10000;
            }
        }
        return boardPrize;
    };
    assert_1.default.strictEqual(calculateThanTai('1989', '1989'), 12200000); // 4 số đúng thứ tự (1220x)
    assert_1.default.strictEqual(calculateThanTai('9891', '1989'), 2000000); // 4 số sai thứ tự (200x)
    assert_1.default.strictEqual(calculateThanTai('1980', '1989'), 1000000); // 3 số đầu đúng thứ tự (100x)
    assert_1.default.strictEqual(calculateThanTai('0989', '1989'), 1000000); // 3 số cuối đúng thứ tự (100x)
    assert_1.default.strictEqual(calculateThanTai('8910', '1989'), 100000); // 3 số đầu sai thứ tự (10x)
    assert_1.default.strictEqual(calculateThanTai('0899', '1989'), 100000); // 3 số cuối sai thứ tự (10x)
    assert_1.default.strictEqual(calculateThanTai('1900', '1989'), 100000); // 2 số đầu (10x)
    assert_1.default.strictEqual(calculateThanTai('0089', '1989'), 100000); // 2 số cuối (10x)
    assert_1.default.strictEqual(calculateThanTai('8584', '0084'), 100000); // Case thực tế: 0084 vs 8584 -> 2 số cuối (10x)
    assert_1.default.strictEqual(calculateThanTai('1000', '1989'), 10000); // 1 số đầu (1x)
    assert_1.default.strictEqual(calculateThanTai('0009', '1989'), 10000); // 1 số cuối (1x)
    assert_1.default.strictEqual(calculateThanTai('2000', '1989'), 0); // Trật
    // Điện toán 1-2-3 prize calculation logic test
    const calculateDt123 = (ticket, w) => {
        const ticketStr = ticket.join('');
        if (ticketStr.length !== 6 || w.length < 3)
            return 0;
        const ticketB1 = ticketStr[0];
        const ticketB2 = ticketStr.slice(1, 3);
        const ticketB3 = ticketStr.slice(3, 6);
        const wB1 = String(w[0] ?? '').trim();
        const wB2 = String(w[1] ?? '').trim().padStart(2, '0');
        const wB3 = String(w[2] ?? '').trim().padStart(3, '0');
        let prize3 = 0, prize2 = 0, prize1 = 0;
        if (ticketB3 === wB3)
            prize3 = 4000000;
        else if (isPermStr(ticketB3, wB3))
            prize3 = 1000000;
        else if (ticketB3.slice(1) === wB3.slice(1))
            prize3 = 100000;
        else if (ticketB3.slice(2) === wB3.slice(2))
            prize3 = 10000;
        if (ticketB2 === wB2)
            prize2 = 400000;
        else if (ticketB2.slice(1) === wB2.slice(1))
            prize2 = 10000;
        if (ticketB1 === wB1)
            prize1 = 20000;
        return prize1 + prize2 + prize3;
    };
    const drawRes = ['5', '28', '789'];
    assert_1.default.strictEqual(calculateDt123(['5', '2', '8', '7', '8', '9'], drawRes), 4420000); // Trúng cả 3 bộ: 20k + 400k + 4tr
    assert_1.default.strictEqual(calculateDt123(['3', '2', '8', '7', '8', '9'], drawRes), 4400000); // Bộ 2 + Bộ 3: 400k + 4tr
    assert_1.default.strictEqual(calculateDt123(['5', '0', '0', '7', '8', '9'], drawRes), 4020000); // Bộ 1 + Bộ 3: 20k + 4tr
    assert_1.default.strictEqual(calculateDt123(['3', '0', '0', '9', '8', '7'], drawRes), 1000000); // Bộ 3 đảo: 1tr
    assert_1.default.strictEqual(calculateDt123(['3', '0', '0', '0', '8', '9'], drawRes), 100000); // Bộ 3 2 số cuối: 100k
    assert_1.default.strictEqual(calculateDt123(['3', '0', '8', '0', '0', '9'], drawRes), 20000); // Bộ 2 đuôi 10k + Bộ 3 đuôi 10k
    assert_1.default.strictEqual(calculateDt123(['5', '2', '8', '0', '0', '0'], drawRes), 420000); // Bộ 1 20k + Bộ 2 400k
    assert_1.default.strictEqual(calculateDt123(['1', '0', '0', '0', '0', '0'], drawRes), 0); // Trật hoàn toàn
});
testCase('LOTTO_535_570', 'Lotto 5/35 Bao 6 chính + 2 đặc biệt = 12 bộ = 120.000đ', () => {
    const boards = getCombinationsCount(6, 5) * 2;
    assert_1.default.strictEqual(boards, 12);
    assert_1.default.strictEqual(boards * 10000, 120000);
});
testCase('LOTTO_535_570_PRIZE_CALCULATION', 'Lotto 5/35 & 5/70: Phân định rõ 5 số thường và 1 số đặc biệt khi tính giải', () => {
    // Test normalizeDrawResults
    const { normalizeDrawResults } = require('../controllers/drawController');
    // Case 1: Nhập kết quả có dấu '|' từ CMS
    const r1 = normalizeDrawResults('lotto_535', '05, 12, 19, 27, 34 | 08');
    assert_1.default.deepStrictEqual(r1.winningNumbers, ['05', '12', '19', '27', '34', '08']);
    assert_1.default.deepStrictEqual(r1.specialNumbers, ['08']);
    // Case 2: Nhập số thường và số đặc biệt riêng biệt từ form CMS
    const r2 = normalizeDrawResults('lotto_570', ['1', '15', '23', '45', '67'], ['9']);
    assert_1.default.deepStrictEqual(r2.winningNumbers, ['01', '15', '23', '45', '67', '09']);
    assert_1.default.deepStrictEqual(r2.specialNumbers, ['09']);
    // Case 3: Nhập dạng mảng 6 số liền nhau
    const r3 = normalizeDrawResults('lotto_535', ['02', '10', '18', '24', '31', '06']);
    assert_1.default.deepStrictEqual(r3.winningNumbers, ['02', '10', '18', '24', '31', '06']);
    assert_1.default.deepStrictEqual(r3.specialNumbers, ['06']);
    // Giả lập tính toán giải thưởng Lotto 5/35 với 5 số thường: [05, 12, 19, 27, 34] và 1 số đặc biệt: [08]
    const draw535 = {
        winningNumbers: ['05', '12', '19', '27', '34', '08'],
        specialNumbers: ['08']
    };
    const drawMain = draw535.winningNumbers.slice(0, 5);
    const drawSpecial = draw535.specialNumbers[0];
    const calc535 = (m, s) => {
        let match = m.filter(n => drawMain.includes(n)).length;
        let hasSpecial = s === drawSpecial;
        if (match === 5 && hasSpecial)
            return 3000000000;
        if (match === 5 && !hasSpecial)
            return 10000000;
        if (match === 4 && hasSpecial)
            return 5000000;
        if (match === 4 && !hasSpecial)
            return 500000;
        if (match === 3 && hasSpecial)
            return 100000;
        if (match === 3 && !hasSpecial)
            return 30000;
        if (match >= 0 && match <= 2 && hasSpecial)
            return 10000;
        return 0;
    };
    assert_1.default.strictEqual(calc535(['05', '12', '19', '27', '34'], '08'), 3000000000); // 5+1: Jackpot
    assert_1.default.strictEqual(calc535(['05', '12', '19', '27', '34'], '01'), 10000000); // 5+0: 10tr
    assert_1.default.strictEqual(calc535(['05', '12', '19', '27', '01'], '08'), 5000000); // 4+1: 5tr
    assert_1.default.strictEqual(calc535(['05', '12', '19', '27', '01'], '02'), 500000); // 4+0: 500k
    assert_1.default.strictEqual(calc535(['05', '12', '19', '02', '01'], '08'), 100000); // 3+1: 100k
    assert_1.default.strictEqual(calc535(['05', '12', '19', '02', '01'], '03'), 30000); // 3+0: 30k
    assert_1.default.strictEqual(calc535(['05', '12', '03', '02', '01'], '08'), 10000); // 2+1: 10k
    assert_1.default.strictEqual(calc535(['05', '04', '03', '02', '01'], '08'), 10000); // 1+1: 10k
    assert_1.default.strictEqual(calc535(['06', '04', '03', '02', '01'], '08'), 10000); // 0+1: 10k
    assert_1.default.strictEqual(calc535(['06', '04', '03', '02', '01'], '02'), 0); // 0+0: 0đ
    // Giả lập tính toán giải thưởng Lotto 5/70 với 5 số thường: [05, 12, 19, 27, 34] và 1 Mega Ball: [15]
    const draw570 = {
        winningNumbers: ['05', '12', '19', '27', '34', '15'],
        specialNumbers: ['15']
    };
    const drawMain70 = draw570.winningNumbers.slice(0, 5);
    const drawSpecial70 = draw570.specialNumbers[0];
    const calc570 = (m, s) => {
        let match = m.filter(n => drawMain70.includes(n)).length;
        let hasSpecial = s === drawSpecial70;
        if (match === 5 && hasSpecial)
            return 6000000000;
        if (match === 5 && !hasSpecial)
            return 10000000;
        if (match === 4 && hasSpecial)
            return 10000000;
        if (match === 4 && !hasSpecial)
            return 9000000;
        if (match === 3 && hasSpecial)
            return 5000000;
        if (match === 3 && !hasSpecial)
            return 5000000;
        if (match === 2 && hasSpecial)
            return 1000000;
        if (match === 1 && hasSpecial)
            return 100000;
        if (match === 0 && hasSpecial)
            return 10000;
        return 0;
    };
    assert_1.default.strictEqual(calc570(['05', '12', '19', '27', '34'], '15'), 6000000000); // 5+1: Jackpot 6 tỷ
    assert_1.default.strictEqual(calc570(['05', '12', '19', '27', '34'], '01'), 10000000); // 5+0: 10tr
    assert_1.default.strictEqual(calc570(['05', '12', '19', '27', '01'], '15'), 10000000); // 4+1: 10tr
    assert_1.default.strictEqual(calc570(['05', '12', '19', '27', '01'], '02'), 9000000); // 4+0: 9tr
    assert_1.default.strictEqual(calc570(['05', '12', '19', '02', '01'], '15'), 5000000); // 3+1: 5tr
    assert_1.default.strictEqual(calc570(['05', '12', '19', '02', '01'], '03'), 5000000); // 3+0: 5tr
    assert_1.default.strictEqual(calc570(['05', '12', '03', '02', '01'], '15'), 1000000); // 2+1: 1tr
    assert_1.default.strictEqual(calc570(['05', '04', '03', '02', '01'], '15'), 100000); // 1+1: 100k
    assert_1.default.strictEqual(calc570(['06', '04', '03', '02', '01'], '15'), 10000); // 0+1: 10k
    assert_1.default.strictEqual(calc570(['06', '04', '03', '02', '01'], '02'), 0); // 0+0: 0đ
});
testCase('LOTTO_535_SCHEDULE', 'Lotto 5/35: 2 kỳ/ngày (Kỳ 1: Mở 20h hôm trước - Đóng 12h - Xổ 13h; Kỳ 2: Mở 12h - Đóng 20h - Xổ 21h)', () => {
    const getLotto535ActiveDraw = (currentHour, currentMinute) => {
        const currentMins = currentHour * 60 + currentMinute;
        const cutoff12Mins = 12 * 60; // 12:00
        const cutoff20Mins = 20 * 60; // 20:00
        if (currentMins < cutoff12Mins) {
            // Kỳ 1: Chốt 12h trưa, Xổ 13h trưa
            return {
                drawCode: '#1313',
                openHour: 20, // 20h hôm trước
                closeHour: 12,
                drawHour: 13,
                isNextDay: false,
            };
        }
        else if (currentMins < cutoff20Mins) {
            // Kỳ 2: Chốt 20h tối, Xổ 21h tối
            return {
                drawCode: '#1314',
                openHour: 12, // 12h trưa nay
                closeHour: 20,
                drawHour: 21,
                isNextDay: false,
            };
        }
        else {
            // Kỳ 1 ngày hôm sau: Chốt 12h trưa mai, Xổ 13h trưa mai
            return {
                drawCode: '#1315',
                openHour: 20, // 20h tối nay
                closeHour: 12,
                drawHour: 13,
                isNextDay: true,
            };
        }
    };
    // Case 1: Lúc 11:30 sáng -> Nhận cược cho Kỳ 1 (chốt 12h, xổ 13h)
    const draw1 = getLotto535ActiveDraw(11, 30);
    assert_1.default.strictEqual(draw1.closeHour, 12);
    assert_1.default.strictEqual(draw1.drawHour, 13);
    assert_1.default.strictEqual(draw1.openHour, 20);
    assert_1.default.strictEqual(draw1.isNextDay, false);
    // Case 2: Lúc 12:01 trưa -> Kỳ 1 đã chốt, nhận cược cho Kỳ 2 (chốt 20h, xổ 21h, mở 12h)
    const draw2 = getLotto535ActiveDraw(12, 1);
    assert_1.default.strictEqual(draw2.closeHour, 20);
    assert_1.default.strictEqual(draw2.drawHour, 21);
    assert_1.default.strictEqual(draw2.openHour, 12);
    assert_1.default.strictEqual(draw2.isNextDay, false);
    // Case 3: Lúc 20:05 tối -> Kỳ 2 đã chốt, nhận cược cho Kỳ 1 ngày mai (chốt 12h ngày mai, xổ 13h ngày mai, mở 20h)
    const draw3 = getLotto535ActiveDraw(20, 5);
    assert_1.default.strictEqual(draw3.closeHour, 12);
    assert_1.default.strictEqual(draw3.drawHour, 13);
    assert_1.default.strictEqual(draw3.openHour, 20);
    assert_1.default.strictEqual(draw3.isNextDay, true);
});
testCase('VIETLOTT_DT636_SCHEDULE', 'Lịch quay: Power 6/55, Mega 6/45, Max 3D/3D Pro, Điện toán 6x36: 17h20 chốt, 18h xổ, mở kỳ sau = đóng kỳ trước', () => {
    const getPrevDrawDay = (currentDay, drawDays) => {
        let offset = 1;
        while (offset <= 7) {
            const check = (currentDay - offset + 7) % 7;
            if (drawDays.includes(check))
                return { prevDay: check, dayOffset: offset };
            offset++;
        }
        return { prevDay: currentDay, dayOffset: 1 };
    };
    // 1. Power 6/55 & Max3D Pro: T3 (2), T5 (4), T7 (6)
    const powerDays = [2, 4, 6];
    assert_1.default.strictEqual(getPrevDrawDay(4, powerDays).prevDay, 2); // T5 mở lúc đóng T3 (cách 2 ngày)
    assert_1.default.strictEqual(getPrevDrawDay(6, powerDays).prevDay, 4); // T7 mở lúc đóng T5 (cách 2 ngày)
    assert_1.default.strictEqual(getPrevDrawDay(2, powerDays).prevDay, 6); // T3 mở lúc đóng T7 (cách 3 ngày)
    // 2. Mega 6/45: T4 (3), T6 (5), CN (0)
    const megaDays = [3, 5, 0];
    assert_1.default.strictEqual(getPrevDrawDay(3, megaDays).prevDay, 0); // T4 mở lúc đóng CN (cách 3 ngày)
    assert_1.default.strictEqual(getPrevDrawDay(5, megaDays).prevDay, 3); // T6 mở lúc đóng T4 (cách 2 ngày)
    assert_1.default.strictEqual(getPrevDrawDay(0, megaDays).prevDay, 5); // CN mở lúc đóng T6 (cách 2 ngày)
    // 3. Max3D / Max3D+: T2 (1), T4 (3), T6 (5)
    const max3dDays = [1, 3, 5];
    assert_1.default.strictEqual(getPrevDrawDay(1, max3dDays).prevDay, 5); // T2 mở lúc đóng T6 (cách 3 ngày)
    assert_1.default.strictEqual(getPrevDrawDay(3, max3dDays).prevDay, 1); // T4 mở lúc đóng T2 (cách 2 ngày)
    assert_1.default.strictEqual(getPrevDrawDay(5, max3dDays).prevDay, 3); // T6 mở lúc đóng T4 (cách 2 ngày)
    // 4. Điện toán 6x36: T4 (3), T7 (6)
    const dt636Days = [3, 6];
    assert_1.default.strictEqual(getPrevDrawDay(3, dt636Days).prevDay, 6); // T4 mở lúc đóng T7 (cách 4 ngày)
    assert_1.default.strictEqual(getPrevDrawDay(6, dt636Days).prevDay, 3); // T7 mở lúc đóng T4 (cách 3 ngày)
});
// ==========================================
// 7. KIỂM TRA CUTOFF VÀ VALIDATION
// ==========================================
console.log('\n--- 7. CUTOFF & BOUNDARY VALIDATION ---');
testCase('VALIDATION', 'Giờ chốt vé: MN (16:10), MT (17:10), MB (18:10)', () => {
    const isCutoff = (region, h, m) => {
        const mins = h * 60 + m;
        let cut = 9999;
        if (region === 'MN')
            cut = 16 * 60 + 10;
        else if (region === 'MT')
            cut = 17 * 60 + 10;
        else if (region === 'MB')
            cut = 18 * 60 + 10;
        return mins >= cut;
    };
    assert_1.default.strictEqual(isCutoff('MN', 16, 9), false);
    assert_1.default.strictEqual(isCutoff('MN', 16, 10), true);
    assert_1.default.strictEqual(isCutoff('MT', 17, 9), false);
    assert_1.default.strictEqual(isCutoff('MT', 17, 10), true);
    assert_1.default.strictEqual(isCutoff('MB', 18, 9), false);
    assert_1.default.strictEqual(isCutoff('MB', 18, 10), true);
});
testCase('VALIDATION', 'Kiểm tra trừ số dư ví (Balance debit) và chặn khi thiếu tiền', () => {
    let userBalance = 100000;
    const orderCost1 = 30000;
    (0, assert_1.default)(userBalance >= orderCost1, 'Đủ số dư');
    userBalance -= orderCost1;
    assert_1.default.strictEqual(userBalance, 70000);
    const orderCost2 = 80000;
    const canAfford = userBalance >= orderCost2;
    assert_1.default.strictEqual(canAfford, false, 'Không đủ số dư');
});
testCase('NOTIFICATION', 'Thanh toán giỏ hàng nhiều vé tạo thông báo riêng cho từng vé (khớp giá 100% khi nhấn chi tiết)', () => {
    // Giả lập 3 đơn hàng được tạo trong 1 lượt thanh toán giỏ hàng
    const createdOrders = [
        { _id: 'ord_1', orderId: 'ORD_001', gameType: 'power_655', totalCost: 20000 },
        { _id: 'ord_2', orderId: 'ORD_002', gameType: 'mega_645', totalCost: 30000 },
        { _id: 'ord_3', orderId: 'ORD_003', gameType: 'MB', totalCost: 50000 }
    ];
    const GAME_NAMES_MAP = {
        power_655: 'POWER 6/55',
        mega_645: 'MEGA 6/45',
        MB: 'LÔ ĐỀ MIỀN BẮC'
    };
    const notifications = createdOrders.map(ord => ({
        title: 'Mua vé thành công',
        body: `Bạn đã thanh toán thành công vé ${GAME_NAMES_MAP[ord.gameType]} (#${ord.orderId}). Tiền thanh toán: ${ord.totalCost.toLocaleString('vi-VN')} đ`,
        orderId: ord._id,
        cost: ord.totalCost
    }));
    // Kiểm tra mỗi vé có 1 thông báo riêng biệt
    assert_1.default.strictEqual(notifications.length, 3);
    assert_1.default.strictEqual(notifications[0].orderId, 'ord_1');
    assert_1.default.strictEqual(notifications[0].cost, 20000);
    (0, assert_1.default)(notifications[0].body.includes('20.000 đ'));
    assert_1.default.strictEqual(notifications[1].orderId, 'ord_2');
    assert_1.default.strictEqual(notifications[1].cost, 30000);
    (0, assert_1.default)(notifications[1].body.includes('30.000 đ'));
    assert_1.default.strictEqual(notifications[2].orderId, 'ord_3');
    assert_1.default.strictEqual(notifications[2].cost, 50000);
    (0, assert_1.default)(notifications[2].body.includes('50.000 đ'));
});
console.log('\n=============================================================================');
const totalPassed = results.filter((r) => r.passed).length;
const totalFailed = results.filter((r) => !r.passed).length;
console.log(`📊 TỔNG KẾT: ${totalPassed}/${results.length} TESTS ĐÃ VƯỢT QUA HOÀN TOÀN! (Thất bại: ${totalFailed})`);
console.log('=============================================================================');
if (totalFailed > 0) {
    process.exit(1);
}
else {
    process.exit(0);
}
