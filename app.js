const SUBJECTS = [
  { name: "中级会计实务", short: "实务", color: "#d97757", progress: 68, total: 112, answered: 76 },
  { name: "财务管理", short: "财管", color: "#709a86", progress: 52, total: 92, answered: 48 },
  { name: "经济法", short: "经济法", color: "#8099aa", progress: 44, total: 80, answered: 35 }
];
const TYPE_LABEL = { "单选题": "单选", "多选题": "多选", "判断题": "判断" };
const LEGACY_STORAGE_KEY = "accounting-lab-state-v1";
const PROFILES_STORAGE_KEY = "accounting-lab-profiles-v1";
const ACTIVE_PROFILE_KEY = "accounting-lab-active-profile-v1";

const state = {
  currentView: "dashboard",
  bankSubject: "all",
  bankYear: "all",
  bankTopic: "all",
  bankType: "all",
  bankPage: 1,
  bankPageSize: 10,
  bankSeed: 1,
  mistakes: [],
  masteredMistakes: [],
  answered: {},
  history: [],
  profiles: [],
  activeProfileId: "",
  exam: {
    open: false,
    questions: [],
    index: 0,
    answers: {},
    flags: {},
    startTime: 0,
    elapsed: 0,
    mode: "章节练习",
    timer: null
  }
};
let appInitialized = false;

