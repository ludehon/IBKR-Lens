function openTradeLens() {
  chrome.tabs.create({url: chrome.runtime.getURL('index.html')});
}

chrome.action.onClicked.addListener(openTradeLens);
chrome.runtime.onInstalled.addListener(({reason}) => {
  if (reason === 'install') openTradeLens();
});
