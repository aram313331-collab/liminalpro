const HOST = "https://" + "firestore." + "googleapis" + ".com";
const PROJECT_ID = "liminalpro-68308";
const BASE_URL = `${HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents/stories`;

const ALLOWED_DANGER = ["danger-low", "danger-mid", "danger-high"];

function getRank(likes) {
  if (likes >= 10000) return { label: "every yard knows", cls: "rank-legend" };
  if (likes >= 1000) return { label: "well-known", cls: "rank-wellknown" };
  if (likes >= 500) return { label: "popular", cls: "rank-popular" };
  if (likes >= 200) return { label: "mini-popular", cls: "rank-minipopular" };
  if (likes >= 100) return { label: "medium", cls: "rank-medium" };
  if (likes >= 50) return { label: "normal", cls: "rank-normal" };
  if (likes >= 20) return { label: "common", cls: "rank-common" };
  return { label: "unverified", cls: "rank-unverified" };
}

const EXACT = ["чел","челик","рофл","баганый","багнутый","кринж","лол","кек","имба","хз","фича","пофиг","нафиг","прикол","крутяк","афигеть","офигеть","жесть","капец","блин","короче","типа","чувак","бро","спам"];
const ROOTS = ["казино","ставки","подписывайся","телеграм","тгканал","заработок","хуй","хуе","хуя","пизд","еба","ебл","ёб","бля","сук","сучк","муд","гандон","пидор"];

function norm(s) {
  return s.toLowerCase()
    .replace(/0/g,'о').replace(/3/g,'з').replace(/4/g,'ч').replace(/6/g,'б')
    .replace(/@/g,'а').replace(/a/g,'а').replace(/e/g,'е').replace(/o/g,'о')
    .replace(/p/g,'р').replace(/c/g,'с').replace(/y/g,'у').replace(/x/g,'х')
    .replace(/k/g,'к').replace(/m/g,'м').replace(/t/g,'т')
    .replace(/[^а-яё]/g,'');
}

function checkText(txt) {
  for (let w of txt.split(/\s+/)) {
    let c = norm(w);
    if (!c) continue;
    if (EXACT.includes(c)) return w;
    for (let r of ROOTS) if (c.includes(r)) return w;
  }
  return null;
}

window.addStory = async () => {
  const title = document.getElementById('title').value.trim();
  const sel = document.getElementById('danger');
  const danger = ALLOWED_DANGER.includes(sel.value) ? sel.value : "danger-mid";
  const dangerText = sel.options[sel.selectedIndex].text;
  const author = document.getElementById('author').value.trim() || "Агент";
  const text = document.getElementById('content').value.trim();
  const err = document.getElementById('errorMsg');
  const btn = document.getElementById('submitBtn');

  const last = Number(localStorage.getItem('last_post')) || 0;
  const now = Date.now();
  if (now - last < 30000) {
    err.textContent = "[ЗАЩИТА]: Подождите " + Math.ceil((30000 - (now - last)) / 1000) + " сек.";
    err.style.display = "block";
    return;
  }
  if (!title || !text) {
    err.textContent = "[ОШИБКА]: Заполните название и текст.";
    err.style.display = "block";
    return;
  }
  const bad = checkText(title + " " + author + " " + text);
  if (bad) {
    err.textContent = "[ОТКАЗ]: Ненаучное слово: «" + bad + "».";
    err.style.display = "block";
    return;
  }

  err.style.display = "none";
  btn.disabled = true;
  btn.textContent = "ОТПРАВКА В АРХИВ...";

  const bodyData = {
    fields: {
      title: { stringValue: title },
      danger: { stringValue: danger },
      dangerText: { stringValue: dangerText },
      author: { stringValue: author },
      text: { stringValue: text },
      likes: { integerValue: "1" },
      reports: { integerValue: "0" },
      immune: { booleanValue: false },
      createdAt: { integerValue: String(now) }
    }
  };

  try {
    const res = await fetch(BASE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyData)
    });
    if (!res.ok) throw new Error("Ошибка записи (" + res.status + ")");
    localStorage.setItem('last_post', now);
    document.getElementById('title').value = "";
    document.getElementById('content').value = "";
    await loadStories();
  } catch (e) {
    err.textContent = "[СЪЕЛИ КАБЕЛЬ СЕТИ]: " + e.message;
    err.style.display = "block";
  }
  btn.disabled = false;
  btn.textContent = "ОТПРАВИТЬ ВСЕМ";
};

