// The first skate app was here before. Links to a route or a spot that somebody shared then still open there.
if (/^#(way|spot)=/.test(location.hash)) location.replace("skate.html" + location.hash);