function createProfileId() {
  return `profile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
function getProfileSnapshot() {
  return {
    answered: state.answered,
    mistakes: state.mistakes,
    masteredMistakes: state.masteredMistakes,
    history: state.history.slice(-2000)
  };
}
function normalizeProfileData(data = {}) {
  return {
    answered: data.answered && typeof data.answered === "object" ? data.answered : {},
    mistakes: Array.isArray(data.mistakes) ? data.mistakes : [],
    masteredMistakes: Array.isArray(data.masteredMistakes) ? data.masteredMistakes : [],
    history: Array.isArray(data.history) ? data.history : []
  };
}
function readProfileRegistry() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILES_STORAGE_KEY) || "{}");
    if (Array.isArray(saved.profiles) && saved.profiles.length) return saved;
  } catch (e) {}
  return null;
}
function loadState() {
  const registry = readProfileRegistry();
  if (registry) {
    state.profiles = registry.profiles.map(profile => ({ ...profile, data: normalizeProfileData(profile.data) }));
    const activeId = localStorage.getItem(ACTIVE_PROFILE_KEY);
    state.activeProfileId = state.profiles.some(profile => profile.id === activeId) ? activeId : registry.activeProfileId;
    if (!state.profiles.some(profile => profile.id === state.activeProfileId)) state.activeProfileId = state.profiles[0].id;
    const active = state.profiles.find(profile => profile.id === state.activeProfileId);
    const data = normalizeProfileData(active.data);
    state.answered = data.answered;
    state.mistakes = data.mistakes;
    state.masteredMistakes = data.masteredMistakes;
    state.history = data.history;
    return;
  }

  let legacy = {};
  try { legacy = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || "{}"); } catch (e) {}
  const now = Date.now();
  const migrated = {
    id: createProfileId(),
    name: "我的学习档案",
    createdAt: now,
    updatedAt: now,
    data: normalizeProfileData({
      ...legacy,
      mistakes: Array.isArray(legacy.mistakes) ? legacy.mistakes : MISTAKE_SEEDS.map(item => ({ ...item }))
    })
  };
  state.profiles = [migrated];
  state.activeProfileId = migrated.id;
  state.answered = migrated.data.answered;
  state.mistakes = migrated.data.mistakes;
  state.masteredMistakes = migrated.data.masteredMistakes;
  state.history = migrated.data.history;
  saveState();
}
function saveState() {
  try {
    const now = Date.now();
    const snapshot = getProfileSnapshot();
    state.profiles = state.profiles.map(profile => profile.id === state.activeProfileId
      ? { ...profile, updatedAt: now, data: snapshot }
      : profile);
    localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify({
      version: 1,
      activeProfileId: state.activeProfileId,
      profiles: state.profiles
    }));
    localStorage.setItem(ACTIVE_PROFILE_KEY, state.activeProfileId);
  } catch (e) {}
}
function getCurrentProfile() {
  return state.profiles.find(profile => profile.id === state.activeProfileId) || state.profiles[0];
}
function applyProfileData(profile) {
  const data = normalizeProfileData(profile.data);
  state.answered = data.answered;
  state.mistakes = data.mistakes;
  state.masteredMistakes = data.masteredMistakes;
  state.history = data.history;
}
function refreshAfterProfileChange() {
  renderDashboardProgress();
  renderProgress();
  renderBank();
  renderMistakes();
  renderProfileUI();
}
function switchProfile(profileId) {
  if (profileId === state.activeProfileId) return closeProfileModal();
  saveState();
  const profile = state.profiles.find(item => item.id === profileId);
  if (!profile) return;
  state.activeProfileId = profile.id;
  applyProfileData(profile);
  saveState();
  refreshAfterProfileChange();
  closeProfileModal();
  toast("已切换学习档案", profile.name);
}
function createProfile(name) {
  const trimmed = name.trim();
  if (!trimmed) return toast("请输入档案名称");
  if (trimmed.length > 16) return toast("档案名称最多 16 个字");
  if (state.profiles.some(profile => profile.name === trimmed)) return toast("已有同名档案", "换一个名字试试");
  if (state.profiles.length >= 8) return toast("最多创建 8 个本机档案");
  saveState();
  const now = Date.now();
  const profile = {
    id: createProfileId(),
    name: trimmed,
    createdAt: now,
    updatedAt: now,
    data: normalizeProfileData()
  };
  state.profiles.push(profile);
  state.activeProfileId = profile.id;
  applyProfileData(profile);
  saveState();
  refreshAfterProfileChange();
  closeProfileModal();
  toast("学习档案已创建", `正在使用「${trimmed}」`);
}
function renameProfile(profileId) {
  const profile = state.profiles.find(item => item.id === profileId);
  if (!profile) return;
  const nextName = prompt("修改学习档案名称", profile.name)?.trim();
  if (!nextName || nextName === profile.name) return;
  if (nextName.length > 16) return toast("档案名称最多 16 个字");
  if (state.profiles.some(item => item.id !== profileId && item.name === nextName)) return toast("已有同名档案");
  profile.name = nextName;
  profile.updatedAt = Date.now();
  saveState();
  renderProfileUI();
  toast("档案名称已更新");
}
function deleteProfile(profileId) {
  const profile = state.profiles.find(item => item.id === profileId);
  if (!profile) return;
  if (state.profiles.length === 1) return toast("至少保留一个学习档案");
  if (!confirm(`确定删除「${profile.name}」及其全部学习记录吗？此操作无法撤销。`)) return;
  const remaining = state.profiles.filter(item => item.id !== profileId);
  if (profileId === state.activeProfileId) {
    state.profiles = remaining;
    state.activeProfileId = remaining[0].id;
    applyProfileData(remaining[0]);
  } else {
    state.profiles = remaining;
  }
  saveState();
  refreshAfterProfileChange();
  toast("学习档案已删除");
}
function renderProfileUI() {
  const current = getCurrentProfile();
  if (!current) return;
  document.getElementById("profileAvatar").textContent = current.name.slice(0, 1);
  document.getElementById("profileName").textContent = current.name;
  const stats = getLearningStats();
  document.getElementById("profileMeta").textContent = stats.attempts ? `本机 · ${stats.uniqueAnswered} 题 · ${stats.accuracy}% 正确` : "本机 · 独立进度";
  document.getElementById("profileList").innerHTML = state.profiles.map(profile => {
    const data = profile.id === state.activeProfileId ? normalizeProfileData(getProfileSnapshot()) : normalizeProfileData(profile.data);
    const attempts = data.history.length;
    const active = profile.id === state.activeProfileId;
    return `<div class="profile-row ${active ? "active" : ""}">
      <span class="profile-row-avatar">${escapeHTML(profile.name.slice(0, 1))}</span>
      <div class="profile-row-main"><strong>${escapeHTML(profile.name)}</strong><small>${attempts ? `${attempts} 次作答 · ${new Date(profile.updatedAt).toLocaleDateString("zh-CN")} 更新` : "尚未开始学习"}${active ? " · 当前" : ""}</small></div>
      <div class="profile-row-actions">${active ? `<button class="profile-use" data-profile-active="${profile.id}">使用中</button>` : `<button class="profile-use" data-profile-switch="${profile.id}">切换</button>`}<button data-profile-rename="${profile.id}">改名</button><button data-profile-delete="${profile.id}">删除</button></div>
    </div>`;
  }).join("");
  document.querySelectorAll("[data-profile-switch]").forEach(button => button.addEventListener("click", () => switchProfile(button.dataset.profileSwitch)));
  document.querySelectorAll("[data-profile-rename]").forEach(button => button.addEventListener("click", () => renameProfile(button.dataset.profileRename)));
  document.querySelectorAll("[data-profile-delete]").forEach(button => button.addEventListener("click", () => deleteProfile(button.dataset.profileDelete)));
}
function openProfileModal() {
  renderProfileUI();
  document.getElementById("profileModal").classList.add("open");
  document.getElementById("profileModal").setAttribute("aria-hidden", "false");
  setTimeout(() => document.getElementById("newProfileName").focus(), 120);
}
function closeProfileModal() {
  document.getElementById("profileModal").classList.remove("open");
  document.getElementById("profileModal").setAttribute("aria-hidden", "true");
}
function exportAllProfiles() {
  saveState();
  const payload = {
    app: "accounting-lab",
    version: 3,
    type: "profiles",
    exportedAt: new Date().toISOString(),
    activeProfileId: state.activeProfileId,
    profiles: state.profiles
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `accounting-all-profiles-${getRelativeDateKey(0)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  toast("全部学习档案已导出");
}
function formatNumber(n) { return Number(n).toLocaleString("zh-CN"); }
function getLocalDateKey(timestamp = Date.now()) {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function getRelativeDateKey(offset) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return getLocalDateKey(d.getTime());
}
function formatRelativeTime(timestamp) {
  const diff = Math.max(0, Date.now() - timestamp);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "刚刚";
  if (mins < 60) return `${mins} 分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} 天前`;
  const d = new Date(timestamp);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}
function getLearningStats() {
  const history = Array.isArray(state.history) ? state.history : [];
  const attempts = history.length;
  const correctAttempts = history.filter(item => item.correct).length;
  const accuracy = attempts ? Math.round(correctAttempts / attempts * 100) : 0;
  const dates = [...new Set(history.map(item => getLocalDateKey(item.at)))];
  const dateSet = new Set(dates);
  let streak = 0;
  let cursor = dateSet.has(getRelativeDateKey(0)) ? 0 : dateSet.has(getRelativeDateKey(-1)) ? -1 : null;
  if (cursor !== null) {
    while (dateSet.has(getRelativeDateKey(cursor))) {
      streak++;
      cursor--;
    }
  }
  const sessions = {};
  const weekSessions = {};
  history.forEach(item => {
    if (item.sessionId) sessions[item.sessionId] = Math.max(sessions[item.sessionId] || 0, item.durationSeconds || 0);
    if (item.sessionId && new Date(item.at) >= new Date(Date.now() - 7 * 86400000)) {
      weekSessions[item.sessionId] = Math.max(weekSessions[item.sessionId] || 0, item.durationSeconds || 0);
    }
  });
  const studyMinutes = Math.round(Object.values(sessions).reduce((sum, value) => sum + value, 0) / 60);
  const weekMinutes = Math.round(Object.values(weekSessions).reduce((sum, value) => sum + value, 0) / 60);
  const weekAttempts = history.filter(item => new Date(item.at) >= new Date(Date.now() - 7 * 86400000)).length;
  const dueTopics = [...new Set(state.mistakes.map(item => getQuestion(item.questionId)?.topic).filter(Boolean))];
  const todayAttempts = history.filter(item => getLocalDateKey(item.at) === getRelativeDateKey(0)).length;
  const subjectStats = {};
  SUBJECTS.forEach(subject => {
    const subjectQuestions = EXAM_QUESTIONS.filter(q => q.subject === subject.name);
    const answered = subjectQuestions.filter(q => state.answered[q.id]).length;
    const correct = subjectQuestions.filter(q => state.answered[q.id]?.correct).length;
    subjectStats[subject.name] = { total: subjectQuestions.length, answered, correct, percent: subjectQuestions.length ? Math.round(answered / subjectQuestions.length * 100) : 0 };
  });
  const weakCounts = {};
  state.mistakes.forEach(item => {
    const q = getQuestion(item.questionId);
    if (q) weakCounts[q.topic] = (weakCounts[q.topic] || 0) + (item.repeat || 1);
  });
  const weakestTopic = Object.entries(weakCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "长期股权投资";
  return {
    attempts, correctAttempts, accuracy, dates, streak, studyMinutes, weekMinutes, weekAttempts, todayAttempts, dueTopics,
    uniqueAnswered: Object.keys(state.answered).length,
    overallPercent: Math.round(Object.keys(state.answered).length / EXAM_QUESTIONS.length * 100),
    subjectStats, weakestTopic
  };
}
function renderDashboardProgress() {
  const stats = getLearningStats();
  const currentProfile = getCurrentProfile();
  const greeting = document.getElementById("dashboardGreeting");
  if (greeting) greeting.innerHTML = `早上好，${escapeHTML(currentProfile?.name || "同学")} <span class="sun-mark">✹</span>`;
  document.getElementById("dashboardProgress").innerHTML = SUBJECTS.map(subject => {
    const item = stats.subjectStats[subject.name];
    return `
      <div class="progress-item">
        <span class="subject-symbol ${getSubjectClass(subject.name)}">${iconForSubject(subject.name)}</span>
        <div><strong>${subject.name}</strong><div class="progress-line"><i style="width:${item.percent}%"></i></div></div>
        <span class="progress-num">${item.answered}/${item.total}</span>
      </div>
    `;
  }).join("");
  const recentPractice = [...state.history].sort((a, b) => b.at - a.at).slice(0, 3);
  document.getElementById("recentActivity").innerHTML = recentPractice.length ? recentPractice.map(item => {
    const q = getQuestion(item.questionId);
    const color = item.subject === "中级会计实务" ? "coral" : item.subject === "财务管理" ? "mint" : "blue";
    return `<div class="activity-item">
      <span class="activity-mark ${color}"></span>
      <div class="activity-info"><strong>${q ? escapeHTML(q.subject) : item.subject} · ${q ? escapeHTML(q.topic) : item.topic}</strong><p>${q ? q.year : ""} 年<span>·</span>${formatRelativeTime(item.at)}</p></div>
      <div class="activity-action"><span class="activity-score ${item.correct ? "" : "low"}">${item.correct ? "答对" : "答错"}</span><button class="activity-arrow" data-activity="${q ? q.subject : item.subject}">↗</button></div>
    </div>`;
  }).join("") : `<div class="empty-state" style="padding:30px 16px"><span>◌</span>这个档案还没有练习记录<br><small>完成一道题后，最近学习会出现在这里</small></div>`;
  document.querySelectorAll("[data-activity]").forEach(btn => btn.addEventListener("click", () => {
    state.bankSubject = btn.dataset.activity;
    navigateTo("bank");
  }));

  const readiness = document.querySelector(".readiness-ring");
  if (readiness) {
    readiness.style.setProperty("--value", stats.overallPercent);
    readiness.querySelector("span").innerHTML = `${stats.overallPercent}<small>%</small>`;
  }
  const readinessText = document.querySelector(".readiness > div:nth-child(2) strong");
  if (readinessText) readinessText.textContent = stats.attempts
    ? `已完成 ${stats.attempts} 次作答，继续保持节奏`
    : "完成第一轮答题后，会自动更新准备度";
  const readinessTag = document.querySelector(".readiness-tag");
  if (readinessTag) readinessTag.textContent = stats.streak > 1 ? `连续 ${stats.streak} 天` : stats.attempts ? "已开始积累" : "等待开始";
  const metricAnswered = document.getElementById("metricAnswered");
  if (metricAnswered) metricAnswered.innerHTML = `${formatNumber(stats.attempts)} <small>题</small><span class="metric-change up">${stats.todayAttempts} 今日</span>`;
  document.getElementById("metricWeekMinutes").textContent = stats.weekMinutes;
  document.getElementById("metricWeekAttempts").textContent = `本周 ${stats.weekAttempts} 题`;
  document.getElementById("metricAccuracy").textContent = stats.attempts ? stats.accuracy : "—";
  document.getElementById("metricAccuracyHint").textContent = stats.attempts ? "当前档案" : "等待作答";
  document.getElementById("metricAccuracyBar").style.width = `${stats.accuracy}%`;
  document.getElementById("metricAccuracyValue").textContent = stats.attempts ? `${stats.accuracy}%` : "—";
  document.getElementById("metricDueTopics").textContent = stats.dueTopics.length;
  document.getElementById("metricDueHint").textContent = stats.dueTopics.length ? "优先回访" : "暂无错题";
  document.getElementById("metricDueChips").innerHTML = stats.dueTopics.length
    ? stats.dueTopics.slice(0, 3).map(topic => `<span>${escapeHTML(topic)}</span>`).join("") + (stats.dueTopics.length > 3 ? `<span>+${stats.dueTopics.length - 3}</span>` : "")
    : "<span>暂无</span>";
  const weekSpark = Array.from({ length: 7 }, (_, index) => {
    const key = getRelativeDateKey(index - 6);
    return state.history.filter(item => getLocalDateKey(item.at) === key).length;
  });
  const weekMax = Math.max(1, ...weekSpark);
  document.getElementById("metricWeekSpark").innerHTML = weekSpark.map(value => `<i style="height:${Math.max(8, Math.round(value / weekMax * 100))}%"></i>`).join("");
  document.getElementById("sidebarStreak").textContent = stats.streak;
  document.getElementById("sidebarStreakBar").style.width = `${Math.min(100, Math.round(stats.streak / 7 * 100))}%`;
  document.getElementById("sidebarWeekText").innerHTML = stats.studyMinutes
    ? `累计有效练习 <b>${stats.studyMinutes}</b> 分钟，已完成 <b>${stats.uniqueAnswered}</b> 道题`
    : "完成第一道题后，会自动记录学习进度";
  renderSubjectNav();
}
function renderProgress() {
  const stats = getLearningStats();
  const ring = document.getElementById("progressRing");
  if (!ring) return;
  ring.style.setProperty("--value", stats.overallPercent);
  document.getElementById("overallProgressValue").textContent = stats.overallPercent;
  document.getElementById("progressUniqueAnswered").textContent = stats.uniqueAnswered;
  document.getElementById("progressAttempts").textContent = stats.attempts;
  document.getElementById("progressStudyDays").textContent = stats.dates.length;
  document.getElementById("progressHeroTitle").textContent = stats.attempts
    ? stats.accuracy >= 80 ? "节奏已经建立，继续稳步推进。" : stats.accuracy >= 60 ? "正在形成手感，再把错题走一遍。" : "先看见问题，再逐个解决。"
    : "从第一道题开始积累";
  document.getElementById("progressHeroText").textContent = stats.attempts
    ? `已完成 ${stats.uniqueAnswered} 道题、${stats.attempts} 次作答。记录只保存在当前浏览器，可随时导出备份。`
    : "你的学习记录只保存在当前浏览器中。完成答题后，这里会自动生成正确率、科目进度和每日学习轨迹。";
  const goalPercent = Math.min(100, Math.round(stats.todayAttempts / 20 * 100));
  document.getElementById("todayGoalBar").style.width = `${goalPercent}%`;
  document.getElementById("todayGoalText").textContent = `${Math.min(stats.todayAttempts, 20)} / 20 题`;
  document.getElementById("progressAccuracy").textContent = stats.attempts ? stats.accuracy : "—";
  document.getElementById("progressAccuracyDelta").textContent = stats.attempts ? (stats.accuracy >= 80 ? "状态稳定" : "仍有提升空间") : "等待作答";
  document.getElementById("progressAccuracyBar").style.width = `${stats.accuracy}%`;
  document.getElementById("progressCorrectCount").textContent = `${stats.correctAttempts} 题`;
  document.getElementById("progressStreak").textContent = stats.streak;
  document.getElementById("progressStreakHint").textContent = stats.streak ? "保持每日复习" : "从今天开始";
  document.getElementById("progressMinutes").textContent = stats.studyMinutes;
  document.getElementById("progressMistakeCount").textContent = state.mistakes.length;
  document.getElementById("progressWeakestTopic").textContent = stats.weakestTopic;

  document.getElementById("progressStreakWeek").innerHTML = Array.from({ length: 7 }, (_, index) => {
    const key = getRelativeDateKey(index - 6);
    const done = stats.dates.includes(key);
    const today = index === 6;
    return `<i class="${done ? "done" : ""} ${today ? "today" : ""}" title="${key}"></i>`;
  }).join("");

  const days = Array.from({ length: 14 }, (_, index) => {
    const offset = index - 13;
    const key = getRelativeDateKey(offset);
    const count = state.history.filter(item => getLocalDateKey(item.at) === key).length;
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return { key, count, label: `${date.getMonth() + 1}/${date.getDate()}`, today: offset === 0 };
  });
  const maxCount = Math.max(1, ...days.map(day => day.count));
  document.getElementById("progressActivityChart").innerHTML = days.map(day => `
    <div class="activity-day ${day.count ? "has-data" : ""} ${day.today ? "today" : ""}" title="${day.key} · ${day.count} 次作答">
      <strong>${day.count || ""}</strong><i style="height:${Math.max(3, Math.round(day.count / maxCount * 145))}px"></i><span>${day.label}</span>
    </div>
  `).join("");
  const recentAttempts = days.reduce((sum, day) => sum + day.count, 0);
  const bestDay = days.reduce((best, day) => day.count > best.count ? day : best, days[0]);
  document.getElementById("recentAttempts").textContent = recentAttempts;
  document.getElementById("bestDayText").textContent = bestDay?.count ? `${bestDay.label} · ${bestDay.count} 次` : "—";
  const recentMinutes = Array.from({ length: 7 }, (_, index) => {
    const key = getRelativeDateKey(index - 6);
    const sessionMap = {};
    state.history.filter(item => getLocalDateKey(item.at) === key && item.sessionId).forEach(item => {
      sessionMap[item.sessionId] = Math.max(sessionMap[item.sessionId] || 0, item.durationSeconds || 0);
    });
    return Math.round(Object.values(sessionMap).reduce((sum, value) => sum + value, 0) / 60);
  });
  const maxMinutes = Math.max(1, ...recentMinutes);
  document.getElementById("durationSpark").innerHTML = recentMinutes.map(value => `<i style="height:${Math.max(3, Math.round(value / maxMinutes * 20))}px"></i>`).join("");

  document.getElementById("progressSubjectList").innerHTML = SUBJECTS.map(subject => {
    const item = stats.subjectStats[subject.name];
    return `<div class="subject-progress-item">
      <span class="subject-symbol ${getSubjectClass(subject.name)}">${iconForSubject(subject.name)}</span>
      <div class="subject-progress-copy"><strong>${subject.name}<small>${item.correct}/${item.answered} 答对</small></strong><div class="progress-line"><i style="width:${item.percent}%;background:${subject.color}"></i></div></div>
      <span class="subject-progress-value">${item.percent}%</span>
    </div>`;
  }).join("");

  const recent = [...state.history].sort((a, b) => b.at - a.at).slice(0, 6);
  document.getElementById("progressHistoryList").innerHTML = recent.length ? recent.map(item => {
    const q = getQuestion(item.questionId);
    return `<div class="progress-history-item"><i class="history-dot ${item.correct ? "" : "wrong"}"></i><div class="history-info"><strong>${q ? escapeHTML(q.topic) : "题目"} · ${q ? q.year : ""} 年</strong><p>${q ? escapeHTML(q.subject) : ""} · ${formatRelativeTime(item.at)}</p></div><span class="history-result ${item.correct ? "" : "wrong"}">${item.correct ? "答对" : "答错"}</span></div>`;
  }).join("") : `<div class="empty-state" style="padding:32px 16px"><span>◔</span>还没有作答记录<br><small>做完第一道题后，这里会生成学习轨迹</small></div>`;

  const nextAction = document.getElementById("progressNextAction");
  const actionTopic = state.mistakes.length ? stats.weakestTopic : "长期股权投资";
  nextAction.innerHTML = `<div class="next-action-card"><span>${state.mistakes.length ? "优先处理高频错题" : "推荐启动第一轮复习"}</span><strong>${state.mistakes.length ? `专项突破 · ${actionTopic}` : "从长期股权投资开始"}</strong><p>${state.mistakes.length ? `当前错题集中在「${actionTopic}」，建议先看知识卡再做一组专项题。` : "先用 10 道题建立学习记录，进度页会开始生成趋势与分科数据。"}</p><button data-next-topic="${actionTopic}">开始练习 ↗</button></div>`;
  nextAction.querySelector("[data-next-topic]").addEventListener("click", () => startTopicPractice(actionTopic));
}
function exportProgress() {
  const current = getCurrentProfile();
  const payload = {
    app: "accounting-lab",
    version: 3,
    type: "profile",
    exportedAt: new Date().toISOString(),
    profileName: current?.name || "我的学习档案",
    data: getProfileSnapshot()
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `accounting-${(current?.name || "progress").replace(/[\\/:*?"<>|]/g, "-")}-${getRelativeDateKey(0)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  toast("进度备份已导出", "可在另一台设备导入");
}
function handleProgressImport(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      saveState();
      const now = Date.now();
      if (parsed.type === "profiles" && Array.isArray(parsed.profiles) && parsed.profiles.length) {
        const available = Math.max(0, 8 - state.profiles.length);
        const imported = parsed.profiles.slice(0, available).map(profile => ({
          id: createProfileId(),
          name: profile.name || "导入的档案",
          createdAt: profile.createdAt || now,
          updatedAt: now,
          data: normalizeProfileData(profile.data)
        }));
        if (!imported.length) throw new Error("profile limit");
        state.profiles.push(...imported);
        state.activeProfileId = imported[0].id;
        applyProfileData(imported[0]);
        saveState();
        refreshAfterProfileChange();
        renderProfileUI();
        toast("学习档案已导入", `新增 ${imported.length} 个档案`);
      } else {
        const data = parsed.data || parsed;
        if (!data.answered || !Array.isArray(data.history) || !Array.isArray(data.mistakes)) throw new Error("invalid format");
        if (state.profiles.length >= 8) throw new Error("profile limit");
        const name = parsed.profileName || `导入档案 ${new Date().toLocaleDateString("zh-CN")}`;
        const profile = {
          id: createProfileId(),
          name: state.profiles.some(item => item.name === name) ? `${name} 副本` : name,
          createdAt: now,
          updatedAt: now,
          data: normalizeProfileData(data)
        };
        state.profiles.push(profile);
        state.activeProfileId = profile.id;
        applyProfileData(profile);
        saveState();
        refreshAfterProfileChange();
        renderProfileUI();
        toast("档案已作为新记录导入", profile.name);
      }
    } catch (error) {
      toast("导入失败", error.message === "profile limit" ? "最多保留 8 个本机档案" : "请选择本站导出的 JSON 备份文件");
    } finally {
      event.target.value = "";
    }
  };
  reader.readAsText(file);
}
function escapeHTML(text) { return String(text).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[m])); }
function getQuestion(id) { return EXAM_QUESTIONS.find(q => q.id === id); }
function getSubjectClass(subject) { return subject === "中级会计实务" ? "accounting" : subject === "财务管理" ? "finance" : "law"; }
function getSubjectTagClass(subject) { return subject === "中级会计实务" ? "subject-accounting" : subject === "财务管理" ? "subject-finance" : "subject-law"; }
function getTopicQuestions(topic) { return EXAM_QUESTIONS.filter(q => q.topic === topic); }
function getFilteredQuestions() {
  let list = EXAM_QUESTIONS.filter(q =>
    (state.bankSubject === "all" || q.subject === state.bankSubject) &&
    (state.bankYear === "all" || +q.year === +state.bankYear) &&
    (state.bankTopic === "all" || q.topic === state.bankTopic) &&
    (state.bankType === "all" || q.type === state.bankType)
  );
  if (state.bankSeed % 2 === 0) list = [...list].sort((a, b) => a.id.localeCompare(b.id)).reverse();
  return list;
}
function toast(message, sub = "") {
  const stack = document.getElementById("toastStack");
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<b>${escapeHTML(message)}</b>${sub ? ` · ${escapeHTML(sub)}` : ""}`;
  stack.appendChild(el);
  setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 260); }, 2600);
}
function iconForSubject(subject) {
  return subject === "中级会计实务" ? "会" : subject === "财务管理" ? "财" : "法";
}

