
import { db } from "./db";
import { familyMembers } from "@shared/schema";
import type { InsertFamilyMember, UpdateMemberRequest, FamilyMember } from "@shared/schema";
import { eq } from "drizzle-orm";

export interface IStorage {
  getFamilyMembers(): Promise<FamilyMember[]>;
  getFamilyMember(id: number): Promise<FamilyMember | undefined>;
  createFamilyMember(member: InsertFamilyMember): Promise<FamilyMember>;
  updateFamilyMember(id: number, updates: UpdateMemberRequest): Promise<FamilyMember | undefined>;
  deleteFamilyMember(id: number): Promise<void>;
  swapMembers(id1: number, id2: number): Promise<{ member1: FamilyMember; member2: FamilyMember }>;
}

export class DatabaseStorage implements IStorage {
  async getFamilyMembers(): Promise<FamilyMember[]> {
    return db.select().from(familyMembers);
  }

  async getFamilyMember(id: number): Promise<FamilyMember | undefined> {
    const rows = await db.select().from(familyMembers).where(eq(familyMembers.id, id));
    return rows[0];
  }

  async createFamilyMember(member: InsertFamilyMember): Promise<FamilyMember> {
    const inserted = await db.insert(familyMembers).values(member).returning();
    if (!inserted[0]) throw new Error("Failed to create family member");
    return inserted[0];
  }

  async updateFamilyMember(id: number, updates: UpdateMemberRequest): Promise<FamilyMember | undefined> {
    const updated = await db
      .update(familyMembers)
      .set(updates)
      .where(eq(familyMembers.id, id))
      .returning();
    return updated[0];
  }

  async deleteFamilyMember(id: number): Promise<void> {
    await db.delete(familyMembers).where(eq(familyMembers.id, id));
  }

  async swapMembers(id1: number, id2: number): Promise<{ member1: FamilyMember; member2: FamilyMember }> {
    const rows1 = await db.select().from(familyMembers).where(eq(familyMembers.id, id1));
    const rows2 = await db.select().from(familyMembers).where(eq(familyMembers.id, id2));

    const m1 = rows1[0];
    const m2 = rows2[0];
    if (!m1 || !m2) throw new Error("One or both members not found");

    const updated1 = await db
      .update(familyMembers)
      .set({ position: m2.position })
      .where(eq(familyMembers.id, id1))
      .returning();
    const updated2 = await db
      .update(familyMembers)
      .set({ position: m1.position })
      .where(eq(familyMembers.id, id2))
      .returning();

    return { member1: updated1[0]!, member2: updated2[0]! };
  }
}

export const storage = new DatabaseStorage();
