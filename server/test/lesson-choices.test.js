import assert from 'node:assert/strict'
import test from 'node:test'
import { applyLessonChoices, lessonPack } from '../src/services/admin/statsHelpers.js'

function lesson(correctIndex) {
  return lessonPack({
    id: 'lesson-1',
    title: 'Урок',
    title_kk: 'Сабақ',
    questions: JSON.stringify([{
      id: 'q1',
      text: 'Сколько будет 2+2?',
      correctIndex,
      options: [{ text: '4' }, { text: '5' }],
    }]),
    questions_kk: '[]',
  })
}

test('доли и ошибки урока считаются по текущему ключу и совпадают между срезами', () => {
  const packs = new Map([['lesson-1', lesson(1)]])
  const graded = applyLessonChoices([
    {
      lesson_id: 'lesson-1',
      region_id: 'region-1',
      organization_id: 'org-1',
      district_id: 'district-1',
      user_id: 'user-1',
      lang: 'ru',
      question_id: 'q1',
      chosen: 0,
      cnt: 3,
    },
    {
      lesson_id: 'lesson-1',
      region_id: 'region-1',
      organization_id: 'org-1',
      district_id: 'district-1',
      user_id: 'user-2',
      lang: 'ru',
      question_id: 'q1',
      chosen: 1,
      cnt: 2,
    },
    {
      lesson_id: 'lesson-1',
      region_id: 'region-1',
      organization_id: 'org-1',
      district_id: 'district-1',
      user_id: 'user-1',
      lang: 'ru',
      question_id: 'deleted',
      chosen: 0,
      cnt: 4,
    },
  ], packs)

  const expected = { correct: 2, answered: 5 }
  assert.deepEqual(graded.lessons.get('lesson-1'), expected)
  assert.deepEqual(graded.orgs.get('org-1'), expected)
  assert.deepEqual(graded.districts.get('district-1'), expected)
  assert.deepEqual(graded.regions.get('region-1'), expected)
  assert.deepEqual(graded.lessonOrgs.get('lesson-1\0org-1'), expected)
  assert.deepEqual(graded.users.get('user-1'), { correct: 0, answered: 3 })
  assert.deepEqual(graded.users.get('user-2'), { correct: 2, answered: 2 })

  const mistake = [...graded.mistakes.values()][0]
  assert.equal(mistake.correct, expected.correct)
  assert.equal(mistake.wrong, expected.answered - expected.correct)
  assert.equal(mistake.correct + mistake.wrong, expected.answered)
})
