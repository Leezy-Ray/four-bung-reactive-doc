# SMTP 配置字段说明

## 📋 字段详细说明

### ❌ **不能随便填的字段**

#### 1. `SMTP_HOST` - SMTP 服务器地址
**不能随便填！** 必须使用邮箱服务商提供的 SMTP 服务器地址。

**常见邮箱的 SMTP 服务器地址**：
- **QQ 邮箱**: `smtp.qq.com`
- **163 邮箱**: `smtp.163.com`
- **Gmail**: `smtp.gmail.com`
- **Outlook**: `smtp-mail.outlook.com`
- **企业邮箱（腾讯）**: `smtp.exmail.qq.com`

**错误示例**：
```env
SMTP_HOST=随便填  # ❌ 错误！会导致连接失败
SMTP_HOST=localhost  # ❌ 错误！除非你本地有 SMTP 服务器
```

**正确示例**：
```env
SMTP_HOST=smtp.qq.com  # ✅ 正确
```

---

#### 2. `SMTP_PORT` - SMTP 端口
**不能随便填！** 必须使用邮箱服务商指定的端口。

**常见端口**：
- **587**: STARTTLS 端口（推荐，更安全）
- **465**: SSL 端口（旧标准，但仍广泛支持）
- **25**: 传统端口（通常被防火墙阻止，不推荐）

**不同邮箱的端口选择**：

| 邮箱服务 | 推荐端口 | 备选端口 |
|---------|---------|---------|
| QQ 邮箱 | 587 | 465 |
| 163 邮箱 | 465 | 587 |
| Gmail | 587 | 465 |
| Outlook | 587 | - |

**错误示例**：
```env
SMTP_PORT=1234  # ❌ 错误！会导致连接失败
SMTP_PORT=随便填  # ❌ 错误！
```

**正确示例**：
```env
SMTP_PORT=587  # ✅ 正确（QQ 邮箱）
SMTP_PORT=465  # ✅ 正确（163 邮箱）
```

---

### ✅ **可以自定义的字段**

#### 3. `SMTP_FROM_NAME` - 发件人显示名称
**可以随便填！** 这是显示在收件人邮箱中的发件人名称，可以自定义。

**作用**：
- 收件人看到的邮件发件人名称
- 例如：`"系统" <your-email@qq.com>` 中的 "系统" 部分

**示例**：
```env
SMTP_FROM_NAME=系统              # ✅ 可以
SMTP_FROM_NAME=我的网站          # ✅ 可以
SMTP_FROM_NAME=验证码服务        # ✅ 可以
SMTP_FROM_NAME=随便填什么都可以  # ✅ 可以
```

**注意**：
- 如果不填写，默认使用 `"系统"`
- 建议使用有意义的中文或英文名称
- 某些邮箱服务商可能会过滤显示名称，但通常都可以自定义

---

### 📝 **其他重要字段**

#### 4. `SMTP_USER` - 邮箱地址
**不能随便填！** 必须是你的真实邮箱地址。

```env
SMTP_USER=your-email@qq.com  # ✅ 正确
SMTP_USER=随便填  # ❌ 错误！必须是真实邮箱
```

#### 5. `SMTP_PASS` - 授权码/密码
**不能随便填！** 必须是邮箱的授权码或应用专用密码。

```env
SMTP_PASS=你的授权码  # ✅ 正确（你已经填写了）
SMTP_PASS=随便填  # ❌ 错误！会导致认证失败
```

#### 6. `SMTP_FROM` - 发件人邮箱（可选）
**可以省略**，如果省略会自动使用 `SMTP_USER` 的值。

```env
SMTP_FROM=your-email@qq.com  # ✅ 可以填写
# 或者省略，会自动使用 SMTP_USER 的值
```

---

## 🔍 **你的当前配置检查**

根据你的配置：
```env
SMTP_HOST=smtp.qq.com        # ✅ 正确（QQ 邮箱的 SMTP 服务器）
SMTP_PORT=587                # ✅ 正确（QQ 邮箱推荐端口）
SMTP_USER=1163175536@qq.com  # ✅ 正确（你的邮箱地址）
SMTP_PASS=lrpifjbakqhzjcfi   # ✅ 正确（你的授权码）
SMTP_FROM=1163175536@qq.com  # ✅ 正确（发件人邮箱）
SMTP_FROM_NAME=系统          # ✅ 可以自定义（当前是"系统"）
```

**你的配置完全正确！** ✅

如果你想修改 `SMTP_FROM_NAME`，可以改成任何你想要的名称，比如：
```env
SMTP_FROM_NAME=我的网站验证码服务
```

---

## 🧪 **测试配置**

配置完成后，重启服务并测试：

```bash
# 重启服务
cd /var/www/my-app
docker-compose restart app

# 查看日志（如果有错误）
docker-compose logs -f app | grep -i email
```

然后访问注册页面，尝试发送验证码，检查是否能正常收到邮件。

---

## ❓ **常见问题**

**Q: 如果 SMTP_HOST 填错了会怎样？**
A: 会无法连接到 SMTP 服务器，发送邮件失败。

**Q: 如果 SMTP_PORT 填错了会怎样？**
A: 会无法连接到 SMTP 服务器，或者连接被拒绝。

**Q: SMTP_FROM_NAME 可以填英文吗？**
A: 可以！例如：`SMTP_FROM_NAME=My Website`

**Q: 可以同时配置多个邮箱吗？**
A: 不可以，一次只能配置一个邮箱服务。如果需要切换，修改 `.env.production` 后重启服务。

