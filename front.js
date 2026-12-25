// The skate app was here before. Its shared links, and the app on somebody's home screen, still go to the skate app.
if (/^#(way|spot)=/.test(location.hash) || matchMedia("(display-mode: standalone)").matches || navigator.standalone) location.replace("skate.html" + location.hash);
