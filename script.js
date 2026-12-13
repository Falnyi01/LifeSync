// Display labels shared by the calendar, weekly planner, and date-grouped task lists.
const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const fullDayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];

// Categories always available to calendar events, even when no custom categories exist.
const defaultCategoryOptions = [
  { value: "class", label: "Class" },
  { value: "study", label: "Study" },
  { value: "work", label: "Work" },
  { value: "personal", label: "Personal" },
  { value: "assignment", label: "Assignment" }
];

// Client-side view model for the calendar, task manager, semesters, and classes.
// Render functions read this object, while form handlers and API responses keep it current.
const state = {
  activeTab: "calendar",
  view: "month",
  currentDate: new Date(),
  selectedDate: new Date(),
  weekStart: getStartOfWeek(new Date()),
  events: [],
  categories: [],
  selectedCategories: new Set(),
  editingEventId: null,
  todoTab: "active",
  todoView: "day",
  todoSelectedDate: new Date(),
  todoEditingId: null,
  todoClassSelection: "",
  todoKind: "all",
  todos: [],
  completedTodos: [],
  semesters: [],
  classes: [],
  selectedSemesterId: null,
  classFormSemesterId: null,
  editingSemesterId: null,
  editingClassId: null,
  classLoadError: null,
  weeklyStartHour: 6,
  weeklyEndHour: 22
};

/**
 * Sends a JSON request to a calendar endpoint and converts unsuccessful responses
 * into errors that the calling form or action can display.
 */
async function calendarRequest(url, method = "GET", body) {
  const response = await fetch(url, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Calendar request failed.");
  return result;
}
/**
 * Loads events and custom categories together before rendering the calendar.
 * The selected-category set is initialized to include every available category.
 */
async function loadCalendar() {
  const [events, categories] = await Promise.all([calendarRequest("/api/events"), calendarRequest("/api/categories")]);
  if (!Array.isArray(events.events) || !Array.isArray(categories.categories)) {
    throw new Error("Invalid calendar data received.");
  }
  state.events = events.events;
  state.categories = categories.categories;
  state.selectedCategories = new Set(getAllCategories().map(option => option.value));
}
/**
 * Escapes text before inserting it into HTML strings, preventing category or event
 * text from being interpreted as markup.
 */
function escapeCalendarText(value) {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
}

/** Combines built-in categories with custom categories without duplicating defaults. */
function getAllCategories() {
  return [...defaultCategoryOptions, ...state.categories.filter((category) => !defaultCategoryOptions.some((defaultOption) => defaultOption.value === category.value))];
}

/** Returns the standard display color for a category, with blue as the fallback. */
function getCategoryColor(categoryValue) {
  const palette = {
    class: "#3b82f6",
    study: "#22c55e",
    work: "#f59e0b",
    personal: "#ec4899",
    assignment: "#8b5cf6"
  };

  return palette[categoryValue] || "#3b82f6";
}

/**
 * Returns a new Date for the Monday at the start of the supplied date's week.
 * The input is not modified, and the returned date is normalized to midnight.
 */
function getStartOfWeek(date) {
  const copy = new Date(date);
  const day = (copy.getDay() + 6) % 7;
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - day);
  return copy;
}

/** Formats a local Date as the YYYY-MM-DD value expected by date inputs and APIs. */
function formatDateForInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Formats a date as a user-facing weekday, month, and day label. */
function formatDayLabel(date) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric"
  }).format(date);
}

