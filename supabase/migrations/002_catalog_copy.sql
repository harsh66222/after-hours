-- Complete the existing concept products without changing prices or stock.
begin;
update public.products p set
 description=case when p.description='' then v.description else p.description end,
 subtitle=case when p.subtitle='' then v.subtitle else p.subtitle end,
 family=case when p.family='' then v.family else p.family end,
 top=case when p.top='' then v.top else p.top end,
 heart=case when p.heart='' then v.heart else p.heart end,
 base=case when p.base='' then v.base else p.base end
from (values
 ('equus','Warm amber meets textured cedar and a soft vanilla finish. A bold little companion for evenings that unfold slowly.','The golden hour','Warm & Woody','Bergamot, pink pepper','Cedar, soft spices','Amber, vanilla'),
 ('regalia','An opulent study in contrasts: luminous saffron, rich oud and an amber trail. For the moments you want to make your own.','An ornate obsession','Deep & Spiced','Saffron, cardamom','Oud, rose','Amber, sandalwood'),
 ('aer','Bright citrus opens into smooth sandalwood and a quiet musk. Fresh, fluid and quietly unexpected.','A different kind of air','Fresh & Clean','Bergamot, mandarin','Sandalwood, iris','Musk, soft woods')
) as v(id,description,subtitle,family,top,heart,base)
where p.id=v.id;
commit;
