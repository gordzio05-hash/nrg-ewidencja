
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  DAILY_TARGET_MINUTES
} from "./config.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = id => document.getElementById(id);

let user = null;
let profile = null;
let people = [];
let entries = [];

const today = new Date().toLocaleDateString("en-CA");
$("date").value = today;
$("month").value = today.slice(0, 7);

function mins(e) {
  if (!e.start || !e.end) return 0;

  let a = Number(e.start.slice(0, 2)) * 60 +
          Number(e.start.slice(3, 5));

  let b = Number(e.end.slice(0, 2)) * 60 +
          Number(e.end.slice(3, 5));

  if (b <= a) b += 1440;

  return Math.max(0, b - a - Number(e.break_minutes || 0));
}

function dur(n) {
  return `${Math.floor(n / 60)} h ${n % 60} min`;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function note(message, error = false) {
  $("loginMsg").textContent = message;
  $("loginMsg").className = error ? "hint error" : "hint";
}

async function login() {
  const email = $("email").value.trim();
  const password = $("password").value;

  if (!email || !password) {
    note("Wpisz e-mail i hasło.", true);
    return;
  }

  $("loginBtn").disabled = true;
  note("Logowanie...");

  try {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    await loadApp();
  } catch (e) {
    note("Błąd logowania: " + e.message, true);
  } finally {
    $("loginBtn").disabled = false;
  }
}

async function resetPassword() {
  const email = $("email").value.trim();

  if (!email) {
    note("Wpisz adres e-mail.", true);
    return;
  }

  note("Wysyłanie linku...");

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin
  });

  if (error) {
    note("Błąd: " + error.message, true);
  } else {
    note("Jeśli konto istnieje, wysłaliśmy link do zmiany hasła.");
  }
}

async function logout() {
  await supabase.auth.signOut();
  location.reload();
}

async function loadApp() {
  try {
    const { data: { user: currentUser } } =
      await supabase.auth.getUser();

    if (!currentUser) return;

    user = currentUser;

    const { data: p, error } = await supabase
      .from("profiles")
      .select("id,full_name,role,active")
      .eq("id", user.id)
      .single();

    if (error) throw error;

    if (!p || !p.active) {
      await supabase.auth.signOut();
      note("Brak aktywnego profilu.", true);
      return;
    }

    profile = p;

    $("login").classList.add("hidden");
    $("app").classList.remove("hidden");
    $("logout").classList.remove("hidden");

    $("who").textContent =
      `${p.full_name} · ${p.role === "manager" ? "Kierownik" : "Pracownik"}`;

    document.querySelectorAll(".manager-only").forEach(el => {
      el.classList.toggle("hidden", p.role !== "manager");
    });

    if (p.role === "manager") {
      const { data, error: peopleError } = await supabase
        .from("profiles")
        .select("id,full_name")
        .eq("active", true)
        .order("full_name");

      if (peopleError) throw peopleError;

      people = data || [];

      $("worker").innerHTML = people.map(person =>
        `<option value="${person.id}">${esc(person.full_name)}</option>`
      ).join("");

      $("workerCount").textContent = people.length;
    }

    await render();

  } catch (e) {
    note("Błąd pobierania profilu: " + e.message, true);
  }
}

async function fetchEntries() {
  let query = supabase
    .from("work_entries")
    .select(`
      id,
      employee_id,
      work_date,
      start_time,
      end_time,
      break_minutes,
      project,
      status,
      profiles!work_entries_employee_id_fkey(full_name)
    `)
    .order("work_date", { ascending: false });

  const { data, error } = await query;

  if (error) throw error;

  return data || [];
}

async function render() {
  try {
    entries = await fetchEntries();

    const month = $("month").value;
    const monthly = entries.filter(e =>
      e.work_date.startsWith(month)
    );

    $("workerCount").textContent =
      profile.role === "manager" ? people.length : 1;

    $("entryCount").textContent = monthly.length;

    $("pendingCount").textContent =
      monthly.filter(e => e.status === "pending").length;

    const total = monthly.reduce((sum, e) =>
      sum + mins({
        start: e.start_time,
        end: e.end_time,
        break_minutes: e.break_minutes
      }), 0);

    $("hoursCount").textContent =
      (total / 60).toFixed(1) + " h";

    renderEntries();
    renderReport();
    renderWorkers();

  } catch (e) {
    alert("Błąd pobierania danych: " + e.message);
  }
}

