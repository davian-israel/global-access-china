# Improvement backlog

Goal: shopping on Global-AccessChina feels as easy as Amazon or AliExpress, from search to paid order.
The daily improvement agent takes the top unticked item that is safe to do, ships it, ticks it here
with the date, and adds new items it finds. Davian can reorder or add items at any time.

Rules for every item: no extra Taobao API calls on page load unless cached (every call is billed);
works on a phone first; accessible (labels, keyboard, contrast); no fake reviews, ratings or stock counts.

## Find
- [x] Compact phone header: one-line shipping bar, one-line preview notice the shopper can hide for the visit, logo + Track + Cart on one row above search (iPhone 13: 357px → 248px, 201px with the notice hidden) (2026-12-20)
- [x] Recently viewed products row on home and product pages (stored in the browser) (2026-12-19)
- [x] "Clear recent searches" row under the recent searches in the suggestions list: tap or arrow keys + Enter, announced to screen readers, also removes them from the zero-result help (2026-12-21)
- [x] "Shop the department" link above search results when the search names a department or subcategory outright (whole words, plural-insensitive, from the ontology; no API calls), e.g. "red dresses" → Dresses (2026-12-22)
- [x] Results count reads "1 product on this page" (singular), with thousands separators on large Taobao totals; one shared count helper also used for the search-suggestions announcement (2026-12-23)
- [x] One plain word now links to its department: "kitchen" → Kitchen and dining, "phone" → Phones and accessories, "hair" → Beauty, hair and wigs, "dog" → Pet supplies, and so on (department altLabels in taxonomy.ts; more specific labels still win, e.g. "phone case" → Phone cases) (2026-12-24)
- [x] Kids' shoes (童鞋) and Furniture (家具) concepts in taxonomy.ts: "baby shoes", "school shoes" → Kids' shoes; "office chair", "sofa", "dining table" → Furniture (ships by sea, priced by volume); "desk lamp" still → Lighting (2026-12-25)
- [x] Empty department pages never dead-end: a "See all <department>" button and "More in <department>" chips for nearby subcategories (in the preview, only ones that have sample products; the browse response says which, no extra calls), and the long featured list is skipped when those links show (2026-12-26)
- [x] 2026-12-27 Sample catalogue: 12 whole departments have no sample products and Shoes and Agricultural supplies were featured: the preview now hides featured links with nothing behind them, and home tiles put stocked departments first and mark empty ones "Not in the preview yet" (category list carries hasProducts in preview only)
- [x] 2026-12-28 Preview "Did you mean" chips skip departments with no sample products, and the header search-scope menu never offers an empty one (it falls back to the parent department or to all departments); from hasProducts in the cached category list, live mode unchanged
- [x] 2026-12-29 Preview search suggestions (typeahead) never offer a department with no sample products; an empty subcategory is swapped for its stocked department ("T-shirts and tops" -> Women's clothing, labelled "no T-shirts and tops in the preview yet"). Live mode unchanged, no API calls
- [x] 2026-12-31 Preview empty pages explain themselves: a "Preview" tag and a named heading ("No USB drives and storage in the preview yet", "No sample products match “blue kettle”") saying only sample products are searched and live Taobao search will fill the page; with a price filter on, the filter is named as the likelier cause. Live wording unchanged, no API calls
- [x] 2027-01-01 Home tiles lead with the featured departments in live mode too (before: plain ontology order, so Men and Underwear came before Phones and Solar). Featured comes from the home rows in taxonomy.ts, including a department featured through a subcategory (Beauty via Human hair wigs); in the preview, empty departments still go last. Browser only, no API calls
- [x] Home tiles: featured tiles look the same as the rest; consider a small "Popular" label or a separate "Popular departments" heading above them (2027-01-02: "Featured departments" and "More departments" headings from the ontology via tileGroups; "Popular" avoided as it would claim data we do not have)
- [ ] Department side list in the preview: mark or dim subcategories with no sample products (the browse response now carries hasProducts)
- [ ] Furniture product pages: suggest sea freight first for bulky items (volume-priced), since air is priced by weight and minimum kg
- [ ] Phone results page: the department list and price form sit above the products, so shoppers scroll a full screen before the first result; collapse them into a "Filters" button/sheet on phones
- [ ] Typo-tolerant search: when Taobao returns nothing, offer a one-tap search for the corrected spelling (needs a cached word list from the ontology labels)
- [ ] Phone home page: 21 department tiles in two columns run about five screens; show the 8 featured ones first with a "See all departments" button
- [ ] Phone home page: the Recently viewed row sits below all 21 department tiles, so returning shoppers scroll ~5 screens to reach it; move it above the tiles (or do the featured-tiles item first)
- [x] 2026-12-30 Typeahead always starts with "<words> in all departments" (search icon): one tap searches everything for exactly what was typed, clears any department scope, so typing an empty department's name (93 of 178 labels in the preview) no longer shows an empty list. Browser only, no API calls
- [x] 2026-12-30 Checked: typeahead rows stay on one line on narrow phones (label truncates with an ellipsis, .lbl nowrap/min-width:0)
- [ ] Department icons in the horizontal department strip and the results-page department list (icons now live in the ontology)
- [ ] Product page: offer the product's department in the header search scope too (needs the product's ontology id in the product response)
- [ ] Phone header: "Track" and "Cart" now sit beside the logo as text buttons; swap them for labelled icons (cart icon with a count badge) to free more room
- [ ] Phone header: hide the header on scroll down and bring it back on scroll up (like Amazon) so results get the whole screen
- [ ] Search box text is 15px, so iPhones zoom the page in when it is tapped: use 16px on phones for the search box (and check every other input)
- [ ] Price filter inputs are 40px tall and the sort select is 40px: raise to 44px touch targets on phones to match the filter chips
- [ ] Empty-page notice: "Remove price filter" button sits below the text; on phones put it first when the notice blames the price filter
- [ ] Typeahead: the search-all row takes the top slot even when a department is an exact match ("Shoes"); consider putting an exact department match first and the search-all row second

