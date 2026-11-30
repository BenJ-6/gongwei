import { api, unwrap } from "./client";
import type {
  CreateUserInput,
  ListUsersQuery,
  ListUsersResult,
  UpdateUserInput,
  User,
} from "./types";

type ServerListQuery = NonNullable<
  NonNullable<Parameters<typeof api.api.users.get>[0]>["query"]
>;

function toServerQuery(query: ListUsersQuery): ServerListQuery {
  const result: ServerListQuery = {};
  if (query.page !== undefined) result.page = String(query.page);
  if (query.pageSize !== undefined) result.pageSize = String(query.pageSize);
  if (query.keyword !== undefined) result.keyword = query.keyword;
  if (query.role !== undefined) result.role = query.role;
  if (query.status !== undefined) result.status = query.status;
  return result;
}

export const usersApi = {
  async list(query: ListUsersQuery = {}): Promise<ListUsersResult> {
    return unwrap(await api.api.users.get({ query: toServerQuery(query) }));
  },

  async get(id: string): Promise<User> {
    return unwrap(await api.api.users({ id }).get());
  },

  async create(input: CreateUserInput): Promise<User> {
    return unwrap(await api.api.users.post(input));
  },

  async update(id: string, input: UpdateUserInput): Promise<User> {
    return unwrap(await api.api.users({ id }).patch(input));
  },

  async remove(id: string): Promise<null> {
    return unwrap(await api.api.users({ id }).delete());
  },

  async changePassword(id: string, newPassword: string): Promise<null> {
    return unwrap(await api.api.users({ id }).password.patch({ newPassword }));
  },
};
