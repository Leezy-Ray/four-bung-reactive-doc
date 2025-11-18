import dotenv from "dotenv";
import { createUser, getUser } from "./queries";

// 加载环境变量
dotenv.config({
  path: ".env.local",
});

// 默认用户数据
const defaultUsers = [
  { email: "user1@example.com", password: "user123456", name: "用户1" },
  { email: "user2@example.com", password: "user123456", name: "用户2" },
  { email: "user3@example.com", password: "user123456", name: "用户3" },
  { email: "user4@example.com", password: "user123456", name: "用户4" },
  { email: "user5@example.com", password: "user123456", name: "用户5" },
];

async function createUsers() {
  console.log("开始创建用户...\n");

  const usersToCreate = defaultUsers;
  const createdUsers: any[] = [];
  const skippedUsers: any[] = [];
  const errors: any[] = [];

  for (const userData of usersToCreate) {
    try {
      // 检查用户是否已存在
      const existingUser = await getUser(userData.email);
      
      if (existingUser) {
        console.log(`⚠️  用户已存在: ${userData.email}`);
        skippedUsers.push({ ...userData, reason: "用户已存在" });
        continue;
      }

      // 创建用户
      const user = await createUser(
        userData.email,
        userData.password,
        userData.name,
        "user" // 普通用户
      );

      console.log(`✅ 用户创建成功: ${user.email} (ID: ${user.id})`);
      createdUsers.push(user);
    } catch (error: any) {
      console.error(`❌ 创建用户失败 ${userData.email}:`, error.message);
      errors.push({ ...userData, error: error.message });
    }
  }

  // 输出总结
  console.log("\n" + "=".repeat(50));
  console.log("创建结果总结:");
  console.log("=".repeat(50));
  console.log(`✅ 成功创建: ${createdUsers.length} 个用户`);
  console.log(`⚠️  跳过: ${skippedUsers.length} 个用户（已存在）`);
  console.log(`❌ 失败: ${errors.length} 个用户`);

  if (createdUsers.length > 0) {
    console.log("\n已创建的用户:");
    createdUsers.forEach((user) => {
      console.log(`  - ${user.email} (ID: ${user.id}, 角色: ${user.role})`);
    });
  }

  if (skippedUsers.length > 0) {
    console.log("\n跳过的用户（已存在）:");
    skippedUsers.forEach((user) => {
      console.log(`  - ${user.email}`);
    });
  }

  if (errors.length > 0) {
    console.log("\n创建失败的用户:");
    errors.forEach((user) => {
      console.log(`  - ${user.email}: ${user.error}`);
    });
  }

  console.log("\n" + "=".repeat(50));
  console.log("所有用户默认密码: user123456");
  console.log("=".repeat(50));

  process.exit(errors.length > 0 ? 1 : 0);
}

createUsers();

