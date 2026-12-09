try {
  var saved = localStorage.getItem('theme')
  var theme = saved === 'light' || saved === 'dark'
    ? saved
    : (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
  document.documentElement.dataset.theme = theme
  var meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f4f8fc' : '#071422')
  var lang = localStorage.getItem('lang')
  if (lang === 'kk') {
    document.documentElement.lang = 'kk'
    document.title = 'Saqbol — қаржылық қауіпсіздік'
  }
} catch {
  // ignore
}
