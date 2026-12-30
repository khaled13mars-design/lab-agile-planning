const STORAGE_KEY = "taskforge.tasks.v1";
const $ = (selector) => document.querySelector(selector);
const statusNames = { todo: "To do", progress: "In progress", done: "Done" };
let tasks = loadTasks();
let editingId = null;

function loadTasks() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}
function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}
function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function dateLabel(date) {
  if (!date) return "";
  const parsed = new Date(date + "T00:00:00");
  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
function isOverdue(date, status) {
  return date && status !== "done" && date < new Date().toISOString().slice(0, 10);
}
function render() {
  const query = $("#searchInput").value.trim().toLowerCase();
  const priority = $("#priorityFilter").value;
  const visible = tasks.filter(task => {
    const matchesText = (task.title + " " + (task.description || "")).toLowerCase().includes(query);
    return matchesText && (priority === "all" || task.priority === priority);
  });
  ["todo", "progress", "done"].forEach(status => {
    const list = $("#" + status + "List");
    const columnTasks = visible.filter(task => task.status === status);
    $("#" + (status === "todo" ? "todoCount" : status === "progress" ? "progressColumnCount" : "doneColumnCount")).textContent = columnTasks.length;
    list.innerHTML = columnTasks.length ? columnTasks.map(taskCard).join("") : '<div class="empty-state">Nothing here yet.</div>';
  });
  const total = tasks.length;
  const done = tasks.filter(task => task.status === "done").length;
  const progress = tasks.filter(task => task.status === "progress").length;
  const rate = total ? Math.round(done / total * 100) : 0;
  $("#totalCount").textContent = total;
  $("#progressCount").textContent = progress;
  $("#doneCount").textContent = done;
  $("#completionRate").textContent = rate + "%";
  $("#completionBar").style.width = rate + "%";
}
function taskCard(task) {
  const due = task.due ? '<span class="due-date ' + (isOverdue(task.due, task.status) ? "overdue" : "") + '">' + (isOverdue(task.due, task.status) ? "Overdue · " : "Due ") + dateLabel(task.due) + '</span>' : "";
  const next = task.status === "todo" ? "progress" : task.status === "progress" ? "done" : "todo";
  const action = task.status === "done" ? "Reopen" : task.status === "progress" ? "Complete" : "Start";
  return '<article class="task-card" data-id="' + task.id + '"><h4>' + escapeHTML(task.title) + '</h4>' +
    (task.description ? '<p>' + escapeHTML(task.description) + '</p>' : "") +
    '<div class="task-meta"><span class="priority ' + task.priority + '">' + escapeHTML(task.priority) + '</span>' + due + '</div>' +
    '<div class="card-actions"><button data-action="move" data-status="' + next + '">' + action + ' →</button><button data-action="edit">Edit</button><button class="delete-task" data-action="delete">Delete</button></div></article>';
}
function openDialog(task = null, defaultStatus = "todo") {
  editingId = task ? task.id : null;
  $("#dialogTitle").textContent = task ? "Edit task" : "Create a task";
  $("#taskTitle").value = task?.title || "";
  $("#taskDescription").value = task?.description || "";
  $("#taskPriority").value = task?.priority || "medium";
  $("#taskDue").value = task?.due || "";
  $("#taskStatus").value = task?.status || defaultStatus;
  $("#taskDialog").showModal();
  $("#taskTitle").focus();
}
function closeDialog() {
  $("#taskDialog").close();
  $("#taskForm").reset();
  editingId = null;
}
function handleSubmit(event) {
  event.preventDefault();
  const title = $("#taskTitle").value.trim();
  if (!title) return;
  const data = {
    title,
    description: $("#taskDescription").value.trim(),
    priority: $("#taskPriority").value,
    due: $("#taskDue").value,
    status: $("#taskStatus").value
  };
  if (editingId) {
    tasks = tasks.map(task => task.id === editingId ? { ...task, ...data, updatedAt: new Date().toISOString() } : task);
  } else {
    tasks.unshift({ id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())), ...data, createdAt: new Date().toISOString() });
  }
  saveTasks();
  closeDialog();
  render();
}

$("#taskForm").addEventListener("submit", handleSubmit);
$("#addTaskTop").addEventListener("click", () => openDialog());
$("#closeDialog").addEventListener("click", closeDialog);
$("#cancelDialog").addEventListener("click", closeDialog);
$("#searchInput").addEventListener("input", render);
$("#priorityFilter").addEventListener("change", render);
document.querySelectorAll("[data-add]").forEach(button => button.addEventListener("click", () => openDialog(null, button.dataset.add)));

document.querySelector(".kanban-board").addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const card = button.closest(".task-card");
  const task = tasks.find(item => item.id === card.dataset.id);
  if (!task) return;
  if (button.dataset.action === "edit") openDialog(task);
  if (button.dataset.action === "move") {
    task.status = button.dataset.status;
    saveTasks();
    render();
  }
  if (button.dataset.action === "delete" && confirm("Delete this task?")) {
    tasks = tasks.filter(item => item.id !== task.id);
    saveTasks();
    render();
  }
});

$("#themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  const dark = document.body.classList.contains("dark");
  localStorage.setItem("taskforge.theme", dark ? "dark" : "light");
  $("#themeToggle").textContent = dark ? "☀" : "☾";
});
if (localStorage.getItem("taskforge.theme") === "dark") {
  document.body.classList.add("dark");
  $("#themeToggle").textContent = "☀";
}
$("#todayLabel").textContent = new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
render();
