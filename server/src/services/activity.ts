import type { Prisma } from "@prisma/client";
export const log = (tx: Pick<Prisma.TransactionClient, "activityLog">, data: { userId?: string | null; businessId?: string | null; action: string; message: string }) => tx.activityLog.create({ data });
