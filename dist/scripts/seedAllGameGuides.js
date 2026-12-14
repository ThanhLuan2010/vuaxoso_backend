"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importDefault(require("mongoose"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
const Guide_1 = __importDefault(require("../models/Guide"));
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../.env') });
const guides = [
    {
        title: 'Hướng dẫn chơi Lotto 5/35',
        subtitle: 'Xổ số ma trận hiện đại 2 kỳ mỗi ngày',
        iconType: 'LOTTO 5/35',
        order: 1,
        isActive: true,
        content: `
      <h2>1. Giới thiệu Lotto 5/35</h2>
      <p>Lotto 5/35 là trò chơi xổ số tự chọn hấp dẫn với 2 lần quay thưởng mỗi ngày (xổ lúc 13h00 và 21h00 hàng ngày).</p>
      
      <h2>2. Cách thức tham gia</h2>
      <p>Người chơi chọn <strong>5 số chính</strong> trong tập hợp từ <strong>01 đến 35</strong> và <strong>1 số đặc biệt</strong> trong tập hợp từ <strong>01 đến 12</strong>.</p>
      <p>Mệnh giá vé cơ bản: 10.000 đ / bộ số. Quý khách có thể chọn cấp nhân (20k, 30k, 40k, 50k) để nhân giá trị giải thưởng tương ứng.</p>

      <h2>3. Các hình thức chơi</h2>
      <h3>a. Chơi Cơ bản</h3>
      <p>Chọn đúng 5 số chính và 1 số đặc biệt.</p>
      <h3>b. Bao Số Chính</h3>
      <p>Chọn từ 4 số (Bao 4) hoặc từ 6 đến 15 số chính kết hợp với 1 số đặc biệt. Hệ thống sẽ tự động ghép thành tất cả các bộ 5 số tham gia dự thưởng.</p>
      <h3>c. Bao Số Đặc Biệt</h3>
      <p>Chọn 5 số chính và từ 2 đến 12 số đặc biệt để gia tăng tối đa cơ hội trúng giải đặc biệt.</p>

      <h2>4. Cơ cấu giải thưởng</h2>
      <ul>
        <li><strong>Giải Jackpot:</strong> Trùng khớp cả 5 số chính và 1 số đặc biệt.</li>
        <li><strong>Giải Nhất:</strong> Trùng khớp 5 số chính.</li>
        <li><strong>Giải Nhì:</strong> Trùng khớp 4 số chính + 1 số đặc biệt.</li>
        <li><strong>Giải Ba:</strong> Trùng khớp 4 số chính.</li>
        <li><strong>Giải Tư:</strong> Trùng khớp 3 số chính + 1 số đặc biệt.</li>
        <li><strong>Giải Năm:</strong> Trùng khớp 3 số chính.</li>
        <li><strong>Giải Sáu:</strong> Trùng khớp 2 số chính + 1 số đặc biệt.</li>
      </ul>
    `
    },
    {
        title: 'Hướng dẫn chơi Lotto 5/70',
        subtitle: 'Giải thưởng Jackpot khổng lồ mỗi ngày',
        iconType: 'LOTTO 5/70',
        order: 2,
        isActive: true,
        content: `
      <h2>1. Giới thiệu Lotto 5/70</h2>
      <p>Lotto 5/70 mang phong cách xổ số kiểu Mỹ với giá trị giải thưởng tích lũy cực lớn. Trò chơi quay thưởng 2 kỳ/ngày lúc <strong>12h45</strong> và <strong>20h45</strong> hàng ngày.</p>
      
      <h2>2. Cách thức chọn số</h2>
      <p>Người chơi lựa chọn <strong>5 số chính</strong> trong tập hợp từ <strong>01 đến 70</strong> và <strong>1 số đặc biệt</strong> trong tập hợp từ <strong>01 đến 25</strong>.</p>

      <h2>3. Các cách chơi đa dạng</h2>
      <ul>
        <li><strong>Vé Cơ bản:</strong> Chọn 5 số chính + 1 số đặc biệt.</li>
        <li><strong>Bao Số Chính:</strong> Chọn Bao 4 hoặc Bao 6 đến Bao 15 số chính.</li>
        <li><strong>Bao Số Đặc Biệt:</strong> Chọn từ 2 đến 12 số đặc biệt.</li>
      </ul>

      <h2>4. Cơ cấu trúng thưởng</h2>
      <p>Trúng Jackpot khi trùng khớp toàn bộ 5 số chính và số đặc biệt. Ngoài ra còn có các giải phụ hấp dẫn dành cho người chơi trùng 5 số, 4 số, 3 số hoặc chỉ cần trùng số đặc biệt.</p>
    `
    },
    {
        title: 'Hướng dẫn chơi Keno Cơ bản & Chẵn Lẻ - Lớn Nhỏ',
        subtitle: 'Xổ nhanh 8 phút một kỳ liên tục cả ngày',
        iconType: 'KENO',
        order: 3,
        isActive: true,
        content: `
      <h2>1. Giới thiệu Keno</h2>
      <p>Keno là trò chơi xổ số quay nhanh mở thưởng liên tục từ 06h00 đến 21h55 hàng ngày với tần suất <strong>8 phút/kỳ</strong>.</p>
      
      <h2>2. Cách chơi Keno Cơ bản</h2>
      <p>Người chơi lựa chọn từ 1 đến 10 con số (tương ứng Bậc 1 đến Bậc 10) trong tập hợp từ 01 đến 80.</p>
      <p>Trong mỗi kỳ quay, hệ thống sẽ rút ngẫu nhiên 20 con số trúng thưởng.</p>
      <ul>
        <li><strong>Bậc 10:</strong> Trúng tối đa lên đến 2 tỷ đồng cho 10.000đ vé cược. Đặc biệt, Bậc 10 không trùng số nào vẫn trúng 10.000đ!</li>
        <li><strong>Bậc 1 đến Bậc 9:</strong> Tỷ lệ trả thưởng tương ứng số lượng con số trùng khớp.</li>
      </ul>

      <h2>3. Cách chơi Keno Chẵn Lẻ - Lớn Nhỏ</h2>
      <ul>
        <li><strong>Lớn:</strong> Có từ 13 số trở lên nằm trong khoảng 41 - 80 (Tỷ lệ 1 ăn 2).</li>
        <li><strong>Nhỏ:</strong> Có từ 13 số trở lên nằm trong khoảng 01 - 40 (Tỷ lệ 1 ăn 2).</li>
        <li><strong>Hòa Lớn - Nhỏ:</strong> Có đúng 10 số Lớn và 10 số Nhỏ (Tỷ lệ 1 ăn 2.6).</li>
        <li><strong>Chẵn:</strong> Có từ 13 số chẵn trở lên (Tỷ lệ 1 ăn 2).</li>
        <li><strong>Lẻ:</strong> Có từ 13 số lẻ trở lên (Tỷ lệ 1 ăn 2).</li>
        <li><strong>Hòa Chẵn - Lẻ:</strong> Có đúng 10 số chẵn và 10 số lẻ (Tỷ lệ 1 ăn 2.6).</li>
      </ul>
    `
    },
    {
        title: 'Hướng dẫn chơi Bao Keno',
        subtitle: 'Bao nhiều số gia tăng cơ hội trúng thưởng',
        iconType: 'BAO KENO',
        order: 4,
        isActive: true,
        content: `
      <h2>1. Giới thiệu Bao Keno</h2>
      <p>Bao Keno cho phép người chơi chọn nhiều hơn số lượng con số của một bậc dự thưởng thông thường (từ 3 đến 15 số), hệ thống sẽ tự động ghép thành tất cả các tổ hợp bậc cược tương ứng.</p>

      <h2>2. Cách thức đặt vé</h2>
      <p>1. Chọn loại Bao: Bao 3, Bao 4, Bao 5... cho đến Bao 15.</p>
      <p>2. Chọn Bậc dự thưởng: Bậc 2, Bậc 3... Bậc 10.</p>
      <p>3. Chọn các con số trong khoảng 01 - 80 hoặc nhấn "Chọn nhanh" để hệ thống chọn ngẫu nhiên.</p>
      <p>4. Chọn mệnh giá cược: 10k, 20k, 30k, 40k, 50k.</p>

      <h2>3. Cách tính tiền vé</h2>
      <p><strong>Tiền vé = Số tổ hợp x Mệnh giá cược x Số kỳ quay</strong></p>
      <p>Ví dụ: Bao 4 - Bậc 3 gồm 4 tổ hợp. Mệnh giá 10k cho 1 kỳ = 40.000 đ.</p>
    `
    },
    {
        title: 'Hướng dẫn chơi Bingo 18 (111 - 666)',
        subtitle: 'Quay số 3 viên xúc xắc 6 phút một kỳ',
        iconType: 'BINGO18',
        order: 5,
        isActive: true,
        content: `
      <h2>1. Giới thiệu Bingo 18</h2>
      <p>Bingo 18 là trò chơi xổ số nhanh được xác định kết quả dựa trên 3 viên xúc xắc (mỗi viên có các mặt từ 1 đến 6). Mở thưởng <strong>6 phút/kỳ</strong> liên tục hàng ngày.</p>

      <h2>2. Các hình thức cược</h2>
      <h3>a. Cược Cơ bản</h3>
      <ul>
        <li><strong>Một số:</strong> Chọn 1 số từ 1 đến 6. Trúng thưởng khi có ít nhất 1 viên xúc xắc xuất hiện số đã chọn (Tỷ lệ x1.2 đến x3).</li>
        <li><strong>Hai số trùng:</strong> Chọn các cặp số đôi (11, 22, 33, 44, 55, 66). Trúng thưởng khi kết quả có ít nhất 2 viên cùng mặt (Tỷ lệ x7.5).</li>
        <li><strong>Ba số trùng:</strong> Chọn bộ ba (111, 222, 333, 444, 555, 666). Trúng thưởng lớn khi cả 3 viên cùng mặt (Tỷ lệ x120).</li>
      </ul>

      <h3>b. Cược Cộng tổng</h3>
      <p>Dự đoán chính xác Tổng điểm của cả 3 viên xúc xắc (tổng từ 3 đến 18). Tổng điểm càng hiếm (như tổng 3 hoặc tổng 18) tỷ lệ trả thưởng càng cao, lên tới <strong>1 ăn 120</strong>.</p>

      <h3>c. Cược Tài Xỉu - Hòa</h3>
      <ul>
        <li><strong>Tài:</strong> Tổng điểm từ 12 đến 18 (Tỷ lệ 1 ăn 2).</li>
        <li><strong>Xỉu:</strong> Tổng điểm từ 3 đến 9 (Tỷ lệ 1 ăn 2).</li>
        <li><strong>Hòa:</strong> Tổng điểm bằng 10 hoặc 11 (Tỷ lệ 1 ăn 3).</li>
      </ul>
    `
    },
    {
        title: 'Hướng dẫn chơi Power 6/55',
        subtitle: 'Jackpot khởi điểm 30 tỷ đồng cực đỉnh',
        iconType: 'POWER',
        order: 6,
        isActive: true,
        content: `
      <h2>1. Giới thiệu Power 6/55</h2>
      <p>Power 6/55 là sản phẩm xổ số ma trận có giải thưởng Jackpot 1 tối thiểu từ <strong>30 tỷ đồng</strong> và Jackpot 2 tối thiểu từ <strong>3 tỷ đồng</strong>, cộng dồn vô hạn sau mỗi kỳ không có người trúng.</p>
      <p>Quay số mở thưởng lúc <strong>18h00 các ngày Thứ 3, Thứ 5 và Thứ 7</strong> hàng tuần.</p>

      <h2>2. Cách chơi Cơ bản</h2>
      <p>Chọn 6 con số trong tập hợp từ 01 đến 55. Mỗi bộ số có giá 10.000 đ.</p>

      <h2>3. Cách chơi Bao</h2>
      <p>Bao 5, Bao 7, Bao 8, Bao 9, Bao 10, Bao 11, Bao 12, Bao 13, Bao 14, Bao 15, Bao 18.</p>

      <h2>4. Cơ cấu giải thưởng</h2>
      <ul>
        <li><strong>Jackpot 1:</strong> Trùng khớp cả 6 số chính.</li>
        <li><strong>Jackpot 2:</strong> Trùng khớp 5 số chính + số đặc biệt (Bonus).</li>
        <li><strong>Giải Nhất:</strong> Trùng khớp 5 số chính (40.000.000 đ).</li>
        <li><strong>Giải Nhì:</strong> Trùng khớp 4 số chính (500.000 đ).</li>
        <li><strong>Giải Ba:</strong> Trùng khớp 3 số chính (50.000 đ).</li>
      </ul>
    `
    },
    {
        title: 'Hướng dẫn chơi Mega 6/45',
        subtitle: 'Jackpot khởi điểm 12 tỷ đồng',
        iconType: 'MEGA',
        order: 7,
        isActive: true,
        content: `
      <h2>1. Giới thiệu Mega 6/45</h2>
      <p>Mega 6/45 mở thưởng lúc <strong>18h00 các ngày Thứ 4, Thứ 6 và Chủ nhật</strong> hàng tuần với Jackpot tối thiểu <strong>12 tỷ đồng</strong>.</p>
      
      <h2>2. Cách thức chọn số</h2>
      <p>Chọn 6 số trong tập hợp từ 01 đến 45. Quý khách có thể chơi đơn lẻ từng bộ số hoặc chơi bao (Bao 5, Bao 7 đến Bao 18).</p>

      <h2>3. Cơ cấu giải thưởng</h2>
      <ul>
        <li><strong>Jackpot:</strong> Trùng cả 6 số (Tối thiểu 12 tỷ đồng).</li>
        <li><strong>Giải Nhất:</strong> Trùng 5 số (10.000.000 đ).</li>
        <li><strong>Giải Nhì:</strong> Trùng 4 số (300.000 đ).</li>
        <li><strong>Giải Ba:</strong> Trùng 3 số (30.000 đ).</li>
      </ul>
    `
    },
    {
        title: 'Hướng dẫn chơi Max 3D & Max 3D Pro',
        subtitle: 'Xổ số quay số theo bộ 3 chữ số hấp dẫn',
        iconType: 'MAX 3D/3DPRO',
        order: 8,
        isActive: true,
        content: `
      <h2>1. Giới thiệu Max 3D & Max 3D Pro</h2>
      <p>Max 3D quay thưởng vào các ngày Thứ 2, Thứ 4, Thứ 6. Max 3D Pro quay thưởng vào các ngày Thứ 3, Thứ 5, Thứ 7 lúc 18h00.</p>
      
      <h2>2. Cách chơi Max 3D</h2>
      <p>Chọn 1 bộ 3 chữ số từ 000 đến 999. Có các hạng giải Đặc biệt, Nhất, Nhì, Ba.</p>

      <h2>3. Cách chơi Max 3D+ & Max 3D Pro</h2>
      <p>Chọn 2 bộ 3 chữ số (ví dụ: 123 và 456). Trúng giải Đặc biệt lên tới 2 tỷ đồng cho mỗi vé 10.000đ đối với Max 3D Pro!</p>
    `
    },
    {
        title: 'Hướng dẫn chơi Lô Đề 3 Miền',
        subtitle: 'Tỷ lệ trả thưởng cao hàng đầu thị trường',
        iconType: 'LÔ ĐỀ MIỀN BẮC',
        order: 9,
        isActive: true,
        content: `
      <h2>1. Giới thiệu Lô Đề 3 Miền</h2>
      <p>Áp dụng kết quả xổ số kiến thiết hàng ngày của 3 miền: Miền Bắc (18h15), Miền Trung (17h15), Miền Nam (16h15).</p>

      <h2>2. Các hình thức cược phổ biến</h2>
      <ul>
        <li><strong>Bao lô 2 số:</strong> Đánh 2 chữ số cuối của tất cả các giải trong kỳ quay.</li>
        <li><strong>Đề Đặc biệt:</strong> Đánh 2 chữ số cuối cùng của giải Đặc biệt (1 ăn 99).</li>
        <li><strong>Đề Đầu:</strong> Đánh 2 chữ số của giải Bảy (MB) hoặc giải Tám (MN/MT).</li>
        <li><strong>3 Càng:</strong> Đánh 3 chữ số cuối giải Đặc biệt hoặc giải Nhất (1 ăn 900).</li>
        <li><strong>4 Càng:</strong> Đánh 4 chữ số cuối giải Đặc biệt (1 ăn 8.800).</li>
        <li><strong>Lô Xiên (Xiên 2, Xiên 3, Xiên 4):</strong> Đánh cùng lúc 2, 3 hoặc 4 con lô, trúng thưởng khi tất cả các con đều về.</li>
        <li><strong>Lô Trượt (Trượt 4, 8, 10):</strong> Trúng thưởng khi tất cả các con số lựa chọn đều KHÔNG xuất hiện trong kết quả.</li>
      </ul>
    `
    },
    {
        title: 'Hướng dẫn mua vé Xổ Số Kiến Thiết 3 Miền',
        subtitle: 'Vé số truyền thống gửi giữ an toàn tuyệt đối',
        iconType: 'XSKT 3 MIỀN',
        order: 10,
        isActive: true,
        content: `
      <h2>1. Xổ số kiến thiết truyền thống</h2>
      <p>Hệ thống hỗ trợ đặt mua vé số truyền thống của tất cả các tỉnh thành thuộc Miền Bắc, Miền Trung và Miền Nam.</p>
      
      <h2>2. Quy trình gửi giữ và trả thưởng</h2>
      <p>Vé được nhân viên in và gửi giữ an toàn tại kho của đại lý. Trước giờ quay số, ảnh chụp vé thực tế được cập nhật vào mục Chi tiết đơn hàng của Quý khách.</p>
      <p>Khi trúng thưởng, tiền thưởng sẽ được hệ thống tự động cộng trực tiếp vào số dư ví của Quý khách trong tài khoản.</p>
    `
    },
    {
        title: 'Hướng dẫn tính năng Mua Chung Vietlott',
        subtitle: 'Hùn vốn bao số lớn chia thưởng minh bạch',
        iconType: 'MUACHUNG',
        order: 11,
        isActive: true,
        content: `
      <h2>1. Tính năng Mua Chung là gì?</h2>
      <p>Mua Chung (Co-buy) là hình thức cho phép nhiều người chơi cùng góp vốn để sở hữu các vé bao khủng (Bao 9, Bao 12, Bao 15, Bao 18...) của Power 6/55 và Mega 6/45.</p>

      <h2>2. Lợi ích khi Mua Chung</h2>
      <ul>
        <li>Chi phí tham gia cực nhỏ (chỉ từ 10.000đ - 50.000đ/phần).</li>
        <li>Tỷ lệ bao phủ nhiều con số, gia tăng xác suất trúng Jackpot gấp hàng chục lần so với vé đơn.</li>
        <li>Hệ thống tự động trả thưởng minh bạch đúng tỷ lệ % phần vốn đã góp của từng người chơi ngay sau khi có kết quả.</li>
      </ul>
    `
    }
];
async function seed() {
    try {
        const mongoUri = process.env.MONGODB_URI;
        if (!mongoUri) {
            console.error('MONGODB_URI not found in env');
            process.exit(1);
        }
        await mongoose_1.default.connect(mongoUri);
        console.log('Connected to MongoDB');
        for (const item of guides) {
            await Guide_1.default.findOneAndUpdate({ title: item.title }, { $set: item }, { upsert: true, new: true });
            console.log(`✓ Seeded guide: ${item.title}`);
        }
        const total = await Guide_1.default.countDocuments();
        console.log(`\nHoàn tất seed hướng dẫn! Tổng cộng: ${total} bài hướng dẫn trong hệ thống.`);
        process.exit(0);
    }
    catch (err) {
        console.error('Error seeding guides:', err);
        process.exit(1);
    }
}
seed();
