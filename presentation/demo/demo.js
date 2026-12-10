const demo = window.SAQBOL_DEMO
const page = document.body.dataset.page
const app = document.querySelector("#app")

const copy = {
  ru: {
    lead: "Демонстрация без входа: ролик, затем тест. Вопросы взяты с сервера.",
    videoHint: "Положите ролик в папку videos под этим именем. Пока файла нет, тест уже можно пройти.",
    toTest: "К тесту",
    test: "Тест",
    question: "Вопрос",
    of: "из",
    check: "Проверить",
    again: "Пройти ещё раз",
    result: "Результат",
    next: "Следующий урок",
    back: "К списку",
    quizTitle: "Квиз для зала",
    quizLead: "Тот же набор вопросов, что на сервере. Имя нужно только на экране, учётная запись не требуется.",
    start: "Начать",
    name: "Имя на экране",
    guest: "Гость",
    show: "Дальше",
    correct: "Верно",
    wrong: "Мимо",
    time: "Время вышло",
    points: "очков",
    finish: "Итог",
    questions: "вопр.",
    langName: "Рус",
  },
  kk: {
    lead: "Кірусіз көрсетілім: ролик, содан кейін тест. Сұрақтар серверден алынған.",
    videoHint: "Роликті videos папкасына осы атпен салыңыз. Файл болмаса да, тестті қазір өтуге болады.",
    toTest: "Тестке",
    test: "Тест",
    question: "Сұрақ",
    of: "/",
    check: "Тексеру",
    again: "Қайта өту",
    result: "Нәтиже",
    next: "Келесі сабақ",
    back: "Тізімге",
    quizTitle: "Залға арналған квиз",
    quizLead: "Сервердегі сұрақтар. Есім тек экранда керек, тіркелгі қажет емес.",
    start: "Бастау",
    name: "Экрандағы есім",
    guest: "Қонақ",
    show: "Келесі",
    correct: "Дұрыс",
    wrong: "Қате",
    time: "Уақыт бітті",
    points: "ұпай",
    finish: "Қорытынды",
    questions: "сұрақ",
    langName: "Қаз",
  },
}

let lang = localStorage.getItem("saqbol-demo-lang") === "kk" ? "kk" : "ru"

function t(key) {
  return copy[lang][key] || copy.ru[key]
}

function setLang(next) {
  lang = next === "kk" ? "kk" : "ru"
  localStorage.setItem("saqbol-demo-lang", lang)
  document.documentElement.lang = lang
  lessonState.index = 0
  lessonState.answers = {}
  lessonState.checked = false
  render()
}

