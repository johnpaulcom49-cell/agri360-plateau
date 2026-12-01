-- 0011: reference data only. These are crop/category names for selection lists,
-- not agricultural statistics, verified facilities, buyers or transactions.
-- Expert review is required before production use.

insert into public.crops (slug, name, scientific_name, category, source_reference)
values
  ('maize', 'Maize', 'Zea mays', 'cereal', 'Reference list - requires expert review'),
  ('rice', 'Rice', 'Oryza sativa', 'cereal', 'Reference list - requires expert review'),
  ('sorghum', 'Sorghum', 'Sorghum bicolor', 'cereal', 'Reference list - requires expert review'),
  ('millet', 'Millet', 'Pennisetum glaucum', 'cereal', 'Reference list - requires expert review'),
  ('yam', 'Yam', 'Dioscorea spp.', 'root_tuber', 'Reference list - requires expert review'),
  ('cassava', 'Cassava', 'Manihot esculenta', 'root_tuber', 'Reference list - requires expert review'),
  ('cocoyam', 'Cocoyam', 'Colocasia esculenta', 'root_tuber', 'Reference list - requires expert review'),
  ('groundnut', 'Groundnut', 'Arachis hypogaea', 'legume', 'Reference list - requires expert review'),
  ('soybean', 'Soybean', 'Glycine max', 'legume', 'Reference list - requires expert review'),
  ('beans', 'Beans', 'Phaseolus vulgaris', 'legume', 'Reference list - requires expert review'),
  ('tomato', 'Tomato', 'Solanum lycopersicum', 'vegetable', 'Reference list - requires expert review'),
  ('pepper', 'Pepper', 'Capsicum spp.', 'vegetable', 'Reference list - requires expert review'),
  ('banana', 'Banana', 'Musa spp.', 'fruit', 'Reference list - requires expert review'),
  ('cotton', 'Cotton', 'Gossypium hirsutum', 'cash_crop', 'Reference list - requires expert review')
on conflict (slug) do nothing;

insert into public.marketplace_categories (name)
values ('Cereals and grains'), ('Root crops and tubers'), ('Legumes'),
       ('Vegetables'), ('Fruits'), ('Cash crops')
on conflict (name) do nothing;
