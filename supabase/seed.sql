-- Development/initial chronicle seed. It deliberately creates no auth users,
-- passwords, memberships, invitations, private notes, or private inventory.
-- Bootstrap the first administrator through Supabase Auth, then add membership
-- with a one-off service-role operation before using manage-invitations.

insert into public.chronicles (
  id,
  slug,
  name,
  summary_markdown,
  current_situation_markdown,
  major_events,
  important_factions_markdown,
  unresolved_threads_markdown,
  next_session_at,
  next_session_title,
  next_session_note,
  next_session_location
) values (
  '10000000-0000-4000-8000-000000000001',
  'budapest-by-night',
  'Budapest by Night',
  'A coterie navigating debts, vanished informants, and buried chantries beneath modern Budapest.',
  'A water-damaged ledger recovered below the Danube points toward a cipher hidden in the thermal archives. The Regent''s envoys are already moving.',
  array[
    'The Chain Bridge witness was relocated.',
    'The Old Orfeum yielded a court ledger and an unresolved debt.',
    'A bound wight named a price beneath the Danube.'
  ],
  'Ágnes Farkas remains an independent broker. The Nosferatu are divided, and the Red Sashes are watching the coterie.',
  'Decode the Gellért cipher; find Miklós Varjú; decide whether to attend the Károlyi Palace salon.',
  '2026-08-29 19:00:00+02',
  'The Price of Silence',
  'Bring one theory about the missing ledger lines and decide who will approach the thermal archive.',
  'Széchenyi Baths service entrance'
)
on conflict (id) do nothing;

insert into public.sessions (
  id, chronicle_id, session_number, title, session_date, summary_markdown, major_events
) values
  (
    '20000000-0000-4000-8000-000000000016',
    '10000000-0000-4000-8000-000000000001',
    16,
    'The Chain Bridge Witness',
    '2026-07-18',
    'The coterie found the mortal witness and bought enough silence to move them safely out of Budapest.',
    array['The witness was relocated.', 'Ágnes called the arrangement a debt, not a favor.']
  ),
  (
    '20000000-0000-4000-8000-000000000017',
    '10000000-0000-4000-8000-000000000001',
    17,
    'The Orfeum''s Last Song',
    '2026-08-01',
    'An abandoned theatre in District VII concealed a court ledger and a debt older than its final performance.',
    array['Recovered the Orfeum key.', 'Agreed to return before the August court.']
  ),
  (
    '20000000-0000-4000-8000-000000000018',
    '10000000-0000-4000-8000-000000000001',
    18,
    'Beneath the Danube',
    '2026-08-15',
    'The coterie followed Ágnes into old storm drains beneath the river and confronted a wight bound to a forgotten chantry. Its knowledge came at a cost: a name, and a promise yet to be understood.',
    array[
      'Ágnes revealed the service entrance beneath Széchenyi Baths.',
      'The coterie recovered a water-damaged ledger written in cipher.',
      'Miklós disappeared after warning the coterie not to trust the Red Sashes.',
      'A bargain with the bound wight left Ilona owing an unnamed service.'
    ]
  )
on conflict (id) do nothing;

insert into public.characters (
  id, chronicle_id, subject_id, player_name, character_name, clan,
  description_markdown, background_markdown, known_connections_markdown
) values
  (
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '31000000-0000-4000-8000-000000000001',
    'Réka Varga',
    'Ilona Székely',
    'Toreador',
    'A precise observer whose social instincts conceal a talent for finding what courts try to erase.',
    'Ilona arrived in Budapest with an old camera, a new name, and unfinished business.',
    'Trusted by Márton; indebted to Ágnes; watched by Viktor.'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    '31000000-0000-4000-8000-000000000002',
    'Márton Fekete',
    'Márton Fekete',
    'Ventrue',
    'A guarded fixer with deep ties in District VII.',
    'Márton protects his mortal family by keeping court business far from them.',
    'Owes Réka for shielding his sister from surveillance.'
  )
on conflict (id) do nothing;

