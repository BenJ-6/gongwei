/**
 * 主键发号：UUIDv7（RFC 9562，前 48 位为毫秒时间戳）。
 *
 * 只在应用层生成，不给数据库列加 DEFAULT，原因：
 * 1. Postgres 18 才内置 uuidv7()，应用层发号不依赖数据库版本；
 * 2. 时间有序，写入集中在 B-tree 右端，避免 UUIDv4 的随机写放大；
 * 3. 仍是标准 UUID，接口校验（format: "uuid"）和前端无需改动。
 *
 * 注意：服务端运行时为 Bun，这里使用 Bun 原生实现；换成 Node 需替换为
 * uuid 库的 v7 或自实现。
 */
export function newId(): string {
  return Bun.randomUUIDv7()
}