function renderSubjectNav() {
  const stats = getLearningStats();
  document.getElementById("subjectNav").innerHTML = SUBJECTS.map(s => `
    <button class="subject-link" data-subject="${s.name}">
      <span class="subject-dot" style="background:${s.color}"></span>
      <span>${s.name}</span>
      <small>${stats.subjectStats[s.name].percent}%</small>
    </button>
  `).join("");
  document.querySelectorAll("[data-subject]").forEach(el => el.addEventListener("click", () => {
    state.bankSubject = el.dataset.subject;
    state.bankPage = 1;
    renderBank();
    navigateTo("bank");
  }));
}

function renderBankSubjectFilters() {
  document.getElementById("subjectFilters").innerHTML = `
    <button class="filter-chip ${state.bankSubject === "all" ? "active" : ""}" data-filter-subject="all">全部科目</button>
    ${SUBJECTS.map(s => `<button class="filter-chip ${state.bankSubject === s.name ? "active" : ""}" data-filter-subject="${s.name}">${s.name}</button>`).join("")}
  `;
  document.querySelectorAll("[data-filter-subject]").forEach(el => el.addEventListener("click", () => {
    state.bankSubject = el.dataset.filterSubject;
    state.bankPage = 1;
    renderBank();
  }));
}
function renderBankOptions() {
  const years = [...new Set(EXAM_QUESTIONS.map(q => q.year))].sort((a, b) => b - a);
  const topics = [...new Set(EXAM_QUESTIONS.map(q => q.topic))].sort();
  document.getElementById("yearFilter").innerHTML = `<option value="all">近 10 年全部</option>` + years.map(y => `<option value="${y}">${y} 年</option>`).join("");
  document.getElementById("topicFilter").innerHTML = `<option value="all">全部知识点</option>` + topics.map(t => `<option value="${t}">${t}</option>`).join("");
  document.getElementById("yearFilter").value = state.bankYear;
  document.getElementById("topicFilter").value = state.bankTopic;
}
function renderBank() {
  renderBankSubjectFilters();
  renderBankOptions();
  document.querySelectorAll("#typeFilters .filter-chip").forEach(el => el.classList.toggle("active", el.dataset.type === state.bankType));
  const filtered = getFilteredQuestions();
  const maxPage = Math.max(1, Math.ceil(filtered.length / state.bankPageSize));
  state.bankPage = Math.min(state.bankPage, maxPage);
  const pageQuestions = filtered.slice((state.bankPage - 1) * state.bankPageSize, state.bankPage * state.bankPageSize);
  document.getElementById("resultCount").textContent = filtered.length;
  document.getElementById("questionList").innerHTML = pageQuestions.length ? pageQuestions.map((q, i) => {
    const attempted = state.answered[q.id];
    return `
      <div class="question-row" data-question-id="${q.id}">
        <span class="question-index">${String((state.bankPage - 1) * state.bankPageSize + i + 1).padStart(2, "0")}</span>
        <div class="question-body"><h4>${escapeHTML(q.stem)}</h4><div class="question-meta"><span class="tag ${getSubjectTagClass(q.subject)}">${q.subject}</span><span class="tag">${q.year} 年</span><span class="tag">${TYPE_LABEL[q.type]}</span><span class="tag">${q.topic}</span></div></div>
        <div class="question-state">${attempted ? `<span class="${attempted.correct ? "attempted" : "mistake"}">${attempted.correct ? "✓ 已做对" : "◇ 曾错"}</span>` : `<span>未作答</span>`}<span class="row-arrow">↗</span></div>
      </div>`;
  }).join("") : `<div class="empty-state"><span>⌕</span>没有匹配的题目<br><small>试试清空筛选条件</small></div>`;
  document.querySelectorAll("#questionList [data-question-id]").forEach(row => row.addEventListener("click", () => {
    const q = getQuestion(row.dataset.questionId);
    startExam([q], "单题练习");
  }));
  const pagination = document.createElement("div");
  pagination.className = "pagination";
  for (let page = 1; page <= maxPage; page++) {
    if (maxPage > 7 && page > 3 && page < maxPage - 1 && Math.abs(page - state.bankPage) > 1) continue;
    const btn = document.createElement("button");
    btn.className = `page-btn ${page === state.bankPage ? "active" : ""}`;
    btn.textContent = page;
    btn.addEventListener("click", () => { state.bankPage = page; renderBank(); });
    pagination.appendChild(btn);
  }
  const old = document.querySelector(".bank-main .pagination");
  if (old) old.remove();
  if (maxPage > 1) document.getElementById("questionList").after(pagination);
}