function renderEntries() {
  const filter = $("statusFilter").value;

  const list = entries.filter(e =>
    filter === "all" || e.status === filter
  );

  $("entryList").innerHTML = list.map(e => {
    const total = mins({
      start: e.start_time,
      end: e.end_time,
      break_minutes: e.break_minutes
    });

    return `
      <article class="entry">
        <div class="row">
          <b>${esc(e.profiles?.full_name || "Pracownik")}</b>
          <span class="pill ${e.status === "approved" ? "done" : ""}">
            ${e.status === "approved" ? "Zatwierdzone" : "Oczekuje"}
          </span>
        </div>

        <small>${esc(e.work_date)} · ${esc(e.project || "")}</small>

        <div class="row">
          <span>
            ${esc(e.start_time.slice(0, 5))}–
            ${esc(e.end_time.slice(0, 5))}
            · przerwa ${e.break_minutes} min
          </span>
          <b>${dur(total)}</b>
        </div>

        ${
          profile.role === "manager" && e.status === "pending"
            ? `<div class="actions">
                 <button class="ok" data-approve="${e.id}">
                   Zatwierdź
                 </button>
               </div>`
            : ""
        }
      </article>
    `;
  }).join("") || "<small>Brak wpisów.</small>";
}

function renderReport() {
  const month = $("month").value;
  const monthly = entries.filter(e =>
    e.work_date.startsWith(month)
  );

  const groups = {};

  for (const e of monthly) {
    const name = e.profiles?.full_name || "Pracownik";

    groups[name] = (groups[name] || 0) + mins({
      start: e.start_time,
      end: e.end_time,
      break_minutes: e.break_minutes
    });
  }

  const total = monthly.reduce((sum, e) =>
    sum + mins({
      start: e.start_time,
      end: e.end_time,
      break_minutes: e.break_minutes
    }), 0);

  $("reportBody").innerHTML = `
    <div class="card" style="margin:12px 0">
      <small>Łączny czas</small>
      <div class="big">${dur(total)}</div>
      <small>
        ${monthly.filter(e => e.status === "approved").length}
        zatwierdzonych ·
        ${monthly.filter(e => e.status === "pending").length}
        oczekujących
      </small>
    </div>
  ` + Object.entries(groups).map(([name, value]) => `
    <div class="row" style="padding:10px 0;border-bottom:1px solid #edf0f2">
      <span>${esc(name)}</span>
      <b>${dur(value)}</b>
    </div>
  `).join("");
}

function renderWorkers() {
  $("workerList").innerHTML = people.map(p => `
    <div class="entry row">
      <b>${esc(p.full_name)}</b>
    </div>
  `).join("") || "<small>Brak pracowników.</small>";
}

function preview() {
  const total = mins({
    start: $("start").value,
    end: $("end").value,
    break_minutes: $("br").value
  });

  $("preview").textContent = dur(total);

  $("overtime").textContent =
    `Nadgodziny ponad normę ${DAILY_TARGET_MINUTES / 60} h: ` +
    dur(Math.max(0, total - DAILY_TARGET_MINUTES)) +
    " (orientacyjnie)";
}

async function addEntry() {
  const entry = {
    employee_id: profile.role === "manager"
      ? $("worker").value
      : user.id,

    work_date: $("date").value,
    start_time: $("start").value,
    end_time: $("end").value,
    break_minutes: Number($("br").value),
    project: $("project").value.trim(),
    status: "pending"
  };

  if (!entry.work_date || !entry.start_time || !entry.end_time) {
    alert("Uzupełnij datę i godziny.");
    return;
  }

  if (!Number.isFinite(entry.break_minutes) || entry.break_minutes < 0) {
    alert("Podaj prawidłową długość przerwy.");
    return;
  }

  const total = mins({
    start: entry.start_time,
    end: entry.end_time,
    break_minutes: entry.break_minutes
  });

  if (total <= 0) {
    alert("Sprawdź godziny i przerwę.");
    return;
  }

  $("saveEntry").disabled = true;
  $("saveEntry").textContent = "Zapisywanie...";

  try {
    const { error } = await supabase
      .from("work_entries")
      .insert(entry);

    if (error) throw error;

    $("project").value = "";

    await render();

    document.querySelector('[data-tab="entries"]').click();

    alert("Wpis zapisany. Oczekuje na zatwierdzenie kierownika.");

  } catch (e) {
    alert("Nie udało się zapisać wpisu: " + e.message);
  } finally {
    $("saveEntry").disabled = false;
    $("saveEntry").textContent = "Wyślij wpis do zatwierdzenia";
  }
}

