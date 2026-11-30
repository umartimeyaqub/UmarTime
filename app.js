const SUPABASE_URL = "https://yqojualmhgnygspmjhkt.supabase.co/rest/v1/";
const SUPABASE_KEY = "sb_publishable_dB5ig_5ZXAq-f8R0RQRKvA_bHCGvCtY";
const defaults = [
  ["Fajr", "6:00 AM"],
  ["Dhuhr", "1:00 PM"],
  ["Asr", "3:15 PM"],
  ["Maghrib", "4:30 PM"],
  ["Isha", "6:45 PM"]
];

(async function () {
  const { createClient } = await import(
    "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm"
  );

  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

  const timesEl = document.querySelector("#times");
  const editor = document.querySelector("#editor");
  const saveButton = document.querySelector("#save");

  let times = [];

  async function loadTimes() {
    const { data, error } = await supabase
      .from("prayer_times")
      .select("prayer, iqamah_time");

    if (error) {
      alert("Could not load prayer times: " + error.message);
      return;
    }

    times = defaults.map(([prayer, fallback]) => {
      const row = data.find(item => item.prayer === prayer);
      return [prayer, row?.iqamah_time || fallback];
    });

    render();
  }

  function render() {
    timesEl.innerHTML = times.map(([name, time]) =>
      `<div class="time-row">
        <span>${name}</span>
        <strong>${time}</strong>
      </div>`
    ).join("");

    editor.innerHTML = times.map(([name, time], i) =>
      `<label class="edit-row">
        <span>${name}</span>
        <input aria-label="${name} time"
          data-i="${i}" value="${time}">
      </label>`
    ).join("");

    updateNext();
  }

  function updateNext() {
    const now = new Date();

    const upcoming = times.map(([name, time]) => {
      const match = time.match(/(\d+):(\d+)\s*(AM|PM)/i);
      if (!match) return null;

      const date = new Date();
      let hour = Number(match[1]) % 12;

      if (match[3].toUpperCase() === "PM") hour += 12;

      date.setHours(hour, Number(match[2]), 0, 0);

      if (date <= now) date.setDate(date.getDate() + 1);

      return { name, time, date };
    }).filter(Boolean).sort((a, b) => a.date - b.date)[0];

    if (upcoming) {
      document.querySelector("#next-name").textContent = upcoming.name;
      document.querySelector("#next-time").textContent = upcoming.time;

      const mins = Math.floor(
        (upcoming.date - now) / 60000
      );

      document.querySelector("#countdown").textContent =
        `About ${Math.floor(mins / 60)}h ${mins % 60}m remaining`;
    }
  }

  saveButton.addEventListener("click", async () => {
    const email = prompt("Admin email:");
    if (!email) return;

    const password = prompt("Admin password:");
    if (!password) return;

    const { error: loginError } = await supabase.auth
      .signInWithPassword({ email, password });

    if (loginError) {
      alert("Login failed: " + loginError.message);
      return;
    }

    const newTimes = [...editor.querySelectorAll("input")].map(
      (input, i) => [defaults[i][0], input.value.trim()]
    );

    for (const [prayer, iqamah_time] of newTimes) {
      const { data } = await supabase
        .from("prayer_times")
        .select("id")
        .eq("prayer", prayer);

      let result;

      if (data && data.length) {
        result = await supabase
          .from("prayer_times")
          .update({ iqamah_time })
          .eq("prayer", prayer);
      } else {
        result = await supabase
          .from("prayer_times")
          .insert({ prayer, iqamah_time });
      }

      if (result.error) {
        alert("Save failed: " + result.error.message);
        return;
      }
    }

    times = newTimes;
    render();
    alert("Prayer times updated for everyone!");
  });

  await loadTimes();

  supabase
    .channel("prayer-time-updates")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "prayer_times" },
      loadTimes
    )
    .subscribe();

  setInterval(updateNext, 60000);
})();