function renderKnowledge() {
  const featured = KNOWLEDGE.slice(0, 3);
  document.getElementById("knowledgeCardList").innerHTML = featured.map(k => `
    <div class="knowledge-mini-card" data-knowledge-topic="${k.topic}">
      <span class="know-topic">${k.title}</span>
      <p>${k.summary}</p>
      <div class="know-foot"><span>${k.due}</span><span>掌握 ${k.mastery}%</span></div>
    </div>
  `).join("");
  document.getElementById("knowledgeGrid").innerHTML = KNOWLEDGE.map(k => `
    <article class="knowledge-card-large" data-knowledge-topic="${k.topic}">
      <div class="know-card-top"><span class="know-type">${k.subject}</span><span class="know-due">${k.due === "今天" ? "今天该复习" : k.due}</span></div>
      <h4>${k.title}</h4><p>${k.summary}</p>
      <div class="know-card-bottom"><span>掌握度</span><span class="know-bar"><i style="width:${k.mastery}%"></i></span><strong>${k.mastery}%</strong></div>
    </article>
  `).join("");
  document.querySelectorAll("[data-knowledge-topic], [data-topic-node]").forEach(el => {
    el.addEventListener("click", () => openKnowledge(el.dataset.knowledgeTopic || el.dataset.topicNode));
  });
}
function openKnowledge(topic) {
  let k = KNOWLEDGE_BY_TOPIC[topic];
  if (!k) {
    const fallback = KNOWLEDGE.find(x => x.tags.some(tag => topic.includes(tag)) || x.topic.includes(topic));
    if (!fallback) {
      toast("这个知识点还在整理中", "先做几道相关题目吧");
      return;
    }
    k = fallback;
  }
  document.getElementById("drawerContent").innerHTML = `
    <div class="drawer-subject">${k.subject} / ${k.topic}</div>
    <h2>${k.title}</h2>
    <p class="drawer-summary">${k.summary}</p>
    <div class="drawer-section"><h4>关键规则</h4><ul>${k.points.map(p => `<li>${p}</li>`).join("")}</ul></div>
    <div class="drawer-section"><h4>记忆公式</h4><div class="formula-box">${escapeHTML(k.formula).replace(/\n/g, "<br>")}</div></div>
    <div class="drawer-tags">${k.tags.map(t => `<span>${t}</span>`).join("")}</div>
    <button class="drawer-action" data-practice-topic="${k.topic}">练习这个知识点的题目 ↗</button>
  `;
  document.getElementById("knowledgeDrawerBackdrop").classList.add("open");
  document.getElementById("knowledgeDrawerBackdrop").setAttribute("aria-hidden", "false");
  document.querySelector(".drawer-action").addEventListener("click", () => {
    document.getElementById("knowledgeDrawerBackdrop").classList.remove("open");
    startTopicPractice(k.topic);
  });
}
function closeKnowledgeDrawer() {
  document.getElementById("knowledgeDrawerBackdrop").classList.remove("open");
  document.getElementById("knowledgeDrawerBackdrop").setAttribute("aria-hidden", "true");
}
function searchKnowledge() {
  const keyword = document.getElementById("knowledgeSearch").value.trim();
  const cards = document.querySelectorAll("#knowledgeGrid .knowledge-card-large");
  cards.forEach(card => {
    card.style.display = !keyword || card.textContent.includes(keyword) ? "" : "none";
  });
  if (keyword && ![...cards].some(card => card.style.display !== "none")) toast("没有找到匹配知识点", "换个关键词试试");
}

