import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { pageInfo, pageNumbers, pageParam, paginate } from "@/lib/pagination";

describe("pagination (D-068)", () => {
  test("page param: junk, missing, zero or negative → page 1", () => {
    assert.equal(pageParam(undefined), 1);
    assert.equal(pageParam("abc"), 1);
    assert.equal(pageParam("0"), 1);
    assert.equal(pageParam("-3"), 1);
    assert.equal(pageParam("2.5"), 1);
    assert.equal(pageParam(["4", "9"]), 4);
  });

  test("window: 87 rows, 20 per page", () => {
    assert.deepEqual(pageInfo(87, 2, 20), { page: 2, pageCount: 5, total: 87, size: 20, skip: 20, from: 21, to: 40 });
    assert.deepEqual(pageInfo(87, 5, 20), { page: 5, pageCount: 5, total: 87, size: 20, skip: 80, from: 81, to: 87 });
  });

  test("a page past the end shows the last page; no rows → one empty page", () => {
    assert.equal(pageInfo(87, 99, 20).page, 5);
    assert.deepEqual(pageInfo(0, 3, 20), { page: 1, pageCount: 1, total: 0, size: 20, skip: 0, from: 0, to: 0 });
  });

  test("in-memory slice matches the window", () => {
    const rows = Array.from({ length: 45 }, (_, i) => i + 1);
    const { items, info } = paginate(rows, 3, 20);
    assert.deepEqual(items, [41, 42, 43, 44, 45]);
    assert.equal(info.pageCount, 3);
  });

  test("page numbers keep first, last, current ± 1 with gaps", () => {
    assert.deepEqual(pageNumbers(1, 1), [1]);
    assert.deepEqual(pageNumbers(1, 3), [1, 2, 3]);
    assert.deepEqual(pageNumbers(5, 10), [1, "…", 4, 5, 6, "…", 10]);
    assert.deepEqual(pageNumbers(2, 10), [1, 2, 3, "…", 10]);
    assert.deepEqual(pageNumbers(10, 10), [1, "…", 9, 10]);
  });
});

describe("default page size (D-074)", () => {
  test("10 per page: 11 students → 2 pages", () => {
    assert.deepEqual(pageInfo(11, 2), { page: 2, pageCount: 2, total: 11, size: 10, skip: 10, from: 11, to: 11 });
  });
});
