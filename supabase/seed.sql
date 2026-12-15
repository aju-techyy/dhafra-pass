-- Dhafra Pass · seed data (Phase 1). Run AFTER migrations 0001–0004.
-- Reference data (towns, categories, events) is real. Every host and story here
-- is a fictional SAMPLE (is_sample = true) and shows a "Sample" label in the app.
-- Safe to re-run: existing rows are left alone.

-- ---------------------------------------------------------------------------
-- Towns (7)
-- ---------------------------------------------------------------------------
insert into public.towns (slug, name_en, name_ar, sort) values
  ('liwa',          'Liwa',          'ليوا',       1),
  ('madinat-zayed', 'Madinat Zayed', 'مدينة زايد', 2),
  ('ghayathi',      'Ghayathi',      'غياثي',      3),
  ('ruwais',        'Ruwais',        'الرويس',     4),
  ('mirfa',         'Mirfa',         'المرفأ',     5),
  ('sila',          'Sila',          'السلع',      6),
  ('delma',         'Delma',         'دلما',       7)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Categories (6). `icon` names the stamp motif.
-- ---------------------------------------------------------------------------
insert into public.categories (slug, name_en, name_ar, icon, sort) values
  ('crafts',    'Hands of Al Dhafra', 'أيادي الظفرة',   'sadu',   1),
  ('palm-date', 'Palm & Date',        'النخلة والتمر',  'palm',   2),
  ('table',     'Al Dhafra''s Table', 'مائدة الظفرة',   'dallah', 3),
  ('sands',     'The Sands',          'الرمال',         'dune',   4),
  ('stories',   'Keepers of Stories', 'حفظة الحكايات',  'falcon', 5),
  ('coast',     'Coast & Islands',    'الساحل والجزر',  'dhow',   6)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- Events (dates verified by the team from WAM, Oct 2026; times in UAE, end exclusive)
-- ---------------------------------------------------------------------------
insert into public.events (slug, name_en, name_ar, starts_at, ends_at, town_id, color_token, is_sample)
select v.slug, v.name_en, v.name_ar, v.starts_at::timestamptz, v.ends_at::timestamptz, t.id, v.color_token, false
from (values
  ('liwa-festival-2026',
   'Liwa International Festival 2026', 'مهرجان ليوا الدولي 2026',
   '2026-12-11 00:00+04', '2027-01-03 00:00+04', 'liwa', 'event-liwa'),
  ('al-dhafra-festival-2026-mz',
   'Al Dhafra Festival 2026 · Madinat Zayed', 'مهرجان الظفرة 2026 · مدينة زايد',
   '2026-12-03 00:00+04', '2026-12-11 00:00+04', 'madinat-zayed', 'event-dhafra'),
  ('al-dhafra-festival-2026-finale',
   'Al Dhafra Festival 2026 · Concluding stage', 'مهرجان الظفرة 2026 · المرحلة الختامية',
   '2026-12-12 00:00+04', '2026-12-20 00:00+04', 'madinat-zayed', 'event-dhafra')
) as v(slug, name_en, name_ar, starts_at, ends_at, town, color_token)
join public.towns t on t.slug = v.town
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- SAMPLE hosts (13, fictional). All 7 towns, all 6 categories, 4 young hosts.
-- ---------------------------------------------------------------------------
insert into public.hosts (slug, name_en, name_ar, bio_en, bio_ar, town_id, is_young, status, is_sample)
select v.slug, v.name_en, v.name_ar, v.bio_en, v.bio_ar, t.id, v.is_young, 'approved', true
from (values
  ('umm-saeed', 'Umm Saeed', 'أم سعيد',
   'Weaves Sadu on a ground loom, the way her mother taught her.',
   'تنسج السدو على النول الأرضي كما علمتها أمها.', 'liwa', false),
  ('hamad', 'Hamad', 'حمد',
   'Grows Khalas and Lulu dates on his family farm near the dunes.',
   'يزرع تمر الخلاص واللولو في مزرعة العائلة قرب الكثبان.', 'liwa', false),
  ('salem', 'Salem', 'سالم',
   'Takes guests for dune drives and sunset tea in the sands of Liwa.',
   'يأخذ الضيوف في جولات على الكثبان وشاي الغروب في رمال ليوا.', 'liwa', true),
  ('mariam', 'Mariam', 'مريم',
   'Makes luqaimat and karak at her family''s market stall.',
   'تحضّر اللقيمات والكرك في بسطة عائلتها في السوق.', 'madinat-zayed', true),
  ('abu-khalifa', 'Abu Khalifa', 'أبو خليفة',
   'Has trained falcons for forty winters and loves to talk about them.',
   'درّب الصقور أربعين شتاءً ويحب الحديث عنها.', 'madinat-zayed', false),
  ('umm-ahmed', 'Umm Ahmed', 'أم أحمد',
   'Draws henna for brides and guests at festivals.',
   'ترسم الحناء للعرائس والضيوف في المهرجانات.', 'ghayathi', false),
  ('grandpa-obaid', 'Grandpa Obaid', 'الجد عبيد',
   'Remembers the old routes between the wells and tells them as stories.',
   'يتذكر الدروب القديمة بين الآبار ويرويها حكايات.', 'ghayathi', false),
  ('fatima', 'Fatima', 'فاطمة',
   'Blends oud and perfume oils by hand.',
   'تمزج العود ودهن العطور بيديها.', 'ruwais', false),
  ('rashid', 'Rashid', 'راشد',
   'A young fisherman who sells the morning catch at the harbour.',
   'صياد شاب يبيع صيد الصباح عند الميناء.', 'mirfa', true),
  ('noura', 'Noura', 'نورة',
   'Weaves khoos baskets and mats from palm leaves.',
   'تصنع السلال والحصر من خوص النخيل.', 'mirfa', true),
  ('khalfan', 'Khalfan', 'خلفان',
   'Raises camels and knows each one by name.',
   'يربي الإبل ويعرف كل واحدة باسمها.', 'sila', false),
  ('umm-hamdan', 'Umm Hamdan', 'أم حمدان',
   'Cooks harees and balaleet for guests from her home kitchen.',
   'تطبخ الهريس والبلاليط للضيوف من مطبخ بيتها.', 'sila', false),
  ('sultan', 'Sultan', 'سلطان',
   'Tells the story of Delma''s pearl divers, his grandfather among them.',
   'يروي حكاية غواصي اللؤلؤ في دلما، ومنهم جده.', 'delma', false)
) as v(slug, name_en, name_ar, bio_en, bio_ar, town, is_young)
join public.towns t on t.slug = v.town
on conflict (slug) do nothing;

