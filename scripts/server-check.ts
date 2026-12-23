// 배포된 랭킹 서버가 이 저장소의 규칙과 같은 결과를 내는지 확인한다: npm run server:check
// 끝나면 시험용 닉네임(zz로 시작)은 탈퇴로 지운다. 중간에 멈췄으면 players에서 직접 지운다
import { CONFIG as C } from "../src/config";
import { rulesOf } from "../src/sim/game";
import { goesOn, playRanked } from "../src/sim/ranked";
import { makePitches } from "../src/sim/pitch";
const call = async (b: object) => {
  const r = await fetch("https://taglvsjsbbxydyguidbs.supabase.co/functions/v1/derby", { method: "POST", headers: { apikey: "sb_publishable_0e33I6iouoQRvWZ_07RKBw_0bAVhPvg" }, body: JSON.stringify(b) });
  return { s: r.status, ...(await r.json()) };
};
const ok = (name: string, pass: boolean, info: unknown = "") => { console.log(pass ? "통과" : "실패", name, info); if (!pass) process.exitCode = 1; };
const rules = rulesOf(C);
const id = "zz" + Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 5);
for (const n of ["시1발", "운영자", "ㅅㅂ", "a", ""]) ok(`거절 ${n}`, (await call({ do: "name", name: n })).s === 400);
const a = await call({ do: "name", name: id });
ok("이름 만들기", !!a.token);
const dup = await call({ do: "name", name: id.toUpperCase() });
ok("중복 거절", dup.s === 400, dup.error);
ok("이름 바꾸기 거절", (await call({ do: "name", name: id + "b", token: a.token })).s !== 200);
ok("이름 없이 시작 거절", (await call({ do: "start", rules })).s === 400);
ok("다른 규칙 거절", (await call({ do: "start", rules: 1, token: a.token })).s === 400);
ok("로그인 없이 시작 거절", (await call({ do: "start", rules, token: a.token })).s === 400);
// 구글 로그인은 여기서 할 수 없다. 기다리는 동안 SQL로 잇는다: update players set google = 'zz' where name = 위 닉네임
console.log("기다림", id);
let run = { s: 400 } as Awaited<ReturnType<typeof call>>;
for (let i = 0; i < 30 && run.s !== 200; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  run = await call({ do: "start", rules, token: a.token });
}
// 마지막 공부터는 정확히 맞혀서 보너스 공까지 친다
const inputs = makePitches(run.seed, C, 12).map((p, i) => i === 4 || i === 11 ? null : i > 8 ? { t: Math.round(p.plateSec * 10000), x: Math.round(p.plateX * 1000), y: Math.round(p.plateY * 1000) - 25, a: 0, s: 9000 } : ({ t: Math.round((p.plateSec * 1000 + (i - 5) * 7) * 10), x: Math.round(p.plateX * 1000), y: Math.round(p.plateY * 1000) - 15 + i * 3, a: (i - 5) * 40, s: 3000 + i * 400 }));
while (inputs.length > 10 && !goesOn(playRanked(run.seed, inputs.slice(0, inputs.length - 1), C, "heavy").results, 10)) inputs.pop();
ok("너무 빠른 기록 거절", (await call({ do: "finish", rules, token: a.token, run: run.run, inputs })).s === 400);
await new Promise((r) => setTimeout(r, 15500));
ok("망가진 입력 거절", (await call({ do: "finish", rules, token: a.token, run: run.run, inputs: [1], bat: "heavy" })).s === 400);
ok("금속 배트 거절", (await call({ do: "finish", rules, token: a.token, run: run.run, inputs, bat: "metal" })).s === 400);
ok("남의 판 거절", (await call({ do: "finish", rules, token: crypto.randomUUID(), run: run.run, inputs })).s === 400);
// DB가 JSON으로 내보낼 때 소수 15자리에서 자르므로 그만큼만 비교한다
const same = (v?: number) => v !== undefined && Math.abs(v - g.best) < 1e-9;
const g = playRanked(run.seed, inputs, C, "heavy");
const b = await call({ do: "finish", rules, token: a.token, run: run.run, inputs, bat: "heavy" });
ok("서버 재계산이 같다", b.me?.hr === g.homeRuns && b.me?.pts === g.points && same(b.me?.best), [b.me, g.points, inputs.length]);
ok("끝난 판 뒤의 공은 거절", (() => { try { playRanked(run.seed, [...inputs, null], C, "heavy"); return false; } catch { return true; } })());
const again = await call({ do: "finish", rules, token: a.token, run: run.run, inputs: inputs.map(() => null), bat: "light" });
ok("같은 판은 한 번만", same(again.me?.best), again.week);
ok("탈퇴", (await call({ do: "leave", token: a.token })).left === true);
const gone = await call({ do: "board", token: a.token });
ok("탈퇴하면 닉네임과 기록이 없다", gone.name === null && !gone.top.some((r: { name: string }) => r.name === id));
