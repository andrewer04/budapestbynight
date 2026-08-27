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

insert into public.characters (
  id, chronicle_id, subject_id, character_name, clan,
  description_markdown, background_markdown, known_connections_markdown,
  visibility
) values
(
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  '21000000-0000-4000-8000-000000000001',
  'Barna Áron',
  'Toreador',
  $markdown$Idős festő és az Arteus Galéria társtulajdonosa, akinek művészetét egész életében a veszteség és a túlélés emlékei táplálták. Az Ölelés megmentette a ráktól, de lassan eltompította azt az érzelmi tüzet, amelyből a legjobb képei születtek.$markdown$,
  $markdown$Áron 1937-ben született Budapesten, zsidó családban. Szüleit 1944-ben Auschwitzban meggyilkolták; ő a kevés túlélő gyermek egyikeként tért vissza, majd apai nagyszülei nevelték Hatvanban. A tábor emlékei, betegeskedése és visszahúzódó természete már fiatalon sötét, tragikus rajzokban találtak utat maguknak.

Tehetsége a budapesti Képzőművészeti Főiskolára vitte. Festőként és később oktatóként állami megrendeléseket is vállalt, noha nem azonosult a szocialista rendszerrel; ez biztosított számára alkotói egzisztenciát és ritka külföldi értékesítési lehetőségeket, a rendszerváltás után viszont árnyékot vetett a hazai megítélésére. Felesége, Farkas Katalin 1983-ban meghalt, gyermekük nem született.

Az 1984-ben Vietnámból érkező tehetséges növendékével, Nguyen Tran Hoanggal fokozatosan apa-fiú kapcsolatot alakított ki. A rendszerváltás után közösen nyitották meg az Arteus Galériát a Parlament közelében, ahol Áron saját művei mellett nemzetközileg értékes alkotásokat is árvereznek.

2005-ben hasnyálmirigyrákot diagnosztizáltak nála. Miután a kezelések csak átmeneti javulást hoztak, a képeit régóta gyűjtő Jónás Bence felajánlotta neki az Ölelést. Áron elfogadta, majd Hoangot beavatta a vámpírlét titkába és ghouljává tette. A nyilvánosság előtt gyógyult idős emberként él tovább, miközben arra készül, hogy hivatalosan is megrendezze a halálát és Hoangra hagyja vagyonát.

Az Ölelés után még megfestette pályája néhány legerősebb képét, később azonban művei egyre szürkébbé és élettelenebbé váltak. Emellett pénzzel támogatja a számára elfogadható politikai ügyeket, mert a szélsőjobb európai erősödésében saját gyermekkori tragédiájának visszatérését látja.$markdown$,
  $markdown$- **Nguyen Tran Hoang:** egykori növendéke, fogadott fia, üzlettársa és ghoulja; az Arteus Galéria napi működésének irányítója.
- **Jónás Bence:** Áron műveinek visszatérő vásárlója és az a vámpír, aki a halálos beteg festőt megölelte.
- **Farkas Katalin:** 1983-ban elhunyt felesége, akinek elvesztése után Áron még szorosabban kötődött Hoanghoz.
- **Arteus Galéria:** Áron vagyonának, művészi hírnevének és halandó fedősztorijának központja.$markdown$,
  'shared'
),
(
  '20000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000001',
  '21000000-0000-4000-8000-000000000002',
  'Diószeghy András „Dió Bandó”',
  'Ventrue',
  $markdown$Karizmatikus, könyörtelen üzletember és alvilági vezető, aki a WRY Consulting, valamint a Hajógyári-sziget több szórakozóhelye fölött gyakorol befolyást. A hatalmat nem eszköznek, hanem végcélnak tekinti, és titokban Budapest hercegi címére tör.$markdown$,
  $markdown$András 1984-ben született szegény családban. Szülei korai halála után árvaházba került, ahol megtanulta a megtévesztést, a megfélemlítést, a színjátékot és a piszkos harcot. Már gyermekként képtelen volt elfogadni, hogy csak egy legyen a sok közül, és eltökélte, hogy egyszer maga alá gyűri azokat is, akik gazdagságuk miatt elérhetetlennek tűntek.

A tehetős Csillag család örökbe fogadta. András fokozatosan háttérbe szorította mostohatestvéreit, Jánost és Árpádot, elnyerte Csillag Jonatán bizalmát, majd az ELTE Trefortban és az ELTE ÁJK-n tanult jogot, politikát és humán tudományokat. Amikor már csaknem megszerezte a családi vagyon irányítását, egy tisztázatlan eredetű tűzvész elpusztította a birtokot és a családot. A romok között találta meg Henriett, a budapesti herceg udvarmestere, aki régóta figyeltette őt és 2010-ben megölelte.

Bandó ajándékként élte meg a halhatatlanságot. Felépítette a WRY Consulting pénzügyi tanácsadó- és brókercéget, majd amikor változatlan külseje gyanússá válhatott volna, Kalmár Félixet ültette a vezetői székbe, miközben a háttérből megtartotta a tényleges irányítást.

Erőforrásait ezután a budapesti éjszakai életben kamatoztatta. A Hajógyári-szigeten a Delírium, a Seven és a Kolosszeum ura; a klubok üzleti vállalkozások, vadászterületek és alvilági műveleteinek bázisai egyszerre. A megaláztatást nehezen viseli, és dühből már többször elvesztette az uralmat a Szörnyeteg fölött. Következő célja, hogy a szigetet a vámpírok világában is elismert birtokává tegye, hosszú távon pedig Budapest hercegévé váljon.$markdown$,
  $markdown$- **Henriett:** a budapesti herceg udvarmestere és Bandó atyja; kapcsolatuk működőképes, de András tudatosan törekszik a függetlenségre.
- **Kalmár Félix:** a WRY Consulting halandó vezérigazgatója, aki Bandó távollétében önállóan működteti a céget.
- **Herceg Renátó:** ghoul és a szigeten dolgozó dealerek vezetője; erővel és megfélemlítéssel tart rendet.
- **Elena:** Bandó ruháinak és a klubok látványvilágának tervezője, aki nem ismeri ura természetfeletti titkait.
- **Jávor Miklós és Lajtai Edina:** rendőrségi, illetve önkormányzati kapcsolatok, akik a szórakozóhelyek hivatalos ügyeit simítják el.
- **A kotéria:** Áron a klubok művészeti arculatában, Csong az alvilági kereskedelemben, Zoltán pedig a piszkos biztonsági munkában vált Bandó partnerévé.$markdown$,
  'shared'
),
(
  '20000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000001',
  '21000000-0000-4000-8000-000000000003',
  'Icaro Zanni',
  'Brujah',
  $markdown$Félszemű olasz utcai harcos és biztonsági szakember, akit a szabadság és az elnyomás elleni küzdelem hajt. Céltudatos és bátor, de Brujah vére tovább erősítette lobbanékonyságát és nehezen fékezhető haragját.$markdown$,
  $markdown$Icaro 1972-ben született Észak-Olaszországban, munkáscsaládban. Gyerekkorától jó mozgáskoordinációval rendelkezett, a bokszban és a birkózásban találta meg szenvedélyét. A nyolcvanas évek végén a politika és a forradalmi mozgalmak felé fordult; a vasfüggöny mögötti országok közül különösen Magyarország története ragadta meg.

A rendszerváltás idején Budapestre költözött. Kezdetben alig beszélt magyarul, de a tüntető fiatalok és a küzdősportos közösségek befogadták, mert nem félt harcolni és kiállni az ügyeiért. A kilencvenes évek elején ismerte meg Varga Lászlót, a régi ellenzéki mozgalmakból érkező tapasztalt Brujah-t, aki testőrként, utcai harcosként és mozgalmárként is figyelemmel kísérte fejlődését.

Icaro 2006 őszén részt vett a budapesti tüntetéseken. Egy gumilövedék súlyosan megsebesítette a jobb szemét, és már nem volt esélye túlélni, amikor László megölelte. A jobb szemét elvesztette, de a Brujah-vér emberfeletti erőt és gyorsaságot adott neki.

Az Ölelés után több biztonsági cégnél dolgozott, és arról vált ismertté, hogy az erőszakos helyzetekben is képes határozottan fellépni. Nem minden hierarchiát vet el: a Kamarillát pragmatikus védelemnek tartja a káosszal szemben, de halandóként és vámpírként is szembeszáll az igazságtalansággal. Legnagyobb belső küzdelme, hogy az impulzivitás és az éhség ellenére megőrizzen valamit emberségéből.$markdown$,
  $markdown$- **Varga László:** tapasztalt Brujah, Icaro mentora és atyja, aki a 2006-os tüntetések során mentette meg az életét.
- **Budapesti küzdősportos közösségek:** első magyarországi kapcsolatai és annak a közegnek a részei, amelyben idegenként is elfogadták.
- **Biztonsági cégek:** halandó fedésének és szakmai hírnevének alapjai az Ölelés után.$markdown$,
  'shared'
),
(
  '20000000-0000-4000-8000-000000000004',
  '10000000-0000-4000-8000-000000000001',
  '21000000-0000-4000-8000-000000000004',
  'Hszin Csong-fen „Lepke”',
  'Asszamita varázsló',
  $markdown$Kőbányai üzletember, maffiaszervező és asszamita varázsló, akit örökös bizonyítási vágy, családfői ambíció és a keleti hagyományokhoz fűződő ellentmondásos viszony hajt. A „Mandarin” kifelé fegyelmezett közvetítő, titokban azonban luxusra, önállóságra és elismerésre vágyik.$markdown$,
  $markdown$Hszin Csong-fen 1968-ban született Hongkongban, egy Kuangtungból elmenekült középosztálybeli családban. Anyja izomsorvadása és apja anyagi nehézségei miatt nyolcévesen Budapestre küldték nagybátyjához, Lí Piao-fenhez. Magyarul nem beszélt, az iskolában Hevesi Csongor néven próbálták beilleszteni, de a magyar és a kínai közösségben is kívülálló maradt. Anyja halála és apja új házassága után teljesen megszakította kapcsolatát az otthoni családdal.

Lí bácsi taníttatta, majd a BGF gazdálkodás és menedzsment szakára kényszerítette. Csong egész fiatal életét a nagybátyja elismerésének megszerzésére építette. 1991-ben Lí közbenjárására érdekházasságot kötött Gong Zhaó-vejjel; a kapcsolat boldogtalan volt, és 1996-ban válással végződött. Eközben tehetséges közvetítővé és lobbistává vált a privatizáció éveiben, majd Lí fokozatosan bevonta a kínai maffia zsarolási, uzsora-, emberkereskedelmi és védelmipénz-ügyeibe.

Lí 1994-ben mutatta be Weng mesternek, a Kőbányai Little China fölött uralkodó asszamita varázslónak. Csong a teljesítési kényszer új tárgyát és spirituális vezetőt talált benne; Weng 1996-ban ghouljává, 2006-ban pedig vámpírrá tette, miután Csong nappal megvédte alvó urát egy rajtaütéstől. Az Ölelés azonban nem hozta el a várt szabadságot: Weng továbbra is Lí bácsit tartja jobbkezének, Lí pedig azóta riválisként kezeli unokaöccsét.

Csong egy megerősített kőbányai villában él, rejtett alagsori menedékkel, és vészhelyzeti bunkert tart fenn a régi Weiss Művek közelében. Főként a kiszolgáltatott kínai bevándorlókból, prostituáltakból és adósokból táplálkozik. Kifelé a család és a hagyomány szolgája, titokban fényűző partikat rendez, drogokat és műtárgyakat gyűjt, valamint arra készül, hogy átvegye Lí bizalmi szerepét és végre ő legyen „Csong mester”, a családfő.$markdown$,
  $markdown$- **Weng mester:** Csong atyja és spirituális mestere, a Little China patriarchális ura, akinek tekintélyét Csong nyíltan nem kérdőjelezi meg.
- **Lí Piao-fen:** nagybátyja, egykori gyámja és Weng halandó jobbkeze; Csong példaképe mára legfontosabb riválisává vált.
- **Szen-zsün néni:** egykori bejárónője és idealizált anyapótléka; Csong fizeti az otthonát és hetente látogatja.
- **Gong Zhaó-vej:** volt felesége, akivel viharos, újra és újra fellángoló kapcsolatot tart fenn.
- **Nhim-zsün „Jocó”:** közgazdász ghoul, logisztikai és pénzügyi segítő, valamint lehetséges utód.
- **„Hentes” Ming:** brutális ghoul és végrehajtó, aki Csong nappali álmát is őrzi.
- **Little China:** Csong üzleti, bűnözői és természetfeletti hatalmának központja Kőbányán.$markdown$,
  'shared'
)
on conflict (id) do nothing;
