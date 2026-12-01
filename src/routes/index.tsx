import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ThumbsUp, ThumbsDown, ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { castVote, getMonthVotes, unlockFamily } from "@/lib/votes.functions";

const MEMBERS = [
  { id: "mom", name: "Мама", emoji: "👩" },
  { id: "dad", name: "Папа", emoji: "👨" },
  { id: "daughter", name: "Дочь", emoji: "👧" },
  { id: "son", name: "Сын", emoji: "👦" },
] as const;
type MemberId = (typeof MEMBERS)[number]["id"];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const monthVotes = (y: number, m: number) =>
  queryOptions({
    queryKey: ["votes", y, m],
    queryFn: () => getMonthVotes({ data: { y, m } }),
  });

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { m?: MemberId } => {
    const v = s["m"];
    return MEMBERS.some((x) => x.id === v) ? { m: v as MemberId } : {};
  },
  loader: ({ context }) => {
    const now = new Date();
    return context.queryClient.ensureQueryData(monthVotes(now.getFullYear(), now.getMonth()));
  },
  head: () => ({
    meta: [
      { title: "Семейные оценки — лайки за поведение" },
      { name: "description", content: "Календарь оценок поведения мамы, папы, дочки и сына." },
      { property: "og:title", content: "Семейные оценки" },
      { property: "og:description", content: "Календарь оценок поведения для всей семьи." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const WEEK = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

function Index() {
  const { m } = Route.useSearch();
  const member = m ?? "mom";
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const { data: res } = useSuspenseQuery(monthVotes(ym.y, ym.m));
  const data = res.votes;
  const unlock = useServerFn(unlockFamily);
  const cast = useServerFn(castVote);
  const [pw, setPw] = useState("");
  const [pwError, setPwError] = useState(false);
  const qc = useQueryClient();
  const today = iso(now);

  const [voter, setVoterState] = useState<MemberId | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const v = localStorage.getItem("voter");
    if (MEMBERS.some((x) => x.id === v)) setVoterState(v as MemberId);
    setReady(true);
  }, []);
  const [comment, setComment] = useState("");
  const setVoter = (v: MemberId) => {
    localStorage.setItem("voter", v);
    setVoterState(v);
  };
  const { data: todayRes } = useSuspenseQuery(monthVotes(now.getFullYear(), now.getMonth()));
  const mine = voter ? todayRes.votes.find((v) => v.voter === voter && v.member === member && v.day === today) : undefined;

  const vote = useMutation({
    mutationFn: async (value: 1 | -1) => {
      if (!voter || voter === member) return;
      await cast({ data: { voter, member, value, day: today, comment: comment.trim() || null } });
    },
    onSuccess: () => {
      setComment("");
      return qc.invalidateQueries({ queryKey: ["votes"] });
    },
  });

  const score = (id: string) => data.filter((v) => v.member === id).reduce((a, v) => a + v.value, 0);
  const board = [...MEMBERS].sort((a, b) => score(b.id) - score(a.id));
  const leader = board[0];
  const leaderScore = leader ? score(leader.id) : 0;

  const first = new Date(ym.y, ym.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const monthName = first.toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
  const shift = (d: number) => {
    const n = new Date(ym.y, ym.m + d, 1);
    setYm({ y: n.getFullYear(), m: n.getMonth() });
  };
  const current = MEMBERS.find((x) => x.id === member)!;

  if (!ready) return <main className="min-h-screen bg-background" />;
  if (res.locked)
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await unlock({ data: { password: pw } });
            if (r.ok) {
              setPw("");
              await qc.invalidateQueries({ queryKey: ["votes"] });
            } else setPwError(true);
          }}
          className="w-full max-w-md rounded-3xl bg-card p-8 text-center shadow-soft"
        >
          <h1 className="font-display text-3xl font-bold text-foreground">Семейные оценки</h1>
          <p className="mt-2 text-muted-foreground">Введите семейный пароль. Телефон его запомнит.</p>
          <input
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            aria-label="Семейный пароль"
            autoComplete="current-password"
            className="mt-6 block w-full rounded-2xl border border-input bg-background px-4 py-3 text-foreground"
          />
          {pwError && <p className="mt-2 text-sm font-semibold text-dislike">Неверный пароль</p>}
          <button type="submit" className="mt-4 w-full rounded-2xl bg-primary py-3 font-bold text-primary-foreground">
            Войти
          </button>
        </form>
      </main>
    );
  if (!voter)
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
        <div className="w-full max-w-md rounded-3xl bg-card p-8 text-center shadow-soft">
          <h1 className="font-display text-3xl font-bold text-foreground">Добро пожаловать!</h1>
          <p className="mt-2 text-muted-foreground">Кем вы являетесь в семье? Выбор запомнится на этом телефоне.</p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            {MEMBERS.map((x) => (
              <button
                key={x.id}
                onClick={() => setVoter(x.id)}
                className="flex flex-col items-center rounded-2xl bg-muted py-5 text-lg font-bold text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                <span className="text-4xl">{x.emoji}</span>
                {x.name}
              </button>
            ))}
          </div>
        </div>
      </main>
    );

  return (
    <main className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="text-center">
          <h1 className="font-display text-4xl font-bold text-foreground sm:text-5xl">Семейные оценки</h1>
          <p className="mt-2 text-muted-foreground">Ставьте лайки и дизлайки за поведение каждый день</p>
          <p className="mt-1 text-sm text-muted-foreground">Вы: {MEMBERS.find((x) => x.id === voter)?.emoji} {MEMBERS.find((x) => x.id === voter)?.name}</p>
        </header>

        <nav className="grid grid-cols-4 gap-2 rounded-3xl bg-card p-2 shadow-soft">
          {MEMBERS.map((x) => (
            <Link
              key={x.id}
              to="/"
              search={{ m: x.id }}
              className={`flex flex-col items-center rounded-2xl py-3 text-sm font-semibold transition-colors sm:text-base ${
                x.id === member ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"
              }`}
            >
              <span className="text-2xl">{x.emoji}</span>
              {x.name}
            </Link>
          ))}
        </nav>

        <section className="rounded-3xl bg-card p-6 text-center shadow-soft">
          <p className="text-lg font-semibold text-foreground">Как сегодня вёл(а) себя {current.name.toLowerCase()}?</p>
          {voter === member && (
            <p className="mt-3 text-sm font-semibold text-dislike">Себя оценивать нельзя — выберите другую вкладку</p>
          )}
          {mine && (
            <p className="mt-3 text-sm text-muted-foreground">
              Вы уже поставили {mine.value > 0 ? "лайк 👍" : "дизлайк 👎"}. Нажмите его ещё раз, чтобы отменить.
            </p>
          )}
          {voter && voter !== member && !mine && (
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={300}
              rows={2}
              aria-label="Комментарий к оценке"
              placeholder="Комментарий (необязательно): за что оценка?"
              className="mx-auto mt-4 block w-full max-w-md resize-none rounded-2xl border border-input bg-background px-4 py-2 text-foreground"
            />
          )}
          {mine?.comment && <p className="mt-2 text-sm italic text-foreground">«{mine.comment}»</p>}
          <div className="mt-4 flex justify-center gap-4">
            <button
              onClick={() => vote.mutate(1)}
              disabled={vote.isPending || !voter || voter === member}
              aria-pressed={mine?.value === 1}
              className="flex items-center gap-2 rounded-full bg-like px-8 py-4 text-lg font-bold text-like-foreground transition-transform hover:scale-105 disabled:opacity-60 aria-pressed:ring-4 aria-pressed:ring-foreground/30"
            >
              <ThumbsUp className="size-6" /> {mine?.value === 1 ? "Отменить лайк" : "Лайк"}
            </button>
            <button
              onClick={() => vote.mutate(-1)}
              disabled={vote.isPending || !voter || voter === member}
              aria-pressed={mine?.value === -1}
              className="flex items-center gap-2 rounded-full bg-dislike px-8 py-4 text-lg font-bold text-dislike-foreground transition-transform hover:scale-105 disabled:opacity-60 aria-pressed:ring-4 aria-pressed:ring-foreground/30"
            >
              <ThumbsDown className="size-6" /> {mine?.value === -1 ? "Отменить дизлайк" : "Дизлайк"}
            </button>
          </div>
        </section>

        <section className="rounded-3xl bg-card p-6 shadow-soft">
          <div className="mb-4 flex items-center justify-between">
            <button onClick={() => shift(-1)} aria-label="Прошлый месяц" className="rounded-full p-2 hover:bg-muted">
              <ChevronLeft />
            </button>
            <h2 className="text-xl font-bold capitalize text-foreground">
              {current.emoji} {current.name} · {monthName}
            </h2>
            <button onClick={() => shift(1)} aria-label="Следующий месяц" className="rounded-full p-2 hover:bg-muted">
              <ChevronRight />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEK.map((w) => (
              <div key={w} className="text-xs font-semibold text-muted-foreground">{w}</div>
            ))}
            {cells.map((d, i) => {
              if (!d) return <div key={i} />;
              const key = `${ym.y}-${pad(ym.m + 1)}-${pad(d)}`;
              const dv = data.filter((v) => v.member === member && v.day === key);
              const up = dv.filter((v) => v.value > 0).length;
              const down = dv.length - up;
              const tone = up > down ? "bg-like/20" : down > up ? "bg-dislike/20" : "bg-muted";
              return (
                <div key={i} className={`flex aspect-square flex-col items-center justify-center rounded-xl ${tone} ${key === today ? "ring-2 ring-primary" : ""}`}>
                  <span className="text-sm font-bold text-foreground">{d}</span>
                  {dv.length > 0 && (
                    <span className="text-[10px] leading-tight text-foreground sm:text-xs">👍{up} 👎{down}</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-3xl bg-card p-6 shadow-soft">
          <h2 className="mb-3 text-xl font-bold text-foreground">Комментарии за месяц</h2>
          {(() => {
            const list = data
              .filter((v) => v.member === member && v.comment)
              .sort((a, b) => b.day.localeCompare(a.day));
            if (list.length === 0) return <p className="text-muted-foreground">Пока нет комментариев</p>;
            return (
              <ul className="space-y-3">
                {list.map((v) => {
                  const who = MEMBERS.find((x) => x.id === v.voter);
                  const to = MEMBERS.find((x) => x.id === v.member);
                  const up = v.value > 0;
                  return (
                    <li
                      key={v.id}
                      className={`rounded-2xl border-l-4 bg-muted px-4 py-3 text-foreground ${up ? "border-l-like" : "border-l-dislike"}`}
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
                        <span className="rounded-full bg-background px-3 py-1 font-bold text-foreground">
                          {new Date(v.day).toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}
                        </span>
                        <span className="font-bold text-foreground">
                          {who ? `${who.emoji} ${who.name}` : "Кто-то"}
                          <span className="mx-1.5 font-normal text-muted-foreground">→</span>
                          {to ? `${to.emoji} ${to.name}` : "кому-то"}
                        </span>
                        <span
                          className={`ml-auto rounded-full px-3 py-1 text-xs font-bold ${
                            up ? "bg-like/15 text-like" : "bg-dislike/15 text-dislike"
                          }`}
                        >
                          {up ? "👍 лайк" : "👎 дизлайк"}
                        </span>
                      </div>
                      <p className="mt-2 leading-relaxed">{v.comment}</p>
                    </li>
                  );
                })}
              </ul>
            );
          })()}
        </section>

        <section className="rounded-3xl bg-card p-6 shadow-soft">
          <h2 className="mb-3 flex items-center gap-2 text-xl font-bold text-foreground">
            <Trophy className="text-primary" /> У кого лучше оценки за месяц
          </h2>
          <ol className="space-y-2">
            {board.map((x, i) => (
              <li key={x.id} className="flex items-center justify-between rounded-2xl bg-muted px-4 py-2">
                <span className="font-semibold text-foreground">{i + 1}. {x.emoji} {x.name}</span>
                <span className="font-bold text-foreground">{score(x.id) > 0 ? "+" : ""}{score(x.id)}</span>
              </li>
            ))}
          </ol>
          {leader && leaderScore > 0 && (
            <p className="mt-3 text-center font-semibold text-primary">Лидер месяца: {leader.emoji} {leader.name}!</p>
          )}
        </section>
      </div>
    </main>
  );
}
