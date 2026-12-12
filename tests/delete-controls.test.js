const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createHarness() {
  const context = {
    document: {
      getElementById() {
        return null;
      }
    },
    fetch: async () => ({
      ok: true,
      json: async () => ({ message: "Task deleted successfully." })
    })
  };
  const source = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");
  const withoutBootstrap = source.replace(/\ninit\(\);\s*$/, "");

  assert.notEqual(withoutBootstrap, source, "expected to remove the page bootstrap for this test");
  vm.createContext(context);
  vm.runInContext(withoutBootstrap, context);
  vm.runInContext(`
    render = () => {};
    renderTodoList = () => {};
    setTodoMessage = () => {};
  `, context);

  return context;
}

function getState(context) {
  return JSON.parse(vm.runInContext(
    "JSON.stringify({ events: state.events, todos: state.todos, completedTodos: state.completedTodos })",
    context
  ));
}

test("calendar event deletion calls the API and removes the event from the view state", async () => {
  const context = createHarness();
  vm.runInContext(`
    state.events = [{ id: 21, title: "Work Shift" }];
    state.editingEventId = null;
    calendarRequest = async (url, method) => {
      calendarRequests.push({ url, method });
      return { message: "Event deleted successfully." };
    };
  `, context);
  context.calendarRequests = [];

  await vm.runInContext("deleteEvent(21)", context);

  assert.deepEqual(JSON.parse(JSON.stringify(context.calendarRequests)), [
    { url: "/api/events/21", method: "DELETE" }
  ]);
  assert.deepEqual(getState(context).events, []);
});

test("completed to-do deletion removes the task from completed state", async () => {
  const context = createHarness();
  context.taskRequests = [];
  context.fetch = async (url, options) => {
    context.taskRequests.push({ url, method: options.method });
    return {
      ok: true,
      json: async () => ({ message: "Task deleted successfully." })
    };
  };
  vm.runInContext(`
    state.todos = [{ id: 20, title: "Active task" }];
    state.completedTodos = [{ id: 21, title: "Completed task" }];
  `, context);

  await vm.runInContext("deleteTodo(21)", context);

  assert.deepEqual(context.taskRequests, [
    { url: "/api/tasks/21", method: "DELETE" }
  ]);
  assert.deepEqual(getState(context), {
    events: [],
    todos: [{ id: 20, title: "Active task" }],
    completedTodos: []
  });
});