insert into public.npcs (
  id, chronicle_id, subject_id, name, alias, faction, relationship, status,
  description_markdown, first_appearance_session_id
) values
  (
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '41000000-0000-4000-8000-000000000001',
    'Ágnes Farkas',
    'The Archivist',
    'Independent',
    'Useful, guarded ally',
    'active',
    'Ágnes maintains a private archive of Budapest''s supernatural debts. She trades in corroborated facts, never rumors, and remembers every promise made in her hearing.',
    null
  ),
  (
    '40000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    '41000000-0000-4000-8000-000000000002',
    'Miklós Varjú',
    'The Lamplighter',
    'Nosferatu',
    'Missing informant',
    'missing',
    'A soft-spoken broker of underground routes and forgotten access points. His final message named the Red Sashes.',
    null
  ),
  (
    '40000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    '41000000-0000-4000-8000-000000000003',
    'Prince Báthory',
    'Prince of Budapest',
    'Camarilla',
    'Distant authority',
    'active',
    'The Prince governs through carefully rationed permissions and favors.',
    null
  ),
  (
    '40000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    '41000000-0000-4000-8000-000000000004',
    'Viktor Molnár',
    null,
    'Camarilla',
    'Unreliable court contact',
    'active',
    'Viktor knows more about the chantry breach than he admits.',
    null
  )
on conflict (id) do nothing;

insert into public.locations (
  id, chronicle_id, name, district, status, description_markdown, importance_markdown, map_reference
) values
  (
    '50000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'Széchenyi Baths',
    'District XIV · Városliget',
    'Meeting point',
    'The public baths conceal a disused service corridor that descends toward older thermal works. Ágnes controls a key to the iron gate behind the eastern pump room.',
    'The coterie''s next meeting begins at the service entrance after closing.',
    '47.5186,19.0819'
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'The Danube Drains',
    'Beneath District V',
    'Compromised',
    'A patchwork of storm channels, wartime shelters, and sealed chantry tunnels below the Pest embankment.',
    'Last known location of Miklós Varjú.',
    null
  ),
  (
    '50000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'The Farkas Archive',
    'District VIII · Palace Quarter',
    'Neutral ground',
    'An appointment-only reading room above a shuttered antiquarian bookshop.',
    'Ágnes keeps verified copies of the city''s boon records here.',
    null
  ),
  (
    '50000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    'The Old Orfeum',
    'District VII',
    'Closed',
    'A dust-filled theatre whose cellar was once used for private Kindred performances.',
    'Contains evidence of an unresolved court debt.',
    null
  )
on conflict (id) do nothing;

insert into public.quests (
  id, chronicle_id, title, description_markdown, status, priority,
  owner_subject_id, owner_label, due_at, completed_at, outcome_markdown
) values
  (
    '60000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'The Gellért Cipher',
    'Decode the message hidden in the thermal archives before the Regent''s envoys arrive.',
    'ongoing', 'urgent', null, 'Coterie', '2026-08-29 19:00:00+02', null, null
  ),
  (
    '60000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'A Debt in District VII',
    'Collect what is owed from the proprietor of the closed Orfeum before the next court.',
    'ongoing', 'high', '31000000-0000-4000-8000-000000000002', 'Márton', null, null, null
  ),
  (
    '60000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000001',
    'The Missing Nosferatu',
    'Find the information broker who vanished beneath the city after sending a warning.',
    'ongoing', 'normal', '31000000-0000-4000-8000-000000000001', 'Réka', null, null, null
  ),
  (
    '60000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000001',
    'An Invitation in Velvet',
    'Decide whether to attend the private salon at the Károlyi Palace.',
    'upcoming', 'normal', null, 'Coterie', null, null, null
  ),
  (
    '60000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000001',
    'The Chain Bridge Witness',
    'Silence was purchased and the mortal witness relocated outside the city.',
    'completed', 'high', '31000000-0000-4000-8000-000000000001', 'Ilona', null,
    '2026-07-18 23:30:00+02', 'Witness relocated. One minor boon owed to Ágnes.'
  )
on conflict (id) do nothing;

insert into public.session_quests (chronicle_id, session_id, quest_id) values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000016', '60000000-0000-4000-8000-000000000005'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000017', '60000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000018', '60000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000018', '60000000-0000-4000-8000-000000000003')
on conflict do nothing;

insert into public.session_npcs (chronicle_id, session_id, npc_id) values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000016', '40000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000017', '40000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000018', '40000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000018', '40000000-0000-4000-8000-000000000002')
on conflict do nothing;

insert into public.session_locations (chronicle_id, session_id, location_id) values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000017', '50000000-0000-4000-8000-000000000004'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000018', '50000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000018', '50000000-0000-4000-8000-000000000002')
on conflict do nothing;

insert into public.quest_npcs (chronicle_id, quest_id, npc_id) values
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000001')
on conflict do nothing;

insert into public.quest_locations (chronicle_id, quest_id, location_id) values
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000004'),
  ('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000002')
