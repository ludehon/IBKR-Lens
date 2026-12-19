const systemTheme=window.matchMedia('(prefers-color-scheme: dark)');
let themeChoice;
try{themeChoice=localStorage.getItem('tradelens.theme')}catch{}
document.documentElement.classList.toggle('dark',themeChoice?themeChoice==='dark':systemTheme.matches);
