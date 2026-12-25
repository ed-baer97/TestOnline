export function homeFor(role) {
  if (role === 'learner' || role === 'employee') return '/learn'
  if (role === 'host') return '/host'
  return '/admin'
}

export function roleLabel(role) {
  return {
    super: 'Суперглавный',
    regional: 'Администратор региона',
    org: 'Администратор организации',
    learner: 'Тестируемый',
    employee: 'Сотрудник',
    host: 'Ведущий',
  }[role] || 'Аккаунт'
}
