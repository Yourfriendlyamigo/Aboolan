
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";

export const familyMembers = sqliteTable("family_members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  parentId: integer("parent_id"),
  motherName: text("mother_name"),
  phoneNumber: text("phone_number"),
  isDeceased: integer("is_deceased", { mode: "boolean" }).default(false).notNull(),
  position: integer("position").default(0).notNull(),
});

export const familyMembersRelations = relations(familyMembers, ({ one, many }) => ({
  parent: one(familyMembers, {
    fields: [familyMembers.parentId],
    references: [familyMembers.id],
    relationName: "parent_child",
  }),
  children: many(familyMembers, {
    relationName: "parent_child",
  }),
}));

export const insertFamilyMemberSchema = createInsertSchema(familyMembers).omit({ id: true });

export type FamilyMember = typeof familyMembers.$inferSelect;
export type InsertFamilyMember = z.infer<typeof insertFamilyMemberSchema>;

// API Types
export type CreateMemberRequest = InsertFamilyMember;
export type UpdateMemberRequest = Partial<InsertFamilyMember>;

// A tree node structure for the frontend to consume easily
export interface FamilyTreeNode extends FamilyMember {
  children?: FamilyTreeNode[];
  level?: number; // Helper for coloring
}
