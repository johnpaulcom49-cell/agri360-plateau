-- Persist replies from farmers to buyer enquiries.
alter table public.buyer_enquiries
  add column if not exists farmer_response text;
