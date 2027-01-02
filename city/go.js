// The atlas had this address before.
location.replace(({"groningen": "../groningen/", "long-beach": "../longbeach/", "santa-barbara": "../santabarbara/", "pasadena": "../pasadena/", "downtown-la": "../downtownla/"})[new URLSearchParams(location.search).get("city")] ?? "../");
