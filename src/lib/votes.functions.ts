import { createServerFn } from "@tanstack/react-start";
import { useSession } from "@tanstack/react-start/server";
import { z } from "zod";
import { isUnlocked, passwordMatches, sessionConfig, type GateSession } from "./gate.server";

const MEMBER = z.enum(["mom", "dad", "daughter", "son"]);
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const checkUnlocked = createServerFn({ method: "GET" }).handler(async () => ({ unlocked: await isUnlocked() }));

export const unlockFamily = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ password: z.string().max(200) }).parse(d))
  .handler(async ({ data }) => {
    const expected = process.env["SITE_PASSWORD"];
    if (!expected) throw new Error("Пароль не настроен");
    if (!passwordMatches(data.password, expected)) return { ok: false as const };
    const s = await useSession<GateSession>(sessionConfig());
    await s.update({ unlocked: true });
    return { ok: true as const };
  });

export const getMonthVotes = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ y: z.number().int().min(2000).max(2100), m: z.number().int().min(0).max(11) }).parse(d))
  .handler(async ({ data }) => {
    if (!(await isUnlocked())) return { locked: true as const, votes: [] };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const from = `${data.y}-${pad(data.m + 1)}-01`;
    const to = iso(new Date(data.y, data.m + 1, 0));
    const { data: rows, error } = await supabaseAdmin
      .from("votes")
      .select("id, member, day, value, voter, comment")
      .gte("day", from)
      .lte("day", to);
    if (error) throw new Error("Не удалось загрузить оценки");
    return { locked: false as const, votes: rows };
  });

export const castVote = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        voter: MEMBER,
        member: MEMBER,
        value: z.union([z.literal(1), z.literal(-1)]),
        day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        comment: z.string().max(300).nullable(),
      })
      .refine((v) => v.voter !== v.member)
      .parse(d),
  )
  .handler(async ({ data }) => {
    if (!(await isUnlocked())) throw new Error("Нужен семейный пароль");
    const diff = Math.abs(new Date(data.day).getTime() - Date.now()) / 86400000;
    if (diff > 2) throw new Error("Можно оценивать только сегодня");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing } = await supabaseAdmin
      .from("votes")
      .select("id, value")
      .eq("voter", data.voter)
      .eq("member", data.member)
      .eq("day", data.day)
      .maybeSingle();
    if (existing) {
      const { error } = await supabaseAdmin.from("votes").delete().eq("id", existing.id);
      if (error) throw new Error("Не удалось сохранить");
      if (existing.value === data.value) return { ok: true };
    }
    const { error } = await supabaseAdmin.from("votes").insert({
      voter: data.voter,
      member: data.member,
      value: data.value,
      day: data.day,
      comment: data.comment?.trim() || null,
    });
    if (error) throw new Error("Не удалось сохранить");
    return { ok: true };
  });
