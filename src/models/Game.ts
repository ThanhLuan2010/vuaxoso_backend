import mongoose, { Document, Schema } from 'mongoose';

export interface IGame extends Document {
  code: string; // e.g. keno, mega_645, max_3d
  name: string;
  type: 'vietlott' | 'dientoan' | 'kienthiet' | 'lode';
  brandColor?: string;
  bgColor?: string;
  badge?: string; // e.g. "10p-1 kỳ"
  subtext?: string; // e.g. "🏆 2.000.000.000đ"
  isActive: boolean;
  cronExpression?: string; // e.g. "*/10 * * * *"
  drawDurationMinutes?: number; // e.g. 10
  cutoffTime?: string; // Giờ chốt vé (HH:mm, Asia/Ho_Chi_Minh)
  secondCutoffTime?: string; // Giờ chốt vé kỳ 2 trong ngày (nếu có 2 kỳ/ngày)
  autoRandomResult?: boolean;
  riggedResult?: string;
  payoutRates?: Record<string, number>;
  createdAt: Date;
  updatedAt: Date;
}

const gameSchema = new Schema<IGame>(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    type: { type: String, enum: ['vietlott', 'dientoan', 'kienthiet', 'lode'], required: true },
    brandColor: { type: String },
    bgColor: { type: String },
    badge: { type: String },
    subtext: { type: String },
    isActive: { type: Boolean, default: true },
    cronExpression: { type: String },
    drawDurationMinutes: { type: Number, default: 10 },
    cutoffTime: { type: String },
    secondCutoffTime: { type: String },
    autoRandomResult: { type: Boolean, default: false },
    riggedResult: { type: String },
    payoutRates: { type: Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
);

export default mongoose.model<IGame>('Game', gameSchema);
