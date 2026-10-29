begin;
create table if not exists public.admin_members (
 user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admin_members enable row level security;
revoke all on public.admin_members from anon, authenticated;
create or replace function public.is_store_admin() returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.admin_members where user_id=auth.uid());
$$;
revoke all on function public.is_store_admin() from public;
grant execute on function public.is_store_admin() to anon, authenticated;

alter table public.products add column if not exists color text default '#bf681d';
alter table public.products enable row level security;
create policy "Store admins manage products" on public.products for all to authenticated
 using (public.is_store_admin()) with check (public.is_store_admin());
grant select, insert, update, delete on public.products to authenticated;

create table if not exists public.store_settings (
 id boolean primary key default true check(id), story text not null
);
alter table public.store_settings enable row level security;
create policy "Read brand story" on public.store_settings for select to anon,authenticated using(true);
create policy "Admins update story" on public.store_settings for update to authenticated
 using(public.is_store_admin()) with check(public.is_store_admin());
grant select on public.store_settings to anon,authenticated;
grant update on public.store_settings to authenticated;
insert into public.store_settings(id,story) values(true,'Inspired by collectible spirits bottles. Created for the intimate ritual of fragrance. An object to hold onto, long after the evening ends.') on conflict do nothing;

create table if not exists public.store_orders (
 id text primary key, created_at timestamptz not null default now(),
 customer jsonb not null, items jsonb not null, total numeric(12,2) not null check(total>=0),
 payment text not null default 'pending', status text not null default 'Awaiting payment',
 tracking text not null default '', payment_token_hash text not null,
 gateway_order_id text unique, gateway_payment_id text unique
);
alter table public.store_orders enable row level security;
revoke all on public.store_orders from anon,authenticated;
grant select on public.store_orders to authenticated;
create policy "Admins read orders" on public.store_orders for select to authenticated using(public.is_store_admin());
-- No direct customer access to orders, customer addresses or payment tokens.
-- Fulfilment may change only status/tracking, never totals/payment state.
create or replace function public.fulfil_store_order(order_id text,new_status text,new_tracking text)
 returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_store_admin() then raise exception 'Admin access required'; end if;
 if new_status not in ('Confirmed','Packed','Dispatched','Delivered') or length(new_tracking)>200 then raise exception 'Invalid fulfilment'; end if;
 update public.store_orders set status=new_status,tracking=new_tracking where id=order_id and payment='paid';
 if not found then raise exception 'Paid order not found'; end if;
end; $$;
revoke all on function public.fulfil_store_order(text,text,text) from public;
grant execute on function public.fulfil_store_order(text,text,text) to authenticated;

create table if not exists public.store_reviews (
 id uuid primary key default gen_random_uuid(), product_id text not null references public.products(id),
 name text not null check(length(name) between 1 and 60), title text not null check(length(title) between 1 and 100),
 text text not null check(length(text) between 10 and 1000), rating integer not null check(rating between 1 and 5),
 approved boolean not null default false, created_at timestamptz not null default now()
);
alter table public.store_reviews enable row level security;
create policy "Read approved feedback" on public.store_reviews for select to anon,authenticated using(approved and exists(select 1 from public.products p where p.id=product_id and p.active));
create policy "Admins moderate feedback" on public.store_reviews for all to authenticated using(public.is_store_admin()) with check(public.is_store_admin());
grant select on public.store_reviews to anon,authenticated;
grant insert,update,delete on public.store_reviews to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('perfume-images','perfume-images',true,5242880,array['image/webp']) on conflict(id) do nothing;
create policy "Admins upload perfume images" on storage.objects for insert to authenticated
 with check(bucket_id='perfume-images' and public.is_store_admin());
-- No anonymous writes, no public order/review submission and no open admin setup.
commit;
