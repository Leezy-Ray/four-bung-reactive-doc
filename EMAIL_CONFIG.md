# 邮箱服务配置指南

## 📧 配置邮箱服务（SMTP）

项目使用 `nodemailer` 发送验证码邮件。需要配置 SMTP 环境变量。

### 必需的环境变量

在 `.env.production` 文件中添加以下配置：

```env
# SMTP 服务器配置
SMTP_HOST=smtp.example.com        # SMTP 服务器地址
SMTP_PORT=587                      # SMTP 端口（587 或 465）
SMTP_USER=your-email@example.com   # 邮箱地址
SMTP_PASS=your-password            # 邮箱密码或应用专用密码
SMTP_FROM=your-email@example.com  # 发件人邮箱（可选，默认使用 SMTP_USER）
SMTP_FROM_NAME=系统                # 发件人名称（可选，默认为"系统"）
```

### 常见邮箱服务配置

#### 1. Gmail（Google 邮箱）

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password        # 需要使用应用专用密码，不是普通密码
SMTP_FROM=your-email@gmail.com
SMTP_FROM_NAME=系统
```

**重要提示**：
- 需要启用"两步验证"
- 需要生成"应用专用密码"（不是普通密码）
- 生成应用专用密码：Google 账户 → 安全性 → 两步验证 → 应用专用密码

#### 2. QQ 邮箱

```env
SMTP_HOST=smtp.qq.com
SMTP_PORT=587
SMTP_USER=your-email@qq.com
SMTP_PASS=your-authorization-code  # 授权码，不是 QQ 密码
SMTP_FROM=your-email@qq.com
SMTP_FROM_NAME=系统
```

**获取授权码**：
1. 登录 QQ 邮箱
2. 设置 → 账户
3. 开启"POP3/SMTP服务"
4. 生成授权码

#### 3. 163 邮箱（网易邮箱）

```env
SMTP_HOST=smtp.163.com
SMTP_PORT=465
SMTP_USER=your-email@163.com
SMTP_PASS=your-authorization-code  # 授权码
SMTP_FROM=your-email@163.com
SMTP_FROM_NAME=系统
```

**获取授权码**：
1. 登录 163 邮箱
2. 设置 → POP3/SMTP/IMAP
3. 开启 SMTP 服务
4. 生成授权码

#### 4. 企业邮箱（腾讯企业邮箱）

```env
SMTP_HOST=smtp.exmail.qq.com
SMTP_PORT=465
SMTP_USER=your-email@yourdomain.com
SMTP_PASS=your-password
SMTP_FROM=your-email@yourdomain.com
SMTP_FROM_NAME=系统
```

#### 5. Outlook / Hotmail

```env
SMTP_HOST=smtp-mail.outlook.com
SMTP_PORT=587
SMTP_USER=your-email@outlook.com
SMTP_PASS=your-password
SMTP_FROM=your-email@outlook.com
SMTP_FROM_NAME=系统
```

#### 6. 阿里云企业邮箱

```env
SMTP_HOST=smtp.mxhichina.com
SMTP_PORT=465
SMTP_USER=your-email@yourdomain.com
SMTP_PASS=your-password
SMTP_FROM=your-email@yourdomain.com
SMTP_FROM_NAME=系统
```

### 配置步骤

#### 1. 编辑环境变量文件

```bash
cd /var/www/my-app
nano .env.production
```

#### 2. 添加 SMTP 配置

根据你使用的邮箱服务，添加相应的配置：

```env
# 示例：使用 Gmail
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM=your-email@gmail.com
SMTP_FROM_NAME=系统
```

#### 3. 重启容器使配置生效

```bash
docker-compose restart app
```

#### 4. 测试配置

访问注册页面，尝试发送验证码，检查是否能正常收到邮件。

### 端口说明

- **587**: TLS/STARTTLS 端口（推荐，更安全）
- **465**: SSL 端口（旧标准，但仍广泛支持）

### 安全提示

⚠️ **重要**：
- `.env.production` 文件包含敏感信息，**不要提交到 Git**
- 使用应用专用密码或授权码，不要使用普通密码
- 定期更换密码
- 限制 SMTP 账户权限（如果可能）

### 故障排查

#### 问题 1: "SMTP configuration is missing"

**原因**: 环境变量未配置或未加载

**解决**:
1. 检查 `.env.production` 文件是否存在
2. 确认所有必需的变量都已设置
3. 重启容器：`docker-compose restart app`

#### 问题 2: "Invalid login" 或 "authentication failed"

**原因**: 用户名或密码错误

**解决**:
1. 确认使用的是应用专用密码/授权码，不是普通密码
2. 检查邮箱地址是否正确
3. 确认已启用 SMTP 服务

#### 问题 3: "Connection timeout"

**原因**: 网络问题或端口被防火墙阻止

**解决**:
1. 检查服务器网络连接
2. 确认防火墙允许 SMTP 端口（587/465）
3. 尝试使用不同的端口

#### 问题 4: 邮件发送成功但收不到

**原因**: 可能被标记为垃圾邮件

**解决**:
1. 检查垃圾邮件文件夹
2. 将发件人添加到联系人
3. 检查邮件服务商的发送限制

### 查看日志

```bash
# 查看应用日志
docker-compose logs -f app | grep -i email

# 查看所有错误
docker-compose logs app | grep -i error
```

### 开发环境测试

在开发环境中，如果未配置 SMTP，系统会在响应中返回验证码（仅用于测试）：

```json
{
  "success": true,
  "message": "开发模式：验证码为 123456（请配置 SMTP 以发送真实邮件）",
  "devCode": "123456"
}
```

**注意**: 生产环境必须配置 SMTP，否则会返回错误。

---

## 📚 相关文档

- [Nodemailer 文档](https://nodemailer.com/about/)
- [Gmail SMTP 设置](https://support.google.com/mail/answer/7126229)
- [QQ 邮箱 SMTP 设置](https://service.mail.qq.com/cgi-bin/help?subtype=1&&id=28&&no=1001256)


