// Keeps an online race going while the browser tab is hidden (browsers slow the page itself down).
setInterval(() => postMessage(0), 33);
