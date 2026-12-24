const phone = document.getElementById("app");

const screens = {
  onboarding: "514:4736",
  home: "514:4664",
  practice: "514:4381",
  practiceExample: "514:5127",
  practiceSheet: "514:4654",
  calendarWeek: "514:5024",
  calendarSaved: "514:5180",
  community: "514:4438",
  communityScrolled: "514:4537",
  communityWrite: "514:5347",
  communityPerformance: "514:5379",
  communityDecorating: "514:5500",
  timeline: "514:4782",
  timelineMoments: "514:5697",
  momentWrite: "514:5315",
};

const returnScreens = {
  [screens.practice]: screens.home,
  [screens.practiceExample]: screens.practice,
  [screens.communityWrite]: screens.community,
  [screens.momentWrite]: screens.timeline,
};

const state = {
  screen: null,
  practiceDrafts: new Map(),
  practiceRecords: [],
  timelineRecords: [],
  moments: [],
  posts: [],
  pendingPractice: null,
  dialog: null,
};

function templateFor(id) {
  return document.getElementById("screen-" + id);
}

function layer(id) {
  return phone.querySelector(`[data-node-id="${id}"]`);
}

function fields() {
  return Object.fromEntries(
    [...phone.querySelectorAll("[data-field]")].map((field) => [field.dataset.field, field.value.trim()]),
  );
}

function isPracticeForm(screen) {
  return screen === screens.practice || screen === screens.practiceExample;
}

function rememberDraft() {
  if (isPracticeForm(state.screen)) {
    state.practiceDrafts.set(state.screen, fields());
  }
}

function render(id, { focus = true, scroll = 0 } = {}) {
  if (id === screens.practiceSheet || !templateFor(id)) id = screens.onboarding;
  state.screen = id;
  state.dialog = null;
  state.pendingPractice = null;

  const template = templateFor(id);
  phone.replaceChildren(template.content.cloneNode(true));
  phone.setAttribute("aria-label", template.dataset.title);
  document.title = `${template.dataset.title} | 전해주`;

  const draft = state.practiceDrafts.get(id);
  if (draft) {
    for (const field of phone.querySelectorAll("[data-field]")) field.value = draft[field.dataset.field] ?? "";
  }
  showSavedContent();
  connectCommunityScroll(scroll);
  if (focus) phone.focus({ preventScroll: true });
}

function navigate(id, { replace = false, focus = true, scroll = 0 } = {}) {
  if (!templateFor(id) || id === screens.practiceSheet) return;
  rememberDraft();
  const depth = history.state?.depth ?? 0;
  history[replace ? "replaceState" : "pushState"]({ screen: id, depth: replace ? depth : depth + 1 }, "", "#" + id);
  render(id, { focus, scroll });
}

function goBack() {
  if (history.state?.depth > 0) history.back();
  else navigate(returnScreens[state.screen] ?? screens.home, { replace: true });
}

function connectCommunityScroll(offset) {
  if (state.screen === screens.community) {
    const feed = layer("514:4455");
    feed.scrollTop = offset;
    const secondPost = layer("514:4498");
    const threshold = Math.max(0, secondPost.offsetTop - 16);
    const switchAt = Math.min(threshold, feed.scrollHeight - feed.clientHeight);
    feed.addEventListener("scroll", () => {
      if (switchAt > 0 && feed.scrollTop >= switchAt) {
        navigate(screens.communityScrolled, { replace: true, focus: false });
      }
    }, { passive: true });
  } else if (state.screen === screens.communityScrolled) {
    const feed = layer("514:4554");
    feed.scrollTop = 375;
    feed.addEventListener("scroll", () => {
      if (feed.scrollTop === 0) navigate(screens.community, { replace: true, focus: false });
    }, { passive: true });
  }
}

function activateLine(control) {
  const view = control.closest(".app-view");
  const previous = view?.querySelector(".line-active");
  const alreadyActive = previous === control;
  previous?.classList.remove("line-active");
  previous?.setAttribute("aria-pressed", "false");
  control.classList.toggle("line-active", !alreadyActive);
  control.setAttribute("aria-pressed", String(!alreadyActive));
}

function parseMinutes(value) {
  const korean = value.match(/^(\d+)\s*시\s*(\d{1,2})\s*분$/);
  const colon = value.match(/^(\d+):(\d{1,2})$/);
  const hoursAndMinutes = korean ?? colon;
  if (hoursAndMinutes && Number(hoursAndMinutes[2]) < 60) {
    return Number(hoursAndMinutes[1]) * 60 + Number(hoursAndMinutes[2]);
  }
  const onlyMinutes = value.match(/^(\d+)\s*분?$/);
  return onlyMinutes ? Number(onlyMinutes[1]) : 0;
}

function fieldError(key, invalid) {
  const input = phone.querySelector(`[data-field="${key}"]`);
  if (!input) return;
  input.setAttribute("aria-invalid", String(invalid));
  const text = key === "song" ? "4419" : "4428";
  const error = phone.querySelector(`[data-revealed="${text}"]`);
  if (error) {
    error.hidden = !invalid;
    error.id = "field-error-" + key;
    input.setAttribute("aria-describedby", error.id);
  }
}

function validatePractice(opener) {
  const draft = fields();
  const minutes = parseMinutes(draft.time);
  fieldError("song", !draft.song);
  fieldError("time", !minutes);

  if (!draft.song || !minutes) {
    phone.querySelector('[aria-invalid="true"]')?.focus();
    return;
  }

  state.pendingPractice = { ...draft, minutes };
  const base = phone.firstElementChild;
  const sheet = templateFor(screens.practiceSheet).content.firstElementChild.cloneNode(true);
  base.inert = true;
  sheet.classList.add("sheet");
  const panel = sheet.querySelector('[data-node-id="514:4656"]');
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-label", "성장 타임라인 선택");
  phone.append(sheet);
  state.dialog = { sheet, base, opener, panel };
  panel.querySelector("button").focus({ preventScroll: true });
}

