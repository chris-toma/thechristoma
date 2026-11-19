// Applies the saved theme before first paint to avoid a flash; loaded blocking in <head>.
try {
  const theme = localStorage.getItem('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  // Storage unavailable: follow the system preference.
}
