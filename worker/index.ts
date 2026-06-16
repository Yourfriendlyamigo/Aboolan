import { api } from "@shared/routes";
import { familyMembers } from "@shared/schema";
import type { InsertFamilyMember, UpdateMemberRequest } from "@shared/schema";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { z } from "zod";

type Env = {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  DB: D1Database;
};

function jsonResponse(body: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers || {}),
    },
  });
}

async function readJson<T>(request: Request): Promise<T> {
  const text = await request.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const db = drizzle(env.DB, { schema: { familyMembers } });

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  if (path === api.family.list.path && request.method === "GET") {
    try {
      const all = await db.select().from(familyMembers);
      return jsonResponse(all);
    } catch (err) {
      return jsonResponse({ message: err instanceof Error ? err.message : "Failed to fetch" }, { status: 500 });
    }
  }

  if (path.startsWith("/api/family/") && path !== "/api/family/swap" && request.method === "GET") {
    const id = Number(path.split("/").pop());
    if (isNaN(id)) return jsonResponse({ message: "Invalid id" }, { status: 400 });
    try {
      const rows = await db.select().from(familyMembers).where(eq(familyMembers.id, id));
      if (rows.length === 0) return jsonResponse({ message: "Family member not found" }, { status: 404 });
      return jsonResponse(rows[0]);
    } catch (err) {
      return jsonResponse({ message: err instanceof Error ? err.message : "Failed to fetch" }, { status: 500 });
    }
  }

  if (path === api.family.create.path && request.method === "POST") {
    try {
      const input = api.family.create.input.parse(await readJson<InsertFamilyMember>(request));
      const inserted = await db.insert(familyMembers).values(input).returning();
      if (!inserted[0]) throw new Error("Insert returned no rows");
      return jsonResponse(inserted[0], { status: 201 });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return jsonResponse(
          { message: err.errors[0].message, field: err.errors[0].path.join(".") },
          { status: 400 },
        );
      }
      return jsonResponse({ message: err instanceof Error ? err.message : "Create failed" }, { status: 400 });
    }
  }

  if (path.startsWith("/api/family/") && request.method === "PUT") {
    const id = Number(path.split("/").pop());
    if (isNaN(id)) return jsonResponse({ message: "Invalid id" }, { status: 400 });
    try {
      const input = api.family.update.input.parse(await readJson<UpdateMemberRequest>(request));
      const updated = await db
        .update(familyMembers)
        .set(input)
        .where(eq(familyMembers.id, id))
        .returning();
      if (updated.length === 0) return jsonResponse({ message: "Family member not found" }, { status: 404 });
      return jsonResponse(updated[0]);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return jsonResponse(
          { message: err.errors[0].message, field: err.errors[0].path.join(".") },
          { status: 400 },
        );
      }
      return jsonResponse({ message: err instanceof Error ? err.message : "Update failed" }, { status: 400 });
    }
  }

  if (path.startsWith("/api/family/") && request.method === "DELETE") {
    const id = Number(path.split("/").pop());
    if (isNaN(id)) return jsonResponse({ message: "Invalid id" }, { status: 400 });
    try {
      await db.delete(familyMembers).where(eq(familyMembers.id, id));
      return new Response(null, { status: 204 });
    } catch (err) {
      return jsonResponse({ message: err instanceof Error ? err.message : "Delete failed" }, { status: 500 });
    }
  }

  if (path === api.family.swap.path && request.method === "POST") {
    try {
      const input = api.family.swap.input.parse(await readJson(request));
      const result = await db.transaction(async (tx) => {
        const rows = await tx.select().from(familyMembers).where(eq(familyMembers.id, input.id1));
        const rows2 = await tx.select().from(familyMembers).where(eq(familyMembers.id, input.id2));

        const m1 = rows[0];
        const m2 = rows2[0];
        if (!m1 || !m2) throw new Error("One or both members not found");

        const pos1 = m1.position;
        const pos2 = m2.position;

        const updated1 = await tx
          .update(familyMembers)
          .set({ position: pos2 })
          .where(eq(familyMembers.id, input.id1))
          .returning();
        const updated2 = await tx
          .update(familyMembers)
          .set({ position: pos1 })
          .where(eq(familyMembers.id, input.id2))
          .returning();

        return { member1: updated1[0], member2: updated2[0] };
      });
      return jsonResponse(result);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return jsonResponse(
          { message: err.errors[0].message, field: err.errors[0].path.join(".") },
          { status: 400 },
        );
      }
      return jsonResponse({ message: err instanceof Error ? err.message : "Swap failed" }, { status: 400 });
    }
  }

  return jsonResponse({ message: "Not found" }, { status: 404 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return handleApi(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