function renderReview() {
  const queue = [
    { time: "09:00", label: "AM · 25 min", topic: "长期股权投资", note: "权益法后续计量 · 8 道题", priority: "high", badge: "高频" },
    { time: "14:30", label: "PM · 18 min", topic: "收入确认", note: "五步法 · 6 道题", priority: "high", badge: "易错" },
    { time: "19:00", label: "PM · 12 min", topic: "金融资产", note: "分类与计量 · 4 道题", priority: "mid", badge: "基础" },
    { time: "21:00", label: "PM · 10 min", topic: "资本成本", note: "普通股资本成本 · 3 道题", priority: "low", badge: "计算" }
  ];
  document.getElementById("reviewQueue").innerHTML = queue.map((item, i) => `
    <div class="review-item">
      <div class="review-time">${item.time}<small>${item.label}</small></div>
      <div class="review-main"><strong>${item.topic}</strong><p>${item.note}</p><div class="review-tags"><span>${item.badge}</span><span>遗忘曲线第 ${i + 1} 轮</span></div></div>
      <div class="review-action"><span class="priority-dot ${item.priority}"></span><button class="review-start" data-review-topic="${item.topic}">开始</button></div>
    </div>
  `).join("");
  document.querySelectorAll("[data-review-topic]").forEach(btn => btn.addEventListener("click", () => startTopicPractice(btn.dataset.reviewTopic)));
}