/** Converts a 24-hour HH:mm value into a readable 12-hour time label. */
function formatTime(time) {
  if (!time) return "";

  const [hours, minutes] = time.split(":").map(Number);
  const suffix = hours >= 12 ? "PM" : "AM";
  const normalizedHour = hours % 12 || 12;
  return `${normalizedHour}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

/** Builds consistent event colors, honoring a saved custom color when present. */
function getEventDisplayStyles(event) {
  const color = event.color || getCategoryColor(event.category);
  return {
    backgroundColor: `${color}1A`,
    borderColor: color,
    color: "#e5e7eb"
  };
}

/**
 * Updates the selected calendar day and its containing week, then synchronizes
 * the event form's date input with that selection.
 */
function setSelectedDate(date) {
  state.selectedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  state.weekStart = getStartOfWeek(state.selectedDate);

  const dateInput = document.getElementById("event-date");
  if (dateInput) {
    dateInput.value = formatDateForInput(state.selectedDate);
  }
}

/** Refreshes the header label that always displays today's date. */
function renderCurrentDateLabel() {
  const label = document.getElementById("current-date-label");
  if (!label) return;

  label.textContent = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(new Date());
}

/** Rebuilds the event form's category selector from built-in and custom options. */
function renderCategoryOptions() {
  const select = document.getElementById("event-category");
  if (!select) return;

  const categories = getAllCategories();
  select.innerHTML = categories
    .map((category) => `<option value="${category.value}">${escapeCalendarText(category.label)}</option>`)
    .join("");

  if (!categories.some((category) => category.value === "class")) {
    select.value = categories[0]?.value || "";
  } else {
    select.value = "class";
  }
}

/** Populates the month selector and selects the month currently being viewed. */
function renderMonthSelect() {
  const select = document.getElementById("month-select");
  if (!select) return;

  select.innerHTML = monthNames
    .map((month, index) => `<option value="${index}">${month}</option>`)
    .join("");

  select.value = String(state.currentDate.getMonth());
}

/** Populates a rolling year range around the current year for calendar navigation. */
function renderYearSelect() {
  const select = document.getElementById("year-select");
  if (!select) return;

  const currentYear = new Date().getFullYear();
  const years = [];

  for (let year = currentYear - 5; year <= currentYear + 10; year += 1) {
    years.push(year);
  }

  select.innerHTML = years.map((year) => `<option value="${year}">${year}</option>`).join("");
  select.value = String(state.currentDate.getFullYear());
}

/** Updates the visible month-and-year heading for the calendar view. */
function renderPeriodLabel() {
  const label = document.getElementById("period-label");
  if (!label) return;

  label.textContent = `${monthNames[state.currentDate.getMonth()]} ${state.currentDate.getFullYear()}`;
}

/**
 * Collects saved events, recurring class meetings, and task reminders for one day,
 * then orders them by start time for consistent display.
 */
function getEventsForDate(dateString) {
  const classEvents = getClassEventsForDate(dateString);
  const taskEvents = getTodoCalendarEventsForDate(dateString);
  return state.events
    .filter((event) => event.date === dateString)
    .concat(classEvents, taskEvents)
    .sort((a, b) => a.start.localeCompare(b.start));
}

/**
 * Expands recurring class records into read-only calendar entries when the date
 * falls inside the class's semester and matches one of its meeting days.
 */
function getClassEventsForDate(dateString) {
  const date = new Date(`${dateString}T00:00:00`);
  const weekday = fullDayNames[date.getDay()];

  return state.classes
    .filter((classRecord) =>
      classRecord.semesterStartDate &&
      classRecord.semesterEndDate &&
      dateString >= classRecord.semesterStartDate &&
      dateString <= classRecord.semesterEndDate &&
      classRecord.meetingDays.includes(weekday)
    )
    .map((classRecord) => ({
      id: `class-${classRecord.id}-${dateString}`,
      classId: classRecord.id,
      title: classRecord.name,
      date: dateString,
      start: classRecord.startTime,
      end: classRecord.endTime,
      category: "class",
      color: getCategoryColor("class"),
      location: classRecord.location
    }));
}

/** Converts tasks displayed on a date into all-day calendar entries. */
function getTodoCalendarEventsForDate(dateString) {
  return state.todos
    .filter((item) => getTodoDisplayDate(item) === dateString)
    .map((item) => ({
      id: `todo-${item.id}`,
      todoId: item.id,
      isTodo: true,
      isAssignment: item.isAssignment,
      title: item.title,
      date: dateString,
      start: "00:00",
      end: "00:00",
      category: item.isAssignment ? "assignment" : "personal",
      color: getCategoryColor(item.isAssignment ? "assignment" : "personal"),
      dueDate: item.dueDate,
      dueTime: item.dueTime,
      classId: item.classId,
      className: item.className
    }));
}

/**
 * Collects saved events and generated class/task entries across an inclusive date
 * range, then sorts the combined list chronologically.
 */
function getEventsForRange(startDate, endDate) {
  const events = state.events.filter((event) => event.date >= startDate && event.date <= endDate);
  const date = new Date(`${startDate}T00:00:00`);
  const finalDate = new Date(`${endDate}T00:00:00`);

  while (date <= finalDate) {
    const dateKey = formatDateForInput(date);
    events.push(...getClassEventsForDate(dateKey), ...getTodoCalendarEventsForDate(dateKey));
    date.setDate(date.getDate() + 1);
  }

  return events.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

/**
 * Creates the compact event control used in month cells. Saved events and tasks
 * are clickable; recurring class meetings remain display-only.
 */
function buildEventPill(event) {
  const styles = getEventDisplayStyles(event);
  const isReadOnlyClass = event.classId && !event.isTodo;
  const pill = document.createElement(isReadOnlyClass ? "span" : "button");
  if (!isReadOnlyClass) {
    pill.type = "button";
  }
  pill.className = "event-pill";
  pill.style.backgroundColor = styles.backgroundColor;
  pill.style.borderColor = styles.borderColor;
  pill.style.color = styles.color;
  pill.textContent = event.title;
  if (event.isTodo) {
    pill.addEventListener("click", (eventClick) => {
      eventClick.stopPropagation();
      startEditTodo(event.todoId);
    });
  } else if (!event.classId) {
    pill.addEventListener("click", (eventClick) => {
      eventClick.stopPropagation();
      startEditEvent(event.id);
    });
  }
  return pill;
}

/**
 * Draws a six-week month grid, including adjacent-month dates so every month view
 * has a consistent layout and selectable day cells.
 */
function renderMonthCalendar() {
  const monthCalendar = document.getElementById("month-calendar");
  if (!monthCalendar) return;

  const year = state.currentDate.getFullYear();
  const month = state.currentDate.getMonth();
  const firstDayOfMonth = new Date(year, month, 1);
  const firstWeekday = firstDayOfMonth.getDay();

  const cells = [];

  for (let i = 0; i < 42; i += 1) {
    const dayNumber = i - firstWeekday + 1;
    const date = new Date(year, month, dayNumber);
    const key = formatDateForInput(date);
    const eventsForDate = getEventsForDate(key);
    const isCurrentMonth = date.getMonth() === month;
    const isSelected = formatDateForInput(state.selectedDate) === key;

    const dateCell = document.createElement("button");
    dateCell.type = "button";
    dateCell.className = `month-day ${isCurrentMonth ? "" : "other-month"} ${isSelected ? "selected" : ""}`.trim();

    const title = document.createElement("span");
    title.className = "day-number";
    title.textContent = date.getDate();
    dateCell.appendChild(title);

    eventsForDate.slice(0, 2).forEach((event) => {
      const pill = buildEventPill(event);
      dateCell.appendChild(pill);
    });

    if (eventsForDate.length > 2) {
      const extra = document.createElement("span");
      extra.className = "event-pill";
      extra.textContent = `+${eventsForDate.length - 2} more`;
      extra.style.backgroundColor = "rgba(148,163,184,0.12)";
      extra.style.borderColor = "rgba(148,163,184,0.4)";
      dateCell.appendChild(extra);
    }

    dateCell.addEventListener("click", () => {
      setSelectedDate(date);
      state.currentDate = new Date(date.getFullYear(), date.getMonth(), 1);
      render();
    });

    cells.push(dateCell);
  }

  const weekdayRow = document.createElement("div");
  weekdayRow.className = "weekday-row";

  dayNames.forEach((dayName) => {
    const header = document.createElement("div");
    header.className = "weekday-header";
    header.textContent = dayName;
    weekdayRow.appendChild(header);
  });

  const monthGrid = document.createElement("div");
  monthGrid.className = "month-grid";
  cells.forEach((cell) => monthGrid.appendChild(cell));

  monthCalendar.innerHTML = "";
  monthCalendar.appendChild(weekdayRow);
  monthCalendar.appendChild(monthGrid);
}

/** Renders the selected week as seven day columns with category-filtered events. */
function renderWeekCalendar() {
  const weekContainer = document.getElementById("week-calendar");
  if (!weekContainer) return;

  const weekDays = [];
  for (let i = 0; i < 7; i += 1) {
    const date = new Date(state.weekStart);
    date.setDate(state.weekStart.getDate() + i);
    weekDays.push(date);
  }

  const weekGrid = document.createElement("div");
  weekGrid.className = "weekly-schedule";

  weekDays.forEach((date) => {
    const dateKey = formatDateForInput(date);
    const column = document.createElement("div");
    column.className = "week-day-column";

    const label = document.createElement("h3");
    label.textContent = `${dayNames[date.getDay()]} ${date.getDate()}`;
    column.appendChild(label);

    const matchingEvents = getEventsForDate(dateKey)
      .filter((event) => state.selectedCategories.has(event.category));

    if (matchingEvents.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-week";
      empty.textContent = "No events";
      column.appendChild(empty);
    } else {
      matchingEvents.forEach((event) => {
        const card = createEventCard(event);
        column.appendChild(card);
      });
    }

    weekGrid.appendChild(column);
  });

  weekContainer.innerHTML = "";
  weekContainer.appendChild(weekGrid);
}

/** Renders all events for the currently selected day in the day-view panel. */
function renderDayView() {
  const dayContainer = document.getElementById("day-calendar");
  if (!dayContainer) return;

  const dateKey = formatDateForInput(state.selectedDate);
  const matches = getEventsForDate(dateKey);

  const content = document.createElement("div");
  content.className = "week-day-column";
  content.style.minHeight = "200px";

  const title = document.createElement("h3");
  title.textContent = formatDayLabel(state.selectedDate);
  content.appendChild(title);

  if (matches.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-week";
    empty.textContent = "No events for this day.";
    content.appendChild(empty);
  } else {
    matches.forEach((event) => {
      const card = createEventCard(event);
      content.appendChild(card);
    });
  }

  dayContainer.innerHTML = "";
  dayContainer.appendChild(content);
}

/**
 * Creates the detailed event card shared by day, week, and planner views.
 * Recurring class meetings are read-only; saved events and tasks expose actions.
 */
function createEventCard(event) {
  const card = document.createElement("div");
  const styles = getEventDisplayStyles(event);
  card.className = "week-event";
  card.style.backgroundColor = styles.backgroundColor;
  card.style.borderColor = styles.borderColor;
  card.style.color = styles.color;

  const title = document.createElement("strong");
  title.textContent = event.title;

  const category = document.createElement("div");
  category.textContent = event.isTodo
    ? event.isAssignment ? "Assignment reminder" : "Personal task"
    : event.category;

  const time = document.createElement("div");
  if (event.isTodo) {
    const classLabel = event.className ? ` · ${event.className}` : "";
    if (event.isAssignment) {
      const dueDate = new Date(`${event.dueDate}T00:00:00`).toLocaleDateString();
      time.textContent = `Reminder · due ${dueDate} at ${formatTime(event.dueTime)}${classLabel}`;
    } else {
      time.textContent = `All day${classLabel}`;
    }
  } else {
    time.textContent = `${formatTime(event.start)} - ${formatTime(event.end)}`;
  }

  card.append(title, category, time);

  if (event.location) {
    const location = document.createElement("div");
    location.textContent = event.location;
    card.appendChild(location);
  }

  if (event.classId && !event.isTodo) {
    card.classList.add("class-event");
    return card;
  }

  const actions = document.createElement("div");
  actions.className = "event-actions";

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "event-action";
  editButton.textContent = "Edit";
  editButton.addEventListener("click", () => {
    if (event.isTodo) {
      startEditTodo(event.todoId);
    } else {
      startEditEvent(event.id);
    }
  });

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "event-action";
  deleteButton.textContent = "Delete";
  deleteButton.addEventListener("click", () => {
    if (event.isTodo) {
      deleteTodo(event.todoId);
    } else {
      deleteEvent(event.id);
    }
  });

  actions.append(editButton, deleteButton);
  card.appendChild(actions);
  return card;
}

/** Converts a non-negative minute count into a compact hours-and-minutes label. */
function formatDuration(minutes) {
  const totalMinutes = Math.max(0, minutes);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;

  if (hours && mins) return `${hours}h ${mins}m`;
  if (hours) return `${hours}h`;
  if (mins) return `${mins}m`;
  return "0m";
}

/** Builds Date objects for each of the seven days starting at state.weekStart. */
function getVisibleWeekDates() {
  const dates = [];
  for (let i = 0; i < 7; i += 1) {
    const date = new Date(state.weekStart);
    date.setDate(state.weekStart.getDate() + i);
    dates.push(date);
  }
  return dates;
}

/** Returns all events in the selected week that pass the active category filters. */
function getFilteredWeeklyEvents() {
  const weekStartKey = formatDateForInput(state.weekStart);
  const weekEndDate = new Date(state.weekStart);
  weekEndDate.setDate(state.weekStart.getDate() + 6);
  const weekEndKey = formatDateForInput(weekEndDate);

  return getEventsForRange(weekStartKey, weekEndKey)
    .filter((event) => state.selectedCategories.has(event.category));
}

/** Calculates the full scheduled duration between two HH:mm event times. */
function getExactDurationMinutes(startTime, endTime) {
  const startMinutes = timeToMinutes(startTime);
  const endMinutes = timeToMinutes(endTime);
  return Math.max(0, endMinutes - startMinutes);
}

/**
 * Calculates only the portion of an event that overlaps the planner's visible
 * hours, so off-screen time does not reduce the displayed free-time total.
 */
function getEventMinutesWithinRange(event, startHour, endHour) {
  const eventStart = timeToMinutes(event.start);
  const eventEnd = timeToMinutes(event.end);
  const visibleStart = startHour * 60;
  const visibleEnd = endHour * 60;
  const overlapStart = Math.max(eventStart, visibleStart);
  const overlapEnd = Math.min(eventEnd, visibleEnd);
  return Math.max(0, overlapEnd - overlapStart);
}

/**
 * Recalculates event, scheduled, free, and available time for the selected week.
 * Task reminders are excluded because they do not reserve a scheduled time slot.
 */
function renderWeeklySummary() {
  const summaryContainer = document.getElementById("weekly-summary");
  if (!summaryContainer) return;

  const visibleDates = getVisibleWeekDates();
  const visibleHours = state.weeklyEndHour - state.weeklyStartHour;
  const selectedEvents = getFilteredWeeklyEvents();
  const scheduledEvents = selectedEvents.filter((event) => !event.isTodo);

  const eventTotals = scheduledEvents.map((event) => ({
    title: event.title,
    duration: getExactDurationMinutes(event.start, event.end),
    date: event.date
  }));

  const dayTotals = visibleDates.map((date) => {
    const dateKey = formatDateForInput(date);
    const dayEvents = scheduledEvents.filter((event) => event.date === dateKey);
    const busyMinutes = dayEvents.reduce(
      (total, event) => total + getEventMinutesWithinRange(event, state.weeklyStartHour, state.weeklyEndHour),
      0
    );
    const availableMinutes = (state.weeklyEndHour - state.weeklyStartHour) * 60;
    const freeMinutes = Math.max(0, availableMinutes - busyMinutes);

    return {
      label: `${dayNames[date.getDay()]} ${date.getDate()}`,
      busyMinutes,
      freeMinutes
    };
  });

  const weekBusyMinutes = dayTotals.reduce((total, day) => total + day.busyMinutes, 0);
  const weekAvailableMinutes = visibleHours * 60 * 7;
  const weekFreeMinutes = Math.max(0, weekAvailableMinutes - weekBusyMinutes);

  const eventTotalMinutes = eventTotals.reduce((sum, item) => sum + item.duration, 0);

  summaryContainer.innerHTML = `
    <div class="summary-grid">
      <div class="summary-card">
        <h3>Event time</h3>
        ${eventTotals.length ? eventTotals.map((item) => `
          <div class="summary-row">
            <span>${escapeCalendarText(item.title)}</span>
            <strong>${formatDuration(item.duration)}</strong>
          </div>
        `).join("") : '<p class="summary-empty">No events in this week.</p>'}
      </div>

      <div class="summary-card">
        <h3>Daily totals</h3>
        ${dayTotals.map((day) => `
          <div class="summary-row summary-day-row">
            <div class="summary-day-label">
              <span>${day.label}</span>
              <small>${formatDuration(day.freeMinutes)} free</small>
            </div>
            <strong>${formatDuration(day.busyMinutes)}</strong>
          </div>
        `).join("")}
      </div>

      <div class="summary-card">
        <h3>Week total</h3>
        <div class="summary-total-row">
          <span>Scheduled</span>
          <strong>${formatDuration(eventTotalMinutes)}</strong>
        </div>
        <div class="summary-total-row">
          <span>Free time</span>
          <strong>${formatDuration(weekFreeMinutes)}</strong>
        </div>
        <div class="summary-total-row">
          <span>Available</span>
          <strong>${formatDuration(weekAvailableMinutes)}</strong>
        </div>
      </div>
    </div>
  `;
}

/**
 * Draws the time-grid planner and its filters. Timed entries are clipped to the
 * visible hour range, while task reminders are placed in the all-day row.
 */
function renderWeeklyPlanner() {
  const weekPicker = document.getElementById("week-picker");
  if (weekPicker) {
    weekPicker.value = formatDateForInput(state.weekStart);
  }

  const startHourSelect = document.getElementById("weekly-start-hour");
  const endHourSelect = document.getElementById("weekly-end-hour");

  if (startHourSelect && endHourSelect) {
    const hourOptions = Array.from({ length: 24 }, (_, hour) => `<option value="${hour}">${formatHourLabel(hour)}</option>`).join("");
    startHourSelect.innerHTML = hourOptions;
    endHourSelect.innerHTML = hourOptions;
    startHourSelect.value = String(state.weeklyStartHour);
    endHourSelect.value = String(state.weeklyEndHour);
  }

  const filters = document.getElementById("category-filters");
  if (filters) {
    const categories = getAllCategories();
    filters.innerHTML = categories
      .map(
        (option) => `
          <button
            type="button"
            class="category-toggle ${state.selectedCategories.has(option.value) ? "active" : ""}"
            data-category="${option.value}"
          >
            ${escapeCalendarText(option.label)}
          </button>
        `
      )
      .join("");

    filters.querySelectorAll(".category-toggle").forEach((button) => {
      button.addEventListener("click", () => {
        const category = button.dataset.category;

        if (state.selectedCategories.has(category)) {
          if (state.selectedCategories.size === 1) return;
          state.selectedCategories.delete(category);
        } else {
          state.selectedCategories.add(category);
        }

        renderWeeklyPlanner();
      });
    });
  }

  const schedule = document.getElementById("weekly-schedule");
  if (!schedule) return;

  const weekDates = [];
  for (let i = 0; i < 7; i += 1) {
    const date = new Date(state.weekStart);
    date.setDate(state.weekStart.getDate() + i);
    weekDates.push(date);
  }

  const selectedEvents = getFilteredWeeklyEvents();

  schedule.innerHTML = "";

  const scheduleGrid = document.createElement("div");
  scheduleGrid.className = "weekly-grid";

  const header = document.createElement("div");
  header.className = "weekly-grid-header";

  const timeHeader = document.createElement("div");
  timeHeader.className = "schedule-time-header";
  timeHeader.textContent = "Time";
  header.appendChild(timeHeader);

  weekDates.forEach((date) => {
    const dayHeader = document.createElement("div");
    dayHeader.className = "schedule-day-header";
    dayHeader.textContent = `${dayNames[date.getDay()]} ${date.getDate()}`;
    header.appendChild(dayHeader);
  });

  scheduleGrid.appendChild(header);

  const allDayRow = document.createElement("div");
  allDayRow.className = "schedule-all-day-row";
  const allDayLabel = document.createElement("div");
  allDayLabel.className = "schedule-all-day-label";
  allDayLabel.textContent = "All day";
  allDayRow.appendChild(allDayLabel);

  weekDates.forEach((date) => {
    const dateKey = formatDateForInput(date);
    const cell = document.createElement("div");
    cell.className = "schedule-all-day-cell";
    selectedEvents
      .filter((event) => event.isTodo && event.date === dateKey)
      .forEach((event) => cell.appendChild(createEventCard(event)));
    allDayRow.appendChild(cell);
  });
  scheduleGrid.appendChild(allDayRow);

  const body = document.createElement("div");
  body.className = "weekly-grid-body";

  const timeColumn = document.createElement("div");
  timeColumn.className = "schedule-time-column";

  const rowCount = state.weeklyEndHour - state.weeklyStartHour;
  for (let hour = state.weeklyStartHour; hour < state.weeklyEndHour; hour += 1) {
    const label = document.createElement("div");
    label.className = "schedule-time-label";
    label.textContent = `${formatHourLabel(hour)} - ${formatHourLabel(hour + 1)}`;
    timeColumn.appendChild(label);
  }

  body.appendChild(timeColumn);

  weekDates.forEach((date) => {
    const dateKey = formatDateForInput(date);
    const dayEvents = selectedEvents
      .filter((event) => !event.isTodo && event.date === dateKey)
      .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

    const dayColumn = document.createElement("div");
    dayColumn.className = "schedule-day-column";
    dayColumn.style.setProperty("--row-count", String(rowCount));

    for (let slotIndex = 0; slotIndex < rowCount; slotIndex += 1) {
      const slot = document.createElement("div");
      slot.className = "schedule-cell";
      slot.style.height = "54px";
      dayColumn.appendChild(slot);
    }

    dayEvents.forEach((event) => {
      const startMinutes = timeToMinutes(event.start);
      const endMinutes = timeToMinutes(event.end);
      if (endMinutes <= startMinutes) return;

      const visibleStartMinutes = Math.max(startMinutes, state.weeklyStartHour * 60);
      const visibleEndMinutes = Math.min(endMinutes, state.weeklyEndHour * 60);
      const durationMinutes = Math.max(0, visibleEndMinutes - visibleStartMinutes);
      const startOffset = Math.max(0, (visibleStartMinutes - state.weeklyStartHour * 60) / 60);
      const durationHours = durationMinutes / 60;
      const topPx = startOffset * 54 + 4;
      const heightPx = Math.max(30, durationHours * 54 - 8);

      const block = createEventCard(event);
      block.classList.add("schedule-event-block");
      block.style.top = `${topPx}px`;
      block.style.height = `${heightPx}px`;
      dayColumn.appendChild(block);
    });

    body.appendChild(dayColumn);
  });

  scheduleGrid.appendChild(body);
  schedule.appendChild(scheduleGrid);
  renderWeeklySummary();
}

/**
 * Synchronizes panel visibility and rebuilds the visible calendar, planner,
 * task, class, and semester content from the current client-side state.
 */
function render() {
  renderCurrentDateLabel();
  renderMonthSelect();
  renderYearSelect();
  renderPeriodLabel();
  renderCategoryOptions();

  const calendarPanel = document.getElementById("calendar-panel");
  const weeklyPanel = document.getElementById("weekly-panel");
  const todoPanel = document.getElementById("todo-panel");
  const semesterPanel = document.getElementById("semester-panel");
  const classesPanel = document.getElementById("classes-panel");

  if (calendarPanel) {
    calendarPanel.classList.toggle("hidden", state.activeTab !== "calendar");
  }

  if (weeklyPanel) {
    weeklyPanel.classList.toggle("hidden", state.activeTab !== "weekly");
  }

  if (todoPanel) {
    todoPanel.classList.toggle("hidden", state.activeTab !== "todo");
  }

  if (semesterPanel) {
    semesterPanel.classList.toggle("hidden", state.activeTab !== "semester");
  }

  if (classesPanel) {
    classesPanel.classList.toggle("hidden", state.activeTab !== "classes");
  }

  document.querySelectorAll(".tab-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === state.activeTab);
  });

  document.querySelectorAll(".view-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === state.view);
  });

  const monthCalendar = document.getElementById("month-calendar");
  const weekCalendar = document.getElementById("week-calendar");
  const dayCalendar = document.getElementById("day-calendar");

  if (monthCalendar) monthCalendar.classList.toggle("hidden", state.view !== "month");
  if (weekCalendar) weekCalendar.classList.toggle("hidden", state.view !== "week");
  if (dayCalendar) dayCalendar.classList.toggle("hidden", state.view !== "day");

  renderMonthCalendar();
  renderWeekCalendar();
  renderDayView();
  renderWeeklyPlanner();
  renderTodoList();
  renderAssignmentClassOptions();
  renderClasses();

  const dateInput = document.getElementById("event-date");
  if (dateInput) {
    dateInput.value = formatDateForInput(state.selectedDate);
  }
}

/**
 * Connects calendar navigation, month/year selectors, and view buttons to state.
 * Each interaction updates the relevant date and then redraws the calendar.
 */
function bindCalendarControls() {
  document.getElementById("prev-period").addEventListener("click", () => {
    if (state.view === "month") {
      state.currentDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth() - 1, 1);
    } else if (state.view === "week") {
      const nextDate = new Date(state.weekStart);
      nextDate.setDate(state.weekStart.getDate() - 7);
      state.weekStart = nextDate;
      state.selectedDate = new Date(nextDate);
      state.currentDate = new Date(nextDate.getFullYear(), nextDate.getMonth(), 1);
    } else {
      const nextDate = new Date(state.selectedDate);
      nextDate.setDate(nextDate.getDate() - 1);
      state.selectedDate = nextDate;
      state.currentDate = new Date(nextDate.getFullYear(), nextDate.getMonth(), 1);
      state.weekStart = getStartOfWeek(nextDate);
    }

    render();
  });

  document.getElementById("next-period").addEventListener("click", () => {
    if (state.view === "month") {
      state.currentDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth() + 1, 1);
    } else if (state.view === "week") {
      const nextDate = new Date(state.weekStart);
      nextDate.setDate(state.weekStart.getDate() + 7);
      state.weekStart = nextDate;
      state.selectedDate = new Date(nextDate);
      state.currentDate = new Date(nextDate.getFullYear(), nextDate.getMonth(), 1);
    } else {
      const nextDate = new Date(state.selectedDate);
      nextDate.setDate(nextDate.getDate() + 1);
      state.selectedDate = nextDate;
      state.currentDate = new Date(nextDate.getFullYear(), nextDate.getMonth(), 1);
      state.weekStart = getStartOfWeek(nextDate);
    }

    render();
  });

  document.getElementById("month-select").addEventListener("change", (event) => {
    const month = Number(event.target.value);
    state.currentDate = new Date(state.currentDate.getFullYear(), month, 1);
    render();
  });

  document.getElementById("year-select").addEventListener("change", (event) => {
    const year = Number(event.target.value);
    state.currentDate = new Date(year, state.currentDate.getMonth(), 1);
    render();
  });

  document.querySelectorAll(".view-button").forEach((button) => {
    button.addEventListener("click", () => {
      state.view = button.dataset.view;
      render();
    });
  });
}

/** Switches between the app's primary panels and refreshes their rendered state. */
function bindTabs() {
  document.querySelectorAll(".tab-button").forEach((button) => {
    button.addEventListener("click", () => {
      state.activeTab = button.dataset.tab;
      render();
    });
  });
}

/**
 * Clears the event editor and restores its add-mode labels, controls, and default
 * values so stale edit data cannot be submitted for a later event.
 */
function resetForm() {
  const form = document.getElementById("event-form");
  if (!form) return;

  form.reset();
  document.getElementById("event-form-title").textContent = "Add Event";
  document.getElementById("event-category").value = "class";
  document.getElementById("event-color").value = "#3b82f6";
  document.getElementById("custom-category").value = "";
  document.getElementById("cancel-edit").classList.add("hidden");
  document.getElementById("delete-event").classList.add("hidden");
  state.editingEventId = null;
  const submitButton = form.querySelector(".primary-button");
  if (submitButton) submitButton.textContent = "Add Event";
}

/** Loads a saved event into the form and reveals controls available only in edit mode. */
function startEditEvent(eventId) {
  const event = state.events.find((entry) => entry.id === eventId);
  if (!event) return;

  state.editingEventId = eventId;

  document.getElementById("event-form-title").textContent = "Edit Event";
  document.getElementById("event-title").value = event.title;
  document.getElementById("event-date").value = event.date;
  document.getElementById("event-start").value = event.start;
  document.getElementById("event-end").value = event.end;
  document.getElementById("event-color").value = event.color || getCategoryColor(event.category);

  const categorySelect = document.getElementById("event-category");
  const categoryExists = Array.from(categorySelect.options).some((option) => option.value === event.category);
  if (categoryExists) {
    categorySelect.value = event.category;
  } else {
    categorySelect.value = "class";
    document.getElementById("custom-category").value = event.category;
  }

  document.getElementById("cancel-edit").classList.remove("hidden");
  document.getElementById("delete-event").classList.remove("hidden");
  const submitButton = document.querySelector("#event-form .primary-button");
  if (submitButton) submitButton.textContent = "Save Changes";
}

/** Deletes a saved event through the API, then removes it from client state. */
async function deleteEvent(eventId) {
  try {
    await calendarRequest(`/api/events/${eventId}`, "DELETE");
    state.events = state.events.filter(event => event.id !== eventId);
    if (state.editingEventId === eventId) resetForm();
    render();
  } catch (error) { alert(error.message); }
}

/**
 * Handles event creation, editing, custom-category creation, and form reset actions.
 * Validation happens before API calls; the submit button is disabled during saves.
 */
function bindEventForm() {
  const form = document.getElementById("event-form");
  if (!form) return;

  document.getElementById("delete-event").addEventListener("click", () => {
    if (state.editingEventId !== null) {
      deleteEvent(state.editingEventId);
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const title = document.getElementById("event-title").value.trim();
    const customCategoryValue = document.getElementById("custom-category").value.trim();
    const categorySelect = document.getElementById("event-category");
    const category = customCategoryValue || categorySelect.value;
    const date = document.getElementById("event-date").value;
    const start = document.getElementById("event-start").value;
    const end = document.getElementById("event-end").value;
    const color = document.getElementById("event-color").value || getCategoryColor(category);

    if (!title || !date || !start || !end) {
      alert("Please complete the title, day, start, and end fields.");
      return;
    }

    if (start >= end) {
      alert("End time must be later than start time.");
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    if (submitButton) submitButton.disabled = true;
    try {
      const value = customCategoryValue ? customCategoryValue.toLowerCase().replace(/[^a-z0-9_-]+/g, "-") : category;
      if (customCategoryValue && !getAllCategories().some(item => item.value === value)) {
        const result = await calendarRequest("/api/categories", "POST", { value, label: customCategoryValue });
        state.categories.push(result.category);
        state.selectedCategories.add(value);
      }
      const id = state.editingEventId;
      const result = await calendarRequest(id ? `/api/events/${id}` : "/api/events", id ? "PUT" : "POST", { title, date, start, end, color, category: value });
      if (id) state.events = state.events.map(event => event.id === id ? result.event : event);
      else state.events.push(result.event);
      resetForm();
      setSelectedDate(new Date(`${date}T00:00:00`));
      render();
    } catch (error) { alert(error.message); } finally { if (submitButton) submitButton.disabled = false; }
  });

  document.getElementById("cancel-edit").addEventListener("click", () => {
    resetForm();
  });
}

/**
 * Connects the planner's week and hour selectors to state, keeping the visible
 * start and end hours at least one hour apart.
 */
function bindWeekPicker() {
  const picker = document.getElementById("week-picker");
  if (!picker) return;

  picker.addEventListener("change", (event) => {
    const selectedDate = new Date(`${event.target.value}T00:00:00`);
    state.weekStart = getStartOfWeek(selectedDate);
    state.selectedDate = selectedDate;
    render();
  });

  const startSelect = document.getElementById("weekly-start-hour");
  const endSelect = document.getElementById("weekly-end-hour");

  if (startSelect) {
    startSelect.addEventListener("change", (event) => {
      const nextStart = Number(event.target.value);
      const currentEnd = Number(endSelect?.value || state.weeklyEndHour);
      state.weeklyStartHour = nextStart;

      if (nextStart >= currentEnd) {
        state.weeklyEndHour = Math.min(23, nextStart + 1);
        if (endSelect) endSelect.value = String(state.weeklyEndHour);
      }

      renderWeeklyPlanner();
    });
  }

  if (endSelect) {
    endSelect.addEventListener("change", (event) => {
      const nextEnd = Number(event.target.value);
      const currentStart = Number(startSelect?.value || state.weeklyStartHour);
      state.weeklyEndHour = nextEnd;

      if (nextEnd <= currentStart) {
        state.weeklyStartHour = Math.max(0, nextEnd - 1);
        if (startSelect) startSelect.value = String(state.weeklyStartHour);
      }

      renderWeeklyPlanner();
    });
  }
}

/** Formats a local Date as YYYY-MM-DD for task dates and API payloads. */
function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Formats a numeric hour as a 12-hour label, including wraparound at midnight. */
function formatHourLabel(hour) {
  const normalizedHour = ((hour % 24) + 24) % 24;
  const suffix = normalizedHour >= 12 ? "PM" : "AM";
  const displayHour = normalizedHour % 12 || 12;
  return `${displayHour}:00 ${suffix}`;
}

/** Converts an HH:mm value to minutes after midnight for ordering and arithmetic. */
function timeToMinutes(timeString) {
  if (!timeString) return 0;
  const [hours, minutes] = timeString.split(":").map(Number);
  return hours * 60 + (minutes || 0);
}

/** Returns a copy of a date shifted by the requested number of calendar days. */
function addDays(date, amount) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

/** Defines the task planner's selectable range: today through seven days ahead. */
function getTodoDateBounds() {
  const minDate = new Date();
  minDate.setHours(0, 0, 0, 0);

  const maxDate = addDays(minDate, 7);

  return {
    min: formatDateKey(minDate),
    max: formatDateKey(maxDate)
  };
}

/**
 * Applies the current task date limits to the relevant inputs and moves the
 * selected day back inside the permitted range when necessary.
 */
function applyTodoDateBounds() {
  const bounds = getTodoDateBounds();
  const minDate = new Date(`${bounds.min}T00:00:00`);
  const maxDate = new Date(`${bounds.max}T00:00:00`);

  if (state.todoSelectedDate < minDate) {
    state.todoSelectedDate = new Date(minDate);
  }

  if (state.todoSelectedDate > maxDate) {
    state.todoSelectedDate = new Date(maxDate);
  }

  const displayInput = document.getElementById("todo-date-picker");
  if (displayInput) {
    displayInput.min = bounds.min;
    displayInput.max = bounds.max;
  }

  const dueInput = document.getElementById("todo-date");
  if (dueInput) {
    dueInput.min = bounds.min;
    const typeSelect = document.getElementById("todo-type");
    const isAssignment = typeSelect && typeSelect.value === "assignment";
    if (isAssignment) {
      dueInput.removeAttribute("max");
    } else {
      dueInput.max = bounds.max;
    }
  }

  const assignmentDueDate = document.getElementById("todo-due-date");
  if (assignmentDueDate) {
    assignmentDueDate.min = bounds.min;
  }
}

/**
 * Loads the signed-in user's tasks, validates the response, and separates active
 * from completed items for the two task-list tabs.
 */
async function loadTodos() {
  const response = await fetch("/api/tasks");
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Could not load tasks.");
  }
  if (!result || !Number.isSafeInteger(result.userId) || !Array.isArray(result.tasks)) {
    throw new Error("The server returned an invalid task list.");
  }

  if (result.tasks.some((item) => typeof item.isCompleted !== "boolean")) {
    throw new Error("The server returned task items without a completion status.");
  }

  state.todos = result.tasks.filter((item) => !item.isCompleted);
  state.completedTodos = result.tasks
    .filter((item) => item.isCompleted)
    .map(toCompletedTodo);
}

/** Adds a validated YYYY-MM-DD completion date for grouping completed tasks. */
function toCompletedTodo(item) {
  const completedAt = new Date(item.completedAt);
  if (!item.completedAt || Number.isNaN(completedAt.getTime())) {
    throw new Error("The server returned an invalid task completion date.");
  }

  return {
    ...item,
    completedDate: formatDateKey(completedAt)
  };
}

/**
 * Maps the client task shape to the API's task/assignment schema, clearing fields
 * that do not apply to the selected kind.
 */
function getTodoRequestBody(item) {
  return {
    type: item.isAssignment ? "assignment" : "task",
    title: item.title,
    notes: item.notes || "",
    taskDate: item.isAssignment ? "" : item.date,
    dueDate: item.isAssignment ? item.dueDate : "",
    dueTime: item.isAssignment ? item.dueTime : "",
    reminderDays: item.isAssignment ? item.reminderDays : 0,
    classId: item.isAssignment ? item.classId || null : null
  };
}

/** Rebuilds the assignment class selector while preserving its current selection. */
function renderAssignmentClassOptions() {
  const select = document.getElementById("todo-class-id");
  if (!select) return;

  select.replaceChildren();
  const noClassOption = document.createElement("option");
  noClassOption.value = "";
  noClassOption.textContent = "No class";
  select.appendChild(noClassOption);

  state.classes.forEach((classRecord) => {
    const option = document.createElement("option");
    option.value = String(classRecord.id);
    const semester = state.semesters.find((item) => item.id === classRecord.semesterId);
    option.textContent = semester
      ? `${classRecord.name} (${semester.name})`
      : classRecord.name;
    select.appendChild(option);
  });

  select.value = state.todoClassSelection;
  if (select.value !== state.todoClassSelection && state.classes.length > 0) {
    state.todoClassSelection = "";
  }
}

/**
 * Persists task date changes in parallel, reporting an error in the task form if
 * any update fails instead of treating a partial save as successful.
 */
async function saveTodos(tasks = state.todos) {
  try {
    await Promise.all(tasks.map(async (item) => {
      const response = await fetch(`/api/tasks/${item.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(getTodoRequestBody(item))
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not save a task update.");
      }
    }));
  } catch (error) {
    console.error("Task date update failed:", error);
    setTodoMessage("Could not update an overdue task. Please refresh and try again.", "error");
  }
}

