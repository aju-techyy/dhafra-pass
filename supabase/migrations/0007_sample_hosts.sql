-- Dhafra Pass · 0007 more SAMPLE hosts, offerings and rewards (Phase 3)
-- Run in the Supabase SQL Editor AFTER 0006. Safe to re-run.
-- Everything here is fictional (is_sample = true) and shows a "Sample" label.
-- With these, every category has at least 5 hosts and all 7 towns are covered,
-- so every collection can be completed.

-- ---------------------------------------------------------------------------
-- 11 more sample hosts (24 in total)
-- ---------------------------------------------------------------------------
insert into public.hosts (slug, name_en, name_ar, bio_en, bio_ar, town_id, is_young, status, is_sample)
select v.slug, v.name_en, v.name_ar, v.bio_en, v.bio_ar, t.id, v.is_young, 'approved', true
from (values
  ('aisha', 'Aisha', 'عائشة',
   'Presses date syrup and bakes date cakes from her family''s palms.',
   'تصنع دبس التمر وكعك التمر من نخيل عائلتها.', 'liwa', false),
  ('shamma', 'Shamma', 'شما',
   'Reads the stars over the dunes and shares the stories behind them.',
   'تقرأ النجوم فوق الكثبان وتروي حكاياتها.', 'liwa', true),
  ('saif', 'Saif', 'سيف',
   'Grows young palms and climbs the tall ones at harvest time.',
   'يزرع فسائل النخيل ويصعد النخل العالي وقت الصرام.', 'madinat-zayed', true),
  ('umm-majid', 'Umm Majid', 'أم ماجد',
   'Bakes regag and khameer bread over the fire.',
   'تخبز الرقاق والخمير على النار.', 'ghayathi', false),
  ('yousef', 'Yousef', 'يوسف',
   'Makes camel saddles and leather goods by hand.',
   'يصنع سروج الإبل والجلديات بيديه.', 'ghayathi', true),
  ('ahmed', 'Ahmed', 'أحمد',
   'Carves small wooden dhows like the one his grandfather sailed.',
   'ينحت سفنًا خشبية صغيرة تشبه سفينة جده.', 'ruwais', false),
  ('umm-khalid', 'Umm Khalid', 'أم خالد',
   'Knows the old riddles and songs by heart.',
   'تحفظ الألغاز والأهازيج القديمة.', 'ruwais', false),
  ('abu-mohammed', 'Abu Mohammed', 'أبو محمد',
   'An old captain who still tells the winds by name.',
   'نوخذة قديم ما زال يعرف الرياح بأسمائها.', 'mirfa', false),
  ('mubarak', 'Mubarak', 'مبارك',
   'Raises salukis and runs them on the open sand.',
   'يربي كلاب السلوقي ويركض معها على الرمال.', 'sila', false),
  ('hessa', 'Hessa', 'حصة',
   'Salts and dries fish the island way.',
   'تملّح السمك وتجففه على طريقة أهل الجزيرة.', 'delma', false),
  ('maitha', 'Maitha', 'ميثاء',
   'Keeps her family''s small palm garden on the island.',
   'تعتني ببستان نخيل عائلتها الصغير في الجزيرة.', 'delma', false)
) as v(slug, name_en, name_ar, bio_en, bio_ar, town, is_young)
join public.towns t on t.slug = v.town
on conflict (slug) do nothing;