window.likeStory = async (docName, currentLikes) => {
  let arr = JSON.parse(localStorage.getItem("liked") || "[]");
  if (arr.includes(docName)) return;
  arr.push(docName);
  localStorage.setItem("liked", JSON.stringify(arr));
  await fetch(`${HOST}/v1/${docName}?updateMask.fieldPaths=likes`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { likes: { integerValue: String(currentLikes + 1) } } })
  });
  loadStories();
};

window.reportStory = async (docName, currentReports) => {
  let arr = JSON.parse(localStorage.getItem("rep") || "[]");
  if (arr.includes(docName)) return alert("Жалоба уже учтена.");
  if (!confirm("Отправить жалобу на документ?")) return;
  arr.push(docName);
  localStorage.setItem("rep", JSON.stringify(arr));
  await fetch(`${HOST}/v1/${docName}?updateMask.fieldPaths=reports`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { reports: { integerValue: String(currentReports + 1) } } })
  });
  loadStories();
};

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

async function loadStories() {
  const status = document.getElementById("statusLine");
  try {
    const res = await fetch(`${BASE_URL}?pageSize=100`);
    if (!res.ok) throw new Error("Код " + res.status);
    const data = await res.json();
    const docs = data.documents || [];

    const items = docs.map(d => {
      const f = d.fields || {};
      const rawDanger = f.danger?.stringValue || "danger-mid";
      return {
        name: d.name,
        title: f.title?.stringValue || "Без названия",
        danger: ALLOWED_DANGER.includes(rawDanger) ? rawDanger : "danger-mid",
        dangerText: f.dangerText?.stringValue || "Класс ?",
        author: f.author?.stringValue || "Учёный",
        text: f.text?.stringValue || "",
        likes: Number(f.likes?.integerValue || 1),
        reports: Number(f.reports?.integerValue || 0),
        immune: Boolean(f.immune?.booleanValue),
        createdAt: Number(f.createdAt?.integerValue || 0)
      };
    });

    items.sort((a, b) => b.createdAt - a.createdAt);
    status.textContent = "ДОСТУПНЫХ ДОКУМЕНТОВ: " + items.length;
    renderStories(items);
  } catch (e) {
    status.textContent = "[ОШИБКА БАЗЫ]: " + e.message;
  }
}

function renderStories(items) {
  const feed = document.getElementById('feed');
  const liked = JSON.parse(localStorage.getItem("liked") || "[]");
  const now = Date.now();
  feed.innerHTML = items.length ? "" : "<div style='text-align:center;color:#9c925e;'>Архив пока пуст. Загрузите первый документ!</div>";

  for (let s of items) {
    const immune = s.immune || s.likes >= 20;
    const quar = !immune && s.reports >= 5;
    if (quar) continue;

    const rk = getRank(s.likes);
    const canRep = !immune && ((now - s.createdAt) / 3600000 >= 24);
    let repBtn = immune
      ? "<span style='color:#66cc66;'>документ канон</span>"
      : (!canRep
          ? "<span style='color:#6e663d;'>документ защищён 24ч</span>"
          : `<button class='report-btn' onclick="reportStory('${esc(s.name)}',${s.reports})">[!] пожаловаться (${s.reports}/5)</button>`);

    feed.innerHTML += `
      <div class='story ${quar ? "quarantine" : ""}'>
        <div class='story-header'>
          <span class='${s.danger}'>${esc(s.dangerText)}</span>
          <span>Агент: ${esc(s.author)}</span>
        </div>
        <div class='story-title-row'>
          <div class='story-title'>${esc(s.title)}</div>
          <span class='rank-badge ${rk.cls}'>${rk.label}</span>
        </div>
        <div class='story-text'>${esc(s.text)}</div>
        <div class='story-actions'>
          <button class='act-btn ${liked.includes(s.name) ? "liked" : ""}' onclick="likeStory('${esc(s.name)}',${s.likes})">👍 лайк (${s.likes})</button>
          ${repBtn}
        </div>
      </div>`;
  }
}

loadStories();
setInterval(loadStories, 15000);
<script type="module" src="app.js?v=2"></script>
