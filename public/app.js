const tokenInput = document.querySelector("#access-token");
const connectButton = document.querySelector("#connect-button");
const submitButton = document.querySelector("#submit-button");
const refreshButton = document.querySelector("#refresh-button");
const promptInput = document.querySelector("#prompt");
const taskList = document.querySelector("#task-list");
const message = document.querySelector("#form-message");
const commandOutput = document.querySelector("#command-output");
let accessToken = sessionStorage.getItem("accessToken") || "";
let refreshTimer;

tokenInput.value = accessToken;
document.querySelector("#prompt").addEventListener("input", () => {
  document.querySelector("#prompt-count").textContent = `${promptInput.value.length} / 10000`;
});

function setConnected(connected) {
  document.querySelector("#connection-dot").classList.toggle("online", connected);
  document.querySelector("#connection-label").textContent = connected ? "เชื่อมต่อแล้ว" : "ยังไม่เชื่อมต่อ";
  submitButton.disabled = !connected || !promptInput.value.trim();
  refreshButton.disabled = !connected;
  document.querySelectorAll(".command-button").forEach((button) => { button.disabled = !connected; });
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...options.headers
    }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

async function connect() {
  accessToken = tokenInput.value.trim();
  if (!accessToken) {
    message.textContent = "กรุณาใส่ access token";
    return;
  }
  try {
    await api("/api/tasks");
    sessionStorage.setItem("accessToken", accessToken);
    setConnected(true);
    message.textContent = "";
    await Promise.all([loadTasks(), loadCommands()]);
    clearInterval(refreshTimer);
    refreshTimer = setInterval(loadTasks, 2500);
  } catch (error) {
    sessionStorage.removeItem("accessToken");
    setConnected(false);
    message.textContent = error.message;
  }
}

function renderTask(task) {
  const card = document.createElement("article");
  card.className = "task-card";
  const title = document.createElement("div");
  title.className = "task-title";
  const heading = document.createElement("h3");
  heading.textContent = task.summary || `งาน ${task.id.slice(0, 8)}`;
  const badge = document.createElement("span");
  badge.className = `badge ${task.status}`;
  badge.textContent = task.phase || task.status;
  title.append(heading, badge);
  card.append(title);
  if (task.appType) {
    const type = document.createElement("p");
    type.className = "meta";
    type.textContent = `รูปแบบ: ${task.appType} · ${task.appTypeReason}`;
    card.append(type);
  }
  if (task.plan?.length) {
    const list = document.createElement("ol");
    list.className = "plan";
    for (const step of task.plan) {
      const item = document.createElement("li");
      item.textContent = step;
      list.append(item);
    }
    card.append(list);
  }
  if (task.files?.length) {
    const files = document.createElement("p");
    files.className = "meta";
    files.textContent = `ไฟล์: ${task.files.join(", ")}`;
    card.append(files);
  }
  if (task.result?.notice) {
    const notice = document.createElement("p");
    notice.className = "notice";
    notice.textContent = task.result.notice;
    card.append(notice);
  }
  if (task.error) {
    const error = document.createElement("p");
    error.className = "error";
    error.textContent = task.error;
    card.append(error);
  }
  const time = document.createElement("time");
  time.className = "meta";
  time.dateTime = task.updatedAt;
  time.textContent = new Date(task.updatedAt).toLocaleString();
  card.append(time);
  return card;
}

async function loadTasks() {
  try {
    const { tasks } = await api("/api/tasks");
    taskList.replaceChildren(...(tasks.length ? tasks.map(renderTask) : [Object.assign(document.createElement("p"), { className: "empty", textContent: "ยังไม่มีงาน" })]));
    setConnected(true);
  } catch (error) {
    setConnected(false);
    taskList.replaceChildren(Object.assign(document.createElement("p"), { className: "error", textContent: error.message }));
  }
}

async function loadCommands() {
  const { commands } = await api("/api/commands");
  const list = document.querySelector("#command-list");
  list.replaceChildren(...commands.map((command) => {
    const button = document.createElement("button");
    button.className = "button command-button";
    button.type = "button";
    button.textContent = `▶ ${command.label}`;
    button.disabled = false;
    button.addEventListener("click", () => runCommand(command));
    return button;
  }));
}

async function runCommand(command) {
  if (!window.confirm(`ยืนยันให้รัน "${command.label}" ใน workspace หรือไม่? คำสั่งอาจเรียกโค้ดของโปรเจกต์ได้`)) return;
  commandOutput.hidden = false;
  commandOutput.textContent = `กำลังรัน ${command.label}…`;
  try {
    const { result } = await api(`/api/commands/${encodeURIComponent(command.id)}/run`, {
      method: "POST",
      body: JSON.stringify({ confirm: true })
    });
    commandOutput.textContent = `${result.command} — ${result.ok ? "สำเร็จ" : `ไม่ผ่าน (exit ${result.exitCode})`}\n\n${result.stdout}\n${result.stderr}`;
  } catch (error) {
    commandOutput.textContent = error.message;
  }
}

connectButton.addEventListener("click", connect);
tokenInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") connect();
});
promptInput.addEventListener("input", () => {
  submitButton.disabled = !accessToken || !promptInput.value.trim();
});
submitButton.addEventListener("click", async () => {
  submitButton.disabled = true;
  message.textContent = "กำลังส่งงาน…";
  try {
    const { task } = await api("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        prompt: promptInput.value,
        appType: document.querySelector("#app-type").value
      })
    });
    promptInput.value = "";
    document.querySelector("#prompt-count").textContent = "0 / 10000";
    message.textContent = `รับงานแล้ว: ${task.id}`;
    await loadTasks();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    submitButton.disabled = !accessToken || !promptInput.value.trim();
  }
});
refreshButton.addEventListener("click", loadTasks);

setConnected(false);
if (accessToken) connect();