insert into public.host_categories (host_id, category_id)
select h.id, c.id
from (values
  ('umm-saeed', 'crafts'),
  ('hamad', 'palm-date'),
  ('salem', 'sands'),
  ('mariam', 'table'),
  ('abu-khalifa', 'sands'),
  ('abu-khalifa', 'stories'),
  ('umm-ahmed', 'crafts'),
  ('grandpa-obaid', 'stories'),
  ('fatima', 'crafts'),
  ('rashid', 'coast'),
  ('noura', 'crafts'),
  ('noura', 'palm-date'),
  ('khalfan', 'sands'),
  ('umm-hamdan', 'table'),
  ('sultan', 'coast'),
  ('sultan', 'stories')
) as v(host, category)
join public.hosts h on h.slug = v.host
join public.categories c on c.slug = v.category
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- SAMPLE stories (text only; audio is added later by the team)
-- ---------------------------------------------------------------------------
insert into public.stories (host_id, title_en, title_ar, transcript_ar, subtitle_en, subtitle_status, status, is_sample, sort)
select h.id, v.title_en, v.title_ar, v.transcript_ar, v.subtitle_en, 'approved', 'published', true, v.sort
from (values
  ('umm-saeed', 1, 'The first rug', 'أول بساط',
   'أول بساط نسجته كان عمري عشر سنوات. كانت أمي تقول: كل خط في السدو له اسم. الأحمر للفرح، والأسود لليل الصحراء.',
   'I wove my first rug when I was ten. My mother used to say: every line in Sadu has a name. Red is for joy, and black is for the desert night.'),
  ('hamad', 1, 'Waiting for the harvest', 'انتظار الصرام',
   'في الصيف ننتظر الرطب يومًا بيوم. أبي علمني أن النخلة مثل الضيف، تحتاج صبرًا وماءً وكلمة طيبة.',
   'In summer we wait for the fresh dates day by day. My father taught me that a palm is like a guest: it needs patience, water and a kind word.'),
  ('salem', 1, 'Reading the dunes', 'قراءة الكثبان',
   'الرمل يتغير كل يوم. جدي كان يعرف الطريق من شكل الكثيب ولون الرمل. أنا أتعلم منه حتى الآن.',
   'The sand changes every day. My grandfather knew the way from the shape of a dune and the colour of the sand. I am still learning from him.'),
  ('mariam', 1, 'My grandmother''s luqaimat', 'لقيمات جدتي',
   'هذه وصفة جدتي. السر في العجين والصبر، والدبس يجب أن يكون من تمرنا.',
   'This is my grandmother''s recipe. The secret is in the dough and in patience, and the date syrup must come from our own dates.'),
  ('abu-khalifa', 1, 'The first falcon', 'أول صقر',
   'أول صقر درّبته اسمه برق. كان سريعًا وعنيدًا. علّمني أن الصقر لا يُجبر، بل يُكسب بالثقة.',
   'The first falcon I trained was called Barq. He was fast and stubborn. He taught me that a falcon is never forced; it is won with trust.'),
  ('abu-khalifa', 2, 'Winter hunts', 'مقناص الشتاء',
   'في الشتاء كنا نخرج للمقناص أيامًا. القهوة على النار، والصقور على الأيدي، والحكايات حتى الفجر.',
   'In winter we went out hunting for days. Coffee on the fire, falcons on our hands, and stories until dawn.'),
  ('umm-ahmed', 1, 'Henna for the wedding', 'حناء العرس',
   'ليلة الحناء أجمل ليلة. أرسم للعروس نقشة لا تتكرر، حتى تتذكرها طول عمرها.',
   'The henna night is the most beautiful night. I draw the bride a pattern that is never repeated, so she remembers it all her life.'),
  ('grandpa-obaid', 1, 'The road between the wells', 'الدرب بين الآبار',
   'كنا نمشي من بئر إلى بئر. كل بئر لها اسم وحكاية. من يعرف الآبار لا يضيع في الصحراء.',
   'We walked from well to well. Every well has a name and a story. Whoever knows the wells is never lost in the desert.'),
  ('fatima', 1, 'The scent of home', 'ريحة البيت',
   'لكل بيت ريحة. أنا أمزج العود حتى يذكّر الناس ببيوت أهلهم.',
   'Every home has its scent. I blend oud so it reminds people of their families'' homes.'),
  ('rashid', 1, 'Before sunrise', 'قبل الشروق',
   'نخرج إلى البحر قبل الشروق. أبي يقرأ الموج، وأنا أتعلم. البحر يعطي من يحترمه.',
   'We go out to sea before sunrise. My father reads the waves, and I learn. The sea gives to those who respect it.'),
  ('noura', 1, 'Palm leaves', 'خوص النخيل',
   'الخوص يتنقع في الماء حتى يلين، ثم نجدله. كل سلة تأخذ أيامًا، وكل سلة فيها قصة.',
   'The palm leaves soak in water until they soften, then we braid them. Each basket takes days, and each one holds a story.'),
  ('khalfan', 1, 'A camel''s name', 'اسم الناقة',
   'كل ناقة لها اسم وطبع. هذه اسمها مزنة، تعرف صوتي من بعيد.',
   'Every camel has a name and a character. This one is called Mozna; she knows my voice from far away.'),
  ('umm-hamdan', 1, 'Harees for Ramadan', 'هريس رمضان',
   'الهريس يحتاج ساعات من الطبخ والتحريك. كنا نطبخه في رمضان ونوزعه على الجيران.',
   'Harees takes hours of cooking and stirring. We used to cook it in Ramadan and share it with the neighbours.'),
  ('sultan', 1, 'The pearl divers', 'غواصو اللؤلؤ',
   'جدي كان غواصًا. يغوص من الصباح حتى المغرب، والنهام يغني لهم على السفينة.',
   'My grandfather was a pearl diver. He dived from morning until sunset, while the nahham sang to the crew on the boat.')
) as v(host, sort, title_en, title_ar, transcript_ar, subtitle_en)
join public.hosts h on h.slug = v.host
where not exists (
  select 1 from public.stories s where s.host_id = h.id and s.title_en = v.title_en
);
