/**
 * FIL-I65-1 · two fictitious accounts for El laboratorio, so the lab runs on the local Postgres
 * with no production row anywhere. Real TMDB ids, names, years, posters and genres (public TMDB
 * metadata), so fichas render and rankings have facts to read.
 *
 * - Niña: children's films only (animation and family), 30 watched with stars, 30 saved.
 * - Cinéfila: auteur and comedy heavy, 30 watched with stars (a few low), 30 saved.
 *
 * Passwords are local test values; they never go to Plania, PRs or chat.
 */

export type LabFilm = {
  tmdbId: number;
  name: string;
  year: number;
  posterPath: string;
  genres: number[];
  originalName?: string;
  /** Stars 1–10 when watched; null = saved for later. */
  rating: number | null;
};

export type LabAccount = {
  id: string;
  email: string;
  password: string;
  name: string;
  platforms: Array<"NETFLIX" | "PRIME" | "MAX" | "DISNEY" | "MUBI" | "APPLE">;
  films: LabFilm[];
};

/** TMDB genre names (es-MX) for the ids used here. */
export const LAB_GENRE_NAMES: Record<number, string> = {
  12: "Aventura",
  14: "Fantasía",
  16: "Animación",
  18: "Drama",
  27: "Terror",
  28: "Acción",
  35: "Comedia",
  37: "Western",
  53: "Suspense",
  80: "Crimen",
  878: "Ciencia ficción",
  9648: "Misterio",
  10749: "Romance",
  10751: "Familia",
  10752: "Bélica",
  10770: "Película de TV",
};

type Row = [tmdbId: number, name: string, year: number, posterPath: string, genres: number[], rating: number | null, originalName?: string];
const films = (rows: Row[]): LabFilm[] =>
  rows.map(([tmdbId, name, year, posterPath, genres, rating, originalName]) => ({ tmdbId, name, year, posterPath, genres, rating, originalName }));