async function approve(id) {
  try {
    const { error } = await supabase
      .from("work_entries")
      .update({
        status: "approved",
        approved_by: user.id,
        approved_at: new Date().toISOString()
      })
      .eq("id", id);

    if (error) throw error;

    await render();

  } catch (e) {
    alert("Błąd zatwierdzania: " + e.message);
  }
}

async function createWorker() {
  const full_name = $("newName").value.trim();
  const email = $("newEmail").value.trim().toLowerCase();

  if (profile.role !== "manager") {
    alert("Tylko kierownik może dodawać pracowników.");
    return;
  }

  if (!full_name || !email) {
    alert("Wpisz imię, nazwisko i e-mail.");
    return;
  }

  $("createWorker").disabled = true;
  $("workerMsg").textContent = "Tworzenie konta...";

  try {
    const { data, error } = await supabase.functions.invoke(
      "rapid-processor",
      { body: { full_name, email } }
    );

    if (error) throw error;
    if (data?.error) throw new Error(data.error);

    $("workerMsg").textContent =
      "Konto utworzone. Zaproszenie wysłane na " + email;

    $("newName").value = "";
    $("newEmail").value = "";

    const { data: list, error: listError } = await supabase
      .from("profiles")
      .select("id,full_name")
      .eq("active", true)
      .order("full_name");

    if (listError) throw listError;

    people = list || [];

    $("workerCount").textContent = people.length;

    $("worker").innerHTML = people.map(p =>
      `<option value="${p.id}">${esc(p.full_name)}</option>`
    ).join("");

    renderWorkers();

  } catch (e) {
    $("workerMsg").textContent = "Błąd: " + e.message;
    $("workerMsg").className = "hint error";
  } finally {
    $("createWorker").disabled = false;
  }
}

function exportCsv() {
  const month = $("month").value;
  const monthly = entries.filter(e =>
    e.work_date.startsWith(month)
  );

  const rows = [
    [
      "Pracownik", "Data", "Od", "Do",
      "Przerwa min", "Godziny netto", "Projekt", "Status"
    ],
    ...monthly.map(e => [
      e.profiles?.full_name || "Pracownik",
      e.work_date,
      e.start_time,
      e.end_time,
      e.break_minutes,
      (
        mins({
          start: e.start_time,
          end: e.end_time,
          break_minutes: e.break_minutes
        }) / 60
      ).toFixed(2),
      e.project || "",
      e.status === "approved" ? "Zatwierdzone" : "Oczekuje"
    ])
  ];

  const csv = "\uFEFF" + rows.map(row =>
    row.map(value =>
      '"' + String(value ?? "").replace(/"/g, '""') + '"'
    ).join(";")
  ).join("\r\n");

  const blob = new Blob([csv], {
    type: "text/csv;charset=utf-8"
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = url;
  a.download = `NRG_ewidencja_${month}.csv`;
  a.click();

  URL.revokeObjectURL(url);
}

$("loginBtn").onclick = login;
$("resetBtn").onclick = resetPassword;
$("logout").onclick = logout;
$("saveEntry").onclick = addEntry;
$("createWorker").onclick = createWorker;
$("export").onclick = exportCsv;

$("month").onchange = render;
$("statusFilter").onchange = renderEntries;

["start", "end", "br"].forEach(id => {
  $(id).addEventListener("input", preview);
});

document.querySelectorAll(".tab").forEach(button => {
  button.onclick = () => {
    document.querySelectorAll(".tab").forEach(tab =>
      tab.classList.toggle("active", tab === button)
    );

    ["add", "entries", "report", "workers"].forEach(id => {
      $(id).classList.toggle("hidden", id !== button.dataset.tab);
    });
  };
});

document.addEventListener("click", event => {
  const id = event.target.dataset.approve;
  if (id) approve(id);
});

supabase.auth.onAuthStateChange((_event, session) => {
  if (session && !profile) {
    setTimeout(() => loadApp(), 0);
  }
});

preview();

supabase.auth.getSession().then(({ data }) => {
  if (data.session) loadApp();
});