## Decide
- [ ] Product image zoom and swipeable gallery on phones
- [ ] Sticky "Add to cart" bar on phones on the product page
- [ ] Show delivered price for the chosen option and quantity right under the price
- [ ] Price shown in Ghana cedis next to US dollars when GHS_PER_USD is set
- [ ] "More from this department" row on the product page (uses the cached department list)
- [ ] Clear option pickers: show sold-out options greyed and explain why

## Buy
- [ ] Header cart link is read to screen readers as "Cart (2)": give it an accessible name like "Cart, 2 items" (use G.plural) and announce changes
- [ ] Cart badge updates instantly and shows a short "Added" toast
- [ ] Cart page: changing a quantity or removing an item redraws the whole page, wiping the name, email and phone already typed and losing keyboard focus; redraw only the items and total
- [ ] Cart page: switching quickly between sea and air can show the slower answer last; ignore out-of-date quotes
- [ ] Save cart items for later
- [ ] Order tracking link in the footer and after checkout, with a copyable order reference

## Trust and speed
- [ ] Loading skeletons instead of "Loading…" text
- [ ] Cache headers for static assets; small product thumbnails everywhere
- [ ] Friendly 404 page and error page with search box
- [ ] Page titles, meta descriptions and Open Graph tags per page; sitemap.xml of departments
- [ ] FAQ page: shipping times, duties, returns, how buying from Taobao works

## Done
- [x] 2026-12-18 Search inside a department: on a department page the header search has an "All departments / <department>" scope picker (native select, from the ontology) and stays in that department by default; results say "Results for “wig” in Beauty…", show a removable "In …" chip, keep the search when picking a subcategory, and offer "Search all departments" when nothing is found. Still one cached Taobao call: `scopedQuery` in taxonomy.ts prefixes the department's Chinese label
- [x] 2026-12-17 Department icons on home tiles and in the All categories menu: each department names its pictogram (`icon`) in taxonomy.ts; app.js draws simple original inline SVG line icons (decorative, aria-hidden); two-column tiles on phones; no images or API calls
- [x] 2026-12-16 Remember the last sort and price filter during the visit (sessionStorage): a new search or department that sets none keeps them, shown as removable chips with a "Kept from your last search" note; removing a chip forgets it; URL values always win; no extra API calls
- [x] 2026-12-15 Active filter chips above results (subcategory, price range, non-default sort), each removable in one tap, plus "Clear all"; 44px touch targets; built from the URL, no API calls
- [x] 2026-12-14 Zero-result help: "Did you mean" departments from the ontology (labels and altLabels, typo-tolerant: sneekers → Trainers), explains EXCLUDED categories (e.g. seeds, medicines), "Remove price filter" button, recent searches, featured departments (HOME_ROWS flagged `featured` in taxonomy.ts); no API calls
- [x] 2026-12-13 Search suggestions as you type: departments and subcategories from the ontology (new SKOS altLabels, e.g. sneakers → Trainers, weave → Hair bundles) plus recent searches; keyboard and screen-reader friendly; no API calls
- [x] 2026-12-13 New departments: Solar and power (10), Agricultural supplies (10), Farm machinery (11); seeds, pesticides, fertiliser and feed listed as excluded
- [x] 2026-12-13 Taobao department catalogue (18 departments, 125 subcategories), browse and search pages with sort, price filter and paging, home rows, shopper smoke test
- [x] 2026-12-13 Compact home hero so products appear sooner
- [ ] Phone home page: long department names ("Phones and accessories", "Jewellery, watches and accessories") wrap to two or three lines and make tiles tall; add a short label (e.g. skos:hiddenLabel-style `short`) in taxonomy.ts for tiles
