-- Aroma Hub: a perfume marketplace. Each shop sees only its own rows; the database itself enforces it.
CREATE TABLE store (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  name text NOT NULL, about text NOT NULL DEFAULT '',
  house boolean NOT NULL DEFAULT false, -- the owner's own brand: pays no fee, money goes straight to the main account
  state text NOT NULL DEFAULT 'new' CHECK (state IN ('new','trial','active','paused','closed')),
  trial_ends date,
  town text NOT NULL, province text NOT NULL, phone text NOT NULL, email text NOT NULL,
  legal_name text NOT NULL, reg_no text NOT NULL DEFAULT '', vat_no text NOT NULL DEFAULT '', address text NOT NULL DEFAULT '',
  delivery_cents int NOT NULL DEFAULT 0 CHECK (delivery_cents >= 0), free_over_cents int CHECK (free_over_cents > 0),
  delivery_note text NOT NULL DEFAULT '',
  subaccount text, bank_name text, bank_last4 text,
  next_order int NOT NULL DEFAULT 1001,
  agreed_version text NOT NULL, agreed_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_house ON store (house) WHERE house;
CREATE TABLE person (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid REFERENCES store ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('platform','owner')),
  name text NOT NULL, email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL, must_change boolean NOT NULL DEFAULT false,
  mfa_secret text, mfa_on boolean NOT NULL DEFAULT false, mfa_step bigint NOT NULL DEFAULT 0, backup text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(), CHECK (role = 'platform' OR store_id IS NOT NULL)
);
CREATE TABLE session (
  id text PRIMARY KEY, person_id uuid NOT NULL REFERENCES person ON DELETE CASCADE,
  checked boolean NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE picture (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid NOT NULL REFERENCES store ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('image/webp','image/jpeg','image/png')), bytes bytea NOT NULL CHECK (octet_length(bytes) <= 1000000),
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (id, store_id)
);
CREATE TABLE product (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid NOT NULL REFERENCES store ON DELETE CASCADE,
  slug text NOT NULL, name text NOT NULL, kind text NOT NULL, size text NOT NULL,
  price_cents int NOT NULL CHECK (price_cents BETWEEN 100 AND 10000000), stock int CHECK (stock >= 0), -- empty stock means it is not counted
  story text NOT NULL, top text NOT NULL DEFAULT '', heart text NOT NULL DEFAULT '', base text NOT NULL DEFAULT '', ingredients text NOT NULL DEFAULT '',
  picture_id uuid, art text, live boolean NOT NULL DEFAULT true, position int NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, slug), FOREIGN KEY (picture_id, store_id) REFERENCES picture (id, store_id)
);
-- Orders and invoices stay when a shop closes, because a business has to keep them.
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid NOT NULL REFERENCES store ON DELETE RESTRICT,
  number int, buyer jsonb NOT NULL, gift text NOT NULL DEFAULT '', items jsonb NOT NULL,
  goods_cents int NOT NULL, delivery_cents int NOT NULL, total_cents int NOT NULL CHECK (total_cents = goods_cents + delivery_cents AND total_cents > 0),
  commission_cents int NOT NULL DEFAULT 0 CHECK (commission_cents BETWEEN 0 AND total_cents),
  state text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting','paid','sent','delivered','refunded')),
  practice boolean NOT NULL DEFAULT false, seller jsonb, channel text, tracking text NOT NULL DEFAULT '', short boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz, sent_at timestamptz, delivered_at timestamptz,
  UNIQUE (store_id, number), CHECK (state = 'waiting' OR (paid_at IS NOT NULL AND number IS NOT NULL))
);
CREATE INDEX ON orders (store_id, state, paid_at DESC);
-- What a shop owes for its place on Aroma Hub.
CREATE TABLE fee (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), number int GENERATED ALWAYS AS IDENTITY UNIQUE,
  store_id uuid NOT NULL REFERENCES store ON DELETE RESTRICT, month date NOT NULL,
  total_cents int NOT NULL CHECK (total_cents > 0), state text NOT NULL DEFAULT 'sent' CHECK (state IN ('sent','paid','cancelled')),
  due date NOT NULL, paid_on date, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_fee_a_month ON fee (store_id, month) WHERE state <> 'cancelled';
