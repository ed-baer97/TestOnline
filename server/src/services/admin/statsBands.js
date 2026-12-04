import { BANDS } from '../../domain/structure.js'
import { countedQuizAnswers, parseJson, percentCell } from './statsHelpers.js'

function sumAt(nodes, index) {
  return nodes.reduce((sum, node) => sum + Number(node.summary[index] || 0), 0)
}

function totalOf(nodes, field) {
  return nodes.reduce((sum, node) => sum + (node[field] || 0), 0)
}

function lessonTotals(nodes) {
  return {
    attempts: totalOf(nodes, 'attempts'),
    learners: totalOf(nodes, 'learners'),
    correct: totalOf(nodes, 'correct'),
    answered: totalOf(nodes, 'answered'),
  }
}

function orgLessonFold(lessonId, org, lessonOrg) {
  const stat = lessonOrg.get(lessonId)?.get(org.id)
  const users = stat ? [...stat.users.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru')) : []
  const correct = users.reduce((sum, user) => sum + user.correct, 0)
  const answered = users.reduce((sum, user) => sum + user.answered, 0)
  return {
    key: org.id,
    kind: 'organization',
    name: org.name,
    nameKk: org.nameKk,
    attempts: stat?.attempts || 0,
    learners: users.length,
    correct,
    answered,
    summary: [{ ru: org.name, kk: org.nameKk }, stat?.attempts || 0, users.length, correct],
    empty: 'нет тестируемых',
    people: users.map((user) => ({ id: user.id, name: user.name, attempts: user.attempts, correct: user.correct, answered: user.answered })),
  }
}

function districtLessonFolds(lessonId, districts, organizations, lessonOrg) {
  const known = new Set(districts.map((district) => district.id))
  const folds = districts.map((district) => {
    const groups = organizations
      .filter((org) => org.districtId === district.id)
      .map((org) => orgLessonFold(lessonId, org, lessonOrg))
    return {
      key: district.id,
      kind: 'district',
      name: district.name,
      nameKk: district.nameKk,
      ...lessonTotals(groups),
      summary: [{ ru: district.name, kk: district.nameKk }, sumAt(groups, 1), sumAt(groups, 2), sumAt(groups, 3)],
      groupColumns: ['Организация', 'Попытки', 'Тестируемые', 'Верных ответов'],
      empty: 'Нет организаций',
      groups,
    }
  })
  const loose = organizations.filter((org) => !org.districtId || !known.has(org.districtId))
  if (loose.length) {
    const groups = loose.map((org) => orgLessonFold(lessonId, org, lessonOrg))
    folds.push({
      key: 'none',
      kind: 'district',
      name: '—',
      nameKk: '',
      ...lessonTotals(groups),
      summary: ['—', sumAt(groups, 1), sumAt(groups, 2), sumAt(groups, 3)],
      groupColumns: ['Организация', 'Попытки', 'Тестируемые', 'Верных ответов'],
      empty: 'Нет организаций',
      groups,
    })
  }
  return folds
}

export function buildLessonBands(lessonRows, districts, organizations, lessonOrg) {
  return BANDS.map((band) => {
    const groups = lessonRows.filter((row) => row[band.id]).map((row) => {
      const places = districtLessonFolds(row.id, districts, organizations, lessonOrg)
      return {
        key: row.id,
        kind: 'lesson',
        name: row.title,
        nameKk: row.title_kk || '',
        ...lessonTotals(places),
        summary: [{ ru: row.title, kk: row.title_kk || '' }, sumAt(places, 1), sumAt(places, 2), sumAt(places, 3)],
        groupColumns: ['Район', 'Попытки', 'Тестируемые', 'Верных ответов'],
        empty: 'Нет районов',
        groups: places,
      }
    })
    return {
      key: band.id,
      kind: 'band',
      name: band.label,
      nameKk: '',
      ...lessonTotals(groups),
      summary: [band.label, groups.length, sumAt(groups, 1), sumAt(groups, 3)],
      groupColumns: ['Урок', 'Попытки', 'Тестируемые', 'Верных ответов'],
      empty: 'Нет уроков',
      groups,
    }
  })
}

function quizPlayerSlot(bucket, name) {
  const label = String(name || '').trim() || '—'
  const key = label.toLowerCase()
  let user = bucket.users.get(key)
  if (!user) {
    user = { name: label, runs: 0, correct: 0, answered: 0 }
    bucket.users.set(key, user)
  }
  return user
}

export function notePublicQuiz(byId, row, runs, quizPublic) {
  const stat = { runs: runs.length, users: new Map() }
  for (const result of runs) {
    const seated = parseJson(result.players, [])
    if (!Array.isArray(seated)) continue
    for (const player of seated) {
      const user = quizPlayerSlot(stat, player.name)
      const counts = countedQuizAnswers(byId, player)
      user.runs += 1
      user.correct += counts.correct
      user.answered += counts.answered
    }
  }
  quizPublic.set(row.id, stat)
}

function bandForQuizPlayer(result, player, peopleById, learnersByName) {
  if (BANDS.some((band) => band.id === result.band)) return result.band
  const person = player?.userId ? peopleById.get(player.userId) : null
  if (person?.band) return person.band
  const key = `${result.organization_id}\n${String(player?.name || '').trim().toLowerCase()}`
  const known = [...new Set(learnersByName.get(key) || [])]
  if (known.length === 1) return known[0]
  return 'unplaced'
}

function privateQuizBucket(quizPrivate, quizId, bandId, orgId) {
  let byBand = quizPrivate.get(quizId)
  if (!byBand) {
    byBand = new Map()
    quizPrivate.set(quizId, byBand)
  }
  let byOrg = byBand.get(bandId)
  if (!byOrg) {
    byOrg = new Map()
    byBand.set(bandId, byOrg)
  }
  let bucket = byOrg.get(orgId)
  if (!bucket) {
    bucket = { runs: 0, users: new Map() }
    byOrg.set(orgId, bucket)
  }
  return bucket
}

export function notePrivateQuiz(byId, row, result, quizPrivate, peopleById, learnersByName) {
  const seated = parseJson(result.players, [])
  const players = Array.isArray(seated) ? seated : []
  const orgId = result.organization_id
  if (!players.length) {
    privateQuizBucket(quizPrivate, row.id, result.band || 'unplaced', orgId).runs += 1
    return
  }
  const seen = new Set()
  for (const player of players) {
    const band = bandForQuizPlayer(result, player, peopleById, learnersByName)
    const bucket = privateQuizBucket(quizPrivate, row.id, band, orgId)
    const mark = `${band}\n${orgId}`
    if (!seen.has(mark)) {
      seen.add(mark)
      bucket.runs += 1
    }
    const user = quizPlayerSlot(bucket, player.name)
    const counts = countedQuizAnswers(byId, player)
    user.runs += 1
    user.correct += counts.correct
    user.answered += counts.answered
  }
}

function quizTotals(nodes) {
  return {
    runs: totalOf(nodes, 'runs'),
    participants: totalOf(nodes, 'participants'),
    correct: totalOf(nodes, 'correct'),
    answered: totalOf(nodes, 'answered'),
  }
}

function quizPeopleFold(stat, title) {
  const users = stat ? [...stat.users.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru')) : []
  const correct = users.reduce((sum, user) => sum + user.correct, 0)
  const answered = users.reduce((sum, user) => sum + user.answered, 0)
  const label = title.label
  return {
    key: title.key,
    kind: title.kind,
    name: typeof label === 'object' ? label.ru : label,
    nameKk: typeof label === 'object' ? label.kk || '' : '',
    runs: stat?.runs || 0,
    participants: users.length,
    correct,
    answered,
    summary: [title.label, stat?.runs || 0, users.length, correct, percentCell(correct, answered)],
    empty: 'нет участников',
    people: users.map((user) => ({ name: user.name, runs: user.runs, correct: user.correct, answered: user.answered })),
  }
}

function quizDistrictFolds(byOrg, districts, organizations) {
  const known = new Set(districts.map((district) => district.id))
  const folds = districts.map((district) => {
    const groups = organizations
      .filter((org) => org.districtId === district.id)
      .map((org) => quizPeopleFold(byOrg.get(org.id), { key: org.id, kind: 'organization', label: { ru: org.name, kk: org.nameKk } }))
    const sums = quizTotals(groups)
    return {
      key: district.id,
      kind: 'district',
      name: district.name,
      nameKk: district.nameKk,
      ...sums,
      summary: [{ ru: district.name, kk: district.nameKk }, sumAt(groups, 1), sumAt(groups, 2), sums.correct, percentCell(sums.correct, sums.answered)],
      groupColumns: ['Организация', 'Запуски', 'Участники', 'Верных ответов', '%'],
      empty: 'Нет организаций',
      groups,
    }
  })
  const loose = organizations.filter((org) => !org.districtId || !known.has(org.districtId))
  if (loose.length) {
    const groups = loose.map((org) => quizPeopleFold(byOrg.get(org.id), { key: org.id, kind: 'organization', label: { ru: org.name, kk: org.nameKk } }))
    const sums = quizTotals(groups)
    folds.push({
      key: 'none',
      kind: 'district',
      name: '—',
      nameKk: '',
      ...sums,
      summary: ['—', sumAt(groups, 1), sumAt(groups, 2), sums.correct, percentCell(sums.correct, sums.answered)],
      groupColumns: ['Организация', 'Запуски', 'Участники', 'Верных ответов', '%'],
      empty: 'Нет организаций',
      groups,
    })
  }
  return folds
}

function quizBandNode(key, name, groups, columns) {
  const sums = quizTotals(groups)
  return {
    key,
    kind: 'band',
    name,
    nameKk: '',
    ...sums,
    summary: [name, groups.length, sumAt(groups, 1), sums.correct, percentCell(sums.correct, sums.answered)],
    groupColumns: columns,
    empty: 'Нет квизов',
    groups,
  }
}

function quizPlacesNode(row, places) {
  const sums = quizTotals(places)
  return {
    key: row.id,
    kind: 'quiz',
    name: row.title,
    nameKk: '',
    ...sums,
    summary: [row.title, sumAt(places, 1), sumAt(places, 2), sums.correct, percentCell(sums.correct, sums.answered)],
    groupColumns: ['Район', 'Запуски', 'Участники', 'Верных ответов', '%'],
    empty: 'Нет районов',
    groups: places,
  }
}

export function buildQuizBands(quizRows, districts, organizations, quizPrivate, quizPublic) {
  const columns = ['Квиз', 'Запуски', 'Участники', 'Верных ответов', '%']
  const publicGroups = quizRows
    .filter((row) => !row.deleted)
    .map((row) => quizPeopleFold(quizPublic.get(row.id), { key: row.id, kind: 'quiz', label: row.title }))
  const bands = BANDS.map((band) => {
    const groups = quizRows
      .filter((row) => quizPrivate.get(row.id)?.has(band.id))
      .map((row) => quizPlacesNode(row, quizDistrictFolds(quizPrivate.get(row.id).get(band.id), districts, organizations)))
    return quizBandNode(band.id, band.label, groups, columns)
  })
  const unplaced = quizRows
    .filter((row) => quizPrivate.get(row.id)?.has('unplaced'))
    .map((row) => quizPlacesNode(row, quizDistrictFolds(quizPrivate.get(row.id).get('unplaced'), districts, organizations)))
  if (unplaced.length) bands.push(quizBandNode('unplaced', 'Без группы', unplaced, columns))
  return [quizBandNode('public', 'Публичные', publicGroups, columns), ...bands]
}