insert into public.host_categories (host_id, category_id)
select h.id, c.id
from (values
  ('aisha', 'palm-date'),
  ('aisha', 'table'),
  ('shamma', 'sands'),
  ('shamma', 'stories'),
  ('saif', 'palm-date'),
  ('umm-majid', 'table'),
  ('yousef', 'crafts'),
  ('ahmed', 'crafts'),
  ('ahmed', 'coast'),
  ('umm-khalid', 'stories'),
  ('abu-mohammed', 'coast'),
  ('abu-mohammed', 'stories'),
  ('mubarak', 'sands'),
  ('hessa', 'coast'),
  ('hessa', 'table'),
  ('maitha', 'palm-date')
) as v(host, category)
join public.hosts h on h.slug = v.host and h.is_sample
join public.categories c on c.slug = v.category
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- One sample story for each new host (text only)
-- ---------------------------------------------------------------------------
insert into public.stories (host_id, title_en, title_ar, transcript_ar, subtitle_en, subtitle_status, status, is_sample, sort)
select h.id, v.title_en, v.title_ar, v.transcript_ar, v.subtitle_en, 'approved', 'published', true, 1
from (values
  ('aisha', 'The first pressing', 'أول دبس',
   'نضع التمر فوق بعضه وننتظر. الدبس ينزل على مهل، وأمي تقول: الطيب لا يأتي بسرعة.',
   'We stack the dates and wait. The syrup comes down slowly, and my mother says: good things never come fast.'),
  ('shamma', 'Suhail', 'نجم سهيل',
   'إذا طلع سهيل فرح الناس، لأن الحر بدأ يخف. جدتي كانت تنتظره كل سنة مثل ضيف عزيز.',
   'When the star Suhail rises, people are glad, because the heat begins to fade. My grandmother waited for it every year like a dear guest.'),
  ('saif', 'Up the palm', 'فوق النخلة',
   'أول مرة صعدت النخلة كنت خائفًا. قال لي عمي: لا تنظر إلى الأرض، انظر إلى الرطب.',
   'I was afraid the first time I climbed a palm. My uncle told me: don''t look at the ground, look at the dates.'),
  ('umm-majid', 'Bread for everyone', 'خبز للجميع',
   'كانت رائحة الخبز تجمع الجيران. من يمر على بابنا لا يذهب إلا ومعه رقاق.',
   'The smell of bread brought the neighbours together. Nobody passed our door without leaving with regag.'),
  ('yousef', 'My first saddle', 'أول سرج',
   'أول سرج صنعته كان مائلًا. ضحك أبي وقال: الناقة ستسامحك، لكن تعلّم.',
   'The first saddle I made was crooked. My father laughed and said: the camel will forgive you, but learn.'),
  ('ahmed', 'A dhow in my hand', 'سفينة في يدي',
   'جدي كان يصف لي سفينته لوحًا لوحًا. أنا لم أرها، لكني نحتّها.',
   'My grandfather described his dhow to me plank by plank. I never saw it, but I carved it.'),
  ('umm-khalid', 'Riddles at night', 'ألغاز الليل',
   'كنا نجلس بعد العشاء، وكل واحد يقول لغزًا. من لا يعرف الجواب يصب القهوة.',
   'We sat together after dinner and each of us told a riddle. Whoever didn''t know the answer poured the coffee.'),
  ('abu-mohammed', 'The north wind', 'ريح الشمال',
   'إذا هبت الشمال عرفنا من لون البحر. كنا نرجع قبل الموج، والحمد لله رجعنا دائمًا.',
   'When the north wind came, we knew it from the colour of the sea. We turned back before the waves, and thank God we always came home.'),
  ('mubarak', 'Faster than the wind', 'أسرع من الريح',
   'السلوقي لا ينبح كثيرًا. ينظر إليك، وتفهم أنه جاهز للركض.',
   'A saluki doesn''t bark much. It looks at you, and you understand it is ready to run.'),
  ('hessa', 'Salt and sun', 'الملح والشمس',
   'السمك والملح والشمس، هذا كل شيء. كان بيتنا يعيش على المالح أيام الشتاء.',
   'Fish, salt and sun, that is all. Our home lived on salted fish through the winter days.'),
  ('maitha', 'A palm for every child', 'نخلة لكل طفل',
   'زرع أبي نخلة يوم ولادة كل واحد منا. نخلتي ما زالت أطول مني.',
   'My father planted a palm on the day each of us was born. Mine is still taller than me.')
) as v(host, title_en, title_ar, transcript_ar, subtitle_en)
join public.hosts h on h.slug = v.host and h.is_sample
where not exists (
  select 1 from public.stories s where s.host_id = h.id and s.title_en = v.title_en
);

