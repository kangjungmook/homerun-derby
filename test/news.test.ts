import { expect, it } from "vitest";
import { NEWS } from "../src/notes";

it("공지의 id는 겹치지 않는다", () => expect(new Set(NEWS.map((n) => n.id)).size).toBe(NEWS.length));