function closeSheet() {
  if (!state.dialog) return;
  const { sheet, base, opener } = state.dialog;
  sheet.remove();
  base.inert = false;
  state.dialog = null;
  state.pendingPractice = null;
  opener.focus({ preventScroll: true });
}

function savePractice(toTimeline) {
  if (!state.pendingPractice) return;
  const record = state.pendingPractice;
  state.practiceRecords.unshift(record);
  if (toTimeline) state.timelineRecords.unshift(record);
  navigate(screens.calendarSaved);
  state.practiceDrafts.delete(screens.practice);
  state.practiceDrafts.delete(screens.practiceExample);
}

function saveEntry(collection, destination) {
  const form = fields();
  if (!form.title) {
    const title = phone.querySelector('[data-field="title"]');
    title.setAttribute("aria-invalid", "true");
    title.focus();
    return;
  }
  collection.unshift(form);
  navigate(destination);
}

function fillCards(id, entries, valuesFor) {
  const prototype = layer("514:" + id);
  if (!prototype || !entries.length) return;
  for (const entry of entries) {
    const card = prototype.cloneNode(true);
    card.hidden = false;
    card.removeAttribute("data-revealed");
    card.removeAttribute("data-node-id");
    card.dataset.action = "line";
    card.setAttribute("role", "button");
    card.tabIndex = 0;
    valuesFor(entry).forEach((value, index) => {
      const line = card.children[index];
      line.removeAttribute("data-node-id");
      line.textContent = value;
    });
    prototype.before(card);
  }
  prototype.remove();
}

function practiceDetails(record) {
  return [record.instrument === "악기 선택" ? "" : record.instrument, record.minutes + "분"].filter(Boolean).join(" · ");
}

function showSavedContent() {
  const practice = state.practiceRecords[0];
  if (state.screen === screens.calendarSaved && practice) {
    layer("514:5261").textContent = [practice.date, "연습 기록"].filter(Boolean).join(" ");
    layer("514:5267").textContent = practice.song;
    layer("514:5268").textContent = practice.artist;
    layer("514:5269").textContent = practiceDetails(practice);
  }

  const categories = {
    [screens.communityPerformance]: "연주 공유",
    [screens.communityDecorating]: "악기 꾸미기",
  };
  const category = categories[state.screen];
  const posts = category ? state.posts.filter((post) => post.category === category) : state.posts;
  for (const id of ["4457", "5398"]) {
    fillCards(id, posts, (post) => [`${post.category} · 방금 등록`, post.title, post.body]);
  }

  for (const id of ["4858", "5690"]) {
    fillCards(id, state.timelineRecords, (item) => [
      [item.date, "방금 저장"].filter(Boolean).join(" · "), item.song,
      [item.artist, practiceDetails(item)].filter(Boolean).join(" · "),
    ]);
  }

  const month = layer("514:5766");
  if (month && state.moments.length) month.hidden = false;
  for (const id of ["4854", "5769"]) {
    fillCards(id, state.moments, (moment) => [
      [moment.date, "특별한 순간"].filter(Boolean).join(" · "), moment.title, moment.memo,
    ]);
  }
}

const actions = {
  back: goBack,
  line: activateLine,
  weekly: () => navigate(state.practiceRecords.length ? screens.calendarSaved : screens.calendarWeek),
  "validate-practice": validatePractice,
  "close-sheet": closeSheet,
  "save-practice": () => savePractice(false),
  "save-timeline": () => savePractice(true),
  "save-moment": () => saveEntry(state.moments, screens.timelineMoments),
  publish: () => saveEntry(state.posts, screens.community),
};

phone.addEventListener("click", (event) => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const action = control.dataset.action;
  if (actions[action]) actions[action](control);
  else if (templateFor(action)) navigate(action);
  else activateLine(control);
});

phone.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.dialog) {
    event.preventDefault();
    closeSheet();
  }
  if (event.key === "Tab" && state.dialog) {
    const buttons = [...state.dialog.panel.querySelectorAll("button")];
    const end = event.shiftKey ? buttons[0] : buttons.at(-1);
    if (document.activeElement === end) {
      event.preventDefault();
      (event.shiftKey ? buttons.at(-1) : buttons[0]).focus();
    }
  }
  if ((event.key === "Enter" || event.key === " ") && event.target.matches('[role="button"][data-action]')) {
    event.preventDefault();
    event.target.click();
  }
});

phone.addEventListener("input", (event) => {
  const field = event.target;
  if (!field.matches("[data-field][aria-invalid='true']")) return;
  const key = field.dataset.field;
  if (key === "song" && field.value.trim()) fieldError(key, false);
  if (key === "time" && parseMinutes(field.value.trim())) fieldError(key, false);
  if (key === "title" && field.value.trim()) field.setAttribute("aria-invalid", "false");
});

window.addEventListener("popstate", () => {
  rememberDraft();
  render(history.state?.screen ?? location.hash.slice(1));
});

const requestedScreen = location.hash.slice(1);
const initialScreen = templateFor(requestedScreen) && requestedScreen !== screens.practiceSheet
  ? requestedScreen : screens.onboarding;
history.replaceState({ screen: initialScreen, depth: 0 }, "", location.hash || location.pathname);
render(initialScreen, { focus: false });
