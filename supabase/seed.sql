insert into public.chronicles (
  id, slug, name, summary_markdown, current_situation_markdown, major_events,
  important_factions_markdown, unresolved_threads_markdown,
  next_session_at, next_session_title, next_session_note, next_session_location
) values (
  '10000000-0000-4000-8000-000000000001',
  'budapest-by-night',
  'Budapest by Night',
  'A Delírium kotériája Óbudán építi a hatalmát, miközben a Kamarilla, a hígvérűek, a Nosferatuk, a Gangrelek és a vámpírvadászok egymásba fonódó ügyei veszélyeztetik a Maszkabált.',
  'A kotéria túlélte a Weisz nővérek elleni rajtaütést, de az egyik nővér megszökött. Arkangyal tovább zsarolja a vámpírokat, Anna eltűnt, és az Örök Hajnal Rendjének nyomai Aurora kelyhéhez, Krizantém Izoldához, valamint a Nód Könyvének egy új fejezetéhez vezetnek. Viktória szerint a közelgő sajtótájékoztató előtt azonnal cselekedni kell.',
  array[
    'Milos Harrach és Azuvah bukása után a kotéria megszerezte Óbuda feletti befolyását.',
    'A Bűnbánat Templomának hígvérű lázadása véget ért, Katica pedig szövetségesnek tekinti a kotériát.',
    'A Weisz nővérek egyikét elpusztították, a másik elmenekült.',
    'Az Örök Hajnal Rendje rituális gyilkosságokkal és Maszkabál-sértésekkel kutat Aurora kelyhe után.',
    'Arkangyal és emberei kompromittáló felvételekkel zsarolják a vértestvéreket.'
  ],
  'Bogdán és a Kamarilla udvara továbbra is meghatározó. Katica hígvérűi feltételes szövetségesek, Bianka Gangreljei pragmatikus támogatók, a Tremereknek pedig szívességgel tartozik a kotéria.',
  'Állítsák meg Arkangyalt és találják meg Annát; akadályozzák meg a sajtótájékoztató következményeit; találják meg Aurora kelyhének darabjait és a Bíbor Házat; tárják fel Izolda, Baltazár és az Örök Hajnal Rendjének kapcsolatát; számoljanak a szökésben lévő Weisz nővérrel.',
  null,
  'A sajtótájékoztató előtt',
  'Viktória szerint a történész felfedezése miatt a következő esti, tízórás sajtótájékoztató előtt intézkedni kell.',
  'Delírium'
)
on conflict (id) do nothing;