export const NINA: LabAccount = {
  id: "cmlab0nina00000000000001",
  email: "nina@laboratorio.test",
  password: "laboratorio-nina-2026",
  name: "Niña Laboratorio",
  platforms: ["DISNEY", "NETFLIX", "PRIME"],
  films: films([
    // Watched, with stars.
    [12, "Buscando a Nemo", 2003, "/kffFhbSRF20sY7DiqWcFWAxi58K.jpg", [16, 10751, 12], 10, "Finding Nemo"],
    [425, "La era de hielo", 2002, "/j52ufQ4Y5QIESpCdgSN3MVNvZOK.jpg", [16, 35, 10751, 12], 8, "Ice Age"],
    [585, "Monsters, Inc.", 2001, "/w4EJRJNyKcMQns8dUbBeKayi9DT.jpg", [16, 35, 10751, 14], 10],
    [808, "Shrek", 2001, "/5G1RjHMSt7nYONqCqSwFlP87Ckk.jpg", [16, 35, 14, 12, 10751], 9],
    [809, "Shrek 2", 2004, "/knRt4E8KyfwEv0SVu9LsLvD28IQ.jpg", [16, 35, 10751, 14, 10749], 9],
    [862, "Toy Story", 1995, "/p05ZMpMiigegGLqS5XxnmyG15iH.jpg", [10751, 35, 16, 12], 10],
    [863, "Toy Story 2", 1999, "/ig04sol7lYflNuEsoAjKGjf5hIL.jpg", [16, 35, 10751], 9],
    [920, "Cars: Una aventura sobre ruedas", 2006, "/oWNiWzEG8R94dXwXbYtm5YBqmRQ.jpg", [16, 12, 35, 10751], 10, "Cars"],
    [950, "La era de hielo 2", 2006, "/gs84R3mH9dUz56jvE6KcosRSNub.jpg", [16, 10751, 35, 12], 7, "Ice Age: The Meltdown"],
    [953, "Madagascar", 2005, "/zrV5GnfCcLWzyjrFgYTpjQPRMfl.jpg", [12, 16, 35, 10751], 9],
    [2062, "Ratatouille", 2007, "/nGUelOVetiRpY2wTBMHTbrTIGYC.jpg", [16, 35, 10751, 14], 8],
    [8587, "El rey león", 1994, "/b0MxU37dNmMwKtoPVYPKOZSIrIn.jpg", [16, 10751, 18], 10, "The Lion King"],
    [9502, "Kung Fu Panda", 2008, "/zcORJ8s9zsBjvKxP0k4FASQSjpf.jpg", [28, 16, 35, 10751], 9],
    [10020, "La Bella y La Bestia", 1991, "/1FxMtEUc6DP1MXsTBftOFaoCVVO.jpg", [10749, 10751, 16, 14], 8, "Beauty and the Beast"],
    [10191, "Cómo Entrenar A Tu Dragón", 2010, "/vUF9bN3pT99IgdRMSInG0YSqPCN.jpg", [14, 12, 16, 10751], 10, "How to Train Your Dragon"],
    [10193, "Toy Story 3", 2010, "/ntoCb04GqfsGHyeGvYygvWp4VMP.jpg", [16, 10751, 35], 9],
    [10681, "WALL-E", 2008, "/m3gKwcubqhN8J7pLcMcCDY1YJLJ.jpg", [16, 10751, 878], 7, "WALL·E"],
    [11544, "Lilo y Stitch", 2002, "/9jrmKyhNGam2pj89bcxmhQzXCNo.jpg", [16, 10751, 35, 878], 10, "Lilo & Stitch"],
    [11688, "Las Locuras Del Emperador", 2000, "/bUb1d4xiXs8mtXaGQVp75nkdR9q.jpg", [12, 16, 35, 10751, 14], 9, "The Emperor's New Groove"],
    [14160, "Up - Una aventura de altura", 2009, "/vSdpOU6rDK7IpmOD7iAvlZdMUCc.jpg", [16, 35, 10751, 12], 8, "Up"],
    [20352, "Mi villano favorito", 2010, "/opIScoQb0ODZzatdwC9xcsjeXmz.jpg", [16, 35, 80, 878, 10751], 10, "Despicable Me"],
    [38757, "Enredados", 2010, "/z5kvXWek4smCyeWBDJQkT5sLc9T.jpg", [16, 10751, 12], 10, "Tangled"],
    [38055, "Megamente", 2010, "/fFbi7MB0JibZ149UnlnNhly9MtE.jpg", [16, 28, 35, 10751, 878], 8, "Megamind"],
    [22794, "Lluvia de hamburguesas", 2009, "/udW5cz0HACCuTB1jISYDho37uMX.jpg", [16, 35, 10751], 9, "Cloudy with a Chance of Meatballs"],
    [49444, "Kung Fu Panda 2", 2011, "/aNji9U9SPTecmoqGippQUBEyouy.jpg", [16, 10751, 35, 28], 8],
    [62211, "Monsters University", 2013, "/fDwaVE6Ab1WGnzNEV4Irrtmbdsm.jpg", [16, 10751, 35, 14], 9],
    [49519, "Los Croods", 2013, "/3X3qtBTgKt5mCB30RJwbIjgjzdw.jpg", [16, 12, 10751, 35], 8, "The Croods"],
    [10674, "Mulán", 1998, "/fKAoEAyCaIxVE4TGlXPzkz88Rnn.jpg", [16, 10751, 12], 9, "Mulan"],
    [8355, "La era de hielo 3", 2009, "/pKQAvnsf6eIL9EGEI2lAgvI94zQ.jpg", [16, 35, 10751, 12], 6, "Ice Age: Dawn of the Dinosaurs"],
    [10527, "Madagascar 2: Escape para Africa", 2008, "/zYbvSjajQrb2jU9rUo5Mt06stPd.jpg", [12, 16, 35, 10751], 7, "Madagascar: Escape 2 Africa"],
    // Saved for later.
    [1267, "La familia del futuro", 2007, "/1V34tiUPo3memMuCFlGhpA7ODbj.jpg", [16, 35, 10751, 878, 12], null, "Meet the Robinsons"],
    [1273, "TMNT: Las Tortugas Ninja", 2007, "/5OaT71h9LCdzDInAVoAT2DlmQ0Y.jpg", [12, 16, 35, 10751], null, "TMNT"],
    [2300, "Space Jam: El juego del siglo", 1996, "/i5QYBFIIrh6PngEsCj5fGX7gcI7.jpg", [10751, 878, 14, 35, 16], null, "Space Jam"],
    [5255, "El expreso polar", 2004, "/jV3VtoGojwLHNvBEZwsqwyIuQgh.jpg", [12, 16, 10751, 14], null, "The Polar Express"],
    [8392, "Mi vecino Totoro", 1988, "/uu6RaEAfkIQaolf20axWaRU4h3w.jpg", [14, 16, 10751], null, "となりのトトロ"],
    [8916, "Hormiguitas", 1998, "/gHtLNTNIpP31hA3LXlFA6uAYN2k.jpg", [16, 35, 10751], null, "Antz"],
    [9016, "El planeta del tesoro", 2002, "/cwwRIK1V1R6QQKromGi0OaJLD8l.jpg", [878, 12, 16, 10751, 14], null, "Treasure Planet"],
    [9297, "Monster house: La casa de los sustos", 2006, "/k31wCITusqBpVHdRG5QqOPqJGIO.jpg", [16, 35, 10751, 14, 27], null, "Monster House"],
    [9479, "El extraño mundo de Jack", 1993, "/6idNHT0nOD7a1ldv7vhNJFW6jl9.jpg", [14, 16, 10751], null, "The Nightmare Before Christmas"],
    [9487, "Bichos: Una Aventura en Miniatura", 1998, "/3zc9gBzw0egrp7lMrE0zqFkNMms.jpg", [12, 16, 35, 10751], null, "A Bug's Life"],
    [10112, "Los Aristogatos", 1970, "/s9DsxlbVE1HvHnCz50GdHDBeZRy.jpg", [16, 35, 10751, 12], null, "The Aristocats"],
    [10192, "Shrek 4: Para siempre", 2010, "/3MyKXb1ozCfq61tPNKpIggwvP6J.jpg", [35, 12, 14, 16, 10751], null, "Shrek Forever After"],
    [10315, "El fantástico Sr. Zorro", 2009, "/ww7ZJ0uwIV9Fw13qdWQRED8b2f9.jpg", [12, 16, 35, 10751], null, "Fantastic Mr. Fox"],
    [10386, "El gigante de acero", 1999, "/voPAzJFyopCnLEwaBWpoX8uDvGI.jpg", [16, 18, 10751, 878, 12], null, "The Iron Giant"],
    [10539, "Jim y el durazno gigante", 1996, "/yVQdCwSgoT2TlHeGugU6xZqZ5IW.jpg", [10751, 16, 12, 14], null, "James and the Giant Peach"],
    [10555, "El espanta tiburones", 2004, "/8xXdJeljJ8rFpMoJCvp1JmC7MHS.jpg", [16, 28, 35, 10751], null, "Shark Tale"],
    [10865, "Atlantis: El imperio perdido", 2001, "/uR7AKWMDTwyAub5r4QoPPiJImvx.jpg", [16, 10751, 12, 878], null, "Atlantis: The Lost Empire"],
    [11224, "La cenicienta", 1950, "/g4UFXF8JP4W5nBP3ih26mLv50hX.jpg", [10751, 14, 16, 10749], null, "Cinderella"],
    [11970, "Hércules", 1997, "/4Q2rLG6a9fJhKM5emIYLzgw4HCa.jpg", [16, 10751, 14, 12, 35, 10749], null, "Hercules"],
    [12230, "101 dálmatas: la noche de las narices frías", 1961, "/vH7avbxSgyTMVvwaevhL08yDOY.jpg", [12, 16, 35, 10751], null, "One Hundred and One Dalmatians"],
    [12589, "Jimmy Neutrón: El niño genio", 2001, "/gYKPonJSRYmFPrCAr4OjKEjDoDa.jpg", [10751, 35, 12, 16, 878], null, "Jimmy Neutron: Boy Genius"],
    [13417, "Las locuras de Kronk", 2005, "/90ujekCEjWoWMuBvECQFmvVmENv.jpg", [16, 35, 10751], null, "Kronk's New Groove"],
    [15512, "Monstruos vs. aliens", 2009, "/t55T6IPGSzR3bnP0EJ5NkzGb9w1.jpg", [16, 10751, 12, 878], null, "Monsters vs Aliens"],
    [16866, "Planeta 51", 2009, "/vYKAExhbNvXceccU8kNUMUht8dj.jpg", [16, 10751, 35, 878, 12], null, "Planet 51"],
    [14836, "Coraline Y La Puerta Secreta", 2009, "/6A0aII76dlLp6gffCyTcTQXajdd.jpg", [16, 10751, 14, 27], null, "Coraline"],
    [49013, "Cars 2: Una nueva aventura sobre ruedas", 2011, "/eQo1LQs5Vo9RHVHYUhNSfMZa3VB.jpg", [16, 10751, 12, 35], null, "Cars 2"],
    [51739, "El mundo secreto de Arrietty", 2010, "/oodcSQHB4OPGeByB0YoluyniuEs.jpg", [14, 16, 10751], null, "借りぐらしのアリエッティ"],
    [57800, "La era de hielo 4", 2012, "/anoTw49j2tZrZYPUyZRaV6s8fKd.jpg", [16, 35, 12, 10751], null, "Ice Age: Continental Drift"],
    [62177, "Valiente", 2012, "/cTouCa0ObuGD1P2nKOQ7A21wm9p.jpg", [12, 16, 10751, 14], null, "Brave"],
    [62214, "Frankenweenie", 2012, "/4WZaUjHswR2mak767GEXgiWYxeq.jpg", [16, 35, 10751, 27, 878], null],
  ]),
};

