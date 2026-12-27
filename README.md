# Aroma Hub

A perfume marketplace for South African houses, made by LiboTech for Lithabo Holdings. Buyers pay by card on Paystack. Each house has its own shop, orders, invoices and bank account, and pays a monthly price to Aroma Hub.

- `src/shop.tsx` the storefront, bag, checkout and order pages
- `src/desk.tsx` the desk where a house runs its shop
- `src/control.tsx` the owner's control page: approve shops, prices, invoices, Paystack, activity
- `src/pay.ts` Paystack. `settle()` is the only code that marks anything as paid, after asking Paystack itself
- `db/001_market.sql` the database. Row-level security keeps each shop to its own rows

## Run it

```
npm install
node scripts/build.mjs assets
DATABASE_URL=... APP_KEY=... npm start
```

## Test it

`sh scripts/testdb.sh && npm test`. The tests use a pretend Paystack.

## Go live

1. Set `DATABASE_URL`, `APP_KEY`, `PUBLIC_URL` and `CRON_SECRET` in the hosting settings. Leave `REVIEW` out.
2. In Control, open Paystack and follow the three steps there. Saving a key turns practice off.
3. Set the monthly price under Control, Prices.