function renderMistakes(filter = "all") {
  const list = state.mistakes.filter(m => filter === "all" || getQuestion(m.questionId).subject === filter);
  document.getElementById("mistakeTotal").textContent = state.mistakes.length;
  document.getElementById("navMistakeCount").textContent = state.mistakes.length;
  document.getElementById("allMistakeCount").textContent = state.mistakes.length;
  document.querySelectorAll(".mistake-filter").forEach(btn => btn.classList.toggle("active", btn.dataset.mistakeFilter === filter));
  document.getElementById("mistakeList").innerHTML = list.length ? list.map((m, i) => {
    const q = getQuestion(m.questionId);
    const times = m.repeat || 1;
    return `<article class="mistake-card">
      <div class="mistake-card-top"><span class="tag ${getSubjectTagClass(q.subject)}">${q.subject}</span><span class="tag">${q.year} 年</span><span class="tag">${q.topic}</span><span class="tag">${TYPE_LABEL[q.type]}</span></div>
      <h4>${escapeHTML(q.stem)}</h4>
      <div class="mistake-reason"><span>◇</span><div>上次错因：${m.reason}</div></div>
      <div class="mistake-card-bottom"><span><i></i>${m.happened} · 第 ${times} 次错</span><span class="mistake-actions"><button data-master-id="${m.questionId}">标记掌握</button><button data-mistake-id="${m.questionId}">重新作答 ↗</button></span></div>
    </article>`;
  }).join("") : `<div class="empty-state"><span>✓</span>这个科目暂时没有错题<br><small>继续保持</small></div>`;
  document.querySelectorAll("[data-mistake-id]").forEach(btn => btn.addEventListener("click", () => startExam([getQuestion(btn.dataset.mistakeId)], "错题回访")));
  document.querySelectorAll("[data-master-id]").forEach(btn => btn.addEventListener("click", () => {
    const item = state.mistakes.find(m => m.questionId === btn.dataset.masterId);
    state.masteredMistakes.push(item);
    state.mistakes = state.mistakes.filter(m => m.questionId !== btn.dataset.masterId);
    saveState();
    renderMistakes();
    toast("已标记掌握", "错题移至已掌握记录");
  }));
}

function navigateTo(view) {
  state.currentView = view;
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === `view-${view}`));
  document.querySelectorAll(".nav-item").forEach(nav => nav.classList.toggle("active", nav.dataset.view === view));
  const labels = { dashboard: "学习总览", progress: "学习进度", bank: "十年题库", knowledge: "知识图谱", review: "复习计划", mistakes: "错题本" };
  document.getElementById("crumbCurrent").textContent = labels[view] || "学习总览";
  document.querySelector(".sidebar").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (view === "progress") renderProgress();
  if (view === "bank") renderBank();
  if (view === "knowledge") renderKnowledge();
  if (view === "review") renderReview();
  if (view === "mistakes") renderMistakes();
}

function openSearch() {
  document.getElementById("searchModal").classList.add("open");
  document.getElementById("searchModal").setAttribute("aria-hidden", "false");
  setTimeout(() => document.getElementById("searchInput").focus(), 100);
  runSearch("");
}
function closeSearch() {
  document.getElementById("searchModal").classList.remove("open");
  document.getElementById("searchModal").setAttribute("aria-hidden", "true");
}
function runSearch(query) {
  const q = query.trim().toLowerCase();
  const results = document.getElementById("searchResults");
  if (!q) {
    results.innerHTML = `<div class="search-section-label">快捷入口</div>
      <button class="search-result" data-search-action="bank"><span class="search-result-icon">▦</span><div><strong>浏览十年题库</strong><small>按年份、科目、知识点筛选</small></div><span>↗</span></button>
      <button class="search-result" data-search-action="review"><span class="search-result-icon knowledge">↻</span><div><strong>开始今日复习</strong><small>6 个知识点 · 预计 28 分钟</small></div><span>↗</span></button>`;
  } else {
    const kHits = KNOWLEDGE.filter(k => (k.title + k.summary + k.topic + k.tags.join("")).toLowerCase().includes(q)).slice(0, 4);
    const qHits = EXAM_QUESTIONS.filter(item => (item.stem + item.topic + item.subject).toLowerCase().includes(q)).slice(0, 4);
    results.innerHTML = `${kHits.length ? `<div class="search-section-label">知识点</div>${kHits.map(k => `<button class="search-result" data-search-knowledge="${k.topic}"><span class="search-result-icon knowledge">✦</span><div><strong>${k.title}</strong><small>${k.subject} · 掌握度 ${k.mastery}%</small></div><span>↗</span></button>`).join("")}` : ""}${qHits.length ? `<div class="search-section-label">题目</div>${qHits.map(item => `<button class="search-result" data-search-question="${item.id}"><span class="search-result-icon">题</span><div><strong>${escapeHTML(item.stem.slice(0, 48))}${item.stem.length > 48 ? "…" : ""}</strong><small>${item.subject} · ${item.year} 年 · ${item.topic}</small></div><span>↗</span></button>`).join("")}` : ""}${!kHits.length && !qHits.length ? `<div class="search-empty">没有找到相关内容<br><small>试试“长投”“收入”“增值税”</small></div>` : ""}`;
  }
  document.querySelectorAll("[data-search-knowledge]").forEach(btn => btn.addEventListener("click", () => { closeSearch(); openKnowledge(btn.dataset.searchKnowledge); }));
  document.querySelectorAll("[data-search-question]").forEach(btn => btn.addEventListener("click", () => { closeSearch(); startExam([getQuestion(btn.dataset.searchQuestion)], "单题练习"); }));
  document.querySelectorAll("[data-search-action]").forEach(btn => btn.addEventListener("click", () => { closeSearch(); navigateTo(btn.dataset.searchAction); }));
}