function lessonPack(lesson) {
  const pack = lesson[lang]
  if (pack && pack.questions.length) return pack
  return lesson.ru.questions.length ? lesson.ru : lesson.kk
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function videoSrc(name) {
  return `videos/${encodeURIComponent(name)}`
}

function sectionOf(id) {
  return demo.sections.find((section) => section.lessons.includes(id))
}

function neighbors(id) {
  const section = sectionOf(id)
  if (!section) return { prev: null, next: null }
  const index = section.lessons.indexOf(id)
  return {
    prev: section.lessons[index - 1] || null,
    next: section.lessons[index + 1] || null,
  }
}

function shell(inner) {
  const quizLabel = lang === "kk" ? "Квиз" : "Квиз"
  app.innerHTML = `
    <header class="bar">
      <a class="brand" href="index.html">
        <img src="../../client/public/department-logo.png" alt="">
        <strong>Saqbol</strong>
      </a>
      <div class="actions">
        <a class="ghost ${page === "quiz" ? "on" : ""}" href="quiz.html">${quizLabel}</a>
        <div class="lang">
          <button type="button" data-lang="ru" class="${lang === "ru" ? "on" : ""}">Рус</button>
          <button type="button" data-lang="kk" class="${lang === "kk" ? "on" : ""}">Қаз</button>
        </div>
      </div>
    </header>
    ${inner}
  `
  app.querySelectorAll("[data-lang]").forEach((button) => {
    button.addEventListener("click", () => setLang(button.dataset.lang))
  })
}

function renderCatalog() {
  const blocks = demo.sections.map((section) => {
    const cards = section.lessons.map((id) => {
      const lesson = demo.lessons[id]
      const pack = lessonPack(lesson)
      const both = lesson.ru.questions.length && lesson.kk.questions.length ? " · Рус · Қаз" : ""
      return `<a class="card" href="lesson.html#${id}">
        <strong>${escapeHtml(pack.title)}</strong>
        <p class="muted">${pack.questions.length} ${t("questions")}${both}</p>
      </a>`
    }).join("")
    return `<section class="section"><h2>${escapeHtml(section.name)}</h2><div class="cards">${cards}</div></section>`
  }).join("")
  const quizzes = demo.quizzes.map((quiz) => `
    <a class="card" href="quiz.html#${quiz.id}">
      <strong>${escapeHtml(quiz.title)}</strong>
      <p class="muted">${quiz.questions.length} ${t("questions")} · ${quiz.lang === "kk" ? "Қаз" : "Рус"}</p>
    </a>
  `).join("")
  shell(`
    <section class="hero">
      <p class="kicker">Saqbol</p>
      <h1>${lang === "kk" ? "Алдымен ойлан, содан кейін аударыңыз" : "Сначала подумай, потом переводи"}</h1>
      <p class="lead">${t("lead")}</p>
    </section>
    ${blocks}
    <section class="section">
      <h2>${t("quizTitle")}</h2>
      <p class="lead">${t("quizLead")}</p>
      <div class="cards">${quizzes}</div>
    </section>
  `)
}

const lessonState = { index: 0, answers: {}, checked: false }

function lessonTestHtml(pack, id) {
  const question = pack.questions[lessonState.index]
  const total = pack.questions.length
  const nextId = neighbors(id).next
  const nextLesson = nextId ? lessonPack(demo.lessons[nextId]) : null
  const steps = pack.questions.map((_, step) => {
    const picked = lessonState.answers[step]
    let cls = ""
    if (step === lessonState.index) cls += " on"
    if (lessonState.checked && picked != null) cls += picked === pack.questions[step].correctIndex ? " good" : " bad"
    else if (picked != null) cls += " done"
    return `<button type="button" class="${cls}" data-step="${step}">${step + 1}</button>`
  }).join("")
  const choices = question.options.map((option, optionIndex) => {
    let cls = "choice"
    if (lessonState.answers[lessonState.index] === optionIndex) cls += " on"
    if (lessonState.checked) {
      if (optionIndex === question.correctIndex) cls += " good"
      else if (lessonState.answers[lessonState.index] === optionIndex) cls += " bad"
    }
    return `<button type="button" class="${cls}" data-option="${optionIndex}" ${lessonState.checked ? "disabled" : ""}>
      <span class="mark">${optionIndex + 1}</span>
      <span>${escapeHtml(option)}</span>
    </button>`
  }).join("")
  const score = pack.questions.filter((item, index) => lessonState.answers[index] === item.correctIndex).length
  return `
    <form class="panel" id="test">
      <div class="panel-head">
        <h2>${t("test")}</h2>
        <span class="muted">${t("question")} ${lessonState.index + 1} ${t("of")} ${total}</span>
      </div>
      ${lessonState.checked ? `<p class="score">${t("result")}: ${score} ${t("of")} ${total}</p>` : ""}
      <p class="question">${escapeHtml(question.text)}</p>
      <div class="choices">${choices}</div>
      <div class="test-nav" style="margin-top:16px">
        <button class="ghost" type="button" data-prev ${lessonState.index === 0 ? "disabled" : ""}>${lang === "kk" ? "Артқа" : "Назад"}</button>
        <div class="steps">${steps}</div>
        <div class="actions">
          ${lessonState.checked ? `<button class="ghost" type="button" data-again>${t("again")}</button>` : `<button class="primary" type="button" data-check>${t("check")}</button>`}
          ${lessonState.index < total - 1 ? `<button class="ghost" type="button" data-next>${lang === "kk" ? "Келесі" : "Дальше"}</button>` : ""}
          ${lessonState.checked && nextLesson ? `<a class="primary" href="lesson.html#${nextId}">${t("next")}</a>` : ""}
        </div>
      </div>
    </form>`
}

function bindLesson(pack, id) {
  const total = pack.questions.length
  app.querySelectorAll("[data-option]").forEach((button) => {
    button.addEventListener("click", () => {
      lessonState.answers[lessonState.index] = Number(button.dataset.option)
      renderLesson()
    })
  })
  app.querySelectorAll("[data-step]").forEach((button) => {
    button.addEventListener("click", () => {
      lessonState.index = Number(button.dataset.step)
      renderLesson()
    })
  })
  app.querySelector("[data-prev]")?.addEventListener("click", () => {
    lessonState.index = Math.max(0, lessonState.index - 1)
    renderLesson()
  })
  app.querySelector("[data-next]")?.addEventListener("click", () => {
    lessonState.index = Math.min(total - 1, lessonState.index + 1)
    renderLesson()
  })
  app.querySelector("[data-check]")?.addEventListener("click", () => {
    lessonState.checked = true
    renderLesson()
  })
  app.querySelector("[data-again]")?.addEventListener("click", () => {
    lessonState.index = 0
    lessonState.answers = {}
    lessonState.checked = false
    renderLesson()
  })
}

function renderLesson() {
  const id = location.hash.replace("#", "")
  const lesson = demo.lessons[id]
  if (!lesson) {
    location.href = "index.html"
    return
  }
  const pack = lessonPack(lesson)
  if (lessonState.index >= pack.questions.length) lessonState.index = 0
  const video = app.querySelector("video")
  if (video && video.dataset.lesson === id && video.dataset.lang === (pack === lesson.kk ? "kk" : "ru")) {
    const test = app.querySelector("#test")
    test.outerHTML = lessonTestHtml(pack, id)
    bindLesson(pack, id)
    return
  }
  const file = pack.video || ""
  const packLang = pack === lesson.kk ? "kk" : "ru"
  shell(`
    <nav class="crumbs"><a href="index.html">${t("back")}</a></nav>
    <h1 class="lesson-title">${escapeHtml(pack.title)}</h1>
    <div class="player">
      <video controls playsinline data-lesson="${id}" data-lang="${packLang}" src="${file ? videoSrc(file) : ""}"></video>
      <div class="empty">
        <p class="muted">${t("videoHint")}</p>
        <code>videos/${escapeHtml(file || "урок.mp4")}</code>
      </div>
    </div>
    <p><a class="primary" href="#test">${t("toTest")}</a></p>
    ${lessonTestHtml(pack, id)}
  `)
  const player = app.querySelector("video")
  const empty = app.querySelector(".empty")
  player.addEventListener("loadeddata", () => { empty.hidden = true })
  player.addEventListener("error", () => { empty.hidden = false })
  bindLesson(pack, id)
}

const quizState = {
  phase: "pick",
  quizId: "",
  name: "",
  index: 0,
  score: 0,
  picked: null,
  revealed: false,
  startedAt: 0,
  left: 1,
  timer: 0,
}

function stopQuizTimer() {
  if (quizState.timer) cancelAnimationFrame(quizState.timer)
  quizState.timer = 0
}

function currentQuiz() {
  return demo.quizzes.find((quiz) => quiz.id === quizState.quizId) || demo.quizzes[0]
}

function pointsFor(elapsedMs, limitSec) {
  const total = limitSec * 1000
  const elapsed = Math.min(Math.max(elapsedMs, 0), total)
  return Math.round((1 - elapsed / total / 2) * 1000)
}

function renderQuiz() {
  const hash = location.hash.replace("#", "")
  if (quizState.phase === "pick") {
    const cards = demo.quizzes.map((quiz) => `
      <button class="card" type="button" data-quiz="${quiz.id}">
        <strong>${escapeHtml(quiz.title)}</strong>
        <span class="muted">${quiz.questions.length} ${t("questions")} · ${quiz.lang === "kk" ? "Қаз" : "Рус"}</span>
      </button>
    `).join("")
    shell(`
      <section class="hero">
        <p class="kicker">${t("quizTitle")}</p>
        <h1>${t("quizTitle")}</h1>
        <p class="lead">${t("quizLead")}</p>
        <label class="name">${t("name")}
          <input id="player-name" value="${escapeHtml(quizState.name)}" placeholder="${t("guest")}">
        </label>
      </section>
      <div class="cards">${cards}</div>
    `)
    const input = app.querySelector("#player-name")
    app.querySelectorAll("[data-quiz]").forEach((button) => {
      button.addEventListener("click", () => {
        quizState.name = input.value.trim() || t("guest")
        quizState.quizId = button.dataset.quiz
        quizState.phase = "ask"
        quizState.index = 0
        quizState.score = 0
        quizState.picked = null
        quizState.revealed = false
        location.hash = button.dataset.quiz
        renderQuiz()
      })
    })
    if (hash && demo.quizzes.some((quiz) => quiz.id === hash) && !quizState.quizId) {
      quizState.quizId = hash
    }
    return
  }

  const quiz = currentQuiz()
  const question = quiz.questions[quizState.index]
  const limit = question.timeLimit || 20
  if (!quizState.startedAt) quizState.startedAt = performance.now()
  const choices = question.options.map((option, optionIndex) => {
    let cls = "choice"
    if (quizState.picked === optionIndex) cls += " on"
    if (quizState.revealed) {
      if (optionIndex === question.correctIndex) cls += " good"
      else if (quizState.picked === optionIndex) cls += " bad"
    }
    return `<button type="button" class="${cls}" data-option="${optionIndex}" ${quizState.revealed ? "disabled" : ""}>
      <span class="mark">${optionIndex + 1}</span><span>${escapeHtml(option)}</span>
    </button>`
  }).join("")
  const verdict = !quizState.revealed
    ? ""
    : quizState.picked === question.correctIndex
      ? t("correct")
      : quizState.picked == null
        ? t("time")
        : t("wrong")
  shell(`
    <nav class="crumbs"><a href="quiz.html" id="quiz-back">${t("back")}</a></nav>
    <div class="panel-head">
      <div>
        <p class="kicker">${escapeHtml(quiz.title)}</p>
        <h2>${escapeHtml(quizState.name || t("guest"))}</h2>
      </div>
      <div class="clock" id="clock">${limit}</div>
    </div>
    <div class="timer-track"><span id="bar"></span></div>
    <p class="muted">${t("question")} ${quizState.index + 1} ${t("of")} ${quiz.questions.length} · ${quizState.score} ${t("points")}</p>
    <p class="question">${escapeHtml(question.text)}</p>
    ${verdict ? `<p class="score">${verdict}</p>` : ""}
    <div class="choices">${choices}</div>
    ${quizState.revealed ? `<p><button class="primary" type="button" id="quiz-next">${quizState.index === quiz.questions.length - 1 ? t("finish") : t("show")}</button></p>` : ""}
  `)
  app.querySelector("#quiz-back").addEventListener("click", (event) => {
    event.preventDefault()
    stopQuizTimer()
    quizState.phase = "pick"
    quizState.startedAt = 0
    location.hash = ""
    renderQuiz()
  })
  app.querySelectorAll("[data-option]").forEach((button) => {
    button.addEventListener("click", () => revealQuiz(Number(button.dataset.option)))
  })
  app.querySelector("#quiz-next")?.addEventListener("click", advanceQuiz)
  if (!quizState.revealed) tickQuiz(limit)
}

function revealQuiz(optionIndex) {
  if (quizState.revealed) return
  const quiz = currentQuiz()
  const question = quiz.questions[quizState.index]
  const limit = question.timeLimit || 20
  const elapsed = performance.now() - quizState.startedAt
  quizState.picked = optionIndex
  quizState.revealed = true
  if (optionIndex === question.correctIndex && elapsed < limit * 1000) {
    quizState.score += pointsFor(elapsed, limit)
  }
  stopQuizTimer()
  renderQuiz()
}

function advanceQuiz() {
  const quiz = currentQuiz()
  stopQuizTimer()
  if (quizState.index >= quiz.questions.length - 1) {
    quizState.phase = "done"
    renderQuizDone()
    return
  }
  quizState.index += 1
  quizState.picked = null
  quizState.revealed = false
  quizState.startedAt = 0
  renderQuiz()
}

function tickQuiz(limit) {
  const bar = app.querySelector("#bar")
  const clock = app.querySelector("#clock")
  const frame = (now) => {
    if (quizState.revealed || quizState.phase !== "ask") return
    const elapsed = now - quizState.startedAt
    const left = Math.max(0, limit * 1000 - elapsed)
    if (bar) bar.style.transform = `scaleX(${left / (limit * 1000)})`
    if (clock) clock.textContent = String(Math.ceil(left / 1000))
    if (left <= 0) {
      revealQuiz(null)
      return
    }
    quizState.timer = requestAnimationFrame(frame)
  }
  quizState.timer = requestAnimationFrame(frame)
}

function renderQuizDone() {
  const quiz = currentQuiz()
  const max = quiz.questions.reduce((sum, question) => sum + 1000, 0)
  shell(`
    <section class="hero">
      <p class="kicker">${escapeHtml(quiz.title)}</p>
      <h1>${escapeHtml(quizState.name || t("guest"))}</h1>
      <p class="score">${quizState.score} ${t("points")}</p>
      <p class="muted">${t("of")} ${max}</p>
      <p><button class="primary" type="button" id="quiz-restart">${t("again")}</button></p>
    </section>
  `)
  app.querySelector("#quiz-restart").addEventListener("click", () => {
    quizState.phase = "pick"
    quizState.score = 0
    quizState.index = 0
    quizState.startedAt = 0
    location.hash = ""
    renderQuiz()
  })
}

function render() {
  stopQuizTimer()
  document.documentElement.lang = lang
  if (page === "lesson") renderLesson()
  else if (page === "quiz") {
    if (quizState.phase === "done") renderQuizDone()
    else renderQuiz()
  } else renderCatalog()
}

window.addEventListener("hashchange", () => {
  if (page === "lesson") {
    lessonState.index = 0
    lessonState.answers = {}
    lessonState.checked = false
  }
  render()
})

render()
