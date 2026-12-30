const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

// Load the actual Expo helper in Node without a React Native runtime.
const source = readFileSync(resolve(__dirname, "../lib/reservation-date.ts"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
const mod = { exports: {} };
new Function("require", "module", "exports", compiled)(require, mod, mod.exports);
const { reservationDateKey, formatReservationDate, reservationTodayKey, reservationDayLabel } = mod.exports;

test("a booked calendar day never shifts to the previous day in Chile", () => {
  for (const date of ["2026-12-31", "2026-12-31T00:00:00Z", "2026-12-31T00:00:00+00:00", "2026-12-31 00:00:00+00"]) {
    assert.equal(reservationDateKey(date), "2026-12-31");
    assert.equal(formatReservationDate(date), "31/12/2026");
    assert.equal(reservationDayLabel(date, "2026-12-30"), "31 dic");
    assert.equal(reservationDayLabel(date, "2026-12-31"), "Hoy");
  }
  assert.equal(formatReservationDate("2026-07-31T00:00:00Z"), "31/07/2026");
  // Chile's spring clock change must not move a calendar day.
  assert.equal(formatReservationDate("2026-09-06T00:00:00Z"), "06/09/2026");
});

test("today uses Santiago's local midnight in summer and winter", () => {
  assert.equal(reservationTodayKey(new Date("2026-12-31T02:59:59Z")), "2026-12-30");
  assert.equal(reservationTodayKey(new Date("2026-12-31T03:00:00Z")), "2026-12-31");
  assert.equal(reservationTodayKey(new Date("2026-07-31T03:59:59Z")), "2026-07-30");
  assert.equal(reservationTodayKey(new Date("2026-07-31T04:00:00Z")), "2026-07-31");
});

test("year rollover and invalid or absent data are not silently mapped to today", () => {
  assert.equal(reservationDayLabel("2027-01-01T00:00:00Z", "2026-12-31"), "1 ene");
  for (const invalid of [null, undefined, "", "garbage", "2026-02-30"]) {
    assert.equal(reservationDateKey(invalid), "");
    assert.equal(formatReservationDate(invalid), "");
  }
});
