import { createApp } from "./app";
import { env } from "./config/env";
import { prisma } from "./lib/prisma";

const server = createApp().listen(env.PORT, () => console.log(`[api] http://localhost:${env.PORT}`));
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => server.close(() => void prisma.$disconnect().then(() => process.exit(0))));