/** Displays status or error feedback next to the task form. */
function setTodoMessage(text, status = "") {
  const message = document.getElementById("todo-form-message");
  if (!message) return;

  message.textContent = text;
  message.className = status ? `auth-message ${status}` : "auth-message";
}

/**
 * Moves overdue personal tasks to today and saves those changes; assignments keep
 * their due dates. The selected task-list date is also prevented from being stale.
 */
function advanceOverdueTodos() {
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayKey = formatDateKey(todayStart);
  const shiftedTasks = [];

  state.todos = state.todos.map((item) => {
    const taskDate = new Date(`${item.date}T00:00:00`);
    if (!item.isAssignment && taskDate < todayStart) {
      const nextDate = new Date(todayStart);
      const updatedTask = {
        ...item,
        date: formatDateKey(nextDate),
        originalDate: item.originalDate || item.date
      };
      shiftedTasks.push(updatedTask);
      return updatedTask;
    }
    return item;
  });

  if (shiftedTasks.length) {
    saveTodos(shiftedTasks);
  }

  if (state.todoSelectedDate < todayStart) {
    state.todoSelectedDate = new Date(todayStart);
  }

  if (state.todoSelectedDate && formatDateKey(state.todoSelectedDate) < todayKey) {
    state.todoSelectedDate = new Date(todayStart);
  }
}