-- One row for each time somebody goes to pay. Paystack is asked about each one.
CREATE TABLE attempt (
  ref text PRIMARY KEY, store_id uuid NOT NULL REFERENCES store ON DELETE RESTRICT, order_id uuid REFERENCES orders ON DELETE CASCADE, fee_id uuid REFERENCES fee,
  cents int NOT NULL, practice boolean NOT NULL, done boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(order_id, fee_id) = 1)
);
CREATE TABLE enquiry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid NOT NULL REFERENCES store ON DELETE CASCADE,
  name text NOT NULL, email text NOT NULL, message text NOT NULL, done boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE mail (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, store_id uuid REFERENCES store ON DELETE CASCADE, order_id uuid REFERENCES orders ON DELETE CASCADE,
  kind text NOT NULL, tries int NOT NULL DEFAULT 0, sent_at timestamptz, next_try timestamptz NOT NULL DEFAULT now(), UNIQUE (kind, order_id)
);
CREATE TABLE setting (key text PRIMARY KEY, value text NOT NULL);
CREATE TABLE hit (key text PRIMARY KEY, n int NOT NULL, until timestamptz NOT NULL);
CREATE TABLE log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, store_id uuid REFERENCES store ON DELETE CASCADE,
  who text NOT NULL, what text NOT NULL, at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION sees(s uuid) RETURNS boolean LANGUAGE sql STABLE AS
  $$ SELECT coalesce(current_setting('app.scope', true) = 'all' OR s::text = current_setting('app.store', true), false) $$;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['person','picture','product','orders','fee','attempt','enquiry','mail','log'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY own_store ON %I USING (sees(store_id)) WITH CHECK (sees(store_id))', t);
  END LOOP;
END $$;
ALTER TABLE store ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_store ON store USING (sees(id)) WITH CHECK (sees(id));
-- Secrets and sign-ins are only readable when the code works across all shops, never from inside a shop's own desk.
ALTER TABLE setting ENABLE ROW LEVEL SECURITY; CREATE POLICY everyone ON setting USING (coalesce(current_setting('app.scope', true) = 'all', false));
ALTER TABLE session ENABLE ROW LEVEL SECURITY; CREATE POLICY everyone ON session USING (coalesce(current_setting('app.scope', true) = 'all', false));

GRANT USAGE ON SCHEMA public TO nocturne_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO nocturne_app;
REVOKE UPDATE, DELETE ON log FROM nocturne_app; -- the activity log can be added to, never changed
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO nocturne_app;

-- The owner's own house and its first three perfumes, as they were in the first version of the site.
INSERT INTO store (slug, name, about, house, state, town, province, phone, email, legal_name, agreed_version)
VALUES ('nocturne', 'Nocturne Parfums', 'A fragrance house inspired by the quiet hours after a jazz set. The Blue Hour brings juniper, cedar and amber together in three forms.', true, 'active', 'Durban', 'KwaZulu-Natal', '076 474 6836', 'info@libotech.ai', 'Lithabo Holdings', '2026-12-27');
INSERT INTO product (store_id, slug, name, kind, size, price_cents, story, top, heart, base, art, position)
SELECT s.id, p.* FROM store s, (VALUES
  ('eau-de-parfum', 'The Blue Hour Eau de Parfum', 'Eau de parfum', '75 ml', 245000, 'The full scent, in glass. Crisp juniper when you spray it, textured cedar underneath, and warm amber that stays close to the skin.', 'Juniper', 'Cedar', 'Amber', 'edp', 1),
  ('hair-mist', 'The Blue Hour Hair Mist', 'Hair mist', '30 ml', 85000, 'A light veil of the same scent for your hair. Soft amber and a touch of juniper that you notice when you turn your head.', 'Juniper', '', 'Amber', 'mist', 2),
  ('solid-perfume', 'The Blue Hour Solid Perfume', 'Solid perfume', '3 g', 69000, 'A pocket-sized balm with cedar and soft amber. Warm a little on your fingertip and press it to your wrists.', '', 'Cedar', 'Amber', 'solid', 3)
) AS p WHERE s.slug = 'nocturne';
