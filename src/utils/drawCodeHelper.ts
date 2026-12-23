import Draw from '../models/Draw';

/**
 * Dải mã kỳ quay (drawCode) RIÊNG BIỆT, không chồng chéo giữa bất kỳ game nào.
 * Tất cả đều giữ định dạng #<chữ số> để tương thích tuyệt đối với Mobile/CMS/Backend.
 */
export const DRAW_CODE_BASES: Record<string, number> = {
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

export const getDrawCodeBase = (gameCode: string): number => {
  const code = String(gameCode || '').trim();
  if (DRAW_CODE_BASES[code] !== undefined) {
    return DRAW_CODE_BASES[code];
  }
  // Fallback deterministic range cho các game mới thêm sau này (300000..899000)
  let hash = 0;
  for (let i = 0; i < code.length; i++) {
    hash = (hash * 31 + code.charCodeAt(i)) % 600;
  }
  return 300000 + hash * 1000;
};

export const getDrawCodeBandMax = (gameCode: string): number => {
  const base = getDrawCodeBase(gameCode);
  if (base >= 1000000) return base + 999999;
  return base + 9999;
};

export const formatDrawCode = (num: number): string => {
  return `#${num}`;
};

/**
 * Lấy tập hợp tất cả drawCode hiện đang tồn tại trên TOÀN BỘ hệ thống (mọi game).
 */
export const loadAllExistingDrawCodes = async (): Promise<Set<string>> => {
  const docs = await Draw.find({}).select('drawCode').lean();
  const set = new Set<string>();
  for (const d of docs) {
    if (d.drawCode) set.add(String(d.drawCode).trim());
  }
  return set;
};

/**
 * Tính số bắt đầu tiếp theo (lastDrawNum) cho một game trong dải riêng của nó.
 * Không bao giờ rơi về số cũ nằm ngoài dải (tránh va chạm với game khác).
 */
export const getGameLastDrawNum = async (gameId: any, gameCode: string): Promise<number> => {
  const base = getDrawCodeBase(gameCode);
  const bandMax = getDrawCodeBandMax(gameCode);

  const draws = await Draw.find({ game: gameId }).select('drawCode').lean();
  let maxInBand = base;
  for (const d of draws) {
    const match = String(d.drawCode || '').match(/^#?(\d+)$/);
    if (match) {
      const val = parseInt(match[1], 10);
      if (!isNaN(val) && val >= base && val <= bandMax) {
        if (val > maxInBand) maxInBand = val;
      }
    }
  }
  return maxInBand;
};

/**
 * Sinh mã kỳ quay DUY NHẤT TOÀN HỆ THỐNG cho một game.
 */
export const allocateNextUniqueDrawCode = (
  currentLastNum: number,
  globalExistingCodes: Set<string>
): { nextNum: number; drawCode: string } => {
  let num = currentLastNum;
  let code = '';
  do {
    num += 1;
    code = formatDrawCode(num);
  } while (globalExistingCodes.has(code));
  globalExistingCodes.add(code);
  return { nextNum: num, drawCode: code };
};
