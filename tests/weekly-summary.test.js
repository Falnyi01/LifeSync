const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createWeeklySummaryHarness() {
  const summaryElement = { innerHTML: "" };
  const context = {
    document: {
      getElementById(id) {
        return id === "weekly-summary" ? summaryElement : null;
      }
    }
  };
  const appSource = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");
  const withoutBootstrap = appSource.replace(/\ninit\(\);\s*$/, "");

  assert.notEqual(withoutBootstrap, appSource, "expected to remove the page bootstrap for this test");
  vm.createContext(context);
  vm.runInContext(withoutBootstrap, context);

  context.testEvents = [
    { id: 1, title: "Work Shift", date: "2030-01-07", start: "09:00", end: "12:00", category: "work" },
    { id: 2, title: "Study Session", date: "2030-01-08", start: "13:00", end: "15:30", category: "study" },
    { id: 3, title: "Personal Event", date: "2030-01-09", start: "10:00", end: "11:00", category: "personal" },
    { id: 4, title: "Previous Week Shift", date: "2030-01-06", start: "10:00", end: "12:00", category: "work" },
    { id: 5, title: "Following Week Session", date: "2030-01-14", start: "10:00", end: "12:00", category: "study" }
  ];

  vm.runInContext(`
    state.events = testEvents;
    state.classes = [];
    state.todos = [];
    state.weekStart = new Date("2030-01-07T00:00:00");
    state.weeklyStartHour = 8;
    state.weeklyEndHour = 20;
  `, context);

  return {
    render(categories) {
      vm.runInContext(`
        state.selectedCategories = new Set(${JSON.stringify(categories)});
        renderWeeklySummary();
      `, context);
      return summaryElement.innerHTML;
    }
  };
}

function assertWeekTotals(summary, scheduled, free) {
  assert.match(
    summary,
    new RegExp(`<h3>Week total</h3>[\\s\\S]*?<span>Scheduled</span>\\s*<strong>${scheduled}</strong>`)
  );
  assert.match(
    summary,
    new RegExp(`<h3>Week total</h3>[\\s\\S]*?<span>Free time</span>\\s*<strong>${free}</strong>`)
  );
  assert.match(
    summary,
    /<h3>Week total<\/h3>[\s\S]*?<span>Available<\/span>\s*<strong>84h<\/strong>/
  );
}

test("weekly summary calculates Work and Study totals for the selected week", () => {
  const harness = createWeeklySummaryHarness();

  const workSummary = harness.render(["work"]);
  assertWeekTotals(workSummary, "3h", "81h");
  assert.match(workSummary, /Work Shift/);
  assert.doesNotMatch(workSummary, /Study Session|Personal Event|Previous Week Shift|Following Week Session/);

  const studySummary = harness.render(["study"]);
  assertWeekTotals(studySummary, "2h 30m", "81h 30m");
  assert.match(studySummary, /Study Session/);
  assert.doesNotMatch(studySummary, /Work Shift|Personal Event|Previous Week Shift|Following Week Session/);

  const combinedSummary = harness.render(["work", "study"]);
  assertWeekTotals(combinedSummary, "5h 30m", "78h 30m");
  assert.doesNotMatch(combinedSummary, /Personal Event|Previous Week Shift|Following Week Session/);
});
