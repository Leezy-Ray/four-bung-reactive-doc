import nodemailer from "nodemailer";

// 创建邮件传输器
// 需要配置环境变量：
// SMTP_HOST - SMTP 服务器地址（如 smtp.gmail.com）
// SMTP_PORT - SMTP 端口（如 587）
// SMTP_USER - SMTP 用户名（邮箱地址）
// SMTP_PASS - SMTP 密码或应用专用密码
// SMTP_FROM - 发件人邮箱地址
export function createTransporter() {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  if (!host || !user || !pass) {
    const missing = [];
    if (!host) missing.push("SMTP_HOST");
    if (!user) missing.push("SMTP_USER");
    if (!pass) missing.push("SMTP_PASS");
    
    throw new Error(
      `SMTP configuration is missing. Please set the following environment variables: ${missing.join(", ")}`
    );
  }

  try {
    return nodemailer.createTransport({
      host,
      port,
      secure: port === 465, // true for 465, false for other ports
      auth: {
        user,
        pass,
      },
    });
  } catch (error) {
    throw new Error(
      `Failed to create SMTP transporter: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

// 发送验证码邮件
export async function sendVerificationCode(
  email: string,
  code: string
): Promise<void> {
  const transporter = createTransporter();
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;

  const mailOptions = {
    from: `"${process.env.SMTP_FROM_NAME || "系统"}" <${from}>`,
    to: email,
    subject: "邮箱验证码",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333;">邮箱验证码</h2>
        <p style="color: #666; font-size: 16px;">您的验证码是：</p>
        <div style="background-color: #f5f5f5; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
          <span style="font-size: 32px; font-weight: bold; color: #007bff; letter-spacing: 8px;">${code}</span>
        </div>
        <p style="color: #999; font-size: 14px;">验证码有效期为 10 分钟，请勿泄露给他人。</p>
        <p style="color: #999; font-size: 14px;">如果您没有请求此验证码，请忽略此邮件。</p>
      </div>
    `,
    text: `您的验证码是：${code}，验证码有效期为 10 分钟，请勿泄露给他人。`,
  };

  await transporter.sendMail(mailOptions);
}

