import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { smartIaSubmissions } from "./schema";
import type { SmartIaStore } from "./service";

export const smartIaStore: SmartIaStore = {
  async saveOnce(record) {
    const [inserted] = await db.insert(smartIaSubmissions).values(record).onConflictDoNothing({ target: smartIaSubmissions.id }).returning();
    if (inserted) return inserted;
    const [existing] = await db.select().from(smartIaSubmissions).where(and(eq(smartIaSubmissions.id, record.id), eq(smartIaSubmissions.isDeleted, false)));
    if (!existing) throw new Error("Envio indisponível.");
    return existing;
  },
  async recordClick(id, receiptHash, now) {
    const match = and(eq(smartIaSubmissions.id, id), eq(smartIaSubmissions.receiptHash, receiptHash), eq(smartIaSubmissions.isDeleted, false));
    const [existing] = await db.select({ id: smartIaSubmissions.id }).from(smartIaSubmissions).where(match);
    if (!existing) return false;
    await db.update(smartIaSubmissions).set({ whatsappClickedAt: now, updatedAt: now })
      .where(and(match, isNull(smartIaSubmissions.whatsappClickedAt)));
    return true;
  },
};
