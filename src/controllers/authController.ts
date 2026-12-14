import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import UserLog from '../models/UserLog';
import { sendEmail } from '../utils/sendEmail';
import { EncryptionHelper } from '../utils/EncryptionHelper';

const generateToken = (id: string) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'supersecretjwtkey_vuaxoso_2026', {
    expiresIn: '30d',
  });
};

export const registerUser = async (req: Request, res: Response) => {
  try {
    const { phone, name, password } = req.body;
    const ipHeader = req.headers['x-forwarded-for'];
    const ipString = Array.isArray(ipHeader) ? ipHeader[0] : ipHeader;
    const ip = ipString ? ipString.split(',')[0].trim() : (req.socket.remoteAddress || '');

    const encryptedPhone = EncryptionHelper.encryptDeterministic(phone);
    let userExists = await User.findOne({ phone: encryptedPhone });
    if (!userExists) {
      userExists = await User.findOne({ phone }); // fallback for unmigrated data
    }
    if (userExists) {
      return res.status(400).json({ message: 'Số điện thoại đã tồn tại' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await User.create({
      phone,
      name,
      passwordHash,
      registerIp: ip as string,
      loginIp: ip as string
    });

    if (user) {
      await UserLog.create({
        user: user._id,
        action: 'REGISTER',
        details: 'Đăng ký tài khoản mới',
        ip: ip as string,
      });

      res.status(201).json({
        _id: user.id,
        name: user.name,
        phone: user.phone,
        balance: user.balance,
        role: user.role,
        isMasterAdmin: !!user.isMasterAdmin || user.phone === 'admin',
        permissions: user.permissions || { tabs: {}, userFields: {} },
        token: generateToken(user.id),
      });
    } else {
      res.status(400).json({ message: 'Dữ liệu không hợp lệ' });
    }
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const loginUser = async (req: Request, res: Response) => {
  try {
    const { phone, password } = req.body;
    const ipHeader = req.headers['x-forwarded-for'];
    const ipString = Array.isArray(ipHeader) ? ipHeader[0] : ipHeader;
    const ip = ipString ? ipString.split(',')[0].trim() : (req.socket.remoteAddress || '');
    const device = req.headers['user-agent'] || 'Unknown';

    const encryptedPhone = EncryptionHelper.encryptDeterministic(phone);
    let user = await User.findOne({ phone: encryptedPhone });
    if (!user) {
      // Fallback cho sđt cũ chưa mã hoá trong DB
      const rawUser = await User.collection.findOne({ phone: phone });
      if (rawUser) {
        user = await User.findById(rawUser._id);
        if (user) {
          user.phone = phone; // tự động mã hoá khi lưu lại
          await user.save();
        }
      }
    }

    if (user && (await bcrypt.compare(password, user.passwordHash))) {
      if (user.status === 'locked') {
        return res.status(401).json({ message: 'Tài khoản của bạn đã bị khoá. Vui lòng liên hệ CSKH.' });
      }

      // Check password expiration
      const now = new Date();
      let isExpired = false;
      const lastChangedAt = user.lastPasswordChangedAt || user.createdAt || new Date('2020-01-01');

      if (user.role === 'user') {
        const daysDiff = (now.getTime() - lastChangedAt.getTime()) / (1000 * 3600 * 24);
        if (daysDiff >= 60) isExpired = true;
      } else if (user.role === 'staff') {
        const daysDiff = (now.getTime() - lastChangedAt.getTime()) / (1000 * 3600 * 24);
        if (daysDiff >= 30) isExpired = true;
      }

      if (isExpired) {
        return res.status(403).json({
          code: 'PASSWORD_EXPIRED',
          message: 'Mật khẩu của bạn đã hết hạn. Vui lòng đổi mật khẩu mới để tiếp tục.',
          userId: user._id
        });
      }

      // Update login info
      user.loginIp = ip as string;
      user.loginDevice = device;
      user.lastLoginAt = new Date();
      await user.save();

      await UserLog.create({
        user: user._id,
        action: 'LOGIN',
        details: 'Đăng nhập vào hệ thống',
        ip: ip as string,
        device: device,
      });

      const isMaster = !!user.isMasterAdmin || user.name === 'Admin Master' || user.phone === 'admin' || user.phone === '0955816728';
      if (isMaster && !user.isMasterAdmin) {
        user.isMasterAdmin = true;
        await User.updateOne({ _id: user._id }, { isMasterAdmin: true });
      }

      res.json({
        _id: user.id,
        name: user.name,
        phone: user.phone,
        balance: user.balance,
        role: user.role,
        isMasterAdmin: isMaster,
        permissions: user.permissions || { tabs: {}, userFields: {} },
        address: user.address,
        email: user.email,
        emailVerified: user.emailVerified,
        cccdNumber: user.cccdNumber,
        cccdImage: user.cccdImage,
        isInfoUpdated: user.isInfoUpdated,
        hasWithdrawPassword: !!user.withdrawPasswordHash,
        token: generateToken(user.id),
      });
    } else {
      res.status(401).json({ message: 'Sai số điện thoại hoặc mật khẩu' });
    }
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const getProfile = async (req: any, res: Response) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash');
    if (user) {
      const isMaster = !!user.isMasterAdmin || user.name === 'Admin Master' || user.phone === 'admin' || user.phone === '0955816728';
      if (isMaster && !user.isMasterAdmin) {
        user.isMasterAdmin = true;
        await User.updateOne({ _id: user._id }, { isMasterAdmin: true });
      }
      const userObj = user.toObject();
      const hasWithdrawPassword = !!userObj.withdrawPasswordHash;
      delete (userObj as any).withdrawPasswordHash;
      res.json({
        ...userObj,
        hasWithdrawPassword,
        isMasterAdmin: isMaster,
        permissions: userObj.permissions || { tabs: {}, userFields: {} }
      });
    } else {
      res.status(404).json({ message: 'Không tìm thấy người dùng' });
    }
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const updateProfile = async (req: any, res: Response) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    }

    const { name, address, email, cccdImage, cccdNumber, banks, wallets, withdrawPassword } = req.body;

    // Check if user is trying to update basic profile info
    const isUpdatingProfileInfo = name !== undefined || address !== undefined || email !== undefined || cccdImage !== undefined || cccdNumber !== undefined;

    if (isUpdatingProfileInfo) {
      if (user.isInfoUpdated) {
        return res.status(403).json({ message: 'Bạn đã xác minh thông tin và không thể tự chỉnh sửa. Vui lòng liên hệ CSKH.' });
      }

      // Require all fields to be present
      if (!name || !address || !email || !cccdImage || !cccdNumber) {
        return res.status(400).json({ message: 'Vui lòng điền đầy đủ Họ và tên, CMND/CCCD, Địa chỉ, Email và Ảnh mặt trước CCCD.' });
      }

      user.name = name;
      user.address = address;
      if (user.email !== email) {
        user.emailVerified = false;
      }
      user.email = email;
      user.cccdImage = cccdImage;
      user.cccdNumber = cccdNumber;

      // Lock after first successful save
      user.isInfoUpdated = true;

      await UserLog.create({
        user: user._id,
        action: 'UPDATE_PROFILE',
        details: 'Cập nhật thông tin định danh cá nhân',
        ip: (req.headers['x-forwarded-for'] || req.socket.remoteAddress) as string,
      });
    }

    if (banks !== undefined) {
      if (banks.length > 3) return res.status(400).json({ message: 'Tối đa 3 Tài khoản ngân hàng' });
      user.banks = banks;
    }
    if (wallets !== undefined) {
      if (wallets.length > 4) return res.status(400).json({ message: 'Tối đa 4 Ví USDT' });
      user.wallets = wallets;
    }

    if (withdrawPassword) {
      const isSameAsLogin = await bcrypt.compare(withdrawPassword, user.passwordHash);
      if (isSameAsLogin) {
        return res.status(400).json({ message: 'Mật Khẩu Rút Tiền phải khác với Mật khẩu Đăng Nhập' });
      }

      const salt = await bcrypt.genSalt(10);
      user.withdrawPasswordHash = await bcrypt.hash(withdrawPassword, salt);
    }

    await user.save();

    const userObj = user.toObject();
    const hasWithdrawPassword = !!userObj.withdrawPasswordHash;
    delete (userObj as any).withdrawPasswordHash;
    delete (userObj as any).passwordHash;

    res.json({ ...userObj, hasWithdrawPassword });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};


export const sendEmailOtp = async (req: any, res: Response) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    }

    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Vui lòng cung cấp email' });
    }

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Save to user with 10 minutes expiration
    user.emailOtp = otp;
    user.emailOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
    user.email = email; // Update email field temporarily if changed
    await user.save();

    // Send email
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e1e1e1; border-radius: 10px;">
        <h2 style="color: #0A3B7C; text-align: center;">App Thần Tài</h2>
        <p>Xin chào ${user.name},</p>
        <p>Mã OTP xác thực email của bạn là:</p>
        <div style="background-color: #f4f4f4; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; border-radius: 5px; margin: 20px 0;">
          ${otp}
        </div>
        <p>Mã này sẽ hết hạn sau 10 phút. Vui lòng không chia sẻ mã này cho bất kỳ ai.</p>
        <p>Trân trọng,<br>Đội ngũ App Thần Tài</p>
      </div>
    `;

    const success = await sendEmail(email, 'Mã xác thực Email - App Thần Tài', html);

    if (success) {
      res.json({ message: 'Đã gửi mã xác thực đến email của bạn' });
    } else {
      res.status(500).json({ message: 'Lỗi gửi email. Vui lòng thử lại sau.' });
    }
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const verifyEmailOtp = async (req: any, res: Response) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    }

    const { otp } = req.body;
    if (!otp) {
      return res.status(400).json({ message: 'Vui lòng nhập mã OTP' });
    }

    if (!user.emailOtp || !user.emailOtpExpires) {
      return res.status(400).json({ message: 'Bạn chưa yêu cầu gửi mã OTP' });
    }

    if (user.emailOtpExpires.getTime() < Date.now()) {
      return res.status(400).json({ message: 'Mã OTP đã hết hạn' });
    }

    if (user.emailOtp !== otp) {
      return res.status(400).json({ message: 'Mã OTP không hợp lệ' });
    }

    // Success
    user.emailVerified = true;
    user.emailOtp = undefined;
    user.emailOtpExpires = undefined;
    await user.save();

    const userObj = user.toObject();
    const hasWithdrawPassword = !!userObj.withdrawPasswordHash;
    delete (userObj as any).withdrawPasswordHash;
    delete (userObj as any).passwordHash;

    res.json({ ...userObj, hasWithdrawPassword });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const changePassword = async (req: any, res: Response) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    }

    const { oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword) {
      return res.status(400).json({ message: 'Vui lòng cung cấp mật khẩu cũ và mới' });
    }

    const isMatch = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ message: 'Mật khẩu cũ không đúng' });
    }

    const salt = await bcrypt.genSalt(10);
    user.passwordHash = await bcrypt.hash(newPassword, salt);
    user.lastPasswordChangedAt = new Date();

    await user.save();

    res.json({ message: 'Đổi mật khẩu thành công' });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const changeExpiredPassword = async (req: Request, res: Response) => {
  try {
    const { phone, oldPassword, newPassword } = req.body;
    if (!phone || !oldPassword || !newPassword) {
      return res.status(400).json({ message: 'Vui lòng cung cấp đủ thông tin' });
    }

    const encryptedPhone = EncryptionHelper.encryptDeterministic(phone);
    let user = await User.findOne({ phone: encryptedPhone });
    if (!user) {
      user = await User.findOne({ phone });
    }
    if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng' });

    const isMatch = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!isMatch) return res.status(400).json({ message: 'Mật khẩu hiện tại không đúng' });

    const salt = await bcrypt.genSalt(10);
    user.passwordHash = await bcrypt.hash(newPassword, salt);
    user.lastPasswordChangedAt = new Date();
    await user.save();

    res.json({ message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.' });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