-- ---------------------------------------------------------------------------
-- 1–3 sample offerings for each of the 24 sample hosts (sample prices)
-- ---------------------------------------------------------------------------
insert into public.offerings (host_id, kind, title_en, title_ar, price_aed, is_sample)
select h.id, v.kind, v.title_en, v.title_ar, v.price_aed::numeric, true
from (values
  ('umm-saeed', 'product', 'Small Sadu rug', 'بساط سدو صغير', '350'),
  ('umm-saeed', 'product', 'Sadu bookmark', 'فاصل كتاب من السدو', '25'),
  ('umm-saeed', 'experience', 'An hour at the loom', 'ساعة على النول', '80'),
  ('hamad', 'product', 'Khalas dates, 1 kg', 'تمر خلاص، 1 كجم', '40'),
  ('hamad', 'experience', 'Walk through the palm farm', 'جولة في مزرعة النخيل', '50'),
  ('salem', 'experience', 'Dune drive', 'جولة على الكثبان', '200'),
  ('salem', 'experience', 'Sunset tea in the dunes', 'شاي الغروب على الكثبان', '60'),
  ('mariam', 'product', 'Karak', 'كرك', '5'),
  ('mariam', 'product', 'Plate of luqaimat', 'صحن لقيمات', '15'),
  ('abu-khalifa', 'experience', 'Meet the falcons', 'لقاء مع الصقور', '70'),
  ('umm-ahmed', 'service', 'Henna for one hand', 'حناء لليد الواحدة', '30'),
  ('umm-ahmed', 'service', 'Henna for both hands', 'حناء لليدين', '50'),
  ('grandpa-obaid', 'experience', 'Coffee and old stories', 'قهوة وحكايات قديمة', '20'),
  ('fatima', 'product', 'Oud blend, small bottle', 'خلطة عود، زجاجة صغيرة', '90'),
  ('fatima', 'product', 'Home bukhoor', 'بخور البيت', '45'),
  ('rashid', 'product', 'Fresh catch, 1 kg', 'سمك طازج، 1 كجم', '35'),
  ('rashid', 'experience', 'Morning at the harbour', 'صباح في الميناء', '100'),
  ('noura', 'product', 'Khoos basket', 'سلة خوص', '60'),
  ('noura', 'product', 'Khoos hand fan', 'مهفة خوص', '20'),
  ('khalfan', 'product', 'Fresh camel milk', 'حليب نوق طازج', '10'),
  ('khalfan', 'experience', 'Visit the camels', 'زيارة الإبل', '40'),
  ('umm-hamdan', 'product', 'Bowl of harees', 'طبق هريس', '25'),
  ('umm-hamdan', 'product', 'Plate of balaleet', 'صحن بلاليط', '20'),
  ('sultan', 'experience', 'Walk by the old harbour', 'جولة عند الميناء القديم', '50'),
  ('aisha', 'product', 'Date syrup, 500 ml', 'دبس تمر، 500 مل', '30'),
  ('aisha', 'product', 'Date cake', 'كعكة تمر', '12'),
  ('shamma', 'experience', 'An evening under the stars', 'أمسية تحت النجوم', '90'),
  ('saif', 'product', 'Young palm', 'فسيلة نخل', '75'),
  ('saif', 'product', 'Lulu dates, 1 kg', 'تمر لولو، 1 كجم', '35'),
  ('umm-majid', 'product', 'Regag with cheese', 'رقاق بالجبن', '10'),
  ('umm-majid', 'product', 'Khameer bread', 'خبز خمير', '8'),
  ('yousef', 'product', 'Leather key holder', 'علاقة مفاتيح جلدية', '30'),
  ('yousef', 'product', 'Leather wallet', 'محفظة جلدية', '120'),
  ('ahmed', 'product', 'Small wooden dhow', 'سفينة خشبية صغيرة', '150'),
  ('umm-khalid', 'experience', 'Riddle evening', 'أمسية ألغاز', '25'),
  ('abu-mohammed', 'experience', 'Tea with the captain', 'شاي مع النوخذة', '20'),
  ('mubarak', 'experience', 'Meet the salukis', 'لقاء مع السلوقي', '45'),
  ('hessa', 'product', 'Maleh, 500 g', 'مالح، 500 جم', '40'),
  ('maitha', 'product', 'Island dates, 500 g', 'تمر الجزيرة، 500 جم', '25'),
  ('maitha', 'experience', 'Coffee in the palm garden', 'قهوة في بستان النخيل', '30')
) as v(host, kind, title_en, title_ar, price_aed)
join public.hosts h on h.slug = v.host and h.is_sample
where not exists (
  select 1 from public.offerings o where o.host_id = h.id and o.title_en = v.title_en
);

-- ---------------------------------------------------------------------------
-- Sample rewards for some hosts (stamps from that host, on different days)
-- ---------------------------------------------------------------------------
insert into public.rewards (host_id, title_en, title_ar, stamps_required, is_sample)
select h.id, v.title_en, v.title_ar, v.stamps_required, true
from (values
  ('mariam', 'Free karak', 'كرك مجاني', 3),
  ('hamad', 'Free box of dates', 'علبة تمر مجانية', 3),
  ('umm-ahmed', 'Free small henna', 'حناء صغيرة مجانية', 2),
  ('noura', 'Free hand fan', 'مهفة مجانية', 3),
  ('umm-hamdan', 'Free balaleet', 'بلاليط مجاني', 3),
  ('abu-khalifa', 'Photo with a falcon', 'صورة مع الصقر', 2),
  ('aisha', 'Free date cake', 'كعكة تمر مجانية', 2),
  ('umm-majid', 'Free regag', 'رقاق مجاني', 3),
  ('khalfan', 'Free camel milk', 'حليب نوق مجاني', 2),
  ('maitha', 'Free coffee and dates', 'قهوة وتمر مجانًا', 2)
) as v(host, title_en, title_ar, stamps_required)
join public.hosts h on h.slug = v.host and h.is_sample
where not exists (
  select 1 from public.rewards r where r.host_id = h.id and r.title_en = v.title_en
);

-- ---------------------------------------------------------------------------
-- Check: every row below should say ok
-- ---------------------------------------------------------------------------
select 'category ' || c.slug as what, count(h.id) as hosts,
       case when count(h.id) >= 5 then 'ok' else 'TOO FEW' end as result
from public.categories c
left join public.host_categories hc on hc.category_id = c.id
left join public.hosts h on h.id = hc.host_id and h.status = 'approved'
group by c.slug
union all
select 'town ' || t.slug, count(h.id),
       case when count(h.id) >= 1 then 'ok' else 'MISSING' end
from public.towns t
left join public.hosts h on h.town_id = t.id and h.status = 'approved'
group by t.slug
order by 1;
