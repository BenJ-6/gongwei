import { api } from "./client";

/** 后端响应统一包了一层 { success, data }，这里取出真正的 data。 */
type Payload<F extends (...args: any[]) => Promise<{ data: unknown; error: unknown }>> =
  NonNullable<Awaited<ReturnType<F>>["data"]> extends { data: infer D } ? D : never;

/** 所有接口类型均从后端 Elysia 路由推导，后端改 schema 后前端自动同步。 */
export type User = Payload<typeof api.api.auth.me.get>;
export type LoginResult = Payload<typeof api.api.auth.login.post>;
export type ListUsersResult = Payload<typeof api.api.users.get>;

export type LoginInput = NonNullable<Parameters<typeof api.api.auth.login.post>[0]>;
export type RegisterInput = NonNullable<Parameters<typeof api.api.auth.register.post>[0]>;
export type CreateUserInput = NonNullable<Parameters<typeof api.api.users.post>[0]>;

type UserRoute = ReturnType<typeof api.api.users>;
type ListOptions = NonNullable<Parameters<typeof api.api.users.get>[0]>;
type ListQuerySchema = NonNullable<ListOptions["query"]>;

export type UpdateUserInput = NonNullable<Parameters<UserRoute["patch"]>[0]>;
export type ChangePasswordInput = NonNullable<Parameters<UserRoute["password"]["patch"]>[0]>;

/** 分页参数在界面里用数字，其余字段保持与后端 schema 一致。 */
export type ListUsersQuery = {
  [K in keyof ListQuerySchema]?: K extends "page" | "pageSize" ? number : ListQuerySchema[K];
};

export type Role = NonNullable<User["role"]>;
export type UserStatus = NonNullable<User["status"]>;
