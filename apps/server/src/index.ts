import { Elysia } from "elysia";

const app = new Elysia().get("/health", () => ({ ok: true }));

export type App = typeof app;

app.listen(3000);
