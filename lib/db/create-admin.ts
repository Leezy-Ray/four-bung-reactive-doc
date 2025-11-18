import dotenv from "dotenv";
import { createUser } from "./queries";

// 加载环境变量
dotenv.config({
  path: ".env.local",
});

async function createAdminUser() {
  const email = process.env.ADMIN_EMAIL || "admin@example.com";
  const password = process.env.ADMIN_PASSWORD || "admin123456";
  const name = process.env.ADMIN_NAME || "Administrator";

  try {
    console.log("Creating admin user...");
    console.log(`Email: ${email}`);
    console.log(`Password: ${password}`);
    console.log(`Name: ${name}`);
    
    // 先检查用户是否已存在
    const { getUser } = await import("./queries");
    const existingUser = await getUser(email);
    
    if (existingUser) {
      console.log("\n⚠️  User with this email already exists!");
      console.log(`Current role: ${existingUser.role}`);
      
      if (existingUser.role === "admin") {
        console.log("\n✅ User is already an admin!");
        console.log(`User ID: ${existingUser.id}`);
        console.log(`Email: ${existingUser.email}`);
        console.log("\nYou can login with:");
        console.log(`  Email: ${email}`);
        console.log(`  Password: (your existing password)`);
        process.exit(0);
      } else {
        console.log("\n📝 Updating user role to admin...");
        const { db } = await import("./queries");
        const { users } = await import("./schema");
        const { eq } = await import("drizzle-orm");
        
        const [updated] = await db
          .update(users)
          .set({ role: "admin" })
          .where(eq(users.email, email))
          .returning();
        
        console.log("\n✅ User role updated to admin!");
        console.log(`User ID: ${updated.id}`);
        console.log(`Email: ${updated.email}`);
        console.log(`Role: ${updated.role}`);
        console.log("\nYou can login with:");
        console.log(`  Email: ${email}`);
        console.log(`  Password: (your existing password)`);
        process.exit(0);
      }
    }
    
    // 创建新用户
    const admin = await createUser(email, password, name, "admin");
    
    console.log("\n✅ Admin user created successfully!");
    console.log(`User ID: ${admin.id}`);
    console.log(`Email: ${admin.email}`);
    console.log(`Role: ${admin.role}`);
    console.log("\nYou can now login with:");
    console.log(`  Email: ${email}`);
    console.log(`  Password: ${password}`);
    
    process.exit(0);
  } catch (error: any) {
    console.error("\n❌ Error details:");
    console.error(`  Code: ${error.code || "N/A"}`);
    console.error(`  Message: ${error.message || "Unknown error"}`);
    
    if (error.code === "23505" || error.message?.includes("unique") || error.message?.includes("duplicate")) {
      console.error("\n💡 User with this email already exists!");
      console.error("The script will try to update the existing user to admin.");
      console.error("\nOr you can manually run SQL:");
      console.error(`  UPDATE users SET role = 'admin' WHERE email = '${email}';`);
    } else if (error.message?.includes("relation") || error.message?.includes("does not exist")) {
      console.error("\n💡 Database tables might not exist!");
      console.error("Please run database migration first:");
      console.error("  bun run db:migrate");
    } else if (error.message?.includes("connection") || error.message?.includes("connect")) {
      console.error("\n💡 Database connection failed!");
      console.error("Please check your DATABASE_URL in .env.local");
    } else {
      console.error("\n💡 Full error:", error);
    }
    process.exit(1);
  }
}

createAdminUser();