/** Calculates the calendar date on which an assignment reminder should appear. */
function getAssignmentReminderDate(dueDate, reminderDays) {
  if (!dueDate) return null;

  const date = new Date(`${dueDate}T00:00:00`);
  date.setDate(date.getDate() - Number(reminderDays || 0));
  return formatDateKey(date);
}

/** Chooses the date used to place a task or assignment in lists and calendar views. */
function getTodoDisplayDate(item) {
  if (item.isAssignment) {
    return item.reminderDate || item.date || item.dueDate || item.createdDate;
  }

  return item.date;
}

/** Returns the best available due-date value for displaying an assignment. */
function getAssignmentDueDate(item) {
  return item.dueDate || item.date || item.createdDate || null;
}

/**
 * Builds the secondary task label, including assignment due/reminder details,
 * overdue status, and an associated class when available.
 */
function buildTodoMetaText(item) {
  const dateLabel = new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });

  if (item.isAssignment) {
    const dueDateForDisplay = getAssignmentDueDate(item);
    const dueDateLabel = dueDateForDisplay
      ? new Date(`${dueDateForDisplay}T00:00:00`).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric"
        })
      : "No due date";
    const dueText = item.dueTime ? ` at ${new Date(`2000-01-01T${item.dueTime}:00`).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    })}` : "";
    const remainingDays = dueDateForDisplay ? Math.ceil((new Date(`${dueDateForDisplay}T00:00:00`) - new Date()) / 86400000) : null;
    const reminderNote = item.reminderDays > 0 ? ` · Reminder ${item.reminderDays} day${item.reminderDays === 1 ? "" : "s"} before due` : " · Reminder on due date";
    const dueSummary = dueDateForDisplay
      ? `Due ${dueDateLabel}${dueText} · ${remainingDays !== null && remainingDays >= 0 ? `Due in ${remainingDays} day${remainingDays === 1 ? "" : "s"}` : remainingDays !== null ? `${Math.abs(remainingDays)} day${Math.abs(remainingDays) === 1 ? "" : "s"} overdue` : "Due date pending"}${reminderNote}`
      : `No due date set${reminderNote}`;
    return item.className ? `${dueSummary} · ${item.className}` : dueSummary;
  }

  return `Due ${dateLabel}`;
}