function isMultiple(q) { return q.type === "多选题"; }
function answerChars(value) {
  if (Array.isArray(value)) return value.map(i => "ABCD"[i]).sort().join("");
  return value == null ? "" : "ABCD"[value];
}
function sameAnswer(q, selected) {
  if (selected == null) return false;
  if (isMultiple(q)) return answerChars(selected) === answerChars(q.answer);
  return String(selected) === String(q.answer);
}
function startExam(questions, mode = "章节练习") {
  if (!questions.length) return;
  clearInterval(state.exam.timer);
  state.exam = {
    open: true,
    questions,
    index: 0,
    answers: {},
    flags: {},
    startTime: Date.now(),
    elapsed: 0,
    completed: false,
    sessionId: `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    mode,
    timer: setInterval(() => {
      state.exam.elapsed = Math.floor((Date.now() - state.exam.startTime) / 1000);
      const timer = document.getElementById("examTimer");
      if (timer) timer.querySelector("strong").textContent = formatDuration(state.exam.elapsed);
    }, 1000)
  };
  document.getElementById("examOverlay").classList.add("open");
  document.getElementById("examOverlay").setAttribute("aria-hidden", "false");
  document.getElementById("examModeLabel").textContent = mode;
  document.querySelector(".answer-sheet").style.display = "";
  document.querySelector(".exam-body").classList.remove("result-mode");
  document.getElementById("examTimer").querySelector("strong").textContent = "00:00";
  document.body.style.overflow = "hidden";
  renderQuestion();
  renderAnswerSheet();
}
function formatDuration(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}
function closeExam(force = false) {
  if (!force && Object.keys(state.exam.answers).length && !confirm("确定退出本次练习吗？已作答的题目仍会保留在进度记录中。")) return;
  if (!state.exam.completed && Object.keys(state.exam.answers).length) {
    state.exam.elapsed = Math.floor((Date.now() - state.exam.startTime) / 1000);
    state.exam.questions.forEach(q => recordAnswer(q, sameAnswer(q, state.exam.answers[q.id])));
    state.exam.completed = true;
    renderDashboardProgress();
    if (state.currentView === "progress") renderProgress();
  }
  clearInterval(state.exam.timer);
  document.getElementById("examOverlay").classList.remove("open");
  document.getElementById("examOverlay").setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
  state.exam.open = false;
}
function renderQuestion() {
  const exam = state.exam;
  const q = exam.questions[exam.index];
  if (!q) return;
  const selected = exam.answers[q.id];
  const answered = selected != null;
  const correct = sameAnswer(q, selected);
  const questionArea = document.getElementById("questionArea");
  questionArea.innerHTML = `
    <div class="question-header-line"><span><b>${String(exam.index + 1).padStart(2, "0")}</b> / ${String(exam.questions.length).padStart(2, "0")}</span><span>${q.subject} · ${q.year} 年 · ${q.type}</span></div>
    <h2 class="question-title">${escapeHTML(q.stem)}</h2>
    <div class="question-options">${q.options.map((opt, i) => {
      const isSelected = Array.isArray(selected) ? selected.includes(i) : selected === i;
      const isCorrectOption = Array.isArray(q.answer) ? q.answer.includes(i) : q.answer === i;
      let cls = isSelected ? "selected" : "";
      if (answered && isCorrectOption) cls += " correct";
      if (answered && isSelected && !isCorrectOption) cls += " wrong";
      return `<button class="option-btn ${cls}" data-option-index="${i}"><span class="option-letter">${"ABCD"[i]}</span><span>${escapeHTML(opt)}</span></button>`;
    }).join("")}</div>
    ${answered ? `<div class="question-explanation"><div class="explanation-label"><span>${correct ? "✓" : "◇"}</span>${correct ? "回答正确 · 解析" : "本题答错 · 解析"}</div><p>${escapeHTML(q.analysis)}</p><div class="explanation-related">相关知识点 <button data-explain-topic="${q.topic}">${q.topic} ↗</button></div></div>` : ""}
    <div class="question-footer"><button class="flag-btn ${exam.flags[q.id] ? "active" : ""}" id="flagQuestion">${exam.flags[q.id] ? "★ 已标记" : "☆ 标记本题"}</button><div class="question-nav"><button class="nav-btn" id="prevQuestion" ${exam.index === 0 ? "disabled" : ""}>← 上一题</button><button class="nav-btn next" id="nextQuestion">${exam.index === exam.questions.length - 1 ? "完成练习" : "下一题 →"}</button></div></div>`;
  questionArea.querySelectorAll("[data-option-index]").forEach(btn => btn.addEventListener("click", () => selectOption(q, Number(btn.dataset.optionIndex))));
  document.getElementById("prevQuestion").addEventListener("click", () => { if (exam.index > 0) { exam.index--; renderQuestion(); renderAnswerSheet(); } });
  document.getElementById("nextQuestion").addEventListener("click", () => {
    if (exam.index < exam.questions.length - 1) { exam.index++; renderQuestion(); renderAnswerSheet(); }
    else finishExam();
  });
  document.getElementById("flagQuestion").addEventListener("click", () => {
    exam.flags[q.id] = !exam.flags[q.id];
    renderQuestion(); renderAnswerSheet();
  });
  const explain = questionArea.querySelector("[data-explain-topic]");
  if (explain) explain.addEventListener("click", () => { closeExam(true); openKnowledge(explain.dataset.explainTopic); });
}
function selectOption(q, index) {
  const exam = state.exam;
  if (isMultiple(q)) {
    const current = Array.isArray(exam.answers[q.id]) ? [...exam.answers[q.id]] : [];
    const found = current.indexOf(index);
    if (found >= 0) current.splice(found, 1); else current.push(index);
    exam.answers[q.id] = current.length ? current : null;
    if (!current.length) delete exam.answers[q.id];
  } else {
    exam.answers[q.id] = index;
  }
  if (exam.answers[q.id] != null && sameAnswer(q, exam.answers[q.id])) {
    recordAnswer(q, true);
  } else if (exam.answers[q.id] != null && !isMultiple(q)) {
    recordAnswer(q, false);
  }
  renderQuestion();
  renderAnswerSheet();
}
function recordAnswer(q, correct) {
  const at = Date.now();
  state.answered[q.id] = { correct, at };
  const lastHistory = state.history[state.history.length - 1];
  if (!lastHistory || lastHistory.sessionId !== state.exam.sessionId || lastHistory.questionId !== q.id) {
    state.history.push({
      questionId: q.id,
      subject: q.subject,
      topic: q.topic,
      correct,
      at,
      sessionId: state.exam.sessionId,
      durationSeconds: state.exam.elapsed || 0,
      mode: state.exam.mode
    });
    if (state.history.length > 2000) state.history = state.history.slice(-2000);
  }
  if (!correct) {
    const existing = state.mistakes.find(m => m.questionId === q.id);
    if (existing) {
      existing.repeat = (existing.repeat || 1) + 1;
      existing.happened = "刚刚";
    } else {
      state.mistakes.unshift({
        questionId: q.id,
        reason: `本题涉及「${q.topic}」，建议回看知识点后重新作答。`,
        happened: "刚刚",
        repeat: 1
      });
    }
  }
  saveState();
}
function renderAnswerSheet() {
  const exam = state.exam;
  const answered = Object.keys(exam.answers).length;
  document.getElementById("sheetAnswered").textContent = answered;
  document.getElementById("sheetTotal").textContent = exam.questions.length;
  document.getElementById("sheetProgressBar").style.width = `${(answered / exam.questions.length) * 100}%`;
  document.getElementById("sheetGrid").innerHTML = exam.questions.map((q, i) => {
    let cls = "";
    if (exam.answers[q.id] != null) cls = "answered";
    if (i === exam.index) cls += " current";
    if (exam.answers[q.id] != null && !sameAnswer(q, exam.answers[q.id])) cls += " wrong";
    return `<button class="sheet-cell ${cls}" data-sheet-index="${i}">${i + 1}</button>`;
  }).join("");
  document.querySelectorAll("[data-sheet-index]").forEach(btn => btn.addEventListener("click", () => { exam.index = Number(btn.dataset.sheetIndex); renderQuestion(); renderAnswerSheet(); }));
}
function finishExam() {
  const exam = state.exam;
  const total = exam.questions.length;
  let correct = 0;
  exam.questions.forEach(q => {
    const isCorrect = sameAnswer(q, exam.answers[q.id]);
    if (isCorrect) correct++;
    recordAnswer(q, isCorrect);
  });
  if (state.currentView === "mistakes") renderMistakes();
  renderDashboardProgress();
  const percent = total ? Math.round(correct / total * 100) : 0;
  document.getElementById("questionArea").innerHTML = `
    <div class="result-screen">
      <div class="result-eyebrow">PRACTICE COMPLETE</div>
      <h2 class="result-title">${percent >= 80 ? "稳稳拿下这一组。" : percent >= 60 ? "已经找到抓手，再走一遍。" : "把错题留下来，明天继续。"}</h2>
      <div class="result-score"><strong>${percent}</strong><span>%</span><small>正确率</small></div>
      <div class="result-stats"><div><strong>${correct}</strong><span>答对</span></div><div><strong>${total - correct}</strong><span>答错</span></div><div><strong>${formatDuration(exam.elapsed)}</strong><span>用时</span></div></div>
      <div class="result-actions"><button class="primary-btn" id="resultClose">返回学习空间</button><button class="outline-btn" id="resultAgain">再做一组</button><button class="outline-btn" id="resultProgress">查看进度</button></div>
      <div class="result-note"><span>⌁</span> ${total - correct > 0 ? "错题已自动加入你的错题本，知识卡也已更新复习计划。" : "本组题目全部答对，相关知识点已更新复习计划。"}</div>
    </div>`;
  document.getElementById("sheetGrid").innerHTML = "";
  document.querySelector(".answer-sheet").style.display = "none";
  document.querySelector(".exam-body").classList.add("result-mode");
  document.getElementById("resultClose").addEventListener("click", () => { closeExam(true); navigateTo("dashboard"); });
  document.getElementById("resultProgress")?.addEventListener("click", () => { closeExam(true); navigateTo("progress"); });
  document.getElementById("resultAgain").addEventListener("click", () => { closeExam(true); startExam(EXAM_QUESTIONS.slice(0, 5), "随机 5 题"); });
}
function startTopicPractice(topic) {
  const questions = getTopicQuestions(topic);
  if (!questions.length) return toast("这个知识点暂无配套题目");
  navigateTo("bank");
  setTimeout(() => startExam(questions, topic), 80);
}
function startRandom(count = 5) {
  const shuffled = [...EXAM_QUESTIONS].sort(() => Math.random() - .5).slice(0, count);
  startExam(shuffled, `随机 ${count} 题`);
}

function initEvents() {
  document.querySelectorAll("[data-view]").forEach(nav => nav.addEventListener("click", e => { e.preventDefault(); navigateTo(nav.dataset.view); }));
  document.querySelectorAll("[data-view-link]").forEach(btn => btn.addEventListener("click", () => navigateTo(btn.dataset.viewLink)));
  document.querySelectorAll("[data-start-topic]").forEach(btn => btn.addEventListener("click", () => startTopicPractice(btn.dataset.startTopic)));
  document.querySelectorAll("[data-mode]").forEach(btn => btn.addEventListener("click", () => {
    if (btn.dataset.mode === "random") startRandom(20);
    else if (btn.dataset.mode === "exam") startExam([...EXAM_QUESTIONS].sort(() => Math.random() - .5).slice(0, 10), "整套模拟");
  }));
  document.getElementById("profileSwitchBtn").addEventListener("click", openProfileModal);
  document.getElementById("profileModalClose").addEventListener("click", closeProfileModal);
  document.getElementById("profileModal").addEventListener("click", e => { if (e.target.id === "profileModal") closeProfileModal(); });
  document.getElementById("createProfileForm").addEventListener("submit", e => {
    e.preventDefault();
    const input = document.getElementById("newProfileName");
    createProfile(input.value);
    input.value = "";
  });
  document.getElementById("exportAllProfilesBtn").addEventListener("click", exportAllProfiles);
  document.getElementById("exportProgressBtn").addEventListener("click", exportProgress);
  document.getElementById("exportProgressBtn2").addEventListener("click", exportProgress);
  document.getElementById("importProgressBtn").addEventListener("click", () => document.getElementById("importProgressFile").click());
  document.getElementById("importProgressBtn2").addEventListener("click", () => document.getElementById("importProgressFile").click());
  document.getElementById("importProgressFile").addEventListener("change", handleProgressImport);
  document.getElementById("searchTrigger").addEventListener("click", openSearch);
  document.getElementById("closeSearch").addEventListener("click", closeSearch);
  document.getElementById("searchInput").addEventListener("input", e => runSearch(e.target.value));
  document.getElementById("searchModal").addEventListener("click", e => { if (e.target.id === "searchModal") closeSearch(); });
  document.getElementById("knowledgeSearch").addEventListener("keydown", e => { if (e.key === "Enter") searchKnowledge(); });
  document.querySelector(".knowledge-search button").addEventListener("click", searchKnowledge);
  document.getElementById("resetFilters").addEventListener("click", () => { state.bankSubject = "all"; state.bankYear = "all"; state.bankTopic = "all"; state.bankType = "all"; state.bankPage = 1; renderBank(); });
  document.getElementById("yearFilter").addEventListener("change", e => { state.bankYear = e.target.value; state.bankPage = 1; renderBank(); });
  document.getElementById("topicFilter").addEventListener("change", e => { state.bankTopic = e.target.value; state.bankPage = 1; renderBank(); });
  document.querySelectorAll("#typeFilters .filter-chip").forEach(btn => btn.addEventListener("click", () => { state.bankType = btn.dataset.type; state.bankPage = 1; renderBank(); }));
  document.getElementById("shuffleBtn").addEventListener("click", () => { state.bankSeed++; renderBank(); toast("已经换一组排序", "试试从熟悉的题开始"); });
  document.getElementById("startExamBtn").addEventListener("click", () => startRandom(10));
  document.querySelectorAll(".mistake-filter").forEach(btn => btn.addEventListener("click", () => renderMistakes(btn.dataset.mistakeFilter)));
  document.getElementById("mistakeRandomBtn").addEventListener("click", () => {
    const randomMistakes = [...state.mistakes].sort(() => Math.random() - .5).slice(0, 5).map(m => getQuestion(m.questionId));
    startExam(randomMistakes, "错题回访");
  });
  document.getElementById("clearMasteredBtn").addEventListener("click", () => {
    if (!state.mistakes.length) return toast("错题本已经很干净了");
    if (!confirm("将当前全部待回访错题归档？归档后可在已掌握记录中查看。")) return;
    state.masteredMistakes.push(...state.mistakes);
    state.mistakes = [];
    saveState(); renderMistakes(); toast("已归档全部错题", "继续保持");
  });
  document.getElementById("reviewAllBtn").addEventListener("click", () => startTopicPractice("长期股权投资"));
  document.getElementById("examClose").addEventListener("click", () => closeExam());
  document.getElementById("examSubmit").addEventListener("click", () => {
    const unanswered = state.exam.questions.length - Object.keys(state.exam.answers).length;
    if (unanswered > 0 && !confirm(`还有 ${unanswered} 道题未作答，确定交卷吗？`)) return;
    finishExam();
  });
  document.getElementById("drawerClose").addEventListener("click", closeKnowledgeDrawer);
  document.getElementById("knowledgeDrawerBackdrop").addEventListener("click", e => { if (e.target.id === "knowledgeDrawerBackdrop") closeKnowledgeDrawer(); });
  document.getElementById("mobileMenu").addEventListener("click", () => document.querySelector(".sidebar").classList.toggle("open"));
  document.addEventListener("keydown", e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch(); }
    if (!state.exam.open && e.key.toLowerCase() === "p") navigateTo("progress");
    if (e.key === "Escape") {
      if (document.getElementById("profileModal").classList.contains("open")) closeProfileModal();
      else if (document.getElementById("searchModal").classList.contains("open")) closeSearch();
      else if (document.getElementById("knowledgeDrawerBackdrop").classList.contains("open")) closeKnowledgeDrawer();
    }
    if (state.exam.open) {
      if (e.key === "ArrowRight") document.getElementById("nextQuestion")?.click();
      if (e.key === "ArrowLeft") document.getElementById("prevQuestion")?.click();
      const number = "1234".indexOf(e.key);
      if (number >= 0) document.querySelector(`[data-option-index="${number}"]`)?.click();
    }
  });
}

loadState();
if (!appInitialized) {
  appInitialized = true;
  initEvents();
  renderSubjectNav();
  renderDashboardProgress();
  renderProgress();
  renderProfileUI();
  renderBank();
  renderKnowledge();
  renderReview();
  renderMistakes();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}