export const CINEFILA: LabAccount = {
  id: "cmlab0cinefila0000000001",
  email: "cinefila@laboratorio.test",
  password: "laboratorio-cinefila-2026",
  name: "Cinéfila Laboratorio",
  platforms: ["NETFLIX", "PRIME", "MAX", "MUBI"],
  films: films([
    // Watched, with stars (a few low: the blockbuster comedies).
    [935, "Dr. Insólito", 1964, "/jxJJaYFKOx4BalndHa2HdePG5aC.jpg", [35, 10752], 10, "Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb"],
    [284, "Piso de soltero", 1960, "/e3Vqo35YMrO3XPWw8rtcedrVN13.jpg", [35, 18, 10749], 9, "The Apartment"],
    [239, "Una Eva y dos Adanes", 1959, "/hpof6QbIMFwScOBD9Oe2gorpbKc.jpg", [35, 10749, 80], 9, "Some Like It Hot"],
    [703, "Dos extraños amantes", 1977, "/pV5yFQpDqDkFLO1WygJ0rGwP3tR.jpg", [35, 18, 10749], 9, "Annie Hall"],
    [583, "La vida de Brian", 1979, "/b4JaQ2ZjPxblj3E3S9ga5ykTita.jpg", [35], 9, "Life of Brian"],
    [762, "Los caballeros de la mesa cuadrada y sus locos seguidores", 1975, "/sbxnHlkHSeffxwzPhnfwd42ojqQ.jpg", [12, 35, 14], 10, "Monty Python and the Holy Grail"],
    [115, "El gran Lebowski: Identidad peligrosa", 1998, "/EJFkJD9BH400jfzKz3W5xLYHQa.jpg", [35, 80], 10, "The Big Lebowski"],
    [378, "Educando a Arizona", 1987, "/3CrpE1pUHA6iXn30Gx7Ii3xitHp.jpg", [35, 80], 8, "Raising Arizona"],
    [134, "¿Dónde estás, hermano?", 2000, "/rXWhsknhQGFBCxZmRePT3fxtni9.jpg", [12, 35, 80], 8, "O Brother, Where Art Thou?"],
    [290, "Barton Fink", 1991, "/fJ4MIzs0UcaFK38eDVYK1oloQis.jpg", [35, 18, 53], 7],
    [11545, "Tres son multitud", 1998, "/hSJ6swahAuZ8wM96lHDTwQPXUvZ.jpg", [35, 18], 8, "Rushmore"],
    [120467, "The Grand Budapest Hotel", 2014, "/eWdyYQreja6JGCzqKVFnKoBHORP.jpg", [35], 9],
    [747, "Muertos de risa", 2004, "/g1UOD4SSLPUCzbRjMxUILVGtTw8.jpg", [27, 35], 9, "Shaun of the Dead"],
    [4638, "Hot Fuzz: super policías", 2007, "/ztc4MsACNiZ8CvRUzTuDTOHgxyA.jpg", [80, 28, 35], 9, "Hot Fuzz"],
    [246741, "Entrevista Con Unos Vampiros", 2014, "/jQtZwaeyHGjVQISsL7FOPZBx1qj.jpg", [35, 27], 9, "What We Do in the Shadows"],
    [492, "¿Quieres ser John Malkovich?", 1999, "/2P1TGBx9DR07En1V28NtVomhkaD.jpg", [35, 18, 14], 8, "Being John Malkovich"],
    [1542, "Enredos de oficina", 1999, "/wTRHyHeNfuZpXi4Hh7Y0cJaVvN5.jpg", [35], 8, "Office Space"],
    [7512, "Idiocracia", 2006, "/xXSjj8KlgYEigTjcqxgpNWaNDfA.jpg", [35, 878], 7, "Idiocracy"],
    [19833, "In the Loop", 2009, "/jL6txnziFSeEifQkqnPBtaPaiXU.jpg", [35], 9],
    [546554, "Entre Navajas y Secretos", 2019, "/omPRLe495hZSsKdI3LjYsK7HcYn.jpg", [35, 80, 9648], 8, "Knives Out"],
    [661374, "Glass Onion: Un misterio de Knives Out", 2022, "/yXGsWQURm614onIpb3iBcp1iLz8.jpg", [35, 80, 9648], 7, "Glass Onion: A Knives Out Mystery"],
    [497828, "El Triángulo de la Tristeza", 2022, "/9DteuuOubo3bZPgrmvrTb5mgNxw.jpg", [35, 18], 8, "Triangle of Sadness"],
    [792307, "Pobres Criaturas", 2023, "/xbfzQ7Q7qmDUf50eZH8C57Ygx6n.jpg", [878, 10749, 35], 8, "Poor Things"],
    [718032, "Licorice Pizza", 2021, "/i6ONJaU8vASjpaSENS8LRMVSx4v.jpg", [18, 35, 10749], 7],
    [391713, "Lady Bird", 2017, "/kfst6DxzGXbdibQPawxQSSuDh09.jpg", [18, 35], 8],
    [9377, "La Escapada de Ferris Bueller", 1986, "/33BOynfyZRrXAscgo1WxxJefSuy.jpg", [35], 8, "Ferris Bueller's Day Off"],
    [137, "El día de la marmota", 1993, "/x1PbnXSlG4e0VYAvqTYzgV9TLso.jpg", [10749, 14, 35], 9, "Groundhog Day"],
    [109439, "Que paso ayer 3", 2013, "/1goOfrB3ZRnoJenHHIDqiskMi9q.jpg", [35], 4, "The Hangover Part III"],
    [616037, "Thor: Amor y Trueno", 2022, "/4gHWDa9hngo4RJy4BImChkMHooi.jpg", [14, 28, 35], 4, "Thor: Love and Thunder"],
    [9384, "Starsky y Hutch", 2004, "/x06h1JHSKeqEiH3v5iXXdeLD93K.jpg", [35, 80], 5, "Starsky & Hutch"],
    // Saved for later.
    [901, "Luces de la ciudad", 1931, "/15bnFY02iqWB6jN0sjxsxMNrmWS.jpg", [35, 18, 10749], null, "City Lights"],
    [3082, "Tiempos Modernos", 1936, "/f3uOJseH4oPEo0Sq7WyQ6IwMG4l.jpg", [35, 18, 10749], null, "Modern Times"],
    [914, "El Gran Dictador", 1940, "/aM2fdyNhsa3UYYCtkm9pGXQ0Q1R.jpg", [35, 10752], null, "The Great Dictator"],
    [10098, "The Kid", 1921, "/we8AMv9ufyoXgmOlfX0SmubKOrd.jpg", [35, 18], null],
    [11072, "Locura en el oeste", 1974, "/5G7ExgAjsCJ2bBuUxhFOpuqB9V4.jpg", [37, 35], null, "Blazing Saddles"],
    [696, "Manhattan", 1979, "/k4eT3EvfxW1L9Wmt04UqJqCvCR6.jpg", [35, 18, 10749], null],
    [5143, "Hannah y sus hermanas", 1986, "/zU7aEciHJrZuuH1QKOifXYbRYqM.jpg", [35, 18], null, "Hannah and Her Sisters"],
    [4543, "El sentido de la vida", 1983, "/tlM66Ms9pCo89W3TzEPk6mKloAj.jpg", [35], null, "Monty Python's The Meaning of Life"],
    [11934, "El gran salto", 1994, "/vOjTpUOD0y4NQbjNpP0A0z8I4K9.jpg", [35, 18, 14], null, "The Hudsucker Proxy"],
    [537996, "La Balada de Buster Scruggs", 2018, "/yFuOyhrC6ipT1tJwIUM9PFs1o77.jpg", [37, 35], null, "The Ballad of Buster Scruggs"],
    [13685, "Bottle Rocket", 1996, "/hxXLmPHNu5vGop6LNLIX6us1P1q.jpg", [35, 80, 18], null],
    [2292, "Clerks, detrás del mostrador", 1994, "/mY0PDi3ZiyExPzeW9rzYMe1fnDo.jpg", [35], null, "Clerks"],
    [9571, "Rebeldes y confundidos", 1993, "/hyJLq24PwkiUtGJljDjZz7gdKSK.jpg", [35, 18], null, "Dazed and Confused"],
    [4995, "Boogie Nights: juegos de placer", 1997, "/njDsPPXygxLluTcWrRKtePKIWk.jpg", [18, 35], null, "Boogie Nights"],
    [107, "Snatch: Cerdos y diamantes", 2000, "/ziWecvSRGjqeNKPx3kMqlYwssDo.jpg", [80, 35], null, "Snatch"],
    [19200, "Sombras y niebla", 1991, "/44dA8xJUFGTk8ystIWUZ6iixqGD.jpg", [35, 9648, 80], null, "Shadows and Fog"],
    [11382, "Balas sobre Nueva York", 1994, "/978Wh4jJux5o8YC4bXhSMpPX6Er.jpg", [35, 80], null, "Bullets Over Broadway"],
    [21755, "Los estafadores", 2009, "/sj3Emzi53nk70UA9l3xBA4Xr9oZ.jpg", [12, 35, 18, 10749], null, "The Brothers Bloom"],
    [57157, "Adultos jovenes", 2011, "/x31iAYjOMJEBUEUj6AcFXVyyuFs.jpg", [35, 18], null, "Young Adult"],
    [27581, "Policías de Repuesto", 2010, "/7fWnVlMg3mooXwW3nxOT8nbhteX.jpg", [35, 28, 80], null, "The Other Guys"],
    [646380, "No miren arriba", 2021, "/reZIB7vYgqgODYybFa0vjSvyqPW.jpg", [35, 878, 18], null, "Don't Look Up"],
    [535581, "Los muertos no mueren", 2019, "/rYVKIiyE6vK2riNTPtk1XKWejvJ.jpg", [35, 27], null, "The Dead Don't Die"],
    [466272, "Había una vez en Hollywood", 2019, "/zLMSIALbAuX0FjA94JvDFqpspD7.jpg", [35, 18, 53], null, "Once Upon a Time in... Hollywood"],
    [1054867, "Una batalla tras otra", 2025, "/kgVBwI8V4jjYTEbfyugEr6sDa7v.jpg", [53, 80, 35], null, "One Battle After Another"],
    [701387, "Bugonia", 2025, "/fndDv16tDmgvMBJd2bb2w5CDxpe.jpg", [878, 53, 35], null],
    [696506, "Mickey 17", 2025, "/iOKu6Hf5atv3DuXBS0jBF3OYYdu.jpg", [878, 35, 12], null],
    [1069905, "Jay Kelly", 2025, "/vO0cV3886E47tmZo0iJXzMPEEzr.jpg", [18, 35], null],
    [812583, "De Entre Los Muertos: Un Misterio de Entre Navajas y Secretos", 2025, "/vFoQEqAftUCQUlFupsWl41fanYc.jpg", [53, 9648, 35], null, "Wake Up Dead Man: A Knives Out Mystery"],
    [2609, "Mejor solo que mal acompañado", 1987, "/4Gpwo0Jqjvl5PIbvcEjRsmabBoX.jpg", [35], null, "Planes, Trains and Automobiles"],
    [11561, "El dormilón", 1973, "/zMRkYV675OhlLesmP8DyvqE8Zed.jpg", [35, 878], null, "Sleeper"],
  ]),
};

export const LAB_ACCOUNTS: readonly LabAccount[] = [NINA, CINEFILA];

/** `tmdbGenres` as Catalog stores it. */
export const labGenres = (film: LabFilm) => film.genres.map((id) => ({ id, name: LAB_GENRE_NAMES[id] ?? "Otro" }));

/** A diary day for the n-th watched film: noon UTC, spread over 2026. */
export const labWatchedAt = (index: number) => new Date(Date.UTC(2026, 0, 3) + index * 5 * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000);
