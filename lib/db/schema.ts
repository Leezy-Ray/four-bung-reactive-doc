import { pgTable, serial, varchar, integer, date, numeric, primaryKey, 
foreignKey } from 'drizzle-orm/pg-core';

// 期货数据表
export const futureData = pgTable('future_data', {
  id: serial('id').primaryKey(),
  futureCode: varchar('future_code', { length: 50 }).notNull().unique(),
  chineseName: varchar('chinese_name', { length: 100 }),
});

// 因子名称表
export const factorNames = pgTable('factor_names', {
  id: serial('id').primaryKey(),
  factorName: varchar('factor_name', { length: 100 }).notNull().unique(),
  description: varchar('description', { length: 100 }),
});

// 因子值表
export const factorValues = pgTable('factor_values', {
  id: serial('id').primaryKey(),
  factorId: integer('factor_id').notNull().references(() => factorNames.id),
  futureId: integer('future_id').notNull().references(() => futureData.id),
  date: date('date').notNull(),
  value: numeric('value').notNull(),
});

// 期货指标名称表
export const futureMetricName = pgTable('future_metric_name', {
  id: serial('id').primaryKey(),
  metricName: varchar('metric_name', { length: 100 }).notNull().unique(),
});

// TypeScript类型定义
export type FutureData = typeof futureData.$inferSelect;
export type NewFutureData = typeof futureData.$inferInsert;

export type FactorName = typeof factorNames.$inferSelect;
export type NewFactorName = typeof factorNames.$inferInsert;

export type FactorValue = typeof factorValues.$inferSelect;
export type NewFactorValue = typeof factorValues.$inferInsert;

export type FutureMetricName = typeof futureMetricName.$inferSelect;
export type NewFutureMetricName = typeof futureMetricName.$inferInsert;