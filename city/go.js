// The atlas had this address before.
location.replace(({"groningen": "../groningen/", "long-beach": "../longbeach/", "santa-barbara": "../santabarbara/"})[new URLSearchParams(location.search).get("city")] ?? "../");
