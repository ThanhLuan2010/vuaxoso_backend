import mongoose, { Document, Schema } from 'mongoose';
import { IUser } from './User';

export interface IOrder extends Document {
  user: mongoose.Types.ObjectId | IUser;
  orderId: string;
  gameType: string;
  playType?: string;
  numbers?: string[];
  items?: { id?: string; playType?: string; numbers: string[]; specialNumbers?: string[]; cost: number; baseCost?: number }[];
  totalCost: number;
  status: 'pending' | 'completed' | 'cancelled';
  drawId?: string; // Kỳ quay (tùy chọn)
  drawCode?: string; // Mã kỳ quay (vd: #1108, #1250)
  provinceName?: string;
  drawDate?: string;
  isWinner?: boolean;
  isSettled?: boolean;
  prizeAmount?: number;
  balanceBefore?: number;
  balanceAfter?: number;
  ticketImageUrl?: string;
  winningNumbers?: string[]; // Kết quả kỳ quay lưu vào để frontend hiển thị
  ipAddress?: string;
  loginDevice?: string;
  createdAt: Date;
  adminNote?: string;
  updatedAt: Date;
}

const orderSchema = new Schema<IOrder>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    orderId: { type: String, required: true, unique: true },
    gameType: { 
      type: String, 
      required: true 
    },
    playType: { type: String },
    numbers: [{ type: String }],
    items: [
      {
        id: { type: String },
        playType: { type: String },
        numbers: [{ type: String, required: true }],
        specialNumbers: [{ type: String }],
        cost: { type: Number, required: true },
        baseCost: { type: Number }
      }
    ],
    totalCost: { type: Number, required: true },
    status: { type: String, enum: ['pending', 'completed', 'cancelled'], default: 'pending' },
    drawId: { type: String },
    drawCode: { type: String },
    provinceName: { type: String },
    drawDate: { type: String },
    isWinner: { type: Boolean, default: false },
    isSettled: { type: Boolean, default: false },
    prizeAmount: { type: Number, default: 0 },
    balanceBefore: { type: Number },
    balanceAfter: { type: Number },
    ticketImageUrl: { type: String },
    winningNumbers: [{ type: String }],
    ipAddress: { type: String },
    loginDevice: { type: String },
    adminNote: { type: String },
  },
  { timestamps: true }
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ user: 1, status: 1, createdAt: -1 });
orderSchema.index({ drawId: 1, status: 1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ gameType: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });

export default mongoose.model<IOrder>('Order', orderSchema);