/**
 * Switches the task form between personal-task and assignment fields, required
 * inputs, date bounds, and matching add/edit labels.
 */
function toggleAssignmentFields() {
  const todoType = document.getElementById("todo-type");
  const assignmentFields = document.getElementById("assignment-fields");
  const todoDateField = document.getElementById("todo-date-field");
  const isAssignment = todoType && todoType.value === "assignment";
  const taskDateInput = document.getElementById("todo-date");
  const dueDateInput = document.getElementById("todo-due-date");
  const dueTimeInput = document.getElementById("todo-due-time");
  const formTitle = document.getElementById("todo-form-title");
  const submitButton = document.querySelector("#todo-form .primary-button");
  const itemLabel = isAssignment ? "Assignment" : "Personal Task";
  const actionLabel = state.todoEditingId === null ? "Add" : "Save";

  if (assignmentFields) {
    assignmentFields.classList.toggle("hidden", !isAssignment);
  }

  if (todoDateField) {
    todoDateField.classList.toggle("hidden", isAssignment);
  }

  const bounds = getTodoDateBounds();
  if (taskDateInput) {
    taskDateInput.required = !isAssignment;
    taskDateInput.min = bounds.min;
    if (isAssignment) {
      taskDateInput.removeAttribute("max");
    } else {
      taskDateInput.max = bounds.max;
    }
  }
  if (dueDateInput) {
    dueDateInput.required = isAssignment;
    dueDateInput.min = bounds.min;
  }
  if (dueTimeInput) {
    dueTimeInput.required = isAssignment;
  }
  if (formTitle) {
    formTitle.textContent = `${state.todoEditingId === null ? "Add" : "Edit"} ${itemLabel}`;
  }
  if (submitButton) {
    submitButton.textContent = `${actionLabel} ${itemLabel}`;
  }
}

/** Loads an active task into the editor and opens the task tab if needed. */
function startEditTodo(todoId) {
  const item = state.todos.find((entry) => entry.id === todoId);
  if (!item) return;

  const shouldOpenTodoTab = state.activeTab !== "todo";
  state.activeTab = "todo";
  state.todoEditingId = todoId;
  document.getElementById("todo-title").value = item.title;
  document.getElementById("todo-type").value = item.isAssignment ? "assignment" : "task";
  document.getElementById("todo-date").value = item.date;
  document.getElementById("todo-notes").value = item.notes || "";
  document.getElementById("todo-due-date").value = item.dueDate || "";
  document.getElementById("todo-due-time").value = item.dueTime || "";
  document.getElementById("todo-reminder-days").value = item.reminderDays || 3;
  state.todoClassSelection = item.classId ? String(item.classId) : "";
  renderAssignmentClassOptions();
  toggleAssignmentFields();
  document.getElementById("todo-cancel-edit").classList.remove("hidden");
  document.getElementById("todo-delete-button").classList.remove("hidden");
  if (shouldOpenTodoTab) {
    render();
  }
}

/** Clears the task editor and restores its default personal-task add mode. */
function resetTodoForm() {
  const form = document.getElementById("todo-form");
  if (!form) return;

  form.reset();
  document.getElementById("todo-type").value = "task";
  document.getElementById("todo-date").value = formatDateKey(state.todoSelectedDate);
  document.getElementById("todo-reminder-days").value = 3;
  state.todoEditingId = null;
  state.todoClassSelection = "";
  document.getElementById("todo-class-id").value = "";
  toggleAssignmentFields();
  document.getElementById("todo-cancel-edit").classList.add("hidden");
  document.getElementById("todo-delete-button").classList.add("hidden");
}

/**
 * Persists a completion-state change, validates the returned task, and moves it
 * between active and completed client lists only after the server confirms.
 */
