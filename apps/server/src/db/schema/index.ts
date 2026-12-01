/**
 * 数据库表结构统一出口。
 *
 * 按领域拆分文件，新增表时放到对应文件；跨领域引用直接 import 表对象，
 * 不要在这里写表定义。drizzle.config.ts 只读取本文件，新增文件需在此补充导出。
 *
 * 主键统一为 UUIDv7（时间有序），由应用层 $defaultFn(newId) 发号，见 src/common/id.ts。
 */
export * from "./users"
export * from "./projects"
export * from "./modules"
export * from "./planning"
export * from "./work-items"
export * from "./collaboration"
export * from "./worklogs"
