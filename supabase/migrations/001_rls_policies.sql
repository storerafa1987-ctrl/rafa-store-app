-- Rafa Store — PostgreSQL / Supabase Row-Level Security (RLS) Migration
-- Apply this schema when connecting a hosted Supabase or PostgreSQL instance.

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code TEXT NOT NULL UNIQUE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  guest_principal_id TEXT,
  items JSONB NOT NULL,
  total_cents INTEGER NOT NULL CHECK (total_cents > 0),
  encrypted_shipping_payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'preparing', 'shipped', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT owner_or_guest_required CHECK (owner_id IS NOT NULL OR guest_principal_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, product_id)
);

-- Enable Row-Level Security on all user-scoped tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;

-- Profiles: users can only read and update their own profile
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Orders: strict owner isolation (or matching signed guest header claim)
CREATE POLICY "orders_select_own"
  ON public.orders FOR SELECT
  USING (
    auth.uid() = owner_id
    OR (
      guest_principal_id IS NOT NULL
      AND guest_principal_id = current_setting('request.headers', true)::json->>'x-guest-principal'
    )
  );

CREATE POLICY "orders_insert_own"
  ON public.orders FOR INSERT
  WITH CHECK (
    auth.uid() = owner_id
    OR (owner_id IS NULL AND guest_principal_id IS NOT NULL)
  );

CREATE POLICY "orders_delete_own"
  ON public.orders FOR DELETE
  USING (auth.uid() = owner_id);

-- Wishlists: authenticated owner only
CREATE POLICY "wishlists_all_own"
  ON public.wishlists FOR ALL
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);