on conflict do nothing;

insert into public.npc_locations (chronicle_id, npc_id, location_id) values
  ('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000002')
on conflict do nothing;

insert into public.inventory_items (
  id, chronicle_id, name, description_markdown, quantity, category, holder,
  acquisition_source, related_session_id
) values
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Vial of vitae', 'Sealed, fresh; source verified by Márton.', 3, 'Consumable', 'Coterie haven', 'Session 17', '20000000-0000-4000-8000-000000000017'),
  ('70000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Blood packs', 'Hospital stock, O negative.', 6, 'Consumable', 'Cold storage', 'Purchased', null),
  ('70000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Smoke bombs', 'Low-smoke magnesium mix for covering a retreat.', 2, 'Tool', 'Coterie haven', 'District VII contact', null),
  ('70000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Locksmith''s kit', 'Compact picks and impressioning tools.', 1, 'Tool', 'Eszter', 'Session 11', null),
  ('70000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'Antique camera', 'Bellows camera; records certain reflections strangely.', 1, 'Tool', 'Márton', 'Session 13', null)
on conflict (id) do nothing;

insert into public.boons (
  id, chronicle_id, debtor_subject_id, creditor_subject_id, debtor_label, creditor_label,
  severity, reason_markdown, status, boon_date, related_session_id
) values
  ('80000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', '41000000-0000-4000-8000-000000000001', '', '', 'minor', 'Ágnes arranged the Chain Bridge witness''s relocation.', 'owed', '2026-07-18', '20000000-0000-4000-8000-000000000016'),
  ('80000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', '41000000-0000-4000-8000-000000000003', '', '', 'trivial', 'Permission to hunt in District V for one night.', 'owed', '2026-08-01', '20000000-0000-4000-8000-000000000017'),
  ('80000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000002', '31000000-0000-4000-8000-000000000001', '', '', 'minor', 'Protected Márton''s mortal sister from surveillance.', 'owed', '2026-07-04', null),
  ('80000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', '41000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', '', '', 'trivial', 'Returned an original page from the Red Ledger.', 'owed', '2026-08-15', '20000000-0000-4000-8000-000000000018'),
  ('80000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', '41000000-0000-4000-8000-000000000004', '31000000-0000-4000-8000-000000000001', '', '', 'major', 'Kept the chantry breach from the court.', 'disputed', '2026-08-15', '20000000-0000-4000-8000-000000000018'),
  ('80000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', '31000000-0000-4000-8000-000000000001', '41000000-0000-4000-8000-000000000002', '', '', 'trivial', 'A map of the old tram tunnels.', 'fulfilled', '2026-05-03', null)
on conflict (id) do nothing;

insert into public.wishlist_entries (
  id, chronicle_id, name, description_markdown, category, priority,
  requested_by_subject_id, requested_by_label, status, acquisition_lead,
  related_quest_id, related_location_id
) values
  ('90000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Access to the Elysium archives', 'Obtain supervised access to the sealed court indexes.', 'Influence', 'urgent', '31000000-0000-4000-8000-000000000001', 'Réka', 'researching', 'Prince''s favor', '60000000-0000-4000-8000-000000000001', null),
  ('90000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Haven in District V', 'A discreet, defensible property close to court.', 'Haven', 'high', null, 'Coterie', 'wanted', 'Long-term', null, null),
  ('90000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'True name of the wight', 'Research the entity bound beneath the Danube.', 'Lore', 'high', '31000000-0000-4000-8000-000000000001', 'Ilona', 'wanted', 'Lore', '60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002'),
  ('90000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'The Scarlet Ledger', 'Find the original rather than another partial copy.', 'Artifact', 'normal', '31000000-0000-4000-8000-000000000002', 'Márton', 'wanted', 'Artifact', '60000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000004')
on conflict (id) do nothing;

insert into public.homebrew_rules (
  id, chronicle_id, title, category, rule_markdown, rationale_markdown, version_label, revision_date
) values
  (
    'a0000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'Boon records are binding',
    'Social',
    'A boon entered in the coterie ledger is treated as witnessed unless its status is **disputed**.',
    'This keeps favors actionable without replaying every negotiation.',
    '1.0',
    '2026-07-01'
  ),
  (
    'a0000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'Flashback preparation',
    'Chronicle',
    'Once per session, a player may spend one Willpower to establish a plausible preparation made before the current scene.',
    'Rewards preparation without requiring players to predict every contingency.',
    '1.1',
    '2026-08-02'
  )
on conflict (id) do nothing;