async function updateTodoCompletion(todoId, isCompleted) {
  try {
    const response = await fetch(`/api/tasks/${todoId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isCompleted })
    });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Could not update task status.");
    }
    if (!result.task || result.task.id !== todoId || result.task.isCompleted !== isCompleted) {
      throw new Error("The server returned an invalid task status.");
    }

    if (isCompleted) {
      state.todos = state.todos.filter((item) => item.id !== todoId);
      state.completedTodos = [
        ...state.completedTodos.filter((item) => item.id !== todoId),
        toCompletedTodo(result.task)
      ];
    } else {
      state.completedTodos = state.completedTodos.filter((item) => item.id !== todoId);
      state.todos = [
        ...state.todos.filter((item) => item.id !== todoId),
        result.task
      ];
    }

    render();
    setTodoMessage(result.message, "success");
  } catch (error) {
    console.error("Task status update failed:", error);
    renderTodoList();
    setTodoMessage(error.message || "Could not update task status.", "error");
  }
}

/** Marks an active task complete through the shared status-update flow. */
function completeTodo(todoId) {
  updateTodoCompletion(todoId, true);
}

/** Reopens a completed task through the shared status-update flow. */
function markTodoIncomplete(todoId) {
  updateTodoCompletion(todoId, false);
}

/**
 * Deletes an active or completed task, then removes it from both local lists and
 * resets the editor if that task was being edited.
 */
function deleteTodo(todoId) {
  const itemExists = state.todos.some((entry) => entry.id === todoId)
    || state.completedTodos.some((entry) => entry.id === todoId);
  if (!itemExists) return;

  return fetch(`/api/tasks/${todoId}`, { method: "DELETE" })
    .then(async (response) => {
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Could not delete the task.");
      }

      state.todos = state.todos.filter((entry) => entry.id !== todoId);
      state.completedTodos = state.completedTodos.filter((entry) => entry.id !== todoId);
      if (state.todoEditingId === todoId) resetTodoForm();
      render();
      setTodoMessage(result.message, "success");
    })
    .catch((error) => {
      console.error("Task deletion failed:", error);
      renderTodoList();
      setTodoMessage(error.message || "Could not delete the task.", "error");
    });
}

/** Adds a task's optional notes to the supplied task-detail container. */
function appendTodoNotes(container, item) {
  if (!item.notes) return;

  const notes = document.createElement("span");
  notes.className = "todo-item-meta";
  notes.textContent = `Notes: ${item.notes}`;
  container.appendChild(notes);
}

/**
 * Renders active tasks for the chosen day/week or groups completed tasks by
 * completion date, applying the current task-kind filter to active items.
 */
function renderTodoList() {
  applyTodoDateBounds();

  const todoDateInput = document.getElementById("todo-date-picker");
  const todoDate = document.getElementById("todo-date");
  if (todoDateInput) todoDateInput.value = formatDateKey(state.todoSelectedDate);
  if (todoDate) todoDate.value = formatDateKey(state.todoSelectedDate);

  const list = document.getElementById("todo-list");
  const completedList = document.getElementById("completed-todo-list");
  const activePanel = document.getElementById("todo-active-panel");
  const completedPanel = document.getElementById("todo-completed-panel");
  const listHeading = document.getElementById("todo-list-heading");
  if (!list || !completedList || !activePanel || !completedPanel) return;

  if (listHeading) {
    const headingText = state.todoKind === "tasks"
      ? "Task List"
      : state.todoKind === "assignments"
        ? "Assignment List"
        : "Tasks and Assignments";
    listHeading.textContent = headingText;
  }

  advanceOverdueTodos();

  const today = new Date();
  const todayKey = formatDateKey(today);
  const activeTodos = state.todos
    .filter((item) => {
      const compareDate = getTodoDisplayDate(item);
      const matchesKind = state.todoKind === "all" || (state.todoKind === "tasks" && !item.isAssignment) || (state.todoKind === "assignments" && item.isAssignment);
      const isVisible = compareDate >= todayKey && compareDate <= formatDateKey(addDays(today, 7));
      return matchesKind && isVisible;
    })
    .sort((a, b) => new Date(`${getTodoDisplayDate(a)}T00:00:00`) - new Date(`${getTodoDisplayDate(b)}T00:00:00`));

  const completedTodos = [...state.completedTodos].sort(
    (a, b) => new Date(`${b.completedDate}T00:00:00`) - new Date(`${a.completedDate}T00:00:00`)
  );

  list.innerHTML = "";
  completedList.innerHTML = "";

  const rangeStart = new Date(state.todoSelectedDate);
  rangeStart.setHours(0, 0, 0, 0);
  const rangeEnd = new Date(rangeStart);
  rangeEnd.setDate(rangeEnd.getDate() + (state.todoView === "week" ? 6 : 0));

  if (state.todoTab === "completed") {
    activePanel.classList.add("hidden");
    completedPanel.classList.remove("hidden");

    const groups = new Map();
    completedTodos.forEach((item) => {
      if (!groups.has(item.completedDate)) groups.set(item.completedDate, []);
      groups.get(item.completedDate).push(item);
    });

    if (groups.size === 0) {
      completedList.innerHTML = '<div class="todo-date-group"><p class="empty-week">No completed items yet.</p></div>';
      return;
    }

    [...groups.keys()]
      .sort((a, b) => new Date(b) - new Date(a))
      .forEach((dateKey) => {
        const group = document.createElement("div");
        group.className = "todo-date-group";

        const heading = document.createElement("h3");
        heading.textContent = new Date(`${dateKey}T00:00:00`).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric"
        });

        const items = document.createElement("div");
        items.className = "todo-list";

        groups.get(dateKey).forEach((item) => {
          const row = document.createElement("div");
          row.className = "todo-item";

          const text = document.createElement("div");
          text.className = "todo-item-text";
          const title = document.createElement("span");
          title.className = "todo-item-title";
          title.textContent = item.title;

          const completionMeta = document.createElement("span");
          completionMeta.className = "todo-item-meta";
          const originalDueDate = item.isAssignment ? item.dueDate : item.date;
          completionMeta.textContent = `Completed on ${new Date(`${item.completedDate}T00:00:00`).toLocaleDateString()} · Original due ${new Date(`${originalDueDate}T00:00:00`).toLocaleDateString()}${item.className ? ` · ${item.className}` : ""}`;
          text.append(title, completionMeta);
          appendTodoNotes(text, item);

          const actions = document.createElement("div");
          actions.className = "todo-item-actions";
          const reopenButton = document.createElement("button");
          reopenButton.type = "button";
          reopenButton.className = "todo-button";
          reopenButton.textContent = "Mark incomplete";
          reopenButton.addEventListener("click", () => markTodoIncomplete(item.id));

          const deleteButton = document.createElement("button");
          deleteButton.type = "button";
          deleteButton.className = "todo-button";
          deleteButton.textContent = "Delete";
          deleteButton.addEventListener("click", () => deleteTodo(item.id));
          actions.append(reopenButton, deleteButton);

          row.append(text, actions);
          items.appendChild(row);
        });

        group.append(heading, items);
        completedList.appendChild(group);
      });
    return;
  }

  activePanel.classList.remove("hidden");
  completedPanel.classList.add("hidden");

  const viewTodos = activeTodos.filter((todo) => {
    const todoDate = new Date(`${getTodoDisplayDate(todo)}T00:00:00`);
    return todoDate >= rangeStart && todoDate <= rangeEnd;
  });

  if (viewTodos.length === 0) {
    list.innerHTML = '<div class="todo-date-group"><p class="empty-week">No tasks for this selection.</p></div>';
    return;
  }

  const groups = new Map();
  viewTodos.forEach((todo) => {
    const displayDate = getTodoDisplayDate(todo);
    if (!groups.has(displayDate)) groups.set(displayDate, []);
    groups.get(displayDate).push(todo);
  });

  [...groups.keys()].sort().forEach((dateKey) => {
    const group = document.createElement("div");
    group.className = "todo-date-group";

    const heading = document.createElement("h3");
    heading.textContent = new Date(`${dateKey}T00:00:00`).toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric"
    });

    const items = document.createElement("div");
    items.className = "todo-list";

    groups.get(dateKey).forEach((item) => {
      const row = document.createElement("div");
      const isAssignment = !!item.isAssignment;
      const isDueSoon = isAssignment && item.dueDate && Math.ceil((new Date(`${item.dueDate}T00:00:00`) - new Date()) / 86400000) <= 3;
      row.className = `todo-item${isAssignment ? " assignment-item" : ""}${isDueSoon ? " due-soon" : ""}`;

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = false;
      checkbox.addEventListener("change", () => completeTodo(item.id));

      const text = document.createElement("div");
      text.className = "todo-item-text";
      const title = document.createElement("span");
      title.className = "todo-item-title";
      if (isAssignment) {
        const assignmentBadge = document.createElement("span");
        assignmentBadge.className = "todo-item-badge";
        assignmentBadge.textContent = "Assignment";
        title.appendChild(assignmentBadge);
      }
      title.appendChild(document.createTextNode(item.title));
      if (isDueSoon) {
        const dueSoonBadge = document.createElement("span");
        dueSoonBadge.className = "todo-item-due-soon";
        dueSoonBadge.textContent = "Due soon";
        title.appendChild(dueSoonBadge);
      }

      const meta = document.createElement("span");
      meta.className = "todo-item-meta";
      meta.textContent = buildTodoMetaText(item);
      text.append(title, meta);
      appendTodoNotes(text, item);

      const actions = document.createElement("div");
      actions.className = "todo-item-actions";

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "todo-button";
      editButton.textContent = "Edit";
      editButton.addEventListener("click", () => startEditTodo(item.id));

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "todo-button";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener("click", () => deleteTodo(item.id));

      actions.append(editButton, deleteButton);
      row.append(checkbox, text, actions);
      items.appendChild(row);
    });

    group.append(heading, items);
    list.appendChild(group);
  });
}

/**
 * Connects task filters, date/view selectors, and task-form actions to the API.
 * The form validates task versus assignment rules before creating or updating.
 */
function bindTodoControls() {
  const todoViewSelect = document.getElementById("todo-view-select");
  const todoDatePicker = document.getElementById("todo-date-picker");
  const todoKindSelect = document.getElementById("todo-kind-select");
  const todoType = document.getElementById("todo-type");
  const todoClassSelect = document.getElementById("todo-class-id");
  const todoForm = document.getElementById("todo-form");
  const todoCancelEdit = document.getElementById("todo-cancel-edit");
  const todoDeleteButton = document.getElementById("todo-delete-button");

  if (todoType) {
    todoType.addEventListener("change", () => {
      toggleAssignmentFields();
    });
    toggleAssignmentFields();
  }

  if (todoClassSelect) {
    todoClassSelect.addEventListener("change", () => {
      state.todoClassSelection = todoClassSelect.value;
    });
  }

  if (todoKindSelect) {
    todoKindSelect.value = state.todoKind;
    todoKindSelect.addEventListener("change", (event) => {
      state.todoKind = event.target.value;
      renderTodoList();
    });
  }

  if (todoViewSelect) {
    todoViewSelect.value = state.todoView;
    todoViewSelect.addEventListener("change", (event) => {
      state.todoView = event.target.value;
      renderTodoList();
    });
  }

  if (todoDatePicker) {
    applyTodoDateBounds();
    todoDatePicker.value = formatDateKey(state.todoSelectedDate);
    todoDatePicker.addEventListener("change", (event) => {
      const selectedDate = new Date(`${event.target.value}T00:00:00`);
      const bounds = getTodoDateBounds();
      const minDate = new Date(`${bounds.min}T00:00:00`);
      const maxDate = new Date(`${bounds.max}T00:00:00`);

      if (selectedDate < minDate) {
        state.todoSelectedDate = new Date(minDate);
      } else if (selectedDate > maxDate) {
        state.todoSelectedDate = new Date(maxDate);
      } else {
        state.todoSelectedDate = selectedDate;
      }

      document.getElementById("todo-date").value = formatDateKey(state.todoSelectedDate);
      renderTodoList();
    });
  }

  document.querySelectorAll(".todo-subtab").forEach((button) => {
    button.addEventListener("click", () => {
      state.todoTab = button.dataset.todoTab;
      document.querySelectorAll(".todo-subtab").forEach((tab) => {
        tab.classList.toggle("active", tab.dataset.todoTab === state.todoTab);
      });
      renderTodoList();
    });
  });

  if (todoForm) {
    todoForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const title = document.getElementById("todo-title").value.trim();
      const itemType = document.getElementById("todo-type").value;
      const taskDate = document.getElementById("todo-date").value;
      const notes = document.getElementById("todo-notes").value.trim();
      const dueDate = document.getElementById("todo-due-date").value;
      const dueTime = document.getElementById("todo-due-time").value;
      const classId = Number(document.getElementById("todo-class-id").value) || null;
      const reminderDays = Number(document.getElementById("todo-reminder-days").value || 0);
      const isAssignment = itemType === "assignment";
      const entryDate = isAssignment ? dueDate : taskDate;

      if (!title || !entryDate) {
        alert(isAssignment ? "Please add a due date for the assignment." : "Please enter both a task and a date.");
        return;
      }

      const bounds = getTodoDateBounds();
      const today = new Date(`${bounds.min}T00:00:00`);
      const maxDate = new Date(`${bounds.max}T00:00:00`);
      const selectedDate = new Date(`${entryDate}T00:00:00`);

      if (selectedDate < today) {
        alert("The selected date must be today or later.");
        return;
      }

      if (!isAssignment && selectedDate > maxDate) {
        alert("Tasks can only be created for today or up to 7 days in the future.");
        return;
      }

      if (isAssignment) {
        if (!dueDate || !dueTime) {
          alert("Assignments must include both a due date and a due time.");
          return;
        }
      }

      const reminderDate = isAssignment ? getAssignmentReminderDate(dueDate, reminderDays) : null;
      const todoRecord = {
        title,
        notes,
        date: isAssignment ? reminderDate || dueDate : entryDate,
        originalDate: null,
        createdDate: isAssignment ? dueDate : entryDate,
        isAssignment,
        dueDate: isAssignment ? dueDate : "",
        dueTime: isAssignment ? dueTime : "",
        reminderDays: isAssignment ? reminderDays : 0,
        reminderDate,
        classId: isAssignment ? classId : null
      };

      const editingId = state.todoEditingId;
      const submitButton = todoForm.querySelector('button[type="submit"]');
      if (submitButton) submitButton.disabled = true;
      setTodoMessage(editingId ? "Saving changes..." : "Saving task...");

      try {
        const response = await fetch(editingId ? `/api/tasks/${editingId}` : "/api/tasks", {
          method: editingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(getTodoRequestBody(todoRecord))
        });
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Could not save the task.");
        }
        if (!result.task || !Number.isSafeInteger(result.task.id)) {
          throw new Error("The server returned an invalid saved task.");
        }

        if (editingId) {
          state.todos = state.todos.map((item) => item.id === editingId ? result.task : item);
        } else {
          state.todos.push(result.task);
        }

        const displayDate = new Date(`${result.task.date}T00:00:00`);
        state.todoSelectedDate = displayDate;
        const picker = document.getElementById("todo-date-picker");
        if (picker) picker.value = formatDateKey(displayDate);
        const dueField = document.getElementById("todo-date");
        if (dueField) dueField.value = formatDateKey(displayDate);

        resetTodoForm();
        render();
        setTodoMessage(result.message || "Task saved successfully.", "success");
      } catch (error) {
        console.error("Task save failed:", error);
        setTodoMessage(error.message || "Could not save the task.", "error");
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    });
  }

  if (todoDeleteButton) {
    todoDeleteButton.addEventListener("click", () => {
      if (state.todoEditingId !== null) {
        deleteTodo(state.todoEditingId);
      }
    });
  }

  if (todoCancelEdit) {
    todoCancelEdit.addEventListener("click", () => {
      resetTodoForm();
    });
  }
}

/** Sends the logout request and redirects to sign-in only after it succeeds. */
function bindLogoutButton() {
  const logoutButton = document.getElementById("logout-button");
  if (!logoutButton) return;

  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;

    try {
      const response = await fetch("/api/logout", { method: "POST" });
      const result = await response.json();

      if (!response.ok) {
        alert(result.message || "Could not log out. Please try again.");
        return;
      }

      window.location.replace("/login.html");
    } catch (error) {
      console.error("Logout request failed:", error);
      alert("Could not connect to LifeSync. Please try again.");
    } finally {
      logoutButton.disabled = false;
    }
  });
}

/** Displays status or error feedback next to the semester form. */
function setSemesterMessage(text, status = "") {
  const message = document.getElementById("semester-form-message");
  if (!message) return;

  message.textContent = text;
  message.className = status ? `auth-message ${status}` : "auth-message";
}

/** Formats a YYYY-MM-DD semester date without parsing it as a UTC timestamp. */
function formatSemesterDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(new Date(year, month - 1, day));
}

/**
 * Renders semester records with selection, editing, and deletion controls.
 * Selecting a semester also makes it the default semester for new classes.
 */
function renderSemesters() {
  const list = document.getElementById("semester-list");
  if (!list) return;

  renderClassSemesterOptions();
  list.replaceChildren();

  if (state.semesters.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "empty-week";
    emptyMessage.textContent = "No semesters yet. Add one using the form above.";
    list.appendChild(emptyMessage);
    return;
  }

  state.semesters.forEach((semester) => {
    const isSelected = semester.id === state.selectedSemesterId;
    const item = document.createElement("article");
    item.className = `todo-item semester-item${isSelected ? " selected" : ""}`;
    item.setAttribute("role", "listitem");

    const details = document.createElement("div");
    details.className = "todo-item-text";

    const name = document.createElement("span");
    name.className = "todo-item-title";
    name.textContent = semester.name;

    const dates = document.createElement("span");
    dates.className = "todo-item-meta";
    dates.textContent = `${formatSemesterDate(semester.startDate)} - ${formatSemesterDate(semester.endDate)}`;
    details.append(name, dates);

    const actions = document.createElement("div");
    actions.className = "todo-item-actions";

    const selectButton = document.createElement("button");
    selectButton.type = "button";
    selectButton.className = "todo-button";
    selectButton.textContent = isSelected ? "Selected" : "Select";
    selectButton.disabled = isSelected;
    selectButton.setAttribute("aria-pressed", String(isSelected));
    selectButton.setAttribute("aria-label", isSelected ? `${semester.name} is selected` : `Select ${semester.name}`);
    selectButton.addEventListener("click", () => {
      state.selectedSemesterId = semester.id;
      state.classFormSemesterId = semester.id;
      renderSemesters();
      setSemesterMessage(`${semester.name} selected.`, "success");
    });

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "todo-button";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => startEditSemester(semester));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "todo-button";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteSemester(semester));

    actions.append(selectButton, editButton, deleteButton);
    item.append(details, actions);
    list.appendChild(item);
  });
}

/**
 * Rebuilds the class form's semester choices and disables submission when no
 * valid semester is selected.
 */
function renderClassSemesterOptions() {
  const select = document.getElementById("class-semester");
  const submitButton = document.getElementById("class-submit-button");
  if (!select || !submitButton) return;

  select.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.disabled = true;
  placeholder.textContent = state.semesters.length
    ? "Select a semester"
    : "Create a semester first";
  select.appendChild(placeholder);

  state.semesters.forEach((semester) => {
    const option = document.createElement("option");
    option.value = String(semester.id);
    option.textContent = semester.name;
    select.appendChild(option);
  });

  const selectedSemesterExists = state.semesters.some(
    (semester) => semester.id === state.classFormSemesterId
  );
  const defaultSemesterId = selectedSemesterExists
    ? state.classFormSemesterId
    : state.selectedSemesterId;
  const defaultSemesterExists = state.semesters.some(
    (semester) => semester.id === defaultSemesterId
  );

  if (defaultSemesterExists) {
    select.value = String(defaultSemesterId);
    state.classFormSemesterId = defaultSemesterId;
  } else {
    select.value = "";
    state.classFormSemesterId = null;
  }

  submitButton.disabled = !select.value;
}

/** Loads semesters, chooses a valid default selection, and refreshes the list. */
async function loadSemesters() {
  const response = await fetch("/api/semesters");
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Could not load semesters.");
  }
  if (!Array.isArray(result.semesters)) {
    throw new Error("The server returned an invalid semester list.");
  }

  state.semesters = result.semesters;
  if (!state.semesters.some((semester) => semester.id === state.selectedSemesterId)) {
    state.selectedSemesterId = state.semesters.length ? state.semesters[0].id : null;
  }
  renderSemesters();
}

/** Loads class records and clears any prior class-loading error on success. */
async function loadClasses() {
  const response = await fetch("/api/classes");
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Could not load classes.");
  }
  if (!Array.isArray(result.classes)) {
    throw new Error("The server returned an invalid class list.");
  }

  state.classes = result.classes;
  state.classLoadError = null;
}

/**
 * Renders class schedules and their semester/location details, or the relevant
 * empty/error state when records cannot be displayed.
 */
function renderClasses() {
  const list = document.getElementById("class-list");
  if (!list) return;

  list.replaceChildren();

  if (state.classLoadError) {
    const errorMessage = document.createElement("p");
    errorMessage.className = "auth-message error";
    errorMessage.textContent = state.classLoadError;
    list.appendChild(errorMessage);
    return;
  }

  if (state.classes.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "empty-week";
    emptyMessage.textContent = "No saved classes yet. Add one using the form above.";
    list.appendChild(emptyMessage);
    return;
  }

  state.classes.forEach((classRecord) => {
    const item = document.createElement("article");
    item.className = "todo-item class-item";
    item.setAttribute("role", "listitem");

    const details = document.createElement("div");
    details.className = "todo-item-text";

    const name = document.createElement("span");
    name.className = "todo-item-title";
    name.textContent = classRecord.name;

    const schedule = document.createElement("span");
    schedule.className = "todo-item-meta";
    schedule.textContent = `${classRecord.meetingDays.join(", ")} · ${formatTime(classRecord.startTime)} - ${formatTime(classRecord.endTime)}`;

    const semester = state.semesters.find((entry) => entry.id === classRecord.semesterId);
    const semesterDetails = document.createElement("span");
    semesterDetails.className = "todo-item-meta";
    semesterDetails.textContent = semester
      ? `${semester.name} · ${formatSemesterDate(semester.startDate)} - ${formatSemesterDate(semester.endDate)}`
      : "No semester assigned";

    const location = document.createElement("span");
    location.className = "todo-item-meta";
    location.textContent = `Location: ${classRecord.location}`;
    details.append(name, schedule, semesterDetails, location);

    const actions = document.createElement("div");
    actions.className = "todo-item-actions";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "todo-button";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => startEditClass(classRecord));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "todo-button";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteClass(classRecord));

    actions.append(editButton, deleteButton);
    item.append(details, actions);
    list.appendChild(item);
  });
}

/** Displays status or error feedback next to the class form. */
function setClassMessage(text, status = "") {
  const message = document.getElementById("class-form-message");
  if (!message) return;

  message.textContent = text;
  message.className = status ? `auth-message ${status}` : "auth-message";
}

/** Clears the class editor and restores its add-mode controls and semester choice. */
function resetClassForm() {
  const form = document.getElementById("class-form");
  if (!form) return;

  form.reset();
  state.editingClassId = null;
  document.getElementById("class-form-title").textContent = "Add a Class";
  document.getElementById("class-submit-button").textContent = "Add Class";
  document.getElementById("class-cancel-edit").classList.add("hidden");
  renderClassSemesterOptions();
}

/** Loads a class record and its selected meeting days into the class editor. */
function startEditClass(classRecord) {
  state.editingClassId = classRecord.id;
  state.classFormSemesterId = classRecord.semesterId || state.selectedSemesterId;
  renderClassSemesterOptions();

  document.getElementById("class-name").value = classRecord.name;
  document.getElementById("class-start-time").value = classRecord.startTime;
  document.getElementById("class-end-time").value = classRecord.endTime;
  document.getElementById("class-location").value = classRecord.location;
  document.querySelectorAll('#class-form input[name="meetingDays"]').forEach((input) => {
    input.checked = classRecord.meetingDays.includes(input.value);
  });
  document.getElementById("class-form-title").textContent = "Edit Class";
  document.getElementById("class-submit-button").textContent = "Save Changes";
  document.getElementById("class-cancel-edit").classList.remove("hidden");
  setClassMessage("");
  document.getElementById("class-name").focus();
}

/**
 * Deletes a class after confirmation, removes its calendar entries, and clears
 * class references from assignments that previously used it.
 */
async function deleteClass(classRecord) {
  if (!window.confirm(`Delete "${classRecord.name}"?`)) return;

  try {
    const response = await fetch(`/api/classes/${classRecord.id}`, { method: "DELETE" });
    const result = await response.json();

    if (!response.ok) {
      setClassMessage(result.message || "Could not delete the class.", "error");
      return;
    }

    state.classes = state.classes.filter((item) => item.id !== classRecord.id);
    state.todos = state.todos.map((item) => item.classId === classRecord.id
      ? { ...item, classId: null, className: "" }
      : item);
    state.completedTodos = state.completedTodos.map((item) => item.classId === classRecord.id
      ? { ...item, classId: null, className: "" }
      : item);
    if (state.todoClassSelection === String(classRecord.id)) {
      state.todoClassSelection = "";
    }
    state.classLoadError = null;
    if (state.editingClassId === classRecord.id) {
      resetClassForm();
    }
    render();
    setClassMessage(result.message, "success");
  } catch (error) {
    console.error("Class deletion failed:", error);
    setClassMessage("Could not connect to LifeSync. Please try again.", "error");
  }
}

/** Clears the semester editor and restores its create-mode labels and controls. */
function resetSemesterForm() {
  const form = document.getElementById("semester-form");
  if (!form) return;

  form.reset();
  state.editingSemesterId = null;
  document.getElementById("semester-form-title").textContent = "Create a Semester";
  document.getElementById("semester-submit-button").textContent = "Save Semester";
  document.getElementById("semester-cancel-edit").classList.add("hidden");
}

/** Loads a semester's name and date range into the semester editor. */
function startEditSemester(semester) {
  state.editingSemesterId = semester.id;
  document.getElementById("semester-name").value = semester.name;
  document.getElementById("semester-start-date").value = semester.startDate;
  document.getElementById("semester-end-date").value = semester.endDate;
  document.getElementById("semester-form-title").textContent = "Edit Semester";
  document.getElementById("semester-submit-button").textContent = "Update Semester";
  document.getElementById("semester-cancel-edit").classList.remove("hidden");
  setSemesterMessage("", "");
  document.getElementById("semester-name").focus();
}

/**
 * Deletes a semester after confirmation, detaches its classes, and chooses a
 * remaining semester as the current default when possible.
 */
async function deleteSemester(semester) {
  if (!window.confirm(`Delete "${semester.name}"?`)) return;

  try {
    const response = await fetch(`/api/semesters/${semester.id}`, { method: "DELETE" });
    const result = await response.json();

    if (!response.ok) {
      setSemesterMessage(result.message || "Could not delete the semester.", "error");
      return;
    }

    state.semesters = state.semesters.filter((item) => item.id !== semester.id);
    state.classes = state.classes.map((item) =>
      item.semesterId === semester.id
        ? { ...item, semesterId: null, semesterStartDate: null, semesterEndDate: null }
        : item
    );
    if (state.selectedSemesterId === semester.id) {
      state.selectedSemesterId = state.semesters.length ? state.semesters[0].id : null;
    }
    if (state.classFormSemesterId === semester.id) {
      state.classFormSemesterId = state.selectedSemesterId;
    }
    if (state.editingSemesterId === semester.id) {
      resetSemesterForm();
    }
    renderSemesters();
    render();
    setSemesterMessage(result.message, "success");
  } catch (error) {
    console.error("Semester deletion failed:", error);
    setSemesterMessage("Could not connect to LifeSync. Please try again.", "error");
  }
}

/**
 * Handles semester creation and editing, then synchronizes class semester dates
 * and selected defaults with the saved server response.
 */
function bindSemesterForm() {
  const form = document.getElementById("semester-form");
  const message = document.getElementById("semester-form-message");
  if (!form || !message) return;

  const submitButton = document.getElementById("semester-submit-button");
  const cancelButton = document.getElementById("semester-cancel-edit");
  if (!submitButton || !cancelButton) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submitButton.disabled = true;
    setSemesterMessage(state.editingSemesterId === null ? "Saving semester..." : "Updating semester.");

    const semester = {
      name: document.getElementById("semester-name").value,
      startDate: document.getElementById("semester-start-date").value,
      endDate: document.getElementById("semester-end-date").value
    };
    const editingId = state.editingSemesterId;

    try {
      const response = await fetch(
        editingId === null ? "/api/semesters" : `/api/semesters/${editingId}`,
        {
          method: editingId === null ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(semester)
        }
      );
      const result = await response.json();

      if (!response.ok) {
        setSemesterMessage(result.message || "Could not save the semester.", "error");
        return;
      }

      if (editingId === null) {
        state.semesters.push(result.semester);
      } else {
        state.semesters = state.semesters.map((item) =>
          item.id === editingId ? result.semester : item
        );
        state.classes = state.classes.map((classRecord) =>
          classRecord.semesterId === editingId
            ? {
                ...classRecord,
                semesterStartDate: result.semester.startDate,
                semesterEndDate: result.semester.endDate
              }
            : classRecord
        );
      }
      state.semesters.sort((first, second) =>
        first.startDate.localeCompare(second.startDate) || first.id - second.id
      );
      state.selectedSemesterId = result.semester.id;
      if (state.classFormSemesterId === null || editingId === null) {
        state.classFormSemesterId = result.semester.id;
      }
      resetSemesterForm();
      renderSemesters();
      render();
      setSemesterMessage(result.message, "success");
    } catch (error) {
      console.error("Semester save failed:", error);
      setSemesterMessage("Could not connect to LifeSync. Please try again.", "error");
    } finally {
      submitButton.disabled = false;
    }
  });

  cancelButton.addEventListener("click", () => {
    resetSemesterForm();
    setSemesterMessage("", "");
  });
}

/**
 * Handles class creation and editing, keeping related task class names and
 * semester selections synchronized after a successful save.
 */
function bindClassForm() {
  const form = document.getElementById("class-form");
  const submitButton = document.getElementById("class-submit-button");
  const cancelButton = document.getElementById("class-cancel-edit");
  const semesterSelect = document.getElementById("class-semester");
  if (!form || !submitButton || !cancelButton || !semesterSelect) return;

  semesterSelect.addEventListener("change", () => {
    state.classFormSemesterId = Number(semesterSelect.value) || null;
    submitButton.disabled = !state.classFormSemesterId;
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submitButton.disabled = true;
    setClassMessage(state.editingClassId === null ? "Saving class..." : "Updating class.");

    const classDetails = {
      name: document.getElementById("class-name").value,
      semesterId: Number(semesterSelect.value),
      meetingDays: Array.from(form.querySelectorAll('input[name="meetingDays"]:checked'))
        .map((day) => day.value),
      startTime: document.getElementById("class-start-time").value,
      endTime: document.getElementById("class-end-time").value,
      location: document.getElementById("class-location").value
    };
    const editingId = state.editingClassId;

    try {
      const response = await fetch(
        editingId === null ? "/api/classes" : `/api/classes/${editingId}`,
        {
          method: editingId === null ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(classDetails)
        }
      );
      const result = await response.json();

      if (!response.ok) {
        setClassMessage(result.message || "Could not save the class.", "error");
        return;
      }

      if (editingId === null) {
        state.classes.push(result.class);
      } else {
        state.classes = state.classes.map((classRecord) =>
          classRecord.id === editingId ? result.class : classRecord
        );
        state.todos = state.todos.map((item) => item.classId === editingId
          ? { ...item, className: result.class.name }
          : item);
        state.completedTodos = state.completedTodos.map((item) => item.classId === editingId
          ? { ...item, className: result.class.name }
          : item);
      }
      state.classLoadError = null;
      resetClassForm();
      render();
      setClassMessage(result.message, "success");
    } catch (error) {
      console.error("Class save failed:", error);
      setClassMessage("Could not connect to LifeSync. Please try again.", "error");
    } finally {
      submitButton.disabled = !semesterSelect.value;
    }
  });

  cancelButton.addEventListener("click", () => {
    resetClassForm();
    setClassMessage("");
  });
}

/**
 * Initializes default selections, binds UI controls, and starts loading each
 * server-backed feature. Each loader reports its own failure to the relevant UI.
 */
function init() {
  state.selectedCategories = new Set(getAllCategories().map((option) => option.value));
  state.todoSelectedDate = new Date();
  setSelectedDate(new Date());
  state.weekStart = getStartOfWeek(new Date());
  renderCurrentDateLabel();
  bindTabs();
  bindLogoutButton();
  bindSemesterForm();
  bindClassForm();
  bindCalendarControls();
  const eventSubmit = document.querySelector('#event-form button[type="submit"]');
  if (eventSubmit) eventSubmit.disabled = true;
  loadCalendar().then(() => {
    bindEventForm();
    render();
    if (eventSubmit) eventSubmit.disabled = false;
  }).catch(error => { console.error(error); alert("Could not load calendar events. Please refresh."); });
  bindWeekPicker();
  bindTodoControls();
  render();
  setTodoMessage("Loading tasks...");
  loadTodos().then(() => {
    advanceOverdueTodos();
    render();
    setTodoMessage("");
  }).catch((error) => {
    console.error("Task loading failed:", error);
    setTodoMessage("Could not load tasks. Please refresh and try again.", "error");
  });
  loadSemesters().then(async () => {
    try {
      await loadClasses();
    } catch (error) {
      console.error("Class loading failed:", error);
      state.classLoadError = "Could not load classes. Please refresh and try again.";
      setClassMessage(state.classLoadError, "error");
    }
    render();
  }).catch((error) => {
    console.error("Semester loading failed:", error);
    state.classLoadError = "Could not load classes because semester data is unavailable.";
    const list = document.getElementById("semester-list");
    if (list) {
      list.textContent = "Could not load semesters. Please refresh and try again.";
    }
    setSemesterMessage("Could not load semesters. Please refresh and try again.", "error");
    renderClasses();
  });
}

init();
